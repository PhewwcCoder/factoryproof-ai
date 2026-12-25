import { Hono, type Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import {
  allowed,
  audit,
  get,
  hash,
  list,
  now,
  passwordHash,
  put,
  session,
  uid,
  type Env,
  type Session,
} from './store';
import { originalInsert, saveOriginal, readOriginal, MAX_UPLOAD } from './documents';
import { requirementSchema, runSchema } from './domain';
import { demoBuyers, demoConflictFile, demoFiles, demoRules } from './demo';
import { acceptedExtensions, formatFor } from './parsers/formats';
import type { Buyer, Evidence, Requirement, Workspace } from '../lib/types';

import { ask } from './ai/ask';
import { crossCheck } from './ai/conflicts';
import { readRequest } from './ai/request';
import { MAX_QUESTION, type AiUse } from '../lib/ask';
import { MAX_REQUEST } from '../lib/assist';
import { evaluate } from './comparison';
import { reportData } from '../lib/report';
type Bindings = { Bindings: Env; Variables: { session: Session } };
export const api = new Hono<Bindings>().basePath('/api');
function fail(status: 400 | 401 | 403 | 404 | 409 | 413 | 429, message: string): never {
  throw new HTTPException(status, { message });
}
api.use(
  '*',
  bodyLimit({
    maxSize: MAX_UPLOAD + 16384,
    onError: async (c) => {
      // Finish small overflows without buffering. Closing mid-stream can mask the 413 in the local proxy.
      const request = c.req.raw;
      if (
        request.body &&
        !request.body.locked &&
        Number(request.headers.get('content-length')) <= 2 * MAX_UPLOAD
      ) {
        const reader = request.body.getReader();
        try {
          for (let bytes = 0; bytes <= 2 * MAX_UPLOAD; ) {
            const part = await reader.read();
            if (part.done) break;
            bytes += part.value.byteLength;
          }
        } finally {
          reader.releaseLock();
        }
      }
      return c.json({ detail: 'Maximum upload size is 1 MB.' }, 413);
    },
  }),
);
api.use('*', async (c, next) => {
  c.header('Cache-Control', 'private, no-store');
  c.header('X-Content-Type-Options', 'nosniff');
  if (
    !['GET', 'HEAD', 'OPTIONS'].includes(c.req.method) &&
    c.req.header('origin') !== new URL(c.req.url).origin
  )
    fail(403, 'A same-origin request is required.');
  await next();
});
api.onError((error, c) =>
  error instanceof HTTPException
    ? c.json({ detail: error.message }, error.status)
    : error instanceof z.ZodError
      ? c.json({ detail: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') }, 400)
      : (console.error('API failure', error instanceof Error ? error.message : 'unknown'),
        c.json({ detail: 'The operation could not be completed. Please retry.' }, 500)),
);
api.get('/health', (c) =>
  c.json({
    status: 'ok',
    runtime: 'cloudflare-workers',
    extraction: 'native-pdf',
    assessment_date: '2026-12-26',
  }),
);
async function issue(c: Context<Bindings>, tenant: string, role: string, user: string) {
  const token = uid() + uid();
  await c.env.DB.prepare(
    'INSERT INTO sessions(token_hash,tenant_id,role,user_name,expires_at) VALUES(?,?,?,?,?)',
  )
    .bind(await hash(token), tenant, role, user, Math.floor(Date.now() / 1000) + 86400)
    .run();
  setCookie(c, 'fp_session', token, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Strict',
    path: '/',
    maxAge: 86400,
  });
}
api.post('/auth/demo', async (c) => {
  const existing = await session(c.env, getCookie(c, 'fp_session'));
  if (existing?.demo) return c.json({ ok: true });
  // Local browser tests share one address. The daily creation cap still applies in createDemo.
  const localPreview =
    c.env.LOCAL_PREVIEW === 'enabled' &&
    ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(c.req.url).hostname);
  if (!localPreview) {
    const address = await hash(c.req.header('cf-connecting-ip') || 'local');
    if (!(await allowed(c.env, 'demo:' + address, 10, 3600)))
      fail(429, 'Demo creation limit reached. Please try again later.');
  }
  return createDemo(c);
});
async function demoAsset(c: Context<Bindings>, name: string, folder = 'evidence') {
  const response = await c.env.ASSETS.fetch(new Request(new URL(`/demo/${folder}/${name}`, c.req.url)));
  if (!response.ok) throw new Error('Synthetic asset missing');
  const content = await response.arrayBuffer();
  return {
    id: uid(),
    content,
    record: {
      name,
      size: content.byteLength,
      version: 1,
      synthetic: true,
      processing_status: 'processing',
      facts: {},
      citations: {},
      conflicts: [],
      pages: [],
    },
  };
}
async function createDemo(c: Parameters<typeof issue>[0]) {
  if (!(await allowed(c.env, 'demo-global', 100, 86400)))
    fail(429, 'The free demonstration daily capacity has been reached. Please try tomorrow.');
  const tenant = 'demo-' + uid(),
    db = c.env.DB,
    files = await Promise.all(demoFiles.map((name) => demoAsset(c, name)));
  // One batch instead of a round trip per record. Distinct times keep the records in their listed order.
  const start = Date.now();
  let position = 0;
  const record = (id: string, kind: string, payload: unknown) =>
    db
      .prepare('INSERT INTO records(tenant_id,id,kind,payload,created_at) VALUES(?,?,?,?,?)')
      .bind(tenant, id, kind, JSON.stringify(payload), new Date(start + position++).toISOString());
  await db.batch([
    db
      .prepare('INSERT INTO tenants(id,name,demo,expires_at) VALUES(?,?,1,?)')
      .bind(tenant, 'Demo Threadworks Ltd.', Math.floor(start / 1000) + 86400),
    ...demoBuyers.map((buyer) => record(buyer.key, 'buyer', buyer)),
    ...demoRules.map((rule) => record(rule.id, 'requirement', rule)),
    ...files.flatMap((f) => [originalInsert(c.env, tenant, f.id, f.content), record(f.id, 'document', f.record)]),
  ]);
  await c.env.EXTRACTION.sendBatch(files.map((f) => ({ body: { tenant, document: f.id } })));
  await issue(c, tenant, 'administrator', 'Demo reviewer');
  return c.json({ ok: true }, 201);
}
api.post('/auth/login', async (c) => {
  if (!(await allowed(c.env, 'login:' + (await hash(c.req.header('cf-connecting-ip') || 'local')), 10, 300)))
    fail(429, 'Too many sign-in attempts.');
  const input = z
    .object({ email: z.string().email().max(254), password: z.string().min(1).max(256) })
    .parse(await c.req.json());
  const user = await c.env.DB.prepare('SELECT * FROM users WHERE email=?')
    .bind(input.email.toLowerCase())
    .first<{ tenant_id: string; role: string; password_hash: string; salt: string }>();
  const digest = await passwordHash(input.password, user?.salt || 'unknown-user-fixed-work');
  if (!user || digest !== user.password_hash) fail(401, 'Invalid email or password.');
  await issue(c, user.tenant_id, user.role, input.email);
  return c.json({ ok: true });
});
api.use('*', async (c, next) => {
  const s = await session(c.env, getCookie(c, 'fp_session'));
  if (!s) fail(401, 'Sign in to access this workspace.');
  c.set('session', s);
  await next();
});
api.post('/auth/logout', async (c) => {
  await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash=?')
    .bind(await hash(getCookie(c, 'fp_session') || ''))
    .run();
  deleteCookie(c, 'fp_session', { path: '/' });
  return c.json({ ok: true });
});
api.post('/auth/reset-demo', async (c) => {
  const s = c.get('session');
  if (!s.demo) fail(403, 'Only a synthetic workspace can be reset.');
  if (!(await allowed(c.env, 'reset:' + (await hash(c.req.header('cf-connecting-ip') || 'local')), 6, 3600)))
    fail(429, 'Reset limit reached. Please try again later.');
  await c.env.DB.prepare('DELETE FROM sessions WHERE tenant_id=?').bind(s.tenant_id).run();
  await c.env.DB.prepare('UPDATE tenants SET expires_at=? WHERE id=?')
    .bind(Math.floor(Date.now() / 1000), s.tenant_id)
    .run();
  return createDemo(c);
});
api.get('/workspace', async (c) => {
  const s = c.get('session');
  const [buyers, requirements, documents, runs, logs] = await Promise.all([
    list<Buyer>(c.env, s.tenant_id, 'buyer'),
    list<Requirement>(c.env, s.tenant_id, 'requirement'),
    list<Evidence>(c.env, s.tenant_id, 'document'),
    list<NonNullable<Workspace['run']>>(c.env, s.tenant_id, 'run'),
    list<Workspace['audit'][number]>(c.env, s.tenant_id, 'audit'),
  ]);
  return c.json({
    name: s.name,
    demo: !!s.demo,
    role: s.role,
    user: s.user_name,
    buyers,
    requirements,
    documents,
    run: runs.at(-1) || null,
    audit: logs.slice(-50),
  } satisfies Workspace);
});
function writer(s: Session) {
  if (!['administrator', 'compliance_officer'].includes(s.role))
    fail(403, 'Your role cannot change evidence or requirements.');
}
api.post('/buyers', async (c) => {
  const s = c.get('session');
  writer(s);
  const { name } = z.object({ name: z.string().min(2).max(120) }).parse(await c.req.json());
  if ((await list(c.env, s.tenant_id, 'buyer')).length >= 10) fail(400, 'Maximum 10 buyers.');
  const id = uid();
  await put(c.env, s.tenant_id, id, 'buyer', {
    key: id,
    name,
    initials: name.slice(0, 2).toUpperCase(),
    fictional: !!s.demo,
  });
  await audit(c.env, s.tenant_id, 'Buyer added');
  return c.json({ id }, 201);
});
api.on(['POST', 'PUT'], ['/requirements', '/requirements/:id'], async (c) => {
  const s = c.get('session');
  writer(s);
  const rule = requirementSchema.parse(await c.req.json());
  if (!(await get(c.env, s.tenant_id, rule.buyer_id, 'buyer'))) fail(400, 'Buyer not found.');
  const id = c.req.param('id') || uid(),
    old = await get<Requirement>(c.env, s.tenant_id, id, 'requirement');
  if (c.req.method === 'PUT' && !old) fail(404, 'Requirement not found.');
  if (!old && (await list(c.env, s.tenant_id, 'requirement')).length >= 100)
    fail(400, 'Maximum 100 requirements.');
  if (old) {
    if (rule.version !== old.version || old.buyer_id !== rule.buyer_id)
      fail(409, 'Rule changed. Refresh before editing.');
    const next = {
      ...rule,
      id,
      version: old.version + 1,
      original_text: old.original_text ?? old.text,
      original_source: old.original_source ?? old.source_reference,
    };
    const where =
      " WHERE tenant_id=? AND id=? AND kind='requirement' AND json_extract(payload,'$.version')=?";
    const [, updated] = await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO records(tenant_id,id,kind,payload) SELECT tenant_id,?,'requirement_history',payload FROM records" +
          where,
      ).bind(uid(), s.tenant_id, id, old.version),
      c.env.DB.prepare('UPDATE records SET payload=?' + where).bind(
        JSON.stringify(next),
        s.tenant_id,
        id,
        old.version,
      ),
    ]);
    if (!updated.meta.changes) fail(409, 'Rule changed. Refresh before editing.');
  } else await put(c.env, s.tenant_id, id, 'requirement', { ...rule, id, version: 1 });
  await audit(c.env, s.tenant_id, 'Requirement version saved');
  return c.json({ id });
});
api.post('/documents', async (c) => {
  const s = c.get('session');
  writer(s);
  if (s.demo)
    fail(
      403,
      'Public demo accepts only the supplied synthetic documents. Use a private workspace for uploads.',
    );
  if (!(await allowed(c.env, 'upload:' + s.tenant_id, 10, 3600))) fail(429, 'Upload limit reached.');
  if ((await list(c.env, s.tenant_id, 'document')).length >= 100) fail(400, 'Maximum 100 documents.');
  const body = await c.req.parseBody(),
    file = body.file;
  if (!(file instanceof File) || !file.size || file.size > MAX_UPLOAD || !formatFor(file.name))
    fail(400, `Choose a ${acceptedExtensions.join(', ')} file up to 1 MB.`);
  const bytes = await file.arrayBuffer();
  const head = new Uint8Array(bytes.slice(0, 5));
  if (/\.pdf$/i.test(file.name) && new TextDecoder().decode(head) !== '%PDF-') fail(400, 'Invalid PDF header.');
  if (/\.xlsx$/i.test(file.name) && !(head[0] === 0x50 && head[1] === 0x4b)) fail(400, 'Invalid Excel workbook.');
  const id = uid();
  await saveOriginal(c.env, s.tenant_id, id, bytes);
  await put(c.env, s.tenant_id, id, 'document', {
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
  await c.env.EXTRACTION.send({ tenant: s.tenant_id, document: id });
  await audit(c.env, s.tenant_id, 'Document uploaded for extraction');
  return c.json({ id }, 202);
});
api.post('/documents/sample', async (c) => {
  const s = c.get('session');
  if (!s.demo) fail(403, 'Sample records belong to the synthetic demo only.');
  if (!(await allowed(c.env, 'upload:' + s.tenant_id, 10, 3600))) fail(429, 'Upload limit reached.');
  const documents = await list<Evidence>(c.env, s.tenant_id, 'document');
  if (!documents.some((d) => d.name === demoConflictFile)) {
    const { id, content, record } = await demoAsset(c, demoConflictFile, 'optional');
    await saveOriginal(c.env, s.tenant_id, id, content);
    await put(c.env, s.tenant_id, id, 'document', record);
    await c.env.EXTRACTION.send({ tenant: s.tenant_id, document: id });
    await audit(c.env, s.tenant_id, 'Synthetic attendance record added');
  }
  return c.json({ ok: true }, 202);
});
api.get('/documents/:id/file', async (c) => {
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
      'Content-Type': pdf ? 'application/pdf' : workbook ? formatFor(doc.name)!.mime : 'text/plain; charset=utf-8',
      'Content-Disposition': `${workbook ? 'attachment' : 'inline'}; filename="${doc.name.replace(/[^a-zA-Z0-9_.-]/g, '_')}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "frame-ancestors 'self'",
    },
  });
});
api.post('/documents/:id/process', async (c) => {
  const s = c.get('session');
  writer(s);
  if (!(await allowed(c.env, 'process:' + s.tenant_id, 10, 3600))) fail(429, 'Reprocessing limit reached.');
  const doc = await get<Evidence>(c.env, s.tenant_id, c.req.param('id'), 'document');
  if (!doc) fail(404, 'Document not found.');
  if (doc.processing_status === 'processing') fail(409, 'Extraction is already running.');
  await put(c.env, s.tenant_id, doc.id, 'document', { ...doc, processing_status: 'processing' });
  await c.env.EXTRACTION.send({ tenant: s.tenant_id, document: doc.id });
  return c.json({ ok: true }, 202);
});
api.get('/search', async (c) => {
  const docs = await list<Evidence>(c.env, c.get('session').tenant_id, 'document'),
    terms = (c.req.query('q') || '').toLowerCase().slice(0, 200).split(/\s+/).filter(Boolean);
  return c.json(
    docs
      .map((document) => ({
        document,
        score: terms.reduce(
          (n, t) =>
            (document.name + ' ' + document.pages.map((p) => p.text).join(' ')).toLowerCase().includes(t)
              ? n + 1
              : n,
          0,
        ),
      }))
      .filter((r) => r.score > 0 || !terms.length)
      .sort((a, b) => b.score - a.score),
  );
});
// Keep provider identifiers internal, including when serving cached answers.
function publicAnswer<T extends { ai: AiUse }>(answer: T) {
  if (!answer.ai.model?.startsWith('gpt-')) return answer;
  return { ...answer, ai: { ...answer.ai, model: 'Primary model' } };
}
api.post('/ask', async (c) => {
  const s = c.get('session');
  const { question } = z
    .object({ question: z.string().trim().min(3).max(MAX_QUESTION) })
    .strict()
    .parse(await c.req.json());
  if (
    !(await allowed(c.env, 'ask:' + s.tenant_id, 40, 3600)) ||
    !(await allowed(c.env, 'ask-ip:' + (await hash(c.req.header('cf-connecting-ip') || 'local')), 300, 3600))
  )
    fail(429, 'Question limit reached. Please try again later.');
  const answer = await ask(c.env, s, question);
  // The audit trail records that a question was answered, never its text.
  await audit(c.env, s.tenant_id, 'Records question answered: ' + answer.mode + (answer.ai.used ? ' with AI' : ''));
  return c.json(publicAnswer(answer));
});
/** Shared by the two assistant tools: a workspace limit, then a wider one per network address. */
async function assistLimit(c: Context<Bindings>, name: string) {
  if (
    !(await allowed(c.env, name + ':' + c.get('session').tenant_id, 20, 3600)) ||
    !(await allowed(c.env, name + '-ip:' + (await hash(c.req.header('cf-connecting-ip') || 'local')), 150, 3600))
  )
    fail(429, 'Assistant limit reached. Please try again later.');
}
api.post('/assist/conflicts', async (c) => {
  const s = c.get('session');
  const input = z
    .object({
      lang: z.enum(['en', 'bn']).default('en'),
      document_ids: z.array(z.string().min(1).max(100)).min(2).max(100).optional(),
    })
    .strict()
    .parse(await c.req.json());
  await assistLimit(c, 'conflicts');
  const result = await crossCheck(c.env, s.tenant_id, input.lang, input.document_ids);
  await audit(c.env, s.tenant_id, 'Records cross-checked' + (result.ai.used ? ' with AI' : ''));
  return c.json(publicAnswer(result));
});
api.post('/assist/request', async (c) => {
  const s = c.get('session');
  const input = z
    .object({ text: z.string().trim().min(10).max(MAX_REQUEST), buyer: z.string().min(1).max(100).optional() })
    .strict()
    .parse(await c.req.json());
  await assistLimit(c, 'request');
  const result = await readRequest(c.env, s, input.text, input.buyer);
  if (!result) fail(404, 'Buyer not found.');
  // The message itself never enters the audit trail.
  await audit(c.env, s.tenant_id, 'Buyer request read' + (result.ai.used ? ' with AI' : ''));
  return c.json(publicAnswer(result));
});
api.post('/runs', async (c) => {
  const s = c.get('session');
  writer(s);
  if (
    !(await allowed(c.env, 'run:' + s.tenant_id, 6, 3600)) ||
    !(await allowed(c.env, 'run-ip:' + (await hash(c.req.header('cf-connecting-ip') || 'local')), 30, 3600))
  )
    fail(429, 'Comparison limit reached. Please try again later.');
  const input = runSchema.parse(await c.req.json()),
    reference = s.demo ? '2026-12-26' : input.reference_date;
  const [buyers, requirements, documents] = await Promise.all([
    list<Buyer>(c.env, s.tenant_id, 'buyer'),
    list<Requirement>(c.env, s.tenant_id, 'requirement'),
    list<Evidence>(c.env, s.tenant_id, 'document'),
  ]);
  if (documents.some((d) => d.processing_status === 'processing'))
    fail(409, 'PDF extraction is still processing. Please wait for the vault to show ready.');
  const selected = requirements.filter((r) => !input.buyer_ids || input.buyer_ids.includes(r.buyer_id));
  if (!selected.length) fail(400, 'Select at least one buyer with requirements.');
  const id = uid();
  await put(c.env, s.tenant_id, id, 'run', evaluate(selected, documents, reference, buyers));
  await audit(c.env, s.tenant_id, 'Cross-buyer comparison completed');
  return c.json({ id }, 201);
});
api.post('/runs/:run/findings/:finding/review', async (c) => {
  const s = c.get('session');
  if (!['administrator', 'reviewer'].includes(s.role)) fail(403, 'Reviewer role required.');
  const input = z
    .object({
      decision: z.enum(['approved', 'rejected', 'correction_requested']),
      note: z.string().min(5).max(2000),
    })
    .parse(await c.req.json());
  const run = await get<NonNullable<Workspace['run']>>(c.env, s.tenant_id, c.req.param('run'), 'run');
  if (!run) fail(404, 'Run not found.');
  const finding = run.findings.find((f) => f.id === c.req.param('finding'));
  if (!finding) fail(404, 'Finding not found.');
  finding.review = { ...input, reviewer: s.user_name, at: now() };
  const index = run.findings.indexOf(finding);
  const update = await c.env.DB.prepare(
    "UPDATE records SET payload=json_set(payload,?,json(?)) WHERE tenant_id=? AND id=? AND kind='run' AND json_extract(payload,?)=?",
  )
    .bind(
      '$.findings[' + index + '].review',
      JSON.stringify(finding.review),
      s.tenant_id,
      run.id,
      '$.findings[' + index + '].id',
      finding.id,
    )
    .run();
  if (!update.meta.changes) fail(409, 'Finding changed. Refresh and try again.');
  await audit(c.env, s.tenant_id, 'Finding reviewed: ' + input.decision);
  return c.json({ ok: true });
});
api.get('/runs/:id/report', async (c) => {
  const s = c.get('session'),
    run = await get<NonNullable<Workspace['run']>>(c.env, s.tenant_id, c.req.param('id'), 'run');
  if (!run) fail(404, 'Run not found.');
  const buyer = c.req.query('buyer');
  const findings =
    buyer === undefined ? run.findings : run.findings.filter((f) => f.requirement.buyer_id === buyer);
  if (!findings.length) fail(404, 'No findings for this buyer.');
  const final = c.req.query('final') === 'true';
  if (final && findings.some((f) => f.review?.decision !== 'approved'))
    fail(409, 'All findings need reviewer approval before final export.');
  // The browser draws the PDF from this. The report is never stored.
  const documents = await list<Evidence>(c.env, s.tenant_id, 'document');
  return c.json(reportData(run, documents, { buyer, factory: s.name, demo: !!s.demo }));
});
