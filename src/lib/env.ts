/**
 * Server-only environment access. Reads runtime env (process.env under the
 * Node adapter) and falls back to values loaded by Astro from `.env` in dev.
 */
import { getSecret } from 'astro:env/server';

export function env(key: string, fallback = ''): string {
  const v = getSecret(key) ?? process.env[key];
  // A space or line break pasted along with a value would break tokens, URLs and "true".
  return (typeof v === 'string' && v.trim()) || fallback;
}
