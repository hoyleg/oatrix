/** One SQLite journal. The operator keeps the pin and inputs separately.
 * The off-ledger world is always reconstructed from those trusted inputs. */
import { pathToFileURL } from 'node:url';
import { demand, hash } from '../src/canonical.mjs';
import { DurableJournal } from '../src/durable-journal.mjs';
import { baseline, runValley } from '../experiments/valley.mjs';
import { readJSONFile } from './sweep-io.mjs';

export function pinFor(world) {
  const season = world.report.seasons.length;
  return season + '-' + hash({ domain: 'OATRIX-VALLEY-BOOK-1', season, world });
}

function inspect(book, expected) {
  const actual = { ...expected, bundle: book.export(), target: book.checkpoint() };
  demand(pinFor(actual) === pinFor(expected), 'BOOK_WRONG_TIP');
  return actual;
}

function operate(action, directory, pin, params) {
  const initializing = action === 'init';
  if (!initializing) demand(typeof pin === 'string' && /^[1-4]-[0-9a-f]{64}$/.test(pin), 'BOOK_PIN');
  const season = initializing ? 1 : Number(pin[0]);
  const expected = runValley(params, season);
  if (!initializing) demand(pinFor(expected) === pin, 'BOOK_PIN');
  const { bundle, target } = expected;
  const book = initializing ?
    DurableJournal.restore(directory, bundle, target, { maxEvents: 2_000 }) :
    new DurableJournal(directory, target.genesisHash, { minimumCheckpoint: target });
  try {
    if (action === 'recover' && book.checkpoint().sequence > target.sequence) {
      demand(season < 4, 'BOOK_WRONG_TIP');
      // No write or adoption of an arbitrary later tip. Only one complete,
      // independently reproduced season may follow a lost acknowledgement.
      return inspect(book, runValley(params, season + 1));
    }
    const previous = inspect(book, expected);
    if (action !== 'next') return previous;
    demand(season < 4, 'BOOK_COMPLETE');
    const next = runValley(params, season + 1, previous);
    const suffix = next.bundle.events.slice(target.sequence);
    book.importRecords(suffix, target, next.target);
    return inspect(book, next);
  } finally { book.close(); }
}

async function main([action, directory, ...args]) {
  const initializing = action === 'init';
  demand(['init', 'next', 'check', 'recover'].includes(action) && directory &&
    args.length >= (initializing ? 0 : 1) && args.length <= (initializing ? 1 : 2), 'BOOK_USAGE',
  'Expected init DIRECTORY [config.json] or check|next|recover DIRECTORY PIN [config.json]');
  const pin = initializing ? null : args.shift();
  const params = args.length ? await readJSONFile(args[0], 2048) : baseline;
  const world = operate(action, directory, pin, params);
  console.log(JSON.stringify({ action, season: world.report.seasons.length,
    pin: pinFor(world), target: world.target, summary: world.report.summary }));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { await main(process.argv.slice(2)); }
  catch (error) { console.error(error.code ?? 'BOOK_ERROR', error.message); process.exitCode = 1; }
}
