/* Archivo de clase (spec 009): web estática, sin servidor. Pinta las clases de datos.js y da a los
   juegos de la zona de estudio (juegos.js) la misma interfaz window.Estudio, pero guardando en el móvil. */
(() => {
  'use strict';
  const A = window.ARCHIVO || { classes: [], games: { topics: [], pairs: [], cloze: [], terms: [] } };
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('archivo.' + k)) ?? d; } catch (e) { return d; } },
                  set: (k, v) => { try { localStorage.setItem('archivo.' + k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } } };

  /* ── Lectura: tema y tamaño ── */
  const THEMES = ['light', 'dark', 'contrast'];
  const setTheme = (t) => { document.documentElement.dataset.theme = t; store.set('theme', t); };
  const setZoom = (z) => { z = Math.min(1.6, Math.max(.85, z)); document.documentElement.style.setProperty('--zoom', z); store.set('zoom', z); return z; };
  let zoom = setZoom(store.get('zoom', 1));
  setTheme(store.get('theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  $('#t-theme').onclick = () => { const t = THEMES[(THEMES.indexOf(document.documentElement.dataset.theme) + 1) % 3]; setTheme(t); announce(`Tema ${({ light: 'claro', dark: 'oscuro', contrast: 'de alto contraste' })[t]}`); };
  $('#t-minus').onclick = () => { zoom = setZoom(zoom - .1); };
  $('#t-plus').onclick = () => { zoom = setZoom(zoom + .1); };

  /* ── Avisos accesibles ── */
  function announce(t) { const s = $('#sr'); s.textContent = ''; setTimeout(() => { s.textContent = t; }, 30); }
  function toast(ico, title, sub = '') {
    const d = document.createElement('div'); d.className = 'ar-toast';
    d.innerHTML = `${esc(ico)} <b>${esc(title)}</b>${sub ? `<div class="small muted">${esc(sub)}</div>` : ''}`;
    $('#toasts').append(d); setTimeout(() => d.remove(), 4200);
  }
  let actx = null;
  function sound(kind) {
    if (store.get('mute', false)) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const notes = { ok: [660, 880], ko: [220], win: [523, 659, 784, 1046], coin: [988, 1318], flip: [440], tick: [880] }[kind] || [600];
      notes.forEach((f, i) => {
        const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; o.type = 'triangle';
        const t = actx.currentTime + i * .09; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.12, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .18);
        o.connect(g).connect(actx.destination); o.start(t); o.stop(t + .2);
      });
    } catch (e) { /* sin audio */ }
  }
  function leaves(x, y, n = 8) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (let i = 0; i < n; i++) {
      const l = document.createElement('span'); l.className = 'ar-leaf'; l.textContent = '🍃';
      l.style.left = x + 'px'; l.style.top = y + 'px'; l.style.setProperty('--dx', (Math.random() * 160 - 80) + 'px');
      l.style.animationDelay = (i * 40) + 'ms'; document.body.append(l); setTimeout(() => l.remove(), 1500);
    }
  }

  /* ── Clases ── */
  function mark(text, q) {
    const t = esc(text); if (!q) return t;
    const words = norm(q).split(/\s+/).filter((w) => w.length > 1);
    if (!words.length) return t;
    // resalta sin tocar las entidades HTML: se recorre el texto normalizado y se envuelve en el original
    const plain = String(text); const n = norm(plain); const hits = [];
    words.forEach((w) => { let i = n.indexOf(w); while (i >= 0) { hits.push([i, i + w.length]); i = n.indexOf(w, i + w.length); } });
    if (!hits.length) return t;
    hits.sort((a, b) => a[0] - b[0]); let out = '', last = 0;
    hits.forEach(([a, b]) => { if (a < last) return; out += esc(plain.slice(last, a)) + '<mark>' + esc(plain.slice(a, b)) + '</mark>'; last = b; });
    return out + esc(plain.slice(last));
  }
  function matches(c, q) {
    if (!q) return true;
    const hay = norm([c.label, c.topics.join(' '), c.summary.join(' '), c.concepts.map((k) => k.term + ' ' + k.definition).join(' '),
      (c.board || []).join(' '), (c.transcript || []).map((t) => t.text).join(' ')].join(' '));
    return norm(q).split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
  }
  function speak(text) {
    if (!('speechSynthesis' in window)) { toast('🔇', 'Este navegador no puede leer en voz alta'); return; }
    speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'es-ES'; speechSynthesis.speak(u);
  }
  function renderClases() {
    const q = $('#q').value.trim(); const box = $('#clases'); box.innerHTML = '';
    const list = A.classes.filter((c) => matches(c, q));
    if (!list.length) { box.innerHTML = `<p class="card ar-empty">${A.classes.length ? 'Nada coincide con la búsqueda.' : 'Este archivo aún no tiene clases.'}</p>`; return; }
    list.forEach((c, i) => {
      const d = document.createElement('details'); d.className = 'ar-class'; d.id = c.id; if (q || (i === 0 && !location.hash.startsWith('#c'))) d.open = true;
      if (location.hash === '#' + c.id) d.open = true;
      const meta = [c.minutes ? `⏱ ${Math.round(c.minutes)} min` : '', c.interventions ? `💬 ${c.interventions} intervenciones` : '', c.concepts.length ? `📚 ${c.concepts.length} conceptos` : '']
        .filter(Boolean).map((m) => `<span class="chip">${esc(m)}</span>`).join('');
      d.innerHTML = `<summary><h3>${esc(c.label)}</h3><div class="ar-meta">${meta}</div></summary>
        <div class="ar-body">
          ${c.topics.length ? `<div><h4>Temas</h4><div class="ar-meta">${c.topics.map((t) => `<span class="chip">${mark(t, q)}</span>`).join('')}</div></div>` : ''}
          ${c.summary.length ? `<div class="ar-sum"><h4>Resumen <button type="button" class="btn small" data-say>🔊 Leer</button></h4>${c.summary.map((s) => `<p>${mark(s, q)}</p>`).join('')}</div>` : ''}
          ${c.concepts.length ? `<div><h4>Conceptos</h4><div class="ar-concepts">${c.concepts.map((k) => `<div class="ar-concept"><b>${mark(k.term, q)}</b>${mark(k.definition, q)}<div class="small muted">${esc(k.topic)}</div></div>`).join('')}</div></div>` : ''}
          ${(c.board || []).length ? `<div><h4>Pizarra</h4>${c.board.map((b) => `<div class="ar-board">${mark(b, q)}</div>`).join('')}</div>` : ''}
          ${c.speakers && c.speakers.length ? `<div><h4>Quién habló</h4><div class="ar-meta">${c.speakers.map((s) => `<span class="chip">${esc(s.name)} · ${Math.round(s.share * 100)} %</span>`).join('')}</div></div>` : ''}
          ${c.transcript ? `<details><summary><b>Transcripción completa</b> (${c.transcript.length} intervenciones)</summary><div class="ar-trans">${c.transcript.map((t) => `<p><span class="who">${esc(t.who)}:</span> ${mark(t.text, q)}</p>`).join('')}</div></details>` : ''}
          <div class="row"><button type="button" class="btn small primary" data-play>🎮 Repasar esta clase jugando</button></div>
        </div>`;
      const say = d.querySelector('[data-say]'); if (say) say.onclick = (e) => { e.preventDefault(); speak(`${c.label}. ${c.summary.join(' ')}`); };
      d.querySelector('[data-play]').onclick = () => { const t = c.topics.find((x) => A.games.topics.includes(x)) || ''; go('juegos'); $('#topic').value = t; };
      box.append(d);
    });
  }
  let qT = null; $('#q').addEventListener('input', () => { clearTimeout(qT); qT = setTimeout(renderClases, 180); });

  /* ── Juegos ── */
  const GAMES = [['memoria', '🃏', 'Une las parejas', 'Cada concepto con su definición.'], ['completa', '✍️', 'Completa la frase', 'Frases reales de la clase con un hueco.'],
    ['rayo', '⚡', 'Rayo: verdadero o falso', '¿Esta definición es la buena?'], ['sopa', '🔤', 'Sopa de letras', 'Encuentra los términos clave.'],
    ['oca', '🎲', 'La Oca del Saber', 'Tira el dado y responde.']];
  function renderGames() {
    const sel = $('#topic'); A.games.topics.forEach((t) => sel.add(new Option(t, t)));
    const box = $('#games'); const enough = A.games.pairs.length >= 4;
    GAMES.forEach(([id, ico, name, desc]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ar-game';
      b.innerHTML = `<span class="ico" aria-hidden="true">${ico}</span><b>${esc(name)}</b><span class="small muted">${esc(desc)}</span>`;
      b.disabled = !enough && id !== 'completa';
      b.onclick = () => window.Juegos && window.Juegos.start(id, sel.value);
      box.append(b);
    });
    if (!enough) box.insertAdjacentHTML('beforebegin', '<p class="card small">Hay pocos conceptos en estas clases: de momento solo «Completa la frase».</p>');
    $('#wallet').textContent = S.wallet;
  }
  const S = { wallet: store.get('wallet', 0) };
  async function api(path, body) {
    if (path !== '/result') return {};
    const ok = body.answers.filter((a) => a.ok).length, tot = body.answers.length;
    const perfect = tot >= 4 && ok === tot;
    const hojas = ok * 2 + (perfect ? 5 : 0);
    S.wallet += hojas; store.set('wallet', S.wallet);
    return { hojas, grown: [], achievements: [], perfect };
  }

  /* ── Secciones ── */
  function go(name, push = true) {
    if (!['clases', 'juegos', 'examenes'].includes(name) || (name === 'examenes' && !(A.exams || []).length)) name = 'clases';
    if (window.Juegos && !$('#stage').hidden) window.Juegos.close();
    $('#sec-clases').hidden = name !== 'clases'; $('#sec-juegos').hidden = name !== 'juegos'; $('#sec-examenes').hidden = name !== 'examenes';
    document.querySelectorAll('.ar-nav [data-go]').forEach((a) => { if (a.dataset.go === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (push && location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
    $('#main').focus({ preventScroll: true });
  }
  document.querySelectorAll('.ar-nav [data-go]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); go(a.dataset.go); }));

  window.Estudio = { api, refresh: async () => { $('#wallet').textContent = S.wallet; }, loadContent: async () => A.games, toast, sound, announce, leaves,
    bumpWallet: (n) => { $('#wallet').textContent = n; }, celebrate: () => {}, go: () => go('juegos'), esc,
    get state() { return S; }, get content() { return A.games; }, get topic() { return $('#topic').value; } };

  $('#ar-title').textContent = A.title || 'Archivo de clase';
  $('#ar-sub').textContent = `${A.classes.length} ${A.classes.length === 1 ? 'clase' : 'clases'} · actualizado ${A.generated_label || ''}`;
  document.title = `${A.title || 'Archivo de clase'} · Aula Inclusiva`;
  $('#ar-foot').textContent = (A.anonymized ? 'Los nombres de las personas se han sustituido por «Persona 1», «Persona 2»… ' : '') +
    'Hecho con Aula Inclusiva. Funciona sin conexión una vez abierto.';
  renderClases(); renderGames();
  go(({ '#juegos': 'juegos', '#examenes': 'examenes' })[location.hash] || 'clases', false);
})();
