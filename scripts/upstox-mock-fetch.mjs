/** Preloaded into the dev server by test-upstox.mjs: sends calls to Google, Telegram and Redis to the test's stand-in server. */
const real = globalThis.fetch;
const HOSTS = ['oauth2.googleapis.com', 'sheets.googleapis.com', 'www.googleapis.com', 'api.telegram.org', 'redis.test'];
globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  return HOSTS.includes(url.hostname) ? real(`${process.env.UPSTOX_MOCK}/${url.hostname}${url.pathname}${url.search}`, init) : real(input, init);
};
