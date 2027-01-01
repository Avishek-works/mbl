/**
 * Progressive form handling for every <form data-form="…">.
 * Success is shown ONLY after the server confirms the submission was stored.
 */
import { FORMS, validateForm, type FormId } from '../lib/forms/definitions';
import { track } from './analytics';
import { openSuccess } from './ui';

const MIN_TOKEN_AGE = 2700;

const uuid = () =>
  (crypto as Crypto & { randomUUID?: () => string }).randomUUID?.() ??
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

document.querySelectorAll<HTMLFormElement>('form[data-form]').forEach((form) => {
  const formId = form.dataset.form as FormId;
  const def = FORMS[formId];
  if (!def) return;

  const submitBtn = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
  const btnLabel = submitBtn.querySelector<HTMLElement>('[data-label]')!;
  const status = form.querySelector<HTMLElement>('[data-form-status]')!;
  const hp = form.querySelector<HTMLInputElement>('input[name="website"]');
  let idempotencyKey = uuid();
  let busy = false;
  const touched = new Set<string>();

  /* ── anti-spam token ── */
  let token: { value: string; at: number } | null = null;
  let tokenPromise: Promise<void> | null = null;
  const getToken = () =>
    (tokenPromise ??= fetch('/api/form-token', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('token'))))
      .then((d: { token: string }) => {
        token = { value: d.token, at: Date.now() };
      })
      .catch(() => {
        tokenPromise = null;
      }));
  form.addEventListener('focusin', () => getToken(), { once: true });
  if ('requestIdleCallback' in window) (window as any).requestIdleCallback(() => getToken(), { timeout: 4000 });

  /* ── "same as above" helpers ── */
  form.querySelectorAll<HTMLInputElement>('[data-copy-from]').forEach((cb) => {
    const target = form.elements.namedItem(cb.dataset.copyTarget!) as HTMLInputElement;
    const source = form.elements.namedItem(cb.dataset.copyFrom!) as HTMLInputElement;
    const sync = () => {
      if (cb.checked) {
        target.value = source.value;
        validateField(target.name);
      }
    };
    cb.addEventListener('change', () => {
      target.readOnly = cb.checked;
      sync();
    });
    source.addEventListener('input', sync);
  });

  /* ── helpers ── */
  const values = () => {
    const out: Record<string, string | boolean> = {};
    for (const f of def.fields) {
      const el = form.elements.namedItem(f.name) as HTMLInputElement | null;
      if (!el) continue;
      out[f.name] = f.type === 'checkbox' ? el.checked : el.value;
    }
    return out;
  };

  const setError = (name: string, msg: string | null) => {
    const el = form.elements.namedItem(name) as HTMLInputElement | null;
    const errEl = form.querySelector<HTMLElement>(`[data-error-for="${name}"]`);
    if (el) el.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (errEl) errEl.textContent = msg ?? '';
  };

  function validateField(name: string) {
    if (!touched.has(name)) return;
    const r = validateForm(formId, values());
    setError(name, r.errors[name] ?? null);
  }

  const setStatus = (msg: string, tone: 'error' | 'info' = 'error') => {
    status.textContent = msg;
    status.dataset.tone = tone;
    status.hidden = !msg;
  };

  /* ── instant verification answer (forms with their own endpoint) ── */
  const result = form.querySelector<HTMLElement>('[data-form-result]');
  const showResult = (d: { title: string; message: string; note?: string; reference?: string; inviteLink?: string } | null) => {
    if (!result) return;
    result.hidden = !d;
    if (!d) return;
    result.querySelector<HTMLElement>('[data-result-title]')!.textContent = d.title;
    result.querySelector<HTMLElement>('[data-result-message]')!.textContent = d.message;
    const note = result.querySelector<HTMLElement>('[data-result-note]')!;
    note.hidden = !d.note;
    note.textContent = d.note ?? '';
    const ref = result.querySelector<HTMLElement>('[data-result-ref]')!;
    ref.hidden = !d.reference;
    ref.querySelector('strong')!.textContent = d.reference ?? '';
    const link = result.querySelector<HTMLAnchorElement>('[data-result-link]')!;
    link.hidden = !d.inviteLink;
    if (d.inviteLink) link.href = d.inviteLink;
    result.focus();
  };

  const setBusy = (b: boolean) => {
    busy = b;
    submitBtn.disabled = b;
    form.setAttribute('aria-busy', String(b));
    submitBtn.classList.toggle('is-loading', b);
    btnLabel.textContent = b ? (def.endpoint ? 'Verifying…' : 'Submitting…') : def.submitLabel;
  };

  form.addEventListener('focusout', (e) => {
    const el = e.target as HTMLInputElement;
    if (!el.name || el.name === 'website') return;
    if (el.value || el.type === 'checkbox') touched.add(el.name);
    validateField(el.name);
  });
  form.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.name && touched.has(el.name)) validateField(el.name);
  });
  form.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.type === 'checkbox' && el.name) {
      touched.add(el.name);
      validateField(el.name);
    }
  });

  /* ── submit ── */
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    setStatus('');
    showResult(null);

    const v = values();
    const check = validateForm(formId, v);
    def.fields.forEach((f) => {
      touched.add(f.name);
      setError(f.name, check.errors[f.name] ?? null);
    });
    if (!check.ok) {
      const first = def.fields.find((f) => check.errors[f.name]);
      (form.elements.namedItem(first!.name) as HTMLElement | null)?.focus();
      setStatus(`Please check ${Object.keys(check.errors).length === 1 ? 'the highlighted field' : 'the highlighted fields'}.`);
      track('form_submit', { form_id: formId, status: 'invalid' });
      return;
    }

    setBusy(true);
    try {
      await getToken();
      if (!token) throw new Error('token');
      const age = Date.now() - token.at;
      if (age < MIN_TOKEN_AGE) await wait(MIN_TOKEN_AGE - age);

      const turnstile = form.querySelector<HTMLInputElement>('[name="cf-turnstile-response"]')?.value;
      const res = await fetch(def.endpoint ?? '/api/submit', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          formId,
          values: v,
          token: token.value,
          website: hp?.value ?? '',
          idempotencyKey,
          turnstileToken: turnstile,
          page: location.pathname,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (def.endpoint && data.status) {
        track('form_submit', { form_id: formId, status: data.status, partner: def.partner ?? '' });
        showResult(data);
        if (data.inviteLink) openSuccess(data.title, data.message, data.reference, { label: 'Join VIP Club', href: data.inviteLink });
        return;
      }

      if (res.ok && data.ok) {
        track('form_submit', { form_id: formId, status: 'success', partner: def.partner ?? '' });
        form.reset();
        form.querySelectorAll<HTMLInputElement>('[readonly]').forEach((el) => (el.readOnly = false));
        touched.clear();
        def.fields.forEach((f) => setError(f.name, null));
        idempotencyKey = uuid();
        token = null;
        tokenPromise = null;
        openSuccess(def.success.title, def.success.message, data.reference);
        return;
      }

      if (res.status === 422 && data.errors) {
        Object.entries(data.errors as Record<string, string>).forEach(([k, m]) => setError(k, m));
        setStatus('Please check the highlighted fields.');
      } else {
        if (data.retry) {
          token = null;
          tokenPromise = null;
          getToken();
        }
        setStatus(data.message || 'Something went wrong on our side. Please try again in a moment.');
      }
      track('form_submit', { form_id: formId, status: 'error', reason: data.error ?? res.status });
    } catch {
      setStatus('We couldn’t reach our server. Check your connection and try again — or message us on WhatsApp.');
      track('form_submit', { form_id: formId, status: 'error', reason: 'network' });
    } finally {
      // A Turnstile answer works once: get a new one for the next try.
      (window as Window & { turnstile?: { reset(): void } }).turnstile?.reset();
      setBusy(false);
    }
  });
});
