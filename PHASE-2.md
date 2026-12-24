# How Insights works

Follow one value through the app. A user logs 6,000 steps before lunch and 4,000 later.

1. In model.ts, totalsThrough uses a Map keyed by calendar day. Both entries share a key and total 10,000. For weekly trackers that key is the Monday date.
2. In analytics.ts, streaks checks the total against the current goal. It sorts dates and checks whether each qualifying date is one day or one week after the previous qualifying date. A gap resets the run. Only the current unfinished period gets grace.
3. In Insights.tsx, React gets entries and the selected date as props. It computes the streak again when the data changes. This is derived state. Storing a second copy of the streak would risk leaving it outdated after an edit.
4. In analytics.spec.ts, the split-log test exercises that rule without a browser. In insights.spec.ts, Edge checks what people actually see.

## Reading the numbers

The range selects two adjacent windows for averages. Each needs three logged periods. Averages include partial totals so far. The chart draws missing days at zero but averages skip them. Changing a goal also changes past streaks because goals have no version history yet.

The heatmap uses 15 calendar weeks for daily trackers and 52 weeks for weekly trackers. Select a cell to inspect the amount. Color intensity reaches its maximum at the goal, or at the largest visible amount without a goal.

Compare with sorts completed periods where both trackers have logs by the first tracker total. It splits them as evenly as possible without separating tied totals. Each bar shows the second tracker average in one group. We require seven shared periods and at least three per group. If either tracker is weekly, both use full weeks. Differences describe the logs and cannot establish cause.

## Try it

Run npm test with the dev server running. In the first analytics test change the second 5,000 to 4,999. Predict what happens to best and current, then rerun the test. Restore the original number afterward.

