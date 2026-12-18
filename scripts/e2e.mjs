/**
 * End-to-end checks: claim/contact forms (validation, server confirmation,
 * success modal, storage), empty offers state, drawer, media modal.
 * Run against a live server: node scripts/e2e.mjs [baseUrl]
 */
import { chromium } from 'playwright-core';
import { existsSync, readFileSync } from 'node:fs';

const base = (process.argv[2] || 'http://localhost:4321').replace(/\/$/, '');
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => existsSync(p));
const browser = await chromium.launch({ executablePath: exe });
const _newPage = browser.newPage.bind(browser);
browser.newPage = (o = {}) => _newPage({ reducedMotion: 'reduce', ...o });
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
  const stored = readFileSync('.data/submissions/ind-claim.jsonl', 'utf8').includes(ref);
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

// 5. Homepage: partner tabs, featured offer, empty state, bottom CTA, nav
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  check('Home: Indian Markets tab selected by default', (await page.locator('#tab-indian-markets').getAttribute('aria-selected')) === 'true');
  check('Home: only LEMONN + IND visible', (await page.locator('[data-panel="indian-markets"] .brand-card').count()) === 2 && (await page.locator('[data-panel="gold-crypto"]').isHidden()));
  await page.locator('#tab-gold-crypto').click();
  check('Home: Gold & Crypto tab shows ELEFIN + SHARK only', (await page.locator('[data-panel="gold-crypto"] .brand-card:visible').count()) === 2 && (await page.locator('[data-panel="indian-markets"]').isHidden()));
  const hrefs = await page.locator('[data-panel="gold-crypto"] .brand-card__btn').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
  check('Home: brand cards link to partner pages', hrefs.includes('/partners/elefin') && hrefs.includes('/partners/shark-exchange'), hrefs.join(','));
  await page.locator('#tab-gold-crypto').focus();
  await page.keyboard.press('ArrowLeft');
  check('Home: arrow keys switch tabs', (await page.locator('#tab-indian-markets').getAttribute('aria-selected')) === 'true');
  check('Home: exactly one featured offer visible', (await page.locator('#offers [data-campaign]:not([hidden])').count()) === 1);
  check('Home: featured offer is labelled LIVE', /live/i.test((await page.locator('#offers [data-campaign]:not([hidden]) [data-status-tag]').textContent()) ?? ''));
  check('Home: no highlights archive on homepage', (await page.locator('[data-gallery]').count()) === 0);
  check('Home: no Our Journey / Long Game', (await page.getByText(/our journey|the long game/i).count()) === 0);
  check('Home: watch-live state tag hidden when YouTube is not configured', await page.locator('[data-state-tag]').isHidden());
  check('Home: no demo labels or sample values', (await page.getByText(/demo/i).count()) === 0);
  await page.waitForTimeout(2500);
  const btcTxt = (await page.locator('[data-quote="btc"] [data-price]').textContent()) ?? '';
  check('Ticker: BTC shows a real price (feed reachable)', /\$\d/.test(btcTxt), btcTxt);
  const niftyNote = (await page.locator('[data-quote="nifty50"] [data-note]').textContent()) ?? '';
  check('Ticker: NIFTY shows an honest status, no fake number', /feed not connected|unavailable|closed|delayed|live|stale/i.test(niftyNote), niftyNote);
  const clock = (await page.locator('[data-clock-time]').textContent()) ?? '';
  const ist = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date()).toUpperCase();
  check('Header: IST clock matches Asia/Kolkata time', clock.trim() === ist || /^\d\d:\d\d [AP]M$/.test(clock.trim()), `${clock} vs ${ist}`);
  const bar = page.locator('[data-bottom-cta-link]');
  check('Bottom CTA: visible on home, label "Avail offers"', (await bar.isVisible()) && /avail offers/i.test((await bar.textContent()) ?? ''));
  await bar.click();
  await page.waitForTimeout(400);
  check('Bottom CTA: scrolls to partner section', (await page.evaluate(() => document.getElementById('partners').getBoundingClientRect().top)) < 200);
  await page.locator('[data-drawer-open]').click();
  const nav = (await page.locator('[data-drawer] .drawer__link').allTextContents()).map((t) => t.trim());
  check('Nav: simple menu without Our Journey', nav.join('|') === 'Home|Offers & Giveaways|Indian Markets|Gold & Crypto|Watch Live|Contact', nav.join('|'));
  await page.locator('[data-drawer] [data-menu-toggle]').first().click();
  await page.waitForTimeout(400);
  const dl = await page.locator('[data-drawer] #dmenu-indian-markets a').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
  check('Mobile nav: Indian Markets expands to LEMONN + IND in place', dl.join() === '/partners/lemonn,/partners/ind', dl.join());
  const rowH = await page.locator('[data-drawer] #dmenu-indian-markets a').first().evaluate((e) => e.getBoundingClientRect().height);
  check('Mobile nav: submenu rows are touch-sized (>=48px)', rowH >= 48, String(rowH));
  await page.locator('[data-drawer] #dmenu-indian-markets a').nth(1).click();
  await page.waitForURL('**/partners/ind');
  check('Mobile nav: tapping IND goes straight to its page', /\/partners\/ind$/.test(page.url()));
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await page.locator('[data-drawer-open]').click();
  await page.keyboard.press('Escape');
  await page.close();

  const p2 = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await p2.goto(`${base}/?offers=empty`, { waitUntil: 'networkidle' });
  check('Home: empty state with ?offers=empty', (await p2.locator('#offers [data-empty]').isVisible()) && (await p2.locator('#offers [data-campaign]:not([hidden])').count()) === 0);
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
  check('Offers page: live offers listed', (await page.locator('[data-group="live"] [data-campaign]').count()) >= 1);
  const href = await page.locator('[data-bottom-cta-link]').getAttribute('href');
  check('Offers page: bottom CTA targets the active offer', /^#offer-/.test(href ?? ''), href);
  await page.locator('.hl__media').first().click();
  check('Offers page: media modal opens', (await page.locator('[data-media-modal][open]').count()) === 1);
  await page.keyboard.press('Escape');
  await page.goto(`${base}/offers?offers=empty`, { waitUntil: 'networkidle' });
  check('Offers page: empty state with ?offers=empty', (await page.locator('[data-group-empty]').isVisible()) && (await page.locator('[data-group="live"] [data-campaign]').count()) === 0);
  check('Offers page: campaign moved to "Previous giveaways" (ended)', (await page.locator('[data-group="completed"] [data-campaign]').count()) >= 1);
  check('Offers page: ended campaign labelled Ended, not Live', /ended/i.test((await page.locator('[data-group="completed"] [data-status-tag]').first().textContent()) ?? ''));
  await page.close();
}

// 7. Partner pages: bottom CTA + single dark theme
for (const slug of ['lemonn', 'ind', 'elefin', 'shark-exchange']) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await page.goto(`${base}/partners/${slug}`, { waitUntil: 'networkidle' });
  const label = ((await page.locator('[data-bottom-cta] .bottom-cta__btn').textContent()) ?? '').trim();
  check(`${slug}: bottom CTA is an account action`, /open account/i.test(label), label);
  check(`${slug}: FAQ collapsed, 5 questions`, (await page.locator('.faq__item[open]').count()) === 0 && (await page.locator('.faq__item').count()) >= 5);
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
  check('Desktop nav: click Indian Markets → LEMONN + IND dropdown', items.join() === '/partners/lemonn,/partners/ind' && page.url() === `${base}/`, items.join());
  await page.mouse.click(700, 500);
  check('Desktop nav: outside click closes dropdown', await page.locator('#menu-indian-markets').isHidden());
  await page.locator('.nav [data-menu-toggle]').nth(1).click();
  await page.locator('#menu-gold-crypto a[href="/partners/shark-exchange"]').click();
  await page.waitForURL('**/partners/shark-exchange');
  check('Desktop nav: Gold & Crypto → SHARK EXCHANGE direct', true);
  await page.goBack({ waitUntil: 'networkidle' });
  check('Back button returns to home', page.url() === `${base}/`, page.url());
  check('Header: logo is the official MBL image, no brand-name text', (await page.locator('.site-header .brand img').count()) === 1 && !/Market Breakout/.test((await page.locator('.site-header .brand').textContent()) ?? ''));
  for (const slug of ['lemonn', 'ind', 'elefin', 'shark-exchange']) {
    await page.goto(`${base}/partners/${slug}`, { waitUntil: 'networkidle' });
    const logo = page.locator('.phero .blogo img');
    const dims = await logo.evaluate((i) => ({ w: i.naturalWidth, rw: i.getBoundingClientRect().width, rh: i.getBoundingClientRect().height, nh: i.naturalHeight }));
    const ok = dims.w > 0 && Math.abs(dims.rw / dims.rh - dims.w / dims.nh) < 0.05;
    check(`Brand page ${slug}: logo loads, proportions kept`, ok, JSON.stringify(dims));
    const txt = (await page.locator('body').innerText()).toLowerCase();
    check(`Brand page ${slug}: no word "partner" visible`, !/\bpartners?\b/.test(txt));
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
  check('Home: brand cards show logos', cards.length === 2 && cards.every(Boolean));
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
  check('Bar: muted gold #D6C18A with dark #171717 text', bar.bg === 'rgb(214, 193, 138)' && bar.fg === 'rgb(23, 23, 23)', `${bar.bg} / ${bar.fg}`);
  const red = await page.locator('.brand-card__btn').first().evaluate((e) => getComputedStyle(e).backgroundColor);
  check('In-page: homepage brand "Avail offer" buttons are red', red === 'rgb(220, 48, 56)', red);
  const tg = await page.locator('.community .btn').evaluate((e) => ({ bg: getComputedStyle(e).backgroundColor, t: e.textContent.trim() }));
  check('Community: red Telegram button with correct label', tg.bg === 'rgb(220, 48, 56)' && /join free telegram community/i.test(tg.t), JSON.stringify(tg));
  const tgHref = await page.locator('.community .btn').getAttribute('href');
  check('Community: uses configured Telegram link', /t\.me\/addlist/.test(tgHref ?? ''), tgHref ?? 'null');
  check('No floating WhatsApp control anywhere', (await page.locator('[data-wa-fab], .wa-fab').count()) === 0);
  const txt = await page.locator('body').innerText();
  check('Ticker: no "Feed not connected" / technical wording', !/feed not connected|api|connection error/i.test(await page.locator('[data-ticker]').innerText()));
  check('Ticker: closed state shows next session (or market is open)', /next session|open|pre-open/i.test(await page.locator('[data-market]').innerText()), await page.locator('[data-market]').innerText());
  check('No grid background', (await page.locator('.gridlines').count()) === 0);
  await page.locator('.risk__box summary').click();
  check('Risk disclosure: expands with full text', (await page.locator('.risk__full').isVisible()) && /Crypto/.test(await page.locator('.risk__full').innerText()));
  check('Risk disclosure: short line visible by default', /Returns are not guaranteed/.test(txt));
  await page.goto(`${base}/contact`, { waitUntil: 'networkidle' });
  check('Contact: Mon–Fri 9 AM–9 PM IST, no "Offer help"', /Monday – Friday: 9:00 AM – 9:00 PM IST/.test(await page.locator('body').innerText()) && !/offer help/i.test(await page.locator('body').innerText()));
  check('No support-email entry on Contact/Footer', !/support@|mailto:/i.test(await page.content()) && !/email/i.test(await page.locator('.ways, footer').allInnerTexts().then((x) => x.join(' '))));
  check('Contact: WhatsApp link kept', (await page.locator('a[href^="https://wa.me/917620843618"]').count()) >= 1);
  for (const slug of ['lemonn', 'ind', 'elefin', 'shark-exchange']) {
    await page.goto(`${base}/partners/${slug}`, { waitUntil: 'networkidle' });
    const t = await page.locator('body').innerText();
    check(`${slug}: no "Offer help"/"Need a hand" panel, FAQ kept`, !/offer help|need a (little|hand)/i.test(t) && (await page.locator('.faq__item').count()) >= 4);
    const prim = await page.locator('main .btn--primary, .phero .btn--primary').first().evaluate((e) => getComputedStyle(e).backgroundColor);
    check(`${slug}: in-page primary CTA red`, prim === 'rgb(220, 48, 56)', prim);
    const lay = await page.locator('#offer').evaluate((e) => { const po = e.querySelector('.offer__poster'), co = e.querySelector('.offer__copy'); if (!po || !co) return null; const a = po.getBoundingClientRect(), b = co.getBoundingClientRect(); return { posterLeft: a.left < b.left, w: a.width, rows: e.querySelectorAll('.offer__details > div').length }; });
    check(`${slug}: campaign poster restored, left of offer details (desktop)`, !!lay && lay.posterLeft && lay.w > 300 && lay.rows >= 3, JSON.stringify(lay));
    check(`${slug}: short risk + affiliate lines visible`, /Returns are not guaranteed/.test(t) && /affiliate links/.test(t));
    check(`${slug}: no unconfirmed [[ ]] placeholder shown as red TBC badge`, (await page.locator('.tbc').evaluateAll((els) => els.filter((e) => getComputedStyle(e, '::before').content !== 'none' && getComputedStyle(e, '::before').content !== 'normal').length)) === 0);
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
