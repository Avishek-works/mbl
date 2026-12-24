/**
 * Reads the private Upstox verification sheet through a Google service account. Server-only.
 * Any doubt about the data (no access, stale, empty, missing column, odd value) throws
 * SheetUnavailable, so a technical problem is never reported as "not eligible".
 */
import { createSign } from 'node:crypto';
import { normaliseIndianMobile } from '../forms/definitions';
import type { UpstoxConfig } from './config';

export class SheetUnavailable extends Error {}

export type Lookup = 'eligible' | 'not_ready' | 'not_found';
export interface Applicant {
  accountId: string;
  mobile: string;
}

const HOUR = 3_600_000;
const CACHE_MS = 15_000; // absorbs bursts; Google allows 60 reads a minute
const SCOPES = 'https://www.googleapis.com/auth/spreadsheets.readonly https://www.googleapis.com/auth/drive.metadata.readonly';

export const normaliseAccountId = (v: string) => v.replace(/\s+/g, '').toUpperCase();
const header = (v: unknown) => String(v ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

let accessToken: { value: string; expires: number } | null = null;

async function googleToken({ clientEmail, privateKey }: UpstoxConfig['google']): Promise<string> {
  if (accessToken && accessToken.expires > Date.now()) return accessToken.value;
  const now = Math.floor(Date.now() / 1000);
  const part = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const unsigned = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ iss: clientEmail, scope: SCOPES, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
  let signature: string;
  try {
    signature = createSign('RSA-SHA256').update(unsigned).sign(privateKey, 'base64url');
  } catch {
    throw new SheetUnavailable('the Google private key is not valid');
  }
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` }),
    signal: AbortSignal.timeout(6000),
  });
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
  if (!res.ok || !data.access_token) throw new SheetUnavailable(`Google sign-in failed (HTTP ${res.status})`);
  accessToken = { value: data.access_token, expires: Date.now() + ((data.expires_in ?? 3600) - 120) * 1000 };
  return accessToken.value;
}

async function get<T>(url: string, token: string): Promise<T> {
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) });
  if (res.status === 401) accessToken = null;
  if (!res.ok) throw new SheetUnavailable(`${new URL(url).hostname} answered HTTP ${res.status}`);
  return (await res.json()) as T;
}

type Values = { values?: unknown[][] };
const valuesUrl = (id: string, range: string, query: string) =>
  `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${encodeURIComponent(range)}?${query}`;

/** When the data was last updated, in epoch ms. */
async function updatedAt(s: UpstoxConfig['sheet'], token: string): Promise<number> {
  if (!s.updatedCell) {
    const file = await get<{ modifiedTime?: string }>(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(s.spreadsheetId)}?fields=modifiedTime&supportsAllDrives=true`,
      token,
    );
    return Date.parse(file.modifiedTime ?? '');
  }
  const cell = await get<Values>(valuesUrl(s.spreadsheetId, s.updatedCell, 'valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER'), token);
  const serial = cell.values?.[0]?.[0];
  // Sheets dates are days since 1899-12-30 in the sheet's time zone, which must be India (UTC+5:30).
  return typeof serial === 'number' ? (serial - 25569) * 24 * HOUR - 5.5 * HOUR : NaN;
}

async function load(c: UpstoxConfig): Promise<unknown[][]> {
  const token = await googleToken(c.google);
  const s = c.sheet;
  const [data, updated] = await Promise.all([
    get<Values>(valuesUrl(s.spreadsheetId, `'${s.tab.replace(/'/g, "''")}'`, 'valueRenderOption=FORMATTED_VALUE'), token),
    updatedAt(s, token),
  ]);
  if (!Number.isFinite(updated)) throw new SheetUnavailable('the last-updated time could not be read as a date');
  const age = Date.now() - updated;
  if (age > s.maxAgeHours * HOUR) throw new SheetUnavailable(`the sheet is stale: last updated ${Math.round(age / HOUR)} h ago, limit ${s.maxAgeHours} h`);
  if (age < -HOUR) throw new SheetUnavailable('the last-updated time is in the future');
  return data.values ?? [];
}

let cache: { rows: Promise<unknown[][]>; at: number } | null = null;

/** Looks the applicant up in the latest data. */
export async function lookup(c: UpstoxConfig, who: Applicant): Promise<Lookup> {
  if (!cache || Date.now() - cache.at > CACHE_MS) {
    const entry = { rows: load(c), at: Date.now() };
    cache = entry;
    entry.rows.catch(() => cache === entry && (cache = null)); // failures are not cached
  }
  let all: unknown[][];
  try {
    all = await cache.rows;
  } catch (err) {
    throw err instanceof SheetUnavailable ? err : new SheetUnavailable(`Google could not be reached (${(err as Error).name})`);
  }

  const s = c.sheet;
  const headers = (all[s.headerRow - 1] ?? []).map(header);
  const column = (name: string) => {
    const i = headers.indexOf(header(name));
    if (i === -1) throw new SheetUnavailable(`column "${name}" was not found in row ${s.headerRow}`);
    return i;
  };
  const verified = column(s.verifiedColumn);
  const id = s.idColumn ? column(s.idColumn) : -1;
  const mobile = s.mobileColumn ? column(s.mobileColumn) : -1;

  const rows = all.slice(s.headerRow).filter((r) => r.some((v) => String(v ?? '').trim()));
  // Someone may be mid-way through replacing the day's data.
  if (!rows.length) throw new SheetUnavailable('the sheet has no data rows');

  const mine = rows.filter(
    (r) =>
      (id === -1 || normaliseAccountId(String(r[id] ?? '')) === who.accountId) &&
      (mobile === -1 || normaliseIndianMobile(String(r[mobile] ?? '')) === who.mobile),
  );
  if (!mine.length) return 'not_found';
  const states = mine.map((r) => String(r[verified] ?? '').trim().toUpperCase());
  if (states.includes('TRUE')) return 'eligible'; // the brand may append a newer row for the same account
  if (states.some((v) => v !== 'FALSE' && v !== '')) throw new SheetUnavailable('the verification column holds something other than TRUE or FALSE');
  return 'not_ready';
}
