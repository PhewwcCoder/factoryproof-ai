import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { api } from '../server/api';
import { ask } from '../server/ai/ask';
import { crossCheck, digest, ruleConflicts } from '../server/ai/conflicts';
import { askGuide, conflictGuide, extractGuide, requestGuide } from '../server/ai/guide';
import { DAILY_MICROS, EMBED_MODEL, OPENAI_MODEL, strict, TENANT_DAILY_MICROS, TEXT_MODEL } from '../server/ai/model';
import { acceptRequest, readRequest } from '../server/ai/request';
import { extract } from '../server/extraction';
import { hash, put, type Env, type Session } from '../server/store';
import type { Evidence } from '../lib/types';
import buyers from '../../../datasets/public-demo/requirements/buyers.json';
import rules from '../../../datasets/public-demo/requirements/requirements.json';
import { database } from './d1';

const root = resolve(import.meta.dirname, '../../../datasets/public-demo');
const load = async (folder: string) =>
  Promise.all(
    readdirSync(resolve(root, folder)).sort().map(async (name): Promise<Evidence> => {
      const bytes = new Uint8Array(readFileSync(resolve(root, folder, name)));
      return { id: name, name, size: bytes.length, version: 1, synthetic: true, created_at: '', ...(await extract(bytes, name)) };
    }),
  );
const samples = await load('evidence'),
  [attendance] = await load('optional');
const session = (tenant: string): Session => ({
  tenant_id: tenant, role: 'reviewer', user_name: 'Test', expires_at: 0, demo: 1, name: 'Demo Threadworks Ltd.',
});
const doc = (id: string, text: string): Evidence => ({
  id, name: id + '.txt', size: 1, version: 1, synthetic: true, processing_status: 'ready',
  facts: {}, citations: {}, conflicts: [], created_at: '', pages: [{ page: 1, text }],
});
let env: Env, run: ReturnType<typeof vi.fn>, reply: (prompt: string) => unknown;
async function tenant(id: string, documents: Evidence[]) {
  await env.DB.prepare('INSERT INTO tenants(id,name,demo) VALUES(?,?,1)').bind(id, id).run();
  for (const b of buyers) await put(env, id, b.key, 'buyer', b);
  for (const r of rules) await put(env, id, r.id, 'requirement', r);
  for (const d of documents) await put(env, id, d.id, 'document', d);
}
const textCalls = () => run.mock.calls.filter((c) => c[0] === TEXT_MODEL);
const lastPrompt = () => textCalls().at(-1)![1].messages.at(-1).content as string;
/** The line number the model would see for a piece of text. */
const lineOf = (prompt: string, text: string) => Number(prompt.split('\n').find((l) => l.includes('| ') && l.includes(text))?.split('|')[0]);
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  reply = () => ({ contradictions: [] });
  run = vi.fn(async (model: string, input: { text?: string[]; messages?: { content: string }[] }) =>
    model === EMBED_MODEL
      ? { data: input.text!.map(() => [1, 1, 1]) }
      : { choices: [{ message: { content: JSON.stringify(reply(input.messages!.at(-1)!.content)) } }], usage: { neurons: 9 } },
  );
  env = { DB: database(), AI: { run } } as unknown as Env;
});
afterEach(() => vi.unstubAllGlobals());

describe('contradictions', () => {
  it('finds none in the eight demo records, and the drill headcount once attendance is added', async () => {
    expect(ruleConflicts(samples, 'en')).toEqual([]);
    const found = ruleConflicts([...samples, attendance], 'en');
    expect(found).toHaveLength(1);
    expect(found[0].reason).toBe('82 people are recorded as taking part on 2026-04-26, but the attendance register shows 61 workers present that day.');
    expect(found[0].a.citation.quote).toBe('Participants\n82 staff members');
    expect(found[0].b.citation.quote).toBe('Workers present\n61 workers');
    expect(ruleConflicts([...samples, attendance], 'bn')[0].reason).toContain('উপস্থিত 61 জন');
  });
  it('ignores another unit, another date and a smaller headcount', () => {
    const change = (facts: Evidence['facts']) => ruleConflicts([...samples, { ...attendance, facts: { ...attendance.facts, ...facts } }], 'en');
    expect(change({ scope: 'Unit B' })).toEqual([]);
    expect(change({ event_date: '2026-04-27' })).toEqual([]);
    expect(change({ value: 90 })).toEqual([]);
  });
  it('still reports the calculated one when no model is available', async () => {
    env.AI = undefined;
    await tenant('a', [...samples, attendance]);
    const result = await crossCheck(env, 'a', 'en');
    expect(result.contradictions).toHaveLength(1);
    expect(result.ai).toMatchObject({ used: false, note: 'busy' });
  });
  const boiler = [
    doc('certificate', 'Boiler B-117, Unit 3\nValid until: 30/06/2026\nCall 01712345678'),
    doc('plan', 'Corrective plan, Unit 3\nBoiler B-117 certificate valid until 30 June 2027'),
  ];
  const pair = (reason: string, a = '30/06/2026', b = '30 June 2027', kind = 'validity') => (prompt: string) => ({
    contradictions: [{ line_a: lineOf(prompt, a), line_b: lineOf(prompt, b), kind, reason }],
  });
  it('keeps an AI pair with verbatim passages from two records, hides the phone number, and caches', async () => {
    await tenant('a', boiler);
    reply = pair('The boiler certificate ends on 30/06/2026, but the plan says 30 June 2027.');
    const result = await crossCheck(env, 'a', 'en');
    expect(result.contradictions).toMatchObject([{ found_by: 'ai', a: { document: 'certificate.txt' }, b: { document: 'plan.txt' } }]);
    for (const s of [result.contradictions[0].a, result.contradictions[0].b])
      expect(boiler.find((d) => d.id === s.document_id)!.pages[0].text).toContain(s.citation.quote);
    expect(lastPrompt()).not.toContain('01712345678');
    expect((await crossCheck(env, 'a', 'en')).ai.cached).toBe(true);
    expect(textCalls()).toHaveLength(1);
  });
  it('drops invented lines, invented numbers, one-file pairs, equal values and verdicts', async () => {
    await tenant('a', boiler);
    const cases = [
      () => ({ contradictions: [{ line_a: 1, line_b: 99, kind: 'date', reason: 'x differs' }] }),
      pair('The certificate ended 45 days early.'),
      pair('Two dates differ.', '30/06/2026', 'Boiler B-117, Unit 3'),
      pair('The dates differ, so the factory is certified.'),
    ];
    for (const bad of cases) {
      await env.DB.prepare('DELETE FROM ai_answers').run();
      reply = bad;
      const result = await crossCheck(env, 'a', 'en');
      expect(result.contradictions, String(bad)).toEqual([]);
    }
  });
  it('treats one date in two formats as the same value', async () => {
    await tenant('a', [doc('en', 'Inspected on 5 March 2026'), doc('bn', 'পরিদর্শন: ০৫/০৩/২০২৬')]);
    reply = pair('The inspection dates differ.', '5 March', '০৫/০৩', 'date');
    expect(await crossCheck(env, 'a', 'en')).toMatchObject({ contradictions: [], ai: { note: 'unverified' } });
  });
  it('does not repeat a calculated contradiction and never reads another workspace', async () => {
    await tenant('a', [...samples, attendance]);
    await tenant('b', [doc('secret', 'Other factory payroll 987654'), doc('two', 'Second')]);
    reply = pair('82 staff joined, 61 were present.', '82 staff members', '61 workers', 'count');
    const result = await crossCheck(env, 'a', 'en', ['secret', ...samples.map((s) => s.id), attendance.id]);
    expect(result.contradictions.map((c) => c.found_by)).toEqual(['rule']);
    expect(lastPrompt()).not.toContain('987654');
  });
  it('says which records were cut or left out', () => {
    const long = Array.from({ length: 40 }, (_, i) => doc('d' + i, 'line of text\n'.repeat(400)));
    const { chunks, partial, skipped, read } = digest(long);
    expect(read + skipped.length).toBe(40);
    expect(skipped.length).toBeGreaterThan(0);
    expect(partial).toHaveLength(read);
    expect(chunks.flatMap((c) => c.lines).join('\n').length).toBeLessThanOrEqual(24000);
  });
});

describe('buyer requests', () => {
  const message = 'This is Demo Buyer A. Please send your fire drill record, safety training record and electrical inspection certificate by 5 January 2027.\nWe also need a fabric test report.\nNo need for committee minutes.\nMail me at buyer@example.invalid';
  const records = [
    { type: 'fire_drill', name: 'fire drill record', line: 1 },
    { type: 'safety_training', name: 'safety training record', line: 1 },
    { type: 'electrical_inspection', name: 'electrical inspection certificate', line: 1 },
    { type: null, name: 'fabric test report', line: 2 },
  ];
  beforeEach(async () => {
    await tenant('a', samples);
    reply = () => ({ records, deadline: { date: '2027-01-05', line: 1 } });
  });
  it('takes statuses from the buyer rules and lists only supported records as ready', async () => {
    const r = (await readRequest(env, session('a'), message))!;
    expect(r.buyer?.key).toBe('buyer-a');
    expect(r.items.map((i) => [i.type, i.status])).toEqual([
      ['fire_drill', 'INSUFFICIENT'], ['safety_training', 'SUPPORTED'], ['electrical_inspection', 'INSUFFICIENT'], [null, undefined],
    ]);
    expect(r.deadline).toMatchObject({ date: '2027-01-05', stated: true, days_left: 10 });
    expect(r.mentioned).toEqual(['Safety committee minutes']);
    const [ready, open] = r.reply.split('We are still collecting');
    expect(ready).toContain('Safety training record');
    expect(ready).not.toContain('Fire drill record');
    expect(open).toContain('Fire drill record');
    expect(r.reply).not.toMatch(/compliant|certified|approved/i);
    expect(lastPrompt()).not.toContain('buyer@example.invalid');
  });
  it('gives the same record a different status for another buyer', async () => {
    const r = (await readRequest(env, session('a'), message, 'buyer-b'))!;
    expect(r.items[0]).toMatchObject({ type: 'fire_drill', status: 'SUPPORTED' });
    expect(await readRequest(env, session('a'), message, 'buyer-z')).toBeNull();
  });
  it('does not guess a buyer, and marks a missing record', async () => {
    reply = () => ({ records: [{ type: 'wage_register', name: 'wage sheet', line: 1 }], deadline: null });
    const r = (await readRequest(env, session('a'), 'Please send the wage sheet.'))!;
    expect(r.buyer).toBeNull();
    expect(r.items[0].status).toBe('MISSING');
  });
  it('reads by keyword when no model is available, and answers Bangla in Bangla', async () => {
    env.AI = undefined;
    const r = (await readRequest(env, session('a'), 'ক্রেতা বি: অগ্নি মহড়া ও মজুরি রেজিস্টার ০৫/০১/২০২৭ এর মধ্যে পাঠান।'))!;
    expect(r.ai.note).toBe('busy');
    expect(r.buyer?.key).toBe('buyer-b');
    expect(r.items.map((i) => i.type).sort()).toEqual(['fire_drill', 'wage_register']);
    expect(r.deadline?.date).toBe('2027-01-05');
    expect(r.reply).toContain('অগ্নি মহড়ার রেকর্ড');
  });
  it('keeps an untracked request apart from a tracked one on the same line', () => {
    const line = 'We need your shrinkage test and the PPE issue list.';
    const types = (...names: string[]) =>
      acceptRequest({ records: names.map((name) => ({ type: null, name, line: 1 })), deadline: null }, [line], '2026-12-26').asks.map((a) => a.type);
    expect(types('shrinkage test', 'PPE issue list')).toEqual([null, 'ppe_distribution']);
    expect(types('fabric report', 'PPE issue list')).toEqual([null, 'ppe_distribution']);
  });
  it('checks dates against the message', () => {
    const at = (date: string, line: number, text: string) => acceptRequest({ records: [], deadline: { date, line } }, [text], '2026-12-26').deadline;
    expect(at('2027-01-05', 1, 'by 5 January 2027')).toMatchObject({ stated: true });
    expect(at('2026-12-30', 1, 'by next Wednesday')).toMatchObject({ stated: false });
    expect(at('2030-01-01', 1, 'by next Wednesday')).toBeNull();
    expect(at('2027-01-06', 1, 'by 5 January 2027')).toBeNull();
    expect(at('2027-01-05', 7, 'by 5 January 2027')).toBeNull();
  });
});

describe('OpenAI first, Workers AI as backup', () => {
  const question = 'How long did the evacuation take in the fire drill?';
  let request: ReturnType<typeof vi.fn>;
  const respond = (value: unknown, extra: object = {}) =>
    Response.json({
      status: 'completed',
      output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] }],
      usage: { input_tokens: 1500, output_tokens: 200, input_tokens_details: { cached_tokens: 1000 } },
      ...extra,
    });
  const good = (init: { body: string }) => {
    const prompt = JSON.parse(init.body).input.at(-1).content as string;
    const line = lineOf(prompt, '4 minutes 35 seconds');
    return { tool: 'passages', type: null, buyer: null, days: null, answer: 'It took 4 minutes 35 seconds.', lines: [line] };
  };
  beforeEach(async () => {
    env.OPENAI_API_KEY = 'test-key';
    await tenant('a', samples);
    reply = (prompt) => ({ tool: 'passages', type: null, buyer: null, days: null, answer: 'It took 4 minutes 35 seconds.', lines: [lineOf(prompt, '4 minutes 35')] });
    request = vi.fn(async (_url: string, init: { body: string }) => respond(good(init)));
    vi.stubGlobal('fetch', request);
  });
  const spent = async (key: string) => (await env.DB.prepare('SELECT count FROM rate_limits WHERE key=?').bind(key).first<{ count: number }>())?.count;
  const day = () => Math.floor(Date.now() / 86400000);
  it('uses the public model label for both fresh and cached answers', async () => {
    await env.DB.prepare('INSERT INTO sessions(token_hash,tenant_id,role,user_name,expires_at) VALUES(?,?,?,?,9999999999)')
      .bind(await hash('t'), 'a', 'reviewer', 'Test').run();
    const origin = 'https://factory.example';
    for (const cached of [false, true]) {
      const response = await api.request(origin + '/api/ask', {
        method: 'POST',
        headers: { origin, cookie: 'fp_session=t' },
        body: JSON.stringify({ question }),
      }, env);
      expect(await response.json()).toMatchObject({ ai: { model: 'Primary model', cached } });
    }
  });
  it('sends a closed schema, stores nothing at OpenAI, and records the cost', async () => {
    const a = await ask(env, session('a'), question);
    expect(a).toMatchObject({ mode: 'passages', ai: { used: true, model: OPENAI_MODEL, neurons: 0 } });
    const [url, init] = request.mock.calls[0], body = JSON.parse(init.body);
    expect(url).toBe('https://api.openai.com/v1/responses');
    expect(body).toMatchObject({ model: 'gpt-6.2-sol', store: false, reasoning: { effort: 'low' }, text: { format: { strict: true } } });
    expect(body.temperature).toBeUndefined();
    // 500 fresh × $2 + 1000 cached × $0.10 + 200 output × $10, per million
    expect(a.ai.usd).toBeCloseTo(0.0031, 6);
    expect(await spent(`openai:${day()}`)).toBe(3100);
    expect(textCalls()).toHaveLength(0);
  });
  it.each([
    ['a rejected key', () => new Response('{}', { status: 401 })],
    ['no credit', () => new Response('{}', { status: 429 })],
    ['a network failure', () => { throw new TypeError('offline'); }],
    ['an incomplete reply', () => respond({}, { status: 'incomplete' })],
    ['a refusal', () => respond({}, { output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'no' }] }] })],
    ['a reply off the schema', () => respond({ tool: 'hack' })],
  ])('falls back after %s', async (_name, answer) => {
    request.mockImplementation(async () => answer());
    const a = await ask(env, session('a'), question);
    expect(a.text).toBe('It took 4 minutes 35 seconds.');
    expect(a.ai.model).toBe(TEXT_MODEL);
  });
  it('stops paying at the daily caps', async () => {
    for (const [key, cap] of [[`openai:${day()}`, DAILY_MICROS], [`openai:a:${day()}`, TENANT_DAILY_MICROS]] as const) {
      await env.DB.prepare('DELETE FROM rate_limits').run();
      await env.DB.prepare('DELETE FROM ai_answers').run();
      await env.DB.prepare('INSERT INTO rate_limits(key,count,expires_at) VALUES(?,?,9999999999)').bind(key, cap).run();
      request.mockClear();
      expect((await ask(env, session('a'), question)).ai.model).toBe(TEXT_MODEL);
      expect(request).not.toHaveBeenCalled();
    }
  });
  it('never logs the key or the question', async () => {
    request.mockImplementation(async () => new Response('test-key ' + question, { status: 401 }));
    await ask(env, session('a'), question);
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).toContain('401');
    expect(logged).not.toMatch(/test-key|evacuation/);
  });
  it('closes every object and requires every field in all four schemas', () => {
    const walk = (node: unknown): void => {
      if (!node || typeof node !== 'object') return;
      const n = node as { type?: string; properties?: object; required?: string[]; additionalProperties?: boolean };
      if (n.type === 'object') {
        expect(n.additionalProperties).toBe(false);
        expect([...n.required!].sort()).toEqual(Object.keys(n.properties!).sort());
      }
      Object.values(node).forEach(walk);
    };
    for (const g of [askGuide, extractGuide, conflictGuide, requestGuide]) {
      walk(strict(g.json));
      for (const e of g.examples) expect((g.schema as { safeParse(v: unknown): { success: boolean } }).safeParse(e.reply).success).toBe(true);
    }
  });
});

describe('assistant routes', () => {
  const origin = 'https://factory.example';
  const post = (path: string, body: unknown, headers: Record<string, string> = { origin, cookie: 'fp_session=t' }) =>
    api.request(origin + '/api' + path, { method: 'POST', headers, body: JSON.stringify(body) }, env);
  beforeEach(async () => {
    await tenant('a', samples);
    await env.DB.prepare('INSERT INTO sessions(token_hash,tenant_id,role,user_name,expires_at) VALUES(?,?,?,?,9999999999)')
      .bind(await hash('t'), 'a', 'reviewer', 'Test').run();
  });
  it('needs a session, the same origin and exact input', async () => {
    for (const [path, body] of [['/assist/conflicts', {}], ['/assist/request', { text: 'Please send the wage sheet.' }]] as const) {
      expect((await post(path, body, { origin })).status).toBe(401);
      expect((await post(path, body, { origin: 'https://evil.example', cookie: 'fp_session=t' })).status).toBe(403);
      expect((await post(path, { ...body, tenant: 'b' })).status).toBe(400);
    }
    expect((await post('/assist/request', { text: 'x'.repeat(6001) })).status).toBe(400);
  });
  it('limits use and keeps the message out of the audit trail', async () => {
    reply = () => ({ records: [], deadline: null });
    const statuses = [];
    for (let i = 0; i < 21; i++) statuses.push((await post('/assist/request', { text: 'Confidential order 5521, thank you.' })).status);
    expect(statuses.slice(0, 20).every((s) => s === 200)).toBe(true);
    expect(statuses[20]).toBe(429);
    const { results } = await env.DB.prepare("SELECT payload FROM records WHERE kind='audit'").all<{ payload: string }>();
    expect(JSON.stringify(results)).not.toContain('5521');
  });
});
