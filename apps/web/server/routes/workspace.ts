import { Hono } from 'hono';
import type { Buyer, Requirement, Workspace } from '../../lib/types';
import { documentSummaries } from '../documents';
import { type Bindings } from '../http';
import { latest, list } from '../store';

export const workspaceRoutes = new Hono<Bindings>();
workspaceRoutes.get('/workspace', async (c) => {
  const s = c.get('session');
  const [buyers, requirements, documents, runs, logs] = await Promise.all([
    list<Buyer>(c.env, s.tenant_id, 'buyer'),
    list<Requirement>(c.env, s.tenant_id, 'requirement'),
    documentSummaries(c.env, s.tenant_id),
    latest<NonNullable<Workspace['run']>>(c.env, s.tenant_id, 'run', 1),
    latest<Workspace['audit'][number]>(c.env, s.tenant_id, 'audit', 50),
  ]);
  return c.json({
    name: s.name,
    demo: !!s.demo,
    role: s.role,
    user: s.user_name,
    buyers,
    requirements,
    documents,
    run: runs[0] || null,
    audit: logs,
  } satisfies Workspace);
});
