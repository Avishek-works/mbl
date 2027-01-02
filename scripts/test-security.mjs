/**
 * Security checks for the API and response headers, run against the last build on this computer only.
 * Outside services are stand-ins, so nothing real is contacted: npm run build && npm run test:security
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';

let failed = 0, total = 0;
const check = (name, ok, extra = '') => { total++; if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  ${JSON.stringify(extra)}`}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Stand-in Redis, Google Sheets script and market feeds. */
async function world() {
  const w = { redis: new Map(), redisUp: true, sheet: 'ok', rows: [], feedCalls: 0, dir: mkdtempSync(path.join(tmpdir(), 'mbl-sec-')) };
  const run = ([cmd, key, ...a]) => {
    if (cmd === 'EVAL') return a.slice(1, 1 + a[0]).map((k) => { const n = (w.redis.get(k) ?? 0) + 1; w.redis.set(k, n); return n; });
    if (cmd === 'SET') { w.redis.set(key, a[0]); return 'OK'; }
    if (cmd === 'GET') return w.redis.get(key) ?? null;
    throw new Error(cmd);
  };
  const server = createServer(async (req, res) => {
    let body = ''; for await (const c of req) body += c;
    const host = req.url.split('/')[1];
    const send = (o, s = 200) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (host === 'redis.test') return w.redisUp ? send({ result: run(JSON.parse(body)) }) : send({ error: 'down' }, 500);
    if (host === 'script.google.com') {
      if (w.sheet === 'html') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<html>Sign in</html>'); }
      if (w.sheet === 'refused') return send({ ok: false, error: 'unauthorized' });
      const b = JSON.parse(body); w.rows.push(b); return send({ ok: true, reference: b.reference });
    }
    if (/binance|kraken|gold-api/.test(host)) { w.feedCalls++; await sleep(200); return send({}, 503); }
    send({}, 404);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  w.url = `http://127.0.0.1:${server.address().port}`;
  w.close = () => { server.close(); rmSync(w.dir, { recursive: true, force: true }); };
  return w;
}

async function start(w, env = {}) {
  const child = spawn(process.execPath, ['--import', new URL('./upstox-mock-fetch.mjs', import.meta.url).href, 'scripts/serve-build.mjs'], {
    env: { ...process.env, FORM_SECRET: 'test-secret', SUBMISSIONS_DRIVER: 'webhook', SUBMISSIONS_WEBHOOK_URL: 'https://script.google.com/macros/s/x/exec', SUBMISSIONS_WEBHOOK_SECRET: 'SHEET-SECRET', SUBMISSIONS_DIR: w.dir, UPSTASH_REDIS_REST_URL: 'https://redis.test', UPSTASH_REDIS_REST_TOKEN: 'REDIS-SECRET', UPSTOX_MOCK: w.url, ...env },
  });
  const s = { log: '', stop: () => child.kill() };
  s.base = await new Promise((resolve, reject) => {
    const read = (d) => { s.log += d; const m = /Ready (\S+)/.exec(s.log); if (m) resolve(m[1]); };
    child.stdout.on('data', read); child.stderr.on('data', read);
    child.once('exit', () => reject(new Error(`server did not start (run "npm run build" first):\n${s.log}`)));
  });
  s.token = (await (await fetch(`${s.base}/api/form-token`)).json()).token;
  s.send = async (body, headers = {}, route = '/api/submit') => {
    const res = await fetch(s.base + route, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
    const text = await res.text(); let data = {}; try { data = JSON.parse(text); } catch {}
    return { status: res.status, data, text, headers: res.headers };
  };
  return s;
}
let n = 0;
const ip = () => ({ 'x-test-ip': `10.1.${(n / 250) | 0}.${(n++ % 250) + 1}` });
const ind = (s, over = {}, top = {}) => ({ formId: 'ind-claim', token: s.token, website: '', page: '/partners/ind', idempotencyKey: `key-${n++}-abcdef`, values: { fullName: 'Test Trader', mobile: '9876543210', registeredMobile: '9876543210', accountId: '', consent: true, ...over }, ...top });
const contact = (s, message, over = {}) => ({ formId: 'contact', token: s.token, idempotencyKey: `msg-${n++}-abcdef`, values: { name: "Zoë O'Brien-D’Souza", email: 'test@example.com', topic: 'other', message, consent: true, ...over } });

const groups = [
  async function headersAndMethods() {
    const w = await world(); const s = await start(w);
    try {
      for (const p of ['/', '/partners/ind', '/no-such-page', '/api/form-token', '/robots.txt']) {
        const h = (await fetch(s.base + p)).headers;
        const missing = ['content-security-policy', 'strict-transport-security', 'x-content-type-options', 'x-frame-options', 'referrer-policy', 'permissions-policy'].filter((k) => !h.get(k));
        check(`Headers present: ${p}`, !missing.length, missing);
      }
      const csp = (await fetch(s.base)).headers.get('content-security-policy');
      check('CSP: scripts need our origin or a hash, no unsafe-inline or eval', !/unsafe/.test(/script-src[^;]*/.exec(csp)[0]) && /sha256-/.test(csp), csp);
      for (const [m, p] of [['PUT', '/api/submit'], ['GET', '/api/submit'], ['DELETE', '/api/upstox-claim'], ['GET', '/api/upstox-claim'], ['POST', '/api/market'], ['POST', '/api/form-token'], ['DELETE', '/api/live-status']]) {
        const r = await fetch(s.base + p, { method: m, headers: { origin: s.base } });
        check(`Method ${m} ${p}: 405 with Allow`, r.status === 405 && !!r.headers.get('allow'), r.status);
      }
      check('HEAD /api/market still works', (await fetch(`${s.base}/api/market`, { method: 'HEAD' })).status === 200);
      for (const p of ['/admin', '/dashboard', '/.env', '/.git/config', '/.data/submissions/ind-claim.jsonl', '/api/submissions', '/api/admin', '/..%2f..%2f.env']) check(`No access: ${p}`, (await fetch(s.base + p)).status === 404);
      const img = await fetch(`${s.base}/_image?href=/images/live-session-1280.webp&w=3000&f=png`);
      const original = readFileSync('public/images/live-session-1280.webp');
      check('Image endpoint does no resizing work', img.status !== 200 || original.equals(Buffer.from(await img.arrayBuffer())), img.status);
      const remote = await fetch(`${s.base}/_image?href=https://evil.example/x.png&w=10`);
      check('Image endpoint does not fetch other sites', remote.status >= 400, remote.status);
    } finally { s.stop(); w.close(); }
  },
  async function badRequests() {
    const w = await world(); const s = await start(w);
    try {
      await sleep(2700);
      const cases = [
        ['Invalid JSON', '{"formId":', {}, 400], ['Array instead of object', '[]', {}, 400], ['null', 'null', {}, 400], ['values as array', { ...ind(s), values: [] }, {}, 400],
        ['Unknown form', { ...ind(s), formId: 'nope' }, {}, 400], ['formId "constructor"', { ...ind(s), formId: 'constructor' }, {}, 400], ['formId "__proto__"', { ...ind(s), formId: '__proto__' }, {}, 400],
        ['Oversized body', { ...ind(s), pad: 'x'.repeat(40_000) }, {}, 413], ['Wrong content type', 'a=b', { 'content-type': 'text/plain' }, 415],
        ['Another site', ind(s), { origin: 'https://evil.example' }, 403], ['Origin "null"', ind(s), { origin: 'null' }, 403], ['Look-alike origin', ind(s), { origin: `${s.base}.evil.example` }, 403],
        ['No token', { ...ind(s), token: undefined }, {}, 400], ['Forged token', { ...ind(s), token: `${Date.now() - 5000}.abc.def` }, {}, 400],
        ['Bad mobile', ind(s, { mobile: '12345' }), {}, 422], ['Missing consent', ind(s, { consent: false }), {}, 422], ['Object as name', ind(s, { fullName: { $ne: null } }), {}, 422],
        ['Script in name', ind(s, { fullName: '<script>alert(1)</script>' }), {}, 422], ['SQL in account ID', ind(s, { accountId: "1' OR '1'='1" }), {}, 422], ['5,000-character name', ind(s, { fullName: 'a'.repeat(5000) }), {}, 422],
        ['Bad email', contact(s, 'Hello there friends', { email: 'not-an-email' }), {}, 422], ['Topic not in list', contact(s, 'Hello there friends', { topic: 'admin' }), {}, 422],
      ];
      for (const [name, body, headers, want] of cases) {
        for (const route of ['/api/submit', ...(want < 420 && !/form/i.test(name) ? ['/api/upstox-claim'] : [])]) {
          const r = await s.send(body, { ...ip(), ...headers }, route);
          check(`${name}: ${want} ${route}`, r.status === want && !/\bat |node_modules|Error:/.test(r.text), [r.status, r.text.slice(0, 200)]);
        }
      }
      check('Nothing was stored by any of them', w.rows.length === 0, w.rows);
      const chunked = await fetch(`${s.base}/api/submit`, { method: 'POST', duplex: 'half', headers: { 'content-type': 'application/json', ...ip() }, body: new ReadableStream({ start(c) { for (let i = 0; i < 50; i++) c.enqueue(new TextEncoder().encode('x'.repeat(1000))); c.close(); } }) });
      check('Oversized body without a declared length: 413', chunked.status === 413, chunked.status);
      const cors = await fetch(`${s.base}/api/submit`, { method: 'OPTIONS', headers: { origin: 'https://evil.example', 'access-control-request-method': 'POST' } });
      check('Cross-origin preflight gets no permission', !cors.headers.get('access-control-allow-origin'), [...cors.headers]);
      check('Honeypot: looks fine, stores nothing', (await s.send({ ...ind(s), website: 'http://spam' }, ip())).status === 200 && w.rows.length === 0);
      const html = `<img src=x onerror=alert(1)> '; DROP TABLE users; -- =HYPERLINK("http://x")`;
      const ok = await s.send(contact(s, html), ip());
      check('Harmless special characters accepted; HTML and SQL kept as plain text', ok.status === 200 && w.rows.at(-1).values.message === html && !ok.text.includes('onerror'), ok.text);
      check('Security log has events, no personal data', /"request_refused"/.test(s.log) && /"token_refused"/.test(s.log) && /"honeypot"/.test(s.log) && !/9876543210|test@example|10\.1\.0\./.test(s.log));
    } finally { s.stop(); w.close(); }
  },
  async function limitsAndDuplicates() {
    const w = await world(); const [a, b] = await Promise.all([start(w), start(w)]); // two instances, one Redis
    try {
      await sleep(2700);
      const who = { 'x-test-ip': '203.0.113.7' };
      const codes = [];
      for (let i = 0; i < 14; i++) codes.push((await (i % 2 ? a : b).send(contact(i % 2 ? a : b, `Message number ${i} from a visitor`), who)).status);
      check('Limit is shared by two server instances: 10 pass, then 429', codes.slice(0, 10).every((c) => c === 200) && codes.slice(10).every((c) => c === 429), codes);
      const r = await a.send(contact(a, 'One more message here'), who);
      check('429 has Retry-After and a clear message', Number(r.headers.get('retry-after')) > 0 && /try again in/i.test(r.data.message), r);
      check('Other visitors are not affected', (await a.send(contact(a, 'Hello from elsewhere'), ip())).status === 200);
      check('429s are logged, thinned out', /"rate_limited"/.test(a.log + b.log) && (a.log + b.log).split('"rate_limited"').length <= 3);
      const v6 = []; for (let i = 0; i < 12; i++) v6.push((await a.send('{', { 'x-test-ip': `2001:db8:1:2::${i + 1}` })).status);
      check('IPv6: changing address inside one network does not help', v6.at(-1) === 429, v6);
      check('IPv6: a different network is separate', (await a.send('{', { 'x-test-ip': '2001:db8:1:3::1' })).status === 400);
      check('Stored rate keys hold no IP address', ![...w.redis.keys()].some((k) => /203\.0|2001:db8/.test(k)));

      const before = w.rows.length;
      const one = await a.send(ind(a, { mobile: '9000000001' }), ip());
      const two = await b.send(ind(b, { mobile: '9000000001' }), ip());
      check('Same claim again on another instance: same reference, one record', one.data.reference === two.data.reference && two.data.duplicate === true && w.rows.length === before + 1, [one.data, two.data]);
      const three = await b.send(ind(b, { mobile: '9000000002' }), ip());
      check('Different claim: new reference', three.data.reference !== one.data.reference && w.rows.length === before + 2);

      let feed = []; for (let i = 0; i < 125; i++) feed.push(fetch(`${a.base}/api/market`, { headers: who }).then((x) => x.status));
      w.feedCalls = 0; feed = await Promise.all(feed);
      check('Market API: 125 quick requests, over 120 refused', feed.filter((c) => c === 429).length === 5, feed.filter((c) => c === 429).length);
      check('Market API: a burst makes one call per provider', w.feedCalls <= 4, w.feedCalls);
      const m = await (await fetch(`${b.base}/api/market`)).json();
      check('Market feeds down: no made-up prices', m.quotes.every((q) => q.price === null), m.quotes);
      const tok = []; for (let i = 0; i < 62; i++) tok.push((await fetch(`${a.base}/api/form-token`, { headers: { 'x-test-ip': '203.0.113.8' } })).status);
      check('Form tokens: limited after 60', tok[59] === 200 && tok[61] === 429);
    } finally { a.stop(); b.stop(); w.close(); }
  },
  async function outages() {
    const w = await world(); const s = await start(w); const bare = await start(w, { VERCEL: '1', UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '', KV_REST_API_URL: '', KV_REST_API_TOKEN: '', RATE_LIMIT_SUBMIT: '3/60' });
    try {
      await sleep(2700);
      w.redisUp = false;
      const r = await s.send(ind(s), ip());
      check('Redis down: genuine claim still saved', r.status === 200 && w.rows.length === 1, r.text);
      const codes = []; for (let i = 0; i < 12; i++) codes.push((await s.send('{', { 'x-test-ip': '203.0.113.9' })).status);
      check('Redis down: still limited per instance, and logged', codes.at(-1) === 429 && /rate_limit_store_failed/.test(s.log), codes);
      for (const mode of ['html', 'refused']) {
        w.sheet = mode;
        const x = await s.send(ind(s, { mobile: mode === 'html' ? '9000000011' : '9000000012' }), ip());
        check(`Google Sheets failing (${mode}): error, no false success, no details leaked`, x.status === 500 && x.data.ok === false && !x.data.reference && !/google|sheet|unauthorized/i.test(x.text), x.text);
      }
      w.sheet = 'ok';
      check('After the outage the same claim goes through', (await s.send(ind(s, { mobile: '9000000011' }), ip())).status === 200);
      const c2 = []; for (let i = 0; i < 5; i++) c2.push((await bare.send('{', { 'x-test-ip': '203.0.113.10' })).status);
      check('Limit can be changed by setting (3/60)', c2.join() === '400,400,400,429,429', c2);
      check('No Redis on Vercel: a valid setup, no error logged', !/rate_limit_store|REDIS/.test(bare.log), bare.log);
      check('Logs hold no secrets', !/SHEET-SECRET|REDIS-SECRET|test-secret/.test(s.log + bare.log));
    } finally { s.stop(); bare.stop(); w.close(); }
  },
  async function publicFiles() {
    const root = '.vercel/output/static';
    const files = readdirSync(root, { recursive: true }).filter((f) => /\.(html|js|css|txt|xml|json|webmanifest)$/.test(f));
    const bad = files.filter((f) => /PRIVATE KEY|FORM_SECRET|WEBHOOK_SECRET|BOT_TOKEN|UPSTASH|KV_REST|API_KEY|service_account|AIza[\w-]{30}|\d{8,10}:AA[\w-]{30}|script\.google\.com/.test(readFileSync(path.join(root, f), 'utf8')));
    check(`No secrets or secret names in ${files.length} public files`, !bad.length, bad);
    check('No source maps published', !readdirSync(root, { recursive: true }).some((f) => f.endsWith('.map')) && !existsSync(path.join(root, '.env')));
  },
];
await Promise.all(groups.map((g) => g().catch((e) => check(`${g.name} finished`, false, e.stack))));
console.log(`\n${total - failed}/${total} passed`);
process.exit(failed ? 1 : 0);
