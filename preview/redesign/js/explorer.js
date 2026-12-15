// The map view's side panel: searchable location list <-> project detail,
// kept in sync with the map (hover highlights pins, selecting flies to them).
import { $, $$, fromTemplate, slot, setImage, normalize, icon, ICONS, wideLayout, reducedMotion } from './dom.js';
import { projectHref } from './router.js';
import { ProjectMap } from './map.js';

const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export class Explorer {
  constructor(root, projects, { lightbox }) {
    this.root = root;
    this.projects = projects;
    this.byId = new Map(projects.map((p) => [p.id, p]));
    this.lightbox = lightbox;
    this.listView = $('[data-panel="list"]', root);
    this.detailView = $('[data-panel="detail"]', root);
    this.list = $('.project-list', root);
    this.search = $('.search__input', root);
    this.countEl = $('.result-count', root);
    this.empty = $('.empty', root);
    this.resetBtn = $('.map-reset', root);
    this.current = null;
    this.visible = projects.map((p) => p.id);

    this.#renderList();
    this.search.addEventListener('input', () => this.#filter(this.search.value));
    this.resetBtn.addEventListener('click', () => this.map?.overview());

    document.addEventListener('keydown', (e) => {
      const typing = e.target.closest('input, textarea, [contenteditable]');
      if (document.querySelector('dialog[open]') || this.root.closest('[hidden]')) return;
      if (e.key === '/' && !typing) {
        e.preventDefault();
        if (this.current) location.hash = '#/';
        this.search.focus();
      }
      if (e.key === 'Escape' && this.current && !typing) location.hash = '#/';
    });
  }

  /** Called when the map view becomes visible. Builds the map on first use. */
  activate() {
    if (!this.map && !this.mapFailed) {
      try {
        this.map = new ProjectMap($('#map', this.root), this.projects, {
          onSelect: (id) => { location.hash = projectHref(id); },
        });
        this.resetBtn.hidden = false;
      } catch {
        this.mapFailed = true;
        $('.map-fallback', this.root).hidden = false;
      }
    }
    this.map?.refresh();
  }

  /** Show the list (id = null) or one project's detail. */
  show(id) {
    const project = id && this.byId.get(id);
    if (!project) return this.#showList();
    this.#showDetail(project);
  }

  // ------------------------------------------------------------------ list

  #renderList() {
    this.items = new Map();
    for (const p of this.projects) {
      const li = fromTemplate('tpl-project-item');
      const a = $('.project-item', li);
      a.href = projectHref(p.id);
      setImage($('img', li), p.hero, '', { small: true });
      slot(li, 'number').textContent = p.number;
      slot(li, 'area').textContent = p.area;
      slot(li, 'title').textContent = p.title;
      slot(li, 'subtitle').textContent = p.subtitle;
      slot(li, 'count').textContent = `${p.photos.length} photo${p.photos.length === 1 ? '' : 's'}`;
      if (p.pinNote) {
        const chip = slot(li, 'approx');
        chip.hidden = false;
        chip.textContent = capitalize(p.pinNote);
      }
      a.addEventListener('pointerenter', () => this.map?.hover(p.id, true));
      a.addEventListener('pointerleave', () => this.map?.hover(p.id, false));
      a.addEventListener('focus', () => this.map?.hover(p.id, true));
      a.addEventListener('blur', () => this.map?.hover(p.id, false));
      this.items.set(p.id, li);
      this.list.append(li);
    }
    this.haystack = new Map(this.projects.map((p) => [
      p.id, normalize([p.title, p.subtitle, p.area, p.location, p.number].join(' ')),
    ]));
    this.#updateCount();
  }

  #filter(query) {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    this.visible = this.projects
      .filter((p) => words.every((w) => this.haystack.get(p.id).includes(w)))
      .map((p) => p.id);
    const shown = new Set(this.visible);
    for (const [id, li] of this.items) li.hidden = !shown.has(id);
    this.empty.hidden = this.visible.length > 0;
    this.#updateCount(words.length > 0);
    this.listView.scrollTop = 0;

    if (this.map) {
      this.map.setVisible(this.visible);
      clearTimeout(this.fitTimer);
      this.fitTimer = setTimeout(() => this.map.overview(), 300); // wait for typing to pause
    }
  }

  #updateCount(filtered = false) {
    const total = this.projects.length;
    this.countEl.textContent = filtered
      ? `${this.visible.length} of ${total} locations`
      : `${total} locations · tap one to explore`;
  }

  #showList() {
    if (!this.current) return;
    const previous = this.current;
    this.current = null;
    this.detailView.hidden = true;
    this.listView.hidden = false;
    this.listView.scrollTop = this.listScroll ?? 0;
    for (const [id, li] of this.items) $('.project-item', li).removeAttribute('aria-current');
    this.map?.clearActive();
    // Return focus to where the visitor was in the list.
    const item = this.items.get(previous);
    if (item && !item.hidden) $('.project-item', item).focus({ preventScroll: true });
    if (wideLayout.matches) item?.scrollIntoView({ block: 'nearest' });
  }

  // ---------------------------------------------------------------- detail

  #showDetail(p) {
    if (!this.current) this.listScroll = this.listView.scrollTop;
    this.current = p.id;

    const el = fromTemplate('tpl-project-detail');
    const index = this.projects.indexOf(p);
    const prev = this.projects[index - 1];
    const next = this.projects[index + 1];
    for (const [name, target] of [['prev', prev], ['next', next]]) {
      const a = slot(el, name);
      if (target) {
        a.href = projectHref(target.id);
        a.title = target.title;
      } else {
        a.setAttribute('aria-disabled', 'true');
      }
    }

    const caption = (photo) => ({ title: p.title, sub: photo.alt });
    const hero = $('.detail__hero', el);
    if (p.hero.fit) hero.style.setProperty('--hero-fit', p.hero.fit);
    if (p.hero.bg) hero.style.setProperty('--hero-bg', p.hero.bg);
    setImage($('img', hero), p.hero);
    hero.setAttribute('aria-label', `View ${p.photos.length} photo${p.photos.length === 1 ? '' : 's'} of ${p.title}`);
    hero.addEventListener('click', () => this.lightbox.open(p.photos, 0, caption));

    slot(el, 'number').textContent = p.number;
    slot(el, 'area').textContent = p.area;
    slot(el, 'title').textContent = p.title;
    slot(el, 'subtitle').textContent = p.subtitle;
    slot(el, 'location').textContent = p.location;
    if (p.notes.length) {
      const note = slot(el, 'notes');
      note.hidden = false;
      note.textContent = p.notes.join(' ');
    }

    const photos = $('.detail__photos', el);
    if (p.photos.length > 1) {
      photos.append(...p.photos.map((photo, i) => {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('aria-label', `View photo ${i + 1}: ${photo.alt}`);
        b.addEventListener('click', () => this.lightbox.open(p.photos, i, caption));
        const img = document.createElement('img');
        img.loading = 'lazy';
        img.decoding = 'async';
        b.append(setImage(img, photo, '', { small: true }));
        li.append(b);
        return li;
      }));
    } else {
      photos.remove();
    }

    const links = $('.detail__links', el);
    for (const link of p.links) {
      const a = document.createElement('a');
      a.className = link.primary ? 'btn' : 'btn btn--soft';
      a.href = link.href;
      a.target = '_blank';
      a.rel = 'noopener';
      a.append(link.label, icon(...ICONS.external));
      links.append(a);
    }
    if (!p.links.length) links.remove();

    this.detailView.replaceChildren(el);
    this.detailView.scrollTop = 0;
    this.listView.hidden = true;
    this.detailView.hidden = false;

    for (const [id, li] of this.items) {
      const a = $('.project-item', li);
      id === p.id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
    }
    this.map?.focus(p.id);

    // Move focus to the heading for screen readers / keyboard users; on
    // small screens also bring the panel (below the map) into view.
    const title = slot(el, 'title');
    title.focus({ preventScroll: true });
    if (!wideLayout.matches) {
      this.root.querySelector('.explorer__panel')
        .scrollIntoView({ block: 'start', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    }
  }
}
