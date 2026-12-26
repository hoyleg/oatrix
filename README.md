# Oatrix

## The Valley Ledger · P0.10 review candidate

Follow Bob and Dara through four seasons of repairs, replacement, recovery and business closure. With a pump cap of 13, both workshops stay open and use 132 fresh ore. Buying back spent pumps keeps deliveries unchanged and cuts that figure to 16.

Run `npm run valley` with Node **22.16.0+**, open `.oatrix/valley/index.html`, then try a rebuild quote of 58 in season two. `npm run valley:verify` reproduces the evidence. [Experiments and results](docs/valley.md) · [Continue a SQLite book](docs/valley-book.md) · [Cross-machine relay](docs/valley-relay.md). Stacked on the Mill Towns draft.

## The Mill Towns · P0.9 review candidate

Two workshops can buy the same invention, decline orders, learn from refused collections and trade under separate spending limits. Two towns change their orders as water arrives. In the ordinary season both workshops adopt, the water shortfall falls from seven to zero, and both workshops earn less than when neither has access.

Use Node **22.16.0+**. Run `npm run mills` and open `.oatrix/mills/index.html` to compare 62 seasons, including a grid of 40 pricing options. Run `npm run mills:verify` to regenerate the evidence. The separate `npm run mills:handover` drill moves the writer during a live order. No installation or account is needed. [Results, assumptions, commands and review boundaries](docs/mill-towns.md). This draft builds on the Waterworks candidate.

## Replication review candidate (P0.7)

This branch adds **separate-file, separate-process checkpoint-pinned catch-up** on top of the reviewed P0.6 durable journal. It is not yet integrated into `main` and does not introduce consensus or automatic writer failover. Run `npm run demo:replication` for the three-process demonstration, or `npm run verify` for all checks. Requires Node **22.16.0+**, no package installation. Read [the protocol, exact operating commands and trust boundary](docs/replication-v0.1.md) and [verification](docs/verification-replication-v0.1.md).

The existing browser scenes remain fixed demonstrations. Replica APIs expose actual persisted state. No user setup is needed merely to commission a fresh code review; the reviewer should follow the brief in the candidate PR.


**Creation has inputs. Ownership outlives a host.**

Oatrix is an experiment in an industrial shared reality: participants contribute work, resources, tools or infrastructure; creation has a cost; useful outputs can earn rewards. Its eventual purpose is deliberately open. A software-building commons, an industrial simulation and a creative world are possibilities, not predetermined demand.

This repository contains a **working, bounded deterministic lab**, not a deployed blockchain or a production economy. It tests principles before spending money on inference, hosting or complex consensus infrastructure.

## Opt-in durable ledger candidate

The signer is integrated on main. This branch additionally tests **persistent
local ledger state**, independently of unmerged encrypted asset packs. Use Node
**22.16.0+**; no npm install or separate database is required. `npm run demo:durable`
performs real child-process crash/recovery checks in a new isolated directory.
To keep state across ordinary restarts, run `npm run ledger:init` **once**, then
`npm run start:durable`. Restart with only `start:durable`. A missing/corrupt
ledger is never reset automatically. The old `npm start` still resets on restart.

The browser screens remain fixed-scenario viewers. `/api/state` and
`/api/checkpoint` show the live persistent state. This is local SQLite, **not
consensus or production persistence assurance**. See
[the operating and recovery contract](docs/durable-journal-v0.1.md).

## The Waterworks · P0.8 review candidate

Can a workshop afford the improvement it pays for? The [Waterworks experiment](docs/waterworks.md) compares five ways to get a forge, then puts an actual scheduling change through a funded trial. A [three-process recovery drill](docs/works-recovery.md) checks the resulting title, sales and settlement receipts after the original host is lost.

On Node 22.16 or later, run `npm run works` and open `.oatrix/waterworks/waterworks.html`. The single file works offline. Run `npm run works:verify` to reproduce the results and `npm run works:recover -- paid` for the private pilot. Demand is a declared assumption. All units are disposable.

## Run it

Install a supported Node.js release, version 22.16.0 or later. No package installation, model credentials, database, Docker or paid service is needed.

```sh
git clone https://github.com/hoyleg/oatrix.git
cd oatrix
npm run verify
npm start
```

Open **http://127.0.0.1:8787** or **http://127.0.0.1:8788**. Both local hosts expose the same read-only experiment console and relay to the same in-memory **v2 machinery** journal. The six archived scenarios retain v1 rules and checkpoints. Restarting resets that server state.

The console now defaults to **Build the machines that build**, a seventh experiment. It shows a workshop manufacturing a forge, concurrent production on separately owned machines, an atomic sale and dismantling without minting currency. Expand the recipe definitions to inspect their exact JSON and digest.

The six original experiments remain: production and sale; identity continuity after host failure; lease expiry and cold restore; service-provider failure; founder intervention and release receipts; and provenance-aware handling of repeated claims. It is not a live game client or graphical login screen.

The signed CLI works through either host. All these identities use **publicly known fixture keys**:

```sh
node scripts/client.mjs alice transfer '{"to":"bob","amount":10}' http://127.0.0.1:8788
```

On shells that alter JSON quoting, run the tests and console first; the command above uses standard POSIX/PowerShell single-quoted JSON.

## Reviewed work mandates and signer

Opt-in rules v3 work mandates were reviewed and merged in PR #7. The corrected
portable signer and signed predecessor/state binding were reviewed and merged
in PR #8. The ordinary server remains v2; no migration is performed. Run
`npm run demo:work` or `npm run demo:signer` for their isolated demonstrations.
Their protocol boundaries and historical review evidence remain in
[work mandates](docs/work-mandates-v0.1.md) and
[signer resolution](docs/review-8-resolution.md).

## Compare the rules under adverse conditions

Open **http://127.0.0.1:8787/sweeps.html** after `npm start`. The comparison page contains **18 configurations × 2 fixed seeds**: no buyer demand, higher costs, concentrated capacity, tight budgets, public funding shortfall, lease/freehold return, missing or correlated backups, and service default. Select any row to inspect its exact inputs, metrics, assumptions and checkpoints.

```sh
npm run sweep         # JSON, summary and separate CSV tables in .oatrix/sweeps/
npm run sweep:verify  # recompute and reject an inconsistent report
```

For custom bounded configurations and optional replay journals, see [P0.3 experiments](docs/experiments-v0.3.md). No LLM, cloud account or additional installation is used. The page compares simulated consequences; scripted purchases are not evidence of demand.

Existing checkout, including one left on the old review branch: stop the server, then run:

```sh
git fetch origin
git switch main
git pull --ff-only
npm run verify
npm start
```

Git will stop rather than overwrite conflicting local changes. Do not use a hard reset to resolve that automatically.

## What exists now

- Pure integer-based world transitions, signed commands and a hash-linked replayable journal.
- Stable principals, root-key rotation, bounded delegation, revocation and host-bound login challenges.
- Fixed test supply, resource reserves, capacity-limited extraction and deterministic manufacture.
- Atomic indivisible-asset sales, settlement levies with fractional carry, and provider selection with exact terms hashes.
- Optional capped service escrow, jointly authorised receipts, duplicate protection and unspent-budget refunds.
- Separate asset title, content digest, freehold/lease terms and deployment location. Lease expiry does not erase the asset.
- Off-ledger content backups and restore checks against **current** ownership; no snapshot-based duplication of inventory.
- Disclosed founder pause/resume and release-manifest approval receipts. Nothing automatically installs or executes a proposed release.
- A local HTTP API, seven-scenario browser console, static export and unit/generated/replay/HTTP plus process-level end-to-end tests.
- Bounded reproducible comparison suites with declared assumptions, actual ledger replay and a read-only browser comparison view.
- Versioned, data-only recipes; owned one-job machine slots; separately bounded execution-provider capacity; cancellation and dismantling.

See [the v0.2 implementation and review boundary](docs/machinery-v0.2.md), [testing](docs/testing.md), and [current verification](docs/verification-v0.3.md) for what was actually tested and [limitations](SECURITY.md) before interpreting a passing test as a safety guarantee.

## What does not exist yet

No Byzantine consensus, production login/wallet, KYC, private ledger computation, encrypted room service, autonomous LLM runtime, general scripting VM, production ledger adapter, live provider marketplace or end-to-end quantum resilience. The journal does not implement blockchain consensus. A pair of gateways around one process is not a decentralised federation.

The tests establish model properties under their assumptions, **not demand, fair prices, useful AI judgement, independent operator honesty or economic sustainability**. Paying a fee in simulated U is not evidence that real compute was supplied. Repeated claims are grouped by declared provenance; hidden coordination is not detected.

## Design and contribution

Start with the [current green-paper baseline](docs/green-paper.md), [confirmed decisions and ADRs](docs/decisions.md), [architecture and data placement](docs/architecture.md), [protocol](docs/protocol.md), [experiment plan](docs/experiments.md) and [implementation backlog](docs/roadmap.md).

[AGENTS.md](AGENTS.md) and [CONTRIBUTING.md](CONTRIBUTING.md) define bounded work, review evidence and release discipline. No OpenClaw, Hermes, cloud-agent job or external model has to run this lab.

```sh
npm run check          # syntax and zero-dependency contract
npm test               # unit, generated-sequence, recovery and HTTP adapter tests
npm run test:e2e      # starts real child-process hosts; exercises signed workflows over HTTP
npm run verify        # all checks above/below, including process E2E and sweep reproduction, in one command
npm run recipe:check -- examples/recipes/plaque.v1.json # offline definition validation
npm run test:coverage  # diagnostic coverage, not a proof of correctness
npm run demo           # .oatrix/report.json and .oatrix/journal.json
npm run build:web      # static read-only console in dist/
```

The static `dist/` directory can be hosted separately from the authoritative services. Cloudflare deployment is documented, **not performed**, in [operations](docs/operations.md).

## Non-negotiable lab warnings

Test balances are resettable and have no redemption promise or guaranteed conversion into a future network. Do not use real keys, personal data, paid model credentials or valuable assets. The development server binds to loopback; do not publish it or tunnel it to the internet.

The founder retains bootstrap control until an evidence-based handover, not an invented calendar deadline. Inside the current model, the safety brake cannot confiscate property; outside the model, a maintainer controlling deployments can still replace the software. This is disclosed centralisation, not constitutional immutability.

Ownership is not perpetual free hosting. A current ledger record is not a backup of the underlying bytes. Unrelated providers do not automatically cover a failed provider's obligations in the model; this is not a blanket statement about legal liability.

**Licensing remains a founder decision.** Public repository visibility is not an open-source licence; see [LICENSING.md](LICENSING.md). No production monetary allocation or founder endowment is fixed by this repository.
