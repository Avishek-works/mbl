import type { APIRoute } from 'astro';
import { clientIp, json, methodNotAllowed, pagePath, readForm, visitorKey } from '../../lib/api';
import { FORMS, isFormId, validateForm } from '../../lib/forms/definitions';
import {
  hashIp,
  makeReference,
  previousSubmission,
  rememberSubmission,
  storeSubmission,
  submissionId,
  verifyFormToken,
  verifyTurnstile,
} from '../../lib/forms/server';
import { logSecurity } from '../../lib/log';

export const prerender = false;

export const POST: APIRoute = async (context) => {
  const body = await readForm(context, 'submit');
  if (body instanceof Response) return body;
  const { request } = context;
  const { formId, values, token, website, idempotencyKey, turnstileToken, page } = body;
  const ip = clientIp(context);

  // Forms with their own endpoint are verified there and must not be accepted here.
  if (!isFormId(formId) || FORMS[formId].endpoint) return json(400, { ok: false, error: 'bad_request' });

  // Honeypot: humans never see or fill the "website" field. Pretend success, store nothing.
  if (typeof website === 'string' && website.trim() !== '') {
    logSecurity('honeypot', { formId, who: visitorKey(ip) });
    return json(200, { ok: true, reference: makeReference(formId) });
  }

  const tokenCheck = verifyFormToken(token);
  if (!tokenCheck.ok) {
    logSecurity('token_refused', { formId, reason: tokenCheck.reason, who: visitorKey(ip) });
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
    logSecurity('captcha_refused', { formId, who: visitorKey(ip) });
    return json(400, { ok: false, error: 'captcha', message: 'Please complete the verification and try again.' });
  }

  const result = validateForm(formId, values);
  if (!result.ok) return json(422, { ok: false, error: 'validation', errors: result.errors });

  const id = submissionId(formId, result.values, idempotencyKey);
  const earlier = id && (await previousSubmission(id));
  if (earlier) return json(200, { ok: true, reference: earlier, duplicate: true });

  let reference = makeReference(formId);
  try {
    reference = await storeSubmission({
      reference,
      submissionId: id,
      formId,
      partner: FORMS[formId].partner ?? null,
      submittedAt: new Date().toISOString(),
      values: result.values,
      meta: { ipHash: hashIp(ip), userAgent: (request.headers.get('user-agent') ?? '').slice(0, 200), page: pagePath(page) },
    });
  } catch (err) {
    console.error('[submit] storage failed', (err as Error).message);
    return json(500, { ok: false, error: 'storage', message: 'We couldn’t save your request just now. Please try again in a moment.' });
  }

  if (id) await rememberSubmission(id, reference);
  return json(200, { ok: true, reference });
};

export const ALL = methodNotAllowed('POST');
