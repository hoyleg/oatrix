# Move a live Quay journal to a second writer

Run from the repository root with Node 22.16 or later.

```sh
node scripts/quay-host.mjs
node --test e2e/quay-handover.e2e.mjs
```

The first command moves the writer during the last production round of the default season. The second also exercises competing destinations, an intervening source write, invalid first commands and incorrect checkpoints.

## What to look for in the report

At tick 69, Dara has a live work mandate and a final pump left to make. The old writer stops at entry 170 (`target`). The new writer receives seven signed commands, one at a time.

| Entry | What happens on the destination |
| --- | --- |
| 171 | Dara's delegate starts the final forge job under the existing mandate. The operator approves this exact first command. |
| 172–173 | Time advances to tick 72, the pump finishes and Dara revokes the mandate. |
| 174–177 | Dara offers each pump and Marsh buys it. Both titles pass to Marsh for 34 gross, including one unit of levy. |

The harness restarts the destination, checks both filled offers and unlocked pump titles in `sales`, and requires the full journal, checkpoint (`continued`) and state to equal the uninterrupted season. The old writer must still have exactly the state it held at tick 69.

The harness is disposable. It uses two separate SQLite journals and a small local SQLite file per host for its identity and role. It runs the hosts as children of a local operator and removes its own temporary directory on exit. Only the read-only replication service listens on loopback. Commands and role changes travel over inherited process channels. No hosting account or external service is needed.

## Who can write

The operator calls `handover(bundle, checkpoint)` with a reference season and a separately supplied final checkpoint containing the genesis hash, sequence and head. The demo gets both from the same experiment. The operator replays that history and pins the checkpoint immediately before the last delegated forge job. Only the prefix is loaded into the source. The operator retains the signed continuation to submit to the destination. This tests a planned move with known commands. In an actual move, the operator must know the trusted checkpoint and both host identities independently of the peer's claims. A valid old checkpoint alone cannot establish freshness.

The harness generates a fresh operator key and automatically signs two decisions to model explicit approval. Neither child receives this key. The operator controls host roles. The world's existing principals still sign every world command. The principals use public fixture keys. A founder's alternative one-tick advance is valid at the cut and is used to test refusal on both hosts.

| Step | Source | Destination | Evidence |
| --- | --- | --- | --- |
| Copy | Writable | Waiting | The destination pulls paged history from the source, verifies it by replay, commits to its own journal and signs readiness for that pair and checkpoint. |
| Retire | Retired | Waiting | The operator signs consent. The source checks readiness, consent and its exact current head under the local role lock. It durably seals this plan before signing a retirement receipt. |
| Approve | Retired | Waiting | The operator verifies the source receipt against the selected plan and signs a second approval including the digest of the first world command. |
| Activate | Retired | Only the approved first command | The destination checks both signatures, its identity and head, then dry-runs the first command through the world rules. It commits the new role and command digest before allowing a write. |
| Continue | Retired | Writable | The destination commits the approved command. Subsequent writes require a version 2 command signed for the current head. |

The role file serializes submissions and role changes with a SQLite write lock. Each request rereads the role under that lock. A different command signed against the original head could otherwise cross the handover intact. The destination refuses that command before the first append, then the ordinary head check refuses it afterwards. Neither host receives a new world privilege or adds an administrative event to the journal.

## Interruptions and limits

- If the source advances after readiness, the retirement attempt fails and the destination stays read-only. This drill supports a single move at one chosen checkpoint. A changed head requires a freshly coordinated plan.
- If a retirement reply is lost, reopening the source and repeating the same signed request recovers its receipt. The sealed source refuses a second destination, even with a second operator consent. There may be **no writer** until approval and activation finish. A missing source without retirement evidence gives no authority to promote.
- If the destination exits after activation, its role file still requires the same first command. Reusing an activation fails. After an uncertain append, reopen and inspect the journal for the exact command before deciding whether to retry. Role changes and journal appends commit separately.
- The harness kills and restarts the source after retirement and the destination twice, after activation and again after both sales. It submits to both hosts concurrently, requires the source to refuse the write and checks that the reopened destination has exactly the reference journal and state hash.
- The protocol assumes honest host software, a trusted operator, private local directories, reliable SQLite locking and storage that preserves committed files. Missing role files fail closed on restart. A local administrator can bypass the wrapper, copy keys or rewind storage and create two writers. This test cannot prevent such a split or prove agreement across independent operators. It provides no automatic failover, quorum, production key custody or protection against machine loss.
