# How a Quay workshop chooses work

Bob and Dara each run the same small Bayesian model with their own order history and risk preference. The model proposes one feasible bid or declines the entire list. Its only learned quantity is the chance that a particular customer will honour the next contract. It uses no remote model or account.

## A decision that changes after a refusal

Suppose the owner sets caution to 25. The two customers have no recorded history. Either contract would cost the workshop 18 minor U on refusal.

| Customer | Cash gain if honoured | Initial estimated margin | After Marsh refuses a previous contract |
| --- | ---: | ---: | ---: |
| Marsh | 10 | 1.875 | −3 |
| Ridge | 9 | 1.125 | 1.125 |

Initially the workshop prefers Marsh. After one refusal, the same bids favour Ridge. The other workshop's estimates stay unchanged unless it has its own new evidence. This example is exercised by the resident tests. Margins here are scores for comparing choices. All real transfers still use integer units.

## Inputs and calculation

The runner supplies the owner's caution from 0 to 100, up to 32 direct contract outcomes and up to 128 feasible bids. Each awarded contract supplies at most one observation, regardless of the number of units. Only honoured and refused outcomes count. Bids that lost, messages, undelivered proposals and future outcomes have no place in the history. Each bid gives its net cash gain on success and the magnitude of its loss on refusal, both from 0 to 100,000 minor U.

Each customer's starting distribution is Beta(3, 1). This is an assumed 75% chance of payment, with the weight of four observations. Each honour increments the first count and each refusal increments the second. The next forecast is the first count divided by their sum. Replaying the same local history reconstructs the model without a separate mutable cache.

The owner sets the weight on losses. At zero caution a loss counts once, at 25 it counts 1.25 times, and at 100 it counts twice. The score subtracts the refusal probability times the weighted loss from the honour probability times the gain. A positive score is required. Ties favour the first supplied bid.

The displayed probability is rounded down to basis points. Ranking uses the original counts. Scores are in millionths of a minor U, truncated towards zero. With at most 36 observations including the prior, two distinct exact scores differ by at least 1 / (100 × 36 × 36) minor U. The chosen precision therefore preserves strict ordering and the sign of every nonzero score.

## Where the model can be wrong

The model assumes each customer's reliability stays constant, however large or small the contract. A customer could honour cheap orders before refusing a costly one. A workshop that stops bidding also stops seeing new evidence. The model does not automatically spend money to explore that uncertainty.

The function rejects extra fields, unknown customers, duplicate IDs and bids that reuse a prior outcome ID. Those checks cannot prove that an outcome occurred, that a new ID represents new evidence or that the caller associated a history with the correct workshop. The runner must obtain the owner's direct observations, check every proposal against current terms and independently enforce budget and authority. The model cannot sign a command, grant a mandate or call the ledger.

Run `node --test test/quay-resident.test.mjs` to reproduce the choices and input boundary checks.
