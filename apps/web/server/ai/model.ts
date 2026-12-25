import type { Env } from '../store';
import type { Guide } from './guide';

/** The subset of the Workers AI binding in use. Tests supply a fake. */
export type AiBinding = { run(model: string, input: Record<string, unknown>): Promise<unknown> };

export const TEXT_MODEL = '@cf/google/gemma-4-26b-a4b-it';
export const EMBED_MODEL = '@cf/baai/bge-m3';
const TIMEOUT = 15000;
const EMBED_TIMEOUT = 5000; // optional step: keyword search covers it, so it must not hold up the queue
// Cloudflare includes 10,000 neurons a day (reset 00:00 UTC). Stop early so the service never bills.
export const DAILY_NEURONS = 8000;
export const TENANT_DAILY_NEURONS = 800;
// Optional paid model, used first when OPENAI_API_KEY is set. Budgets are in millionths of a US dollar.
export const OPENAI_MODEL = 'gpt-6.2-sol';
export const DAILY_MICROS = 2_000_000;
export const TENANT_DAILY_MICROS = 1_000_000;
const PRICE = { input: 2, cached: 0.1, write: 2.5, output: 10 }; // US dollars per million tokens
const REASONING_ROOM = 2000; // hidden reasoning tokens count toward the output limit
const DAY = 86400;

const budgets = {
  ai: [DAILY_NEURONS, TENANT_DAILY_NEURONS],
  openai: [DAILY_MICROS, TENANT_DAILY_MICROS],
} as const;
type Meter = keyof typeof budgets;
const keys = (meter: Meter, tenant: string) => {
  const day = Math.floor(Date.now() / 1000 / DAY);
  return [`${meter}:${day}`, `${meter}:${tenant}:${day}`] as const;
};
async function withinBudget(env: Env, meter: Meter, tenant: string) {
  const [all, own] = keys(meter, tenant),
    [daily, share] = budgets[meter];
  const { results } = await env.DB.prepare('SELECT key,count FROM rate_limits WHERE key IN (?,?)')
    .bind(all, own)
    .all<{ key: string; count: number }>();
  const used = (key: string) => results.find((r) => r.key === key)?.count ?? 0;
  return used(all) < daily && used(own) < share;
}
async function spend(env: Env, meter: Meter, tenant: string, used: number) {
  const amount = Math.max(1, Math.ceil(used)),
    expires = Math.floor(Date.now() / 1000) + 2 * DAY;
  await env.DB.batch(
    keys(meter, tenant).map((key) =>
      env.DB.prepare(
        'INSERT INTO rate_limits(key,count,expires_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET count=count+excluded.count',
      ).bind(key, amount, expires),
    ),
  );
}
async function call(env: Env, tenant: string, model: string, input: Record<string, unknown>, limit = TIMEOUT) {
  if (!env.AI || !(await withinBudget(env, 'ai', tenant))) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      env.AI.run(model, input),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), limit);
      }),
    ]);
  } catch (error) {
    // Log the failure kind only. Prompts and record text never enter the logs.
    console.error('AI unavailable', model, error instanceof Error ? error.name : 'unknown');
    return null;
  } finally {
    clearTimeout(timer);
  }
}

type TextResult = {
  response?: unknown;
  choices?: { message?: { content?: string | null } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; neurons?: number };
};
function parse<T>(guide: Guide<T>, raw: unknown) {
  try {
    const parsed = guide.schema.safeParse(
      typeof raw === 'string' ? JSON.parse(raw.replace(/^\s*```(?:json)?|```\s*$/g, '')) : raw,
    );
    if (parsed.success) return parsed.data;
  } catch {
    /* handled below: malformed JSON is treated like an unavailable model */
  }
  console.error('AI reply rejected', guide.name);
  return null;
}
/** OpenAI strict mode needs every object closed. The guides already list every field as required. */
export function strict(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(strict);
  if (!schema || typeof schema !== 'object') return schema;
  const copy = Object.fromEntries(Object.entries(schema).map(([k, v]) => [k, strict(v)]));
  return copy.type === 'object' ? { ...copy, additionalProperties: false } : copy;
}
type OpenAiResult = {
  status?: string;
  output?: { type: string; content?: { type: string; text?: string }[] }[];
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    input_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number };
  };
};
async function openai<T>(env: Env, tenant: string, guide: Guide<T>, user: string) {
  if (!env.OPENAI_API_KEY || !(await withinBudget(env, 'openai', tenant))) return null;
  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + env.OPENAI_API_KEY, 'content-type': 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT),
      body: JSON.stringify({
        model: OPENAI_MODEL,
        instructions: guide.system,
        input: [
          ...guide.examples.flatMap((e) => [
            { role: 'user', content: e.user },
            { role: 'assistant', content: JSON.stringify(e.reply) },
          ]),
          { role: 'user', content: user },
        ],
        reasoning: { effort: 'low' },
        text: { format: { type: 'json_schema', name: guide.name, schema: strict(guide.json), strict: true } },
        max_output_tokens: guide.maxTokens + REASONING_ROOM,
        store: false,
      }),
    });
    if (!response.ok) {
      // The status is enough to act on: 401 key, 429 credit or rate. The body can echo the request.
      console.error('AI unavailable', OPENAI_MODEL, response.status);
      return null;
    }
    const result = (await response.json()) as OpenAiResult,
      usage = result.usage ?? {};
    const cached = usage.input_tokens_details?.cached_tokens ?? 0,
      write = usage.input_tokens_details?.cache_write_tokens ?? 0,
      fresh = Math.max(0, (usage.input_tokens ?? 4000) - cached - write);
    const micros =
      fresh * PRICE.input +
      cached * PRICE.cached +
      write * PRICE.write +
      (usage.output_tokens ?? 1000) * PRICE.output;
    await spend(env, 'openai', tenant, micros);
    const text = result.output
      ?.flatMap((o) => (o.type === 'message' ? (o.content ?? []) : []))
      .find((c) => c.type === 'output_text')?.text;
    if (result.status !== 'completed' || !text) {
      console.error('AI reply rejected', guide.name, result.status ?? 'unknown');
      return null;
    }
    const value = parse(guide, text);
    return value && { value, neurons: 0, usd: micros / 1e6, model: OPENAI_MODEL };
  } catch (error) {
    console.error('AI unavailable', OPENAI_MODEL, error instanceof Error ? error.name : 'unknown');
    return null;
  }
}
/** The model that answers first, so saved answers are not reused after a switch. */
export const activeModel = (env: Env) => (env.OPENAI_API_KEY ? OPENAI_MODEL : TEXT_MODEL);
export type Guided<T> = { value: T; neurons: number; usd: number; model: string };
/** Run one guided request. Returns null when every model is off, over budget, slow or off-schema. */
export async function guided<T>(
  env: Env,
  tenant: string,
  guide: Guide<T>,
  user: string,
): Promise<Guided<T> | null> {
  return (await openai(env, tenant, guide, user)) ?? (await workersAi(env, tenant, guide, user));
}
async function workersAi<T>(env: Env, tenant: string, guide: Guide<T>, user: string) {
  const result = (await call(env, tenant, TEXT_MODEL, {
    messages: [
      { role: 'system', content: guide.system },
      ...guide.examples.flatMap((e) => [
        { role: 'user', content: e.user },
        { role: 'assistant', content: JSON.stringify(e.reply) },
      ]),
      { role: 'user', content: user },
    ],
    temperature: 0,
    max_tokens: guide.maxTokens,
    chat_template_kwargs: { enable_thinking: false },
    response_format: { type: 'json_schema', json_schema: guide.json },
  })) as TextResult | null;
  if (!result) return null;
  const usage = result.usage ?? {};
  const neurons =
    usage.neurons ?? ((usage.prompt_tokens ?? 2000) * 9091 + (usage.completion_tokens ?? 400) * 27273) / 1e6;
  await spend(env, 'ai', tenant, neurons);
  const value = parse(guide, result.response ?? result.choices?.[0]?.message?.content);
  return value && { value, neurons, usd: 0, model: TEXT_MODEL };
}
export async function embed(env: Env, tenant: string, text: string[]): Promise<number[][] | null> {
  if (!text.length) return [];
  const result = (await call(env, tenant, EMBED_MODEL, { text }, EMBED_TIMEOUT)) as { data?: number[][] } | null;
  if (!result) return null;
  await spend(env, 'ai', tenant, (text.join('').length / 2) * (1075 / 1e6));
  return result.data?.length === text.length ? result.data : null;
}
