import Link from 'next/link';
import { Brand } from '@/components/ui';
import { DemoButton } from '@/components/demo-button';
export default function Docs() {
  return (
    <>
      <header className="public-nav">
        <div className="wrap">
          <Brand />
          <nav>
            <Link href="/">Home</Link>
            <Link href="/architecture">AI architecture</Link>
            <Link href="/workspace">Workspace</Link>
          </nav>
        </div>
      </header>
      <main id="main" className="docs wrap">
        <span className="eyebrow">FactoryProof documentation</span>
        <h1>
          Follow every finding
          <br />
          back to its source.
        </h1>
        <p className="docs-lead">
          FactoryProof reconciles factory records against separate buyer checklists. It explains evidence
          support and gaps. It does not issue a compliance certification.
        </p>
        <DemoButton />
        <section>
          <h2>Try the public demonstration</h2>
          <ol>
            <li>Open My company to see eight synthetic records, including four PDFs, a Markdown certificate, an Excel register, a CSV record and a Bangla text record.</li>
            <li>Open the fire drill record and inspect its original PDF and extracted passages.</li>
            <li>Select the three fictional buyers in Cross-buyer comparison, then choose Run comparison. In My company, switch between Readiness and Documents to see the latest results or inspect a file.</li>
            <li>
              Select a buyer result to see the filename, page and highlighted passage. Missing records show the buyer clause.
            </li>
            <li>
              Choose View 6 collection requests. Follow both checks in the shared wage request back to the same reporting
              period. Edit Buyer A’s drill wording and window to nine calendar months, confirm the preview and
              save. The previous run stays visible until you rerun.
            </li>
            <li>
              Open Reports to see what is missing, what is ready and what to do next. Download it as a PDF for one
              buyer or for all. It is marked Draft until every finding is approved. Reset the demo to restore the original rules.
            </li>
          </ol>
          <p>
            <strong>Synthetic Demonstration — Not an Official Compliance Assessment</strong>
          </p>
          <p>
            The fixed assessment date is December 26, 2026. The April 26 fire drill is outside Buyer A’s six
            calendar months and inside Buyer B’s twelve calendar months.
          </p>
        </section>
        <section>
          <h2>How requests are grouped</h2>
          <p>
            Only failed or unresolved checks enter the list. Requests can share a row when the unit, evidence
            type, role, conditions and record or reporting period agree. Unclear event identities stay
            separate. The list describes what to check next. It cannot confirm an activity or guarantee
            approval. Each export groups only the included buyer’s checks.
          </p>
        </section>
        <section id="verification">
          <h2>What actually runs</h2>
          <p>
            Cloudflare Queues sends each original file to a Workers extraction consumer. Mozilla PDF.js through
            unpdf extracts native PDF text page by page; Excel workbooks are read one page per worksheet; CSV and
            Markdown tables are flattened to cells; text is read as written. A conservative field parser
            preserves exact source passages and normalises Bangla numerals and DD/MM/YYYY dates without
            rewriting the quoted passage. The deterministic engine checks document type, scope, dates, calendar-month windows,
            signatures, attendance thresholds, certificate validity, and reporting periods.
          </p>
          <p>
            The demo uses real PDF extraction, not fixtures. “Run comparison” is fully deterministic: no language
            model takes part in a finding. If the parser cannot recognise a record, a guided model may suggest
            fields, each matched to the line that states it. That record stays in Needs review.
          </p>
          <p>
            Buyer A and B requirements were manually transcribed from the supplied contact sheet. The original
            buyer JSON and expected_results.csv were not present in the supplied folder. Buyer C is a third
            fictional checklist written by the team for the multi-format records, which a reproducible script
            generates. An independently maintained, clearly labeled evaluation CSV tests all seventeen outcomes;
            application code never reads it.
          </p>
          <ul>
            <li>
              <strong>Supported:</strong> all required checks have source-backed support.
            </li>
            <li>
              <strong>Insufficient:</strong> relevant evidence fails an explicit condition.
            </li>
            <li>
              <strong>Missing:</strong> no matching evidence document was found.
            </li>
            <li>
              <strong>Inconclusive:</strong> incomplete extraction, missing facts, conflicts, invalid
              chronology, or unverified source passages.
            </li>
          </ul>
          <p>
            The Review queue counts all findings awaiting a human decision, including supported findings.
          </p>
        </section>
        <section>
          <h2>Ask records</h2>
          <p>
            Ask in English or Bangla. Questions about expiry dates, open items, renewals and saved records are
            calculated from the workspace without a model. Other questions search your records by keyword and
            meaning, then a guided open model answers from the passages found. Every answer links to its source.
          </p>
          <ul>
            <li>Search covers your workspace only.</li>
            <li>
              Emails, phone numbers and ID numbers are hidden before the model reads a passage. Names are not
              hidden.
            </li>
            <li>
              An answer is discarded if it has no source, states a number its source does not contain, or gives a
              compliance verdict. You see the closest passages instead.
            </li>
            <li>Questions are rate limited and AI use has a daily cap. The audit log does not store the question.</li>
          </ul>
        </section>
        <section>
          <h2>Buyer requests and contradictions</h2>
          <p>
            <strong>Buyer request</strong> reads a message you paste and lists the records and deadline it asks for.
            Each status comes from that buyer’s saved rules. The draft reply calls a record ready only if the rules
            support it. You edit and send the reply yourself.
          </p>
          <p>
            <strong>Contradictions</strong> compares your records with each other, such as a fire drill with more
            people than the attendance register shows that day. Each result shows both passages and says whether it
            was calculated or suggested by AI. A person decides which record is right. No finding changes.
          </p>
          <p>
            In the demo, choose <strong>Download CSV</strong> to inspect the synthetic attendance register.
            Choose <strong>Add to records</strong>, then <strong>Check records</strong> to compare it with the fire drill log.
          </p>
        </section>
        <section>
          <h2>Privacy and architecture</h2>
          <p>
            Next.js App Router runs with vinext on Cloudflare Workers. Hono provides the API. D1 stores
            tenant-scoped records and hashed sessions; private D1 BLOB records store original documents in
            this free-only MVP. Queues handles extraction. Secure, HttpOnly, SameSite cookies bind each
            visitor to one workspace. Every private document request checks that session’s tenant.
          </p>
          <p>
            Only the eight synthetic demonstration records are public static assets. Public demo uploads are disabled
            to prevent visitors placing sensitive records in a trial. Demo data expires after 24 hours; a
            scheduled cleanup removes it. Reset invalidates the old session and creates a fresh workspace.
            Public comparisons and extraction retries are rate limited.
          </p>
        </section>
        <section id="limitations">
          <h2>Current limits</h2>
          <p>
            PDFs must contain selectable text. Scanned documents require OCR, which is not enabled in this
            MVP. The conservative parser understands the sample forms and explicit labeled fields; arbitrary
            narratives require reviewed extraction. Sign-off text is evidence of a recorded acknowledgement,
            not cryptographic signature verification.
          </p>
          <p>
            Private uploads accept PDF, Excel (.xlsx), CSV, Markdown or UTF-8 text, up to 1 MB and 100 pages or
            sheets. Private accounts are provisioned by an administrator. OCR and the FP-Extract
            fine-tuned extractor are planned for the Congress Day release. They are described on
            the <Link href="/architecture">AI architecture</Link> page and are not enabled in this version.
          </p>
          <p>
            Review approval confirms a finding, including a gap. It never changes the deterministic status. A
            reviewed report requires approval of every included finding.
          </p>
        </section>
        <section>
          <h2>Source and reproducibility</h2>
          <p>
            <a href="https://github.com/PhewwcCoder/factoryproof-ai">GitHub repository</a> contains source, D1
            migrations, Wrangler configuration, evaluation tests, and deployment instructions. The synthetic
            dataset is kept separate from customer records.
          </p>
        </section>
      </main>
      <footer className="public-footer wrap">
        <Brand />
        <Link href="/">Back to home</Link>
      </footer>
    </>
  );
}
