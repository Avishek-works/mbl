/** Preloaded into the test server by test-upstox.mjs and test-security.mjs: sends calls to outside services to the test's stand-in server. */
import fs from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';

// Vercel's disk refuses writes.
if (process.env.MOCK_READ_ONLY_DISK) {
  for (const name of ['mkdir', 'appendFile', 'writeFile']) fs[name] = async (p) => { throw Object.assign(new Error(`EROFS: read-only file system, ${name} '${p}'`), { code: 'EROFS' }); };
  syncBuiltinESMExports();
}
const real = globalThis.fetch;
const HOSTS = ['oidc.vercel.com', 'sts.googleapis.com', 'iamcredentials.googleapis.com', 'sheets.googleapis.com', 'api.telegram.org', 'redis.test', 'script.google.com', 'data-api.binance.vision', 'api.kraken.com', 'api.gold-api.com'];
globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  return HOSTS.includes(url.hostname) ? real(`${process.env.UPSTOX_MOCK}/${url.hostname}${url.pathname}${url.search}`, init) : real(input, init);
};
