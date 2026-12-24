/**
 * Clicks every outside link on every page (desktop and mobile) and checks where it goes, against the client's list.
 * Requests to other sites are stopped on this computer, so partners are never contacted.
 * Usage: node scripts/test-links.mjs [baseUrl] [--table]   (--table prints every link as Markdown)
 */
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';

const args = process.argv.slice(2);
const base = (args.find((a) => !a.startsWith('--')) || 'http://localhost:4321').replace(/\/$/, '');
const YT = 'https://www.youtube.com/@MarketBreakoutLive';
/** The client's official list. Keep separate from src/config/links.ts: this is what checks it. */
const ACCOUNT = {
  upstox: 'https://infperf.onelink.me/1W2f/98nws57q', // set in the project, not in the client's list
  lemonn: 'https://lemonn.co.in/affiliate-deeplink?data=um2yb4',
  ind: 'https://indmoney.onelink.me/RmHC/8hntpyma',
  elefin: 'https://partners.elefin.com/go/mbl',
  'shark-exchange': 'https://sharkexchange.in/referral?code=MBL',
};
const GENERAL = [YT, `${YT}/videos`, `${YT}?sub_confirmation=1`, 'https://t.me/addlist/P5KUfoiTKA44MDI9'];
const ONLY = { lemonn: ['https://mbl-trading-club.vercel.app/', 'https://mbl-trading-course.vercel.app/'], elefin: ['https://t.me/MBLGoldBot'] };
const PAGES = ['/', '/offers', '/contact', ...Object.keys(ACCOUNT).map((s) => `/partners/${s}`), '/privacy-policy', '/terms-and-conditions', '/disclosures', '/no-such-page'];

let failed = 0, total = 0;
const check = (name, ok, extra = '') => { total++; if (!ok) failed++; if (!ok || !args.includes('--table')) console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  ${extra}`}`); };
const allowed = (slug, url) => GENERAL.includes(url) || /^https:\/\/wa\.me\/917620843618(\?text=[^&]*)?$/.test(url) || (slug && (url === ACCOUNT[slug] || ONLY[slug]?.includes(url)));

const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => existsSync(p));
const browser = await chromium.launch({ executablePath: exe });
const internal = new Set();
const rows = [];

async function audit(path, vp, viewport) {
  const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', hasTouch: vp === 'mobile' });
  const sent = []; // addresses the browser really asked for
  await ctx.route((u) => u.origin !== new URL(base).origin, (route) => {
    if (route.request().isNavigationRequest()) sent.push(route.request().url());
    return route.fulfill({ status: 200, contentType: 'text/html', body: 'stopped' });
  });
  const page = await ctx.newPage();
  await page.goto(base + path, { waitUntil: 'load' });
  const slug = path.startsWith('/partners/') ? path.split('/')[2] : null;
  const where = `${path} ${vp}`;
  const dead = await page.evaluate(() => [...document.querySelectorAll('a')].filter((a) => !a.hidden && !a.closest('[data-form-result],[data-success-modal]') && (!a.getAttribute('href') || a.getAttribute('href') === '#' || /^javascript:/i.test(a.getAttribute('href')))).map((a) => a.outerHTML.slice(0, 120)));
  check(`${where}: no empty or script links`, !dead.length, dead.join());
  check(`${where}: no "coming soon" buttons`, (await page.locator('[data-pending]').count()) === 0);
  const badHash = await page.evaluate(() => [...document.querySelectorAll('a[href^="#"]')].filter((a) => !document.getElementById(a.getAttribute('href').slice(1))).map((a) => a.getAttribute('href')));
  check(`${where}: in-page links have a target`, !badHash.length, badHash.join());
  (await page.locator('a[href^="/"]').evaluateAll((els) => els.map((e) => e.getAttribute('href')))).forEach((h) => internal.add(h));

  // Open what hides links, then click each one that can be reached at this size.
  const links = page.locator('a[href^="http"]');
  let clicked = 0;
  for (let i = 0; i < (await links.count()); i++) {
    const a = links.nth(i);
    const info = await a.evaluate((e) => ({ href: e.href, raw: e.getAttribute('href'), target: e.target, rel: e.rel, drawer: !!e.closest('[data-drawer]'), text: (e.innerText.trim() || e.textContent.trim()).replace(/\s+/g, ' ').replace(/ ?\(opens in a new tab\)/, ''), at: e.dataset.trackLocation || (e.closest('footer') ? 'footer' : e.closest('header') ? 'header' : '') }));
    if (info.drawer && vp === 'mobile' && !(await page.locator('[data-drawer][open]').count())) await page.locator('[data-drawer-open]').click();
    if (!info.drawer && (await page.locator('[data-drawer][open]').count())) await page.keyboard.press('Escape');
    if (!(await a.isVisible())) continue;
    check(`${where}: "${info.text}" is on the client's list for this page`, allowed(slug, info.raw), info.raw);
    check(`${where}: "${info.text}" opens a new tab safely`, info.target === '_blank' && /noopener/.test(info.rel) && /noreferrer/.test(info.rel), info.rel);
    sent.length = 0;
    const popup = ctx.waitForEvent('page', { timeout: 20000 }).catch(() => null);
    await a.click({ timeout: 4000 }).catch((e) => check(`${where}: "${info.text}" can be clicked`, false, e.message.split('\n')[0]));
    const opened = await popup;
    for (let t = 0; t < 100 && !sent.length; t++) await page.waitForTimeout(50);
    check(`${where}: clicking "${info.text}" opens exactly ${info.raw}`, !!opened && sent.length === 1 && sent[0] === info.href, `tab: ${!!opened}, asked for: ${sent.join()}`);
    check(`${where}: page itself stays`, page.url().startsWith(base + path), page.url());
    await opened?.close();
    clicked++;
    rows.push({ path, vp, at: info.at, text: info.text, url: info.raw });
  }
  if (slug) {
    const top = await page.locator('.phero__ctas a').getAttribute('href');
    const step1 = await page.locator('.step').first().locator('a').getAttribute('href');
    const bar = await page.locator('[data-bottom-cta-link]').getAttribute('href');
    check(`${where}: top button, Step 1 and bottom bar all use ${ACCOUNT[slug]}`, [top, step1, bar].every((u) => u === ACCOUNT[slug]), [top, step1, bar].join(' | '));
  }
  check(`${where}: ${clicked} links clicked`, clicked >= 5, String(clicked));
  await ctx.close();
}

const jobs = PAGES.flatMap((p) => [[p, 'desktop', { width: 1440, height: 900 }], [p, 'mobile', { width: 390, height: 844 }]]);
await Promise.all(Array.from({ length: 4 }, async () => { for (let j; (j = jobs.shift()); ) await audit(...j).catch((e) => check(`${j[0]} ${j[1]} finished`, false, e.message.split('\n')[0])); }));
for (const h of internal) {
  const [p, hash] = h.split('#');
  const r = await fetch(base + (p || '/'));
  const html = await r.text();
  check(`Internal link ${h} works`, r.status === 200 && (!hash || html.includes(`id="${hash}"`)), String(r.status));
}
await browser.close();
if (args.includes('--table')) {
  const seen = new Map();
  for (const r of rows) { const k = [r.path, r.at, r.text, r.url].join('|'); seen.set(k, { ...r, vps: [...(seen.get(k)?.vps ?? []), r.vp] }); }
  for (const r of [...seen.values()].sort((a, b) => a.path.localeCompare(b.path))) console.log(`| ${r.path} | ${r.text} (${r.at}) | ${r.url} | ${[...new Set(r.vps)].join(', ')} |`);
}
console.log(`\n${total - failed}/${total} passed`);
process.exit(failed ? 1 : 0);
