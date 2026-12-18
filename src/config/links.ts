/**
 * ─────────────────────────────────────────────────────────────
 *  CENTRAL LINK REGISTRY — edit links here and nowhere else.
 * ─────────────────────────────────────────────────────────────
 * Rule: never invent a destination. A link set to `null` renders as a
 * clearly-marked "link pending" control that shows a polite notice instead
 * of navigating anywhere. Fill in the real URL and it goes live everywhere.
 */

export type LinkValue = string | null;

export const LINKS = {
  /** Confirmed by client brief. */
  youtube: 'https://www.youtube.com/@MarketBreakoutLive',
  /** YouTube redirects /live to the channel's current live stream (or the channel when offline). */
  youtubeLive: 'https://www.youtube.com/@MarketBreakoutLive/live',
  youtubeSubscribe: 'https://www.youtube.com/@MarketBreakoutLive?sub_confirmation=1',
  youtubeVideos: 'https://www.youtube.com/@MarketBreakoutLive/videos',

  /** TODO(client): free Telegram community invite link, e.g. https://t.me/<handle>. */
  telegram: 'https://t.me/addlist/P5KUfoiTKA44MDI9' as LinkValue,
  /** MBL public Telegram channel. */
  telegramChannel: 'https://t.me/marketbreakoutlive' as LinkValue,
  /** Pro Intraday Course (LEMONN clients). */
  proCourse: 'https://mbl-trading-course.vercel.app/' as LinkValue,
  /** TODO(client): VIP Trading Club destination (Telegram group / bot / form). */
  vipClub: 'https://mbl-trading-club.vercel.app/' as LinkValue,
  /** TODO(client): Telegram handle or bot used to claim ELEFIN benefits (may equal `telegram`). */
  telegramClaims: 'https://t.me/MBLGoldBot' as LinkValue,

  /** TODO(client): support email address. */
  email: null as LinkValue,

  /** Other socials — shown only once a real URL is supplied. */
  instagram: null as LinkValue,
  x: null as LinkValue,
  facebook: null as LinkValue,
  linkedin: null as LinkValue,
} as const;

/**
 * WhatsApp. Number in international format WITHOUT "+" or spaces, e.g. "919800000000".
 * TODO(client): supply the WhatsApp Business number.
 */
export const WHATSAPP = {
  number: '917620843618' as string | null,
  defaultMessage: 'Hi MBL team, I have a question.',
};

/**
 * Partner destinations. Use the exact tracked/affiliate URLs supplied by each brand.
 * TODO(client): supply every value below.
 */
export const PARTNER_LINKS: Record<string, { accountOpen: LinkValue; terms: LinkValue; website: LinkValue }> = {
  lemonn: { accountOpen: 'https://lemonn.co.in/affiliate-deeplink?data=um2yb4', terms: null, website: null },
  ind: { accountOpen: 'https://indmoney.onelink.me/RmHC/8hntpyma', terms: null, website: null },
  elefin: { accountOpen: 'https://partners.elefin.com/go/mbl', terms: null, website: null },
  'shark-exchange': { accountOpen: 'https://sharkexchange.in/referral?code=MBL', terms: null, website: null },
};

export function whatsappHref(message?: string): LinkValue {
  if (!WHATSAPP.number) return null;
  const text = encodeURIComponent(message ?? WHATSAPP.defaultMessage);
  return `https://wa.me/${WHATSAPP.number}?text=${text}`;
}

export function mailtoHref(subject?: string): LinkValue {
  if (!LINKS.email) return null;
  return `mailto:${LINKS.email}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`;
}

/** Social channels to display (only those with a real URL). */
export function confirmedSocials() {
  const all = [
    { id: 'youtube', label: 'YouTube', href: LINKS.youtube },
    { id: 'telegram', label: 'Telegram', href: LINKS.telegram },
    { id: 'instagram', label: 'Instagram', href: LINKS.instagram },
    { id: 'x', label: 'X', href: LINKS.x },
    { id: 'facebook', label: 'Facebook', href: LINKS.facebook },
    { id: 'linkedin', label: 'LinkedIn', href: LINKS.linkedin },
  ];
  return all.filter((s) => !!s.href) as { id: string; label: string; href: string }[];
}
