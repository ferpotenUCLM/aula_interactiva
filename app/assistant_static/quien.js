/* ¿Quién eres? (spec 035)
 * · Al entrar: si lo has permitido, la cámara se enciende ~3 s (con aviso visible), busca tu cara entre las personas
 *   con nombre y se apaga. Si te reconoce, Lumi te saluda y se ponen tus ajustes. Si no, todo sigue como siempre.
 * · «Soy Ana», «me llamo Ana», «mi nombre es Ana»…: aprende tu cara (varias muestras) y tu voz (una frase).
 * · «¿Quién soy?», «¿me reconoces?»: primero por la cara; si no hay, por la voz (menos fiable: siempre pregunta).
 * · «Olvídame»: borra tu cara, tu voz y tus ajustes. «Reconóceme al entrar» / «deja de reconocerme».
 * · Ajustes por persona: tema, letra, perfil de accesibilidad, estilo y modo (fácil o normal).
 * Todo es local: no se guardan fotos ni audio (solo números) y el nombre nunca sale del ordenador.
 * API: window.AulaQuien.{oir, entender, presentar, quienSoy, olvidar, alEntrar, actual, ajustes, pruebas}
 */
(function () {
  'use strict';
  if (window.AulaQuien) return;

  const API = '/assistant/lumi/personas';
  const KE = 'aula.quien.entrar';                    // '1' = reconocerme al entrar
  const SA = 'aula.quien.actual';                    // sessionStorage: quién está usando la app ahora
  const SH = 'aula.quien.hecho';                     // sessionStorage: ya se miró al entrar (una vez por visita)
  const raiz = document.documentElement;
  const ls = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* */ } } };
  const ss = { get: (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { /* */ } }, del: (k) => { try { sessionStorage.removeItem(k); } catch (e) { /* */ } } };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const perfil = () => raiz.getAttribute('data-aula-profile') || 'ninguno';
  const mudo = () => perfil() === 'sordera' || ls.get('aula.assistant.mute') === '1' || !('speechSynthesis' in window);
  const S = () => { try { return typeof state !== 'undefined' ? state : null; } catch (e) { return null; } };   // eslint-disable-line no-undef
  const fn = (n) => (typeof window[n] === 'function' ? window[n] : null);
  const enBienvenida = () => !!document.getElementById('lumi-hola');
  const conTope = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('tiempo')), ms))]);
  async function api(ruta, opts = {}, ms = 10000) {
    const r = await conTope(fetch(API + ruta, opts), ms);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }

  /* ── Quién está ahora ─────────────────────────────────────────────── */
  const actual = () => { try { return JSON.parse(ss.get(SA)) || null; } catch (e) { return null; } };
  const ponActual = (p) => { if (p) ss.set(SA, JSON.stringify({ id: p.id, nombre: p.nombre })); else ss.del(SA); };

  /* ── Voz de la guía ───────────────────────────────────────────────── */
  function decir(texto) {
    return new Promise((res) => {
      if (mudo() || !texto) { res(); return; }
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(String(texto).replace(/[«»]/g, '').replace(/[\u{1F300}-\u{1FAFF}☀-➿]/gu, ''));
        u.lang = 'es-ES'; u.rate = perfil() === 'cognitiva' ? 0.85 : 0.95;
        const v = speechSynthesis.getVoices().find((x) => /^es/i.test(x.lang)); if (v) u.voice = v;
        window.__aulaAssistantSpeaking = true;
        let hecho = false; const fin = () => { if (hecho) return; hecho = true; window.__aulaAssistantSpeaking = false; res(); };
        u.onend = fin; u.onerror = fin; speechSynthesis.speak(u); setTimeout(fin, 3000 + texto.length * 90);
      } catch (e) { res(); }
    });
  }

  /* ── Cámara y micrófono (siempre se apagan al acabar) ─────────────── */
  async function permiso(nombre) {
    try { const p = await navigator.permissions.query({ name: nombre }); return p.state; } catch (e) { return 'prompt'; }
  }
  async function abrirCamara() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return null;
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false }); } catch (e) { return null; }
    const video = document.createElement('video'); video.muted = true; video.playsInline = true; video.autoplay = true; video.srcObject = stream;
    const parar = () => { stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; };
    try { await conTope(video.play(), 2500); } catch (e) { /* pestaña oculta o sin permiso de reproducción: se comprueba abajo */ }
    for (let i = 0; i < 30 && !(video.videoWidth > 0); i++) await sleep(100);
    if (!(video.videoWidth > 0)) { parar(); return null; }      // sin imagen: nunca se queda la cámara encendida
    return { video, parar };
  }
  function foto(video) {
    return new Promise((res) => {
      const c = document.createElement('canvas'); c.width = video.videoWidth || 640; c.height = video.videoHeight || 480;
      c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
      c.toBlob((b) => res(b), 'image/jpeg', 0.88);
    });
  }
  async function grabar(ms) {
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch (e) { return null; }
    try {
      const rec = new MediaRecorder(stream); const trozos = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size) trozos.push(e.data); };
      const fin = new Promise((r) => { rec.onstop = r; });
      rec.start(); await sleep(ms); rec.stop(); await fin;
      const AC = window.AudioContext || window.webkitAudioContext; const ctx = new AC();
      try {
        const buf = await ctx.decodeAudioData(await new Blob(trozos).arrayBuffer());
        const LV = window.LumiVida;
        if (LV && LV.wavDe) return LV.wavDe(buf.getChannelData(0), buf.sampleRate);
        const blobToWav = fn('blobToWav'); return blobToWav ? blobToWav(new Blob(trozos)) : null;
      } finally { ctx.close(); }
    } catch (e) { return null; } finally { stream.getTracks().forEach((t) => t.stop()); }
  }

  /* ── Tarjeta (una sola a la vez) ──────────────────────────────────── */
  let carta = null; let inert0 = false; let detras = [];
  function abrirCarta() {
    if (carta) return carta;
    inert0 = document.body.inert;
    const d = document.createElement('div'); d.id = 'aula-quien'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'aq-t');
    d.innerHTML = '<div class="aq-caja"><h2 id="aq-t" tabindex="-1"></h2><p class="aq-txt"></p><div class="aq-vid" hidden></div>'
      + '<p class="aq-estado" role="status" aria-live="polite"></p><div class="aq-campo" hidden><label><span>Tu nombre</span><input type="text" maxlength="30" autocomplete="off"></label></div>'
      + '<div class="aq-btns"></div><p class="aq-priv">🔒 Todo se queda en este ordenador: no se guardan fotos ni grabaciones, solo números.</p></div>';
    raiz.append(d); carta = d;
    document.body.inert = true;
    detras = [...document.querySelectorAll('#aula-facil, #aula-elige')].filter((x) => !x.inert); detras.forEach((x) => { x.inert = true; });
    d.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { const c = d.querySelector('[data-id="cancelar"],[data-id="no"]'); if (c) { e.preventDefault(); c.click(); } }
      if (/^[1-3]$/.test(e.key) && e.target.tagName !== 'INPUT') { const b = d.querySelectorAll('.aq-btns button')[+e.key - 1]; if (b) { e.preventDefault(); b.click(); } }
      e.stopPropagation();
    });
    return d;
  }
  function cerrarCarta() {
    if (!carta) return;
    carta.remove(); carta = null;
    document.body.inert = inert0;
    detras.forEach((x) => { x.inert = false; }); detras = [];
  }
  /** Pinta la tarjeta. botones: [{id, txt, pri}]. Devuelve una promesa con el id pulsado (o con el texto del campo). */
  function pinta({ t, d, estado = '', video = null, campo = false, botones = [], hablar = true }) {
    const c = abrirCarta();
    c.querySelector('#aq-t').textContent = t;
    c.querySelector('.aq-txt').textContent = d || '';
    c.querySelector('.aq-estado').textContent = estado;
    const vb = c.querySelector('.aq-vid'); vb.replaceChildren(); vb.hidden = !video; if (video) { video.className = 'aq-v'; vb.append(video); }
    const cb = c.querySelector('.aq-campo'); cb.hidden = !campo; const inp = cb.querySelector('input'); if (campo) inp.value = typeof campo === 'string' ? campo : '';
    const bs = c.querySelector('.aq-btns'); bs.replaceChildren();
    const p = new Promise((res) => {
      botones.forEach((b, i) => {
        const el = document.createElement('button'); el.type = 'button'; el.dataset.id = b.id; el.className = b.pri ? 'aq-pri' : 'aq-sec';
        el.textContent = (botones.length > 1 ? `${i + 1} · ` : '') + b.txt;
        el.onclick = () => res(campo ? { id: b.id, valor: inp.value.trim() } : b.id);
        bs.append(el);
      });
      if (campo) inp.onkeydown = (e) => { if (e.key === 'Enter' && inp.value.trim()) { e.preventDefault(); res({ id: 'ok', valor: inp.value.trim() }); } };
    });
    setTimeout(() => { if (!carta) return; (campo ? inp : (bs.querySelector('.aq-pri') || bs.querySelector('button') || c.querySelector('#aq-t'))).focus(); }, 30);
    if (hablar) decir(`${t}. ${d || ''}`);
    return p;
  }
  const estado = (txt) => { if (carta) carta.querySelector('.aq-estado').textContent = txt; };

  /* ── Aviso pequeño («👁 Mirando quién eres…», «👋 Hola, Ana») ──────── */
  function aviso(txt, ms = 0) {
    let a = document.getElementById('aula-quien-aviso');
    if (!txt) { if (a) a.remove(); return; }
    if (!a) { a = document.createElement('div'); a.id = 'aula-quien-aviso'; a.setAttribute('role', 'status'); a.setAttribute('aria-live', 'polite'); raiz.append(a); }
    a.textContent = txt; clearTimeout(aviso.t);
    if (ms) aviso.t = setTimeout(() => a.remove(), ms);
  }

  /* ── Entender frases ──────────────────────────────────────────────── */
  // palabras que van detrás de «soy» y NO son un nombre («soy de Madrid», «soy el profe», «soy nuevo»…)
  const NO_NOMBRE = new Set(('de del la el los las un una uno yo tu muy mas menos tan bastante nuevo nueva nuevos profesor profesora profe '
    + 'alumno alumna alumnos estudiante maestro maestra docente persona humano humana bueno buena malo mala feliz '
    + 'capaz consciente aqui alli asi como que quien lo le se te me no si y o pero porque para por con sin en mi su tuyo vuestro '
    + 'chico chica nino nina hombre mujer senor senora don dona experto experta fan programador programadora usuario usuaria '
    + 'mayor joven pequeno pequena grande alto alta bajo baja listo lista tonto tonta rapido lenta lento el_profe ese esa este esta').split(' '));
  const PRESENTA = /^(?:(?:hola|buenas|buenos dias|buenas tardes|buenas noches|hey|que tal)\s+)?(?:(?:pues|bueno|vale)\s+)?(?:yo\s+)?(?:soy|me llamo|mi nombre es|puedes llamarme|llamame|me presento soy|me presento me llamo|me presento|encantado soy|encantada soy)\s+([a-zñ]+(?:\s+[a-zñ]+)?)$/;
  const SIN_NOMBRE = /^(?:quiero presentarme|presentame|presentarme|me quiero presentar|aprende mi cara|recuerda mi cara|aprendete mi cara|conoceme|quiero que me conozcas|registra mi cara|guarda mi cara)$/;
  const QUIEN = /^(?:quien soy|quien soy yo|me reconoces|sabes quien soy|me conoces|como me llamo|reconoceme|adivina quien soy|me recuerdas|te acuerdas de mi)$/;
  const OLVIDA = /^(?:olvidame|olvidate de mi|borra mi cara|borra mi voz|olvida mi cara|no me recuerdes|borra mis datos|borrame)$/;
  const ENTRAR_SI = /^(?:reconoceme al entrar|reconoceme siempre|reconoceme cada vez|reconoceme cuando entre|activa el reconocimiento facial|mirame al entrar)$/;
  const ENTRAR_NO = /^(?:no me reconozcas|deja de reconocerme|no me mires al entrar|desactiva el reconocimiento facial|no me reconozcas al entrar)$/;
  function nombreDe(raw, n) {
    const m = n.match(PRESENTA); if (!m) return null;
    const ws = m[1].split(' ');
    if (NO_NOMBRE.has(ws[0]) || (ws[1] && NO_NOMBRE.has(ws[1]))) return null;
    // el nombre con sus tildes, tal como se escribió o se oyó
    const orig = String(raw || '').toLowerCase().replace(/[^a-záéíóúüñ ]+/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(-ws.length);
    const base = orig.length === ws.length && orig.every((w, i) => norm(w) === ws[i]) ? orig : ws;
    return base.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }
  /** Qué quieres hacer con esta frase (o null). */
  function entender(raw) {
    let n = norm(raw);
    const conLumi = /^(?:oye |hola |eh )?lumi\b/.test(n);
    n = n.replace(/^(?:oye |hola |eh )?lumi\b ?/, '').replace(/^por favor /, '').replace(/ por favor$/, '').trim();
    if (!n) return null;
    if (OLVIDA.test(n)) return { acc: 'olvidar', conLumi };
    if (ENTRAR_SI.test(n)) return { acc: 'entrar', on: true, conLumi };
    if (ENTRAR_NO.test(n)) return { acc: 'entrar', on: false, conLumi };
    if (QUIEN.test(n)) return { acc: 'quien', conLumi };
    if (SIN_NOMBRE.test(n)) return { acc: 'presentar', nombre: null, conLumi };
    const nom = nombreDe(raw, n); if (nom) return { acc: 'presentar', nombre: nom, conLumi };
    return null;
  }
  /** Punto de entrada de la voz y del chat. ctx: {origen: 'voz'|'texto'|'lumi', sesionActiva} */
  function oir(raw, ctx = {}) {
    const q = entender(raw); if (!q) return null;
    if (carta) return { estado: 'hecho', msg: 'Ya estoy en ello' };
    // durante la clase, la voz de la clase no presenta a nadie: hace falta «Lumi, soy…»
    if (ctx.sesionActiva && ctx.origen === 'voz' && !q.conLumi && q.acc !== 'entrar') return null;
    if (q.acc === 'presentar') presentar(q.nombre);
    else if (q.acc === 'quien') quienSoy();
    else if (q.acc === 'olvidar') olvidar();
    else if (q.acc === 'entrar') { ls.set(KE, q.on ? '1' : '0'); aviso(q.on ? '👁 Vale: te reconoceré al entrar.' : '🙈 Vale: ya no te miro al entrar.', 5000); decir(q.on ? 'Vale, te reconoceré al entrar.' : 'Vale, ya no te miro al entrar.'); }
    return { estado: 'hecho', msg: { presentar: 'Presentarte', quien: '¿Quién soy?', olvidar: 'Olvidarte', entrar: 'Reconocer al entrar' }[q.acc] };
  }

  /* ── Ajustes por persona ──────────────────────────────────────────── */
  const NOM = { tema: { dark: 'tema oscuro', light: 'tema claro', contrast: 'alto contraste' }, perfil: { vision: 'perfil de baja visión', dislexia: 'perfil de dislexia', sordera: 'perfil de sordera', cognitiva: 'perfil de carga cognitiva', ninguno: 'sin perfil' }, modo: { facil: 'modo fácil', normal: 'modo normal' } };
  function foto0() {
    const st = S();
    return { tema: document.body.dataset.theme, fuente: st && st.fontSize, perfil: perfil(), estilo: st && st.flavor };
  }
  let base = null;                                    // lo que había (o se puso) al saber quién eres; solo se guardan los cambios
  function aplicar(a = {}) {
    const hechos = []; const st = S();
    try { if (a.tema && a.tema !== document.body.dataset.theme && fn('setTheme')) { window.setTheme(a.tema); hechos.push(NOM.tema[a.tema]); } } catch (e) { /* */ }
    try { if (a.fuente && st && st.fontSize !== a.fuente && fn('applyFont')) { st.fontSize = a.fuente; window.applyFont(); hechos.push('tu tamaño de letra'); } } catch (e) { /* */ }
    try { if (a.perfil && a.perfil !== perfil() && window.AulaAssistant) { window.AulaAssistant.access(a.perfil); hechos.push(NOM.perfil[a.perfil]); } } catch (e) { /* */ }
    try { if (a.estilo && st && st.flavor !== a.estilo && fn('setFlavor')) { window.setFlavor(a.estilo); hechos.push('tu estilo de resumen'); } } catch (e) { /* */ }
    try { if (a.modo && window.AulaFacil && window.AulaFacil.preferir) { if (window.AulaFacil.preferir(a.modo)) hechos.push(NOM.modo[a.modo]); } } catch (e) { /* */ }
    base = foto0();
    return hechos;
  }
  async function guardaAjustes(cambios) {
    const a = actual(); if (!a || !cambios || !Object.keys(cambios).length) return;
    try { await api(`/${a.id}/ajustes`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ajustes: cambios }) }); } catch (e) { /* sin servidor: no pasa nada */ }
  }
  setInterval(() => {                                 // ¿has cambiado algo? se apunta en tu ficha
    if (!actual() || !base) return;
    const ahora = foto0(); const cambios = {};
    Object.keys(ahora).forEach((k) => { if (ahora[k] != null && ahora[k] !== base[k]) cambios[k] = ahora[k]; });
    if (Object.keys(cambios).length) { base = ahora; guardaAjustes(cambios); }
  }, 4000);
  window.addEventListener('aula:modo-usado', (e) => { if (actual() && e.detail) guardaAjustes({ modo: e.detail }); });

  /* ── Te he reconocido ─────────────────────────────────────────────── */
  function reconocido(p, via) {
    ponActual(p);
    const hechos = aplicar(p.ajustes || {});
    window.dispatchEvent(new CustomEvent('aula:quien', { detail: { persona: p, via, ajustes: hechos } }));
    const extra = hechos.length ? ` He puesto ${hechos.length > 1 ? hechos.slice(0, -1).join(', ') + ' y ' + hechos.slice(-1) : hechos[0]}.` : '';
    if (enBienvenida()) { if (extra) aviso(`👋 ${p.nombre}.${extra}`, 7000); }   // Lumi te saluda en su habitación
    else { aviso(`👋 Hola, ${p.nombre}.${extra}`, 7000); decir(`Hola, ${p.nombre}.${extra}`); }
  }

  /* ── 1) Al entrar ─────────────────────────────────────────────────── */
  async function alEntrar() {
    if (ss.get(SH)) return; ss.set(SH, '1');
    if (ls.get(KE) !== '1' || actual()) return;
    let st; try { st = await api('/quien/estado', {}, 5000); } catch (e) { return; }
    if (!st.cara || !st.con_cara) return;
    if (await permiso('camera') === 'denied') return;
    aviso('👁 Mirando quién eres… (la cámara se apaga en unos segundos)');
    let cam = null; let tope = false;
    const reloj = setTimeout(() => { tope = true; if (cam) cam.parar(); aviso(''); }, 8000);   // pase lo que pase, a los 8 s se apaga
    cam = await abrirCamara();
    if (!cam || tope) { if (cam) cam.parar(); clearTimeout(reloj); aviso(''); return; }
    let r = null;
    try {
      for (let i = 0; i < 6 && !(r && r.persona) && !tope; i++) {
        await sleep(i ? 500 : 700);
        const b = await foto(cam.video); if (!b) continue;
        try { r = await api('/identificar/cara', { method: 'POST', body: b }, 6000); } catch (e) { r = null; }
      }
    } finally { clearTimeout(reloj); cam.parar(); aviso(''); }
    if (r && r.persona && !tope) reconocido(r.persona, 'cara');
  }

  /* ── 2) Presentarse ───────────────────────────────────────────────── */
  async function pedirNombre(previo) {
    const r = await pinta({ t: '🙂 ¿Cómo te llamas?', d: 'Escribe tu nombre (o el nombre con el que quieres que te llame).', campo: previo || true,
      botones: [{ id: 'ok', txt: 'Seguir', pri: true }, { id: 'cancelar', txt: 'Cancelar' }] });
    return r.id === 'ok' && r.valor ? r.valor.slice(0, 30) : null;
  }
  async function presentar(nombre) {
    if (carta) return;
    try {
      if (!nombre) { nombre = await pedirNombre(); if (!nombre) return cerrarCarta(); }
      let st = {}; try { st = await api('/quien/estado', {}, 5000); } catch (e) { pinta({ t: 'No puedo guardar nada ahora', d: 'El servidor de la app no responde. Inténtalo dentro de un rato.', botones: [{ id: 'ok', txt: 'Vale', pri: true }] }).then(cerrarCarta); return; }
      let caras = 0; let voces = 0;
      // cara
      if (st.cara) {
        const r0 = pinta({ t: `Hola, ${nombre} 👋`, d: 'Voy a aprender tu cara. Mira a la cámara, sin moverte mucho.', estado: 'Encendiendo la cámara…',
          botones: [{ id: 'sincam', txt: 'Seguir sin cámara' }, { id: 'cancelar', txt: 'Cancelar' }] });
        let parar = false; let cancelar = false; r0.then((id) => { parar = true; if (id === 'cancelar') cancelar = true; });
        const cam = await abrirCamara();
        if (cam && !parar) {
          if (carta) { const vb = carta.querySelector('.aq-vid'); cam.video.className = 'aq-v'; vb.replaceChildren(cam.video); vb.hidden = false; }
          try {
            for (let i = 0; i < 10 && caras < 3 && !parar; i++) {
              await sleep(700); if (parar) break;
              const b = await foto(cam.video); if (!b) continue;
              let r; try { r = await api(`/presentar/cara?nombre=${encodeURIComponent(nombre)}`, { method: 'POST', body: b }, 8000); } catch (e) { estado('No he podido mirar. Lo intento otra vez…'); continue; }
              if (r.ok) { caras++; estado(`✔ Muestra ${caras} de 3`); nombre = r.persona.nombre; continue; }
              if (r.motivo === 'varias caras') { estado('Veo a varias personas: que se quede solo una delante.'); continue; }
              if (r.motivo) { estado('No veo bien tu cara: acércate un poco y mira de frente.'); continue; }
              if (r.conflicto) {
                cam.parar();
                const q = await pinta({ t: '🤔 Te pareces mucho a alguien', d: `Tu cara se parece mucho a la de ${r.conflicto.nombre}. ¿Quién eres?`,
                  botones: [{ id: 'otra', txt: `Soy ${r.conflicto.nombre}`, pri: true }, { id: 'yo', txt: `Soy ${nombre}` }, { id: 'cancelar', txt: 'Cancelar' }] });
                if (q === 'cancelar') return cerrarCarta();
                const quien = q === 'otra' ? r.conflicto.nombre : nombre;
                try { const r2 = await api(`/presentar/cara?nombre=${encodeURIComponent(quien)}&confirmar=true`, { method: 'POST', body: b }, 8000); if (r2.ok) { caras++; nombre = r2.persona.nombre; } } catch (e) { /* */ }
                break;
              }
            }
          } finally { cam.parar(); }
        } else if (cam) cam.parar();
        if (cancelar) return cerrarCarta();
        if (!cam && !parar) estado('No tengo cámara (o no hay permiso): aprenderé solo tu voz, que es menos fiable.');
      }
      // voz
      if (st.voz && await permiso('microphone') !== 'denied') {
        const frase = `Hola Lumi, soy ${nombre} y hoy vamos a aprender mucho.`;
        const r1 = pinta({ t: 'Ahora tu voz 🎤', d: `Cuando veas «Grabando», di en voz alta: «${frase}»`, estado: 'Preparado…',
          botones: [{ id: 'saltar', txt: 'Saltar la voz' }] });
        let saltar = false; r1.then(() => { saltar = true; });
        await decir(`Ahora tu voz. Cuando veas grabando, di en voz alta: ${frase}`);
        await sleep(400);
        if (!saltar) {
          estado('🔴 Grabando… (5 segundos)');
          const wav = await grabar(5000);
          if (wav && !saltar) {
            estado('Escuchando tu voz…');
            try { const r = await api(`/presentar/voz?nombre=${encodeURIComponent(nombre)}`, { method: 'POST', body: wav }, 10000); if (r.ok) voces++; } catch (e) { /* */ }
            await inscribirEnClase(nombre, wav);
          }
        }
      }
      if (!caras && !voces) {
        await pinta({ t: 'No he podido aprenderte 😕', d: 'No he visto tu cara ni he oído tu voz. Comprueba la cámara y el micrófono y vuelve a decir «soy…».', botones: [{ id: 'ok', txt: 'Vale', pri: true }] });
        return cerrarCarta();
      }
      // listo: se guardan tus ajustes de ahora y quedas como quien usa la app
      let persona = null; try { const d = await api('', {}, 5000); persona = (d.personas || []).find((p) => p.nombre && norm(p.nombre) === norm(nombre)); } catch (e) { /* */ }
      if (persona) { ponActual(persona); base = foto0(); guardaAjustes(Object.fromEntries(Object.entries(base).filter(([, v]) => v != null))); }
      const partes = [caras ? `tu cara (${caras} ${caras === 1 ? 'muestra' : 'muestras'})` : '', voces ? 'tu voz' : ''].filter(Boolean).join(' y ');
      const pregunta = ls.get(KE) !== '1' && caras > 0;
      const q = await pinta({ t: `¡Ya te conozco, ${nombre}! 💛`, d: `He aprendido ${partes}. También recordaré tus ajustes (tema, letra, perfil y modo).${pregunta ? ' ¿Quieres que te reconozca cada vez que entres?' : ''}`,
        botones: pregunta ? [{ id: 'si', txt: 'Sí, reconóceme al entrar', pri: true }, { id: 'no', txt: 'No, gracias' }] : [{ id: 'ok', txt: 'Genial', pri: true }] });
      if (q === 'si') ls.set(KE, '1'); else if (q === 'no') ls.set(KE, '0');
      cerrarCarta();
      if (persona) window.dispatchEvent(new CustomEvent('aula:quien', { detail: { persona, via: 'presentacion', ajustes: [] } }));
    } catch (e) { cerrarCarta(); }
  }
  // en la pestaña de clase, la misma frase sirve para «quién habla»: si aún no estás, te inscribe (sin duplicar)
  async function inscribirEnClase(nombre, wav) {
    const st = S(); if (enBienvenida() || !st || !st.diarAvailable || !Array.isArray(st.speakers)) return;
    if (st.speakers.some((s) => norm(s.name) === norm(nombre))) return;
    try {
      const fd = new FormData(); fd.append('name', nombre); fd.append('wav', wav, 'voz.wav');
      const r = await fetch('/speakers/enroll', { method: 'POST', body: fd });
      if (r.ok && fn('loadSpeakers')) await window.loadSpeakers();
    } catch (e) { /* */ }
  }

  /* ── 3) ¿Quién soy? ───────────────────────────────────────────────── */
  async function quienSoy() {
    if (carta) return;
    try {
      let st = {}; try { st = await api('/quien/estado', {}, 5000); } catch (e) { /* */ }
      if (!st.conocidas) {
        const q = await pinta({ t: 'Todavía no conozco a nadie', d: '¿Quieres presentarte? Así podré reconocerte.', botones: [{ id: 'si', txt: 'Sí, presentarme', pri: true }, { id: 'no', txt: 'Ahora no' }] });
        cerrarCarta(); if (q === 'si') presentar(null); return;
      }
      let r = null;
      if (st.cara && st.con_cara) {
        const r0 = pinta({ t: '👁 Déjame verte…', d: 'Mira a la cámara un momento.', estado: 'Encendiendo la cámara…', botones: [{ id: 'cancelar', txt: 'Cancelar' }] });
        let parar = false; r0.then(() => { parar = true; });
        const cam = await abrirCamara();
        if (cam) {
          if (carta) { const vb = carta.querySelector('.aq-vid'); cam.video.className = 'aq-v'; vb.replaceChildren(cam.video); vb.hidden = false; }
          try {
            for (let i = 0; i < 6 && !(r && r.persona) && !parar; i++) {
              await sleep(600); const b = await foto(cam.video); if (!b) continue;
              try { r = await api('/identificar/cara', { method: 'POST', body: b }, 6000); } catch (e) { r = null; }
              estado(r && r.motivo ? 'No veo bien tu cara…' : 'Mirando…');
            }
          } finally { cam.parar(); }
        }
        if (parar) return cerrarCarta();
      }
      if (!(r && r.persona) && st.voz && st.con_voz) {
        const r1 = pinta({ t: 'Ahora por la voz 🎤', d: 'Di una frase en voz alta, la que quieras. (Por la voz me equivoco más que por la cara).', estado: '🔴 Grabando… (4 segundos)', botones: [{ id: 'cancelar', txt: 'Cancelar' }], hablar: false });
        let parar = false; r1.then(() => { parar = true; });
        await decir('Ahora por la voz. Di una frase en voz alta.');
        const wav = await grabar(4000);
        if (parar) return cerrarCarta();
        if (wav) { try { r = await api('/identificar/voz', { method: 'POST', body: wav }, 8000); } catch (e) { r = null; } }
      }
      if (r && r.persona) {
        const p = r.persona;
        if (r.seguro) { reconocido(p, r.via); await pinta({ t: `¡Eres ${p.nombre}! 😊`, d: 'Estoy muy segura: te he reconocido por la cara.', botones: [{ id: 'ok', txt: 'Genial', pri: true }] }); return cerrarCarta(); }
        const q = await pinta({ t: `¿Eres ${p.nombre}?`, d: r.via === 'voz' ? `Por la voz creo que eres ${p.nombre}, pero la voz es menos fiable. ¿Es así?` : `Creo que eres ${p.nombre}. ¿Es así?`,
          botones: [{ id: 'si', txt: `Sí, soy ${p.nombre}`, pri: true }, { id: 'no', txt: 'No' }] });
        cerrarCarta();
        if (q === 'si') reconocido(p, r.via);
        else { const q2 = await pinta({ t: 'Perdona 😅', d: '¿Quieres presentarte para que no me vuelva a equivocar?', botones: [{ id: 'si', txt: 'Sí, presentarme', pri: true }, { id: 'no', txt: 'Ahora no' }] }); cerrarCarta(); if (q2 === 'si') presentar(null); }
        return;
      }
      const q = await pinta({ t: 'No te reconozco 🤔', d: 'Puede que no te conozca todavía, o que no te vea bien. ¿Quieres presentarte?', botones: [{ id: 'si', txt: 'Sí, presentarme', pri: true }, { id: 'no', txt: 'Ahora no' }] });
      cerrarCarta(); if (q === 'si') presentar(null);
    } catch (e) { cerrarCarta(); }
  }

  /* ── 4) Olvídame ──────────────────────────────────────────────────── */
  async function olvidar() {
    if (carta) return;
    const a = actual();
    if (!a) {
      await pinta({ t: 'Primero tengo que saber quién eres', d: 'Di «¿quién soy?» para que te reconozca y después «olvídame».', botones: [{ id: 'ok', txt: 'Vale', pri: true }] });
      return cerrarCarta();
    }
    const q = await pinta({ t: `¿Te olvido, ${a.nombre}?`, d: 'Borraré tu cara, tu voz y tus ajustes de este ordenador. No se puede deshacer.', botones: [{ id: 'si', txt: 'Sí, olvídame' }, { id: 'no', txt: 'No, déjalo', pri: true }] });
    if (q === 'si') {
      try { await api(`/${a.id}`, { method: 'DELETE' }); ponActual(null); base = null; await pinta({ t: 'Hecho', d: `Ya no guardo nada de ${a.nombre}.`, botones: [{ id: 'ok', txt: 'Vale', pri: true }] }); }
      catch (e) { await pinta({ t: 'No he podido borrarlo', d: 'Inténtalo dentro de un rato.', botones: [{ id: 'ok', txt: 'Vale', pri: true }] }); }
    }
    cerrarCarta();
  }

  /* ── Estilos (AAA, como el modo fácil) ────────────────────────────── */
  const CSS = `
#aula-quien{position:fixed;inset:0;z-index:2147483350;display:grid;place-items:center;background:rgba(0,0,0,.72);padding:1rem;box-sizing:border-box;
  font:500 20px/1.45 "Segoe UI Variable Text","Inter",system-ui,-apple-system,"Segoe UI",Arial,sans-serif;--aq-bg:#000;--aq-fg:#fff;--aq-pri:#FFD60A;--aq-pri-fg:#000;--aq-borde:#fff;--aq-foco:#00E5FF}
html:has(body[data-theme=light]) #aula-quien{--aq-bg:#fff;--aq-fg:#000;--aq-pri:#0033A0;--aq-pri-fg:#fff;--aq-borde:#000;--aq-foco:#C2007A}
html[data-aula-profile=vision] #aula-quien{font-size:26px}
html[data-aula-profile=dislexia] #aula-quien *{font-family:Verdana,Tahoma,Arial,sans-serif!important;letter-spacing:.04em}
#aula-quien .aq-caja{background:var(--aq-bg);color:var(--aq-fg);border:4px solid var(--aq-borde);border-radius:1em;padding:1.1em 1.3em;max-width:38em;width:100%;max-height:92vh;overflow:auto;box-sizing:border-box}
#aula-quien h2{font-size:1.6em;margin:0 0 .3em;line-height:1.2}
#aula-quien .aq-txt{font-size:1.1em;margin:0 0 .5em}
#aula-quien .aq-estado{font-weight:700;min-height:1.4em;margin:.3em 0}
#aula-quien .aq-vid{display:flex;justify-content:center;margin:.4em 0}
#aula-quien .aq-v{width:min(100%,20em);border-radius:.8em;border:3px solid var(--aq-borde);transform:scaleX(-1)}
#aula-quien .aq-campo label{display:flex;flex-direction:column;gap:.3em;font-weight:700}
#aula-quien .aq-campo input{font:inherit;font-size:1.2em;padding:.4em .6em;border-radius:.5em;border:3px solid var(--aq-borde);background:var(--aq-bg);color:var(--aq-fg)}
#aula-quien .aq-btns{display:flex;flex-wrap:wrap;gap:.6em;margin-top:.6em}
#aula-quien button{font:inherit;font-weight:800;font-size:1.05em;min-height:2.8em;padding:.4em 1em;border-radius:.7em;cursor:pointer;white-space:normal!important}
#aula-quien .aq-pri{background:var(--aq-pri);color:var(--aq-pri-fg);border:3px solid var(--aq-pri)}
#aula-quien .aq-sec{background:var(--aq-bg);color:var(--aq-fg);border:3px solid var(--aq-borde)}
#aula-quien :focus-visible,#aula-quien button:focus{outline:5px solid var(--aq-foco)!important;outline-offset:3px}
#aula-quien .aq-priv{font-size:.85em;margin:.8em 0 0;opacity:1}
#aula-quien-aviso{position:fixed;top:.7rem;left:50%;transform:translateX(-50%);z-index:2147483360;background:#000;color:#fff;border:3px solid #FFD60A;border-radius:999px;
  padding:.45rem 1.1rem;font:700 17px/1.3 system-ui,"Segoe UI",Arial,sans-serif;max-width:92vw;text-align:center;box-shadow:0 6px 20px rgba(0,0,0,.35)}
@media (forced-colors:active){#aula-quien .aq-caja,#aula-quien button,#aula-quien-aviso{border:3px solid CanvasText}}`;

  function pruebas() {
    const casos = [
      ['soy Ana', 'presentar', 'Ana'], ['me llamo Fernando', 'presentar', 'Fernando'], ['mi nombre es María José', 'presentar', 'María José'],
      ['hola Lumi soy Pedro', 'presentar', 'Pedro'], ['Lumi, me llamo Lucía', 'presentar', 'Lucía'], ['puedes llamarme Toni', 'presentar', 'Toni'],
      ['buenos días, soy Carmen', 'presentar', 'Carmen'], ['me presento: soy Íñigo', 'presentar', 'Íñigo'], ['quiero presentarme', 'presentar', null],
      ['aprende mi cara', 'presentar', null], ['¿quién soy?', 'quien'], ['¿me reconoces?', 'quien'], ['¿sabes quién soy?', 'quien'],
      ['olvídame', 'olvidar'], ['reconóceme al entrar', 'entrar'], ['deja de reconocerme', 'entrar'],
    ];
    const nada = ['soy de Madrid', 'soy el profe', 'soy nuevo aquí', 'soy profesora de lengua', 'yo soy así', 'me llamo la atención a mí mismo', 'la fotosíntesis es importante', 'soy muy feliz', 'soy yo'];
    let bien = 0; const mal = [];
    casos.forEach(([f, acc, nom]) => { const q = entender(f); if (q && q.acc === acc && (nom === undefined || q.nombre === nom)) bien++; else mal.push(f); });
    let falsos = 0; nada.forEach((f) => { if (entender(f)) { falsos++; mal.push('✖ ' + f); } });
    const clase = oir('soy Ana', { origen: 'voz', sesionActiva: true }) === null;
    return { entiende: `${bien}/${casos.length}`, falsos, mal, enClaseHaceFaltaLumi: clase };
  }

  const estilo = document.createElement('style'); estilo.id = 'aula-quien-css'; estilo.textContent = CSS; document.head.append(estilo);
  window.AulaQuien = { oir, entender, presentar, quienSoy, olvidar, alEntrar, actual, aplicar, ajustes: foto0, pruebas };
  const arranca = () => setTimeout(() => { alEntrar().catch(() => {}); }, 900);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arranca); else arranca();
}());
