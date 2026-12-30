import cloudflare from '@astrojs/cloudflare';
import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'server',
  adapter: cloudflare({ imageService: 'passthrough' }),
  session: false,
  devToolbar: { enabled: false },
  // The styles are small, so they travel inside the page and save a round trip.
  build: { inlineStylesheets: 'always' },
  // Loaded on demand, so name them here or the dev server reloads the page on first use.
  vite: {
    optimizeDeps: { include: ['mermaid', 'katex', 'marked'] },
    define: { __BUILD__: JSON.stringify(Date.now().toString(36)) },
  },
});
