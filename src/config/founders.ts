/**
 * Founder content. Text wrapped in [[double brackets]] renders as a visible
 * "to be confirmed" placeholder. Never replace with invented facts —
 * use client-approved copy only.
 *
 * Photos: drop files into /public/images/founders/ and set `photo`.
 * Recommended: 1600×2000 px (4:5), JPG/WebP, neutral or dark backdrop.
 */
export interface Founder {
  id: string;
  name: string;
  initials: string;
  role: string;
  photo: string | null;
  photoAlt: string;
  short: string;
  bio: string[];
  focus: string[];
  quote: string;
}

export const FOUNDERS: Founder[] = [
  {
    id: 'ankit-jain',
    name: 'Ankit Jain',
    initials: 'AJ',
    role: 'Co-founder · Host',
    photo: null,
    photoAlt: 'Ankit Jain, co-founder of Market Breakout Live',
    short: 'Co-founder of Market Breakout Live and a familiar voice on the live desk.',
    bio: [
      '[[Client input: Ankit’s background — how he came to the markets, what he trades and teaches, and his role at MBL.]]',
      '[[Client input: a second paragraph on Ankit’s approach — e.g. how he prepares for a session, what he wants viewers to take away.]]',
    ],
    focus: ['[[Focus area 1]]', '[[Focus area 2]]', '[[Focus area 3]]'],
    quote: '[[A short quote from Ankit, approved by him.]]',
  },
  {
    id: 'srujan',
    name: 'Srujan',
    initials: 'S',
    role: 'Co-founder · Host',
    photo: null,
    photoAlt: 'Srujan, co-founder of Market Breakout Live',
    short: 'Co-founder of Market Breakout Live, at the centre of MBL’s live sessions and community.',
    bio: [
      '[[Client input: Srujan’s background — his path into markets, areas of interest and role at MBL.]]',
      '[[Client input: a second paragraph — e.g. his view on discipline, learning and community.]]',
    ],
    focus: ['[[Focus area 1]]', '[[Focus area 2]]', '[[Focus area 3]]'],
    quote: '[[A short quote from Srujan, approved by him.]]',
  },
];
