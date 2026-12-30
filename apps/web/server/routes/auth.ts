import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import { DEMO_DATE } from '../../lib/constants';
import { demoAsset, demoBuyers, demoFiles, demoRules } from '../demo';
import { originalInsert } from '../documents';
import { fail, type Bindings } from '../http';
import { allowed, hash, passwordHash, session, uid } from '../store';

export const publicRoutes = new Hono<Bindings>();
publicRoutes.get('/health', (c) =>
  c.json({
    status: 'ok',
    runtime: 'cloudflare-workers',
    extraction: 'native-pdf',
    assessment_date: DEMO_DATE,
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
publicRoutes.post('/auth/demo', async (c) => {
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
    ...files.flatMap((f) => [
      originalInsert(c.env, tenant, f.id, f.content),
      record(f.id, 'document', f.record),
    ]),
  ]);
  await c.env.EXTRACTION.sendBatch(
    files.map((f) => ({ body: { tenant, document: f.id, attemptId: f.record.processing_id } })),
  );
  await issue(c, tenant, 'administrator', 'Demo reviewer');
  return c.json({ ok: true }, 201);
}
publicRoutes.post('/auth/login', async (c) => {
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
export const auth = new Hono<Bindings>();
auth.post('/auth/logout', async (c) => {
  await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash=?')
    .bind(await hash(getCookie(c, 'fp_session') || ''))
    .run();
  deleteCookie(c, 'fp_session', { path: '/' });
  return c.json({ ok: true });
});
auth.post('/auth/reset-demo', async (c) => {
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
