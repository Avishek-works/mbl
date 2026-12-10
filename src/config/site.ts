/** Global brand + site settings. */

export const SITE = {
  name: 'Market Breakout Live',
  shortName: 'MBL',
  /** Default meta description (≈150 chars). */
  description:
    'Market Breakout Live (MBL) — live Indian stock market sessions, market analysis, partner benefits and a free trading community led by Ankit Jain and Srujan.',
  locale: 'en_IN',
  lang: 'en-IN',
  themeColor: '#101112',
  /** Default social sharing image (1200×630) in /public. */
  ogImage: '/og/default.png',
  /**
   * Draft markers: highlights placeholder content (e.g. "[[TBC]]" text, image slots)
   * so the client can see exactly what still needs confirming.
   * Set to false once all content is final.
   */
  showDraftMarkers: true,
  founders: ['Ankit Jain', 'Srujan'],
  year: new Date().getFullYear(),
};

export type NavItem = {
  label: string;
  href: string;
  children?: { label: string; href: string; note?: string }[];
};

export const NAV: NavItem[] = [
  { label: 'Home', href: '/' },
  { label: 'Offers & Giveaways', href: '/#offers' },
  {
    label: 'Indian Markets',
    href: '/#indian-markets',
    children: [
      { label: 'LEMONN', href: '/partners/lemonn', note: 'Account opening · Offers · VIP club' },
      { label: 'IND', href: '/partners/ind', note: 'Account opening · Benefits claim' },
    ],
  },
  {
    label: 'Gold & Crypto',
    href: '/#gold-crypto',
    children: [
      { label: 'ELEFIN', href: '/partners/elefin', note: 'Gold & BTC benefits' },
      { label: 'SHARK EXCHANGE', href: '/partners/shark-exchange', note: 'First-trade benefits' },
    ],
  },
  { label: 'Our Journey', href: '/our-journey' },
  { label: 'Contact', href: '/contact' },
];

export const LEGAL_NAV = [
  { label: 'Privacy Policy', href: '/privacy-policy' },
  { label: 'Terms & Conditions', href: '/terms-and-conditions' },
  { label: 'Disclosures', href: '/disclosures' },
];
