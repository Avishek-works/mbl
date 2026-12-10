/**
 * Provider-agnostic analytics.
 * Every event is pushed to window.dataLayer (works with GTM) and, when GA4 is
 * configured (PUBLIC_GA4_ID), sent via gtag. Nothing is sent anywhere else.
 *
 * Event catalogue (see README):
 *   partner_account_open  { partner, location }
 *   telegram_join_click   { location }
 *   vip_club_click        { partner }
 *   whatsapp_click        { location }
 *   youtube_click         { location }
 *   campaign_view         { campaign_id, partner }
 *   campaign_cta_click    { campaign_id, partner }
 *   form_submit           { form_id, status: success | error | invalid, reason? }
 */
declare global {
  interface Window {
    dataLayer: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export function track(event: string, params: Record<string, unknown> = {}) {
  const payload = { ...params, page_path: location.pathname };
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event, ...payload });
  if (typeof window.gtag === 'function') window.gtag('event', event, payload);
  if (import.meta.env.DEV) console.debug('[analytics]', event, payload);
}

/** Collects data-track-* attributes from an element into event params. */
export function paramsFrom(el: HTMLElement): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(el.dataset)) {
    if (k.startsWith('track') && k !== 'track' && v !== undefined) {
      const key = k.slice(5).replace(/^[A-Z]/, (c) => c.toLowerCase()).replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
      out[key] = v;
    }
  }
  return out;
}

export function initConsent() {
  const banner = document.querySelector<HTMLElement>('[data-consent]');
  if (!banner) return;
  let stored: string | null = null;
  try {
    stored = localStorage.getItem('mbl-consent');
  } catch {}
  if (!stored) banner.hidden = false;
  banner.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-consent-choice]');
    if (!btn) return;
    const choice = btn.dataset.consentChoice as 'granted' | 'denied';
    try {
      localStorage.setItem('mbl-consent', choice);
    } catch {}
    window.gtag?.('consent', 'update', { analytics_storage: choice });
    banner.hidden = true;
  });
}
