# FactoryProof AI: 2:59 submission video

**Format:** 16:9 screen recording with voice-over. About 410 spoken words at ~145 wpm.
**Structure:** follows the AIBC 180-second rubric (Problem → Solution → Demo → AI → Impact).
**Live URL on screen:** factoryproof-ai.aryan-sharar.workers.dev

> Recording rules for the team
> - Record the demo segment from the live site. Everything in 0:55–1:55 runs in the product today.
> - The AI segment (1:55–2:30) shows the `/architecture` page and the downloadable architecture PDF. Keep the on-screen chip **"FactoryProof AI release · live on Congress Day, 26 Dec"** visible in that segment. The video is judged before 26 December, and the guide allows a "system walkthrough" (Section 9.2) but treats misrepresented capability as grounds for disqualification (Code of Conduct §4, §9, §12).
> - Do not add accuracy percentages or pilot results until we have measured them.

---

## 0:00 – 0:28 · Problem (28 s)

**SCREEN:** Black. Text types on: *"1 factory. 4 buyers. 4 rulebooks."* Then quick cuts of logos as text only (no brand logos): amfori BSCI · SMETA · WRAP · RSC. Then the stat card: *"Bangladesh RMG exports: US$39.35 bn (FY2024-25, EPB)"*.

**VO:**
"One garment factory in Gazipur. Four buyers. Four rulebooks: amfori BSCI, SMETA, WRAP, RSC.
Every one asks for the same fire drill, the same wage register, the same boiler certificate, each on different terms.
Bangladesh shipped thirty-nine billion dollars of garments last year, and compliance teams still rebuild this evidence by hand, buyer by buyer, in spreadsheets.
Miss one expiry date, and a shipment waits on a re-audit."

---

## 0:28 – 0:55 · Solution (27 s)

**SCREEN:** Landing page → click **Try with sample documents** → Evidence vault loads. Hover the file-type chips: PDF · XLSX · CSV · MD · TXT. Click **বাংলা** in the language toggle, then back to English.

**VO:**
"FactoryProof AI is a cross-buyer evidence engine.
Upload a factory's records once, as PDF, Excel, CSV, Markdown or plain text, in Bangla or English.
FactoryProof reads every page, checks it against each buyer's rules, and shows the exact passage behind every decision. It also shows what's still missing."

---

## 0:55 – 1:55 · Demo (60 s)

**SCREEN 1 (0:55):** Evidence vault. Open the Bangla first-aid record. The highlighted passage shows the Bangla date and the normalised value.
**VO:** "This first-aid record is written in Bangla, with Bangla numerals. FactoryProof normalises the date and keeps the original Bangla line as proof."

**SCREEN 2 (1:05):** Cross-buyer comparison → select Buyer A, B, C → **Run comparison** → *17 requirements checked*. Open the fire-drill row.
**VO:** "Now three buyers at once. One fire drill: Buyer A says insufficient, outside its six-month window. Buyers B and C say supported. Same page, three decisions, each citing its source."

**SCREEN 3 (1:20):** Buyer requirements → edit Buyer A's drill window to 9 months → preview → save → rerun. The row flips to Supported. The previous run stays listed.
**VO:** "Buyers change their rules all the time. Change one, rerun, and only the affected decision moves. The earlier run is kept for the audit trail."

**SCREEN 4 (1:32):** What to collect.
**VO:** "Failing checks across all buyers collapse into one collection list. Collect once, satisfy every buyer."

**SCREEN 5 (1:40):** Overview → KPI dashboard: Evidence Readiness Score per buyer, buyer × requirement matrix, expiry timeline, reuse counter. Then Human review → approve → Export.
**VO:** "Managers see an Evidence Readiness Score per buyer, what expires in the next ninety days, and how much work reuse saved. Every finding still needs a human sign-off before export."

---

## 1:55 – 2:30 · AI approach (35 s)

**SCREEN:** `/architecture` with the chip **"FactoryProof AI release · live on Congress Day, 26 Dec"**. Scroll the pipeline diagram: Ingest → Normalise → **FP-Extract (fine-tuned)** → Quote verifier → Rules engine → Human review. Cut to the "Training data" table (Hugging Face datasets), then the "Release gate" metrics.

**VO:**
"On Congress Day, we switch on the FactoryProof AI core, and it isn't a wrapper.
FP-Extract is our fine-tuned model: a LoRA adapter on an open seven-billion-parameter base, trained on Bangla OCR, form-extraction and contract-clause datasets, plus factory document templates.
It does one job: turn each page into fields, each with a verbatim quote and its page number.
A verifier rejects any quote that isn't on the page. Our deterministic rules engine, not the model, makes every pass-or-fail call. Low confidence goes to a human. Missing stays missing.
And it runs on our own infrastructure, so worker data stays sovereign."

---

## 2:30 – 2:59 · Impact & business (29 s)

**SCREEN:** Two columns, **Bangladesh** | **Global**, then the end card with the team roles.

**VO:**
"Bangladesh first: thousands of export factories in a thirty-nine-billion-dollar industry. Factories subscribe per site; one avoided re-audit pays for a year.
Then global: the same engine serves Vietnam, Cambodia, India and Türkiye, across a five-hundred-fifty-billion-dollar apparel trade. Brands pay per supplier for one shared, source-linked evidence network.
Next: a pilot with three factories in Gazipur and Savar.
FactoryProof AI. Collect once. Prove it to every buyer."

**END CARD (2:55–2:59):** Logo · URL · Team: Team Leader — ___ · Business Analyst / Data Scientist — ___ · UI/UX / Frontend — ___ · Backend / Data Engineer — ___ · Presentation Lead — ___ (Section 13.2 makes declared roles mandatory.)

---

## On-screen business slide (not narrated in full)

| | Bangladesh | Global |
|---|---|---|
| Customer | Export factories (compliance / HR / admin teams), buying houses | Brands, sourcing offices, multi-country supplier groups |
| Pain | 4–8 buyer codes per factory, the same evidence reformatted per audit | Supplier evidence is unverifiable, outdated and spread across emails |
| Model (proposed) | Per-site SaaS subscription with BDT pricing, tiered by buyers and documents | Per-supplier annual licence paid by brands; API for audit firms |
| Go-to-market | BGMEA/BKMEA member factories in Gazipur, Savar, Narayanganj, Chattogram; compliance consultants as resellers | Vietnam, Cambodia, India, Türkiye, Pakistan suppliers; integrations with audit platforms |
| Moat | Bangla and English extraction, a collect-once request graph, versioned buyer rules | Source-linked evidence across many buyers, a fine-tuned extractor and an evaluation set that grows with every factory |
| Market anchor | RMG exports US$39.35 bn, FY2024-25 (EPB) | Global apparel exports US$557.5 bn in 2024 (WTO data via Financial Express) |

Do not put a re-audit cost or a factory count on screen without a citation.

## Shot checklist (record in this order)

1. Landing page (English) → toggle বাংলা → toggle back.
2. **Reset demo** first so the rules are original.
3. Vault: show the 5 formats; open the Bangla first-aid record.
4. Compare: A + B + C, run, open the fire-drill row and its source dialog.
5. Edit Buyer A's fire drill to 9 months, save, rerun.
6. What to collect.
7. Overview dashboard (scroll slowly: score → matrix → expiry timeline).
8. Human review → approve one → Reports.
9. `/architecture` → scroll → download the PDF.

## Sources for the numbers on screen

- Bangladesh RMG exports FY2024-25, US$39.35 bn (+8.84%), EPB data: https://apparelresources.com/business-news/trade/bangladesh-rmg-exports-total-us-2-79-billion-june-2025/ and https://thefinancialexpress.com.bd/trade/exports-fetch-4828b-in-fy25
- Global apparel exports 2024, US$557.5 bn (WTO data): https://thefinancialexpress.com.bd/economy/bangladesh/bangladesh-retains-second-largest-rmg-exporter-ranking
