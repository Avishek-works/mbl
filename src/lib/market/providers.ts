/**
 * Market data providers.
 *
 * ── demo ─────────────────────────────────────────────────────
 * Static, hand-entered values used ONLY to demonstrate the layout.
 * The UI always labels them "Demo values · not live". They never fluctuate,
 * so they cannot be mistaken for a live feed.
 *
 * ── http ─────────────────────────────────────────────────────
 * Connects to any licensed feed through a small proxy you control.
 * MARKET_FEED_URL must return:
 *   { "asOf": "2026-12-10T10:01:00Z",
 *     "quotes": [ { "id": "nifty50", "price": 0, "change": 0, "changePct": 0 }, … ] }
 * ids: nifty50, banknifty, sensex, finnifty, btc (see src/config/market.ts).
 * Index data redistribution normally needs an exchange/vendor licence —
 * confirm licensing with your provider before going live.
 */
import type { MarketProvider, MarketSnapshot, Quote } from './types';

const DEMO_VALUES: Record<string, Omit<Quote, 'id'>> = {
  nifty50: { price: 24612.35, change: 92.1, changePct: 0.38 },
  banknifty: { price: 53240.8, change: -118.45, changePct: -0.22 },
  sensex: { price: 81064.2, change: 301.55, changePct: 0.37 },
  finnifty: { price: 23915.6, change: 41.2, changePct: 0.17 },
  btc: { price: 92400, change: 1023, changePct: 1.12 },
};

export const demoProvider: MarketProvider = {
  name: 'Demo values',
  async getSnapshot(ids) {
    return {
      quotes: ids.map((id) => ({ id, ...(DEMO_VALUES[id] ?? { price: null, change: null, changePct: null }) })),
      asOf: null,
      source: 'Demo values',
      isDemo: true,
    };
  },
};

export function httpProvider(url: string, token?: string): MarketProvider {
  return {
    name: 'Market feed',
    async getSnapshot(ids): Promise<MarketSnapshot> {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4000);
      try {
        const res = await fetch(url, {
          headers: { accept: 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
          signal: ctrl.signal,
        });
        if (!res.ok) throw new Error(`Feed responded ${res.status}`);
        const body = (await res.json()) as { asOf?: string; quotes?: Partial<Quote>[] };
        const byId = new Map((body.quotes ?? []).map((q) => [q.id, q]));
        const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
        return {
          quotes: ids.map((id) => {
            const q = byId.get(id) ?? {};
            return { id, price: num(q.price), change: num(q.change), changePct: num(q.changePct) };
          }),
          asOf: typeof body.asOf === 'string' ? body.asOf : new Date().toISOString(),
          source: 'Market feed',
          isDemo: false,
        };
      } catch {
        return {
          quotes: ids.map((id) => ({ id, price: null, change: null, changePct: null })),
          asOf: null,
          source: 'Market feed',
          isDemo: false,
          unavailable: true,
        };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
