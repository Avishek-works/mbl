import type { MarketGroup } from '../../config/market';

export interface Quote {
  id: string;
  price: number | null;
  change: number | null;
  changePct: number | null;
  /** ISO time of this price at the source (not of our request). */
  asOf: string | null;
}

export type FeedKind = 'live' | 'delayed' | 'unavailable';

export interface GroupMeta {
  group: MarketGroup;
  /** Provider name, e.g. "Binance", "Yahoo Finance (delayed)". */
  source: string;
  kind: FeedKind;
  /** Is the underlying market trading right now? (crypto: always true) */
  marketOpen: boolean;
  /** True when the server could not refresh and is serving its last good values. */
  stale: boolean;
}

export interface MarketSnapshot {
  quotes: Quote[];
  groups: GroupMeta[];
}

/** A provider returns quotes for the ids it knows; missing ids = no data. */
export interface MarketProvider {
  name: string;
  kind: FeedKind;
  fetch(): Promise<Quote[]>;
}
