/**
 * Market strip.
 *  • Polls /api/market (server proxy: no keys in the browser).
 *  • Upgrades BTC/ETH to Binance's public WebSocket, reconnecting with back-off.
 *  • Keeps the last good snapshot in localStorage so a failed request never blanks the strip.
 *  • Each asset is labelled on its own: LIVE / DELAYED / CLOSE <date> / STALE.
 *    Indian indices outside market hours show the last close the feed returned, tagged CLOSE.
 *    An asset with no real value is hidden — never a dash, never a made-up number.
 *  • Continuous right→left scroll (rAF + transform). The list is cloned until it overfills the
 *    viewport, so the loop never shows a gap; the offset wraps by exactly one list width.
 */
import { MARKET_HOLIDAYS, MARKET_HOURS, MARKET_REFRESH, MARKET_SYMBOLS, STALE_AFTER, type MarketGroup } from '../config/market';
import { direction, formatPct, formatPrice } from '../lib/market/format';
import { goldOpen, indianSession } from '../lib/market/session';

interface Q { id: string; price: number | null; change: number | null; changePct: number | null; asOf: string | null }
interface G { group: MarketGroup; source: string; kind: 'live' | 'delayed' | 'unavailable'; marketOpen: boolean; stale: boolean }
interface Payload { quotes: Q[]; groups: G[] }

const root = document.querySelector<HTMLElement>('[data-ticker]');
const KEY = 'mbl-market-v1';
const quotes = new Map<string, Q>();
const groups = new Map<MarketGroup, G>();
let failures = 0;
let answered = false; // at least one API response (or restored snapshot) seen
let ws: WebSocket | null = null;
let wsLive = false;
let wsTimer: number | undefined;
let wsTries = 0;
let pollTimer: number | undefined;

const dayFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' });
const closeLabel = (asOf: string | null) => (asOf ? `Close · ${dayFmt.format(new Date(asOf))}` : 'Close');

function noteFor(sym: (typeof MARKET_SYMBOLS)[number], q: Q): { kind: string; text: string } {
  const now = new Date();
  const age = q.asOf ? now.getTime() - new Date(q.asOf).getTime() : Infinity;
  const g = groups.get(sym.group);
  const offline = failures >= 2;

  if (sym.group === 'crypto') {
    if (wsLive) return { kind: 'live', text: 'Live' };
    if (offline || age > STALE_AFTER.crypto || g?.stale) return { kind: 'stale', text: 'Stale' };
    return { kind: 'live', text: 'Live' };
  }
  if (sym.group === 'gold') {
    if (!(g?.marketOpen ?? goldOpen(now))) return { kind: 'closed', text: closeLabel(q.asOf) };
    if (offline || g?.stale || age > STALE_AFTER.gold) return { kind: 'stale', text: 'Stale' };
    return { kind: 'live', text: 'Live' };
  }
  // Indian indices: outside the session the value IS the last close.
  const s = indianSession(now, MARKET_HOURS, MARKET_HOLIDAYS);
  if (s.state !== 'open') return { kind: 'closed', text: closeLabel(q.asOf) };
  if (offline || g?.stale || age > STALE_AFTER.india) return { kind: 'stale', text: 'Stale' };
  return g?.kind === 'delayed' ? { kind: 'delayed', text: 'Delayed' } : { kind: 'live', text: 'Live' };
}

function paint() {
  if (!root) return;
  for (const sym of MARKET_SYMBOLS) {
    const q = quotes.get(sym.id);
    const has = q?.price != null;
    const n = has ? noteFor(sym, q!) : null;
    root.querySelectorAll<HTMLElement>(`[data-quote="${sym.id}"]`).forEach((node) => {
      // Before the first answer keep a neutral placeholder; afterwards hide assets with no real value.
      node.hidden = !has && answered;
      if (!has) return;
      const priceEl = node.querySelector<HTMLElement>('[data-price]')!;
      const priceText = formatPrice(q!.price, sym.dp, sym.currency);
      // Brief green / red flash when a price really moves (never on first fill)
      delete node.dataset.tick;
      const before = Number(node.dataset.last);
      if (node.dataset.last && priceEl.textContent !== priceText) {
        void node.offsetWidth; // restart the animation
        node.dataset.tick = q!.price! > before ? 'up' : 'down';
      }
      node.dataset.last = String(q!.price);
      priceEl.textContent = priceText;
      const chg = node.querySelector<HTMLElement>('[data-chg]')!;
      chg.hidden = q!.changePct == null;
      if (q!.changePct != null) node.querySelector('[data-pct]')!.textContent = formatPct(q!.changePct);
      node.dataset.dir = q!.changePct == null ? 'none' : direction(q!.changePct);
      node.dataset.noteKind = n!.kind;
      node.querySelector('[data-note]')!.textContent = n!.text;
    });
  }
  root.dataset.state = failures >= 2 ? 'offline' : wsLive ? 'live' : answered ? 'polling' : 'loading';
  marquee.measure();
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ quotes: [...quotes.values()], groups: [...groups.values()] }));
  } catch { /* private mode */ }
}

function restore() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const d = JSON.parse(raw) as { quotes: Q[]; groups: G[] };
    d.quotes.forEach((q) => q.price != null && quotes.set(q.id, q));
    d.groups.forEach((g) => groups.set(g.group, g));
  } catch { /* ignore */ }
}

function apply(d: Payload) {
  for (const q of d.quotes) {
    if (q.price === null) continue; // never overwrite a good value with a blank
    if (wsLive && (q.id === 'btc' || q.id === 'eth')) continue; // WebSocket is fresher
    quotes.set(q.id, q);
  }
  d.groups.forEach((g) => groups.set(g.group, g));
  failures = 0;
  answered = true;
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
    answered = true;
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
  window.setTimeout(() => { paintQueued = false; paint(); }, 1000);
}

/* ── Continuous right→left marquee ── */
const marquee = (() => {
  const viewport = root?.querySelector<HTMLElement>('[data-ticker-viewport]');
  const track = root?.querySelector<HTMLElement>('[data-ticker-track]');
  const list = root?.querySelector<HTMLElement>('[data-ticker-list]');
  const toggle = root?.querySelector<HTMLButtonElement>('[data-ticker-toggle]');
  const toggleLabel = root?.querySelector<HTMLElement>('[data-ticker-toggle-label]');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const SPEED = 38; // px per second — steady, readable

  let width = 0; // width of one list
  let offset = 0;
  let last = 0;
  let raf = 0;
  let hover = false, focus = false, touch = false, stopped = false;
  let touchTimer: number | undefined;

  const enabled = () => !!(root && viewport && track && list) && !reduce.matches;

  function syncClones() {
    if (!track || !list || !viewport) return;
    const clones = [...track.querySelectorAll<HTMLElement>('[data-ticker-clone]')];
    if (!enabled()) { clones.forEach((c) => c.remove()); return; }
    const need = width > 0 ? Math.ceil(viewport.clientWidth / width) + 1 : 0;
    // refresh every clone from the live list so prices stay in step
    clones.forEach((c) => c.remove());
    for (let i = 0; i < need; i++) {
      const c = list.cloneNode(true) as HTMLElement;
      c.removeAttribute('data-ticker-list');
      c.setAttribute('data-ticker-clone', '');
      c.setAttribute('aria-hidden', 'true');
      c.inert = true;
      track.appendChild(c);
    }
  }

  function measure() {
    if (!list) return;
    const w = list.getBoundingClientRect().width;
    const changed = Math.abs(w - width) > 0.5;
    width = w;
    if (changed || !track!.querySelector('[data-ticker-clone]')) syncClones();
    else {
      // same geometry: copy fresh content into clones without rebuilding
      track!.querySelectorAll<HTMLElement>('[data-ticker-clone]').forEach((c) => { c.innerHTML = list.innerHTML; });
    }
    if (width > 0) offset = ((offset % width) - width) % width; // keep offset inside (-width, 0]
    start();
  }

  const paused = () => hover || focus || touch || stopped || document.hidden;

  function frame(t: number) {
    raf = 0;
    if (!enabled() || width <= 0) return;
    const dt = last ? Math.min(64, t - last) : 0;
    last = t;
    if (!paused()) {
      offset -= (SPEED * dt) / 1000;
      if (offset <= -width) offset += width;
      track!.style.transform = `translate3d(${offset.toFixed(2)}px,0,0)`;
    }
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (!root) return;
    const on = enabled();
    root.dataset.motion = on ? 'on' : 'off';
    if (toggle) toggle.hidden = !on;
    if (!on) {
      cancelAnimationFrame(raf);
      raf = 0;
      if (track) track.style.transform = '';
      return;
    }
    if (!raf) { last = 0; raf = requestAnimationFrame(frame); }
  }

  if (root && viewport) {
    viewport.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hover = true; });
    viewport.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hover = false; });
    viewport.addEventListener('focusin', () => (focus = true));
    viewport.addEventListener('focusout', () => (focus = false));
    // Touch: hold to read; resumes shortly after the finger lifts.
    viewport.addEventListener('touchstart', () => { touch = true; window.clearTimeout(touchTimer); }, { passive: true });
    const release = () => { window.clearTimeout(touchTimer); touchTimer = window.setTimeout(() => (touch = false), 2500); };
    viewport.addEventListener('touchend', release, { passive: true });
    viewport.addEventListener('touchcancel', release, { passive: true });
    toggle?.addEventListener('click', () => {
      stopped = !stopped;
      toggle.setAttribute('aria-pressed', String(stopped));
      if (toggleLabel) toggleLabel.textContent = stopped ? 'Play price ticker' : 'Pause price ticker';
    });
    reduce.addEventListener('change', () => { syncClones(); start(); });
    new ResizeObserver(() => measure()).observe(viewport);
  }

  return { measure };
})();

if (root) {
  restore();
  if (quotes.size) answered = true;
  paint();
  poll();
  connectWs();
  window.setInterval(paint, 30_000); // re-evaluate Live / Close / Stale labels as time passes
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
