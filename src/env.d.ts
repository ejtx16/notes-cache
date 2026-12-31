declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    IMAGES_BUCKET: R2Bucket;
    IMAGE_LIMIT: RateLimit;
    WRITE_LIMIT: RateLimit;
    NEW_NOTE_LIMIT: RateLimit;
    LIKE_LIMIT: RateLimit;
  }
}
declare namespace App {
  interface Locals {
    guest: string;
  }
}

/** Changes with every build, set in astro.config.mjs. */
declare const __BUILD__: string;
