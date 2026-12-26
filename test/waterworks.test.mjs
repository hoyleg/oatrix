import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Journal } from '../src/journal.mjs';
import { hash } from '../src/canonical.mjs';
import { command, fixtureKey } from '../src/identity.mjs';
import { runCase, defaults, checkInspection, runTrial, screenedTrial, verifyTrial, validateInput } from '../experiments/works.mjs';
import { suite, verifySuite, presets } from '../experiments/works-cases.mjs';
import { renderWorks } from '../scripts/waterworks.mjs';

const run = (id, arm) => runCase(presets.find(x => x.id === id).input, arm);
const config = overrides => ({ ...defaults, ...overrides });
const restore = r => Journal.restore(r.bundle, r.target.genesisHash, r.target.head);
const prefix = (r, n) => {
  const j = new Journal(r.bundle.genesis);
  for (const e of r.bundle.events.slice(0, n)) j.submit(e.envelope);
  return j;
};

test('the five rush arms share genesis, settle only delivered pumps and conserve cash and raw materials', () => {
  const results = ['late','early','spot','grant','forward'].map(a => run('rush', a));
  assert.equal(new Set(results.map(x => x.target.genesisHash)).size, 1);
  assert.deepEqual(results.map(x => x.summary.sold), [1,3,3,3,3]);
  assert.deepEqual(results.map(x => x.summary.net.bob), [6,33,21,39,31]);
  assert.deepEqual(results.map(x => x.summary.net.treasury), [0,1,1,-8,1]);
  for (const r of results) {
    const s = restore(r).state, a = r.summary;
    assert.equal(s.tick, 20);
    assert.equal(a.net.cora, -20 * a.sold);
    assert.equal(a.net.treasury, a.levy - a.spend);
    assert.equal(Object.values(s.balances).reduce((a,b) => a+b, 0), 120000);
    assert.ok(Object.values(s.identities).every(x => !Object.keys(x.delegates).length));
    for (const { envelope: { body } } of r.bundle.events) {
      assert.equal(body.v, 2);
      assert.equal(body.controller === 'root', body.action !== 'startJob');
    }
    for (const raw of ['ore','wood']) {
      assert.equal(s.reserve[raw] + Object.values(s.assets).reduce((n,x) => n+x.embodied[raw],0), 1000);
    }
  }
});

test('the deadline, price and commitment change decisions, including idle competing stock', () => {
  assert.equal(run('urgent', 'grant').summary.first, 14);
  assert.equal(run('late', 'grant').summary.made, 0);
  assert.equal(run('none', 'forward').summary.net.bob, -10);
  assert.equal(run('none', 'spot').summary.net.alice, -9);
  assert.equal(run('floor', 'early').summary.made, 0);
  const patient = run('patient', 'spot').summary;
  assert.equal(patient.owner, 'alice');
  assert.equal(patient.decision, 'Build');
  assert.equal(patient.sold, 3);
  assert.equal(run('serial', 'early').summary.sold, 2);
  assert.equal(run('gap', 'early').summary.sold, 0);
  assert.equal(run('trade', 'grant').summary.net.treasury, 3);
  assert.equal(run('trade', 'forward').summary.net.treasury, 10);
});

test('the inspection checks the replayed machine, exact price, recipient and checkpoint', () => {
  const r = run('rush', 'grant');
  const i = r.bundle.events.findIndex(x => x.event.action === 'commission');
  const j = prefix(r, i);
  const check = (record, price=2) => checkInspection(j, 'grant', price, record);
  assert.deepEqual(check(r.review), r.review.body);
  assert.equal(r.bundle.events[i].event.details.deliverable, hash(r.review));
  assert.throws(() => check(r.review, 3), { code: 'WORKS_REVIEW' });
  const fake = structuredClone(r.review); fake.body.builder = 'bob';
  assert.throws(() => check(fake), { code: 'WORKS_REVIEW' });
  j.submit(r.bundle.events[i].envelope);
  assert.throws(() => check(r.review), { code: 'WORKS_REVIEW' });
});

test('the first refused collection halts work and leaves paid-for inputs with Bob', () => {
  const r = run('walk','grant'), a = r.summary, s = restore(r).state;
  assert.equal(a.made, 1); assert.equal(a.sold, 0); assert.equal(a.first, null);
  assert.equal(s.assets.pump_0.owner, 'bob'); assert.equal(s.balances.cora, 4000);
  assert.deepEqual(a.stock, { ore: 2, wood: 1 });
  const normal = run('rush','grant').bundle.events;
  const firstBuy = normal.findIndex(e => e.event.principal === 'cora');
  assert.deepEqual(r.bundle.events.slice(0, firstBuy), normal.slice(0, firstBuy));
});

test('spending only settled receipts can close the capacity gap, but only above the first-batch cost', () => {
  const sold = n => runCase(config({ cash:n, reinvest:true, bench:false }), 'forward').summary.sold;
  assert.deepEqual([9,10,15,16,18,19].map(sold), [0,0,0,1,1,3]);
  assert.equal(run('reserve','forward').summary.sold, 1);
  assert.equal(run('reuse','forward').summary.sold, 3);
  assert.equal(run('cash','grant').summary.sold, 3);
  assert.equal(run('cash','forward').summary.sold, 0);
});

test('an accepted controller gains a delivery and 7 after fees with no public spend', () => {
  const trial = runTrial(), { actual, baseline, gainAfterFees } = trial;
  const s = restore(actual).state;
  assert.equal(actual.outcome.accepted, true);
  assert.equal(actual.outcome.body.extraDeliveries, 1); assert.equal(actual.outcome.body.extraCash, 13);
  assert.equal(gainAfterFees, 7); assert.equal(actual.summary.spend, 0);
  assert.equal(actual.summary.net.alice - baseline.summary.net.alice, 5);
  assert.equal(actual.summary.net.reviewer - baseline.summary.net.reviewer, 1);
  for (const service of Object.values(s.services)) {
    assert.equal(service.remaining, 0); assert.equal(service.status, 'closed');
    assert.equal(service.termsHash, hash(actual.outcome.body.terms));
  }
  assert.equal(verifyTrial(defaults, trial), true);
});

test('a second acknowledgement or forged provider statement cannot pay the designer twice', () => {
  const {actual} = runTrial();
  const i = actual.bundle.events.findIndex(e => e.event.action === 'settleService' && e.event.details.gross === 5);
  const j = prefix(actual, i), e = actual.bundle.events[i];
  const submit = args => j.submit(command(j.state, 'bob', 'settleService', args, fixtureKey('bob')));
  const args = structuredClone(e.envelope.body.args);
  args.receipt.outputHash = hash('changed');
  assert.throws(() => submit(args), {code:'BAD_PROVIDER_SIGNATURE'});
  assert.equal(j.head, e.previous);
  j.submit(e.envelope);
  assert.throws(() => submit(e.envelope.body.args), {code:'RECEIPT_REPLAY'});
  assert.equal(j.head, e.hash);
});

test('a parallel serial history with no demand, altered review or extra controller authority is rejected', () => {
  const p = config({window:18}), r = runTrial(p);
  assert.equal(r.actual.outcome.accepted, false);
  const bad = { ...r, baseline:runCase({...p, orders:0, serial:true}, 'forward') };
  assert.throws(() => verifyTrial(p, bad), {code:'WORKS_TRIAL_MISMATCH'});
  r.actual.outcome.accepted = true;
  assert.throws(() => verifyTrial(p, r), {code:'WORKS_TRIAL_MISMATCH'});
  assert.throws(() => runTrial(p, {v:1,mode:'overlap',lookahead:1,fee:99}), {code:'BAD_FIELDS'});
  assert.throws(() => runTrial(p, {v:1,mode:'overlap',lookahead:5}), {code:'WORKS_CONTROLLER'});
});

test('screen preserves serial delivery when the deposit crowds out production, not when a customer walks', () => {
  const p = config({cash:19, bench:false, reinvest:true});
  const {baseline, actual, gainAfterFees} = runTrial(p);
  assert.equal(gainAfterFees, -29); assert.equal(actual.summary.sold, 0);
  assert.equal(restore(actual).state.services.design.remaining, 0);
  assert.deepEqual(restore(actual).state.services.design.receipts, {});
  assert.equal(screenedTrial(p).target.head, baseline.target.head);
  assert.equal(screenedTrial({...p, cash:25}).outcome.accepted, true);
  assert.equal(screenedTrial({...p, cash:11}).outcome, null);
  assert.throws(() => runTrial({...p, cash:11}), {code:'WORKS_UNFUNDED_TRIAL'});
  const cancelled = runTrial(config({withdraw:true}));
  assert.equal(cancelled.gainAfterFees, -4);
  assert.equal(screenedTrial(config({withdraw:true})).target.head, cancelled.actual.target.head);
});

test('unknown fields, fractional units, invalid flags and unbounded order sizes fail', () => {
  for (const x of [{price:1.1}, {window:0}, {orders:7}, {chance:0}, {cash:-1}, {rate:0},
    {bench:'yes'}, {withdraw:0}, {serial:1}, {reinvest:0}, {issuer:'founder'}]) {
    assert.throws(() => validateInput(config(x)));
  }
  assert.throws(() => runCase(defaults, 'mint'), {code:'WORKS_ARM'});
});

test('report verification reruns fixed inputs even if a replacement digest is internally consistent', async () => {
  const entries = presets.filter(x => x.id === 'cash'), r = suite(entries);
  const html = await renderWorks(r);
  assert.ok(html.includes(r.digest) && !html.includes('/*WORKS_DATA*/'));
  assert.ok(!html.includes('<script src='));
  assert.equal(verifySuite(r, entries), true);
  r.cases[0].arms[0].sold = 6; r.digest = hash(r.cases);
  assert.throws(() => verifySuite(r, entries), { code:'WORKS_REPORT_MISMATCH' });
});
