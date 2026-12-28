// Hash routes work on GitHub Pages without server rewrites.
const ROUTES = [
  [/^$/, () => ({ name: 'today' })],
  [/^today$/, () => ({ name: 'today' })],
  [/^path$/, () => ({ name: 'path', level: 'A1' })],
  [/^path\/(A1|A2|B1|B2|C1)$/, (m) => ({ name: 'path', level: m[1] })],
  [/^module\/([ABC][12]\.M\d{2})$/, (m) => ({ name: 'module', code: m[1] })],
  [/^unit\/([ABC][12]\.M\d{2}\.U\d+)$/, (m) => ({ name: 'unit', code: m[1] })],
  [/^(practice|revision|dictionary|vocabulary|library|progress|calendar|reading|marketing|music|settings)$/, (m) => ({ name: m[1] })],
];

export function currentRoute() {
  const path = decodeURIComponent(location.hash.replace(/^#\/?/, '')).replace(/\/$/, '');
  for (const [re, build] of ROUTES) {
    const m = path.match(re);
    if (m) return build(m);
  }
  return { name: 'notFound' };
}

export const href = (path) => `#/${path}`;
