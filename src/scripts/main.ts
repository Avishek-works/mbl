/** Site-wide behaviour: header, menus, drawer, dialogs, reveals, pending links, analytics, live status. */
import { initConsent, paramsFrom, track } from './analytics';
import { openDialog, openMedia, toast } from './ui';

/* ── Header state ── */
const header = document.querySelector<HTMLElement>('[data-header]');
const onScroll = () => header?.setAttribute('data-state', window.scrollY > 8 ? 'scrolled' : 'top');
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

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

/* ── Typing on a small screen: tuck the bottom bar away. The form's button counts too, or the bar returns under the finger and swallows the tap ── */
const small = matchMedia('(max-width: 899px)');
document.addEventListener('focusin', (e) => {
  if (small.matches && (e.target as HTMLElement).matches('input, textarea, select, form button')) {
    document.body.classList.add('is-typing');
  }
});
document.addEventListener('focusout', () => {
  document.body.classList.remove('is-typing');
});

/* ── Bottom CTA: in-page targets scroll smoothly ── */
document.querySelector<HTMLAnchorElement>('[data-bottom-cta-link]')?.addEventListener('click', (e) => {
  const href = (e.currentTarget as HTMLAnchorElement).getAttribute('href') ?? '';
  if (!href.startsWith('#')) return;
  const el = document.getElementById(href.slice(1));
  if (!el) return;
  e.preventDefault();
  el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  history.replaceState(null, '', href);
});

initConsent();

/* ── Brand menus: desktop dropdown + drawer accordion (click / tap, keyboard friendly) ── */
const menus = document.querySelectorAll<HTMLElement>('[data-menu]');
function closeMenu(m: HTMLElement) {
  const t = m.querySelector<HTMLElement>('[data-menu-toggle]');
  t?.setAttribute('aria-expanded', 'false');
  m.querySelector<HTMLElement>('.menu')?.setAttribute('hidden', '');
  m.querySelector<HTMLElement>('.dmenu')?.classList.remove('is-open');
}
function openMenu(m: HTMLElement) {
  menus.forEach((o) => o !== m && closeMenu(o));
  m.querySelector<HTMLElement>('[data-menu-toggle]')?.setAttribute('aria-expanded', 'true');
  m.querySelector<HTMLElement>('.menu')?.removeAttribute('hidden');
  m.querySelector<HTMLElement>('.dmenu')?.classList.add('is-open');
}
menus.forEach((m) => {
  m.querySelector<HTMLElement>('[data-menu-toggle]')?.addEventListener('click', (e) => {
    e.preventDefault();
    const open = (e.currentTarget as HTMLElement).getAttribute('aria-expanded') === 'true';
    open ? closeMenu(m) : openMenu(m);
  });
});
document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  menus.forEach((m) => {
    if (!m.contains(t) || t.closest('.menu__item')) closeMenu(m);
  });
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  menus.forEach((m) => {
    if (m.querySelector('[data-menu-toggle][aria-expanded="true"]') && !m.closest('dialog')) {
      closeMenu(m);
      m.querySelector<HTMLElement>('[data-menu-toggle]')?.focus();
    }
  });
});

/* ── Desktop nav: one gold indicator that glides to the hovered / focused / active link ── */
const navList = document.querySelector<HTMLElement>('[data-nav]');
const navInd = document.querySelector<HTMLElement>('[data-nav-ind]');
if (navList && navInd) {
  const nav = navInd.parentElement!;
  const active = navList.querySelector<HTMLElement>('.nav-link[aria-current]');
  const moveTo = (el: HTMLElement | null) => {
    if (!el || !el.offsetWidth) return void (navInd.style.opacity = '0');
    const pad = parseFloat(getComputedStyle(el).paddingLeft);
    const x = el.getBoundingClientRect().left - nav.getBoundingClientRect().left + pad;
    navInd.style.transform = `translateX(${x}px) scaleX(${el.offsetWidth - pad * 2})`;
    navInd.style.opacity = '1';
  };
  const rest = () => moveTo(navList.querySelector<HTMLElement>('.nav-link[aria-expanded="true"]') ?? active);
  const follow = (e: Event) => {
    const link = (e.target as HTMLElement).closest<HTMLElement>('.nav-item')?.querySelector<HTMLElement>('.nav-link');
    if (link) moveTo(link);
  };
  navList.addEventListener('pointerover', follow);
  navList.addEventListener('focusin', follow);
  navList.addEventListener('pointerleave', rest);
  navList.addEventListener('focusout', rest);
  new ResizeObserver(rest).observe(nav);
  nav.classList.add('has-ind');
}

/* ── Brand cards: highlight follows the mouse ── */
if (matchMedia('(hover: hover)').matches) {
  document.querySelectorAll<HTMLElement>('[data-glow]').forEach((card) =>
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
    }, { passive: true }),
  );
}

/* ── Posters: open the full artwork ── */
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-poster]');
  if (b) openMedia({ kind: 'image', src: b.dataset.poster, alt: b.querySelector('img')?.alt, title: b.dataset.title });
});

/* ── Live IST clock (Asia/Kolkata, updates on the minute) ── */
const clockEl = document.querySelector<HTMLElement>('[data-clock-time]');
if (clockEl) {
  const fmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true });
  let timer: number | undefined;
  const tick = () => {
    window.clearTimeout(timer);
    const now = new Date();
    clockEl.textContent = fmt.format(now).toUpperCase();
    clockEl.setAttribute('datetime', now.toISOString());
    timer = window.setTimeout(tick, 60_000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 50);
  };
  tick();
  document.addEventListener('visibilitychange', () => !document.hidden && tick());
}
