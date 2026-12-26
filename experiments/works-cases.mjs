import { defaults, runCase, runTrial, screenedTrial, strategies, validateInput } from './works.mjs';
import { demand, hash } from '../src/canonical.mjs';

const catalogue = [
  ['rush', 'The rush order', 'Cora needs three pumps. Bob can mine the next batch while the forge runs. Compare waiting with building ahead.', {}],
  ['serial', 'One job at a time', 'Same order and equipment. The controller now waits for every job to finish before starting another.', { serial: true }],
  ['cash', 'Eleven units to start', 'Bob has 11 minor U and no bench. Compare a grant with a private order when each delivery can fund the next batch.', { bench: false, cash: 11, reinvest: true }],
  ['reserve', 'Cash held in reserve', 'With 19 minor U, Bob sets aside the entire production bill before accepting work. No borrowing or reuse of receipts.', { bench: false, cash: 19 }],
  ['reuse', 'Reuse each payment', 'Same starting cash of 19. Bob can use settled receipts from earlier pumps to fund later jobs. Cora still pays only on delivery.', { bench: false, cash: 19, reinvest: true }],
  ['funded', 'Room for both fees', 'Bob starts with 25 minor U. After taking delivery, he has room for the six-unit escrow and the first overlapping batch.', { bench: false, cash: 25, reinvest: true }],
  ['gap', 'No workbench', 'Bob can extract ore and wood but cannot build a forge. Alice has a workbench and can sell him one.', { bench: false }],
  ['thin', 'A marginal order', 'Cora offers just enough to cover some routes. The price of standby capacity matters.', { price: 9 }],
  ['excluded', 'A new entrant', 'Bob lacks a workbench and Cora pays only 9 per pump. Look at Bob’s final cash as well as deliveries.', { price: 9, bench: false }],
  ['patient', 'Time to build', 'A six-tick extension lets Bob build on demand and still deliver all three pumps.', { window: 18 }],
  ['urgent', 'One delivery slot', 'The first possible delivery on a ready forge is exactly at the deadline.', { window: 6 }],
  ['late', 'Impossible deadline', 'Even an existing forge needs three ticks of extraction and three ticks of fabrication.', { window: 5 }],
  ['none', 'No customer', 'The order never arrives. Readiness spending has already happened. Nobody buys a pump.', { orders: 0 }],
  ['walk', 'Cora walks away', 'At the first handover Cora refuses to pay. Bob stops. Completed stock and any inputs mined ahead stay with him.', { withdraw: true }],
  ['slump', 'Expensive capacity', 'Execution costs triple. A forge now costs 24 to make. Each pump needs another 18.', { rate: 3 }],
  ['sure', 'A confident seller', 'Alice prices as if a sale were certain. The actual order is unchanged.', { chance: 100 }],
  ['doubt', 'A cautious seller', 'Alice expects only a one-in-five chance of selling. Bob decides against the resulting ask if another route pays better.', { chance: 20 }],
  ['large', 'A large contract', 'Cora offers 100 per pump. Compare total levies with the extra revenue caused by the commission.', { orders: 6, price: 100, window: 21 }],
  ['floor', 'Below running cost', 'Cora offers less than the execution cost of a single pump. Holding a machine does not oblige Bob to run it.', { price: 5 }],
  ['single', 'One small order', 'Bob can buy privately or build when the order arrives. Is either worth doing for one pump?', { orders: 1, price: 15 }],
  ['trade', 'A profitable exception', 'A high-value rush order with six ticks available. Compare what the treasury receives with what it would have received anyway.', { window: 6, price: 500, chance: 1, bench: false }],
  ['scarce', 'Cautious, with no bench', 'A one-in-five sale forecast and a missing workbench leave Bob dependent on Alice.', { chance: 20, bench: false }]
];
export const presets = Object.freeze(catalogue.map(([id, title, note, changes]) =>
  Object.freeze({ id, title, note, input: Object.freeze(validateInput({ ...defaults, ...changes })) })));

export function compare(entry) {
  const { id, title, note, input } = entry;
  const outcomes = strategies.map(arm => runCase(input, arm));
  demand(new Set(outcomes.map(x => x.target.genesisHash)).size === 1, 'WORKS_UNEQUAL_GENESIS');
  const arms = outcomes.map(x => x.summary);
  const [late, early, spot, grant, forward] = arms;
  const extraVsSpot = grant.sold - spot.sold;
  const extraVsBest = grant.sold - Math.max(late.sold, early.sold, spot.sold, forward.sold);
  const cashFloor = Math.max(0, ...[late, early, spot, forward]
    .filter(a => a.net.alice >= 0 && a.net.bob >= 0).map(a => a.sold));
  const protectedRun = screenedTrial(input);
  const screen = { skip: protectedRun.skip, head: protectedRun.target.head, net: protectedRun.summary.net.bob, sold: protectedRun.summary.sold };
  let trial = null;
  if (forward.owner === 'bob' && input.cash >= forward.ask + 6) {
    const { baseline, actual, gainAfterFees } = runTrial(input);
    demand(protectedRun.target.head === (screen.skip ? baseline : actual).target.head, 'WORKS_SCREEN');
    const { body, accepted } = actual.outcome;
    trial = { before: baseline.summary.net.bob, after: actual.summary.net.bob, gainAfterFees,
      serialSold: body.serial.delivered, proposedSold: body.proposed.delivered, accepted,
      review: body.terms.reviewFee, paid: accepted ? body.terms.fee : 0, released: accepted ? 0 : body.terms.fee,
      extraCash: body.extraCash, serialHead: baseline.target.head, settledHead: actual.target.head };
  }
  return { id, title, note, input, arms, trial, screen, effects: { extraVsSpot, extraVsBest, cashFloor,
    treasuryVsSpot: grant.net.treasury - spot.net.treasury } };
}
export function suite(entries = presets) {
  const cases = entries.map(compare);
  return { version: 'oatrix-waterworks-1', cases, digest: hash(cases) };
}

export function verifySuite(supplied, entries = presets) {
  demand(hash(supplied) === hash(suite(entries)), 'WORKS_REPORT_MISMATCH');
  return true;
}
