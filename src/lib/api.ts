/** Shared request handling for the API routes: replies, method and origin checks, size limit, rate limit. Server-only. */
import type { APIContext, APIRoute } from 'astro';
import { hashIp } from './forms/server';
import { logSecurity } from './log';
import { rateLimit, waitText, type LimitName } from './rate-limit';

/** Largest form is about 10 KB (2,000-character message plus anti-bot tokens). */
const MAX_BODY_BYTES = 32 * 1024;

export const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
  });

export const methodNotAllowed =
  (allow: string): APIRoute =>
  () =>
    json(405, { ok: false, error: 'method_not_allowed' }, { allow });

/** Vercel sets the address itself, so a visitor cannot forge it. */
export function clientIp(context: APIContext): string {
  try {
    return context.clientAddress || 'unknown';
  } catch {
    return 'unknown';
  }
}

/** One IPv6 customer usually holds a whole /64 network, so those addresses count as one visitor. */
export function visitorKey(ip: string): string {
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(ip)?.[1];
  if (v4 || !ip.includes(':')) return hashIp(v4 ?? ip);
  const [head, tail] = ip.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return hashIp(groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':'));
}

/** Returns a 429 reply when the visitor is over the limit (503 if a strict limit cannot be counted), otherwise null. `extra` adds fields the form expects. */
export async function limitVisitor(name: LimitName, context: APIContext, extra: Record<string, unknown> = {}): Promise<Response | null> {
  const { limited, retryAfter, failed } = await rateLimit(name, visitorKey(clientIp(context)));
  if (!limited) return null;
  if (failed) return json(503, { ok: false, error: 'unavailable' });
  return json(
    429,
    { ok: false, error: 'rate_limited', message: `Too many attempts. Please try again in ${waitText(retryAfter)}.`, ...extra },
    { 'retry-after': String(retryAfter) },
  );
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Reads at most MAX_BODY_BYTES, whatever Content-Length claims. Null = too large. */
async function readText(request: Request): Promise<string | null> {
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * The checks every form POST passes first: same site, JSON, within the rate limit, small, and a JSON object
 * with a `values` object. Returns the body, or the error reply to send.
 */
export async function readForm(context: APIContext, limit: LimitName, limitedBody?: Record<string, unknown>): Promise<Response | (Record<string, unknown> & { values: Record<string, unknown> })> {
  const { request, url } = context;
  const refuse = (status: number, error: string, extra: Record<string, unknown> = {}) => {
    logSecurity('request_refused', { path: url.pathname, reason: error, who: visitorKey(clientIp(context)) });
    return json(status, { ok: false, error, ...extra });
  };

  // Browsers always send Origin with a POST. The API uses no cookies, so this is the CSRF check.
  const origin = request.headers.get('origin');
  if ((origin !== null && (!URL.canParse(origin) || new URL(origin).host !== url.host)) || request.headers.get('sec-fetch-site') === 'cross-site') return refuse(403, 'forbidden');
  if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) return refuse(415, 'unsupported');

  const limited = await limitVisitor(limit, context, limitedBody);
  if (limited) return limited;

  const text = await readText(request).catch(() => '');
  if (text === null) return refuse(413, 'too_large', { message: 'Your message is too long. Please shorten it and try again.' });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return refuse(400, 'bad_request');
  }
  if (!isObject(body) || !isObject(body.values)) return refuse(400, 'bad_request');
  return body as Record<string, unknown> & { values: Record<string, unknown> };
}

/** The page a form was sent from, if it looks like one of our paths. */
export const pagePath = (v: unknown): string | null => (typeof v === 'string' && /^\/[\w\-/]{0,120}$/.test(v) ? v : null);
