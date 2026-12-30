import { api, json } from '../../../../lib/http';
import { discardDraft, saveDraft } from '../../../../lib/notes';

export const PUT = api(async (ctx) => saveDraft(ctx.params.id!, ctx.locals.guest, await json(ctx)));
export const DELETE = api((ctx) => discardDraft(ctx.params.id!, ctx.locals.guest));
