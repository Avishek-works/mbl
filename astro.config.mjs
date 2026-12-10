// @ts-check
import { defineConfig } from 'astro/config';
import node from '@astrojs/node';

/**
 * PUBLIC_SITE_URL must be set to the production domain before launch.
 * It drives canonical URLs, Open Graph URLs, the sitemap and robots.txt.
 * The fallback below is a deliberate, non-resolving placeholder domain.
 */
const SITE_URL = process.env.PUBLIC_SITE_URL || 'https://marketbreakoutlive.example';

export default defineConfig({
  site: SITE_URL,
  // Pages are pre-rendered to static HTML (fast + SEO friendly).
  // API routes (forms, market data) opt out with `export const prerender = false`
  // and are served by the Node adapter.
  output: 'static',
  adapter: node({ mode: 'standalone', bodySizeLimit: 64 * 1024 }),
  trailingSlash: 'never',
  build: { format: 'file' },
  compressHTML: true,
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
  devToolbar: { enabled: false },
  server: { port: 4321, host: true },
});
