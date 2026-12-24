/**
 * QA harness — screenshots every page at common viewports and reports:
 * console errors, failed requests, horizontal overflow, broken internal links,
 * missing alt text, heading order and basic meta.
 *
 * Usage: start the site (npm run preview), then:
 *   node scripts/qa.mjs [baseUrl] [--pages=/,/contact] [--vp=desktop,mobile] [--full]
 * Uses the locally installed Chrome / Edge via playwright-core.
 */
import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const args = process.argv.slice(2);
const base = (args.find((a) => !a.startsWith('--')) || 'http://localhost:4321').replace(/\/$/, '');
const opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];
const full = args.includes('--full');

const ALL_PAGES = [
  '/',
  '/offers',
  '/contact',
  '/partners/upstox',
  '/partners/lemonn',
  '/partners/ind',
  '/partners/elefin',
  '/partners/shark-exchange',
  '/privacy-policy',
  '/terms-and-conditions',
  '/disclosures',
  '/404',
];
const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  laptop: { width: 1280, height: 800 },
  tablet: { width: 768, height: 1024 },
  phone430: { width: 430, height: 932 },
  phone375: { width: 375, height: 812 },
  mobile: { width: 390, height: 844 },
  small: { width: 360, height: 740 },
};

const pages = opt('pages') ? opt('pages').split(',') : ALL_PAGES;
const vps = opt('vp') ? opt('vp').split(',') : Object.keys(VIEWPORTS);

const exe = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => existsSync(p));

await mkdir('qa-output', { recursive: true });
const browser = await chromium.launch({ executablePath: exe, headless: true });
const report = [];
const linkSet = new Set();

for (const vpName of vps) {
  const ctx = await browser.newContext({ viewport: VIEWPORTS[vpName], deviceScaleFactor: 1, reducedMotion: 'reduce' });
  for (const path of pages) {
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('requestfailed', (r) => {
      const u = r.url();
      if (!u.includes('i.ytimg.com')) errors.push(`requestfailed: ${u} ${r.failure()?.errorText}`);
    });
    page.on('response', (r) => {
      if (r.status() >= 400 && r.url().startsWith(base) && !r.url().endsWith('/404')) errors.push(`HTTP ${r.status()}: ${r.url()}`);
    });
    await page.goto(base + path, { waitUntil: 'networkidle' });
    // reveal everything for screenshots
    await page.evaluate(() => document.querySelectorAll('[data-reveal],[data-draw],[data-reveal-group]').forEach((el) => el.classList.add('is-in')));
    await page.waitForTimeout(250);

    const info = await page.evaluate(() => {
      const de = document.documentElement;
      const overflowX = de.scrollWidth > window.innerWidth + 1;
      const wide = [];
      if (overflowX) {
        document.querySelectorAll('body *').forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.right > window.innerWidth + 1 && r.width > 0) {
            const cs = getComputedStyle(el);
            if (cs.position !== 'fixed') wide.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} right=${Math.round(r.right)}`);
          }
        });
      }
      const imgsNoAlt = [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt')).length;
      const h1s = document.querySelectorAll('h1').length;
      const headings = [...document.querySelectorAll('h1,h2,h3,h4')].map((h) => Number(h.tagName[1]));
      let skips = 0;
      for (let i = 1; i < headings.length; i++) if (headings[i] - headings[i - 1] > 1) skips++;
      const links = [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'));
      const smallTargets = [...document.querySelectorAll('a, button, input, select, textarea')]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && (r.height < 24 || r.width < 24) && !el.closest('.hp-field') && !el.closest('p, li span') ;
        })
        .map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}(${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)})`)
        .slice(0, 8);
      return {
        title: document.title,
        desc: document.querySelector('meta[name=description]')?.content?.length ?? 0,
        canonical: document.querySelector('link[rel=canonical]')?.href,
        overflowX,
        wide: wide.slice(0, 6),
        imgsNoAlt,
        h1s,
        skips,
        links,
        smallTargets,
      };
    });
    info.links.forEach((l) => l && l.startsWith('/') && linkSet.add(l.split('#')[0] || '/'));
    const name = `${vpName}${path.replace(/\//g, '_') || '_home'}`;
    await page.screenshot({ path: `qa-output/${name}.png`, fullPage: full });
    report.push({ vp: vpName, path, errors, ...info, links: undefined });
    await page.close();
  }
  await ctx.close();
}

// Internal link check
const ctx = await browser.newContext();
const broken = [];
for (const l of linkSet) {
  const r = await ctx.request.get(base + l);
  if (r.status() >= 400) broken.push(`${l} → ${r.status()}`);
}
await browser.close();

const issues = report.filter((r) => r.errors.length || r.overflowX || r.imgsNoAlt || r.h1s !== 1 || r.skips);
console.log(`Checked ${report.length} page-views. Internal links: ${linkSet.size}, broken: ${broken.length}`);
broken.forEach((b) => console.log('  BROKEN', b));
for (const r of issues) {
  console.log(`\n[${r.vp}] ${r.path}`);
  if (r.errors.length) console.log('  errors:', r.errors.slice(0, 6));
  if (r.overflowX) console.log('  OVERFLOW-X:', r.wide);
  if (r.imgsNoAlt) console.log('  imgs without alt:', r.imgsNoAlt);
  if (r.h1s !== 1) console.log('  h1 count:', r.h1s);
  if (r.skips) console.log('  heading level skips:', r.skips);
}
const small = report.filter((r) => r.smallTargets.length && (r.vp === 'mobile' || r.vp === 'small' || r.vp === 'phone430'));
small.slice(0, 4).forEach((r) => console.log(`\n[small targets ${r.vp}] ${r.path}:`, r.smallTargets));
await writeFile('qa-output/report.json', JSON.stringify(report, null, 2));
