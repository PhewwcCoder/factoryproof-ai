import type { Evidence } from '../lib/types';
import { consume, processDocument } from '../server/jobs';
import { finishAttempt } from '../server/processing';
import type { Job } from '../server/store';
import { beforeEach, expect, it, vi } from 'vitest';
import { api } from '../server/api';
import { demoRules } from '../server/demo';
import { get, list, put, hash, type Env } from '../server/store';
import { database } from './d1';

const origin = 'http://test.local';
const tenant = 'factory';
let env: Env;
beforeEach(async () => {
  env = {
    DB: database(),
    ASSETS: { fetch: async () => new Response('synthetic record') },
    EXTRACTION: { send: vi.fn(), sendBatch: vi.fn() },
  } as unknown as Env;
  await env.DB.prepare("INSERT INTO tenants(id,name) VALUES(?, 'Factory'),('other','Other')")
    .bind(tenant)
    .run();
  await env.DB.prepare("INSERT INTO sessions VALUES(?,?,'administrator','Tester',?)")
    .bind(await hash('test'), tenant, Math.floor(Date.now() / 1000) + 3600)
    .run();
  await put(env, tenant, demoRules[0].buyer_id, 'buyer', { name: 'Demo buyer' });
});

function request(path: string, method = 'GET', data?: unknown) {
  return api.request(
    origin + '/api' + path,
    {
      method,
      headers: { origin, cookie: 'fp_session=test' },
      body: data instanceof FormData ? data : JSON.stringify(data),
    },
    env,
  );
}

it('preserves unrelated records and rejects invalid rule routes', async () => {
  for (const kind of ['run', 'audit']) {
    await put(env, tenant, kind, kind, { original: true });
    const before = await get(env, tenant, kind, kind);
    expect((await request('/requirements/' + kind, 'POST', demoRules[0])).status).toBe(404);
    expect((await request('/requirements/' + kind, 'PUT', demoRules[0])).status).toBe(404);
    await expect(put(env, tenant, kind, 'requirement', {})).rejects.toThrow('kind mismatch');
    expect(await get(env, tenant, kind, kind)).toEqual(before);
  }
  expect((await request('/requirements', 'PUT', demoRules[0])).status).toBe(404);
});

it('creates a new rule and saves one history entry per accepted version', async () => {
  const res = await request('/requirements', 'POST', { ...demoRules[0], version: 9 });
  expect(res.status).toBe(200);
  const { id } = (await res.json()) as { id: string };
  expect(id).not.toBe(demoRules[0].id);
  expect(await get(env, tenant, id, 'requirement')).toMatchObject({ version: 1 });
  const update = () => request('/requirements/' + id, 'PUT', { ...demoRules[0], id, version: 1 });
  expect((await update()).status).toBe(200);
  expect((await update()).status).toBe(409);
  expect(await get(env, tenant, id, 'requirement')).toMatchObject({ version: 2 });
  expect(await list(env, tenant, 'requirement_history')).toHaveLength(1);
});

function upload() {
  const body = new FormData();
  body.append('file', new File(['synthetic'], 'fixture.txt'));
  return request('/documents', 'POST', body);
}
const records = () => list<Evidence>(env, tenant, 'document');

it.each(['upload', 'sample'])('makes a failed %s visible and retryable', async (kind) => {
  vi.mocked(env.EXTRACTION.send).mockRejectedValueOnce(new Error('offline'));
  if (kind === 'sample') await env.DB.prepare('UPDATE tenants SET demo=1 WHERE id=?').bind(tenant).run();
  const res = await (kind === 'sample' ? request('/documents/sample', 'POST') : upload());
  expect(res.status).toBe(503);
  const [doc] = await records();
  expect(doc).toMatchObject({ processing_status: 'error', message: expect.stringContaining('Reprocess') });
  expect(doc.processing_since).toBeUndefined();
  expect((await request('/documents/' + doc.id + '/process', 'POST')).status).toBe(202);
});

it('restores the previous record if reprocessing cannot be queued', async () => {
  await put(env, tenant, 'doc', 'document', {
    processing_status: 'ready',
    revision: 'saved',
    facts: { value: 1 },
  });
  const before = await records();
  vi.mocked(env.EXTRACTION.send).mockRejectedValueOnce(new Error('offline'));
  expect((await request('/documents/doc/process', 'POST')).status).toBe(503);
  expect(await records()).toEqual(before);
});

it('blocks fresh attempts and comparison, then rejects a late result after a retry', async () => {
  expect((await upload()).status).toBe(202);
  const [doc] = await records();
  const retry = () => request('/documents/' + doc.id + '/process', 'POST');
  expect((await retry()).status).toBe(409);
  expect((await request('/runs', 'POST', { reference_date: '2026-12-26' })).status).toBe(409);
  const old = vi.mocked(env.EXTRACTION.send).mock.calls[0][0];
  await put(env, tenant, doc.id, 'document', { ...doc, processing_since: '2020-01-01T00:00:00Z' });
  expect((await retry()).status).toBe(202);
  const fresh = vi.mocked(env.EXTRACTION.send).mock.calls[1][0];
  expect(fresh.attemptId).not.toBe(old.attemptId);
  expect(await finishAttempt(env, old, doc)).toBeNull();
  await processDocument(env, old);
  expect((await records())[0].processing_id).toBe(fresh.attemptId);
  await processDocument(env, fresh);
  const [done] = await records();
  expect(done.processing_since).toBeUndefined();
  expect(done.processing_id).toBeUndefined();
  expect(done.processing_status).not.toBe('processing');
});

it('recovers a legacy attempt using created_at', async () => {
  await env.DB.prepare(
    "INSERT INTO records(tenant_id,id,kind,payload,created_at) VALUES(?,'legacy','document',?,?)",
  )
    .bind(tenant, JSON.stringify({ processing_status: 'processing' }), '2020-01-01T00:00:00Z')
    .run();
  expect((await request('/documents/legacy/process', 'POST')).status).toBe(202);
});

it('marks exhausted queue jobs as failed when storage recovers', async () => {
  await upload();
  const body = vi.mocked(env.EXTRACTION.send).mock.calls[0][0];
  const message = { body, attempts: 2, ack: vi.fn(), retry: vi.fn() };
  const batch = { messages: [message] } as unknown as MessageBatch<Job>;
  const prepare = env.DB.prepare.bind(env.DB);
  const spy = vi.spyOn(env.DB, 'prepare');
  for (const attempts of [2, 3]) {
    message.attempts = attempts;
    spy
      .mockImplementationOnce(() => {
        throw new Error('temporary failure');
      })
      .mockImplementation(prepare);
    await consume(batch, env);
  }
  expect(message.retry).toHaveBeenCalledTimes(1);
  expect(message.ack).toHaveBeenCalledOnce();
  expect((await records())[0].processing_status).toBe('error');
});

it('scopes status, page text and search to the current session', async () => {
  const doc = {
    name: 'log.txt',
    processing_status: 'ready',
    revision: 'rev1',
    facts: {},
    pages: [{ page: 2, text: 'Original passage 123 বাংলা' }],
  };
  await put(env, 'other', 'hidden', 'document', doc);
  expect((await request('/documents/hidden')).status).toBe(404);
  expect(await (await request('/documents/status')).json()).toEqual([]);
  expect(await (await request('/search?q=passage')).json()).toEqual([]);
  await put(env, tenant, 'here', 'document', doc);
  const response = await (await request('/workspace')).text();
  expect(response).not.toContain('Original passage');
  expect(JSON.parse(response).documents[0]).toMatchObject({ page_count: 1 });
  expect(JSON.parse(response).documents[0]).not.toHaveProperty('pages');
  expect(await (await request('/documents/here')).json()).toMatchObject(doc);
  expect(await (await request('/documents/status')).json()).toEqual([
    { id: 'here', revision: 'rev1', processing_status: 'ready' },
  ]);
  expect(await (await request('/search?q=missing%20PASSAGE%20বাংলা')).json()).toEqual([
    { id: 'here', score: 2 },
  ]);
});

it('returns the newest run and last 50 audit rows in stable order on tied timestamps', async () => {
  for (const kind of ['run', 'audit']) {
    for (let i = 0; i < 55; i++) {
      await env.DB.prepare(
        "INSERT INTO records(tenant_id,id,kind,payload,created_at) VALUES(?,?,?,'{}','2026-12-26')",
      )
        .bind(tenant, kind + String(i).padStart(2, '0'), kind)
        .run();
    }
    await put(env, 'other', 'excluded-' + kind, kind, {});
  }
  const data = (await (await request('/workspace')).json()) as {
    run: { id: string };
    audit: { id: string }[];
  };
  expect(data.run.id).toBe('run54');
  expect(data.audit).toHaveLength(50);
  expect(data.audit[0].id).toBe('audit05');
  expect(data.audit.at(-1)?.id).toBe('audit54');
});

it('allocates an id and version even when the client omits both', async () => {
  const result = await request('/requirements', 'POST', {
    ...demoRules[0],
    id: undefined,
    version: undefined,
  });
  expect(result.status).toBe(200);
  const { id } = (await result.json()) as { id: string };
  expect(await get(env, tenant, id, 'requirement')).toMatchObject({ id, version: 1 });
});

it('keeps the health endpoint public and requires sessions on all document reads', async () => {
  expect((await api.request(origin + '/api/health', {}, env)).status).toBe(200);
  for (const path of ['/documents/status', '/documents/fixture', '/search', '/workspace']) {
    expect((await api.request(origin + '/api' + path, {}, env)).status).toBe(401);
  }
});
