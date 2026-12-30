import { api, json } from '../../../../lib/http';
import { deleteNote, saveNote } from '../../../../lib/notes';

export const PUT = api(async (ctx) => saveNote(ctx.params.id!, ctx.locals.guest, await json(ctx)));
export const DELETE = api((ctx) => deleteNote(ctx.params.id!, ctx.locals.guest));
