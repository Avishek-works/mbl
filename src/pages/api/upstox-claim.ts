/** POST the Upstox claim form: checks the private sheet and, if eligible, returns a VIP invite link. */
import { createHash } from 'node:crypto';
import type { APIRoute } from 'astro';
import { clientIp, json, methodNotAllowed, pagePath, readForm, visitorKey } from '../../lib/api';
import { validateForm } from '../../lib/forms/definitions';
import { hashIp, makeReference, storeSubmission, verifyFormToken, verifyTurnstile } from '../../lib/forms/server';
import { logSecurity } from '../../lib/log';
import { logUpstox, processClaim, REPLIES, type ClaimReply } from '../../lib/upstox/claim';
import { upstoxConfig } from '../../lib/upstox/config';
import { normaliseAccountId } from '../../lib/upstox/sheet';

export const prerender = false;

const FORM = 'upstox-claim';

const HTTP: Partial<Record<ClaimReply['status'], number>> = { unavailable: 503, busy: 409, rate_limited: 429 };
const answer = (reply: ClaimReply) =>
  json(HTTP[reply.status] ?? 200, { ok: !HTTP[reply.status], ...reply }, reply.retryAfter ? { 'retry-after': String(reply.retryAfter) } : {});

export const POST: APIRoute = async (context) => {
  const body = await readForm(context, 'claim', { status: 'rate_limited', title: 'Too Many Attempts' });
  if (body instanceof Response) return body;
  const { request } = context;
  const ip = clientIp(context);
  const visitor = visitorKey(ip);

  // Honeypot: humans never fill the hidden "website" field.
  if (typeof body.website === 'string' && body.website.trim() !== '') {
    logSecurity('honeypot', { formId: FORM, who: visitor });
    return answer(REPLIES.unavailable());
  }

  const tokenCheck = verifyFormToken(body.token);
  if (!tokenCheck.ok) {
    logSecurity('token_refused', { formId: FORM, reason: tokenCheck.reason, who: visitor });
    return json(400, { ok: false, error: 'token', message: 'Your session expired. Please submit again.', retry: true });
  }

  if (!(await verifyTurnstile(body.turnstileToken, ip))) {
    logSecurity('captcha_refused', { formId: FORM, who: visitor });
    return json(400, { ok: false, error: 'captcha', message: 'Please complete the verification and try again.' });
  }

  const form = validateForm(FORM, body.values);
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
        meta: { ipHash, userAgent: (request.headers.get('user-agent') ?? '').slice(0, 200), page: pagePath(body.page) },
      });
    } catch (err) {
      logUpstox('copy_failed', { error: (err as Error).message }, 'error');
    }
  };

  const settings = upstoxConfig();
  if ('problems' in settings) {
    logUpstox('not_configured', { missing: settings.problems }, 'error');
    await keepCopy(makeReference(FORM));
    return answer(REPLIES.unavailable());
  }

  let copy: Promise<void> | undefined;
  let reply: ClaimReply;
  try {
    reply = await processClaim(settings.config, { accountId, mobile, ipHash, visitor, onNew: (reference) => (copy = keepCopy(reference)) });
  } catch (err) {
    logUpstox('claim_failed', { error: (err as Error).message }, 'error');
    reply = REPLIES.unavailable();
  }
  // Give the copy time to finish, but never hold the visitor's answer for long.
  if (copy) await Promise.race([copy, new Promise((done) => setTimeout(done, 8000))]);
  return answer(reply);
};

export const ALL = methodNotAllowed('POST');
