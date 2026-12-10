/**
 * Market strip configuration.
 * Values shown on the site come from the provider configured by MARKET_PROVIDER
 * (see src/lib/market). The demo provider is clearly labelled "Demo values".
 */
export type SessionKind = 'nse' | 'bse' | '24x7';

export interface MarketSymbol {
  id: string;
  label: string;
  short: string;
  exchange: string;
  session: SessionKind;
  currency: 'INR' | 'USD';
  /** Decimal places to display. */
  dp: number;
}

export const MARKET_SYMBOLS: MarketSymbol[] = [
  { id: 'nifty50', label: 'NIFTY 50', short: 'NIFTY', exchange: 'NSE', session: 'nse', currency: 'INR', dp: 2 },
  { id: 'banknifty', label: 'BANK NIFTY', short: 'BANKNIFTY', exchange: 'NSE', session: 'nse', currency: 'INR', dp: 2 },
  { id: 'sensex', label: 'SENSEX', short: 'SENSEX', exchange: 'BSE', session: 'bse', currency: 'INR', dp: 2 },
  { id: 'finnifty', label: 'FINNIFTY', short: 'FINNIFTY', exchange: 'NSE', session: 'nse', currency: 'INR', dp: 2 },
  { id: 'btc', label: 'BITCOIN', short: 'BTC', exchange: 'BTC/USD', session: '24x7', currency: 'USD', dp: 0 },
];

/** Regular equity session (IST). Exchanges publish exact timings; confirm annually. */
export const MARKET_HOURS = {
  preOpen: { start: '09:00', end: '09:15' },
  regular: { start: '09:15', end: '15:30' },
};

/**
 * Exchange trading holidays (YYYY-MM-DD, IST).
 * TODO(maintainer): paste the official NSE/BSE holiday list for the year.
 * Left empty on purpose — we do not guess holidays.
 */
export const MARKET_HOLIDAYS: string[] = [];

/** How often the browser refreshes quotes (ms) during / outside market hours. */
export const MARKET_REFRESH = { open: 60_000, closed: 300_000 };
