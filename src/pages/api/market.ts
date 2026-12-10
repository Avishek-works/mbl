import type { APIRoute } from 'astro';
import { MARKET_HOLIDAYS, MARKET_HOURS } from '../../config/market';
import { getMarketSnapshot } from '../../lib/market';
import { indianSession } from '../../lib/market/session';

export const prerender = false;

export const GET: APIRoute = async () => {
  const snapshot = await getMarketSnapshot();
  const session = indianSession(new Date(), MARKET_HOURS, MARKET_HOLIDAYS);
  return new Response(JSON.stringify({ ...snapshot, session, servedAt: new Date().toISOString() }), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=15, stale-while-revalidate=30',
    },
  });
};
