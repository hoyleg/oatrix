/** A data-only scheduling design. Author and recipient derive it separately.
 * No function body, command, identity, project or wallet travels with it. */
import { canonical, clone, hash, demand, fields, integer } from '../src/canonical.mjs';
import { fixtureKey, publicKey, signPayload, verifyPayload } from '../src/identity.mjs';
import { runTrial } from './works.mjs';

const DOMAIN = 'OATRIX-MILLS-DESIGN-1';
// Independently retained P0.8 rush-trial target. Changes require explicit review.
export const sourceHead = 'fdc5bdba4e4235925726ead3b1743fb0753da0418e18caa65eb6d1ff5be12796';
const limit = 12;
export function timetable(units, overlapTicks) {
  integer(units, 0, 3); integer(overlapTicks, 0, 3);
  const jobs = [];
  let available = 0;
  for (let n = 0; n < units; n++) {
    const start = n ? available - overlapTicks : 0;
    for (const [offset, kind] of ['ore', 'ore', 'wood'].entries()) jobs.push({ start:start + offset, duration:1, kind, n });
    jobs.push({ start:start + 3, duration:3, kind:'pump', n });
    available = start + 6;
  }
  return { jobs, finish:available };
}

// Search the four possible integer starts of the next extraction within a
// three-tick forge run. Pick earliest finish, preferring less overlap on ties.
function discover() {
  const candidates = [0,1,2,3].map(ticks => ({ ticks, finish:timetable(3, ticks).finish }));
  const best = candidates.filter(x => x.finish <= limit).sort((a,b) => a.finish-b.finish || a.ticks-b.ticks)[0];
  demand(best?.ticks === 3, 'MILLS_NO_DESIGN');
  return { program:{ v:1, mode:'overlap', lookahead:best.ticks / 3 }, candidates };
}

let reference;
function evidence() {
  if (!reference) {
    const { program, candidates } = discover();
    const { actual, gainAfterFees } = runTrial(undefined, program);
    const trial = actual.outcome;
    demand(actual.target.head === sourceHead && trial.accepted && trial.body.terms.design === hash(program), 'MILLS_REFERENCE');
    const recipe = actual.bundle.events.find(e => e.event.action === 'publishRecipe').envelope.body.args.recipe;
    reference = { v:1, author:'alice', program, digest:hash(program), head:actual.target.head,
      recipe, candidates, gainAfterFees, review:hash(trial), price:2 };
  }
  return clone(reference);
}

export function issueDesign() {
  const body = evidence();
  return { body, signature:signPayload(DOMAIN, body, fixtureKey('alice')) };
}

export function verifyDesign(offer) {
  fields(offer, ['body','signature']);
  demand(Buffer.byteLength(canonical(offer)) <= 4096, 'MILLS_DESIGN_SIZE');
  demand(verifyPayload(DOMAIN, offer.body, offer.signature, publicKey(fixtureKey('alice'))), 'MILLS_AUTHOR');
  demand(hash(offer.body) === hash(evidence()), 'MILLS_DESIGN_CHANGED');
  return clone(offer.body);
}
