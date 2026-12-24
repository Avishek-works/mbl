import type { APIRoute } from 'astro';
import { FORMS, isFormId, validateForm } from '../../lib/forms/definitions';
import {
  hashIp,
  makeReference,
  previousSubmission,
  rateLimited,
  rememberSubmission,
  storeSubmission,
  verifyFormToken,
  verifyTurnstile,
} from '../../lib/forms/server';

export const prerender = false;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

export const POST: APIRoute = async ({ request, clientAddress, url }) => {
  // Same-origin only (basic CSRF protection for a cookie-less JSON endpoint).
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== url.host) return json(403, { ok: false, error: 'forbidden' });

  if (!(request.headers.get('content-type') ?? '').includes('application/json')) {
    return json(415, { ok: false, error: 'unsupported' });
  }

  const ip = clientAddress || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (rateLimited(`submit:${ip}`)) {
    return json(429, { ok: false, error: 'rate_limited', message: 'Too many attempts. Please wait a minute and try again.' });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json(400, { ok: false, error: 'bad_request' });
  }

  const { formId, values, token, website, idempotencyKey, turnstileToken, page } = body as Record<string, any>;
  // Forms with their own endpoint are verified there and must not be accepted here.
  if (!isFormId(formId) || FORMS[formId].endpoint || typeof values !== 'object' || values === null) return json(400, { ok: false, error: 'bad_request' });

  // Honeypot: humans never see or fill the "website" field. Pretend success, store nothing.
  if (typeof website === 'string' && website.trim() !== '') return json(200, { ok: true, reference: makeReference(formId) });

  const tokenCheck = verifyFormToken(token);
  if (!tokenCheck.ok) {
    return json(400, {
      ok: false,
      error: 'token',
      message:
        tokenCheck.reason === 'too-fast'
          ? 'That was quick! Please check your details and submit again.'
          : 'Your session expired. Please submit again.',
      retry: true,
    });
  }

  if (!(await verifyTurnstile(turnstileToken, ip))) {
    return json(400, { ok: false, error: 'captcha', message: 'Please complete the verification and try again.' });
  }

  const key = typeof idempotencyKey === 'string' && /^[\w-]{8,64}$/.test(idempotencyKey) ? `${formId}:${idempotencyKey}` : null;
  if (key) {
    const ref = previousSubmission(key);
    if (ref) return json(200, { ok: true, reference: ref, duplicate: true });
  }

  const result = validateForm(formId, values as Record<string, unknown>);
  if (!result.ok) return json(422, { ok: false, error: 'validation', errors: result.errors });

  let reference = makeReference(formId);
  try {
    reference = await storeSubmission({
      reference,
      submissionId: key,
      formId,
      partner: FORMS[formId].partner ?? null,
      submittedAt: new Date().toISOString(),
      values: result.values,
      meta: {
        ipHash: hashIp(ip),
        userAgent: (request.headers.get('user-agent') ?? '').slice(0, 200),
        page: typeof page === 'string' ? page.slice(0, 200) : null,
      },
    });
  } catch (err) {
    console.error('[submit] storage failed', (err as Error).message);
    return json(500, { ok: false, error: 'storage', message: 'We couldn’t save your request just now. Please try again in a moment.' });
  }

  if (key) rememberSubmission(key, reference);
  return json(200, { ok: true, reference });
};

export const ALL: APIRoute = () => json(405, { ok: false, error: 'method_not_allowed' });
