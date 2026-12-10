import { MARKET_SYMBOLS } from '../../config/market';
import { env } from '../env';
import { demoProvider, httpProvider } from './providers';
import type { MarketProvider, MarketSnapshot } from './types';

let cache: { at: number; data: MarketSnapshot } | null = null;
const TTL = 20_000;

function resolveProvider(): MarketProvider {
  const kind = env('MARKET_PROVIDER', 'demo');
  const url = env('MARKET_FEED_URL');
  if (kind === 'http' && url) return httpProvider(url, env('MARKET_FEED_TOKEN') || undefined);
  return demoProvider;
}

export async function getMarketSnapshot(): Promise<MarketSnapshot> {
  if (cache && Date.now() - cache.at < TTL) return cache.data;
  const data = await resolveProvider().getSnapshot(MARKET_SYMBOLS.map((s) => s.id));
  if (!data.unavailable) cache = { at: Date.now(), data };
  return data;
}
