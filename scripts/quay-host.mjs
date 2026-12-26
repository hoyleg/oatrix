/** A disposable operator and two child hosts. Only a read-only replication
 * interface listens on loopback. No HTTP command can change writer roles. */
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { DurableJournal } from '../src/durable-journal.mjs';
import { Journal } from '../src/journal.mjs';
import { catchUp, replicaView, validateCheckpoint } from '../src/replication.mjs';
import { startHost } from '../src/http.mjs';
import { fixtureKey, freshKey, publicKey } from '../src/identity.mjs';
import { PortableSigner } from '../src/local-signer.mjs';
import { QuayHost, retirementIntent, activationIntent, initializeRole } from '../src/quay-handover.mjs';
import { hash, demand, RuleError } from '../src/canonical.mjs';

async function serve({ directory, owner, target, bootstrap, pull }) {
  const file = directory + '.role.sqlite';
  const j = new DurableJournal(directory, target.genesisHash);
  let host, view;
  try {
    if (pull) {
      demand(bootstrap === 'waiting', 'HANDOVER_ROLE');
      await catchUp(j, { source: pull, target });
    }
    if (bootstrap) initializeRole(file, j, owner, bootstrap);
    host = new QuayHost(file, j, owner, target);
    if (bootstrap === 'source') view = await startHost(replicaView(j), { replication: true });
    const done = once(process, 'disconnect');
    process.on('message', ({ op, value }) => {
      try {
        let result;
        switch (op) {
          case 'ready': result = host.ready(value); break;
          case 'retire': result = host.retire(value); break;
          case 'activate': host.activate(value.permit, value.first); result = true; break;
          case 'submit': result = host.submit(value); break;
          case 'snapshot': result = { bundle: j.export(), state: j.state, checkpoint: j.checkpoint() }; break;
          default: throw new RuleError('HANDOVER_OPERATION');
        }
        process.send({ result });
      } catch (e) { process.send({ error: e.code ?? e.name }); }
    });
    process.send({ result: { id: host.id, url: view?.url, checkpoint: j.checkpoint() } });
    await done;
  } finally { await view?.close(); host?.close(); j.close(); }
}

// Each child's IPC requests are strictly sequential. Hard exits before
// acknowledgements are treated as unknown outcomes, never as a rollback.
async function launch(children, config) {
  const child = fork(new URL(import.meta.url), ['--host'], { execArgv: [] });
  const exit = once(child, 'exit');
  const kill = async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await exit;
  };
  children.push(kill);
  async function exchange(message) {
    const timeout = setTimeout(() => child.kill('SIGKILL'), 60_000);
    try {
      const reply = once(child, 'message');
      child.send(message);
      const [response] = await Promise.race([reply, exit.then(() => [null])]);
      if (!response) throw new Error('Quay host exited before reply');
      if (response.error) throw new RuleError(response.error);
      return response.result;
    } finally { clearTimeout(timeout); }
  }
  const ready = await exchange(config);
  return { ...ready, kill, call: (op, value) => exchange({ op, value }) };
}

export function advance(j, ticks) {
  const founder = new PortableSigner({ principal: 'founder', world: j.state.world,
    privateKey: fixtureKey('founder'), audiences: ['http://127.0.0.1'] });
  return founder.signIntent({ state: j.state, head: j.head },
    { action: 'advance', args: { ticks }, expectedHead: j.head, expiresIn: 2 });
}

export async function handover(bundle, checkpoint) {
  const end = structuredClone(validateCheckpoint(checkpoint));
  const original = Journal.restore(bundle, end.genesisHash, end.head);
  const season = original.export();
  demand(end.sequence === season.events.length, 'CHECKPOINT_MISMATCH');
  // Derive the cut from the operator's verified reference season. The
  // hosts receive only the prefix as history and take fresh submissions.
  const cut = season.events.findLastIndex(({ envelope: { body } }) =>
    body.action === 'startJob' && body.controller !== 'root' && body.args.machine.endsWith('_forge'));
  demand(cut > 0 && season.events.length - cut <= 12, 'HANDOVER_WORK');
  const suffix = season.events.slice(cut), first = suffix[0].envelope;
  const target = { ...end, sequence: cut, head: suffix[0].previous };
  const prefix = { ...season, events: season.events.slice(0, cut), head: target.head };
  const before = Journal.restore(prefix, target.genesisHash, target.head);
  const { principal, controller, args: { id: product } } = first.body;
  const start = before.state;
  demand(start.identities[principal].delegates[controller] && !start.assets[product], 'HANDOVER_WORK');
  // Confirm a competing pre-move command is valid in isolation.
  const stale = advance(before, 1);
  before.submit(stale);
  const ownerKey = freshKey(), owner = publicKey(ownerKey);
  const root = mkdtempSync(join(tmpdir(), 'oatrix-quay-')), children = [];
  const from = { owner, target, directory: join(root, 'old') };
  const to = { owner, target, directory: join(root, 'new') };
  const deny = (promise, code) => assert.rejects(promise, { code });
  try {
    DurableJournal.restore(from.directory, prefix, target).close();
    DurableJournal.initialize(to.directory, prefix.genesis).close();
    const old = await launch(children, { ...from, bootstrap: 'source' });
    const next = await launch(children, { ...to, bootstrap: 'waiting', pull: old.url });
    assert.deepEqual(next.checkpoint, target);
    const plan = { v: 1, owner, source: old.id, destination: next.id, target };
    await deny(next.call('submit', first), 'HANDOVER_READ_ONLY');
    await deny(next.call('ready', { ...plan, destination: publicKey(freshKey()) }), 'HANDOVER_HOST');
    await deny(next.call('ready', { ...plan, target: { ...target, head: hash('wrong') } }), 'HANDOVER_TARGET');
    const prepared = await next.call('ready', plan);
    const intent = retirementIntent(plan, prepared, ownerKey);
    await deny(old.call('retire', { ...intent, consent: prepared }), 'HANDOVER_NO_CONSENT');
    await deny(next.call('activate', { permit: { plan, receipt: prepared }, first }), 'HANDOVER_NO_RETIREMENT');
    const receipt = await old.call('retire', intent);
    await deny(old.call('submit', first), 'HANDOVER_READ_ONLY');
    await deny(next.call('submit', first), 'HANDOVER_READ_ONLY');
    await old.kill();

    const restarted = await launch(children, from);
    await deny(restarted.call('submit', first), 'HANDOVER_READ_ONLY');
    assert.equal(await restarted.call('retire', intent), receipt);
    // Separate operator approval is withheld until the signed retirement
    // receipt matches the operator's own plan and pinned destination.
    const permit = activationIntent(plan, receipt, first, ownerKey);
    await deny(next.call('activate', { permit: { ...permit, approval: receipt }, first }), 'HANDOVER_NO_APPROVAL');
    await deny(next.call('activate', { permit, first: stale }), 'HANDOVER_FIRST');
    await next.call('activate', { permit, first });
    await next.kill();

    const active = await launch(children, to);
    await deny(active.call('activate', { permit, first }), 'HANDOVER_USED');
    await deny(active.call('submit', stale), 'HANDOVER_FIRST');
    const [entry] = await Promise.all([
      active.call('submit', first), deny(restarted.call('submit', first), 'HANDOVER_READ_ONLY')
    ]);
    assert.deepEqual(entry, suffix[0]);
    await deny(active.call('submit', stale), 'HEAD_CHANGED');
    // Only submit signed envelopes. Every event, state hash and journal
    // link must be produced afresh by the destination's normal writer.
    for (const record of suffix.slice(1)) {
      assert.deepEqual(await active.call('submit', record.envelope), record);
    }
    const frozen = await restarted.call('snapshot');
    assert.deepEqual(frozen.checkpoint, target);
    assert.deepEqual(frozen.state, start);
    await active.kill();

    const reopened = await launch(children, to);
    const saved = await reopened.call('snapshot');
    assert.deepEqual(saved.checkpoint, end);
    assert.deepEqual(saved.bundle, season);
    assert.deepEqual(saved.state, original.state);
    assert.equal(saved.state.identities[principal].delegates[controller], undefined);
    const sales = suffix.filter(r => r.event.action === 'buy').map(({ envelope, event }) => {
      const offer = saved.state.offers[envelope.body.args.offer];
      const asset = saved.state.assets[offer.asset];
      assert.equal(offer.status, 'filled');
      assert.equal(offer.price, event.details.gross);
      assert.equal(asset.kind, 'pump');
      assert.equal(asset.locked, null);
      assert.equal(asset.owner, envelope.body.principal);
      return { asset: offer.asset, seller: offer.seller, owner: asset.owner, gross: offer.price, levy: event.details.levy };
    });
    assert.ok(sales.some(s => s.asset === product && s.seller === principal));
    await deny(reopened.call('activate', { permit, first }), 'HANDOVER_USED');
    return { v: 1, target, continued: saved.checkpoint, stateHash: hash(saved.state),
      startTick: start.tick, commands: suffix.map(r => r.event.action), controller, product, sales,
      ownerApproved: true, sourceRetiredAcrossRestart: true, replayMatched: true,
      activationSingleUse: true, staleRejected: true, tick: saved.state.tick,
      limit: 'Planned handover on one machine. Trusted operator and storage. No automatic failover or consensus.' };
  } finally {
    await Promise.allSettled(children.map(kill => kill()));
    rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.send && process.argv[2] === '--host') {
    const [config] = await once(process, 'message');
    await serve(config);
  } else {
    assert.equal(process.argv.length, 2, 'Usage: node scripts/quay-host.mjs');
    const { runMarket } = await import('../experiments/quay.mjs');
    const { bundle, target } = runMarket();
    console.log(JSON.stringify(await handover(bundle, target), null, 2));
  }
}
