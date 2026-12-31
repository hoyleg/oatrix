# One universe, many realms

Oatrix provides common rules for independently created worlds. A **universe** is the boundary within which participants agree on the supply, ownership and settlement of shared assets. A **realm** is a world or area within that boundary with its own rules of play and admission. A host runs software. Moving to another host grants no new assets or rights.

[ADR-009](decisions.md#adr-009--universe-economy-and-realm-admission) and [ADR-010](decisions.md#adr-010--world-accounts-local-creations-and-replaceable-hosts) record the decisions. The current single-writer lab demonstrates selected cases. Independent operators and enforceable borders remain future work.

## What the universe guarantees

- The universe accounts for each shared resource from authorised release through extraction, inventory, work in progress, installation and recovery. Count each input once, including scrap or recorded losses. Every scarce item has one current title and one spendable location at most. A visitor does not carry a second copy.
- A realm can create local props and keep non-spendable scores. It cannot issue currency. Its controller can fund an account, give existing units to any eligible recipient and replenish from a willing seller. A name such as “iron” gives a local prop no claim on shared iron. Conversion requires a universe-approved rule with defined inputs and a funded or reserved output. Repeated conversions, salvage, resets and fast local clocks cannot increase shared supply.
- The universe accounts for balances and obligations. Local demand, wages, prices, transport costs and access may vary. A destination may admit unrestricted trade, ban a category or limit a route by volume and period. A shipment of legitimate ore can swamp a small economy even if total supply is unchanged.
- Shared rules do not require one server, one price list or a universal rendering engine. An offline, modded or unrelated world may exchange compatible designs without authority to issue shared goods, claims or money. Loading an old save cannot roll back shared ownership.

## What arrives with a visitor

A destination may refuse entry. If it admits the visitor, the default is continuity of the resident with a local avatar, local clothing and a chosen local alias. Reveal only the information needed for the visit. A body modification, equipped item, pet or backpack is no shortcut around the rules. Excluded possessions remain with their owner at their existing location.

| Request | Default | Example of an explicit exception |
|---|---|---|
| Appearance | Local representation | Display a locally supplied cloak for a recognised item in the clothing category. |
| Audio | Silent | Substitute a muteable local chime. Never accept arbitrary source clips imitating alarms or player cues. |
| Worn or carried equipment | Stays behind | Admit a recognised hand tool for a workshop visit. Its contents, batteries and attachments need their own checks. |
| Effects and abilities | Local rules and starting capabilities | A racing class may recalculate an approved motor's output. A cloak's appearance conveys no invisibility, armour or salvage. |
| Trading, gifting or dismantling | No imported rights | A port accepts ore within a shared route allowance. Check by-products and withdrawals as well as arrivals. |
| Spending and property | No access through a visit | Permit local purchases within a budget while keeping land and ranked progression separate. |
| Designs and instructions | No automatic import or execution | A workshop accepts a versioned layout as data. The destination validates it and charges local labour, materials, time and capacity. |

Apply a destination's allowlist to **category and permitted action**. Classify from trusted definitions under a known version. An item name, image or seller's claim is insufficient. For example, a fantasy realm can show a wool cloak while rejecting a plasma rifle, even when worn, renamed or packed inside the cloak. Inspect nested parts, contents, outputs and attached capabilities before granting any functional or economic use. If the contents cannot be checked, leave the object out. A separately approved local appearance is still possible.

## A crossing that changes ownership or location

1. Show the visitor the destination, accepted items, local substitutions, restrictions and costs before committing. Explain refusals. Reject an unknown or changed rule version until the terms are checked again.
2. Verify the universe record, source export terms and destination acceptance. Bind the exact order, version, owner and destination. Check the same rules for a player, agent, delivery service, gift or market order.
3. Reserve stock and any aggregate allowance together. Account for split shipments across sellers and routes within the scope of the limit. Settle once or release the reservation. Reconcile uncertain outcomes against the authoritative record before retrying.
4. Test cancellation, replay, policy change, host loss and recovery from an old save. A rejected item must remain recoverable. Ending local permission may withdraw local use but cannot erase title or create a replacement asset.

## Current evidence and limits

Run `node scripts/neighbourhood.mjs` for the [three-house demonstration](neighbourhood.md). A cloak created in one home stays there, two other homes interpret it differently and the street ignores it. An existing journal settles signed gifts separately from the two simulation nodes.

Run `node --test test/realm-entry.test.mjs` from the repository root. The [experiment](../experiments/realm-entry.mjs) uses one existing v2 journal as the trusted source. A plain destination and a fantasy realm produce different local appearances for the same visitor. A third destination tests a two-unit limit on a batch of orders against three legitimately mined units. The number is illustrative.

These are previews. The test identifies the visitor and selects the source journal. The catalogue recognises one recipe. A batch shares one allowance only for that call. No session, persistent quota, recursive inspection, economic transfer or cross-host trust is implemented. Future enforcement must occur at the authoritative action boundary. Keep old histories replayable and independently review changes to economic or permission rules.

## Why connect at all?

Start with a stranded colony. A builder in a separate workshop returns a design using two small pumps and a manifold. The colony can accept the plan, reject it for excess power demand or build it from its own parts. The builder can learn which constraint mattered. Both applications remain useful on their own.

Later worlds test different promises. A creative district separates authorship, placement and hosting. A racing league tests performance limits. A shooter can return a bounded mission result without making another game depend on its availability. A shop tests licensing, refunds and continued use. The [roadmap](roadmap.md) prioritises the first playable test.
