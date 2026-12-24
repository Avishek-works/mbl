/** Security events for the hosting logs, one JSON line each: search "[security]". Never pass personal data or secrets. */
export function logSecurity(event: string, detail: Record<string, unknown> = {}, level: 'warn' | 'error' = 'warn') {
  console[level](`[security] ${JSON.stringify({ event, ...detail })}`);
}
