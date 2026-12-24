/**
 * Adds security headers to every response by writing them into Vercel's build output.
 * Runs after the Vercel adapter. The content security policy (CSP) allows our inline scripts by hash,
 * worked out from the built pages, so editing one needs no change here. A new outside service does:
 * add its address below, or browsers will block it.
 */
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const INLINE = /<script(?![^>]*\ssrc=)([^>]*)>([\s\S]*?)<\/script>/gi;

/** @param {string[]} pages built HTML */
export function buildPolicy(pages) {
  const hashes = new Set();
  for (const html of pages)
    for (const [, attrs, code] of html.matchAll(INLINE))
      if (!/type="application\/ld\+json"/.test(attrs)) hashes.add(`'sha256-${createHash('sha256').update(code).digest('base64')}'`);

  // Optional services are allowed only when the build uses them.
  const uses = (/** @type {string} */ host) => pages.some((html) => html.includes(host));
  const ga = uses('www.googletagmanager.com');
  const turnstile = uses('challenges.cloudflare.com') ? ['https://challenges.cloudflare.com'] : [];
  const gaHosts = ['https://www.googletagmanager.com', 'https://*.google-analytics.com', 'https://*.analytics.google.com'];

  return Object.entries({
    'default-src': ["'self'"],
    'script-src': ["'self'", ...hashes, ...(ga ? ['https://www.googletagmanager.com'] : []), ...turnstile],
    'style-src': ["'self'", "'unsafe-inline'"], // pages use style="…" for animation delays and layout
    'img-src': ["'self'", 'data:', 'https://i.ytimg.com', ...(ga ? gaHosts : [])],
    'font-src': ["'self'", 'data:'], // Vite inlines the small font subsets
    'connect-src': ["'self'", 'wss://data-stream.binance.vision', ...(ga ? gaHosts : [])],
    'frame-src': ['https://www.youtube-nocookie.com', ...turnstile],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  })
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
}

/** @returns {import('astro').AstroIntegration} */
export default function securityHeaders() {
  return {
    name: 'mbl-security-headers',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const root = fileURLToPath(dir); // the adapter copies these pages to its output after this step
        const files = (await readdir(root, { recursive: true })).filter((f) => f.endsWith('.html'));
        if (!files.length) throw new Error('No built pages found: the security headers would be wrong.');
        const pages = await Promise.all(files.map((f) => readFile(path.join(root, f), 'utf8')));

        const file = fileURLToPath(new URL('../.vercel/output/config.json', import.meta.url));
        const config = JSON.parse(await readFile(file, 'utf8'));
        config.routes.unshift({
          src: '^/.*$',
          headers: {
            'content-security-policy': buildPolicy(pages),
            'strict-transport-security': 'max-age=63072000',
            'x-content-type-options': 'nosniff',
            'x-frame-options': 'DENY',
            'referrer-policy': 'strict-origin-when-cross-origin',
            'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
          },
          continue: true,
        });
        // Artwork keeps its file name when replaced, so browsers check again after a day.
        config.routes.unshift({ src: '^/(?:posters|brands|images|og)/.*$', headers: { 'cache-control': 'public, max-age=86400, stale-while-revalidate=604800' }, continue: true });
        await writeFile(file, JSON.stringify(config, null, '\t'));
        logger.info(`security headers set (${files.length} pages checked)`);
      },
    },
  };
}
