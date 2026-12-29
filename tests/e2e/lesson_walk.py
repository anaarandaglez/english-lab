# Works through whole lessons in the browser, answering every exercise with the published solution.
# Checks the template (three parts, index, numbered exercises), that every listening question has audio,
# that each answer is accepted, and that the unit is saved as mastered. Light and dark, desktop and phone.
# The lesson text is read from the server, so no course content lives in this public file.
# Usage: python3 tests/e2e/lesson_walk.py <api-base-url> A1.M00.U2 [A1.M00.U3 ...]
import json, sys, subprocess, urllib.request
from playwright.sync_api import sync_playwright

API, UNITS = sys.argv[1], sys.argv[2:]
APP = 'http://localhost:4173/'
results = []
def ok(cond, label):
    results.append((bool(cond), label)); print(('ok  ' if cond else 'FAIL ') + label)
def db(sql):
    return subprocess.run(['psql', '-X', '-tA', '-d', 'el_ui', '-c', sql], capture_output=True, text=True).stdout.strip()

FAKE_AUDIO = "window.__played = []; window.Audio = class { constructor(s) { this.src = s; } play() { window.__played.push(this.src); setTimeout(() => this.onended && this.onended(), 5); return Promise.resolve(); } pause() {} };"

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for n, unit in enumerate(UNITS):
        for vp, scheme in [({'width': 1440, 'height': 900}, 'light'), ({'width': 390, 'height': 844}, 'dark')]:
            tag = f"{unit} {'desktop' if vp['width'] > 800 else 'mobile'}/{scheme}"
            ctx = b.new_context(viewport=vp, color_scheme=scheme)
            ctx.add_init_script(FAKE_AUDIO)
            pg = ctx.new_page()
            errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
            email = f"walk{n}{vp['width']}{scheme}@example.test"
            pg.goto(APP); pg.click('text=Crear cuenta con código de acceso')
            pg.fill('#name', 'Walker'); pg.fill('#email', email); pg.fill('#password', 'Clave-segura-26'); pg.fill('#code', 'prueba de acceso')
            pg.click('button[type=submit]'); pg.wait_for_timeout(600)
            mails = json.loads(urllib.request.urlopen(f'{API}/__mails').read())
            pg.goto([m for m in mails if m['to'] == email][-1]['link']); pg.wait_for_timeout(1500)
            pg.goto(f'{APP}#/unit/{unit}'); pg.wait_for_timeout(2000)
            body = pg.evaluate("u => fetch('%s/rest/v1/lessons?select=body&unit_code=eq.' + u, {headers: {apikey: 'x', 'Accept-Profile': 'content', Authorization: 'Bearer ' + JSON.parse(localStorage.getItem('english-lab-auth')).access_token}}).then(r => r.json())" % API, unit)[0]['body']
            audio, exs = body.get('audio', {}), body['exercises']
            ok(pg.locator('.part').count() == 3 and pg.locator('.lesson-nav__link').count() == 3, f'{tag}: three parts and the index')
            ok(pg.locator('.lesson-sec__num').count() == len(body['sections']), f'{tag}: {len(body["sections"])} numbered sections in Aprende')
            boxes = [len([x for x in [s.get('key')] + s.get('watch', []) if x]) for s in body['sections']]
            ok(max(boxes) <= 2, f'{tag}: at most two Clave/Ojo boxes per section ({boxes})')
            ok(all(it.get('say') in audio for ex in exs if ex['type'].startswith('listen') for it in ex['items']), f'{tag}: every listening question has its own audio')
            ok(pg.locator('.ex-sec__count').first.inner_text().startswith(f'Ejercicio 1 de {len(exs)}'), f'{tag}: exercises numbered (1 de {len(exs)})')
            want_rem = [ex['remember'] for ex in exs if ex.get('remember')]
            shown = [t.replace('Recuerda: ', '', 1) for t in pg.locator('.ex-remember').all_inner_texts()]
            ok(shown == want_rem, f'{tag}: every «Recuerda» line is shown above its exercise ({len(want_rem)})')
            for s in body['sections']:
                if s.get('dialogue'):
                    ok(pg.locator(f'#sec-{s["id"]} .dialogue__line').count() == len(s['dialogue']), f'{tag}: dialogue «{s["id"]}» with {len(s["dialogue"])} lines')
                    before = len(pg.evaluate('window.__played'))
                    btn = pg.locator(f'#sec-{s["id"]} [data-dialogue]')
                    if btn.count():
                        btn.click(); pg.wait_for_timeout(400 * len(s['dialogue']) + 1500)
                        ok(len(pg.evaluate('window.__played')) - before == len(s['dialogue']), f'{tag}: «Escuchar el diálogo entero» plays every line')
            # Answer everything with the published solution.
            for ex in exs:
                for i, it in enumerate(ex['items']):
                    node = pg.locator(f'#ex-{ex["id"]} .ex-item').nth(i)
                    if ex['type'] == 'listen_type':
                        node.locator('input').fill(it['answers'][0]); node.locator('button[type=submit]').click()
                    elif ex['type'] == 'order':
                        for w in it['answer'].split(' '):
                            node.locator('.order__pool').get_by_role('button', name=w, exact=True).first.click(); pg.wait_for_timeout(30)
                        node.locator('[data-order-check]').click()
                    else:
                        node.get_by_role('button', name=it['answer'], exact=True).click()
                    pg.wait_for_timeout(40)
                done = pg.locator(f'#ex-{ex["id"]} .form-msg--ok').count()
                ok(done == len(ex['items']), f'{tag}: «{ex["id"]}» ({ex["type"]}) accepts every published answer ({done}/{len(ex["items"])})')
            total = sum(len(ex['items']) for ex in exs)
            pg.wait_for_timeout(800)
            ok(pg.is_visible(f'text=Resultado: {total} de {total}'), f'{tag}: result {total} de {total}')
            ok(pg.locator('.ex-overview a.is-done').count() == len(exs), f'{tag}: every exercise marked as done in the overview')
            status = db(f"select status from app.unit_progress p join auth.users u on u.id=p.user_id where u.email='{email}' and unit_code='{unit}'")
            ok(status == 'mastered', f'{tag}: saved as mastered ({status})')
            # A wrong word order is corrected.
            orders = [ex for ex in exs if ex['type'] == 'order']
            if orders:
                ex = orders[0]; pg.click(f'[data-reset="{ex["id"]}"]'); pg.wait_for_timeout(200)
                node = pg.locator(f'#ex-{ex["id"]} .ex-item').nth(0)
                for w in reversed(ex['items'][0]['answer'].split(' ')):
                    node.locator('.order__pool').get_by_role('button', name=w, exact=True).first.click(); pg.wait_for_timeout(30)
                node.locator('[data-order-check]').click(); pg.wait_for_timeout(200)
                ok(node.locator('.form-msg--error').count() == 1 and ex['items'][0]['answer'] in node.inner_text(), f'{tag}: a wrong order is marked and shows the right sentence')
            pg.evaluate('window.scrollTo(0, 0)'); pg.wait_for_timeout(200)
            pg.screenshot(path=f'/tmp/walk-{unit}-{vp["width"]}-{scheme}.png')
            ok(not errors, f'{tag}: no script errors ({errors[:2]})')
            ctx.close()
    b.close()

passed = sum(1 for r, _ in results if r)
print(f'\n{passed}/{len(results)} checks passed')
sys.exit(0 if passed == len(results) else 1)
