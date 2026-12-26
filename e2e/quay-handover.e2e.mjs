import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { freshKey, publicKey, fixtureKey, command } from '../src/identity.mjs';
import { Journal } from '../src/journal.mjs';
import { DurableJournal } from '../src/durable-journal.mjs';
import { industrialGenesis } from '../src/industrial-genesis.mjs';
import { checkpointOf } from '../src/replication.mjs';
import { hash } from '../src/canonical.mjs';
import { QuayHost, initializeRole, retirementIntent, activationIntent } from '../src/quay-handover.mjs';
import { handover, advance } from '../scripts/quay-host.mjs';

function pair(t) {
  const root = mkdtempSync(join(tmpdir(), 'oatrix-permission-'));
  const closer = [];
  t.after(() => {
    for (const value of closer.reverse()) value.close();
    rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  });
  const j = new Journal(industrialGenesis());
  j.submit(advance(j, 1));
  const target = checkpointOf(j);
  const key = freshKey(), owner = publicKey(key);
  function prepare(name, role) {
    const file = join(root, name + '.sqlite');
    const journal = DurableJournal.restore(join(root, name), j.export(), target);
    closer.push(journal);
    initializeRole(file, journal, owner, role);
    const host = new QuayHost(file, journal, owner, target);
    closer.push(host);
    return { file, journal, host };
  }
  const a = prepare('one', 'source'), b = prepare('two', 'waiting');
  const plan = { v: 1, owner, source: a.host.id, destination: b.host.id, target };
  const intent = retirementIntent(plan, b.host.ready(plan), key);
  return { a, b, key, owner, plan, target, intent, prepare, j };
}

test('operator handover survives hard restarts, delegated production and both committed pump sales', { timeout: 180_000 }, async () => {
  const { runMarket } = await import('../experiments/quay.mjs');
  const { bundle, target } = runMarket();
  const report = await handover(bundle, target);
  const j = Journal.restore(bundle, target.genesisHash, target.head);
  assert.deepEqual(report.target, { ...target, sequence: target.sequence - 7, head: bundle.events.at(-8).hash });
  assert.equal(report.startTick, 69);
  assert.equal(report.tick, 72);
  assert.deepEqual(report.commands, ['startJob', 'advance', 'revoke', 'offer', 'buy', 'offer', 'buy']);
  assert.equal(report.controller, bundle.events.at(-7).envelope.body.controller);
  assert.notEqual(report.controller, 'root');
  assert.equal(report.product, bundle.events.at(-7).envelope.body.args.id);
  assert.equal(report.sales.length, 2);
  assert.equal(new Set(report.sales.map(s => s.asset)).size, 2);
  assert.ok(report.sales.some(s => s.asset === report.product));
  for (const sale of report.sales) {
    assert.equal(sale.seller, 'dara');
    assert.equal(sale.owner, 'marsh');
    assert.equal(j.state.assets[sale.asset].owner, sale.owner);
    assert.equal(sale.gross, 17);
  }
  assert.equal(report.sales.reduce((total, sale) => total + sale.levy, 0), 1);
  assert.deepEqual(report.continued, target);
  assert.equal(report.stateHash, hash(j.state));
  for (const field of ['ownerApproved', 'sourceRetiredAcrossRestart', 'activationSingleUse', 'staleRejected', 'replayMatched']) {
    assert.equal(report[field], true);
  }
});

test('a source write after readiness makes retirement stale and leaves the destination waiting', t => {
  const { a, b, intent, j } = pair(t);
  const cmd = advance(j, 1);
  assert.deepEqual(a.host.submit(cmd), j.submit(cmd));
  assert.throws(() => a.host.retire(intent), { code: 'HANDOVER_TARGET' });
  assert.throws(() => b.host.submit(cmd), { code: 'HANDOVER_READ_ONLY' });
  assert.equal(a.journal.head, j.head);
});

test('another source handle sees the retirement and a second approved destination cannot take its place', t => {
  const { a, b, key, owner, plan, target, intent, prepare, j } = pair(t);
  const staleHandle = new QuayHost(a.file, a.journal, owner, target);
  try {
    const other = prepare('three', 'waiting').host;
    const alternate = { ...plan, destination: other.id };
    const proposed = retirementIntent(alternate, other.ready(alternate), key);
    const first = advance(j, 1), receipt = a.host.retire(intent);
    assert.throws(() => staleHandle.submit(first), { code: 'HANDOVER_READ_ONLY' });
    assert.throws(() => staleHandle.retire(proposed), { code: 'HANDOVER_SEALED' });
    assert.throws(() => activationIntent(alternate, receipt, first, key), { code: 'HANDOVER_NO_RETIREMENT' });
    const permit = activationIntent(plan, receipt, first, key);
    assert.throws(() => other.activate(permit, first), { code: 'HANDOVER_HOST' });
    assert.throws(() => other.submit(first), { code: 'HANDOVER_READ_ONLY' });
    b.host.activate(permit, first);
    assert.deepEqual(b.host.submit(first), j.submit(first));
    const again = advance(j, 1);
    assert.deepEqual(b.host.submit(again), j.submit(again));
    assert.throws(() => b.host.activate(permit, first), { code: 'HANDOVER_USED' });
  } finally { staleHandle.close(); }
});

test('an invalid or unpinned first envelope never consumes activation', t => {
  const { a, b, key, plan, intent, j } = pair(t);
  const first = advance(j, 1), receipt = a.host.retire(intent);
  const forged = { ...first, signature: intent.consent };
  const legacy = command(j.state, 'founder', 'advance', { ticks: 1 }, fixtureKey('founder'));
  assert.throws(() => b.host.activate(activationIntent(plan, receipt, legacy, key), legacy), { code: 'HANDOVER_FIRST' });
  assert.throws(() => b.host.activate(activationIntent(plan, receipt, forged, key), forged), { code: 'BAD_SIGNATURE' });
  assert.throws(() => b.host.submit(first), { code: 'HANDOVER_READ_ONLY' });
  b.host.activate(activationIntent(plan, receipt, first, key), first);
  assert.throws(() => b.host.submit(legacy), { code: 'HANDOVER_PIN_REQUIRED' });
  assert.deepEqual(b.host.submit(first), j.submit(first));
});

test('a valid export does not replace the separately retained checkpoint', async () => {
  const j = new Journal(industrialGenesis());
  const earlier = checkpointOf(j);
  j.submit(advance(j, 1));
  await assert.rejects(handover(j.export(), earlier), { code: 'CHECKPOINT_MISMATCH' });
  await assert.rejects(handover(j.export(), { ...checkpointOf(j), sequence: 2 }), { code: 'CHECKPOINT_MISMATCH' });
});

test('bootstrap cannot overwrite a role or reopen it with a different operator or trusted checkpoint', t => {
  const { a, owner, target, j } = pair(t);
  assert.throws(() => initializeRole(a.file, a.journal, owner, 'source'), { code: 'EEXIST' });
  assert.throws(() => new QuayHost(a.file, a.journal, publicKey(freshKey()), target), { code: 'HANDOVER_OWNER' });
  assert.throws(() => new QuayHost(a.file, a.journal, owner, { ...target, head: hash('other') }), { code: 'HANDOVER_TARGET' });
  assert.throws(() => new QuayHost(a.file + '.missing', a.journal, owner, target), { code: 'ENOENT' });
  assert.equal(a.journal.head, j.head);
});
