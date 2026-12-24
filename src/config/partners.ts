/**
 * ─────────────────────────────────────────────────────────────
 *  PARTNERS — all partner-page content lives here.
 * ─────────────────────────────────────────────────────────────
 * Formatting helpers available in any string:
 *   *word*          → italic accent (serif headlines)
 *   [[text]]        → visible "to be confirmed" placeholder for client input
 *
 * Partner URLs live in src/config/links.ts (PARTNER_LINKS).
 * Do not add offer amounts, rewards or eligibility rules that the partner
 * has not confirmed in writing.
 */

import { POSTERS } from './posters';

export type PartnerSlug = 'upstox' | 'lemonn' | 'ind' | 'elefin' | 'shark-exchange';
export type CategoryId = 'indian-markets' | 'gold-crypto';

export type StepAction =
  | { kind: 'account'; label: string }
  | { kind: 'scroll'; label: string; target: string }
  | { kind: 'link'; label: string; link: 'vipClub' | 'telegram' | 'telegramClaims' | 'proCourse' }
  /** Opens the MBL WhatsApp chat with this message filled in. */
  | { kind: 'whatsapp'; label: string; message: string };

export interface PartnerStep {
  /** Leave out for a step that shows only its `body` line. */
  title?: string;
  /** Optional one-liner under the title. */
  body?: string;
  note?: string;
  /** Omit for a step that is information only. */
  action?: StepAction;
  /** Optional second button beside the first. */
  secondAction?: StepAction;
}

export interface Faq {
  q: string;
  a: string;
}

export interface Partner {
  slug: PartnerSlug;
  name: string;
  category: CategoryId;
  /** Background motif used on this partner's hero & cards. */
  motif: 'arcs' | 'ascent' | 'facets' | 'fins';
  seo: { title: string; description: string };
  directory: { summary: string; journey: [string, string, string] };
  hero: {
    eyebrow: string;
    headline: string;
    sub: string;
    ctaLabel: string;
  };
  stepsHeading: string;
  steps: PartnerStep[];
  /** Short highlighted note directly under the steps. */
  stepsNote?: string;
  offer: {
    /** Visually hidden when the poster stands alone (no cards). */
    heading: string;
    intro?: string;
    /** null = artwork not supplied yet: the poster section stays off the page. */
    poster: { src: string | null; alt: string } | null;
    /**
     * How the poster is staged on this brand's page (the artwork is always shown whole):
     *   frame: gold corner brackets · showcase: gold side rails · panel: set into a charcoal card
     *   stage: poster on the left, heading and info cards on the right
     */
    layout: 'frame' | 'showcase' | 'stage' | 'panel';
    /** Info cards beside the poster. Leave out to show the poster on its own. */
    cards?: { id: string; title: string; body: string; code?: { label: string; value: string } }[];
    /** Small caveat under the poster / cards. */
    caveat?: string;
  };
  claim:
    | { kind: 'form'; formId: 'ind-claim' | 'shark-claim' | 'upstox-claim'; heading: string; intro?: string; nextSteps: string[] }
    | { kind: 'none' };
  help: { heading: string; intro: string };
  /** Empty = no FAQ section on the page. */
  faqs: Faq[];
  /** Empty = no brand-specific disclosure section (the global disclaimer is in the footer). */
  disclosures: string[];
  mobileCta: string;
}

/** Elefin campaign condition — change here and it updates everywhere. */
export const ELEFIN_MIN_DEPOSIT = '$50';

export const INDIA_RISK =
  'Investments in the securities market are subject to market risks. Read all the related documents carefully before investing.';
export const CRYPTO_RISK =
  'Crypto products and NFTs are unregulated and can be highly risky. There may be no regulatory recourse for any loss from such transactions.';
const NOT_ADVICE =
  'MBL content is for education and information only and is not investment advice or a recommendation to buy or sell any product.';
const BENEFITS_CAVEAT = 'Benefits depend on verification and platform terms; they are not guaranteed.';
const OFFER_TERMS =
  'Offers and benefits are subject to the platform’s terms, eligibility checks and availability, are not guaranteed, and may be changed or withdrawn without notice.';
const OVERSEAS =
  'Residents of India should make sure any transfer to an overseas platform complies with applicable law, including FEMA and the RBI’s Liberalised Remittance Scheme, and may refer to the RBI’s Alert List of unauthorised forex trading platforms.';


export const PARTNERS: Partner[] = [
  /* ───────────────────────────── Upstox ───────────────────────────── */
  {
    slug: 'upstox',
    name: 'Upstox',
    category: 'indian-markets',
    motif: 'ascent',
    seo: {
      title: 'Upstox × MBL — Open your account & claim your MBL benefits',
      description:
        'Open your Upstox account through Market Breakout Live, explore the benefits available to the MBL community and submit your details to request them. Terms apply.',
    },
    directory: {
      summary: 'MBL benefits via quick claim form',
      journey: ['Open account', 'Explore benefits', 'Submit details'],
    },
    hero: {
      eyebrow: 'Indian Markets',
      headline: 'OPEN. TRADE. *UNLOCK.*',
      sub: 'Open your Upstox account, check your MBL benefits and claim them.',
      ctaLabel: 'Open Upstox account',
    },
    stepsHeading: 'Your next market move *starts here.*',
    steps: [
      {
        title: 'Open account',
        body: 'Sign up and complete KYC on Upstox using the link below.',
        action: { kind: 'account', label: 'Open account' },
      },
      {
        title: 'Claim your benefits',
        body: 'Complete your first F&O trade on Upstox.',
      },
      {
        title: 'Claim Benefits',
        body: 'Fill this short form. We reply within 48 hours.',
        action: { kind: 'scroll', label: 'Fill Form', target: 'claim' },
      },
    ],
    stepsNote: 'You will get MRR indicator access directly on Upstox. Search MRR in the indicator tab on Upstox’s chart.',
    offer: {
      heading: 'The current *Upstox × MBL* campaign',
      poster: POSTERS.upstox,
      layout: 'showcase',
      caveat: BENEFITS_CAVEAT,
    },
    claim: {
      kind: 'form',
      formId: 'upstox-claim',
      heading: 'Claim your *Upstox benefits.*',
      intro: 'Takes under a minute. We only need details to match your Upstox account.',
      nextSteps: [
        'Your details get verified with Upstox.',
        'Our team reviews your request within 48 hours.',
        'Eligible benefits are issued as per the campaign terms.',
      ],
    },
    help: {
      heading: 'Need a little *assistance?*',
      intro: 'We help with account opening, benefits and community access.',
    },
    faqs: [
      {
        q: 'How do I open an account?',
        a: 'Tap “Open Upstox account” to go to Upstox’s official account-opening page. Registration and KYC are completed directly with Upstox.',
      },
      {
        q: 'How do I claim my benefits?',
        a: 'After your account is active, submit the claim form on this page with your registered mobile number and account reference. We verify every request before benefits are issued.',
      },
      {
        q: 'How long does verification take?',
        a: 'Our team reviews requests and gets back to you within 48 hours. Upstox’s own KYC timelines are separate and handled by Upstox.',
      },
      {
        q: 'Where can I access the VIP community?',
        a: 'Join the free MBL Telegram community from any “Join Telegram” button.',
      },
      {
        q: 'What if I haven’t received my benefits?',
        a: 'If 48 hours have passed since you submitted the form, message us on WhatsApp with your name and registered mobile number. Never share passwords or OTPs.',
      },
    ],
    disclosures: [
      'MBL has an affiliate arrangement with Upstox and may receive compensation when you open an account using links on this page.',
      'Upstox is solely responsible for its products, services, account opening and KYC.',
      INDIA_RISK,
      OFFER_TERMS,
      'Details submitted through this page are used only to verify and process your benefit request. See our Privacy Policy.',
      NOT_ADVICE,
    ],
    mobileCta: 'Open Upstox account',
  },

  /* ───────────────────────────── Lemonn ───────────────────────────── */
  {
    slug: 'lemonn',
    name: 'Lemonn',
    category: 'indian-markets',
    motif: 'arcs',
    seo: {
      title: 'Lemonn × MBL — Open your account & unlock exclusive offers',
      description:
        'Open your Lemonn account through Market Breakout Live, unlock current MBL exclusive offers and join the MBL VIP Trading Club. Terms apply.',
    },
    directory: {
      summary: 'Exclusive offers + VIP Trading Club',
      journey: ['Open account', 'Unlock offers', 'VIP club'],
    },
    hero: {
      eyebrow: 'Indian Markets',
      headline: 'Make your next market move *count.*',
      sub: 'Open your Lemonn account through MBL to unlock exclusive benefits.',
      ctaLabel: 'Open Lemonn account',
    },
    stepsHeading: 'Three steps. *No guesswork.*',
    steps: [
      {
        title: 'Open Account',
        body: 'Sign up and complete KYC on Lemonn using the link below.',
        action: { kind: 'account', label: 'Open account' },
      },
      {
        body: 'Complete your first F&O trade on Lemonn.',
      },
      {
        title: 'Claim Benefits',
        body: 'Get Pro Intraday Trading Course.',
        action: { kind: 'link', label: 'Pro Intraday Course', link: 'proCourse' },
        secondAction: { kind: 'link', label: 'Join VIP Club', link: 'vipClub' },
      },
    ],
    stepsNote: 'You will get MRR indicator access directly on Lemonn. Search MRR in the indicator tab on Lemonn’s chart.',
    offer: {
      heading: 'The current *Lemonn × MBL* campaign',
      poster: POSTERS.lemonn,
      layout: 'frame',
    },
    claim: { kind: 'none' },
    help: {
      heading: 'Need a hand *getting started?*',
      intro: 'We help with account opening, offers and VIP club access.',
    },
    faqs: [
      {
        q: 'How do I open an account?',
        a: 'Tap “Open Lemonn account”. You’ll be taken to Lemonn’s official account-opening page, where you complete registration and KYC directly with Lemonn. MBL never sees or asks for your login details.',
      },
      {
        q: 'How do I claim my benefits?',
        a: 'Once your account is active, the current offer applies as described in the campaign details on this page. If a claim step is needed, it will be listed there. If anything is unclear, message us on WhatsApp.',
      },
      {
        q: 'How long does verification take?',
        a: 'Account verification (KYC) is handled by Lemonn and follows its own timelines. For MBL offer queries, our team aims to respond within 48 hours.',
      },
      {
        q: 'Where can I access the VIP community?',
        a: 'Use Step 03 on this page to join the MBL VIP Trading Club.',
      },
      {
        q: 'What if I haven’t received my benefits?',
        a: 'Message MBL support on WhatsApp with your name, registered mobile number and the date you opened your account. We’ll check with Lemonn and update you. Never share passwords or OTPs.',
      },
    ],
    disclosures: [],
    mobileCta: 'Open Lemonn account',
  },

  /* ───────────────────────────── INDmoney ───────────────────────────── */
  {
    slug: 'ind',
    name: 'INDmoney',
    category: 'indian-markets',
    motif: 'ascent',
    seo: {
      title: 'INDmoney × MBL — Open your account & claim your MBL benefits',
      description:
        'Open your INDmoney account through Market Breakout Live, explore the benefits available to the MBL community and submit your details to request them. Terms apply.',
    },
    directory: {
      summary: 'MBL benefits via quick claim form',
      journey: ['Open account', 'Explore benefits', 'Submit details'],
    },
    hero: {
      eyebrow: 'Indian Markets',
      headline: 'OPEN. TRADE. *UNLOCK.*',
      sub: 'Open your INDmoney account, check your MBL benefits and claim them.',
      ctaLabel: 'Open INDmoney account',
    },
    stepsHeading: 'Your next market move *starts here.*',
    steps: [
      {
        title: 'Open account',
        body: 'Sign up and complete KYC on INDmoney using the link below.',
        action: { kind: 'account', label: 'Open account' },
      },
      {
        title: 'Claim your benefits',
        body: 'Complete your first F&O trade on INDmoney.',
      },
      {
        title: 'Claim Benefits',
        body: 'Fill this short form. We reply within 48 hours.',
        action: { kind: 'scroll', label: 'Fill Form', target: 'claim' },
        secondAction: { kind: 'whatsapp', label: 'Claim via WhatsApp', message: 'Hi MBL team, I want to claim my INDmoney benefits.' },
      },
    ],
    stepsNote: 'You will get MRR indicator access directly on INDmoney. Search MRR in the indicator tab on INDmoney’s chart.',
    offer: {
      heading: 'The current *INDmoney × MBL* campaign',
      poster: POSTERS.ind,
      layout: 'showcase',
      caveat: BENEFITS_CAVEAT,
    },
    claim: {
      kind: 'form',
      formId: 'ind-claim',
      heading: 'Claim your *INDmoney benefits.*',
      intro: 'Takes under a minute. We only need details to match your INDmoney account.',
      nextSteps: [
        'Your details get verified with INDmoney.',
        'Our team reviews your request within 48 hours.',
        'Eligible benefits are issued as per the campaign terms.',
      ],
    },
    help: {
      heading: 'Need a little *assistance?*',
      intro: 'We help with account opening, benefits and community access.',
    },
    faqs: [
      {
        q: 'How do I open an account?',
        a: 'Tap “Open INDmoney account” to go to INDmoney’s official account-opening page. Registration and KYC are completed directly with INDmoney.',
      },
      {
        q: 'How do I claim my benefits?',
        a: 'After your account is active, submit the claim form on this page with your registered mobile number and account reference. We verify every request before benefits are issued.',
      },
      {
        q: 'How long does verification take?',
        a: 'Our team reviews requests and gets back to you within 48 hours. INDmoney’s own KYC timelines are separate and handled by INDmoney.',
      },
      {
        q: 'Where can I access the VIP community?',
        a: 'Join the free MBL Telegram community from any “Join Telegram” button.',
      },
      {
        q: 'What if I haven’t received my benefits?',
        a: 'If 48 hours have passed since you submitted the form, message us on WhatsApp with your name and registered mobile number. Never share passwords or OTPs.',
      },
    ],
    disclosures: [
      'MBL has an affiliate arrangement with INDmoney and may receive compensation when you open an account using links on this page.',
      'INDmoney is solely responsible for its products, services, account opening and KYC.',
      INDIA_RISK,
      OFFER_TERMS,
      'Details submitted through this page are used only to verify and process your benefit request. See our Privacy Policy.',
      NOT_ADVICE,
    ],
    mobileCta: 'Open INDmoney account',
  },

  /* ───────────────────────────── Elefin ───────────────────────────── */
  {
    slug: 'elefin',
    name: 'Elefin',
    category: 'gold-crypto',
    motif: 'facets',
    seo: {
      title: 'Elefin × MBL — Gold & crypto MBL benefits',
      description:
        'Open your Elefin account through Market Breakout Live, complete the eligible deposit and claim MBL benefits via Telegram. Eligibility and risk disclosures apply.',
    },
    directory: {
      summary: 'Gold & BTC benefits + VIP club',
      journey: ['Open account', 'Eligible deposit', 'Claim on Telegram'],
    },
    hero: {
      eyebrow: 'Gold & Crypto',
      headline: 'Explore a world *beyond the markets.*',
      sub: 'Open an Elefin account for gold and crypto, make the eligible deposit and claim your MBL benefits.',
      ctaLabel: 'Open Elefin account',
    },
    stepsHeading: 'Your next move in *gold & crypto.*',
    steps: [
      {
        title: 'Open account',
        body: 'Register and verify on Elefin.',
        action: { kind: 'account', label: 'Open account' },
      },
      {
        title: 'Make Your Deposit',
        body: `Make a minimum deposit of ${ELEFIN_MIN_DEPOSIT}.`,
        action: { kind: 'scroll', label: 'Read the conditions', target: 'conditions' },
      },
      {
        title: 'Claim Gold & BTC VIP Club',
        body: 'Message @MBLGoldBot on Telegram using the link below to claim your Gold & BTC VIP Club access.',
        action: { kind: 'link', label: '@MBLGoldBot', link: 'telegramClaims' },
      },
    ],
    offer: {
      heading: 'The current *Elefin × MBL* campaign',
      intro: 'The conditions below apply to every claim.',
      poster: POSTERS.elefin,
      layout: 'stage',
      cards: [
        {
          id: 'partner-change',
          title: 'Elefin Partner Change Process',
          body: 'Raise a request from the profile area → Suggest a Feature → Request Partner Change.',
          code: { label: 'Partner Code', value: 'mbl' },
        },
        {
          id: 'conditions',
          title: 'Campaign Conditions',
          body: 'Deposit must be made into an Elefin account opened through MBL’s link.',
        },
      ],
      caveat: BENEFITS_CAVEAT,
    },
    claim: { kind: 'none' },
    help: {
      heading: 'Need a little *assistance?*',
      intro: 'We help with account opening, benefits and community access.',
    },
    faqs: [],
    disclosures: [
      'MBL has an affiliate arrangement with Elefin and may receive compensation when you register or deposit using links on this page.',
      'Elefin is an international platform. It may not be regulated by Indian authorities, and Indian investor-protection mechanisms may not apply.',
      OVERSEAS,
      CRYPTO_RISK,
      'Trading gold, crypto and leveraged products carries a high risk of loss. Never trade with money you cannot afford to lose.',
      OFFER_TERMS,
      NOT_ADVICE,
    ],
    mobileCta: 'Open Elefin account',
  },

  /* ───────────────────────────── Shark Exchange ───────────────────────────── */
  {
    slug: 'shark-exchange',
    name: 'Shark Exchange',
    category: 'gold-crypto',
    motif: 'fins',
    seo: {
      title: 'Shark Exchange × MBL — First-trade MBL benefits',
      description:
        'Open your Shark Exchange account through Market Breakout Live, complete your first qualifying trade and claim your MBL benefits with a short form. Risk disclosures apply.',
    },
    directory: {
      summary: 'First-trade benefits',
      journey: ['Open account', 'First trade', 'Claim benefits'],
    },
    hero: {
      eyebrow: 'Gold & Crypto',
      headline: 'Make your *first move.*',
      sub: 'Open your Shark Exchange account, complete your first trade and claim your MBL benefits.',
      ctaLabel: 'Open Shark Exchange account',
    },
    stepsHeading: 'Start your *exchange journey.*',
    steps: [
      {
        title: 'Open account',
        body: 'Register and verify on Shark Exchange.',
        action: { kind: 'account', label: 'Open account' },
      },
      {
        title: 'Claim your benefits',
        body: 'Submit the claim form. We reply within 48 hours.',
        action: { kind: 'scroll', label: 'Go to claim form', target: 'claim' },
      },
    ],
    offer: {
      heading: 'The current *Shark Exchange × MBL* campaign',
      poster: POSTERS['shark-exchange'],
      layout: 'panel',
    },
    claim: {
      kind: 'form',
      formId: 'shark-claim',
      heading: 'Claim your *first-trade benefits.*',
      nextSteps: [
        'Your details get verified with Shark Exchange.',
        'Our team reviews your request within 48 hours.',
        'Eligible benefits are issued as per the campaign terms.',
      ],
    },
    help: {
      heading: 'Need a little *assistance?*',
      intro: 'We help with account opening, benefits and community access.',
    },
    faqs: [],
    disclosures: [
      'MBL has an affiliate arrangement with Shark Exchange and may receive compensation when you register or trade using links on this page.',
      'Shark Exchange is registered with India’s Financial Intelligence Unit (FIU-IND). This is an anti-money-laundering registration; it is not an endorsement of the platform and does not provide investor protection.',
      CRYPTO_RISK,
      'Gains on virtual digital assets may be subject to tax in India. Consult a qualified tax adviser.',
      OVERSEAS,
      OFFER_TERMS,
      NOT_ADVICE,
    ],
    mobileCta: 'Open Shark Exchange account',
  },
];

export const CATEGORIES: Record<CategoryId, { id: CategoryId; index: string; name: string; description: string; cta: string; tag: string }> = {
  'indian-markets': {
    id: 'indian-markets',
    index: '01',
    name: 'Indian Markets',
    description: 'Explore brands for the Indian stock market and their exclusive offers.',
    cta: 'Explore Indian Markets',
    tag: 'NSE · BSE',
  },
  'gold-crypto': {
    id: 'gold-crypto',
    index: '02',
    name: 'Gold & Crypto',
    description: 'Discover international platforms and MBL benefits.',
    cta: 'Explore Gold & Crypto',
    tag: 'International',
  },
};

export function getPartner(slug: string): Partner | undefined {
  return PARTNERS.find((p) => p.slug === slug);
}

export function partnersIn(category: CategoryId): Partner[] {
  return PARTNERS.filter((p) => p.category === category);
}
