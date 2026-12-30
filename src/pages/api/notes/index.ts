import { api } from '../../../lib/http';
import { clearNotes } from '../../../lib/notes';

export const DELETE = api(async ({ locals }) => void (await clearNotes(locals.guest)));
