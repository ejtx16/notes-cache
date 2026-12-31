import { env } from 'cloudflare:workers';
import { HttpError } from '../../lib/errors';
import { api, visitor } from '../../lib/http';
import { IMAGE_TOO_BIG, MAX_IMAGE_BYTES } from '../../lib/limits';
import { deleteImages, reserveImage } from '../../lib/storage';

// Trust the file's own first bytes, not the type the browser claims.
function sniff(b: Uint8Array) {
  const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (ascii(1, 4) === 'PNG') return 'image/png';
  if (ascii(0, 4) === 'GIF8') return 'image/gif';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  return null;
}

const MAX_THUMB_BYTES = 100_000;

// The body is a small square for the notes list, x-thumb-bytes long, and then the picture.
// The picture goes to storage as it arrives, since a Worker has only 128 MB of memory.
export const POST = api(async ({ request, locals }) => {
  const thumbSize = Number(request.headers.get('x-thumb-bytes') ?? 0);
  if (!Number.isInteger(thumbSize) || thumbSize < 0 || thumbSize > MAX_THUMB_BYTES) throw new HttpError(400, 'Bad request');
  const size = Number(request.headers.get('content-length')) - thumbSize;
  if (size > MAX_IMAGE_BYTES) throw new HttpError(413, IMAGE_TOO_BIG);
  if (!(size > 0) || !request.body) throw new HttpError(411, 'The image is empty or its size is missing');

  const reader = request.body.getReader();
  let head = new Uint8Array(0);
  while (head.length < thumbSize + 12) {
    const { done, value } = await reader.read();
    if (done) break;
    const joined = new Uint8Array(head.length + value.length);
    joined.set(head);
    joined.set(value, head.length);
    head = joined;
  }
  const thumb = head.slice(0, thumbSize);
  head = head.slice(thumbSize);
  const contentType = sniff(head);
  if (!contentType) {
    await reader.cancel().catch(() => {});
    throw new HttpError(415, 'Use a JPEG, PNG, GIF or WebP image');
  }

  const key = crypto.randomUUID();
  await reserveImage(key, locals.guest, visitor(request), size + thumbSize);

  // Fails if the body is longer or shorter than the size it claimed.
  const { readable, writable } = new FixedLengthStream(size);
  const copy = async () => {
    const writer = writable.getWriter();
    try {
      await writer.write(head);
      for (let part = await reader.read(); !part.done; part = await reader.read()) await writer.write(part.value);
      await writer.close();
    } catch (err) {
      await writer.abort(err).catch(() => {});
      throw err;
    }
  };
  const thumbType = sniff(thumb);
  try {
    await Promise.all([
      env.IMAGES_BUCKET.put(key, readable, { httpMetadata: { contentType } }),
      copy(),
      thumbType && env.IMAGES_BUCKET.put(`${key}.thumb`, thumb, { httpMetadata: { contentType: thumbType } }),
    ]);
  } catch (err) {
    await deleteImages([key]); // gives back the space set aside
    throw err;
  }
  return { src: `/img/${key}` };
}, 'IMAGE_LIMIT');
