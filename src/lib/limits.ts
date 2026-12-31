/** Largest image file the app accepts: 10 MB. */
export const MAX_IMAGE_BYTES = 10 * 1024 ** 2;
export const IMAGE_TOO_BIG = 'That image is over 10 MB';

/** What one visitor can add in a day (UTC). People on the same network share this. */
export const DAY_NOTES = 100;
export const DAY_IMAGES = 200;
export const DAY_IMAGE_BYTES = 200 * 1024 ** 2;
/** All images together. Cloudflare stores 10 GB for free and charges for more. */
export const MAX_STORED_BYTES = 9 * 1000 ** 3;
/** New notes stop here, so old ones can still be saved. The free database holds 500 MB. */
export const MAX_DATABASE_BYTES = 400 * 1000 ** 2;
