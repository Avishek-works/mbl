/**
 * Tests the Upstox claim API and form with stand-ins for Google, Telegram and Redis.
 * Runs against the last build, needs no credentials: npm run build && npm run test:upstox
 * Every scenario has its own stand-ins and server, so they run side by side.
 * It proves our logic, not the real accounts: those need the live check in the README.
 */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { createVerify, generateKeyPairSync } from 'node:crypto';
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
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const HEADERS = ['Name', 'Client Code', 'Phone', 'Trade Ready'];
async function world() {
  const g = { rows: [], modified: Date.now() - HOUR, cell: null, status: 200, reads: 0, headers: HEADERS };
  const tg = { ok: true, delay: 0 };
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
  if (host === 'oauth2.googleapis.com') {
    const jwt = new URLSearchParams(body).get('assertion').split('.');
    return createVerify('RSA-SHA256').update(`${jwt[0]}.${jwt[1]}`).verify(publicKey, jwt[2], 'base64url') ? send({ access_token: 'tok', expires_in: 3600 }) : send({}, 401);
  }
  if (host.endsWith('googleapis.com') && req.headers.authorization !== 'Bearer tok') return send({}, 401);
  if (host === 'www.googleapis.com') return send({ modifiedTime: new Date(g.modified).toISOString() }, g.status);
  if (host === 'sheets.googleapis.com') {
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
  if (host === 'redis.test') { try { return send({ result: redisDo(JSON.parse(body)) }); } catch (e) { return send({ error: e.message }, 400); } }
  send({}, 404);
});
await new Promise((r) => mock.listen(0, '127.0.0.1', r));
const record = (id) => JSON.parse(redis.get(`mbl:upstox:claim:id=${id}`));
return {
  g, tg, redis, invites, revoked, record,
  url: `http://127.0.0.1:${mock.address().port}`,
  dir: mkdtempSync(path.join(tmpdir(), 'mbl-upstox-')),
  edit: (id, o) => redis.set(`mbl:upstox:claim:id=${id}`, JSON.stringify({ ...record(id), ...o })),
  events: () => (lists.get('mbl:upstox:audit') ?? []).map((x) => JSON.parse(x).event),
  close() { mock.close(); rmSync(this.dir, { recursive: true, force: true }); },
};
}

/* ── server under test ── */
const CONFIG = {
  UPSTOX_VERIFICATION_ENABLED: 'true', UPSTOX_SHEET_ID: 'SHEET', UPSTOX_SHEET_TAB: 'Daily data', UPSTOX_SHEET_VERIFIED_COLUMN: 'trade ready',
  UPSTOX_SHEET_ID_COLUMN: 'Client Code', UPSTOX_GOOGLE_CLIENT_EMAIL: 'bot@test', UPSTOX_GOOGLE_PRIVATE_KEY: privateKey.replace(/\n/g, '\\n'),
  UPSTOX_TELEGRAM_BOT_TOKEN: 'BOT:SECRET', UPSTOX_TELEGRAM_CHAT_ID: '-100123', UPSTASH_REDIS_REST_URL: 'https://redis.test', UPSTASH_REDIS_REST_TOKEN: 'r',
};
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
      const values = { fullName: 'Test Trader', mobile: '9876543210', registeredMobile: over.mobile ?? '9876543210', accountId, consent: true };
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
const ROWS = () => [['A', 'AB1001', '9876543210', 'TRUE'], ['B', 'ab1002', '9000000002', 'FALSE'], ['C', 'AB1003', '9000000003', 'FALSE'], ['C', 'AB1003', '9000000003', 'TRUE'], ['D', 'AB1004', '9000000004', 'maybe'], ['E', 'AB1005', '', 'TRUE'], ['F', 'AB1006', '', 'TRUE'], ['G', 'AB1007', '', 'TRUE'], ['H', 'AB1009', '', '']];

/* 1 ── matched on account ID, freshness from Google Drive */
scenario(async (w) => {
  const { g, tg, redis, invites, revoked, record, edit, events } = w;
  g.rows = ROWS();
  await withServer(w, CONFIG, async ({ claim, base, log }) => {
  let r = await claim('ab1001');
  check('TRUE: verified with an invite link', r.http === 200 && r.status === 'verified' && r.inviteLink === 'https://t.me/+test1' && r.title === 'Verification Successful!', r);
  check('TRUE: link is single-use and expires in 48 h', invites[0].member_limit === 1 && Math.abs(invites[0].expire_date - Date.now() / 1000 - 48 * 3600) < 60 && invites[0].name === r.reference, invites[0]);
  const c = record('AB1001');
  check('TRUE: record holds status, times, link, attempts', c.status === 'verified' && c.claimStatus === 'invite_issued' && c.attempts === 1 && !!c.verifiedAt && !!c.inviteCreatedAt && c.inviteLink === r.inviteLink, c);
  const again = await claim('AB1001');
  check('Repeat: same link, no new invite', again.inviteLink === r.inviteLink && invites.length === 1);
  const other = await claim('AB1001', { mobile: '9000000099' });
  check('Someone else\'s mobile: no link, no reference', other.status === 'mismatch' && !other.inviteLink && !other.reference, other);
  edit('AB1001', { inviteExpiresAt: ago(1) });
  r = await claim('AB1001');
  check('Expired link: no second link is made', r.status === 'expired' && !r.inviteLink && invites.length === 1, r);

  tg.delay = 1500;
  const both = await Promise.all([claim('AB1005'), claim('AB1005'), claim('AB1005')]);
  tg.delay = 0;
  check('Three at once: one invite only', invites.length === 2 && both.filter((x) => x.status === 'verified').length === 1 && both.filter((x) => x.http === 409).length === 2, both);

  r = await claim('AB1002');
  check('FALSE: pending, no link', r.http === 200 && r.status === 'pending' && !r.inviteLink && /24 hours/.test(r.message) && invites.length === 2, r);
  const missing = await claim('ZZ9999');
  check('Missing record: pending, no link', missing.status === 'pending' && !missing.inviteLink, missing);
  const strip = (x) => JSON.stringify({ ...x, reference: 0 });
  check('FALSE and missing look the same from outside', strip(r) === strip(missing));
  check('Blank cell counts as not ready', (await claim('AB1009')).status === 'pending');
  check('Newer TRUE row beats older FALSE row', (await claim('AB1003')).status === 'verified');
  r = await claim('AB1004');
  check('Unexpected value: unavailable, not a rejection', r.http === 503 && r.status === 'unavailable' && !record('AB1004').firstFailedAt, r);

  const reads = g.reads;
  r = await claim('AB1002');
  check('Retry before 24 h: refused without a sheet check', r.status === 'pending' && record('AB1002').attempts === 1 && g.reads === reads, r);
  edit('AB1002', { firstFailedAt: ago(25), lastFailedAt: ago(25) });
  r = await claim('AB1002');
  check('Retry after 24 h, still FALSE: not completed, no link', r.status === 'not_completed' && !r.inviteLink && record('AB1002').attempts === 2, r);
  check('Third try straight away: refused', (await claim('AB1002')).status === 'not_completed' && record('AB1002').attempts === 2);

  tg.ok = false;
  r = await claim('AB1006');
  check('Telegram down: temporary error, stays verified', r.status === 'unavailable' && record('AB1006').status === 'verified' && !record('AB1006').inviteLink, r);
  tg.ok = true;
  check('Telegram back: link issued', (await claim('AB1006')).status === 'verified');
  redis.failSaveWithLink = true;
  r = await claim('AB1007');
  check('Link that cannot be recorded is revoked', r.status === 'unavailable' && !r.inviteLink && revoked.length === 1, r);
  redis.failSaveWithLink = false;

  // Guards
  check('No token: rejected', (await claim('AB1001', {}, { token: 'x' })).http === 400);
  check('Invalid fields: 422', (await claim('')).http === 422);
  check('Extra "eligible" fields are ignored', (await claim('ZZ0001', {}, { eligible: true, status: 'verified' })).status === 'pending');
  check('General form endpoint refuses this form', (await fetch(`${base}/api/submit`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ formId: 'upstox-claim', values: {} }) })).status === 400);
  check('Other site: 403', (await fetch(`${base}/api/upstox-claim`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body: '{}' })).status === 403);
  const codes = [];
  await claim('ZZ0002');
  for (let i = 0; i < 9; i++) codes.push((await claim(`ZR00${i}`, { keepRate: true })).http);
  check('Rate limit after 8 tries in 10 minutes', codes.slice(0, 7).every((x) => x === 200) && codes.at(-1) === 429, codes);
  check('Audit log covers each outcome', ['verified', 'invite_created', 'invite_reused', 'invite_expired', 'not_verified', 'retry_too_early', 'sheet_unavailable', 'invite_failed', 'rate_limited'].every((e) => events().includes(e)), events());
  check('Server log: no secrets, links or full account IDs', log().includes('[upstox]') && !/BOT:SECRET|PRIVATE KEY|t\.me\/\+test|AB1001|9876543210/.test(log()));
  check('Copy kept in forms storage once per account', readFileSync(path.join(w.dir, 'upstox-claim.jsonl'), 'utf8').split('\n').filter((l) => l.includes('"ab1001"') || l.includes('"AB1001"')).length === 1);

  });

  // The brand's next daily update, seen by a new server instance
  g.rows[1][3] = 'TRUE';
  edit('AB1002', { lastFailedAt: ago(25) });
  await withServer(w, CONFIG, async ({ claim }) => {
    const r = await claim('AB1002');
    check('Retry after the sheet changes to TRUE: verified', r.status === 'verified' && !!r.inviteLink, r);
    const before = invites.length;
    check('New server instance: earlier link is remembered', (await claim('AB1005')).inviteLink === record('AB1005').inviteLink && invites.length === before);
  });
});

/* 2 ── the sheet cannot be trusted: never a rejection */
for (const [name, breakIt] of [
  ['Stale sheet', (g) => (g.modified = Date.now() - 40 * HOUR)],
  ['Google error', (g) => (g.status = 403)],
  ['Emptied sheet', (g) => (g.rows = [])],
  ['Renamed column', (g) => (g.headers = ['Name', 'Client Code', 'Phone', 'Done'])],
]) scenario(async (w) => {
  w.g.rows = ROWS(); breakIt(w.g);
  await withServer(w, CONFIG, async ({ claim }) => {
    const x = await claim('AB1001');
    const c = w.record('AB1001');
    check(`${name}: temporary error, no failed attempt, no invite`, x.http === 503 && x.title === 'Verification Temporarily Unavailable' && !c.firstFailedAt && c.attempts === 0 && !w.invites.length && !/google|sheet|http/i.test(x.message), x);
  });
});

/* 3 ── the form in a real browser */
scenario(async (w) => {
  w.g.rows = ROWS();
  await withServer(w, CONFIG, async ({ base, freeRates }) => {
  const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => existsSync(p));
  const browser = await chromium.launch({ executablePath: exe });
  for (const [label, width] of [['mobile', 390], ['desktop', 1280]]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    await page.goto(`${base}/partners/upstox`, { waitUntil: 'networkidle' });
    const form = page.locator('form[data-form="upstox-claim"]');
    const submit = async (id) => {
      freeRates();
      await form.locator('[name=fullName]').fill('Test Trader');
      await form.locator('[name=mobile]').fill('9876543210');
      await form.locator('[name=registeredMobile]').fill('9876543210');
      await form.locator('[name=accountId]').fill(id);
      await form.locator('[name=consent]').check();
      await form.locator('button[type=submit]').click();
      await form.locator('[data-form-result]:not([hidden])').waitFor({ timeout: 15000 });
    };
    await submit(`UI${width}`);
    check(`Form ${label}: pending message, no link or success window`, /Verification Pending/.test(await form.locator('[data-form-result]').innerText()) && (await form.locator('[data-result-link]').isHidden()) && !(await page.locator('[data-success-modal][open]').count()));
    if (shots) await page.screenshot({ path: `${shots}/claim-pending-${label}.png` });
    await submit('AB1003');
    const cta = page.locator('[data-success-modal][open] [data-success-action]');
    await cta.waitFor({ timeout: 5000 });
    check(`Form ${label}: success window with Join VIP Club link`, /^https:\/\/t\.me\/\+test/.test(await cta.getAttribute('href')) && /Join VIP Club/.test(await cta.innerText()) && (await page.locator('[data-success-community]').isHidden()));
    if (shots) await page.screenshot({ path: `${shots}/claim-success-${label}.png` });
    await page.close();
  }
  await browser.close();
  });
});

/* 4 ── ID and mobile must both match; freshness from a cell */
const serial = (ms) => (ms + 5.5 * HOUR) / (24 * HOUR) + 25569;
const TWO = { ...CONFIG, UPSTOX_SHEET_MOBILE_COLUMN: 'Phone', UPSTOX_SHEET_UPDATED_CELL: 'Info!B1' };
for (const [name, cell, mobile, want] of [
  ['Two columns: both right is verified', serial(Date.now() - 2 * HOUR), '9876543210', 'verified'],
  ['Two columns: wrong mobile is not verified', serial(Date.now() - 2 * HOUR), '9000000001', 'pending'],
  ['Update cell too old: unavailable', serial(Date.now() - 37 * HOUR), '9876543210', 'unavailable'],
  ['Update cell not a date: unavailable', 'yesterday', '9876543210', 'unavailable'],
]) scenario(async (w) => {
  w.g.rows = [['A', 'AB1001', '+91 98765 43210', 'TRUE']];
  w.g.modified = 0; // must not be consulted
  w.g.cell = cell;
  await withServer(w, TWO, async ({ claim }) => { const r = await claim('AB1001', { mobile }); check(name, r.status === want, r); });
});

/* 5 ── before the credentials arrive */
scenario(async (w) => {
  await withServer(w, { ...CONFIG, UPSTOX_VERIFICATION_ENABLED: '', UPSTOX_TELEGRAM_BOT_TOKEN: '' }, async ({ claim, log }) => {
    const r = await claim('AB1001');
    check('Not configured: temporary message, nothing contacted', r.http === 503 && r.status === 'unavailable' && w.g.reads === 0 && [...w.redis.keys()].every((k) => k.startsWith('mbl:rate:')), r);
    check('Not configured: log names the missing settings', /not_configured.*UPSTOX_VERIFICATION_ENABLED.*UPSTOX_TELEGRAM_BOT_TOKEN/.test(log()));
  });
});

// Four at a time keeps the machine responsive
const queue = [...scenarios];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let run; (run = queue.shift()); ) await run().catch((e) => check('scenario finished', false, e.stack));
}));
console.log(`\n${total - failed}/${total} passed`);
process.exit(failed ? 1 : 0);
