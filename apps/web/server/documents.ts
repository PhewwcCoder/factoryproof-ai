import type { DocumentSummary, DocumentStatus } from '../lib/types';
import type { Env } from './store';
export const MAX_UPLOAD = 1024 * 1024;
export function originalInsert(env: Env, tenant: string, id: string, content: ArrayBuffer) {
  if (content.byteLength > MAX_UPLOAD) throw new Error('Free MVP upload limit is 1 MB.');
  return env.DB.prepare('INSERT INTO document_blobs(tenant_id,document_id,content) VALUES(?,?,?)').bind(
    tenant,
    id,
    content,
  );
}
export async function saveOriginal(env: Env, tenant: string, id: string, content: ArrayBuffer) {
  await originalInsert(env, tenant, id, content).run();
}
export async function readOriginal(env: Env, tenant: string, id: string): Promise<ArrayBuffer | null> {
  const data = await env.DB.prepare('SELECT content FROM document_blobs WHERE tenant_id=? AND document_id=?')
    .bind(tenant, id)
    .first<ArrayBuffer>('content');
  return data ? new Uint8Array(data).buffer : null;
}

export async function documentSummaries(env: Env, tenant: string): Promise<DocumentSummary[]> {
  const { results } = await env.DB.prepare(
    `SELECT id,created_at,json_remove(payload,'$.pages','$.processing_id') AS summary,
            coalesce(json_array_length(payload,'$.pages'),0) AS page_count
     FROM records WHERE tenant_id=? AND kind='document' ORDER BY created_at,id`,
  )
    .bind(tenant)
    .all<{ id: string; created_at: string; summary: string; page_count: number }>();
  return results.map(({ summary, ...row }) => ({ ...JSON.parse(summary), ...row }));
}

export async function documentStatuses(env: Env, tenant: string): Promise<DocumentStatus[]> {
  const { results } = await env.DB.prepare(
    `SELECT id,json_extract(payload,'$.processing_status') AS processing_status,
            json_extract(payload,'$.revision') AS revision
     FROM records WHERE tenant_id=? AND kind='document' ORDER BY created_at,id`,
  )
    .bind(tenant)
    .all<DocumentStatus & { revision: string | null }>();
  return results.map((row) => ({ ...row, revision: row.revision ?? undefined }));
}

export async function searchDocuments(env: Env, tenant: string, query: string) {
  const terms = query.toLowerCase().slice(0, 200).split(/\s+/).filter(Boolean);
  // Match literal substrings, including punctuation, without returning the pages to the Worker.
  const { results } = await env.DB.prepare(
    `WITH terms AS (SELECT value AS word FROM json_each(?)),
      scored AS (
        SELECT id, created_at, (SELECT count(*) FROM terms
          WHERE instr(lower(json_extract(r.payload,'$.name')),word)>0 OR EXISTS (
            SELECT 1 FROM json_each(r.payload,'$.pages') p
            WHERE instr(lower(json_extract(p.value,'$.text')),word)>0
          )) AS score
        FROM records r WHERE tenant_id=? AND kind='document'
      )
      SELECT id,score FROM scored WHERE score>0 OR ?=0 ORDER BY score DESC,created_at,id`,
  )
    .bind(JSON.stringify(terms), tenant, terms.length)
    .all<{ id: string; score: number }>();
  return results;
}
