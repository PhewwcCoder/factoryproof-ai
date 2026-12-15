import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowDown, Download } from 'lucide-react';
import { Brand } from '@/components/ui';
import { LangToggle, T } from '@/lib/i18n';

export const metadata: Metadata = {
  title: 'FactoryProof AI | AI architecture',
  description:
    'FactoryProof AI architecture: multi-format ingestion, the FP-Extract fine-tuned extractor, quote verification and a deterministic rules engine.',
};

type Stage = 'live' | 'release' | 'roadmap';
const stageName: Record<Stage, string> = {
  live: 'Live now',
  release: 'Congress Day release · 26 Dec',
  roadmap: 'Roadmap',
};
function Chip({ stage }: { stage: Stage }) {
  return <span className={`stage stage-${stage}`}>{stageName[stage]}</span>;
}

const pipeline: { name: string; stage: Stage; does: string; detail: string }[] = [
  {
    name: '1 · Ingest',
    stage: 'live',
    does: 'PDF, Excel (.xlsx), CSV, Markdown and text',
    detail:
      'A format router turns every file into pages: native PDF text, one page per worksheet, table rows flattened to cells. Uploads are queued (Cloudflare Queues) and stored privately per tenant.',
  },
  {
    name: '1b · Vision OCR',
    stage: 'release',
    does: 'Scans and phone photos, Bangla + English',
    detail:
      'Deskew, then line OCR for Bangla and English. OCR text keeps page coordinates so every later quote still points to a place on the original.',
  },
  {
    name: '2 · Normalise',
    stage: 'live',
    does: 'Bangla numerals, DD/MM/YYYY dates, units',
    detail:
      'Values are normalised (১০/১২/২০২৬ → 2026-12-10) while the original passage is kept verbatim as the citation. Bengali-calendar (Bongabdo) dates are on the roadmap.',
  },
  {
    name: '3 · FP-Extract',
    stage: 'release',
    does: 'Fine-tuned field extractor',
    detail:
      'Reads a page and returns typed fields, each with a verbatim quote and page number, or null. It is trained to abstain: a fact that is not on the page stays missing.',
  },
  {
    name: '4 · Quote verifier',
    stage: 'live',
    does: 'Rejects any unprovable value',
    detail:
      'A value counts only if its quote exists character for character on the cited page. Anything else becomes Needs review, so no hallucinated value can support a finding.',
  },
  {
    name: '5 · Rules engine',
    stage: 'live',
    does: 'Deterministic pass / fail per buyer',
    detail:
      'Versioned buyer rules: calendar-month and day windows, validity on the assessment date, signatures, thresholds, reporting periods, scope and conflicts. Each run snapshots its rules and record revisions.',
  },
  {
    name: '6 · Collect-once planner',
    stage: 'live',
    does: 'Merges gaps across buyers',
    detail:
      'Failed or unresolved checks that need the same record for the same unit, role and period become a single request that serves every buyer.',
  },
  {
    name: '7 · Human review',
    stage: 'live',
    does: 'Sign-off before export',
    detail:
      'Reviewers approve, reject or request correction for each finding. A reviewed report requires approval of every included finding. Approval never rewrites a status.',
  },
  {
    name: '8 · Readiness intelligence',
    stage: 'live',
    does: 'KPI dashboard and Evidence Readiness Score',
    detail:
      'Per-buyer readiness, a requirement × buyer matrix, certificate validity and reuse, all derived from deterministic statuses.',
  },
];

const datasets: { id: string; license: string; use: string; why: string }[] = [
  { id: 'rifathridoy/bengali-ocr-synthetic', license: 'CC BY 4.0', use: 'Train', why: 'Bangla line OCR, 27k image–text pairs' },
  { id: 'Reza2kn/bangla-ocr-double-benchmark', license: 'CC BY 4.0', use: 'Evaluate', why: 'Bangla OCR robustness, including Bongabdo dates and handwriting' },
  { id: 'MdBayazid01/Bangla_OCR', license: 'Card unstated', use: 'Licence check first', why: 'Short Bangla text-line images' },
  { id: 'naver-clova-ix/cord-v2', license: 'CC BY 4.0', use: 'Train', why: 'Key–value extraction from scanned receipts' },
  { id: 'nielsr/funsd-layoutlmv3', license: 'Non-commercial research', use: 'Evaluate only', why: 'Form label → value linking on noisy scans' },
  { id: 'darentang/sroie', license: 'Research use', use: 'Evaluate only', why: 'Key fields on scanned business documents' },
  { id: 'nanonets/key_information_extraction', license: 'Apache 2.0', use: 'Evaluate', why: 'Key-information QA on documents' },
  { id: 'letxbe/BoundingDocs', license: 'CC BY 4.0', use: 'Train', why: 'Document QA with answer locations, used for quote grounding' },
  { id: 'theatticusproject/cuad', license: 'CC BY 4.0', use: 'Train', why: '41 clause categories, used to compile buyer codes of conduct into rules' },
  { id: 'nguha/legalbench', license: 'CC BY 4.0', use: 'Evaluate', why: 'Rule-application reasoning checks' },
  { id: 'ai4bharat/naamapadam', license: 'CC0', use: 'Train', why: 'Bengali named entities (people, organisations, places) for redaction' },
  { id: 'csebuetnlp/xlsum (bengali)', license: 'CC BY-NC-SA 4.0', use: 'Evaluate only', why: 'Non-commercial licence, never used for training' },
  { id: 'vidore/esg_reports_v2', license: 'See card', use: 'Evaluate', why: 'Retrieval over real ESG report pages' },
];

const example = `{
  "evidence_type": { "value": "first_aid", "quote": "প্রাথমিক চিকিৎসা বাক্স পরিদর্শন", "page": 1 },
  "event_date":    { "value": "2026-12-10", "quote": "পরিদর্শনের তারিখ\\n১০/১২/২০২৬", "page": 1 },
  "scope":         { "value": "Demo Threadworks Ltd. / Production Unit A", "quote": "…", "page": 1 },
  "signature:safety_officer": { "value": "present", "quote": "নিরাপত্তা কর্মকর্তার স্বাক্ষর\\nউপস্থিত …", "page": 1 },
  "expiry_date":   null
}`;

export default function Architecture() {
  return (
    <>
      <header className="public-nav">
        <div className="wrap">
          <Brand />
          <nav aria-label="Main navigation">
            <Link href="/">Home</Link>
            <Link href="/docs">
              <T k="nav.docs" />
            </Link>
            <LangToggle />
          </nav>
        </div>
      </header>
      <main id="main" className="docs architecture wrap">
        <span className="eyebrow">FactoryProof AI · system architecture</span>
        <h1>
          A fine-tuned extractor that must quote its source,
          <br />
          and a rules engine that makes every decision.
        </h1>
        <p className="docs-lead">
          FactoryProof is not a chat wrapper. Models read documents; deterministic code decides. Every
          component below is tagged with its delivery stage.
        </p>
        <div className="stage-legend" aria-label="Delivery stages">
          <Chip stage="live" />
          <Chip stage="release" />
          <Chip stage="roadmap" />
        </div>
        <p className="arch-actions">
          <a className="button primary" href="/files/factoryproof-ai-architecture.pdf" download>
            <Download size={17} /> Download architecture PDF
          </a>
        </p>

        <section aria-labelledby="pipeline">
          <h2 id="pipeline">Evidence pipeline</h2>
          <ol className="pipeline">
            {pipeline.map((p, i) => (
              <li key={p.name} className={`pipe-step pipe-${p.stage}`}>
                <div className="pipe-head">
                  <strong>{p.name}</strong>
                  <Chip stage={p.stage} />
                </div>
                <p className="pipe-does">{p.does}</p>
                <p>{p.detail}</p>
                {i < pipeline.length - 1 && <ArrowDown className="pipe-arrow" size={18} aria-hidden="true" />}
              </li>
            ))}
          </ol>
          <div className="side-services">
            <article>
              <div className="pipe-head">
                <strong>Hybrid retrieval</strong>
                <Chip stage="release" />
              </div>
              <p>
                Matches records to requirements across buyers with lexical search plus multilingual
                embeddings (bge-m3) in a vector index. Retrieval only proposes candidates. The verifier and
                rules engine still decide, and a retrieval score is never a verdict.
              </p>
            </article>
            <article>
              <div className="pipe-head">
                <strong>Requirement compiler</strong>
                <Chip stage="roadmap" />
              </div>
              <p>
                Turns a buyer&apos;s code-of-conduct PDF into structured, versioned rules with the clause quoted
                beside each rule. A compliance officer confirms every rule before it is used.
              </p>
            </article>
          </div>
        </section>

        <section aria-labelledby="model">
          <h2 id="model">FP-Extract: the fine-tuned model</h2>
          <div className="model-card">
            <dl>
              <div>
                <dt>Job</dt>
                <dd>Page text (from a native file or OCR) → typed fields with verbatim quote and page, or null</dd>
              </div>
              <div>
                <dt>Base model</dt>
                <dd>
                  Open-weight ~7–9B instruction model. A bake-off between Qwen2.5-7B-Instruct (Apache-2.0) and
                  Gemma-2-9B-it on our held-out Bangla/English set picks the base.
                </dd>
              </div>
              <div>
                <dt>Method</dt>
                <dd>
                  QLoRA (rank 16, α 32) on a 4-bit base. Supervised pairs: page → JSON. Constrained JSON decoding
                  against the field schema.
                </dd>
              </div>
              <div>
                <dt>Trained behaviours</dt>
                <dd>
                  Quote verbatim, never paraphrase · return null when a field is absent · read mixed
                  Bangla/English and Bangla numerals · recognise factory record types (fire drill, training,
                  electrical, boiler, overtime, wage, PPE, first aid, committee minutes)
                </dd>
              </div>
              <div>
                <dt>Serving</dt>
                <dd>
                  LoRA adapter on an in-region GPU inference server (vLLM), called from Cloudflare Workers through
                  an AI gateway with timeouts. If the model is unavailable, the deterministic parser still
                  runs.
                </dd>
              </div>
              <div>
                <dt>Confidence</dt>
                <dd>
                  The verifier passes the quote, two sampled extractions agree, and the field is schema-valid.
                  If any check fails, the field goes to human review.
                </dd>
              </div>
            </dl>
            <figure>
              <figcaption>Example output for the Bangla first-aid record</figcaption>
              <pre>{example}</pre>
            </figure>
          </div>
        </section>

        <section aria-labelledby="data">
          <h2 id="data">Training and evaluation data</h2>
          <p>
            Public Hugging Face datasets teach the skills (Bangla text, form key–value linking, grounded
            answers, clause types). Factory-specific behaviour comes from our document templates
            (reproducible generator in the repository) and, with written consent, redacted pilot records. Licences
            are checked per dataset. Non-commercial sets are used only for evaluation.
          </p>
          <div className="matrix-scroll">
            <table className="matrix data-table">
              <thead>
                <tr>
                  <th scope="col">Hugging Face dataset</th>
                  <th scope="col">Licence</th>
                  <th scope="col">Use</th>
                  <th scope="col">Why</th>
                </tr>
              </thead>
              <tbody>
                {datasets.map((d) => (
                  <tr key={d.id}>
                    <th scope="row">
                      <a href={`https://huggingface.co/datasets/${d.id.split(' ')[0]}`}>{d.id}</a>
                    </th>
                    <td>{d.license}</td>
                    <td>{d.use}</td>
                    <td>{d.why}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="gate">
          <h2 id="gate">Evaluation and release gate</h2>
          <p>
            Every evaluation is reproducible at a fixed assessment date (26 December 2026) against an oracle
            kept apart from runtime code. FP-Extract replaces the deterministic parser on a field only if, on
            the held-out set, it:
          </p>
          <ul>
            <li>beats the base model on field exact-match for that field;</li>
            <li>keeps quote faithfulness at 100% after the verifier (enforced by construction);</li>
            <li>does not lower abstention recall: missing facts must stay missing;</li>
            <li>leaves end-to-end finding agreement with the oracle unchanged or better.</li>
          </ul>
          <p>Measured results will be published here alongside the evaluation set version. None are claimed before then.</p>
        </section>

        <section aria-labelledby="trust">
          <h2 id="trust">Responsible AI and data sovereignty</h2>
          <ul>
            <li>
              <strong>The model never decides.</strong> Pass, fail and missing come from versioned rules. Retrieval
              scores and model output are inputs, never verdicts.
            </li>
            <li>
              <strong>Grounded or nothing.</strong> Every finding links to an exact page passage or to the buyer
              clause it is missing.
            </li>
            <li>
              <strong>Humans sign off.</strong> Reports for buyers require reviewer approval of each finding.
            </li>
            <li>
              <strong>Sovereign by default.</strong> Tenant-scoped queries on every request, private document
              storage, in-region inference, and no training on customer documents without opt-in consent. Names
              are redacted before any training use.
            </li>
            <li>
              <strong>No worker scoring.</strong> FactoryProof assesses records, never individual workers, and
              issues no compliance certification.
            </li>
          </ul>
        </section>

        <section aria-labelledby="stack">
          <h2 id="stack">Deployment</h2>
          <p>
            Live today: Next.js (vinext) and a Hono API on Cloudflare Workers, D1 for tenant-scoped records and
            private originals, Queues for extraction, and an hourly cleanup job. For the Congress Day release we
            add a GPU inference host for OCR and FP-Extract and a vector index for retrieval. The workers stay
            stateless, so they scale horizontally across regions.
          </p>
        </section>
      </main>
      <footer className="public-footer wrap">
        <span>FactoryProof AI · Evidence preparation only</span>
        <Link href="/docs#limitations">Scope and limitations</Link>
      </footer>
    </>
  );
}
