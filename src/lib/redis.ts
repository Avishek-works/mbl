/**
 * Optional: Upstash Redis over its REST API, shared by rate limits, duplicate protection and Upstox claims. Server-only.
 * With none of its variables set, those features keep to the memory of each server instance.
 */
import { env } from './env';

export interface RedisConfig {
  url: string;
  token: string;
}

/** Vercel's Redis integration sets either pair of names. A URL is never combined with the other pair's token. */
const PAIRS = [
  ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'],
  ['KV_REST_API_URL', 'KV_REST_API_TOKEN'],
] as const;

/** The settings, or the names (never the values) of what is invalid or, when only half a pair is set, missing. All empty = Redis is not used. */
export function readRedisConfig(): { config: RedisConfig | null; missing: string[]; invalid: string[] } {
  const pair = PAIRS.find((names) => names.every((n) => env(n)));
  if (!pair) {
    const started = PAIRS.find((names) => names.some((n) => env(n)));
    return { config: null, missing: started ? started.filter((n) => !env(n)) : [], invalid: [] };
  }
  const [url, token] = pair.map((n) => env(n));
  // The REST address starts with https://, unlike the redis:// one shown beside it in the dashboard.
  if (!URL.canParse(url) || new URL(url).protocol !== 'https:') return { config: null, missing: [], invalid: [pair[0]] };
  return { config: { url, token }, missing: [], invalid: [] };
}

/** Null = no usable Redis settings. */
export const redisConfig = (): RedisConfig | null => readRedisConfig().config;

export function redisClient({ url, token }: RedisConfig, timeoutMs = 4000) {
  return async function redis<T>(...command: (string | number)[]): Promise<T> {
    const res = await fetch(url, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(command),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = (await res.json().catch(() => null)) as { result?: T; error?: string } | null;
    if (!res.ok || !data || data.error) throw new Error(`Redis ${command[0]}: ${data?.error ?? `HTTP ${res.status}`}`);
    return data.result as T;
  };
}
