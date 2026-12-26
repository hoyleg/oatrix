# The Mill Towns · P0.9

Can one workshop profit from an invention that a rival can also buy? Does the answer change if the towns pay for useful output? Can a replacement writer finish a partially manufactured order without changing who gets paid?

This is a reproducible experiment built on the Waterworks branch. It leaves the world reducer, issuance, host permissions and default server untouched. All people and balances are fictional. A price is in minor U, the lab's integer accounting unit. A water unit is a separate physical quantity.

## Reproduce it

Use Node 22.16.0 or later from the repository root. No package installation, external accounts or credentials are needed.

| Command | Output |
| --- | --- |
| `npm run mills` | Generates the offline reader at `.oatrix/mills/index.html`, the signed design offer, reports for all 62 seasons and a complete default trace. |
| `npm run mills:verify` | Recomputes the design proof, every season, the first full trace and the embedded reader, checking them against those files. |
| `npm run mills -- examples/experiments/mills.json` | Uses one local configuration and writes to a separate `.oatrix/mills-custom` directory. |
| `npm run mills:verify -- examples/experiments/mills.json` | Regenerates against that same external input. Use the same path if you edit a copy. |
| `npm run mills:exchange` | Issues a fresh challenge and verifies the two workshop proposals in process. |
| `npm run mills:handover` | Moves the writer during final production and compares the resulting title transfers with an uninterrupted season. |
| `npm run verify` | Runs the repository checks, including process tests and the full static build. The build emits `dist/mill-towns.html`. |

The 62 cases comprise 17 starting scenarios, 39 further price tests and six stress checks. The 40-cell price grid reuses the failed low-price case. The full report contains 372 rounds and represents 10,429 journal entries across separate worlds. The default trace has 177 entries. Rebuilding signs and replays each journal, so allow a few minutes on slower machines.

## Where the idea comes from

Alice searches the four possible integer overlaps between gathering the next inputs and forging the current pump. The three-pump finish times are 18, 16, 14 and 12 ticks. Only the last meets the deadline. She offers the same small data-only program accepted in the P0.8 rush trial. Each recipient regenerates the trial and checks the previously retained head, program, recipe, price and signature. See [the design](../experiments/quay-design.mjs).

This is a search inside a defined design space. Alice cannot invent a new machine class or upload arbitrary code. The interpreter knows how to run this schedule. The licence is a commercial rule of this experiment. It cannot prevent copying publicly visible data. The scarce items are the machines, inputs, provider time, spending authority and customer orders. No workshop inherits Alice's assets, identity, history or mandates.

## How orders arise

Each town starts with 600. It sees local consumption, rain, stored water and pumps still in service. Each purchased pump delivers four water units now and four next round. It remains property after it stops contributing. Storage holds eight. A town targets this round's needs plus two units of reserve. It requests at most three pumps, subject to its wallet and a unit price of 11 plus the deficit, capped by the scenario. Earlier deliveries can reduce later demand and prices. The weather, consumption series and refusal events are supplied inputs. The order list is calculated.

Each workshop has an extractor, a forge and its own execution provider. It can serve one town per round. A new pump consumes two ore, one wood and six paid machine ticks. Previously made stock can satisfy a later order. Each owner can pay Alice two on first use. Her schedule raises the maximum new output per round from two to three. The serial option stays available.

The [resident model](quay-resident.md) only sees the owner's own completed outcomes, an owner preference and the possible gains and losses of permitted bids. It has no signing key. It can decline. If both choose the same town, the larger offer wins. Equal quantities rotate priority. The other workshop can pursue its remaining choice. A deterministic runner independently checks admissibility, signs the contract with lab identities and issues a limited grant for the exact inputs, jobs, recipes, machines, provider terms, spend and deadline. All new work goes through the existing v3 reducer. The runner revokes the grant before settlement.

When available, a deposit or advance can cover a cash gap of at most eight. A workshop spends its own available cash first. A lender cannot be used simply to avoid risking an existing balance. This means increasing cash can reduce participation when the owner allows no loss. A deposit counts towards the price, is subject to the normal levy, and stays with the mill after refusal. A bank advance is repaid plus one on collection. The bank writes it off on refusal. No mutual insurance is assumed. Unsold pumps remain with the maker.

When a water fee applies, the town pays it only after collecting the pumps. Eligible output is the smaller of four times the pumps collected and the unmet current need before this delivery. Any potential payment is included in the signed bid and checked against the town's budget. The town does not pay a second time for stored water, surplus or the next round. These are simulated observations. There is no independent meter.

## What happened

Changing only access to Alice's program gives these six-round outcomes. Cash is the change in a wallet, excluding any residual value of stock or equipment.

| Access | Bob | Dara | Towns paid | Pumps sold | Water shortfall |
| --- | ---: | ---: | ---: | ---: | ---: |
| Neither | +119 | +119 | 346 | 17 | 7 |
| Bob alone | +151 | +101 | 375 | 19 | 2 |
| Dara alone | +91 | +161 | 375 | 19 | 2 |
| Both | +113 | +104 | 335 | 18 | 0 |

Holding the rival's access fixed, each workshop gains from having access. Yet both end up with less cash than when neither had it. The towns get all the water they need and pay 11 less. Alice receives four. This is a result about access under these policies. The workshops make individual order decisions, without negotiating an economy-wide access policy or planning six rounds ahead.

With 12 each, self-financed production leaves four units of unmet need. A deposit and a bank advance both close it. When Marsh refuses its first collection the deposit costs it eight more than the loan case. In the loan case the bank loses eight on one advance and earns one on another. Both produce a shortfall of 11. Funding shifts exposure without resolving non-collection.

After three refusals, learning changes the allocation but leaves total deliveries and shortfall unchanged at the ordinary ceiling. With a price ceiling of 10 the adapting workshops sell 11 pumps and leave 47 water units unmet. Keeping their initial beliefs yields 14 pumps and 35 unmet. Past refusals can keep a workshop away after a town resumes buying. The forecaster treats the customer's behaviour as stationary.

### Compare prices before adding a new payment mechanism

The price experiment crosses pump caps 6 through 13 with water fees 0 through 4. Twenty of 40 combinations prevent all shortfalls. At a cap of seven without a water fee the workshops sell nothing despite 35 requests. Paying one per useful unit restores 16 sales and leaves five units unmet. At four the shortfall disappears and the towns pay 347.

The least expensive complete seasonal result in the grid uses a pump cap of 13 alone. The cheapest complete offer including a water fee uses 11 plus one per useful unit. The following checks keep those offers fixed.

| Conditions | Cap 13, spend / unmet | Cap 11 and fee 1, spend / unmet |
| --- | ---: | ---: |
| Seasonal | 231 / 0 | 237 / 0 |
| No rain | 273 / 0 | 283 / 0 |
| One refusal | 206 / 11 | 219 / 11 |
| Cash 12 and credit | 231 / 0 | 237 / 0 |

Use 13 as the **next experimental control**. Reducing town expenditure from 335 to 231 also reduces combined workshop cash gain from 217 to 115. A cheaper season alone cannot establish that owners will keep investing. Test this next by charging for maintenance, allowing voluntary replacement and exit, and comparing service over several seasons. Keep the higher price and the useful-water offer as controls.

## Exchange and persistence

The [exchange script](../scripts/quay-exchange.mjs) transports canonical packets as base64url. An issuer creates a fresh challenge and signed offer. Each bidder separately verifies the previous proof and signs the challenge, offer digest, opening head, first choice and fallback. The settler verifies both and regenerates the allowed choices. Only matching first-round plans can enter the market. Later rounds run at the settler. A challenge binds a response to a particular invitation. Replaying the whole transcript can regenerate the same experiment. There is no shared spent-challenge registry or real payment system.

The four-job exchange uses an Ubuntu issuer, independent Ubuntu and Windows jobs for the bids, then a fresh Ubuntu settler. Public fixture keys are common to everyone with the source. Separation of processes and machines tests transport and replay. It provides no independent key custody or external review.

The [writer handover](quay-handover.md) is a separate local experiment. It starts with a captured signed season, copies the first 170 entries to a second process and submits the seven remaining commands there after retirement. The live work mandate, two sales and titles must survive restarts. The trusted operator signs the two approvals automatically in this drill. An operator who controls both disks can defeat the role files. This is a one-time planned transfer between cooperating hosts, without quorum or automatic failover.

## Audit boundary

- The ledger verifies the actual payments, receipts, mandates, job completion and titles. Owner and provider fixture keys are public. This is unsuitable for assets with real value.
- The runner checks the signed off-ledger contracts, forecasts, order matching, water balance, refusal schedule, holdings and wallet deltas. Ledger replay alone cannot establish those claims. Use the independent inputs and the regeneration commands above.
- For custom runs, the exact fields and integer limits are enforced by [the policy](../experiments/quay-policy.mjs). The two owner numbers control caution. Weather, refusal and financing take named values. Neither the browser nor a resident can add a command by editing a report.
- Check the code, inputs and review history before relying on a digest. The same code reproducing itself can repeat a modelling error. Independent review remains outstanding.
