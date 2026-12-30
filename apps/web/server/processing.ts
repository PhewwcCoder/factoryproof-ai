import type { Evidence } from '../lib/types';
import { now, put, uid, type Env, type Job } from './store';
import { HTTPException } from 'hono/http-exception';

export function processingFields() {
  return { processing_status: 'processing', processing_since: now(), processing_id: uid() };
}

// Only the attempt that claimed this document can finish it or roll it back.
// IS also matches jobs queued before processing_id was introduced.
async function replaceAttempt(env: Env, job: Job, next: Evidence) {
  const result = await env.DB.prepare(
    `UPDATE records SET payload=? WHERE tenant_id=? AND id=? AND kind='document'
     AND json_extract(payload,'$.processing_status')='processing'
     AND json_extract(payload,'$.processing_id') IS ?`,
  )
    .bind(JSON.stringify(next), job.tenant, job.document, job.attemptId ?? null)
    .run();
  return result.meta.changes > 0;
}

export async function finishAttempt(env: Env, job: Job, next: Evidence) {
  const saved = { ...next, revision: uid(), processing_since: undefined, processing_id: undefined };
  return (await replaceAttempt(env, job, saved)) ? saved : null;
}

export function failAttempt(env: Env, job: Job, doc: Evidence, message: string) {
  return finishAttempt(env, job, {
    ...doc,
    facts: {},
    citations: {},
    pages: [],
    conflicts: [],
    processing_status: 'error',
    message,
  });
}

export async function enqueue(
  env: Env,
  tenant: string,
  id: string,
  record: Omit<Evidence, 'id' | 'created_at'>,
  previous?: Evidence,
) {
  const doc = { ...record, id, created_at: previous?.created_at ?? now(), ...processingFields() };
  const job = { tenant, document: id, attemptId: doc.processing_id };
  if (previous) {
    const claim = await env.DB.prepare(
      `UPDATE records SET payload=? WHERE tenant_id=? AND id=? AND kind='document'
       AND json_extract(payload,'$.revision') IS ?
       AND json_extract(payload,'$.processing_id') IS ?
       AND json_extract(payload,'$.processing_status')=?`,
    )
      .bind(
        JSON.stringify(doc),
        tenant,
        id,
        previous.revision ?? null,
        previous.processing_id ?? null,
        previous.processing_status,
      )
      .run();
    if (!claim.meta.changes)
      throw new HTTPException(409, { message: 'Document changed. Refresh and retry.' });
  } else {
    await put(env, tenant, id, 'document', doc);
  }
  try {
    await env.EXTRACTION.send(job);
  } catch {
    if (previous) await replaceAttempt(env, job, previous);
    else await failAttempt(env, job, doc, 'Could not queue extraction. Use Reprocess to retry.');
    throw new HTTPException(503, {
      message: previous
        ? 'Could not queue extraction. Please retry.'
        : 'File saved. Could not queue extraction. Use Reprocess to retry.',
    });
  }
}
