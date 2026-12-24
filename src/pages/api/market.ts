import type { APIRoute } from 'astro';
import { MARKET_HOLIDAYS, MARKET_HOURS } from '../../config/market';
import { json, limitVisitor, methodNotAllowed } from '../../lib/api';
import { getMarketSnapshot } from '../../lib/market';
import { indianSession } from '../../lib/market/session';

export const prerender = false;

export const GET: APIRoute = async (context) => {
  const limited = await limitVisitor('feed', context);
  if (limited) return limited;
  const snapshot = await getMarketSnapshot();
  const session = indianSession(new Date(), MARKET_HOURS, MARKET_HOLIDAYS);
  // s-maxage lets Vercel's CDN answer most visitors without running this function.
  return json(200, { ...snapshot, session, servedAt: new Date().toISOString() }, { 'cache-control': 'public, max-age=5, s-maxage=10, stale-while-revalidate=20' });
};

export const HEAD = GET;
export const ALL = methodNotAllowed('GET, HEAD');
