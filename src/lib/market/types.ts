export interface Quote {
  id: string;
  price: number | null;
  change: number | null;
  changePct: number | null;
}

export interface MarketSnapshot {
  quotes: Quote[];
  /** ISO timestamp of the data (not of the request). */
  asOf: string | null;
  /** Human-readable provider name. */
  source: string;
  /** True when values are demonstration data and must be labelled as such. */
  isDemo: boolean;
  /** True when the provider failed; UI shows "data unavailable". */
  unavailable?: boolean;
}

export interface MarketProvider {
  name: string;
  getSnapshot(ids: string[]): Promise<MarketSnapshot>;
}
