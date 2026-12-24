/**
 * Form definitions + validation — shared by the browser (instant feedback)
 * and the server (authoritative). Edit fields here; markup and validation
 * update together.
 *
 * Security rule: never add fields for passwords, OTPs, PINs, private keys,
 * seed / recovery phrases or full card / bank numbers.
 */

export type FormId = 'contact' | 'ind-claim' | 'shark-claim' | 'upstox-claim';
export type Rule = 'name' | 'indianMobile' | 'email' | 'accountId' | 'txRef' | 'text' | 'message';

export interface FieldDef {
  name: string;
  label: string;
  type: 'text' | 'tel' | 'email' | 'select' | 'textarea' | 'checkbox';
  required?: boolean;
  rule?: Rule;
  autocomplete?: string;
  inputmode?: 'text' | 'tel' | 'email' | 'numeric';
  placeholder?: string;
  hint?: string;
  options?: { value: string; label: string }[];
  maxLength?: number;
  span?: 'full' | 'half';
  /** Client-only helper: renders a "same as …" checkbox that copies another field. */
  copyFrom?: { field: string; label: string };
}

export interface FormDef {
  id: FormId;
  partner?: string;
  submitLabel: string;
  /** API route that verifies this form instantly. Leave out to use /api/submit. */
  endpoint?: string;
  fields: FieldDef[];
  success: { title: string; message: string };
}

const CONSENT_CLAIM = (partner: string) =>
  `These details are mine. MBL may share them with ${partner} only to verify this request (Privacy Policy).`;

export const FORMS: Record<FormId, FormDef> = {
  contact: {
    id: 'contact',
    submitLabel: 'Send message',
    fields: [
      { name: 'name', label: 'Full name', type: 'text', required: true, rule: 'name', autocomplete: 'name', maxLength: 80, span: 'half' },
      { name: 'email', label: 'Email', type: 'email', required: true, rule: 'email', autocomplete: 'email', inputmode: 'email', maxLength: 254, span: 'half' },
      { name: 'mobile', label: 'Mobile number', type: 'tel', rule: 'indianMobile', autocomplete: 'tel-national', inputmode: 'tel', placeholder: '10-digit mobile', hint: 'Optional — for a faster reply on WhatsApp.', maxLength: 16, span: 'half' },
      {
        name: 'topic',
        label: 'What is it about?',
        type: 'select',
        required: true,
        span: 'half',
        options: [
          { value: 'offers', label: 'Exclusive offers & benefits' },
          { value: 'account', label: 'Account opening help' },
          { value: 'community', label: 'Telegram / VIP community' },
          { value: 'collab', label: 'Collaboration or media' },
          { value: 'other', label: 'Other' },
        ],
      },
      { name: 'message', label: 'Message', type: 'textarea', required: true, rule: 'message', maxLength: 2000, span: 'full' },
      { name: 'consent', label: 'I agree to MBL contacting me about this enquiry and have read the Privacy Policy.', type: 'checkbox', required: true, span: 'full' },
    ],
    success: {
      title: 'Message received!',
      message: 'Thank you for reaching out. Our team will get back to you as soon as possible.',
    },
  },

  'ind-claim': {
    id: 'ind-claim',
    partner: 'ind',
    submitLabel: 'Submit request',
    fields: [
      { name: 'fullName', label: 'Full name', type: 'text', required: true, rule: 'name', autocomplete: 'name', maxLength: 80, hint: 'As per your INDmoney account.', span: 'full' },
      { name: 'mobile', label: 'Mobile number', type: 'tel', required: true, rule: 'indianMobile', autocomplete: 'tel-national', inputmode: 'tel', placeholder: '10-digit mobile', maxLength: 16, span: 'half' },
      {
        name: 'registeredMobile',
        label: 'Registered mobile (INDmoney)',
        type: 'tel',
        required: true,
        rule: 'indianMobile',
        inputmode: 'tel',
        placeholder: '10-digit mobile',
        maxLength: 16,
        span: 'half',
        copyFrom: { field: 'mobile', label: 'Same as above' },
      },
      { name: 'accountId', label: 'INDmoney client / account ID', type: 'text', rule: 'accountId', maxLength: 40, hint: 'Optional — in your INDmoney app profile.', span: 'full' },
      { name: 'consent', label: CONSENT_CLAIM('INDmoney'), type: 'checkbox', required: true, span: 'full' },
    ],
    success: {
      title: 'Request received!',
      message: 'Congratulations! Your request has been received. Our team will review it and get back to you within 48 hours.',
    },
  },

  // Checked at once against the brand's sheet (src/lib/upstox). Both identifiers are collected because the sheet's
  // matching column is not known yet; the UPSTOX_SHEET_*_COLUMN settings decide which one is used.
  'upstox-claim': {
    id: 'upstox-claim',
    partner: 'upstox',
    submitLabel: 'Submit request',
    endpoint: '/api/upstox-claim',
    fields: [
      { name: 'fullName', label: 'Full name', type: 'text', required: true, rule: 'name', autocomplete: 'name', maxLength: 80, hint: 'As per your Upstox account.', span: 'full' },
      { name: 'mobile', label: 'Mobile number', type: 'tel', required: true, rule: 'indianMobile', autocomplete: 'tel-national', inputmode: 'tel', placeholder: '10-digit mobile', maxLength: 16, span: 'half' },
      {
        name: 'registeredMobile',
        label: 'Registered mobile (Upstox)',
        type: 'tel',
        required: true,
        rule: 'indianMobile',
        inputmode: 'tel',
        placeholder: '10-digit mobile',
        maxLength: 16,
        span: 'half',
        copyFrom: { field: 'mobile', label: 'Same as above' },
      },
      { name: 'accountId', label: 'Upstox client / account ID', type: 'text', required: true, rule: 'accountId', maxLength: 40, hint: 'In your Upstox app profile. Enter it exactly as shown.', span: 'full' },
      { name: 'consent', label: CONSENT_CLAIM('Upstox'), type: 'checkbox', required: true, span: 'full' },
    ],
    // Fallback only: the wording shown comes from the server's answer.
    success: { title: 'Verification Successful!', message: 'Your details have been verified. You can now join the MBL VIP Trading Club.' },
  },

  'shark-claim': {
    id: 'shark-claim',
    partner: 'shark-exchange',
    submitLabel: 'Submit claim',
    fields: [
      { name: 'fullName', label: 'Full name', type: 'text', required: true, rule: 'name', autocomplete: 'name', maxLength: 80, span: 'full' },
      { name: 'mobile', label: 'Mobile number', type: 'tel', required: true, rule: 'indianMobile', autocomplete: 'tel-national', inputmode: 'tel', placeholder: '10-digit mobile', maxLength: 16, span: 'half' },
      { name: 'email', label: 'Email', type: 'email', required: true, rule: 'email', autocomplete: 'email', inputmode: 'email', maxLength: 254, span: 'half' },
      { name: 'accountId', label: 'Shark Exchange account ID / UID', type: 'text', required: true, rule: 'accountId', maxLength: 40, hint: 'Shown in your exchange profile. This is an identifier — not a password.', span: 'full' },
      { name: 'txRef', label: 'Transaction / order reference', type: 'text', rule: 'txRef', maxLength: 100, hint: 'Optional — speeds up verification.', span: 'full' },
      { name: 'firstTrade', label: 'I have completed my first qualifying trade on Shark Exchange.', type: 'checkbox', required: true, span: 'full' },
      { name: 'consent', label: CONSENT_CLAIM('Shark Exchange'), type: 'checkbox', required: true, span: 'full' },
    ],
    success: {
      title: 'Request received!',
      message: 'Congratulations! Your request has been received. Our team will review it and get back to you within 48 hours.',
    },
  },
};

/* ───────────────────────── validation ───────────────────────── */

export function normaliseIndianMobile(v: string): string {
  let d = v.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return d;
}

/** Looks like a 12/15/18/21/24-word wallet recovery phrase. */
function looksLikeSeedPhrase(v: string): boolean {
  const words = v.trim().toLowerCase().split(/\s+/);
  return [12, 15, 18, 21, 24].includes(words.length) && words.every((w) => /^[a-z]{3,8}$/.test(w));
}

const SECRET_WARNING = 'Please don’t share recovery phrases, passwords or OTPs. We only need your account identifiers.';

function checkRule(rule: Rule | undefined, value: string): string | null {
  switch (rule) {
    case 'name':
      return /^[\p{L}][\p{L}\p{M}'’ .-]{1,79}$/u.test(value) ? null : 'Please enter your full name (letters only).';
    case 'indianMobile':
      return /^[6-9]\d{9}$/.test(normaliseIndianMobile(value)) ? null : 'Enter a valid 10-digit Indian mobile number.';
    case 'email':
      return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) ? null : 'Enter a valid email address.';
    case 'accountId':
      if (looksLikeSeedPhrase(value)) return SECRET_WARNING;
      return /^[A-Za-z0-9._\-/]{3,40}$/.test(value) ? null : 'Use 3–40 letters, numbers, dots, dashes or slashes.';
    case 'txRef':
      if (looksLikeSeedPhrase(value)) return SECRET_WARNING;
      return /^[A-Za-z0-9._:\-/#]{4,100}$/.test(value) ? null : 'Use 4–100 letters, numbers and - _ . : / #.';
    case 'message':
      if (looksLikeSeedPhrase(value)) return SECRET_WARNING;
      return value.length >= 10 ? null : 'Please write at least a sentence (10+ characters).';
    default:
      return null;
  }
}

export interface ValidationResult {
  ok: boolean;
  errors: Record<string, string>;
  values: Record<string, string | boolean>;
}

export function validateForm(id: FormId, raw: Record<string, unknown>): ValidationResult {
  const def = FORMS[id];
  const errors: Record<string, string> = {};
  const values: Record<string, string | boolean> = {};

  for (const f of def.fields) {
    const input = raw[f.name];
    if (f.type === 'checkbox') {
      const checked = input === true || input === 'on' || input === 'true';
      if (f.required && !checked) errors[f.name] = 'Please confirm to continue.';
      values[f.name] = checked;
      continue;
    }
    const v = typeof input === 'string' ? input.trim() : '';
    if (!v) {
      if (f.required) errors[f.name] = `${f.type === 'select' ? 'Please choose' : 'Please enter'} ${f.label[0].toLowerCase()}${f.label.slice(1)}.`;
      values[f.name] = '';
      continue;
    }
    if (f.maxLength && v.length > f.maxLength) {
      errors[f.name] = `Keep this under ${f.maxLength} characters.`;
      continue;
    }
    if (f.type === 'select' && f.options && !f.options.some((o) => o.value === v)) {
      errors[f.name] = 'Please choose an option from the list.';
      continue;
    }
    const err = checkRule(f.rule, v);
    if (err) errors[f.name] = err;
    values[f.name] = f.rule === 'indianMobile' ? normaliseIndianMobile(v) : v;
  }
  return { ok: Object.keys(errors).length === 0, errors, values };
}

export function isFormId(v: unknown): v is FormId {
  return typeof v === 'string' && Object.hasOwn(FORMS, v);
}
