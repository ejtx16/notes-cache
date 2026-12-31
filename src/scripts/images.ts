import { IMAGE_TOO_BIG, MAX_IMAGE_BYTES } from '../lib/limits';
import { send } from './ui';

const MAX_SIDE = 1600;
// Lower the quality step by step until the image is under this size.
const TARGET_BYTES = 300_000;
const QUALITIES = [0.82, 0.7, 0.58];
// Twice the 64 px box in the notes list, for sharp screens.
const THUMB_SIDE = 128;

/** Pixel sizes of pictures added on this page, so a note can hold their place before they load. */
export const sizes = new Map<string, { width: number; height: number }>();

/** Reads any image the browser can show. SVG files become pictures, so no script in them survives. */
async function decode(file: Blob): Promise<ImageBitmap> {
  try {
    if (!file.type.startsWith('image/svg')) return await createImageBitmap(file);
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const w = img.naturalWidth || 800;
      const h = img.naturalHeight || 400;
      const fit = MAX_SIDE / Math.max(w, h);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(w * fit));
      canvas.height = Math.max(1, Math.round(h * fit));
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
      return await createImageBitmap(canvas);
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    throw new Error('Use a JPEG, PNG, GIF or WebP image');
  }
}

const encode = (canvas: HTMLCanvasElement, type: string, quality: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));

/** WebP, or JPEG for photos in browsers that cannot write WebP and would answer with a huge PNG. */
async function compress(canvas: HTMLCanvasElement, quality: number, photo: boolean) {
  const webp = await encode(canvas, 'image/webp', quality);
  return webp?.type === 'image/webp' || !photo ? webp : encode(canvas, 'image/jpeg', quality);
}

function draw(bitmap: ImageBitmap, width: number, height: number, crop?: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const [w, h] = [crop ?? bitmap.width, crop ?? bitmap.height];
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, (bitmap.width - w) / 2, (bitmap.height - h) / 2, w, h, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Shrinks a photo in the browser, so uploads and pages stay light. */
async function shrink(file: Blob) {
  const svg = file.type.startsWith('image/svg');
  const photo = file.type === 'image/jpeg';
  const gif = file.type === 'image/gif'; // stored as it is, to keep the animation
  const bitmap = await decode(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const thumb = await compress(draw(bitmap, Math.min(side, THUMB_SIDE), Math.min(side, THUMB_SIDE), side), 0.75, photo);
  const own = { file, thumb, width: bitmap.width, height: bitmap.height };
  if (gif) return own;

  // A drawing stays sharp at any size, so it is drawn large. Photos only shrink.
  const fit = MAX_SIDE / Math.max(bitmap.width, bitmap.height);
  const scale = svg ? fit : Math.min(1, fit);
  const canvas = draw(bitmap, bitmap.width * scale, bitmap.height * scale);
  bitmap.close();
  let small: Blob | null = null;
  for (const quality of QUALITIES) {
    small = await compress(canvas, quality, photo);
    if (!small || small.size <= TARGET_BYTES) break;
  }
  // A camera writes where a photo was taken into the file. Drawing it again leaves that out,
  // so the original is only kept when it carries no such details.
  const redraw = svg || photo || scale < 1 || /exif/i.test(await file.text());
  return small && (redraw || small.size < file.size) ? { file: small, thumb, width: canvas.width, height: canvas.height } : own;
}

export async function uploadImage(file: Blob): Promise<string> {
  if (file.size > MAX_IMAGE_BYTES) throw new Error(IMAGE_TOO_BIG);
  const { width, height, thumb, file: picture } = await shrink(file);
  // One request: the small copy first, then the picture.
  const { src } = await send('POST', '/api/images', new Blob([thumb ?? '', picture]), { 'x-thumb-bytes': String(thumb?.size ?? 0) });
  sizes.set(src, { width, height });
  return src;
}

/** Height an image is meant to be shown at, before any scaling. */
async function shownHeight(file: Blob) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img.naturalHeight;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Copies an image from another site into this app. Null means a small badge, better kept as text. */
export async function importImage(url: string): Promise<string | null> {
  const res = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error('Image not available');
  let file = await res.blob();
  if (/\.svg(?:[?#]|$)/i.test(url) && !file.type.startsWith('image/')) file = new Blob([file], { type: 'image/svg+xml' });
  if (!file.type.startsWith('image/')) throw new Error('Not an image');
  if ((await shownHeight(file)) <= 40) return null;
  return uploadImage(file);
}
