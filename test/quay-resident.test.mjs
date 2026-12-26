import test from 'node:test';
import assert from 'node:assert/strict';
import { choose } from '../experiments/quay-resident.mjs';
import { canonical } from '../src/canonical.mjs';

const bid = (id, gain, loss, customer = 'marsh') => ({ id, gain, loss, customer });
const event = (id, honoured, customer = 'marsh') => ({ id, honoured, customer });
const view = (changes = {}) => ({
  owner: 'bob', caution: 25, history: [], bids: [bid('rush', 30, 18), bid('thin', 2, 18)], ...changes
});

test('the prior prices both outcomes and a resident can decline all work', () => {
  const { choice, scores } = choose(view());
  assert.equal(choice, 'rush');
  assert.deepEqual(scores, [
    { id: 'rush', probability: 7500, score: 16_875_000 },
    { id: 'thin', probability: 7500, score: -4_125_000 }
  ]);
  assert.equal(choose(view({ bids: [] })).choice, null);
  assert.equal(choose(view({ bids: [bid('thin', 2, 18)] })).choice, null);
  assert.equal(choose(view({ caution: 0, bids: [bid('flat', 6, 18)] })).choice, null);
});

test('a refusal changes the preferred customer, with no spillover to the other customer or shop', () => {
  const bids = [bid('mill', 10, 18), bid('press', 9, 18, 'ridge')];
  const initial = choose(view({ bids }));
  assert.equal(initial.choice, 'mill');
  const input = view({ bids, history: [event('prior', false)] });
  const before = canonical(input), after = choose(input);
  assert.equal(after.choice, 'press');
  assert.equal(after.scores[0].probability, 6000);
  assert.deepEqual(after.scores[1], initial.scores[1]);
  assert.equal(canonical(input), before);
  assert.deepEqual(choose(JSON.parse(before)), after);
  assert.deepEqual(choose(view({ owner: 'dara', bids })), initial);
});

test('direct evidence can reopen a declined route while owner caution remains fixed', () => {
  const bids = [bid('pumps', 9, 20)];
  assert.equal(choose(view({ bids })).choice, 'pumps');
  assert.equal(choose(view({ bids, caution: 100 })).choice, null);
  const history = [event('a', false)];
  assert.equal(choose(view({ bids, history })).choice, null);
  history.push(event('b', true), event('c', true), event('d', true));
  assert.equal(choose(view({ bids, history })).choice, 'pumps');
});

test('exact arithmetic breaks a near-zero tie correctly and exact ties use supplied order', () => {
  const history = [event('a', true), event('b', false)];
  const bids = [bid('second', 49_999, 99_997), bid('first', 49_999, 99_997)];
  // 2/3 yields +1/3. Using 6666 basis points to score instead would lose money.
  const result = choose(view({ bids, history, caution: 0 }));
  assert.equal(result.scores[0].probability, 6666);
  assert.equal(result.scores[0].score, 333333);
  assert.equal(result.choice, 'second');
});

test('bounded histories and bids reject duplicate evidence, injected outcomes and invalid amounts', () => {
  const history = Array.from({ length: 32 }, (_, i) => event('e' + i, false));
  const bids = Array.from({ length: 128 }, (_, i) => bid('b' + i, 100_000, 100_000));
  const report = choose(view({ history, bids, caution: 100 }));
  assert.equal(report.choice, null);
  assert.equal(report.scores.length, 128);
  canonical(report);
  for (const changes of [
    { owner: 'founder' }, { caution: 101 }, { caution: -1 }, { history: [...history, event('more', true)] },
    { history: [event('a', true), event('a', false)] }, { history: [event('rush', true)] },
    { history: [event('a', 'false')] }, { history: [event('a', true, 'stranger')] },
    { history: [{ ...event('a', true), witnesses: 100 }] }, { bids: [...bids, bid('extra', 1, 0)] },
    { bids: [bids[0], bids[0]] }, { bids: [bid('bad', 1.1, 0)] }, { bids: [bid('bad', -1, 1)] },
    { bids: [bid('bad', 100_001, 0)] }, { bids: [bid('bad', 1, -1)] },
    { bids: [{ ...bids[0], command: 'transfer' }] }, { winner: 'rush' }
  ]) assert.throws(() => choose(view(changes)), { name: 'RuleError' });
});
