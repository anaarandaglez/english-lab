import { esc, art } from '../ui/components.js';
import { signIn, signUp, requestPasswordReset, updatePassword } from '../lib/account.js';

// Access screens: sign in, create account (with the shared access code), forgotten password,
// new password after a reset link. Same look as the rest of the app (direction F).
let view = 'signin';
let notice = null;
const draft = {}; // typed values survive a re-render (never passwords)

export function setAuthView(v, n = null) { view = v; notice = n; }
export function leaveRecovery() { if (view === 'new-password') { view = 'signin'; notice = null; } }

const field = (id, label, type = 'text', extra = '') => `<label class="field"><span>${label}</span><input id="${id}" name="${id}" type="${type}" ${type !== 'password' && draft[id] ? `value="${esc(draft[id])}"` : ''} ${extra}></label>`;
const msg = () => (notice ? `<p class="form-msg form-msg--${notice.kind}" role="${notice.kind === 'error' ? 'alert' : 'status'}">${esc(notice.text)}</p>` : '');

function body() {
  switch (view) {
    case 'signup': return `<form class="auth-form" data-form="signup" novalidate>
        <h2>Crear cuenta</h2>
        <p class="note">Necesitas el código de acceso que te haya dado la persona que administra English Lab.</p>
        ${msg()}
        ${field('name', 'Nombre', 'text', 'autocomplete="given-name" maxlength="60" required')}
        ${field('email', 'Email', 'email', 'autocomplete="email" required')}
        ${field('password', 'Contraseña', 'password', 'autocomplete="new-password" minlength="10" required aria-describedby="pw-help"')}
        <span class="field-help" id="pw-help">Al menos 10 caracteres, con mayúsculas, minúsculas y números.</span>
        ${field('code', 'Código de acceso', 'text', 'autocomplete="off" autocapitalize="none" spellcheck="false" required')}
        <button class="btn-primary" type="submit">Crear cuenta</button>
        <button class="link-btn" type="button" data-view="signin">Ya tengo cuenta</button>
      </form>`;
    case 'forgot': return `<form class="auth-form" data-form="forgot" novalidate>
        <h2>Recuperar la contraseña</h2>
        <p class="note">Te enviaremos un enlace para crear una contraseña nueva.</p>
        ${msg()}
        ${field('email', 'Email', 'email', 'autocomplete="email" required')}
        <button class="btn-primary" type="submit">Enviar enlace</button>
        <button class="link-btn" type="button" data-view="signin">Volver a iniciar sesión</button>
      </form>`;
    case 'new-password': return `<form class="auth-form" data-form="new-password" novalidate>
        <h2>Nueva contraseña</h2>
        ${msg()}
        ${field('password', 'Contraseña nueva', 'password', 'autocomplete="new-password" minlength="10" required aria-describedby="pw-help"')}
        <span class="field-help" id="pw-help">Al menos 10 caracteres, con mayúsculas, minúsculas y números.</span>
        ${field('password2', 'Repite la contraseña', 'password', 'autocomplete="new-password" required')}
        <button class="btn-primary" type="submit">Guardar contraseña</button>
      </form>`;
    case 'sent': return `<div class="auth-form">
        <h2>Revisa tu correo</h2>
        ${msg()}
        <button class="btn-secondary" type="button" data-view="signin">Volver a iniciar sesión</button>
      </div>`;
    default: return `<form class="auth-form" data-form="signin" novalidate>
        <h2>Iniciar sesión</h2>
        ${msg()}
        ${field('email', 'Email', 'email', 'autocomplete="email" required')}
        ${field('password', 'Contraseña', 'password', 'autocomplete="current-password" required')}
        <button class="btn-primary" type="submit">Entrar</button>
        <button class="link-btn" type="button" data-view="forgot">He olvidado mi contraseña</button>
        <button class="link-btn" type="button" data-view="signup">Crear cuenta con código de acceso</button>
      </form>`;
  }
}

export function renderAuth() {
  return `<main class="auth" id="main">
    <section class="hero auth__hero" style="background:var(--lime)">
      <div class="hero__art"><img src="${art('sections/welcome.svg')}" alt="" width="220" height="165"></div>
      <div class="hero__body"><img class="auth__logo" src="./brand/logo.png" alt="" width="56" height="56"><span class="hero__kicker">British English · A1–C1</span><h1 class="hero__title" tabindex="-1">English Lab</h1></div>
    </section>
    <section class="auth__panel">${body()}</section>
  </main>`;
}

export function bindAuth(root, rerender) {
  root.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => { setAuthView(b.dataset.view); rerender(); root.querySelector('.auth-form input')?.focus(); }));
  const form = root.querySelector('form[data-form]');
  if (!form) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = (id) => form.querySelector(`#${id}`)?.value ?? '';
    const button = form.querySelector('button[type=submit]');
    form.querySelectorAll('input:not([type=password])').forEach((i) => { draft[i.id] = i.value; });
    const fail = (text) => { notice = { kind: 'error', text }; rerender(); (root.querySelector('input[aria-invalid]') || root.querySelector('.auth-form input'))?.focus(); };
    const required = [...form.querySelectorAll('input[required]')].find((i) => !i.value.trim());
    if (required) return fail(`Rellena el campo «${required.closest('label').querySelector('span').textContent}».`);
    button.disabled = true; button.textContent = 'Un momento…';
    try {
      if (form.dataset.form === 'signin') {
        await signIn({ email: v('email').trim(), password: v('password') });
        notice = null;
      } else if (form.dataset.form === 'signup') {
        const { needsConfirmation } = await signUp({ name: v('name'), email: v('email').trim(), password: v('password'), code: v('code') });
        setAuthView(needsConfirmation ? 'sent' : 'signin', needsConfirmation ? { kind: 'ok', text: `Hemos enviado un enlace de confirmación a ${v('email').trim()}. Ábrelo para activar tu cuenta.` } : null);
        rerender();
      } else if (form.dataset.form === 'forgot') {
        await requestPasswordReset(v('email').trim());
        setAuthView('sent', { kind: 'ok', text: 'Si hay una cuenta con ese email, recibirás un enlace para crear una contraseña nueva.' });
        rerender();
      } else if (form.dataset.form === 'new-password') {
        if (v('password') !== v('password2')) return fail('Las dos contraseñas no coinciden.');
        await updatePassword(v('password'));
        notice = null;
      }
    } catch (err) {
      fail(err.message);
    } finally {
      if (button.isConnected) { button.disabled = false; }
    }
  });
}
