/**
 * Reads the private Upstox verification sheet. Server-only.
 * A technical problem (sign-in, API, timeout, changed columns) throws SheetUnavailable,
 * so "UCC not found" is only ever said after the sheet was really read.
 */
import type { UpstoxConfig } from './config';
import { forgetGoogleToken, googleToken } from './google';

export class SheetUnavailable extends Error {
  constructor(
    /** For the server log only. */
    readonly kind: 'google_auth' | 'sheets_api' | 'timeout' | 'sheet_data',
    message: string,
  ) {
    super(message);
  }
}

/** `review`: the UCC is there, but its record cannot be trusted to grant or refuse access. */
export type Lookup =
  | { result: 'eligible' | 'first_trade' | 'activation' | 'not_found' }
  | { result: 'review'; reason: string };

/** Column headers in the sheet. Found by name, so columns may move; case and extra spaces do not matter. */
const COLUMNS = { ucc: 'UCC code', active: 'FnO Active', traded: 'FnO Trade Done' } as const;

const HOUR = 3_600_000;
const CACHE_MS = 15_000; // absorbs bursts; Google allows 60 reads a minute
const GOOGLE_MS = 14_000; // sign-in and reading together; the function has 30 s in all

const text = (v: unknown) => String(v ?? '').trim();
export const normaliseUcc = (v: unknown) => text(v).toUpperCase();
const header = (v: unknown) => text(v).replace(/\s+/g, ' ').toLowerCase();

type Values = { values?: unknown[][] };

async function read(s: UpstoxConfig['sheet'], range: string, query: string, token: string, signal: AbortSignal): Promise<unknown[][]> {
  const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(s.spreadsheetId)}/values/${encodeURIComponent(range)}?${query}`, {
    headers: { authorization: `Bearer ${token}` },
    signal,
  });
  if (res.status === 401) forgetGoogleToken();
  if (!res.ok) throw new SheetUnavailable('sheets_api', `Google Sheets answered HTTP ${res.status}`);
  return ((await res.json()) as Values).values ?? [];
}

/** Optional check: refuses data older than the limit, if the sheet has a cell with its update time. */
async function checkAge(s: UpstoxConfig['sheet'], token: string, signal: AbortSignal): Promise<void> {
  if (!s.updatedCell) return;
  const serial = (await read(s, s.updatedCell, 'valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER', token, signal))[0]?.[0];
  if (typeof serial !== 'number') throw new SheetUnavailable('sheet_data', 'the last-updated cell does not hold a date');
  // Sheets dates are days since 1899-12-30 in the sheet's time zone, which must be India (UTC+5:30).
  const age = Date.now() - ((serial - 25569) * 24 * HOUR - 5.5 * HOUR);
  if (age > s.maxAgeHours * HOUR) throw new SheetUnavailable('sheet_data', `the sheet is stale: last updated ${Math.round(age / HOUR)} h ago, limit ${s.maxAgeHours} h`);
  if (age < -HOUR) throw new SheetUnavailable('sheet_data', 'the last-updated time is in the future');
}

async function load(c: UpstoxConfig): Promise<unknown[][]> {
  const signal = AbortSignal.timeout(GOOGLE_MS);
  let step: 'google_auth' | 'sheets_api' = 'google_auth';
  try {
    const token = await googleToken(c.google, signal);
    step = 'sheets_api';
    const [rows] = await Promise.all([
      read(c.sheet, `'${c.sheet.tab.replace(/'/g, "''")}'`, 'valueRenderOption=FORMATTED_VALUE', token, signal),
      checkAge(c.sheet, token, signal),
    ]);
    return rows;
  } catch (err) {
    if (err instanceof SheetUnavailable) throw err;
    if (signal.aborted) throw new SheetUnavailable('timeout', `no answer in time (${step})`);
    throw new SheetUnavailable(step, (err as Error).message);
  }
}

let cache: { rows: Promise<unknown[][]>; at: number } | null = null;

/** Looks a normalised UCC code up in the latest data. */
export async function lookup(c: UpstoxConfig, ucc: string): Promise<Lookup> {
  if (!cache || Date.now() - cache.at > CACHE_MS) {
    const entry = { rows: load(c), at: Date.now() };
    cache = entry;
    entry.rows.catch(() => cache === entry && (cache = null)); // failures are not cached
  }
  const all = await cache.rows;

  const headers = (all[c.sheet.headerRow - 1] ?? []).map(header);
  const column = (name: string) => {
    const i = headers.indexOf(header(name));
    if (i === -1 || i !== headers.lastIndexOf(header(name))) throw new SheetUnavailable('sheet_data', `column "${name}" is missing or repeated in row ${c.sheet.headerRow}`);
    return i;
  };
  const at = { ucc: column(COLUMNS.ucc), active: column(COLUMNS.active), traded: column(COLUMNS.traded) };

  const rows = all.slice(c.sheet.headerRow).filter((r) => text(r[at.ucc]));
  // Someone may be mid-way through replacing the day's data.
  if (!rows.length) throw new SheetUnavailable('sheet_data', 'the sheet has no rows with a UCC code');

  const mine = rows.filter((r) => normaliseUcc(r[at.ucc]) === ucc);
  if (!mine.length) return { result: 'not_found' };
  if (mine.length > 1) return { result: 'review', reason: `UCC code appears in ${mine.length} rows` };

  // The client's conditions, in order. Anything but "Yes" or "-" is not an answer.
  const state = (v: unknown) => ({ yes: 'yes', '-': 'no', '': 'blank' })[text(v).toLowerCase()] ?? 'other';
  const traded = state(mine[0][at.traded]);
  const active = state(mine[0][at.active]);
  if (traded === 'yes') return { result: 'eligible' };
  if (traded === 'no' && active === 'yes') return { result: 'first_trade' };
  if (traded === 'no' && active === 'no') return { result: 'activation' };
  return { result: 'review', reason: `unexpected status: "${COLUMNS.traded}" is ${traded}, "${COLUMNS.active}" is ${active}` };
}
