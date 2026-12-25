/* Aula participativa — móvil del alumno (spec 010): Aula Quiz, exámenes, «no me he enterado», preguntas anónimas
   y perfil de accesibilidad. Se carga en /assistant/live, después del script de subtítulos. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach((k) => k != null && n.append(k.nodeType ? k : document.createTextNode(String(k))));
    return n;
  };
  const LS = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
               set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } } };
  let sid = LS.get('aula.alumno.sid', null);
  if (!sid || !/^[A-Za-z0-9_-]{8,40}$/.test(sid)) {
    sid = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
    LS.set('aula.alumno.sid', sid);
  }
  let pin = '', st = null, ver = -1, busy = false;

  /* ── Perfil de accesibilidad (R-perfil): vive solo en este móvil ── */
  const DEF = { theme: 'auto', size: 20, font: 'normal', spacing: false, speak: false, easy: false, time: 1, dictate: false };
  let P = { ...DEF, ...LS.get('aula.perfil', {}) };
  const decodeProfile = (code) => { try { const o = JSON.parse(decodeURIComponent(escape(atob(code.replace(/-/g, '+').replace(/_/g, '/'))))); return typeof o === 'object' ? o : null; } catch (e) { return null; } };
  const encodeProfile = () => btoa(unescape(encodeURIComponent(JSON.stringify(P)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  { const m = location.hash.match(/perfil=([\w-]+)/); const o = m && decodeProfile(m[1]); if (o) { P = { ...DEF, ...o }; LS.set('aula.perfil', P); history.replaceState(null, '', location.pathname); } }
  function applyProfile() {
    const b = document.body;
    if (P.theme === 'auto') delete b.dataset.theme; else b.dataset.theme = P.theme;
    b.classList.toggle('hc', P.theme === 'contraste');
    b.classList.toggle('aa-legible', P.font === 'legible');
    b.classList.toggle('aa-spacing', !!P.spacing);
    b.classList.toggle('aa-easy', !!P.easy);
    b.style.fontSize = Math.max(14, Math.min(48, P.size)) + 'px';
    const c = $('#c'); if (c) c.setAttribute('aria-pressed', String(P.theme === 'contraste'));
  }
  const saveProfile = () => { LS.set('aula.perfil', P); applyProfile(); };
  applyProfile();
  // los botones A−/A+/Contraste de la página también actualizan el perfil
  ['m', 'p'].forEach((id) => { const b = $('#' + id); if (b) b.addEventListener('click', () => setTimeout(() => { P.size = parseInt(document.body.style.fontSize, 10) || P.size; LS.set('aula.perfil', P); }, 0)); });
  { const c = $('#c'); if (c) c.addEventListener('click', () => setTimeout(() => { P.theme = document.body.classList.contains('hc') ? 'contraste' : 'auto'; saveProfile(); }, 0)); }

  /* Voz: leer en voz alta y dictar */
  const canSpeak = 'speechSynthesis' in window;
  function speak(t, force) { if (!canSpeak || (!P.speak && !force) || !t) return; const u = new SpeechSynthesisUtterance(t); u.lang = 'es-ES'; speechSynthesis.speak(u); }
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  function dictate(target) {
    if (!Rec) { toast('Este navegador no permite dictar aquí (hace falta Chrome y una dirección https).'); return; }
    const r = new Rec(); r.lang = 'es-ES'; r.interimResults = false;
    r.onresult = (e) => { target.value = (target.value ? target.value + ' ' : '') + e.results[0][0].transcript; target.dispatchEvent(new Event('input')); };
    r.onerror = () => toast('No se pudo usar el micrófono.'); r.start(); toast('🎤 Te escucho…');
  }
  const log = $('#log');
  if (log) new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1 && n.tagName === 'P') speak(n.lastChild && n.lastChild.textContent); }))).observe(log, { childList: true });

  function toast(t) { const d = el('div', { class: 'aa-toast', role: 'status', text: t }); document.body.append(d); setTimeout(() => d.remove(), 3200); }

  /* ── API ── */
  async function api(path, body) {
    const opt = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin, sid, ...body }) } : {};
    const url = body ? path : path + (path.includes('?') ? '&' : '?') + 'pin=' + encodeURIComponent(pin) + '&sid=' + sid;
    const r = await fetch(url, opt); const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(typeof j.detail === 'string' ? j.detail : 'Error ' + r.status); e.status = r.status; throw e; }
    return j;
  }

  /* ── Barra inferior ── */
  const bLost = el('button', { type: 'button', 'aria-pressed': 'false', title: 'Avisa al profesor (de forma anónima) de que te has perdido' }, '🤔 No me he enterado');
  const bAsk = el('button', { type: 'button' }, '✋ Preguntar');
  const bProf = el('button', { type: 'button' }, '♿ Mi perfil');
  const bMissed = el('button', { type: 'button', hidden: true }, '📌 Lo que me perdí');
  bLost.hidden = true; bAsk.hidden = true;                 // hasta conectar con la clase
  const bar = el('nav', { class: 'aa-bar', 'aria-label': 'Participar', hidden: true }, bLost, bAsk, bMissed, bProf);
  const banners = el('div', { 'aria-live': 'polite' });
  document.body.append(bar);
  (log || document.body).before(banners);

  bLost.onclick = async () => {
    const on = bLost.getAttribute('aria-pressed') !== 'true';
    try { await api('/assistant/live/signal', { lost: on }); bLost.setAttribute('aria-pressed', String(on));
      bLost.textContent = on ? '👍 Ya lo entiendo' : '🤔 No me he enterado';
      toast(on ? 'Aviso enviado de forma anónima. El profesor solo ve cuántos sois.' : 'Genial 🙂'); }
    catch (e) { toast(e.message); }
  };

  /* Hojas a pantalla completa */
  let sheet = null, sheetKind = '';
  function openSheet(kind, title, onClose) {
    closeSheet();
    sheetKind = kind;
    const close = el('button', { type: 'button', 'aria-label': 'Cerrar' }, '✕');
    const body = el('div', { class: 'aa-wrap' });
    sheet = el('section', { class: 'aa-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      el('div', { class: 'aa-top' }, el('h2', { text: title }), close), body);
    close.onclick = () => { closeSheet(); if (onClose) onClose(); };
    sheet.addEventListener('keydown', (e) => { if (e.key === 'Escape') close.click(); });
    document.body.append(sheet); document.body.style.overflow = 'hidden';
    setTimeout(() => { const f = sheet.querySelector('input,textarea,button.aa-choice,button:not([aria-label=Cerrar])') || close; f.focus(); }, 30);
    return body;
  }
  function closeSheet() { if (sheet) sheet.remove(); sheet = null; sheetKind = ''; document.body.style.overflow = ''; }

  /* Preguntar */
  bAsk.onclick = () => {
    const body = openSheet('ask', '✋ Pregunta anónima');
    const ta = el('textarea', { id: 'aa-asktext', maxlength: '280', 'aria-describedby': 'aa-askhelp' });
    const send = el('button', { type: 'button' }, 'Enviar');
    const mic = Rec ? el('button', { type: 'button', 'aria-label': 'Dictar la pregunta' }, '🎤') : null;
    if (mic) mic.onclick = () => dictate(ta);
    body.append(el('label', { for: 'aa-asktext', text: 'Escribe tu pregunta' }), ta,
      el('p', { id: 'aa-askhelp', class: 'aa-muted', text: 'El profesor no ve quién la envía. Puede responderla en voz alta o proyectarla.' }),
      el('div', { class: 'aa-row' }, send, mic));
    if (st && st.my_questions && st.my_questions.length) {
      body.append(el('h3', { text: 'Tus preguntas' }), el('ul', { class: 'aa-list' }, st.my_questions.map((q) =>
        el('li', {}, q.text, ' — ', el('span', { class: q.status === 'answered' ? 'aa-ok' : 'aa-muted', text: q.status === 'answered' ? 'respondida ✓' : 'pendiente' })))));
    }
    send.onclick = async () => {
      const t = ta.value.trim(); if (t.length < 3) { ta.focus(); return; }
      send.disabled = true;
      try { await api('/assistant/live/ask', { text: t }); closeSheet(); toast('Pregunta enviada ✓'); refresh(); }
      catch (e) { toast(e.message); send.disabled = false; }
    };
  };

  /* Perfil */
  bProf.onclick = () => {
    const body = openSheet('profile', '♿ Mi perfil de accesibilidad');
    const seg = (label, key, opts) => {
      const g = el('div', { class: 'aa-seg', role: 'group', 'aria-label': label });
      opts.forEach(([v, t]) => { const b = el('button', { type: 'button', 'aria-pressed': String(P[key] === v) }, t);
        b.onclick = () => { P[key] = v; saveProfile(); g.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }; g.append(b); });
      return [el('label', { text: label }), g];
    };
    const check = (key, text) => { const i = el('input', { type: 'checkbox' }); i.checked = !!P[key]; i.onchange = () => { P[key] = i.checked; saveProfile(); };
      return el('label', { class: 'aa-opt' }, i, text); };
    const size = el('input', { type: 'range', min: '14', max: '48', step: '1', value: String(P.size), 'aria-label': 'Tamaño del texto' });
    size.oninput = () => { P.size = +size.value; saveProfile(); };
    body.append(
      el('p', { class: 'aa-muted', text: 'Se guarda solo en este móvil. Se aplica a los subtítulos, al quiz, a los exámenes y al Archivo de clase.' }),
      ...seg('Colores', 'theme', [['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro'], ['contraste', 'Alto contraste']]),
      el('label', { text: 'Tamaño del texto' }), size,
      ...seg('Letra', 'font', [['normal', 'Normal'], ['legible', 'Muy legible']]),
      check('spacing', 'Más espacio entre líneas'),
      check('speak', '🔊 Leer en voz alta los subtítulos y las preguntas'),
      check('easy', 'Lectura fácil: una pregunta cada vez, sin prisas'),
      check('dictate', '🎤 Responder por voz cuando se pueda (dictado)'),
      ...seg('Tiempo en quiz y exámenes', 'time', [[1, 'Normal'], [1.5, '+50 %'], [2, 'Doble']]),
      el('p', { class: 'aa-muted', text: 'Con más tiempo no pierdes puntos en el quiz: la rapidez se mide sobre tu propio tiempo.' }));
    // spec 059: apagado de fábrica. Es de este móvil, no viaja con el perfil
    const H = window.AulaVivo && window.AulaVivo.holo;
    if (H) {
      const i = el('input', { type: 'checkbox' }); i.checked = H.on(); i.onchange = () => { H.pon(i.checked); if (i.checked) toast('Lo verás cuando el profesor lo encienda.'); };
      body.append(el('label', { class: 'aa-opt' }, i, '🪞 Ver el avatar del profesor cuando lo encienda'));
    }
    const link = el('button', { type: 'button' }, '🔗 Copiar mi perfil para el Archivo');
    link.onclick = async () => {
      const base = (st && st.archive_url) || '';
      const txt = base ? base + '#perfil=' + encodeProfile() : 'perfil=' + encodeProfile();
      try { await navigator.clipboard.writeText(txt); toast(base ? 'Enlace copiado: ábrelo y el Archivo usará tu perfil.' : 'Código copiado.'); }
      catch (e) { prompt('Copia esto:', txt); }
    };
    body.append(el('div', { class: 'aa-row', style: 'margin-top:1rem' }, link));
    if (st && st.archive_url) {
      body.append(el('p', {}, el('a', { href: st.archive_url + '#perfil=' + encodeProfile(), target: '_blank', rel: 'noopener', text: '📚 Abrir el Archivo de clase con mi perfil' })),
        el('p', {}, el('a', { href: st.archive_url + 'ble.html#perfil=' + encodeProfile(), target: '_blank', rel: 'noopener', text: '📡 Receptor Bluetooth con mi perfil' })));
    }
  };

  /* ── Quiz ── */
  const SHAPES = ['▲', '◆', '●', '■', '★', '✚'];
  let qTimer = null, quizShownFor = '', closedKey = '';
  function quizSheet(z) {
    const key = `${z.id}:${z.phase}:${z.idx}:${z.mine ? 1 : 0}:${z.joined ? 1 : 0}`;
    if (sheetKind === 'quiz' && quizShownFor === key) { if (z.phase === 'question') paintTimer(z); return; }
    quizShownFor = key; clearInterval(qTimer);
    const body = openSheet('quiz', '🎯 ' + z.title, () => { closedKey = `${z.id}:${z.idx}:${z.phase}`; quizShownFor = ''; });
    if (!z.joined) {
      if (z.phase === 'podium') { body.append(el('p', { text: 'El quiz ha terminado.' })); return; }
      const nick = el('input', { type: 'text', id: 'aa-nick', maxlength: '16', value: LS.get('aula.alumno.nick', ''), autocomplete: 'off' });
      const go = el('button', { type: 'button' }, 'Entrar al quiz');
      body.append(el('p', { text: 'Elige un apodo (no hace falta tu nombre real).' }), el('label', { for: 'aa-nick', text: 'Apodo' }), nick,
        el('div', { class: 'aa-row', style: 'margin-top:.8rem' }, go),
        P.time > 1 ? el('p', { class: 'aa-muted', text: `⏳ Tienes ${P.time === 2 ? 'el doble de' : 'un 50 % más de'} tiempo (tu perfil).` }) : '');
      const send = async () => { go.disabled = true; try { const r = await api('/assistant/live/aula/join', { nick: nick.value || 'Anónimo', factor: P.time }); LS.set('aula.alumno.nick', r.nick); refresh(true); } catch (e) { toast(e.message); go.disabled = false; } };
      go.onclick = send; nick.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
      return;
    }
    const me = z.me || {};
    const head = el('p', { class: 'aa-muted' }, `${me.nick} · ${me.score || 0} puntos`, me.rank ? ` · puesto ${me.rank} de ${z.players}` : '');
    body.append(head);
    if (z.phase === 'lobby') { body.append(el('p', { class: 'aa-big', text: '¡Dentro! Esperando a que empiece…' })); return; }
    if (z.phase === 'podium') {
      const pod = el('div', { class: 'aa-podium' });
      [1, 0, 2].forEach((i) => { const p = (z.podium || [])[i]; if (p) pod.append(el('div', { class: 'p' + p.rank }, el('div', { text: ['🥇', '🥈', '🥉'][p.rank - 1] }), el('b', { text: p.nick }), el('div', { text: p.score + ' pts' }))); });
      body.append(el('p', { class: 'aa-big', text: '🏁 ¡Fin del quiz!' }), pod, el('p', { text: `Has quedado en el puesto ${me.rank} con ${me.score} puntos.` }));
      speak(`Fin del quiz. Has quedado en el puesto ${me.rank}.`); return;
    }
    const q = z.question; if (!q) return;
    body.append(el('p', { class: 'aa-muted', text: `Pregunta ${z.idx + 1} de ${z.total}` }), el('p', { class: 'aa-big', id: 'aa-qtext', text: q.prompt }));
    const say = el('button', { type: 'button', 'aria-label': 'Leer la pregunta en voz alta' }, '🔊');
    say.onclick = () => speak(q.prompt + '. ' + q.choices.map((c, i) => `${SHAPES[i]} ${c}`).join('. '), true);
    body.append(el('div', { class: 'aa-row' }, say));
    if (z.phase === 'question') { body.append(el('div', { class: 'aa-timer', 'aria-hidden': 'true' }, el('i', { id: 'aa-tbar' })), el('p', { class: 'aa-muted', id: 'aa-tleft', 'aria-live': 'off' })); }
    const box = el('div', { class: 'aa-choices' + (q.choices.length === 4 ? ' four' : ''), role: 'group', 'aria-labelledby': 'aa-qtext' });
    q.choices.forEach((c, i) => {
      const b = el('button', { type: 'button', class: 'aa-choice' }, el('span', { class: 'sh', 'aria-hidden': 'true', text: SHAPES[i] }), el('span', { text: c }));
      if (z.mine && z.mine.choice === i) b.classList.add('sel');
      if (z.phase === 'reveal') { b.disabled = true; b.classList.add(i === z.right ? 'ok' : 'ko'); }
      else if (z.mine) b.disabled = true;
      else b.onclick = async () => { box.querySelectorAll('button').forEach((x) => { x.disabled = true; }); b.classList.add('sel');
        try { await api('/assistant/live/aula/answer', { q: q.id, choice: i }); toast('Respuesta enviada'); refresh(true); }
        catch (e) { toast(e.message); refresh(true); } };
      box.append(b);
    });
    body.append(box);
    if (z.phase === 'question') {
      if (z.mine) body.append(el('p', { class: 'aa-big', text: '✅ Respuesta enviada. Esperando al resto…' }));
      else if (P.speak) speak(q.prompt);
      paintTimer(z); qTimer = setInterval(() => paintTimer(z), 250);
    } else if (z.phase === 'reveal') {
      const ok = z.mine && z.mine.ok;
      body.append(el('p', { class: 'aa-big ' + (ok ? 'aa-ok' : 'aa-ko'), role: 'status',
        text: !z.mine ? '⏱ Sin respuesta esta vez' : ok ? `✔ ¡Correcto! +${z.mine.points} puntos` : '✘ No era esa. ¡A la próxima!' }));
      speak(!z.mine ? 'Sin respuesta' : ok ? `Correcto. Más ${z.mine.points} puntos` : 'No era esa');
    }
  }
  function paintTimer(z) {
    const bar = $('#aa-tbar'), left = $('#aa-tleft'); if (!bar || !left) return;
    const allowed = z.time * ((z.me && z.me.factor) || 1);
    const t0 = z._t0 || (z._t0 = performance.now() - (z.elapsed || 0) * 1000);
    const el2 = (performance.now() - t0) / 1000; const rest = Math.max(0, allowed - el2);
    bar.style.width = (100 * rest / allowed) + '%'; left.textContent = z.mine ? '' : `Te quedan ${Math.ceil(rest)} s`;
  }

  /* ── Examen ── */
  let exam = null, examAns = {}, examEnd = 0, examTick = null, examIdx = 0, checked = {};
  async function openExam() {
    try { exam = await api('/assistant/live/exam'); } catch (e) { toast(e.message); return; }
    examAns = LS.get('aula.exam.' + exam.id, {}); checked = {}; examIdx = 0;
    const startKey = 'aula.exam.start.' + exam.id; let start = LS.get(startKey, 0); if (!start) { start = Date.now(); LS.set(startKey, start); }
    examEnd = start + exam.minutes * 60000 * P.time;
    renderExam();
  }
  function saveDraft() { LS.set('aula.exam.' + exam.id, examAns); }
  function renderExam() {
    clearInterval(examTick);
    const body = openSheet('exam', '📝 ' + exam.title, () => clearInterval(examTick));
    const timer = el('p', { class: 'aa-muted', 'aria-live': 'off' });
    body.append(el('p', { class: 'aa-muted', text: exam.mode === 'practica' ? 'Modo práctica: puedes comprobar cada respuesta.' : 'Modo evaluación: verás la nota al entregar (si el profesor lo permite).' }), timer);
    let name = null;
    if (exam.mode === 'evaluacion') { name = el('input', { type: 'text', id: 'aa-name', maxlength: '60', value: LS.get('aula.alumno.name', ''), autocomplete: 'name' });
      body.append(el('label', { for: 'aa-name', text: 'Tu nombre' }), name); }
    const list = el('div');
    const qs = P.easy ? [exam.questions[examIdx]] : exam.questions;
    qs.forEach((q) => list.append(examQuestion(q, exam.questions.indexOf(q))));
    body.append(list);
    const nav = el('div', { class: 'aa-row', style: 'margin-top:1rem' });
    if (P.easy) {
      const prev = el('button', { type: 'button', disabled: examIdx === 0 }, '← Anterior'); prev.onclick = () => { examIdx--; renderExam(); };
      const next = el('button', { type: 'button', disabled: examIdx >= exam.questions.length - 1 }, 'Siguiente →'); next.onclick = () => { examIdx++; renderExam(); };
      nav.append(prev, el('span', { class: 'aa-muted', text: `${examIdx + 1} / ${exam.questions.length}` }), next);
    }
    const send = el('button', { type: 'button' }, '📤 Entregar');
    send.onclick = () => submitExam(name, false);
    nav.append(send); body.append(nav);
    const tick = () => {
      const rest = Math.max(0, examEnd - Date.now()); const m = Math.floor(rest / 60000), s = Math.floor(rest / 1000) % 60;
      timer.textContent = `⏳ Tiempo: ${m}:${String(s).padStart(2, '0')}` + (P.time > 1 ? ' (con tu tiempo extra)' : '');
      if (rest <= 60000 && !timer.dataset.warned) { timer.dataset.warned = '1'; toast('Queda 1 minuto'); speak('Queda un minuto', true); }
      if (rest <= 0 && exam.mode === 'evaluacion') { clearInterval(examTick); submitExam(name, true); }
    };
    tick(); examTick = setInterval(tick, 1000);
  }
  function examQuestion(q, i) {
    const wrap = el('div', { class: 'aa-q' }); const hid = 'aa-q-' + q.id;
    wrap.append(el('h3', { id: hid, text: `${i + 1}. ${q.prompt}` }));
    const say = el('button', { type: 'button', 'aria-label': 'Leer en voz alta' }, '🔊');
    say.onclick = () => speak(q.prompt + (q.options ? '. ' + q.options.join('. ') : ''), true);
    let input = null;
    if (q.type === 'mcq' || q.type === 'tf') {
      const g = el('div', { role: 'radiogroup', 'aria-labelledby': hid });
      q.options.forEach((o, k) => { const r = el('input', { type: 'radio', name: 'aa-' + q.id, value: String(k) });
        const val = q.type === 'tf' ? k === 0 : k; if (examAns[q.id] === val) r.checked = true;
        r.onchange = () => { examAns[q.id] = val; saveDraft(); }; g.append(el('label', { class: 'aa-opt' }, r, o)); });
      wrap.append(g);
    } else {
      input = q.type === 'explain' ? el('textarea', { 'aria-labelledby': hid, maxlength: '2000' }) : el('input', { type: 'text', 'aria-labelledby': hid, maxlength: '200', autocomplete: 'off' });
      input.value = examAns[q.id] || ''; input.oninput = () => { examAns[q.id] = input.value; saveDraft(); };
      wrap.append(input);
    }
    const row = el('div', { class: 'aa-row', style: 'margin-top:.4rem' }, say);
    if (input && (P.dictate || q.type === 'explain') && Rec) { const mic = el('button', { type: 'button', 'aria-label': 'Responder dictando' }, '🎤'); mic.onclick = () => dictate(input); row.append(mic); }
    const fb = el('div', { class: 'aa-fb', role: 'status' });
    if (exam.mode === 'practica') {
      if (q.hint) { const h = el('button', { type: 'button' }, '💡 Pista'); h.onclick = () => { fb.textContent = '💡 ' + q.hint; }; row.append(h); }
      const c = el('button', { type: 'button' }, 'Comprobar');
      c.onclick = async () => {
        try { const r = await api('/assistant/live/exam/check', { q: q.id, answer: examAns[q.id] ?? null }); checked[q.id] = r.ok;
          fb.className = 'aa-fb ' + (r.ok ? 'aa-ok' : r.ok === false ? 'aa-ko' : '');
          fb.textContent = r.ok ? '✔ ¡Bien!' : r.ok === false ? `✘ La respuesta es: ${r.answer}` : 'Respuesta guardada: esta la corrige el profesor.';
          speak(fb.textContent); }
        catch (e) { fb.textContent = e.message; }
      };
      row.append(c);
    }
    wrap.append(row, fb); return wrap;
  }
  async function submitExam(name, auto) {
    if (exam.mode === 'evaluacion' && (!name || name.value.trim().length < 2)) { if (!auto) { toast('Escribe tu nombre'); name && name.focus(); return; } }
    const blanks = exam.questions.filter((q) => examAns[q.id] == null || examAns[q.id] === '').length;
    if (!auto && blanks && !confirm(`Te faltan ${blanks} preguntas. ¿Entregar igualmente?`)) return;
    if (name) LS.set('aula.alumno.name', name.value.trim());
    try {
      const r = await api('/assistant/live/exam/submit', { name: name ? name.value.trim() || 'Sin nombre' : '', answers: examAns, factor: P.time });
      clearInterval(examTick);
      const body = openSheet('exam-done', '📝 ' + exam.title);
      body.append(el('p', { class: 'aa-big', text: auto ? '⏱ Se acabó el tiempo: examen entregado.' : '✅ Examen entregado.' }));
      if (r.total != null) body.append(el('p', { class: 'aa-big', text: `Nota automática: ${r.points} de ${r.total}` + (r.pending ? ` (${r.pending} las corrige el profesor)` : '') }));
      speak('Examen entregado'); localStorage.removeItem('aula.exam.' + exam.id); refresh(true);
    } catch (e) { toast(e.message); }
  }


  /* ── Encuestas (spec 011) ── */
  let pollShown = '', pollClosedKey = '';
  function pollSheet(p) {
    const key = `${p.id}:${p.open}:${p.mine == null ? '' : JSON.stringify(p.mine)}:${p.n}`;
    if (sheetKind === 'poll' && pollShown === key) return;
    if (sheetKind === 'poll' && p.open && document.activeElement && document.activeElement.id === 'aa-pword') return;   // escribiendo
    pollShown = key;
    const body = openSheet('poll', '📊 Encuesta', () => { pollClosedKey = `${p.id}:${p.open}`; pollShown = ''; });
    const say = el('button', { type: 'button', 'aria-label': 'Leer en voz alta' }, '🔊');
    say.onclick = () => speak(p.question + (p.options.length ? '. ' + p.options.join('. ') : ''), true);
    body.append(el('p', { class: 'aa-big', id: 'aa-pq', text: p.question }), el('div', { class: 'aa-row' }, say));
    if (p.open && P.speak && p.mine == null) speak(p.question);
    if (p.open) {
      if (p.kind === 'words') {
        const inp = el('input', { type: 'text', id: 'aa-pword', maxlength: '60', autocomplete: 'off', 'aria-labelledby': 'aa-pq' });
        inp.value = Array.isArray(p.mine) ? p.mine.join(', ') : '';
        const send = el('button', { type: 'button' }, p.mine == null ? 'Enviar' : 'Cambiar');
        const go = async () => { if (!inp.value.trim()) { inp.focus(); return; } send.disabled = true;
          try { await api('/assistant/live/poll/vote', { value: inp.value }); toast('¡Enviado! Es anónimo.'); pollShown = ''; refresh(true); }
          catch (e) { toast(e.message); send.disabled = false; } };
        send.onclick = go; inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
        const mic = Rec ? el('button', { type: 'button', 'aria-label': 'Dictar' }, '🎤') : null; if (mic) mic.onclick = () => dictate(inp);
        body.append(el('p', { class: 'aa-muted', text: 'Hasta 3 palabras, separadas por comas.' }), inp, el('div', { class: 'aa-row', style: 'margin-top:.6rem' }, send, mic));
      } else {
        if (p.kind === 'scale') body.append(el('p', { class: 'aa-muted', text: '1 = nada · 5 = muy bien' }));
        const box = el('div', { class: 'aa-choices', role: 'group', 'aria-labelledby': 'aa-pq' });
        p.options.forEach((o, i) => {
          const b = el('button', { type: 'button', class: 'aa-choice aa-pchoice' + (p.mine === i ? ' sel' : ''), 'aria-pressed': String(p.mine === i) }, el('span', { text: o }));
          b.onclick = async () => { try { await api('/assistant/live/poll/vote', { value: i }); toast('¡Votado! Es anónimo.'); pollShown = ''; refresh(true); } catch (e) { toast(e.message); } };
          box.append(b);
        });
        body.append(box);
      }
      if (p.mine != null) body.append(el('p', { class: 'aa-muted', text: 'Puedes cambiar tu respuesta mientras esté abierta.' }));
      return;
    }
    body.append(el('p', { class: 'aa-muted', text: `Votación cerrada · ${p.n} respuestas` }));
    if (p.kind === 'words') {
      const ws = p.words || []; const max = ws.length ? ws[0].n : 1;
      body.append(el('div', { class: 'aa-cloud' }, ws.map((w) => el('span', { style: `font-size:${(1 + 1.3 * w.n / max).toFixed(2)}em`, text: w.w }))));
    } else {
      const counts = p.counts || []; const tot = counts.reduce((a, b) => a + b, 0) || 1; const mx = Math.max(1, ...counts);
      if (p.mean != null) body.append(el('p', { class: 'aa-big', text: `Media: ${String(p.mean).replace('.', ',')} / 5` }));
      body.append(el('div', { class: 'aa-bars' }, p.options.map((o, i) => el('div', { class: 'aa-barrow' + (p.mine === i ? ' me' : '') },
        el('span', { text: o + (p.mine === i ? ' (tú)' : '') }), el('span', { class: 'aa-track', 'aria-hidden': 'true' }, el('i', { style: `width:${100 * (counts[i] || 0) / mx}%` })),
        el('span', { text: `${Math.round(100 * (counts[i] || 0) / tot)} %` })))));
    }
  }

  /* ── «Lo que me perdí» (spec 011) ── */
  let missedSeen = 0;
  const missedStore = () => LS.get('aula.missed', []);
  function paintMissedBtn() {
    const n = missedStore().length; bMissed.hidden = !n;
    bMissed.textContent = `📌 Lo que me perdí (${n})`;
    if (n) bar.hidden = false;
  }
  async function fetchMissed(notify) {
    try {
      const r = await api('/assistant/live/missed');
      const day = new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
      const old = missedStore(); const known = new Set(old.map((m) => m.t)); let added = 0;
      r.moments.forEach((m) => { if (!known.has(m.t)) { old.push({ ...m, day }); added++; } });
      const week = Date.now() / 1000 - 14 * 86400;
      LS.set('aula.missed', old.filter((m) => m.t > week).slice(-20));
      paintMissedBtn();
      if (notify && added) toast('📌 Ya tienes el resumen de lo que te perdiste');
    } catch (e) { /* sin conexión: lo guardado sigue ahí */ }
  }
  bMissed.onclick = () => {
    const body = openSheet('missed', '📌 Lo que me perdí');
    const list = missedStore().slice().reverse();
    body.append(el('p', { class: 'aa-muted', text: 'Se guarda solo en tu móvil. Aquí tienes lo que se dijo cuando pulsaste «No me he enterado» y los conceptos clave explicados fácil.' }));
    list.forEach((m) => {
      const card = el('div', { class: 'aa-card' }, el('h3', { style: 'margin:.1rem 0 .6rem', text: `🕐 ${m.day || ''} a las ${m.ts}` }));
      if (m.concepts.length) {
        m.concepts.forEach((c) => {
          const sp = el('button', { type: 'button', 'aria-label': 'Leer en voz alta ' + c.term }, '🔊'); sp.onclick = () => speak(`${c.term}. ${c.easy}`, true);
          const more = c.definition !== c.easy ? el('details', {}, el('summary', { text: 'Explicación completa' }), el('p', { text: c.definition })) : null;
          card.append(el('div', { class: 'aa-concept' }, el('p', {}, el('b', { text: `📘 ${c.term}: ` }), c.easy, ' ', sp), more));
        });
      } else card.append(el('p', { class: 'aa-muted', text: 'No he encontrado conceptos de clase en ese momento. Mira lo que se dijo o pregunta al profe.' }));
      if (m.quiz && m.quiz.length) {
        const qbox = el('div', {}, el('h4', { text: '✍️ Comprueba si ya lo tienes' }));
        m.quiz.forEach((q) => {
          const fb = el('p', { class: 'aa-fb', role: 'status' });
          const g = el('div', { class: 'aa-choices', role: 'group', 'aria-label': q.prompt });
          q.options.forEach((o, i) => { const b = el('button', { type: 'button', class: 'aa-choice aa-pchoice' }, el('span', { text: o }));
            b.onclick = () => { g.querySelectorAll('button').forEach((x, k) => { x.disabled = true; if (k === q.answer) x.classList.add('ok'); else if (x === b) x.classList.add('ko'); });
              fb.className = 'aa-fb ' + (i === q.answer ? 'aa-ok' : 'aa-ko'); fb.textContent = i === q.answer ? '✔ ¡Eso es!' : '✘ Casi. La buena está marcada en verde.'; speak(fb.textContent);
              // spec 012: cuenta (sin nombre) para saber qué domina la clase; sin conexión no pasa nada
              if (pin && q.concept) api('/assistant/live/learn', { concept: q.concept, prompt: q.prompt, correct: i === q.answer }).catch(() => {}); };
            g.append(b); });
          qbox.append(el('p', { style: 'font-weight:700', text: q.prompt }), g, fb);
        });
        card.append(qbox);
      }
      if (m.lines.length) card.append(el('details', {}, el('summary', { text: `💬 Lo que se dijo (${m.lines.length} frases)` }),
        ...m.lines.map((l) => el('p', {}, l.who ? el('b', { text: l.who + ': ' }) : null, l.text))));
      const row = el('div', { class: 'aa-row', style: 'margin-top:.6rem' });
      if (pin && !bAsk.hidden) { const a = el('button', { type: 'button' }, '✋ Preguntar sobre esto');
        a.onclick = () => { bAsk.click(); setTimeout(() => { const t = $('#aa-asktext'); if (t) { t.value = `No entendí lo de las ${m.ts}` + (m.concepts[0] ? ` (${m.concepts[0].term})` : '') + ': '; t.focus(); } }, 60); }; row.append(a); }
      const del = el('button', { type: 'button', 'aria-label': `Borrar el momento de las ${m.ts}` }, '🗑');
      del.onclick = () => { LS.set('aula.missed', missedStore().filter((x) => x.t !== m.t)); paintMissedBtn(); card.remove(); if (!missedStore().length) closeSheet(); };
      row.append(del); card.append(row); body.append(card);
    });
  };
  paintMissedBtn();

  /* ── Estado y avisos ── */
  function paintBanners() {
    banners.innerHTML = '';
    if (!st) return;
    const pl = st.poll;
    if (pl && pl.open && sheetKind !== 'poll') {
      const b = el('button', { type: 'button' }, pl.mine == null ? 'Responder' : 'Cambiar');
      b.onclick = () => { pollShown = ''; pollSheet(pl); };
      banners.append(el('div', { class: 'aa-banner' }, el('b', { text: '📊 ' + pl.question }), b));
    }
    if (st.projected) banners.append(el('div', { class: 'aa-banner', role: 'status' }, el('b', { text: '📣 Pregunta de la clase: «' + st.projected + '»' })));
    const z = st.quiz;
    if (z && z.phase !== 'podium' && sheetKind !== 'quiz') {
      const b = el('button', { type: 'button' }, z.joined ? 'Volver al quiz' : 'Entrar');
      b.onclick = () => { quizShownFor = ''; quizSheet(z); };
      banners.append(el('div', { class: 'aa-banner' }, el('b', { text: '🎯 Quiz: ' + z.title }), b));
    }
    const ex = st.exam;
    if (ex && !ex.submitted && sheetKind !== 'exam') {
      const b = el('button', { type: 'button' }, exam && exam.id === ex.id ? 'Continuar' : 'Empezar');
      b.onclick = () => (exam && exam.id === ex.id ? renderExam() : openExam());
      banners.append(el('div', { class: 'aa-banner' }, el('b', { text: `📝 Examen: ${ex.title} · ${ex.minutes} min` }), b));
    }
  }
  async function refresh(force) {
    if (!pin || busy) return; busy = true;
    try {
      const s = await api('/assistant/live/aula');
      const changed = force || s.v !== ver; st = s; ver = s.v;
      bar.hidden = false; bLost.hidden = false; bAsk.hidden = false;
      const pl = s.poll; const pk = pl ? `${pl.id}:${pl.open}` : '';
      if (pl && sheetKind === 'poll') pollSheet(pl);
      else if (pl && changed && !sheetKind && pk !== pollClosedKey) pollSheet(pl);
      if (!pl && sheetKind === 'poll') closeSheet();
      if (s.missed > missedSeen) { missedSeen = s.missed; fetchMissed(true); }
      bLost.setAttribute('aria-pressed', String(!!s.lost)); bLost.textContent = s.lost ? '👍 Ya lo entiendo' : '🤔 No me he enterado';
      const z = s.quiz;
      // el quiz se abre solo en cada fase nueva (salvo la que el alumno cerró); en el podio, solo si jugó
      const zk = z ? `${z.id}:${z.idx}:${z.phase}` : '';
      const busyElse = sheetKind && sheetKind !== 'quiz';
      if (z && sheetKind === 'quiz') quizSheet(z);
      else if (z && changed && !busyElse && zk !== closedKey && (z.phase !== 'podium' || z.joined)) quizSheet(z);
      if (!z && sheetKind === 'quiz') closeSheet();
      if (!s.exam && sheetKind === 'exam') { clearInterval(examTick); closeSheet(); toast('El profesor ha cerrado el examen.'); }
      paintBanners();
    } catch (e) { if (e.status === 401 || e.status === 429) { bLost.hidden = true; bAsk.hidden = true; bar.hidden = !missedStore().length; } }
    finally { busy = false; }
  }
  let poll = null;
  window.AulaAlumno = {
    connected(p) { pin = p; refresh(true); clearInterval(poll); poll = setInterval(() => refresh(false), 4000); },
    event(e) { if (e.type === 'aula') refresh(false); },
    profile: () => ({ ...P }),
  };
})();
