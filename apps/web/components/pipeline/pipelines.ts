export type Stage = 'live' | 'release';
/** Picks the icon of a step. */
export type Kind =
  | 'intake'
  | 'scan'
  | 'model'
  | 'check'
  | 'rules'
  | 'merge'
  | 'person'
  | 'screen'
  | 'lock'
  | 'question'
  | 'index'
  | 'vectors'
  | 'privacy'
  | 'store'
  | 'guide'
  | 'budget';
export type Step = {
  id: string;
  name: string;
  kind: Kind;
  stage: Stage;
  /** Column and row in the chart. On phones the two are swapped. */
  at: [number, number];
  does: string;
  detail: string;
};
/** An arrow between two steps. `via` lists its corners on the same grid. */
export type Link = { from: string; to: string; via?: [number, number][]; label?: string; backup?: boolean };
export type Cargo = 'file' | 'photo' | 'text' | 'data' | 'ask' | 'ok' | 'alert';
/** A packet that moves along one arrow: from, to, its icon and the sample text it carries. */
export type Hop = [from: string, to: string, cargo: Cargo, text: string];
export type Pipeline = {
  id: string;
  tab: string;
  summary: string;
  steps: Step[];
  links: Link[];
  /** The animation, move by move. Hops in one move travel together. The text is synthetic sample data. */
  play: Hop[][];
};

export const pipelines: Pipeline[] = [
  {
    id: 'evidence',
    tab: 'Evidence pipeline',
    summary: 'How a factory record becomes a buyer decision.',
    steps: [
      {
        id: 'ingest',
        name: 'Ingest',
        kind: 'intake',
        stage: 'live',
        at: [0, 0],
        does: 'PDF, Excel (.xlsx), CSV, Markdown and text',
        detail:
          'A format router turns every file into pages: native PDF text, one page per worksheet, table rows flattened to cells. Uploads are queued (Cloudflare Queues) and stored privately per tenant.',
      },
      {
        id: 'ocr',
        name: 'Vision OCR',
        kind: 'scan',
        stage: 'release',
        at: [0, 1],
        does: 'Scans and phone photos, Bangla + English',
        detail:
          'Deskew, then line OCR for Bangla and English. OCR text keeps page coordinates so every later quote still points to a place on the original.',
      },
      {
        id: 'normalise',
        name: 'Normalise',
        kind: 'guide',
        stage: 'live',
        at: [1, 0],
        does: 'Bangla numerals, DD/MM/YYYY dates, units',
        detail:
          'Values are normalised (১০/১২/২০২৬ → 2026-12-10) while the original passage is kept verbatim as the citation. Bengali-calendar (Bongabdo) dates are on the roadmap.',
      },
      {
        id: 'extract',
        name: 'FP-Extract',
        kind: 'model',
        stage: 'release',
        at: [2, 0],
        does: 'Fine-tuned field extractor',
        detail:
          'Reads a page and returns typed fields, each with a verbatim quote and page number, or null. It is trained to abstain: a fact that is not on the page stays missing.',
      },
      {
        id: 'verify',
        name: 'Quote verifier',
        kind: 'check',
        stage: 'live',
        at: [3, 0],
        does: 'Rejects any unprovable value',
        detail:
          'A value counts only if its quote exists character for character on the cited page. Anything else becomes Needs review, so no hallucinated value can support a finding.',
      },
      {
        id: 'rules',
        name: 'Rules engine',
        kind: 'rules',
        stage: 'live',
        at: [4, 0],
        does: 'Deterministic pass / fail per buyer',
        detail:
          'Versioned buyer rules: calendar-month and day windows, validity on the assessment date, signatures, thresholds, reporting periods, scope and conflicts. Each run snapshots its rules and record revisions.',
      },
      {
        id: 'collect',
        name: 'Collect-once planner',
        kind: 'merge',
        stage: 'live',
        at: [4, 1],
        does: 'Merges gaps across buyers',
        detail:
          'Failed or unresolved checks that need the same record for the same unit, role and period become a single request that serves every buyer.',
      },
      {
        id: 'review',
        name: 'Human review',
        kind: 'person',
        stage: 'live',
        at: [3, 1],
        does: 'Sign-off before export',
        detail:
          'Reviewers approve, reject or request correction for each finding. A reviewed report requires approval of every included finding. Approval never rewrites a status.',
      },
      {
        id: 'readiness',
        name: 'Readiness dashboard',
        kind: 'screen',
        stage: 'live',
        at: [2, 1],
        does: 'KPIs and the Evidence Readiness Score',
        detail:
          'Per-buyer readiness, a requirement × buyer matrix, certificate validity and reuse, all derived from deterministic statuses.',
      },
    ],
    links: [
      { from: 'ingest', to: 'normalise' },
      { from: 'ingest', to: 'ocr', label: 'scans' },
      { from: 'ocr', to: 'normalise', via: [[1, 1]] },
      { from: 'normalise', to: 'extract' },
      { from: 'extract', to: 'verify' },
      { from: 'verify', to: 'rules' },
      { from: 'rules', to: 'collect' },
      { from: 'collect', to: 'review' },
      { from: 'review', to: 'readiness' },
    ],
    play: [
      [['ingest', 'ocr', 'photo', 'phone photo']],
      [
        ['ocr', 'normalise', 'text', 'text from the photo'],
        ['ingest', 'normalise', 'file', 'fire_drill.pdf'],
      ],
      [['normalise', 'extract', 'text', '২৬/০৪/২০২৬ → 2026-04-26']],
      [['extract', 'verify', 'data', '{ date, quote, page: 1 }']],
      [['verify', 'rules', 'ok', 'quote is on page 1']],
      [['rules', 'collect', 'alert', 'Buyer A: gap · B: pass']],
      [['collect', 'review', 'file', '1 request: new drill']],
      [['review', 'readiness', 'ok', 'approved by a person']],
    ],
  },
  {
    id: 'rag',
    tab: 'Ask records (RAG)',
    summary: 'How a question gets an answer with its source.',
    steps: [
      {
        id: 'question',
        name: 'Question',
        kind: 'question',
        stage: 'live',
        at: [0, 0],
        does: 'Asked in English or Bangla',
        detail: 'The answer comes back in the language of the question. A question can cover every record in the workspace.',
      },
      {
        id: 'lock',
        name: 'Workspace lock',
        kind: 'lock',
        stage: 'live',
        at: [1, 0],
        does: 'Only this factory’s records are loaded',
        detail:
          'The server takes the workspace from the signed-in session, never from the question. Every database query carries it, so search cannot reach another factory.',
      },
      {
        id: 'direct',
        name: 'Answer by calculation',
        kind: 'rules',
        stage: 'live',
        at: [1, 1],
        does: 'Common questions skip the model',
        detail:
          'Missing records, expiry dates and “what if we renew this certificate” are worked out from saved rules and facts. These answers cost nothing.',
      },
      {
        id: 'keyword',
        name: 'Keyword search',
        kind: 'index',
        stage: 'live',
        at: [2, 0],
        does: 'Finds the exact words',
        detail: 'Matches names, numbers and terms in each passage. It keeps working when the embedding model does not.',
      },
      {
        id: 'meaning',
        name: 'Meaning search',
        kind: 'vectors',
        stage: 'live',
        at: [2, 1],
        does: 'Finds the same idea in other words',
        detail:
          'A multilingual embedding model (bge-m3) compares meaning, so a Bangla question can find an English record. Vectors are stored per workspace.',
      },
      {
        id: 'rank',
        name: 'Rank and merge',
        kind: 'merge',
        stage: 'live',
        at: [3, 0],
        does: 'Keeps the best five passages',
        detail: 'Both rankings are fused into one list. The score only decides what gets read. It is never a verdict.',
      },
      {
        id: 'privacy',
        name: 'Privacy filter',
        kind: 'privacy',
        stage: 'live',
        at: [4, 0],
        does: 'Hides personal details before the AI reads',
        detail: 'Emails, phone numbers and ID numbers are replaced in the question and the passages. Every line gets a number.',
      },
      {
        id: 'model',
        name: 'Primary model',
        kind: 'model',
        stage: 'release',
        at: [4, 1],
        does: 'Writes the answer and cites line numbers',
        detail:
          'The model sees only the five passages. It returns line numbers, not quotes, so it cannot invent a source. Gemma 4 26B on Workers AI is live today and stays as the backup.',
      },
      {
        id: 'check',
        name: 'Line check',
        kind: 'check',
        stage: 'live',
        at: [4, 2],
        does: 'Rejects anything the lines do not say',
        detail:
          'Code turns line numbers back into exact passages. An answer with a new number, a link or a compliance claim is dropped, and the closest passages are shown instead.',
      },
      {
        id: 'answer',
        name: 'Answer with source',
        kind: 'screen',
        stage: 'live',
        at: [3, 2],
        does: 'Every passage opens the original page',
        detail: 'If the records hold no answer, the screen says so. An answer never changes a finding or a buyer status.',
      },
    ],
    links: [
      { from: 'question', to: 'lock' },
      { from: 'lock', to: 'direct', label: 'common question' },
      { from: 'direct', to: 'answer', via: [[1, 2]] },
      { from: 'lock', to: 'keyword' },
      { from: 'lock', to: 'meaning', via: [[1.5, 0], [1.5, 1]] },
      { from: 'keyword', to: 'rank' },
      { from: 'meaning', to: 'rank', via: [[3, 1]] },
      { from: 'rank', to: 'privacy' },
      { from: 'privacy', to: 'model' },
      { from: 'model', to: 'check' },
      { from: 'check', to: 'answer' },
    ],
    play: [
      [['question', 'lock', 'ask', 'When was the fire drill?']],
      [
        ['lock', 'keyword', 'text', '“fire drill”'],
        ['lock', 'meaning', 'text', '“অগ্নি মহড়া”'],
      ],
      [
        ['keyword', 'rank', 'file', 'same words'],
        ['meaning', 'rank', 'file', 'same meaning'],
      ],
      [['rank', 'privacy', 'file', 'best 5 passages']],
      [['privacy', 'model', 'text', 'phone: [hidden]']],
      [['model', 'check', 'data', '{ lines: [3] }']],
      [['check', 'answer', 'ok', '26 April 2026 · page 1']],
      [['question', 'lock', 'ask', 'What is missing?']],
      [['lock', 'direct', 'ask', 'common question']],
      [['direct', 'answer', 'ok', 'from saved rules, no AI']],
    ],
  },
  {
    id: 'engine',
    tab: 'AI engine',
    summary: 'How each AI task is guided, limited and checked.',
    steps: [
      {
        id: 'task',
        name: 'AI task',
        kind: 'intake',
        stage: 'live',
        at: [0, 0],
        does: 'Four jobs share one engine',
        detail:
          'Answer a question, read a buyer’s message, find contradictions between records, or suggest fields on a page with no labels.',
      },
      {
        id: 'saved',
        name: 'Saved answers',
        kind: 'store',
        stage: 'live',
        at: [1, 0],
        does: 'A repeat costs nothing',
        detail:
          'Answers, contradiction checks and buyer requests are kept for 24 hours inside the workspace. A changed record or rule makes a new answer.',
      },
      {
        id: 'privacy',
        name: 'Privacy filter',
        kind: 'privacy',
        stage: 'live',
        at: [2, 0],
        does: 'Hides personal details',
        detail: 'Emails, phone numbers and ID numbers are replaced before any text leaves the workspace for a model.',
      },
      {
        id: 'guide',
        name: 'Model guide',
        kind: 'guide',
        stage: 'live',
        at: [3, 0],
        does: 'Instructions, examples and a strict format',
        detail:
          'Each job has a short guide with worked examples and a fixed output format. Record text is marked as untrusted, so commands hidden inside a document are ignored.',
      },
      {
        id: 'budget',
        name: 'Spending limit',
        kind: 'budget',
        stage: 'live',
        at: [4, 0],
        does: 'Stops before the bill grows',
        detail:
          'Estimated spending on the primary model is capped at $2 a day for the whole app and $1 per workspace. After that, requests go to the backup.',
      },
      {
        id: 'primary',
        name: 'Primary model',
        kind: 'model',
        stage: 'release',
        at: [4, 1],
        does: 'Returns a structured response',
        detail: 'Called with storage turned off and a strict output schema. The key is an encrypted server secret and never reaches the browser.',
      },
      {
        id: 'gemma',
        name: 'Gemma 4 backup',
        kind: 'model',
        stage: 'live',
        at: [3, 1],
        does: 'Takes over if the primary model fails',
        detail:
          'An open 26B model on Cloudflare Workers AI. It answers when the main model is off, slow, over its limit or returns a broken format.',
      },
      {
        id: 'fallback',
        name: 'No-AI path',
        kind: 'index',
        stage: 'live',
        at: [2, 1],
        does: 'Used if both models fail',
        detail: 'Keyword search, date matching and calculated contradictions keep the product usable, and the screen says the AI was not used.',
      },
      {
        id: 'check',
        name: 'Answer check',
        kind: 'check',
        stage: 'live',
        at: [3, 2],
        does: 'Code checks format and line numbers',
        detail: 'Cited lines must exist and become exact passages. Anything that cannot be traced to a record is dropped.',
      },
      {
        id: 'person',
        name: 'Person decides',
        kind: 'person',
        stage: 'live',
        at: [2, 2],
        does: 'AI suggests, rules decide, people approve',
        detail: 'Buyer statuses come only from the rules engine. A draft reply is never sent, and a suggested field waits for review.',
      },
    ],
    links: [
      { from: 'task', to: 'saved' },
      { from: 'saved', to: 'privacy' },
      { from: 'saved', to: 'person', via: [[1, 2]], label: 'asked before' },
      { from: 'privacy', to: 'guide' },
      { from: 'guide', to: 'budget' },
      { from: 'budget', to: 'primary' },
      { from: 'primary', to: 'check', via: [[4, 2]] },
      { from: 'primary', to: 'gemma', backup: true },
      { from: 'gemma', to: 'fallback', backup: true },
      { from: 'gemma', to: 'check' },
      { from: 'fallback', to: 'person' },
      { from: 'check', to: 'person' },
    ],
    play: [
      [['task', 'saved', 'ask', 'Read this buyer email']],
      [['saved', 'privacy', 'text', 'new, not saved yet']],
      [['privacy', 'guide', 'text', 'email: [hidden]']],
      [['guide', 'budget', 'data', 'guide + strict format']],
      [['budget', 'primary', 'ok', 'under the limit']],
      [['primary', 'check', 'data', '{ lines: [4, 9] }']],
      [['check', 'person', 'ok', 'draft with sources']],
      [['primary', 'gemma', 'alert', 'if unavailable']],
      [['gemma', 'fallback', 'alert', 'if Gemma fails too']],
      [['fallback', 'person', 'file', 'closest records']],
      [['task', 'saved', 'ask', 'Same email again']],
      [['saved', 'person', 'ok', 'saved answer, no cost']],
    ],
  },
  {
    id: 'extract',
    tab: 'FP-Extract model',
    summary: 'How our fine-tuned model is trained and used.',
    steps: [
      {
        id: 'data',
        name: 'Training data',
        kind: 'store',
        stage: 'release',
        at: [0, 0],
        does: 'Open Bangla and form datasets',
        detail:
          'Public Hugging Face datasets teach Bangla text, form fields and grounded answers. Our own templates teach factory records. Licences are checked, and non-commercial sets are used only for evaluation.',
      },
      {
        id: 'pairs',
        name: 'Page and answer pairs',
        kind: 'guide',
        stage: 'release',
        at: [1, 0],
        does: 'Each page with its correct fields',
        detail: 'Every pair shows a page and the right JSON. Some pages leave a field out on purpose, so the model learns to return null.',
      },
      {
        id: 'tune',
        name: 'Fine-tuning',
        kind: 'vectors',
        stage: 'release',
        at: [2, 0],
        does: 'QLoRA on an open 7–9B model',
        detail: 'QLoRA (rank 16, α 32) on a 4-bit base. Qwen2.5-7B-Instruct and Gemma-2-9B-it are compared on our own test set to pick the base.',
      },
      {
        id: 'gate',
        name: 'Release gate',
        kind: 'lock',
        stage: 'release',
        at: [3, 0],
        does: 'Must beat the base model',
        detail:
          'The model is used for a field only if it beats the base model there, keeps every quote exact and still leaves missing facts missing.',
      },
      {
        id: 'page',
        name: 'Page text',
        kind: 'intake',
        stage: 'live',
        at: [1, 1],
        does: 'From a file or a scan',
        detail: 'The text of one page, in Bangla, English or both, with its page number.',
      },
      {
        id: 'schema',
        name: 'Field list',
        kind: 'index',
        stage: 'release',
        at: [2, 1],
        does: 'The only output it may give',
        detail: 'The output must fit a fixed JSON format: record type, dates, scope, signatures and other known fields.',
      },
      {
        id: 'model',
        name: 'FP-Extract',
        kind: 'model',
        stage: 'release',
        at: [3, 1],
        does: 'Returns a value and its quote, or null',
        detail: 'It copies the exact words and the page number for every value. A fact that is not on the page stays missing.',
      },
      {
        id: 'verify',
        name: 'Quote verifier',
        kind: 'check',
        stage: 'live',
        at: [4, 1],
        does: 'Finds the quote on the page',
        detail: 'A value counts only if its quote exists character for character on the cited page.',
      },
      {
        id: 'parser',
        name: 'Rule-based parser',
        kind: 'scan',
        stage: 'live',
        at: [3, 2],
        does: 'Runs if the model is off',
        detail: 'Reads labelled fields with fixed code. It works today and stays as the backup.',
      },
      {
        id: 'fields',
        name: 'Checked fields',
        kind: 'person',
        stage: 'live',
        at: [4, 2],
        does: 'Unsure values go to a person',
        detail: 'Checked values go to the rules engine. Anything that fails a check waits for human review.',
      },
    ],
    links: [
      { from: 'data', to: 'pairs' },
      { from: 'pairs', to: 'tune' },
      { from: 'tune', to: 'gate' },
      { from: 'gate', to: 'model' },
      { from: 'page', to: 'schema' },
      { from: 'schema', to: 'model' },
      { from: 'model', to: 'verify' },
      { from: 'model', to: 'parser', backup: true },
      { from: 'parser', to: 'verify', via: [[3.5, 2], [3.5, 1]] },
      { from: 'verify', to: 'fields' },
    ],
    play: [
      [['data', 'pairs', 'file', 'Bangla + form pages']],
      [['pairs', 'tune', 'data', 'page → { fields }']],
      [['tune', 'gate', 'data', 'trained model']],
      [['gate', 'model', 'ok', 'only if it is better']],
      [['page', 'schema', 'file', 'first_aid_bn.txt']],
      [['schema', 'model', 'text', 'তারিখ ১০/১২/২০২৬']],
      [['model', 'verify', 'data', '{ date, quote, page: 1 }']],
      [['verify', 'fields', 'ok', '2026-12-10']],
      [['model', 'parser', 'alert', 'if the model is off']],
      [['parser', 'verify', 'data', '{ date, quote, page: 1 }']],
      [['verify', 'fields', 'ok', '2026-12-10']],
    ],
  },
];
