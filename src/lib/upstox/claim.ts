/**
 * The Upstox claim decision: sheet check on every submission → one Telegram invite per UCC code.
 * Server-only. The browser only ever receives the ClaimReply built here.
 */
import { createHash } from 'node:crypto';
import { hashIp, makeReference } from '../forms/server';
import { rateLimit, waitText } from '../rate-limit';
import type { UpstoxConfig } from './config';
import { lookup, normaliseUcc, SheetUnavailable, type Lookup } from './sheet';
import { claimStore, type Claim } from './store';
import { createInvite, revokeInvite } from './telegram';

export type ClaimStatus = 'verified' | 'not_found' | 'first_trade' | 'activation' | 'review' | 'unavailable' | 'busy' | 'expired' | 'rate_limited';

export interface ClaimReply {
  status: ClaimStatus;
  title: string;
  message: string;
  /** Extra line under the message. */
  note?: string;
  inviteLink?: string;
  reference?: string;
  /** Seconds, sent as the Retry-After header. */
  retryAfter?: number;
}

const formatIst = (ms: number) =>
  `${new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).format(ms)} IST`;

const REFUSALS = {
  not_found: {
    title: 'UCC Code Not Found',
    message: 'Your UCC code has not been found in our records yet. Please come back and check again after 24 hours.',
  },
  first_trade: {
    title: 'First F&O Trade Pending',
    message: 'Please complete your First F&O trade to unlock access. (Your data may take 24 hrs to update)',
  },
  activation: {
    title: 'F&O Activation Pending',
    message: 'Please complete your KYC and F&O activation and complete first trade to unlock access. (Your data may take 24 hrs to update)',
  },
  review: {
    title: 'We Couldn’t Confirm Your Status',
    message: 'Please check your UCC code. If it is correct, message us on WhatsApp with your reference and we’ll look into it.',
  },
} as const;

export const REPLIES = {
  unavailable: (): ClaimReply => ({
    status: 'unavailable',
    title: 'Verification Temporarily Unavailable',
    message: 'We’re currently unable to verify your details. Please try again later.',
  }),
  rateLimited: (retryAfter: number): ClaimReply => ({
    status: 'rate_limited',
    title: 'Too Many Attempts',
    message: `Please try again in ${waitText(retryAfter)}.`,
    retryAfter,
  }),
  busy: (): ClaimReply => ({
    status: 'busy',
    title: 'Verification In Progress',
    message: 'We’re already checking these details. Please wait a minute and submit again.',
  }),
  verified: (c: Claim): ClaimReply => ({
    status: 'verified',
    title: 'Verification Successful!',
    message: 'You have unlocked the access to Mastering Technical Analysis',
    note: `Your personal invite link works until ${formatIst(Date.parse(c.inviteExpiresAt!))}.`,
    inviteLink: c.inviteLink,
    reference: c.reference,
  }),
  expired: (c: Claim): ClaimReply => ({
    status: 'expired',
    title: 'Invite Link Expired',
    message: 'Your details were verified, but your invite link has expired. Please message us on WhatsApp with your reference if you still need access.',
    reference: c.reference,
  }),
  /** Wording supplied by the client: do not edit. "Not found" is only for a UCC code missing from a sheet that was read. */
  refused: (result: Exclude<Lookup['result'], 'eligible'>, c: Claim): ClaimReply => ({ status: result, ...REFUSALS[result], reference: c.reference }),
};

/** Console line for the hosting logs: a UCC code appears as a keyed hash (same code, same hash), an invite link never. */
export function logUpstox(event: string, detail: Record<string, unknown> = {}, level: 'info' | 'warn' | 'error' = 'info') {
  const { accountId, inviteLink: _, ...rest } = detail;
  const ucc = typeof accountId === 'string' ? { uccHash: hashIp(accountId) } : {};
  console[level](`[upstox] ${JSON.stringify({ event, ...ucc, ...rest })}`);
}

/** `onNew` runs when a UCC code's record is created: once per code with Redis, once per code and instance without. */
export async function processClaim(config: UpstoxConfig, input: { ucc: string; ipHash: string; visitor: string; onNew: (reference: string) => void }): Promise<ClaimReply> {
  const store = claimStore(config.redis);
  const who = { accountId: normaliseUcc(input.ucc) };

  const audit = async (event: string, detail: Record<string, unknown> = {}, level: 'info' | 'error' = 'info') => {
    const entry = { ...who, ipHash: input.ipHash, ...detail };
    logUpstox(event, entry, level);
    try {
      await store.audit({ at: new Date().toISOString(), event, ...entry });
    } catch (err) {
      logUpstox('audit_failed', { error: (err as Error).message }, 'error');
    }
  };

  const account = createHash('sha256').update(who.accountId).digest('hex').slice(0, 24);
  for (const [name, id] of [['upstox', input.visitor], ['upstox-account', account]] as const) {
    const { limited, retryAfter, failed } = await rateLimit(name, id);
    if (!limited) continue;
    if (failed) return REPLIES.unavailable(); // logged by rateLimit
    await audit('rate_limited', { limit: name });
    return REPLIES.rateLimited(retryAfter);
  }

  const key = `id=${who.accountId}`;
  const release = await store.lock(key);
  if (!release) return REPLIES.busy();

  try {
    let claim = await store.get(key);
    if (!claim) {
      claim = { reference: makeReference('upstox-claim'), ...who, status: 'pending', claimStatus: 'waiting', attempts: 0, createdAt: new Date().toISOString() };
      await store.save(key, claim);
      input.onNew(claim.reference);
    }

    // Every submission is judged on the sheet as it is now, so an earlier answer never outlives the data.
    let found: Lookup;
    try {
      found = await lookup(config, who.accountId);
    } catch (err) {
      await audit('sheet_unavailable', { reference: claim.reference, kind: err instanceof SheetUnavailable ? err.kind : 'unknown', error: (err as Error).message }, 'error');
      return REPLIES.unavailable();
    }

    claim.attempts += 1;
    if (found.result !== 'eligible') {
      claim.status = 'pending';
      await store.save(key, claim);
      await audit('not_verified', { reference: claim.reference, ...found, attempt: claim.attempts }, found.result === 'review' ? 'error' : 'info');
      return REPLIES.refused(found.result, claim);
    }
    if (claim.status !== 'verified') {
      claim.status = 'verified';
      claim.verifiedAt = new Date().toISOString();
      await store.save(key, claim);
      await audit('verified', { reference: claim.reference, attempt: claim.attempts });
    }

    // Already has a link to this group: never make another one.
    if (claim.inviteLink && (claim.inviteChatId ?? config.telegram.chatId) === config.telegram.chatId) {
      const expired = Date.now() > Date.parse(claim.inviteExpiresAt!);
      await audit(expired ? 'invite_expired' : 'invite_reused', { reference: claim.reference });
      return expired ? REPLIES.expired(claim) : REPLIES.verified(claim);
    }

    let invite;
    try {
      invite = await createInvite(config.telegram, claim.reference);
    } catch (err) {
      // No link is recorded, so the next submission tries again.
      await audit('invite_failed', { reference: claim.reference, error: (err as Error).message }, 'error');
      return REPLIES.unavailable();
    }
    claim.claimStatus = 'invite_issued';
    claim.inviteLink = invite.link;
    claim.inviteChatId = config.telegram.chatId;
    claim.inviteCreatedAt = new Date(invite.createdAt).toISOString();
    claim.inviteExpiresAt = new Date(invite.expiresAt).toISOString();
    try {
      await store.save(key, claim);
    } catch (err) {
      // An unrecorded link would allow a second one later: withdraw it.
      await revokeInvite(config.telegram, invite.link).catch((e: Error) => logUpstox('revoke_failed', { reference: claim.reference, error: e.message }, 'error'));
      throw err;
    }
    await audit('invite_created', { reference: claim.reference, inviteLink: invite.link, expiresAt: claim.inviteExpiresAt });
    return REPLIES.verified(claim);
  } finally {
    await release().catch((e: Error) => logUpstox('unlock_failed', { error: e.message }, 'error')); // the lock also expires by itself
  }
}
