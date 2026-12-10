/**
 * Dev helper: screenshot individual sections.
 * node scripts/shot.mjs <url> <width> <selector> [selector…]
 */
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';

const [url, width, ...selectors] = process.argv.slice(2);
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => existsSync(p));
await mkdir('qa-output/shots', { recursive: true });
const browser = await chromium.launch({ executablePath: exe });
const w = Number(width) || 1440;
const page = await browser.newPage({ viewport: { width: w, height: w < 600 ? 844 : 900 }, reducedMotion: 'reduce' });
await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(() => document.querySelectorAll('[data-reveal],[data-draw]').forEach((el) => el.classList.add('is-in')));
await page.waitForTimeout(300);
let i = 0;
for (const sel of selectors) {
  const el = sel === 'viewport' ? null : page.locator(sel).first();
  const name = `qa-output/shots/${w}-${String(i++).padStart(2, '0')}-${sel.replace(/[^a-z0-9]+/gi, '_')}.png`;
  if (el) {
    await el.scrollIntoViewIfNeeded();
    await el.screenshot({ path: name });
  } else await page.screenshot({ path: name });
  console.log(name);
}
await browser.close();
