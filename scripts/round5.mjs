/**
 * Round 5 responsive/technical matrix. node scripts/round5.mjs [baseUrl]
 * Chromium viewport emulation (desktop / tablet / Android / iPhone-sized, touch + mobile UA for phones).
 * NOTE: WebKit/Safari itself is not available here — iOS rows are Chromium emulation of iPhone viewports only.
 */
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';

const base = (process.argv[2] || 'http://localhost:4321').replace(/\/$/, '');
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => existsSync(p));
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const V = [
  ['laptop 1366x768', 1366, 768], ['desktop 1440x900', 1440, 900], ['desktop 1920x1080', 1920, 1080],
  ['tablet 768x1024', 768, 1024, 'touch'], ['tablet 820x1180', 820, 1180, 'touch'], ['tablet 1024x768', 1024, 768, 'touch'],
  ['android 360x800', 360, 800, 'touch'], ['android 375x812', 375, 812, 'touch'], ['android 393x873', 393, 873, 'touch'], ['android 412x915', 412, 915, 'touch'],
  ['iphone SE 375x667', 375, 667, 'ios'], ['iphone 390x844', 390, 844, 'ios'], ['iphone 393x852', 393, 852, 'ios'], ['iphone Max 430x932', 430, 932, 'ios'],
];
const PAGES = ['/', '/offers', '/partners/lemonn', '/partners/ind', '/partners/elefin', '/partners/shark-exchange', '/contact', '/privacy-policy', '/disclosures', '/terms-and-conditions'];

const browser = await chromium.launch({ executablePath: exe });
let fails = 0, checks = 0;
const issues = [];
const heights = {};
function bad(msg) { fails++; issues.push(msg); console.log('FAIL', msg); }

for (const [name, w, h, kind] of V) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h },
    hasTouch: !!kind, isMobile: kind === 'touch' || kind === 'ios', deviceScaleFactor: kind ? 3 : 1,
    ...(kind === 'ios' ? { userAgent: IPHONE_UA } : {}),
    reducedMotion: 'reduce',
  });
  for (const path of PAGES) {
    const page = await ctx.newPage();
    const errs = [], failed = [];
    page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
    page.on('requestfailed', (r) => { const f = r.failure()?.errorText ?? ''; if (!/ABORTED/.test(f)) failed.push(`${r.url()} ${f}`); });
    page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('/favicon')) failed.push(`${r.status()} ${r.url()}`); });
    await page.addInitScript(() => { window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
    await page.goto(base + path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
    // scroll through to load lazy images
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } window.scrollTo(0, 0); });
    const tag = `[${name}] ${path}`;
    const r = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const bar = document.querySelector('[data-bottom-cta]');
      const br = bar?.getBoundingClientRect();
      const fixed = [...document.querySelectorAll('body *')].filter((e) => { const s = getComputedStyle(e); return (s.position === 'fixed') && s.display !== 'none' && s.visibility !== 'hidden' && e.getClientRects().length && !e.closest('dialog:not([open])') && !e.hidden && e.getBoundingClientRect().width > 0; }).map((e) => ({ c: e.className?.toString().slice(0, 30), r: e.getBoundingClientRect().toJSON() }));
      const imgs = [...document.querySelectorAll('img')].filter((i) => i.complete && i.naturalWidth === 0 && !i.hidden).map((i) => i.src);
      const small = [...document.querySelectorAll('a[href],button,summary')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && b.height && b.height < 40 && !e.closest('.sr-only') && getComputedStyle(e).visibility !== 'hidden' && !e.closest('p, li > a:only-child, .prose') ; }).length;
      return {
        overflow: document.documentElement.scrollWidth - innerWidth, vw, scrollH: document.documentElement.scrollHeight,
        bar: br ? { x: br.x, w: br.width, h: br.height, bottom: innerHeight - br.bottom, pos: getComputedStyle(bar).position } : null,
        fab: !!document.querySelector('[data-wa-fab], .wa-fab'),
        offerHelp: /offer help/i.test(document.body.innerText),
        partnerWord: /\bpartners?\b/i.test(document.body.innerText),
        feedMsg: /feed not connected/i.test(document.body.innerText),
        hours: /Monday – Friday: 9:00 AM – 9:00 PM IST/.test(document.body.innerText),
        padBottom: parseFloat(getComputedStyle(document.body).paddingBottom),
        fixed, imgs, small, cls: window.__cls || 0,
        gridBg: !!document.querySelector('.gridlines'),
      };
    });
    checks++;
    if (r.overflow > 0) bad(`${tag} horizontal overflow ${r.overflow}px`);
    if (path !== '/404') {
      if (!r.bar) bad(`${tag} bottom bar missing`);
      else {
        if (r.bar.pos !== 'fixed') bad(`${tag} bar not fixed`);
        if (Math.abs(r.bar.w - r.vw) > 1 || r.bar.x !== 0) bad(`${tag} bar not full width (${r.bar.w} vs ${r.vw})`);
        if (r.bar.h > 56) bad(`${tag} bar too tall ${r.bar.h}`);
        if (r.bar.bottom !== 0) bad(`${tag} bar not at bottom`);
        if (r.padBottom < r.bar.h - 1) bad(`${tag} page padding ${r.padBottom} < bar ${r.bar.h}`);
      }
    }
    if (r.fab) bad(`${tag} floating WhatsApp present`);
    if (r.offerHelp) bad(`${tag} "Offer help" text present`);
    if (r.partnerWord) bad(`${tag} word "partner" visible`);
    if (r.feedMsg) bad(`${tag} technical feed message visible`);
    if (r.gridBg) bad(`${tag} grid background present`);
    if (path === '/contact' && !r.hours) bad(`${tag} support hours missing`);
    if (r.imgs.length) bad(`${tag} broken images ${r.imgs.join(',')}`);
    if (path === '/' && r.cls > 0.1) bad(`${tag} CLS ${r.cls.toFixed(3)}`);
    // overlapping fixed controls (header vs bar excluded by geometry; flag any intersection between visible fixed boxes)
    const bx = r.fixed;
    for (let i = 0; i < bx.length; i++) for (let j = i + 1; j < bx.length; j++) {
      const a = bx[i].r, b = bx[j].r;
      const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left), iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      const contains = (p, q) => p.left <= q.left && p.right >= q.right && p.top <= q.top && p.bottom >= q.bottom;
      if (ix > 2 && iy > 2 && !contains(a, b) && !contains(b, a)) bad(`${tag} fixed overlap ${bx[i].c} / ${bx[j].c}`);
    }
    const real = errs.filter((e) => !/Failed to load resource.*404/.test(e) && !/WebSocket/.test(e));
    if (real.length) bad(`${tag} console: ${real[0].slice(0, 140)}`);
    const nf = failed.filter((f) => !/binance|data-stream/.test(f));
    if (nf.length) bad(`${tag} network: ${nf[0].slice(0, 140)}`);
    if (name.startsWith('android 360') || name.startsWith('desktop 1440')) heights[`${name} ${path}`] = r.scrollH;
    await page.close();
  }
  await ctx.close();
  console.log('done', name);
}
await browser.close();
console.log(`\n${V.length} viewports × ${PAGES.length} pages = ${checks} page-views, ${fails} issues`);
console.log('Page heights (px):', JSON.stringify(heights));
process.exit(fails ? 1 : 0);
