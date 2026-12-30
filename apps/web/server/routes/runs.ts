import { Hono } from 'hono';
import { z } from 'zod';
import { DEMO_DATE } from '../../lib/constants';
import { reportData } from '../../lib/report';
import type { Buyer, Evidence, Requirement, Workspace } from '../../lib/types';
import { evaluate } from '../comparison';
import { runSchema } from '../domain';
import { type Bindings, fail, reviewer, writer } from '../http';
import { allowed, audit, get, hash, list, now, put, uid } from '../store';

export const runsRoutes = new Hono<Bindings>();
runsRoutes.post('/runs', async (c) => {
  const s = c.get('session');
  writer(s);
  if (
    !(await allowed(c.env, 'run:' + s.tenant_id, 6, 3600)) ||
    !(await allowed(c.env, 'run-ip:' + (await hash(c.req.header('cf-connecting-ip') || 'local')), 30, 3600))
  )
    fail(429, 'Comparison limit reached. Please try again later.');
  const input = runSchema.parse(await c.req.json()),
    reference = s.demo ? DEMO_DATE : input.reference_date;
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
runsRoutes.post('/runs/:run/findings/:finding/review', async (c) => {
  const s = c.get('session');
  reviewer(s);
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
runsRoutes.get('/runs/:id/report', async (c) => {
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
