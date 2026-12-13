# BUILD-1 verification log

## Baseline and local setup

Base 4abac3a. Clean Node 24.19.0 and npm 11.6.2 install, no lockfile repair. Local Wrangler preview on port 3000 uses the migrated apps/web/.wrangler/state database and local queues. Keep BASE_URL unset. Use a fresh local state directory for independent suites so the public per-IP limits stay intact. Never point these mutation tests at a live tenant.

Chrome 159 reproduced the incorrect six-month banner after editing A to nine calendar months. The R01 to R02 Playwright test failed on “Supported by one.” at baseline while both cells showed Supported. Python 3.12.3 found no tracked tests directory. The combined Ruff command also reports this missing path. Ruff on services alone passed.

## M1 · Decision integrity

Start the trial, wait for all four PDFs, compare A and B on 2026-12-26, then edit the fire drill wording and window in Buyer requirements. Confirm the preview and save. Check the old run, rerun and inspect the page and both downloads. Independently change B training to 28. The browser suite also exercises single-buyer runs, reviewed history, reprocessing, source authorization, reset and the private file limit.

The API stores rule snapshots, buyer identities and applicable record revisions. The display, report and filters use those findings. The server retains original clauses and guards concurrent version edits. A delayed extraction refresh cannot supersede a mutation. Older runs without the new metadata prompt a rerun.

| Case | Checked | Supported | Insufficient | Missing | Review | Reused |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| R01 | 10 | 4 | 4 | 2 | 0 | 1 |
| R02 and R03 | 10 | 5 | 3 | 2 | 0 | 2 |
| R04 | 10 | 4 | 4 | 2 | 0 | 1 |
| R05 | 10 | 3 | 5 | 2 | 0 | 0 |
| R06 and R07 | 5 | 2 | 2 | 1 | 0 | 0 |

These are synthetic fixture results using the actual PDFs. The oracle is separate from runtime code.

M1 passed typecheck, lint, 27 Vitest cases, production build and 5 local Playwright journeys. The first private test encountered a proxy 500 while rejecting a large request. Bounded stream draining preserved the 413 response on rerun without increasing the upload limit. See apps/web/server, lib/run.ts, components and e2e/decisions.spec.ts.

## M2 · Officer workspace

Replaced the duplicated sidebar and vault prompts with compact navigation, inline search, a shared register and full-width phone dialogs. The first mobile inspection hid the highlighted date below the visible source. Rechecking after opening the dialog and resizing now reveals the exact quote. The editor scrolls fields separately from the preview.

Local Chrome checks covered 320, 390, 720, 768, 1280 and 1440 widths, reduced motion, a six-buyer private fixture and page two. At 200% browser zoom Chrome reported 712 CSS pixels for both inner and document width on the landing and comparison. Keyboard path uses Enter on a finding, Escape back to the same button, then Enter and review. The mobile menu returns focus on Escape.

Unique JS/CSS URLs from Chrome Resource Timing after production route loads, response bodies summed raw and gzip-compressed per resource using Node zlib. Includes browser preloads, excludes HTML, fonts, API data and on-demand previews. These are local asset bytes, not network latency. M2 figures precede the final accessible name adjustment.

| Route and asset | Base raw / gzip | M2 raw / gzip |
| --- | ---: | ---: |
| Landing JS | 493623 / 153114 | 493579 / 153038 |
| Vault and comparison JS each | 527053 / 163224 | 528933 / 164556 |
| Shared CSS | 42875 / 11761 | 25865 / 9023 |

Six Playwright journeys passed. No added runtime dependency. The inspection component remains lazy. Local screenshots use the before and m2 prefixes outside the repository.
