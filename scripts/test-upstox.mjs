/**
 * Tests the Upstox claim API and form with stand-ins for Google, Telegram and Redis.
 * Runs against the last build, needs no credentials: npm run build && npm run test:upstox
 * Every scenario has its own stand-ins and server, so they run side by side.
 * It proves our logic, not the real accounts: those need the live check in the README.
 */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';

let failed = 0;
let total = 0;
const shots = process.argv[2];
const check = (name, ok, extra = '') => { total++; if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  ${typeof extra === 'string' ? extra : JSON.stringify(extra)}`}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HOUR = 3_600_000;

/* ── stand-ins ── */
const jwt = (claims) => ['{"alg":"RS256"}', JSON.stringify({ sub: 'owner:team:project:mbl:environment:production', exp: Math.floor(Date.now() / 1000) + 7200, ...claims }), 'sig'].map((x) => Buffer.from(x).toString('base64url')).join('.');
const TEAM = 'https://vercel.com/team';
const PROVIDER = '//iam.googleapis.com/projects/123/locations/global/workloadIdentityPools/pool/providers/prov';
// Column order differs from the client's list on purpose: columns are found by name.
const HEADERS = ['Influencer', 'FnO Trade Done', 'UCC code', 'UCC date', 'KYC Complete', 'Account Open', 'Cash Trade Done', 'FnO  active', 'Grade', 'Grade Stage'];
const row = (ucc, active, traded, rest = {}) => ['Influencer Name', traded, ucc, '01 Jan 2027', rest.kyc ?? 'Yes', rest.open ?? '-', '-', active, 'D', 'Early'];
async function world() {
  const g = { rows: [], cell: null, status: 200, sts: 200, iam: 200, delay: 0, reads: 0, audience: `https:${PROVIDER}`, headers: HEADERS };
  const tg = { ok: true, delay: 0 };
  const forms = { ok: true, rows: [] };
  let redisCalls = 0;
  const redis = new Map(); const lists = new Map(); const invites = []; const revoked = [];
const redisDo = ([cmd, key, ...a]) => {
  if (cmd === 'GET') return redis.get(key) ?? null;
  if (cmd === 'SET') {
    if (redis.failSaveWithLink && String(a[0]).includes('"inviteLink"')) throw new Error('disk full');
    if (a.includes('NX') && redis.has(key)) return null;
    redis.set(key, a[0]); return 'OK';
  }
  if (cmd === 'EVAL' && key.includes('INCR')) return a.slice(1, 1 + a[0]).map((k) => { const n = Number(redis.get(k) ?? 0) + 1; redis.set(k, n); return n; });
  if (cmd === 'EVAL') { const [, name, owner] = a; return redis.get(name) === owner && redis.delete(name) ? 1 : 0; }
  if (cmd === 'RPUSH') { const l = lists.get(key) ?? []; l.push(a[0]); lists.set(key, l); return l.length; }
  if (cmd === 'LTRIM') return 'OK';
  throw new Error(`unknown command ${cmd}`);
};
const mock = createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c;
  const [, host, ...rest] = decodeURIComponent(req.url.split('?')[0]).split('/');
  const p = rest.join('/');
  const send = (o, s = 200) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (host === 'oidc.vercel.com') return send({ token: jwt({ aud: JSON.parse(body).aud }), expiry: Math.floor(Date.now() / 1000) + 3600 });
  if (host === 'sts.googleapis.com') {
    const b = JSON.parse(body);
    const { aud } = JSON.parse(Buffer.from(b.subjectToken.split('.')[1], 'base64url'));
    if (g.sts !== 200 || b.audience !== PROVIDER || aud !== g.audience || req.headers.authorization) return send({ error: 'invalid_grant', error_description: `The audience does not match ${b.subjectToken}` }, 400);
    return send({ access_token: 'federated', expires_in: 3600 });
  }
  if (host === 'iamcredentials.googleapis.com') {
    const ok = g.iam === 200 && p === 'v1/projects/-/serviceAccounts/bot@test:generateAccessToken' && req.headers.authorization === 'Bearer federated' && /spreadsheets.readonly/.test(JSON.parse(body).scope[0]);
    return ok ? send({ accessToken: 'tok', expireTime: new Date(Date.now() + HOUR).toISOString() }) : send({ error: { status: 'PERMISSION_DENIED' } }, 403);
  }
  if (host.endsWith('googleapis.com') && req.headers.authorization !== 'Bearer tok') return send({}, 401);
  if (host === 'sheets.googleapis.com') {
    if (g.delay) await sleep(g.delay);
    if (p.endsWith('Info!B1')) return send({ values: [[g.cell]] }, g.status);
    g.reads++;
    return send({ values: [g.headers, ...g.rows] }, p.endsWith("/values/'Daily data'") ? g.status : 400);
  }
  if (host === 'api.telegram.org') {
    const b = JSON.parse(body);
    if (p !== `botBOT:SECRET/${p.split('/')[1]}` || b.chat_id !== '-100123') return send({ ok: false, description: 'Unauthorized' }, 401);
    if (tg.delay) await sleep(tg.delay);
    if (!tg.ok) return send({ ok: false, description: 'Bad Request: not enough rights' }, 400);
    if (p.endsWith('revokeChatInviteLink')) { revoked.push(b.invite_link); return send({ ok: true, result: b }); }
    const invite_link = `https://t.me/+test${invites.length + 1}`;
    invites.push({ ...b, invite_link });
    return send({ ok: true, result: { ...b, invite_link } });
  }
  if (host === 'script.google.com') { if (!forms.ok) return send({ ok: false, error: 'unauthorized' }); const b = JSON.parse(body); forms.rows.push(b); return send({ ok: true, reference: b.reference }); }
  if (host === 'redis.test') redisCalls++;
  if (host === 'redis.test' && (redis.down || req.headers.authorization !== 'Bearer r')) return send({ error: 'WRONGPASS' }, 401);
  if (host === 'redis.test') { try { return send({ result: redisDo(JSON.parse(body)) }); } catch (e) { return send({ error: e.message }, 400); } }
  send({}, 404);
});
await new Promise((r) => mock.listen(0, '127.0.0.1', r));
const record = (id) => JSON.parse(redis.get(`mbl:upstox:claim:id=${id}`));
return {
  g, tg, redis, lists, forms, invites, revoked, record,
  url: `http://127.0.0.1:${mock.address().port}`,
  dir: mkdtempSync(path.join(tmpdir(), 'mbl-upstox-')),
  edit: (id, o) => redis.set(`mbl:upstox:claim:id=${id}`, JSON.stringify({ ...record(id), ...o })),
  redisCalls: () => redisCalls,
  events: () => (lists.get('mbl:upstox:audit') ?? []).map((x) => JSON.parse(x).event),
  close() { mock.close(); rmSync(this.dir, { recursive: true, force: true }); },
};
}

/* ── server under test ── */
const CONFIG = {
  UPSTOX_VERIFICATION_ENABLED: 'true', UPSTOX_SHEET_ID: 'SHEET', UPSTOX_SHEET_TAB: 'Daily data',
  GCP_PROJECT_NUMBER: '123', GCP_SERVICE_ACCOUNT_EMAIL: 'bot@test', GCP_WORKLOAD_IDENTITY_POOL_ID: 'pool', GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID: 'prov', GCP_AUDIENCE: `https:${PROVIDER}`,
  VERCEL_OIDC_TOKEN: jwt({ aud: TEAM }),
  UPSTOX_TELEGRAM_BOT_TOKEN: 'BOT:SECRET', UPSTOX_TELEGRAM_CHAT_ID: '-100123', UPSTASH_REDIS_REST_URL: 'https://redis.test', UPSTASH_REDIS_REST_TOKEN: 'r',
};
/** The current setup: no Redis variables at all. */
const NO_REDIS = { UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '', KV_REST_API_URL: '', KV_REST_API_TOKEN: '' };
/** Starts a server on world `w` (a new one has no memory of earlier requests, like a new serverless instance). */
async function withServer(w, env, run) {
  const child = spawn(process.execPath, ['--import', new URL('./upstox-mock-fetch.mjs', import.meta.url).href, 'scripts/serve-build.mjs'], {
    env: { ...process.env, FORM_SECRET: 'test-secret-for-upstox', SUBMISSIONS_DRIVER: 'file', SUBMISSIONS_DIR: w.dir, UPSTOX_MOCK: w.url, ...env },
  });
  let log = '';
  try {
    const base = await new Promise((resolve, reject) => {
      const read = (d) => { log += d; const m = /Ready (\S+)/.exec(log); if (m) resolve(m[1]); };
      child.stdout.on('data', read); child.stderr.on('data', read);
      child.once('exit', () => reject(new Error(`server did not start (run "npm run build" first):\n${log}`)));
    });
    const { token } = await (await fetch(`${base}/api/form-token`)).json();
    await sleep(2700); // tokens are refused when younger than 2.5 s
    const freeRates = () => { for (const k of w.redis.keys()) if (k.includes(':rate:')) w.redis.delete(k); };
    const claim = async (accountId, over = {}, top = {}) => {
      if (!over.keepRate) freeRates();
      const values = { accountId, consent: true };
      const res = await fetch(`${base}/api/upstox-claim`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ values, token, website: '', page: '/partners/upstox', ...top }) });
      return { http: res.status, ...(await res.json()) };
    };
    await run({ claim, base, freeRates, log: () => log });
  } finally {
    child.kill();
  }
}
const scenarios = [];
const scenario = (run) => scenarios.push(async () => { const w = await world(); try { await run(w); } finally { w.close(); } });
const ago = (h) => new Date(Date.now() - h * HOUR).toISOString();
const SAYS = {
  not_found: 'Your UCC code has not been found in our records yet. Please come back and check again after 24 hours.',
  verified: 'You have unlocked the access to Mastering Technical Analysis',
  first_trade: 'Please complete your First F&O trade to unlock access. (Your data may take 24 hrs to update)',
  activation: 'Please complete your KYC and F&O activation and complete first trade to unlock access. (Your data may take 24 hrs to update)',
};
const ROWS = () => [
  row('8RBLA3', 'Yes', 'Yes'), row(' ab1002 ', 'Yes', '-'), row('AB1003', '-', '-'), row('AB1004', '-', 'Yes', { kyc: '-' }), row('AB1005', 'yes', 'YES '), row('AB1006', 'Yes', 'Yes'), row('AB1007', 'Yes', 'Yes'),
  [], ['', '', ''], row('', 'Yes', 'Yes'),
  row('DUP001', 'Yes', 'Yes'), row('dup001', 'Yes', 'Yes'),
  row('ODD001', 'Yes', 'maybe'), row('ODD002', 'Yes', ''), row('ODD003', '', '-'), row('ODD004', 'No', '-'), ['Short', undefined, 'ODD005'], row('ODD006', '-', '#N/A'),
];

/* 1 ── the client's conditions */
scenario(async (w) => {
  const { g, tg, redis, invites, revoked, record, edit, events } = w;
  g.rows = ROWS();
  await withServer(w, CONFIG, async ({ claim, base, log }) => {
  const refused = (r, status) => r.http === 200 && r.status === status && r.message === SAYS[status] && !r.inviteLink && !('inviteLink' in r);
  let r = await claim('8rbla3');
  check('B. Trade done: exact message and invite link', r.http === 200 && r.status === 'verified' && r.inviteLink === 'https://t.me/+test1' && r.message === SAYS.verified, r);
  check('B. Link is single-use and expires in 48 h', invites[0].member_limit === 1 && Math.abs(invites[0].expire_date - Date.now() / 1000 - 48 * 3600) < 60 && invites[0].name === r.reference, invites[0]);
  const c = record('8RBLA3');
  check('B. Record holds status, times, link, group, attempts', c.status === 'verified' && c.claimStatus === 'invite_issued' && c.attempts === 1 && !!c.verifiedAt && !!c.inviteCreatedAt && c.inviteLink === r.inviteLink && c.inviteChatId === '-100123', c);
  check('Repeat, other case, spaces: same link, no new invite', (await claim('  8RbLa3 ')).inviteLink === r.inviteLink && invites.length === 1);
  check('Reply holds no spreadsheet data', !/Influencer|Early|2027/.test(JSON.stringify(r)) && Object.keys(r).sort().join() === 'http,inviteLink,message,note,ok,reference,status,title', r);
  edit('8RBLA3', { inviteExpiresAt: ago(1) });
  r = await claim('8RBLA3');
  check('Expired link: no second link is made', r.status === 'expired' && !r.inviteLink && invites.length === 1, r);
  check('B. Only "FnO Trade Done" decides, not KYC or FnO Active', (await claim('AB1004')).status === 'verified' && invites.length === 2);

  tg.delay = 1500;
  const both = await Promise.all([claim('AB1005'), claim('ab1005'), claim('AB1005')]);
  tg.delay = 0;
  check('Three at once: one invite only', invites.length === 3 && both.filter((x) => x.status === 'verified').length === 1 && both.filter((x) => x.http === 409).length === 2, both);

  r = await claim('ZZ9999');
  check('A. UCC not in the sheet: exact 24-hour message', refused(r, 'not_found'), r);
  check('Part of a UCC never matches', refused(await claim('8RBLA'), 'not_found') && refused(await claim('8RBLA33'), 'not_found'));
  r = await claim('AB1002');
  check('C. Active, no trade: exact first-trade message', refused(r, 'first_trade'), r);
  r = await claim('AB1003');
  check('D. Not active, no trade: exact activation message', refused(r, 'activation'), r);
  for (const id of ['ODD001', 'ODD002', 'ODD003', 'ODD004', 'ODD005', 'ODD006', 'DUP001']) {
    r = await claim(id);
    check(`${id === 'DUP001' ? 'Duplicate UCC' : `Unexpected status (${id})`}: support message, no link`, r.http === 200 && r.status === 'review' && !r.inviteLink && /WhatsApp/.test(r.message) && !/24 h/.test(r.message), r);
  }
  check('Log explains both cases without the cell contents', /appears in 2 rows/.test(log()) && /unexpected status/.test(log()) && !/maybe|#N\/A/.test(log()));
  check('None of these made an invite', invites.length === 3);

  tg.ok = false;
  r = await claim('AB1006');
  check('Telegram down: temporary error, no link recorded', r.http === 503 && r.status === 'unavailable' && !record('AB1006').inviteLink, r);
  tg.ok = true;
  check('Telegram back: link issued', (await claim('AB1006')).status === 'verified');
  redis.failSaveWithLink = true;
  r = await claim('AB1007');
  check('Link that cannot be recorded is revoked', r.status === 'unavailable' && !r.inviteLink && revoked.length === 1, r);
  redis.failSaveWithLink = false;

  // Guards
  check('No token: rejected', (await claim('8RBLA3', {}, { token: 'x' })).http === 400);
  const before = g.reads;
  const bad = [];
  for (const id of ['', '  ', 'AB', 'A'.repeat(21), 'AB 1002', "1' OR '1'='1", '=IMPORTRANGE', '<b>x</b>', 12345, null, { a: 1 }]) bad.push((await claim(id)).http);
  check('Invalid UCC input: 422, sheet not read', bad.every((x) => x === 422) && g.reads === before, bad);
  check('Extra "eligible" fields are ignored', (await claim('ZZ0001', {}, { eligible: true, status: 'verified' })).status === 'not_found');
  check('General form endpoint refuses this form', (await fetch(`${base}/api/submit`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ formId: 'upstox-claim', values: {} }) })).status === 400);
  check('Other site: 403', (await fetch(`${base}/api/upstox-claim`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body: '{}' })).status === 403);
  check('Oversized request: 413', (await claim('8RBLA3', {}, { page: 'x'.repeat(40_000) })).http === 413);
  const codes = [];
  await claim('ZZ0002');
  for (let i = 0; i < 9; i++) codes.push((await claim(`ZR00${i}`, { keepRate: true })).http);
  check('Rate limit after 8 tries in 10 minutes', codes.slice(0, 7).every((x) => x === 200) && codes.at(-1) === 429, codes);
  check('Audit log covers each outcome', ['verified', 'invite_created', 'invite_reused', 'invite_expired', 'not_verified', 'invite_failed', 'rate_limited'].every((e) => events().includes(e)), events());
  check('Server log: no secrets, tokens, links or full UCC codes', log().includes('[upstox]') && !/BOT:SECRET|eyJ|federated|t\.me\/\+test|8RBLA3|AB1002/i.test(log()));
  check('Copy kept in forms storage once per UCC', readFileSync(path.join(w.dir, 'upstox-claim.jsonl'), 'utf8').split('\n').filter((l) => /"8rbla3"/i.test(l)).length === 1);
  });

  // The next update of the sheet, seen by a new server instance, with no waiting period
  g.rows[1] = row('AB1002', 'Yes', 'Yes');
  g.rows[4] = row('AB1005', 'Yes', '-');
  await withServer(w, CONFIG, async ({ claim }) => {
    check('Sheet changes to Yes: verified at the next try', (await claim('AB1002')).status === 'verified');
    const before = invites.length;
    check('New server instance: earlier link is remembered', (await claim('AB1002')).inviteLink === record('AB1002').inviteLink && invites.length === before);
    const r = await claim('AB1005');
    check('Sheet corrected to "-": the earlier link is no longer shown', r.status === 'first_trade' && !r.inviteLink, r);
  });

  // Test group → real group
  edit('AB1002', { inviteChatId: '-100999' });
  await withServer(w, CONFIG, async ({ claim }) => {
    const old = record('AB1002').inviteLink;
    const r = await claim('AB1002');
    check('Link to another group is not reused after switching groups', r.status === 'verified' && r.inviteLink !== old && record('AB1002').inviteChatId === '-100123', r);
  });
});

/* 2 ── the sheet could not be checked: never "UCC not found" */
const serial = (ms) => (ms + 5.5 * HOUR) / (24 * HOUR) + 25569;
const CELL = { UPSTOX_SHEET_UPDATED_CELL: 'Info!B1' };
for (const [name, kind, breakIt, env = {}] of [
  ['Vercel token missing', 'google_auth', () => {}, { VERCEL_OIDC_TOKEN: '' }],
  ['Google refuses the Vercel token', 'google_auth', (g) => (g.sts = 400)],
  ['Wrong GCP_AUDIENCE', 'google_auth', () => {}, { GCP_AUDIENCE: 'https://wrong.example' }],
  ['Service account refused', 'google_auth', (g) => (g.iam = 403)],
  ['Sheets API error', 'sheets_api', (g) => (g.status = 403)],
  ['Sheets timeout', 'timeout', (g) => (g.delay = 20_000)],
  ['Emptied sheet', 'sheet_data', (g) => (g.rows = [])],
  ['Empty tab', 'sheet_data', (g) => { g.rows = []; g.headers = []; }],
  ['Renamed column', 'sheet_data', (g) => (g.headers = HEADERS.map((h) => (h === 'FnO Trade Done' ? 'Trade' : h)))],
  ['Repeated column', 'sheet_data', (g) => (g.headers = HEADERS.map((h) => (h === 'Grade' ? 'UCC Code' : h)))],
  ['Update cell too old', 'sheet_data', (g) => (g.cell = serial(Date.now() - 37 * HOUR)), CELL],
  ['Update cell not a date', 'sheet_data', (g) => (g.cell = 'yesterday'), CELL],
]) scenario(async (w) => {
  w.g.rows = ROWS(); breakIt(w.g);
  await withServer(w, { ...CONFIG, ...env }, async ({ claim, log }) => {
    for (const id of ['8RBLA3', 'ZZ9999']) {
      const x = await claim(id);
      check(`${name} (${id}): technical error, no invite`, x.http === 503 && x.status === 'unavailable' && !w.invites.length && !/google|sheet|http|found|24/i.test(x.message), x);
      if (kind === 'timeout') break;
    }
    check(`${name}: log says ${kind}, without tokens`, log().includes(`"kind":"${kind}"`) && !/eyJ|federated/.test(log()), log());
  });
});
for (const [name, audience, env] of [
  ['Default Vercel audience', TEAM, { GCP_AUDIENCE: TEAM }],
  ['Audience without https:', PROVIDER, { GCP_AUDIENCE: PROVIDER }],
  ['Fresh update cell', `https:${PROVIDER}`, CELL],
]) scenario(async (w) => {
  w.g.rows = ROWS(); w.g.audience = audience; w.g.cell = serial(Date.now() - 2 * HOUR);
  await withServer(w, { ...CONFIG, ...env }, async ({ claim }) => { const r = await claim('8RBLA3'); check(`${name}: verified`, r.status === 'verified', r); });
});

/* 3 ── the form in a real browser */
scenario(async (w) => {
  w.g.rows = ROWS();
  await withServer(w, CONFIG, async ({ base, freeRates }) => {
  const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => existsSync(p));
  const browser = await chromium.launch({ executablePath: exe });
  for (const [label, width] of [['mobile', 390], ['desktop', 1280]]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    let posts = 0;
    page.on('request', (r) => r.url().endsWith('/api/upstox-claim') && posts++);
    await page.goto(`${base}/partners/upstox`, { waitUntil: 'networkidle' });
    const form = page.locator('form[data-form="upstox-claim"]');
    const panel = form.locator('[data-form-result]');
    check(`Form ${label}: asks only for UCC code and consent`, (await form.locator('input:visible').evaluateAll((els) => els.map((e) => e.name).filter((n) => n !== 'website'))).join() === 'accountId,consent');
    await form.locator('button[type=submit]').click();
    check(`Form ${label}: empty field explained, nothing sent`, /Please enter UCC code\./.test(await form.innerText()) && posts === 0);
    const submit = async (id) => {
      freeRates();
      await form.locator('[name=accountId]').fill(id);
      await form.locator('[name=consent]').check();
      await form.locator('button[type=submit]').click();
      if (id === 'ZZ9999') {
        check(`Form ${label}: button locked while checking`, (await form.locator('button[type=submit]').isDisabled()) && /Verifying/.test(await form.locator('button[type=submit]').innerText()));
        await form.evaluate((f) => { f.requestSubmit(); f.requestSubmit(); });
      }
      await form.locator('[data-form-result]:not([hidden])').waitFor({ timeout: 15000 });
    };
    for (const [id, want] of [['ZZ9999', SAYS.not_found], ['ab1002', SAYS.first_trade], ['AB1003', SAYS.activation], ['DUP001', 'message us on WhatsApp']]) {
      await submit(id);
      check(`Form ${label}: ${id} message, no link or success window`, (await panel.innerText()).includes(want) && (await form.locator('[data-result-link]').isHidden()) && !(await page.locator('[data-success-modal][open]').count()), await panel.innerText());
      if (shots) await page.screenshot({ path: `${shots}/claim-${id}-${label}.png` });
    }
    check(`Form ${label}: one request per submission`, posts === 4, String(posts));
    await submit('8RBLA3');
    const cta = page.locator('[data-success-modal][open] [data-success-action]');
    await cta.waitFor({ timeout: 5000 });
    check(`Form ${label}: success window with message and Join VIP Club link`, /^https:\/\/t\.me\/\+test/.test(await cta.getAttribute('href')) && (await page.locator('[data-success-message]').innerText()) === SAYS.verified && (await page.locator('[data-success-community]').isHidden()));
    if (shots) await page.screenshot({ path: `${shots}/claim-success-${label}.png` });
    check(`Form ${label}: no sideways scrolling`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.close();
    if (label === 'desktop') {
      const p2 = await browser.newPage();
      await p2.route('**/api/upstox-claim', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, status: 'unavailable', title: 'Verification Temporarily Unavailable', message: 'We’re currently unable to verify your details. Please try again later.' }) }));
      await p2.goto(`${base}/partners/upstox`, { waitUntil: 'networkidle' });
      const f2 = p2.locator('form[data-form="upstox-claim"]');
      await f2.locator('[name=accountId]').fill('8RBLA3'); await f2.locator('[name=consent]').check(); await f2.locator('button[type=submit]').click();
      await f2.locator('[data-form-result]:not([hidden])').waitFor({ timeout: 15000 });
      check('Form: technical error shown, not "not found"', /Temporarily Unavailable/.test(await f2.locator('[data-form-result]').innerText()));
    }
  }
  await browser.close();
  });
});

/* 4 ── before the settings arrive */
scenario(async (w) => {
  await withServer(w, { ...CONFIG, UPSTOX_VERIFICATION_ENABLED: '', GCP_AUDIENCE: '', UPSTOX_TELEGRAM_BOT_TOKEN: '' }, async ({ claim, log }) => {
    const r = await claim('8RBLA3');
    check('Not configured: temporary message, nothing contacted', r.http === 503 && r.status === 'unavailable' && w.g.reads === 0 && [...w.redis.keys()].every((k) => k.startsWith('mbl:rate:')), r);
    check('Not configured: no invented names', !/UPSTASH|GCP_PROJECT_NUMBER|FORM_SECRET/.test(log()), log());
    check('Not configured: log names the missing settings', /not_configured.*UPSTOX_VERIFICATION_ENABLED.*GCP_AUDIENCE.*UPSTOX_TELEGRAM_BOT_TOKEN/.test(log()));
  });
});

/* 5 ── on Vercel: read-only disk, several instances */
const VERCEL = { VERCEL: '1', MOCK_READ_ONLY_DISK: '1', SUBMISSIONS_DIR: '', SUBMISSIONS_DRIVER: '' };
const SHEET_COPY = { SUBMISSIONS_WEBHOOK_URL: 'https://script.google.com/macros/s/x/exec', SUBMISSIONS_WEBHOOK_SECRET: 'FORMS-SECRET' };
for (const driver of ['', 'file', 'file+webhook']) scenario(async (w) => {
  w.g.rows = ROWS();
  await withServer(w, { ...CONFIG, ...VERCEL, ...SHEET_COPY, SUBMISSIONS_DRIVER: driver }, async ({ claim, log }) => {
    const r = await claim('8RBLA3');
    check(`Vercel, SUBMISSIONS_DRIVER="${driver}": verified, copy in the forms sheet, disk not touched`, r.status === 'verified' && w.forms.rows.length === 1 && w.forms.rows[0].values.accountId === '8RBLA3' && !/EROFS|copy_failed/.test(log()), log());
    check(`Vercel, SUBMISSIONS_DRIVER="${driver}": a file setting is reported`, /file_storage_ignored/.test(log()) === !!driver);
  });
});
scenario(async (w) => {
  w.g.rows = ROWS();
  await withServer(w, { ...CONFIG, ...VERCEL }, async ({ claim, log }) => {
    const r = await claim('8RBLA3');
    const kept = (w.lists.get('mbl:upstox:copies') ?? []).map((x) => JSON.parse(x));
    check('Vercel without a webhook: verified, copy kept in Redis', r.status === 'verified' && kept.length === 1 && kept[0].values.accountId === '8RBLA3' && kept[0].reference === r.reference, kept);
    check('Vercel without a webhook: log names the variable', /copy_not_configured.*SUBMISSIONS_WEBHOOK_URL/.test(log()) && /"stored":"redis"/.test(log()) && !/EROFS/.test(log()), log());
  });
});
scenario(async (w) => {
  w.g.rows = ROWS(); w.forms.ok = false;
  await withServer(w, { ...CONFIG, ...VERCEL, ...SHEET_COPY }, async ({ claim, log }) => {
    const r = await claim('8RBLA3');
    check('Forms sheet refuses the copy: kept in Redis, logged without secrets', r.status === 'verified' && w.lists.get('mbl:upstox:copies')?.length === 1 && /copy_failed/.test(log()) && !/FORMS-SECRET|8RBLA3/.test(log()), log());
  });
});

/* 6 ── settings */
for (const [name, env, list, names] of [
  ['the settings from the production log', { UPSTOX_VERIFICATION_ENABLED: '', UPSTOX_SHEET_ID: '', UPSTOX_SHEET_TAB: '', ...NO_REDIS }, 'missing', ['UPSTOX_VERIFICATION_ENABLED', 'UPSTOX_SHEET_ID', 'UPSTOX_SHEET_TAB']],
  ['only the Redis token', { UPSTASH_REDIS_REST_TOKEN: ' ' }, 'missing', ['UPSTASH_REDIS_REST_TOKEN']],
  ['a token from the other pair', { UPSTASH_REDIS_REST_TOKEN: '', KV_REST_API_TOKEN: 'r' }, 'missing', ['UPSTASH_REDIS_REST_TOKEN']],
  ['FORM_SECRET placeholder', { FORM_SECRET: 'change-me-to-a-long-random-string' }, 'missing', ['FORM_SECRET']],
  ['FORM_SECRET unset', { FORM_SECRET: '', ...NO_REDIS }, 'missing', ['FORM_SECRET']],
  ['redis:// address', { UPSTASH_REDIS_REST_URL: 'rediss://default:HIDDEN@redis.test:6379' }, 'invalid', ['UPSTASH_REDIS_REST_URL']],
  ['switched off', { UPSTOX_VERIFICATION_ENABLED: 'false' }, 'invalid', ['UPSTOX_VERIFICATION_ENABLED (not "true")']],
  ['whole sheet address as ID', { UPSTOX_SHEET_ID: 'https://docs.google.com/spreadsheets/d/HIDDEN/edit' }, 'invalid', ['UPSTOX_SHEET_ID']],
]) scenario(async (w) => {
  await withServer(w, { ...CONFIG, ...VERCEL, KV_REST_API_URL: '', KV_REST_API_TOKEN: '', ...env }, async ({ claim, log }) => {
    const r = await claim('8RBLA3');
    const line = /\[upstox\] (\{"event":"not_configured".*\})/.exec(log());
    const said = line ? JSON.parse(line[1]) : {};
    check(`Settings, ${name}: 503, exact names logged, no values`, r.http === 503 && r.status === 'unavailable' && said[list]?.join() === names.join() && !said[list === 'missing' ? 'invalid' : 'missing'].length && !/HIDDEN/.test(log()) && !w.g.reads, log());
  });
});
scenario(async (w) => {
  w.g.rows = ROWS();
  const padded = Object.fromEntries(Object.entries({ ...CONFIG, ...SHEET_COPY }).map(([k, v]) => [k, ` ${v}\n`]));
  await withServer(w, { ...padded, ...VERCEL }, async ({ claim, log }) => check('Spaces and line breaks around values do no harm', (await claim('8RBLA3')).status === 'verified', log()));
});
scenario(async (w) => {
  w.g.rows = ROWS();
  await withServer(w, { ...CONFIG, ...VERCEL, ...SHEET_COPY, UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '', KV_REST_API_URL: 'https://redis.test', KV_REST_API_TOKEN: 'r' }, async ({ claim }) => check('KV_REST_API_* names work too', (await claim('8RBLA3')).status === 'verified'));
});

/* 7 ── rate limits across instances, and Redis trouble */
scenario(async (w) => {
  w.g.rows = ROWS();
  const env = { ...CONFIG, ...VERCEL, ...SHEET_COPY };
  await withServer(w, env, (a) => withServer(w, env, async (b) => {
    const codes = [];
    for (let i = 0; i < 10; i++) codes.push((await (i % 2 ? a : b).claim(`ZR00${i}`, { keepRate: true })).http);
    check('Two instances share the Upstox limit: 8 pass, then 429', codes.join() === '200,200,200,200,200,200,200,200,429,429', codes);
    a.freeRates();
    w.redis.down = true;
    const reads = w.g.reads;
    const r = await a.claim('8RBLA3');
    check('Redis failing: refused as a technical error, not counted per instance', r.http === 503 && r.status === 'unavailable' && !!r.title && !w.invites.length && w.g.reads === reads && /rate_limit_store_failed.*request refused/.test(a.log()), r);
    w.redis.down = false;
    check('Redis back: works again', (await a.claim('8RBLA3')).status === 'verified');
  }));
});

/* 8 ── the current setup: Vercel without Redis */
scenario(async (w) => {
  const { g, tg, invites, forms } = w;
  g.rows = ROWS();
  const env = { ...CONFIG, ...VERCEL, ...SHEET_COPY, ...NO_REDIS, RATE_LIMIT_CLAIM: '500/600', RATE_LIMIT_UPSTOX: '500/600' };
  await withServer(w, env, async ({ claim, log }) => {
    const refused = (r, status) => r.http === 200 && r.status === status && r.message === SAYS[status] && !('inviteLink' in r);
    let r = await claim('8rbla3');
    const first = r.inviteLink;
    check('No Redis, B: exact message, single-use link', r.http === 200 && r.status === 'verified' && r.message === SAYS.verified && /^https:\/\/t\.me\/\+test/.test(first) && invites[0].member_limit === 1 && invites[0].chat_id === '-100123', r);
    check('No Redis: repeat gets the same link', (await claim(' 8RBLA3 ')).inviteLink === first && invites.length === 1);
    r = await claim('ZZ9999'); check('No Redis, A: exact message', refused(r, 'not_found'), r);
    r = await claim('AB1002'); check('No Redis, C: exact message', refused(r, 'first_trade'), r);
    r = await claim('AB1003'); check('No Redis, D: exact message', refused(r, 'activation'), r);
    for (const id of ['DUP001', 'ODD001', 'ODD003']) { r = await claim(id); check(`No Redis: ${id === 'DUP001' ? 'duplicate UCC' : 'unclear status ' + id} gets no link`, r.status === 'review' && !r.inviteLink, r); }
    tg.delay = 1500;
    const both = await Promise.all([claim('AB1005'), claim('ab1005'), claim('AB1005')]);
    tg.delay = 0;
    check('No Redis: three at once on one instance, one invite', invites.length === 2 && both.filter((x) => x.http === 409).length === 2, both);
    tg.ok = false;
    r = await claim('AB1006');
    tg.ok = true;
    check('No Redis: Telegram down gives no link, then works', r.http === 503 && !r.inviteLink && (await claim('AB1006')).status === 'verified', r);
    check('No Redis: one copy per UCC in the forms sheet', forms.rows.filter((x) => x.values.accountId.toUpperCase() === '8RBLA3').length === 1);
    check('No Redis: no Redis call, no Redis error, no disk write', w.redisCalls() === 0 && !/REDIS|rate_limit_store|not_configured|copy_|EROFS/i.test(log()), log());
    check('No Redis: log has no secret, link or UCC code, not even part of one', log().includes('uccHash') && !/BOT:SECRET|FORMS-SECRET|test-secret|eyJ|t\.me|8RBLA3|BLA3|AB1002|\*\*\*/i.test(log()), log());
  });
  // The known limit of this setup, kept here so that nobody assumes otherwise
  const before = invites.length;
  await withServer(w, env, async ({ claim }) => check('No Redis, KNOWN LIMIT: a new instance makes a second link for the same UCC', (await claim('8RBLA3')).status === 'verified' && invites.length === before + 1));
});
scenario(async (w) => {
  w.g.rows = ROWS();
  await withServer(w, { ...CONFIG, ...VERCEL, ...NO_REDIS }, async ({ claim }) => {
    const codes = []; let last;
    for (let i = 0; i < 9; i++) codes.push((last = await claim(`ZR00${i}`)).http);
    check('No Redis: 8 tries in 10 minutes, then 429', codes.join() === '200,200,200,200,200,200,200,200,429' && last.status === 'rate_limited', codes);
  });
});
scenario(async (w) => {
  w.g.rows = ROWS();
  await withServer(w, { ...CONFIG, ...VERCEL, ...NO_REDIS, RATE_LIMIT_UPSTOX: '500/600' }, async ({ claim }) => {
    const codes = [];
    for (let i = 0; i < 11; i++) codes.push((await claim('ZZ9999')).http);
    check('No Redis: 10 tries an hour for one UCC, then 429', codes.slice(0, 10).every((c) => c === 200) && codes[10] === 429, codes);
  });
});
scenario(async (w) => {
  w.g.rows = ROWS();
  await withServer(w, { ...CONFIG, ...VERCEL, ...NO_REDIS }, async ({ claim, base, log }) => {
    const r = await claim('8RBLA3');
    check('No Redis, no webhook: still verified', r.status === 'verified' && !!r.inviteLink, r);
    check('No Redis, no webhook: log says nothing was stored, as a warning', new RegExp(`copy_not_configured.*${r.reference}.*SUBMISSIONS_WEBHOOK_URL.*"stored":false`).test(log()) && !/copy_failed|EROFS/.test(log()), log());
    const { token } = await (await fetch(`${base}/api/form-token`)).json();
    await sleep(2700);
    const ind = await fetch(`${base}/api/submit`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ formId: 'ind-claim', token, website: '', values: { fullName: 'Test Trader', mobile: '9876543210', registeredMobile: '9876543210', accountId: '', consent: true } }) });
    const body = await ind.json();
    check('No webhook: other forms still refuse to claim success', ind.status === 500 && body.error === 'storage' && !body.reference, body);
  });
});
scenario(async (w) => {
  w.g.rows = ROWS(); w.forms.ok = false;
  await withServer(w, { ...CONFIG, ...VERCEL, ...SHEET_COPY, ...NO_REDIS }, async ({ claim, log }) => {
    const r = await claim('8RBLA3');
    check('No Redis, webhook failing: verified, loss logged as an error', r.status === 'verified' && /copy_failed.*"stored":false/.test(log()) && !/FORMS-SECRET|8RBLA3/.test(log()), log());
  });
});
scenario(async (w) => {
  w.g.rows = ROWS();
  await withServer(w, { ...CONFIG, ...VERCEL, ...SHEET_COPY, ...NO_REDIS, FORM_SECRET: '' }, async ({ claim, log }) => {
    for (const top of [{}, { token: 'from.another.instance' }]) {
      const r = await claim('8RBLA3', {}, top);
      check('No FORM_SECRET: configuration error, whatever the token', r.http === 503 && r.error === 'configuration' && r.status === 'unavailable' && !r.inviteLink && !/SECRET/.test(JSON.stringify(r)), r);
    }
    check('No FORM_SECRET: named in the log, nothing contacted', /\[upstox\].*not_configured.*FORM_SECRET/.test(log()) && !w.g.reads && !w.invites.length && !w.forms.rows.length, log());
  });
});

// Four at a time keeps the machine responsive
const queue = [...scenarios];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let run; (run = queue.shift()); ) await run().catch((e) => check('scenario finished', false, e.stack));
}));
console.log(`\n${total - failed}/${total} passed`);
process.exit(failed ? 1 : 0);
