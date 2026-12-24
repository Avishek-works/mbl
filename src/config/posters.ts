/**
 * Brand campaign posters (client artwork). Files: poster-originals/ → `npm run posters` → public/posters.
 * The artwork is always shown whole, at its own aspect ratio. `alt` transcribes what the poster says;
 * keep it in step with the artwork and never add claims that are not on it.
 */
import type { PartnerSlug } from './partners';

export interface PosterDef {
  src: string;
  srcset: string;
  width: number;
  height: number;
  alt: string;
  /** A button painted into the artwork, in % of the poster: makes that area open the account link. */
  hotspot?: { left: number; top: number; width: number; height: number };
}

const files = (name: string) => ({
  src: `/posters/${name}-1254.webp`,
  srcset: [480, 800, 1254].map((w) => `/posters/${name}-${w}.webp ${w}w`).join(', '),
  width: 1254,
  height: 1254,
});

export const POSTERS = {
  /**
   * TODO(client): Upstox poster. When it arrives: save it as poster-originals/upstox.png, run `npm run posters`,
   * then replace null with { ...files('upstox'), alt: '<what the poster says>' }. The section then appears by itself.
   */
  upstox: null as PosterDef | null,
  lemonn: {
    ...files('lemonn'),
    alt: 'Lemonn poster. Total value ₹1,26,999, free: Pro Intraday Trading Course ₹21,999, MRR Indicator ₹80,000, VIP Trading Club ₹25,000. Step 1: open a Lemonn account via our link. Step 2: complete KYC and place your first F&O trade.',
  },
  ind: {
    ...files('ind'),
    alt: 'INDmoney poster. Total value ₹1,26,999, free: Pro Intraday Trading Course ₹21,999, MRR Indicator ₹80,000, VIP Trading Club ₹25,000. Step 1: open an INDmoney account via our link. Step 2: complete KYC and place your first F&O trade.',
  },
  elefin: {
    ...files('elefin'),
    alt: 'Elefin poster. MBL Gold & BTC VIP Club, ₹25,000 per year, now ₹0, free. Zero trading fees. Partner code MBL. Step 1: open an Elefin account using our link. Step 2: deposit at least $50. Step 3: send your registered email to @MBLGoldBot on Telegram.',
    hotspot: { left: 4.5, top: 84.1, width: 90.9, height: 12.5 },
  },
  'shark-exchange': {
    ...files('shark-exchange'),
    alt: 'Shark Exchange poster. Exclusive offer: unlock Crypto Trading VIP Club. Step 1: sign up using our link. Step 2: complete your first trade. Referral code MBL. Shark Exchange is an FIU-registered platform.',
  },
} satisfies Record<PartnerSlug, PosterDef | null>;

export const posterFor = (src?: string | null): PosterDef | undefined => Object.values<PosterDef | null>(POSTERS).find((p) => !!p && p.src === src) ?? undefined;
