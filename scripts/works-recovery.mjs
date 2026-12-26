/** Rehearse a loss with the actual Works trace. Trust comes from the caller's
 * checkpoint, never the host. Only disposable, publicly known fixtures here. */
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DurableJournal } from '../src/durable-journal.mjs';
import { Journal } from '../src/journal.mjs';
import { hash } from '../src/canonical.mjs';
import { command, fixtureKey } from '../src/identity.mjs';
import { FORGE_CONTENT } from '../src/industrial-genesis.mjs';
import { ContentStore } from '../src/storage.mjs';
import { startHost } from '../src/http.mjs';
import { catchUp, checkpointOf, replicaView, validateCheckpoint } from '../src/replication.mjs';
import { request } from '../e2e/durable-client.mjs';

// The ordinary replication harness fixes its genesis to v2. This private
// child entry accepts the owner's Works genesis hash and syncs at most once.
async function serve(directory, target, previous, source) {
  const journal = new DurableJournal(directory, target.genesisHash);
  let host;
  try {
    let pages = 0;
    if (source) {
      ({ pages } = await catchUp(journal, { source, target }));
      await assert.rejects(catchUp(journal, { source, target: previous }), { code: 'REPLICA_ROLLBACK' });
    }
    assert.deepEqual(journal.checkpoint(), target);
    host = await startHost(source ? replicaView(journal) : journal, { replication: true });
    const done = once(process, 'disconnect');
    process.send({ url: host.url, pages });
    await done;
  } finally { await host?.close(); journal.close(); }
}

async function launch(children, dir, target, previous, source = null) {
  const child = fork(new URL(import.meta.url), ['--local-host'], { execArgv: [] });
  const exit = once(child, 'exit');
  const stop = async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await exit;
  };
  children.push(stop);
  const timer = setTimeout(() => child.kill('SIGKILL'), 45_000);
  try {
    const ready = once(child, 'message');
    child.send({ dir, target, previous, source });
    const [info] = await Promise.race([ready, exit.then(() => [null])]);
    assert.ok(info, 'Works host exited before readiness');
    return { ...info, stop };
  } finally { clearTimeout(timer); }
}

// Reproduce the historical owner view. The content is never recovered from
// ledger hashes. A cold copy and, with packs, its separately held key survive.
async function backup(root, bundle) {
  const old = new Journal(bundle.genesis);
  for (const record of bundle.events) {
    old.submit(record.envelope);
    if (old.state.assets.mill?.owner === 'alice') break;
  }
  const previous = checkpointOf(old), source = new ContentStore();
  assert.ok(previous.sequence < bundle.events.length);
  assert.equal(source.put(FORGE_CONTENT), old.state.assets.mill.content);
  if (!existsSync(new URL('../src/asset-packs.mjs', import.meta.url))) {
    const saved = source.backup(old.state, 'alice', 'mill');
    return { previous, format: 'plaintext-fixture', restore(journal, owner) {
      const store = new ContentStore();
      return store.read(store.restore(saved, journal.state, owner));
    } };
  }
  const packs = await import('../src/asset-packs.mjs');
  const { DiskArchive } = await import('../src/disk-archive.mjs');
  const archive = new DiskArchive(join(root, 'cold'));
  const { pack, key, id } = packs.sealAssetPack({ state: old.state, head: old.head }, 'alice', ['mill'], source);
  try { assert.equal(archive.put(pack), id); } catch (error) { key.fill(0); throw error; }
  return { previous, format: 'encrypted-disk-pack', clear: () => key.fill(0), restore(journal, owner) {
    const approval = packs.approvePackRestore(journal, owner, id, 'new_site', fixtureKey(owner));
    const result = packs.restoreAssetPack(archive.get(id), key, journal, approval, 'new_site');
    assert.equal(result.receipt.sourceHead, previous.head);
    return result.store.read(journal.state.assets.mill.content);
  } };
}

export async function recoverWorks(bundle, trustedTarget) {
  const target = structuredClone(validateCheckpoint(trustedTarget));
  const root = mkdtempSync(join(tmpdir(), 'oatrix-works-')), children = [];
  const [origin, peer, fresh] = ['origin', 'peer', 'fresh'].map(name => join(root, name));
  let cold;
  try {
    const writer = DurableJournal.restore(origin, bundle, target);
    let expected;
    try { expected = writer.state; bundle = writer.export(); } finally { writer.close(); }
    assert.equal(expected.assets.mill.owner, 'bob');
    const outputs = Object.entries(expected.jobs).filter(([, job]) =>
      job.machine === 'mill' && job.owner === 'bob' && job.status === 'complete');
    assert.ok(outputs.length > 0, 'Expected at least one completed job on the purchased forge');
    for (const [id] of outputs) assert.equal(expected.assets[id].kind, 'pump');
    cold = await backup(root, bundle);
    const source = await launch(children, origin, target, cold.previous);
    DurableJournal.initialize(peer, bundle.genesis).close();
    const relay = await launch(children, peer, target, cold.previous, source.url);
    await source.stop();
    rmSync(origin, { recursive: true, maxRetries: 3 });
    // Only now does the new replica get a database. Its sole source is the peer.
    DurableJournal.initialize(fresh, bundle.genesis).close();
    const last = await launch(children, fresh, target, cold.previous, relay.url);
    const attempt = command(expected, 'bob', 'transfer', { to: 'alice', amount: 1 }, fixtureKey('bob'));
    // The same transfer succeeds on a disposable writable copy.
    Journal.restore(bundle, target.genesisHash, target.head).submit(attempt);
    const denied = await request(last.url, '/api/commands', attempt);
    assert.equal(denied.status, 403);
    assert.equal(denied.data.error, 'REPLICA_READ_ONLY');
    assert.deepEqual((await request(last.url, '/api/state')).data, { head: target.head, state: expected });
    await last.stop();
    const restored = new DurableJournal(fresh, target.genesisHash, { minimumCheckpoint: target });
    try {
      assert.deepEqual(restored.export(), bundle);
      assert.throws(() => cold.restore(restored, 'alice'), { code: 'NOT_CURRENT_OWNER' });
      const bytes = cold.restore(restored, 'bob');
      assert.deepEqual(bytes, FORGE_CONTENT);
      assert.deepEqual(restored.state, expected);
      assert.deepEqual(restored.checkpoint(), target);
      const serviceReceipts = bundle.events.filter(e => e.event.action === 'settleService');
      for (const event of serviceReceipts) {
        const receipt = event.envelope.body.args.receipt;
        assert.deepEqual(restored.lookup(hash(event.envelope)), event);
        assert.equal(restored.state.services[receipt.service].receipts[receipt.request], hash(receipt));
        assert.equal(restored.state.services[receipt.service].remaining, 0);
      }
      return { v: 1, serviceReceipts: serviceReceipts.length, target, stateHash: hash(expected), originRemoved: true, peerPages: relay.pages,
        recoveryPages: last.pages, staleTargetRejected: true, writeStatus: denied.status,
        owner: expected.assets.mill.owner, completedJobs: outputs.length,
        customerOwned: outputs.filter(([id]) => expected.assets[id].owner === 'cora').length, content: cold.format,
        restoredBytes: bytes.length, formerOwnerRejected: true,
        limit: 'One machine, owner-pinned history, read-only recovery. No consensus or writer promotion.' };
    } finally { restored.close(); }
  } finally {
    cold?.clear?.();
    await Promise.allSettled(children.map(stop => stop()));
    rmSync(root, { recursive: true, force: true, maxRetries: 3 });
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv[2] === '--local-host' && process.send) {
    const [{ dir, target, previous, source }] = await once(process, 'message');
    await serve(dir, target, previous, source);
  } else {
    const paid = process.argv[2] === 'paid';
    assert.equal(process.argv.length, paid ? 3 : 2, 'Usage: node scripts/works-recovery.mjs [paid]');
    const { runCase, defaults, runTrial } = await import('../experiments/works.mjs');
    const { bundle, target } = paid ? runTrial().actual : runCase(defaults, 'grant');
    console.log(JSON.stringify(await recoverWorks(bundle, target), null, 2));
  }
}
