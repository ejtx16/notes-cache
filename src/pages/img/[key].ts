import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';

export const GET: APIRoute = async ({ params, url }) => {
  // ?s asks for the small copy. Pictures added before there was one fall back to the full size.
  const small = url.searchParams.has('s') ? await env.IMAGES_BUCKET.get(`${params.key}.thumb`) : null;
  const file = small ?? (await env.IMAGES_BUCKET.get(params.key!));
  if (!file) return new Response('Not found', { status: 404 });
  return new Response(file.body as unknown as BodyInit, {
    headers: {
      'content-type': file.httpMetadata?.contentType ?? 'application/octet-stream',
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
    },
  });
};
