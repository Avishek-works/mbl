/**
 * Re-evaluates campaign visibility in the browser so live/upcoming/ended
 * states stay correct between builds. Preview the empty state with ?offers=empty.
 */
import { effectiveStatus, type CampaignStatus } from '../lib/campaigns';
import { track } from './analytics';

const root = document.querySelector<HTMLElement>('[data-campaigns]');

if (root) {
  const forceEmpty = new URLSearchParams(location.search).get('offers') === 'empty';
  const now = Date.now();
  let live = 0;
  let upcoming = 0;

  root.querySelectorAll<HTMLElement>('[data-campaign]').forEach((el) => {
    const status: CampaignStatus = forceEmpty
      ? 'completed'
      : effectiveStatus(
          { status: el.dataset.status as CampaignStatus, startDate: el.dataset.start || null, endDate: el.dataset.end || null },
          now,
        );
    const show = status === el.dataset.slot;
    el.hidden = !show;
    if (show && el.dataset.slot === 'live') live++;
    if (show && el.dataset.slot === 'upcoming') upcoming++;
  });

  root.dataset.liveCount = String(live);
  const grid = root.querySelector<HTMLElement>('[data-live-grid]');
  if (grid) grid.dataset.count = String(Math.min(live, 3));
  root.querySelector<HTMLElement>('[data-live-wrap]')!.hidden = live === 0;
  root.querySelector<HTMLElement>('[data-empty]')!.hidden = live > 0;
  const up = root.querySelector<HTMLElement>('[data-upcoming]');
  if (up) up.hidden = upcoming === 0;
  const count = root.querySelector<HTMLElement>('[data-live-count]');
  if (count) count.textContent = live === 1 ? '1 live campaign' : `${live} live campaigns`;

  // campaign_view — once per campaign when at least half visible
  if ('IntersectionObserver' in window) {
    const seen = new Set<string>();
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((en) => {
          const el = en.target as HTMLElement;
          const id = el.dataset.campaignId!;
          if (en.isIntersecting && !seen.has(id)) {
            seen.add(id);
            track('campaign_view', { campaign_id: id, partner: el.dataset.partner ?? '' });
            io.unobserve(el);
          }
        }),
      { threshold: 0.5 },
    );
    root.querySelectorAll<HTMLElement>('[data-campaign][data-slot="live"]:not([hidden])').forEach((el) => io.observe(el));
  }
}
