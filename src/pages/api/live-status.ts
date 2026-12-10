/**
 * Optional: reports whether the YouTube channel is live right now.
 * Requires YOUTUBE_API_KEY + YOUTUBE_CHANNEL_ID. Without them it returns
 * { configured: false } and the header shows a neutral "Watch live" pill.
 * Cached for 3 minutes to stay well inside YouTube API quota.
 */
import type { APIRoute } from 'astro';
import { env } from '../../lib/env';

export const prerender = false;

let cache: { at: number; body: { configured: boolean; live: boolean } } | null = null;

export const GET: APIRoute = async () => {
  const key = env('YOUTUBE_API_KEY');
  const channel = env('YOUTUBE_CHANNEL_ID');
  let body = { configured: false, live: false };

  if (key && channel) {
    if (cache && Date.now() - cache.at < 180_000) {
      body = cache.body;
    } else {
      try {
        const u = new URL('https://www.googleapis.com/youtube/v3/search');
        u.search = new URLSearchParams({ part: 'id', channelId: channel, eventType: 'live', type: 'video', maxResults: '1', key }).toString();
        const res = await fetch(u, { signal: AbortSignal.timeout(4000) });
        const data = (await res.json()) as { items?: unknown[] };
        body = { configured: true, live: res.ok && (data.items?.length ?? 0) > 0 };
        cache = { at: Date.now(), body };
      } catch {
        body = { configured: true, live: false };
      }
    }
  }

  return new Response(JSON.stringify(body), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=120' },
  });
};
