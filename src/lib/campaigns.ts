/**
 * Pure campaign-status logic. Used at build time AND in the browser
 * (src/scripts/campaigns.ts) so visibility stays correct without a rebuild.
 */
export type CampaignStatus = 'upcoming' | 'live' | 'completed';

export interface StatusInput {
  status: CampaignStatus;
  startDate: string | null;
  endDate: string | null;
}

export function effectiveStatus(c: StatusInput, now: number = Date.now()): CampaignStatus {
  if (c.status === 'completed') return 'completed';
  const start = c.startDate ? Date.parse(c.startDate) : NaN;
  const end = c.endDate ? Date.parse(c.endDate) : NaN;
  if (!Number.isNaN(end) && now > end) return 'completed';
  if (!Number.isNaN(start) && now < start) return 'upcoming';
  if (Number.isNaN(start) && c.status === 'upcoming') return 'upcoming';
  return 'live';
}

const fmt = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

export function formatCampaignDate(iso: string | null): string | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : fmt.format(t);
}

export const STATUS_UI: Record<CampaignStatus, { label: string; cls: string }> = {
  live: { label: 'Live', cls: 'tag tag--live' },
  upcoming: { label: 'Upcoming', cls: 'tag tag--soon' },
  completed: { label: 'Ended', cls: 'tag tag--ended' },
};

/** Featured-card priority: live first, then upcoming, then the most recent past campaign. */
export const STATUS_RANK: Record<CampaignStatus, number> = { live: 0, upcoming: 1, completed: 2 };

/** One short, honest date line for a campaign — shared by the server render and the browser. */
export function dateLine(status: CampaignStatus, startDate: string | null, endDate: string | null): string {
  const s = formatCampaignDate(startDate);
  const e = formatCampaignDate(endDate);
  if (status === 'upcoming') return s ? `Starts ${s}` : 'Starting soon';
  if (status === 'completed') return e ? `Ended ${e}` : 'This offer has ended';
  return e ? `Valid until ${e}` : '';
}
