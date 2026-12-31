import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { cloakTrial, neighbourhoodAccounts } from '../experiments/neighbourhood.mjs';
import { openStreet } from '../experiments/street.mjs';

const plain = { avatar: 'local_traveller', appearance: null, audio: null, guardSeesYou: true };

test('a local cloak requires an existing item, its wearer, source permission and a willing destination', () => {
  const trial = cloakTrial();
  const ref = 'willow/loom/cloak/1';
  assert.deepEqual(trial.alice('willow', ref), plain);
  assert.equal(trial.weaveAtWillow(), ref);
  assert.throws(() => trial.weaveAtWillow(), /ALREADY_WOVEN/);
  assert.equal(trial.alice('willow', ref).guardSeesYou, false);
  assert.deepEqual(trial.alice('mill', ref), plain);
  trial.allowFromWillow('street', true);
  trial.allowFromWillow('mill', true);
  assert.deepEqual(trial.alice('street', ref), plain);
  assert.deepEqual(trial.alice('mill'), plain);
  assert.deepEqual(trial.bob('mill', ref), plain);
  assert.deepEqual(trial.alice('mill', 'willow/loom/cloak/2'), plain);
  assert.deepEqual(trial.alice('mill', { ref, power: true, audio: 'alarm' }), plain);
  assert.deepEqual(trial.alice('mill', ref), { ...plain, appearance: 'opaque wool', audio: 'soft chime' });
  assert.deepEqual(trial.alice('mill', ref, { muted: true }), { ...plain, appearance: 'opaque wool' });
  assert.throws(() => trial.alice('unlisted', ref), /UNKNOWN_DESTINATION/);
});

test('the same mantle can lose its power without losing its appearance or origin', () => {
  const trial = cloakTrial(), ref = trial.weaveAtWillow();
  trial.allowFromWillow('tower', true);
  const mantle = { ...plain, appearance: 'silver mantle' };
  assert.deepEqual(trial.alice('tower', ref), mantle);
  trial.enableTowerMagic(true);
  assert.deepEqual(trial.alice('tower', ref), { ...mantle, guardSeesYou: false });
  assert.deepEqual(trial.alice('tower'), plain);
  assert.deepEqual(trial.alice('street', ref), plain);
  trial.enableTowerMagic(false);
  assert.deepEqual(trial.alice('tower', ref), mantle);
  trial.enableTowerMagic(true);
  trial.allowFromWillow('tower', false);
  assert.deepEqual(trial.alice('tower', ref), plain);
  assert.equal(trial.alice('willow', ref).guardSeesYou, false);
});

test('funded gifts, retries and restocking conserve the existing supply through journal replay', () => {
  const { approve, settle, replay } = neighbourhoodAccounts();
  const start = replay();
  assert.equal(start.balances.willow, 0);
  assert.throws(() => settle(approve.exchange('willow', 1)), /INSUFFICIENT_FUNDS/);
  settle(approve.bob('exchange', 150));
  const restock = approve.exchange('willow', 100);
  settle(restock);
  assert.throws(() => settle(restock), /HEAD_CHANGED/);
  const prize = approve.willow('alice', 75), competing = approve.willow('bob', 75);
  settle(prize);
  assert.throws(() => settle(prize), /HEAD_CHANGED/);
  assert.throws(() => settle(competing), /HEAD_CHANGED/);
  assert.throws(() => settle(approve.willow('bob', 75)), /INSUFFICIENT_FUNDS/);
  assert.equal(replay().balances.willow, 25);
  settle(approve.exchange('willow', 50));
  settle(approve.willow('bob', 75));
  const end = replay();
  assert.deepEqual(end.balances, { ...start.balances,
    alice: start.balances.alice + 75, bob: start.balances.bob - 75 });
  assert.equal(end.supply, start.supply);
  assert.deepEqual(end.inventory, start.inventory);
});

test('a host cannot sign as a visitor, redirect a gift, or turn a receipt into money', () => {
  const accounts = neighbourhoodAccounts();
  const { approve, settle } = accounts;
  settle(approve.alice('willow', 100));
  const before = accounts.state;
  const forged = approve.host_a('host_b', 10);
  forged.body.principal = 'bob';
  assert.throws(() => settle(forged), /BAD_SIGNATURE/);
  const redirected = approve.willow('bob', 10);
  redirected.body.args.to = 'host_a';
  assert.throws(() => settle(redirected), /BAD_SIGNATURE/);
  const invented = approve.host_a('willow', 1000);
  invented.body.action = 'mint';
  assert.throws(() => settle(invented), /UNKNOWN_ACTION/);
  assert.throws(() => settle({ receipt: 'paid', amount: 500 }), /BAD_FIELDS/);
  assert.deepEqual(accounts.state, before);
});

test('one node hosts two homes with different physics, isolated sleep and fenced migration', async t => {
  const street = openStreet({ towerGravity: 1 });
  t.after(() => street.close());
  const [mill, tower, willow] = await Promise.all([
    street.wake('mill', 'north'), street.wake('tower', 'north'), street.wake('willow', 'south')
  ]);
  assert.deepEqual((await mill.play('look')).furniture, ['chair', 'table', 'lamp']);
  assert.equal((await mill.play('jump')).height, 9);
  assert.equal((await tower.play('jump')).height, 21);
  assert.equal((await willow.play('jump')).height, 9);
  await assert.rejects(street.wake('mill', 'south'), /OCCUPIED/);
  const pending = mill.play('lamp');
  await assert.rejects(mill.play('lamp'), /BUSY/);
  assert.equal((await pending).lit, true);
  assert.equal((await tower.play('look')).lit, false);
  await mill.play('sleep');
  const moved = await street.wake('mill', 'south');
  await assert.rejects(mill.play('lamp'), /STALE_SESSION/);
  assert.equal((await moved.play('look')).lit, true);
  assert.throws(() => moved.play('transfer'), /LOCAL_ACTION_ONLY/);
  assert.throws(() => moved.play('wake'), /LOCAL_ACTION_ONLY/);
});

test('local play survives settlement outage and a node crash preserves confirmed state and ownership', async t => {
  const street = openStreet();
  t.after(() => street.close());
  const accounts = neighbourhoodAccounts(), trial = cloakTrial();
  const ref = trial.weaveAtWillow();
  accounts.settle(accounts.approve.bob('willow', 100));
  const before = accounts.state;
  const willow = await street.wake('willow', 'north');
  accounts.setOnline(false);
  assert.throws(() => accounts.settle(accounts.approve.willow('alice', 75)), /SETTLEMENT_OFFLINE/);
  await willow.play('lamp');
  const uncertain = willow.play('lamp');
  const lost = street.loseNode('north');
  await assert.rejects(uncertain, /NODE_OFFLINE/);
  await lost;
  await assert.rejects(street.wake('willow', 'north'), /NODE_OFFLINE/);
  const recovered = await street.wake('willow', 'south');
  assert.equal((await recovered.play('look')).lit, true);
  await assert.rejects(willow.play('lamp'), /STALE_SESSION/);
  assert.equal(trial.alice('willow', ref).guardSeesYou, false);
  assert.deepEqual(accounts.state, before);
  accounts.setOnline(true);
  accounts.settle(accounts.approve.willow('alice', 75));
  assert.equal(accounts.replay().balances.willow, 25);
});

test('the interactive walk can cross the street, revoke sharing and leave cleanly', () => {
  const output = execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/neighbourhood.mjs', import.meta.url)), '--play'], {
    input: 'mill\nshare\ntower\nmagic\nshare\nwillow\nquit\n', encoding: 'utf8', timeout: 15000
  });
  assert.match(output, /mill .*opaque wool .*soft chime .*guard sees Alice/);
  assert.match(output, /tower .*silver mantle .*Alice slips past the guard/);
  assert.match(output, /tower .*local clothes .*guard sees Alice/);
  assert.match(output, /willow .*midnight velvet .*Alice slips past the guard/);
});
