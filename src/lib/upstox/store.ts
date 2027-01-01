/**
 * Upstox claim records, locks and audit log in Redis (Upstash REST API). Server-only.
 * Serverless functions keep nothing between requests, so the
 * one-link-per-UCC rule needs shared storage. All keys start with "mbl:upstox:".
 */
import { randomUUID } from 'node:crypto';
import { redisClient, type RedisConfig } from '../redis';

export interface Claim {
  reference: string;
  /** The UCC code. */
  accountId: string;
  /** Result of the latest check. */
  status: 'pending' | 'verified';
  claimStatus: 'waiting' | 'invite_issued';
  /** Completed checks against the sheet. */
  attempts: number;
  createdAt: string;
  verifiedAt?: string;
  inviteLink?: string;
  /** The group the link opens: a link to the test group is not reused after switching to the real one. */
  inviteChatId?: string;
  inviteCreatedAt?: string;
  inviteExpiresAt?: string;
}

const PREFIX = 'mbl:upstox:';
const LOCK_SECONDS = 60; // longer than the function's 30 s limit
const AUDIT_MAX = 20_000;
const COPIES_MAX = 20_000;

export function claimStore(config: RedisConfig) {
  const redis = redisClient(config);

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
    /** Form copies that could not reach the forms sheet, so none is lost. */
    async keepCopy(record: unknown): Promise<void> {
      await redis('RPUSH', `${PREFIX}copies`, JSON.stringify(record));
      await redis('LTRIM', `${PREFIX}copies`, -COPIES_MAX, -1);
    },
    async audit(entry: Record<string, unknown>): Promise<void> {
      await redis('RPUSH', `${PREFIX}audit`, JSON.stringify(entry));
      await redis('LTRIM', `${PREFIX}audit`, -AUDIT_MAX, -1);
    },
  };
}
