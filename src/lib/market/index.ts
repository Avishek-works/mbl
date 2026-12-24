import { MARKET_HOLIDAYS, MARKET_HOURS, MARKET_SYMBOLS, type MarketGroup } from '../../config/market';
import { env } from '../env';
import { binance, goldApi, httpIndia, kraken, twelveData, yahooIndia } from './providers';
import { goldOpen, indianSession } from './session';
import type { GroupMeta, MarketProvider, MarketSnapshot, Quote } from './types';

const TTL: Record<MarketGroup, number> = { india: 30_000, gold: 30_000, crypto: 8_000 };

/** Per group: providers in priority order. Empty = group disabled. */
function providersFor(group: MarketGroup): MarketProvider[] {
  if (group === 'crypto') return [binance, kraken];
  if (group === 'gold') {
    const key = env('TWELVEDATA_API_KEY');
    return key ? [twelveData(key), goldApi] : [goldApi];
  }
  // Indian index data is exchange-licensed. Nothing is enabled by default: choose a provider on purpose.
  const kind = env('INDIA_PROVIDER', 'off');
  const url = env('MARKET_FEED_URL');
  if (kind === 'http' && url) return [httpIndia(url, env('MARKET_FEED_TOKEN') || undefined)];
  if (kind === 'yahoo') return [yahooIndia];
  return [];
}

/** Last good values per quote id, kept in memory so one failed refresh never blanks the ticker. */
const lastGood = new Map<string, Quote>();
const fetchedAt = new Map<MarketGroup, { at: number; meta: GroupMeta }>();

const running = new Map<MarketGroup, Promise<GroupMeta>>();

/** Cached per group. Simultaneous requests share one provider call. */
function refreshGroup(group: MarketGroup): Promise<GroupMeta> {
  const cached = fetchedAt.get(group);
  if (cached && Date.now() - cached.at < TTL[group]) return Promise.resolve(cached.meta);
  const current = running.get(group) ?? fetchGroup(group).finally(() => running.delete(group));
  running.set(group, current);
  return current;
}

async function fetchGroup(group: MarketGroup): Promise<GroupMeta> {
  const marketOpen = group === 'crypto' ? true : group === 'gold' ? goldOpen() : indianSession(new Date(), MARKET_HOURS, MARKET_HOLIDAYS).state === 'open';
  const providers = providersFor(group);
  let meta: GroupMeta = { group, source: providers.length ? 'none' : 'off', kind: 'unavailable', marketOpen, stale: true };

  for (const p of providers) {
    try {
      const quotes = await p.fetch();
      const wanted = new Set(MARKET_SYMBOLS.filter((s) => s.group === group).map((s) => s.id));
      let got = 0;
      for (const q of quotes) {
        if (wanted.has(q.id) && q.price !== null) {
          lastGood.set(q.id, q);
          got++;
        }
      }
      if (got) {
        meta = { group, source: p.name, kind: p.kind, marketOpen, stale: false };
        break;
      }
    } catch {
      /* try the next provider */
    }
  }
  if (meta.kind === 'unavailable' && MARKET_SYMBOLS.some((s) => s.group === group && lastGood.has(s.id))) {
    meta = { ...meta, kind: 'delayed', source: 'Last known values' };
  }
  fetchedAt.set(group, { at: Date.now(), meta });
  return meta;
}

export async function getMarketSnapshot(): Promise<MarketSnapshot> {
  const groups = await Promise.all((['india', 'gold', 'crypto'] as MarketGroup[]).map(refreshGroup));
  return {
    quotes: MARKET_SYMBOLS.map((s) => lastGood.get(s.id) ?? { id: s.id, price: null, change: null, changePct: null, asOf: null }),
    groups,
  };
}
