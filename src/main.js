// Self-hosted fonts (no requests to Google). Latin subsets cover English and Spanish.
import '@fontsource/newsreader/latin-400.css';
import '@fontsource/newsreader/latin-400-italic.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/forms.css';

import { currentRoute } from './router.js';
import { configured } from './lib/supabase.js';
import { init as initAccount, onChange, current } from './lib/account.js';
import { loadSyllabus, clearContentCache } from './data/content-source.js';
import { SECTIONS } from './data/sections.js';
import { renderShell, renderMenu, markCurrent, navKey } from './ui/shell.js';
import { stateCard } from './ui/components.js';
import { renderAuth, bindAuth, setAuthView, leaveRecovery } from './screens/auth.js';
import { renderToday, bindToday } from './screens/today.js';
import { renderPath, bindPath } from './screens/path.js';
import { renderModule, renderUnit } from './screens/module.js';
import { renderSection } from './screens/section.js';
import { renderSettings, bindSettings } from './screens/settings.js';
import { bindLesson } from './screens/lesson.js';
import './styles/lesson.css';

const app = document.getElementById('app');
let mode = null; // 'auth' | 'app'
let screen, menuRoot;

const notFound = () => stateCard({ illustration: 'states/empty.svg', title: 'Esta página no existe', text: 'Puede que el enlace esté incompleto.', action: { to: 'today', label: 'Volver a Today' } });
const contentError = () => stateCard({ illustration: 'sections/offline.svg', title: 'No se puede cargar el temario', text: 'El temario se lee del servidor y ahora no responde. Tus ajustes y tu progreso guardados en este dispositivo no se pierden. Vuelve a probar en unos minutos.' });

function renderAuthMode() {
  mode = 'auth';
  app.innerHTML = renderAuth();
  bindAuth(app, renderAuthMode);
  document.title = 'English Lab';
}

async function renderApp({ keepFocus, keepScroll } = {}) {
  if (!current().session || current().recovering) return render();
  if (mode !== 'app') {
    mode = 'app';
    app.innerHTML = renderShell();
    screen = document.getElementById('screen');
    menuRoot = document.getElementById('menu-root');
  }
  const route = currentRoute();
  const y = window.scrollY;
  let html;
  try {
    const needsContent = ['path', 'module', 'unit'].includes(route.name);
    const syllabus = needsContent ? await loadSyllabus() : null;
    switch (route.name) {
      case 'today': html = renderToday(); break;
      case 'path': html = renderPath(route, syllabus); break;
      case 'module': html = renderModule(route, syllabus); break;
      case 'unit': html = renderUnit(route, syllabus); break;
      case 'settings': html = renderSettings(); break;
      default: html = SECTIONS[route.name] ? renderSection(route.name) : null;
    }
  } catch {
    html = contentError();
  }
  screen.innerHTML = html || notFound();
  const rerender = (opts) => render(opts);
  if (route.name === 'today') bindToday(screen, rerender);
  if (route.name === 'path') bindPath(screen, rerender);
  if (route.name === 'settings') bindSettings(screen, rerender);
  if (route.name === 'unit') bindLesson(screen, route.code);

  const key = navKey(route);
  markCurrent(document, key);
  const h1 = screen.querySelector('h1');
  document.title = h1 ? `${h1.textContent} · English Lab` : 'English Lab';
  if (keepScroll) window.scrollTo(0, y);
  if (keepFocus) screen.querySelector(keepFocus)?.focus();
}

function render(opts) {
  const s = current();
  if (!s.session || s.recovering) {
    if (s.recovering) setAuthView('new-password'); else leaveRecovery();
    return renderAuthMode();
  }
  return renderApp(opts);
}

// Menu ("Todo") on mobile and tablet.
let lastFocus = null;
function setExpanded(v) { document.querySelectorAll('[data-open-menu]').forEach((b) => b.setAttribute('aria-expanded', String(v))); }
function openMenu() {
  lastFocus = document.activeElement;
  menuRoot.innerHTML = renderMenu();
  markCurrent(menuRoot, navKey(currentRoute()));
  setExpanded(true);
  menuRoot.querySelector('.sheet__close').focus();
}
function closeMenu(restore = true) {
  if (!menuRoot?.innerHTML) return;
  menuRoot.innerHTML = '';
  setExpanded(false);
  if (restore) lastFocus?.focus?.();
}
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-open-menu]')) openMenu();
  else if (e.target.closest('[data-close-menu]')) closeMenu();
  else if (e.target.closest('#menu a')) closeMenu(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeMenu();
  if (e.key === 'Tab' && menuRoot?.innerHTML) {
    const items = [...menuRoot.querySelectorAll('a, button')];
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});
window.addEventListener('hashchange', async () => {
  if (mode !== 'app') return;
  await renderApp();
  window.scrollTo(0, 0);
  screen.querySelector('h1')?.focus({ preventScroll: true });
});

async function boot() {
  if (!configured) {
    app.innerHTML = `<main class="auth" id="main"><section class="auth__panel">${stateCard({ illustration: 'sections/offline.svg', title: 'Falta configurar el servidor', text: 'Esta versión no tiene la dirección del proyecto de Supabase. Revisa las variables VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY.' })}</section></main>`;
    return;
  }
  let signedIn = null;
  onChange((s) => {
    const now = s.session?.user?.id || null;
    if (now !== signedIn) { clearContentCache(); signedIn = now; mode = null; }
    render({ keepScroll: true });
  });
  const link = await initAccount();
  if (link?.error) setAuthView('signin', { kind: 'error', text: link.error });
  else if (link?.type === 'signup' || link?.type === 'email') setAuthView('signin', { kind: 'ok', text: 'Email confirmado. Ya puedes usar English Lab.' });
  render();
}
boot();
