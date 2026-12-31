import { env } from 'cloudflare:workers';
import { HttpError } from './errors';
import { libraryIds } from './library';
import { KATEX } from './math';
import { isImageSrc, renderDoc, type DocNode, type Drawn } from './render';
import { deleteAllImages, withCleanUp } from './storage';

export const PAGE_SIZE = 20;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// One row holds the note, its HTML and a draft, and D1 allows 2 MB a row.
const MAX_DOC_BYTES = 600_000;
const MAX_HTML_BYTES = 700_000;
const MAX_DRAWING_CHARS = 150_000;
const MAX_FORMULAS = 500;

export interface NoteCard {
  id: string;
  title: string;
  draft_title: string | null;
  excerpt: string;
  thumb: string | null;
  has_draft: number;
  saved: number;
  starred: number;
  share_slug: string | null;
  updated_at: number;
  likes: number;
}

/** What the reading page needs, and no more: the editor's copy of a long note is large. */
export interface Note {
  id: string;
  title: string;
  html: string | null;
  words: number;
  cover: string | null;
  has_draft: number;
  starred: number;
  share_slug: string | null;
  updated_at: number;
  likes: number;
}

const bytes = (s: string) => new TextEncoder().encode(s).length;
const LIKES = '(SELECT COUNT(*) FROM likes l WHERE l.note_id = n.id) AS likes';

export async function listNotes(owner: string, page: number, starredOnly = false) {
  // A copy of a built-in note stays on Favourites only. Once unstarred it is listed here, so it is never lost.
  const where = starredOnly
    ? 'n.owner_id = ?1 AND n.starred = 1'
    : `n.owner_id = ?1 AND NOT (n.starred = 1 AND n.id IN (${libraryIds.map((id) => `'${id}'`).join(', ')}))`;
  const [rows, total] = await env.DB.batch<any>([
    env.DB.prepare(
      `SELECT n.id, n.title, n.draft_title, n.excerpt, n.thumb, n.has_draft, n.html IS NOT NULL AS saved,
              n.starred, n.share_slug, n.updated_at, ${LIKES}
       FROM notes n WHERE ${where} ORDER BY n.updated_at DESC, n.id LIMIT ?2 OFFSET ?3`,
    ).bind(owner, PAGE_SIZE, (page - 1) * PAGE_SIZE),
    env.DB.prepare(`SELECT COUNT(*) AS c FROM notes n WHERE ${where}`).bind(owner),
  ]);
  return { notes: rows!.results as NoteCard[], total: total!.results[0].c as number };
}

export function getOwnNote(id: string, owner: string) {
  return env.DB.prepare(
    `SELECT n.id, n.title, n.html, n.words, n.cover, n.has_draft, n.starred, n.share_slug, n.updated_at, ${LIKES}
     FROM notes n WHERE n.id = ? AND n.owner_id = ?`,
  )
    .bind(id, owner)
    .first<Note>();
}

/** The version to edit: the draft if there is one, otherwise the saved note. */
export function getNoteToEdit(id: string, owner: string) {
  return env.DB.prepare(
    `SELECT html IS NOT NULL AS saved, has_draft, CASE WHEN has_draft THEN NULL ELSE html END AS html,
            CASE WHEN has_draft THEN draft_title ELSE title END AS title,
            CASE WHEN has_draft THEN draft_doc ELSE doc END AS doc,
            CASE WHEN has_draft THEN draft_cover ELSE cover END AS cover
     FROM notes WHERE id = ? AND owner_id = ?`,
  )
    .bind(id, owner)
    .first<{ saved: number; has_draft: number; html: string | null; title: string | null; doc: string | null; cover: string | null }>();
}

export function getSharedNote(slug: string, guest: string) {
  return env.DB.prepare(
    `SELECT n.title, n.html, n.excerpt, n.words, n.cover, n.updated_at, ${LIKES},
            EXISTS (SELECT 1 FROM likes l WHERE l.note_id = n.id AND l.guest_id = ?2) AS liked
     FROM notes n WHERE n.share_slug = ?1 AND n.html IS NOT NULL`,
  )
    .bind(slug, guest)
    .first<Pick<Note, 'title' | 'html' | 'words' | 'cover' | 'updated_at' | 'likes'> & { excerpt: string; liked: number }>();
}

/** Whether a note is there, and how large the whole database is. */
export async function findNote(id: string) {
  const { results, meta } = await env.DB.prepare('SELECT 1 FROM notes WHERE id = ?').bind(id).all();
  return { exists: results.length > 0, databaseBytes: meta.size_after };
}

function readInput(body: any) {
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Nothing to save');
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 300) : '';
  const doc: DocNode = body.doc?.type === 'doc' ? body.doc : { type: 'doc', content: [] };
  const json = JSON.stringify(doc);
  if (bytes(json) > MAX_DOC_BYTES) throw new HttpError(413, 'This note is too long to save. Split it into two notes.');
  return { title, doc, json, cover: isImageSrc(body.cover) ? body.cover : null };
}

function mustChange(r: D1Result) {
  if (!r.meta.changes) throw new HttpError(404, 'Note not found');
}

export async function saveDraft(id: string, owner: string, body: unknown) {
  if (!UUID.test(id)) throw new HttpError(404, 'Note not found');
  const { title, json, cover } = readInput(body);
  const now = Date.now();
  mustChange(
    await env.DB.prepare(
      `INSERT INTO notes (id, owner_id, draft_title, draft_doc, draft_cover, has_draft, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, ?6)
       ON CONFLICT (id) DO UPDATE SET draft_title = ?3, draft_doc = ?4, draft_cover = ?5, has_draft = 1
       WHERE owner_id = ?2`,
    ).bind(id, owner, title, json, cover, now).run(),
  );
}

/** Draws formulas once, at save, so no reader has to download a maths library. */
async function formulas(json: string): Promise<Drawn['formula']> {
  if (!/"type":"(?:inline|block)Math"/.test(json)) return undefined;
  const { default: katex } = await import('katex');
  let count = 0;
  return (latex, block) => (++count > MAX_FORMULAS ? undefined! : `${katex.renderToString(latex, { ...KATEX, displayMode: block })}<!--/-->`);
}

/** Diagrams drawn by the author's browser. Anything that does not look like an SVG is ignored. */
function diagrams(body: any) {
  const list: any[] = Array.isArray(body?.diagrams) ? body.diagrams.slice(0, 50) : [];
  return new Map<string, string>(
    list.filter((d) => typeof d?.code === 'string' && typeof d.svg === 'string' && d.svg.startsWith('<svg') && d.svg.length <= MAX_DRAWING_CHARS).map((d) => [d.code, d.svg]),
  );
}

export async function saveNote(id: string, owner: string, body: unknown) {
  if (!UUID.test(id)) throw new HttpError(404, 'Note not found');
  const { title, doc, json, cover } = readInput(body);
  let out = renderDoc(doc, { formula: await formulas(json), diagrams: diagrams(body) });
  // Too big with everything drawn: keep the sources and let the browser draw them.
  if (bytes(out.html) > MAX_HTML_BYTES) out = renderDoc(doc);
  if (!title && !out.text && !out.firstImage && !cover) throw new HttpError(400, 'Write something first');
  if (bytes(out.html) > MAX_HTML_BYTES) throw new HttpError(413, 'This note is too long to save. Split it into two notes.');
  const now = Date.now();
  const flat = out.text.replace(/\s+/g, ' ');
  const excerpt = flat.length > 160 ? flat.slice(0, 160).trimEnd() + '…' : flat;
  await withCleanUp(id, owner, async () => mustChange(
    await env.DB.prepare(
      `INSERT INTO notes (id, owner_id, title, doc, html, excerpt, words, cover, thumb, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10)
       ON CONFLICT (id) DO UPDATE SET title = ?3, doc = ?4, html = ?5, excerpt = ?6, words = ?7, cover = ?8, thumb = ?9,
         updated_at = ?10, draft_title = NULL, draft_doc = NULL, draft_cover = NULL, has_draft = 0
       WHERE owner_id = ?2`,
    ).bind(id, owner, title || 'Untitled note', json, out.html, excerpt, out.words, cover, cover ?? out.firstImage, now).run(),
  ));
}

/** Cancel: drop the draft, and the note too if it was never saved. */
export async function discardDraft(id: string, owner: string) {
  await withCleanUp(id, owner, () => env.DB.batch([
    env.DB.prepare('DELETE FROM notes WHERE id = ? AND owner_id = ? AND html IS NULL').bind(id, owner),
    env.DB.prepare(
      'UPDATE notes SET draft_title = NULL, draft_doc = NULL, draft_cover = NULL, has_draft = 0 WHERE id = ? AND owner_id = ?',
    ).bind(id, owner),
  ]));
}

export async function deleteNote(id: string, owner: string) {
  await withCleanUp(id, owner, async () =>
    mustChange(await env.DB.prepare('DELETE FROM notes WHERE id = ? AND owner_id = ?').bind(id, owner).run()),
  );
}

export async function clearNotes(owner: string) {
  await env.DB.prepare('DELETE FROM notes WHERE owner_id = ?').bind(owner).run();
  await deleteAllImages(owner);
}

export async function setStar(id: string, owner: string, on: boolean) {
  mustChange(await env.DB.prepare('UPDATE notes SET starred = ? WHERE id = ? AND owner_id = ?').bind(on ? 1 : 0, id, owner).run());
}

/** Switching off forgets the link, so switching on again makes a new one. */
export async function setShared(id: string, owner: string, on: boolean) {
  if (!on) {
    mustChange(await env.DB.prepare('UPDATE notes SET share_slug = NULL WHERE id = ? AND owner_id = ?').bind(id, owner).run());
    return null;
  }
  const slug = crypto.randomUUID().replaceAll('-', '');
  const row = await env.DB.prepare(
    `UPDATE notes SET share_slug = COALESCE(share_slug, ?) WHERE id = ? AND owner_id = ? AND html IS NOT NULL RETURNING share_slug`,
  ).bind(slug, id, owner).first<{ share_slug: string }>();
  if (!row) throw new HttpError(404, 'Save the note before sharing it');
  return row.share_slug;
}

export async function setLike(slug: string, guest: string, on: boolean) {
  const note = await env.DB.prepare('SELECT id FROM notes WHERE share_slug = ?').bind(slug).first<{ id: string }>();
  if (!note) throw new HttpError(404, 'Note not found');
  const change = on
    ? env.DB.prepare('INSERT OR IGNORE INTO likes (note_id, guest_id, created_at) VALUES (?, ?, ?)').bind(note.id, guest, Date.now())
    : env.DB.prepare('DELETE FROM likes WHERE note_id = ? AND guest_id = ?').bind(note.id, guest);
  const res = await env.DB.batch<any>([
    change,
    env.DB.prepare('SELECT COUNT(*) AS c FROM likes WHERE note_id = ?').bind(note.id),
  ]);
  return res[1]!.results[0].c as number;
}
