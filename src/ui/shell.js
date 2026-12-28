import { SECTIONS, GROUPS, PRIMARY } from '../data/sections.js';
import { icon } from './icons.js';
import { href } from '../router.js';
import { esc } from './components.js';

// Which navigation entry is "current" for each route.
export function navKey(route) {
  if (route.name === 'module' || route.name === 'unit') return 'path';
  return route.name;
}

const link = (key, cls, inner) => `<a class="${cls}" href="${href(key)}" data-nav="${key}">${inner}</a>`;

export function renderShell() {
  const sidebar = `<nav class="sidebar" aria-label="Secciones de English Lab">
    <a class="sidebar__brand" href="${href('today')}"><strong>English Lab</strong><span>British English · A1–C1</span></a>
    ${GROUPS.map(([title, keys]) => `<div class="sidebar__group"><span class="sidebar__group-title">${esc(title)}</span>
      ${keys.map((k) => link(k, 'sidebar__link', `${icon(k)}<span class="label">${esc(SECTIONS[k].nav || SECTIONS[k].title)}</span><span class="sidebar__dot" style="background:${SECTIONS[k].color}"></span>`)).join('')}
    </div>`).join('')}
    <div class="sidebar__footer">${link('settings', 'sidebar__link', `${icon('settings')}<span class="label">Ajustes</span>`)}</div>
  </nav>`;

  const rail = `<nav class="rail" aria-label="Navegación principal">
    <a class="rail__brand" href="${href('today')}" aria-label="English Lab, Today"><img src="./brand/logo.png" alt="" width="36" height="36"></a>
    ${PRIMARY.map((k) => link(k, 'rail__link', `${icon(k)}<span>${esc(SECTIONS[k].short)}</span>`)).join('')}
    <button class="rail__more" type="button" data-open-menu aria-expanded="false" aria-controls="menu">${icon('more')}<span>Todo</span></button>
  </nav>`;

  const tabbar = `<nav class="tabbar" aria-label="Navegación principal">
    ${PRIMARY.map((k) => link(k, 'tabbar__item', `${icon(k)}<span>${esc(SECTIONS[k].short)}</span>`)).join('')}
    <button class="tabbar__item" type="button" data-open-menu aria-expanded="false" aria-controls="menu">${icon('more')}<span>Todo</span></button>
  </nav>`;

  return `<a class="skip-link" href="#main">Saltar al contenido</a>
  <div class="app">
    ${sidebar}${rail}
    <main class="main" id="main">
      <div class="main__inner">
        <div class="topbar">
          <a class="topbar__brand" href="${href('today')}">English Lab</a>
          <a class="search-trigger" href="${href('dictionary')}">${icon('search', 18)}<span>Buscar en Dictionary</span></a>
        </div>
        <div id="screen" class="screen"></div>
      </div>
    </main>
    ${tabbar}
  </div>
  <div id="menu-root"></div>`;
}

export function renderMenu() {
  return `<div class="sheet-backdrop" data-close-menu></div>
  <div class="sheet" id="menu" role="dialog" aria-modal="true" aria-labelledby="menu-title">
    <div class="sheet__head"><h2 id="menu-title">Todas las secciones</h2><button class="sheet__close" type="button" data-close-menu>Cerrar</button></div>
    ${GROUPS.map(([title, keys]) => `<div class="nav-group"><span class="nav-group__title">${esc(title)}</span>
      ${keys.map((k) => link(k, 'sidebar__link', `${icon(k)}<span class="label">${esc(SECTIONS[k].nav || SECTIONS[k].title)}</span><span class="sidebar__dot" style="background:${SECTIONS[k].color}"></span>`)).join('')}</div>`).join('')}
    <div class="nav-group">${link('settings', 'sidebar__link', `${icon('settings')}<span class="label">Ajustes</span>`)}</div>
  </div>`;
}

export function markCurrent(root, key) {
  root.querySelectorAll('[data-nav]').forEach((a) => {
    if (a.dataset.nav === key) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}
