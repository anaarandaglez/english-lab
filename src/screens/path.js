import { hero, esc, art } from '../ui/components.js';
import { href } from '../router.js';

const open = new Set();

export function renderPath(route, syllabus) {
  const level = syllabus.levels.find((l) => l.code === route.level);
  const unitCount = level.modules.reduce((n, m) => n + m.units.length, 0);

  return `${hero({ bg: 'var(--sky)', kicker: 'MCER · A1–C1 · todos los niveles abiertos', title: 'Learning Path', stats: [[String(level.modules.length), `módulos en ${level.code}`], [String(unitCount), 'unidades']], illustration: 'sections/path.svg' })}
  <nav class="levels" aria-label="Niveles">
    ${syllabus.levels.map((l) => `<a class="level" href="${href('path/' + l.code)}" aria-label="${l.code}, ${l.modules.length} módulos" ${l.code === level.code ? 'aria-current="page"' : ''}><b aria-hidden="true">${l.code}</b><span aria-hidden="true">${l.modules.length}<span class="level__unit"> módulos</span></span></a>`).join('')}
  </nav>
  <span class="note">Todos los niveles están abiertos. La ruta recomendada sigue el orden, pero puedes saltar.</span>
  <div class="modules">
    ${level.modules.map((m) => {
      const isOpen = open.has(m.code);
      return `<article class="module">
        <a class="module__art" href="${href('module/' + m.code)}" tabindex="-1" aria-hidden="true"><img src="${art(m.illustration)}" alt="" loading="lazy" width="400" height="300"></a>
        <div class="module__body">
          <span class="module__meta"><span>Módulo ${esc(m.code)}</span><span>${m.units.length} unidades</span></span>
          <h2 class="module__title"><a href="${href('module/' + m.code)}" style="text-decoration:none">${esc(m.title)}</a></h2>
          <button class="module__toggle" type="button" data-toggle="${m.code}" aria-expanded="${isOpen}" aria-controls="units-${m.code}">${isOpen ? 'Ocultar unidades' : `Ver ${m.units.length} unidades`}</button>
          <div class="units" id="units-${m.code}" ${isOpen ? '' : 'hidden'}>
            ${m.units.map((u) => `<a class="unit-link" href="${href('unit/' + u.code)}"><img src="${art(u.illustration)}" alt="" loading="lazy" width="64" height="48"><span class="unit-link__title">${esc(u.title)}</span><span class="unit-link__code">U${u.number}</span></a>`).join('')}
          </div>
        </div>
      </article>`;
    }).join('')}
  </div>`;
}

export function bindPath(root, rerender) {
  root.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('click', () => {
    const code = b.dataset.toggle;
    if (open.has(code)) open.delete(code); else open.add(code);
    rerender({ keepFocus: `[data-toggle="${code}"]` });
  }));
}
