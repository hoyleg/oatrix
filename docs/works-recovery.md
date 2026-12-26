# Recover a working forge after its original host disappears

Run from the repository root on Node 22.16 or later.

```sh
node scripts/works-recovery.mjs
node scripts/works-recovery.mjs paid
node --test e2e/works-recovery.e2e.mjs
```

The first command prints a JSON report. The second repeats the drill on the paid controller order, verifying both settlement records by command digest. The third also challenges the trusted checkpoint and repeats the drill after Cora cancels collection. Compare `completedJobs` with `customerOwned` to see how many finished pumps reached Cora. Each run uses temporary directories, public fixture identities, three child processes and three separate SQLite databases on one machine. It needs no credentials, external services or persistent data. Cleanup removes only the run's own temporary directory.

## What the drill checks

1. The owner supplies the signed history of the default grant case and a separately retained target containing its genesis hash, sequence and head. The demo obtains both from the same experiment runner. A real operator would need an independent way to establish which target to trust.
2. The harness replays the history into SQLite, checks Bob owns the forge and counts his completed jobs on it. It also replays the earlier point when Alice owned the forge and makes a cold copy of its fixture content against that historical state.
3. A peer fetches the signed history over loopback HTTP, replays it and commits it to its own database. Once caught up, the peer must reject the earlier, pre-sale checkpoint.
4. The harness kills the source process, waits for exit and removes its temporary database. Only then does it create the third database. The third process must recover through the surviving read-only peer, reject the earlier checkpoint and refuse a signed transfer with HTTP 403.
5. After stopping that process, the harness reopens the third database against the retained target. It compares every journal entry and the resulting state with the original. It then checks that Alice cannot associate the old copy with her account, Bob can recover the exact bytes and neither attempt changes the ledger.

The owner harness still has the source trace so it can compare results. The recovery process receives the initial database, the trusted target, the older test checkpoint and the peer's URL. It receives no source journal file. A shorter history presented against the full checkpoint fails. A fresh operator who trusts an old target from the outset could still accept obsolete history.

## Reading the content result

| Report value | Content path exercised |
| --- | --- |
| `plaintext-fixture` | The normal branch uses the in-memory test backup. The harness supplies the authenticated owner context. It makes no confidentiality claim. |
| `encrypted-disk-pack` | A combined checkout with the PR #9 pack modules stores encrypted bytes in a separate disk archive. The owner harness retains the pack key and signs a fresh restore approval for each fixture identity against the recovered head. |

The encrypted path is selected when `src/asset-packs.mjs` is present. Its archive and file-identity dependencies must load successfully. A failure there aborts the run. The report never includes the key. The harness models a successful handover of content and key to Bob. It does not implement a handover protocol. Alice could still read a private copy if she kept its key. The check concerns current ownership.

A recovered title cannot reconstruct missing content. The common machine, storage and administrator remain shared failure risks. This drill tests a process loss after replication and restores **read-only access**. It does not establish consensus, independent operator agreement, automatic writer succession or recovery of transactions beyond the retained checkpoint.
