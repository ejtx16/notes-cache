import { api, json, limitNewNotes } from '../../../../lib/http';
import { discardDraft, saveDraft } from '../../../../lib/notes';

export const PUT = api(async (ctx) => {
  await limitNewNotes(ctx);
  return saveDraft(ctx.params.id!, ctx.locals.guest, await json(ctx, 1_000_000));
});
export const DELETE = api((ctx) => discardDraft(ctx.params.id!, ctx.locals.guest));
