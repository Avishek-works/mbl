/**
 * Market data providers — each returns real quotes or throws. No sample data.
 *
 *  Crypto  binance  Public market-data REST (data-api.binance.vision), no key. Real-time.
 *          kraken   Fallback ticker. Real-time.
 *  Gold    twelvedata  XAU/USD spot quote — needs TWELVEDATA_API_KEY (free tier exists).
 *          goldapi     gold-api.com keyless spot price (price only, no % change).
 *  India   yahoo   Unofficial Yahoo Finance chart endpoint. ~15 min delayed and NOT licensed
 *                  for public redistribution — interim only; replace before public launch.
 *          http    Your own proxy in front of a licensed vendor (TrueData, GDFL, NSE…).
 * See MARKET-DATA.md for pricing, limits and licensing notes.
 */
import type { MarketProvider, Quote } from './types';

async function getJson<T>(url: string, init: RequestInit = {}, ms = 5000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal, headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0 (compatible; MBL-site)', ...(init.headers ?? {}) } });
    if (!res.ok) throw new Error(`${new URL(url).host} responded ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};
const iso = (ms: number | null) => (ms && Number.isFinite(ms) ? new Date(ms).toISOString() : null);

/* ───────────── Crypto ───────────── */

export const binance: MarketProvider = {
  name: 'Binance',
  kind: 'live',
  async fetch() {
    const rows = await getJson<{ symbol: string; lastPrice: string; priceChange: string; priceChangePercent: string; closeTime: number }[]>(
      'https://data-api.binance.vision/api/v3/ticker/24hr?symbols=%5B%22BTCUSDT%22,%22ETHUSDT%22%5D',
    );
    const map: Record<string, string> = { BTCUSDT: 'btc', ETHUSDT: 'eth' };
    return rows
      .filter((r) => map[r.symbol])
      .map((r) => ({ id: map[r.symbol], price: num(r.lastPrice), change: num(r.priceChange), changePct: num(r.priceChangePercent), asOf: iso(r.closeTime) }));
  },
};

export const kraken: MarketProvider = {
  name: 'Kraken',
  kind: 'live',
  async fetch() {
    const body = await getJson<{ result: Record<string, { c: string[]; o: string }> }>('https://api.kraken.com/0/public/Ticker?pair=XBTUSD,ETHUSD');
    const pick = (keys: string[], id: string): Quote => {
      const k = keys.find((x) => body.result[x]);
      const t = k ? body.result[k] : null;
      const last = num(t?.c?.[0]);
      const open = num(t?.o);
      const change = last !== null && open ? last - open : null;
      return { id, price: last, change, changePct: change !== null && open ? (change / open) * 100 : null, asOf: new Date().toISOString() };
    };
    return [pick(['XXBTZUSD', 'XBTUSD'], 'btc'), pick(['XETHZUSD', 'ETHUSD'], 'eth')];
  },
};

/* ───────────── Gold ───────────── */

export function twelveData(key: string): MarketProvider {
  return {
    name: 'Twelve Data',
    kind: 'live',
    async fetch() {
      const q = await getJson<{ close?: string; change?: string; percent_change?: string; timestamp?: number; status?: string; message?: string }>(
        `https://api.twelvedata.com/quote?symbol=XAU/USD&apikey=${encodeURIComponent(key)}`,
      );
      if (q.status === 'error') throw new Error(q.message ?? 'Twelve Data error');
      return [{ id: 'xauusd', price: num(q.close), change: num(q.change), changePct: num(q.percent_change), asOf: iso((q.timestamp ?? 0) * 1000) }];
    },
  };
}

export const goldApi: MarketProvider = {
  name: 'gold-api.com',
  kind: 'live',
  async fetch() {
    const g = await getJson<{ price?: number; updatedAt?: string }>('https://api.gold-api.com/price/XAU');
    return [{ id: 'xauusd', price: num(g.price), change: null, changePct: null, asOf: g.updatedAt ?? null }];
  },
};

/* ───────────── India ───────────── */

const YAHOO: Record<string, string> = { nifty50: '^NSEI', banknifty: '^NSEBANK', sensex: '^BSESN' };

export const yahooIndia: MarketProvider = {
  name: 'Yahoo Finance',
  kind: 'delayed',
  async fetch() {
    const out = await Promise.allSettled(
      Object.entries(YAHOO).map(async ([id, sym]): Promise<Quote> => {
        const j = await getJson<{ chart: { result?: { meta: { regularMarketPrice?: number; chartPreviousClose?: number; previousClose?: number; regularMarketTime?: number } }[] } }>(
          `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=1d&range=1d`,
        );
        const m = j.chart.result?.[0]?.meta;
        const price = num(m?.regularMarketPrice);
        const prev = num(m?.chartPreviousClose ?? m?.previousClose);
        const change = price !== null && prev ? price - prev : null;
        return { id, price, change, changePct: change !== null && prev ? (change / prev) * 100 : null, asOf: iso((m?.regularMarketTime ?? 0) * 1000) };
      }),
    );
    const ok = out.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
    if (!ok.length) throw new Error('Yahoo returned no index data');
    return ok;
  },
};

/** Licensed vendor via your own proxy. Expected JSON: { quotes:[{id,price,change,changePct,asOf}] } */
export function httpIndia(url: string, token?: string): MarketProvider {
  return {
    name: 'Licensed feed',
    kind: 'live',
    async fetch() {
      const body = await getJson<{ asOf?: string; quotes?: Partial<Quote>[] }>(url, { headers: token ? { authorization: `Bearer ${token}` } : {} });
      return (body.quotes ?? []).map((q) => ({
        id: String(q.id),
        price: num(q.price),
        change: num(q.change),
        changePct: num(q.changePct),
        asOf: typeof q.asOf === 'string' ? q.asOf : (body.asOf ?? null),
      }));
    },
  };
}
