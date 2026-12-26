# The Valley Ledger · P0.10

Does a cheap season leave enough money to keep the water flowing next year? The Mill Towns experiment now follows the same two businesses for four seasons. Each comparison starts a separate world. Within a world the journal, wallets, water, stock, plant, customer observations, paid licences and spent materials survive every season.

## Reproduce a result

Use Node 22.16.0 or later from the repository root, without installing packages.

| Command | Result |
| --- | --- |
| `npm run valley` | Rebuild the 16 runs and the offline reader at `.oatrix/valley/index.html`. |
| `npm run valley:verify` | Regenerate each journal, check the full report against the case list and compare the reader bytes. |
| `npm run valley -- examples/experiments/valley.json` | Combine recovery with waiting for demand. Write a separate single-case reader and report in `.oatrix/valley-custom`. |
| `npm run valley:verify -- examples/experiments/valley.json` | Verify the custom result against the chosen file. |
| `npm run valley:relay` | Test moving season one into a second execution and compare against an uninterrupted world. |
| `npm run valley:book -- init ../my-valley` | Create a private SQLite journal through season one. Keep the printed pin separately. |
| `npm run valley:book -- next ../my-valley PIN` | Replace PIN with the latest retained pin. Verify the previous season and atomically append the next. |
| `npm run verify` | Run all checks, including crash tests and the static build at `dist/valley.html`. Allow several minutes. |

For a quick demonstration, open the control at season two. Under **Try costs**, raise the rebuild quote to 58. Bob starts with 82. After 18 overhead and 58 for the rebuild, he has exactly six units to start work. Dara starts with 81 and opts for repair. At 59 both repair. The offline panel uses the same decision code as the runner. It changes the quote and forecast only. Use the custom CLI to settle a new world.

## Decisions, purchases and actual constraints

The first season is funded and each owner starts with 24 spendable units and ten uses of the forge. Each town starts with 600. All money is simulated minor U. Total supply remains 120,000. There is no new subsidy between seasons. The initial workbench formerly held by Alice is assigned to Dara in the new genesis, so both workshops have the physical means to rebuild. P0.9 worlds keep their original genesis and results.

Each additional trading season costs 18. Making one pump consumes one unit of forge life. Repair costs 22 and restores up to six uses, capped at 18. A replacement costs 46, restores 18 uses and retires the original machine. Its owner dismantles the old forge for four ore and two wood and uses those materials in the existing workbench recipe. Two paid ticks are included in the replacement quote. The maintenance contractor uses the fixture account named reviewer. This is a service payment, with no independent review of the economic model implied.

Both owners compare the available choices before anyone pays. The [capital adviser](valley-capital.md) uses the last trading season's volume and cash margin. It forecasts two seasons, including a fresh decision at the second boundary. It repeats the calculation when new evidence arrives. A one-season alternative and an automatic replacement benchmark use the same plant and prices. No owner sees future rainfall, orders or refusals. A closure is permanent for the run. The owner keeps the money and property. Closing while solvent means the available return failed the investment test.

A firm can also wait to commit until a town posts a request. This option has no standby fee or deterioration while idle. A whole season without requests preserves the previous trading observation. The first request triggers the ordinary investment decision. If the town refuses after manufacture, the producer bears the loss and keeps unsold stock, as in [the original market](mill-towns.md).

Every pump works for two trading rounds. Where recovery is enabled, a town offers spent pumps to the workshop supplying its new order. A pump still supplying water cannot be reclaimed. One spent pump yields the two ore and one wood needed to make one fresh pump. The workshop pays the buyback price, receives title, dismantles the old asset and pays to forge a new one. The returned stock saves three extraction ticks and may remove the need for overlap. A recovered set costs at most the three units needed to extract fresh materials. Ties favour reuse. In the partial collection case only every second pump acquired by each town becomes available. These are commercial assumptions, including perfect materials recovery and no freight cost. The ledger independently verifies title, input limits, provider costs, levies and conservation.

## Four-season results

| Case | Workshops trading at end | Pumps sold | Water unmet | Towns paid, net | Fresh ore |
| --- | ---: | ---: | ---: | ---: | ---: |
| Cap 13, plan two seasons | 2 | 66 | 0 | 854 | 132 |
| Cap 13, plan one season | 0 | 38 | 205 | 491 | 76 |
| Cap 13, replace on wear | 2 | 66 | 0 | 854 | 132 |
| Cap 13, buy back for 1 | 2 | 66 | 0 | 796 | 16 |
| Cap 11, no recovery | 0 | 18 | 364 | 198 | 36 |
| Cap 11, buy back for 1 | 2 | 65 | 4 | 658 | 16 |
| Cap 11, half available for 1 | 1 | 58 | 59 | 612 | 64 |
| Cap 11, buy back for 2 | 2 | 65 | 5 | 604 | 16 |
| Cap 11, buy back for 3 | 1 | 58 | 56 | 493 | 16 |
| Cap 11, pay 1 per useful water unit | 2 | 66 | 0 | 864 | 132 |
| Wet second season, pay in advance | 0 | 18 | 238 | 231 | 36 |
| Wet second season, wait for orders | 2 | 50 | 0 | 646 | 100 |

Net town spending includes any proceeds from returned pumps. Low spending can reflect a collapse in service. The planning horizon matters in this fixture, but the simple wear benchmark also keeps both workshops open. One rainy opening round gives identical totals with and without waiting. The full wet season exposes the cost of investing before orders arrive. Raising the pump cap to 24 leaves Marsh with 22 and Ridge with ten at the end, despite zero water shortage. Four seasons cannot prove long-run viability.

**Recommended control for the next trial** — use the cap of 13 and one-unit buybacks. It supplies the same 66 pumps with 58 fewer sets of newly extracted materials. Combined workshop cash gain rises from 147 to 261. Execution providers lose extraction revenue, which matters if they also have fixed costs. Test the minimum price at which providers will stay in business, recovery losses and transport costs before treating this as a stable economy.

## Audit and operating boundary

- [Persistent book](valley-book.md) describes exact pin, restart, stale writer and interrupted-commit behaviour. The trusted pin covers the journal and the off-ledger model. Keep the latest one separately. An old pin together with an old database can still describe a valid historical world.
- [Runner relay](valley-relay.md) moves the original signed first season, not just its hash. The successor restores it, computes fresh investment decisions and signs its result. The auditor regenerates the expected world from scratch. The jobs use a shared codebase and public fixture keys. The workflow also tests the built reader at two viewport widths in Chrome on a disposable Ubuntu runner.
- All seasons settle on the existing v3 rules. The simulation runner imposes wear, timing of demand, customer observations, refusal, buyback eligibility and business exit. An arbitrary root signer outside the runner could ignore these commercial rules. Replay of payments alone cannot verify the physical assumptions.
- A single writer owns each book. No public database, hosted wallet, external service credentials, paid inference or background process is required. A persistent shared service becomes useful when independent operators submit live competing orders. A database by itself cannot make those operators independent.
