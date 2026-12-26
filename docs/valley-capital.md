# When a workshop should replace its forge

A short horizon can make a cheap repair look best even when a rebuild would pay for itself over two seasons. The [capital adviser](../experiments/valley-capital.mjs) makes that judgement using the owner's cash, remaining forge life, current quotes and one completed season. The runner still has to check the actual work, payments and ownership.

## Worked decision

A workshop has 80 minor U and enough forge life for one more pump. It made nine pumps last season and gained 54 minor U from operations before seasonal overhead and investment. The owner uses that as an estimate of six minor U per new pump. Opening costs 18. Repair adds six pumps of life for 22. Rebuilding gives the forge 18 pumps of life for 46, including the two units of execution cost on the workbench.

| Decision now | Paid before production | Life after investment | Expected output | First season gain | Best next choice | Gain over both seasons |
| --- | ---: | ---: | ---: | ---: | --- | ---: |
| Keep | 18 | 1 | 1 | −12 | Close | −12 |
| Repair | 40 | 7 | 7 | +2 | Close | +2 |
| Rebuild | 64 | 18 | 9 | −10 | Keep | +26 |
| Close | 0 | 1 | 0 | 0 | — | 0 |

The one-season owner repairs. The two-season owner rebuilds. After rebuilding, nine pumps would leave another nine pumps of life. Producing those next season would earn 54 less the 18 opening cost. That gain of 36 outweighs the initial loss of 10. A fall in opening cash from 80 to 69 changes the decision. The owner would have only five left after rebuilding, below the six required to start producing, so the two-season owner repairs.

## Decision rules

- **Plan** compares the best two-season cash gain from each affordable first choice. It also considers closing after one season. Next season the owner makes a new decision using the then-current state. Today's forecast cannot bind that decision.
- **Short** compares only the coming season's gain. Both voluntary policies close when the best gain is zero or negative. Equal positive forecasts favour the lower immediate spend, then keeping, repairing and rebuilding in that order.
- **Replace** is a benchmark. If previous production exceeds remaining life, the owner tries to rebuild. Otherwise, or if rebuilding is unaffordable, the owner tries to keep the forge. If neither works, the owner closes. The rule can incur a predicted loss and never considers a repair.

Trading requires at least one pump of usable life and six minor U left after paying overhead and capital. A repair adds at most six uses, up to the lifetime limit of 18. A rebuild restores 18 uses. Closing ends trading permanently, with no further overhead or assumed liquidation income. The scorecard leaves the existing wear figure on a closed workshop. The adviser cannot dispose of assets.

For each projected trading season, expected output is the smaller of previous production and usable life. The adviser scales the last realised operating margin in proportion to expected output, rounds down to a whole minor U, then subtracts investment and overhead. Zero production implies zero projected operating contribution, even if selling previously made stock raised cash. Projected cash and unused life carry into the next comparison. A choice with too little working capital has a null forecast. The output includes its quoted cost and nominal capacity to explain why the owner passed.

## Limits of the estimate

The model holds last season's production, average contribution and current quotes constant during the forecast. It has no advance knowledge of customers, rainfall, refusals or rivals' choices. Slow sales, limited machinery and deliberate restraint can all look alike in its history. A workshop that ran out of capacity might therefore underestimate the value of a new forge. Likewise, one season of abundant rain could cause a profitable long-term business to close. This experiment assigns no resale value to residual capacity and allows no reopening by the departed owner.

Run `node --test test/valley-capital.test.mjs` from the repository root. The tests cover this example, reserve boundaries, zero production, a loss-making benchmark, ties, invalid inputs and direct enumeration of feasible cash outcomes for 480 sets of conditions.
