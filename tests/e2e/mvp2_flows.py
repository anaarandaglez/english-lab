# Browser walkthrough of the MVP 2 flows (Playwright). Runs against the app served on :4173.
# Usage: python3 tests/e2e/mvp2_flows.py <api-base-url>   (screenshots go to /tmp/e2e-*.png)
import json, sys, subprocess, urllib.request
from playwright.sync_api import sync_playwright

API = sys.argv[1]
APP = 'http://localhost:4173/'
results = []
def ok(cond, label):
    results.append((bool(cond), label)); print(('ok  ' if cond else 'FAIL ') + label)
def mails():
    return json.loads(urllib.request.urlopen(f'{API}/__mails').read())
def last_link(email, kind):
    return [m for m in mails() if m['to'] == email and m['type'] == kind][-1]['link'].replace('http://localhost:4173/', APP)
def db(sql):
    return subprocess.run(['psql', '-X', '-tA', '-d', 'el_ui', '-c', sql], capture_output=True, text=True).stdout.strip()

def signup(pg, name, email, password, code):
    pg.goto(APP); pg.click('text=Crear cuenta con código de acceso')
    pg.fill('#name', name); pg.fill('#email', email); pg.fill('#password', password); pg.fill('#code', code)
    pg.click('button[type=submit]'); pg.wait_for_timeout(500)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    ctx = b.new_context(viewport={'width': 390, 'height': 844})
    pg = ctx.new_page()
    errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(APP); pg.wait_for_selector('h1')
    ok(pg.is_visible('text=Iniciar sesión'), 'without a session the app shows the sign-in screen')
    pg.screenshot(path='/tmp/e2e-01-signin-mobile.png')

    signup(pg, 'Ana', 'ana@example.test', 'Clave-segura-26', '')
    ok('Rellena el campo «Código de acceso»' in pg.inner_text('.form-msg'), 'sign-up asks for the access code')
    signup(pg, 'Ana', 'ana@example.test', 'Clave-segura-26', 'codigo falso')
    ok('código de acceso no es válido' in pg.inner_text('.form-msg'), 'wrong access code rejected by the server')
    pg.screenshot(path='/tmp/e2e-02-wrong-code.png')
    signup(pg, 'Ana', 'ana@example.test', 'corta', 'prueba de acceso')
    ok('10 caracteres' in pg.inner_text('.form-msg'), 'weak password rejected')
    signup(pg, 'Ana', 'ana@example.test', 'Clave-segura-26', '  Prueba de ACCESO ')
    ok('Revisa tu correo' in pg.inner_text('main'), 'sign-up with the access code (any case/spaces) asks to confirm the email')
    ok(db("select count(*) from auth.users where email='ana@example.test'") == '1', 'the account exists on the server')

    pg.click('text=Volver a iniciar sesión'); pg.fill('#email', 'ana@example.test'); pg.fill('#password', 'Clave-segura-26'); pg.click('button[type=submit]'); pg.wait_for_timeout(500)
    ok('confirma tu email' in pg.inner_text('.form-msg'), 'cannot sign in before confirming the email')
    pg.goto(last_link('ana@example.test', 'email')); pg.wait_for_timeout(1200)
    ok(pg.is_visible('text=Hola, Ana'), 'confirmation link signs Ana in and Today greets her')
    ok(db("select raw_user_meta_data ? 'access_code_sha256' from auth.users where email='ana@example.test'") == 'f', 'access-code hash removed from her account after signing in')
    ok(db("select count(*) from app.profiles p join auth.users u on u.id=p.id where u.email='ana@example.test'") == '1', 'profile created on the server')
    pg.screenshot(path='/tmp/e2e-03-today-mobile.png')

    pg.reload(); pg.wait_for_timeout(1000)
    ok(pg.is_visible('text=Hola, Ana'), 'session persists after reloading')
    pg.goto(APP + '#/path'); pg.wait_for_timeout(1000)
    ok(pg.locator('.module').count() == 11, 'Learning Path loads A1 modules from the server (11)')
    pg.goto(APP + '#/path/C1'); pg.wait_for_timeout(600)
    ok(pg.locator('.module').count() == 10, 'C1 shows 10 modules')

    pg.goto(APP + '#/settings'); pg.wait_for_timeout(800)
    pg.screenshot(path='/tmp/e2e-04-settings-mobile.png', full_page=True)
    pg.click('[data-set="daily_minutes"][data-value="30"]'); pg.wait_for_timeout(400)
    pg.click('[data-interest="music"]'); pg.wait_for_timeout(400)
    pg.click('[data-interest="travel"]'); pg.wait_for_timeout(400)
    pg.click('[data-set="theme"][data-value="dark"]'); pg.wait_for_timeout(400)
    pg.click('[data-set="text_size"][data-value="large"]'); pg.wait_for_timeout(400)
    pg.fill('#display_name', 'Ana Aranda'); pg.click('text=Guardar nombre'); pg.wait_for_timeout(500)
    row = db("select daily_minutes||'|'||array_to_string(interests,',')||'|'||theme||'|'||text_size from app.settings s join auth.users u on u.id=s.user_id where u.email='ana@example.test'")
    ok(row == '30|music,travel|dark|large', f'settings saved on the server ({row})')
    ok(pg.evaluate("document.documentElement.dataset.theme") == 'dark', 'dark mode applied')
    pg.screenshot(path='/tmp/e2e-05-settings-dark.png', full_page=True)

    ctx.set_offline(True)
    pg.click('[data-set="daily_minutes"][data-value="10"]'); pg.wait_for_timeout(800)
    ok('Sin conexión' in pg.inner_text('#screen'), 'offline change is kept locally and the person is told')
    ok(db("select daily_minutes from app.settings s join auth.users u on u.id=s.user_id where u.email='ana@example.test'") == '30', 'server not changed while offline')
    ctx.set_offline(False); pg.evaluate("window.dispatchEvent(new Event('online'))"); pg.wait_for_timeout(1200)
    ok(db("select daily_minutes from app.settings s join auth.users u on u.id=s.user_id where u.email='ana@example.test'") == '10', 'queued change sent when the connection returns')

    pg.click('[data-action="signout"]'); pg.wait_for_timeout(800)
    ok(pg.is_visible('text=Iniciar sesión'), 'sign out returns to the sign-in screen')
    left = pg.evaluate("Object.keys(localStorage).filter(k => k.startsWith('english-lab:') && !k.startsWith('english-lab-auth'))")
    ok(left == [], f'no personal data left on the device after signing out ({left})')
    ok(pg.evaluate("document.documentElement.dataset.theme") is None, 'personal theme removed after signing out')

    # Second person: isolation
    signup(pg, 'Bea', 'bea@example.test', 'Otra-clave-26x', 'prueba de acceso')
    pg.goto(last_link('bea@example.test', 'email')); pg.wait_for_timeout(1200)
    ok(pg.is_visible('text=Hola, Bea'), 'Bea signs in with her own account')
    pg.goto(APP + '#/settings'); pg.wait_for_timeout(800)
    ok(pg.get_attribute('[data-set="daily_minutes"][data-value="20"]', 'aria-pressed') == 'true', 'Bea starts with default settings, not Ana\'s')
    token = pg.evaluate("JSON.parse(localStorage.getItem('english-lab-auth')).access_token")
    req = urllib.request.Request(f'{API}/rest/v1/settings?select=*', headers={'Authorization': f'Bearer {token}', 'Accept-Profile': 'app'})
    rows = json.loads(urllib.request.urlopen(req).read())
    ok(len(rows) == 1, f'with her session, the API returns only her own settings ({len(rows)} row)')
    req = urllib.request.Request(f'{API}/rest/v1/units?select=code', headers={'Accept-Profile': 'content'})
    try:
        anon = json.loads(urllib.request.urlopen(req).read()); ok(len(anon) == 0, 'without a session, no course content')
    except urllib.error.HTTPError as e:
        ok(e.code in (401, 403), 'without a session, no course content (denied)')
    pg.click('[data-action="signout"]'); pg.wait_for_timeout(600)

    # Forgotten password
    pg.click('text=He olvidado mi contraseña'); pg.fill('#email', 'ana@example.test'); pg.click('button[type=submit]'); pg.wait_for_timeout(500)
    ok('recibirás un enlace' in pg.inner_text('main'), 'reset request confirmed without revealing whether the account exists')
    pg.goto(last_link('ana@example.test', 'recovery')); pg.wait_for_timeout(1200)
    ok(pg.is_visible('text=Nueva contraseña'), 'reset link opens the new-password form')
    pg.screenshot(path='/tmp/e2e-06-new-password.png')
    pg.fill('#password', 'Nueva-clave-26'); pg.fill('#password2', 'Nueva-clave-27'); pg.click('button[type=submit]'); pg.wait_for_timeout(400)
    ok('no coinciden' in pg.inner_text('.form-msg'), 'mismatched passwords caught')
    pg.fill('#password', 'Nueva-clave-26'); pg.fill('#password2', 'Nueva-clave-26'); pg.click('button[type=submit]'); pg.wait_for_timeout(1200)
    ok(pg.is_visible('text=Hola, Ana Aranda'), 'after the new password Ana is in, with her saved name')
    pg.goto(APP + '#/settings'); pg.wait_for_timeout(600); pg.click('[data-action="signout"]'); pg.wait_for_timeout(900)
    pg.fill('#email', 'ana@example.test'); pg.fill('#password', 'Clave-segura-26'); pg.click('button[type=submit]'); pg.wait_for_timeout(500)
    ok('no son correctos' in pg.inner_text('.form-msg'), 'old password no longer works')
    ok(pg.input_value('#email') == 'ana@example.test', 'the email stays filled in after an error')
    pg.fill('#password', 'Nueva-clave-26'); pg.click('button[type=submit]'); pg.wait_for_timeout(1500)
    pg.goto(APP + '#/today'); pg.wait_for_timeout(800)
    ok(pg.is_visible('text=Hola, Ana Aranda'), 'new password works')
    ok(pg.evaluate("document.documentElement.dataset.theme") == 'dark', 'Ana\'s settings come back from the server on a new sign-in')

    # Default Supabase email links (PKCE): used link, other browser, clean address
    ok('code=' not in pg.url and 'token' not in pg.url, 'the address bar no longer shows the one-time code')
    pg.goto(APP + '#/settings'); pg.wait_for_timeout(600); pg.click('[data-action="signout"]'); pg.wait_for_timeout(900)
    pg.goto(last_link('ana@example.test', 'recovery')); pg.wait_for_timeout(1200)
    ok('caducado o ya se ha usado' in pg.inner_text('body'), 'a reset link used twice shows a clear message')
    ok('#error' not in pg.url, 'the error is removed from the address')
    ctx2 = b.new_context(); other = ctx2.new_page()
    signup(other, 'Carla', 'carla@example.test', 'Clave-carla-26', 'prueba de acceso')
    ctx3 = b.new_context(); third = ctx3.new_page()
    third.goto(last_link('carla@example.test', 'email')); third.wait_for_timeout(1200)
    ok('otro navegador' in third.inner_text('body'), 'a confirmation opened in another browser explains what to do')
    third.fill('#email', 'carla@example.test'); third.fill('#password', 'Clave-carla-26'); third.click('button[type=submit]'); third.wait_for_timeout(1500)
    third.goto(APP + '#/today'); third.wait_for_timeout(800)
    ok(third.is_visible('text=Hola, Carla'), 'the account is confirmed anyway and Carla can sign in')
    ctx2.close(); ctx3.close()
    pg.fill('#email', 'ana@example.test'); pg.fill('#password', 'Nueva-clave-26'); pg.click('button[type=submit]'); pg.wait_for_timeout(1500)

    # Desktop and tablet look
    for w, h, n in [(1440, 900, 'desktop'), (834, 1112, 'tablet')]:
        pg.set_viewport_size({'width': w, 'height': h}); pg.goto(APP + '#/settings'); pg.wait_for_timeout(700)
        pg.screenshot(path=f'/tmp/e2e-07-settings-{n}.png')
    pg.click('[data-set="theme"][data-value="light"]'); pg.wait_for_timeout(400)
    pg.screenshot(path='/tmp/e2e-08-settings-desktop-light.png')
    pg.evaluate("localStorage.clear()"); pg.goto(APP); pg.wait_for_timeout(800)
    pg.screenshot(path='/tmp/e2e-09-signin-desktop.png')
    ok(not errors, f'no script errors ({errors[:2]})')
    b.close()

passed = sum(1 for r, _ in results if r)
print(f'\n{passed}/{len(results)} checks passed')
sys.exit(0 if passed == len(results) else 1)
