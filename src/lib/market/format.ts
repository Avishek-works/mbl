/** Shared number formatting for the market strip (server render + browser updates). */
const cache = new Map<string, Intl.NumberFormat>();

function nf(locale: string, dp: number) {
  const k = `${locale}:${dp}`;
  if (!cache.has(k)) cache.set(k, new Intl.NumberFormat(locale, { minimumFractionDigits: dp, maximumFractionDigits: dp }));
  return cache.get(k)!;
}

export function formatPrice(v: number | null, dp: number, currency: 'INR' | 'USD'): string {
  if (v === null) return '—';
  const s = nf(currency === 'USD' ? 'en-US' : 'en-IN', dp).format(v);
  return currency === 'USD' ? `$${s}` : s;
}

export function formatPct(v: number | null): string {
  if (v === null) return '—';
  const sign = v > 0 ? '+' : v < 0 ? '−' : '';
  return `${sign}${nf('en-IN', 2).format(Math.abs(v))}%`;
}

export function direction(v: number | null): 'up' | 'down' | 'flat' {
  if (v === null || v === 0) return 'flat';
  return v > 0 ? 'up' : 'down';
}
