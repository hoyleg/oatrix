import test from 'node:test';
import assert from 'node:assert/strict';
import { canonical } from '../src/canonical.mjs';
import { decide } from '../experiments/valley-capital.mjs';

const quote = changes => ({
  cash: 80, wear: 1, volume: 9, margin: 54, fixed: 18, repair: 22,
  rebuild: 46, strategy: 'plan', ...changes
});
const row = (report, action) => report.options.find(o => o.choice === action);

test('a second season can justify investing despite an immediate loss', () => {
  const input = Object.freeze(quote());
  const plan = decide(input);
  assert.deepEqual([plan.choice, plan.cost, plan.wearAfter, plan.forecast], ['rebuild', 64, 18, 26]);
  assert.deepEqual(row(plan, 'rebuild'), {
    choice: 'rebuild', cost: 64, wearAfter: 18, eligible: true, units: 9,
    first: -10, forecast: 26, next: 'keep'
  });
  assert.equal(row(plan, 'repair').next, 'close');
  const short = decide(quote({ strategy: 'short' }));
  assert.deepEqual([short.choice, short.cost, short.wearAfter, short.forecast], ['repair', 40, 7, 2]);
  assert.ok(short.options.every(o => o.next === null));
  assert.deepEqual(decide(JSON.parse(canonical(input))), plan);
});

test('the reserve is required before production, even with an optimistic forecast', () => {
  const just = decide(quote({ cash: 70 }));
  assert.equal(just.choice, 'rebuild');
  const tight = decide(quote({ cash: 69 }));
  assert.equal(tight.choice, 'repair');
  assert.equal(row(tight, 'rebuild').eligible, false);
  assert.equal(row(tight, 'rebuild').forecast, null);
  assert.equal(decide(quote({ wear: 0, cash: 45, margin: 2000 })).choice, 'close');
  assert.equal(decide(quote({ wear: 0, cash: 46, margin: 2000 })).choice, 'repair');
  assert.equal(row(decide(quote({ wear: 17 })), 'repair').wearAfter, 18);
});

test('zero observed production, a loss or a zero return can trigger voluntary closure', () => {
  for (const strategy of ['plan', 'short']) {
    for (const change of [{ volume: 0, margin: 2000 }, { margin: -500 }, { wear: 18, margin: 18 }]) {
      const input = quote({ ...change, strategy });
      const p = decide(input);
      assert.deepEqual([p.choice, p.cost, p.wearAfter, p.forecast], ['close', 0, input.wear, 0]);
    }
  }
  const rounded = decide(quote({ margin: -1 }));
  assert.equal(row(rounded, 'keep').first, -19);
  assert.equal(row(rounded, 'close').next, null);
  canonical(decide(quote({ wear: 0, margin: -1, fixed: 0 })));
});

test('the replacement benchmark can knowingly take losses or fall back to the remaining forge', () => {
  const rule = changes => decide(quote({ strategy: 'replace', ...changes }));
  assert.deepEqual([rule().choice, rule().forecast], ['rebuild', -10]);
  assert.equal(rule({ cash: 69 }).choice, 'keep');
  assert.equal(rule({ cash: 69, wear: 0 }).choice, 'close');
  assert.equal(rule({ wear: 9, margin: -1 }).choice, 'keep');
  assert.equal(rule({ wear: 9, cash: 23 }).choice, 'close');
  assert.equal(rule({ volume: 0 }).choice, 'keep');
});

test('the owner keeps liquidity at a positive tie, and a forecast cannot commit future work', () => {
  const tie = decide(quote({ strategy: 'short', wear: 3, volume: 4, margin: 40, repair: 10 }));
  assert.equal(row(tie, 'keep').forecast, row(tie, 'repair').forecast);
  assert.equal(tie.choice, 'keep');
  const next = row(decide(quote()), 'rebuild').next;
  assert.equal(next, 'keep');
  assert.equal(decide(quote({ cash: 16, margin: 0, volume: 0, wear: 18 })).choice, 'close');
});

test('two-season forecasts agree with direct enumeration of dated cash and wear constraints', () => {
  const project = (q, cash, wear) => [
    [q.fixed, wear], [q.fixed + q.repair, Math.min(18, wear + 6)], [q.fixed + q.rebuild, 18]
  ].filter(([cost, life]) => life && cash - cost >= 6).map(([cost, life]) => {
    const made = Math.min(q.volume, life);
    const income = q.volume ? Math.floor(q.margin * made / q.volume) : 0;
    return [cash + income - cost, life - made];
  });
  for (const cash of [0, 24, 45, 46, 70, 120_000]) for (const wear of [0, 1, 9, 18]) {
    for (const volume of [0, 6, 11, 18]) for (const margin of [-500, 0, 31, 67, 2000]) {
      const q = quote({ cash, wear, volume, margin });
      const balances = [cash];
      for (const [after, life] of project(q, cash, wear)) {
        balances.push(after);
        for (const [end] of project(q, after, life)) balances.push(end);
      }
      const plan = decide(q);
      assert.equal(plan.forecast, Math.max(...balances) - cash);
      assert.ok(plan.choice === 'close' || plan.cost + 6 <= cash);
      canonical(plan);
    }
  }
});

test('quotes reject unbounded or non-integer fields, future demand and instructions', () => {
  for (const changes of [
    { cash: -1 }, { cash: 120_001 }, { fixed: 101 }, { wear: 19 }, { volume: -1 },
    { volume: 19 }, { margin: -501 }, { margin: 2001 }, { repair: 0 }, { repair: 101 },
    { rebuild: 1 }, { rebuild: 201 }, { fixed: 0.1 }, { volume: -0 }, { wear: '6' },
    { strategy: 'always' }, { nextOrders: 6 }, { command: 'transfer' }
  ]) assert.throws(() => decide(quote(changes)), { name: 'RuleError' });
});
