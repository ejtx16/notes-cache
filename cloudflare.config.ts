import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'note-cache',
    compatibilityDate: '2026-12-01',
    // Errors and refusals only. Request logs would hold share links and cookies.
    observability: { logs: { enabled: true, invocationLogs: false } },
    env: {
      DB: bindings.d1({ id: '6a6fd7f8-7a4e-4fb3-872f-69e35956d659', name: 'note-cache' }),
      IMAGES_BUCKET: bindings.r2({ name: 'note-cache-images' }),
      // Requests one visitor can make in a minute. Checked in src/lib/http.ts.
      IMAGE_LIMIT: bindings.rateLimit({ namespace: '1001', simple: { limit: 10, period: 60 } }),
      WRITE_LIMIT: bindings.rateLimit({ namespace: '1002', simple: { limit: 60, period: 60 } }),
      LIKE_LIMIT: bindings.rateLimit({ namespace: '1003', simple: { limit: 30, period: 60 } }),
      NEW_NOTE_LIMIT: bindings.rateLimit({ namespace: '1004', simple: { limit: 10, period: 60 } }),
    },
  },
});
