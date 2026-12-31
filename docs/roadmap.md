# Bounded implementation backlog

## Connected worlds priorities

Adopted 31 December 2026. Each significant addition must improve a concrete world experience or prove that two worlds can cooperate. [ADR-009](decisions.md#adr-009--universe-economy-and-realm-admission) defines the scope of shared assets and realm admission. The following stages are in priority order. The [entry previews](connected-worlds.md) and a separate [neighbourhood experiment](neighbourhood.md) exercise parts of the design.

| Stage | Deliverable | What would justify continuing |
|---|---|---|
| 1. Recursive manufacturing | Build a coolant pump from parts, install it in a ship, then remove it to save a colony. | The pump has one location and owner. Removal disables the drive. Cancellation, damage, repair, sale, salvage and replay cannot duplicate parts, raw stock, capacity or money. |
| 2. Offline strategy game | Start with five systems, one rival, abstract combat and twelve turns. Aim for a complete campaign in about 25 minutes. Automate routine orders with bounded budgets and human takeover. | Compare matched scenarios using interchangeable parts and generic industrial points. Look for improvised solutions and voluntary replay. Simplify if parts mainly add clicks. Test transport time and recovery losses so salvage cannot make supply lines irrelevant. |
| 3. Independent workshop | Publish a design brief and a versioned exchange format. A separately built workshop returns a solution without private code or a shared database. | The game validates units, power and performance using its own rules, builds from local stock and explains a refusal. Keep the campaign playable without the workshop. Measure how much help the implementer needed. |
| 4. Social realm | Residents meet, inspect a design and commission a refit. Exercise avatar-only entry and category rules in a second setting. | A local alias, consent, blocking and realm permissions work. A vote or visit grants no authority to spend. A closed or absent realm leaves the campaign playable. |
| 5. Steam playtest | Test a self-contained game with optional design exchange. Keep token issuance and exchange outside the product. | Players choose to return and seek more designs without an artificial reward. Evaluate game appeal and demand for connections independently. |
| 6. Wider federation | A third developer integrates a different world using published examples. | Test version differences, duplicate orders, a disappeared provider and refusal without data loss. Require evidence of reuse before generalising. |

The first game is a proving ground. Keep rendering, physics and immediate combat inside each game. Test persistent results against the common rules. Prioritise a demonstrable need before adding infrastructure. The original foundation and review work below remains applicable. It does not require a ledger deployment before the game prototype.

### Parallel test of hosting and world accounts

The local neighbourhood runs on two processes. Next test losing the controller as well as a node. Recover the latest acknowledged room on a replacement process, reject an older save and ensure recovery cannot restore spent money, duplicate a gift or undo a withdrawal of sharing permission. Keep this separate from the first pump and colony gameplay experiment.

Before broadening settlement, measure conflicts between independent signed transfers. Current intents pin the entire journal head. Preserve the reviewed checks until a separately reviewed design can isolate unrelated writes while still rejecting stale approvals, overspending and replay.

This roadmap schedules no work and authorises no service purchases, public distribution or changes to live economic rules.

## P0 — executable foundations (this bootstrap)

Implemented: deterministic transitions, authority, root rotation/delegation, host-neutral signed relay, primitive industrial jobs, sale/levy/escrow, title versus placement, content backup adapter, replay, safety brake, manifest receipts, reference evidence notebook, local API and six-scenario viewer.

Not claimed: independently secure source, real provider delivery, Byzantine consensus, encrypted storage, economic adoption, a live agent society or production licensing.

## P0.1 — independent review and stronger model boundaries

**Deliverable:** external review of the actual integrated commit, not this author's assurance.
**Acceptance:** new failure tests for raw conservation, escrow/levies, signer epochs, signed-price races, pause semantics, journal replay and restoration; document accepted residual risks. Do not merge code and self-approve the same critical decision.
**Exclude:** changing licence, issuing money, registering real identities or buying services.

## P0.2 — explicit industry and capacity model (implemented, PR #5 merged)

**Deliverable:** versioned declarative recipe definitions and machine-capacity ownership, with deterministically enforced metering and human-readable documentation.
**Acceptance:** copying a blueprint does not copy materials, active capacity or inventory; no production/dismantling loop mints U; generated recipes cannot expand authority; scarcity/demand assumptions are exposed.
**Exclude:** arbitrary native code, new language invention as a prerequisite, open-ended model workers.

## P0.3 — economic and retention sweeps (implemented candidate)

**Deliverable:** deterministic scenario runner with parameter files, predeclared demand assumptions and machine-readable metrics.
**Acceptance:** compare fees, levy rules, capacity concentration, storage losses and reactivation policies; distinguish accounting validity from artificial demand. Repeated seeds reproduce results.
**Exclude:** claims about market adoption from scripted purchases.

## Scoped-work mandate follow-up — review before activation

The PR #5 review confirmed that legacy delegation caps U, not material use. Add a separate, explicitly opted-in work grant for cumulative materials/extraction, recipe/machine/provider scope and admission count. Preserve old replay semantics. Test rejected actions, cancellation/regrant churn, races and key rotation. This is a critical authority change and requires fresh review; do not silently substitute it into the reviewed baseline.

## P0.4 — production identity design, then a narrow signer spike

**Deliverable:** host-neutral identity/authority specification and independent transaction signer with origin-bound login.
**Acceptance:** a hostile gateway cannot substitute a principal, action or destination; key rotation/recovery preserve identity across hosts; passkey RP scope is explicitly handled; no private key is given to a provider; recovery does not create extra citizenship.
**Exclude:** real KYC collection or an assumption that any host can use an unrelated origin's passkey.

## P0.5 — portable encrypted asset packs

**Deliverable:** versioned manifests, encryption/key custody choices, provider-independent import/export and measured cold restores.
**Acceptance:** test byte loss, corruption, version change, sale while offline, key loss, depleted hosting budget and restore elsewhere; no old snapshot restores title or inventory; publish what remains unrecoverable.
**Exclude:** claiming that encryption solves confidential economic validation.

## P1 — Besu/QBFT enforcement experiment

**Deliverable:** selected ledger-backed authoritative transitions with pinned versions and controlled validator keys.
**Acceptance:** identical valid/invalid traces against P0 and contracts; independent operators replay and reject invalid state; partition/crash tests; no exposure of private content; clear handling of off-chain receipts. An anchor-only oracle is labelled as such, not sold as deterministic on-chain enforcement.
**Exclude:** external token sale, proof-of-work issuance, unsolved quantum guarantees.

## P1.1 — contribution and release integration

**Deliverable:** signed manifest policy, repository review gates and an offline verifier that nodes can use before activation.
**Acceptance:** changing source/build/migration invalidates approval; a candidate cannot weaken its own review policy; CI compromise alone cannot authorise new rules; old rules authorise the transition. Founder emergency paths are explicit and audited.
**Exclude:** installing arbitrary PR code on operators automatically.

## P2 — optional funded provider and agent pilots

Only after P0/P1 outcomes justify them: provider offers and measured SLA, usage receipts, bounded model runtimes, human takeover UI and adversarial review. Choose per-run budgets and kill conditions. Real model calls are not necessary just to populate scenes.

## Decisions before an external launch

Software/content/inbound licences; accountable legal structure; production property and lease templates; monetary issuance and convertibility; founder allocation and intervention powers; secure identity/recovery; data and confidentiality obligations; compensated operator roles; supported liability and dispute contracts; independent security and quantum migration review. None should be invented by a coding agent.
