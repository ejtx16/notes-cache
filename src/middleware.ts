import { defineMiddleware } from 'astro:middleware';

const COOKIE = 'nc_guest';
const UUID = /^[0-9a-f-]{36}$/;

// Stand-in for accounts: a private random id per browser. It is the only proof
// of ownership, so never send it to the page or put it in a URL.
export const onRequest = defineMiddleware((context, next) => {
  let guest = context.cookies.get(COOKIE)?.value;
  if (!guest || !UUID.test(guest)) {
    guest = crypto.randomUUID();
    context.cookies.set(COOKIE, guest, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: context.url.protocol === 'https:',
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  context.locals.guest = guest;
  return next();
});
