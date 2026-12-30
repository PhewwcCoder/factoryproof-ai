import { Hono } from 'hono';
import { z } from 'zod';
import { MAX_QUESTION, type AiUse } from '../../lib/ask';
import { MAX_REQUEST } from '../../lib/assist';
import { ask } from '../ai/ask';
import { crossCheck } from '../ai/conflicts';
import { readRequest } from '../ai/request';
import { assistLimit, fail, type Bindings } from '../http';
import { allowed, audit, hash } from '../store';

export const assistantRoutes = new Hono<Bindings>();
// Keep provider identifiers internal, including when serving cached answers.
function publicAnswer<T extends { ai: AiUse }>(answer: T) {
  if (!answer.ai.model?.startsWith('gpt-')) return answer;
  return { ...answer, ai: { ...answer.ai, model: 'Primary model' } };
}
assistantRoutes.post('/ask', async (c) => {
  const s = c.get('session');
  const { question } = z
    .object({ question: z.string().trim().min(3).max(MAX_QUESTION) })
    .strict()
    .parse(await c.req.json());
  if (
    !(await allowed(c.env, 'ask:' + s.tenant_id, 40, 3600)) ||
    !(await allowed(c.env, 'ask-ip:' + (await hash(c.req.header('cf-connecting-ip') || 'local')), 300, 3600))
  )
    fail(429, 'Question limit reached. Please try again later.');
  const answer = await ask(c.env, s, question);
  // The audit trail records that a question was answered, never its text.
  await audit(
    c.env,
    s.tenant_id,
    'Records question answered: ' + answer.mode + (answer.ai.used ? ' with AI' : ''),
  );
  return c.json(publicAnswer(answer));
});
assistantRoutes.post('/assist/conflicts', async (c) => {
  const s = c.get('session');
  const input = z
    .object({
      lang: z.enum(['en', 'bn']).default('en'),
      document_ids: z.array(z.string().min(1).max(100)).min(2).max(100).optional(),
    })
    .strict()
    .parse(await c.req.json());
  await assistLimit(c, 'conflicts');
  const result = await crossCheck(c.env, s.tenant_id, input.lang, input.document_ids);
  await audit(c.env, s.tenant_id, 'Records cross-checked' + (result.ai.used ? ' with AI' : ''));
  return c.json(publicAnswer(result));
});
assistantRoutes.post('/assist/request', async (c) => {
  const s = c.get('session');
  const input = z
    .object({
      text: z.string().trim().min(10).max(MAX_REQUEST),
      buyer: z.string().min(1).max(100).optional(),
    })
    .strict()
    .parse(await c.req.json());
  await assistLimit(c, 'request');
  const result = await readRequest(c.env, s, input.text, input.buyer);
  if (!result) fail(404, 'Buyer not found.');
  // The message itself never enters the audit trail.
  await audit(c.env, s.tenant_id, 'Buyer request read' + (result.ai.used ? ' with AI' : ''));
  return c.json(publicAnswer(result));
});
