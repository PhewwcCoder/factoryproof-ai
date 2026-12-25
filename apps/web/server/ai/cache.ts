import { hash, type Env } from '../store';
import type { AiUse } from '../../lib/ask';
import { VERSION } from './guide';
import { activeModel } from './model';

const SECONDS = 86400;
const epoch = () => Math.floor(Date.now() / 1000);

/** The key covers everything an answer depends on, so an edited record or rule is never answered from memory. */
export const answerKey = (env: Env, parts: unknown[]) => hash(JSON.stringify([VERSION, activeModel(env), ...parts]));

export async function recall<T extends { ai: AiUse }>(env: Env, tenant: string, key: string): Promise<T | null> {
  const saved = await env.DB.prepare('SELECT payload FROM ai_answers WHERE tenant_id=? AND key=? AND expires_at>?')
    .bind(tenant, key, epoch())
    .first<{ payload: string }>();
  if (!saved) return null;
  const previous = JSON.parse(saved.payload) as T;
  return { ...previous, ai: { ...previous.ai, cached: true, neurons: 0, usd: 0 } };
}
export async function remember(env: Env, tenant: string, key: string, value: unknown) {
  await env.DB.prepare(
    'INSERT INTO ai_answers(tenant_id,key,payload,expires_at) VALUES(?,?,?,?) ON CONFLICT(tenant_id,key) DO UPDATE SET payload=excluded.payload,expires_at=excluded.expires_at',
  )
    .bind(tenant, key, JSON.stringify(value), epoch() + SECONDS)
    .run();
}
