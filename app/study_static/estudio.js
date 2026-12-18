/* Zona de estudio — núcleo: navegación, Hoy, jardín, cabaña, pomodoro, recordatorios, mazo y logros. */
(() => {
  'use strict';
  const D = window.Dibujos;
  const esc = D.esc;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const LS = { get: (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
               set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } } };
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  async function api(path, body, method) {
    const res = await fetch('/assistant/study' + path, body === undefined && !method ? {} :
      { method: method || 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(typeof data.detail === 'string' ? data.detail : 'No se pudo completar'); e.status = res.status; throw e; }
    return data;
  }

  /* ── Avisos, sonido y efectos ── */
  const announce = (t, urgent) => { const el = $(urgent ? '#sr-a' : '#sr'); el.textContent = ''; requestAnimationFrame(() => { el.textContent = t; }); };
  function toast(icon, title, text, ms = 4200) {
    const t = document.createElement('div'); t.className = 'toast';
    t.innerHTML = `<span class="i" aria-hidden="true">${icon}</span><div><b>${esc(title)}</b>${text ? `<div class="small muted">${esc(text)}</div>` : ''}</div>`;
    $('#toasts').append(t); setTimeout(() => t.remove(), ms);
  }
  let audio = null; let soundOn = LS.get('estudio.sound', false);
  const ctx = () => (audio = audio || new (window.AudioContext || window.webkitAudioContext)());
  function sound(kind) {
    if (!soundOn) return;
    try {
      const a = ctx(); const t0 = a.currentTime;
      const notes = { ok: [660, 880], ko: [300, 220], coin: [880, 1320], win: [523, 659, 784, 1046], tick: [1200], chime: [784, 988, 1175], dice: [400, 500, 450] }[kind] || [600];
      notes.forEach((f, i) => {
        const o = a.createOscillator(), g = a.createGain();
        o.type = kind === 'ko' ? 'triangle' : 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0 + i * .09); g.gain.exponentialRampToValueAtTime(.18, t0 + i * .09 + .02);
        g.gain.exponentialRampToValueAtTime(.0001, t0 + i * .09 + (kind === 'chime' ? .9 : .22));
        o.connect(g).connect(a.destination); o.start(t0 + i * .09); o.stop(t0 + i * .09 + 1);
      });
    } catch (e) { /* sin audio */ }
  }
  function leaves(x, y, n = 14, ch = '🍃') {
    if (reduced()) return;
    const fx = $('#fx');
    for (let i = 0; i < n; i++) {
      const l = document.createElement('span'); l.className = 'leaf'; l.textContent = i % 5 === 0 ? '✨' : ch;
      l.style.left = x + 'px'; l.style.top = y + 'px';
      l.style.setProperty('--dx', (Math.random() * 260 - 130) + 'px'); l.style.setProperty('--dy', (Math.random() * -220 - 40) + 'px');
      l.style.setProperty('--rot', (Math.random() * 540 - 270) + 'deg'); l.style.animationDelay = (i * 25) + 'ms';
      fx.append(l); setTimeout(() => l.remove(), 2000);
    }
  }
  function bumpWallet(to) {
    const p = $('#hud-wallet'); const b = $('b', p); const from = +b.textContent || 0;
    p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump');
    if (reduced() || from === to) { b.textContent = to; return; }
    const t0 = performance.now();
    const step = (t) => { const k = Math.min(1, (t - t0) / 700); b.textContent = Math.round(from + (to - from) * k); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  /* ── Estado ── */
  let S = null; let C = null; let topicSel = LS.get('estudio.topic', '');
  async function refresh() {
    S = await api('/state');
    $('b', $('#hud-streak')).textContent = S.streak;
    $('b', $('#hud-wallet')).textContent = S.wallet;
    renderAll();
    return S;
  }
  async function loadContent() { C = await api('/content'); return C; }
  const topicsAll = () => [...new Set([...(S ? S.topics.map((t) => t.topic) : []), ...(C ? C.topics : [])])].sort((a, b) => a.localeCompare(b, 'es'));

  /* ── Navegación ── */
  const TABS = ['hoy', 'juegos', 'clases', 'jardin', 'cabana', 'estudio', 'logros'];
  function go(tab, focus = true) {
    if (!TABS.includes(tab)) tab = 'hoy';
    TABS.forEach((t) => { $('#tab-' + t).hidden = t !== tab; });
    $$('.tabs button').forEach((b) => (b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
    if (location.hash.slice(1) !== tab) history.replaceState(null, '', '#' + tab);
    if (focus) { const h = $('#tab-' + tab + ' h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } scrollTo({ top: 0 }); }
    if (tab === 'jardin') renderGarden();
    if (tab === 'cabana') renderCabin();
    if (tab === 'clases') renderClases();
  }
  $$('.tabs button').forEach((b) => b.addEventListener('click', () => go(b.dataset.tab)));
  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]'); if (!g) return;
    const v = g.dataset.go;
    if (v === 'quick') return window.Juegos && window.Juegos.start(['rayo', 'completa', 'memoria'][Math.floor(Math.random() * 3)], topicSel);
    if (v === 'pomodoro') { go('estudio'); return $('#pomo-start').focus(); }
    go(v);
  });
  addEventListener('hashchange', () => go(location.hash.slice(1), false));

  /* ── Render ── */
  function renderAll() { renderHoy(); renderGames(); renderStudyLists(); renderLogros(); if (!$('#tab-jardin').hidden) renderGarden(); if (!$('#tab-cabana').hidden) renderCabin(); }

  function renderHoy() {
    const h = new Date().getHours();
    const [g, ico] = h < 6 ? ['Buenas noches', '🌙'] : h < 13 ? ['Buenos días', '🌤️'] : h < 20 ? ['Buenas tardes', '🌻'] : ['Buenas noches', '🌙'];
    $('#greet').textContent = g; $('#greet-ico').textContent = ico;
    const grown = S.topics.filter((t) => t.stage >= 1).length;
    $('#greet-sub').textContent = S.streak ? `Llevas ${S.streak} ${S.streak === 1 ? 'día' : 'días'} seguidos. Tu jardín tiene ${grown} ${grown === 1 ? 'planta brotada' : 'plantas brotadas'}.` : 'Un poco cada día hace crecer el jardín. ¿Empezamos?';
    const k = S.today.done / S.today.goal; const r = $('#goal-ring'); const L = 2 * Math.PI * 50;
    r.style.strokeDasharray = L; r.style.strokeDashoffset = L * (1 - k);
    $('#goal-num').textContent = `${S.today.done}/${S.today.goal}`;
    const sl = $('#sug-list');
    const sug = S.suggestions.length ? S.suggestions : [{ topic: '', kind: 'ok', text: 'Todo en orden. Prueba un juego nuevo o haz crecer un tema que aún es semilla 🌱.' }];
    sl.innerHTML = sug.slice(0, 4).map((s) => `<li><span class="t">${esc(s.text)}</span>${s.topic ? `<button type="button" class="btn small" data-play-topic="${esc(s.topic)}">Repasar</button>` : s.kind === 'tarjetas' ? '<a class="btn small" href="/">Ir a Lumi</a>' : ''}</li>`).join('');
    $('#sug-list-2').innerHTML = sl.innerHTML;
    const max = Math.max(5, ...S.week.map((d) => d.hojas));
    const dn = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
    $('#week').innerHTML = S.week.map((d, i) => `<div class="d ${i === 6 ? 'today' : ''}" title="${d.hojas} hojas"><div class="bar" style="height:${Math.max(4, 80 * d.hojas / max)}%"></div>${dn[new Date(d.day + 'T12:00').getDay()]}</div>`).join('');
    const tot = S.week.reduce((a, d) => a + d.hojas, 0);
    $('#week').setAttribute('aria-label', 'Hojas por día: ' + S.week.map((d) => `${d.day.slice(5)} ${d.hojas}`).join(', '));
    $('#week-txt').textContent = `${tot} hojas esta semana · ${S.today.pomodoros} pomodoros hoy (${S.today.minutes} min).`;
    $('#rem-mini').innerHTML = S.reminders.slice(0, 3).map((r) => `<li><span class="t"><b>${esc(r.topic)}</b> · ${fmtDue(r.due)}</span></li>`).join('') || '<li class="muted">Sin recordatorios.</li>';
    const peek = S.topics.slice().sort((a, b) => b.xp - a.xp).slice(0, 7);
    $('#peek').innerHTML = D.garden(peek, { width: 900, compact: true });
    $('#btn-water-hoy').disabled = S.watered_today;
    $('#btn-water').disabled = S.watered_today;
    renderBanner();
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-play-topic]'); if (!b) return;
    const t = b.dataset.playTopic; setTopic(t);
    window.Juegos.start(['completa', 'memoria', 'rayo'][Math.floor(Math.random() * 3)], t);
  });
  const fmtDue = (iso) => { const d = new Date(iso); const today = new Date(); const tm = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    return d.toDateString() === today.toDateString() ? `hoy ${tm}` : d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }) + ' ' + tm; };

  /* Juegos (tarjetas de la portada; la lógica está en juegos.js) */
  const GAME_ART = { memoria: ['🃏', '#f6d7c9', 'Une cada concepto con su definición: las tarjetas vuelan y se funden.'],
    oca: ['🪿', '#f8e4b0', 'Tira el dado contra Lumi en una oca temática con preguntas.'],
    sopa: ['🔤', '#d7ead0', 'Encuentra los conceptos escondidos a partir de su definición.'],
    rayo: ['⚡', '#d6e6f5', '60 segundos: ¿la definición es verdadera o falsa? Encadena combos.'],
    completa: ['✍️', '#e6dcf2', 'Frases reales de tus clases con un hueco. ¿Qué palabra falta?'] };
  function setTopic(t) { topicSel = t; LS.set('estudio.topic', t); renderChips(); }
  function renderChips() {
    const ts = topicsAll();
    $('#topic-chips').innerHTML = [['', 'Todos los temas'], ...ts.map((t) => [t, t])]
      .map(([v, l]) => `<button type="button" data-topic="${esc(v)}" aria-pressed="${v === topicSel}">${esc(l)}</button>`).join('');
  }
  $('#topic-chips').addEventListener('click', (e) => { const b = e.target.closest('[data-topic]'); if (b) setTopic(b.dataset.topic); });
  function renderGames() {
    renderChips();
    $('#games').innerHTML = S.games.map((g) => { const [art, col, txt] = GAME_ART[g.id];
      return `<button type="button" class="game" data-game="${g.id}" style="--g:${col}"><span class="art" aria-hidden="true">${art}</span><h3>${esc(g.name)}</h3><p>${txt}</p>
      <span class="meta"><span>${g.plays ? `${g.plays} ${g.plays === 1 ? 'partida' : 'partidas'}` : 'Sin estrenar'}</span>${g.best ? `<span>Récord: ${g.best} aciertos</span>` : ''}</span></button>`; }).join('');
  }
  $('#games').addEventListener('click', (e) => { const b = e.target.closest('[data-game]'); if (b) window.Juegos.start(b.dataset.game, topicSel); });

  /* Jardín */
  function renderGarden() {
    const box = $('#garden'); const w = box.clientWidth || 900;
    const ts = S.topics.slice().sort((a, b) => b.xp - a.xp || a.topic.localeCompare(b.topic, 'es'));
    box.innerHTML = D.garden(ts, { width: Math.max(320, Math.min(1100, w)) });
    $('#stages').innerHTML = S.stages.map((s, i) => `<li><b>${esc(s.name)}</b> · ${s.at} de experiencia${i === 0 ? '' : ''}</li>`).join('');
  }
  function plantInfo(topic) {
    const t = S.topics.find((x) => x.topic === topic); if (!t) return;
    const acc = t.accuracy == null ? 'aún sin partidas' : `aciertas el ${Math.round(t.accuracy * 100)} % (${t.correct}/${t.total})`;
    const last = t.last ? `último repaso: ${new Date(t.last).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}` : 'sin repasos todavía';
    $('#plant-info').innerHTML = `<div class="row" style="align-items:flex-start;gap:1rem"><svg viewBox="0 0 100 140" width="90" aria-hidden="true">${D.plant(t.species, t.stage, { still: true })}</svg>
      <div style="flex:1"><h2 style="margin:0">${esc(t.topic)}</h2><p class="muted small" style="margin:.1rem 0">Un ${D.SPECIES_NAME[t.species]} · <b>${esc(t.name)}</b> · ${t.xp} de experiencia</p>
      <div class="pbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(t.progress * 100)}" aria-label="Progreso hasta la siguiente etapa"><i style="width:${t.progress * 100}%"></i></div>
      <p class="small" style="margin:.2rem 0">${t.next_at ? `Le faltan ${t.next_at - t.xp} para la siguiente etapa.` : '¡Etapa máxima! Es legendaria ✨'} ${esc(acc)}; ${esc(last)}.</p>
      <div class="row"><button type="button" class="btn small primary" data-play-topic="${esc(t.topic)}">Jugar este tema</button><button type="button" class="btn small" data-pomo-topic="${esc(t.topic)}">🍅 Pomodoro</button></div></div></div>`;
  }
  $('#garden').addEventListener('click', (e) => { const p = e.target.closest('.plant'); if (p) plantInfo(p.dataset.topic); });
  $('#garden').addEventListener('keydown', (e) => { const p = e.target.closest('.plant'); if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); plantInfo(p.dataset.topic); } });
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-pomo-topic]'); if (!b) return; go('estudio'); $('#pomo-topic').value = b.dataset.pomoTopic; });
  async function water(ev) {
    try {
      const r = await api('/water', {});
      if (r.already) return toast('💧', 'Ya regaste hoy', 'Vuelve mañana: las plantas lo agradecen.');
      rain(); sound('chime');
      const b = (ev && ev.currentTarget) ? ev.currentTarget.getBoundingClientRect() : { left: innerWidth / 2, top: 200, width: 0 };
      leaves(b.left + b.width / 2, b.top, 10, '💧');
      toast('💧', '¡Jardín regado!', '+3 hojas. Las plantas brillan un poco más.'); announce('Jardín regado. Más 3 hojas.');
      await refresh(); bumpWallet(S.wallet);
    } catch (e) { toast('⚠️', 'No se pudo regar', e.message); }
  }
  function rain() {
    if (reduced()) return;
    const box = $('#rain'); box.innerHTML = '';
    for (let i = 0; i < 70; i++) { const d = document.createElement('i'); d.style.left = Math.random() * 100 + '%'; d.style.animationDelay = Math.random() * 1.2 + 's'; d.style.animationDuration = (0.7 + Math.random() * .6) + 's'; box.append(d); }
    setTimeout(() => { box.innerHTML = ''; }, 2600);
  }
  $('#btn-water').addEventListener('click', water);
  $('#btn-water-hoy').addEventListener('click', (e) => { go('jardin'); water(e); });

  /* Cabaña */
  function renderCabin() {
    const eq = S.shop.filter((i) => i.equipped).map((i) => i.id);
    $('#cabin').innerHTML = D.cabin(eq);
    const slots = {};
    S.shop.forEach((i) => { const k = D.SLOT_NAME[i.slot]; (slots[k] = slots[k] || []).push(i); });
    $('#shop').innerHTML = Object.entries(slots).map(([name, items]) => `<section><h3>${esc(name)}</h3><div class="items">${items.map((i) => {
      const can = i.owned || S.wallet >= i.price;
      return `<button type="button" class="item ${i.owned ? '' : 'locked'}" data-item="${i.id}" ${i.owned ? `aria-pressed="${i.equipped}"` : ''}
        aria-label="${esc(i.name)}. ${i.owned ? (i.equipped ? 'Puesto. Pulsa para quitarlo' : 'Tuyo. Pulsa para ponerlo') : `Cuesta ${i.price} hojas${can ? '' : ', te faltan ' + (i.price - S.wallet)}`}">
        <span class="e" aria-hidden="true">${D.ITEM_EMOJI[i.id] || '🎁'}</span><span>${esc(i.name)}</span>
        <span class="p">${i.owned ? (i.equipped ? '✓ Puesto' : 'Tuyo') : `🍃 ${i.price}`}</span></button>`; }).join('')}</div></section>`).join('');
  }
  $('#shop').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-item]'); if (!b) return;
    const it = S.shop.find((i) => i.id === b.dataset.item);
    try {
      if (!it.owned) {
        if (S.wallet < it.price) { sound('ko'); return toast('🍃', `Te faltan ${it.price - S.wallet} hojas`, 'Juega una partida o completa un pomodoro.'); }
        const r = await api('/shop/buy', { item: it.id });
        sound('coin'); const bb = b.getBoundingClientRect(); leaves(bb.left + bb.width / 2, bb.top, 10, '✨');
        toast(D.ITEM_EMOJI[it.id] || '🎁', `¡${it.name} en tu cabaña!`, `Te quedan ${r.wallet} hojas.`); announce(`${it.name} comprado y colocado.`);
        celebrate(r.achievements);
      } else {
        if ((it.slot === 'wall' || it.slot === 'roof') && it.equipped) return toast('🏡', 'La cabaña necesita pared y tejado', 'Elige otro para cambiarlo.');
        await api('/shop/equip', { item: it.id, on: !it.equipped });
        announce(`${it.name} ${it.equipped ? 'quitado' : 'colocado'}.`);
      }
      await refresh(); bumpWallet(S.wallet);
      const nb = $(`[data-item="${it.id}"]`); if (nb) { nb.classList.add('new'); nb.focus(); }
    } catch (err) { toast('⚠️', 'No se pudo', err.message); }
  });

  /* Logros */
  function renderLogros() {
    $('#badges').innerHTML = S.achievements.map((a) => `<div class="badge ${a.got ? '' : 'off'}"><span class="i" aria-hidden="true">${a.icon}</span><b>${esc(a.name)}</b><span>${esc(a.desc)}</span><span class="sr">${a.got ? 'conseguido' : 'pendiente'}</span></div>`).join('');
    $('#ledger').innerHTML = S.history.map((h) => `<li><span class="t">${esc(h.detail || h.kind)}</span><span class="${h.amount > 0 ? 'plus' : 'minus'}">${h.amount > 0 ? '+' : ''}${h.amount} 🍃</span></li>`).join('') || '<li class="muted">Aún no hay movimientos.</li>';
    $('#records').innerHTML = S.games.map((g) => `<li><span class="t">${GAME_ART[g.id][0]} ${esc(g.name)}</span><b>${g.best || '—'}</b></li>`).join('');
  }
  $('#btn-wipe').addEventListener('click', async () => {
    if (!confirm('¿Borrar todo tu progreso (hojas, jardín, cabaña, recordatorios y logros)? No se puede deshacer. Tu mazo personal se conserva.')) return;
    await api('/progress', undefined, 'DELETE'); await refresh(); toast('🧹', 'Progreso borrado', 'Empiezas de nuevo con una semilla.');
  });
  function celebrate(list) {
    (list || []).forEach((a, i) => setTimeout(() => { toast(a.icon, `¡Logro: ${a.name}!`, a.desc, 6000); sound('win'); announce(`Logro conseguido: ${a.name}`); leaves(innerWidth - 120, innerHeight - 80, 16, '⭐'); }, 500 + i * 900));
  }

  /* ── Pomodoro ── */
  const P = { min: 25, kind: 'foco', left: 25 * 60, running: false, timer: null, end: 0, done: 0 };
  const ringL = 2 * Math.PI * 96;
  function drawPomo() {
    const m = Math.floor(P.left / 60), s = P.left % 60;
    const txt = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    $('#pomo-time').textContent = txt;
    $('#pomo-label').textContent = P.kind === 'foco' ? 'Enfoque' : 'Pausa';
    const r = $('#pomo-ring'); r.style.strokeDasharray = ringL; r.style.strokeDashoffset = ringL * (1 - P.left / (P.min * 60));
    r.style.stroke = P.kind === 'foco' ? 'var(--terra)' : 'var(--water)';
    $('.timer').classList.toggle('running', P.running);
    $('#pomo-start').textContent = P.running ? '⏸ Pausar' : (P.left < P.min * 60 ? '▶ Seguir' : '▶ Empezar');
    document.title = P.running ? `${txt} ${P.kind === 'foco' ? '🍅' : '☕'} Zona de estudio` : 'Zona de estudio — Aula Inclusiva';
    if (P.running && P.left % 300 === 0 && P.left > 0) announce(`Quedan ${m} minutos`);
  }
  function setMode(btn) {
    $$('#pomo-modes button').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    P.min = +btn.dataset.min; P.kind = btn.dataset.kind; stopPomo(); P.left = P.min * 60; drawPomo();
  }
  $('#pomo-modes').addEventListener('click', (e) => { const b = e.target.closest('[data-min]'); if (b) setMode(b); });
  function stopPomo() { P.running = false; clearInterval(P.timer); }
  function tick() {
    P.left = Math.max(0, Math.round((P.end - Date.now()) / 1000));
    drawPomo();
    if (P.left <= 0) finishPomo();
  }
  async function finishPomo() {
    stopPomo(); sound('chime');
    const wasFocus = P.kind === 'foco';
    notify(wasFocus ? '🍅 ¡Pomodoro completado!' : '☕ Fin de la pausa', wasFocus ? 'Tómate un respiro de 5 minutos.' : '¿Otro bloque de enfoque?');
    if (wasFocus) {
      try {
        const r = await api('/pomodoro', { topic: $('#pomo-topic').value, minutes: P.min });
        P.done++; leaves(innerWidth / 2, innerHeight / 2, 18, '🍅');
        toast('🍅', `¡Bloque completado! +${r.hojas} hojas`, $('#pomo-topic').value ? `Tu planta de ${$('#pomo-topic').value} ha crecido.` : 'Buen trabajo.');
        celebrate(r.achievements); await refresh(); bumpWallet(S.wallet);
      } catch (e) { toast('⚠️', 'No se guardó el pomodoro', e.message); }
      setMode($$('#pomo-modes button')[P.done % 4 === 0 ? 2 : 1]);
    } else setMode($$('#pomo-modes button')[0]);
    announce(wasFocus ? 'Pomodoro completado. Empieza la pausa.' : 'Pausa terminada.', true);
  }
  $('#pomo-start').addEventListener('click', () => {
    if (P.running) { stopPomo(); drawPomo(); return announce('Pausado'); }
    P.running = true; P.end = Date.now() + P.left * 1000; P.timer = setInterval(tick, 500); drawPomo(); sound('tick');
    announce(`${P.kind === 'foco' ? 'Enfoque' : 'Pausa'} de ${Math.ceil(P.left / 60)} minutos en marcha`);
  });
  $('#pomo-reset').addEventListener('click', () => { stopPomo(); P.left = P.min * 60; drawPomo(); });
  // lluvia suave: ruido marrón generado (sin archivos de audio)
  let noise = null;
  $('#pomo-noise').addEventListener('click', (e) => {
    const b = e.currentTarget;
    if (noise) { noise.stop(); noise = null; b.setAttribute('aria-pressed', 'false'); return; }
    try {
      const a = ctx(); const len = a.sampleRate * 4; const buf = a.createBuffer(1, len, a.sampleRate); const d = buf.getChannelData(0);
      let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
      const src = a.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      const g = a.createGain(); g.gain.value = .35;
      src.connect(f).connect(g).connect(a.destination); src.start(); noise = src; b.setAttribute('aria-pressed', 'true');
    } catch (err) { toast('🔇', 'El navegador no permite audio aquí'); }
  });
  function renderStudyLists() {
    const ts = topicsAll();
    const cur = $('#pomo-topic').value;
    $('#pomo-topic').innerHTML = '<option value="">Sin tema concreto</option>' + ts.map((t) => `<option ${t === cur ? 'selected' : ''}>${esc(t)}</option>`).join('');
    $('#topics-dl').innerHTML = ts.map((t) => `<option value="${esc(t)}">`).join('');
    $('#pomo-count').textContent = `Hoy: ${S.today.pomodoros} ${S.today.pomodoros === 1 ? 'pomodoro' : 'pomodoros'} · ${S.today.minutes} minutos de enfoque. Cada bloque de 25 min da 8 hojas.`;
    $('#rem-list').innerHTML = S.reminders.map((r) => { const late = new Date(r.due) <= new Date();
      return `<li><span class="t">${late ? '⏰ ' : '📌 '}<b>${esc(r.topic)}</b> · ${fmtDue(r.due)}${r.note ? `<br><span class="small muted">${esc(r.note)}</span>` : ''}</span>
      <button type="button" class="btn small" data-rem-done="${r.id}">Hecho</button></li>`; }).join('') || '<li class="muted">No tienes recordatorios.</li>';
    api('/deck').then((d) => {
      $('#deck-list').innerHTML = d.items.map((i) => `<li><span class="t"><b>${esc(i.term)}</b> <span class="small muted">(${esc(i.topic)})</span><br><span class="small">${esc(i.definition)}</span></span>
        <button type="button" class="btn small" data-deck-del="${i.id}" aria-label="Borrar ${esc(i.term)}">🗑</button></li>`).join('') || '<li class="muted">Tu mazo está vacío.</li>';
    }).catch(() => {});
  }
  $('#rem-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await api('/reminders', { topic: $('#rem-topic').value, due: $('#rem-due').value, note: $('#rem-note').value });
      e.target.reset(); toast('📌', 'Recordatorio guardado'); await refresh(); } catch (err) { toast('⚠️', 'No se pudo guardar', err.message); }
  });
  document.addEventListener('click', async (e) => {
    const d = e.target.closest('[data-rem-done]'); if (d) { await api(`/reminders/${d.dataset.remDone}/done`, {}); sound('ok'); await refresh(); return; }
    const x = e.target.closest('[data-deck-del]'); if (x) { await api(`/deck/${x.dataset.deckDel}`, undefined, 'DELETE'); await loadContent(); renderStudyLists(); }
  });
  $('#deck-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await api('/deck', { topic: $('#deck-topic').value, term: $('#deck-term').value, definition: $('#deck-def').value });
      $('#deck-term').value = ''; $('#deck-def').value = ''; $('#deck-term').focus();
      toast('🌱', 'Concepto guardado', 'Ya aparece en los juegos.'); await loadContent(); await refresh(); } catch (err) { toast('⚠️', 'No se pudo guardar', err.message); }
  });
  // avisos del sistema (solo con la página abierta; nada sale del equipo)
  function notify(title, body) {
    try { if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body, icon: '/aula-icon.svg' }); } catch (e) { /* sin avisos */ }
    toast('🔔', title, body, 6000);
  }
  $('#btn-notif').addEventListener('click', async () => {
    if (!('Notification' in window)) return toast('🔕', 'Tu navegador no admite avisos');
    const p = await Notification.requestPermission();
    toast(p === 'granted' ? '🔔' : '🔕', p === 'granted' ? 'Avisos activados' : 'Avisos no permitidos', p === 'granted' ? 'Te avisaré mientras esta página esté abierta.' : '');
  });
  const notified = new Set(LS.get('estudio.notified', []));
  function checkReminders() {
    if (!S) return;
    S.reminders.forEach((r) => { if (new Date(r.due) <= new Date() && !notified.has(r.id)) { notified.add(r.id); LS.set('estudio.notified', [...notified]); notify(`⏰ Toca repasar: ${r.topic}`, r.note || 'Una partida rápida o un pomodoro.'); } });
  }
  setInterval(checkReminders, 30000);

  /* ── Ajustes ── */
  const root = document.documentElement;
  const th = LS.get('estudio.theme', ''); if (th) root.dataset.theme = th;
  $('#btn-theme').addEventListener('click', () => {
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark'; LS.set('estudio.theme', root.dataset.theme);
  });
  const sb = $('#btn-sound'); sb.setAttribute('aria-pressed', String(soundOn)); sb.textContent = soundOn ? '🔊' : '🔈';
  sb.addEventListener('click', () => { soundOn = !soundOn; LS.set('estudio.sound', soundOn); sb.setAttribute('aria-pressed', String(soundOn)); sb.textContent = soundOn ? '🔊' : '🔈'; sound('ok'); });
  addEventListener('resize', () => { if (!$('#tab-jardin').hidden) renderGarden(); });

  /* ── Mis clases: conceptos que salen solos de cada clase (spec 007) ── */
  let K = null;
  function renderBanner() {
    const b = $('#sample-banner'); if (!S) return;
    const n = C ? C.class_concepts : 0;
    if (!S.sample_active) { b.hidden = true; return; }
    b.hidden = false;
    b.innerHTML = `<span aria-hidden="true">📚</span><span>${n ? `Tus clases ya han dado <b>${n}</b> ${n === 1 ? 'concepto' : 'conceptos'}.` : 'Aún no hay conceptos de tus clases.'}
      Mientras tanto también juegas con el mazo de ejemplo de DSSII; se retira solo cuando tus clases den suficiente material.</span>
      <button type="button" class="btn small" data-go="clases">Ver mis clases</button>`;
  }
  const SRC = (r) => r.source === 'groq' ? '<span class="tag groq">✨ Groq</span>' : '<span class="tag">🔎 local</span>';
  async function renderClases() {
    try { K = await api('/concepts'); } catch (e) { return toast('⚠️', 'No se pudieron cargar los conceptos', e.message); }
    const ok = K.items.filter((r) => r.status === 'ok'), off = K.items.filter((r) => r.status !== 'ok');
    const nTopics = new Set(ok.map((r) => r.topic)).size;
    $('#c-sum').innerHTML = `<b>${ok.length}</b> ${ok.length === 1 ? 'concepto' : 'conceptos'} en <b>${nTopics}</b> ${nTopics === 1 ? 'tema' : 'temas'}<br><span class="muted small">de ${K.sessions.length} ${K.sessions.length === 1 ? 'clase guardada' : 'clases guardadas'}</span>`;
    $$('#c-sample button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === K.settings.sample_mode)));
    $('#c-sample-txt').textContent = { auto: `Automático: se usa hasta que tus clases den ${K.sample_min} conceptos. Ahora está ${K.sample_active ? 'activo' : 'retirado'}.`,
      on: 'Siempre: tus conceptos y los del mazo de ejemplo se mezclan.', off: 'Nunca: solo juegas con lo que sale de tus clases y de tu mazo.' }[K.settings.sample_mode];
    const g = $('#c-groq'); g.checked = K.settings.groq_mode === 'fin'; g.disabled = !K.groq_available;
    $('#c-groq-txt').textContent = K.groq_available ? 'Envía solo el texto de esa clase a Groq (plan gratuito). Sin conexión, se queda la extracción local.'
      : 'No hay clave de Groq configurada: se usa solo la extracción local, que es gratuita y no sale del equipo.';
    $('#c-sessions').innerHTML = K.sessions.map((s) => `<li><span class="t"><b>${esc(s.label)}</b> · ${s.entries} intervenciones · ${s.concepts} ${s.concepts === 1 ? 'concepto' : 'conceptos'}${s.groq_done ? ' · ✨ mejorada con Groq' : ''}</span>
      ${K.groq_available ? `<button type="button" class="btn small" data-groq="${esc(s.id)}">✨ ${s.groq_done ? 'Repetir con Groq' : 'Mejorar con Groq'}</button>` : ''}</li>`).join('') || '<li class="muted">Todavía no hay clases guardadas. Graba una en el aula y vuelve aquí.</li>';
    const by = {}; ok.forEach((r) => (by[r.topic] = by[r.topic] || []).push(r));
    const plantOf = (t) => (S && S.topics.find((x) => x.topic === t)) || { species: 'margarita', stage: 0, name: 'semilla' };
    $('#c-topics').innerHTML = Object.entries(by).map(([t, rs]) => { const p = plantOf(t);
      return `<article class="card c-topic"><svg viewBox="0 15 100 125" aria-hidden="true">${D.plant(p.species, p.stage, { still: true })}</svg><div>
        <div class="row-between"><h2 style="margin:0">${esc(t)}</h2><button type="button" class="btn small primary" data-play-topic="${esc(t)}">Jugar este tema</button></div>
        <p class="muted small" style="margin:.1rem 0 .5rem">${D.SPECIES_NAME[p.species]} · ${esc(p.name)}</p>
        <ul class="concepts">${rs.map(item).join('')}</ul></div></article>`; }).join('')
      || '<article class="card"><p>Aún no hay conceptos. Se crean cuando en clase se dice algo como «<i>un actor es quien interactúa con el sistema</i>», «<i>llamamos refactorización a…</i>» o se escribe «<i>Concepto: definición</i>» en la pizarra. Con Groq activado también se detectan explicaciones menos explícitas.</p></article>';
    $('#c-off-n').textContent = off.length;
    $('#c-off').innerHTML = off.map((r) => `<li><span class="t"><b>${esc(r.term)}</b> <span class="small muted">${esc(r.definition)}</span></span><button type="button" class="btn small" data-c-restore="${r.id}">↩ Recuperar</button></li>`).join('') || '<li class="muted">Nada descartado.</li>';
  }
  function item(r) {
    return `<li class="concept" data-cid="${r.id}"><div class="top"><b>${esc(r.term)}</b>${SRC(r)}<span class="tag">🎙️ ${esc(r.session_label)}</span>${r.edited ? '<span class="tag">✏️ editado</span>' : ''}
      <span class="acts"><button type="button" class="btn small" data-c-edit="${r.id}" aria-label="Editar ${esc(r.term)}">✏️</button>
      <button type="button" class="btn small" data-c-off="${r.id}" aria-label="Descartar ${esc(r.term)}">🗑</button></span></div>
      <span>${esc(r.definition)}</span>${r.quote ? `<q>${esc(r.quote)}</q>` : ''}</li>`;
  }
  async function patchConcept(id, body, msg) {
    try { await api(`/concepts/${id}`, body, 'PATCH'); if (msg) toast('📚', msg); await loadContent(); await refresh(); await renderClases(); }
    catch (e) { toast('⚠️', 'No se pudo guardar', e.message); }
  }
  $('#tab-clases').addEventListener('click', async (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.cOff) return patchConcept(t.dataset.cOff, { status: 'off' }, 'Concepto descartado: no volverá a aparecer.');
    if (t.dataset.cRestore) return patchConcept(t.dataset.cRestore, { status: 'ok' }, 'Concepto recuperado.');
    if (t.dataset.cEdit) {
      const r = K.items.find((x) => String(x.id) === t.dataset.cEdit); const li = t.closest('.concept');
      li.innerHTML = `<form class="form" data-c-form="${r.id}"><label class="field">Concepto <input name="term" required maxlength="70" value="${esc(r.term)}"></label>
        <label class="field">Definición <textarea name="definition" required maxlength="220" rows="2">${esc(r.definition)}</textarea></label>
        <label class="field">Tema (planta) <input name="topic" required maxlength="60" list="topics-dl" value="${esc(r.topic)}"></label>
        <div class="row"><button class="btn small primary" type="submit">Guardar</button><button class="btn small" type="button" data-c-cancel>Cancelar</button></div></form>`;
      return $('input', li).focus();
    }
    if (t.hasAttribute('data-c-cancel')) return renderClases();
    if (t.dataset.groq) {
      t.disabled = true; t.textContent = '✨ Pensando…';
      try { const r = await api('/concepts/groq', { session: t.dataset.groq });
        toast('✨', `Groq: ${r.added} nuevos, ${r.updated} mejorados`, r.note || r.label || ''); await loadContent(); await refresh(); }
      catch (err) { toast('⚠️', 'Groq no ha podido', err.message); }
      return renderClases();
    }
    if (t.id === 'c-rescan') {
      t.disabled = true;
      try { const r = await api('/concepts/rescan', {}); toast('🔄', 'Clases analizadas de nuevo', `${r.added} conceptos encontrados en ${r.sessions} clases. Lo editado y lo descartado se respeta.`); await loadContent(); await refresh(); }
      catch (err) { toast('⚠️', 'No se pudo analizar', err.message); }
      t.disabled = false; return renderClases();
    }
    if (t.closest('#c-sample')) {
      await api('/concepts/settings', { sample_mode: t.dataset.v }); await loadContent(); await refresh(); return renderClases();
    }
  });
  $('#tab-clases').addEventListener('submit', (e) => {
    const f = e.target.closest('[data-c-form]'); if (!f) return; e.preventDefault();
    patchConcept(f.dataset.cForm, { term: f.term.value, definition: f.definition.value, topic: f.topic.value }, 'Concepto actualizado.');
  });
  $('#c-groq').addEventListener('change', async (e) => {
    await api('/concepts/settings', { groq_mode: e.target.checked ? 'fin' : 'off' });
    toast('✨', e.target.checked ? 'Groq activado al terminar cada clase' : 'Solo extracción local', e.target.checked ? 'Al pulsar «Fin de clase» se mejorarán los conceptos de esa clase.' : 'Nada sale de tu equipo.');
  });
  async function autoConcepts() {
    try {
      const r = await api('/concepts/auto', {});
      const n = (r.local ? r.local.added : 0) + (r.groq && r.groq.added ? r.groq.added : 0);
      if (n) { toast('📚', `${n} ${n === 1 ? 'concepto nuevo' : 'conceptos nuevos'} de tus clases`, 'Ya están en los juegos y en tu jardín.'); await loadContent(); await refresh(); if (!$('#tab-clases').hidden) renderClases(); }
    } catch (e) { /* sin conceptos nuevos */ }
  }

  window.Estudio = { api, refresh, loadContent, toast, sound, announce, leaves, bumpWallet, celebrate, go, esc,
    get state() { return S; }, get content() { return C; }, get topic() { return topicSel; } };

  (async () => {
    try { await Promise.all([refresh(), loadContent()]); renderAll(); drawPomo(); go(location.hash.slice(1) || 'hoy', false); checkReminders(); autoConcepts(); }
    catch (e) { $('#main').insertAdjacentHTML('afterbegin', `<p class="card">No se pudo cargar la zona de estudio: ${esc(e.message)}</p>`); }
  })();
})();
