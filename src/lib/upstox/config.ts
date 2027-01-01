/**
 * Upstox verification settings. Server-only. Every value comes from environment
 * variables (see .env.example and README, "Upstox verification"); nothing is guessed.
 * Prefixed UPSTOX_ so no other brand can share its sheet, bot or group by accident.
 */
import { env } from '../env';
import { formSecretMissing } from '../forms/server';
import { readRedisConfig, type RedisConfig } from '../redis';

export interface UpstoxConfig {
  sheet: {
    spreadsheetId: string;
    tab: string;
    headerRow: number;
    /** Cell holding the last-updated time, e.g. "Info!B1". Empty = the age of the data is not checked. */
    updatedCell: string;
    maxAgeHours: number;
  };
  /** Workload Identity Federation: there is no private key. */
  google: {
    serviceAccount: string;
    /** Resource name of the identity provider. */
    provider: string;
    /** `aud` to ask Vercel for. Undefined = the token's own audience, https://vercel.com/<team>. */
    oidcAudience: string | undefined;
  };
  telegram: { botToken: string; chatId: string; expiryHours: number; memberLimit: number };
  /** Null = claim records are kept in memory only (store.ts). */
  redis: RedisConfig | null;
}

const REQUIRED = [
  'UPSTOX_SHEET_ID',
  'UPSTOX_SHEET_TAB',
  'GCP_PROJECT_NUMBER',
  'GCP_SERVICE_ACCOUNT_EMAIL',
  'GCP_WORKLOAD_IDENTITY_POOL_ID',
  'GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID',
  'GCP_AUDIENCE',
  'UPSTOX_TELEGRAM_BOT_TOKEN',
  'UPSTOX_TELEGRAM_CHAT_ID',
] as const;

/** Returns the settings, or the names (never the values) of what is missing or invalid. */
export function upstoxConfig(): { config: UpstoxConfig } | { missing: string[]; invalid: string[] } {
  const missing: string[] = [];
  const invalid: string[] = [];
  const number = (key: string, fallback: number, min: number, max: number, whole = false) => {
    const raw = env(key);
    const n = raw ? Number(raw) : fallback;
    if (!Number.isFinite(n) || n < min || n > max || (whole && !Number.isInteger(n))) invalid.push(key);
    return n;
  };

  // The off switch: stays off until the real sheet and bot have been tested together.
  const enabled = env('UPSTOX_VERIFICATION_ENABLED');
  if (!enabled) missing.push('UPSTOX_VERIFICATION_ENABLED');
  else if (enabled.toLowerCase() !== 'true') invalid.push('UPSTOX_VERIFICATION_ENABLED (not "true")');
  for (const key of REQUIRED) if (!env(key)) missing.push(key);
  if (formSecretMissing()) missing.push('FORM_SECRET');
  // The ID alone, not the sheet's whole address.
  if (!/^[\w-]*$/.test(env('UPSTOX_SHEET_ID'))) invalid.push('UPSTOX_SHEET_ID');

  // Optional. Reported only when set up halfway or wrongly.
  const redis = readRedisConfig();
  missing.push(...redis.missing);
  invalid.push(...redis.invalid);

  const config: UpstoxConfig = {
    sheet: {
      spreadsheetId: env('UPSTOX_SHEET_ID'),
      tab: env('UPSTOX_SHEET_TAB'),
      headerRow: number('UPSTOX_SHEET_HEADER_ROW', 1, 1, 100, true),
      updatedCell: env('UPSTOX_SHEET_UPDATED_CELL'),
      maxAgeHours: number('UPSTOX_SHEET_MAX_AGE_HOURS', 36, 1, 720),
    },
    google: {
      serviceAccount: env('GCP_SERVICE_ACCOUNT_EMAIL'),
      provider: `//iam.googleapis.com/projects/${env('GCP_PROJECT_NUMBER')}/locations/global/workloadIdentityPools/${env('GCP_WORKLOAD_IDENTITY_POOL_ID')}/providers/${env('GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID')}`,
      oidcAudience: env('GCP_AUDIENCE').startsWith('https://vercel.com/') ? undefined : env('GCP_AUDIENCE'),
    },
    telegram: {
      botToken: env('UPSTOX_TELEGRAM_BOT_TOKEN'),
      chatId: env('UPSTOX_TELEGRAM_CHAT_ID'),
      expiryHours: number('UPSTOX_INVITE_EXPIRY_HOURS', 48, 1, 8760),
      memberLimit: number('UPSTOX_INVITE_MEMBER_LIMIT', 1, 1, 99999, true),
    },
    redis: redis.config,
  };
  return missing.length || invalid.length ? { missing, invalid } : { config };
}
