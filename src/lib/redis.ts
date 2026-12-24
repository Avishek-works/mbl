/** Upstash Redis over its REST API, shared by rate limits, duplicate protection and Upstox claims. Server-only. */
import { env } from './env';

export interface RedisConfig {
  url: string;
  token: string;
}

/** Vercel's Redis integration sets either pair of names. Null = no Redis connected. */
export function redisConfig(): RedisConfig | null {
  const url = env('UPSTASH_REDIS_REST_URL') || env('KV_REST_API_URL');
  const token = env('UPSTASH_REDIS_REST_TOKEN') || env('KV_REST_API_TOKEN');
  return url && token ? { url, token } : null;
}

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
