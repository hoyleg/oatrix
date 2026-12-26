/**
 * The Waterworks. A bounded, counterfactual trade experiment over the unchanged
 * v3 reducer. Everything after genesis, including every clock tick, is signed.
 * Policies choose commands. They cannot credit an account or assign a machine.
 */
import { hash, hashBytes, clone, fields, demand, integer } from '../src/canonical.mjs';
import { Journal } from '../src/journal.mjs';
import { workMandateGenesis, recipeHash } from '../src/industrial-genesis.mjs';
import { fixtureKey, publicKey, signPayload, verifyPayload } from '../src/identity.mjs';
import { PortableSigner } from '../src/local-signer.mjs';
import { assertInvariants } from '../src/world.mjs';

export const defaults = Object.freeze({ orders: 3, price: 20, window: 12, chance: 50, bench: true, rate: 1, withdraw: false, serial: false, cash: 6000, reinvest: false });
export const strategies = Object.freeze(['late', 'early', 'spot', 'grant', 'forward']);
const OPEN = 8;
const REVIEW = 1;
const pump = {
  v: 1, id: 'pump', revision: 1, label: 'Water pump', duration: 3, machineClass: 'forge',
  inputs: { ore: 2, wood: 1 }, output: { type: 'asset', kind: 'pump', machineClass: null,
    content: hashBytes(Buffer.from('Oatrix pump fixture v1. Two ore, one wood. No physical performance claim.\n')) }
};
export function validateInput(p) {
  fields(p, Object.keys(defaults));
  integer(p.orders, 0, 6); integer(p.price, 1, 500); integer(p.window, 1, 30);
  integer(p.chance, 1, 100); integer(p.rate, 1, 5);
  integer(p.cash, 0, 6000);
  demand(typeof p.reinvest === 'boolean' && typeof p.bench === 'boolean' && typeof p.withdraw === 'boolean' && typeof p.serial === 'boolean', 'WORKS_FLAGS');
  return clone(p);
}
function genesis(p) {
  const s = workMandateGenesis();
  s.world = 'oatrix-works-v1';
  // A separate customer has its own initial spending capacity, never receives
  // commission money, and cannot rely on the sale proceeds of an earlier pump.
  s.identities.cora = { ...clone(s.identities.bob), publicKey: publicKey(fixtureKey('cora')) };
  s.inventory.cora = { ore: 0, wood: 0 };
  s.balances.bob = p.cash; s.balances.cora = 4000;
  s.balances.founder += 6000 - p.cash; // Idle sink for the unallocated endowment.
  if (!p.bench) {
    const { embodied } = s.assets.bob_workbench;
    for (const raw of ['ore', 'wood']) s.reserve[raw] += embodied[raw];
    delete s.assets.bob_workbench;
  }
  s.executionProviders.host_a.pricePerTick = p.rate;
  s.executionProviders.host_b.pricePerTick = p.rate + 1;
  return s;
}
const key = name => fixtureKey(name);
const netOfLevy = (gross, bps) => gross - Math.floor(gross * bps / 10000);
function quote(p, arm, bps) {
  // Bob has zero levy carry at the first purchase. Price in the chance of
  // remaining unsold, targeting one minor U above costs in expectation.
  const chance = arm === 'forward' ? 100 : p.chance;
  const cost = arm === 'grant' ? 0 : OPEN * p.rate + REVIEW;
  let ask = 1;
  while (netOfLevy(ask, bps) * chance < 100 * (cost + 1)) ask++;
  return ask;
}

/** Policy planner. No realised withdrawal, future order volume or ledger keys
 * enter the readiness decision. At tick 8 a firm quote and demand become visible.
 * Pre-fund all jobs unless settled proceeds may finance later batches.
 */
export function chooseRoute({ orders, price, window, rate, bench, serial, reinvest }, { own, ask, available, bps }) {
  const choices = [{ route: 'Decline', units: 0, cash: 0, first: null }];
  const consider = (route, first, fixed) => {
    for (let n = 1; n <= orders && first + (serial ? 6 : 3) * (n - 1) <= window; n++) {
      const cost = fixed + 6 * rate * n;
      // One batch may be in raw inventory before the previous one sells.
      // Check the peak cash requirement before each handover, including carry.
      let capital = cost;
      if (reinvest) {
        capital = fixed;
        for (let k = 1; k <= n; k++) {
          const ahead = k < n && !serial ? 3 * rate : 0;
          capital = Math.max(capital, fixed + 6 * rate * k + ahead - netOfLevy(price * (k - 1), bps));
        }
      }
      if (capital <= available) choices.push({ route, units: n, cash: netOfLevy(price * n, bps) - cost, first });
    }
  };
  if (own) consider('Use own forge', 6, 0);
  else {
    if (bench) consider('Build', serial ? 14 : 12, 8 * rate);
    if (ask !== null) consider('Buy', 6, ask);
  }
  // Do not spend on zero margin. Otherwise prefer more output, then earlier
  // delivery. Array order breaks an exact tie deterministically.
  const pick = choices.reduce((a, b) => b.cash > a.cash ||
    (b.cash === a.cash && b.cash > 0 && (b.units > a.units || (b.units === a.units && b.first < a.first))) ? b : a);
  return { ...pick, choices };
}

function laboratory(initial) {
  const j = new Journal(initial), signers = new Map(), events = [], jobs = [];
  const send = (who, action, args, label, worker = null) => {
    const state = j.state;
    let envelope;
    if (worker) {
      const epoch = state.identities[who].delegates[worker].epoch;
      const body = { v: 2, world: state.world, principal: who, controller: worker, epoch,
        nonce: 1 + (state.nonces[who + ':' + worker + ':' + epoch] ?? 0),
        expires: state.tick + 1, action, args, expectedHead: j.head, expectedStateHash: hash(state) };
      envelope = { body, signature: signPayload('OATRIX-COMMAND-2', body, key(who + '-' + worker)) };
    } else {
      if (!signers.has(who)) signers.set(who, new PortableSigner({ principal: who, world: state.world,
        privateKey: key(who), audiences: ['http://127.0.0.1'] }));
      envelope = signers.get(who).signIntent({ head: j.head, state }, { action, args, expectedHead: j.head, expiresIn: 1 });
    }
    const e = j.submit(envelope);
    events.push({ tick: state.tick, seq: e.sequence, who, action, label });
    return e;
  };
  const until = tick => {
    const now = j.state.tick;
    demand(now <= tick, 'WORKS_CLOCK');
    if (now < tick) send('founder', 'advance', { ticks: tick - now }, 'Advance to tick ' + tick);
  };
  const grantJobs = (who, controller, plan) => {
    const s = j.state, providers = new Map(), recipes = new Set(), machines = new Set();
    const qty = { ore: 0, wood: 0 }, extraction = { ...qty };
    let budget = 0;
    for (const item of plan) {
      const r = s.recipes[item.recipe].definition;
      const [id, terms] = Object.entries(s.executionProviders)
        .filter(([, v]) => v.classes.includes(r.machineClass) && v.maxConcurrent >= 2)
        .sort(([, a], [, b]) => a.pricePerTick - b.pricePerTick)[0];
      item.provider = id; item.termsHash = hash(terms);
      providers.set(id, { id, termsHash: item.termsHash });
      recipes.add(item.recipe); machines.add(item.machine); budget += terms.pricePerTick * r.duration;
      for (const raw of ['ore', 'wood']) qty[raw] += r.inputs[raw];
      if (r.output.type === 'raw') extraction[r.output.raw] += r.output.amount;
    }
    send(who, 'delegateWork', { id: controller, publicKey: publicKey(key(who + '-' + controller)), budget,
      until: s.tick + 64, scope: { recipes: [...recipes], machines: [...machines], providers: [...providers.values()],
        inputs: qty, extraction, jobs: plan.length } }, 'Permit ' + plan.length + ' jobs up to ' + budget + ' minor U');
  };
  function run(who, controller, plan, finish) {
    grantJobs(who, controller, plan);
    for (const item of plan.sort((a, b) => a.start - b.start)) {
      const { start, kind, ...args } = item;
      until(start);
      const e = send(who, 'startJob', args, kind + ' · ' + args.machine + ' · ' + args.provider, controller);
      jobs.push({ id: args.id, owner: who, kind, start, end: j.state.jobs[args.id].end,
        provider: args.provider, fee: e.event.details.fee });
    }
    send(who, 'revoke', { id: controller }, 'Retire the spent work mandate');
    until(finish);
  }
  return { j, send, until, run, events, jobs };
}

// The local reviewer signs only observations derived from a replay at the
// inspection checkpoint. This is a fixture policy, not a new reducer action.
const REVIEW_DOMAIN = 'OATRIX-WORKS-INSPECTION-1';
function inspection(s, head, arm, ask) {
  const a = s.assets.mill, build = s.jobs.mill, f = recipeHash(s, 'forge');
  demand(s.tick === OPEN && a?.owner === 'alice' && a.machineClass === 'forge' &&
    a.content === s.recipes[f].definition.output.content && a.busy === null && a.locked === null &&
    a.deployed === null && a.embodied.ore === 4 && a.embodied.wood === 2 &&
    build?.recipe === f && build.owner === 'alice' && build.status === 'complete' &&
    build.machine === 'alice_workbench' && build.end === OPEN, 'WORKS_INSPECTION');
  const cost = Object.values(s.jobs).reduce((n, job) => n + job.fee, 0);
  demand(cost === OPEN * s.executionProviders.host_a.pricePerTick, 'WORKS_COST');
  return { v: 1, head, world: s.world, asset: 'mill', builder: 'alice', reviewer: 'reviewer',
    arm, ask, cost, reviewFee: REVIEW, content: a.content, recipe: f };
}
export function checkInspection(j, arm, ask, record) {
  const state = j.state;
  const expected = inspection(state, j.head, arm, ask);
  demand(hash(expected) === hash(record.body) &&
    verifyPayload(REVIEW_DOMAIN, record.body, record.signature, state.identities.reviewer.publicKey), 'WORKS_REVIEW');
  return expected;
}
function inspect(lab, arm, ask) {
  const { j, send } = lab;
  const check = Journal.restore(j.export(), j.genesisHash, j.head);
  const body = inspection(check.state, check.head, arm, ask);
  const record = { body, signature: signPayload(REVIEW_DOMAIN, body, key('reviewer')) };
  checkInspection(j, arm, ask, record);
  if (arm === 'grant') {
    const deliverable = hash(record);
    send('founder', 'commission', { to: 'alice', amount: body.cost, deliverable,
      reason: 'Standby forge accepted at tick 8' }, 'Pay Alice ' + body.cost + ' for standby capacity');
    send('founder', 'commission', { to: 'reviewer', amount: REVIEW, deliverable,
      reason: 'Inspection of the standby forge' }, 'Pay the inspector ' + REVIEW);
  } else send('alice', 'transfer', { to: 'reviewer', amount: REVIEW }, 'Alice pays for inspection');
  return record;
}

function extract(s, who, prefix, start, materials) {
  return materials.map((kind, i) => ({ start: start + i, kind, recipe: recipeHash(s, 'mine_' + kind),
    id: prefix + '_raw_' + i, machine: who + '_extractor' }));
}
function makeForge(lab, who, id) {
  const s = lab.j.state, start = s.tick;
  const plan = extract(s, who, id, start, ['ore', 'ore', 'wood', 'ore', 'ore', 'wood']);
  plan.push({ start: start + 6, kind: 'forge', id, recipe: recipeHash(s, 'forge'), machine: who + '_workbench' });
  // The final two ticks may overlap Bob's first pump inputs when building late.
  lab.run(who, 'fabricate', plan, start + 6);
}
function offer(lab, who, asset, price, until) {
  const id = 'sale_' + asset;
  lab.send(who, 'offer', { id, asset, price, until }, 'Offer ' + asset + ' for ' + price);
  return id;
}
function buy(lab, who, id, expected) {
  const terms = lab.j.state.offers[id];
  demand(terms.asset === expected && terms.status === 'open', 'WORKS_OFFER');
  lab.send(who, 'buy', { offer: id, termsHash: hash(terms) }, 'Buy ' + expected + ' for ' + terms.price);
}

function pumps(lab, machine, count, p, deadline) {
  const { j } = lab, s = j.state, start = s.tick;
  // An unfinished late forge cannot be delegated. Start its first two inputs
  // alongside fabrication, then grant the output job only once title exists.
  const stride = p.serial ? 6 : 3;
  const inputs = extract(s, 'bob', 'stock', start, Array(count).fill(['ore', 'ore', 'wood']).flat());
  for (const [i, item] of inputs.entries()) item.start = start + stride * Math.floor(i / 3) + i % 3;
  if (!s.assets[machine]) lab.run('bob', 'overlap', inputs.splice(0, 2), start + 2);
  const plan = [...inputs];
  for (let i = 0; i < count; i++) plan.push({ start: start + 3 + stride * i, kind: 'pump',
    id: 'pump_' + i, machine, recipe: hash(pump) });
  // Admit jobs in order, settling a finished pump before the next batch.
  laboratoryProduction(lab, plan, count, p, deadline);
}

function laboratoryProduction(lab, plan, count, p, deadline) {
  const { j } = lab;
  for (let i = 0; i < count; i++) {
    const asset = 'pump_' + i;
    const finish = plan.find(x => x.id === asset).start + 3;
    demand(finish <= deadline, 'WORKS_OVERRUN');
    const now = j.state.tick;
    const batch = plan.filter(x => x.start >= now && x.start < finish);
    lab.run('bob', 'batch_' + i, batch, finish);
    const id = offer(lab, 'bob', asset, p.price, deadline + 1);
    if (p.withdraw) break;
    buy(lab, 'cora', id, asset);
  }
}

export function runCase(input, arm) {
  return execute(input, arm, null);
}

// One paired, paid experiment. Both shops take the same privately supplied
// machine at the same price. Only the trial pays for review and improvement.
export function runTrial(input = defaults, candidate = overlap) {
  const p = validateInput(input);
  candidate = clone(candidate);
  validateController(candidate);
  const baseline = runCase({ ...p, serial: true }, 'forward');
  const actual = execute({ ...p, serial: false }, 'forward', { candidate, baseline, screen: false });
  return { baseline, actual, gainAfterFees: actual.summary.net.bob - baseline.summary.net.bob };
}

// This admission decision sees the order at tick 8, never Cora's future
// refusal. The serial control is used only for retrospective measurement.
export function screenedTrial(input = defaults) {
  const p = validateInput(input);
  const baseline = runCase({ ...p, serial: true }, 'forward');
  return execute({ ...p, serial: false }, 'forward', { candidate: overlap, baseline, screen: true });
}

function screenOrder(p, state, booked) {
  if (!booked || state.balances.bob < fee + reviewFee) return 'Escrow is unaffordable.';
  const route = (serial, hold) => chooseRoute({ ...p, serial }, {
    own: true, ask: null, available: state.balances.bob - hold, bps: state.levyBps
  });
  const control = route(true, 0), improved = route(false, fee + reviewFee);
  if (improved.units < control.units) return 'Escrow would cut output.';
  if (improved.units === control.units) return 'No extra delivery expected.';
  if (improved.cash - control.cash <= fee + reviewFee) return 'Extra revenue after costs would not cover both fees with a surplus.';
  return null;
}

// Re-evaluate the entire paired experiment against known inputs, including both
// ordered histories and the review. Matching a supplied digest alone proves less.
export function verifyTrial(input, supplied) {
  demand(hash(runTrial(input)) === hash(supplied), 'WORKS_TRIAL_MISMATCH');
  return true;
}

function execute(input, arm, trial) {
  const p = validateInput(input);
  demand(strategies.includes(arm), 'WORKS_ARM');
  const initial = genesis(p);
  const lab = laboratory(initial), { j, send, until, events, jobs } = lab;
  send('bob', 'publishRecipe', { recipe: pump }, 'Register the common pump recipe');
  const booked = arm === 'forward' && p.cash >= quote(p, arm, initial.levyBps);
  const outside = arm === 'spot' || arm === 'grant' || booked;
  const early = arm === 'early' && p.bench && p.cash >= 8 * p.rate;
  const ask = outside ? quote(p, arm, initial.levyBps) : null;
  const deadline = OPEN + p.window;
  if (outside) makeForge(lab, 'alice', 'mill');
  if (early) makeForge(lab, 'bob', 'home');
  until(OPEN);
  const review = outside ? inspect(lab, arm, ask) : null;
  const listing = outside ? offer(lab, 'alice', 'mill', ask, deadline) : null;
  // A forward is a pre-selected commitment to take the machine even with no
  // work. This runner honours it. The bare protocol has no forward contract.
  if (booked) buy(lab, 'bob', listing, 'mill');
  const skip = trial?.screen ? screenOrder(p, j.state, booked) : null;
  if (trial?.screen) {
    if (skip) {
      // Continue from this same live prefix. Never substitute the simulated
      // benchmark journal for the workshop's actual state.
      trial = null;
      p.serial = true;
    }
  }
  if (trial) demand(booked && j.state.balances.bob >= fee + reviewFee, 'WORKS_UNFUNDED_TRIAL');
  const terms = trial && openTrial(lab, trial.candidate, p, deadline);
  const own = early || booked;
  const pick = chooseRoute(p, { own, ask, available: j.state.balances.bob, bps: initial.levyBps });
  let reason;
  if (pick.units) {
    if (pick.route === 'Buy') buy(lab, 'bob', listing, 'mill');
    if (pick.route === 'Build') {
      makeForge(lab, 'bob', 'home');
      if (p.serial) until(OPEN + 8);
    }
    const machine = pick.route === 'Build' || early ? 'home' : 'mill';
    pumps(lab, machine, pick.units, p, deadline);
    reason = 'Best expected cash gain from tick 8 is ' + pick.cash + ' on ' + pick.units +
      (pick.units === 1 ? ' pump.' : ' pumps.') + (p.withdraw ? ' Cora cancels collection.' : '');
  } else {
    reason = !p.orders ? 'No orders arrive.' : !own && ask === null && !p.bench ? 'No workbench or outside offer.' :
      pick.choices.length === 1 ? 'No affordable route fits the deadline.' : 'No route has a positive cash margin.';
  }
  if (arm === 'forward' && !booked) reason = 'Bob could not fund a booking. ' + reason;
  if (arm === 'early' && !early) reason = 'Bob could not build ahead. ' + reason;
  until(deadline);
  const outcome = trial && settleTrial(lab, terms, trial.baseline);
  const bundle = j.export();
  const target = { v: 1, genesisHash: j.genesisHash, sequence: bundle.events.length, head: j.head };
  const check = Journal.restore(bundle, target.genesisHash, target.head);
  const s = check.state;
  demand(hash(s) === hash(j.state), 'WORKS_REPLAY');
  assertInvariants(s);
  const net = Object.fromEntries(Object.keys(initial.balances).map(k => [k, s.balances[k] - initial.balances[k]]));
  const spend = bundle.events.reduce((n, e) => n + (e.event.action === 'commission' ? e.event.details.amount : 0), 0);
  const levy = bundle.events.reduce((n, e) => n + (e.event.details.levy ?? 0), 0);
  const products = Object.entries(s.assets).filter(([, a]) => a.kind === 'pump');
  const sold = products.filter(([, a]) => a.owner === 'cora').length;
  const first = events.find(e => e.who === 'cora' && e.action === 'buy')?.tick ?? null;
  demand(levy - spend === net.treasury && Object.values(net).reduce((a, b) => a + b, 0) === 0, 'WORKS_MONEY');
  demand(products.length === (p.withdraw ? Math.min(1, pick.units) : pick.units) && sold === (p.withdraw ? 0 : pick.units) &&
    net.cora === -p.price * sold && jobs.every(x => s.jobs[x.id].status === 'complete') &&
    (first === null || first === OPEN + pick.first), 'WORKS_OUTPUT');
  const summary = { id: arm, stock: s.inventory.bob, decision: pick.route, reason, ask, sold, made: products.length, first,
    spend, levy, net, head: j.head, sequence: target.sequence, owner: s.assets.mill?.owner ?? null, jobs, events };
  return { summary, target, bundle, review, choices: pick.choices, outcome, skip };
}

// The paid controller is a bounded data choice. Opening and settlement stay
// private to execute(), which takes no external evidence or proposed threshold.
export const overlap = Object.freeze({ v: 1, mode: 'overlap', lookahead: 1 });
const OUTCOME = 'OATRIX-WORKS-OUTCOME-1';
const fee = 5, reviewFee = 1;
function validateController(candidate) {
  fields(candidate, ['v', 'mode', 'lookahead']);
  demand(hash(candidate) === hash(overlap), 'WORKS_CONTROLLER');
}

function openTrial(lab, candidate, p, deadline) {
  validateController(candidate);
  const { j, send } = lab;
  const { orders, price, window, reinvest } = p;
  const terms = { v: 1, design: hash(candidate), order: { orders, price, window, reinvest },
    openingHead: j.head, deadline, payer: 'bob', author: 'alice', reviewer: 'reviewer',
    fee, reviewFee, baseline: 'serial', minExtraDeliveries: 1, minCashGain: fee + reviewFee + 1 };
  for (const [id, provider, budget] of [['design', 'alice', fee], ['audit', 'reviewer', reviewFee]]) {
    send('bob', 'openService', { id, budget, provider, until: deadline + 1, termsHash: hash(terms) },
      'Reserve ' + budget + ' for ' + id);
  }
  return terms;
}

function signReceipt(state, terms, service, output) {
  const provider = state.services[service].provider;
  const receipt = { world: state.world, service, request: 'first', amount: service === 'audit' ? reviewFee : fee,
    termsHash: hash(terms), outputHash: hash(output) };
  return { receipt, providerSignature: signPayload('OATRIX-SERVICE-1', receipt, fixtureKey(provider)) };
}
function realised(state, openingBalance, held) {
  return { delivered: Object.values(state.assets).filter(a => a.kind === 'pump' && a.owner === 'cora').length,
    cashBeforeFees: state.balances.bob + held - openingBalance };
}
function verifyOutcome(body, signature, publicKey) {
  demand(verifyPayload(OUTCOME, body, signature, publicKey), 'WORKS_OUTCOME');
  demand(body.extraDeliveries === body.proposed.delivered - body.serial.delivered &&
    body.extraCash === body.proposed.cashBeforeFees - body.serial.cashBeforeFees, 'WORKS_MEASUREMENT');
  return body.extraDeliveries >= body.terms.minExtraDeliveries && body.extraCash >= body.terms.minCashGain;
}

// The runner constructs the serial counterfactual itself with the same inputs,
// including any refusal. A caller's performance claim is never an argument.
function settleTrial(lab, terms, baseline) {
  const { j, send, until } = lab;
  const live = Journal.restore(j.export(), j.genesisHash, j.head);
  const control = Journal.restore(baseline.bundle, j.genesisHash, baseline.target.head);
  const s = live.state;
  demand(s.tick === terms.deadline && control.state.tick === s.tick &&
    live.events.some(e => e.hash === terms.openingHead) && control.events.some(e => e.hash === terms.openingHead),
    'WORKS_BASELINE');
  for (const id of ['design', 'audit']) demand(s.services[id].termsHash === hash(terms), 'WORKS_TERMS');
  const start = baseline.bundle.genesis.balances.bob;
  const serial = realised(control.state, start, 0);
  const proposed = realised(s, start, s.services.audit.remaining + s.services.design.remaining);
  const body = { terms, serialHead: control.head, performanceHead: live.head, serial, proposed,
    extraDeliveries: proposed.delivered - serial.delivered, extraCash: proposed.cashBeforeFees - serial.cashBeforeFees };
  const signature = signPayload(OUTCOME, body, fixtureKey('reviewer'));
  const accepted = verifyOutcome(body, signature, s.identities.reviewer.publicKey);
  const result = { body, signature, accepted };
  send('bob', 'settleService', signReceipt(s, terms, 'audit', result), 'Accept measured review');
  if (accepted) send('bob', 'settleService', signReceipt(s, terms, 'design', result), 'Pay for the accepted controller');
  until(terms.deadline + 1);
  for (const id of ['audit', 'design']) send('bob', 'refundService', { id }, 'Close escrow and return any balance');
  return result;
}
