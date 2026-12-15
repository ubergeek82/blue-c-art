// Full-screen photo viewer: keyboard arrows, swipe, thumbnail strip, and
// progressive loading (shows the page-sized photo at once, swaps in the
// full-size one when it arrives).
import { $, setImage } from './dom.js';

export class Lightbox {
  constructor(dialog) {
    this.dialog = dialog;
    this.img = $('.lightbox__img', dialog);
    this.stage = $('.lightbox__stage', dialog);
    this.title = $('.lightbox__title', dialog);
    this.sub = $('.lightbox__sub', dialog);
    this.count = $('.lightbox__count', dialog);
    this.thumbs = $('.lightbox__thumbs', dialog);
    this.photos = [];
    this.index = 0;

    $('.lightbox__prev', dialog).addEventListener('click', () => this.step(-1));
    $('.lightbox__next', dialog).addEventListener('click', () => this.step(1));
    $('.lightbox__close', dialog).addEventListener('click', () => this.close());
    dialog.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') this.step(-1);
      if (e.key === 'ArrowRight') this.step(1);
    });
    dialog.addEventListener('close', () => {
      this.img.removeAttribute('src');
      this.opener?.focus({ preventScroll: true });
    });
    // Click on the dark area around the photo closes.
    this.stage.addEventListener('click', (e) => { if (e.target === this.stage) this.close(); });
    this.#enableSwipe();
  }

  /**
   * @param photos   [{src, full?, alt, w?, h?}]
   * @param index    photo to start on
   * @param caption  (photo, i) => ({title, sub})
   */
  open(photos, index = 0, caption = (p) => ({ title: p.alt, sub: '' })) {
    this.photos = photos;
    this.caption = caption;
    this.opener = document.activeElement;
    this.dialog.classList.toggle('is-single', photos.length < 2);
    this.thumbs.replaceChildren(...photos.map((p, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', `Photo ${i + 1}`);
      b.addEventListener('click', () => this.show(i));
      const img = document.createElement('img');
      img.loading = 'lazy';
      img.decoding = 'async';
      setImage(img, p, '', { small: true });
      b.append(img);
      li.append(b);
      return li;
    }));
    if (!this.dialog.open) this.dialog.showModal();
    this.show(index);
  }

  close() { this.dialog.close(); }

  step(delta) {
    const n = this.photos.length;
    if (n > 1) this.show((this.index + delta + n) % n);
  }

  show(i) {
    this.index = i;
    const photo = this.photos[i];
    const { title, sub } = this.caption(photo, i);
    this.title.textContent = title;
    this.sub.textContent = sub;
    this.count.textContent = this.photos.length > 1 ? `${i + 1} / ${this.photos.length}` : '';
    this.img.alt = photo.alt || title;

    // Page-sized version is usually cached already, so show it immediately…
    this.img.removeAttribute('width');
    this.img.removeAttribute('height');
    this.img.src = photo.src;
    // …then upgrade to the full-size photo.
    if (photo.full) {
      this.dialog.classList.add('is-loading');
      const full = new Image();
      full.decoding = 'async';
      full.onload = full.onerror = () => {
        if (this.photos[this.index] !== photo) return;
        if (full.naturalWidth) this.img.src = photo.full;
        this.dialog.classList.remove('is-loading');
      };
      full.src = photo.full;
    }
    this.#preload(i + 1);
    this.#preload(i - 1);

    [...this.thumbs.querySelectorAll('button')].forEach((b, j) => {
      b.setAttribute('aria-current', String(j === i));
      if (j === i) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    });
  }

  #preload(i) {
    const n = this.photos.length;
    const p = this.photos[(i + n) % n];
    if (n > 1 && p?.full) new Image().src = p.full;
  }

  #enableSwipe() {
    let start = null;
    this.stage.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') start = { x: e.clientX, y: e.clientY };
    });
    this.stage.addEventListener('pointerup', (e) => {
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      start = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) this.step(dx < 0 ? 1 : -1);
    });
    this.stage.addEventListener('pointercancel', () => { start = null; });
  }
}
