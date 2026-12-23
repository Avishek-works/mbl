/**
 * Shared disclosure wording — one place, used by the footer, brand pages and /disclosures.
 * DISCLAIMER is the client's exact wording and must not be reworded: it is always visible in the
 * footer and repeated inside the Risk Disclosure dropdown. The other texts are drafts for the client's
 * compliance/legal review, not legal advice. Never add SEBI/RBI registration numbers or approvals
 * here unless the client supplies them.
 */
export const DISCLAIMER =
  'Market Breakout Live (MBL) is not registered with SEBI. All content, including live trading sessions, market analysis and trade discussions, is strictly for educational purposes only and does not constitute financial or investment advice. Trading and investing involve market risks. Please consult your financial advisor before making any financial decision.';

export const RISK_SHORT =
  'Trading and investments involve market risks. Returns are not guaranteed. Please review the applicable terms and risks before participating.';

// Accurate only if MBL really is paid per sign-up by each brand — client to confirm each arrangement.
export const AFFILIATE_SHORT =
  'Some links on this website may be affiliate links. We may receive compensation if you register through them, at no additional cost to you.';

export const RISK_SECTIONS: { title: string; text: string }[] = [
  {
    title: 'Securities & derivatives',
    text: 'Investments in the securities market are subject to market risks. Read all the related documents carefully before investing. Trading in equity derivatives carries a high risk of loss and is not suitable for everyone.',
  },
  {
    title: 'Gold & leveraged products',
    text: 'Trading gold, commodities and leveraged products can result in losses larger than expected. Never trade with money you cannot afford to lose.',
  },
  {
    title: 'Crypto',
    text: 'Crypto products and NFTs are unregulated and can be highly risky. There may be no regulatory recourse for any loss from such transactions. Gains on virtual digital assets may be taxable in India.',
  },
  {
    title: 'International platforms',
    text: 'Some platforms are international and may not be regulated by Indian authorities, so Indian investor-protection mechanisms may not apply. Make sure any transfer abroad follows applicable law, including FEMA and the RBI’s Liberalised Remittance Scheme.',
  },
  {
    title: 'Not advice · no guarantees',
    text: 'MBL content is for education and information only. It is not investment advice or a recommendation to buy or sell anything. MBL is not a broker, exchange or registered adviser unless stated otherwise. Offers and benefits depend on each platform’s terms and are not guaranteed. Past performance does not indicate future results.',
  },
];
