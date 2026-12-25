import type { Env } from '../store';
import type { Evidence } from '../../lib/types';
import { embed } from './model';
import { redact } from './redact';

export type Chunk = {
  document_id: string;
  document: string;
  page: number;
  first: number; // index of the first line within page.text.split('\n')
  lines: string[];
};
const CHUNK_CHARS = 700;
const OVERLAP = 2; // keeps a label with the value on the next line
const MAX_CHUNKS = 60;

/** Split each page on its own line breaks, so any run of lines is a verbatim passage of that page. */
export function chunk(doc: Pick<Evidence, 'id' | 'name' | 'pages'>): Chunk[] {
  const chunks: Chunk[] = [];
  for (const page of doc.pages) {
    const lines = page.text.split('\n');
    for (let first = 0; first < lines.length; ) {
      let end = first,
        size = 0;
      while (end < lines.length && (end === first || size + lines[end].length <= CHUNK_CHARS))
        size += lines[end++].length + 1;
      const own = lines.slice(first, end);
      if (own.some((l) => l.trim()))
        chunks.push({ document_id: doc.id, document: doc.name, page: page.page, first, lines: own });
      if (end >= lines.length || chunks.length >= MAX_CHUNKS) break;
      first = Math.max(first + 1, end - OVERLAP);
    }
    if (chunks.length >= MAX_CHUNKS) break;
  }
  return chunks;
}
const embedText = (c: Chunk) => redact(c.document.replace(/[_.-]+/g, ' ') + '\n' + c.lines.join('\n')).slice(0, 2000);

/** Unit-length int8 vector as base64: about 1.4 KB instead of 10 KB of JSON numbers. */
export function pack(vector: number[]) {
  const norm = Math.hypot(...vector) || 1;
  const max = Math.max(...vector.map(Math.abs)) / norm || 1;
  return btoa(
    String.fromCharCode(...vector.map((v) => (Math.round((v / norm / max) * 127) + 256) % 256)),
  );
}
export function unpack(value: string) {
  const raw = atob(value);
  return Int8Array.from(raw, (c) => c.charCodeAt(0));
}
export function cosine(a: ArrayLike<number>, b: ArrayLike<number>) {
  if (a.length !== b.length) return 0;
  let dot = 0,
    x = 0,
    y = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    x += a[i] * a[i];
    y += b[i] * b[i];
  }
  return x && y ? dot / Math.sqrt(x * y) : 0;
}

const revisionOf = (doc: Evidence) => doc.revision ?? String(doc.version);
export async function indexDocument(env: Env, tenant: string, doc: Evidence) {
  const vectors = await embed(env, tenant, chunk(doc).map(embedText));
  if (!vectors?.length) return;
  await env.DB.prepare(
    'INSERT INTO knowledge_index(tenant_id,document_id,revision,vectors) VALUES(?,?,?,?) ON CONFLICT(tenant_id,document_id) DO UPDATE SET revision=excluded.revision,vectors=excluded.vectors',
  )
    .bind(tenant, doc.id, revisionOf(doc), JSON.stringify(vectors.map(pack)))
    .run();
}

export const words = (text: string) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((w) => w.length > 1);
/** BM25 keyword scores: exact codes, names and numbers that embeddings blur. */
export function lexical(query: string, texts: string[]) {
  const docs = texts.map(words),
    average = docs.reduce((n, d) => n + d.length, 0) / (docs.length || 1) || 1;
  const terms = [...new Set(words(query))];
  const idf = terms.map((t) => {
    const n = docs.filter((d) => d.includes(t)).length;
    return Math.log(1 + (docs.length - n + 0.5) / (n + 0.5));
  });
  return docs.map((d) =>
    terms.reduce((sum, t, i) => {
      const f = d.filter((w) => w === t).length;
      return sum + (idf[i] * f * 2.2) / (f + 1.2 * (0.25 + (0.75 * d.length) / average));
    }, 0),
  );
}

/** Hybrid search over the caller's own documents: keyword and meaning ranks fused, best passages first. */
export async function retrieve(env: Env, tenant: string, documents: Evidence[], question: string, limit = 5) {
  const chunks = documents.flatMap((doc) => chunk(doc).map((c, seq) => ({ c, seq, revision: revisionOf(doc) })));
  if (!chunks.length) return [];
  const [stored, query] = await Promise.all([
    env.DB.prepare('SELECT document_id,revision,vectors FROM knowledge_index WHERE tenant_id=?')
      .bind(tenant)
      .all<{ document_id: string; revision: string; vectors: string }>(),
    embed(env, tenant, [redact(question)]),
  ]);
  const index = new Map(
    stored.results.map((r) => [r.document_id + ':' + r.revision, JSON.parse(r.vectors) as string[]]),
  );
  const keyword = lexical(
    question,
    chunks.map(({ c }) => c.document.replace(/[_.-]+/g, ' ') + ' ' + c.lines.join(' ')),
  );
  // A vector from an older extraction has a different revision and is ignored.
  const meaning = chunks.map(({ c, seq, revision }) => {
    const vector = query && index.get(c.document_id + ':' + revision)?.[seq];
    return vector ? cosine(query[0], unpack(vector)) : 0;
  });
  const fused = new Map<number, number>();
  for (const scores of [keyword, meaning])
    scores
      .map((score, i) => ({ score, i }))
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score || a.i - b.i)
      .forEach(({ i }, rank) => fused.set(i, (fused.get(i) ?? 0) + 1 / (60 + rank)));
  return [...fused]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, limit)
    .map(([i]) => chunks[i].c);
}
