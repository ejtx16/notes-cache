import type { APIContext, APIRoute } from 'astro';
import { HttpError } from './notes';

/** Wraps an API handler: JSON out, clear errors, and same-site requests only. */
export const api = (fn: (ctx: APIContext) => Promise<unknown>): APIRoute => async (ctx) => {
  try {
    const origin = ctx.request.headers.get('origin');
    if (origin && origin !== ctx.url.origin) throw new HttpError(403, 'Not allowed');
    return Response.json((await fn(ctx)) ?? { ok: true });
  } catch (e) {
    if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: 'Something went wrong' }, { status: 500 });
  }
};

/** Lets a browser reuse its copy of a page that has not changed. Returns the short answer when it can. */
export function unchanged(astro: { request: Request; response: { headers: Headers } }, ...parts: unknown[]) {
  if (!import.meta.env.PROD) return null; // code changes too while developing
  const etag = `W/"${__BUILD__}-${parts.map((p) => p ?? '').join('-')}"`;
  const headers = { etag, 'cache-control': 'private, no-cache', vary: 'Cookie' };
  if (astro.request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers });
  for (const [k, v] of Object.entries(headers)) astro.response.headers.set(k, v);
  return null;
}

export async function json(ctx: APIContext): Promise<any> {
  try {
    return await ctx.request.json();
  } catch {
    throw new HttpError(400, 'Bad request');
  }
}
