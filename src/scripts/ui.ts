/** Shared UI helpers: toasts, media modal, success modal. */

export function toast(message: string, timeout = 5200) {
  const region = document.querySelector<HTMLElement>('[data-toasts]');
  if (!region) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  region.appendChild(el);
  setTimeout(() => {
    el.classList.add('is-out');
    setTimeout(() => el.remove(), 350);
  }, timeout);
}

export function openDialog(d: HTMLDialogElement | null) {
  if (!d) return;
  if (typeof d.showModal === 'function') d.showModal();
  else d.setAttribute('open', '');
}

export interface MediaPayload {
  kind: 'image' | 'youtube' | 'video' | 'placeholder';
  src?: string;
  id?: string;
  alt?: string;
  title?: string;
  typeLabel?: string;
  expects?: string;
}

export function openMedia(p: MediaPayload) {
  const modal = document.querySelector<HTMLDialogElement>('[data-media-modal]');
  const stage = modal?.querySelector<HTMLElement>('[data-media-stage]');
  if (!modal || !stage) return;
  stage.replaceChildren();

  if (p.kind === 'youtube' && p.id) {
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(p.id)}?autoplay=1&rel=0`;
    f.title = p.title || 'Video';
    f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
    f.allowFullscreen = true;
    stage.appendChild(f);
  } else if (p.kind === 'video' && p.src) {
    const v = document.createElement('video');
    v.src = p.src;
    v.controls = true;
    v.autoplay = true;
    v.playsInline = true;
    stage.appendChild(v);
  } else if (p.kind === 'image' && p.src) {
    const img = document.createElement('img');
    img.src = p.src;
    img.alt = p.alt || '';
    stage.appendChild(img);
  } else {
    const ph = document.createElement('div');
    ph.className = 'media-ph';
    const tag = document.createElement('span');
    tag.className = 'tag tag--sample';
    tag.textContent = 'Placeholder';
    const msg = document.createElement('p');
    msg.textContent =
      p.expects === 'video'
        ? 'This slot is ready for an MBL video. Add a YouTube ID or video file for this item in src/data/highlights.ts.'
        : 'This slot is ready for a real MBL photo or poster. Add the image for this item in src/data/highlights.ts.';
    ph.append(tag, msg);
    stage.appendChild(ph);
  }

  modal.querySelector<HTMLElement>('[data-media-type]')!.textContent = p.typeLabel ?? '';
  modal.querySelector<HTMLElement>('[data-media-title]')!.textContent = p.title ?? '';
  openDialog(modal);
}

/** `action` adds a main button (e.g. a VIP invite) in place of the community link. */
export function openSuccess(title: string, message: string, reference?: string, action?: { label: string; href: string }) {
  const modal = document.querySelector<HTMLDialogElement>('[data-success-modal]');
  if (!modal) return;
  modal.querySelector<HTMLElement>('[data-success-title]')!.textContent = title;
  modal.querySelector<HTMLElement>('[data-success-message]')!.textContent = message;
  const ref = modal.querySelector<HTMLElement>('[data-success-ref]')!;
  ref.hidden = !reference;
  if (reference) modal.querySelector<HTMLElement>('[data-success-ref-value]')!.textContent = reference;
  const link = modal.querySelector<HTMLAnchorElement>('[data-success-action]')!;
  link.hidden = !action;
  if (action) {
    link.href = action.href;
    link.querySelector('span')!.textContent = action.label;
  }
  modal.querySelector<HTMLElement>('[data-success-community]')!.hidden = !!action;
  const done = modal.querySelector<HTMLElement>('[data-modal-close]')!;
  done.classList.toggle('btn--primary', !action);
  done.classList.toggle('btn--ghost', !!action);
  openDialog(modal);
}
