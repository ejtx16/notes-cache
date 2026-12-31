import { env } from 'cloudflare:workers';
import notes from './library.json';

/** Notes that ship with the app. They need no cookie or database, so every visitor always has them. */
export interface LibraryNote { id: string; title: string; excerpt: string; words: number; html: string }

const library: LibraryNote[] = notes;

export const libraryIds = library.map((n) => n.id);

export const getLibraryNote = (id: string) => library.find((n) => n.id === id);

/** The built-in notes, without those this guest has a copy of: a copy takes the place of the original. */
export async function listLibrary(owner: string) {
  const { results } = await env.DB.prepare(
    `SELECT id FROM notes WHERE owner_id = ? AND id IN (${libraryIds.map(() => '?').join(', ')})`,
  ).bind(owner, ...libraryIds).all<{ id: string }>();
  const own = new Set(results.map((r) => r.id));
  return library.filter((n) => !own.has(n.id));
}
