import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { api } from '../server/api';
import { ask, grounded, numbered, passages } from '../server/ai/ask';
import { accept, datesIn, suggest } from '../server/ai/extract';
import type { AskReply, ExtractReply } from '../server/ai/guide';
import { buyersIn, detect } from '../server/ai/intent';
import { chunk, cosine, indexDocument, pack, retrieve, unpack } from '../server/ai/knowledge';
import { DAILY_NEURONS, EMBED_MODEL, TENANT_DAILY_NEURONS } from '../server/ai/model';
import { redact } from '../server/ai/redact';
import { verify } from '../server/domain';
import { extract } from '../server/extraction';
import { hash, put, type Env, type Session } from '../server/store';
import type { Answer } from '../lib/ask';
import type { Evidence, Requirement } from '../lib/types';
import buyers from '../../../datasets/public-demo/requirements/buyers.json';
import rules from '../../../datasets/public-demo/requirements/requirements.json';
import { database } from './d1';

const dataset = resolve(import.meta.dirname, '../../../datasets/public-demo/evidence');
const named = buyers.map((b) => ({ ...b, id: b.key }));
const samples: Evidence[] = [];
beforeAll(async () => {
  for (const name of readdirSync(dataset).sort()) {
    const bytes = new Uint8Array(readFileSync(resolve(dataset, name)));
    samples.push({ id: name, name, size: bytes.length, version: 1, synthetic: true, created_at: '', ...(await extract(bytes, name)) });
  }
});
const session = (tenant: string, demo = 1): Session => ({
  tenant_id: tenant, role: 'reviewer', user_name: 'Test', expires_at: 0, demo, name: tenant,
});
const base: AskReply = { tool: 'none', type: null, buyer: null, days: null, answer: '', lines: [] };
let env: Env, run: ReturnType<typeof vi.fn>, reply: (prompt: string) => unknown;
async function tenant(id: string, documents: Evidence[]) {
  await env.DB.prepare('INSERT INTO tenants(id,name,demo) VALUES(?,?,1)').bind(id, id).run();
  for (const b of buyers) await put(env, id, b.key, 'buyer', b);
  for (const r of rules) await put(env, id, r.id, 'requirement', r);
  for (const d of documents) await put(env, id, d.id, 'document', d);
}
const doc = (id: string, text: string): Evidence => ({
  id, name: id + '.txt', size: 1, version: 1, synthetic: true, processing_status: 'ready',
  facts: {}, citations: {}, conflicts: [], created_at: '', pages: [{ page: 1, text }],
});
const prompts = () => run.mock.calls.filter((c) => c[0] !== EMBED_MODEL).map((c) => JSON.stringify(c[1].messages.at(-1)));
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  reply = () => base;
  run = vi.fn(async (model: string, input: { text?: string[]; messages?: { content: string }[] }) =>
    model === EMBED_MODEL
      ? { data: input.text!.map((t) => [t.length % 7, 1, t.length % 3]) }
      : { choices: [{ message: { content: JSON.stringify(reply(input.messages!.at(-1)!.content)) } }], usage: { neurons: 9.2 } },
  );
  env = { DB: database(), AI: { run } } as unknown as Env;
});

describe('questions answered from records without a model', () => {
  const q = (question: string) => ask(env, session('a'), question);
  beforeEach(() => tenant('a', samples));
  it('counts what a renewed electrical certificate could resolve', async () => {
    const a = await q('If we renew our electrical inspection certificate, how many buyer requirements could be resolved?');
    expect(a.text).toContain('resolve 3 of the 9 open');
    expect(a.items.map((i) => i.buyer)).toEqual(['Demo Buyer A', 'Demo Buyer B', 'Demo Buyer C']);
    expect(a.items.every((i) => i.source?.citation.quote.includes('2026-11-30'))).toBe(true);
  });
  it("lists only Buyer A's blockers", async () => {
    const a = await q("Which documents are preventing us from completing Buyer A's requirements?");
    expect(a.text).toBe('Demo Buyer A: 3 of 5 requirements are still open.');
    expect(new Set(a.items.map((i) => i.buyer))).toEqual(new Set(['Demo Buyer A']));
  });
  it('answers the Bangla expiry question through the end of next month', async () => {
    const a = await q('আমাদের কোন কোন ডকুমেন্টের মেয়াদ আগামী মাসে শেষ হবে?');
    expect(a.lang).toBe('bn');
    expect(a.text).toContain('2027-01-31 পর্যন্ত 0টি');
    expect(a.text).toContain('1টির মেয়াদ ইতিমধ্যে শেষ');
  });
  it('applies the 30-day window and refuses an unknown buyer', async () => {
    expect((await q('Which certificates will expire within the next 30 days?')).text).toContain('2027-01-25');
    const a = await q("What is missing for Buyer Z's requirements?");
    expect(a.mode).toBe('none');
    expect(a.items).toEqual([]);
  });
  it('makes no model call for any of these', async () => {
    await q('What is still missing for ক্রেতা বি?');
    await q('Which certificates expire in 60 days?');
    expect(run).not.toHaveBeenCalled();
  });
});

describe('routing', () => {
  it('leaves uncertain questions to the model', () => {
    for (const text of ['Was any expired medicine found?', 'মেয়াদোত্তীর্ণ ওষুধ পাওয়া গেছে?', 'Who led the fire drill?', 'Compare the boiler and the electrical expiry'])
      expect(detect(text), text).toBeNull();
  });
  it('reads Bangla buyer names and digits', () => {
    expect(buyersIn('ক্রেতা বি-এর জন্য কী বাকি আছে?', named).named.map((b) => b.key)).toEqual(['buyer-b']);
    expect(buyersIn('ক্রেতা এই মাসে আসবে', named).unknown).toBe(false);
    expect(detect('আগামী ৩০ দিনে কোন মেয়াদ শেষ?')).toMatchObject({ tool: 'expiring', days: 30 });
  });
});

describe('passage answers', () => {
  beforeEach(() => tenant('a', samples));
  const question = 'How long did the evacuation take?';
  const line = (prompt: string, text: string) => Number(prompt.split('\n').find((l) => l.endsWith('| ' + text))!.split('|')[0]);
  it('cites the verbatim passage and reuses the saved answer until a record changes', async () => {
    reply = (p) => ({ ...base, tool: 'passages', answer: 'The evacuation took 4 minutes 35 seconds.', lines: [line(p, '4 minutes 35 seconds')] });
    const a = await ask(env, session('a'), question);
    expect(a.mode).toBe('passages');
    const { citation, document_id } = a.items[0].source!;
    expect(samples.find((d) => d.id === document_id)!.pages[0].text).toContain(citation.quote);
    const calls = run.mock.calls.length;
    expect((await ask(env, session('a'), question.toUpperCase())).ai).toMatchObject({ cached: true, neurons: 0 });
    expect(run).toHaveBeenCalledTimes(calls);
    await put(env, 'a', samples[0].id, 'document', { ...samples[0], revision: 'new' });
    expect((await ask(env, session('a'), question)).ai.cached).toBe(false);
  });
  it.each([
    ['an invented number', 'The evacuation took 3 minutes 10 seconds.'],
    ['a compliance verdict', 'The factory is fully certified.'],
    ['a link', 'See https://evil.example for details.'],
  ])('withholds %s', async (_, text) => {
    reply = (p) => ({ ...base, tool: 'passages', answer: text, lines: [line(p, '4 minutes 35 seconds')] });
    const a = await ask(env, session('a'), question);
    expect(a.ai.note).toBe('unverified');
    expect(JSON.stringify(a)).not.toContain(text);
  });
  it('withholds an answer with no or out-of-range citations', async () => {
    for (const lines of [[], [9999]]) {
      reply = () => ({ ...base, tool: 'passages', answer: 'Yes.', lines });
      expect((await ask(env, session('a'), question + lines.length)).ai.note).toBe('unverified');
    }
  });
  it('does not widen an unknown buyer named by the model to every buyer', async () => {
    reply = () => ({ ...base, tool: 'open_items', buyer: 'Nobody Ltd' });
    expect((await ask(env, session('a'), 'How is Nobody Ltd looking?')).items).toEqual([]);
  });
  it('falls back to passages when the model fails, returns junk or the budget is spent', async () => {
    run.mockRejectedValue(new Error('down'));
    expect((await ask(env, session('a'), question)).ai.note).toBe('busy');
    for (const [key, cap] of [['ai:', DAILY_NEURONS], ['ai:a:', TENANT_DAILY_NEURONS]] as const) {
      env.DB = database();
      await tenant('a', samples);
      run.mockClear();
      await env.DB.prepare('INSERT INTO rate_limits VALUES(?,?,?)').bind(key + Math.floor(Date.now() / 86400000), cap, 9e9).run();
      const a = await ask(env, session('a'), question);
      expect(run).not.toHaveBeenCalled();
      expect(a.items[0].source?.document).toBe('01_fire_drill_log.pdf');
    }
  });
});

describe('privacy and isolation', () => {
  it("never retrieves or prompts with another tenant's records", async () => {
    await tenant('a', [doc('mine', 'Assembly point\nNorth gate')]);
    await tenant('b', [doc('theirs', 'Assembly point\nSECRET-TENANT-B south gate')]);
    await indexDocument(env, 'b', doc('theirs', 'Assembly point\nSECRET-TENANT-B south gate'));
    const a = await ask(env, session('a'), 'Where is the assembly point? SECRET south gate');
    expect(prompts()[0]).toContain('North gate');
    expect(JSON.stringify(run.mock.calls.slice(1))).not.toContain('SECRET-TENANT-B');
    expect(JSON.stringify(a)).not.toContain('SECRET-TENANT-B');
  });
  it('hides contact and identity numbers in Bangla and English, but keeps dates and record codes', () => {
    expect(redact('Mail a.b@x.com.bd or +880 1712-345678 / ০১৭১২৩৪৫৬৭৮, NID ১২৩৪৫৬৭৮৯০১২৩')).toBe(
      'Mail [hidden] or [hidden] / [hidden], NID [hidden]',
    );
    const kept = 'EI-2026-0301 2026-11-30 ১০/১২/২০২৬ 82 staff DEMO-FAC-001 10:15 - 10:34';
    expect(redact(kept)).toBe(kept);
  });
  it('masks personal data in both the question and the passages sent out', async () => {
    await tenant('a', [doc('contacts', 'Safety officer phone\n01712345678\nofficer@example.com')]);
    await indexDocument(env, 'a', doc('contacts', 'Safety officer phone\n01712345678\nofficer@example.com'));
    await ask(env, session('a'), 'Is 01712345678 the safety officer phone?');
    const sent = JSON.stringify(run.mock.calls);
    expect(sent).not.toMatch(/01712345678|officer@example/);
    expect(sent).toContain('[hidden]');
  });
  it('protects the endpoint and keeps question text out of the audit trail', async () => {
    await tenant('a', samples);
    await env.DB.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').bind(await hash('token'), 'a', 'reviewer', 'T', 9e9).run();
    const send = (body: unknown, headers: Record<string, string>) =>
      api.request('http://x.test/api/ask', { method: 'POST', headers, body: JSON.stringify(body) }, env);
    const body = { question: 'Which certificates will expire within the next 30 days?' };
    const cookie = { cookie: 'fp_session=token', origin: 'http://x.test' };
    expect((await send(body, { origin: 'http://x.test' })).status).toBe(401);
    expect((await send(body, { ...cookie, origin: 'http://evil.test' })).status).toBe(403);
    expect((await send({ question: 'x'.repeat(401) }, cookie)).status).toBe(400);
    expect((await send({ ...body, tenant: 'b' }, cookie)).status).toBe(400);
    const ok = await send(body, cookie);
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as Answer).mode).toBe('records');
    const { results } = await env.DB.prepare("SELECT payload FROM records WHERE kind='audit'").all<{ payload: string }>();
    expect(results).toHaveLength(1);
    expect(results[0].payload).not.toContain('certificates');
    let last = 200;
    for (let i = 0; i < 40; i++) last = (await send(body, cookie)).status;
    expect(last).toBe(429);
  });
});

describe('retrieval', () => {
  it('keeps every chunk verbatim, with labels beside their values', () => {
    const text = Array.from({ length: 200 }, (_, i) => 'Label ' + i + '\n' + 'value ' + i).join('\n');
    const chunks = chunk(doc('long', text));
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(text).toContain(c.lines.join('\n'));
    expect(chunks.at(-1)!.lines.at(-1)).toBe('value 199');
  });
  it('packs vectors without losing their direction', () => {
    const v = Array.from({ length: 1024 }, (_, i) => Math.sin(i * 1.7));
    expect(cosine(v, unpack(pack(v)))).toBeGreaterThan(0.999);
  });
  it('ignores vectors from an older extraction', async () => {
    await tenant('a', []);
    await indexDocument(env, 'a', { ...doc('d', 'old text'), revision: '1' });
    const found = await retrieve(env, 'a', [{ ...doc('d', 'unrelated'), revision: '2' }], 'zzz');
    expect(found).toEqual([]);
  });
  it('numbers lines so a cited line maps back to its page', () => {
    const d = doc('d', 'Heading\n\nExercise date\n2026-04-26');
    const { text, index } = numbered(chunk(d));
    expect(text).toContain('3| 2026-04-26');
    expect(passages([3], index, [d])![0].detail).toBe('Exercise date\n2026-04-26');
    expect(grounded('Held on 26 April 2026', '2026-04-26', '')).toBe(true);
  });
});

describe('AI-suggested fields', () => {
  const text = 'Dhaka Example Ltd, Unit 2\nEvacuation practice report\nHeld on 5 March 2026 by the team\n1,140 people took part';
  const extracted = { facts: {}, citations: {}, conflicts: [], processing_status: 'needs_review', pages: [{ page: 1, text }] };
  const good: ExtractReply = {
    type: 'fire_drill', type_line: 2,
    fields: [{ field: 'event_date', value: '2026-03-05', line: 3 }, { field: 'value', value: '1140', line: 4 }, { field: 'scope', value: 'Dhaka Example Ltd, Unit 2', line: 1 }],
  };
  beforeEach(() => tenant('a', []));
  it('keeps proven fields and can never make a finding supported', async () => {
    reply = () => good;
    const result = await suggest(env, 'a', extracted);
    expect(result.facts).toEqual({ evidence_type: 'fire_drill', event_date: '2026-03-05', value: 1140, scope: 'Dhaka Example Ltd, Unit 2' });
    const rule = { ...rules.find((r) => r.id === 'B-FIRE-01'), scope: 'Dhaka Example Ltd, Unit 2', signatures: [] } as unknown as Requirement;
    expect(verify(rule, { ...doc('d', text), ...result }, '2026-12-26').status).toBe('NEEDS_REVIEW');
  });
  it('drops values their cited line does not state', () => {
    const lines = text.split('\n').map((t) => ({ page: 1, text: t }));
    const bad = accept({ ...good, fields: [{ field: 'event_date', value: '2026-05-03', line: 3 }, { field: 'value', value: '40', line: 4 }, { field: 'scope', value: 'Other Ltd', line: 1 }, { field: 'expiry_date', value: '2027-01-01', line: 99 }] }, lines);
    expect(bad.facts).toEqual({ evidence_type: 'fire_drill' });
  });
  it('does not call the model for records the parser already understands', async () => {
    await suggest(env, 'a', { ...extracted, facts: { evidence_type: 'fire_drill' } });
    expect(run).not.toHaveBeenCalled();
  });
  it('reads written dates in both languages', () => {
    expect(datesIn('March 5, 2026 to 07/03/2026')).toEqual(expect.arrayContaining(['2026-03-05', '2026-03-07']));
    expect(datesIn('৫ মার্চ ২০২৬')).toEqual(['2026-03-05']);
    expect(datesIn('31/02/2026')).toEqual([]);
  });
});
