import type { KatexOptions } from 'katex';

/** One set of limits for the server and the editor. Notes come from anyone, so no trust and no runaway macros. */
export const KATEX: KatexOptions = { throwOnError: false, strict: 'ignore', trust: false, maxExpand: 1000, maxSize: 50 };
