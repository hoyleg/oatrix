import { clone, demand, fields, integer } from '../src/canonical.mjs';
import { choose } from './quay-resident.mjs';
import { timetable } from './quay-design.mjs';

export const shops = Object.freeze(['bob','dara']);
export const towns = Object.freeze(['marsh','ridge']);
export const standard = Object.freeze({ weather:'seasonal', funding:'cash', cash:24,
  access:'both', design:true, learning:true, refusal:'none', bob:20, dara:55, ceiling:24, maxLoss:24, service:0 });
export function parameters(x) {
  fields(x, Object.keys(standard));
  demand(['both','bob','dara'].includes(x.access) && ['seasonal','rain','dry'].includes(x.weather) && ['cash','deposit','advance'].includes(x.funding) &&
    ['none','first','repeat'].includes(x.refusal), 'MILLS_CASE');
  demand(typeof x.design === 'boolean' && typeof x.learning === 'boolean','MILLS_FLAG');
  integer(x.cash,0,100); integer(x.bob,0,100); integer(x.dara,0,100); integer(x.ceiling,6,50); integer(x.maxLoss,0,24); integer(x.service,0,6);
  return clone(x);
}

// Only physical inputs are scheduled. There is no order list, assignment to
// workshops, required sale, preselected technology or positive outcome.
const climate = {
  marsh:{ use:[12,13,12,14,10,11], rain:[2,0,3,1,4,2] },
  ridge:{ use:[11,14,10,13,14,12], rain:[1,1,2,2,0,1] }
};
export function demandFor(id, round, start, active, budget, p) {
  const c = climate[id], need = c.use[round-1];
  const rain = p.weather === 'rain' ? 16 : p.weather === 'dry' ? 0 : c.rain[round-1];
  const deficit = Math.max(0, need + 2 - (start + rain + 4 * active));
  const price = Math.min(p.ceiling, 11 + deficit);
  const request = Math.min(3, Math.ceil(deficit/4), Math.floor(budget/price));
  return { id, start, need, rain, active, request, price, received:0, budget };
}
// Only the observed shortfall without this shipment is eligible. Unused
// capacity, stored surplus and next-round output receive no service fee.
export function useful(town, units) {
  return Math.min(4*units,Math.max(0,town.need-town.start-town.rain-4*town.active));
}
export function settleWater(town) {
  const available = town.start + town.rain + 4 * (town.active + town.received);
  const shortage = Math.max(0, town.need-available), end = Math.min(8, Math.max(0,available-town.need));
  const spill = Math.max(0,available-town.need-end);
  demand(available === town.need-shortage+end+spill, 'MILLS_WATER');
  return { ...town, shortage, end, spill };
}

function net(s, payer, gross) {
  return gross - Math.floor((gross * s.levyBps + (s.levyRemainders[payer] ?? 0)) / 10000);
}
export function stock(s, who) {
  return Object.keys(s.assets).filter(k => s.assets[k].kind==='pump' && s.assets[k].owner===who && !s.assets[k].locked).sort();
}
// Working capital must cover all admissions before collection. The buyer
// can prepay at most 8. The bank can advance up to 8 per contract, with
// one extra unit due only from the proceeds of a successful sale.
export function scheduleFor(make, mode, lookahead, returned) {
  const overlap=mode==='overlap' ? 3*lookahead : 0;
  if (!returned) return timetable(make,overlap);
  // Recovered sets are already in inventory. Forge those first and
  // overlap extraction only if the owner acquired the scheduling design.
  const jobs=[];
  let finish=0;
  for (let n=0;n<make;n++) {
    if (n>=returned) {
      const start=finish-overlap;
      for (const [offset,kind] of ['ore','ore','wood'].entries())
        jobs.push({start:start+offset,duration:1,kind,n});
      finish=start+3;
    }
    jobs.push({start:finish,duration:3,kind:'pump',n});
    finish+=3;
  }
  return {jobs,finish};
}

export function optionsFor({s, owner, round, district, terms, owns, p, cycle=null}) {
  const plans = [], held = stock(s,owner);
  const mill=cycle?.mills[owner];
  if (mill?.closed) return plans;
  for (const d of district) for (let units=1; units<=d.request; units++) {
    const make = Math.max(0, units - held.length);
    if (mill && make>mill.wear) continue;
    // A spent pump supplies exactly one set of inputs. Only one supplier
    // can win a town, so two accepted plans cannot buy the same pump.
    const returns=cycle?.buyback ? stock(s,d.id)
      .filter(asset=>!cycle.active[d.id].includes(asset) &&
        (!cycle.eligible || cycle.eligible.includes(asset))).slice(0,make) : [];
    for (const mode of ['serial','overlap']) {
      if (mode === 'overlap' && (!p.design || (p.access!=='both' && p.access!==owner) || make < 3)) continue;
      if (mode==='overlap' && returns.length>=2) continue; // serial already fits three
      const timing=scheduleFor(make,mode,terms.program.lookahead,returns.length);
      if (timing.finish > 12) continue;
      const fee = mode==='overlap' && !owns ? terms.price : 0;
      const provider = owner==='bob' ? 'host_a' : 'host_b';
      const cost=timing.jobs.reduce((n,j)=>n+j.duration*s.executionProviders[provider].pricePerTick,0)
        + fee + returns.length*(cycle?.returnPrice??1);
      const short = Math.max(0,cost-s.balances[owner]);
      if (short>8 || (short && p.funding==='cash')) continue;
      const funding = short ? p.funding : 'cash';
      let advance = short;
      if (funding==='deposit') {
        while (advance<=8 && net(s,d.id,advance)<short) advance++;
        if (advance>8 || advance>=d.price) continue;
      }
      const loan = funding==='advance' ? advance : 0;
      const bonus = p.service * useful(d,units);
      const gross = units*d.price + bonus;
      if (gross > d.budget) continue;
      const gain = net(s,d.id,gross) - cost - (loan ? 1 : 0);
      const loss = cost - loan - (funding==='deposit' ? net(s,d.id,advance) : 0);
      // No option can enlarge the owner's downside limit or pledge stock
      // beyond what is actually available at this head.
      if (gain<=0 || loss>p.maxLoss || loss<0) continue;
      plans.push({ id:'r'+round+'_'+owner+'_'+d.id+'_'+units, customer:d.id, units, price:d.price, mode,
        funding, fee, ...(mill ? {forge:mill.forge,returns,...(returns.length ? {returnPrice:cycle.returnPrice}: {})} : {}), ...(bonus ? {bonus} : {}), provider, cost, advance, make, held:held.slice(0,units), gain, loss });
    }
  }
  return plans;
}

export function pick({owner,p,history,options}) {
  const bids = options.map(({id,customer,gain,loss})=>({id,customer,gain,loss}));
  const prediction = choose({owner,caution:p[owner],history:p.learning ? history : [],bids});
  // Only a prepriced, owner-admissible ID may leave the planning stage.
  const selected = options.find(o=>o.id===prediction.choice) ?? null;
  demand(selected!==null || prediction.choice===null, 'MILLS_NOT_OFFERED');
  const scores = options.map((o,i)=>({ ...o, ...prediction.scores[i] }));
  return { selected, scores, reason:prediction.reason };
}

// Workshops bid simultaneously. Where both want the same contract, prefer
// more deliveries, then rotate first refusal. The loser gets a second choice.
export function clearMarket(input) {
  const [left,right] = shops.map(owner => pick(input[owner]));
  const decisions = {bob:left,dara:right};
  if (left.selected && left.selected.customer===right.selected?.customer) {
    const winner = left.selected.units === right.selected.units ?
      (input.bob.round%2 ? 'bob':'dara') : left.selected.units > right.selected.units ? 'bob':'dara';
    const loser = winner === 'bob' ? 'dara':'bob';
    const alt = pick({...input[loser],options:input[loser].options.filter(o=>o.customer!==left.selected.customer)});
    decisions[loser].selected=alt.selected;
    decisions[loser].reason='Lost the first bid to ' + winner + '. ' + (alt.selected ? 'Took the next viable order.' : alt.reason);
  }
  return decisions;
}
