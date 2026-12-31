# One street, three homes, two nodes

Alice weaves a cloak in Willow. Can she wear it at the Mill, slip past the guard in the Tower and still get home after her host disappears?

From the repository root, use Node 22 or later. The first command runs the tour. The second gives you control. Each run starts a fresh local experiment.

```sh
node scripts/neighbourhood.mjs
node scripts/neighbourhood.mjs --play
```

## Walk the street

Enter one command per line. You play Alice and can also try the decisions of the different world operators. The terminal describes sights and sounds in text.

| Try in order | Watch for |
|---|---|
| `willow`, `lamp` | The cloak hides Alice at home. Leave the lamp on. |
| `mill`, `share` | Initially Alice wears local clothes. Willow now allows recognition. Mill substitutes opaque wool and a soft chime. Its guard still sees her. |
| `mute`, `jump` | The sound goes away. The jump peaks at 9. |
| `tower`, `jump`, `magic` | The same visitor gets a silver mantle. Local gravity gives a jump of 21. Only the last command lets Alice slip past the guard. |
| `street`, `tower`, `share` | Street admits only the avatar. Returning to Tower restores its local effect until Willow withdraws permission. |
| `balance`, `gift`, `gift`, `refill` | Willow starts with 100, spends 75 and cannot pay another 75. The seller transfers its remaining 50. |
| `offline`, `gift`, `mill`, `move` | Payment stops. Mill can still sleep on North and wake on South. |
| `lose`, `willow` | North stops. South reopens Willow with its lamp on and its cloak still at home. |
| `online`, `gift`, `balance`, `quit` | Only the newly authorised gift settles. Total supply stays at 120,000 test units. |

Use `wear` to remove or put on the cloak and `help` for the command list. The same commands can be piped into `--play`.

## What travels

The local creation has a single reference tied to its origin and version. The wearer selects it. Willow must allow recognition at the destination, which applies its own rules on every visit. A copied reference without ownership, a different version or a supplied object with extra abilities is ignored. A refusal leaves the original untouched.

All looks and sounds are chosen locally. An arbitrary transparent mesh could hide a competitor. A recording could imitate a match signal. A competition may insist on a standard silhouette and silence. A permitted look never supplies a script, inventory, collision shape, ability or salvage value. Tower grants invisibility itself. Removing the cloak or withdrawing permission clears it on the next evaluation.

The [fixture](../experiments/neighbourhood.mjs) keeps the Willow record in memory outside the simulation nodes. It uses a known owner and a fixed catalogue. It does not prove the provenance of claims from an independent operator. Recognising a visual is a much smaller commitment than importing an asset. Keep any scarce or ranked consequence subject to independent checks.

## Who can pay

Each home has a separate account starting at zero. Bob funds the example seller with 150 existing units. The seller signs payments of 100 and 50 to Willow. Willow's controller independently signs gifts to chosen accounts. There is no reward for hosting, producing a local item or claiming that Alice won. A dishonest operator could favour friends with its own money. That risk still matters for fair competition, even while total supply is conserved.

This exercises the Oatrix side of a future purchase. Fiat processing, quotes, order matching, chargebacks and payouts are outside the experiment. A seller must have stock. No guaranteed price, redemption or perpetual liquidity is assumed. Funding a world neither conveys resource rights nor bypasses local market limits.

Only the parent holds the disposable signers. The existing journal checks every signed transfer against the exact state reviewed. Redelivering an accepted envelope fails. A newly signed payment is a different instruction. After an uncertain result, reconcile the original before authorising another one. A durable order identifier and reconciliation across restarts would be needed for an exchange. The simulated outage blocks submission, leaves the last state readable and queues nothing.

## Who runs what

| Role | Responsibility |
|---|---|
| Universe | Keep the authoritative account of shared units, title and commitments. The lab uses one writer. |
| World or realm | Set local rules and control a separate budget. A world may contain several regions. Each house here is a tiny world. |
| Region and instance | A region is an area. An instance is a running copy of a world or region. A copy does not duplicate ownership. |
| Node | Run one or more instances. North initially hosts Willow and Mill. South hosts Tower. A larger world could split regions across nodes. |
| Host | Own or operate nodes. Moving a home changes its service provider without transferring any account or property. |
| Validator | Check shared transitions under the agreed rules. Hosting a world grants no validator status. Independent validation remains a separate experiment. |

The [street controller](../experiments/street.mjs) starts two local [node processes](../experiments/house-node.mjs). They simulate the jump locally without journal calls. Only confirmed lamp state is saved per house. A late command from an old session cannot change the new instance. The parent can recreate a room using the template, local gravity and saved lamp setting. The template is a text room with furniture and simple physics. A full starter world would also need movement, collision, entry permissions and a rendering client.

Self-hosting, a shared neighbourhood host and a managed service can all use these boundaries. A managed plan could charge for active simulation time, storage, traffic and recovery. Sleep saves simulation work while leaving storage costs. Meter shared operations separately and cap abusive traffic before expensive validation. No pricing or scale claim follows from two local processes.

An approved build helps honest operators stay compatible. An operator can still change its own simulation, withhold service or lie about a score. For ranked outcomes, use a trusted match service or independently validate enough of the result to justify the shared consequence. A ledger recording a host's claim alone cannot establish what happened.

## Evidence and limits

Run `node --test test/neighbourhood.test.mjs`. The [tests](../test/neighbourhood.test.mjs) cover recognition, withdrawal, signature substitution, overspending, replay, isolation, host loss during a pending write and continued local play. The parent controls all test roles and survives the crash. The two processes share one operating system. Process separation here demonstrates the message boundary and recovery behaviour. It provides no sandbox or evidence about hostile remote operators.

The next recovery test should lose the parent too. Preserve acknowledged room state and current sharing decisions independently, and reconcile balances against a separately trusted journal checkpoint. Loading a house must never restore an old wallet.
