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
// Numbers typed with spaces or hyphens (0161 496 0012) count as the same digits.
// Numbers dictated in groups (0161 496 0012): the digits must match; spaces and hyphens do not count.
const digitsOnly = (x) => String(x).replace(/[\s-]/g, '');
const sameAnswer = (want, got) => norm(want) === norm(got) || (/^[\d\s-]+$/.test(want) && digitsOnly(want) === digitsOnly(got));
const picks = new Map(); // `${unit}:${exercise}:${item}` -> indices of the words chosen so far
const orderPicks = (unit, ex, i) => { const k = `${unit}:${ex}:${i}`; if (!picks.has(k)) picks.set(k, []); return picks.get(k); };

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

// ---------------------------------------------------------------- part 1 · Aprende
// One idea per block, with its example and its audio next to it. «Clave» (main rule) and «Ojo»
// (typical mistake from Spanish) stand out in boxes; at most two boxes per section.
const exampleOf = (b) => (b.example?.en ? `<span class="idea__example" lang="en-GB">${esc(b.example.en)}</span>` : '');
const idea = (b) => `<div class="idea"><p class="idea__text">${esc(b.text)}</p>${b.say || b.example ? `<div class="idea__side">${exampleOf(b)}${b.say ? play(b.say, `Escuchar ${b.example?.en || b.say}`) : ''}</div>` : ''}</div>`;
const callout = (kind, b) => `<div class="callout callout--${kind}"><span class="callout__label">${kind === 'key' ? 'Clave' : 'Ojo'}</span>
  <div class="callout__body"><p>${esc(b.text)}</p>${b.say ? `<div class="idea__side">${play(b.say, `Escuchar ${b.say}`)}</div>` : ''}</div></div>`;

function renderSection(sec, n) {
  const boxes = [sec.key && callout('key', sec.key), ...(sec.watch || []).map((w) => callout('watch', w))].filter(Boolean).slice(0, 2);
  const blocks = [...(sec.text || []).map((t) => ({ text: t })), ...(sec.blocks || [])].map(idea).join('');
  let extra = '';
  if (sec.letters) {
    extra = `<div class="letters">${sec.letters.map((l) => `<button class="letter" type="button" data-say="${esc(l.say || l.letter)}" aria-label="${esc(l.letter)}, ${esc(l.ipa)}"><b>${esc(l.letter)}</b><span>${esc(l.ipa)}</span></button>`).join('')}</div>
      ${audioMap?.['A, B, C'] || !audioMap ? `<div class="idea"><p class="idea__text">Para oír letras seguidas, más despacio:</p><div class="idea__side"><span class="idea__example" lang="en-GB">A, B, C</span>${play('A, B, C', 'Escuchar A, B, C')}</div></div>` : ''}`;
  }
  if (sec.cards) {
    extra = `<div class="letters cards">${sec.cards.map((c) => `<button class="letter card" type="button" data-say="${esc(c.say || c.small)}" aria-label="${esc(c.big)}, ${esc(c.small)}"><b>${esc(c.big)}</b><span lang="en-GB">${esc(c.small)}</span></button>`).join('')}</div>`;
  }
  if (sec.dialogue) {
    extra = `<ol class="dialogue">${sec.dialogue.map((l) => `<li class="dialogue__line dialogue__line--${l.who === 'Emma' ? 'emma' : 'george'}">
      <span class="dialogue__who">${esc(l.who)}</span>
      <span class="dialogue__text"><b lang="en-GB">${esc(l.en)}</b>${l.es ? `<small>${esc(l.es)}</small>` : ''}</span>
      ${play(l.say || l.en, `Escuchar a ${l.who}`)}</li>`).join('')}</ol>
      ${sec.dialogue.every((l) => !audioMap || audioMap[l.say || l.en]) ? `<button class="btn-secondary dialogue__all" type="button" data-dialogue="${esc(sec.id)}">${icon('audio', 18)} Escuchar el diálogo entero</button>` : ''}`;
  }
  if (sec.groups) {
    extra = `<ul class="sound-groups">${sec.groups.map((g) => `<li><span class="sound-groups__ipa">${esc(g.sound)}</span><span class="sound-groups__letters">${g.letters.map(esc).join(' · ')}</span>${play(g.letters.length > 1 ? g.letters.join(', ') : g.letters[0], `Escuchar ${g.letters.join(', ')}`)}</li>`).join('')}</ul>`;
  }
  if (sec.tips) {
    extra = `<div class="tips">${sec.tips.map((t) => `<div class="tip"><b>${esc(t.title)}</b><p>${esc(t.text)}</p></div>`).join('')}</div>`;
  }
  if (sec.examples) {
    extra = `<ul class="examples">${sec.examples.map((e) => `<li>${play(e.en)}<span><b lang="en-GB">${esc(e.en)}</b><small>${esc(e.es)}</small></span></li>`).join('')}</ul>`;
  }
  return `<section class="lesson-sec" id="sec-${esc(sec.id)}">
    <h3 class="lesson-sec__title"><span class="lesson-sec__num">1.${n}</span>${esc(sec.title)}</h3>
    ${boxes.join('')}${blocks}${extra}
  </section>`;
}

// ---------------------------------------------------------------- part 2 · Vocabulario
function renderVocabulary(list = []) {
  if (!list.length) return '';
  return `<ul class="examples vocab-list">${list.map((w) => w.example
      // «at», «dot»: the button reads a whole example email, shown next to the word.
      ? `<li>${play(w.example.say, `Escuchar el ejemplo ${w.example.show}`)}<span><b lang="en-GB">${esc(w.en)}</b><small>${esc(w.es)}</small><small class="vocab-example">Ejemplo: <span lang="en-GB">${esc(w.example.show)}</span></small></span></li>`
      : `<li>${play(w.en)}<span><b lang="en-GB">${esc(w.en)}</b><small>${esc(w.es)}</small></span></li>`).join('')}</ul>`;
}

function renderItem(unit, ex, item, i) {
  const done = sets(unit, ex.id).get(i);
  const prompt = item.prompt ? `<p class="ex-item__prompt">${esc(item.prompt).replace(/\n/g, '<br>')}</p>` : '';
  const listen = item.say ? play(item.say) : '';
  let control;
  if (ex.type === 'order') {
    const picked = orderPicks(unit, ex.id, i);
    const built = done ? done.value.split(' ') : picked.map((k) => item.words[k]);
    control = `<div class="order" data-ex="${esc(ex.id)}" data-i="${i}">
      <div class="order__built" aria-label="Tu frase">${built.length ? built.map((w, k) => `<button class="chip order__word" type="button" ${done ? 'disabled' : `data-order-remove="${k}"`} lang="en-GB">${esc(w)}</button>`).join('') : '<span class="order__hint">Toca las palabras en orden</span>'}</div>
      ${done ? '' : `<div class="order__pool chips chips--wrap">${item.words.map((w, k) => picked.includes(k) ? '' : `<button class="chip order__word" type="button" data-order-pick="${k}" lang="en-GB">${esc(w)}</button>`).join('')}</div>
      <div class="order__actions"><button class="btn-secondary" type="button" data-order-check ${picked.length === item.words.length ? '' : 'disabled'}>Comprobar</button>${picked.length ? '<button class="btn-secondary" type="button" data-order-clear>Borrar</button>' : ''}</div>`}
    </div>`;
  } else if (ex.type === 'listen_type') {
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
  const prettyAnswer = answer;   // phone numbers are written with the same groups as they are dictated
  const feedback = done ? `<p class="form-msg ${done.ok ? 'form-msg--ok' : 'form-msg--error'}" role="status">${done.ok ? 'Correcto.' : `No es correcto. La respuesta es <b lang="en-GB">${esc(prettyAnswer)}</b>.`} ${esc(item.why || '')}</p>` : '';
  return `<li class="ex-item">${listen}${prompt}${control}${feedback}</li>`;
}

// ---------------------------------------------------------------- part 3 · Practica
const exDone = (unit, ex) => sets(unit, ex.id).size === ex.items.length;

function renderExercises(unit, list = []) {
  if (!list.length) return '';
  const total = list.reduce((n, ex) => n + ex.items.length, 0);
  const answered = list.reduce((n, ex) => n + sets(unit, ex.id).size, 0);
  const right = list.reduce((n, ex) => n + [...sets(unit, ex.id).values()].filter((a) => a.ok).length, 0);
  const finished = answered === total;
  return `<ol class="ex-overview" aria-label="Ejercicios">${list.map((ex, i) => `<li><a href="#ex-${esc(ex.id)}" data-jump="ex-${esc(ex.id)}" class="${exDone(unit, ex) ? 'is-done' : ''}" aria-label="Ejercicio ${i + 1}${exDone(unit, ex) ? ', hecho' : ''}">${exDone(unit, ex) ? '✓' : i + 1}</a></li>`).join('')}</ol>
    ${list.map((ex, i) => `<section class="lesson-sec ex-sec${exDone(unit, ex) ? ' is-done' : ''}" id="ex-${esc(ex.id)}">
      <span class="ex-sec__count">Ejercicio ${i + 1} de ${list.length}${exDone(unit, ex) ? ' · <b>Hecho ✓</b>' : sets(unit, ex.id).size ? ` · ${sets(unit, ex.id).size} de ${ex.items.length}` : ''}</span>
      <h3 class="lesson-sec__title" tabindex="-1">${esc(ex.title)}</h3>
      ${ex.remember ? `<p class="ex-remember"><b>Recuerda:</b> ${esc(ex.remember)}</p>` : ''}
      <ol class="ex-list">${ex.items.map((item, j) => renderItem(unit, ex, item, j)).join('')}</ol>
      ${sets(unit, ex.id).size ? `<button class="btn-secondary" type="button" data-reset="${esc(ex.id)}">Repetir este ejercicio</button>` : ''}
    </section>`).join('')}
    ${finished ? `<section class="lesson-result"><h3 class="lesson-sec__title">Resultado: ${right} de ${total}</h3>
      <p>${right / total >= 0.9 ? 'Unidad dominada. Ya está guardada en tu progreso.' : 'Unidad completada y guardada en tu progreso. Puedes repetir los ejercicios en los que has fallado.'}</p></section>` : ''}`;
}

const PARTS = [
  { id: 'aprende', n: 1, title: 'Aprende', color: 'var(--sky)' },
  { id: 'vocabulario', n: 2, title: 'Vocabulario', color: 'var(--mint)' },
  { id: 'practica', n: 3, title: 'Practica', color: 'var(--lilac)' },
];
const partHead = (p, sub) => `<header class="part__head" style="--part:${p.color}"><span class="part__num">${p.n}</span><div><h2 class="part__title" tabindex="-1">${p.title}</h2>${sub ? `<p class="part__sub">${sub}</p>` : ''}</div></header>`;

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
  const exs = lesson.exercises || [];
  const doneCount = exs.filter((ex) => exDone(unit, ex)).length;
  const nav = `<nav class="lesson-nav" aria-label="Partes de la lección">${PARTS.map((p) => `<a class="lesson-nav__link" href="#part-${p.id}" data-jump="part-${p.id}" style="--part:${p.color}"><span class="lesson-nav__num">${p.n}</span><span class="lesson-nav__label">${p.title}</span>${p.id === 'practica' && exs.length ? `<span class="lesson-nav__count">${doneCount}/${exs.length}</span>` : ''}</a>`).join('')}</nav>`;
  return `<div class="lesson-voice">${voiceNotice(lesson)}</div>
    <section class="panel lesson-goal"><span class="panel__title">Objetivo ${badge}</span><p>${esc(lesson.goal)}</p></section>
    ${nav}
    <section class="part" id="part-aprende" style="--part:${PARTS[0].color}">${partHead(PARTS[0], `${(lesson.sections || []).length} apartados`)}
      <div class="part__body">${(lesson.sections || []).map((sec, i) => renderSection(sec, i + 1)).join('')}</div></section>
    <section class="part" id="part-vocabulario" style="--part:${PARTS[1].color}">${partHead(PARTS[1], `${(lesson.vocabulary || []).length} palabras`)}
      <div class="part__body"><section class="lesson-sec">${renderVocabulary(lesson.vocabulary)}</section></div></section>
    <section class="part" id="part-practica" style="--part:${PARTS[2].color}">${partHead(PARTS[2], `${exs.length} ejercicios · ${doneCount} ${doneCount === 1 ? 'hecho' : 'hechos'}`)}
      <div class="part__body">${renderExercises(unit, exs)}</div></section>
    ${sources}`;
}

// Index: marks the part on screen and jumps to a part or an exercise.
function bindNav(box) {
  const links = [...box.querySelectorAll('.lesson-nav__link')];
  const parts = links.map((l) => box.querySelector('#' + l.dataset.jump)).filter(Boolean);
  const mark = () => {
    const navH = (box.querySelector('.lesson-nav')?.getBoundingClientRect().bottom || 0) + 24;
    let current = parts[0];
    for (const p of parts) if (p.getBoundingClientRect().top <= navH) current = p;
    links.forEach((l) => (l.dataset.jump === current?.id ? l.setAttribute('aria-current', 'true') : l.removeAttribute('aria-current')));
  };
  mark();
  return mark;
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
  let markNav = () => {};
  const draw = (focusSel) => {
    if (!box.isConnected) return;
    box.innerHTML = renderLesson(unit, lesson, status);
    markNav = bindNav(box);
    if (focusSel) box.querySelector(focusSel)?.focus();
  };
  draw();
  const onScroll = () => { if (!box.isConnected) { window.removeEventListener('scroll', onScroll); return; } markNav(); };
  window.addEventListener('scroll', onScroll, { passive: true });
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

  // Whole dialogue: each line in turn (George and Emma), with a short pause between lines.
  const playSequence = async (texts, button) => {
    button.setAttribute('aria-busy', 'true');
    try {
      for (const t of texts) {
        const files = lesson.audio?.[t];
        if (!files) continue;
        const url = await loadAudio(files.normal);
        player?.pause();
        player = new Audio(url);
        await new Promise((resolve) => { player.onended = resolve; player.onerror = resolve; player.play().catch(resolve); });
        await new Promise((r) => setTimeout(r, 400));
      }
    } catch { /* stop quietly */ } finally { button.removeAttribute('aria-busy'); }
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
    const ok = ex.type === 'listen_type' ? item.answers.some((a) => sameAnswer(a, value))
      : ex.type === 'order' ? norm(value) === norm(item.answer) : value === item.answer;
    sets(unit, exId).set(Number(i), { value, ok });
    draw(`#ex-${CSS.escape(exId)} .ex-item:nth-child(${Number(i) + 1}) .form-msg`);
    finish();
  };

  box.addEventListener('click', (e) => {
    const jump = e.target.closest('[data-jump]');
    if (jump) {
      // Hash links would change the app route: scroll instead, leaving room for the sticky index.
      e.preventDefault();
      const target = box.querySelector('#' + jump.dataset.jump);
      const navH = box.querySelector('.lesson-nav')?.offsetHeight || 0;
      if (target) {
        window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - navH - 12, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        target.querySelector('h2, h3')?.focus({ preventScroll: true });
      }
      return;
    }
    const say = e.target.closest('[data-say]');
    if (say) { playText(say.dataset.say, say.hasAttribute('data-slow'), say); return; }
    const order = e.target.closest('.order');
    if (order) {
      const exId = order.dataset.ex, i = Number(order.dataset.i);
      const ex = lesson.exercises.find((x) => x.id === exId), item = ex?.items[i];
      const chosen = orderPicks(unit, exId, i);
      const pick = e.target.closest('[data-order-pick]'), remove = e.target.closest('[data-order-remove]');
      if (pick) { chosen.push(Number(pick.dataset.orderPick)); draw(`#ex-${CSS.escape(exId)} .ex-item:nth-child(${i + 1}) .order__pool button, #ex-${CSS.escape(exId)} .ex-item:nth-child(${i + 1}) [data-order-check]`); return; }
      if (remove) { chosen.splice(Number(remove.dataset.orderRemove), 1); draw(`#ex-${CSS.escape(exId)} .ex-item:nth-child(${i + 1}) .order__pool button`); return; }
      if (e.target.closest('[data-order-clear]')) { chosen.length = 0; draw(`#ex-${CSS.escape(exId)} .ex-item:nth-child(${i + 1}) .order__pool button`); return; }
      if (e.target.closest('[data-order-check]') && item && chosen.length === item.words.length) {
        const value = chosen.map((k) => item.words[k]).join(' ');
        chosen.length = 0;
        answer(exId, i, value);
      }
      return;
    }
    const all = e.target.closest('[data-dialogue]');
    if (all) {
      const sec = lesson.sections.find((x) => x.id === all.dataset.dialogue);
      playSequence((sec?.dialogue || []).map((l) => l.say || l.en), all);
      return;
    }
    const opt = e.target.closest('.ex-opt');
    if (opt && !opt.disabled) { answer(opt.dataset.ex, opt.dataset.i, opt.dataset.value); return; }
    const reset = e.target.closest('[data-reset]');
    if (reset) { [...picks.keys()].filter((k) => k.startsWith(`${unit}:${reset.dataset.reset}:`)).forEach((k) => picks.delete(k)); sets(unit, reset.dataset.reset).clear(); draw(`#ex-${CSS.escape(reset.dataset.reset)} h3`); }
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
