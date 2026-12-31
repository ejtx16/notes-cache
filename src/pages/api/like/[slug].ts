import { api, json } from '../../../lib/http';
import { setLike } from '../../../lib/notes';

export const PUT = api(async (ctx) => ({
  likes: await setLike(ctx.params.slug!, ctx.locals.guest, (await json(ctx)).on === true),
}), 'LIKE_LIMIT');
