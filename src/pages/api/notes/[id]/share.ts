import { api, json } from '../../../../lib/http';
import { setShared } from '../../../../lib/notes';

export const PUT = api(async (ctx) => ({
  slug: await setShared(ctx.params.id!, ctx.locals.guest, (await json(ctx)).on === true),
}));
