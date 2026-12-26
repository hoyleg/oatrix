import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { baseline, runValley } from '../experiments/valley.mjs';
import { DurableJournal } from '../src/durable-journal.mjs';
import { pinFor } from '../scripts/valley-book.mjs';

const cli = fileURLToPath(new URL('../scripts/valley-book.mjs', import.meta.url));
const params = { ...baseline, ceiling: 7 };

function storage(t) {
  const root = mkdtempSync(join(tmpdir(), 'valley-book-'));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));
  const directory = join(root, 'world'), config = join(root, 'config.json');
  writeFileSync(config, JSON.stringify(params));
  async function call(action, pin, preload) {
    const args = preload ? ['--import', pathToFileURL(preload).href] : [];
    args.push(cli, action, directory);
    if (pin) args.push(pin);
    const child = spawn(process.execPath, [...args, config], { timeout: 45_000, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', error = '';
    child.stdout.on('data', data => { out += data; });
    child.stderr.on('data', data => { error += data; });
    const [code] = await once(child, 'close');
    return { code, error, receipt: code === 0 ? JSON.parse(out) : null };
  }
  return { root, directory, config, call };
}

test('fresh processes see one successful append, reject stale pins and never reset a missing book', async t => {
  const { call, directory } = storage(t);
  const first = runValley(params, 1), pin = pinFor(first);
  assert.match((await call('next', pin)).error, /LEDGER_MISSING/);
  assert.equal(existsSync(directory), false);
  const init = await call('init');
  assert.equal(init.code, 0, init.error);
  assert.equal(init.receipt.pin, pin);
  assert.match((await call('init')).error, /LEDGER_EXISTS/);
  const replies = await Promise.all([call('next', pin), call('next', pin)]);
  assert.deepEqual(replies.map(r => r.code).sort(), [0, 1], JSON.stringify(replies));
  assert.match(replies.find(r => r.code).error, /LEDGER_STALE|BOOK_WRONG_TIP|LEDGER_BUSY/);
  const winner = replies.find(r => !r.code).receipt;
  assert.equal(winner.pin, pinFor(runValley(params, 2)));
  assert.match((await call('check', pin)).error, /BOOK_WRONG_TIP/);
  assert.deepEqual((await call('check', winner.pin)).receipt.target, winner.target);
});

test('the pin covers rules and wear even when no pumps sold, and rejects another valid journal', async t => {
  const { call, directory, config } = storage(t);
  const world = runValley(params, 2), pin = pinFor(world);
  assert.equal(world.report.summary.sold, 0);
  const other = runValley({ ...params, strategy: 'replace' }, 2);
  assert.notEqual(world.target.head, other.target.head);
  DurableJournal.restore(directory, other.bundle, other.target).close();
  assert.match((await call('next', pin)).error, /CHECKPOINT_MISMATCH/);
  const fake = structuredClone(world);
  fake.memory.mills.bob.wear++;
  assert.match((await call('next', pinFor(fake))).error, /BOOK_PIN/);
  writeFileSync(config, JSON.stringify({ ...params, repair: params.repair + 1 }));
  assert.match((await call('next', pin)).error, /BOOK_PIN/);
});

test('a lost acknowledgement recovers only the exact old or single complete new season', async t => {
  const { root, directory, call } = storage(t);
  const first = runValley(params, 1), pin = pinFor(first);
  DurableJournal.restore(directory, first.bundle, first.target).close();
  const hook = join(root, 'crash.mjs');
  for (const [phase, season] of [['replica-before-commit', 1], ['replica-after-commit', 2]]) {
    writeFileSync(hook, "import { channel } from 'node:diagnostics_channel';\n" +
      "channel('oatrix.ledger.phase').subscribe(m => { if (m.phase === '" + phase + "') process.exit(19); });\n");
    const interrupted = await call('next', pin, hook);
    assert.equal(interrupted.code, 19, interrupted.error);
    const observed = await call('recover', pin);
    assert.equal(observed.code, 0, observed.error);
    assert.equal(observed.receipt.pin, pinFor(runValley(params, season)));
  }
  const second = pinFor(runValley(params, 2));
  assert.equal((await call('next', second)).receipt.season, 3);
  assert.match((await call('recover', pin)).error, /BOOK_WRONG_TIP/);
});
