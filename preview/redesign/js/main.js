// Entry point: load content.json, fill the page, and route between views.
import { $, $$, get, transition } from './dom.js';
import { onRouteChange } from './router.js';
import { Lightbox } from './lightbox.js';
import { Explorer } from './explorer.js';
import { renderGallery } from './gallery.js';
import { setUpContact, setUpLegal } from './dialogs.js';

const BASE_TITLE = document.title;

async function loadContent() {
  const res = await fetch('data/content.json');
  if (!res.ok) throw new Error(`content.json: ${res.status}`);
  return res.json();
}

function fillText(content) {
  const data = { ...content.site, footer: content.footer };
  for (const el of $$('[data-bind]')) {
    const key = el.dataset.bind;
    if (key === 'logo') {
      el.src = data.logo.src;
      continue;
    }
    const value = get(data, key);
    if (value) el.textContent = value;
  }
  const favicon = document.createElement('link');
  favicon.rel = 'icon';
  favicon.href = data.logo.src;
  document.head.append(favicon);
}

function fillStats(content) {
  const photos = new Set(content.projects.flatMap((p) => [p.hero, ...p.photos].map((x) => x.src)));
  const stats = [
    [content.projects.length, 'locations', null],
    [photos.size, 'project photos', null],
    ...content.galleries.map((g) => [g.photos.length, g.title.toLowerCase(), `#/${g.id}`]),
  ];
  $('.stats').replaceChildren(...stats.map(([n, label, href]) => {
    const li = document.createElement('li');
    const inner = href ? li.appendChild(Object.assign(document.createElement('a'), { href })) : li;
    const strong = document.createElement('strong');
    strong.textContent = n;
    const span = document.createElement('span');
    span.textContent = label;
    inner.append(strong, span);
    return li;
  }));
}

function fillFooter(content) {
  const c = content.site.contact;
  const line = $('.site-footer__contact');
  const parts = [];
  if (c.phone) parts.push(Object.assign(document.createElement('a'), { href: c.tel, textContent: c.phone }));
  if (c.line) parts.push(`LINE: ${c.line}`);
  if (c.email) parts.push(Object.assign(document.createElement('a'), { href: `mailto:${c.email}`, textContent: c.email }));
  parts.forEach((p, i) => line.append(...(i ? [' · ', p] : [p])));
  $('.site-footer__notes').replaceChildren(...content.footer.notes.map((t) => Object.assign(document.createElement('p'), { textContent: t })));
  setUpLegal(content.legal, $('.site-footer__legal'));
}

async function start() {
  let content;
  try {
    content = await loadContent();
  } catch (err) {
    console.error(err);
    $('.load-error').hidden = false;
    $$('.view').forEach((v) => { v.hidden = true; });
    return;
  }

  fillText(content);
  fillStats(content);
  fillFooter(content);
  setUpContact(content.site.contact);

  const lightbox = new Lightbox($('.lightbox'));
  const explorer = new Explorer($('[data-view="map"]'), content.projects, { lightbox });
  const galleries = new Map(content.galleries.map((g) => [g.id, g]));
  const mapView = $('[data-view="map"]');
  const galleryView = $('[data-view="gallery"]');
  const masonry = $('.masonry', galleryView);
  let lastView = null;

  // Skip link: move focus without changing the route.
  $('.skip-link').addEventListener('click', (e) => {
    e.preventDefault();
    const main = $('#main');
    main.tabIndex = -1;
    main.focus();
  });

  onRouteChange((route) => {
    const viewChanged = route.view !== lastView || (route.view === 'gallery' && route.gallery !== masonry.dataset.gallery);
    const apply = () => {
      mapView.hidden = route.view !== 'map';
      galleryView.hidden = route.view !== 'gallery';

      const navKey = route.view === 'gallery' ? route.gallery : 'map';
      $$('.site-nav a').forEach((a) => {
        a.dataset.route === navKey ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
      });

      if (route.view === 'map') {
        explorer.activate();
        explorer.show(route.project);
        const p = content.projects.find((x) => x.id === route.project);
        document.title = p ? `${p.title} · Blue C Art` : BASE_TITLE;
      } else {
        const g = galleries.get(route.gallery);
        if (masonry.dataset.gallery !== g.id) {
          renderGallery(masonry, g, lightbox);
          masonry.dataset.gallery = g.id;
          $('#gallery-title').textContent = g.title;
          $('.gallery-count', galleryView).textContent = `${g.photos.length} photographs · tap any photo to view it full screen`;
        }
        document.title = `${g.title} · Blue C Art`;
      }
      if (viewChanged && lastView !== null) scrollTo({ top: 0, behavior: 'instant' });
      lastView = route.view;
    };
    // Animate whole-page switches; project changes animate inside the panel.
    transition(apply).then(() => { if (route.view === 'map') explorer.map?.refresh(); });
  });
}

start();
