// Small DOM helpers shared by every module.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Clone the first element of a <template id="…">. */
export function fromTemplate(id) {
  return document.getElementById(id).content.firstElementChild.cloneNode(true);
}

/** The element marked data-slot="name" inside a cloned template. */
export const slot = (root, name) => root.querySelector(`[data-slot="${name}"]`);

/** Read "a.b.c" from an object. */
export const get = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);

/**
 * Point an <img> at a photo from content.json, reserving its space and fading it in.
 * small: use the 320px thumbnail when there is one (list rows, photo strips).
 */
export function setImage(img, photo, alt = photo.alt, { small = false } = {}) {
  if (photo.w && photo.h) {
    img.width = photo.w;
    img.height = photo.h;
  }
  img.alt = alt ?? '';
  img.src = (small && photo.thumb) || photo.src;
  if (!img.complete) {
    img.classList.add('is-loading');
    const done = () => img.classList.remove('is-loading');
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
  }
  return img;
}

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
export const wideLayout = matchMedia('(min-width: 900px)');

/** Run a DOM update inside a View Transition where supported. */
export function transition(update) {
  if (!document.startViewTransition || reducedMotion.matches) {
    update();
    return Promise.resolve();
  }
  const vt = document.startViewTransition(update);
  vt.ready.catch(() => {}); // skipped (e.g. tab in background): not an error
  vt.finished.catch(() => {});
  return vt.updateCallbackDone;
}

/** Lower-case and strip accents so “cafe” matches “Café”. */
export const normalize = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

let toastTimer;
export function toast(message) {
  const el = $('.toast');
  el.textContent = message;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 1800);
}

/** Inline SVG icon from one or more path strings. */
export function icon(...paths) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}

export const ICONS = {
  external: ['M14 4h6v6', 'M20 4 10 14', 'M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5'],
  phone: ['M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2'],
  chat: ['M4 5h16v11H9l-5 4V5Z'],
  mail: ['M3 6h18v12H3z', 'm3 7 9 6 9-6'],
  images: ['M3 5h18v14H3z', 'm21 16-5-5-9 8', 'M9 10a1.5 1.5 0 1 0 0-.01'],
  copy: ['M9 9h11v11H9z', 'M5 15H4V4h11v1'],
  map: ['M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z'],
};
