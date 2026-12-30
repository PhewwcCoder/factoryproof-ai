import { Hono } from 'hono';
import { z } from 'zod';
import { type Bindings, fail, writer } from '../http';
import { audit, list, put, uid } from '../store';

export const buyersRoutes = new Hono<Bindings>();
buyersRoutes.post('/buyers', async (c) => {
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
