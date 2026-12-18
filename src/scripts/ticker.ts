/**
 * Live market strip.
 *  • Polls /api/market (server proxy: no keys in the browser).
 *  • Upgrades BTC/ETH to Binance's public WebSocket, reconnecting with back-off.
 *  • Keeps the last good snapshot in localStorage so a failed request never blanks the strip.
 *  • Each asset is judged on its own: closed / delayed / live / stale.
 */
import { MARKET_HOLIDAYS, MARKET_HOURS, MARKET_REFRESH, MARKET_SYMBOLS, STALE_AFTER, type MarketGroup } from '../config/market';
import { direction, formatPct, formatPrice } from '../lib/market/format';
import { formatIST, goldOpen, indianSession, nextIndianSession } from '../lib/market/session';

interface Q { id: string; price: number | null; change: number | null; changePct: number | null; asOf: string | null }
interface G { group: MarketGroup; source: string; kind: 'live' | 'delayed' | 'unavailable'; marketOpen: boolean; stale: boolean }
interface Payload { quotes: Q[]; groups: G[] }

const root = document.querySelector<HTMLElement>('[data-ticker]');
const KEY = 'mbl-market-v1';
const quotes = new Map<string, Q>();
const groups = new Map<MarketGroup, G>();
let lastOk = 0; // time of last successful API response
let failures = 0;
let ws: WebSocket | null = null;
let wsLive = false;
let wsTimer: number | undefined;
let wsTries = 0;
let pollTimer: number | undefined;

const el = (id: string) => root!.querySelector<HTMLElement>(`[data-quote="${id}"]`);

function noteFor(sym: (typeof MARKET_SYMBOLS)[number], q: Q | undefined): { kind: string; text: string } {
  const now = new Date();
  if (!q || q.price === null) {
    // Plain-language only — never expose provider/connection internals to visitors.
    if (sym.group === 'india') {
      const st = indianSession(now, MARKET_HOURS, MARKET_HOLIDAYS).state;
      if (st !== 'open') return { kind: 'closed', text: 'Market closed' };
      return { kind: 'stale', text: groups.size || failures ? 'Live data temporarily unavailable' : 'Loading…' };
    }
    if (sym.group === 'gold' && !(groups.get('gold')?.marketOpen ?? goldOpen(now))) return { kind: 'closed', text: 'Market closed' };
    return { kind: 'stale', text: groups.size || failures ? 'Temporarily unavailable' : 'Loading…' };
  }
  const t = q.asOf ? formatIST(q.asOf, now) : null;
  const age = q.asOf ? now.getTime() - new Date(q.asOf).getTime() : Infinity;
  const g = groups.get(sym.group);
  const offline = failures >= 2;

  if (sym.group === 'crypto') {
    if (wsLive) return { kind: 'live', text: 'Live' };
    if (offline || age > STALE_AFTER.crypto || g?.stale) return { kind: 'stale', text: `Stale · ${t ?? 'time unknown'}` };
    return { kind: 'live', text: t ? `Updated ${t}` : 'Live' };
  }
  if (sym.group === 'gold') {
    const open = g?.marketOpen ?? goldOpen(now);
    if (!open) return { kind: 'closed', text: `Market closed · last ${t ?? '—'}` };
    if (offline || g?.stale || age > STALE_AFTER.gold) return { kind: 'stale', text: `Stale · ${t ?? 'time unknown'}` };
    return { kind: 'live', text: t ?? 'Live' };
  }
  const s = indianSession(now, MARKET_HOURS, MARKET_HOLIDAYS);
  if (s.state !== 'open') return { kind: 'closed', text: `${s.state === 'pre-open' ? 'Pre-open' : 'Closed'} · last ${t ?? '—'}` };
  if (offline || g?.stale || age > STALE_AFTER.india) return { kind: 'stale', text: `Stale · ${t ?? 'time unknown'}` };
  return { kind: g?.kind === 'delayed' ? 'delayed' : 'live', text: `${g?.kind === 'delayed' ? 'Delayed' : 'Live'} · ${t ?? '—'}` };
}

function paint() {
  if (!root) return;
  for (const sym of MARKET_SYMBOLS) {
    const node = el(sym.id);
    if (!node) continue;
    const q = quotes.get(sym.id);
    node.querySelector('[data-price]')!.textContent = formatPrice(q?.price ?? null, sym.dp, sym.currency);
    node.querySelector('[data-pct]')!.textContent = formatPct(q?.changePct ?? null);
    node.dataset.dir = q?.price == null ? 'none' : direction(q.changePct);
    const n = noteFor(sym, q);
    node.dataset.noteKind = n.kind;
    node.querySelector('[data-note]')!.textContent = n.text;
  }
  const s = indianSession(new Date(), MARKET_HOURS, MARKET_HOLIDAYS);
  const next = nextIndianSession(new Date(), MARKET_HOURS, MARKET_HOLIDAYS);
  const nextTxt = `Next session: ${next.when === 'today' || next.when === 'tomorrow' ? '' : next.when + ', '}${next.time}`;
  const mk = root.querySelector<HTMLElement>('[data-market]')!;
  mk.dataset.state = s.state;
  const weekday = !['Weekend', 'Trading holiday'].includes(s.detail) && next.when !== 'today';
  mk.textContent =
    s.state === 'open'
      ? `NSE · BSE OPEN · Closes ${MARKET_HOURS.regular.end} IST`
      : s.state === 'pre-open'
        ? `PRE-OPEN · Market opens ${MARKET_HOURS.regular.start} IST`
        : `${weekday ? 'MARKET CLOSED FOR TODAY' : 'MARKET CLOSED'} · ${nextTxt}`;

  const conn = root.querySelector('[data-conn]')!;
  const at = lastOk ? formatIST(lastOk) : null;
  if (failures >= 2) {
    root.dataset.state = 'offline';
    conn.textContent = at ? `Connection lost — showing last values from ${at}. Retrying…` : 'Connection lost. Retrying…';
  } else if (wsLive) {
    root.dataset.state = 'live';
    conn.textContent = 'Crypto streaming live';
  } else if (lastOk) {
    root.dataset.state = 'polling';
    conn.textContent = `Updated ${at}`;
  } else {
    root.dataset.state = 'loading';
    conn.textContent = 'Connecting…';
  }
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ quotes: [...quotes.values()], groups: [...groups.values()], lastOk }));
  } catch { /* private mode */ }
}

function restore() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const d = JSON.parse(raw) as { quotes: Q[]; groups: G[]; lastOk: number };
    d.quotes.forEach((q) => quotes.set(q.id, q));
    d.groups.forEach((g) => groups.set(g.group, g));
    lastOk = d.lastOk || 0;
  } catch { /* ignore */ }
}

function apply(d: Payload) {
  for (const q of d.quotes) {
    if (q.price === null) continue; // never overwrite a good value with a blank
    if (wsLive && (q.id === 'btc' || q.id === 'eth')) continue; // WebSocket is fresher
    quotes.set(q.id, q);
  }
  d.groups.forEach((g) => groups.set(g.group, g));
  lastOk = Date.now();
  failures = 0;
  persist();
}

async function poll() {
  window.clearTimeout(pollTimer);
  try {
    const res = await fetch('/api/market', { headers: { accept: 'application/json' }, cache: 'no-store' });
    if (!res.ok) throw new Error(String(res.status));
    apply((await res.json()) as Payload);
  } catch {
    failures++;
  }
  paint();
  if (!document.hidden) {
    const open = indianSession(new Date(), MARKET_HOURS, MARKET_HOLIDAYS).state !== 'closed';
    const wait = failures ? Math.min(60_000, 5_000 * 2 ** failures) : wsLive || !open ? MARKET_REFRESH.closed : MARKET_REFRESH.open;
    pollTimer = window.setTimeout(poll, wait);
  }
}

/* ── Crypto WebSocket (Binance public market data, no key) ── */
function connectWs() {
  if (!('WebSocket' in window) || document.hidden) return;
  window.clearTimeout(wsTimer);
  try {
    ws = new WebSocket('wss://data-stream.binance.vision/stream?streams=btcusdt@miniTicker/ethusdt@miniTicker');
  } catch {
    return;
  }
  ws.onopen = () => { wsTries = 0; };
  ws.onmessage = (ev) => {
    try {
      const m = JSON.parse(ev.data).data as { s: string; c: string; o: string; E: number };
      const id = m.s === 'BTCUSDT' ? 'btc' : m.s === 'ETHUSDT' ? 'eth' : null;
      if (!id) return;
      const price = Number(m.c), open = Number(m.o);
      if (!Number.isFinite(price) || !open) return;
      wsLive = true;
      quotes.set(id, { id, price, change: price - open, changePct: ((price - open) / open) * 100, asOf: new Date(m.E).toISOString() });
      throttledPaint();
    } catch { /* ignore malformed frame */ }
  };
  ws.onclose = () => {
    ws = null;
    wsLive = false;
    paint();
    if (!document.hidden) wsTimer = window.setTimeout(connectWs, Math.min(30_000, 1000 * 2 ** wsTries++));
  };
  ws.onerror = () => ws?.close();
}

let paintQueued = false;
function throttledPaint() {
  if (paintQueued) return;
  paintQueued = true;
  window.setTimeout(() => { paintQueued = false; lastOk = Date.now(); paint(); }, 1000);
}

if (root) {
  restore();
  paint();
  poll();
  connectWs();
  window.setInterval(paint, 15_000); // re-evaluate closed/stale labels as time passes
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      window.clearTimeout(pollTimer);
      window.clearTimeout(wsTimer);
      ws?.close();
    } else {
      poll();
      connectWs();
    }
  });
  window.addEventListener('online', () => { failures = 0; poll(); connectWs(); });
}
