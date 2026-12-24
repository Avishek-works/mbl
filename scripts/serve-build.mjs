/**
 * Serves the last `npm run build` locally the way Vercel does (static files + the API function).
 * Handy for tests, which can run several at once: node scripts/serve-build.mjs [port]. Prints the address when ready.
 */
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';

const out = fileURLToPath(new URL('../.vercel/output/', import.meta.url));
const { default: fn } = await import(pathToFileURL(path.join(out, 'functions/_render.func/.vercel/output/server/entry.mjs')).href);
const root = path.join(out, 'static');
// The routes Vercel runs before looking for a file: response headers and redirects.
const { routes } = JSON.parse(readFileSync(path.join(out, 'config.json'), 'utf8'));
const early = routes.slice(0, routes.findIndex((r) => r.handle === 'filesystem'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain', '.webmanifest': 'application/manifest+json' };

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const extra = {};
  for (const r of early) {
    const m = new RegExp(r.src).exec(url.pathname);
    if (!m) continue;
    for (const [k, v] of Object.entries(r.headers ?? {})) extra[k.toLowerCase()] = v.replace(/\$(\d)/g, (_, n) => m[n] ?? '');
    if (r.status && !r.continue) { res.writeHead(r.status, extra); return res.end(); }
  }
  if (/^\/(api\/|_image$)/.test(url.pathname)) {
    // Vercel always adds the visitor's IP; the adapter needs it. Tests pose as other visitors with x-test-ip.
    const reply = await fn.fetch(new Request(url, { method: req.method, headers: { ...req.headers, 'x-forwarded-for': req.headers['x-test-ip'] ?? '127.0.0.1' }, ...(['GET', 'HEAD'].includes(req.method) ? {} : { body: Readable.toWeb(req), duplex: 'half' }) }));
    res.writeHead(reply.status, { ...Object.fromEntries(reply.headers), ...extra });
    return res.end(Buffer.from(await reply.arrayBuffer()));
  }
  const file = path.join(root, decodeURIComponent(url.pathname));
  const hit = file.startsWith(root) && [file, `${file}.html`, path.join(file, 'index.html')].find((f) => existsSync(f) && statSync(f).isFile());
  const send = hit || path.join(root, '404.html');
  res.writeHead(hit ? 200 : 404, { ...extra, 'content-type': TYPES[path.extname(send)] ?? 'application/octet-stream' });
  createReadStream(send).pipe(res);
});
server.listen(Number(process.argv[2] ?? 0), '127.0.0.1', () => console.log(`Ready http://localhost:${server.address().port}`));
