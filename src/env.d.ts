declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    IMAGES_BUCKET: R2Bucket;
  }
}
declare namespace App {
  interface Locals {
    guest: string;
  }
}

/** Changes with every build, set in astro.config.mjs. */
declare const __BUILD__: string;
