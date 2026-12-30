import { Hono } from 'hono';
import { retryAt } from '../../lib/processing';
import type { Evidence } from '../../lib/types';
import { demoAsset, demoConflictFile } from '../demo';
import {
  documentStatuses,
  documentSummaries,
  MAX_UPLOAD,
  readOriginal,
  saveOriginal,
  searchDocuments,
} from '../documents';
import { type Bindings, fail, writer } from '../http';
import { acceptedExtensions, formatFor } from '../parsers/formats';
import { enqueue } from '../processing';
import { allowed, audit, get, uid } from '../store';

export const documentsRoutes = new Hono<Bindings>();
documentsRoutes.post('/documents', async (c) => {
  const s = c.get('session');
  writer(s);
  if (s.demo)
    fail(
      403,
      'Public demo accepts only the supplied synthetic documents. Use a private workspace for uploads.',
    );
  if (!(await allowed(c.env, 'upload:' + s.tenant_id, 10, 3600))) fail(429, 'Upload limit reached.');
  if ((await documentStatuses(c.env, s.tenant_id)).length >= 100) fail(400, 'Maximum 100 documents.');
  const body = await c.req.parseBody(),
    file = body.file;
  if (!(file instanceof File) || !file.size || file.size > MAX_UPLOAD || !formatFor(file.name))
    fail(400, `Choose a ${acceptedExtensions.join(', ')} file up to 1 MB.`);
  const bytes = await file.arrayBuffer();
  const head = new Uint8Array(bytes.slice(0, 5));
  if (/\.pdf$/i.test(file.name) && new TextDecoder().decode(head) !== '%PDF-')
    fail(400, 'Invalid PDF header.');
  if (/\.xlsx$/i.test(file.name) && !(head[0] === 0x50 && head[1] === 0x4b))
    fail(400, 'Invalid Excel workbook.');
  const id = uid();
  await saveOriginal(c.env, s.tenant_id, id, bytes);
  await enqueue(c.env, s.tenant_id, id, {
    name: file.name.slice(0, 200),
    size: file.size,
    version: 1,
    synthetic: false,
    processing_status: 'processing',
    facts: {},
    citations: {},
    conflicts: [],
    pages: [],
  });
  await audit(c.env, s.tenant_id, 'Document uploaded for extraction');
  return c.json({ id }, 202);
});
documentsRoutes.post('/documents/sample', async (c) => {
  const s = c.get('session');
  if (!s.demo) fail(403, 'Sample records belong to the synthetic demo only.');
  if (!(await allowed(c.env, 'upload:' + s.tenant_id, 10, 3600))) fail(429, 'Upload limit reached.');
  const documents = await documentSummaries(c.env, s.tenant_id);
  if (!documents.some((d) => d.name === demoConflictFile)) {
    const { id, content, record } = await demoAsset(c, demoConflictFile, 'optional');
    await saveOriginal(c.env, s.tenant_id, id, content);
    await enqueue(c.env, s.tenant_id, id, record);
    await audit(c.env, s.tenant_id, 'Synthetic attendance record added');
  }
  return c.json({ ok: true }, 202);
});
documentsRoutes.get('/documents/:id/file', async (c) => {
  const s = c.get('session'),
    doc = await get<Evidence>(c.env, s.tenant_id, c.req.param('id'), 'document');
  if (!doc) fail(404, 'Document not found.');
  const object = await readOriginal(c.env, s.tenant_id, doc.id);
  if (!object) fail(404, 'Source file not found.');
  const pdf = /\.pdf$/i.test(doc.name),
    workbook = /\.xlsx$/i.test(doc.name);
  return new Response(object, {
    headers: {
      // Text-like formats are served as plain text so the browser never renders uploaded markup.
      'Content-Type': pdf
        ? 'application/pdf'
        : workbook
          ? formatFor(doc.name)!.mime
          : 'text/plain; charset=utf-8',
      'Content-Disposition': `${workbook ? 'attachment' : 'inline'}; filename="${doc.name.replace(/[^a-zA-Z0-9_.-]/g, '_')}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "frame-ancestors 'self'",
    },
  });
});
documentsRoutes.post('/documents/:id/process', async (c) => {
  const s = c.get('session');
  writer(s);
  if (!(await allowed(c.env, 'process:' + s.tenant_id, 10, 3600))) fail(429, 'Reprocessing limit reached.');
  const doc = await get<Evidence>(c.env, s.tenant_id, c.req.param('id'), 'document');
  if (!doc) fail(404, 'Document not found.');
  if (retryAt(doc) > Date.now()) fail(409, 'Extraction is already running.');
  await enqueue(c.env, s.tenant_id, doc.id, doc, doc);
  return c.json({ ok: true }, 202);
});
documentsRoutes.get('/documents/status', async (c) =>
  c.json(await documentStatuses(c.env, c.get('session').tenant_id)),
);
documentsRoutes.get('/documents/:id', async (c) => {
  const doc = await get<Evidence>(c.env, c.get('session').tenant_id, c.req.param('id'), 'document');
  if (!doc) fail(404, 'Document not found.');
  return c.json(doc);
});
documentsRoutes.get('/search', async (c) =>
  c.json(await searchDocuments(c.env, c.get('session').tenant_id, c.req.query('q') || '')),
);
