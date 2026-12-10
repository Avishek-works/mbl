/**
 * ─────────────────────────────────────────────────────────────
 *  HIGHLIGHTS — previous giveaways, winners, events, community.
 * ─────────────────────────────────────────────────────────────
 * Every entry below is a PLACEHOLDER slot (media: null). They are rendered as
 * clearly-labelled placeholders, never as real winners. Replace with real MBL
 * assets:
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

export const HIGHLIGHTS: Highlight[] = [
  { id: 'h1', type: 'poster', title: '[[Previous giveaway — campaign name]]', date: null, aspect: 'portrait', media: null, expects: 'image' },
  { id: 'h2', type: 'video', title: '[[Giveaway result announced live]]', date: null, aspect: 'landscape', media: null, expects: 'video' },
  { id: 'h3', type: 'winner', title: '[[Winner announcement — with consent]]', date: null, aspect: 'square', media: null, expects: 'image' },
  { id: 'h4', type: 'event', title: '[[Community meet-up / event]]', date: null, aspect: 'landscape', media: null, expects: 'image' },
  { id: 'h5', type: 'bts', title: '[[Behind the scenes on the live desk]]', date: null, aspect: 'portrait', media: null, expects: 'video' },
  { id: 'h6', type: 'community', title: '[[Community moment]]', date: null, aspect: 'square', media: null, expects: 'image' },
  { id: 'h7', type: 'poster', title: '[[Previous giveaway — campaign name]]', date: null, aspect: 'portrait', media: null, expects: 'image' },
  { id: 'h8', type: 'video', title: '[[Event recap video]]', date: null, aspect: 'landscape', media: null, expects: 'video' },
  { id: 'h9', type: 'winner', title: '[[Winner announcement — with consent]]', date: null, aspect: 'portrait', media: null, expects: 'image' },
];

/** Number of items shown before "View all". */
export const HIGHLIGHTS_PREVIEW_COUNT = 6;
