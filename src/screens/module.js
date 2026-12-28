import { hero, stateCard, esc, art } from '../ui/components.js';
import { href } from '../router.js';

const crumbs = (items) => `<nav class="breadcrumbs" aria-label="Ruta">${items.map(([label, to]) => (to ? `<a href="${href(to)}">${esc(label)}</a>` : `<span aria-current="page">${esc(label)}</span>`)).join('<span aria-hidden="true">/</span>')}</nav>`;

export function renderModule(route, syllabus) {
  const m = syllabus.modules.get(route.code);
  if (!m) return null;
  return `${crumbs([['Learning Path', 'path/' + m.level], [m.code]])}
  ${hero({ bg: 'var(--mint)', kicker: `${m.level} · Módulo ${m.number}`, title: m.title, stats: [[String(m.units.length), 'unidades']], illustration: m.illustration })}
  <div class="section-head"><h2>Unidades</h2><span>${m.units.length} unidades</span></div>
  <div class="unit-grid">
    ${m.units.map((u) => `<a class="unit-card" href="${href('unit/' + u.code)}"><img src="${art(u.illustration)}" alt="" loading="lazy" width="400" height="300"><span><small>${esc(u.code)}</small><b>${esc(u.title)}</b></span></a>`).join('')}
  </div>`;
}

export function renderUnit(route, syllabus) {
  const u = syllabus.units.get(route.code);
  if (!u) return null;
  const m = syllabus.modules.get(u.module);
  const i = m.units.findIndex((x) => x.code === u.code);
  const prev = m.units[i - 1], next = m.units[i + 1];
  return `${crumbs([['Learning Path', 'path/' + u.level], [m.code, 'module/' + m.code], [`U${u.number}`]])}
  ${hero({ bg: 'var(--lilac)', kicker: `${u.code} · ${m.title}`, title: u.title, illustration: u.illustration })}
  <div id="lesson" data-unit="${esc(u.code)}"></div>
  <div data-lesson-placeholder hidden>${stateCard({
    tag: 'MVP 5',
    title: 'La lección de esta unidad llega en el MVP 5',
    text: 'Aquí irán la explicación breve, los ejercicios con corrección explicada y el apartado «Saber más», que es opcional.',
  })}</div>
  <div class="panels">
    ${prev ? `<a class="btn-secondary" href="${href('unit/' + prev.code)}">← U${prev.number} · ${esc(prev.title)}</a>` : ''}
    ${next ? `<a class="btn-secondary" href="${href('unit/' + next.code)}" style="margin-left:auto">U${next.number} · ${esc(next.title)} →</a>` : ''}
  </div>`;
}
