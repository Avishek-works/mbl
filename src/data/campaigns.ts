/**
 * ─────────────────────────────────────────────────────────────
 *  CAMPAIGNS — offers & giveaways shown on the homepage.
 * ─────────────────────────────────────────────────────────────
 * Visibility is automatic:
 *   • status "completed"                         → never shown as live
 *   • startDate in the future                    → shown under "Coming up"
 *   • between startDate and endDate (or no dates) → shown as LIVE NOW
 *   • endDate in the past                        → hidden from live list
 * Status is re-checked in the visitor's browser, so a campaign that ends
 * overnight disappears without a rebuild. When nothing is live, the homepage
 * automatically shows the "No live giveaways at the moment" state.
 *
 * Dates: ISO 8601 with the IST offset, e.g. "2027-01-15T23:59:59+05:30".
 * Posters: put files in /public/images/campaigns/ (1080×1350 recommended).
 *
 * `sample: true` marks review content built from the brief — replace or delete
 * before launch. It renders a small "Sample" tag while draft markers are on.
 */
import type { PartnerSlug } from '../config/partners';

export type CampaignStatus = 'upcoming' | 'live' | 'completed';

export interface Campaign {
  id: string;
  title: string;
  partner: PartnerSlug | null;
  description: string;
  status: CampaignStatus;
  startDate: string | null;
  endDate: string | null;
  poster: { src: string | null; alt: string };
  images?: { src: string; alt: string }[];
  video?: { youtubeId?: string; src?: string } | null;
  cta: { label: string; href: string };
  eligibility: string[];
  termsHref?: string | null;
  visible?: boolean;
  sample?: boolean;
}

export const CAMPAIGNS: Campaign[] = [
  {
    id: 'elefin-gold-btc',
    title: 'Gold & BTC benefits with ELEFIN',
    partner: 'elefin',
    description:
      'Open an ELEFIN account through MBL, complete the eligible deposit and claim gold-related, BTC-related and VIP club benefits.',
    status: 'live',
    startDate: null,
    endDate: null,
    poster: { src: null, alt: 'ELEFIN × MBL gold and BTC benefits campaign poster' },
    cta: { label: 'View offer', href: '/partners/elefin' },
    eligibility: ['Minimum deposit US$50 [[subject to campaign terms]]', 'Account opened via MBL link', 'Verification required'],
    termsHref: '/partners/elefin#conditions',
    sample: true,
  },
  {
    id: 'shark-first-trade',
    title: 'First-trade benefits on SHARK EXCHANGE',
    partner: 'shark-exchange',
    description:
      'Open your SHARK EXCHANGE account, complete a qualifying first trade and claim your MBL benefits through a quick manual review.',
    status: 'live',
    startDate: null,
    endDate: null,
    poster: { src: null, alt: 'SHARK EXCHANGE × MBL first-trade campaign poster' },
    cta: { label: 'View offer', href: '/partners/shark-exchange' },
    eligibility: ['Qualifying first trade [[terms TBC]]', 'Manual claim form', 'Reviewed within 48 hours'],
    termsHref: '/partners/shark-exchange#offer',
    sample: true,
  },
  /*
   * Example of an upcoming campaign (hidden until filled in):
   * {
   *   id: 'community-giveaway-jan',
   *   title: 'Community giveaway',
   *   partner: null,
   *   description: '…',
   *   status: 'upcoming',
   *   startDate: '2027-01-10T10:00:00+05:30',
   *   endDate: '2027-01-20T23:59:59+05:30',
   *   poster: { src: '/images/campaigns/community-giveaway.jpg', alt: '…' },
   *   cta: { label: 'Join Telegram for details', href: 'telegram' },
   *   eligibility: ['…'],
   * },
   */
];
