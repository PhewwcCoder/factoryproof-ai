import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api } from '../server/api';
import { hash, type Env } from '../server/store';
import { database } from './d1';

const origin = 'http://127.0.0.1:3000';
const now = Date.parse('2026-12-26T12:00:00Z');
let env: Env;

beforeEach(() => {
  vi.spyOn(Date, 'now').mockReturnValue(now);
  env = {
    DB: database(),
    ASSETS: { fetch: async () => new Response('synthetic record') },
    EXTRACTION: { send: vi.fn(), sendBatch: vi.fn() },
  } as unknown as Env;
});
afterEach(() => {
  vi.restoreAllMocks();
});

function openDemo(base = origin, cookie = '') {
  return api.request(base + '/api/auth/demo', {
    method: 'POST',
    headers: { origin: base, 'cf-connecting-ip': '127.0.0.1', cookie },
  }, env);
}

async function fillHourlyQuota() {
  const key = `demo:${await hash('127.0.0.1')}:${Math.floor(now / 3600000)}`;
  await env.DB.prepare('INSERT OR REPLACE INTO rate_limits VALUES(?,10,?)')
    .bind(key, now / 1000 + 7200).run();
  return key;
}

it('reopens a valid demo without charging the hourly quota, even at capacity', async () => {
  const created = await openDemo();
  expect(created.status).toBe(201);
  const cookie = created.headers.get('set-cookie')!.split(';')[0];
  const key = await fillHourlyQuota();
  expect((await openDemo(origin, cookie)).status).toBe(200);
  expect(await env.DB.prepare('SELECT count FROM rate_limits WHERE key=?').bind(key).first()).toEqual({ count: 10 });
  expect((await openDemo()).status).toBe(429);
});

it('allows fresh sessions at the hourly limit only for the explicit loopback preview', async () => {
  await fillHourlyQuota();
  env.LOCAL_PREVIEW = 'enabled';
  expect((await openDemo('https://factory.example')).status).toBe(429);
  expect((await openDemo()).status).toBe(201);
});

it('still enforces the daily demo cap on the local preview', async () => {
  env.LOCAL_PREVIEW = 'enabled';
  await env.DB.prepare('INSERT INTO rate_limits VALUES(?,100,?)')
    .bind('demo-global:' + Math.floor(now / 86400000), now / 1000 + 86400).run();
  expect((await openDemo()).status).toBe(429);
});

it('creates the whole demo in one batch, in listed order, and queues every record', async () => {
  const batch = vi.spyOn(env.DB, 'batch');
  const cookie = (await openDemo()).headers.get('set-cookie')!.split(';')[0];
  expect(batch).toHaveBeenCalledTimes(1);
  const response = await api.request(origin + '/api/workspace', { headers: { cookie } }, env);
  const { documents, buyers } = (await response.json()) as { documents: { name: string }[]; buyers: unknown[] };
  expect(buyers).toHaveLength(3);
  expect(documents.map((d) => d.name.slice(0, 3))).toEqual(['01_', '02_', '03_', '04_', '05_', '06_', '07_', '08_']);
  expect(vi.mocked(env.EXTRACTION.sendBatch).mock.calls[0][0]).toHaveLength(8);
});
