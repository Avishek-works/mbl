/**
 * Project knowledge graph for coding agents. No dependencies, runs in well under a second.
 *   npm run graph                         rewrite docs/GRAPH.md
 *   node scripts/graph.mjs <file…>        print one file's neighbours + every page it affects
 * Edges: imports, fetch('/api/…') calls, data-* DOM hooks (script ↔ markup), env variables.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'src');
const slash = (p) => p.replaceAll('\\', '/');
const id = (abs) => slash(path.relative(src, abs));

/** Purpose lines for files that have no usable header comment. */
const PURPOSE = {
  'components/Header.astro': 'Site header: nav, brand dropdowns, live pill, IST clock, mobile drawer',
  'components/Footer.astro': 'Site footer: nav, contact, socials, risk disclosure',
  'components/MediaModal.astro': 'Lightbox <dialog>, opened by openMedia() in scripts/ui.ts',
  'components/SuccessModal.astro': 'Form success <dialog>, opened by openSuccess() in scripts/ui.ts',
  'components/home/HighlightsGallery.astro': 'Photo/video highlights gallery from data/highlights.ts',
  'components/partner/PartnerHero.astro': 'Partner page hero',
  'components/partner/Disclosures.astro': 'Partner risk lines (visible) + full disclosures (expandable)',
  'layouts/BaseLayout.astro': 'HTML shell for every page: head/SEO, GA4, header, footer, modals, main.ts',
  'layouts/LegalLayout.astro': 'Shell for the legal pages',
  'lib/seo.ts': 'JSON-LD builders and absolute URLs',
  'lib/text.ts': 'rich() / plain() / escapeHtml(): *gold* and [[TBC]] content markup',
  'lib/market/index.ts': 'Server market snapshot: provider choice, cache, last-good values',
  'lib/market/types.ts': 'Market data types',
  'pages/404.astro': 'Not-found page',
  'pages/contact.astro': 'Contact channels + contact form',
  'pages/disclosures.astro': 'Legal: disclosures',
  'pages/index.astro': 'Home page',
  'pages/privacy-policy.astro': 'Legal: privacy policy',
  'pages/terms-and-conditions.astro': 'Legal: terms',
  'pages/robots.txt.ts': 'robots.txt',
  'pages/sitemap.xml.ts': 'sitemap.xml (route list is hand-written)',
  'pages/api/form-token.ts': 'GET signed anti-spam token',
  'pages/api/market.ts': 'GET market snapshot + session state',
  'pages/api/submit.ts': 'POST form submission: origin, rate limit, honeypot, token, validate, store',
  'data/campaigns.ts': 'CAMPAIGNS: offers & giveaways content',
  'data/highlights.ts': 'HIGHLIGHTS: gallery content',
  'config/links.ts': 'All outbound links, WhatsApp number, PARTNER_LINKS',
  'config/partners.ts': 'PARTNERS: all partner-page content + types',
};

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : /\.(astro|ts|css)$/.test(e.name) ? [p] : [];
  });

function purpose(file, text) {
  if (PURPOSE[file]) return PURPOSE[file];
  const block = text.match(/\/\*\*?([\s\S]*?)\*\//);
  if (!block || block.index > 1200) return '';
  const line = block[1].split('\n').map((l) => l.replace(/^\s*\*?\s?/, '').trim()).filter((l) => /[a-z]/i.test(l)).join(' ');
  const first = line.split(/(?<=[.!?])\s|\s•|\s-\s/)[0].replace(/[.:]$/, '');
  return first.length > 120 ? `${first.slice(0, 117)}…` : first;
}

const resolveImport = (from, spec) => {
  const base = spec.startsWith('@/') ? path.join(src, spec.slice(2)) : path.resolve(path.dirname(from), spec);
  return [base, `${base}.ts`, path.join(base, 'index.ts')].find((p) => /\.(astro|ts|css)$/.test(p) && existsSync(p));
};

const nodes = new Map();
for (const abs of walk(src).sort()) {
  const text = readFileSync(abs, 'utf8');
  const node = { file: id(abs), text, lines: text.split('\n').length, out: new Set(), in: new Set(), api: new Set(), env: new Set() };
  for (const m of text.matchAll(/(?:\bfrom\s+|\bimport\s*\(?\s*)['"]((?:\.|@\/)[^'"]+)['"]/g)) {
    const target = resolveImport(abs, m[1]);
    if (target) node.out.add(id(target));
  }
  for (const m of text.matchAll(/fetch\(\s*['"`](\/api\/[\w-]+)/g)) node.api.add(`pages${m[1]}.ts`);
  for (const m of text.matchAll(/\benv\(\s*'([A-Z0-9_]+)'|import\.meta\.env\.(PUBLIC_\w+)/g)) node.env.add(m[1] ?? m[2]);
  node.purpose = purpose(node.file, text);
  nodes.set(node.file, node);
}
for (const n of nodes.values()) for (const t of n.out) nodes.get(t)?.in.add(n.file);

/** data-* attributes a browser script selects, and the markup files that carry them. */
const camelToKebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const markup = [...nodes.values()].filter((n) => n.file.endsWith('.astro'));
const hooks = new Map();
for (const n of nodes.values()) {
  if (!n.file.startsWith('scripts/')) continue;
  const attrs = new Set([...n.text.matchAll(/\[(data-[a-z-]+)/g)].map((m) => m[1]));
  for (const m of n.text.matchAll(/\.dataset\.([a-zA-Z]+)/g)) attrs.add(`data-${camelToKebab(m[1])}`);
  const users = markup.map((a) => [a.file, [...attrs].filter((h) => new RegExp(`${h}(?![\\w-])`).test(a.text))]).filter(([, h]) => h.length);
  hooks.set(n.file, users);
}

function impact(file) {
  const seen = new Set([file]);
  const queue = [file];
  while (queue.length) {
    const cur = queue.pop();
    const next = [...nodes.get(cur).in, ...[...nodes.values()].filter((n) => n.api.has(cur)).map((n) => n.file)];
    for (const f of next) if (!seen.has(f)) seen.add(f), queue.push(f);
  }
  return [...seen].filter((f) => f.startsWith('pages/') && f !== file).sort();
}

const short = (f) => f.replace(/\.(astro|ts)$/, '');
const list = (it) => [...it].map(short).sort().join(', ');

const args = process.argv.slice(2);
if (args.length) {
  for (const a of args) {
    const q = slash(a).replace(/^.*\bsrc\//, '');
    const hits = nodes.has(q) ? [q] : [...nodes.keys()].filter((f) => f.toLowerCase().includes(q.toLowerCase()));
    if (!hits.length) console.log(`No file in src/ matches "${a}"`), (process.exitCode = 1);
    for (const f of hits) {
      const n = nodes.get(f);
      const dom = f.startsWith('scripts/')
        ? hooks.get(f).map(([file, h]) => `${short(file)} (${h.join(' ')})`)
        : [...hooks].flatMap(([s, us]) => us.filter(([file]) => file === f).map(([, h]) => `${short(s)} (${h.join(' ')})`));
      console.log(`\nsrc/${f} · ${n.lines} lines · ${n.purpose}`);
      if (n.out.size) console.log(`  imports:  ${list(n.out)}`);
      if (n.in.size) console.log(`  used by:  ${list(n.in)}`);
      if (n.api.size) console.log(`  calls:    ${list(n.api)}`);
      if (n.env.size) console.log(`  env:      ${[...n.env].join(', ')}`);
      if (dom.length) console.log(`  DOM hooks: ${dom.join('; ')}`);
      const pages = impact(f);
      if (pages.length) console.log(`  affects:  ${list(pages)}`);
    }
  }
} else {
  const groups = Map.groupBy(nodes.values(), (n) => path.posix.dirname(n.file));
  const out = [
    '# Code graph',
    '',
    'Generated by `npm run graph`. Do not edit by hand. All paths are under `src/`; `(n)` = line count; `→` = imports; `⇢` = calls API.',
    'Extensions are dropped after `→`. For reverse dependencies and affected pages: `node scripts/graph.mjs <file>`.',
  ];
  for (const [dir, items] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    out.push('', `## ${dir}/`);
    for (const n of items) {
      out.push(
        `- **${path.posix.basename(n.file)}** (${n.lines}) ${n.purpose}` +
          (n.out.size ? ` → ${list(n.out)}` : '') +
          (n.api.size ? ` ⇢ ${list(n.api)}` : ''),
      );
    }
  }
  out.push('', '## DOM hooks (script ↔ markup)', 'Not visible in imports: renaming a `data-*` attribute on one side can break the other. Matched by attribute name, so generic names (e.g. `data-label`) may over-link; query the file for the exact attributes.');
  for (const [s, users] of hooks) if (users.length) out.push(`- **${s}** ↔ ${list(users.map(([f]) => f))}`);
  out.push('', '## Environment variables');
  const env = new Map();
  for (const n of nodes.values()) for (const e of n.env) env.set(e, [...(env.get(e) ?? []), n.file]);
  for (const [e, files] of [...env].sort(([a], [b]) => a.localeCompare(b))) out.push(`- \`${e}\`: ${list(files)}`);
  mkdirSync(path.join(root, 'docs'), { recursive: true });
  writeFileSync(path.join(root, 'docs/GRAPH.md'), `${out.join('\n')}\n`);
  console.log(`docs/GRAPH.md: ${nodes.size} files, ${[...nodes.values()].reduce((s, n) => s + n.out.size, 0)} import edges`);
}
