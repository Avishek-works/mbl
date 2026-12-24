// @ts-check
import { defineConfig, passthroughImageService } from 'astro/config';
import vercel from '@astrojs/vercel';
import securityHeaders from './integrations/security-headers.mjs';

/**
 * Set PUBLIC_SITE_URL to the production domain before launch. Without it, Vercel builds use the
 * project's production address (VERCEL_PROJECT_PRODUCTION_URL).
 * It drives canonical URLs, Open Graph URLs, the sitemap and robots.txt.
 * The last fallback is a deliberate, non-resolving placeholder domain.
 */
const SITE_URL = process.env.PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'https://marketbreakoutlive.example');

export default defineConfig({
  site: SITE_URL,
  // Pages are pre-rendered to static HTML (fast + SEO friendly).
  // API routes (forms, market data) opt out with `export const prerender = false`
  // and are served as Vercel serverless functions.
  output: 'static',
  // Google Sheets can take several seconds to confirm a form submission.
  adapter: vercel({ maxDuration: 30 }),
  integrations: [securityHeaders()],
  // Images are prepared by `npm run posters`: no public endpoint should resize them on request.
  image: { service: passthroughImageService() },
  trailingSlash: 'never',
  build: { format: 'file' },
  compressHTML: true,
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
  devToolbar: { enabled: false },
  server: { port: 4321, host: true },
});
