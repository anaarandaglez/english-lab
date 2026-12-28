import { hero, stateCard, esc } from '../ui/components.js';
import { current, saveSettings } from '../lib/account.js';
import { TIMES } from '../lib/settings.js';

const DAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export function renderToday() {
  const time = current().settings.daily_minutes;
  const name = current().profile?.display_name;
  const now = new Date();
  const date = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(now);
  const todayIdx = (now.getDay() + 6) % 7;

  return `${hero({ bg: 'var(--lime)', kicker: date.charAt(0).toUpperCase() + date.slice(1), title: name ? `Hola, ${name}. ¿Qué aprendemos hoy?` : '¿Qué aprendemos hoy?', stats: [[`${time} min`, 'tiempo elegido']], illustration: 'sections/today.svg' })}
  <div style="display:flex;flex-direction:column;gap:10px">
    <span class="note" id="time-label">Tiempo disponible hoy</span>
    <div class="chips" role="group" aria-labelledby="time-label">
      ${TIMES.map((t) => `<button class="chip" type="button" data-time="${t}" aria-pressed="${t === time}">${t} min</button>`).join('')}
    </div>
  </div>
  ${stateCard({
    illustration: 'states/empty.svg',
    tag: 'MVP 6',
    title: 'Tu plan de hoy',
    text: `El plan diario se ajustará a tus ${time} minutos con repasos, la unidad en curso y tu habilidad más débil. Se activa en el MVP 6, cuando haya progreso guardado.`,
    action: { to: 'module/A1.M00', label: 'Mientras tanto, empieza por A1 · Starter' },
  })}
  <div class="panels">
    <div class="panel">
      <span class="panel__title">Esta semana <small>sin rachas</small></span>
      <div class="week">
        ${DAYS.map((d, i) => `<span class="week__day"><span class="week__box" style="${i === todayIdx ? 'border:2px solid var(--ink)' : ''}"></span>${esc(d)}${i === todayIdx ? '<span class="visually-hidden">, hoy</span>' : ''}</span>`).join('')}
      </div>
      <span class="note">Las sesiones aparecerán aquí cuando se guarde el progreso.</span>
    </div>
  </div>`;
}

export function bindToday(root, rerender) {
  root.querySelectorAll('[data-time]').forEach((b) => b.addEventListener('click', () => {
    saveSettings({ daily_minutes: Number(b.dataset.time) }).finally(() => rerender());
  }));
}
