/**
 * Server-only helpers for form handling: anti-spam tokens, duplicate protection
 * and storage drivers. Rate limits live in ../rate-limit.ts. Never import this from browser code.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../env';
import { logSecurity } from '../log';
import { redisClient, redisConfig } from '../redis';
import type { FormId } from './definitions';

/* ───────────── signed time tokens (bot friction) ───────────── */

let devSecret: string | null = null;
const configuredSecret = () => env('FORM_SECRET').replace(/^change-me-to-a-long-random-string$/, '');
/** On Vercel the secret must be set: instances with different secrets refuse each other's tokens and count visitors separately. */
export const formSecretMissing = (): boolean => !!process.env.VERCEL && !configuredSecret();
function secret(): string {
  const s = configuredSecret();
  if (s) return s;
  // Fallback: random per process. Fine for dev; on Vercel another instance would refuse the token.
  if (!devSecret && process.env.VERCEL) logSecurity('form_secret_missing', { missing: ['FORM_SECRET'], effect: 'form submissions can fail at random' }, 'error');
  devSecret ??= randomBytes(32).toString('hex');
  return devSecret;
}

const sign = (payload: string) => createHmac('sha256', secret()).update(payload).digest('base64url');

export function createFormToken(): string {
  const payload = `${Date.now()}.${randomBytes(8).toString('base64url')}`;
  return `${payload}.${sign(payload)}`;
}

/** Valid if signature matches and it was issued 2.5 s – 3 h ago. */
export function verifyFormToken(token: unknown): { ok: boolean; reason?: string } {
  if (typeof token !== 'string') return { ok: false, reason: 'missing' };
  const parts = token.split('.');
  if (parts.length !== 3) return { ok: false, reason: 'malformed' };
  const payload = `${parts[0]}.${parts[1]}`;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(parts[2]);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { ok: false, reason: 'signature' };
  const age = Date.now() - Number(parts[0]);
  if (!Number.isFinite(age) || age < 2500) return { ok: false, reason: 'too-fast' };
  if (age > 3 * 60 * 60 * 1000) return { ok: false, reason: 'expired' };
  return { ok: true };
}

/* ───────────── duplicate protection ───────────── */

const REMEMBER_SECONDS = 24 * 3600;
const seen = new Map<string, { reference: string; at: number }>();

/**
 * Identifies a submission, so a repeat gets the first reference instead of a second record.
 * Claims: the same details are the same claim, even after a page reload. Messages: only a retry of the same send.
 */
export function submissionId(formId: FormId, values: Record<string, unknown>, idempotencyKey: unknown): string | null {
  if (formId !== 'contact') return `${formId}:${createHash('sha256').update(JSON.stringify(values).toLowerCase()).digest('hex').slice(0, 32)}`;
  return typeof idempotencyKey === 'string' && /^[\w-]{8,64}$/.test(idempotencyKey) ? `${formId}:${idempotencyKey}` : null;
}

/** Redis shares the memory between instances. If it fails, the forms sheet still skips repeats by submission ID. */
export async function rememberSubmission(id: string, reference: string): Promise<void> {
  seen.set(id, { reference, at: Date.now() });
  if (seen.size > 5000) for (const [k, v] of seen) if (Date.now() - v.at > REMEMBER_SECONDS * 1000) seen.delete(k);
  const redis = redisConfig();
  if (redis) await redisClient(redis, 1500)('SET', `mbl:sent:${id}`, reference, 'EX', REMEMBER_SECONDS).catch((e: Error) => logSecurity('duplicate_store_failed', { error: e.message }, 'error'));
}
export async function previousSubmission(id: string): Promise<string | null> {
  const hit = seen.get(id);
  if (hit && Date.now() - hit.at < REMEMBER_SECONDS * 1000) return hit.reference;
  const redis = redisConfig();
  return redis ? redisClient(redis, 1500)<string | null>('GET', `mbl:sent:${id}`).catch(() => null) : null;
}

/* ───────────── helpers ───────────── */

/** Keyed with FORM_SECRET, so the original cannot be found by trying values. Also used for UCC codes in logs. */
export function hashIp(ip: string): string {
  return createHash('sha256').update(`${secret()}:${ip}`).digest('hex').slice(0, 16);
}

export function makeReference(formId: string): string {
  const prefix = formId === 'ind-claim' ? 'IND' : formId === 'shark-claim' ? 'SHK' : formId === 'upstox-claim' ? 'UPX' : 'MSG';
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(6);
  let code = '';
  for (const b of bytes) code += alphabet[b % alphabet.length];
  return `MBL-${prefix}-${code}`;
}

/* ───────────── Cloudflare Turnstile (optional) ───────────── */

export async function verifyTurnstile(token: unknown, ip: string): Promise<boolean> {
  const key = env('TURNSTILE_SECRET_KEY');
  if (!key) return true; // not configured
  if (typeof token !== 'string' || !token) return false;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: key, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(5000),
    });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

/* ───────────── storage drivers ───────────── */

export interface SubmissionRecord {
  reference: string;
  /** Stays the same when a visitor retries, so storage can skip duplicates. */
  submissionId: string | null;
  formId: string;
  partner: string | null;
  submittedAt: string;
  values: Record<string, string | boolean>;
  meta: { ipHash: string; userAgent: string; page: string | null };
}

/** Local development only: see storageDriver(). */
async function fileDriver(rec: SubmissionRecord) {
  const dir = path.resolve(process.cwd(), env('SUBMISSIONS_DIR', '.data/submissions'));
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await appendFile(path.join(dir, `${rec.formId}.jsonl`), `${JSON.stringify(rec)}\n`, { encoding: 'utf8', mode: 0o600 });
}

/**
 * Google Apps Script (integrations/google-sheets/Code.gs) differs from other webhooks:
 * it cannot read request headers, so the secret goes in the body, and it answers
 * HTTP 200 even when it fails, so only an explicit `ok: true` counts as saved.
 */
async function googleSheetsWebhook(url: string, secret: string, rec: SubmissionRecord): Promise<string> {
  const { meta, ...data } = rec;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...data, page: meta.page, secret }),
    signal: AbortSignal.timeout(20_000),
  });
  const reply = (await res.json().catch(() => null)) as { ok?: boolean; reference?: string; error?: string } | null;
  if (!res.ok || reply?.ok !== true) throw new Error(`Google Sheets: ${reply?.error ?? `unexpected reply (HTTP ${res.status})`}`);
  return reply.reference || rec.reference;
}

async function webhookDriver(rec: SubmissionRecord): Promise<string> {
  const url = env('SUBMISSIONS_WEBHOOK_URL');
  if (!url) throw new Error('SUBMISSIONS_WEBHOOK_URL is not set');
  const token = env('SUBMISSIONS_WEBHOOK_SECRET');
  if (new URL(url).hostname === 'script.google.com') return googleSheetsWebhook(url, token, rec);
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(rec),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Webhook responded ${res.status}`);
  return rec.reference;
}

/** Vercel's disk is read-only and not shared, so files are never used there, whatever the setting says. */
function storageDriver(): string {
  const chosen = env('SUBMISSIONS_DRIVER');
  if (!process.env.VERCEL) return chosen || 'file';
  if (chosen && chosen !== 'webhook') logSecurity('file_storage_ignored', { variable: 'SUBMISSIONS_DRIVER', using: 'webhook' }, 'error');
  return 'webhook';
}

/** False = nowhere to save a submission: storeSubmission() would throw. */
export const storageConfigured = (): boolean => !!env('SUBMISSIONS_WEBHOOK_URL') || (!process.env.VERCEL && !env('SUBMISSIONS_DRIVER').includes('webhook'));

/**
 * Persists a submission and returns its reference (the original one if a retry was already saved).
 * Throws if storage fails — the API then reports an error (never a false success).
 */
export async function storeSubmission(rec: SubmissionRecord): Promise<string> {
  const driver = storageDriver();
  if (driver === 'webhook') return webhookDriver(rec);
  if (driver === 'file+webhook') {
    await fileDriver(rec);
    return webhookDriver(rec);
  }
  await fileDriver(rec);
  return rec.reference;
}
