import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { defaults, runCase, runTrial } from '../experiments/works.mjs';
import { recoverWorks } from '../scripts/works-recovery.mjs';
import { FORGE_CONTENT } from '../src/industrial-genesis.mjs';

test('the Works sale survives writer loss and a cold copy cannot return title to Alice', { timeout: 150_000 }, async () => {
  const { bundle, target, summary } = runCase(defaults, 'grant');
  const report = await recoverWorks(bundle, target);
  assert.deepEqual(report.target, target);
  assert.equal(report.stateHash, bundle.events.at(-1).stateHash);
  assert.equal(report.originRemoved, true);
  assert.ok(report.peerPages > 0 && report.recoveryPages > 0);
  assert.equal(report.staleTargetRejected, true);
  assert.equal(report.writeStatus, 403);
  assert.equal(report.owner, 'bob');
  assert.equal(report.completedJobs, summary.made);
  assert.equal(report.customerOwned, summary.sold);
  assert.equal(report.restoredBytes, FORGE_CONTENT.length);
  assert.equal(report.formerOwnerRejected, true);
  const packed = existsSync(new URL('../src/asset-packs.mjs', import.meta.url));
  assert.equal(report.content, packed ? 'encrypted-disk-pack' : 'plaintext-fixture');
});

test('a shorter trace, a parallel run or edited effects cannot replace the retained history', async () => {
  const { bundle, target } = runCase(defaults, 'grant');
  const earlier = bundle.events.at(-2);
  const old = { ...target, sequence: earlier.sequence, head: earlier.hash };
  await assert.rejects(recoverWorks(bundle, old), { code: 'CHECKPOINT_MISMATCH' });
  const shorter = { ...bundle, events: bundle.events.slice(0, -1), head: earlier.hash };
  await assert.rejects(recoverWorks(shorter, target), { code: 'CHECKPOINT_MISMATCH' });
  const other = runCase({ ...defaults, price: defaults.price + 1 }, 'grant');
  assert.equal(other.target.sequence, target.sequence);
  assert.notEqual(other.target.head, target.head);
  await assert.rejects(recoverWorks(bundle, other.target), { code: 'CHECKPOINT_MISMATCH' });
  const altered = structuredClone(bundle);
  altered.events.at(-1).event.details.falseReceipt = true;
  await assert.rejects(recoverWorks(altered, target), { code: 'JOURNAL_MISMATCH' });
});

test('cancelled collection preserves unsold pumps without manufacturing customer demand', { timeout: 150_000 }, async () => {
  const { bundle, target, summary } = runCase({ ...defaults, withdraw: true }, 'grant');
  const report = await recoverWorks(bundle, target);
  assert.equal(report.completedJobs, summary.made);
  assert.ok(report.completedJobs > 0);
  assert.equal(report.customerOwned, 0);
});

test('the private pilot recovers the inspection history, both fee receipts and all three sales', { timeout: 150_000 }, async () => {
  const { actual } = runTrial();
  const report = await recoverWorks(actual.bundle, actual.target);
  assert.equal(report.serviceReceipts, 2);
  assert.equal(report.customerOwned, 3);
  assert.equal(report.completedJobs, 3);
  assert.deepEqual(report.target, actual.target);
});
