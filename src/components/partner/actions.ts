/** Resolves a partner step action into a concrete CTA (href, tracking, pending label). */
import { LINKS, PARTNER_LINKS, whatsappHref } from '../../config/links';
import type { Partner, StepAction } from '../../config/partners';

export interface ResolvedAction {
  href: string | null;
  label: string;
  external: boolean;
  scrollTo?: string;
  icon: string;
  iconLeft?: string;
  track?: string;
  trackData: Record<string, string>;
  pendingLabel: string;
  variant: 'primary' | 'ink' | 'ghost' | 'ivory';
  sponsored?: boolean;
}

export function resolveAction(p: Partner, a: StepAction, location: string): ResolvedAction {
  const base = { trackData: { partner: p.slug, location } };
  if (a.kind === 'account') {
    return {
      ...base,
      href: PARTNER_LINKS[p.slug]?.accountOpen ?? null,
      label: a.label,
      external: true,
      icon: 'arrow-up-right',
      track: 'partner_account_open',
      pendingLabel: `The ${p.name} account-opening link`,
      variant: 'primary',
      sponsored: true,
    };
  }
  if (a.kind === 'scroll') {
    return { ...base, href: `#${a.target}`, label: a.label, external: false, scrollTo: a.target, icon: 'arrow-down', pendingLabel: '', variant: 'ink' };
  }
  if (a.kind === 'whatsapp') {
    return { ...base, href: whatsappHref(a.message), label: a.label, external: true, icon: 'arrow-up-right', iconLeft: 'whatsapp', track: 'whatsapp_click', pendingLabel: 'WhatsApp support', variant: 'ink' };
  }
  const map = {
    vipClub: { track: 'vip_club_click', pending: 'The MBL VIP Trading Club link', icon: 'key' },
    telegram: { track: 'telegram_join_click', pending: 'The Telegram community link', icon: 'telegram' },
    telegramClaims: { track: 'telegram_join_click', pending: 'The Telegram claims link', icon: 'telegram' },
    proCourse: { track: 'pro_course_click', pending: 'The Pro Intraday Course link', icon: undefined },
  }[a.link];
  return {
    ...base,
    href: LINKS[a.link],
    label: a.label,
    external: true,
    icon: 'arrow-up-right',
    iconLeft: map.icon,
    track: map.track,
    pendingLabel: map.pending,
    variant: 'ink',
  };
}
