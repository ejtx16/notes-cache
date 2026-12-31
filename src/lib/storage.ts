// Keeps storage from filling up: daily limits, a total for all images, and clean-up of unused ones.
import { env } from 'cloudflare:workers';
import { DAY_IMAGE_BYTES, DAY_IMAGES, DAY_NOTES, MAX_DATABASE_BYTES, MAX_STORED_BYTES } from './limits';
import { HttpError } from './errors';

const DAY = 24 * 60 * 60 * 1000;

/** Counts something new against today's limit. The address is hashed, and the row goes the next day. */
async function countToday(visitor: string, add: { notes?: number; images?: number; bytes?: number }) {
  const day = Math.floor(Date.now() / DAY);
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${day} ${visitor}`));
  const who = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const [, counted] = await env.DB.batch([
    env.DB.prepare('DELETE FROM usage WHERE day < ?').bind(day),
    env.DB.prepare(
      `INSERT INTO usage (day, visitor, notes, images, bytes) VALUES (?1, ?2, ?3, ?4, ?5)
       ON CONFLICT (day, visitor) DO UPDATE SET notes = notes + ?3, images = images + ?4, bytes = bytes + ?5
       WHERE notes + ?3 <= ?6 AND images + ?4 <= ?7 AND bytes + ?5 <= ?8`,
    ).bind(day, who, add.notes ?? 0, add.images ?? 0, add.bytes ?? 0, DAY_NOTES, DAY_IMAGES, DAY_IMAGE_BYTES),
  ]);
  if (counted!.meta.changes) return;
  console.warn('Refused by the daily limit');
  throw new HttpError(429, add.notes ? 'You have reached the limit for new notes today. Try again tomorrow' : 'You have reached the image limit for today. Try again tomorrow');
}

export async function countNewNote(visitor: string, databaseBytes: number) {
  if (databaseBytes > MAX_DATABASE_BYTES) {
    console.error('The database is nearly full: new notes are refused');
    throw new HttpError(503, 'There is no room for new notes right now');
  }
  await countToday(visitor, { notes: 1 });
}

/** Sets space aside before an upload, so uploads at the same moment cannot pass the total together. */
export async function reserveImage(key: string, owner: string, visitor: string, bytes: number) {
  await countToday(visitor, { images: 1, bytes });
  const [added] = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO images (key, owner_id, bytes, created_at)
       SELECT ?1, ?2, ?3, ?4 WHERE (SELECT bytes FROM storage) + ?3 <= ?5`,
    ).bind(key, owner, bytes, Date.now(), MAX_STORED_BYTES),
    env.DB.prepare('UPDATE storage SET bytes = bytes + COALESCE((SELECT bytes FROM images WHERE key = ?), 0)').bind(key),
  ]);
  if (added!.meta.changes) return;
  console.error('Image storage is full: uploads are refused');
  throw new HttpError(503, 'There is no room for new images right now');
}

/** Deletes the files first: if that fails, they still count towards the total. */
export async function deleteImages(keys: string[]) {
  for (let i = 0; i < keys.length; i += 500) {
    const some = keys.slice(i, i + 500); // storage deletes 1,000 files at a time, and each has a small copy
    await env.IMAGES_BUCKET.delete(some.flatMap((key) => [key, `${key}.thumb`]));
    const list = JSON.stringify(some);
    await env.DB.batch([
      env.DB.prepare(
        'UPDATE storage SET bytes = bytes - (SELECT COALESCE(SUM(bytes), 0) FROM images WHERE key IN (SELECT value FROM json_each(?)))',
      ).bind(list),
      env.DB.prepare('DELETE FROM images WHERE key IN (SELECT value FROM json_each(?))').bind(list),
    ]);
  }
}

const SHOWS = 'instr(n.doc, i.key) OR instr(n.cover, i.key) OR instr(n.draft_doc, i.key) OR instr(n.draft_cover, i.key)';

/**
 * Runs a change to a note, then deletes the pictures it showed that none of the owner's notes show now.
 * Only pictures the owner added: anyone can put the address of someone else's picture in a note.
 */
export async function withCleanUp(id: string, owner: string, change: () => Promise<unknown>) {
  const before = await env.DB.prepare(
    `SELECT i.key FROM images i JOIN notes n ON n.id = ?1 AND n.owner_id = ?2 WHERE i.owner_id = ?2 AND (${SHOWS})`,
  ).bind(id, owner).all<{ key: string }>();
  await change();
  if (!before.results.length) return;
  await quietly(async () => {
    const unused = await env.DB.prepare(
      `SELECT i.key FROM images i WHERE i.key IN (SELECT value FROM json_each(?1))
       AND NOT EXISTS (SELECT 1 FROM notes n WHERE n.owner_id = ?2 AND (${SHOWS}))`,
    ).bind(JSON.stringify(before.results.map((r) => r.key)), owner).all<{ key: string }>();
    await deleteImages(unused.results.map((r) => r.key));
  });
}

export async function deleteAllImages(owner: string) {
  await quietly(async () => {
    const all = await env.DB.prepare('SELECT key FROM images WHERE owner_id = ?').bind(owner).all<{ key: string }>();
    await deleteImages(all.results.map((r) => r.key));
  });
}

/** The note itself is already changed by now, so a failed clean-up must not look like a failed save. */
async function quietly(job: () => Promise<void>) {
  try {
    await job();
  } catch (err) {
    console.error('Could not delete unused images', err);
  }
}
