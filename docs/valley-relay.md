# Continue a workshop on a different machine

Can a second operator pick up a season, make the next decisions from the inherited businesses and reach the same outcome as uninterrupted operation?

Run `npm run valley:relay` for the three stages in one process. Run `node --test e2e/valley-relay.e2e.mjs` for separate local processes, output-file transport and tamper checks. Use Node 22.16 or later. No third-party packages or account credentials are required.

The [pull request workflow](../.github/workflows/valley.yml) runs the same protocol across three disposable jobs. The second job gets the first season only. The third job gets just two signed receipts.

| Job | Runtime | Work |
| --- | --- | --- |
| First | Ubuntu, Node 22 | Complete one season and send its original signed journal, checkpoint, report and workshop memory. |
| Second | Windows, Node 24 | Check the received data, independently regenerate the first season to verify off-ledger claims, restore the supplied history and make fresh decisions for season two. Return a receipt binding both seasons to this particular source receipt. |
| Audit | Ubuntu, Node 24 | Recompute the first season and a separate uninterrupted two-season run from genesis. Check both complete result hashes, checkpoints and the unchanged prefix. |

## Read the evidence

In the audit job's output, compare `source.body.target` and `successor.body.target`. The genesis hash stays the same. The sequence increases by `added`. The second history must start with the exact first-season journal, including its original signatures. Both runs must also agree on the first season's report. A mismatch stops the job.

The audit prints a compact `seasons` record from its verified reference run. Check that both workshops enter season two with the cash and remaining forge capacity they had at the end of season one. The test separately checks both carry-overs.

Each `history` digest commits to the entire result, including off-ledger memory. The successor's `link` commits to the full first receipt. Its fresh challenge distinguishes two transfers of the same history. The workflow run ID and checkout SHA bind the receipts to their execution context. The economic history is deterministic. The receipts can change on each execution.

## Transport and limits

The first job serialises the complete result as canonical JSON, compresses it with raw DEFLATE and splits the base64url representation into six output fields of up to 16,000 characters each. A dot marks an unused field. There is a hard limit of 1 MiB before compression and 96,000 encoded characters after compression. A missing, altered or oversized transfer fails before the successor can continue. The receiver checks the signed compressed digest, limits decompression to the declared size, checks canonical encoding and verifies the result against the retained checkpoint and complete history digest. There is no fallback to a new world. Only the first season is transported this way. A longer-running installation would need a separate storage protocol.

The job outputs contain public simulation data and may appear in logs. Every checkout can reproduce the public fixture signing keys. A test gives Bob one extra use of his forge in memory and re-signs the packet with the correct fixture key. The independent first-season check still rejects it. These checks establish reproducibility under the same program and inputs. They cannot establish the truth of observations or detect an error shared by every copy of the program.

The original job exits before the successor starts. There is no shared database, no automatic writer promotion, and no protection against an operator deliberately continuing two branches. Replaying an entire valid exchange remains possible. The [planned writer transfer](quay-handover.md) exercises separate controls for live write authority.
