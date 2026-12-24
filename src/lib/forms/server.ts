/**
 * Server-only helpers for form handling: anti-spam tokens, rate limiting,
 * idempotency and storage drivers. Never import this from browser code.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../env';

/* ───────────── signed time tokens (bot friction) ───────────── */

let devSecret: string | null = null;
function secret(): string {
  const s = env('FORM_SECRET');
  if (s && s !== 'change-me-to-a-long-random-string') return s;
  // Dev fallback: random per process. Tokens reset on restart — fine for dev.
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

/* ───────────── rate limiting (per instance, in memory) ───────────── */

const hits = new Map<string, number[]>();
export function rateLimited(key: string, limits = [{ max: 5, windowMs: 60_000 }, { max: 20, windowMs: 3_600_000 }]): boolean {
  const now = Date.now();
  const longest = Math.max(...limits.map((l) => l.windowMs));
  const list = (hits.get(key) ?? []).filter((t) => now - t < longest);
  const blocked = limits.some((l) => list.filter((t) => now - t < l.windowMs).length >= l.max);
  if (!blocked) list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > longest) hits.delete(k);
  return blocked;
}

/* ───────────── idempotency (prevents accidental double submits) ───────────── */

const seen = new Map<string, { reference: string; at: number }>();
export function rememberSubmission(key: string, reference: string) {
  seen.set(key, { reference, at: Date.now() });
  if (seen.size > 5000) {
    const cutoff = Date.now() - 24 * 3_600_000;
    for (const [k, v] of seen) if (v.at < cutoff) seen.delete(k);
  }
}
export function previousSubmission(key: string): string | null {
  const hit = seen.get(key);
  return hit && Date.now() - hit.at < 24 * 3_600_000 ? hit.reference : null;
}

/* ───────────── helpers ───────────── */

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

/**
 * Persists a submission and returns its reference (the original one if a retry was already saved).
 * Throws if storage fails — the API then reports an error (never a false success).
 */
export async function storeSubmission(rec: SubmissionRecord): Promise<string> {
  const driver = env('SUBMISSIONS_DRIVER', 'file');
  if (driver === 'webhook') return webhookDriver(rec);
  if (driver === 'file+webhook') {
    await fileDriver(rec);
    return webhookDriver(rec);
  }
  await fileDriver(rec);
  return rec.reference;
}
