/**
 * YouTube status for the "Watch Live" section and the header pill.
 *
 * Needs YOUTUBE_CHANNEL_ID (starts with "UC…"):
 *   • latest upload  → the channel's official public RSS feed (no API key, no scraping)
 *   • live right now → YouTube Data API v3 search (needs YOUTUBE_API_KEY; ~100 quota units per call,
 *                      so the result is cached for 3 minutes)
 * Without a channel id the endpoint returns { configured: false } and the page shows a plain
 * "Watch on YouTube" card — it never claims a stream is live.
 */
import type { APIRoute } from 'astro';
import { json, limitVisitor, methodNotAllowed } from '../../lib/api';
import { env } from '../../lib/env';

export const prerender = false;

interface Video {
  id: string;
  title: string;
}
interface Body {
  configured: boolean;
  /** true only when the YouTube API confirmed an active broadcast */
  live: boolean;
  liveVideo: Video | null;
  latest: (Video & { published: string | null }) | null;
}

let cache: { at: number; body: Promise<Body> } | null = null;

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

async function latestUpload(channel: string): Promise<Body['latest']> {
  try {
    const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channel)}`, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const xml = await res.text();
    const entry = xml.split('<entry>')[1];
    if (!entry) return null;
    const id = entry.match(/<yt:videoId>([\w-]{6,20})<\/yt:videoId>/)?.[1];
    const title = entry.match(/<title>([\s\S]*?)<\/title>/)?.[1];
    const published = entry.match(/<published>([^<]+)<\/published>/)?.[1] ?? null;
    return id && title ? { id, title: decode(title), published } : null;
  } catch {
    return null;
  }
}

async function liveNow(channel: string, key: string): Promise<Video | null> {
  try {
    const u = new URL('https://www.googleapis.com/youtube/v3/search');
    u.search = new URLSearchParams({ part: 'snippet', channelId: channel, eventType: 'live', type: 'video', maxResults: '1', key }).toString();
    const res = await fetch(u, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { items?: { id?: { videoId?: string }; snippet?: { title?: string } }[] };
    const item = data.items?.[0];
    return item?.id?.videoId ? { id: item.id.videoId, title: item.snippet?.title ?? 'Live now' } : null;
  } catch {
    return null;
  }
}

async function check(channel: string): Promise<Body> {
  const key = env('YOUTUBE_API_KEY');
  const [latest, liveVideo] = await Promise.all([latestUpload(channel), key ? liveNow(channel, key) : Promise.resolve(null)]);
  return { configured: true, live: Boolean(liveVideo), liveVideo, latest };
}

export const GET: APIRoute = async (context) => {
  const limited = await limitVisitor('feed', context);
  if (limited) return limited;
  const channel = env('YOUTUBE_CHANNEL_ID');
  // The promise is cached, so simultaneous requests share one YouTube call.
  if (channel && (!cache || Date.now() - cache.at > 180_000)) cache = { at: Date.now(), body: check(channel) };
  const body: Body = channel && cache ? await cache.body : { configured: false, live: false, liveVideo: null, latest: null };
  return json(200, body, { 'cache-control': 'public, max-age=60, s-maxage=120' });
};

export const HEAD = GET;
export const ALL = methodNotAllowed('GET, HEAD');
