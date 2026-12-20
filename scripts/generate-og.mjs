/**
 * Generates Open Graph images (1200×630) and PNG app icons from HTML using the
 * brand fonts. Re-run after changing partner names/headlines: npm run og
 */
import { chromium } from 'playwright-core';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = process.cwd();
const font = (p) => pathToFileURL(path.join(root, 'node_modules', p)).href;
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => existsSync(p));

const css = `
@font-face{font-family:'MR';src:url('${font('@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2')}');font-weight:200 800}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#101010;color:#F5F5F5;font-family:MR;overflow:hidden;position:relative}
.grid{position:absolute;inset:0;background-image:linear-gradient(to right,rgba(245,245,245,.05) 1px,transparent 1px);background-size:200px 100%}
.glow{position:absolute;inset:0;background:radial-gradient(50% 70% at 85% 20%,var(--g),transparent 70%)}
.top{position:absolute;left:72px;top:64px;display:flex;align-items:center;gap:16px}
.name{font-family:MR;font-weight:800;font-size:30px}
.live{font-family:MR;font-weight:700;font-size:13px;letter-spacing:.25em;color:#A5A5A5}
.eyebrow{position:absolute;left:72px;top:200px;font-family:MR;font-weight:700;font-size:24px;letter-spacing:.02em;color:#A5A5A5}
h1{position:absolute;left:72px;top:236px;width:900px;font-family:MR;font-weight:800;font-weight:500;font-size:80px;line-height:1.05;letter-spacing:-.025em}
h1 em{color:#EE5A61;font-style:normal}
.foot{position:absolute;left:72px;right:72px;bottom:60px;display:flex;justify-content:space-between;font-family:MR;font-weight:700;font-size:20px;letter-spacing:.02em;color:#A5A5A5;border-top:1px solid rgba(241,240,236,.15);padding-top:18px}
svg.chart{position:absolute;left:0;right:0;bottom:110px;width:100%;height:170px}
`;
const mark = `<svg width="52" height="52" viewBox="0 0 40 40"><rect x=".75" y=".75" width="38.5" height="38.5" fill="none" stroke="#F5F5F5" stroke-opacity=".35"/><line x1="5" y1="17" x2="35" y2="17" stroke="#A5A5A5" stroke-dasharray="2 2.2"/><polyline points="5,29 10,23.5 14,26.5 19,21 23,25 27.5,19.5 33.5,8.5" fill="none" stroke="#F5F5F5" stroke-width="1.6" stroke-linejoin="round"/><circle cx="33.5" cy="8.5" r="2.3" fill="#DC3038"/></svg>`;
const chart = `<svg class="chart" viewBox="0 0 1200 170" preserveAspectRatio="none"><line x1="0" y1="80" x2="1200" y2="80" stroke="rgba(241,240,236,.25)" stroke-dasharray="3 6"/><polyline fill="none" stroke="#16A36A" stroke-opacity=".7" stroke-width="1.5" points="0,130 60,112 110,124 170,100 230,118 290,95 350,120 410,104 470,126 530,98 590,112 650,92 710,116 770,100 830,88 860,60 900,70 950,40 1000,52 1060,22 1120,30 1200,8"/><circle cx="850" cy="80" r="4" fill="#DC3038"/></svg>`;

const pages = [
  { file: 'default', eyebrow: 'Live Indian market sessions · Free community', title: 'Exclusive trading <em>offers</em> for you.', g: 'rgba(22,163,106,.16)', foot: ['marketbreakoutlive', 'Offers · Live · Community'] },
  { file: 'lemonn', eyebrow: 'Indian Markets Partner · LEMONN × MBL', title: 'Make your next market move <em>count.</em>', g: 'rgba(220,48,56,.18)', foot: ['Offers · VIP Trading Club', 'Terms apply'] },
  { file: 'ind', eyebrow: 'Indian Markets Partner · IND Money × MBL', title: 'Open your account. <em>Claim your benefits.</em>', g: 'rgba(220,48,56,.18)', foot: ['MBL community benefits', 'Terms apply'] },
  { file: 'elefin', eyebrow: 'Gold & Crypto Partner · ELEFIN × MBL', title: 'Explore a world <em>beyond the markets.</em>', g: 'rgba(22,163,106,.16)', foot: ['Gold · BTC · VIP Club', 'Risk & terms apply'] },
  { file: 'shark-exchange', eyebrow: 'Gold & Crypto Partner · SHARK EXCHANGE × MBL', title: 'Make your <em>first move.</em>', g: 'rgba(22,163,106,.16)', foot: ['First-trade benefits', 'Risk & terms apply'] },
  { file: 'offers', eyebrow: 'Offers & Giveaways', title: 'Exclusive offers for <em>Indian traders.</em>', g: 'rgba(22,163,106,.16)', foot: ['Current offers · Past giveaways', 'marketbreakoutlive'] },
  { file: 'contact', eyebrow: 'Contact', title: 'Talk to the <em>MBL desk.</em>', g: 'rgba(22,163,106,.16)', foot: ['WhatsApp · Telegram · YouTube', 'marketbreakoutlive'] },
];

await mkdir('public/og', { recursive: true });
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const p of pages) {
  mkdirSync('qa-output', { recursive: true });
  const tmp = path.join(root, 'qa-output', 'og-tmp.html');
  writeFileSync(
    tmp,
    `<html><head><style>${css}</style></head><body style="--g:${p.g}"><div class="grid"></div><div class="glow"></div>${chart}
    <div class="top">${mark}<div><div class="name">Market Breakout</div><div class="live">● LIVE</div></div></div>
    <div class="eyebrow">${p.eyebrow}</div><h1>${p.title}</h1>
    <div class="foot"><span>${p.foot[0]}</span><span>${p.foot[1]}</span></div></body></html>`,
  );
  await page.goto(pathToFileURL(tmp).href, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `public/og/${p.file}.png` });
  console.log('og', p.file);
}

// App icons from favicon.svg
const svg = readFileSync('public/favicon.svg', 'utf8');
for (const [name, size] of [['favicon-32.png', 32], ['apple-touch-icon.png', 180], ['icon-512.png', 512]]) {
  const ip = await browser.newPage({ viewport: { width: size, height: size } });
  await ip.setContent(`<html><body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await ip.screenshot({ path: `public/${name}`, omitBackground: true });
  await ip.close();
  console.log('icon', name);
}
await browser.close();
