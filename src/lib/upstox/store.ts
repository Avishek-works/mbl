/**
 * Upstox claim records, locks, rate limits and audit log in Redis (Upstash REST API). Server-only.
 * Serverless functions keep nothing between requests, so the 24-hour retry rule and
 * one-link-per-account rule need shared storage. All keys start with "mbl:upstox:".
 */
import { randomUUID } from 'node:crypto';
import type { UpstoxConfig } from './config';

export interface Claim {
  reference: string;
  accountId: string;
  mobile: string;
  /** Verification status. */
  status: 'pending' | 'not_completed' | 'verified';
  claimStatus: 'waiting' | 'invite_issued';
  /** Completed checks against the sheet. */
  attempts: number;
  createdAt: string;
  firstFailedAt?: string;
  lastFailedAt?: string;
  verifiedAt?: string;
  inviteLink?: string;
  inviteCreatedAt?: string;
  inviteExpiresAt?: string;
}

const PREFIX = 'mbl:upstox:';
const LOCK_SECONDS = 60; // longer than the function's 30 s limit
const AUDIT_MAX = 20_000;

export function claimStore({ url, token }: UpstoxConfig['redis']) {
  async function redis<T>(...command: (string | number)[]): Promise<T> {
    const res = await fetch(url, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(command),
      signal: AbortSignal.timeout(4000),
    });
    const data = (await res.json().catch(() => null)) as { result?: T; error?: string } | null;
    if (!res.ok || !data || data.error) throw new Error(`Redis ${command[0]}: ${data?.error ?? `HTTP ${res.status}`}`);
    return data.result as T;
  }

  return {
    async get(key: string): Promise<Claim | null> {
      const raw = await redis<string | null>('GET', `${PREFIX}claim:${key}`);
      return raw ? (JSON.parse(raw) as Claim) : null;
    },
    async save(key: string, claim: Claim): Promise<void> {
      await redis('SET', `${PREFIX}claim:${key}`, JSON.stringify(claim));
    },
    /** Lets one request at a time work on an account. Returns the release function, or null if it is taken. */
    async lock(key: string): Promise<(() => Promise<void>) | null> {
      const name = `${PREFIX}lock:${key}`;
      const owner = randomUUID();
      if ((await redis<string | null>('SET', name, owner, 'NX', 'EX', LOCK_SECONDS)) !== 'OK') return null;
      return async () => {
        await redis('EVAL', "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0", 1, name, owner);
      };
    },
    /** Counts a request; true when `max` within the window is exceeded. */
    async limited(name: string, max: number, seconds: number): Promise<boolean> {
      const window = Math.floor(Date.now() / (seconds * 1000));
      const key = `${PREFIX}rate:${name}:${seconds}:${window}`;
      const count = await redis<number>('INCR', key);
      if (count === 1) await redis('EXPIRE', key, seconds);
      return count > max;
    },
    async audit(entry: Record<string, unknown>): Promise<void> {
      await redis('RPUSH', `${PREFIX}audit`, JSON.stringify(entry));
      await redis('LTRIM', `${PREFIX}audit`, -AUDIT_MAX, -1);
    },
  };
}
