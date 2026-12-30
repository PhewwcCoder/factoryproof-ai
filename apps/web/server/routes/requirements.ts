import { Hono, type Context } from 'hono';
import type { Requirement } from '../../lib/types';
import { requirementSchema } from '../domain';
import { fail, writer, type Bindings } from '../http';
import { audit, get, list, put, uid } from '../store';

export const requirementsRoutes = new Hono<Bindings>();
async function readRule(c: Context<Bindings>) {
  const s = c.get('session');
  writer(s);
  const input = await c.req.json();
  const rule = requirementSchema.parse(c.req.method === 'POST' ? { ...input, id: uid(), version: 1 } : input);
  if (!(await get(c.env, s.tenant_id, rule.buyer_id, 'buyer'))) fail(400, 'Buyer not found.');
  return { s, rule };
}
requirementsRoutes.post('/requirements', async (c) => {
  const { s, rule } = await readRule(c);
  if ((await list(c.env, s.tenant_id, 'requirement')).length >= 100) fail(400, 'Maximum 100 requirements.');
  const { id } = rule;
  await put(c.env, s.tenant_id, id, 'requirement', rule);
  await audit(c.env, s.tenant_id, 'Requirement version saved');
  return c.json({ id });
});
requirementsRoutes.put('/requirements/:id', async (c) => {
  const { s, rule } = await readRule(c);
  const id = c.req.param('id');
  const old = await get<Requirement>(c.env, s.tenant_id, id, 'requirement');
  if (!old) fail(404, 'Requirement not found.');
  if (rule.version !== old.version || old.buyer_id !== rule.buyer_id)
    fail(409, 'Rule changed. Refresh before editing.');
  const next = {
    ...rule,
    id,
    version: old.version + 1,
    original_text: old.original_text ?? old.text,
    original_source: old.original_source ?? old.source_reference,
  };
  const where = " WHERE tenant_id=? AND id=? AND kind='requirement' AND json_extract(payload,'$.version')=?";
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
  await audit(c.env, s.tenant_id, 'Requirement version saved');
  return c.json({ id });
});
