/** Site-wide behaviour: header, menus, drawer, dialogs, reveals, pending links, analytics, live status. */
import { initConsent, paramsFrom, track } from './analytics';
import { openDialog, toast } from './ui';

/* ── Header state ── */
const header = document.querySelector<HTMLElement>('[data-header]');
const onScroll = () => header?.setAttribute('data-state', window.scrollY > 24 ? 'scrolled' : 'top');
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* ── Desktop dropdown menus ── */
const menus = Array.from(document.querySelectorAll<HTMLElement>('[data-menu]'));
const closeMenus = (except?: HTMLElement) =>
  menus.forEach((m) => {
    if (m === except) return;
    m.classList.remove('is-open');
    m.querySelector('[data-menu-toggle]')?.setAttribute('aria-expanded', 'false');
  });
menus.forEach((item) => {
  const btn = item.querySelector<HTMLButtonElement>('[data-menu-toggle]');
  btn?.addEventListener('click', () => {
    const open = !item.classList.contains('is-open');
    closeMenus(item);
    item.classList.toggle('is-open', open);
    btn.setAttribute('aria-expanded', String(open));
  });
  item.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && item.classList.contains('is-open')) {
      closeMenus();
      btn?.focus();
    }
  });
  item.addEventListener('focusout', (e) => {
    if (!item.contains(e.relatedTarget as Node)) closeMenus();
  });
});
document.addEventListener('click', (e) => {
  if (!(e.target as HTMLElement).closest('[data-menu]')) closeMenus();
});

/* ── Mobile drawer ── */
const drawer = document.querySelector<HTMLDialogElement>('[data-drawer]');
const drawerOpeners = document.querySelectorAll<HTMLElement>('[data-drawer-open]');
drawerOpeners.forEach((b) =>
  b.addEventListener('click', () => {
    openDialog(drawer);
    b.setAttribute('aria-expanded', 'true');
  }),
);
drawer?.addEventListener('close', () => drawerOpeners.forEach((b) => b.setAttribute('aria-expanded', 'false')));
drawer?.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  if (t.closest('[data-drawer-close]') || t.closest('a[href^="/#"], a[href^="#"]')) drawer.close();
});

/* ── Dialogs: close buttons + backdrop click ── */
document.addEventListener('click', (e) => {
  const c = (e.target as HTMLElement).closest('[data-modal-close]');
  if (c) c.closest('dialog')?.close();
});
document.querySelectorAll<HTMLDialogElement>('dialog').forEach((d) => {
  d.addEventListener('click', (e) => {
    if (e.target === d) d.close();
  });
});
const mediaModal = document.querySelector<HTMLDialogElement>('[data-media-modal]');
mediaModal?.addEventListener('close', () => mediaModal.querySelector('[data-media-stage]')?.replaceChildren());

/* ── Scroll reveals ── */
const revealables = document.querySelectorAll<HTMLElement>('[data-reveal], [data-draw], [data-reveal-group]');
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver(
    (entries) =>
      entries.forEach((en) => {
        if (en.isIntersecting) {
          en.target.classList.add('is-in');
          io.unobserve(en.target);
        }
      }),
    { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
  );
  revealables.forEach((el) => io.observe(el));
} else {
  revealables.forEach((el) => el.classList.add('is-in'));
}

/* ── Analytics delegation + pending links ── */
document.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const tracked = target.closest<HTMLElement>('[data-track]');
  if (tracked) track(tracked.dataset.track!, { ...paramsFrom(tracked), pending: tracked.hasAttribute('data-pending') || undefined });

  const pending = target.closest<HTMLElement>('[data-pending]');
  if (pending) {
    e.preventDefault();
    toast(`${pending.dataset.pending} will be published here shortly. Meanwhile, catch MBL live on YouTube.`);
  }
});

/* ── Smooth in-page scroll for [data-scroll-to] buttons ── */
document.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-scroll-to]');
  if (!btn) return;
  const el = document.getElementById(btn.dataset.scrollTo!);
  if (!el) return;
  e.preventDefault();
  el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  el.classList.remove('is-flash');
  void el.offsetWidth;
  el.classList.add('is-flash');
  history.replaceState(null, '', `#${el.id}`);
});

/* ── YouTube live status (only meaningful when configured server-side) ── */
const pill = document.querySelector<HTMLElement>('[data-live-pill]');
if (pill) {
  fetch('/api/live-status')
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (d?.live) {
        pill.classList.add('is-live');
        const t = pill.querySelector('[data-live-text]');
        if (t) t.textContent = 'Live now';
      }
    })
    .catch(() => {});
}

/* ── WhatsApp FAB: step aside while typing on small screens ── */
const fab = document.querySelector<HTMLElement>('[data-wa-fab]');
if (fab) {
  const small = matchMedia('(max-width: 720px)');
  document.addEventListener('focusin', (e) => {
    if (small.matches && (e.target as HTMLElement).matches('input, textarea, select')) fab.classList.add('is-hidden');
  });
  document.addEventListener('focusout', () => fab.classList.remove('is-hidden'));

  // Lift the button above the market strip / sticky bars while they are on screen.
  const ticker = document.querySelector('[data-ticker]');
  if (ticker && 'IntersectionObserver' in window) {
    new IntersectionObserver(([en]) => fab.classList.toggle('is-lifted', en.isIntersecting), { threshold: 0.4 }).observe(ticker);
  }
}

initConsent();
