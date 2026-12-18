/* Zona de estudio — los 5 juegos. Cada uno termina en finish(): el servidor da hojas y experiencia por tema. */
(() => {
  'use strict';
  const E = window.Estudio, D = window.Dibujos, esc = D.esc;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const stage = $('#stage'), body = $('#stage-body'), info = $('#stage-info');
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const norm = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const NAMES = { memoria: 'Une las parejas', oca: 'La Oca del Saber', sopa: 'Sopa de letras', rayo: 'Rayo: verdadero o falso', completa: 'Completa la frase' };

  let cur = null; let lastFocus = null; let gen = 0;
  function open(id) {
    lastFocus = document.activeElement; gen++;
    stage.hidden = false; document.body.style.overflow = 'hidden';
    $('#stage-title').textContent = NAMES[id]; info.textContent = ''; body.innerHTML = '';
    cur = { id, t0: Date.now(), cleanup: [] , gen };
    setTimeout(() => $('#stage-exit').focus(), 50);
  }
  function close() {
    if (cur) cur.cleanup.forEach((f) => { try { f(); } catch (e) { /* nada */ } });
    cur = null; gen++; stage.hidden = true; document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  $('#stage-exit').addEventListener('click', close);
  stage.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented) close(); });
  const alive = (g) => cur && cur.gen === g;

  function pool(topic) {
    const C = E.content; let p = C.pairs.filter((x) => !topic || x.topic === topic);
    if (p.length < 4) p = C.pairs;
    const seen = new Set(); const mix = [...shuffle(p.filter((x) => x.source === 'clase' || x.source === 'mazo')), ...shuffle(p.filter((x) => x.source !== 'clase' && x.source !== 'mazo'))];  // primero lo tuyo
    return mix.filter((x) => { const k = norm(x.term); if (seen.has(k)) return false; seen.add(k); return true; });
  }

  async function finish(answers, extra = '') {
    const id = cur.id; const g = cur.gen; const secs = Math.round((Date.now() - cur.t0) / 1000);
    const ok = answers.filter((a) => a.ok).length;
    let r = { hojas: 0, grown: [], achievements: [], perfect: false };
    try { r = await E.api('/result', { game: id, answers: answers.slice(0, 60), seconds: Math.min(7200, secs) }); }
    catch (e) { E.toast('⚠️', 'No se guardó la partida', e.message); }
    if (!alive(g)) return;
    E.sound(ok >= answers.length * .6 ? 'win' : 'coin');
    const msg = !answers.length ? 'Partida jugada.' : ok === answers.length ? '¡Perfecta! 🌟' : ok >= answers.length * .7 ? '¡Muy bien!' : ok >= answers.length * .4 ? 'Vas por buen camino.' : 'Cada intento hace crecer tu planta. ¡Otra!';
    body.innerHTML = `<div class="result" role="status">
      <h2 style="font-size:1.6rem;margin:0">${msg}</h2>
      <p class="muted">${extra ? esc(extra) + ' · ' : ''}${ok} de ${answers.length} aciertos · ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')} min</p>
      <div class="big" id="res-hojas">+0 🍃</div>
      ${r.perfect ? '<p><b>⭐ Bonus por partida perfecta</b></p>' : ''}
      ${r.grown.length ? `<div class="grown">${r.grown.map((p) => `<figure><svg viewBox="0 15 100 125" aria-hidden="true">${D.plant(p.species, p.stage)}</svg>
        <figcaption>Tu ${esc(D.SPECIES_NAME[p.species])} de <b>${esc(p.topic)}</b> ahora es <b>${esc(p.name)}</b></figcaption></figure>`).join('')}</div>` : ''}
      <div class="row" style="justify-content:center;margin-top:1rem">
        <button type="button" class="btn primary" id="res-again">↻ Otra vez</button>
        <button type="button" class="btn" id="res-garden">🌻 Ver jardín</button>
        <button type="button" class="btn" id="res-close">Salir</button></div></div>`;
    const h = $('#res-hojas'); const t0 = performance.now();
    const step = (t) => { const k = Math.min(1, (t - t0) / 900); h.textContent = `+${Math.round(r.hojas * k)} 🍃`; if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
    const bb = h.getBoundingClientRect(); E.leaves(bb.left + bb.width / 2, bb.top + 20, Math.min(24, 6 + r.hojas / 2));
    E.announce(`${msg} ${ok} de ${answers.length} aciertos. Ganas ${r.hojas} hojas.${r.grown.map((p) => ` Tu planta de ${p.topic} ahora es ${p.name}.`).join('')}`, true);
    $('#res-again').addEventListener('click', () => start(id, cur && cur.topic));
    $('#res-garden').addEventListener('click', () => { close(); E.go('jardin'); });
    $('#res-close').addEventListener('click', close);
    $('#res-again').focus();
    E.celebrate(r.achievements);
    await E.refresh(); E.bumpWallet(E.state.wallet);
  }

  /* ════ 1. Une las parejas ════ */
  async function memoria(topic) {
    const g = cur.gen; const items = pool(topic).filter((p) => p.definition.length <= 170).slice(0, 5);
    const errors = new Map(items.map((p) => [p.term, 0]));
    let left = items.length, sel = null, fails = 0;
    body.innerHTML = `<p class="muted">Elige un concepto y después su definición (o al revés). Al acertar, se unen 🌱.</p>
      <div class="match"><div class="col" id="m-terms" aria-label="Conceptos"></div><div class="col" id="m-defs" aria-label="Definiciones"></div></div>`;
    const mk = (p, kind, i) => `<button type="button" class="tcard ${kind}" data-k="${kind}" data-term="${esc(p.term)}" aria-pressed="false" style="animation-delay:${i * 60}ms">${esc(kind === 'term' ? p.term : p.definition)}</button>`;
    $('#m-terms').innerHTML = shuffle(items).map((p, i) => mk(p, 'term', i)).join('');
    $('#m-defs').innerHTML = shuffle(items).map((p, i) => mk(p, 'def', i + 2)).join('');
    const upd = () => { info.textContent = `🌱 ${items.length - left}/${items.length} · ✗ ${fails}`; };
    upd();
    body.addEventListener('click', async (e) => {
      const b = e.target.closest('.tcard'); if (!b || b.classList.contains('fused') || !alive(g)) return;
      if (!sel) { sel = b; b.setAttribute('aria-pressed', 'true'); E.sound('tick'); return; }
      if (sel === b) { b.setAttribute('aria-pressed', 'false'); sel = null; return; }
      if (sel.dataset.k === b.dataset.k) { sel.setAttribute('aria-pressed', 'false'); sel = b; b.setAttribute('aria-pressed', 'true'); return; }
      const term = sel.dataset.k === 'term' ? sel : b, def = sel.dataset.k === 'def' ? sel : b;
      sel.setAttribute('aria-pressed', 'false'); sel = null;
      if (term.dataset.term === def.dataset.term) {
        E.sound('ok'); left--; upd();
        await fly(def, term);
        def.remove();
        term.classList.add('fused'); term.setAttribute('aria-pressed', 'false');
        const p = items.find((x) => x.term === term.dataset.term);
        term.insertAdjacentHTML('beforeend', `<span class="defline">${esc(p.definition)}</span>`);
        E.announce(`Correcto: ${p.term}. Quedan ${left}.`);
        if (!left && alive(g)) { await sleep(600); finish(items.map((p) => ({ topic: p.topic, ok: errors.get(p.term) === 0 }))); }
        else { const nxt = $('.tcard.term:not(.fused)', body); if (nxt) nxt.focus(); }
      } else {
        E.sound('ko'); fails++; upd(); errors.set(term.dataset.term, errors.get(term.dataset.term) + 1);
        [term, def].forEach((x) => { x.classList.remove('wrong'); void x.offsetWidth; x.classList.add('wrong'); setTimeout(() => x.classList.remove('wrong'), 600); });
        E.announce('No es esa. Prueba otra.');
      }
    });
  }
  function fly(from, to) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    const c = from.cloneNode(true); c.classList.add('flyer'); c.style.cssText += `;left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px;margin:0;animation:none`;
    document.body.append(c); from.style.visibility = 'hidden';
    requestAnimationFrame(() => { c.style.transform = `translate(${b.left - a.left}px,${b.top - a.top}px) scale(${b.width / a.width},${b.height / a.height})`; c.style.opacity = '.15'; });
    to.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 500, delay: 450 });
    return new Promise((r) => setTimeout(() => { c.remove(); r(); }, 560));
  }

  /* ════ 2. La Oca del Saber ════ */
  const SQ = { 0: ['start', '🚩', 'Salida'], 4: ['oca', '🪿', 'Oca'], 8: ['oca', '🪿', 'Oca'], 13: ['oca', '🪿', 'Oca'], 17: ['oca', '🪿', 'Oca'], 21: ['oca', '🪿', 'Oca'],
    6: ['puente', '🌉', 'Puente'], 10: ['posada', '🏡', 'Posada'], 15: ['pozo', '🕳️', 'Pozo'], 19: ['laberinto', '🌀', 'Laberinto'], 23: ['meta', '🏁', 'Meta'] };
  const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  const ROT = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
  async function oca(topic) {
    const g = cur.gen; const P = pool(topic); let qi = 0;
    const answers = []; const players = [{ name: 'Tú', tok: '🧑‍🎓', pos: 0, skip: 0 }, { name: 'Lumi', tok: '🤖', pos: 0, skip: 0 }];
    let turn = 0, spin = [0, 0], busy = false;
    const order = []; for (let r = 0; r < 4; r++) { const row = Array.from({ length: 6 }, (_, c) => r * 6 + c); order.push(...(r % 2 ? row.reverse() : row)); }
    body.innerHTML = `<div class="oca"><div><div class="board" id="board" role="list" aria-label="Tablero de 24 casillas"></div></div>
      <div class="side"><div class="card" style="text-align:center"><div class="dice" aria-hidden="true"><div class="cube" id="cube">${[1, 2, 3, 4, 5, 6].map((n) => `<div class="face f${n}">${PIPS[n].map((p) => `<i style="grid-area:${Math.ceil(p / 3)}/${((p - 1) % 3) + 1}"></i>`).join('')}</div>`).join('')}</div></div>
      <button type="button" class="btn primary" id="roll" style="margin-top:.6rem">🎲 Tirar dado</button><p class="small muted" id="turn" aria-live="polite"></p></div>
      <div id="qslot"></div><div class="card"><h2>Diario de la partida</h2><div class="log" id="log" aria-live="polite"></div></div></div></div>`;
    const board = $('#board');
    board.innerHTML = order.map((n) => { const [k, ico, name] = SQ[n] || ['q', '❓', 'Pregunta'];
      return `<div class="sq ${k === 'q' ? 'q' : k === 'oca' ? 'oca-s' : k === 'meta' ? 'goal-s' : ['pozo', 'laberinto', 'posada'].includes(k) ? 'bad' : ''}" role="listitem" data-n="${n}" aria-label="Casilla ${n + 1}: ${name}"><span class="n">${n + 1}</span><span aria-hidden="true">${ico}</span><span class="tokens"></span></div>`; }).join('');
    const draw = () => { $$('.tokens', board).forEach((t) => { t.innerHTML = ''; });
      players.forEach((p) => { const t = $(`.sq[data-n="${p.pos}"] .tokens`, board); t.insertAdjacentHTML('beforeend', `<span class="tok" title="${p.name}">${p.tok}</span>`); });
      info.textContent = `🧑‍🎓 ${players[0].pos + 1} · 🤖 ${players[1].pos + 1} · ✓ ${answers.filter((a) => a.ok).length}`; };
    const log = (t) => { $('#log').insertAdjacentHTML('afterbegin', `<p>${t}</p>`); };
    const say = (t) => { $('#turn').textContent = t; };
    async function roll() {
      E.sound('dice'); const n = 1 + Math.floor(Math.random() * 6);
      spin = [spin[0] + 720, spin[1] + 720];
      $('#cube').style.transform = `rotateX(${spin[0] + ROT[n][0]}deg) rotateY(${spin[1] + ROT[n][1]}deg)`;
      await sleep(matchMedia('(prefers-reduced-motion: reduce)').matches ? 50 : 1050); return n;
    }
    async function move(p, steps) {
      let dir = 1;
      for (let i = 0; i < Math.abs(steps); i++) {
        if (steps > 0 && p.pos === 23) dir = -1;                  // rebote en la meta
        p.pos = Math.max(0, p.pos + (steps > 0 ? dir : -1)); draw(); await sleep(170);
        if (!alive(g)) return;
      }
    }
    function question() {
      return new Promise((resolve) => {
        const it = P[qi++ % P.length]; const rev = Math.random() < .4;
        const wrong = shuffle(P.filter((x) => x.term !== it.term)).slice(0, 2);
        const opts = shuffle([it, ...wrong]);
        $('#qslot').innerHTML = `<div class="qbox" role="group" aria-labelledby="qq"><p class="small muted" style="margin:0">❓ ${esc(it.topic)}${it.origin ? ` · 🎙️ clase del ${esc(it.origin)}` : ""}</p>
          <p id="qq" style="font-weight:800;margin:.2rem 0">${rev ? `¿Qué concepto se define así? «${esc(it.definition)}»` : `¿Qué es «${esc(it.term)}»?`}</p>
          <div class="opts">${opts.map((o, i) => `<button type="button" class="opt" data-ok="${o.term === it.term}">${i + 1}. ${esc(rev ? o.term : o.definition)}</button>`).join('')}</div></div>`;
        const first = $('.opt', $('#qslot')); first.focus();
        const onKey = (e) => { if (/^[1-3]$/.test(e.key)) { const b = $$('.opt', $('#qslot'))[+e.key - 1]; if (b) b.click(); } };
        document.addEventListener('keydown', onKey);
        $('#qslot').onclick = (e) => {
          const b = e.target.closest('.opt'); if (!b) return;
          document.removeEventListener('keydown', onKey); $('#qslot').onclick = null;
          const ok = b.dataset.ok === 'true';
          $$('.opt', $('#qslot')).forEach((x) => { x.disabled = true; if (x.dataset.ok === 'true') x.classList.add('ok'); });
          if (!ok) b.classList.add('ko');
          E.sound(ok ? 'ok' : 'ko'); answers.push({ topic: it.topic, ok });
          E.announce(ok ? 'Correcto. Avanzas una casilla.' : `No. Era ${it.term}. Retrocedes dos.`);
          setTimeout(() => { $('#qslot').innerHTML = ''; resolve(ok); }, ok ? 900 : 1900);
        };
      });
    }
    async function land(p, isYou) {
      const k = (SQ[p.pos] || ['q'])[0];
      if (k === 'oca') {
        const next = [4, 8, 13, 17, 21].find((x) => x > p.pos);
        log(`🪿 ${p.name}: «De oca a oca y tiro porque me toca».`);
        if (next) { await move(p, next - p.pos); }
        return 'again';
      }
      if (k === 'puente') { log(`🌉 ${p.name} cruza el puente hasta la 12 y vuelve a tirar.`); await move(p, 11 - p.pos); return 'again'; }
      if (k === 'posada') { p.skip = 1; log(`🏡 ${p.name} descansa en la posada: pierde un turno.`); return; }
      if (k === 'pozo') { log(`🕳️ ${p.name} cae al pozo: retrocede 3.`); await move(p, -3); return; }
      if (k === 'laberinto') { log(`🌀 ${p.name} se pierde en el laberinto: vuelve a la 13.`); p.pos = 12; draw(); return; }
      if (k === 'meta') return 'win';
      if (k === 'q') {
        if (isYou) {
          const ok = await question(); if (!alive(g)) return;
          if (ok) { log('✅ Aciertas: avanzas 1.'); await move(p, 1); }
          else { log('❌ Fallas: retrocedes 2.'); await move(p, -2); }
          return p.pos === 23 ? 'win' : undefined;
        }
        const ok = Math.random() < .68; log(`🤖 Lumi responde ${ok ? 'bien ✅ y avanza 1' : 'mal ❌ y retrocede 2'}.`);
        await move(p, ok ? 1 : -2); return p.pos === 23 ? 'win' : undefined;
      }
    }
    async function playTurn() {
      if (busy || !alive(g)) return; busy = true; $('#roll').disabled = true;
      const p = players[turn], isYou = turn === 0;
      if (p.skip) { p.skip = 0; log(`💤 ${p.name} pierde este turno.`); }
      else {
        let again = true;
        while (again && alive(g)) {
          again = false; const n = await roll(); if (!alive(g)) return;
          log(`${p.tok} ${p.name} saca un <b>${n}</b>.`); E.announce(`${p.name} saca un ${n}`);
          await move(p, n); if (!alive(g)) return;
          const r = await land(p, isYou); if (!alive(g)) return;
          if (r === 'win') {
            log(`🏁 ¡${p.name} llega a la meta!`);
            await sleep(700); if (!alive(g)) return;
            return finish(answers, isYou ? '¡Has ganado a Lumi! 🏆' : 'Lumi ha llegado antes');
          }
          if (r === 'again') again = true;
          if (answers.length >= 20) return finish(answers, 'Fin de la partida');
        }
      }
      turn = 1 - turn; busy = false;
      if (turn === 1) { say('Turno de Lumi…'); await sleep(800); playTurn(); }
      else { say('Tu turno: pulsa el dado (o Espacio).'); $('#roll').disabled = false; $('#roll').focus(); }
    }
    $('#roll').addEventListener('click', playTurn);
    draw(); log('Llega a la casilla 24 antes que Lumi. En las ❓ responde: aciertas → +1, fallas → −2.'); say('Tu turno: pulsa el dado (o Espacio).');
    $('#roll').focus();
  }

  /* ════ 3. Sopa de letras ════ */
  const FILL = 'AAAABCCDDEEEEEFGHIIIIJLLMNNOOOOPQRRSSSTTUUVXYZ';
  const DIRS = [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1]];
  const COLORS = ['#2f6b4f', '#c8664a', '#3b6fb0', '#8a5ab8', '#b8860b', '#1f8a85', '#a8405e', '#5a7d2a'];
  async function sopa(topic) {
    const g = cur.gen;
    const cand = pool(topic).filter((p) => p.source !== 'lumi').map((p) => ({ ...p, word: norm(p.term).replace(/[^A-ZÑ]/g, '') })).filter((p) => p.word.length >= 4 && p.word.length <= 11);
    const seen = new Set(); const words = cand.filter((p) => !seen.has(p.word) && seen.add(p.word)).slice(0, 6);
    const N = Math.max(10, ...words.map((w) => w.word.length));
    let grid, placed;
    for (let attempt = 0; attempt < 30; attempt++) {
      grid = Array.from({ length: N }, () => Array(N).fill('')); placed = [];
      for (const w of words) {
        let ok = false;
        for (let t = 0; t < 300 && !ok; t++) {
          const [dr, dc] = DIRS[Math.floor(Math.random() * (t < 150 ? 4 : 8))];
          const r0 = Math.floor(Math.random() * N), c0 = Math.floor(Math.random() * N);
          const cells = [...w.word].map((ch, i) => [r0 + dr * i, c0 + dc * i, ch]);
          if (cells.every(([r, c, ch]) => r >= 0 && c >= 0 && r < N && c < N && (!grid[r][c] || grid[r][c] === ch))) {
            cells.forEach(([r, c, ch]) => { grid[r][c] = ch; }); placed.push({ ...w, cells: cells.map(([r, c]) => [r, c]) }); ok = true;
          }
        }
      }
      if (placed.length === words.length) break;
    }
    grid = grid.map((row) => row.map((ch) => ch || FILL[Math.floor(Math.random() * FILL.length)]));
    const found = new Map(); const hinted = new Set(); let start = null, showWords = false;
    body.innerHTML = `<div class="sopa"><div><div class="grid" id="sg" role="grid" aria-label="Sopa de letras de ${N} por ${N}" style="grid-template-columns:repeat(${N},auto)">
      ${grid.map((row, r) => `<div role="row" style="display:contents">${row.map((ch, c) => `<button type="button" role="gridcell" class="cell" data-r="${r}" data-c="${c}" tabindex="${r || c ? -1 : 0}" aria-label="${ch}, fila ${r + 1}, columna ${c + 1}">${ch}</button>`).join('')}</div>`).join('')}</div>
      <p class="small muted">Pulsa la primera y la última letra de una palabra (o arrastra). Con teclado: flechas y Enter.</p></div>
      <div><h2>Encuentra los conceptos</h2><ol class="clues" id="clues"></ol>
      <div class="row" style="margin-top:.8rem"><button type="button" class="btn small" id="s-show" aria-pressed="false">👀 Ver palabras</button><button type="button" class="btn small" id="s-hint">💡 Pista</button><button type="button" class="btn small" id="s-give">🏳️ Terminar</button></div></div></div>`;
    const clues = () => { $('#clues').innerHTML = placed.map((p, i) => `<li class="${found.has(p.word) ? 'got' : ''}"><span class="small muted">${esc(p.topic)}</span><br>${esc(p.definition)}${showWords || found.has(p.word) ? ` → <b>${esc(p.word)}</b>` : ` <span class="small muted">(${p.word.length} letras)</span>`}</li>`).join('');
      info.textContent = `🔤 ${found.size}/${placed.length}`; };
    clues();
    const cell = (r, c) => $(`.cell[data-r="${r}"][data-c="${c}"]`, body);
    const line = (a, b) => { const dr = Math.sign(b[0] - a[0]), dc = Math.sign(b[1] - a[1]); const len = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
      if (!(a[0] === b[0] || a[1] === b[1] || Math.abs(b[0] - a[0]) === Math.abs(b[1] - a[1]))) return null;
      return Array.from({ length: len + 1 }, (_, i) => [a[0] + dr * i, a[1] + dc * i]); };
    const clearSel = () => $$('.cell.sel', body).forEach((x) => x.classList.remove('sel'));
    function attempt(a, b) {
      const cells = line(a, b); clearSel(); if (!cells) return E.sound('ko');
      const w = cells.map(([r, c]) => grid[r][c]).join('');
      const hit = placed.find((p) => !found.has(p.word) && (p.word === w || [...p.word].reverse().join('') === w));
      if (!hit) { E.sound('ko'); return E.announce(`${w} no es ninguna palabra buscada.`); }
      const col = COLORS[found.size % COLORS.length]; found.set(hit.word, col);
      cells.forEach(([r, c]) => { const x = cell(r, c); x.classList.add('found'); x.style.background = col; x.animate([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 350 }); });
      E.sound('ok'); E.announce(`¡Encontrada: ${hit.word}!`); clues();
      if (found.size === placed.length && alive(g)) setTimeout(() => finish(placed.map((p) => ({ topic: p.topic, ok: !hinted.has(p.word) }))), 700);
    }
    const sg = $('#sg'); let dragging = false;
    sg.addEventListener('pointerdown', (e) => { const x = e.target.closest('.cell'); if (!x) return; e.preventDefault();
      const p = [+x.dataset.r, +x.dataset.c];
      if (start && e.pointerType === 'mouse' && !dragging && (start[0] !== p[0] || start[1] !== p[1])) { attempt(start, p); start = null; return; }
      start = p; dragging = true; clearSel(); x.classList.add('sel'); });
    sg.addEventListener('pointermove', (e) => { if (!dragging || !start) return; const el = document.elementFromPoint(e.clientX, e.clientY); const x = el && el.closest && el.closest('.cell'); if (!x) return;
      const cells = line(start, [+x.dataset.r, +x.dataset.c]); clearSel(); (cells || [start]).forEach(([r, c]) => cell(r, c).classList.add('sel')); });
    const up = (e) => { if (!dragging) return; dragging = false; const el = document.elementFromPoint(e.clientX, e.clientY); const x = el && el.closest && el.closest('.cell');
      if (x && start && (start[0] !== +x.dataset.r || start[1] !== +x.dataset.c)) { attempt(start, [+x.dataset.r, +x.dataset.c]); start = null; } };
    document.addEventListener('pointerup', up); cur.cleanup.push(() => document.removeEventListener('pointerup', up));
    sg.addEventListener('keydown', (e) => {
      const x = e.target.closest('.cell'); if (!x) return; let r = +x.dataset.r, c = +x.dataset.c;
      const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
      if (mv) { e.preventDefault(); r = Math.min(N - 1, Math.max(0, r + mv[0])); c = Math.min(N - 1, Math.max(0, c + mv[1])); const y = cell(r, c); x.tabIndex = -1; y.tabIndex = 0; y.focus();
        if (start) { const cells = line(start, [r, c]); clearSel(); (cells || [start]).forEach(([a, b]) => cell(a, b).classList.add('sel')); } }
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault();
        if (!start) { start = [r, c]; clearSel(); x.classList.add('sel'); E.announce(`Inicio en ${grid[r][c]}. Muévete hasta la última letra y pulsa Enter.`); }
        else { attempt(start, [r, c]); start = null; } }
    });
    $('#s-show').addEventListener('click', (e) => { showWords = !showWords; e.currentTarget.setAttribute('aria-pressed', String(showWords)); clues(); });
    $('#s-hint').addEventListener('click', () => { const p = placed.find((x) => !found.has(x.word)); if (!p) return; hinted.add(p.word);
      const x = cell(...p.cells[0]); x.animate([{ background: '#f2b33d' }, { background: '' }], { duration: 1600, iterations: 2 }); x.focus(); E.announce(`Pista: ${p.word} empieza aquí. Esta palabra ya no suma acierto.`); });
    $('#s-give').addEventListener('click', () => { placed.forEach((p) => { if (!found.has(p.word)) p.cells.forEach(([r, c]) => { cell(r, c).style.outline = '3px dashed var(--terra)'; }); });
      setTimeout(() => finish(placed.map((p) => ({ topic: p.topic, ok: found.has(p.word) && !hinted.has(p.word) }))), 1400); });
    cell(0, 0).focus();
  }

  /* ════ 4. Rayo ════ */
  async function rayo(topic) {
    const g = cur.gen; const P = pool(topic); const answers = []; let combo = 0, best = 0, T = 60, it = null, truth = false, locked = false;
    body.innerHTML = `<div class="rayo"><div class="tbar" aria-hidden="true"><i id="rb" style="width:100%"></i></div>
      <div class="stmt" id="st" aria-live="polite"><span class="term">¿Preparado?</span><span>60 segundos. Responde con los botones o con ← (falso) y → (verdadero).</span></div>
      <p class="combo" id="combo"></p>
      <div class="vf"><button type="button" class="btn" id="vf-f" disabled>✘ Falso <kbd>←</kbd></button><button type="button" class="btn primary" id="vf-v" disabled>✔ Verdadero <kbd>→</kbd></button></div></div>`;
    for (const n of [3, 2, 1]) { $('#st').innerHTML = `<span class="term" style="font-size:3rem">${n}</span>`; E.sound('tick'); await sleep(650); if (!alive(g)) return; }
    const next = () => { it = P[Math.floor(Math.random() * P.length)]; truth = Math.random() < .5;
      const d = truth ? it.definition : shuffle(P.filter((x) => x.term !== it.term))[0].definition;
      const st = $('#st'); st.className = 'stmt'; void st.offsetWidth;
      st.innerHTML = `<span class="small muted">${esc(it.topic)}${it.origin ? ` · 🎙️ ${esc(it.origin)}` : ""}</span><span class="term">${esc(it.term)}</span><span>${esc(d)}</span>`; locked = false; };
    const answer = (v) => { if (locked || !alive(g) || T <= 0) return; locked = true; const ok = v === truth; answers.push({ topic: it.topic, ok });
      combo = ok ? combo + 1 : 0; best = Math.max(best, combo);
      $('#st').classList.add(ok ? 'ok' : 'ko'); E.sound(ok ? 'ok' : 'ko');
      $('#combo').textContent = combo >= 3 ? `🔥 Combo ×${combo}` : '';
      info.textContent = `⚡ ${answers.filter((a) => a.ok).length}/${answers.length} · ⏱ ${Math.ceil(T)}s`;
      if (answers.length >= 60) return end();
      setTimeout(() => { if (alive(g) && T > 0) next(); }, ok ? 280 : 900); };
    $('#vf-v').disabled = false; $('#vf-f').disabled = false;
    $('#vf-v').addEventListener('click', () => answer(true)); $('#vf-f').addEventListener('click', () => answer(false));
    const key = (e) => { if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'v') { e.preventDefault(); answer(true); } if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'f') { e.preventDefault(); answer(false); } };
    document.addEventListener('keydown', key); cur.cleanup.push(() => document.removeEventListener('keydown', key));
    $('#vf-v').focus(); next();
    const t0 = Date.now(); let ended = false;
    const end = () => { if (ended) return; ended = true; clearInterval(iv); document.removeEventListener('keydown', key); finish(answers, best >= 3 ? `Mejor combo ×${best}` : ''); };
    const iv = setInterval(() => { if (!alive(g)) return clearInterval(iv); T = 60 - (Date.now() - t0) / 1000; $('#rb').style.width = Math.max(0, T / 60 * 100) + '%';
      info.textContent = `⚡ ${answers.filter((a) => a.ok).length}/${answers.length} · ⏱ ${Math.max(0, Math.ceil(T))}s`;
      if (Math.ceil(T) === 10 && !cur.warned) { cur.warned = true; E.announce('Quedan 10 segundos'); }
      if (T <= 0) end(); }, 200);
    cur.cleanup.push(() => clearInterval(iv));
  }

  /* ════ 5. Completa la frase ════ */
  async function completa(topic) {
    const g = cur.gen; const C = E.content;
    let items = C.cloze.filter((x) => !topic || x.topic === topic); if (items.length < 4) items = C.cloze;
    const mine = shuffle(items.filter((x) => x.source === 'clase')), deck = [...shuffle(items.filter((x) => x.source === 'definicion')), ...shuffle(items.filter((x) => x.source === 'mazo'))];
    const qs = [...mine.slice(0, 4), ...deck].slice(0, 8);
    const answers = []; let i = 0;
    const distract = (q) => { const same = shuffle([...new Set([...C.cloze.filter((x) => x.topic === q.topic).map((x) => x.answer), ...C.pairs.filter((x) => x.topic === q.topic).map((x) => x.term)])]);
      const all = shuffle(C.terms); const out = [];
      for (const t of [...same, ...all]) { if (out.length >= 3) break; if (norm(t) !== norm(q.answer) && !out.some((o) => norm(o) === norm(t)) && t.length <= 40) out.push(t); }
      return shuffle([q.answer, ...out]); };
    const show = () => {
      if (!alive(g)) return; if (i >= qs.length) return finish(answers);
      const q = qs[i]; const opts = distract(q);
      info.textContent = `✍️ ${i + 1}/${qs.length} · ✓ ${answers.filter((a) => a.ok).length}`;
      const parts = esc(q.sentence).split('_____');
      body.innerHTML = `<div class="cloze"><p class="src">${q.source === 'clase' ? (q.origin ? `🎙️ Frase de tu clase del ${esc(q.origin)}` : '🎙️ Frase de una de tus clases') : q.source === 'definicion' ? `🎙️ Definición de tu clase del ${esc(q.origin)}` : '📘 Del mazo'} · ${esc(q.topic)}</p>
        <p class="sentence" id="sent">${parts[0]}<span class="blank" id="blank" aria-label="hueco">&nbsp;</span>${parts.slice(1).join('_____')}</p>
        <div class="opts" role="group" aria-label="Opciones">${opts.map((o, k) => `<button type="button" class="opt" data-v="${esc(o)}">${k + 1}. ${esc(o)}</button>`).join('')}</div>
        <div class="row" style="margin-top:.8rem;justify-content:flex-end"><button type="button" class="btn" id="c-next" hidden>Siguiente →</button></div></div>`;
      $('.opt', body).focus();
      body.querySelector('.opts').addEventListener('click', (e) => {
        const b = e.target.closest('.opt'); if (!b || b.disabled) return;
        const ok = norm(b.dataset.v) === norm(q.answer); answers.push({ topic: q.topic, ok });
        $$('.opt', body).forEach((x) => { x.disabled = true; if (norm(x.dataset.v) === norm(q.answer)) x.classList.add('ok'); });
        if (!ok) b.classList.add('ko');
        const bl = $('#blank'); bl.textContent = q.answer; bl.classList.add('fill');
        E.sound(ok ? 'ok' : 'ko'); E.announce(ok ? `Correcto: ${q.answer}` : `Era ${q.answer}`);
        i++;
        if (ok) setTimeout(show, 1100); else { const n = $('#c-next'); n.hidden = false; n.focus(); n.addEventListener('click', show); }
      });
    };
    const key = (e) => { if (/^[1-4]$/.test(e.key)) { const b = $$('.opt', body)[+e.key - 1]; if (b && !b.disabled) b.click(); } };
    document.addEventListener('keydown', key); cur.cleanup.push(() => document.removeEventListener('keydown', key));
    show();
  }

  const GAMES = { memoria, oca, sopa, rayo, completa };
  async function start(id, topic) {
    if (!GAMES[id]) return;
    if (!E.content) await E.loadContent();
    open(id); cur.topic = topic || '';
    if (topic) $('#stage-title').textContent = `${NAMES[id]} · ${topic}`;
    try { await GAMES[id](topic || ''); } catch (e) { body.innerHTML = `<p class="card">No se pudo empezar: ${esc(e.message)}</p>`; }
  }
  window.Juegos = { start, close };
})();
