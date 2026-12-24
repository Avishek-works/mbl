/**
 * Upstox verification settings. Server-only. Every value comes from environment
 * variables (see .env.example and README, "Upstox verification"); nothing is guessed.
 * Prefixed UPSTOX_ so no other brand can share its sheet, bot or group by accident.
 */
import { env } from '../env';

export interface UpstoxConfig {
  sheet: {
    spreadsheetId: string;
    tab: string;
    headerRow: number;
    /** Column headers. At least one of the two is set; when both are, both must match. */
    idColumn: string;
    mobileColumn: string;
    verifiedColumn: string;
    /** Cell holding the last-updated time, e.g. "Info!B1". Empty = use the file's modified time from Google Drive. */
    updatedCell: string;
    maxAgeHours: number;
  };
  google: { clientEmail: string; privateKey: string };
  telegram: { botToken: string; chatId: string; expiryHours: number; memberLimit: number };
  redis: { url: string; token: string };
  retryHours: number;
}

const REQUIRED = [
  'UPSTOX_SHEET_ID',
  'UPSTOX_SHEET_TAB',
  'UPSTOX_SHEET_VERIFIED_COLUMN',
  'UPSTOX_GOOGLE_CLIENT_EMAIL',
  'UPSTOX_GOOGLE_PRIVATE_KEY',
  'UPSTOX_TELEGRAM_BOT_TOKEN',
  'UPSTOX_TELEGRAM_CHAT_ID',
] as const;

/** Returns the settings, or the names (never the values) of what is missing or invalid. */
export function upstoxConfig(): { config: UpstoxConfig } | { problems: string[] } {
  const problems: string[] = [];
  const number = (key: string, fallback: number, min: number, max: number, whole = false) => {
    const raw = env(key);
    const n = raw ? Number(raw) : fallback;
    if (!Number.isFinite(n) || n < min || n > max || (whole && !Number.isInteger(n))) problems.push(key);
    return n;
  };

  // The off switch: stays off until the real sheet and bot have been tested together.
  if (env('UPSTOX_VERIFICATION_ENABLED') !== 'true') problems.push('UPSTOX_VERIFICATION_ENABLED');
  for (const key of REQUIRED) if (!env(key)) problems.push(key);

  const idColumn = env('UPSTOX_SHEET_ID_COLUMN');
  const mobileColumn = env('UPSTOX_SHEET_MOBILE_COLUMN');
  if (!idColumn && !mobileColumn) problems.push('UPSTOX_SHEET_ID_COLUMN or UPSTOX_SHEET_MOBILE_COLUMN');

  // Vercel's Redis integration sets either pair of names.
  const redis = {
    url: env('UPSTASH_REDIS_REST_URL') || env('KV_REST_API_URL'),
    token: env('UPSTASH_REDIS_REST_TOKEN') || env('KV_REST_API_TOKEN'),
  };
  if (!redis.url || !redis.token) problems.push('UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN');

  const config: UpstoxConfig = {
    sheet: {
      spreadsheetId: env('UPSTOX_SHEET_ID'),
      tab: env('UPSTOX_SHEET_TAB'),
      headerRow: number('UPSTOX_SHEET_HEADER_ROW', 1, 1, 100, true),
      idColumn,
      mobileColumn,
      verifiedColumn: env('UPSTOX_SHEET_VERIFIED_COLUMN'),
      updatedCell: env('UPSTOX_SHEET_UPDATED_CELL'),
      maxAgeHours: number('UPSTOX_SHEET_MAX_AGE_HOURS', 36, 1, 720),
    },
    // Hosting dashboards store the key on one line with literal \n.
    google: { clientEmail: env('UPSTOX_GOOGLE_CLIENT_EMAIL'), privateKey: env('UPSTOX_GOOGLE_PRIVATE_KEY').replace(/\\n/g, '\n') },
    telegram: {
      botToken: env('UPSTOX_TELEGRAM_BOT_TOKEN'),
      chatId: env('UPSTOX_TELEGRAM_CHAT_ID'),
      expiryHours: number('UPSTOX_INVITE_EXPIRY_HOURS', 48, 1, 8760),
      memberLimit: number('UPSTOX_INVITE_MEMBER_LIMIT', 1, 1, 99999, true),
    },
    redis,
    retryHours: number('UPSTOX_RETRY_HOURS', 24, 1, 720),
  };
  return problems.length ? { problems } : { config };
}
