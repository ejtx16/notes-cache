import type { APIContext, APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { HttpError } from './errors';
import { findNote } from './notes';
import { countNewNote } from './storage';

const TOO_LONG = 'This note is too long to save. Split it into two notes.';

type Limit = 'IMAGE_LIMIT' | 'NEW_NOTE_LIMIT' | 'WRITE_LIMIT' | 'LIKE_LIMIT';

/**
 * Who to count requests against. The guest cookie will not do: dropping it makes a new guest.
 * One home connection owns a whole IPv6 /64, so only that first half counts.
 */
export function visitor(request: Request) {
  const ip = request.headers.get('cf-connecting-ip') ?? 'local';
  if (!ip.includes(':')) return ip;
  const [start = '', end] = ip.split('::');
  const left = start ? start.split(':') : [];
  const right = end ? end.split(':') : [];
  const gap = end === undefined ? 0 : Math.max(0, 8 - left.length - right.length);
  return [...left, ...Array<string>(gap).fill('0'), ...right].slice(0, 4).join(':');
}

async function countRequest(request: Request, limit: Limit) {
  const { success } = await env[limit].limit({ key: visitor(request) });
  if (success) return;
  console.warn(`Refused by ${limit}`); // no address: logs should not say who
  throw new HttpError(429, 'Too many requests. Wait a minute and try again');
}

/** New notes take up storage for good, so they have a tighter limit than changes to old ones. */
export async function limitNewNotes(ctx: APIContext) {
  const { exists, databaseBytes } = await findNote(ctx.params.id!);
  if (exists) return;
  await countRequest(ctx.request, 'NEW_NOTE_LIMIT');
  await countNewNote(visitor(ctx.request), databaseBytes);
}

/** Wraps an API handler: JSON out, clear errors, same-site requests only, and a limit per visitor. */
export const api = (fn: (ctx: APIContext) => Promise<unknown>, limit: Limit = 'WRITE_LIMIT'): APIRoute => async (ctx) => {
  try {
    const origin = ctx.request.headers.get('origin');
    if (origin && origin !== ctx.url.origin) throw new HttpError(403, 'Not allowed');
    await countRequest(ctx.request, limit);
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

/** Reads a JSON body, and stops as soon as it passes `max` bytes instead of filling the memory. */
export async function json(ctx: APIContext, max = 10_000): Promise<any> {
  const reader = ctx.request.body?.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (let part = await reader?.read(); part && !part.done; part = await reader!.read()) {
    size += part.value.length;
    if (size > max) {
      await reader!.cancel().catch(() => {});
      throw new HttpError(413, TOO_LONG);
    }
    text += decoder.decode(part.value, { stream: true });
  }
  try {
    return JSON.parse(text + decoder.decode());
  } catch {
    throw new HttpError(400, 'Bad request');
  }
}
