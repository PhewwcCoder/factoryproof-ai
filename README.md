![FactoryProof AI homepage animation showing how two buyers assess the same fire drill](docs/images/factoryproof.gif)

# FactoryProof AI

**Can three buyers use the same fire drill report?** On 26 December 2026, a drill held on 26 April is eight months old. Buyer A accepts only the last six months. Buyers B and C allow twelve. A factory team can reuse the April report for two buyers and see exactly why the third needs a newer one.

FactoryProof helps garment factories check Bangla and English records against buyer checklists, trace each finding to its source and prepare a reply. **All demo records are synthetic and the buyers are fictional.** Results describe the available evidence. FactoryProof does not certify compliance.

[Run locally](#run-locally) · [Try the demo](#try-the-sample-workspace) · [How it works](#how-factoryproof-works) · [Benchmarks](#workspace-performance) · [Evaluation](docs/evaluation/README.md) · [Deployment](docs/deployment.md)

## Try the sample workspace

Open [FactoryProof AI](https://factoryproof-ai.aryan-sharar.workers.dev) and choose **Try with Sample Documents**. To start the app on your computer, follow [Run locally](#run-locally). Each demo session starts with eight files, three buyer checklists and a fixed assessment date of **26 December 2026**. Use **Reset demo** to restore the sample.

### 1. Find a factory record

The demo opens in **My company** with eight synthetic documents. Search by filename, record type or passage. Select a file to see its source text or preview the original PDF. A **Ready** file has finished processing. Its contents may still fall short of a buyer’s rules.

If extraction fails, select **Reprocess file** beside the document. A file still marked **Processing** can be retried after ten minutes. Wait for processing to finish before starting a comparison.

![My company lists eight synthetic files with processing status, type and version](docs/images/documents.png)

<details>
<summary>Inspect a Bangla first-aid record</summary>

Select the last file. Compare the inspection date in the original Bangla passage with the date in the extracted fields. Each field links back to the page that supplied it.

![The Bangla source passage and extracted inspection details side by side](docs/images/bangla-source.png)

</details>

### 2. Check the buyer’s rules

In **Buyer requirements**, select a buyer and expand a requirement. A buyer may specify a date range, a minimum attendance count or a required sign-off. The fire drill rule for Buyer A also requires the safety officer’s signature.

![Buyer A’s checklist showing the fire drill, training and inspection requirements](docs/images/buyers.png)

### 3. Compare buyers side by side

Choose **Cross-buyer comparison → Run comparison** with all three buyers selected. The first run shows **8 supported, 6 insufficient and 3 missing** across 17 checks. A record counts as reusable when it supports requirements for more than one buyer.

![The comparison chart and fire drill results for three fictional buyers](docs/images/comparison.png)

In **Buyer results**, the evidence column shows the shared record date or value once. Each buyer’s cell shows the result and any buyer-specific limit. A dash means that buyer has no rule for the evidence. On phones, only buyers with a rule appear. **Missing** means a rule applies and no matching record was found.

Select the **Fire drill record** result under Buyer A to inspect the full rule, version and source. Page one identifies 26 April as the exercise date. The six-month window starts on 26 June. That two-month gap explains the result.

<details>
<summary>See the highlighted source and try changing a rule</summary>

![The fire drill log highlights 26 April beside Buyer A’s date check](docs/images/source.png)

In **Buyer requirements**, edit Buyer A’s fire drill window and wording to nine months. Review the preview and save. The app flags the previous results until you rerun the comparison. All three buyers can now use the April record.

For a different experiment, change Buyer B’s training minimum from 25 to 28. The attendance record lists 27 people. Rerun to see which buyer can still use it. Reset the demo and run the default comparison again before continuing.

</details>

### 4. Collect the missing evidence once

Choose **View 6 collection requests** to jump to **What to collect**. The list groups nine affected checks into **six requests**. The existing electrical inspection certificate expired on 30 November. A current certificate with the right sign-off could resolve three checks, one for each buyer. Select a buyer to inspect the exact rule. After changing the inputs, choose **Rerun comparison** to refresh the results.

![One electrical certificate request links to three buyer checks](docs/images/collect.png)

A missing record means the workspace lacks evidence. The activity may still have taken place. Request the original record and never recreate a sign-off.

### 5. Read the company dashboard

Return to **My company → Readiness**. The chart counts checks. The **56/100** score gives full credit for supported evidence, half for inconclusive findings, a quarter for insufficient evidence and zero for missing evidence. The [formula](apps/web/lib/kpi.ts) rounds `100 × (8 + 6 × 0.25) ÷ 17` to 56.

Choose **View 6 collection requests** under the score to open **What to collect**. The summary also links to the relevant files and decisions.

- **Reusable records** lists the two files that support multiple buyers.
- **1 Expired certificate** opens the electrical inspection certificate at the cited expiry date.
- **Reviewed** opens the Review queue and counts every recorded decision. Only approvals count toward a reviewed report.

Expand **Requirement × buyer matrix** to inspect a finding and its source.

![The readiness dashboard separates the weighted score from the number of checks](docs/images/readiness.png)

## Use the assistant

### Ask a question in English or Bangla

In **Assistant → Ask records**, try “If we renew our electrical inspection certificate, how many buyer requirements could be resolved?” The answer uses saved checks. Open a source to verify the dates.

![An answer lists three affected buyers and links to the certificate](docs/images/ask.png)

<details>
<summary>Read a buyer’s email and prepare a reply</summary>

In **Buyer request**, paste the message or choose **Use a sample message**, then **Read request**. Review the deadline and the requested records against the selected buyer’s saved rules.

![The sample email becomes a dated list of records requested by Demo Buyer A](docs/images/buyer-request.png)

Edit the draft before sharing it. The app sends nothing automatically.

![Editable draft reply based on the requested documents](docs/images/reply.png)

</details>

### Show a possible contradiction

In **Assistant → Contradictions**, choose **Add to records** beside the [optional synthetic attendance register](datasets/public-demo/optional/09_attendance_register.csv). **Download CSV** saves a separate copy. Once processing finishes, select the register and drill log, then choose **Check records**.

![The drill log lists 82 participants and the optional attendance register lists 61 workers present](docs/images/conflict.png)

The counts differ by 21 on 26 April. Open both passages and check who each record includes. This flag prompts human review and leaves buyer findings unchanged.

## Review and share

Use **Review queue** to inspect findings and record reviewer decisions. Its badge counts findings awaiting a decision and disappears when the queue is clear. **Inconclusive** counts only findings the rules could not resolve. The first demo run has 17 pending decisions and zero inconclusive findings.

**Reports** groups supported records, gaps and next steps. Choose **Open review queue** on a draft to review findings. Download a PDF for all buyers or one buyer. A single-buyer download contains only that buyer’s requests.

![Demo Buyer A’s evidence report with missing items, available records and next steps](docs/images/reports.png)

<details>
<summary>See the review queue</summary>

![Pending findings with their evidence status and reviewer status](docs/images/review.png)

</details>

## How FactoryProof works

The web app runs on Cloudflare Workers with vinext and Hono. Queues process documents. D1 stores workspace data and private originals as bounded BLOBs. Sessions scope access to each workspace. The demo uses expiring sessions, scheduled cleanup and rate limits.

**Supported file formats** in Documents lists text-based PDF, XLSX, CSV, Markdown (`.md` or `.markdown`) and TXT. Private workspaces accept files up to 1 MB each. The public demo accepts only the supplied synthetic records.

The app extracts text from supported files and links facts to their source pages. Rules check dates, values, scope and sign-offs. AI can suggest fields for unfamiliar layouts. These records require review. The architecture viewer also shows the planned OCR and fine-tuned extraction stages.

![The website’s architecture viewer traces records through extraction, rule checks and review](docs/images/architecture.png)

<details>
<summary>How questions use the factory’s records</summary>

The assistant searches within the active workspace, combines keyword and meaning-based results, masks sensitive contact details and checks source references. Some questions use direct calculations. Buyer rules determine evidence status independently of the language model.

![The Ask records diagram shows retrieval, filtering, calculation and source checking](docs/images/rag.png)

</details>

## Workspace performance

With 100 large documents and 100 saved comparisons, **the workspace response was 98.4% smaller** in a local benchmark. The browser now receives document summaries and loads full pages when you open a source. The database returns only the latest comparison and up to 50 recent audit entries. Increasing the comparison history from 1 to 100 runs left the new query result size unchanged.

| Synthetic workspace | SQL result bytes, before → after | Reduction | HTTP body bytes, before → after | Reduction |
| --- | ---: | ---: | ---: | ---: |
| 8 documents, 1 run | 69,025 → 62,077 | 10.1% | 61,673 → 55,018 | 10.8% |
| 8 documents, 100 runs | 3,849,934 → 62,077 | 98.4% | 61,673 → 55,018 | 10.8% |
| 100 large documents, 100 runs | 7,857,680 → 74,371 | 99.1% | 4,067,193 → 65,593 | 98.4% |

The [benchmark](apps/web/tests/workspace-size.test.ts) compares the workspace reads from [`63acbf8`](https://github.com/PhewwcCoder/factoryproof-ai/commit/63acbf8bb15574356d7d2e662167dac1ddcffe67) with the current endpoint using the same local SQLite data. It uses 17 rules assessed on 26 December 2026. Each large document contains 40,000 ASCII characters. The figures measure serialized query results and uncompressed response bodies. They exclude database storage reads, network latency and browser rendering time.

Run both versions from the repository root with Node 24. See the [measurement method](docs/architecture.md#reproducing-the-measurements) for details.

```sh
npm --prefix apps/web test -- workspace-size --reporter=verbose --silent=false
```

### Search and background updates

Filename and type matches appear immediately. Passage search starts 250 ms after you stop typing. During extraction, the browser checks document status at intervals that grow from 1.2 to 5 seconds. It pauses in hidden tabs and refreshes the workspace when the document list, status or revision changes.

If a connection drops, the current screen stays open. After three failed checks, you can choose **Retry** or wait for the next automatic check. An expired session prompts you to sign in again. If a change was saved but the updated workspace could not be loaded, reload before editing.

You can leave a source open while it finishes processing. If it has changed since the comparison, the dialog warns you and keeps the original finding and citation. Rerun the comparison before relying on the new extraction.

## Run locally

Use Node 24. Start in the repository root.

```sh
cd apps/web
npm ci
npm run db:local
npm run build
npm start
```

Open [localhost on port 3000](http://127.0.0.1:3000). For development, use `npm run dev` in `apps/web`. Local Workers, D1, Queues and the rule comparison work without a model key or billing activation. AI features can use Workers AI through your Cloudflare login and count toward its daily allowance. An optional provider key changes the preferred model and keeps Workers AI as a fallback.

The free configuration uses D1 for originals to avoid R2 billing activation. See [deployment](docs/deployment.md), [security](docs/security.md), the [design system](docs/design/DESIGN_SYSTEM.md) and the app’s [public documentation](http://127.0.0.1:3000/docs).

## Deploy from GitHub

The [GitHub workflow](.github/workflows/ci.yml) checks pushes and pull requests. Once [Cloudflare credentials are configured](docs/deployment.md#github-actions), a passing push to `main` also applies pending D1 migrations, deploys the Worker and checks its [health endpoint](https://factoryproof-ai.aryan-sharar.workers.dev/api/health). Confirm the **deploy** job succeeded before treating a change as live.

## Verify the results

The [25 December 2026 evaluation](docs/evaluation/README.md) recorded 17/17 expected buyer outcomes, 22/22 fixed questions and 13/15 contradiction and buyer-request cases on synthetic data. One contradiction was missed. One request timed out and the fallback misread it. Performance on real factory records remains unmeasured.

```sh
npm --prefix apps/web test
npm --prefix apps/web run typecheck
npm --prefix apps/web run lint
npm --prefix apps/web run test:e2e
python -m pytest tests
python -m ruff check services tests
```

Install the Python reference dependencies with `python -m pip install -r services/api/requirements.txt` in your virtual environment. The project pins Ruff 0.17.6 and defines lint rules in [ruff.toml](ruff.toml).

Run these checks from the repository root with the local preview running and BASE_URL unset. The browser suite uses Chrome locally and provisions temporary synthetic private tenants only in local D1. Tests extract the real files and compare all 17 outcomes with an independent evaluation CSV. The original ZIP, buyer JSON and expected_results.csv were absent from the supplied folder. The included rules and evaluation are labeled contact-sheet transcriptions. See [provenance](datasets/public-demo/README.md).

`node scripts/evaluate-ask.mjs` from `apps/web` checks 22 fixed questions against the real model on a running local app. `node scripts/evaluate-assistant.mjs` checks contradictions and buyer requests on synthetic records. Both use the daily AI allowance, so CI does not run them. Results and pending runs are in [evaluation](docs/evaluation/README.md).

Scanned PDF OCR and a fine-tuned extractor are future work. The parser recognizes sample forms and labeled fields. The guided model can suggest fields for other text, and those records require review. A recorded sign-off cannot establish the authenticity of a signature. See [local verification](docs/final-progress.md) for the checks performed.
