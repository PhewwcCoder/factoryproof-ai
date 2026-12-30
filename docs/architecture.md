# Cloudflare-first, free-only MVP

Next.js App Router runs through vinext on Workers; Hono routes share the same Worker. D1 stores tenants, sessions, versioned records, audit entries, rate counters and bounded original-document BLOBs. Queues handles PDF extraction. Hourly cleanup cascades deletion of expired demo tenants.

The final free-only instruction supersedes the earlier R2 preference. No R2 subscription or paid plan is activated. Private sources are limited to 1 MB, 100 pages, and 100 documents per tenant. Public trial creation is capped at 100/day globally; provider quotas fail rather than upgrade billing.

Pure domain rules: apps/web/server/domain.ts. Extraction: extraction.ts. Original storage: documents.ts. Persistence: store.ts. These boundaries permit future R2, PostgreSQL/pgvector, other models and Python workers without frontend changes. services/api retains the earlier Python reference implementation and is not deployed.

Pipeline: validated upload -> private original -> queued extraction -> actual page text -> source-cited facts -> type-filtered candidates -> deterministic checks of every candidate -> versioned findings -> review -> report. Type matching never establishes support. Unsupported extraction, ambiguous facts and conflicts require review.

The public demonstration uses eight synthetic records: four supplied PDFs plus Markdown, Excel, CSV and Bangla text files. Buyers A and B are transcribed from the contact sheet; Buyer C covers the other formats. All three are fictional. Assessment date: 2026-12-26. No evaluation CSV is imported by application code. Isolated sessions prevent visitor data mixing. Reset revokes the old session and creates a new tenant. Public uploads are disabled; private uploads require a provisioned account.

A demo session writes its tenant, buyers, rules and files in one D1 batch, then queues every record in one `sendBatch`. Workspace screens change in the browser through `components/workspace-link.tsx` and `workspace-route.tsx`, without a page request. The API still checks the session and tenant on every data call.

## Workspace data and performance

Paths below are relative to `apps/web`. The Worker composes seven Hono routers from `server/routes/` in `server/api.ts`. The middleware in `server/http.ts` applies the body limit, response headers and origin check before public health, demo and login routes. Remaining routes require a session. Database queries use the session tenant. Server guards use the role predicates in `lib/permissions.ts`. The demo assessment date comes from `lib/constants.ts`.

The seven folders in `features/` group documents, buyers, comparison, readiness, reviews, reports and assistant screens. Shared controls, navigation, alerts, mutation handling and the statically imported Inspection dialog remain in `components/`. The import list in `app/globals.css` fixes the cascade order for `app/styles/`. Documents and Reviews have independent filters.

| Request | Behavior |
| --- | --- |
| `GET /api/workspace` | Return document metadata with `page_count`. D1 omits pages from query results. Select the latest run and 50 most recent audit entries by descending creation time and ID, then return audit entries oldest first. |
| `GET /api/documents/status` | Return IDs, processing states and available revisions. While processing, poll after 1.2, 2.4, 4.8 and then 5 seconds. Pause in hidden tabs and check on return. A changed list, status or revision triggers a workspace refresh. |
| `GET /api/documents/:id` | Load the full record for inspection. An inaccessible document returns 404. The workspace keeps up to eight sources in memory and checks revision and status before reuse. |
| `GET /api/search?q=…` | Return matching IDs and scores. The browser combines immediate filename and type matches with passage hits after 250 ms, cancels superseded requests and caches up to 20 queries per mounted document screen. |

Server-side comparisons still verify exact quotes against full page text. Reports and assistant routes retain tenant-scoped access to original records. Search scores never determine findings.

### Recovery during refresh and inspection

Transient background failures retain the current workspace. After three consecutive failures, an English or Bangla notice offers an immediate retry. Automatic checks continue with a five-second maximum delay. If the status check finds a change but the workspace request fails, the next attempt retries the workspace request. A successful read clears the failure count. HTTP 401 stops polling and prompts sign-in. A failed refresh after a successful write still blocks further edits until reload.

Inspection stores the document ID and follows the current summary by ID, revision and processing state. When a source read disagrees with its summary, the client fetches a fresh workspace and reads the source once more. It publishes the new workspace only after those reads agree. A second mismatch leaves the user with a manual retry. The comparison keeps its saved finding and citation. The dialog flags revision changes and highlights only an exact quote on the cited page.

### Reproducing the measurements

Run `npm --prefix apps/web test -- workspace-size --reporter=verbose --silent=false` from the repository root. The fixture uses Node SQLite with the D1 migrations, the eight synthetic files and the 17 rules at 26 December 2026. It repeats the same comparison under fixed-width IDs. The last case replaces the documents with 100 single-page synthetic records containing 40,000 ASCII characters each and retains the comparison history.

| Fixture | SQL results before (bytes) | SQL results after (bytes) | HTTP body before (bytes) | HTTP body after (bytes) |
| --- | ---: | ---: | ---: | ---: |
| 8 documents, 1 run | 69,025 | 62,077 | 61,673 | 55,018 |
| 8 documents, 100 runs | 3,849,934 | 62,077 | 61,673 | 55,018 |
| 100 large documents, 100 runs | 7,857,680 | 74,371 | 4,067,193 | 65,593 |

SQL results count UTF-8 bytes in JSON-serialized result arrays for record queries. HTTP figures count uncompressed response bodies. For each fixture the [benchmark](../apps/web/tests/workspace-size.test.ts) replays the unbounded queries and response serialization from `63acbf8`, resets the byte counter and calls the current workspace endpoint against the same rows. It checks that both versions return the same comparison and that extra run history does not increase the new result sizes. These measurements exclude database storage reads, transport compression and network latency.

### Writes and recovery

Create rules with `POST /api/requirements`. The server assigns a fresh ID and version 1. `PUT /api/requirements/:id` checks the buyer and version and batches the update with the history entry. The store refuses upserts across record kinds.

`server/processing.ts` assigns each extraction a start time and attempt ID. If dispatch fails, the API returns 503 and marks new files as errors or restores the previous record for reprocessing. After ten minutes a writer can retry, using creation time for legacy records. Only the active attempt can commit a result. A final delivery failure tries to record an error. Keep the three-delivery limit in `server/jobs.ts` aligned with two retries in `wrangler.jsonc`. If storage remains unavailable, retry when storage recovers and the timeout elapses. Comparison stays blocked while any document is processing.

## Architecture viewer

The `/architecture` page draws four pipelines from `components/pipeline/pipelines.ts`: evidence, Ask records, AI engine and FP-Extract. Each step carries a delivery stage. The moving text is synthetic sample data. `tests/pipelines.test.ts` checks that every arrow and every animated move joins real steps. When a delivery stage changes, update that file and this document together.

## Guided model and Ask records

Code: `apps/web/server/ai`. A guide (`guide.ts`) gives an open model a role, worked examples and a strict JSON schema. No weights are trained. The text model is Gemma 4 26B and the embedding model is bge-m3, both on Workers AI. Both names live in `model.ts`, so a fine-tuned model can replace them later. When the `OPENAI_API_KEY` secret is set, GPT-6.2 Sol answers first through the OpenAI Responses API. Workers AI answers if OpenAI fails, takes over 15 seconds, returns an invalid reply or reaches its daily cap.

A question to `POST /api/ask` takes the cheapest path that can answer it:

1. `intent.ts` recognizes common record questions (expiry, open items, renewals, inventory) in English and Bangla. `records.ts` answers from D1 and the rules engine with no model call.
2. For other questions, `knowledge.ts` finds passages by keyword (BM25) and by meaning (vectors), then merges the two rankings. Vectors are stored in D1 per tenant, document and revision.
3. The model either picks a record lookup or answers from the retrieved lines. It cites line numbers only. Code turns them into verbatim passages.
4. `ask.ts` drops an answer that has no citation, states a number the cited lines lack, contains a link or gives a compliance verdict. The user then sees the closest passages instead.

If the model is off, slow or over its cap, record questions still work and other questions return the closest keyword passages.

During extraction, `extract.ts` asks the model for fields only when the form parser cannot identify the record type. A value is kept only if its cited line states it. The record stays in Needs review, so the rules engine cannot report it as supported.

### Contradictions

`POST /api/assist/conflicts` compares a workspace's records with each other. Two checks need no model: more participants than workers present on the same date and unit, and two records of one type and date with different values. The model then suggests other pairs by line number. `conflicts.ts` keeps a pair only if the passages exist in two different records, state different values and support every number in the explanation. Up to 24,000 characters are read per check. The screen names any record that was cut or left out. Results never change a finding.

### Buyer requests

`POST /api/assist/request` reads a pasted message. The model lists requested records and a deadline by line number. A date the message does not write out, such as "next Friday", is marked for confirmation. Statuses come from the rules engine and the draft reply is built from fixed sentences, so only supported records are called ready. Without a model, record names and one written date are found by keyword.

### Tested and pending

Tested on 2026-12-25 against a local app with the real model: 22 of 22 fixed questions passed, 19 used the model, with a mean of 16.3 neurons and a median of 1.6 seconds. The set is small and uses the synthetic demo records. The contradiction and buyer request checks (`scripts/evaluate-assistant.mjs`, 15 synthetic cases) passed 13 of 15 on the free Gemma model in the latest run: it missed one of three contradictions in one English set, and one request timed out and fell back to keywords, which misread it. No clean set produced a false contradiction. With a rejected OpenAI key, requests fell back to Gemma.

Pending: a run with a valid OpenAI key (that path is tested only with simulated responses), a larger evaluation on real factory records, and a review control that confirms AI-suggested fields.

## Saved comparisons

The Worker filters candidates by type, then evaluates every matching document. It ranks the resulting statuses and breaks ties by document ID. The run payload embeds selected rules, buyer identities and applicable record stamps. Each extraction writes a new revision. Existing runs remain readable without a migration. The browser treats missing snapshots as historical and compares live inputs with saved versions in `lib/run.ts`. A document contributes to reuse only with support for two distinct buyers.

Rule writes use a tenant-scoped version guard and a batch that preserves history. Reviews update only the matching finding within the tenant and run. Reports use the requested subset of saved findings and reject reviewed exports if any included decision lacks approval. The original-file endpoint checks the active tenant again.

### PDF reports

`lib/report.ts` turns one saved run into the report content: gaps, ready records, next steps, dates that run out within 90 days, and every check with its passage. The Reports screen and `GET /api/runs/:id/report` use the same function. The route enforces the tenant, the buyer filter and the approval gate, then returns JSON. `lib/report-pdf.ts` draws the PDF in the browser with `pdf-lib`, which loads only on the first download. No PDF is stored or sent to the server. Bangla passages are drawn as images so the letters join correctly, so that text cannot be copied from the PDF.

## Collection projection

Given one tenant-authorized run, `apps/web/lib/collection.ts` visits each non-supported atomic check. Its identity is the saved finding ID and original check index within that run. The projection never interprets reason prose or writes a review. It uses the structured rule, status, field or sign-off role, exact scope, assessment date, type, periods, thresholds, required fields and applicable record identity.

A complete reporting interval can identify a missing register. A validity request requires the same source record. Event-specific requests require an identified record and a supported event date citation. Unknown identity and unresolved evidence keep separate origins. Requests sort by distinct buyer count, then their deterministic key. Each link selects the precise check in the inspection dialog. The report endpoint filters by buyer before grouping and applies the same approval gate to the scoped findings. There is no task store, optimization claim or cross-document inference.
