/**
 * Google access token without any stored key: Vercel's OIDC token → Google's Security Token Service →
 * a short-lived token for the service account (Workload Identity Federation). Server-only.
 * https://vercel.com/docs/oidc/gcp · https://docs.cloud.google.com/iam/docs/reference/sts/rest/v1/TopLevel/token
 */
import { getVercelOidcToken } from '@vercel/oidc';
import type { UpstoxConfig } from './config';

const SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';

/** Google's reason, e.g. a wrong audience, without anything that looks like a token. */
const reason = (v: unknown) => (typeof v === 'string' ? `: ${v.replace(/eyJ[\w.-]+|ya29\.[\w.-]+/g, '[removed]').slice(0, 300)}` : '');

async function post<T>(step: string, url: string, body: unknown, signal: AbortSignal, token?: string): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
    signal,
  });
  const data = (await res.json().catch((err: Error) => {
    if (signal.aborted) throw err;
    return {};
  })) as T & { error?: string | { status?: string }; error_description?: string };
  if (!res.ok) throw new Error(`${step} answered HTTP ${res.status}${reason(data.error_description ?? (typeof data.error === 'object' ? data.error?.status : data.error))}`);
  return data;
}

let cached: { value: string; expires: number } | null = null;
export const forgetGoogleToken = () => void (cached = null);

/** Must run while a request is being handled: that is when Vercel provides its token. */
export async function googleToken(g: UpstoxConfig['google'], signal: AbortSignal): Promise<string> {
  if (cached && cached.expires > Date.now()) return cached.value;

  const subjectToken = await getVercelOidcToken(g.oidcAudience ? { audience: g.oidcAudience, signal } : {});
  const federated = await post<{ access_token?: string }>(
    'Google token exchange',
    'https://sts.googleapis.com/v1/token',
    {
      grantType: 'urn:ietf:params:oauth:grant-type:token-exchange',
      audience: g.provider,
      scope: 'https://www.googleapis.com/auth/cloud-platform',
      requestedTokenType: 'urn:ietf:params:oauth:token-type:access_token',
      subjectToken,
      subjectTokenType: 'urn:ietf:params:oauth:token-type:jwt',
    },
    signal,
  );
  if (!federated.access_token) throw new Error('Google token exchange returned no token');

  const account = await post<{ accessToken?: string; expireTime?: string }>(
    'Service account impersonation',
    `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${encodeURIComponent(g.serviceAccount)}:generateAccessToken`,
    { scope: [SCOPE], lifetime: '3600s' },
    signal,
    federated.access_token,
  );
  if (!account.accessToken) throw new Error('Service account impersonation returned no token');
  cached = { value: account.accessToken, expires: (Date.parse(account.expireTime ?? '') || 0) - 120_000 };
  return account.accessToken;
}
