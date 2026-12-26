/** A workshop's capital adviser. It sees a single completed season and a
 * current quote. Its recommendation cannot spend money or authorise work. */
import { demand, fields, integer } from '../src/canonical.mjs';

// The offline reader embeds this self-contained factory and the same
// three integer/shape checks. There are no host or ledger capabilities.
export function capitalPlanner(demand, fields, integer) {
  const reserve = 6;
  const fullLife = 18;

  function contribution(margin, volume, units) {
    if (!volume) return 0;
    const gross = BigInt(margin) * BigInt(units), count = BigInt(volume);
    // Round fractional gains down and fractional losses away from zero.
    return Number((gross < 0n ? gross - count + 1n : gross) / count);
  }

  function best(options) {
    // Closing is worth zero. Tied positive forecasts favour liquidity, then
    // the less invasive action in the order keep, repair, rebuild.
    let result = options.find(o => o.choice === 'close');
    for (const o of options) {
      if (o.eligible && (o.forecast > result.forecast ||
          (o.forecast === result.forecast && o.cost < result.cost))) result = o;
    }
    return result;
  }

  function score(input, cash, wear, seasons) {
    const { fixed, repair, rebuild, volume, margin } = input;
    const rows = [
      ['keep', fixed, wear],
      ['repair', fixed + repair, Math.min(fullLife, wear + 6)],
      ['rebuild', fixed + rebuild, fullLife]
    ].map(([choice, cost, wearAfter]) => {
      const eligible = wearAfter > 0 && cash >= cost + reserve;
      const units = Math.min(volume, wearAfter);
      const row = { choice, cost, wearAfter, eligible, units, first: null, forecast: null, next: null };
      if (!eligible) return row;
      row.first = contribution(margin, volume, units) - cost;
      row.forecast = row.first;
      if (seasons === 2) {
        const next = best(score(input, cash + row.first, wearAfter - units, 1));
        row.next = next.choice;
        row.forecast += next.forecast;
      }
      return row;
    });
    rows.push({ choice: 'close', cost: 0, wearAfter: wear, eligible: true, units: 0,
      first: 0, forecast: 0, next: null });
    return rows;
  }

  function decide(input) {
    fields(input, ['cash', 'wear', 'volume', 'margin', 'fixed', 'repair', 'rebuild', 'strategy']);
    const { cash, wear, volume, margin, fixed, repair, rebuild, strategy } = input;
    integer(cash, 0, 120_000);
    integer(wear, 0, fullLife);
    integer(volume, 0, fullLife);
    integer(margin, -500, 2000);
    integer(fixed, 0, 100);
    integer(repair, 1, 100);
    integer(rebuild, 2, 200);
    demand(['plan', 'short', 'replace'].includes(strategy), 'VALLEY_STRATEGY');

    const options = score(input, cash, wear, strategy === 'plan' ? 2 : 1);
    let selected, reason;
    if (strategy === 'replace') {
      const find = action => options.find(o => o.choice === action && o.eligible);
      selected = (volume > wear && find('rebuild')) || find('keep') || find('close');
      reason = selected.choice === 'rebuild' ? 'Last season’s output exceeds the remaining forge life.' :
        selected.choice === 'keep' ? (volume > wear ? 'A new forge would leave too little working cash.' :
          'The remaining forge life covers last season’s output.') :
          'The replacement rule has no funded way to keep producing.';
    } else {
      selected = best(options);
      if (selected.choice !== 'close') {
        reason = strategy === 'plan' ? 'Highest projected cash gain over two seasons.' :
          'Highest projected cash gain this season.';
      } else if (!options.some(o => o.choice !== 'close' && o.eligible)) {
        reason = 'No trading option leaves a working forge and six units of cash.';
      } else {
        reason = volume === 0 ? 'No new pumps were made last season to support a sales forecast.' :
          'No affordable trading option forecasts a positive cash gain.';
      }
    }
    const { choice, cost, wearAfter, forecast } = selected;
    return { choice, cost, wearAfter, forecast, reason, options };
  }
  return decide;
}
export const decide=capitalPlanner(demand,fields,integer);
