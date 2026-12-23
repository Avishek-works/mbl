/**
 * ─────────────────────────────────────────────────────────────
 *  CAMPAIGNS — contests & giveaways (homepage section and /offers).
 * ─────────────────────────────────────────────────────────────
 * Visibility is automatic:
 *   • status "completed"                         → never shown as live
 *   • startDate in the future                    → shown under "Coming up"
 *   • between startDate and endDate (or no dates) → shown as LIVE NOW
 *   • endDate in the past                        → hidden from live list
 * Status is re-checked in the visitor's browser, so a campaign that ends
 * overnight disappears without a rebuild. When nothing is live, the homepage section is
 * hidden completely and /offers shows "No Live Contests".
 *
 * Dates: ISO 8601 with the IST offset, e.g. "2027-01-15T23:59:59+05:30".
 * Posters: put files in /public/images/campaigns/ (1080×1350 recommended).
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
}

export const CAMPAIGNS: Campaign[] = [
  /*
   * Example entry (nothing is live at the moment):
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
