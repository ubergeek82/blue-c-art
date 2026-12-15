// Hash routes, so every view and project has a shareable link and Back works:
//   #/                   map with the location list
//   #/project/<id>       map with one project open
//   #/home-murals        gallery
//   #/portraits          gallery

export const GALLERIES = ['home-murals', 'portraits'];

export function parseRoute(hash = location.hash) {
  const [first, second] = hash.replace(/^#\/?/, '').split('/');
  if (first === 'project' && second) return { view: 'map', project: decodeURIComponent(second) };
  if (GALLERIES.includes(first)) return { view: 'gallery', gallery: first };
  return { view: 'map', project: null };
}

export const projectHref = (id) => `#/project/${encodeURIComponent(id)}`;

export function onRouteChange(handler) {
  addEventListener('hashchange', () => handler(parseRoute()));
  handler(parseRoute());
}
