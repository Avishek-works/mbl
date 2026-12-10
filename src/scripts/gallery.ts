/** Highlights gallery: horizontal track controls, "view all" grid toggle, media lightbox. */
import { openMedia, type MediaPayload } from './ui';

document.querySelectorAll<HTMLElement>('[data-gallery]').forEach((root) => {
  const track = root.querySelector<HTMLElement>('[data-gallery-track]')!;
  const prev = root.querySelector<HTMLButtonElement>('[data-gallery-prev]');
  const next = root.querySelector<HTMLButtonElement>('[data-gallery-next]');
  const toggle = root.querySelector<HTMLButtonElement>('[data-gallery-toggle]');

  const update = () => {
    const max = track.scrollWidth - track.clientWidth - 2;
    if (prev) prev.disabled = track.scrollLeft <= 2;
    if (next) next.disabled = track.scrollLeft >= max;
  };
  const step = () => Math.max(track.clientWidth * 0.75, 280);
  prev?.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: 'smooth' }));
  next?.addEventListener('click', () => track.scrollBy({ left: step(), behavior: 'smooth' }));
  track.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();

  toggle?.addEventListener('click', () => {
    const grid = !root.classList.contains('is-grid');
    root.classList.toggle('is-grid', grid);
    toggle.setAttribute('aria-expanded', String(grid));
    toggle.querySelector('span')!.textContent = grid ? 'Show less' : toggle.dataset.label!;
    root.querySelectorAll<HTMLElement>('[data-extra]').forEach((el) => (el.hidden = !grid));
    if (!grid) root.scrollIntoView({ block: 'start' });
    track.scrollLeft = 0;
    update();
  });

  root.addEventListener('click', (e) => {
    const tile = (e.target as HTMLElement).closest<HTMLElement>('[data-media]');
    if (!tile) return;
    const d = tile.dataset;
    openMedia({
      kind: (d.media as MediaPayload['kind']) ?? 'placeholder',
      src: d.src,
      id: d.videoId,
      alt: d.alt,
      title: d.title,
      typeLabel: d.typeLabel,
      expects: d.expects,
    });
  });
});
