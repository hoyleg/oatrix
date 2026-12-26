/** Move the original signed commands AND off-ledger state to a fresh runner.
 * The transport and test identities are external to the simulation. */
import { randomBytes } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { canonical, demand, digest, fields, hash, hashBytes, integer } from '../src/canonical.mjs';
import { fixtureKey, publicKey, signPayload, verifyPayload } from '../src/identity.mjs';
import { validateCheckpoint } from '../src/replication.mjs';
import { baseline, runValley } from '../experiments/valley.mjs';

const DOMAIN = 'OATRIX-VALLEY-RELAY-1';
const PART = 16_000, MAX_BYTES = 1_048_576;
const parts = ['part0', 'part1', 'part2', 'part3', 'part4', 'part5'];
// Workflow run and checkout are independently available to each runner.
// A replacement first job within a run also changes the random challenge.
const context = hash({ run: process.env.GITHUB_RUN_ID ?? 'local', ref: process.env.GITHUB_SHA ?? 'local' });

function seal(role, world, link) {
  const body = { v: 1, role, context, inputs: hash(baseline), target: world.target, history: hash(world), link };
  return { body, signature: signPayload(DOMAIN, body, fixtureKey('valley_' + role)) };
}

function open(packet, role) {
  fields(packet, ['body', 'signature']);
  const { body, signature } = packet;
  fields(body, ['v', 'role', 'context', 'inputs', 'target', 'history', 'link']);
  demand(body.v === 1 && body.role === role && body.context === context && body.inputs === hash(baseline), 'RELAY_CONTEXT');
  demand(verifyPayload(DOMAIN, body, signature, publicKey(fixtureKey('valley_' + role))) &&
    Buffer.from(signature, 'base64url').toString('base64url') === signature, 'RELAY_SIGNATURE');
  validateCheckpoint(body.target);
  digest(body.history);
  if (role === 'first') {
    fields(body.link, ['challenge', 'compressed', 'bytes']);
    digest(body.link.challenge);
    digest(body.link.compressed);
    integer(body.link.bytes, 1, MAX_BYTES);
  } else digest(body.link);
  return body;
}

function check(world, body) {
  demand(hash(world.target) === hash(body.target) && hash(world) === body.history, 'RELAY_HISTORY');
}

function checkPrefix(first, second) {
  const n = first.target.sequence;
  demand(second.target.sequence > n && second.target.genesisHash === first.target.genesisHash &&
    second.bundle.events[n].previous === first.target.head &&
    hash(second.bundle.events.slice(0, n)) === hash(first.bundle.events) &&
    first.report.seasons.length === 1 && second.report.seasons.length === 2 &&
    hash(second.report.seasons[0]) === hash(first.report.seasons[0]), 'RELAY_PREFIX');
}

function encode(object) {
  return Buffer.from(canonical(object)).toString('base64url');
}

function decode(text) {
  demand(typeof text === 'string' && text.length <= 4096 && /^[A-Za-z0-9_-]+$/.test(text), 'RELAY_SEAL');
  const object = JSON.parse(Buffer.from(text, 'base64url').toString('utf8'));
  demand(encode(object) === text, 'RELAY_ENCODING');
  return object;
}

export function pack(world) {
  const raw = Buffer.from(canonical(world));
  integer(raw.length, 1, MAX_BYTES);
  const compressed = deflateRawSync(raw, { level: 9 });
  const text = compressed.toString('base64url');
  demand(text.length <= PART * parts.length, 'RELAY_TOO_LARGE');
  const source = seal('first', world, {
    challenge: randomBytes(32).toString('hex'), compressed: hashBytes(compressed), bytes: raw.length
  });
  const output = { seal: encode(source) };
  for (const [i, key] of parts.entries()) output[key] = text.slice(i * PART, (i + 1) * PART) || '.';
  return output;
}

export function receive(packet) {
  fields(packet, ['seal', ...parts]);
  const source = decode(packet.seal);
  const body = open(source, 'first');
  let text = '';
  for (const key of parts) {
    const part = packet[key];
    demand(typeof part === 'string' && part.length <= PART && (part === '.' || /^[A-Za-z0-9_-]+$/.test(part)), 'RELAY_PART');
    if (part !== '.') text += part;
  }
  for (const [i, key] of parts.entries()) {
    demand(packet[key] === (text.slice(i * PART, (i + 1) * PART) || '.'), 'RELAY_PART');
  }
  const bytes = Buffer.from(text, 'base64url');
  demand(bytes.toString('base64url') === text && hashBytes(bytes) === body.link.compressed, 'RELAY_BYTES');
  const raw = inflateRawSync(bytes, { maxOutputLength: body.link.bytes });
  const first = JSON.parse(raw.toString('utf8'));
  demand(raw.length === body.link.bytes && raw.equals(Buffer.from(canonical(first))), 'RELAY_ENCODING');
  check(first, body);
  // runValley independently regenerates the prefix before admitting it.
  // Its continuation restores the received journal and business memory.
  const second = runValley(baseline, 2, first);
  checkPrefix(first, second);
  return { seal: encode(seal('second', second, hash(source))) };
}

export function audit(firstSeal, secondSeal) {
  const source = decode(firstSeal), successor = decode(secondSeal);
  const start = open(source, 'first'), end = open(successor, 'second');
  demand(end.link === hash(source), 'RELAY_PARENT');
  // Independent runs from genesis. Neither the received journal nor the
  // successor's decisions are inputs to this reference execution.
  const first = runValley(baseline, 1), full = runValley(baseline, 2);
  check(first, start);
  check(full, end);
  checkPrefix(first, full);
  const seasons = full.report.seasons.map(({ season, shops, sold, shortage }) => ({
    season, sold, shortage,
    shops: shops.map(({ id, choice, cost, start, end, wearStart, wearEnd }) => ({
      id, choice, cost, start, end, wearStart, wearEnd
    }))
  }));
  return { source, successor, uninterruptedMatch: true, added: full.target.sequence - first.target.sequence, seasons };
}

function emit(values) {
  if (process.env.GITHUB_OUTPUT) {
    for (const [key, value] of Object.entries(values)) appendFileSync(process.env.GITHUB_OUTPUT, key + '=' + value + '\n');
  } else console.log(canonical(values));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const job = process.argv[2];
  if (job === 'first') emit(pack(runValley(baseline, 1)));
  else if (job === 'second') {
    const packet = { seal: process.env.FIRST_SEAL };
    for (const key of parts) packet[key] = process.env[key.toUpperCase()];
    emit(receive(packet));
  } else if (job === 'audit') console.log(canonical(audit(process.env.FIRST_SEAL, process.env.SECOND_SEAL)));
  else if (!job) {
    const packet = pack(runValley(baseline, 1));
    console.log(canonical(audit(packet.seal, receive(packet).seal)));
  } else throw new Error('Expected first, second or audit');
}
