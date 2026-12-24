/**
 * ─────────────────────────────────────────────────────────────
 *  HIGHLIGHTS — previous giveaways, winners, events, community.
 * ─────────────────────────────────────────────────────────────
 * Empty = the "Photos & videos" section on /offers is not shown. Add real MBL assets only:
 *   media: { kind: 'image', src: '/images/highlights/winner-01.jpg', alt: '…' }
 *   media: { kind: 'youtube', id: 'VIDEO_ID' }
 *   media: { kind: 'video', src: '/videos/meetup.mp4', poster: '/images/…jpg' }
 *
 * Winner photos/names: publish only with the winner's written consent.
 */
export type HighlightType = 'poster' | 'winner' | 'video' | 'event' | 'community' | 'bts';

export type HighlightMedia =
  | { kind: 'image'; src: string; alt: string }
  | { kind: 'youtube'; id: string; thumb?: string }
  | { kind: 'video'; src: string; poster?: string };

export interface Highlight {
  id: string;
  type: HighlightType;
  title: string;
  date: string | null;
  aspect: 'portrait' | 'square' | 'landscape';
  media: HighlightMedia | null;
  /** For placeholders, the kind of asset expected (drives the play icon). */
  expects?: 'image' | 'video';
}

export const HIGHLIGHT_LABELS: Record<HighlightType, string> = {
  poster: 'Giveaway poster',
  winner: 'Winner announcement',
  video: 'Video',
  event: 'Event highlight',
  community: 'Community',
  bts: 'Behind the scenes',
};

export const HIGHLIGHTS: Highlight[] = [];

/** Number of items shown before "View all". */
export const HIGHLIGHTS_PREVIEW_COUNT = 6;
