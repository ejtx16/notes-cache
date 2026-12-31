import { api, json, limitNewNotes } from '../../../../lib/http';
import { deleteNote, saveNote } from '../../../../lib/notes';

// Larger than a draft, since the drawings of its diagrams come along.
export const PUT = api(async (ctx) => {
  await limitNewNotes(ctx);
  return saveNote(ctx.params.id!, ctx.locals.guest, await json(ctx, 10_000_000));
});
export const DELETE = api((ctx) => deleteNote(ctx.params.id!, ctx.locals.guest));
