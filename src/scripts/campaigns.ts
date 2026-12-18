/**
 * Re-evaluates campaign status in the browser so LIVE / UPCOMING / ENDED stay correct between builds.
 *  • data-mode="featured" (homepage): show exactly one card — live → upcoming → latest ended → empty state.
 *  • data-mode="list" (offers page): move each card into the matching group.
 * Preview the empty state with ?offers=empty.
 */
import { STATUS_RANK, STATUS_UI, dateLine, effectiveStatus, type CampaignStatus } from '../lib/campaigns';
import { track } from './analytics';

const forceEmpty = new URLSearchParams(location.search).get('offers') === 'empty';
const now = Date.now();

function evaluate(card: HTMLElement): CampaignStatus {
  if (forceEmpty) return 'completed';
  return effectiveStatus(
    { status: card.dataset.status as CampaignStatus, startDate: card.dataset.start || null, endDate: card.dataset.end || null },
    now,
  );
}

function paint(card: HTMLElement, status: CampaignStatus) {
  card.dataset.liveState = status;
  const ui = STATUS_UI[status];
  const tag = card.querySelector<HTMLElement>('[data-status-tag]');
  if (tag) {
    tag.className = ui.cls;
    tag.querySelector('.dot')?.remove();
    if (status === 'live') tag.insertAdjacentHTML('afterbegin', '<span class="dot" aria-hidden="true"></span>');
    tag.querySelector('[data-status-text]')!.textContent = ui.label;
  }
  const dates = card.querySelector<HTMLElement>('[data-dates]');
  if (dates) {
    const text = forceEmpty ? 'This offer has ended' : dateLine(status, card.dataset.start || null, card.dataset.end || null);
    dates.textContent = text;
    dates.hidden = !text;
  }
  const cta = card.querySelector<HTMLElement>('[data-cta]');
  if (cta) cta.hidden = status === 'completed';
}

document.querySelectorAll<HTMLElement>('[data-campaigns]').forEach((root) => {
  const cards = Array.from(root.querySelectorAll<HTMLElement>('[data-campaign]'));
  const statuses = new Map(cards.map((c) => [c, evaluate(c)] as const));
  cards.forEach((c) => paint(c, statuses.get(c)!));

  if (root.dataset.mode === 'featured') {
    const best = [...cards].sort((a, b) => STATUS_RANK[statuses.get(a)!] - STATUS_RANK[statuses.get(b)!] || cards.indexOf(a) - cards.indexOf(b))[0];
    // Forced-empty preview shows the empty state; otherwise the best candidate (even if ended) is the "previous" item.
    const show = forceEmpty ? undefined : best;
    cards.forEach((c) => (c.hidden = c !== show));
    const empty = root.querySelector<HTMLElement>('[data-empty]');
    if (empty) empty.hidden = Boolean(show);
  } else {
    const groups = Array.from(root.querySelectorAll<HTMLElement>('[data-group]'));
    // 1) move every card into its group, 2) then count — so a card leaving a group is never counted there.
    groups.forEach((g) => {
      const list = g.querySelector<HTMLElement>('[data-group-list]')!;
      cards.filter((card) => statuses.get(card) === g.dataset.group).forEach((card) => {
        card.hidden = false;
        list.append(card);
      });
    });
    groups.forEach((g) => {
      const count = g.querySelectorAll('[data-campaign]').length;
      g.dataset.count = String(count);
      const empty = g.querySelector<HTMLElement>('[data-group-empty]');
      if (empty) empty.hidden = count > 0;
      else g.hidden = count === 0;
    });
    // Bottom bar → the active offer (first live card), else the section itself.
    const live = cards.find((c) => statuses.get(c) === 'live');
    const link = document.querySelector<HTMLAnchorElement>('[data-bottom-cta-link]');
    if (link) link.setAttribute('href', live ? `#${live.id}` : '#current-offers');
  }

  if ('IntersectionObserver' in window) {
    const seen = new Set<string>();
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((en) => {
          const el = en.target as HTMLElement;
          const id = el.dataset.campaignId!;
          if (en.isIntersecting && !seen.has(id)) {
            seen.add(id);
            track('campaign_view', { campaign_id: id, partner: el.dataset.partner ?? '', status: el.dataset.liveState ?? '' });
            io.unobserve(el);
          }
        }),
      { threshold: 0.5 },
    );
    cards.filter((c) => !c.hidden).forEach((c) => io.observe(c));
  }
});
