# The Waterworks | P0.8 experiment

**Decision for this lab.** Let a workshop commission a change to how it works, pay from a limited budget and keep the old method available. Try private supply and reuse of settled sales before recommending public support. Record the incremental deliveries and who carried the downside. There is no change to the authoritative rules, issuance, governance or founder powers.

## Reproduce it

Use Node 22.16 or newer, with no install, network account or model key. From the repository root run

```sh
npm run works
npm run works:verify
npm run works:recover -- paid
```

Open `.oatrix/waterworks/waterworks.html` in a browser, including offline. Pick a scenario, select a strategy and change its comparator. The separate controller panel holds private procurement fixed. The workshop timeline and journal below follow the selected strategy in the first table. The HTML contains a snapshot. It does not sign or submit commands. The static build also produces `dist/waterworks.html`. The ordinary development server and its v2 journal are unchanged.

The first command creates or replaces the three named outputs in `.oatrix/waterworks/`. The JSON report contains summaries of each arm and both experiment types. The separate `rush-trial.json` carries both full signed histories, checkpoints and review evidence for the default paid pilot. Verification reconstructs the suite from this version of the source and rebuilds the fixed trial. Use known inputs and trusted source. A digest supplied with the report alone is insufficient.

To run one custom comparison instead, edit a copy of [the example](../examples/experiments/waterworks.json). To reproduce that example directly, use

```sh
npm run works -- examples/experiments/waterworks.json
npm run works:verify -- .oatrix/waterworks/report.json examples/experiments/waterworks.json
```

Custom runs replace the viewer and report. The full trial file remains the standard rush order. Explicit report verification checks the report only. Rebuild without arguments to return to the catalogue.

## What changes the result

Cora announces demand at tick 8. There is a posted unit price, a quantity and a deadline. Her separate 4,000 minor U can cover the largest permitted order. Bob gets the specified cash from the remaining 6,000. Any balance sits unused with the founder. The test supply stays at 120,000. A missing workbench returns its embodied materials to the reserve at genesis. All five strategies in a scenario start with identical genesis. All later changes go through signed v2 envelopes on rules v3. Public fixture keys represent distinct principals in one process.

| Strategy | Who commits before demand | If there is no order at the default cost |
| --- | --- | --- |
| Build to order | Nobody | No outlay |
| Build ahead | Bob if he has a bench and can afford the work | Bob spends 8 and keeps the machine |
| Spot market | Alice makes a forge and pays 1 for inspection | Alice spends 9 and keeps the machine |
| Public grant | Alice builds against a promise of reimbursement at inspection | Treasury spends 9, Alice keeps the machine |
| Order ahead | Bob agrees to take a privately built forge if he can fund the purchase | Bob pays 10 and keeps the machine |

A booking is a commitment honoured by this runner. The exchange at tick 8 is a real signed offer and purchase. There is no enforceable forward contract in the reducer. A failed booking leaves Bob the build-or-decline choice. The grant purchases readiness. No unused-capacity clawback, public title or resale claim is assumed. Alice fronts the build cost. A local inspection reconstructs the history, checks the completed job, inputs, delivery time, empty slot, owner, content reference and cost, then signs a record binding the ask. Founder payments reference that record. The founder can still issue other commissions under existing rules. The two payments are separate commands.

A forge needs six serial extraction ticks and two fabrication ticks. Each pump needs two ore, one wood and three forge ticks. The pump is a data-only example asset. No real fluid delivery, durability or utility is measured. Provider A offers two slots at the selected rate. Provider B costs one more and has a single slot. This planner requires a two-slot provider, including for its serial comparison, so it always uses A. Each batch grants only the required job count, inputs, extraction, budget, machine, provider terms and recipe hashes. Granting a mandate never manufactures a machine. Admission consumes the grant and the runner revokes it afterwards.

For spot and grant sales, Alice prices the chance of remaining unsold. The ask is the smallest positive integer whose net proceeds, multiplied by the stated probability of sale, cover unreimbursed construction and inspection plus one. Forward pricing uses certainty. No distribution is sampled. With a 50% forecast and rate 1 the asks are 20, 2 and 10 respectively. Actual purchases use the ledger levy of 2% with fractional carry by payer.

Bob maximises expected incremental cash **within the selected cadence** at tick 8. He considers quantity, deadline, working capital, net receipts and positive margin. He can buy, build or decline. Earlier commitments are sunk. Equal positive margins favour more pumps, then earlier delivery. Serial work takes six ticks per pump. Overlap prepares one more batch while the forge runs and delivers every three ticks after the first six. A late build with overlap can start on the first two pump inputs during forge construction. Serial scheduling can be preferable when a workshop is short of cash. There is no global optimisation over every possible production sequence.

By default all planned jobs must be affordable before the first one starts. With reuse, Bob checks cash before every handover, subtracting only expected receipts from prior deliveries and accounting for the next batch of ore and wood already in production. The ledger admits work only against actual cash. If Cora refuses the first delivery, the controller stops. Bob retains the unsold pump and any inputs already mined. Neither equipment nor inventory is appraised in the cash figures. There is no model of inventory decay, credit or order discovery.

| Input | Accepted values |
| --- | --- |
| orders, price, window | 0 to 6 pumps, 1 to 500 minor U each, 1 to 30 ticks from announcement |
| chance, rate, cash | 1 to 100 percent, 1 to 5 per machine tick, 0 to 6,000 initial minor U |
| bench, withdraw, serial, reinvest | Boolean values for Bob’s workbench, Cora’s refusal, serial execution and reuse of settled receipts |

## A paid change to the way the workshop works

In a separate paired experiment, both private workshops order the forge ahead. One uses a serial controller. The other makes a bounded data choice to prepare one batch ahead. Bob reserves 5 for Alice’s scheduling design and 1 for a reviewer in two existing service escrows. This trial uses the order, starting cash and failure case of each preset, comparing both scheduling modes regardless of the first table’s cadence. The supplier provides a pre-implemented option. No arbitrary program is installed.

The reviewer measures customer-owned pumps and Bob’s change in cash, adding back the outstanding escrow for a comparison before fees. Both histories are replayed. One extra delivery and at least 7 additional minor U are required for the 5 payment, leaving at least 1 after both fees. Review earns 1 regardless of award. The private entry point constructs the serial run itself. A separately supplied weaker baseline cannot qualify for settlement. The review binds both journal heads, exact terms and measured differences. The two receipts need the providers’ signatures and Bob’s acknowledgement. Any remainder returns one tick after the deadline. The trial does not make this policy mandatory for unrelated clients. Participants could evade it by signing different commands.

The screened version projects both schedules from the same pre-trial state. It skips escrow and continues with serial production if the deposit is unaffordable or forecast benefits fall short. A cancellation is invisible until collection. There is no protection from a malicious reviewer, dishonest payer or a poor but duly authorised decision. A rejected improvement can still have been used. For example, in the thin-margin case Bob gains 2 after review while the designer earns no success fee. A provider would have to agree to this risk.

## Results and interpretation

The preset catalogue contains 22 deliberately chosen scenarios and 110 procurement histories. They test boundaries and include repeated conditions. Counts are not probabilities. The best private delivery count is an after-the-fact comparison across four alternatives, not a strategy available to an omniscient decision maker. A second comparison restricts private routes to those where neither Alice nor Bob loses cash. It does not measure willingness to trade.

* In the rush order, Bob delivers one if he waits, three in every pre-built case. The grant costs the treasury 9 more than spot supply for no extra deliveries. Building ahead privately leaves Bob up 33, but costs him 8 if the order never comes.
* The grant beats the spot market on deliveries in 11 scenarios and beats **every** private alternative in only two. Both involve working capital. At 19, an advance order plus reuse of settled receipts gets all three pumps to Cora. At 11, without a bench, only the grant gets any there. This is a case for testing smaller, targeted support.
* A large contract gives the treasury a positive 3 under the grant. Spot gives it 13. Total levies cannot establish that a grant paid for itself.
* The rush trial takes delivery from two to three. Bob goes from +18 to +25 after fees. With 19 in starting cash and reuse enabled, a forced trial leaves 3 after the machine and escrow. Bob cannot fund the first pump, falls to −11 and loses 29 relative to serial work. Checking first keeps him at +18. With 25 he can start and reaches +25.
* Refusal to collect leaves the serial buyer at −16 and the trial buyer at −20. The extra three inputs and review are real outlays. The unearned design fee returns to Bob. A forecast cannot turn this into guaranteed savings.

For process loss and storage assumptions see [the recovery drill](works-recovery.md). The histories prove reproducibility under these rules. A simulated purchase says nothing about genuine orders, the external cost of running a provider or the legitimacy of a settlement unit.

## Next experiment

Give a second workshop the accepted scheduling data and a different private order. Keep the schedule unchanged, assign a fresh work mandate and let the second workshop decline. Compare private prepayment, pay-on-delivery and a capped advance repaid only from sales. Charge every default to its named bearer. Count additional delivered orders, cumulative cash by party, reusable evidence after loss of a host and the number of times a second design payment was necessary. Stop if the comparison needs invented demand to favour a sponsored route, a controller can enlarge its mandate or the new host can resurrect an old title.
