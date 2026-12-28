import { hero, stateCard, esc } from '../ui/components.js';
import { current, saveSettings, saveProfile, signOut, updatePassword, exportMyData, importMyData } from '../lib/account.js';
import { INTERESTS } from '../lib/settings.js';

let status = null;

const group = (name, label, options, value) => `<fieldset class="choice"><legend>${label}</legend><div class="chips">
  ${options.map(([v, t]) => `<button class="chip" type="button" data-set="${name}" data-value="${v}" aria-pressed="${String(value) === String(v)}">${esc(t)}</button>`).join('')}
</div></fieldset>`;

export function renderSettings() {
  const { session, profile, settings: s, offline } = current();
  const pending = current().outbox?.pending() || 0;
  const line = status || (pending || offline
    ? { kind: 'warn', text: 'Sin conexión con el servidor: los cambios están guardados en este dispositivo y se enviarán al volver la conexión.' }
    : null);
  return `${hero({ bg: 'var(--soft)', kicker: 'Cuenta, perfil y preferencias', title: 'Ajustes', illustration: 'sections/welcome.svg' })}
  ${line ? `<p class="form-msg form-msg--${line.kind}" role="status">${esc(line.text)}</p>` : ''}

  <section class="panel settings-block">
    <h2 class="panel__title">Perfil</h2>
    <form class="inline-form" data-form="profile">
      <label class="field"><span>Nombre</span><input id="display_name" maxlength="60" value="${esc(profile?.display_name || '')}" autocomplete="given-name"></label>
      <button class="btn-secondary" type="submit">Guardar nombre</button>
    </form>
    <p class="note">Email: ${esc(session.user.email)}</p>
  </section>

  <section class="panel settings-block">
    <h2 class="panel__title">Estudio</h2>
    ${group('daily_minutes', 'Tiempo diario', [[10, '10 min'], [25, '25 min'], [45, '45 min']], s.daily_minutes)}
    <fieldset class="choice"><legend>Intereses</legend><p class="note">Eligen los temas de textos, ejemplos y práctica.</p><div class="chips chips--wrap">
      ${INTERESTS.map(([k, t]) => `<button class="chip" type="button" data-interest="${k}" aria-pressed="${s.interests.includes(k)}">${esc(t)}</button>`).join('')}
    </div></fieldset>
  </section>

  <section class="panel settings-block">
    <h2 class="panel__title">Accesibilidad</h2>
    ${group('theme', 'Modo', [['system', 'Como el sistema'], ['light', 'Claro'], ['dark', 'Oscuro']], s.theme)}
    ${group('text_size', 'Tamaño de letra', [['normal', 'Normal'], ['large', 'Grande'], ['larger', 'Muy grande']], s.text_size)}
    <label class="field"><span>Velocidad del audio: <output id="rate-out">${s.audio_rate.toFixed(2).replace('.', ',')}×</output></span>
      <input id="audio_rate" type="range" min="0.5" max="1.5" step="0.05" value="${s.audio_rate}"></label>
    ${group('voice_accent', 'Voz', [['uk', 'Británica'], ['us', 'Estadounidense']], s.voice_accent)}
  </section>

  <section class="panel settings-block">
    <h2 class="panel__title">Notificaciones</h2>
    <label class="switch"><input type="checkbox" id="notifications_enabled" ${s.notifications_enabled ? 'checked' : ''}><span>Recordatorios de estudio</span></label>
    <p class="note">Se guarda tu preferencia. Los avisos con la app cerrada necesitan un servidor de envío y llegarán más adelante.</p>
  </section>

  ${stateCard({ illustration: 'sections/placement.svg', tag: 'MVP 3', title: 'Prueba de nivel', text: 'Propone un punto de partida por habilidad, sin bloquear ningún nivel. Llega con el Learning Path completo.' })}

  <section class="panel settings-block">
    <h2 class="panel__title">Mis datos</h2>
    <p class="note">Descarga una copia de tu perfil, ajustes y progreso, o recupérala desde un archivo.</p>
    <div class="row-actions">
      <button class="btn-secondary" type="button" data-action="export">Exportar mi progreso</button>
      <label class="btn-secondary file-btn">Importar desde archivo<input type="file" accept="application/json,.json" data-action="import" class="visually-hidden"></label>
    </div>
  </section>

  <section class="panel settings-block">
    <h2 class="panel__title">Seguridad</h2>
    <form class="inline-form" data-form="password">
      <label class="field"><span>Contraseña nueva</span><input id="new_password" type="password" autocomplete="new-password" minlength="10"></label>
      <button class="btn-secondary" type="submit">Cambiar contraseña</button>
    </form>
    <button class="btn-primary" type="button" data-action="signout">Cerrar sesión</button>
  </section>`;
}

export function bindSettings(root, rerender) {
  const done = (text, kind = 'ok') => { status = { kind, text }; rerender({ keepScroll: true }); setTimeout(() => { status = null; }, 0); };
  const run = async (fn, okText) => {
    try {
      await fn();
      if (!current().session) return; // signed out: the access screen takes over
      if (current().offline || (current().outbox?.pending() || 0) > 0) done('Sin conexión con el servidor: el cambio está guardado en este dispositivo y se enviará al volver la conexión.', 'warn');
      else if (okText) done(okText); else rerender({ keepScroll: true });
    } catch (e) { done(e.message, 'error'); }
  };

  root.querySelectorAll('[data-set]').forEach((b) => b.addEventListener('click', () => {
    const raw = b.dataset.value; const value = b.dataset.set === 'daily_minutes' ? Number(raw) : raw;
    run(() => saveSettings({ [b.dataset.set]: value }), 'Guardado.');
  }));
  root.querySelectorAll('[data-interest]').forEach((b) => b.addEventListener('click', () => {
    const set = new Set(current().settings.interests);
    set.has(b.dataset.interest) ? set.delete(b.dataset.interest) : set.add(b.dataset.interest);
    run(() => saveSettings({ interests: [...set] }), 'Guardado.');
  }));
  const rate = root.querySelector('#audio_rate');
  rate?.addEventListener('input', () => { root.querySelector('#rate-out').textContent = `${Number(rate.value).toFixed(2).replace('.', ',')}×`; });
  rate?.addEventListener('change', () => run(() => saveSettings({ audio_rate: Number(rate.value) }), 'Guardado.'));
  root.querySelector('#notifications_enabled')?.addEventListener('change', (e) => run(() => saveSettings({ notifications_enabled: e.target.checked }), 'Guardado.'));
  root.querySelector('[data-form="profile"]')?.addEventListener('submit', (e) => { e.preventDefault(); run(() => saveProfile({ display_name: root.querySelector('#display_name').value }), 'Nombre guardado.'); });
  root.querySelector('[data-form="password"]')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const pw = root.querySelector('#new_password').value;
    run(() => updatePassword(pw), 'Contraseña cambiada.');
  });
  root.querySelector('[data-action="signout"]')?.addEventListener('click', () => run(() => signOut()));
  root.querySelector('[data-action="export"]')?.addEventListener('click', () => run(async () => {
    const data = await exportMyData();
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `english-lab-mi-progreso-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'Copia descargada.'));
  root.querySelector('[data-action="import"]')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    run(async () => {
      let json; try { json = JSON.parse(await file.text()); } catch { throw new Error('El archivo no se puede leer.'); }
      const r = await importMyData(json);
      done(`Datos importados (${r.units} unidades de progreso).`);
    });
  });
}
