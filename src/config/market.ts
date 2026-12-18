/**
 * Market strip configuration. There is NO demo/sample data: every value comes
 * from a provider in src/lib/market/providers.ts, or shows as unavailable.
 * Provider choice + credentials live in environment variables (see MARKET-DATA.md).
 */
export type MarketGroup = 'india' | 'gold' | 'crypto';

export interface MarketSymbol {
  id: string;
  label: string;
  group: MarketGroup;
  currency: 'INR' | 'USD';
  /** Decimal places to display. */
  dp: number;
}

export const MARKET_SYMBOLS: MarketSymbol[] = [
  { id: 'nifty50', label: 'NIFTY 50', group: 'india', currency: 'INR', dp: 2 },
  { id: 'banknifty', label: 'BANK NIFTY', group: 'india', currency: 'INR', dp: 2 },
  { id: 'sensex', label: 'SENSEX', group: 'india', currency: 'INR', dp: 2 },
  { id: 'xauusd', label: 'GOLD', group: 'gold', currency: 'USD', dp: 2 },
  { id: 'btc', label: 'BTC', group: 'crypto', currency: 'USD', dp: 0 },
  { id: 'eth', label: 'ETH', group: 'crypto', currency: 'USD', dp: 2 },
];

/** Regular equity session (IST). Exchanges publish exact timings; confirm annually. */
export const MARKET_HOURS = {
  preOpen: { start: '09:00', end: '09:15' },
  regular: { start: '09:15', end: '15:30' },
};

/**
 * Exchange trading holidays (YYYY-MM-DD, IST).
 * TODO(maintainer): paste the official NSE/BSE holiday list for the year.
 * Left empty on purpose — we do not guess holidays. On a holiday the feed still
 * returns the last close, so the ticker keeps showing it (flagged by its timestamp).
 */
export const MARKET_HOLIDAYS: string[] = [];

/** Browser polling interval (ms) as a fallback when the WebSocket is not connected. */
export const MARKET_REFRESH = { open: 15_000, closed: 60_000 };

/** A quote older than this (ms) is flagged STALE, per group, while that market should be updating. */
export const STALE_AFTER = {
  india: 25 * 60_000, // delayed feeds lag ~15 min
  gold: 15 * 60_000,
  crypto: 3 * 60_000,
};
