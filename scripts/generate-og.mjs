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
@font-face{font-family:'CG';src:url('${font('@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-normal.woff2')}')}
@font-face{font-family:'CG';font-style:italic;src:url('${font('@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-italic.woff2')}')}
@font-face{font-family:'MR';src:url('${font('@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2')}');font-weight:200 800}
@font-face{font-family:'PM';src:url('${font('@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2')}')}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#101112;color:#F1F0EC;font-family:MR;overflow:hidden;position:relative}
.grid{position:absolute;inset:0;background-image:linear-gradient(to right,rgba(241,240,236,.06) 1px,transparent 1px);background-size:200px 100%}
.glow{position:absolute;inset:0;background:radial-gradient(50% 70% at 85% 20%,var(--g),transparent 70%)}
.frame{position:absolute;inset:22px;border:1px solid rgba(185,154,107,.35)}
.top{position:absolute;left:72px;top:64px;display:flex;align-items:center;gap:16px}
.name{font-family:CG;font-size:30px}
.live{font-family:PM;font-size:13px;letter-spacing:.3em;color:#9CA3AF}
.eyebrow{position:absolute;left:72px;top:200px;font-family:PM;font-size:16px;letter-spacing:.2em;text-transform:uppercase;color:#B99A6B}
h1{position:absolute;left:72px;top:236px;width:900px;font-family:CG;font-weight:500;font-size:92px;line-height:.98;letter-spacing:-.01em}
h1 em{color:#D9CDB6}
.foot{position:absolute;left:72px;right:72px;bottom:60px;display:flex;justify-content:space-between;font-family:PM;font-size:14px;letter-spacing:.16em;text-transform:uppercase;color:#9CA3AF;border-top:1px solid rgba(241,240,236,.15);padding-top:18px}
svg.chart{position:absolute;left:0;right:0;bottom:110px;width:100%;height:170px}
`;
const mark = `<svg width="52" height="52" viewBox="0 0 40 40"><rect x=".75" y=".75" width="38.5" height="38.5" fill="none" stroke="#F1F0EC" stroke-opacity=".35"/><line x1="5" y1="17" x2="35" y2="17" stroke="#B99A6B" stroke-dasharray="2 2.2"/><polyline points="5,29 10,23.5 14,26.5 19,21 23,25 27.5,19.5 33.5,8.5" fill="none" stroke="#F1F0EC" stroke-width="1.6" stroke-linejoin="round"/><circle cx="33.5" cy="8.5" r="2.3" fill="#C83B3B"/></svg>`;
const chart = `<svg class="chart" viewBox="0 0 1200 170" preserveAspectRatio="none"><line x1="0" y1="80" x2="1200" y2="80" stroke="rgba(241,240,236,.25)" stroke-dasharray="3 6"/><polyline fill="none" stroke="#D9CDB6" stroke-opacity=".6" stroke-width="1.5" points="0,130 60,112 110,124 170,100 230,118 290,95 350,120 410,104 470,126 530,98 590,112 650,92 710,116 770,100 830,88 860,60 900,70 950,40 1000,52 1060,22 1120,30 1200,8"/><circle cx="850" cy="80" r="4" fill="#C83B3B"/></svg>`;

const pages = [
  { file: 'default', eyebrow: 'Live Indian market sessions', title: 'Read the market.<br><em>Move together.</em>', g: 'rgba(185,154,107,.14)', foot: ['marketbreakoutlive', 'Ankit Jain · Srujan'] },
  { file: 'lemonn', eyebrow: 'Indian Markets Partner · LEMONN × MBL', title: 'Make your next market move <em>count.</em>', g: 'rgba(200,59,59,.16)', foot: ['Offers · VIP Trading Club', 'Terms apply'] },
  { file: 'ind', eyebrow: 'Indian Markets Partner · IND × MBL', title: 'Open. Participate. <em>Unlock.</em>', g: 'rgba(200,59,59,.16)', foot: ['MBL community benefits', 'Terms apply'] },
  { file: 'elefin', eyebrow: 'Gold & Crypto Partner · ELEFIN × MBL', title: 'Explore a world <em>beyond the markets.</em>', g: 'rgba(185,154,107,.22)', foot: ['Gold · BTC · VIP Club', 'Risk & terms apply'] },
  { file: 'shark-exchange', eyebrow: 'Gold & Crypto Partner · SHARK EXCHANGE × MBL', title: 'Make your <em>first move.</em>', g: 'rgba(185,154,107,.22)', foot: ['First-trade benefits', 'Risk & terms apply'] },
  { file: 'our-journey', eyebrow: 'Our Journey · Ankit Jain & Srujan', title: 'The story behind <em>the breakout.</em>', g: 'rgba(185,154,107,.14)', foot: ['Market Breakout Live', 'Discipline · Learning · Community'] },
  { file: 'contact', eyebrow: 'Contact', title: 'Talk to the <em>MBL desk.</em>', g: 'rgba(185,154,107,.14)', foot: ['WhatsApp · Telegram · YouTube', 'marketbreakoutlive'] },
];

await mkdir('public/og', { recursive: true });
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const p of pages) {
  mkdirSync('qa-output', { recursive: true });
  const tmp = path.join(root, 'qa-output', 'og-tmp.html');
  writeFileSync(
    tmp,
    `<html><head><style>${css}</style></head><body style="--g:${p.g}"><div class="grid"></div><div class="glow"></div>${chart}<div class="frame"></div>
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
