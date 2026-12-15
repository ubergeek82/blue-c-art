// Leaflet map: themed numbered pins, clustering for crowded areas (Phuket),
// and highlight/fly-to that stays in sync with the location list.
import { reducedMotion } from './dom.js';

const TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';
const ATTRIBUTION = 'Tiles © Esri — HERE, Garmin, USGS and contributors';

export class ProjectMap {
  /** Throws if Leaflet didn't load (e.g. CDN blocked); callers show a fallback. */
  constructor(el, projects, { onSelect }) {
    const L = window.L;
    if (!L) throw new Error('Leaflet unavailable');
    this.L = L;
    this.map = L.map(el, { zoomSnap: 0.5, worldCopyJump: false });
    L.tileLayer(TILES, { attribution: ATTRIBUTION, maxZoom: 18 }).addTo(this.map);

    this.group = L.markerClusterGroup
      ? L.markerClusterGroup({
          showCoverageOnHover: false,
          maxClusterRadius: 42,
          disableClusteringAtZoom: 15, // selecting a pin never zooms in further than street level
          spiderfyOnMaxZoom: true,
          iconCreateFunction: (cluster) => {
            const n = cluster.getChildCount();
            const size = n < 5 ? 38 : n < 10 ? 44 : 50;
            return L.divIcon({ html: `<span class="cluster">${n}</span>`, className: 'cluster-icon', iconSize: [size, size] });
          },
        })
      : L.featureGroup(); // plugin failed to load: plain pins still work
    this.group.addTo(this.map);

    this.markers = new Map();
    for (const p of projects) {
      const icon = L.divIcon({
        className: 'pin-icon',
        html: `<span class="pin${p.pinNote ? ' pin--approx' : ''}"><span>${Number(p.number) || ''}</span></span>`,
        iconSize: [34, 34],
        iconAnchor: [17, 42],
        tooltipAnchor: [0, -40],
      });
      const marker = L.marker(p.coords, { icon, alt: p.title, riseOnHover: true, keyboard: true });
      marker.bindTooltip(p.title, { direction: 'top' });
      marker.on('click', () => onSelect(p.id));
      // Leaflet rebuilds the pin's classes when clustering re-adds it; restore the highlight.
      marker.on('add', () => marker.getElement()?.classList.toggle('is-active', this.active === p.id));
      this.markers.set(p.id, marker);
    }
    this.visible = [...this.markers.keys()];
    this.group.addLayers ? this.group.addLayers([...this.markers.values()]) : this.markers.forEach((m) => m.addTo(this.group));
    this.overview(false);
  }

  get animate() { return !reducedMotion.matches; }

  bounds(ids = this.visible) {
    return this.L.latLngBounds(ids.map((id) => this.markers.get(id).getLatLng()));
  }

  overview(animate = this.animate) {
    if (!this.visible.length) return;
    this.map.fitBounds(this.bounds(), { padding: [48, 48], maxZoom: 12, animate });
  }

  /** Show only these projects (search results). */
  setVisible(ids) {
    this.visible = ids;
    this.group.clearLayers();
    const layers = ids.map((id) => this.markers.get(id));
    this.group.addLayers ? this.group.addLayers(layers) : layers.forEach((m) => m.addTo(this.group));
  }

  focus(id) {
    const marker = this.markers.get(id);
    if (!marker) return;
    this.setActive(id);
    const target = marker.getLatLng();
    const zoom = Math.max(this.map.getZoom(), 13);
    const reveal = () => this.setActive(id);
    if (this.group.zoomToShowLayer && !this.map.getBounds().pad(-0.1).contains(target)) {
      this.map.flyTo(target, zoom, { animate: this.animate, duration: 0.8 });
      this.map.once('moveend', () => this.group.zoomToShowLayer(marker, reveal));
    } else if (this.group.zoomToShowLayer) {
      this.group.zoomToShowLayer(marker, () => {
        this.map.panTo(target, { animate: this.animate });
        reveal();
      });
    } else {
      this.map.flyTo(target, zoom, { animate: this.animate });
    }
  }

  setActive(id) {
    this.active = id;
    for (const [key, m] of this.markers) m.getElement()?.classList.toggle('is-active', key === id);
  }

  clearActive() { this.setActive(null); }

  hover(id, on) {
    this.markers.get(id)?.getElement()?.classList.toggle('is-hover', on);
  }

  refresh() { this.map.invalidateSize(); }
}
