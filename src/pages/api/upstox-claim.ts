/** POST the Upstox claim form: checks the private sheet and, if eligible, returns a VIP invite link. */
import { createHash } from 'node:crypto';
import type { APIRoute } from 'astro';
import { validateForm } from '../../lib/forms/definitions';
import { hashIp, makeReference, rateLimited, storeSubmission, verifyFormToken, verifyTurnstile } from '../../lib/forms/server';
import { logUpstox, processClaim, REPLIES, type ClaimReply } from '../../lib/upstox/claim';
import { upstoxConfig } from '../../lib/upstox/config';
import { normaliseAccountId } from '../../lib/upstox/sheet';

export const prerender = false;

const FORM = 'upstox-claim';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const HTTP: Partial<Record<ClaimReply['status'], number>> = { unavailable: 503, busy: 409, rate_limited: 429 };
const answer = (reply: ClaimReply) => json(HTTP[reply.status] ?? 200, { ok: !HTTP[reply.status], ...reply });

export const POST: APIRoute = async ({ request, clientAddress, url }) => {
  const origin = request.headers.get('origin');
  if (origin && (!URL.canParse(origin) || new URL(origin).host !== url.host)) return json(403, { ok: false, error: 'forbidden' });
  if (!(request.headers.get('content-type') ?? '').includes('application/json')) return json(415, { ok: false, error: 'unsupported' });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (typeof body !== 'object' || body === null || typeof body.values !== 'object' || body.values === null) return json(400, { ok: false, error: 'bad_request' });

  // Honeypot: humans never fill the hidden "website" field.
  if (typeof body.website === 'string' && body.website.trim() !== '') return answer(REPLIES.unavailable());

  if (!verifyFormToken(body.token).ok) return json(400, { ok: false, error: 'token', message: 'Your session expired. Please submit again.', retry: true });

  const ip = clientAddress || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (!(await verifyTurnstile(body.turnstileToken, ip))) {
    return json(400, { ok: false, error: 'captcha', message: 'Please complete the verification and try again.' });
  }

  const form = validateForm(FORM, body.values as Record<string, unknown>);
  if (!form.ok) return json(422, { ok: false, error: 'validation', errors: form.errors });
  const accountId = normaliseAccountId(String(form.values.accountId));
  const mobile = String(form.values.registeredMobile);
  const ipHash = hashIp(ip);

  /**
   * Keeps the full request in the team's usual forms storage, like the other brands. Never affects the outcome.
   * The ID is the same for every submission of one account, so the forms sheet keeps a single row.
   */
  const keepCopy = async (reference: string) => {
    const submissionId = `${FORM}:${createHash('sha256').update(`${accountId}|${mobile}`).digest('hex').slice(0, 32)}`;
    try {
      await storeSubmission({
        reference,
        submissionId,
        formId: FORM,
        partner: 'upstox',
        submittedAt: new Date().toISOString(),
        values: form.values,
        meta: { ipHash, userAgent: (request.headers.get('user-agent') ?? '').slice(0, 200), page: typeof body.page === 'string' ? body.page.slice(0, 200) : null },
      });
    } catch (err) {
      logUpstox('copy_failed', { error: (err as Error).message }, 'error');
    }
  };

  const settings = upstoxConfig();
  if ('problems' in settings) {
    if (rateLimited(`upstox:${ip}`)) return answer(REPLIES.rateLimited());
    logUpstox('not_configured', { missing: settings.problems }, 'error');
    await keepCopy(makeReference(FORM));
    return answer(REPLIES.unavailable());
  }

  let copy: Promise<void> | undefined;
  let reply: ClaimReply;
  try {
    reply = await processClaim(settings.config, { accountId, mobile, ipHash, onNew: (reference) => (copy = keepCopy(reference)) });
  } catch (err) {
    logUpstox('claim_failed', { error: (err as Error).message }, 'error');
    reply = REPLIES.unavailable();
  }
  // Give the copy time to finish, but never hold the visitor's answer for long.
  if (copy) await Promise.race([copy, new Promise((done) => setTimeout(done, 8000))]);
  return answer(reply);
};

export const ALL: APIRoute = () => json(405, { ok: false, error: 'method_not_allowed' });
