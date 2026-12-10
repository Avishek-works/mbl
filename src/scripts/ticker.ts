/** Market strip: refreshes from /api/market, honours market hours, pauses when the tab is hidden. */
import { MARKET_HOLIDAYS, MARKET_HOURS, MARKET_REFRESH, MARKET_SYMBOLS } from '../config/market';
import { direction, formatPct, formatPrice } from '../lib/market/format';
import { formatIST, indianSession } from '../lib/market/session';

interface Payload {
  quotes: { id: string; price: number | null; change: number | null; changePct: number | null }[];
  asOf: string | null;
  isDemo: boolean;
  unavailable?: boolean;
  session: { state: 'open' | 'pre-open' | 'closed'; label: string; detail: string };
  servedAt: string;
}

const root = document.querySelector<HTMLElement>('[data-ticker]');
let timer: number | undefined;

function render(d: Payload) {
  if (!root) return;
  for (const q of d.quotes) {
    const el = root.querySelector<HTMLElement>(`[data-quote="${q.id}"]`);
    const sym = MARKET_SYMBOLS.find((s) => s.id === q.id);
    if (!el || !sym) continue;
    el.querySelector('[data-price]')!.textContent = formatPrice(q.price, sym.dp, sym.currency);
    el.querySelector('[data-pct]')!.textContent = formatPct(q.changePct);
    el.dataset.dir = direction(q.changePct);
  }
  root.dataset.session = d.session.state;
  root.dataset.mode = d.unavailable ? 'unavailable' : d.isDemo ? 'demo' : 'live';
  root.querySelector('[data-session-label]')!.textContent = d.session.label;
  root.querySelector('[data-session-detail]')!.textContent = d.session.detail;
  const stamp = root.querySelector<HTMLElement>('[data-stamp]')!;
  stamp.textContent = d.unavailable
    ? 'Data temporarily unavailable'
    : d.isDemo
      ? 'Demo values — not live data'
      : `As of ${formatIST(d.asOf ?? d.servedAt)}`;
}

async function refresh() {
  window.clearTimeout(timer);
  let next = MARKET_REFRESH.closed;
  try {
    const res = await fetch('/api/market', { headers: { accept: 'application/json' } });
    if (res.ok) {
      const data = (await res.json()) as Payload;
      render(data);
      if (data.session.state !== 'closed' && !data.isDemo) next = MARKET_REFRESH.open;
    }
  } catch {
    /* static hosting or offline — keep the server-rendered state */
  }
  if (!document.hidden) timer = window.setTimeout(refresh, next);
}

/** Correct the pre-rendered session state immediately, even if the API is unreachable. */
function renderLocalSession() {
  if (!root) return;
  const s = indianSession(new Date(), MARKET_HOURS, MARKET_HOLIDAYS);
  root.dataset.session = s.state;
  root.querySelector('[data-session-label]')!.textContent = s.label;
  root.querySelector('[data-session-detail]')!.textContent = s.detail;
}

if (root) {
  renderLocalSession();
  refresh();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
    else window.clearTimeout(timer);
  });
}
