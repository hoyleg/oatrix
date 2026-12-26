# Save a Valley season and continue later

Use Node 22.16.0 or later from the repository root on a trusted local disk. Choose a new directory under an existing private parent, outside the checkout. The first command creates a SQLite journal and commits season one. It refuses an existing destination.

```sh
node scripts/valley-book.mjs init ../my-valley
```

Save the JSON result somewhere separate from the directory. The `pin` field contains a season number and a digest. It is public evidence of the state you accepted. Substitute its entire value for `PIN` below. A pin is neither a password nor authority to spend.

```sh
node scripts/valley-book.mjs check ../my-valley PIN
node scripts/valley-book.mjs next ../my-valley PIN
```

Each successful `next` advances one whole season and prints a **new pin**. Keep that receipt. Use its pin for the next operation. The experiment ends at season four. The commands run independently, with no background process or network connection.

## Custom inputs

For a cheap test with no sales, export the complete input from the same revision and set the pump cap to seven. Pass the configuration path on every call. Keep it outside the ledger directory.

```sh
node --input-type=module -e "import {baseline} from './experiments/valley.mjs'; import {writeFileSync} from 'node:fs'; writeFileSync('../cap-seven.json',JSON.stringify({...baseline,ceiling:7}),{flag:'wx'})"
node scripts/valley-book.mjs init ../quiet-valley ../cap-seven.json
node scripts/valley-book.mjs next ../quiet-valley PIN ../cap-seven.json
node scripts/valley-book.mjs check ../quiet-valley NEW_PIN ../cap-seven.json
```

The pin covers the exact configuration, season count, signed history, checkpoint, report and owner memory, including wear and closure. The only mutable state on disk is the existing SQLite journal. Every invocation regenerates the expected season from trusted inputs and checks it against the retained pin. It then replays the journal and checks its exact tip. The runner resumes from that exported history and reconstructed memory. SQLite checks the base again under a write lock before committing all new commands together. Two competing advances from the same pin cannot both succeed.

## If an acknowledgement is lost

Stop other writers. After an interrupted `next`, use the last independently saved pin, with the same code and configuration.

```sh
node scripts/valley-book.mjs recover ../my-valley PIN
```

This command only inspects the book. The same pin means the previous season is intact. Run `next` again only if you still intend to advance. A pin exactly one season newer means the complete expected successor is already present. Save that receipt without repeating the operation. Any different result requires investigation. Preserve the database, the inputs and receipts. Do not initialise over the directory. If the very first receipt was lost, reproduce season one in a separate new directory with the same inputs, then use its pin to check the original.

A pin identifies content. Two copies of the same history are interchangeable. An old copy plus an old pin can still pass a check, so keep the latest receipt independently. This lab assumes trusted code, fixtures, local storage and an operator who coordinates writers. It cannot arbitrate separate forks. The book uses the existing bounded SQLite format with a 2,000-entry capacity for the four-season run.

Run `node --test e2e/valley-book.e2e.mjs` to exercise restarts, competing processes, a changed quote, fabricated wear, a conflicting valid history, and process exits immediately before and after the SQLite commit.
