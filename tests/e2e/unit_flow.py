# Browser walkthrough of the first lesson (A1.M00.U1), the Learning Path grid, the daily times
# and the logo. Runs against the app on :4173 and the fake API. Speech is replaced by a recorder,
# so the test can check which voice and speed are used without real audio.
# Usage: python3 tests/e2e/unit_flow.py <api-base-url>   (screenshots go to /tmp/u-*.png)
import json, sys, subprocess, urllib.request
from playwright.sync_api import sync_playwright

API = sys.argv[1]
APP = 'http://localhost:4173/'
results = []
def ok(cond, label):
    results.append((bool(cond), label)); print(('ok  ' if cond else 'FAIL ') + label)
def db(sql):
    return subprocess.run(['psql', '-X', '-tA', '-d', 'el_ui', '-c', sql], capture_output=True, text=True).stdout.strip()
def last_link(email, kind):
    mails = json.loads(urllib.request.urlopen(f'{API}/__mails').read())
    return [m for m in mails if m['to'] == email and m['type'] == kind][-1]['link']

FAKE_SPEECH = """
(() => {
  const voices = window.__voices || [];
  window.__spoken = [];
  class U { constructor(t) { this.text = t; } }
  window.SpeechSynthesisUtterance = U;
  const synth = { getVoices: () => window.__voices || [], speak: (u) => window.__spoken.push({ text: u.text, lang: u.voice && u.voice.lang, rate: u.rate }),
    cancel() {}, addEventListener() {} };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.__played = [];
  window.Audio = class { constructor(src) { this.src = src; } play() { window.__played.push(this.src); return Promise.resolve(); } pause() {} };
})();
"""

audio_keys = []
def account(b, email, voices):
    ctx = b.new_context(viewport={'width': 1440, 'height': 900})
    ctx.on('request', lambda r: audio_keys.append(r.url.split('key=eq.')[1].split('&')[0].replace('%2F', '/')) if '/rest/v1/audio' in r.url and 'key=eq.' in r.url else None)
    ctx.add_init_script(f"window.__voices = {json.dumps(voices)};" + FAKE_SPEECH)
    pg = ctx.new_page()
    errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(APP); pg.click('text=Crear cuenta con código de acceso')
    pg.fill('#name', email.split('@')[0].title()); pg.fill('#email', email); pg.fill('#password', 'Clave-segura-26'); pg.fill('#code', 'prueba de acceso')
    pg.click('button[type=submit]'); pg.wait_for_timeout(600)
    pg.goto(last_link(email, 'email')); pg.wait_for_timeout(1500)
    return ctx, pg, errors

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')

    # --- Device with a British voice
    ctx, pg, errors = account(b, 'luz@example.test', [{'name': 'Daniel', 'lang': 'en-GB', 'localService': True}, {'name': 'Samantha', 'lang': 'en-US', 'localService': True}])
    ok(pg.is_visible('text=Hola, Luz'), 'signed in')

    # Daily times
    pg.goto(APP + '#/today'); pg.wait_for_timeout(700)
    times = pg.eval_on_selector_all('[data-time]', 'els => els.map(e => e.dataset.time)')
    ok(times == ['10', '15', '20', '30'], f'Today offers 10, 15, 20 and 30 min ({times})')
    ok(pg.get_attribute('[data-time="20"]', 'aria-pressed') == 'true', 'new accounts start at 20 min')

    # Learning Path grid: 3 / 2 / 1 per row
    for w, h, n, want in [(1440, 900, 'desktop', 3), (834, 1112, 'tablet', 2), (390, 844, 'mobile', 1)]:
        pg.set_viewport_size({'width': w, 'height': h}); pg.goto(APP + '#/path/A1'); pg.wait_for_timeout(900)
        tops = pg.eval_on_selector_all('.modules > .module', 'els => els.slice(0, 6).map(e => Math.round(e.getBoundingClientRect().top))')
        per_row = tops.count(tops[0])
        ok(per_row == want, f'Learning Path shows {want} module(s) per row on {n} ({per_row})')
        ratio = pg.eval_on_selector('.module__art img', 'e => e.getBoundingClientRect().width / e.getBoundingClientRect().height')
        ok(abs(ratio - 16 / 9) < 0.05, f'module illustration is lower (16:9) on {n}')
        pg.screenshot(path=f'/tmp/u-01-path-{n}.png')

    # Logo in the menu (rail on tablet) and in the tab
    pg.set_viewport_size({'width': 834, 'height': 1112}); pg.goto(APP + '#/today'); pg.wait_for_timeout(600)
    ok(pg.is_visible('.rail__brand img') and 'EL' not in pg.inner_text('.rail__brand'), 'menu shows the logo instead of EL')
    ok(pg.evaluate("[...document.querySelectorAll('link[rel=icon]')].every(l => l.href.includes('brand/favicon'))"), 'browser tab uses the logo')
    ok(pg.evaluate("document.querySelector('link[rel=apple-touch-icon]').href.includes('brand/apple-touch-icon.png')"), 'phone icon uses the logo')
    for f in ['brand/logo.png', 'brand/favicon-32.png', 'brand/apple-touch-icon.png', 'brand/icon-192.png', 'manifest.webmanifest']:
        ok(pg.request.get(APP + f).status == 200, f'{f} is published')
    pg.screenshot(path='/tmp/u-02-rail-light.png')

    # The unit
    pg.set_viewport_size({'width': 1440, 'height': 900}); pg.goto(APP + '#/unit/A1.M00.U1'); pg.wait_for_timeout(1500)
    # The lesson text itself is private content: the test reads it from the server instead of keeping it here.
    lesson = pg.evaluate("fetch('%s/rest/v1/lessons?select=body', {headers: {apikey: 'x', 'Accept-Profile': 'content', Authorization: 'Bearer ' + JSON.parse(localStorage.getItem('english-lab-auth')).access_token}}).then(r => r.json())" % API)
    body = lesson[0]['body']; exercises = body['exercises']
    ok(all(pg.is_visible(f'#sec-{sec["id"]}') for sec in body['sections']) and pg.is_visible('text=Vocabulario') and pg.is_visible('text=Ejercicios'), 'the unit shows explanation, vocabulary and exercises')
    ok(not pg.is_visible('[data-lesson-placeholder]'), 'no "coming in MVP 5" card on a unit with a lesson')
    ok(pg.locator('.letter').count() == 26, '26 letters with their pronunciation')
    ok(not pg.is_visible('.lesson-voice .form-msg'), 'no warning when there is a British voice')
    ok(db("select status from app.unit_progress p join auth.users u on u.id=p.user_id where u.email='luz@example.test'") == 'started', 'opening the unit saves it as started')
    has_audio = bool(body.get('audio'))
    ok(has_audio and len(body['audio']) >= 20, f'the lesson has its own audio files ({len(body.get("audio", {}))} texts)')
    last_letter = [l for l in 'ZYXWVUTSRQPONMLKJIHGFEDCBA' if l in body['audio']][0]
    pg.locator('.letter', has_text=last_letter).first.click(); pg.wait_for_timeout(500)
    ok(len(pg.evaluate('window.__played')) == 1 and pg.evaluate('window.__spoken.length') == 0, f"letters play the recorded/generated file, not the browser voice ({pg.evaluate('[window.__played.length, window.__spoken.length]')})")
    ok(audio_keys and audio_keys[-1] == body['audio'][last_letter]['normal'], f'the right file is loaded for {last_letter} ({audio_keys[-1:]})')
    vocab_says = [w['example']['say'] if w.get('example') else w['en'] for w in body['vocabulary']]
    ok(all((pg.locator(f'[data-say="{t}"]').count() > 0) == (t in body['audio']) for t in vocab_says), 'only audio that passed the check has a button')
    ex_words = [w for w in body['vocabulary'] if w.get('example')]
    ok(all(pg.is_visible(f'text={w["example"]["show"]}') for w in ex_words), f'vocabulary «at»/«dot» show their example email ({len(ex_words)})')
    pg.click('#sec-groups .audio__btn--slow >> nth=0'); pg.wait_for_timeout(500)
    ok(audio_keys[-1].endswith('-slow.mp3'), f'the slow button loads the slow version ({audio_keys[-1]})')
    anon = pg.evaluate("fetch('%s/rest/v1/audio?select=key&key=eq.' + encodeURIComponent('%s'), {headers: {apikey: 'x', 'Accept-Profile': 'content'}}).then(r => r.status)" % (API, body['audio'][last_letter]['normal']))
    ok(anon in (401, 403), f'without a session the audio cannot be downloaded (HTTP {anon})')
    pg.screenshot(path='/tmp/u-03-unit-top.png', full_page=False)

    # Exercises: one wrong on purpose, the rest right
    first = pg.locator('#ex-listen-letter .ex-item').first
    first.locator('.audio__btn').first.click()
    item0 = exercises[0]['items'][0]
    pg.wait_for_timeout(400)
    ok(audio_keys[-1] == body['audio'][item0['say']]['normal'], 'the listening item plays its audio')
    wrong = next(o for o in item0['options'] if o != item0['answer'])
    first.get_by_role('button', name=wrong, exact=True).click(); pg.wait_for_timeout(200)
    ok('No es correcto' in first.inner_text() and item0['why'] in first.inner_text(), 'a wrong answer is corrected with the explanation')
    typed_first = next(ex['id'] for ex in exercises if ex['type'] == 'listen_type')
    for ex in exercises:
        for i, item in enumerate(ex['items']):
            node = pg.locator(f'#ex-{ex["id"]} .ex-item').nth(i)
            if node.locator('.form-msg').count(): continue
            if ex['type'] == 'listen_type':
                value = item['answers'][0].upper() if ex['id'] == typed_first else item['answers'][0]
                node.locator('input').fill(f'  {value} '); node.locator('button[type=submit]').click()
            else:
                node.get_by_role('button', name=item['answer'], exact=True).click()
            pg.wait_for_timeout(60)
    pg.wait_for_timeout(800)
    total = sum(len(ex['items']) for ex in exercises)
    ok(pg.is_visible(f'text=Resultado: {total - 1} de {total}'), f'final result shown ({total - 1} de {total})')
    typed = next(ex['id'] for ex in exercises if ex['type'] == 'listen_type')
    ok('Correcto.' in pg.inner_text(f'#ex-{typed}'), 'typed answers ignore capitals and spaces')
    status = db("select status from app.unit_progress p join auth.users u on u.id=p.user_id where u.email='luz@example.test'")
    ok(status == 'mastered', f'finishing with 90% or more saves the unit as mastered ({status})')
    pg.screenshot(path='/tmp/u-04-unit-result.png')
    pg.reload(); pg.wait_for_timeout(1500)
    ok(pg.is_visible('text=Dominada'), 'after reloading, the unit shows it is mastered')
    last = exercises[-1]['id']
    pg.locator(f'#ex-{last} .ex-opt').first.click(); pg.wait_for_timeout(200)
    pg.click(f'[data-reset="{last}"]'); pg.wait_for_timeout(200)
    ok(pg.locator(f'#ex-{last} .form-msg').count() == 0, 'an exercise can be repeated')
    ok(db("select status from app.unit_progress p join auth.users u on u.id=p.user_id where u.email='luz@example.test'") == 'mastered', 'repeating never lowers the saved progress')

    # Dark mode
    pg.goto(APP + '#/settings'); pg.wait_for_timeout(600); pg.click('[data-set="theme"][data-value="dark"]'); pg.wait_for_timeout(500)
    pg.goto(APP + '#/unit/A1.M00.U1'); pg.wait_for_timeout(1200)
    pg.screenshot(path='/tmp/u-05-unit-dark.png')
    pg.set_viewport_size({'width': 834, 'height': 1112}); pg.goto(APP + '#/today'); pg.wait_for_timeout(600)
    pg.screenshot(path='/tmp/u-06-rail-dark.png')
    ok(not errors, f'no script errors ({errors[:2]})')
    ctx.close()

    # --- Audio cannot load and the device has no British voice: clear warning, no American fallback
    ctx, pg, errors = account(b, 'mar@example.test', [{'name': 'Samantha', 'lang': 'en-US', 'localService': True}])
    pg.route('**/rest/v1/audio**', lambda route: route.abort())
    pg.goto(APP + '#/unit/A1.M00.U1'); pg.wait_for_timeout(1500)
    pg.locator('.letter').first.click(); pg.wait_for_timeout(5000)
    ok(pg.evaluate('window.__spoken.length') == 0, 'the American voice is never used as a fallback')
    ok('No se ha podido cargar el audio' in pg.inner_text('.lesson-voice'), f"a letter never falls back to the browser voice; the unit says the audio did not load ({pg.inner_text('.lesson-voice')[:80]!r})")
    pg.set_viewport_size({'width': 390, 'height': 844}); pg.wait_for_timeout(300)
    pg.screenshot(path='/tmp/u-07-unit-mobile-novoice.png')
    ctx.close()

    # Sign-in screen logo, light and dark
    ctx = b.new_context(viewport={'width': 1440, 'height': 900}, color_scheme='dark'); pg = ctx.new_page()
    pg.goto(APP); pg.wait_for_timeout(800)
    ok(pg.is_visible('.auth__logo'), 'the sign-in screen shows the logo')
    pg.screenshot(path='/tmp/u-08-signin-dark.png'); ctx.close()
    b.close()

passed = sum(1 for r, _ in results if r)
print(f'\n{passed}/{len(results)} checks passed')
sys.exit(0 if passed == len(results) else 1)
