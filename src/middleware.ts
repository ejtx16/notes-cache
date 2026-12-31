import { defineMiddleware } from 'astro:middleware';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * What a page may load. If a note ever got HTML past the escaping, this still stops its scripts.
 * Styles stay open because formulas, diagrams and the editor write their own.
 * Only the editor may fetch from other sites: it copies pasted pictures into the app.
 */
const policy = (editing: boolean) =>
  [
    "default-src 'none'",
    "script-src 'self' 'inline-speculation-rules'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${editing ? ' https: data: blob:' : ''}`,
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname, protocol } = context.url;
  const https = protocol === 'https:';

  // Stand-in for accounts: a private random id per browser. It is the only proof
  // of ownership, so never send it to the page or put it in a URL.
  // __Host- stops other subdomains from planting a cookie, and browsers only take it over HTTPS.
  const cookie = https ? '__Host-nc_guest' : 'nc_guest';
  const known = context.cookies.get(cookie)?.value;
  const guest = known && UUID.test(known) ? known : crypto.randomUUID();
  context.locals.guest = guest;
  // Pictures are kept by shared caches, which could hand one visitor's cookie to the next.
  // Everywhere else it is sent again each time, so the year starts over with every visit.
  if (!pathname.startsWith('/img/')) {
    context.cookies.set(cookie, guest, { path: '/', httpOnly: true, sameSite: 'lax', secure: https, maxAge: 60 * 60 * 24 * 365 });
  }

  const response = await next();
  const { headers } = response;
  if (import.meta.env.PROD) headers.set('content-security-policy', policy(pathname.endsWith('/edit')));
  if (https) headers.set('strict-transport-security', 'max-age=31536000');
  headers.set('x-content-type-options', 'nosniff');
  headers.set('x-frame-options', 'DENY');
  headers.set('referrer-policy', 'strict-origin-when-cross-origin');
  headers.set('cross-origin-opener-policy', 'same-origin');
  headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  if (!headers.has('cache-control')) headers.set('cache-control', 'private, no-cache');
  return response;
});
