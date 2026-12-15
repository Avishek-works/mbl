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

// 5. Offers empty state + drawer + media modal
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(`${base}/?offers=empty`, { waitUntil: 'networkidle' });
  check('Offers: empty state visible with ?offers=empty', await page.locator('[data-empty]').isVisible());
  check('Offers: live list hidden', !(await page.locator('[data-live-wrap]').isVisible()));
  await page.locator('[data-drawer-open]').click();
  check('Drawer opens on mobile', await page.locator('[data-drawer][open]').count() === 1);
  await page.keyboard.press('Escape');
  await page.locator('.hl__media').first().click();
  check('Highlights: media modal opens', await page.locator('[data-media-modal][open]').count() === 1);
  await page.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
