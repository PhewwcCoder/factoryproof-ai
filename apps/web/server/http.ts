import type { MiddlewareHandler } from 'hono';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { getCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { canReview, canWrite } from '../lib/permissions';
import { MAX_UPLOAD } from './documents';
import { allowed, hash, session, type Env, type Session } from './store';

export type Bindings = { Bindings: Env; Variables: { session: Session } };
export function fail(status: 400 | 401 | 403 | 404 | 409 | 413 | 429, message: string): never {
  throw new HTTPException(status, { message });
}
export function writer(s: Session) {
  if (!canWrite(s.role)) fail(403, 'Your role cannot change evidence or requirements.');
}
export async function assistLimit(c: Context<Bindings>, name: string) {
  if (
    !(await allowed(c.env, name + ':' + c.get('session').tenant_id, 20, 3600)) ||
    !(await allowed(
      c.env,
      name + '-ip:' + (await hash(c.req.header('cf-connecting-ip') || 'local')),
      150,
      3600,
    ))
  )
    fail(429, 'Assistant limit reached. Please try again later.');
}
export function reviewer(s: Session) {
  if (!canReview(s.role)) fail(403, 'Reviewer role required.');
}
export function middleware(api: Hono<Bindings>) {
  api.use(
    '*',
    bodyLimit({
      maxSize: MAX_UPLOAD + 16384,
      onError: async (c) => {
        // Finish small overflows without buffering. Closing mid-stream can mask the 413 in the local proxy.
        const request = c.req.raw;
        if (
          request.body &&
          !request.body.locked &&
          Number(request.headers.get('content-length')) <= 2 * MAX_UPLOAD
        ) {
          const reader = request.body.getReader();
          try {
            for (let bytes = 0; bytes <= 2 * MAX_UPLOAD; ) {
              const part = await reader.read();
              if (part.done) break;
              bytes += part.value.byteLength;
            }
          } finally {
            reader.releaseLock();
          }
        }
        return c.json({ detail: 'Maximum upload size is 1 MB.' }, 413);
      },
    }),
  );
  api.use('*', async (c, next) => {
    c.header('Cache-Control', 'private, no-store');
    c.header('X-Content-Type-Options', 'nosniff');
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(c.req.method) &&
      c.req.header('origin') !== new URL(c.req.url).origin
    )
      fail(403, 'A same-origin request is required.');
    await next();
  });
  api.onError((error, c) =>
    error instanceof HTTPException
      ? c.json({ detail: error.message }, error.status)
      : error instanceof z.ZodError
        ? c.json({ detail: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') }, 400)
        : (console.error('API failure', error instanceof Error ? error.message : 'unknown'),
          c.json({ detail: 'The operation could not be completed. Please retry.' }, 500)),
  );
}
export const requireSession: MiddlewareHandler<Bindings> = async (c, next) => {
  const s = await session(c.env, getCookie(c, 'fp_session'));
  if (!s) fail(401, 'Sign in to access this workspace.');
  c.set('session', s);
  await next();
};
