/**
 * Indian market session helper (pure — safe in browser and server).
 * IST is UTC+05:30 with no daylight saving.
 */
export type SessionState = 'open' | 'pre-open' | 'closed';

export interface SessionInfo {
  state: SessionState;
  label: string;
  detail: string;
}

const IST_OFFSET_MIN = 330;

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function istParts(d: Date) {
  const ist = new Date(d.getTime() + IST_OFFSET_MIN * 60_000);
  const y = ist.getUTCFullYear();
  const mo = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const da = String(ist.getUTCDate()).padStart(2, '0');
  return {
    dow: ist.getUTCDay(),
    minutes: ist.getUTCHours() * 60 + ist.getUTCMinutes(),
    ymd: `${y}-${mo}-${da}`,
  };
}

export function indianSession(
  now: Date,
  hours: { preOpen: { start: string; end: string }; regular: { start: string; end: string } },
  holidays: string[],
): SessionInfo {
  const { dow, minutes, ymd } = istParts(now);
  const weekend = dow === 0 || dow === 6;
  if (weekend) return { state: 'closed', label: 'Market closed', detail: 'Weekend' };
  if (holidays.includes(ymd)) return { state: 'closed', label: 'Market closed', detail: 'Trading holiday' };

  const pre = toMinutes(hours.preOpen.start);
  const open = toMinutes(hours.regular.start);
  const close = toMinutes(hours.regular.end);

  if (minutes >= open && minutes < close) return { state: 'open', label: 'Market open', detail: `Closes ${hours.regular.end} IST` };
  if (minutes >= pre && minutes < open) return { state: 'pre-open', label: 'Pre-open', detail: `Opens ${hours.regular.start} IST` };
  if (minutes < pre) return { state: 'closed', label: 'Market closed', detail: `Opens ${hours.regular.start} IST` };
  return { state: 'closed', label: 'Market closed', detail: `Closed ${hours.regular.end} IST` };
}

const tsFmt = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function formatIST(iso: string | number | Date): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${tsFmt.format(d)} IST`;
}
