/**
 * Official brand logo files (supplied by the client; see public/brands).
 * Never redraw a logo — replace the file here if a better asset arrives.
 *  mark     = icon only (shown with the brand name beside it)
 *  wordmark = logo already contains the name
 */
import type { PartnerSlug } from './partners';

export interface BrandLogoDef {
  src: string;
  width: number;
  height: number;
  kind: 'mark' | 'wordmark';
  /** Logo is supplied on its own coloured tile (kept as-is, corners rounded). */
  tile?: boolean;
  /** Relative height multiplier inside a logo box (wide wordmarks look better a bit smaller). */
  scale?: number;
  alt: string;
}

export const BRAND_LOGOS: Record<PartnerSlug, BrandLogoDef> = {
  // White-on-purple version from the client's logo sheet (assets.upstox.com, the-story-of-up-3.gif), trimmed to the wordmark.
  upstox: { src: '/brands/upstox.png', width: 420, height: 160, kind: 'wordmark', tile: true, alt: 'Upstox logo' },
  // NOTE: the supplied Lemonn file is cropped (the "L" and last "n" are cut off), so only its
  // fruit mark is used. TODO(client): send the complete Lemonn logo.
  lemonn: { src: '/brands/lemonn-mark.png', width: 341, height: 420, kind: 'mark', alt: 'Lemonn logo' },
  ind: { src: '/brands/ind.svg', width: 159, height: 159, kind: 'mark', alt: 'INDmoney logo' },
  elefin: { src: '/brands/elefin.png', width: 411, height: 123, kind: 'wordmark', scale: 0.62, alt: 'Elefin logo' },
  'shark-exchange': { src: '/brands/shark-exchange.png', width: 720, height: 280, kind: 'wordmark', tile: true, alt: 'Shark Exchange logo' },
};
