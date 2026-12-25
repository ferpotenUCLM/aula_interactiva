/* Aula participativa — pantalla del profesor (spec 010): Aula Quiz, termómetro de dudas, preguntas anónimas y exámenes.
   Se carga después del script principal: usa sus globales $ (por id), esc, announce y logSession. */
(() => {
  'use strict';
  const byId = (id) => document.getElementById(id);
  const h = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k === 'html') n.innerHTML = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach((k) => k != null && k !== false && n.append(k.nodeType ? k : document.createTextNode(String(k))));
    return n;
  };
  const E = (s) => (typeof esc === 'function' ? esc(s) : String(s));
  const say = (t) => { try { announce(t); } catch (e) { /* sin anunciador */ } };
  async function api(url, body, method) {
    const r = await fetch(url, body === undefined && !method ? {} : { method: method || 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(typeof j.detail === 'string' ? j.detail : (j.detail && j.detail[0] && j.detail[0].msg) || 'Error ' + r.status);
    return j;
  }
  const SHAPES = ['▲', '◆', '●', '■', '★', '✚'];
  const TYPE_NAME = { mcq: 'Test', tf: 'Verdadero/Falso', cloze: 'Completar', short: 'Respuesta corta', explain: 'Explica con tus palabras' };

  /* ── Botones en la barra ── */
  const share = byId('btnShare');
  const bAula = h('button', { id: 'btnAula', class: 'small', 'aria-haspopup': 'dialog', 'data-desc': 'Quiz en directo, dudas anónimas de la clase y exámenes personalizados' }, '🎯 Aula');
  const bLost = h('button', { id: 'auLost', class: 'small', title: 'Personas que han pulsado «No me he enterado» en los últimos 2 minutos' });
  if (share) share.after(bAula, bLost);

  /* ── Diálogo ── */
  const dlg = h('dialog', { id: 'dlgAula', 'aria-labelledby': 'auTitle' });
  const tabsDef = [['quiz', '🎯 Quiz'], ['encuesta', '📊 Encuestas'], ['dudas', '🙋 Dudas'], ['exam', '📝 Exámenes'], ['saber', '🧠 Aprendizaje']];
  const tabBar = h('div', { class: 'au-tabs', role: 'tablist', 'aria-label': 'Aula' });
  const panes = {};
  let tab = 'quiz';
  tabsDef.forEach(([id, label]) => {
    const b = h('button', { type: 'button', role: 'tab', id: 'auTab-' + id, 'aria-controls': 'auPane-' + id, 'data-tab': id }, label);
    b.onclick = () => selectTab(id); tabBar.append(b);
    panes[id] = h('section', { id: 'auPane-' + id, role: 'tabpanel', 'aria-labelledby': 'auTab-' + id });
  });
  const closeB = h('button', { class: 'sec small', 'aria-label': 'Cerrar' }, '✕');
  dlg.append(h('div', { class: 'au-head' }, h('h2', { id: 'auTitle' }, '🎯 Aula participativa'), closeB), tabBar, ...Object.values(panes));
  document.body.append(dlg);
  closeB.onclick = () => dlg.close();
  tabBar.addEventListener('keydown', (e) => {
    const ids = tabsDef.map((t) => t[0]); const i = ids.indexOf(tab);
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); selectTab(ids[(i + (e.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length], true); }
  });
  function selectTab(id, focus) {
    tab = id;
    tabBar.querySelectorAll('[role=tab]').forEach((b) => { const on = b.dataset.tab === id; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); });
    Object.entries(panes).forEach(([k, p]) => { p.hidden = k !== id; });
    render(true);
  }
  bAula.onclick = () => { dlg.showModal(); selectTab(tab); };

  let S = null;                         // último estado del servidor
  let editing = null;                   // {kind, set} en edición
  let resultsOf = null;                 // id del examen cuyos resultados se ven

  function needLive(box) {
    if (S && S.live && S.live.enabled) return false;
    const b = h('button', { type: 'button' }, '📡 Empezar a emitir');
    b.onclick = async () => { if (window.__aulaLive) await window.__aulaLive.set(true); await poll(); render(true); };
    box.append(h('div', { class: 'au-note warn' }, 'Los alumnos participan desde la pantalla de subtítulos (📲 Compartir). Primero enciende la emisión: ', b));
    return true;
  }

  /* ══ Quiz ══ */
  let topicsCache = null;
  async function topics() { if (!topicsCache) try { topicsCache = await api('/assistant/aula/topics'); } catch (e) { topicsCache = { topics: [] }; } return topicsCache; }
  async function renderQuiz() {
    const p = panes.quiz; p.innerHTML = '';
    if (editing && editing.kind === 'quiz') { p.append(editor()); return; }
    needLive(p);
    if (S && S.quiz) {
      const z = S.quiz;
      const b = h('button', { type: 'button' }, '📽 Proyectar el quiz');
      b.onclick = () => openStage();
      const x = h('button', { type: 'button', class: 'sec small' }, 'Cerrar el quiz');
      x.onclick = async () => { await api('/assistant/aula/quiz/act', { action: 'close' }); await poll(); render(true); };
      p.append(h('div', { class: 'au-item' }, h('div', { class: 't' }, h('b', { text: `En curso: ${z.title}` }), h('small', { text: `${z.players} jugadores · pregunta ${Math.max(0, z.idx + 1)} de ${z.total}` })), b, x));
    }
    const t = await topics();
    const sel = h('select', { id: 'auQTopic' }, h('option', { value: '' }, 'Todos los temas'), ...t.topics.map((x) => h('option', { value: x }, x)));
    const n = h('select', { id: 'auQN' }, ...[5, 8, 10, 15].map((v) => h('option', { value: v, selected: v === 8 }, v + ' preguntas')));
    const tm = h('select', { id: 'auQT' }, ...[10, 15, 20, 30, 45].map((v) => h('option', { value: v, selected: v === 20 }, v + ' s')));
    const gen = h('button', { type: 'button' }, '✨ Crear quiz con mis clases');
    gen.onclick = async () => {
      const N = +n.value;
      gen.disabled = true;
      try {
        const r = await api('/assistant/aula/generate', { topic: sel.value || null, counts: { mcq: Math.ceil(N * .6), tf: Math.floor(N * .2), cloze: N - Math.ceil(N * .6) - Math.floor(N * .2) } });
        editing = { kind: 'quiz', set: { title: 'Quiz · ' + (sel.value || 'Mis clases'), time: +tm.value, questions: r.questions.filter((q) => q.type !== 'cloze' || (q.choices && q.choices.length >= 2)).map(toQuizQ) } };
        render(true);
      } catch (e) { msg(p, e.message); } finally { gen.disabled = false; }
    };
    const ada = h('button', { type: 'button', 'data-desc': 'Lumi elige cada pregunta en directo según lo que la clase aún no domina' }, '🧭 Quiz adaptativo');
    ada.onclick = async () => {
      const N = +n.value; ada.disabled = true;
      try {
        const big = Math.min(40, N * 3);
        const r = await api('/assistant/aula/generate', { topic: sel.value || null, adaptive: true, counts: { mcq: Math.ceil(big * .75), tf: big - Math.ceil(big * .75) } });
        const qs = r.questions.filter((q) => q.type !== 'cloze' || (q.choices && q.choices.length >= 2)).map(toQuizQ);
        await launch({ title: 'Quiz adaptativo · ' + (sel.value || 'Mis clases'), questions: qs, time: +tm.value, adaptive: true, count: N });
      } catch (e) { msg(p, e.message); } finally { ada.disabled = false; }
    };
    const blank = h('button', { type: 'button', class: 'sec' }, '✍️ Escribirlo yo');
    blank.onclick = () => { editing = { kind: 'quiz', set: { title: 'Mi quiz', time: +tm.value, questions: [newQ('mcq')] } }; render(true); };
    p.append(h('h3', { text: 'Nuevo quiz' }),
      h('p', { class: 'hint', text: `Preguntas con los conceptos de tus clases (${t.concepts || 0} conceptos de clase). Los alumnos con tiempo extra en su perfil tienen más plazo y no pierden puntos por ello.` }),
      h('div', { class: 'au-row' }, h('label', {}, 'Tema ', sel), h('label', {}, n), h('label', {}, 'Tiempo ', tm)),
      h('div', { class: 'au-row' }, gen, ada, blank),
      h('p', { class: 'hint', text: '🧭 El adaptativo empieza por lo que la clase domina menos y, según aciertan o fallan, decide la siguiente pregunta. Mira la pestaña 🧠 Aprendizaje.' }));
    await savedList(p, 'quiz');
  }
  // en el quiz, «completar» se juega con opciones: se convierte a test
  function toQuizQ(q) {
    if (q.type !== 'cloze') return q;
    const opts = q.choices.slice(); return { ...q, type: 'mcq', options: opts, answer: Math.max(0, opts.findIndex((o) => o.toLowerCase() === String(q.answer).toLowerCase())) };
  }
  function msg(box, t, cls = 'warn') { const n = h('div', { class: 'au-note ' + cls, role: 'status', text: t }); box.prepend(n); setTimeout(() => n.remove(), 6000); }

  async function savedList(p, kind) {
    let sets = [];
    try { sets = (await api('/assistant/aula/sets?kind=' + kind)).sets; } catch (e) { /* nada */ }
    p.append(h('h3', { text: kind === 'quiz' ? 'Quizzes guardados' : 'Tus exámenes' }));
    if (!sets.length) { p.append(h('p', { class: 'hint', text: kind === 'quiz' ? 'Aún no has guardado ninguno.' : 'Aún no hay exámenes. Crea uno con tus clases o escríbelo a mano.' })); return; }
    const list = h('div', { class: 'au-list' });
    sets.forEach((s) => {
      const acts = [];
      if (kind === 'quiz') {
        const go = h('button', { type: 'button', class: 'small' }, '▶ Lanzar'); go.onclick = () => launch({ set_id: s.id }); acts.push(go);
      } else {
        const isOpen = S && S.exam && S.exam.id === s.id;
        const op = h('button', { type: 'button', class: 'small' + (isOpen ? ' danger' : '') }, isOpen ? '⏹ Cerrar' : '📤 Abrir en clase');
        op.onclick = async () => { try { if (!isOpen && !(S && S.live && S.live.enabled)) { msg(p, 'Enciende antes la emisión en vivo.'); return; } await api('/assistant/aula/exam/open', { set_id: isOpen ? null : s.id }); await poll(); render(true); } catch (e) { msg(p, e.message); } };
        const res = h('button', { type: 'button', class: 'small sec' }, `📊 Resultados (${s.submissions})`); res.onclick = () => { resultsOf = s.id; render(true); };
        const pr = h('select', { class: 'small', 'aria-label': 'Imprimir' }, h('option', { value: '' }, '🖨 Imprimir…'), h('option', { value: 'big=0' }, 'Normal'),
          h('option', { value: 'big=1&easy=1' }, 'Adaptado: letra grande y lectura fácil'), h('option', { value: 'key=1' }, 'Soluciones'));
        pr.onchange = () => { if (pr.value) window.open(`/assistant/aula/sets/${s.id}/print?${pr.value}`, '_blank'); pr.value = ''; };
        const ar = h('label', { class: 'small' }, h('input', { type: 'checkbox', checked: s.archive }), ' 📚 En el Archivo');
        ar.querySelector('input').onchange = async (e) => { const full = await api('/assistant/aula/sets/' + s.id); await api('/assistant/aula/sets/' + s.id, { ...full, kind: 'exam', archive: e.target.checked }, 'PUT'); };
        acts.push(op, res, pr, ar);
      }
      const ed = h('button', { type: 'button', class: 'small sec', 'aria-label': 'Editar ' + s.title }, '✏️');
      ed.onclick = async () => { editing = { kind, set: await api('/assistant/aula/sets/' + s.id) }; render(true); };
      const del = h('button', { type: 'button', class: 'small sec', 'aria-label': 'Borrar ' + s.title }, '🗑');
      del.onclick = async () => { if (!confirm(`¿Borrar «${s.title}»${s.submissions ? ' y sus ' + s.submissions + ' entregas' : ''}?`)) return; await api('/assistant/aula/sets/' + s.id, undefined, 'DELETE'); render(true); };
      list.append(h('div', { class: 'au-item' }, h('div', { class: 't' }, h('b', { text: s.title }),
        h('small', { text: `${s.n} preguntas` + (kind === 'exam' ? ` · ${s.mode === 'evaluacion' ? 'evaluación' : 'práctica'} · ${s.minutes} min` : ` · ${s.time || 20} s`) })), ...acts, ed, del));
    });
    p.append(list);
  }
  async function launch(body) {
    try { if (!(S && S.live && S.live.enabled) && window.__aulaLive) await window.__aulaLive.set(true);
      await api('/assistant/aula/quiz/start', body); await poll(); dlg.close(); openStage(); }
    catch (e) { msg(panes[tab], e.message); }
  }

  /* ══ Editor de preguntas (quiz y examen) ══ */
  function newQ(type) {
    return { type, prompt: '', options: type === 'mcq' ? ['', '', '', ''] : type === 'tf' ? ['Verdadero', 'Falso'] : undefined,
             answer: type === 'mcq' ? 0 : type === 'tf' ? true : '', accept: [], topic: '', concept: '', hint: '' };
  }
  function editor() {
    const { kind, set } = editing; const box = h('div', { class: 'au-ed' });
    const types = kind === 'quiz' ? ['mcq', 'tf'] : ['mcq', 'tf', 'cloze', 'short', 'explain'];
    const title = h('input', { type: 'text', value: set.title || '', 'aria-label': 'Título', maxlength: '120', style: 'flex:1;min-width:14rem' });
    title.oninput = () => { set.title = title.value; };
    const head = h('div', { class: 'au-row' }, h('label', {}, 'Título '), title);
    if (kind === 'quiz') {
      const t = h('input', { type: 'number', min: '5', max: '120', value: set.time || 20, style: 'width:5rem' }); t.oninput = () => { set.time = +t.value; };
      head.append(h('label', {}, 'Segundos por pregunta ', t));
    } else {
      const mode = h('select', {}, h('option', { value: 'practica', selected: set.mode !== 'evaluacion' }, 'Práctica (corrige al momento, con pistas)'),
        h('option', { value: 'evaluacion', selected: set.mode === 'evaluacion' }, 'Evaluación (nombre, sin ayudas hasta entregar)'));
      mode.onchange = () => { set.mode = mode.value; };
      const min = h('input', { type: 'number', min: '1', max: '240', value: set.minutes || 20, style: 'width:5rem' }); min.oninput = () => { set.minutes = +min.value; };
      const sc = h('input', { type: 'checkbox', checked: set.show_score !== false }); sc.onchange = () => { set.show_score = sc.checked; };
      const ar = h('input', { type: 'checkbox', checked: !!set.archive }); ar.onchange = () => { set.archive = ar.checked; };
      head.append(h('label', {}, mode), h('label', {}, 'Minutos ', min), h('label', {}, sc, ' Enseñar la nota al entregar'), h('label', {}, ar, ' 📚 Incluir en el Archivo (repaso)'));
    }
    box.append(head);
    if (kind === 'exam') {
      const counts = {}; const gen = h('div', { class: 'au-row' });
      [['mcq', 4], ['tf', 2], ['cloze', 2], ['short', 1], ['explain', 1]].forEach(([k, v]) => {
        const i = h('input', { type: 'number', min: '0', max: '20', value: v, style: 'width:3.6rem' }); counts[k] = i; gen.append(h('label', {}, TYPE_NAME[k] + ' ', i)); });
      const go = h('button', { type: 'button', class: 'small' }, '✨ Añadir preguntas de mis clases');
      go.onclick = async () => {
        try { const c = Object.fromEntries(Object.entries(counts).map(([k, i]) => [k, +i.value || 0]));
          const r = await api('/assistant/aula/generate', { topic: set.topic || null, counts: c });
          set.questions = (set.questions || []).filter((q) => q.prompt).concat(r.questions); render(true); }
        catch (e) { msg(box, e.message); }
      };
      gen.append(go); box.append(h('details', { open: !(set.questions || []).some((q) => q.prompt) }, h('summary', { text: 'Generar con mis clases' }), gen));
    }
    const list = h('div', { class: 'au-ed' });
    (set.questions || []).forEach((q, i) => list.append(qEditor(q, i, types)));
    box.append(list);
    const add = h('div', { class: 'au-row' }, ...types.map((t) => { const b = h('button', { type: 'button', class: 'small sec' }, '➕ ' + TYPE_NAME[t]);
      b.onclick = () => { set.questions = (set.questions || []).concat([newQ(t)]); render(true); }; return b; }));
    const save = h('button', { type: 'button' }, '💾 Guardar');
    const cancel = h('button', { type: 'button', class: 'sec' }, 'Cancelar');
    cancel.onclick = () => { editing = null; render(true); };
    save.onclick = async () => {
      const body = { kind, title: (set.title || '').trim() || (kind === 'quiz' ? 'Mi quiz' : 'Mi examen'), questions: set.questions || [], mode: set.mode || 'practica',
                     minutes: set.minutes || 20, time: set.time || 20, archive: !!set.archive, show_score: set.show_score !== false };
      try { const r = set.id ? await api('/assistant/aula/sets/' + set.id, body, 'PUT') : await api('/assistant/aula/sets', body);
        editing = null; render(true); say('Guardado'); return r; }
      catch (e) { msg(box, 'No se pudo guardar: ' + e.message); }
    };
    const row = h('div', { class: 'au-row' }, save);
    if (kind === 'quiz') {
      const run = h('button', { type: 'button' }, '▶ Guardar y lanzar');
      run.onclick = async () => { const r = await save.onclick(); if (r && r.id) launch({ set_id: r.id }); };
      row.append(run);
    }
    row.append(cancel);
    box.append(add, row);
    return box;
  }
  function qEditor(q, i, types) {
    const set = editing.set;
    const card = h('div', { class: 'au-q' });
    const ty = h('select', { 'aria-label': 'Tipo de pregunta ' + (i + 1) }, ...types.map((t) => h('option', { value: t, selected: q.type === t }, TYPE_NAME[t])));
    ty.onchange = () => { set.questions[i] = { ...newQ(ty.value), prompt: q.prompt, topic: q.topic, concept: q.concept }; render(true); };
    const up = h('button', { type: 'button', class: 'small sec', 'aria-label': 'Subir' }, '↑'); up.disabled = i === 0;
    up.onclick = () => { const a = set.questions; [a[i - 1], a[i]] = [a[i], a[i - 1]]; render(true); };
    const rm = h('button', { type: 'button', class: 'small sec', 'aria-label': 'Quitar la pregunta ' + (i + 1) }, '🗑');
    rm.onclick = () => { set.questions.splice(i, 1); render(true); };
    const pr = h('textarea', { 'aria-label': 'Enunciado ' + (i + 1), maxlength: '600' }); pr.value = q.prompt || ''; pr.oninput = () => { q.prompt = pr.value; };
    card.append(h('div', { class: 'qh' }, h('b', { text: (i + 1) + '.' }), ty, q.topic ? h('span', { class: 'au-chip', text: q.topic }) : null, up, rm), pr);
    if (q.type === 'mcq') {
      q.options = q.options || ['', ''];
      q.options.forEach((o, k) => {
        const r = h('input', { type: 'radio', name: 'auok' + i + '-' + Math.random().toString(36).slice(2, 6), checked: q.answer === k, 'aria-label': 'Correcta' });
        r.onchange = () => { q.answer = k; };
        const t = h('input', { type: 'text', value: o, maxlength: '300', 'aria-label': `Opción ${k + 1}` }); t.oninput = () => { q.options[k] = t.value; };
        card.append(h('div', { class: 'opt' }, h('span', { text: SHAPES[k] }), r, t));
      });
      if (q.options.length < 6) { const add = h('button', { type: 'button', class: 'small sec' }, '+ opción'); add.onclick = () => { q.options.push(''); render(true); }; card.append(add); }
      card.append(h('span', { class: 'small', text: 'Marca la opción correcta.' }));
    } else if (q.type === 'tf') {
      const s = h('select', {}, h('option', { value: '1', selected: q.answer === true }, 'Es verdadero'), h('option', { value: '0', selected: q.answer === false }, 'Es falso'));
      s.onchange = () => { q.answer = s.value === '1'; }; card.append(h('div', { class: 'opt' }, 'Respuesta: ', s));
    } else {
      const a = h(q.type === 'explain' ? 'textarea' : 'input', { type: 'text', 'aria-label': q.type === 'explain' ? 'Respuesta modelo' : 'Respuesta correcta', maxlength: '600' });
      a.value = q.answer || ''; a.oninput = () => { q.answer = a.value; };
      card.append(h('span', { class: 'small', text: q.type === 'explain' ? 'Respuesta modelo (te ayuda a corregir; Groq solo si lo pides):' : 'Respuesta correcta (se aceptan tildes y erratas pequeñas):' }), a);
      if (q.type !== 'explain') {
        const alt = h('input', { type: 'text', value: (q.accept || []).join(', '), placeholder: 'Otras respuestas válidas, separadas por comas' });
        alt.oninput = () => { q.accept = alt.value.split(',').map((x) => x.trim()).filter(Boolean); }; card.append(alt);
      }
      if (q.type === 'cloze') card.append(h('span', { class: 'small', text: 'Escribe el hueco como _____ en el enunciado.' }));
    }
    const hint = h('input', { type: 'text', value: q.hint || '', placeholder: 'Pista (modo práctica)', maxlength: '200' }); hint.oninput = () => { q.hint = hint.value; };
    if (editing.kind === 'exam') card.append(hint);
    return card;
  }

  /* ══ Dudas y preguntas ══ */
  function renderDudas() {
    const p = panes.dudas; p.innerHTML = '';
    needLive(p);
    const jb = jergaBox(); if (jb) p.append(jb);
    const n = (S && S.lost) || 0, conn = Math.max(1, (S && S.connected) || 0);
    const pct = Math.min(100, Math.round(100 * n / conn));
    const g = h('div', { class: 'au-gauge', role: 'img', 'aria-label': `${n} de ${S ? S.connected : 0} personas no se han enterado` },
      h('span', {}, h('div', {}, String(n), h('small', { text: 'perdidos' }))));
    g.style.setProperty('--p', pct); g.style.setProperty('--gc', pct >= 30 ? 'var(--err,#dc2626)' : pct >= 15 ? 'var(--warn)' : 'var(--ok)');
    const reset = h('button', { type: 'button', class: 'small sec' }, '↺ Poner a cero'); reset.onclick = async () => { await api('/assistant/aula/lost/reset', {}); await poll(); render(true); };
    p.append(h('div', { class: 'au-thermo' }, g, h('div', {},
      h('p', { class: 'au-mid', text: n ? `${n} ${n === 1 ? 'persona dice' : 'personas dicen'} que no se ha${n === 1 ? '' : 'n'} enterado` : 'Nadie se ha perdido ahora mismo 🙂' }),
      h('p', { class: 'hint', text: `${S ? S.connected : 0} móviles conectados · cada aviso dura 2 minutos · es anónimo. Cuando se pierden 2 o más (y al menos el 15 %), lo marco en la línea de tiempo.` }), reset)));
    if (S && S.marks && S.marks.length) {
      p.append(h('h3', { text: 'Momentos de confusión en esta clase' }), h('ul', {}, ...S.marks.slice().reverse().map((m) => h('li', { text: `${m.ts.slice(11, 16)} · ${m.lost} de ${m.connected} conectados` }))));
    }
    p.append(paceSettings(), copSettings());
    const qs = (S && S.questions) || [];
    p.append(h('h3', { text: `Preguntas anónimas (${qs.filter((q) => q.status !== 'answered').length} pendientes)` }));
    if (!qs.length) { p.append(h('p', { class: 'hint', text: 'Los alumnos pueden enviarlas con «✋ Preguntar» desde sus subtítulos.' })); return; }
    p.append(h('p', { class: 'hint' }, h('a', { href: '/animo', target: '_blank', rel: 'noopener' }, '🧭 Ver por temas qué cuesta y qué gusta')));   // spec 060
    const list = h('div', { class: 'au-list' });
    // spec 013: las preguntas que dicen lo mismo con otras palabras van juntas («3 personas preguntan esto»)
    const groups = new Map();
    qs.forEach((q) => { const g = q.group || q.id; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(q); });
    [...groups.values()].sort((a, b) => b.length - a.length || b[b.length - 1].id - a[a.length - 1].id).forEach((grp) => {
      const q = grp[0]; const n = grp.length;
      const status = grp.every((x) => x.status === 'answered') ? 'answered' : grp.some((x) => x.status === 'projected') ? 'projected' : 'open';
      const act = (st, label, cls = 'small sec') => { const b = h('button', { type: 'button', class: cls }, label);
        b.onclick = async () => { for (const x of grp) await api('/assistant/aula/questions/' + x.id, { status: st }); if (st === 'projected') project(q); await poll(); render(true); }; return b; };
      const more = n > 1 ? h('details', {}, h('summary', { text: `Ver las ${n} formas de preguntarlo` }), ...grp.map((x) => h('p', { text: '· ' + x.text }))) : null;
      list.append(h('div', { class: 'au-item' + (status === 'answered' ? ' done' : ''), style: status === 'answered' ? 'opacity:.6' : '' },
        h('div', { class: 't' }, h('b', { text: q.text }), n > 1 ? h('span', { class: 'au-badge', 'aria-label': `${n} personas preguntan esto` }, `×${n} personas`) : null,
          h('small', { text: grp[grp.length - 1].ts.slice(11, 16) + (status === 'projected' ? ' · 📣 proyectada' : status === 'answered' ? ' · respondida' : '') }), more),
        act('projected', '📣 Proyectar', 'small'), act('answered', '✓ Respondida'), act('hidden', '🙈 Ocultar')));
    });
    p.append(list);
  }
  function project(q) {
    const old = byId('auProjected'); if (old) old.remove();
    const x = h('button', { type: 'button', class: 'small', 'aria-label': 'Marcar como respondida y cerrar' }, '✓ Respondida');
    const box = h('div', { id: 'auProjected', role: 'status' }, h('span', { text: '📣' }), h('p', { text: q.text }), x);
    x.onclick = async () => { box.remove(); await api('/assistant/aula/questions/' + q.id, { status: 'answered' }); poll(); };
    document.body.append(box); x.focus();
  }

  /* ══ Exámenes ══ */
  async function renderExam() {
    const p = panes.exam; p.innerHTML = '';
    if (editing && editing.kind === 'exam') { p.append(editor()); return; }
    if (resultsOf) { await renderResults(p); return; }
    if (S && S.exam) p.append(h('div', { class: 'au-note' }, `📤 Abierto en clase: «${S.exam.title}» · ${S.submissions} entregas. Los alumnos lo ven como aviso en sus subtítulos.`));
    else needLive(p);
    const nb = h('button', { type: 'button' }, '➕ Nuevo examen');
    nb.onclick = () => { editing = { kind: 'exam', set: { title: 'Examen · ' + new Date().toLocaleDateString('es-ES'), mode: 'practica', minutes: 20, show_score: true, questions: [] } }; render(true); };
    p.append(h('p', { class: 'hint', text: 'Hazlo con tus clases o a mano. Cada alumno lo hace con su perfil: más tiempo, lectura en voz alta, dictado o una pregunta cada vez. Para nota, mejor la versión imprimible adaptada: en el móvil no se puede impedir copiar.' }),
      h('div', { class: 'au-row' }, nb));
    await savedList(p, 'exam');
  }
  async function renderResults(p) {
    let r;
    try { r = await api(`/assistant/aula/sets/${resultsOf}/results`); } catch (e) { resultsOf = null; return renderExam(); }
    const back = h('button', { type: 'button', class: 'sec small' }, '← Volver'); back.onclick = () => { resultsOf = null; render(true); };
    const csv = h('button', { type: 'button', class: 'sec small' }, '⬇ CSV');
    csv.onclick = () => {
      const rows = [['Nombre', 'Aciertos', 'Total', 'Por corregir', 'Tiempo extra', 'Entregado']].concat(r.submissions.map((s) => [s.name, s.points, s.total, s.pending, s.factor, s.created]));
      const blob = new Blob(['﻿' + rows.map((x) => x.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n')], { type: 'text/csv' });
      const a = h('a', { href: URL.createObjectURL(blob), download: `resultados-${r.set.title}.csv` }); a.click();
    };
    p.append(h('div', { class: 'au-row' }, back, h('h3', { style: 'margin:0;flex:1', text: '📊 ' + r.set.title }), csv));
    if (!r.submissions.length) { p.append(h('p', { class: 'hint', text: 'Aún no hay entregas.' })); return; }
    const avg = r.submissions.reduce((a, s) => a + s.points / s.total, 0) / r.submissions.length;
    p.append(h('p', { text: `${r.submissions.length} entregas · media ${Math.round(avg * 100)} %` }));
    const weak = r.set.questions.map((q) => [q, r.per_question[q.id]]).filter(([, v]) => v != null).sort((a, b) => a[1] - b[1]).slice(0, 3);
    if (weak.length) p.append(h('p', { class: 'hint', text: 'Lo que más ha costado: ' + weak.map(([q, v]) => `«${q.prompt.slice(0, 60)}» (${Math.round(v * 100)} %)`).join(' · ') }));
    const tb = h('table', { class: 'au-table' }, h('thead', {}, h('tr', {}, ...['Alumno', 'Nota', 'Por corregir', ''].map((t) => h('th', { text: t })))));
    const body = h('tbody'); tb.append(body);
    r.submissions.forEach((s) => {
      const det = h('button', { type: 'button', class: 'small sec' }, 'Ver');
      const tr = h('tr', {}, h('td', { text: s.name + (s.factor > 1 ? ' ⏳' : '') }), h('td', { text: `${s.points}/${s.total}` }),
        h('td', { class: s.pending ? 'au-pend' : '', text: s.pending ? `${s.pending} ✍️` : '—' }), h('td', {}, det));
      const more = h('tr', { hidden: true }, h('td', { colspan: '4' }, answersView(r.set, s)));
      det.onclick = () => { more.hidden = !more.hidden; };
      body.append(tr, more);
    });
    p.append(tb);
  }
  function answersView(set, s) {
    const box = h('div', { class: 'au-ans' });
    const pend = set.questions.some((q) => q.type === 'explain' && s.detail[q.id] == null && String(s.answers[q.id] || '').trim());
    if (pend) {
      const g = h('button', { type: 'button', class: 'small' }, '✨ Corregir las abiertas con Groq');
      g.onclick = async () => {
        if (!confirm('Se enviará a Groq el enunciado, la respuesta modelo y la respuesta del alumno (sin su nombre). ¿Continuar?')) return;
        g.disabled = true;
        try { const r = await api(`/assistant/aula/submissions/${s.id}/groq`, {}); say(`Groq ha corregido ${r.graded}`); render(true); }
        catch (e) { g.disabled = false; alert(e.message); }
      };
      box.append(g);
    }
    set.questions.forEach((q, i) => {
      const a = s.answers[q.id]; const ok = s.detail[q.id];
      let shown = a == null || a === '' ? '— sin responder —' : q.type === 'mcq' ? q.options[a] : q.type === 'tf' ? (a ? 'Verdadero' : 'Falso') : String(a);
      const line = h('div', {}, h('b', { text: `${i + 1}. ` }), q.prompt.slice(0, 90), h('br'), '→ ', shown, ' ',
        h('span', { class: ok ? 'au-ok' : ok === false ? 'au-ko' : 'au-pend', text: ok ? '✔' : ok === false ? '✘' : 'por corregir' }));
      if (q.type === 'explain' || q.type === 'short' || q.type === 'cloze') {
        const mk = (v, t) => { const b = h('button', { type: 'button', class: 'small sec' }, t);
          b.onclick = async () => { await api(`/assistant/aula/submissions/${s.id}/grade`, { q: q.id, ok: v }); render(true); }; return b; };
        line.append(' ', mk(true, '✓'), mk(false, '✗'));
      }
      box.append(line);
    });
    return box;
  }

  /* ══ Proyección del quiz ══ */
  let stage = null, stageTimer = null, lastKey = '', shareInfo = null;
  function openStage() {
    if (stage) return;
    const x = h('button', { type: 'button', class: 'sec small', 'aria-label': 'Minimizar la proyección' }, '— Minimizar');
    const fs = h('button', { type: 'button', class: 'sec small' }, '⛶ Pantalla completa');
    const end = h('button', { type: 'button', class: 'danger small' }, 'Terminar quiz');
    const bodyEl = h('div', { class: 'au-sbody', 'aria-live': 'polite' });
    stage = h('section', { id: 'auStage', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Quiz proyectado' },
      h('div', { class: 'au-sbar' }, h('h2', { id: 'auSTitle', text: '🎯 Aula Quiz' }), fs, end, x), bodyEl);
    x.onclick = closeStage;
    fs.onclick = () => (document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen && stage.requestFullscreen());
    end.onclick = async () => { if (S && S.quiz && S.quiz.phase === 'podium') { await api('/assistant/aula/quiz/act', { action: 'close' }); closeStage(); return; } if (confirm('¿Terminar el quiz y ver el podio?')) act('end'); };
    stage.addEventListener('keydown', (e) => {
      if (e.target.closest('input,textarea,select')) return;
      if (e.key === 'Escape') { e.preventDefault(); closeStage(); }
      else if (e.key === ' ' || e.key === 'ArrowRight' || e.key === 'Enter') { if (e.target.tagName === 'BUTTON' && e.key !== 'ArrowRight') return; e.preventDefault(); primary(); }
      else if (e.key.toLowerCase() === 'r') act('reveal');
      else if (e.key.toLowerCase() === 'f') fs.click();
    });
    document.body.append(stage); stage.tabIndex = -1; stage.focus();
    lastKey = ''; paintStage(); clearInterval(stageTimer); stageTimer = setInterval(async () => { await poll(); paintStage(); }, 800);
    api('/assistant/share/info').then((i) => { shareInfo = i; lastKey = ''; paintStage(); }).catch(() => {});
  }
  function closeStage() { clearInterval(stageTimer); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); if (stage) stage.remove(); stage = null; }
  async function act(action, extra = {}) { try { await api('/assistant/aula/quiz/act', { action, ...extra }); await poll(); lastKey = ''; paintStage(); } catch (e) { say(e.message); } }
  function primary() { const z = S && S.quiz; if (!z) return; if (z.phase === 'question') act('reveal'); else if (z.phase !== 'podium') act('next'); }
  function studentUrl() {
    if (!shareInfo || !S || !S.live || !S.live.enabled) return null;
    const lan = (shareInfo.addresses || []).find((a) => a.kind === 'lan');
    if (shareInfo.tunnel && shareInfo.tunnel.state === 'on' && shareInfo.tunnel.url) return shareInfo.tunnel.url + '/assistant/live?pin=' + S.live.pin;
    if (lan) return `http://${lan.ip}:${shareInfo.port}/assistant/live?pin=${S.live.pin}`;
    const hot = (shareInfo.addresses || []).find((a) => a.kind === 'hotspot');
    return hot ? `http://${hot.ip}:${shareInfo.hotspot_port || shareInfo.port}/assistant/live?pin=${S.live.pin}` : null;
  }
  function paintStage() {
    if (!stage) return;
    const z = S && S.quiz; const body = stage.querySelector('.au-sbody');
    if (!z) { body.innerHTML = ''; body.append(h('p', { class: 'au-big', text: 'No hay ningún quiz en curso.' })); return; }
    byId('auSTitle').textContent = '🎯 ' + z.title;
    const key = `${z.phase}:${z.idx}:${z.players}:${z.answered}:${z.phase === 'lobby' ? (z.nicks || []).join('|') : ''}:${z.waiting_extra}`;
    if (z.phase === 'question') paintTimer(z);
    if (key === lastKey) return; lastKey = key;
    body.innerHTML = '';
    const next = (label) => { const b = h('button', { type: 'button' }, label); b.onclick = primary; return b; };
    if (z.phase === 'lobby') {
      const url = studentUrl();
      const left = url ? h('img', { src: '/assistant/share/qr.svg?text=' + encodeURIComponent(url), alt: 'Código QR para entrar' }) : h('div');
      const nicks = h('div', { class: 'au-nicks' }, ...(z.nicks || []).map((n) => { const b = h('button', { type: 'button', title: 'Pulsa si el apodo no es adecuado: pasará a «Jugador N»' }, n); b.onclick = () => { if (confirm(`¿Cambiar el apodo «${n}»?`)) act('kick', { nick: n }); }; return b; }));
      body.append(h('div', { class: 'au-lobby' }, left, h('div', {},
        h('p', { class: 'au-mid', text: 'Entrad en los subtítulos de la clase: el quiz aparece solo.' }),
        S.live && S.live.enabled ? h('p', {}, 'PIN ', h('span', { class: 'au-pin', text: S.live.pin })) : h('p', { text: '⚠️ La emisión en vivo está apagada.' }),
        h('div', { class: 'au-stat' }, h('span', {}, h('b', { text: z.players }), ' jugadores'), z.extra_time ? h('span', { text: `⏳ ${z.extra_time} con tiempo extra` }) : null),
        nicks)), h('div', { class: 'au-row' }, next('▶ Empezar')));
      return;
    }
    if (z.phase === 'podium') {
      const pod = h('div', { class: 'au-pod' });
      [1, 0, 2].forEach((i) => { const p = (z.podium || [])[i]; if (p) pod.append(h('div', { class: 'r' + p.rank }, h('div', { class: 'm', text: ['🥇', '🥈', '🥉'][p.rank - 1] }), h('b', { text: p.nick }), h('div', { text: p.score + ' pts' }))); });
      body.append(h('p', { class: 'au-big', text: '🏁 ¡Podio!' }), pod);
      const sm = z.summary;
      if (sm && sm.weak && sm.weak.length) body.append(h('div', { class: 'au-note' }, h('b', { text: 'Lo que más ha costado: ' }),
        sm.weak.map((w) => `«${w.concept}» (${Math.round(w.rate * 100)} %)`).join(' · '),
        sm.reminders ? h('div', { text: `📌 He añadido ${sm.reminders} recordatorios de repaso en tu zona de estudio.` }) : null));
      say('Fin del quiz. Ganador: ' + ((z.podium || [])[0] || {}).nick);
      return;
    }
    const q = z.question;
    body.append(h('p', { class: 'au-mid', text: `Pregunta ${z.idx + 1} de ${z.total}` }), h('p', { class: 'au-big', text: q.prompt }));
    if (z.phase === 'question') body.append(h('div', { class: 'au-timer', 'aria-hidden': 'true' }, h('i', { id: 'auTBar' })));
    const total = (z.dist || []).reduce((a, b) => a + b, 0) || 1;
    body.append(h('div', { class: 'au-ch' }, ...q.choices.map((c, i) => {
      const d = h('div', {}, h('span', { class: 'sh', text: SHAPES[i] }), h('span', { text: c }));
      if (z.phase === 'reveal') { d.classList.add(i === z.right ? 'win' : 'dim'); d.append(h('span', { class: 'cnt', text: z.dist[i] }), h('span', { class: 'barf', style: `width:${100 * z.dist[i] / total}%` })); }
      return d;
    })));
    if (z.phase === 'question') {
      body.append(h('div', { class: 'au-stat' }, h('span', {}, h('b', { text: `${z.answered}/${z.players}` }), ' han respondido'),
        h('span', { id: 'auTLeft' }), z.waiting_extra ? h('span', { id: 'auExtra', text: '' }) : null),
        h('div', { class: 'au-row' }, h('button', { type: 'button', class: 'sec', onclick: () => act('reveal') }, 'Mostrar respuesta (R)')));
      paintTimer(z);
    } else {
      body.append(h('div', { class: 'au-board' }, ...(z.board || []).slice(0, 5).map((r) => h('div', {}, h('span', { text: '#' + r.rank }), h('b', { text: r.nick }), h('span', { text: r.score + ' pts' })))),
        h('div', { class: 'au-row' }, next(z.idx + 1 >= z.total ? '🏁 Ver el podio' : 'Siguiente pregunta ▶')));
    }
  }
  let tBase = { key: '', t0: 0 };
  function paintTimer(z) {
    const key = z.id + ':' + z.idx;
    if (tBase.key !== key) tBase = { key, t0: performance.now() - (z.elapsed || 0) * 1000 };
    const el = (performance.now() - tBase.t0) / 1000; const rest = Math.max(0, z.time - el);
    const bar = byId('auTBar'); if (bar) bar.style.width = (100 * rest / z.time) + '%';
    const l = byId('auTLeft'); if (l) l.textContent = rest > 0 ? `⏱ ${Math.ceil(rest)} s` : '⏱ ¡Tiempo!';
    const x = byId('auExtra'); if (x) x.textContent = rest <= 0 && z.waiting_extra ? `⏳ Esperando a ${z.waiting_extra} con tiempo extra…` : '';
  }


  /* ══ Encuestas rápidas y nube de palabras (spec 011) ══ */
  const POLL_PRESETS = [
    ['yn', '👍 ¿Lo habéis entendido?', '¿Lo habéis entendido?'],
    ['scale', '📏 Del 1 al 5, ¿cómo vas?', 'Del 1 al 5, ¿cómo vas con lo que estamos viendo?'],
    ['words', '☁️ Una palabra que resuma la clase', 'Escribe una palabra que resuma la clase'],
    ['words', '❓ ¿Qué repetimos?', '¿Qué parte quieres que repita? (una o dos palabras)'],
  ];
  const KIND_NAME = { yn: 'Sí / No', scale: 'Escala 1–5', choice: 'Opciones', words: 'Nube de palabras' };
  async function startPoll(body) {
    try { if (!(S && S.live && S.live.enabled) && window.__aulaLive) await window.__aulaLive.set(true);
      await api('/assistant/aula/poll/start', body); await poll(); dlg.close(); openPollStage(); }
    catch (e) { msg(panes[tab], e.message); }
  }
  async function pollAct(action, extra = {}) {
    const p = S && S.poll;
    if (action === 'end' && p) { try { logSession('encuesta', pollSummary(p)); } catch (e) { /* sin registro */ } }
    try { await api('/assistant/aula/poll/act', { action, ...extra }); } catch (e) { say(e.message); }
    await poll(); pollKey = ''; paintPollStage(); if (dlg.open && tab === 'encuesta') renderPolls();
    if (action === 'end') closePollStage();
  }
  function pollSummary(p) {
    if (p.kind === 'words') return `${p.question} → ` + (p.words || []).slice(0, 10).map((w) => `${w.w} (${w.n})`).join(', ');
    return `${p.question} → ` + p.options.map((o, i) => `${o}: ${(p.counts || [])[i] || 0}`).join(' · ') + (p.mean ? ` · media ${p.mean}` : '');
  }
  function pollResults(p, big) {
    const box = h('div', { class: 'au-presults' + (big ? ' big' : '') });
    if (p.kind === 'words') {
      const ws = p.words || [];
      if (!ws.length) { box.append(h('p', { class: 'hint', text: 'Aún no hay palabras.' })); return box; }
      const max = ws[0].n;
      const cloud = h('div', { class: 'au-cloud', role: 'list', 'aria-label': 'Nube de palabras' });
      ws.forEach((w, i) => {
        const b = h('button', { type: 'button', role: 'listitem', title: 'Pulsa para ocultar esta palabra', 'aria-label': `${w.w}: ${w.n}`,
          style: `font-size:${(1 + 2.2 * w.n / max).toFixed(2)}em;opacity:${(0.85 + 0.15 * w.n / max).toFixed(2)}` }, w.w);
        if (i % 3 === 1) b.classList.add('alt');
        b.onclick = () => { if (confirm(`¿Ocultar «${w.w}»?`)) pollAct('hide', { word: w.w }); };
        cloud.append(b);
      });
      box.append(cloud); return box;
    }
    const counts = p.counts || p.options.map(() => 0); const tot = counts.reduce((a, b) => a + b, 0);
    if (p.kind === 'scale' && p.mean != null) box.append(h('p', { class: 'au-hero' }, h('b', { text: String(p.mean).replace('.', ',') }), ' / 5 de media'));
    const max = Math.max(1, ...counts);
    const list = h('div', { class: 'au-pbars', role: 'list' });
    p.options.forEach((o, i) => {
      const pct = tot ? Math.round(100 * counts[i] / tot) : 0;
      list.append(h('div', { class: 'au-pbar', role: 'listitem', 'aria-label': `${o}: ${counts[i]} (${pct} %)` },
        h('span', { class: 'l', text: o }), h('span', { class: 'tr', 'aria-hidden': 'true' }, h('i', { style: `width:${100 * counts[i] / max}%` })),
        h('span', { class: 'v', text: `${counts[i]} · ${pct} %` })));
    });
    box.append(list); return box;
  }
  function renderPolls() {
    const p0 = panes.encuesta; const p = h('div'); needLive(p);
    const cur = S && S.poll;
    if (cur) {
      const pr = h('button', { type: 'button' }, '📽 Proyectar');
      pr.onclick = () => { dlg.close(); openPollStage(); };
      const cl = h('button', { type: 'button', class: 'sec small' }, cur.open ? '⏸ Cerrar votación' : '▶ Reabrir');
      cl.onclick = () => pollAct(cur.open ? 'close' : 'open');
      const end = h('button', { type: 'button', class: 'sec small' }, '✓ Terminar'); end.onclick = () => pollAct('end');
      p.append(h('div', { class: 'au-item' }, h('div', { class: 't' }, h('b', { text: cur.question }),
        h('small', { text: `${KIND_NAME[cur.kind]} · ${cur.n} ${cur.n === 1 ? 'respuesta' : 'respuestas'} · ${cur.open ? 'abierta' : 'cerrada (los móviles ven el resultado)'}` })), pr, cl, end),
        pollResults(cur));
    }
    p.append(h('h3', { text: 'Pregunta rápida' }), h('p', { class: 'hint', text: 'Un toque y sale en los móviles. Es anónimo: solo ves el recuento.' }));
    p.append(h('div', { class: 'au-row' }, ...POLL_PRESETS.map(([k, label, q]) => { const b = h('button', { type: 'button', class: 'sec' }, label); b.onclick = () => startPoll({ kind: k, question: q }); return b; })));
    const kind = h('select', { 'aria-label': 'Tipo' }, ...Object.entries(KIND_NAME).map(([k, v]) => h('option', { value: k }, v)));
    const q = h('input', { type: 'text', maxlength: '200', placeholder: 'Tu pregunta', 'aria-label': 'Tu pregunta', style: 'flex:1;min-width:14rem' });
    const opts = h('textarea', { rows: '3', placeholder: 'Una opción por línea (máximo 6)', 'aria-label': 'Opciones', hidden: true, style: 'width:100%;font:inherit' });
    kind.onchange = () => { opts.hidden = kind.value !== 'choice'; };
    const go = h('button', { type: 'button' }, '▶ Lanzar');
    go.onclick = () => { if (!q.value.trim()) { q.focus(); return; } startPoll({ kind: kind.value, question: q.value.trim(), options: opts.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 6) }); };
    p.append(h('h3', { text: 'Tu propia pregunta' }), h('div', { class: 'au-row' }, kind, q, go), opts);
    // no repintar mientras el profesor escribe
    if (p0.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    p0.innerHTML = ''; p0.append(p);
  }
  let pollStage = null, pollKey = '', pollTimer = null;
  function openPollStage() {
    if (pollStage) return;
    const bodyEl = h('div', { class: 'au-sbody', 'aria-live': 'polite' });
    const bar = h('div', { class: 'au-sbar' }, h('h2', { id: 'auPTitle', text: '📊 Encuesta' }));
    const mk = (label, fn, cls = 'sec small') => { const b = h('button', { type: 'button', class: cls }, label); b.onclick = fn; return b; };
    const toggle = mk('⏸ Cerrar votación', () => pollAct(S.poll && S.poll.open ? 'close' : 'open'));
    toggle.id = 'auPToggle';
    bar.append(toggle, mk('↺ Borrar votos', () => { if (confirm('¿Borrar todas las respuestas?')) pollAct('clear'); }),
      mk('✓ Terminar', () => pollAct('end'), 'danger small'), mk('— Minimizar', closePollStage));
    pollStage = h('section', { id: 'auPollStage', class: 'au-poll', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Encuesta proyectada' }, bar, bodyEl);
    pollStage.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closePollStage(); } });
    document.body.append(pollStage); pollStage.tabIndex = -1; pollStage.focus();
    pollKey = ''; paintPollStage(); clearInterval(pollTimer); pollTimer = setInterval(async () => { await poll(); paintPollStage(); }, 1000);
  }
  function closePollStage() { clearInterval(pollTimer); if (pollStage) pollStage.remove(); pollStage = null; }
  function paintPollStage() {
    if (!pollStage) return;
    const p = S && S.poll; const body = pollStage.querySelector('.au-sbody');
    if (!p) { closePollStage(); return; }
    const key = JSON.stringify([p.id, p.open, p.n, p.counts, p.words]);
    if (key === pollKey) return; pollKey = key;
    byId('auPToggle').textContent = p.open ? '⏸ Cerrar votación' : '▶ Reabrir';
    body.innerHTML = '';
    body.append(h('p', { class: 'au-big', text: p.question }),
      h('div', { class: 'au-stat' }, h('span', {}, h('b', { text: p.n }), p.n === 1 ? ' respuesta' : ' respuestas'),
        h('span', { text: p.open ? '🟢 Votación abierta' : '⏸ Votación cerrada' }),
        S.live && S.live.enabled ? h('span', { text: `PIN ${S.live.pin}` }) : null),
      pollResults(p, true));
  }

  /* ══ Velocímetro de habla (spec 011) ══ */
  const PACE_OK = 165, PACE_FAST = 195, WINDOW = 90;
  const pace = { seen: null, hits: [], since: 0, wpm: null, level: '', lastLog: 0, mode: localStorage.getItem('aula.pace') || 'auto' };
  const bPace = h('button', { id: 'auPace', class: 'small', type: 'button', hidden: true, title: 'Velocidad a la que hablas (palabras por minuto, último minuto y medio)' });
  bAula.before(bPace);
  bPace.onclick = () => { dlg.showModal(); selectTab('dudas'); };
  const words = (t) => (String(t || '').match(/[\p{L}\p{N}]+/gu) || []).length;
  function paceTick() {
    if (typeof state === 'undefined' || !state.entries) return;
    const live = state.session && state.session.active && !state.session.paused;
    const ents = state.entries; const now = Date.now();
    if (pace.seen === null || pace.seen > ents.length) pace.seen = ents.length;   // lo que ya estaba no cuenta
    if (!live) { pace.since = 0; pace.hits = []; pace.wpm = null; pace.seen = ents.length; paintPace(); return; }
    if (!pace.since) pace.since = now;
    for (; pace.seen < ents.length; pace.seen++) { const e = ents[pace.seen]; if (e.kind === 'audio') pace.hits.push({ t: now, w: words(e.text) }); }
    pace.hits = pace.hits.filter((x) => now - x.t <= WINDOW * 1000);
    const span = Math.min(WINDOW, (now - pace.since) / 1000);
    pace.wpm = span >= 30 ? Math.round(pace.hits.reduce((a, x) => a + x.w, 0) * 60 / span) : null;
    const lvl = pace.wpm == null ? '' : pace.wpm > PACE_FAST ? 'fast' : pace.wpm > PACE_OK ? 'warn' : 'ok';
    if (lvl === 'fast' && pace.level !== 'fast' && pace.mode !== 'nunca') say(`Vas rápido: ${pace.wpm} palabras por minuto`);
    pace.level = lvl;
    if (pace.wpm != null && now - pace.lastLog > 60000) { pace.lastLog = now; try { logSession('ritmo', `${pace.wpm} palabras por minuto`); } catch (e) { /* nada */ } }
    paintPace();
  }
  function paintPace() {
    const lvl = pace.level; const label = { ok: 'buen ritmo', warn: 'un poco rápido', fast: 'demasiado rápido' }[lvl] || '';
    const show = pace.wpm != null && (pace.mode === 'siempre' || (pace.mode === 'auto' && lvl !== 'ok'));
    bPace.hidden = !show;
    if (!show) return;
    bPace.className = 'small au-pace ' + lvl;
    bPace.textContent = `${lvl === 'ok' ? '🟢' : lvl === 'warn' ? '🟠' : '🔴'} ${pace.wpm} ppm · ${label}`;
    bPace.setAttribute('aria-label', `Hablas a ${pace.wpm} palabras por minuto: ${label}`);
  }
  function paceSettings() {
    const sel = h('select', { 'aria-label': 'Cuándo mostrar el velocímetro' },
      ...[['auto', 'Solo si voy rápido'], ['siempre', 'Siempre'], ['nunca', 'Nunca']].map(([v, t]) => h('option', { value: v, selected: pace.mode === v }, t)));
    sel.onchange = () => { pace.mode = sel.value; localStorage.setItem('aula.pace', sel.value); paintPace(); };
    return h('div', { class: 'au-note' }, h('b', { text: '⏱ Velocímetro de habla: ' }),
      pace.wpm != null ? `ahora ${pace.wpm} palabras por minuto. ` : 'aparece con la clase grabando. ',
      `Por encima de ${PACE_OK} se pone en ámbar y de ${PACE_FAST} en rojo. Mostrar: `, sel);
  }
  setInterval(paceTick, 2000);

  /* ══ Copiloto en directo (spec 015): sugerencias locales de un toque; tú decides, nada se lanza solo ══ */
  const cop = { mode: localStorage.getItem('aula.copiloto') || 'on', since: 0, shown: {}, lastCard: 0, mutedUntil: 0, busy: false, card: null };
  const COOL = 6 * 60000, GAP = 60000;
  async function copTick() {
    if (cop.busy || cop.mode === 'off' || Date.now() < cop.mutedUntil || typeof state === 'undefined' || !state.entries) return;
    const live = state.session && state.session.active && !state.session.paused;
    if (!live) { cop.since = 0; return; }
    if (!cop.since) cop.since = Date.now();
    const since = Date.now() - 3 * 60000;
    const texts = state.entries.filter((e) => e.kind === 'audio' && (!e.ts || isNaN(Date.parse(e.ts)) || Date.parse(e.ts) >= since)).slice(-40).map((e) => e.text);
    cop.busy = true;
    try {
      const r = await api('/assistant/copiloto', { texts, wpm: pace.wpm, jerga: pending().map((t) => t.term).slice(0, 5), minutes: (Date.now() - cop.since) / 60000 });
      const now = Date.now();
      const s = r.suggestions.find((x) => !(cop.shown[x.id] > now - COOL));
      if (s && (!cop.card || s.prio > cop.card.prio) && (s.prio >= 90 || now - cop.lastCard > GAP)) showCard(s);
    } catch (e) { /* sin servidor: el copiloto calla */ }
    cop.busy = false;
  }
  function closeCard() { const n = byId('auCopilot'); if (n) n.remove(); cop.card = null; }
  function showCard(s) {
    closeCard(); cop.card = s; cop.shown[s.id] = Date.now(); cop.lastCard = Date.now();
    const box = h('aside', { id: 'auCopilot', role: 'status', 'aria-live': 'polite', 'aria-label': 'Sugerencia del copiloto' });
    const acts = h('div', { class: 'au-row' });
    s.actions.forEach((a, i) => {
      const b = h('button', { type: 'button', class: 'small' + (i ? ' sec' : '') }, a.label);
      b.onclick = async () => { closeCard(); try { await runAction(a); if (a.do !== 'ok') logSession('copiloto', `${s.title} → ${a.label}`); } catch (e) { say('No se pudo: ' + e.message); } };
      acts.append(b);
    });
    const mute = h('button', { type: 'button', class: 'small sec', title: 'No mostrar sugerencias durante 15 minutos' }, '🔕 15 min');
    mute.onclick = () => { cop.mutedUntil = Date.now() + 15 * 60000; closeCard(); say('Copiloto en silencio 15 minutos'); };
    const x = h('button', { type: 'button', class: 'au-x', 'aria-label': 'Descartar sugerencia' }, '✕');
    x.onclick = closeCard;
    box.append(h('div', { class: 'au-cop-head' }, h('span', { class: 'au-cop-ico', 'aria-hidden': 'true' }, s.icon), h('b', { text: s.title }), x),
      h('p', { text: s.text }), acts, h('div', { class: 'au-cop-foot' }, h('small', { text: '🧭 Copiloto · solo sugiere, tú decides' }), mute));
    document.body.append(box);
    setTimeout(() => { if (cop.card === s) closeCard(); }, 50000);
  }
  async function ensureLive() { if (!(S && S.live && S.live.enabled) && window.__aulaLive) await window.__aulaLive.set(true); }
  async function runAction(a) {
    if (a.do === 'ok') return;
    if (a.do === 'dudas') { dlg.showModal(); selectTab('dudas'); return; }
    if (a.do === 'concept') { showConcept(a.term, a.definition); return; }
    if (a.do === 'project_q') { for (const id of a.ids || [a.qid]) await api('/assistant/aula/questions/' + id, { status: 'projected' }); project({ id: a.qid, text: a.text }); await poll(); return; }
    if (a.do === 'poll_yn') { await ensureLive(); await api('/assistant/aula/poll/start', { kind: 'yn', question: a.question }); await poll(); openPollStage(); return; }
    if (a.do === 'quiz') {
      const r = await api('/assistant/aula/generate', { topic: a.topic || null, adaptive: true, counts: { mcq: 7, tf: 2 } });
      const qs = r.questions.filter((q) => q.type !== 'cloze' || (q.choices && q.choices.length >= 2)).map(toQuizQ);
      await launch({ title: 'Mini-quiz' + (a.topic ? ' · ' + a.topic : ''), questions: qs, time: 20, adaptive: true, count: 3 });
    }
  }
  function showConcept(term, def) {
    const old = byId('auConcept'); if (old) old.remove();
    const x = h('button', { type: 'button', class: 'small', 'aria-label': 'Cerrar la definición' }, '✕ Cerrar');
    const box = h('div', { id: 'auConcept', role: 'dialog', 'aria-label': 'Concepto: ' + term },
      h('div', {}, h('small', { text: '📘 Concepto' }), h('h2', { text: term }), h('p', { text: def })), x);
    x.onclick = () => box.remove();
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape') box.remove(); });
    document.body.append(box); x.focus();
  }
  function copSettings() {
    const sel = h('select', { 'aria-label': 'Copiloto en directo' }, ...[['on', 'Activado'], ['off', 'Desactivado']].map(([v, t]) => h('option', { value: v, selected: cop.mode === v }, t)));
    sel.onchange = () => { cop.mode = sel.value; localStorage.setItem('aula.copiloto', sel.value); if (sel.value === 'off') closeCard(); };
    return h('div', { class: 'au-note' }, h('b', { text: '🧭 Copiloto en directo: ' }),
      'mientras grabas, te sugiere (sin enviar nada fuera) cuándo comprobar si te siguen, qué concepto mostrar o qué pregunta responder. ', sel);
  }
  setInterval(copTick, 15000);

  /* ══ Detector de jerga (spec 012): palabras poco comunes que no has explicado ══ */
  const jerga = { items: [], ignored: new Set(JSON.parse(localStorage.getItem('aula.jerga.ok') || '[]')), told: 0, busy: false };
  const bJerga = h('button', { id: 'auJerga', class: 'small', type: 'button', hidden: true, title: 'Palabras poco comunes que has dicho y aún no has explicado' });
  bPace.after(bJerga);
  bJerga.onclick = () => { dlg.showModal(); selectTab('dudas'); };
  async function jergaTick() {
    if (jerga.busy || typeof state === 'undefined' || !state.entries) return;
    const live = state.session && state.session.active && !state.session.paused;
    if (!live) { jerga.items = []; paintJerga(); return; }
    const since = Date.now() - 4 * 60000;
    const texts = state.entries.filter((e) => e.kind === 'audio' && (!e.ts || Date.parse(e.ts) >= since || isNaN(Date.parse(e.ts)))).slice(-60).map((e) => e.text);
    if (!texts.length) return;
    jerga.busy = true;
    try { const r = await api('/assistant/jerga', { texts }); jerga.items = r.terms.filter((t) => !jerga.ignored.has(t.key)); } catch (e) { /* sin datos */ }
    jerga.busy = false; paintJerga();
  }
  function pending() { return jerga.items.filter((t) => !t.explained && !t.known); }
  function paintJerga() {
    const n = pending().length; bJerga.hidden = n < 2;
    bJerga.textContent = `🧩 ${n} sin explicar`;
    bJerga.setAttribute('aria-label', `${n} palabras poco comunes sin explicar. Ver cuáles`);
    if (n >= 3 && n > jerga.told) { say(`Has usado ${n} palabras técnicas sin explicarlas`); }
    jerga.told = n;
    if (dlg.open && tab === 'dudas') renderDudas();
  }
  function jergaBox() {
    const items = jerga.items; if (!items.length) return null;
    const box = h('div', { class: 'au-note' }, h('b', { text: '🧩 Palabras poco comunes de los últimos minutos: ' }));
    const ul = h('div', { class: 'au-chips' });
    items.forEach((t) => {
      const st = t.explained ? '✔ explicada' : t.known ? '📘 vista en otra clase' : '⚠ sin explicar';
      const b = h('button', { type: 'button', class: 'small sec' + (t.explained || t.known ? '' : ' warn'), title: 'Marcar como explicada' }, `${t.term} · ${st}`);
      b.onclick = () => { jerga.ignored.add(t.key); localStorage.setItem('aula.jerga.ok', JSON.stringify([...jerga.ignored].slice(-300))); jerga.items = jerga.items.filter((x) => x.key !== t.key); paintJerga(); };
      ul.append(b);
    });
    box.append(ul, h('small', { text: 'Toca una para quitarla de la lista. «Explicada» = la has definido con «es», «significa», «o sea»…' }));
    return box;
  }
  setInterval(jergaTick, 20000);

  /* ══ Cursos y grupos (spec 011) ══ */
  const bCurso = h('button', { id: 'btnCurso', class: 'small', 'aria-haspopup': 'dialog', 'data-desc': 'Separa asignaturas o grupos: cada curso tiene sus clases, quizzes, exámenes, Archivo y analíticas' }, '📚 Todas las clases');
  bPace.before(bCurso);
  const dlgC = h('dialog', { id: 'dlgCursos', 'aria-labelledby': 'auCTitle' });
  document.body.append(dlgC);
  let C = null;
  async function loadCourses() {
    try { C = await api('/assistant/cursos'); } catch (e) { return; }
    const a = C.active;
    bCurso.textContent = '📚 ' + (a ? a.name : 'Todas las clases');
    bCurso.style.borderLeft = a ? `5px solid ${a.color}` : '';
    bCurso.setAttribute('aria-label', 'Curso activo: ' + (a ? a.name : 'todas las clases') + '. Cambiar');
  }
  async function openCourses() { await loadCourses(); paintCourses(); dlgC.showModal(); }
  bCurso.onclick = openCourses;
  async function setActive(id) {
    await api('/assistant/cursos/active', { id }); topicsCache = null; await loadCourses(); paintCourses();
    say('Curso activo: ' + (C.active ? C.active.name : 'todas las clases')); tagNow();
  }
  function paintCourses() {
    dlgC.innerHTML = '';
    const x = h('button', { class: 'sec small', 'aria-label': 'Cerrar' }, '✕'); x.onclick = () => dlgC.close();
    dlgC.append(h('div', { class: 'au-head' }, h('h2', { id: 'auCTitle' }, '📚 Cursos y grupos'), x),
      h('p', { class: 'hint', text: 'Con un curso activo, el Archivo, las analíticas, los quizzes y los exámenes solo usan sus clases. La clase que grabes ahora se guarda en el curso activo.' }));
    const list = h('div', { class: 'au-list', role: 'radiogroup', 'aria-label': 'Curso activo' });
    const radio = (id, label, sub, color) => {
      const r = h('input', { type: 'radio', name: 'auCurso', checked: (C.active ? C.active.id : null) === id });
      r.onchange = () => setActive(id);
      return h('label', { class: 'au-item', style: color ? `border-left:5px solid ${color}` : '' }, r, h('span', { class: 't' }, h('b', { text: label }), h('small', { text: sub })));
    };
    list.append(radio(null, 'Todas las clases', `${C.classes.length} clases · sin filtro`));
    C.courses.forEach((k) => {
      const item = radio(k.id, k.name, `${k.classes} clases · ${k.sets} quizzes y exámenes`, k.color);
      const ed = h('button', { type: 'button', class: 'small sec', 'aria-label': 'Renombrar ' + k.name }, '✏️');
      ed.onclick = async (e) => { e.preventDefault(); const n = prompt('Nuevo nombre', k.name); if (n && n.trim()) { await api('/assistant/cursos/' + k.id, { name: n.trim() }, 'PUT'); await loadCourses(); paintCourses(); } };
      const del = h('button', { type: 'button', class: 'small sec', 'aria-label': 'Borrar ' + k.name }, '🗑');
      del.onclick = async (e) => { e.preventDefault(); if (!confirm(`¿Borrar el curso «${k.name}»? Sus clases y exámenes NO se borran: pasan a «sin curso».`)) return;
        await api('/assistant/cursos/' + k.id, undefined, 'DELETE'); await loadCourses(); paintCourses(); };
      item.append(ed, del); list.append(item);
    });
    const name = h('input', { type: 'text', maxlength: '40', placeholder: 'Ej.: 1º A · Matemáticas', 'aria-label': 'Nombre del curso nuevo', style: 'flex:1' });
    const add = h('button', { type: 'button' }, '➕ Crear curso');
    add.onclick = async () => { if (!name.value.trim()) { name.focus(); return; }
      try { const r = await api('/assistant/cursos', { name: name.value.trim() }); await setActive(r.id); } catch (e) { alert(e.message); } };
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') add.click(); });
    dlgC.append(list, h('div', { class: 'au-row' }, name, add));
    if (C.courses.length && C.classes.length) {
      const tb = h('tbody');
      C.classes.forEach((cl) => {
        const sel = h('select', { 'aria-label': 'Curso de la clase ' + cl.label },
          h('option', { value: '' }, '— sin curso —'), ...C.courses.map((k) => h('option', { value: k.id, selected: cl.course === k.id }, k.name)));
        sel.onchange = async () => { await api('/assistant/cursos/assign', { session: cl.id, course: sel.value ? +sel.value : null }); await loadCourses(); paintCourses(); };
        tb.append(h('tr', {}, h('td', { text: cl.label }), h('td', { text: `${cl.entries} intervenciones` }), h('td', {}, sel)));
      });
      dlgC.append(h('h3', { text: 'Tus clases' }), h('table', { class: 'au-table' }, tb));
    }
  }
  const tagged = new Set();
  async function tagNow() {
    if (typeof state === 'undefined' || !state.session || !state.session.active || !C || !C.active) return;
    const key = state.sessionId + ':' + C.active.id;
    if (tagged.has(key)) return;
    try { await api('/assistant/cursos/tag', { session: state.sessionId }); tagged.add(key); } catch (e) { /* reintenta luego */ }
  }
  setInterval(tagNow, 10000);
  loadCourses();

  /* ══ Aprendizaje (spec 012): dominio por concepto (BKT) y calidad de las preguntas (Rasch) ══ */
  async function renderSaber() {
    const p = panes.saber; p.innerHTML = '';
    let r;
    try { r = await api('/assistant/aprendizaje'); } catch (e) { p.append(h('div', { class: 'au-note warn', text: e.message })); return; }
    p.append(h('p', { class: 'hint', text: 'Lumi aprende de las respuestas del quiz, los exámenes y «Lo que me perdí» (sin nombres) para estimar cuánto domina la clase cada concepto. Todo se calcula en este ordenador.' }));
    if (!r.responses) { p.append(h('div', { class: 'au-note', text: 'Aún no hay respuestas. Lanza un quiz o abre un examen y aquí verás qué conceptos domina la clase.' })); await renderMapa(p); return; }
    const s = r.summary;
    p.append(h('div', { class: 'au-row au-kpis' },
      h('div', { class: 'au-kpi' }, h('b', { text: String(r.responses) }), h('small', { text: 'respuestas' })),
      h('div', { class: 'au-kpi' }, h('b', { text: String(r.students) }), h('small', { text: 'alumnos' })),
      h('div', { class: 'au-kpi ok' }, h('b', { text: '✅ ' + s['dominado'] }), h('small', { text: 'dominados' })),
      h('div', { class: 'au-kpi mid' }, h('b', { text: '🟠 ' + s['en camino'] }), h('small', { text: 'en camino' })),
      h('div', { class: 'au-kpi low' }, h('b', { text: '🔴 ' + s['flojo'] }), h('small', { text: 'flojos' }))));
    p.append(h('h3', { text: 'Dominio por concepto' }));
    const list = h('div', { class: 'au-list au-mastery', role: 'list' });
    r.concepts.forEach((c) => {
      const pct = Math.round(c.mastery * 100); const lvl = c.level === 'dominado' ? 'ok' : c.level === 'en camino' ? 'mid' : 'low';
      list.append(h('div', { class: 'au-item', role: 'listitem', 'aria-label': `${c.concept}: dominio ${pct} %, ${c.level}` },
        h('div', { class: 't' }, h('b', { text: c.concept }), h('small', { text: `${c.level} · ${c.answers} respuestas de ${c.students} alumnos · aciertos ${Math.round(c.accuracy * 100)} %` })),
        h('div', { class: 'au-meter ' + lvl, 'aria-hidden': 'true' }, h('i', { style: `width:${pct}%` })), h('span', { class: 'au-pct', text: pct + ' %' })));
    });
    p.append(list);
    const weak = r.concepts.filter((c) => c.level === 'flojo').map((c) => c.concept);
    if (weak.length) {
      const b = h('button', { type: 'button' }, '🧭 Quiz de repaso con lo flojo');
      b.onclick = () => { selectTab('quiz'); };
      p.append(h('div', { class: 'au-note warn' }, `Para repasar: ${weak.slice(0, 6).join(', ')}. `, b));
    }
    p.append(h('h3', { text: 'Calidad de las preguntas' }));
    if (!r.flagged.length) p.append(h('p', { class: 'hint', text: 'Ninguna pregunta da señales raras por ahora (hacen falta al menos 5 respuestas por pregunta).' }));
    else r.flagged.forEach((it) => p.append(h('div', { class: 'au-item' }, h('div', { class: 't' }, h('b', { text: it.prompt }),
      h('small', { text: `${it.flags.join(' · ')} · aciertos ${Math.round(it.p * 100)} % · dificultad ${it.label}` })))));
    const more = h('details', {}, h('summary', { text: `Todas las preguntas (${r.items.length}), de más difícil a más fácil` }),
      ...r.items.map((it) => h('p', {}, h('b', { text: `${it.label} (${it.difficulty > 0 ? '+' : ''}${it.difficulty}) · ${Math.round(it.p * 100)} % · ` }), it.prompt)));
    const reset = h('button', { type: 'button', class: 'sec small' }, '🗑 Borrar el historial');
    reset.onclick = async () => { if (!confirm('¿Borrar todas las respuestas guardadas' + (r.course ? ' de este curso' : '') + '? Lumi volverá a empezar a aprender.')) return; await api('/assistant/aprendizaje', undefined, 'DELETE'); render(true); };
    p.append(more, h('div', { class: 'au-row', style: 'margin-top:.8rem' }, reset));
    await renderMapa(p);
  }

  /* ══ Mapa del curso (spec 013): conceptos enlazados, PageRank (centrales) y Louvain (temas) ══ */
  const HUES = ['#2a78d6', '#d4651c', '#1b9e77', '#a43cc4', '#c2185b', '#7a8b00'];
  // Disposición por fuerzas (determinista): los enlazados se atraen, todos se repelen, cada tema tira hacia su
  // zona y los sueltos van a una franja inferior. Pocos nodos: 250 pasos bastan.
  function layout(m, W, H) {
    const n = m.nodes.length, G = Math.max(1, m.groups.length), P = {}, V = {};
    const home = (nd) => { if (nd.group < 0) return [W / 2, H - 30];
      const a = (nd.group / G) * 2 * Math.PI - Math.PI / 2, R = G > 1 ? Math.min(W, H) * .28 : 0; return [W / 2 + R * 1.5 * Math.cos(a), (H - 50) / 2 + R * Math.sin(a)]; };
    m.nodes.forEach((nd, i) => { const [hx, hy] = home(nd); const a = i * 2.399; P[nd.id] = [hx + 40 * Math.cos(a), hy + 30 * Math.sin(a)]; V[nd.id] = [0, 0]; });
    const k = Math.min(85, Math.sqrt((W * H) / Math.max(1, n)) * .5);
    for (let it = 0; it < 250; it++) {
      const F = {}; m.nodes.forEach((a) => { F[a.id] = [0, 0]; });
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = m.nodes[i].id, b = m.nodes[j].id; let dx = P[a][0] - P[b][0], dy = P[a][1] - P[b][1]; const d = Math.max(8, Math.hypot(dx, dy));
        const f = Math.min(2, k * k / d / d) * .5; F[a][0] += dx * f; F[a][1] += dy * f; F[b][0] -= dx * f; F[b][1] -= dy * f; }
      m.edges.forEach((e) => { const a = P[e.a], b = P[e.b]; const dx = b[0] - a[0], dy = b[1] - a[1]; const d = Math.max(1, Math.hypot(dx, dy)); const f = (d - k) * .08;
        F[e.a][0] += dx / d * f; F[e.a][1] += dy / d * f; F[e.b][0] -= dx / d * f; F[e.b][1] -= dy / d * f; });
      const t = 1 - it / 250;
      m.nodes.forEach((nd) => { const [hx, hy] = home(nd); const p = P[nd.id];
        F[nd.id][0] += (hx - p[0]) * .06; F[nd.id][1] += (hy - p[1]) * (nd.group < 0 ? .3 : .06);
        const len = Math.hypot(...F[nd.id]) || 1, step = Math.min(len, 12 * t + 1);
        p[0] = Math.min(W - 85, Math.max(85, p[0] + F[nd.id][0] / len * step));
        p[1] = Math.min(H - 14, Math.max(36, p[1] + F[nd.id][1] / len * step)); });
    }
    return P;
  }
  async function renderMapa(p) {
    let m;
    try { m = await api('/assistant/aprendizaje/mapa'); } catch (e) { return; }
    p.append(h('h3', { text: '🗺 Mapa del curso' }));
    if (m.nodes.length < 2) { p.append(h('p', { class: 'hint', text: 'Cuando haya conceptos de varias clases verás aquí cómo se relacionan.' })); return; }
    p.append(h('p', { class: 'hint', text: 'Dos conceptos se unen si los nombras juntos en clase' + (m.semantic ? ' o si significan cosas parecidas (modelo local)' : '') + '. Los más grandes sostienen a muchos otros; los colores son temas que Lumi ha detectado solo.' }));
    const W = 640, H = m.nodes.length < 10 ? 220 : 340;
    const pos = layout(m, W, H);
    const NS = 'http://www.w3.org/2000/svg'; const s = (tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; };
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'au-map', role: 'img', 'aria-label': 'Mapa de conceptos del curso. La lista de temas debajo tiene la misma información.' });
    m.edges.forEach((e) => { const a = pos[e.a], b = pos[e.b]; if (!a || !b) return;
      svg.append(s('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: 'au-edge' + (e.kinds.includes('clase') ? '' : ' sem'), 'stroke-width': Math.min(4, 1 + e.w / 2) })); });
    m.nodes.forEach((nd) => { const [x, y] = pos[nd.id]; const r = nd.group < 0 ? 4 : 5 + 9 * nd.centrality;
      const g = s('g', { class: 'au-node' + (nd.group < 0 ? ' loose' : '') });
      const c = s('circle', { cx: x, cy: y, r, fill: nd.group < 0 ? 'var(--muted)' : HUES[nd.group % HUES.length] });
      const t = s('title', {}); t.textContent = `${nd.term}${nd.group < 0 ? ' (suelto)' : ''} · ${nd.degree} relaciones`; c.append(t);
      g.append(c);
      if (nd.centrality > .35 || m.nodes.length <= 30) { const tx = s('text', { x, y: y - r - 4, 'text-anchor': 'middle', class: nd.group < 0 ? 'loose' : '' }); tx.textContent = nd.term; g.append(tx); }
      svg.append(g); });
    p.append(h('div', { class: 'au-mapbox' }, svg));
    const legend = h('div', { class: 'au-list' });
    m.groups.forEach((g) => legend.append(h('div', { class: 'au-item' }, h('span', { class: 'au-dot', style: `background:${HUES[g.id % HUES.length]}`, 'aria-hidden': 'true' }),
      h('div', { class: 't' }, h('b', { text: 'Tema de «' + g.label + '»' }), h('small', { text: g.concepts.join(' · ') })))));
    p.append(legend);
    if (m.central.length) p.append(h('div', { class: 'au-note' }, h('b', { text: '⭐ Conceptos centrales: ' }), m.central.join(', '), '. Si no se entienden, cuesta entender lo demás.'));
    if (m.loose.length) p.append(h('div', { class: 'au-note warn' }, h('b', { text: '🧩 Sueltos: ' }), m.loose.join(', '), '. Nunca se han relacionado con otros conceptos: conéctalos con un ejemplo en la próxima clase.'));
  }

  /* ══ Estado y avisos ══ */
  let lastLost = 0;
  async function poll() {
    try { S = await api('/assistant/aula/state'); } catch (e) { return; }
    const n = S.lost || 0;
    bLost.classList.toggle('on', n > 0); bLost.textContent = `🤔 ${n}`;
    bLost.setAttribute('aria-label', `${n} ${n === 1 ? 'persona no se ha' : 'personas no se han'} enterado. Abrir dudas`);
    const pend = (S.questions || []).filter((q) => q.status === 'open').length;
    bAula.textContent = pend ? `🎯 Aula · ✋${pend}` : '🎯 Aula';
    if (n > lastLost && n >= 2) say(`${n} personas dicen que no se han enterado`);
    lastLost = n;
    if (S.mark) markTimeline(S.mark);
  }
  function markTimeline(m) {
    const ul = byId('entries'); const min = m.ts.slice(11, 16);
    const wpm = pace.wpm;
    const text = `🤔 ${m.lost} de ${m.connected} personas no se han enterado (${min})` + (wpm ? ` · hablabas a ${wpm} palabras por minuto` : '');
    if (ul) { const empty = byId('entriesEmpty'); if (empty) empty.remove();
      ul.append(h('li', { class: 'entry au-mark' }, h('div', {}, h('span', { class: 'who', text: 'Termómetro de dudas' }), h('p', { text }))));
      ul.scrollTop = ul.scrollHeight; }
    try { logSession('confusion', text); } catch (e) { /* sin registro */ }
  }
  bLost.onclick = () => { dlg.showModal(); selectTab('dudas'); };

  async function render(force) {
    if (!dlg.open && !force) return;
    if (!S) await poll();
    if (tab === 'quiz') await renderQuiz(); else if (tab === 'encuesta') renderPolls(); else if (tab === 'dudas') renderDudas(); else if (tab === 'saber') await renderSaber(); else await renderExam();
  }
  // refresco: rápido con el diálogo de dudas abierto, tranquilo en segundo plano
  setInterval(async () => {
    const liveOn = window.__aulaLive ? window.__aulaLive.state().on : true;
    if (!liveOn && !dlg.open && !stage) return;
    await poll();
    if (dlg.open && tab === 'dudas') renderDudas();
    if (dlg.open && tab === 'encuesta') renderPolls();
    paintPollStage();
  }, 3000);
  poll();
  window.__aulaPlus = { open: (t) => { dlg.showModal(); selectTab(t || 'quiz'); }, stage: openStage, pollStage: openPollStage, state: () => S,
    pace: () => ({ ...pace, hits: pace.hits.length }), courses: openCourses, jerga: () => jerga, copiloto: { tick: copTick, show: showCard, state: () => cop } };
})();
