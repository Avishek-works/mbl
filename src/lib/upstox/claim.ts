/**
 * The Upstox claim decision: sheet check → 24-hour retry rule → one Telegram invite per account.
 * Server-only. The browser only ever receives the ClaimReply built here.
 */
import { createHash } from 'node:crypto';
import { makeReference } from '../forms/server';
import { rateLimit, waitText } from '../rate-limit';
import type { UpstoxConfig } from './config';
import { lookup, normaliseAccountId, type Applicant } from './sheet';
import { claimStore, type Claim } from './store';
import { createInvite, revokeInvite } from './telegram';

export type ClaimStatus = 'verified' | 'pending' | 'not_completed' | 'unavailable' | 'busy' | 'expired' | 'rate_limited' | 'mismatch';

export interface ClaimReply {
  status: ClaimStatus;
  title: string;
  message: string;
  inviteLink?: string;
  reference?: string;
  /** Seconds, sent as the Retry-After header. */
  retryAfter?: number;
}

const formatIst = (ms: number) =>
  `${new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).format(ms)} IST`;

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
  /** The account already has an invite under another mobile number: reveal neither the link nor the reference. */
  mismatch: (): ClaimReply => ({
    status: 'mismatch',
    title: 'Details Do Not Match',
    message: 'We couldn’t match these details. Please check your account ID and registered mobile number, or message us on WhatsApp.',
  }),
  verified: (c: Claim): ClaimReply => ({
    status: 'verified',
    title: 'Verification Successful!',
    message: `Your details have been verified. You can now join the MBL VIP Trading Club. Your personal link works until ${formatIst(Date.parse(c.inviteExpiresAt!))}.`,
    inviteLink: c.inviteLink,
    reference: c.reference,
  }),
  expired: (c: Claim): ClaimReply => ({
    status: 'expired',
    title: 'Invite Link Expired',
    message: 'Your details were verified, but your invite link has expired. Please message us on WhatsApp with your reference if you still need access.',
    reference: c.reference,
  }),
  /** FALSE and "no record" read the same on purpose: replies never reveal what the sheet holds. */
  failed: (c: Claim, retryAt: number): ClaimReply =>
    c.status === 'pending'
      ? {
          status: 'pending',
          title: 'Verification Pending',
          message: `We couldn’t confirm your completed trade yet. Please allow up to 24 hours for the latest verification data to be updated. You can try again after ${formatIst(retryAt)}.`,
          reference: c.reference,
        }
      : {
          status: 'not_completed',
          title: 'Verification Not Completed',
          message: `We still couldn’t verify the required steps. Please check that you’ve completed the required steps on Upstox and try again after ${formatIst(retryAt)}.`,
          reference: c.reference,
        },
};

/** Console line for the hosting logs. Account identifiers are masked there; the audit list keeps them in full. */
export function logUpstox(event: string, detail: Record<string, unknown> = {}, level: 'info' | 'error' = 'info') {
  const masked = { ...detail };
  for (const k of ['accountId', 'mobile']) if (typeof masked[k] === 'string') masked[k] = (masked[k] as string).slice(-3).padStart(6, '*');
  delete masked.inviteLink;
  console[level](`[upstox] ${JSON.stringify({ event, ...masked })}`);
}

/** `onNew` runs once per account, when its record is created. */
export async function processClaim(config: UpstoxConfig, input: { accountId: string; mobile: string; ipHash: string; visitor: string; onNew: (reference: string) => void }): Promise<ClaimReply> {
  const store = claimStore(config.redis);
  const who: Applicant = { accountId: normaliseAccountId(input.accountId), mobile: input.mobile };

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
    const { limited, retryAfter } = await rateLimit(name, id);
    if (!limited) continue;
    await audit('rate_limited', { limit: name });
    return REPLIES.rateLimited(retryAfter);
  }

  // The account is whatever the sheet is matched on, so the lock and the record follow the same identity.
  const key = [config.sheet.idColumn && `id=${who.accountId}`, config.sheet.mobileColumn && `mobile=${who.mobile}`].filter(Boolean).join('|');
  const release = await store.lock(key);
  if (!release) return REPLIES.busy();

  try {
    let claim = await store.get(key);
    if (!claim) {
      claim = { reference: makeReference('upstox-claim'), ...who, status: 'pending', claimStatus: 'waiting', attempts: 0, createdAt: new Date().toISOString() };
      await store.save(key, claim);
      input.onNew(claim.reference);
    }

    // Already has a link: never make another one.
    if (claim.inviteLink) {
      if (claim.mobile !== who.mobile) {
        await audit('mobile_mismatch', { reference: claim.reference });
        return REPLIES.mismatch();
      }
      const expired = Date.now() > Date.parse(claim.inviteExpiresAt!);
      await audit(expired ? 'invite_expired' : 'invite_reused', { reference: claim.reference });
      return expired ? REPLIES.expired(claim) : REPLIES.verified(claim);
    }

    if (claim.status !== 'verified') {
      const wait = config.retryHours * 3_600_000;
      if (claim.lastFailedAt) {
        const retryAt = Date.parse(claim.lastFailedAt) + wait;
        if (Date.now() < retryAt) {
          await audit('retry_too_early', { reference: claim.reference });
          return REPLIES.failed(claim, retryAt);
        }
      }

      let result;
      try {
        result = await lookup(config, who);
      } catch (err) {
        // A technical problem is not an answer: it does not count as an attempt or start the retry clock.
        await audit('sheet_unavailable', { reference: claim.reference, error: (err as Error).message }, 'error');
        return REPLIES.unavailable();
      }

      claim.attempts += 1;
      if (result !== 'eligible') {
        const now = new Date();
        claim.status = claim.firstFailedAt ? 'not_completed' : 'pending';
        claim.firstFailedAt ??= now.toISOString();
        claim.lastFailedAt = now.toISOString();
        await store.save(key, claim);
        await audit('not_verified', { reference: claim.reference, result, attempt: claim.attempts });
        return REPLIES.failed(claim, now.getTime() + wait);
      }

      claim.status = 'verified';
      claim.verifiedAt = new Date().toISOString();
      await store.save(key, claim);
      await audit('verified', { reference: claim.reference, attempt: claim.attempts });
    }

    let invite;
    try {
      invite = await createInvite(config.telegram, claim.reference);
    } catch (err) {
      // Stays "verified", so the next submission goes straight to the invite.
      await audit('invite_failed', { reference: claim.reference, error: (err as Error).message }, 'error');
      return REPLIES.unavailable();
    }
    claim.claimStatus = 'invite_issued';
    claim.inviteLink = invite.link;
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
