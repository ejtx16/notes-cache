import { api, json } from '../../../../lib/http';
import { setStar } from '../../../../lib/notes';

export const PUT = api(async (ctx) => setStar(ctx.params.id!, ctx.locals.guest, (await json(ctx)).on === true));
