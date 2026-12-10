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

export type PartnerSlug = 'lemonn' | 'ind' | 'elefin' | 'shark-exchange';
export type CategoryId = 'indian-markets' | 'gold-crypto';

export type StepAction =
  | { kind: 'account'; label: string }
  | { kind: 'scroll'; label: string; target: string }
  | { kind: 'link'; label: string; link: 'vipClub' | 'telegram' | 'telegramClaims' };

export interface PartnerStep {
  title: string;
  body: string;
  note?: string;
  action: StepAction;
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
    included: string[];
  };
  stepsHeading: string;
  steps: [PartnerStep, PartnerStep, PartnerStep];
  offer: {
    heading: string;
    intro: string;
    poster: { src: string | null; alt: string; ratio: '4/5' | '1/1' | '16/9' };
    details: { label: string; value: string }[];
  };
  benefits?: { heading: string; intro: string; items: { title: string; body: string }[] };
  conditions?: { heading: string; highlight: { value: string; label: string }; items: string[] };
  claim:
    | { kind: 'form'; formId: 'ind-claim' | 'shark-claim'; heading: string; intro: string; nextSteps: string[] }
    | { kind: 'telegram'; heading: string; intro: string; steps: string[] }
    | { kind: 'none' };
  help: { heading: string; intro: string };
  faqs: Faq[];
  disclosures: string[];
  mobileCta: string;
}

/** ELEFIN campaign condition — change here and it updates everywhere. */
export const ELEFIN_MIN_DEPOSIT = 'US$50';

const INDIA_RISK =
  'Investments in the securities market are subject to market risks. Read all the related documents carefully before investing.';
const CRYPTO_RISK =
  'Crypto products and NFTs are unregulated and can be highly risky. There may be no regulatory recourse for any loss from such transactions.';
const NOT_ADVICE =
  'MBL content is for education and information only and is not investment advice or a recommendation to buy or sell any product. [[Client to confirm MBL’s regulatory registration status, if any.]]';
const OFFER_TERMS =
  'Offers and benefits are subject to the partner’s terms, eligibility checks and availability, are not guaranteed, and may be changed or withdrawn without notice.';
const OVERSEAS =
  'Residents of India should make sure any transfer to an overseas platform complies with applicable law, including FEMA and the RBI’s Liberalised Remittance Scheme, and may refer to the RBI’s Alert List of unauthorised forex trading platforms.';

const NEVER_SHARE = 'MBL will never ask for your passwords, OTPs, PINs, private keys or recovery phrases.';

export const PARTNERS: Partner[] = [
  /* ───────────────────────────── LEMONN ───────────────────────────── */
  {
    slug: 'lemonn',
    name: 'LEMONN',
    category: 'indian-markets',
    motif: 'arcs',
    seo: {
      title: 'LEMONN × MBL — Open your account & unlock partner offers',
      description:
        'Open your LEMONN account through Market Breakout Live, unlock current MBL partner offers and join the MBL VIP Trading Club. Terms apply.',
    },
    directory: {
      summary: 'Open an account, unlock current MBL offers and join the VIP Trading Club.',
      journey: ['Open account', 'Unlock offers', 'VIP club'],
    },
    hero: {
      eyebrow: 'Indian Markets Partner',
      headline: 'Make your next market move *count.*',
      sub: 'Open your LEMONN account through MBL to access current partner offers and an invitation to the MBL VIP Trading Club.',
      ctaLabel: 'Open LEMONN account',
      included: ['Account opening on LEMONN’s official page', 'Current MBL partner offers', 'MBL VIP Trading Club access'],
    },
    stepsHeading: 'Three steps. *No guesswork.*',
    steps: [
      {
        title: 'Open your account',
        body: 'Start on LEMONN’s official account-opening page. Registration and KYC are completed directly with LEMONN.',
        note: NEVER_SHARE,
        action: { kind: 'account', label: 'Open account' },
      },
      {
        title: 'Unlock exclusive offers',
        body: 'Once your account is active, the current MBL partner offer applies as described in the campaign details below — including eligibility and validity.',
        action: { kind: 'scroll', label: 'View current offer', target: 'offer' },
      },
      {
        title: 'Join the VIP Trading Club',
        body: 'Step inside the MBL VIP Trading Club for live discussion, session updates and the community around the desk.',
        note: '[[Client to confirm VIP club eligibility rules.]]',
        action: { kind: 'link', label: 'Join the VIP club', link: 'vipClub' },
      },
    ],
    offer: {
      heading: 'The current *LEMONN × MBL* campaign',
      intro: 'Campaign artwork and offer details as supplied by LEMONN and MBL. Read the terms before you sign up.',
      poster: { src: null, alt: 'LEMONN × MBL campaign poster', ratio: '4/5' },
      details: [
        { label: 'Offer', value: '[[Offer details — to be confirmed by LEMONN / MBL]]' },
        { label: 'Who can claim', value: '[[Eligibility — e.g. new accounts opened via MBL link]]' },
        { label: 'Validity', value: '[[Campaign start and end dates]]' },
        { label: 'How it’s applied', value: '[[Automatic / on request — to be confirmed]]' },
      ],
    },
    claim: { kind: 'none' },
    help: {
      heading: 'Need a hand *getting started?*',
      intro: 'Our team can help with account opening, offer queries and getting you into the VIP Trading Club.',
    },
    faqs: [
      {
        q: 'How do I open an account?',
        a: 'Tap “Open LEMONN account”. You’ll be taken to LEMONN’s official account-opening page, where you complete registration and KYC directly with LEMONN. MBL never sees or asks for your login details.',
      },
      {
        q: 'How do I claim my benefits?',
        a: 'Once your account is active, the current offer applies as described in the campaign details on this page. If a claim step is needed, it will be listed there. If anything is unclear, message us on WhatsApp.',
      },
      {
        q: 'How long does verification take?',
        a: 'Account verification (KYC) is handled by LEMONN and follows its own timelines. For MBL offer queries, our team aims to respond within 48 hours.',
      },
      {
        q: 'Where can I access the VIP community?',
        a: 'Use Step 03 on this page to join the MBL VIP Trading Club. [[Client to confirm whether VIP access requires an account opened via MBL.]]',
      },
      {
        q: 'What if I haven’t received my benefits?',
        a: 'Message MBL support on WhatsApp with your name, registered mobile number and the date you opened your account. We’ll check with LEMONN and update you. Never share passwords or OTPs.',
      },
    ],
    disclosures: [
      'MBL partners with LEMONN and may receive compensation when you open an account using links on this page.',
      'LEMONN is solely responsible for its products, services, account opening and KYC. [[LEMONN’s regulatory registration details — to be provided by the partner.]]',
      INDIA_RISK,
      OFFER_TERMS,
      NOT_ADVICE,
    ],
    mobileCta: 'Open LEMONN account',
  },

  /* ───────────────────────────── IND ───────────────────────────── */
  {
    slug: 'ind',
    name: 'IND',
    category: 'indian-markets',
    motif: 'ascent',
    seo: {
      title: 'IND × MBL — Open your account & claim your MBL benefits',
      description:
        'Open your IND account through Market Breakout Live, explore the benefits available to the MBL community and submit your details to request them. Terms apply.',
    },
    directory: {
      summary: 'Open an account, explore your MBL benefits and submit a quick claim form.',
      journey: ['Open account', 'Explore benefits', 'Submit details'],
    },
    hero: {
      eyebrow: 'Indian Markets Partner',
      headline: 'Open. Participate. *Unlock.*',
      sub: 'Open your IND account, explore the benefits available to the MBL community and submit your details — our team reviews every request personally.',
      ctaLabel: 'Open IND account',
      included: ['Account opening on IND’s official page', 'MBL community benefits', 'Personal review of every request'],
    },
    stepsHeading: 'Your next market move *starts here.*',
    steps: [
      {
        title: 'Open your account',
        body: 'Open your account on IND’s official page and complete KYC directly with IND.',
        note: NEVER_SHARE,
        action: { kind: 'account', label: 'Open account' },
      },
      {
        title: 'Explore your MBL benefits',
        body: 'See what’s available to the MBL community and the conditions that apply before you claim.',
        action: { kind: 'scroll', label: 'See benefits', target: 'benefits' },
      },
      {
        title: 'Submit your details',
        body: 'Fill in a short form with your account reference. Our team verifies it and gets back to you within 48 hours.',
        action: { kind: 'scroll', label: 'Go to claim form', target: 'claim' },
      },
    ],
    offer: {
      heading: 'The current *IND × MBL* campaign',
      intro: 'Campaign artwork and details as supplied by IND and MBL.',
      poster: { src: null, alt: 'IND × MBL campaign poster', ratio: '16/9' },
      details: [
        { label: 'Offer', value: '[[Offer details — to be confirmed by IND / MBL]]' },
        { label: 'Who can claim', value: '[[Eligibility rules]]' },
        { label: 'Validity', value: '[[Campaign dates]]' },
      ],
    },
    benefits: {
      heading: 'Benefits for the *MBL community.*',
      intro: 'Available benefits depend on the current campaign and IND’s terms. Each request is verified before benefits are issued.',
      items: [
        { title: '[[Benefit one]]', body: '[[Short description and conditions — to be confirmed by IND / MBL.]]' },
        { title: '[[Benefit two]]', body: '[[Short description and conditions — to be confirmed by IND / MBL.]]' },
        { title: 'MBL community access', body: 'Stay close to the live desk through the free MBL Telegram community. [[Confirm any IND-specific community perks.]]' },
      ],
    },
    claim: {
      kind: 'form',
      formId: 'ind-claim',
      heading: 'Claim your *IND benefits.*',
      intro: 'Share the details we need to match your IND account. It takes under a minute.',
      nextSteps: [
        'We match your details with IND’s records.',
        'Our team reviews your request within 48 hours.',
        'Eligible benefits are issued as per the campaign terms.',
      ],
    },
    help: {
      heading: 'Need a little *assistance?*',
      intro: 'Our team can help you with account opening, benefit eligibility and accessing your MBL community.',
    },
    faqs: [
      {
        q: 'How do I open an account?',
        a: 'Tap “Open IND account” to go to IND’s official account-opening page. Registration and KYC are completed directly with IND.',
      },
      {
        q: 'How do I claim my benefits?',
        a: 'After your account is active, submit the claim form on this page with your registered mobile number and account reference. We verify every request before benefits are issued.',
      },
      {
        q: 'How long does verification take?',
        a: 'Our team reviews requests and gets back to you within 48 hours. IND’s own KYC timelines are separate and handled by IND.',
      },
      {
        q: 'Where can I access the VIP community?',
        a: 'Join the free MBL Telegram community from any “Join Telegram” button. [[Client to confirm whether IND customers receive VIP club access.]]',
      },
      {
        q: 'What if I haven’t received my benefits?',
        a: 'If 48 hours have passed since you submitted the form, message us on WhatsApp with your name and registered mobile number. Never share passwords or OTPs.',
      },
    ],
    disclosures: [
      'MBL partners with IND and may receive compensation when you open an account using links on this page.',
      'IND is solely responsible for its products, services, account opening and KYC. [[IND’s regulatory registration details — to be provided by the partner.]]',
      INDIA_RISK,
      OFFER_TERMS,
      'Details submitted through this page are used only to verify and process your benefit request. See our Privacy Policy.',
      NOT_ADVICE,
    ],
    mobileCta: 'Open IND account',
  },

  /* ───────────────────────────── ELEFIN ───────────────────────────── */
  {
    slug: 'elefin',
    name: 'ELEFIN',
    category: 'gold-crypto',
    motif: 'facets',
    seo: {
      title: 'ELEFIN × MBL — Gold & crypto partner benefits',
      description:
        'Open your ELEFIN account through Market Breakout Live, complete the eligible deposit and claim MBL partner benefits via Telegram. Eligibility and risk disclosures apply.',
    },
    directory: {
      summary: `Open an account, complete the eligible deposit (min. ${ELEFIN_MIN_DEPOSIT}) and claim via Telegram.`,
      journey: ['Open account', 'Eligible deposit', 'Claim on Telegram'],
    },
    hero: {
      eyebrow: 'Gold & Crypto Partner',
      headline: 'Explore a world *beyond the markets.*',
      sub: 'Access gold and crypto through ELEFIN, an international platform — and claim MBL partner benefits once you meet the campaign conditions.',
      ctaLabel: 'Open ELEFIN account',
      included: ['Gold-related benefits', 'BTC-related benefits', 'MBL VIP Club access'],
    },
    stepsHeading: 'Your next move in *gold & crypto.*',
    steps: [
      {
        title: 'Open your account',
        body: 'Register on ELEFIN’s official page and complete its verification process.',
        note: NEVER_SHARE,
        action: { kind: 'account', label: 'Open account' },
      },
      {
        title: 'Complete the eligible deposit',
        body: `The current campaign requires a minimum deposit of ${ELEFIN_MIN_DEPOSIT}. Depositing alone may not qualify you — please read the full campaign conditions first.`,
        action: { kind: 'scroll', label: 'Read the conditions', target: 'conditions' },
      },
      {
        title: 'Claim your MBL benefits',
        body: 'Message MBL on Telegram with your ELEFIN account details. Once verified, eligible gold, BTC and VIP club benefits are issued under the campaign terms.',
        action: { kind: 'link', label: 'Claim via Telegram', link: 'telegramClaims' },
      },
    ],
    offer: {
      heading: 'The current *ELEFIN × MBL* campaign',
      intro: 'Campaign artwork as supplied by ELEFIN and MBL. Conditions below take precedence over any summary.',
      poster: { src: null, alt: 'ELEFIN × MBL campaign poster', ratio: '4/5' },
      details: [
        { label: 'Benefits', value: 'Gold-related benefits · BTC-related benefits · MBL VIP Club access [[exact benefit values to be confirmed]]' },
        { label: 'Minimum deposit', value: `${ELEFIN_MIN_DEPOSIT} [[subject to campaign terms]]` },
        { label: 'Validity', value: '[[Campaign start and end dates]]' },
      ],
    },
    benefits: {
      heading: 'What eligible members *can claim.*',
      intro: 'Benefits are issued after verification and only where the campaign conditions are met.',
      items: [
        { title: 'Gold-related benefits', body: '[[Benefit details and value — to be confirmed by ELEFIN / MBL.]]' },
        { title: 'BTC-related benefits', body: '[[Benefit details and value — to be confirmed by ELEFIN / MBL.]]' },
        { title: 'MBL VIP Club access', body: 'An invitation to the MBL VIP Club for eligible members. [[Confirm access duration and conditions.]]' },
      ],
    },
    conditions: {
      heading: 'Campaign *conditions.*',
      highlight: { value: ELEFIN_MIN_DEPOSIT, label: 'Minimum eligible deposit' },
      items: [
        'Deposit must be made into an ELEFIN account opened through MBL’s link. [[Confirm]]',
        '[[Whether the deposit must be maintained, and for how long.]]',
        '[[Eligible countries / regions.]]',
        '[[Campaign start and end dates.]]',
        'Benefits are subject to verification by ELEFIN and MBL and are not guaranteed.',
      ],
    },
    claim: {
      kind: 'telegram',
      heading: 'How claiming *works.*',
      intro: 'Claims for ELEFIN are handled personally by the MBL team on Telegram.',
      steps: [
        'Message MBL on Telegram using the button below.',
        'Share your ELEFIN account ID and the email or mobile used to register. [[Confirm required details]]',
        'If asked, share a screenshot of your deposit confirmation — hide any balances or personal data you don’t need to share.',
        'We verify with ELEFIN and confirm your eligible benefits.',
      ],
    },
    help: {
      heading: 'Need a little *assistance?*',
      intro: 'Our team can help you with account opening, benefit eligibility and accessing your MBL community.',
    },
    faqs: [
      {
        q: 'How do I open an account?',
        a: 'Use “Open ELEFIN account” to go to ELEFIN’s official registration page and complete its verification steps there.',
      },
      {
        q: `Is a ${ELEFIN_MIN_DEPOSIT} deposit enough to qualify?`,
        a: `The current campaign communicates a minimum deposit of ${ELEFIN_MIN_DEPOSIT}. Other conditions — such as how long the deposit must be maintained — are set in the campaign terms. Please read the conditions on this page before depositing.`,
      },
      {
        q: 'How do I claim my benefits?',
        a: 'Message MBL on Telegram with your ELEFIN account details. After verification, eligible benefits are issued under the campaign terms.',
      },
      {
        q: 'How long does verification take?',
        a: 'Our team aims to respond within 48 hours. Verification with ELEFIN may occasionally take longer.',
      },
      {
        q: 'Where can I access the VIP community?',
        a: 'Eligible members receive an invitation to the MBL VIP Club after their claim is verified.',
      },
      {
        q: 'What if I haven’t received my benefits?',
        a: 'Message us on WhatsApp or Telegram with your ELEFIN account ID and the date of your deposit. Never share passwords, OTPs or recovery phrases.',
      },
    ],
    disclosures: [
      'MBL partners with ELEFIN and may receive compensation when you register or deposit using links on this page.',
      'ELEFIN is an international platform. [[ELEFIN’s regulatory status and jurisdiction — to be provided by the partner.]] It may not be regulated by Indian authorities, and Indian investor-protection mechanisms may not apply.',
      OVERSEAS,
      CRYPTO_RISK,
      'Trading gold, crypto and leveraged products carries a high risk of loss. Never trade with money you cannot afford to lose.',
      OFFER_TERMS,
      NOT_ADVICE,
    ],
    mobileCta: 'Open ELEFIN account',
  },

  /* ───────────────────────────── SHARK EXCHANGE ───────────────────────────── */
  {
    slug: 'shark-exchange',
    name: 'SHARK EXCHANGE',
    category: 'gold-crypto',
    motif: 'fins',
    seo: {
      title: 'SHARK EXCHANGE × MBL — First-trade partner benefits',
      description:
        'Open your SHARK EXCHANGE account through Market Breakout Live, complete your first qualifying trade and claim your MBL benefits with a short form. Risk disclosures apply.',
    },
    directory: {
      summary: 'Open an account, complete a qualifying first trade and submit a manual claim.',
      journey: ['Open account', 'First trade', 'Claim benefits'],
    },
    hero: {
      eyebrow: 'Gold & Crypto Partner',
      headline: 'Make your *first move.*',
      sub: 'Open your SHARK EXCHANGE account, complete your first qualifying trade and claim your MBL benefits through a simple, manual review.',
      ctaLabel: 'Open SHARK EXCHANGE account',
      included: ['Account opening on the official page', 'First-trade MBL benefits', 'Manual review by the MBL team'],
    },
    stepsHeading: 'Start your *exchange journey.*',
    steps: [
      {
        title: 'Open your account',
        body: 'Register on SHARK EXCHANGE’s official page and complete its verification.',
        note: NEVER_SHARE,
        action: { kind: 'account', label: 'Open account' },
      },
      {
        title: 'Complete your first trade',
        body: 'Benefits are linked to a qualifying first trade, as defined in the campaign terms. [[Minimum trade size and eligible pairs — to be confirmed by the partner.]]',
        action: { kind: 'scroll', label: 'Read the terms', target: 'offer' },
      },
      {
        title: 'Claim your benefits',
        body: 'Submit the manual claim form with your exchange account ID. Our team reviews it and gets back to you within 48 hours.',
        action: { kind: 'scroll', label: 'Go to claim form', target: 'claim' },
      },
    ],
    offer: {
      heading: 'The current *SHARK EXCHANGE × MBL* campaign',
      intro: 'Campaign artwork and conditions as supplied by SHARK EXCHANGE and MBL.',
      poster: { src: null, alt: 'SHARK EXCHANGE × MBL campaign poster', ratio: '4/5' },
      details: [
        { label: 'Benefit', value: '[[First-trade benefit — to be confirmed by SHARK EXCHANGE / MBL]]' },
        { label: 'Qualifying trade', value: '[[Minimum size, eligible pairs, time window]]' },
        { label: 'Validity', value: '[[Campaign start and end dates]]' },
      ],
    },
    claim: {
      kind: 'form',
      formId: 'shark-claim',
      heading: 'Claim your *first-trade benefits.*',
      intro: 'Tell us which account to verify. We only need identifiers — never credentials.',
      nextSteps: [
        'We verify your first trade with SHARK EXCHANGE.',
        'Our team reviews your request within 48 hours.',
        'Eligible benefits are issued as per the campaign terms.',
      ],
    },
    help: {
      heading: 'Need a little *assistance?*',
      intro: 'Our team can help you with account opening, benefit eligibility and accessing your MBL community.',
    },
    faqs: [
      {
        q: 'How do I open an account?',
        a: 'Use “Open SHARK EXCHANGE account” to go to the official registration page and complete verification there.',
      },
      {
        q: 'What counts as a first trade?',
        a: 'A qualifying first trade is defined by SHARK EXCHANGE’s campaign terms. [[Minimum size and eligible pairs — to be confirmed.]]',
      },
      {
        q: 'How do I claim my benefits?',
        a: 'After your first qualifying trade, submit the claim form on this page with your exchange account ID. Add a transaction reference if you have one — it helps us verify faster.',
      },
      {
        q: 'How long does verification take?',
        a: 'Our team reviews requests and gets back to you within 48 hours.',
      },
      {
        q: 'Where can I access the VIP community?',
        a: 'Join the free MBL Telegram community from any “Join Telegram” button. [[Client to confirm whether SHARK EXCHANGE users receive VIP club access.]]',
      },
      {
        q: 'What if I haven’t received my benefits?',
        a: 'If 48 hours have passed since you submitted the form, message us on WhatsApp with your name and exchange account ID. Never share passwords, OTPs, private keys or recovery phrases.',
      },
    ],
    disclosures: [
      'MBL partners with SHARK EXCHANGE and may receive compensation when you register or trade using links on this page.',
      'SHARK EXCHANGE is an international platform. [[Regulatory status, registrations and jurisdiction — to be provided by the partner.]] It may not be regulated by Indian authorities, and Indian investor-protection mechanisms may not apply.',
      CRYPTO_RISK,
      'Gains on virtual digital assets may be subject to tax in India. Consult a qualified tax adviser.',
      OVERSEAS,
      OFFER_TERMS,
      NOT_ADVICE,
    ],
    mobileCta: 'Open SHARK EXCHANGE account',
  },
];

export const CATEGORIES: Record<CategoryId, { id: CategoryId; index: string; name: string; description: string; cta: string; tag: string }> = {
  'indian-markets': {
    id: 'indian-markets',
    index: '01',
    name: 'Indian Markets',
    description: 'Explore our Indian market partners and their exclusive benefits.',
    cta: 'Explore Indian Markets',
    tag: 'NSE · BSE',
  },
  'gold-crypto': {
    id: 'gold-crypto',
    index: '02',
    name: 'Gold & Crypto',
    description: 'Discover international platforms and MBL partner benefits.',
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
