// Lesson of a unit (MVP 5 structure): explanation, vocabulary and exercises with immediate correction.
// Answers live in memory while the app is open, so a re-render never loses them.
import { esc } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { loadLesson, loadAudio } from '../data/content-source.js';
import { getUnitProgress, saveUnitProgress } from '../lib/account.js';
import { speak, pickVoice, speechSupported, voicesKnown, wantedAccent, onVoicesChange } from '../lib/speech.js';

const answers = new Map(); // `${unit}:${exercise}` -> Map(itemIndex -> { value, ok })
const sets = (unit, ex) => {
  const k = `${unit}:${ex}`;
  if (!answers.has(k)) answers.set(k, new Map());
  return answers.get(k);
};
const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

// Audio of the lesson being drawn: a text whose audio did not pass the check gets no audio button.
let audioMap = null;
const play = (text, label = 'Escuchar') => (audioMap && !audioMap[text]) ? '' : `<span class="audio" role="group" aria-label="${esc(label)}">
  <button class="audio__btn" type="button" data-say="${esc(text)}" aria-label="${esc(label)}">${icon('audio', 18)}</button>
  <button class="audio__btn audio__btn--slow" type="button" data-say="${esc(text)}" data-slow aria-label="${esc(label)} más lento">${icon('audio', 18)}<small>lento</small></button>
</span>`;

function voiceNotice(lesson) {
  if (lesson?.audio && Object.keys(lesson.audio).length) return '';
  if (!speechSupported()) return `<p class="form-msg form-msg--warn">Este navegador no puede reproducir audio de voz. Puedes seguir la unidad con la pronunciación escrita (IPA).</p>`;
  if (!voicesKnown()) return '';
  if (pickVoice()) return '';
  return `<p class="form-msg form-msg--warn">Este dispositivo no tiene ninguna voz ${wantedAccent()} instalada, así que el audio está desactivado (no se usa otro acento). Puedes añadir una voz de inglés (Reino Unido) en los ajustes de voz o accesibilidad del sistema y volver a abrir la unidad. Mientras tanto tienes la pronunciación escrita (IPA).</p>`;
}

function renderSection(sec) {
  const text = (sec.text || []).map((p) => `<p>${esc(p)}</p>`).join('');
  let extra = '';
  if (sec.letters) {
    extra = `<div class="letters">${sec.letters.map((l) => `<button class="letter" type="button" data-say="${esc(l.say || l.letter)}"><b>${esc(l.letter)}</b><span>${esc(l.ipa)}</span></button>`).join('')}</div>
      <p class="note">Toca una letra para oírla. Para oírla más lenta: ${play('A, B, C', 'Escuchar A, B, C')}</p>`;
  }
  if (sec.groups) {
    extra = `<ul class="sound-groups">${sec.groups.map((g) => `<li><span class="sound-groups__ipa">${esc(g.sound)}</span><span class="sound-groups__letters">${g.letters.map(esc).join(' · ')}</span>${play(g.letters.join(', '), `Escuchar ${g.letters.join(', ')}`)}</li>`).join('')}</ul>`;
  }
  if (sec.tips) {
    extra = `<div class="tips">${sec.tips.map((t) => `<div class="tip"><b>${esc(t.title)}</b><p>${esc(t.text)}</p></div>`).join('')}</div>`;
  }
  if (sec.examples) {
    extra = `<ul class="examples">${sec.examples.map((e) => `<li>${play(e.en)}<span><b lang="en-GB">${esc(e.en)}</b><small>${esc(e.es)}</small></span></li>`).join('')}</ul>`;
  }
  return `<section class="panel lesson-block" id="sec-${esc(sec.id)}"><h2 class="panel__title">${esc(sec.title)}</h2>${text}${extra}</section>`;
}

function renderVocabulary(list = []) {
  if (!list.length) return '';
  return `<section class="panel lesson-block"><h2 class="panel__title">Vocabulario</h2>
    <ul class="examples">${list.map((w) => w.example
      // «at», «dot»: the button reads a whole example email, shown next to the word.
      ? `<li>${play(w.example.say, `Escuchar el ejemplo ${w.example.show}`)}<span><b lang="en-GB">${esc(w.en)}</b><small>${esc(w.es)}</small><small class="vocab-example">Ejemplo: <span lang="en-GB">${esc(w.example.show)}</span></small></span></li>`
      : `<li>${play(w.en)}<span><b lang="en-GB">${esc(w.en)}</b><small>${esc(w.es)}</small></span></li>`).join('')}</ul>
  </section>`;
}

function renderItem(unit, ex, item, i) {
  const done = sets(unit, ex.id).get(i);
  const prompt = item.prompt ? `<p class="ex-item__prompt">${esc(item.prompt).replace(/\n/g, '<br>')}</p>` : '';
  const listen = item.say ? play(item.say) : '';
  let control;
  if (ex.type === 'listen_type') {
    control = `<form class="ex-type" data-ex="${esc(ex.id)}" data-i="${i}">
      <input class="ex-type__input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" lang="en" aria-label="Tu respuesta" value="${esc(done?.value || '')}" ${done ? 'disabled' : ''}>
      ${done ? '' : '<button class="btn-secondary" type="submit">Comprobar</button>'}
    </form>`;
  } else {
    control = `<div class="chips chips--wrap" role="group" aria-label="Opciones">${item.options.map((o) => {
      const chosen = done?.value === o;
      const state = done ? (o === item.answer ? 'right' : chosen ? 'wrong' : '') : '';
      return `<button class="chip ex-opt${state ? ' ex-opt--' + state : ''}" type="button" data-ex="${esc(ex.id)}" data-i="${i}" data-value="${esc(o)}" ${done ? 'disabled' : ''} aria-pressed="${chosen}">${esc(o)}</button>`;
    }).join('')}</div>`;
  }
  const answer = ex.type === 'listen_type' ? item.answers[0] : item.answer;
  const feedback = done ? `<p class="form-msg ${done.ok ? 'form-msg--ok' : 'form-msg--error'}" role="status">${done.ok ? 'Correcto.' : `No es correcto. La respuesta es <b lang="en-GB">${esc(answer)}</b>.`} ${esc(item.why || '')}</p>` : '';
  return `<li class="ex-item">${listen}${prompt}${control}${feedback}</li>`;
}

function renderExercises(unit, list = []) {
  if (!list.length) return '';
  const total = list.reduce((n, ex) => n + ex.items.length, 0);
  const answered = list.reduce((n, ex) => n + sets(unit, ex.id).size, 0);
  const right = list.reduce((n, ex) => n + [...sets(unit, ex.id).values()].filter((a) => a.ok).length, 0);
  const finished = answered === total;
  return `<div class="section-head"><h2>Ejercicios</h2><span>${answered} de ${total} respondidas</span></div>
    ${list.map((ex) => `<section class="panel lesson-block" id="ex-${esc(ex.id)}">
      <h3 class="panel__title" tabindex="-1">${esc(ex.title)}</h3>
      <ol class="ex-list">${ex.items.map((item, i) => renderItem(unit, ex, item, i)).join('')}</ol>
      ${sets(unit, ex.id).size ? `<button class="btn-secondary" type="button" data-reset="${esc(ex.id)}">Repetir este ejercicio</button>` : ''}
    </section>`).join('')}
    ${finished ? `<section class="panel lesson-block lesson-result"><h2 class="panel__title">Resultado: ${right} de ${total}</h2>
      <p>${right / total >= 0.9 ? 'Unidad dominada. Ya está guardada en tu progreso.' : 'Unidad completada y guardada en tu progreso. Puedes repetir los ejercicios en los que has fallado.'}</p></section>` : ''}`;
}

export function renderLesson(unit, lesson, status) {
  if (!lesson) return '';
  audioMap = lesson.audio && Object.keys(lesson.audio).length ? lesson.audio : null;
  const credits = (lesson.audio_credits || []);
  const voices = (lesson.audio_voices || []).map((v) => ({ bm_george: 'George (bm_george)', bf_emma: 'Emma (bf_emma)' }[v] || v));
  const sources = (lesson.sources || []).length || credits.length
    ? `<details class="lesson-sources"><summary>Fuentes y créditos</summary>
      ${(lesson.sources || []).length ? `<p>Pronunciación:</p><ul>${lesson.sources.map((s) => `<li>${esc(s.what)}: ${esc(s.where)}</li>`).join('')}</ul>` : ''}
      ${credits.length ? `<p>Grabaciones de letras de Wikimedia Commons, recortadas, con el volumen igualado y con versión lenta (las adaptaciones mantienen la licencia de cada original):</p>
        <ul>${credits.map((c) => `<li>${esc(c.text)}: <a href="${esc(c.page)}" target="_blank" rel="noopener">${esc(c.file.replace('File:', ''))}</a>, ${esc(c.author || 'autor no indicado')}, ${c.licence_url ? `<a href="${esc(c.licence_url)}" target="_blank" rel="noopener">${esc(c.licence)}</a>` : esc(c.licence)}</li>`).join('')}</ul>` : ''}
      ${voices.length ? `<p>Audio generado con Kokoro-82M (licencia Apache 2.0), voces ${esc(voices.join(' y '))}.</p>` : ''}
    </details>` : '';
  const badge = status ? `<span class="state__tag">${{ started: 'Empezada', completed: 'Completada', mastered: 'Dominada' }[status]}</span>` : '';
  return `<div class="lesson-voice">${voiceNotice(lesson)}</div>
    <section class="panel lesson-block"><span class="panel__title">Objetivo ${badge}</span><p>${esc(lesson.goal)}</p></section>
    ${(lesson.sections || []).map(renderSection).join('')}
    ${renderVocabulary(lesson.vocabulary)}
    ${renderExercises(unit, lesson.exercises)}
    ${sources}`;
}

// Fills #lesson once the lesson arrives and keeps it interactive without re-rendering the app.
export async function bindLesson(root, unit) {
  const box = root.querySelector('#lesson');
  if (!box) return;
  let lesson;
  try { lesson = await loadLesson(unit); } catch { box.innerHTML = '<p class="form-msg form-msg--error">No se ha podido cargar la lección. Vuelve a probar en unos minutos.</p>'; return; }
  if (!box.isConnected) return;
  if (!lesson) { root.querySelectorAll('[data-lesson-placeholder]').forEach((n) => { n.hidden = false; }); return; }
  root.querySelectorAll('[data-lesson-placeholder]').forEach((n) => n.remove());
  let status = await getUnitProgress(unit);
  if (!status) { await saveUnitProgress(unit, 'started'); status = 'started'; }
  const draw = (focusSel) => {
    if (!box.isConnected) return;
    box.innerHTML = renderLesson(unit, lesson, status);
    if (focusSel) box.querySelector(focusSel)?.focus();
  };
  draw();
  const stopVoices = onVoicesChange(() => { if (box.isConnected) box.querySelector('.lesson-voice').innerHTML = voiceNotice(lesson); else stopVoices(); });

  // Recorded or generated audio first; the device's voice only if a file is missing or cannot load.
  let player = null;
  const playText = async (text, slow, button) => {
    const files = lesson.audio?.[text];
    player?.pause();
    if (files) {
      button.setAttribute('aria-busy', 'true');
      try {
        // If the file does not arrive in a few seconds (no connection), use the device voice instead of waiting.
        const url = await Promise.race([loadAudio(slow ? files.slow : files.normal), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 4000))]);
        player = new Audio(url);
        await player.play();
        return;
      } catch { /* fall back to the device voice */ } finally { button.removeAttribute('aria-busy'); }
    }
    // Letters only ever sound with George's voice: never the browser's.
    if (/^[A-Z]$/.test(text)) { box.querySelector('.lesson-voice').innerHTML = '<p class="form-msg form-msg--warn">No se ha podido cargar el audio. Comprueba la conexión y vuelve a probar.</p>'; return; }
    if (!speak(text, { slow })) box.querySelector('.lesson-voice').innerHTML = voiceNotice(null) || '<p class="form-msg form-msg--warn">No se ha podido reproducir el audio. Comprueba la conexión y vuelve a probar.</p>';
  };

  const finish = async () => {
    const all = lesson.exercises.every((ex) => sets(unit, ex.id).size === ex.items.length);
    if (!all) return;
    const total = lesson.exercises.reduce((n, ex) => n + ex.items.length, 0);
    const right = lesson.exercises.reduce((n, ex) => n + [...sets(unit, ex.id).values()].filter((a) => a.ok).length, 0);
    const next = right / total >= 0.9 ? 'mastered' : 'completed';
    await saveUnitProgress(unit, next);
    status = await getUnitProgress(unit);
    draw();
  };
  const answer = (exId, i, value) => {
    const ex = lesson.exercises.find((e) => e.id === exId);
    const item = ex?.items[Number(i)];
    if (!item || sets(unit, exId).has(Number(i))) return;
    const ok = ex.type === 'listen_type' ? item.answers.some((a) => norm(a) === norm(value)) : value === item.answer;
    sets(unit, exId).set(Number(i), { value, ok });
    draw(`#ex-${CSS.escape(exId)} .ex-item:nth-child(${Number(i) + 1}) .form-msg`);
    finish();
  };

  box.addEventListener('click', (e) => {
    const say = e.target.closest('[data-say]');
    if (say) { playText(say.dataset.say, say.hasAttribute('data-slow'), say); return; }
    const opt = e.target.closest('.ex-opt');
    if (opt && !opt.disabled) { answer(opt.dataset.ex, opt.dataset.i, opt.dataset.value); return; }
    const reset = e.target.closest('[data-reset]');
    if (reset) { sets(unit, reset.dataset.reset).clear(); draw(`#ex-${CSS.escape(reset.dataset.reset)} h3`); }
  });
  box.addEventListener('submit', (e) => {
    const form = e.target.closest('.ex-type');
    if (!form) return;
    e.preventDefault();
    const value = form.querySelector('input').value;
    if (!value.trim()) return;
    answer(form.dataset.ex, form.dataset.i, value);
  });
}
