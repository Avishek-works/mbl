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

const timeFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true });
const dayFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' });

/** "3:30 PM IST" for today (IST), "18 Dec, 3:30 PM IST" otherwise. */
export function formatIST(iso: string | number | Date, now: Date = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const t = timeFmt.format(d).toUpperCase();
  const sameDay = dayFmt.format(d) === dayFmt.format(now);
  return sameDay ? `${t} IST` : `${dayFmt.format(d)}, ${t} IST`;
}

/** Spot gold trades Sun ~22:00 UTC → Fri ~22:00 UTC (24h, with a short daily break). */
export function goldOpen(now: Date = new Date()): boolean {
  const d = now.getUTCDay(), h = now.getUTCHours();
  if (d === 6) return false;
  if (d === 5 && h >= 22) return false;
  if (d === 0 && h < 22) return false;
  return true;
}

const wdFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short' });

/**
 * Next time the Indian equity session opens (accounts for weekends and the holiday list).
 * `when` is a human label: "today", "tomorrow" or e.g. "Mon, 21 Dec".
 */
export function nextIndianSession(
  now: Date,
  hours: { regular: { start: string } },
  holidays: string[],
): { at: Date; time: string; when: string } {
  const open = toMinutes(hours.regular.start);
  const today = istParts(now);
  for (let i = 0; i < 15; i++) {
    const day = new Date(now.getTime() + i * 86_400_000);
    const p = istParts(day);
    if (p.dow === 0 || p.dow === 6 || holidays.includes(p.ymd)) continue;
    if (i === 0 && today.minutes >= open) continue; // today's session already started/finished
    const [y, m, d] = p.ymd.split('-').map(Number);
    const at = new Date(Date.UTC(y, m - 1, d, 0, open - IST_OFFSET_MIN));
    const when = i === 0 ? 'today' : i === 1 ? 'tomorrow' : wdFmt.format(at);
    const h = Math.floor(open / 60), mm = String(open % 60).padStart(2, '0');
    return { at, time: `${h > 12 ? h - 12 : h}:${mm} ${h >= 12 ? 'PM' : 'AM'} IST`, when };
  }
  return { at: now, time: hours.regular.start, when: '' };
}
