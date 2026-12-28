import { supabase } from './supabase.js';
import { hashAccessCode } from './access-code.js';
import { createOutbox, localCopy } from './outbox.js';
import { sanitise, applySettings, DEFAULTS } from './settings.js';

// Where email links send people back (the published app, or the local dev server).
const siteUrl = () => `${location.origin}${location.pathname}`;

const MESSAGES = [
  [/invalid login credentials|invalid_credentials/i, 'El email o la contraseña no son correctos.'],
  [/email not confirmed|email_not_confirmed/i, 'Antes de entrar, confirma tu email con el enlace que te hemos enviado.'],
  [/already registered|user_already_exists/i, 'Ya existe una cuenta con este email. Inicia sesión o recupera la contraseña.'],
  [/password should|weak_password|weak password/i, 'La contraseña debe tener al menos 10 caracteres, con mayúsculas, minúsculas y números.'],
  [/rate limit|over_email_send_rate_limit|too many/i, 'Se han hecho demasiados intentos. Espera unos minutos y vuelve a probar.'],
  [/código de acceso/i, 'El código de acceso no es válido.'],
  [/expired|otp_expired|invalid.*token/i, 'El enlace ha caducado o ya se ha usado. Pide uno nuevo.'],
  [/fetch|network|failed to fetch/i, 'No hay conexión con el servidor. Comprueba tu conexión y vuelve a probar.'],
];
export const friendly = (error) => (MESSAGES.find(([re]) => re.test(`${error?.code || ''} ${error?.message || error}`))?.[1]) || 'No se ha podido completar. Vuelve a probarlo en unos minutos.';

const state = { session: null, profile: null, settings: { ...DEFAULTS }, recovering: false, outbox: null, listeners: new Set() };
const emit = () => state.listeners.forEach((fn) => fn(state));
export const onChange = (fn) => { state.listeners.add(fn); return () => state.listeners.delete(fn); };
export const current = () => state;

const pick = (from, keys) => Object.fromEntries(Object.keys(keys).filter((k) => k in from).map((k) => [k, from[k]]));
async function send(change) {
  const app = supabase.schema('app');
  // A change queued offline by an older version may hold a time that no longer exists (25, 45).
  const row = change.table === 'settings' ? { ...change.row, ...pick(sanitise(change.row), change.row) } : change.row;
  const { error } = await app.from(change.table).upsert(row);
  if (error) { if (/JWT|401|403/.test(error.message)) return false; throw error; }
  return true;
}

async function loadUserData(user) {
  // Local copy first, so the app works if the server is not reachable (for example, paused).
  const cachedSettings = localCopy.get(user.id, 'settings', null);
  state.settings = sanitise(cachedSettings || DEFAULTS);
  state.profile = localCopy.get(user.id, 'profile', { id: user.id, display_name: user.user_metadata?.display_name || '' });
  applySettings(state.settings);
  state.outbox = createOutbox(user.id, send);

  try {
    const app = supabase.schema('app');
    const [p, s] = await Promise.all([
      app.from('profiles').select('id, display_name').eq('id', user.id).maybeSingle(),
      app.from('settings').select('*').eq('user_id', user.id).maybeSingle(),
    ]);
    if (p.error || s.error) throw p.error || s.error;
    if (!p.data) await app.from('profiles').insert({ id: user.id, display_name: (user.user_metadata?.display_name || '').slice(0, 60) });
    if (!s.data) await app.from('settings').insert({ user_id: user.id });
    if (p.data) state.profile = p.data;
    // Server wins unless there are local changes still waiting to be sent.
    if (s.data && !state.outbox.pending()) state.settings = sanitise(s.data);
    localCopy.set(user.id, 'profile', state.profile);
    localCopy.set(user.id, 'settings', state.settings);
    applySettings(state.settings);
    if (user.user_metadata?.access_code_sha256) await app.rpc('forget_signup_code');
    state.offline = false;
    await state.outbox.flush();
  } catch {
    state.offline = true;
  }
}

async function setSession(session) {
  const changedUser = session?.user?.id !== state.session?.user?.id;
  state.session = session;
  if (session && changedUser) await loadUserData(session.user);
  if (!session) { state.profile = null; state.settings = { ...DEFAULTS }; applySettings(state.settings); }
  emit();
}

export async function init() {
  // Email links come back to the app in one of three forms:
  //  - ?code=…                 default Supabase emails (PKCE): confirmation or password reset
  //  - ?token_hash=…&type=…    custom email templates, if custom SMTP is set up later
  //  - ?error=… or #error=…    expired or already used link
  const params = new URLSearchParams(location.search);
  const hashParams = new URLSearchParams(location.hash.slice(1));
  const code = params.get('code');
  const tokenHash = params.get('token_hash'), type = params.get('type');
  const linkError = params.get('error_description') || hashParams.get('error_description');
  const linkErrorCode = params.get('error_code') || hashParams.get('error_code') || '';
  let linkResult = null;
  const cleanUrl = () => history.replaceState(null, '', location.pathname + (hashParams.has('error') || hashParams.has('error_description') ? '' : location.hash));
  if (linkError) {
    cleanUrl();
    linkResult = { error: friendly({ code: linkErrorCode, message: linkError }) };
  } else if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    cleanUrl();
    if (error) {
      // The email address is already confirmed by Supabase at this point; only the session
      // could not be created (link opened in another browser, or already used).
      linkResult = { error: 'El enlace se ha abierto en otro navegador o ya se había usado. Si era la confirmación, tu cuenta ya está activada: inicia sesión. Si era para cambiar la contraseña, vuelve a pedirlo desde este navegador.' };
    } else {
      linkResult = { type: data.redirectType === 'recovery' ? 'recovery' : 'email' };
      if (data.redirectType === 'recovery') state.recovering = true;
      if (data.session) await setSession(data.session);
    }
  } else if (tokenHash && type) {
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    cleanUrl();
    linkResult = error ? { error: friendly(error) } : { type };
    if (!error && type === 'recovery') state.recovering = true;
    if (!error && data.session) await setSession(data.session);
  }
  const { data } = await supabase.auth.getSession();
  if (data.session) await setSession(data.session);
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') state.recovering = true;
    setTimeout(() => setSession(session), 0);
  });
  window.addEventListener('online', () => state.outbox?.flush().then(emit));
  return linkResult;
}

export async function signUp({ name, email, password, code }) {
  const access_code_sha256 = await hashAccessCode(code);
  const { data, error } = await supabase.auth.signUp({
    email, password,
    options: { emailRedirectTo: siteUrl(), data: { access_code_sha256, display_name: name.trim().slice(0, 60) } },
  });
  if (error) throw new Error(friendly(error));
  return { needsConfirmation: !data.session };
}

export async function signIn({ email, password }) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(friendly(error));
}

export async function requestPasswordReset(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: siteUrl() });
  if (error) throw new Error(friendly(error));
}

export async function updatePassword(password) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw new Error(friendly(error));
  state.recovering = false;
  emit();
}

export async function signOut() {
  const userId = state.session?.user?.id;
  const pending = state.outbox?.pending() || 0;
  if (pending) await state.outbox.flush();
  if ((state.outbox?.pending() || 0) > 0) throw new Error('Hay cambios sin guardar en el servidor. Conéctate a internet antes de cerrar la sesión para no perderlos.');
  await supabase.auth.signOut({ scope: 'local' });
  if (userId) localCopy.clearUser(userId); // shared devices: nothing personal stays behind
}

export async function saveSettings(partial) {
  const user = state.session.user;
  state.settings = sanitise({ ...state.settings, ...partial });
  applySettings(state.settings);
  localCopy.set(user.id, 'settings', state.settings);
  state.outbox.enqueue({ table: 'settings', match: user.id, row: { user_id: user.id, ...state.settings } });
  emit();
  const left = await state.outbox.flush();
  state.offline = left > 0;
  emit();
}

export async function saveProfile({ display_name }) {
  const user = state.session.user;
  state.profile = { id: user.id, display_name: String(display_name || '').trim().slice(0, 60) };
  localCopy.set(user.id, 'profile', state.profile);
  state.outbox.enqueue({ table: 'profiles', match: user.id, row: state.profile });
  emit();
  const left = await state.outbox.flush();
  state.offline = left > 0;
  emit();
}

// "Exportar e importar mi progreso" (Ajustes).
export async function exportMyData() {
  const app = supabase.schema('app');
  const [p, s, u] = await Promise.all([
    app.from('profiles').select('display_name, created_at').maybeSingle(),
    app.from('settings').select('daily_minutes, interests, theme, text_size, audio_rate, voice_accent, notifications_enabled').maybeSingle(),
    app.from('unit_progress').select('unit_code, status, updated_at').order('unit_code'),
  ]);
  const err = p.error || s.error || u.error;
  if (err) throw new Error(friendly(err));
  return { format: 'english-lab-progress', version: 1, exported_at: new Date().toISOString(), email: state.session.user.email, profile: p.data, settings: s.data, unit_progress: u.data };
}

export async function importMyData(json) {
  if (json?.format !== 'english-lab-progress' || json.version !== 1) throw new Error('El archivo no es una exportación de English Lab.');
  const units = (json.unit_progress || []).filter((r) => /^[ABC][12]\.M\d{2}\.U\d+$/.test(r.unit_code) && ['started', 'completed', 'mastered'].includes(r.status));
  const userId = state.session.user.id;
  if (json.settings) await saveSettings(json.settings);
  if (json.profile?.display_name !== undefined) await saveProfile({ display_name: json.profile.display_name });
  if (units.length) {
    const { error } = await supabase.schema('app').from('unit_progress').upsert(units.map((r) => ({ user_id: userId, unit_code: r.unit_code, status: r.status })));
    if (error) throw new Error(friendly(error));
  }
  return { units: units.length };
}

// Progress per unit: started → completed → mastered (never goes back down).
const RANK = { started: 1, completed: 2, mastered: 3 };
const progress = new Map();
export async function getUnitProgress(unitCode) {
  const user = state.session?.user;
  if (!user) return null;
  const key = `${user.id}:${unitCode}`;
  if (progress.has(key)) return progress.get(key);
  const local = localCopy.get(user.id, 'progress')?.[unitCode] || null;
  try {
    const { data, error } = await supabase.schema('app').from('unit_progress').select('status').eq('unit_code', unitCode);
    if (error) throw error;
    const server = data?.[0]?.status || null;
    const best = (RANK[local] || 0) > (RANK[server] || 0) ? local : server;
    progress.set(key, best);
    return best;
  } catch {
    return local;
  }
}

export async function saveUnitProgress(unitCode, status) {
  const user = state.session?.user;
  if (!user || !RANK[status]) return;
  const key = `${user.id}:${unitCode}`;
  const known = progress.get(key) ?? (await getUnitProgress(unitCode));
  if ((RANK[known] || 0) >= RANK[status]) return;
  progress.set(key, status);
  localCopy.set(user.id, 'progress', { ...(localCopy.get(user.id, 'progress') || {}), [unitCode]: status });
  state.outbox.enqueue({ table: 'unit_progress', match: key, row: { user_id: user.id, unit_code: unitCode, status } });
  const left = await state.outbox.flush();
  state.offline = left > 0;
}
