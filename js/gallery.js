// Home Murals / Portraits: masonry grid of tiles that open the lightbox.
import { $, fromTemplate, setImage } from './dom.js';

// Captions like "Portrait 12" add nothing, so they're not shown on tiles.
const isGeneric = (alt) => /^portrait\s+\d+$/i.test(alt.trim());

export function renderGallery(container, gallery, lightbox) {
  const caption = (photo) => ({
    title: isGeneric(photo.alt) ? gallery.title : photo.alt,
    sub: isGeneric(photo.alt) ? '' : gallery.title,
  });
  container.replaceChildren(...gallery.photos.map((photo, i) => {
    const tile = fromTemplate('tpl-tile');
    const btn = $('.tile__btn', tile);
    setImage($('img', tile), photo, ''); // the button's label describes it
    $('.tile__caption', tile).textContent = isGeneric(photo.alt) ? '' : photo.alt;
    btn.setAttribute('aria-label', `View ${photo.alt}`);
    btn.addEventListener('click', () => lightbox.open(gallery.photos, i, caption));
    return tile;
  }));
}
