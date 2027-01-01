/**
 * Rate limits, counted in Redis so every serverless instance shares them. Server-only.
 * If Redis is missing or down, each instance counts for itself and logs an error: weaker, but real visitors are
 * not locked out. The `strict` Upstox limits protect invite links: if Redis fails, those requests are refused.
 * Change a limit with its environment variable: comma-separated "requests/seconds" pairs, e.g. "10/60,40/3600".
 */
import { env } from './env';
import { logSecurity } from './log';
import { readRedisConfig, redisClient } from './redis';

const LIMITS = {
  /** Contact, INDmoney and Shark Exchange forms, per visitor. */
  submit: { variable: 'RATE_LIMIT_SUBMIT', fallback: '10/60,40/3600' },
  /** Every request to the Upstox endpoint, valid or not, per visitor. */
  claim: { variable: 'RATE_LIMIT_CLAIM', fallback: '20/600', strict: true },
  /** Upstox checks that reach the sheet and Telegram, per visitor and per Upstox account. */
  upstox: { variable: 'RATE_LIMIT_UPSTOX', fallback: '8/600,40/86400', strict: true },
  'upstox-account': { variable: 'RATE_LIMIT_UPSTOX_ACCOUNT', fallback: '10/3600', strict: true },
  /** Form tokens, per visitor. */
  token: { variable: 'RATE_LIMIT_TOKEN', fallback: '60/600' },
  /** Ticker and live status, per visitor. Mostly answered by the CDN and server cache, so counted per instance. */
  feed: { variable: 'RATE_LIMIT_FEED', fallback: '120/60' },
} as const;
export type LimitName = keyof typeof LIMITS;

interface Rule {
  max: number;
  seconds: number;
}

function parse(text: string): Rule[] | null {
  const rules = text.split(',').map((part) => {
    const m = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(part);
    return m ? { max: Number(m[1]), seconds: Number(m[2]) } : null;
  });
  return rules.every((r) => r && r.max > 0 && r.seconds > 0) ? (rules as Rule[]) : null;
}

function rulesFor(name: LimitName): Rule[] {
  const { variable, fallback } = LIMITS[name];
  const custom = env(variable);
  const rules = custom ? parse(custom) : null;
  if (custom && !rules) logSecurity('bad_rate_limit_setting', { variable }, 'error');
  return rules ?? parse(fallback)!;
}

const COUNT = `local r={} for i=1,#KEYS do local n=redis.call('INCR',KEYS[i]) if n==1 then redis.call('EXPIRE',KEYS[i],ARGV[i]) end r[i]=n end return r`;

const memory = new Map<string, { count: number; ends: number }>();
function countInMemory(keys: string[], rules: Rule[]): number[] {
  const now = Date.now();
  if (memory.size > 5000) for (const [k, v] of memory) if (v.ends < now) memory.delete(k);
  return keys.map((key, i) => {
    const entry = memory.get(key) ?? { count: 0, ends: now + rules[i].seconds * 1000 };
    entry.count++;
    memory.set(key, entry);
    return entry.count;
  });
}

let warned = false;

/**
 * Counts one request by `who` (already hashed). `retryAfter` is in seconds, 0 = allowed.
 * `failed`: a strict limit could not be counted, so the request is refused for a technical reason.
 */
export async function rateLimit(name: LimitName, who: string): Promise<{ limited: boolean; retryAfter: number; failed?: boolean }> {
  const rules = rulesFor(name);
  const now = Date.now();
  const keys = rules.map((r) => `mbl:rate:${name}:${who}:${r.seconds}:${Math.floor(now / (r.seconds * 1000))}`);

  let counts: number[] | null = null;
  const strict = 'strict' in LIMITS[name];
  const { config: redis, missing, invalid } = readRedisConfig();
  if (name === 'feed') {
    // counted per instance on purpose
  } else if (redis) {
    try {
      counts = await redisClient(redis, strict ? 3000 : 1500)<number[]>('EVAL', COUNT, keys.length, ...keys, ...rules.map((r) => r.seconds));
    } catch (err) {
      logSecurity('rate_limit_store_failed', { limit: name, effect: strict ? 'request refused' : 'counted per instance', error: (err as Error).message }, 'error');
      if (strict) return { limited: true, retryAfter: 60, failed: true };
    }
  } else if (process.env.VERCEL && !warned) {
    // The Upstox endpoint needs Redis and answers "unavailable" without it, so nothing is weaker there.
    warned = true;
    logSecurity('rate_limit_store_missing', { missing, invalid, effect: 'limits are counted per instance only' }, 'error');
  }
  counts ??= countInMemory(keys, rules);

  let retryAfter = 0;
  rules.forEach((r, i) => {
    if (counts![i] <= r.max) return;
    retryAfter = Math.max(retryAfter, Math.ceil(r.seconds - ((now / 1000) % r.seconds)) || 1);
    // The first refusal and then every 25th, so an attack cannot flood the logs.
    const over = counts![i] - r.max;
    if (over === 1 || over % 25 === 0) logSecurity('rate_limited', { limit: name, who, over, windowSeconds: r.seconds });
  });
  return { limited: retryAfter > 0, retryAfter };
}

/** "a minute", "12 minutes", "3 hours" */
export function waitText(seconds: number): string {
  if (seconds <= 60) return 'a minute';
  if (seconds <= 5400) return `${Math.ceil(seconds / 60)} minutes`;
  return `${Math.ceil(seconds / 3600)} hours`;
}
