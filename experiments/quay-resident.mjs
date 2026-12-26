/** A local, keyless adviser. Replay one workshop's direct observations to
 * rebuild its two Beta posteriors. No mutable state crosses decisions. */
import { demand, fields, identifier, integer } from '../src/canonical.mjs';

export function choose(input) {
  fields(input, ['owner', 'caution', 'history', 'bids']);
  const { owner, caution, history, bids } = input;
  demand(owner === 'bob' || owner === 'dara', 'QUAY_OWNER');
  integer(caution, 0, 100);
  demand(Array.isArray(history) && history.length <= 32, 'QUAY_HISTORY');
  demand(Array.isArray(bids) && bids.length <= 128, 'QUAY_BIDS');

  const counts = { marsh: [3, 1], ridge: [3, 1] }, seen = new Set();
  function context({ id, customer }) {
    identifier(id);
    demand(!seen.has(id), 'QUAY_DUPLICATE');
    seen.add(id);
    demand(customer === 'marsh' || customer === 'ridge', 'QUAY_CUSTOMER');
    return counts[customer];
  }
  for (const event of history) {
    fields(event, ['id', 'customer', 'honoured']);
    demand(typeof event.honoured === 'boolean', 'QUAY_OUTCOME');
    context(event)[event.honoured ? 0 : 1]++;
  }

  const scores = [];
  let choice = null, best = 0;
  for (const bid of bids) {
    fields(bid, ['id', 'customer', 'gain', 'loss']);
    const [yes, no] = context(bid);
    const gain = integer(bid.gain, 0, 100_000), loss = integer(bid.loss, 0, 100_000);
    // Caution doubles the loss weight at its maximum. Use counts directly.
    // The probability shown in basis points has no effect on the decision.
    const total = BigInt(yes + no);
    const probability = Number(10_000n * BigInt(yes) / total);
    const weighted = 100 * yes * gain - (100 + caution) * no * loss;
    const score = Number(10_000n * BigInt(weighted) / total); // millionths of a minor U
    scores.push({ id: bid.id, probability, score });
    if (score > best) { best = score; choice = bid.id; }
  }
  const reason = !scores.length ? 'No feasible bids.' : choice === null ?
    'No bid covers the estimated risk of refusal.' : 'Highest positive margin after allowing for refusal risk.';
  return { choice, scores, reason };
}
