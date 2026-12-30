import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { database } from './d1';
import { api } from '../server/api';
import { demoBuyers, demoRules, demoFiles } from '../server/demo';
import { extract } from '../server/extraction';
import { evaluate } from '../server/comparison';
import { hash, list, put, type Env } from '../server/store';
import type { Buyer, Evidence, Requirement, Workspace } from '../lib/types';

it('measures workspace bytes with a fixed comparison and growing history', async () => {
  let bytes = 0;
  const DB = database((sql, rows) => {
    if (sql.includes('FROM records')) bytes += Buffer.byteLength(JSON.stringify(rows));
  });
  const env = { DB } as Env;
  const tenant = 'demo-size';
  const date = '2026-12-26';
  await DB.prepare("INSERT INTO tenants(id,name,demo) VALUES(?,'Synthetic',1)").bind(tenant).run();
  await DB.prepare("INSERT INTO sessions VALUES(?,?,'administrator','Test',?)")
    .bind(await hash('size'), tenant, Math.floor(Date.now() / 1000) + 600)
    .run();
  const buyers = demoBuyers.map((b) => ({ ...b, id: b.key })) as Buyer[];
  for (const buyer of buyers) await put(env, tenant, buyer.id, 'buyer', buyer);
  for (const rule of demoRules) await put(env, tenant, rule.id, 'requirement', rule);
  const docs: Evidence[] = [];
  for (const name of demoFiles) {
    const file = new Uint8Array(readFileSync(resolve(import.meta.dirname, '../public/demo/evidence', name)));
    const doc = {
      id: name,
      name,
      created_at: date,
      synthetic: true,
      size: file.length,
      version: 1,
      ...(await extract(file, name)),
    };
    await put(env, tenant, name, 'document', doc);
    docs.push(doc);
  }
  const run = evaluate(demoRules as Requirement[], docs, date, buyers);
  const measure = async (label: string) => {
    // Replay the workspace reads from 63acbf8 against the same rows as the current handler.
    bytes = 0;
    const previous = {
      name: 'Synthetic',
      demo: true,
      role: 'administrator',
      user: 'Test',
      buyers: await list(env, tenant, 'buyer'),
      requirements: await list(env, tenant, 'requirement'),
      documents: await list(env, tenant, 'document'),
      run: (await list(env, tenant, 'run')).at(-1) ?? null,
      audit: (await list(env, tenant, 'audit')).slice(-50),
    };
    const before = { sql: bytes, http: Buffer.byteLength(JSON.stringify(previous)) };
    bytes = 0;
    const res = await api.request(
      'http://local/api/workspace',
      { headers: { cookie: 'fp_session=size' } },
      env,
    );
    expect(res.status).toBe(200);
    const body = await res.text();
    const after = { sql: bytes, http: Buffer.byteLength(body) };
    console.log(label, 'bytes', { before, after });
    const result = JSON.parse(body) as Workspace;
    expect(result.run).toEqual(previous.run);
    expect(after.sql).toBeLessThan(before.sql);
    expect(after.http).toBeLessThan(before.http);
    expect(result.run?.findings).toHaveLength(17);
    return { bytes, id: result.run?.id, size: after.http };
  };
  await put(env, tenant, 'run-001', 'run', run);
  const one = await measure('8 documents / 1 run');
  for (let i = 2; i <= 100; i++) await put(env, tenant, 'run-' + String(i).padStart(3, '0'), 'run', run);
  const many = await measure('8 documents / 100 runs');
  expect(many.id).toBe('run-100');
  expect(many.size).toBe(one.size);
  expect(many.bytes).toBe(one.bytes);
  for (let i = 0; i < 100; i++) {
    const name = demoFiles[i] ?? 'file-' + i;
    await put(env, tenant, name, 'document', {
      name,
      version: 1,
      synthetic: true,
      size: 40000,
      processing_status: 'ready',
      facts: {},
      citations: {},
      conflicts: [],
      pages: [{ page: 1, text: 'x'.repeat(40000) }],
    });
  }
  const large = await measure('100 synthetic 40k documents / 100 runs');
  expect(large.size).toBeLessThan(100000);
});
