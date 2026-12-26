import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { canonical, hash } from '../src/canonical.mjs';
import { audit, pack, receive } from '../scripts/valley-relay.mjs';

function job(root, name, variables = {}) {
  const GITHUB_OUTPUT = join(root, name);
  const env = { ...process.env, ...variables, GITHUB_OUTPUT };
  const file = fileURLToPath(new URL('../scripts/valley-relay.mjs', import.meta.url));
  const child = spawnSync(process.execPath, [file, name], { env, encoding: 'utf8', cwd: root });
  assert.ifError(child.error);
  assert.equal(child.status, 0, child.stderr);
  if (name === 'audit') return JSON.parse(child.stdout);
  const lines = readFileSync(GITHUB_OUTPUT, 'utf8').trim().split(/\r?\n/);
  for (const line of lines) assert.match(line, /^(seal|part[0-5])=([A-Za-z0-9_-]{1,16000}|\.)$/);
  return Object.fromEntries(lines.map(line => line.split('=')));
}

test('three isolated jobs carry original history forward and independently replay it', { timeout: 180_000 }, t => {
  const root = mkdtempSync(join(tmpdir(), 'valley-relay-'));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));
  const packet = job(root, 'first');
  const { seal: FIRST_SEAL, ...chunks } = packet;
  assert.equal(Object.keys(chunks).length, 6);
  const env = Object.fromEntries(Object.entries(chunks).map(([key, value]) => [key.toUpperCase(), value]));
  const { seal: SECOND_SEAL } = job(root, 'second', { FIRST_SEAL, ...env });
  const result = job(root, 'audit', { FIRST_SEAL, SECOND_SEAL });
  assert.equal(result.uninterruptedMatch, true);
  assert.ok(result.added > 0);
  for (const shop of result.seasons[1].shops) {
    const previous = result.seasons[0].shops.find(s => s.id === shop.id);
    assert.equal(shop.start, previous.end);
    assert.equal(shop.wearStart, previous.wearEnd);
  }
  assert.equal(result.successor.body.link, hash(result.source));
  assert.equal(result.successor.body.target.sequence, result.source.body.target.sequence + result.added);

  const text = Object.values(chunks).filter(part => part !== '.').join('');
  const original = JSON.parse(inflateRawSync(Buffer.from(text, 'base64url'), { maxOutputLength: 1_048_576 }));
  assert.equal(hash(original), result.source.body.history);
  assert.deepEqual(original.target, result.source.body.target);
  assert.equal(original.bundle.events.length, original.target.sequence);

  // Two invitations for exactly the same checkpoint must remain distinct.
  assert.throws(() => audit(pack(original).seal, SECOND_SEAL), { code: 'RELAY_PARENT' });
  assert.throws(() => audit(SECOND_SEAL, FIRST_SEAL), { code: 'RELAY_CONTEXT' });
  const changed = structuredClone(result.source);
  changed.body.target.head = hash('different ledger');
  assert.throws(() => receive({ ...packet, seal: Buffer.from(canonical(changed)).toString('base64url') }),
    { code: 'RELAY_SIGNATURE' });
  const firstByte = chunks.part0[0] === 'A' ? 'B' : 'A';
  assert.throws(() => receive({ ...packet, part0: firstByte + chunks.part0.slice(1) }), { code: 'RELAY_BYTES' });
  assert.throws(() => receive({ ...packet, part0: 'x'.repeat(16_001) }), { code: 'RELAY_PART' });
  assert.throws(() => receive({ ...packet, part0: '' }), { code: 'RELAY_PART' });
  // Public test keys alone cannot make edited business history acceptable.
  original.memory.mills.bob.wear++;
  assert.throws(() => receive(pack(original)), { code: 'VALLEY_PREFIX' });
});
