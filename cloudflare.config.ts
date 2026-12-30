import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'note-cache',
    compatibilityDate: '2026-12-01',
    env: {
      // Local-only placeholder id. Replace it with the real database id before deploying.
      DB: bindings.d1({ id: '00000000-0000-4000-8000-000000000001', name: 'note-cache' }),
      IMAGES_BUCKET: bindings.r2({ name: 'note-cache-images' }),
    },
  },
});
