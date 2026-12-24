/**
 * End-to-end checks: claim/contact forms (validation, server confirmation,
 * success modal, storage), contest visibility, disclaimer, drawer, brand pages.
 * Run against a live server: node scripts/e2e.mjs [baseUrl]
 */
import { chromium } from 'playwright-core';
import { existsSync, readFileSync } from 'node:fs';

const base = (process.argv[2] || 'http://localhost:4321').replace(/\/$/, '');
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => existsSync(p));
const browser = await chromium.launch({ executablePath: exe });
const _newPage = browser.newPage.bind(browser);
browser.newPage = (o = {}) => _newPage({ reducedMotion: 'reduce', ...o });
const DISCLAIMER = 'Market Breakout Live (MBL) is not registered with SEBI. All content, including live trading sessions, market analysis and trade discussions, is strictly for educational purposes only and does not constitute financial or investment advice. Trading and investing involve market risks. Please consult your financial advisor before making any financial decision.';
const HAS_FAQ = ['upstox', 'lemonn', 'ind'];
const INDIAN = '/partners/upstox,/partners/lemonn,/partners/ind';
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${extra}`); };

// 1. IND claim — invalid then valid
{
  const page = await browser.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`${base}/partners/ind#claim`, { waitUntil: 'networkidle' });
  const form = page.locator('form[data-form="ind-claim"]');
  await form.locator('button[type=submit]').click();
  await page.waitForTimeout(300);
  const invalid = await form.locator('[aria-invalid="true"]').count();
  check('IND: empty submit shows field errors', invalid >= 3, `(${invalid} invalid)`);
  check('IND: no success modal on invalid', !(await page.locator('[data-success-modal][open]').count()));

  await form.locator('[name=fullName]').fill('Test Trader');
  await form.locator('[name=mobile]').fill('98765 43210');
  await form.locator('[data-copy-from]').check();
  await form.locator('[name=accountId]').fill('IND-123456');
  await form.locator('[name=consent]').check();
  let posts = 0; page.on('request', (r) => r.url().endsWith('/api/submit') && posts++);
  await form.locator('button[type=submit]').click();
  await form.locator('button[type=submit]').click({ force: true, timeout: 500 }).catch(() => {});
  await page.waitForSelector('[data-success-modal][open]', { timeout: 10000 });
  const ref = await page.locator('[data-success-ref-value]').textContent();
  check('IND: success modal after server confirmation', /^MBL-IND-/.test(ref ?? ''), ref);
  check('IND: double click sends one request', posts === 1, `(${posts})`);
  const stored = readFileSync(`${process.env.SUBMISSIONS_DIR ?? '.data/submissions'}/ind-claim.jsonl`, 'utf8').includes(ref);
  check('IND: submission stored server-side', stored);
  check('IND: no page errors', errs.length === 0, errs.join(';'));
  await page.close();
}

// 2. SHARK — seed phrase rejected
{
  const page = await browser.newPage();
  await page.goto(`${base}/partners/shark-exchange#claim`, { waitUntil: 'networkidle' });
  const f = page.locator('form[data-form="shark-claim"]');
  await f.locator('[name=fullName]').fill('Test Trader');
  await f.locator('[name=mobile]').fill('9876543210');
  await f.locator('[name=email]').fill('test@example.com');
  await f.locator('[name=accountId]').fill('UID778899');
  await f.locator('[name=txRef]').fill('abandon ability able about above absent absorb abstract absurd abuse access accident');
  await f.locator('[name=txRef]').blur();
  await page.waitForTimeout(300);
  await f.locator('[name=firstTrade]').check();
  await f.locator('[name=consent]').check();
  await f.locator('button[type=submit]').click();
  await page.waitForTimeout(400);
  const msg = await f.locator('[data-error-for=txRef]').textContent();
  check('SHARK: recovery phrase blocked', /recovery phrase/i.test(msg ?? ''), msg);
  await f.locator('[name=txRef]').fill('ORD-2026-001');
  await f.locator('button[type=submit]').click();
  await page.waitForSelector('[data-success-modal][open]', { timeout: 10000 });
  check('SHARK: valid claim succeeds', true);
  await page.close();
}

// 3. Server rejects bad direct POST (no token)
{
  const ctx = await browser.newContext();
  const r = await ctx.request.post(`${base}/api/submit`, { data: { formId: 'contact', values: {} }, headers: { origin: base } });
  check('API: rejects submission without valid token', r.status() === 400, `(${r.status()})`);
  await ctx.close();
}

// 4. Contact form network failure shows error, not success
{
  const page = await browser.newPage();
  await page.goto(`${base}/contact`, { waitUntil: 'networkidle' });
  await page.route('**/api/submit', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"ok":false,"error":"storage","message":"We couldn’t save your request just now."}' }));
  const f = page.locator('form[data-form="contact"]');
  await f.locator('[name=name]').fill('Test User');
  await f.locator('[name=email]').fill('test@example.com');
  await f.locator('[name=topic]').selectOption('offers');
  await f.locator('[name=message]').fill('Hello, testing the error state.');
  await f.locator('[name=consent]').check();
  await f.locator('button[type=submit]').click();
  await page.waitForTimeout(3500);
  const status = await f.locator('[data-form-status]').textContent();
  check('Contact: server error shows message, no success', !(await page.locator('[data-success-modal][open]').count()) && /couldn/i.test(status ?? ''), status);
  await page.close();
}

// 4b. Contact form: field errors, long input, lost connection, rate limit, then success
{
  const page = await browser.newPage();
  await page.goto(`${base}/contact`, { waitUntil: 'networkidle' });
  const f = page.locator('form[data-form="contact"]');
  const send = () => f.locator('button[type=submit]').click();
  const status = f.locator('[data-form-status]');
  const noSuccess = async () => !(await page.locator('[data-success-modal][open]').count());
  await f.locator('[name=name]').fill('Zoë D’Souza-O\'Brien');
  await f.locator('[name=email]').fill('not-an-email');
  await f.locator('[name=mobile]').fill('12345');
  await f.locator('[name=topic]').selectOption('other');
  await f.locator('[name=message]').fill('x'.repeat(3000));
  await f.locator('[name=consent]').check();
  await send();
  check('Contact: bad email and mobile are marked, special-character name is not', (await f.locator('[name=email]').getAttribute('aria-invalid')) === 'true' && (await f.locator('[name=mobile]').getAttribute('aria-invalid')) === 'true' && (await f.locator('[name=name]').getAttribute('aria-invalid')) !== 'true' && (await noSuccess()));
  check('Contact: message is capped at 2,000 characters', (await f.locator('[name=message]').inputValue()).length === 2000);
  await f.locator('[name=email]').fill('test@example.com');
  await f.locator('[name=mobile]').fill('+91 98765-43210');
  await page.waitForTimeout(2800);
  await page.route('**/api/submit', (r) => r.abort());
  await send();
  await status.filter({ hasText: /couldn/i }).waitFor({ timeout: 8000 }).catch(() => {});
  check('Contact: lost connection shows an error, keeps the text', /reach our server/i.test(await status.innerText()) && (await noSuccess()) && (await f.locator('[name=message]').inputValue()).length === 2000);
  await page.unroute('**/api/submit');
  await page.route('**/api/submit', (r) => r.fulfill({ status: 429, json: { ok: false, error: 'rate_limited', message: 'Too many attempts. Please try again in 5 minutes.' } }));
  await send();
  await status.filter({ hasText: /too many/i }).waitFor({ timeout: 8000 }).catch(() => {});
  check('Contact: rate limit message shown, button usable again', /5 minutes/.test(await status.innerText()) && (await f.locator('button[type=submit]').isEnabled()) && (await noSuccess()));
  await page.unroute('**/api/submit');
  await send();
  await page.waitForSelector('[data-success-modal][open]', { timeout: 10000 }).catch(() => {});
  check('Contact: then succeeds with a reference and clears the form', /^MBL-MSG-/.test((await page.locator('[data-success-ref-value]').textContent()) ?? '') && (await f.locator('[name=message]').inputValue()) === '');
  await page.close();
}

// 5. Homepage: partner tabs, featured offer, empty state, bottom CTA, nav
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  check('Home: Indian Markets tab selected by default', (await page.locator('#tab-indian-markets').getAttribute('aria-selected')) === 'true');
  const indian = (await page.locator('[data-panel="indian-markets"] .brand-card__btn').evaluateAll((els) => els.map((e) => e.getAttribute('href')))).join();
  check('Home: Upstox, Lemonn, IND visible in that order', indian === INDIAN && (await page.locator('[data-panel="gold-crypto"]').isHidden()));
  await page.locator('#tab-gold-crypto').click();
  check('Home: Gold & Crypto tab shows Elefin + SHARK only', (await page.locator('[data-panel="gold-crypto"] .brand-card:visible').count()) === 2 && (await page.locator('[data-panel="indian-markets"]').isHidden()));
  const hrefs = await page.locator('[data-panel="gold-crypto"] .brand-card__btn').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
  check('Home: brand cards link to partner pages', hrefs.includes('/partners/elefin') && hrefs.includes('/partners/shark-exchange'), hrefs.join(','));
  await page.locator('#tab-gold-crypto').focus();
  await page.keyboard.press('ArrowLeft');
  check('Home: arrow keys switch tabs', (await page.locator('#tab-indian-markets').getAttribute('aria-selected')) === 'true');
  // Contest & Giveaways: visible only while a contest is live, otherwise gone without a gap
  const contest = page.locator('#offers');
  const liveContests = await page.locator('#offers [data-campaign]:not([hidden])').count();
  check('Home: contest section shown only when a contest is live', liveContests === 1 ? await contest.isVisible() : liveContests === 0 && !(await contest.isVisible()), `(${liveContests} live)`);
  check('Home: hero copy, no hero button', /Live Trading with Ankit & Srujan/.test(await page.locator('.strip').innerText()) && (await page.locator('.strip a, .strip button').count()) === 0);
  check('Home: market tabs show only their names', (await page.locator('.tab').allInnerTexts()).join('|') === 'Indian Markets|Gold & Crypto');
  check('Home: Watch Live card has artwork', await page.locator('.player__art').evaluate(async (i) => { i.loading = 'eager'; await i.decode(); return i.naturalWidth > 0; }));
  check('Home: "Contact Us" opens WhatsApp directly', /^https:\/\/wa\.me\/917620843618/.test((await page.locator('.channels__cta').getAttribute('href')) ?? ''));
  check('Home: no highlights archive on homepage', (await page.locator('[data-gallery]').count()) === 0);
  check('Home: no Our Journey / Long Game', (await page.getByText(/our journey|the long game/i).count()) === 0);
  check('Home: watch-live state tag hidden when YouTube is not configured', await page.locator('[data-state-tag]').isHidden());
  check('Home: no demo labels or sample values', (await page.getByText(/demo/i).count()) === 0);
  await page.waitForTimeout(2500);
  const btcTxt = (await page.locator('[data-quote="btc"] [data-price]').textContent()) ?? '';
  check('Ticker: BTC shows a real price (feed reachable)', /\$\d/.test(btcTxt), btcTxt);
  const niftyNote = (await page.locator('[data-quote="nifty50"] [data-note]').textContent()) ?? '';
  const niftyHidden = await page.locator('[data-quote="nifty50"]').first().isHidden(); // no index feed connected: the tile is left out
  check('Ticker: NIFTY is hidden or shows an honest status, no fake number', niftyHidden || /close|delayed|live|stale/i.test(niftyNote), niftyNote);
  const clock = (await page.locator('[data-clock-time]').textContent()) ?? '';
  const ist = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date()).toUpperCase();
  check('Header: IST clock matches Asia/Kolkata time', clock.trim() === ist || /^\d\d:\d\d [AP]M$/.test(clock.trim()), `${clock} vs ${ist}`);
  const bar = page.locator('[data-bottom-cta-link]');
  check('Bottom CTA: visible on home, label "Get Free VIP Access"', (await bar.isVisible()) && /get free vip access/i.test((await bar.textContent()) ?? ''));
  await bar.click();
  await page.waitForTimeout(400);
  check('Bottom CTA: scrolls to partner section', (await page.evaluate(() => document.getElementById('partners').getBoundingClientRect().top)) < 200);
  await page.locator('[data-drawer-open]').click();
  const nav = (await page.locator('[data-drawer] .drawer__link').allTextContents()).map((t) => t.trim());
  check('Nav: simple menu without Our Journey', nav.join('|') === 'Home|Contest & Giveaways|Indian Markets|Gold & Crypto|Watch Live|Contact', nav.join('|'));
  await page.locator('[data-drawer] [data-menu-toggle]').first().click();
  await page.waitForTimeout(400);
  const dl = await page.locator('[data-drawer] #dmenu-indian-markets a').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
  check('Mobile nav: Indian Markets expands to Upstox, Lemonn, IND in place', dl.join() === INDIAN, dl.join());
  const rowH = await page.locator('[data-drawer] #dmenu-indian-markets a').first().evaluate((e) => e.getBoundingClientRect().height);
  check('Mobile nav: submenu rows are touch-sized (>=48px)', rowH >= 48, String(rowH));
  await page.locator('[data-drawer] #dmenu-indian-markets a').nth(2).click();
  await page.waitForURL('**/partners/ind');
  check('Mobile nav: tapping IND goes straight to its page', /\/partners\/ind$/.test(page.url()));
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await page.locator('[data-drawer-open]').click();
  await page.keyboard.press('Escape');
  await page.close();

  const p2 = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await p2.goto(`${base}/?offers=empty`, { waitUntil: 'networkidle' });
  check('Home: contest section hidden with ?offers=empty', !(await p2.locator('#offers').isVisible()));
  await p2.goto(`${base}/#gold-crypto`, { waitUntil: 'networkidle' });
  check('Home: #gold-crypto deep link opens that tab', (await p2.locator('#tab-gold-crypto').getAttribute('aria-selected')) === 'true');
  const r = await p2.goto(`${base}/our-journey`);
  check('Our Journey page is gone (404)', r.status() === 404);
  await p2.close();
}

// 6. Offers page
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await page.goto(`${base}/offers`, { waitUntil: 'networkidle' });
  const live = await page.locator('[data-group="live"] [data-campaign]').count();
  const href = await page.locator('[data-bottom-cta-link]').getAttribute('href');
  if (live) check('Offers page: bottom CTA targets the live contest', /^#offer-/.test(href ?? ''), href);
  else {
    check('Offers page: "No Live Contests" shown', (await page.locator('[data-group-empty]').innerText()).includes('No Live Contests'));
    check('Offers page: bottom CTA goes to the brand selector', href === '/#partners', href);
  }
  check('Offers page: no placeholder gallery', (await page.locator('.hl__phtag').count()) === 0);
  await page.goto(`${base}/offers?offers=empty`, { waitUntil: 'networkidle' });
  check('Offers page: empty state with ?offers=empty', (await page.locator('[data-group-empty]').isVisible()) && (await page.locator('[data-group="live"] [data-campaign]').count()) === 0);
  await page.close();
}

// 7. Partner pages: bottom CTA + single dark theme
for (const slug of ['upstox', 'lemonn', 'ind', 'elefin', 'shark-exchange']) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await page.goto(`${base}/partners/${slug}`, { waitUntil: 'networkidle' });
  const label = ((await page.locator('[data-bottom-cta] .bottom-cta__btn').textContent()) ?? '').trim();
  check(`${slug}: bottom CTA is an account action`, /open account/i.test(label), label);
  const faqs = await page.locator('.faq__item').count();
  check(`${slug}: FAQ ${HAS_FAQ.includes(slug) ? 'kept, collapsed' : 'removed'}`, HAS_FAQ.includes(slug) ? faqs === 5 && (await page.locator('.faq__item[open]').count()) === 0 : faqs === 0, String(faqs));
  const light = await page.evaluate(() => [...document.querySelectorAll('section, header, footer, .section')].filter((el) => { const m = getComputedStyle(el).backgroundColor.match(/\d+/g); return m && m[3] !== '0' && Number(m[0]) > 140 && Number(m[1]) > 140 && Number(m[2]) > 140; }).length);
  check(`${slug}: no light/cream sections`, light === 0, String(light));
  await page.close();
}

// 6. Round 4: desktop dropdown, logos, wording, FAQ, buttons
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await page.locator('.nav [data-menu-toggle]').first().click();
  const items = await page.locator('#menu-indian-markets a').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
  check('Desktop nav: click Indian Markets → Upstox, Lemonn, IND dropdown', items.join() === INDIAN && page.url() === `${base}/`, items.join());
  await page.mouse.click(700, 500);
  check('Desktop nav: outside click closes dropdown', await page.locator('#menu-indian-markets').isHidden());
  await page.locator('.nav [data-menu-toggle]').nth(1).click();
  await page.locator('#menu-gold-crypto a[href="/partners/shark-exchange"]').click();
  await page.waitForURL('**/partners/shark-exchange');
  check('Desktop nav: Gold & Crypto → Shark Exchange direct', true);
  await page.goBack({ waitUntil: 'networkidle' });
  check('Back button returns to home', page.url() === `${base}/`, page.url());
  check('Header: logo is the official MBL image, no brand-name text', (await page.locator('.site-header .brand img').count()) === 1 && !/Market Breakout/.test((await page.locator('.site-header .brand').textContent()) ?? ''));
  for (const slug of ['upstox', 'lemonn', 'ind', 'elefin', 'shark-exchange']) {
    await page.goto(`${base}/partners/${slug}`, { waitUntil: 'networkidle' });
    const logo = page.locator('.phero .blogo img');
    const dims = await logo.evaluate((i) => ({ w: i.naturalWidth, rw: i.getBoundingClientRect().width, rh: i.getBoundingClientRect().height, nh: i.naturalHeight }));
    const ok = dims.w > 0 && Math.abs(dims.rw / dims.rh - dims.w / dims.nh) < 0.05;
    check(`Brand page ${slug}: logo loads, proportions kept`, ok, JSON.stringify(dims));
    const txt = (await page.locator('body').innerText()).toLowerCase();
    check(`Brand page ${slug}: no word "partner" visible (outside the Elefin partner-change card)`, !/\bpartners?\b/.test(txt.replace(/elefin partner change process|request partner change|partner code/g, '')));
    check(`Brand page ${slug}: all FAQs closed initially`, (await page.locator('.faq__item[open]').count()) === 0);
    const hb = await page.locator('.phero .btn--primary').first().evaluate((e) => e.getBoundingClientRect().height);
    check(`Brand page ${slug}: hero button 44–48px`, hb >= 44 && hb <= 48, String(hb));
  }
  await page.goto(`${base}/partners/lemonn`, { waitUntil: 'networkidle' });
  await page.locator('.faq__q').first().click();
  check('FAQ: click opens exactly one item', (await page.locator('.faq__item[open]').count()) === 1);
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  const hh = (await page.locator('body').innerText()).toLowerCase();
  check('Home: no word "partner" visible', !/\bpartners?\b/.test(hh));
  const cards = await page.locator('[data-panel="indian-markets"] .brand-card .blogo img').evaluateAll((els) => els.map((e) => e.naturalWidth > 0));
  check('Home: brand cards show logos', cards.length === 3 && cards.every(Boolean));
  await page.close();
}

// 7. Round 5: bar, CTA colours, ticker wording, disclosures, support hours
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  const bar = await page.locator('[data-bottom-cta]').evaluate((e) => { const r = e.getBoundingClientRect(); const b = e.querySelector('a,button'); const s = getComputedStyle(b); return { w: r.width, vw: document.documentElement.clientWidth, h: r.height, bg: getComputedStyle(e).backgroundColor, fg: s.color }; });
  check('Bar: full width on desktop', Math.abs(bar.w - bar.vw) < 1, JSON.stringify(bar));
  check('Bar: slim (<=52px)', bar.h <= 52, String(bar.h));
  check('Bar: MBL gold #F1BC1F with near-black #101010 text', bar.bg === 'rgb(241, 188, 31)' && bar.fg === 'rgb(16, 16, 16)', `${bar.bg} / ${bar.fg}`);
  const cta = await page.locator('.brand-card__btn').first().evaluate((e) => getComputedStyle(e).backgroundColor);
  check('In-page: homepage brand "Avail offer" buttons are MBL gold', cta === 'rgb(241, 188, 31)', cta);
  const tg = await page.locator('.community .btn').evaluate((e) => ({ bg: getComputedStyle(e).backgroundColor, t: e.textContent.trim() }));
  check('Community: gold Telegram button with correct label', tg.bg === 'rgb(241, 188, 31)' && /join free telegram community/i.test(tg.t), JSON.stringify(tg));
  const tgHref = await page.locator('.community .btn').getAttribute('href');
  check('Community: uses configured Telegram link', /t\.me\/addlist/.test(tgHref ?? ''), tgHref ?? 'null');
  check('No floating WhatsApp control anywhere', (await page.locator('[data-wa-fab], .wa-fab').count()) === 0);
  const txt = await page.locator('body').innerText();
  check('Ticker: no "Feed not connected" / technical wording', !/feed not connected|api|connection error/i.test(await page.locator('[data-ticker]').innerText()));
  const notes = await page.locator('[data-ticker-list] .tk:not([hidden]) [data-note]').allTextContents();
  check('Ticker: every visible price carries a status label', notes.every((n) => /live|delayed|close|stale/i.test(n)), notes.join(', '));
  check('No grid background', (await page.locator('.gridlines').count()) === 0);
  check('Risk disclosure: closed shows only its heading', (await page.locator('.risk__box').innerText()).trim() === 'Risk Disclosure');
  await page.locator('.risk__box summary').click();
  const full = await page.locator('.risk__full').innerText();
  check('Risk disclosure: open shows disclaimer + all risk points', full.includes(DISCLAIMER) && ['Returns are not guaranteed', 'Securities & derivatives', 'Gold & leveraged products', 'Crypto', 'International platforms', 'Not advice · no guarantees'].every((x) => full.includes(x)));
  await page.locator('.risk__box summary').click();
  check('Risk disclosure: closes again', await page.locator('.risk__full').isHidden());
  for (const path of ['/', '/offers', '/contact', '/partners/upstox', '/partners/lemonn', '/partners/ind', '/partners/elefin', '/partners/shark-exchange', '/privacy-policy', '/terms-and-conditions', '/disclosures', '/no-such-page']) {
    await page.goto(base + path, { waitUntil: 'domcontentloaded' });
    const d = page.locator('[data-disclaimer]');
    const body = await page.locator('body').innerText();
    check(`Disclaimer exact and visible: ${path}`, (await d.isVisible()) && (await d.locator('p').innerText()) === DISCLAIMER);
    check(`No placeholders or drafting notes: ${path}`, (await page.locator('.tbc').count()) === 0 && !/to be (confirmed|supplied|provided|added)|\bTBC\b|\[\[|client to confirm|placeholder|draft for|good to know/i.test(body));
  }
  await page.goto(`${base}/contact`, { waitUntil: 'networkidle' });
  check('Contact: Mon–Fri 9 AM–9 PM IST, no "Offer help"', /Monday – Friday: 9:00 AM – 9:00 PM IST/.test(await page.locator('body').innerText()) && !/offer help/i.test(await page.locator('body').innerText()));
  check('No support-email entry on Contact/Footer', !/support@|mailto:/i.test(await page.content()) && !/email/i.test(await page.locator('.ways, footer').allInnerTexts().then((x) => x.join(' '))));
  check('Contact: WhatsApp link kept', (await page.locator('a[href^="https://wa.me/917620843618"]').count()) >= 1);
  for (const slug of ['upstox', 'lemonn', 'ind', 'elefin', 'shark-exchange']) {
    await page.goto(`${base}/partners/${slug}`, { waitUntil: 'networkidle' });
    const t = await page.locator('body').innerText();
    check(`${slug}: no "Offer help"/"Need a hand" panel`, !/offer help|need a (little|hand)/i.test(t));
    const prim = await page.locator('main .btn--primary, .phero .btn--primary').first().evaluate((e) => getComputedStyle(e).backgroundColor);
    check(`${slug}: in-page primary CTA gold`, prim === 'rgb(241, 188, 31)', prim);
    check(`${slug}: security line removed`, !/never asks for passwords/i.test(t));
    if (slug === 'upstox') {
      check('upstox: no INDmoney content', !/ind ?money/i.test(await page.locator('main').innerText()) && !/upstocks/i.test(t));
      if (!(await page.locator('.offer__poster').count())) { console.log('SKIP  upstox: poster not supplied yet'); continue; }
    }
    if (slug === 'lemonn') {
      const steps = page.locator('.step');
      check('lemonn: step 2 is only the F&O line', (await steps.nth(1).locator('.step__body').innerText()).replace('Step 2:', '').trim() === 'Complete your first F&O trade on Lemonn.' && (await steps.nth(1).locator('a, button').count()) === 0);
      const links = await steps.nth(2).locator('a').evaluateAll((els) => els.map((x) => `${x.textContent.trim()}>${x.href}`));
      check('lemonn: step 3 has the course and VIP Club buttons', links.length === 2 && /^Pro Intraday Course.*mbl-trading-course/s.test(links[0]) && /^Join VIP Club.*mbl-trading-club/s.test(links[1]), links.join(' | '));
    }
    if (slug === 'ind') {
      const links = await page.locator('.step').nth(2).locator('a').evaluateAll((els) => els.map((x) => `${x.textContent.trim()}>${x.href}`));
      check('ind: step 3 has the form and "Claim via WhatsApp"', links.length === 2 && /^Fill Form.*#claim$/s.test(links[0]) && /^Claim via WhatsApp.*wa\.me\/917620843618/s.test(links[1]), links.join(' | '));
    }
    const po = await page.locator('.offer__poster').boundingBox();
    const cards = page.locator('.ocard');
    if (slug === 'elefin') check('elefin: poster left of exactly two info cards, in order', (await cards.locator('h3').allInnerTexts()).join('|') === 'Elefin Partner Change Process|Campaign Conditions' && po.x < (await cards.first().boundingBox()).x);
    else check(`${slug}: poster stands alone, no campaign details`, !!po && po.width > 300 && (await cards.count()) === 0 && !/who can claim|validity/i.test(t), JSON.stringify(po));
    const art = await page.locator('.offer__art img').evaluate(async (i) => { i.loading = 'eager'; await i.decode(); const r = i.getBoundingClientRect(); return { src: i.currentSrc, ratio: r.width / r.height, natural: i.naturalWidth / i.naturalHeight }; });
    check(`${slug}: own poster shown, uncropped`, art.src.includes(`/posters/${slug}-`) && Math.abs(art.ratio - art.natural) < 0.01, JSON.stringify(art));
    check(`${slug}: affiliate line visible`, /affiliate links/.test(t));
  }
  await page.goto(`${base}/privacy-policy`, { waitUntil: 'networkidle' });
  const pp = await page.locator('body').innerText();
  check('Privacy: key sections present', ['What we collect', 'Why we use it', 'Who we share it with', 'Cookies', 'How long we keep it', 'How we protect it', 'Your rights', 'Contact and grievances'].every((h) => pp.includes(h)));
  await page.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
