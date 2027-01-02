/**
 * Upstox claim records and locks. Server-only.
 * Without Redis (the current setup) they live in the memory of one serverless instance. That is NOT storage: the
 * one-link-per-UCC rule holds only while the same instance answers. Another instance, a restart or a new deployment
 * knows nothing of earlier links and makes a new one for an eligible UCC code. Each link stays single-use and expires.
 * With Redis configured the rule holds everywhere. All its keys start with "mbl:upstox:".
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

export interface ClaimStore {
  get(key: string): Promise<Claim | null>;
  save(key: string, claim: Claim): Promise<void>;
  /** Lets one request at a time work on an account. Returns the release function, or null if it is taken. */
  lock(key: string): Promise<(() => Promise<void>) | null>;
  /** Keeps a form copy that did not reach the forms sheet. False = it is stored nowhere. */
  keepCopy(record: unknown): Promise<boolean>;
  audit(entry: Record<string, unknown>): Promise<void>;
}

export const claimStore = (config: RedisConfig | null): ClaimStore => (config ? redisStore(config) : memoryStore);

const MEMORY_MAX = 5000;
const claims = new Map<string, string>();
const locks = new Map<string, number>();

const memoryStore: ClaimStore = {
  async get(key) {
    const raw = claims.get(key);
    return raw ? (JSON.parse(raw) as Claim) : null;
  },
  async save(key, claim) {
    claims.delete(key); // re-added at the end, so the one saved longest ago is dropped first
    claims.set(key, JSON.stringify(claim));
    if (claims.size > MEMORY_MAX) claims.delete(claims.keys().next().value!);
  },
  async lock(key) {
    const now = Date.now();
    if ((locks.get(key) ?? 0) > now) return null;
    const until = now + LOCK_SECONDS * 1000;
    locks.set(key, until);
    return async () => {
      if (locks.get(key) === until) locks.delete(key);
    };
  },
  async keepCopy() {
    return false;
  },
  async audit() {
    // Nowhere to keep it: the same event is already in the hosting logs.
  },
};

function redisStore(config: RedisConfig): ClaimStore {
  const redis = redisClient(config);

  return {
    async get(key: string): Promise<Claim | null> {
      const raw = await redis<string | null>('GET', `${PREFIX}claim:${key}`);
      return raw ? (JSON.parse(raw) as Claim) : null;
    },
    async save(key: string, claim: Claim): Promise<void> {
      await redis('SET', `${PREFIX}claim:${key}`, JSON.stringify(claim));
    },
    async lock(key: string): Promise<(() => Promise<void>) | null> {
      const name = `${PREFIX}lock:${key}`;
      const owner = randomUUID();
      if ((await redis<string | null>('SET', name, owner, 'NX', 'EX', LOCK_SECONDS)) !== 'OK') return null;
      return async () => {
        await redis('EVAL', "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0", 1, name, owner);
      };
    },
    async keepCopy(record: unknown): Promise<boolean> {
      await redis('RPUSH', `${PREFIX}copies`, JSON.stringify(record));
      await redis('LTRIM', `${PREFIX}copies`, -COPIES_MAX, -1);
      return true;
    },
    async audit(entry: Record<string, unknown>): Promise<void> {
      await redis('RPUSH', `${PREFIX}audit`, JSON.stringify(entry));
      await redis('LTRIM', `${PREFIX}audit`, -AUDIT_MAX, -1);
    },
  };
}
