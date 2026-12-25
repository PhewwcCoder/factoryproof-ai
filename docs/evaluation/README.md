# Evaluation

All records and buyers are synthetic. The assessment date is fixed at 2026-12-26. These small sets show that the app behaves as designed. They do not measure accuracy on real factory records.

| Part | Set | Latest result | Run on |
| --- | --- | --- | --- |
| Rules engine | 17 outcomes in `datasets/evaluations/public-demo-transcribed.csv`, 3 buyers | 17 of 17 match | 2026-12-25 |
| Ask records | 22 fixed questions, `apps/web/scripts/evaluate-ask.mjs` | 22 of 22 | 2026-12-25, Gemma 4 26B |
| Contradictions and buyer requests | 15 cases, `apps/web/scripts/evaluate-assistant.mjs` | 13 of 15 | 2026-12-25, Gemma 4 26B |

The rules result needs no model and runs in every unit test. The expected outcomes are kept apart from runtime code, and only tests read them.

The two misses: one of three contradictions in an English set was not found, and one buyer request timed out and fell back to keywords, which misread it. No clean set produced a false contradiction.

## Pending

- GPT-6.2 Sol with a valid key. That path is tested only with simulated responses and a rejected key.
- Vision OCR and FP-Extract. There are no measured results for either.
- Any set of real factory records.

## Run again

From `apps/web`, with the local app running:

```sh
npm test
node scripts/evaluate-ask.mjs
node scripts/evaluate-assistant.mjs
```

The last two use the daily AI allowance. Update the table and `docs/architecture.md` after a run.
