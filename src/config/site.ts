/** Global brand + site settings. */
import { LINKS } from './links';
import type { PartnerSlug } from './partners';

export const SITE = {
  name: 'Market Breakout Live',
  shortName: 'MBL',
  /** Default meta description (≈150 chars). */
  description:
    'Market Breakout Live (MBL) — live Indian stock market sessions, market analysis, MBL benefits and a free trading community led by Ankit Jain and Srujan.',
  locale: 'en_IN',
  lang: 'en-IN',
  themeColor: '#0D0D0D',
  /** Default social sharing image (1200×630) in /public. */
  ogImage: '/og/default.png',
  /**
   * Draft markers: highlights placeholder content (e.g. "[[TBC]]" text, image slots)
   * so the client can see exactly what still needs confirming.
   * Off for the public site; turn on only while reviewing a draft.
   */
  showDraftMarkers: false,
  founders: ['Ankit Jain', 'Srujan'],
  year: new Date().getFullYear(),
};

/** Single source for support hours — used on Contact, Footer and brand FAQs. */
export const SUPPORT_HOURS = 'Monday – Friday: 9:00 AM – 9:00 PM IST';

export type NavItem = {
  label: string;
  href: string;
  /** Mark the item active for these path prefixes (in addition to an exact match). */
  match?: string[];
  /** Brand pages shown in a dropdown / submenu under this item (partner slugs). */
  brands?: PartnerSlug[];
  /** Opens off-site in a new tab. */
  external?: boolean;
};

/** Primary navigation — kept short on purpose. */
export const NAV: NavItem[] = [
  { label: 'Home', href: '/' },
  { label: 'Contest & Giveaways', href: '/offers' },
  { label: 'Indian Markets', href: '/#indian-markets', match: ['/partners/upstox', '/partners/lemonn', '/partners/ind'], brands: ['upstox', 'lemonn', 'ind'] },
  { label: 'Gold & Crypto', href: '/#gold-crypto', match: ['/partners/elefin', '/partners/shark-exchange'], brands: ['elefin', 'shark-exchange'] },
  { label: 'Watch Live', href: LINKS.youtube, external: true },
  { label: 'Contact', href: '/contact' },
];

export const LEGAL_NAV = [
  { label: 'Privacy Policy', href: '/privacy-policy' },
  { label: 'Terms & Conditions', href: '/terms-and-conditions' },
  { label: 'Disclosures', href: '/disclosures' },
];
