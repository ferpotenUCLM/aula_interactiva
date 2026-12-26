/* Modo Fácil de la pestaña «Dar clase» (spec 032).
 * Una sola cosa cada vez, botones grandes, letra enorme, todo leído en voz alta (salvo perfil sordera),
 * teclado (Intro/Espacio, 1-2-3), voz («sí», «no», «empezar», «terminar», «repite»…) y lo difícil automatizado.
 * Spec 041: mientras una acción trabaja, todo lo demás espera (⏳); cada pantalla nueva ignora 1,5 s lo que llegue, la
 * tecla mantenida no se repite y la misma orden de voz dos veces seguidas cuenta una (dos micrófonos la oyen). La voz
 * entiende frases: «la uno», «opción dos», «la de abajo», el nombre del botón aunque no sea exacto… y si duda, pregunta.
 * Es una capa aparte: maneja la app con sus mismas funciones y botones, y al salir todo queda como estaba.
 * Spec 048: con la clase grabándose, la voz solo cuenta si empieza por «Lumi» (el micrófono oye la clase o el vídeo).
 * API: window.AulaFacil.{abrir, cerrar, activo, oir, paso, pruebas}
 */
(function () {
  'use strict';
  if (window.AulaFacil) return;

  const K = 'aula.facil';
  const raiz = document.documentElement;
  const $ = (id) => document.getElementById(id);
  const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const S = () => { try { return typeof state !== 'undefined' ? state : null; } catch (e) { return null; } };   // eslint-disable-line no-undef
  const fn = (n) => { try { return typeof window[n] === 'function' ? window[n] : null; } catch (e) { return null; } };
  const perfil = () => raiz.getAttribute('data-aula-profile') || 'ninguno';
  const mudo = () => perfil() === 'sordera' || localStorage.getItem('aula.assistant.mute') === '1' || !('speechSynthesis' in window);
  const corto = () => perfil() === 'cognitiva';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // el resumen llega con formato (negritas, tablas, títulos): aquí se lee como texto llano
  const llano = (t) => String(t || '').split('📑')[0]
    .replace(/^\s*\|?[\s:|-]+\|?\s*$/gm, '')
    .replace(/^\s*\|(.+)\|\s*$/gm, (m, c) => c.split('|').map((x) => x.trim()).filter(Boolean).join(' — '))
    .replace(/^#{1,6}\s*/gm, '').replace(/\*\*|__|`/g, '').replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  // V('si', 'empez*', 'empiez*'): «empez*» vale para empezar, empieza, empezamos…; las palabras cortas, solo enteras
  const V = (...ws) => { const anc = ws[0] === '^'; if (anc) ws = ws.slice(1);
    return new RegExp((anc ? '^' : '\\b') + '(' + ws.map((w) => (w.endsWith('*') ? w.slice(0, -1) + '\\w*' : w)).join('|') + ')\\b'); };

  let ui = null; let paso = null; let gen = 0; let quieto = 0; let recordado = false; let reloj = null; let inicio = 0;
  let leyendo = false; let paramos = false; let ultimaFrase = ''; let foco0 = null;
  // spec 041: cerrojo. `ocupado` mientras una acción trabaja; `calmaHasta` tras cambiar de pantalla; `pendiente` = «¿quieres decir…?»
  let ocupado = false; let ocupadoEl = null; let calmaHasta = 0; let pendiente = null; let ultVoz = { t: '', at: 0 }; let avisoOcupado = 0;
  const CALMA = 1500, REPETIDA = 3000;

  /* ── Voz de la guía ─────────────────────────────────────────────────── */
  function callar() { try { speechSynthesis.cancel(); } catch (e) { /* */ } window.__aulaAssistantSpeaking = false; leyendo = false; }
  function decir(texto) {
    return new Promise((res) => {
      if (mudo() || !texto) { res(); return; }
      try {
        speechSynthesis.cancel();
        const trozos = String(texto).replace(/[«»]/g, '').match(/[^.!?]+[.!?]*/g) || [texto];
        const voz = speechSynthesis.getVoices().filter((v) => /^es/i.test(v.lang)).sort((a, b) => (/es-es/i.test(b.lang) - /es-es/i.test(a.lang)))[0];
        window.__aulaAssistantSpeaking = true;
        let hecho = false;
        const fin = () => { if (hecho) return; hecho = true; window.__aulaAssistantSpeaking = false; window.__aulaAssistantLastSpeech = Date.now(); res(); };
        trozos.forEach((t, i) => {
          const u = new SpeechSynthesisUtterance(t.trim()); u.lang = 'es-ES'; u.rate = perfil() === 'cognitiva' ? 0.85 : 0.92; if (voz) u.voice = voz;
          if (i === trozos.length - 1) { u.onend = fin; u.onerror = fin; }
          speechSynthesis.speak(u);
        });
        setTimeout(fin, 4000 + String(texto).length * 90);
      } catch (e) { res(); }
    });
  }

  /* ── Las pantallas, de una en una ───────────────────────────────────── */
  // b: botones. tipo pri (el que toca), sec, peligro. voz: qué palabras lo pulsan.
  const PASOS = {
    inicio: () => ({
      n: 1, t: '¿Dónde es la clase?',
      d: corto() ? 'Elige una.' : 'Vamos a guardar tu clase paso a paso. Primero dime dónde es.',
      b: [
        { i: '🎤', t: 'Aquí, en el aula', tipo: 'pri', voz: V('aqui', 'aula', 'sala', 'presencial*', 'microfono*', 'micro*', 'primer*', 'uno', 'clase', 'en persona', 'en directo'), sin: 'aqui aula clase sala presencial micro microfono persona directo', hacer: () => elegirSitio('mic') },
        { i: '🖥️', t: 'En el ordenador (un vídeo)', tipo: 'sec', voz: V('ordenador*', 'video*', 'pantalla*', 'youtube*', 'online*', 'internet*', 'segund*', 'dos', 'computador*', 'portatil*', 'pestana*', 'pc'), sin: 'ordenador computadora portatil video pantalla youtube internet online pestana pc', hacer: () => elegirSitio('screen') },
      ],
    }),
    empezar: () => ({
      n: 1, t: 'Pulsa el botón para empezar',
      d: corto() ? 'Pulsa «Empezar a escuchar».' : (S() && S().flavor && $('selSource') && $('selSource').value === 'screen'
        ? 'Cuando pulses, el navegador te preguntará qué pestaña escuchar. Elige la del vídeo y pulsa «Compartir».'
        : 'Cuando pulses, empezaré a escuchar y a escribir todo lo que se diga en la clase.'),
      b: [
        { i: '▶️', t: 'Empezar a escuchar', tipo: 'pri', voz: V('empez*', 'empiez*', 'comienz*', 'comenz*', 'inici*', 'escucha*', 'graba*', 'si', 'vale', 'venga*', 'adelante*', 'ya', 'arranca*', 'dale', 'vamos'), sin: 'empezar escuchar grabar comenzar iniciar arrancar', hacer: empezar },
        { i: '◀️', t: 'Volver', tipo: 'sec', voz: V('volver*', 'vuelve*', 'atras*', 'no', 'regres*', 'anterior'), sin: 'volver atras regresar anterior', hacer: () => ir('inicio') },
      ],
    }),
    escuchando: () => ({
      n: 2, t: '● Estoy escuchando la clase', cls: 'af-rec', vivo: true,
      d: corto() ? 'Cuando acabe la clase, pulsa «Terminar».' : 'Todo lo que se dice aparece aquí abajo. Cuando acabe la clase, pulsa «Terminar».',
      b: [
        { i: '⏹️', t: 'Terminar la clase', tipo: 'pri', voz: V('termin*', 'acab*', 'fin', 'ya esta', 'hemos acabado', 'para de escuchar', 'stop'), hacer: () => ir('terminar') },
        { i: '⏸️', t: 'Pausa', tipo: 'sec', voz: V('pausa*', 'espera*', 'un momento', 'para un momento'), hacer: pausar },
      ],
    }),
    pausa: () => ({
      n: 2, t: '⏸️ En pausa', cls: 'af-pausa', vivo: true,
      d: 'No estoy escuchando. Pulsa «Seguir escuchando» cuando quieras.',
      b: [
        { i: '▶️', t: 'Seguir escuchando', tipo: 'pri', voz: V('segu*', 'continu*', 'reanud*', 'sigue*', 'vale', 'si', 'venga*'), hacer: seguir },
        { i: '⏹️', t: 'Terminar la clase', tipo: 'sec', voz: V('termin*', 'acab*', 'fin'), hacer: () => ir('terminar') },
      ],
    }),
    terminar: () => ({
      n: 2, t: '¿Terminamos la clase?',
      d: 'Si dices que sí, dejo de escuchar y preparo el resumen.',
      b: [
        { i: '✔️', t: 'Sí, terminar', tipo: 'pri', voz: V('^', 'si', 'vale', 'claro', 'termin*', 'acab*', 'venga*', 'de acuerdo'), hacer: terminar },
        { i: '↩️', t: 'No, seguir escuchando', tipo: 'sec', voz: V('^', 'no', 'segu*', 'continu*'), hacer: () => ir(S() && S().session.paused ? 'pausa' : 'escuchando') },
      ],
    }),
    preparando: () => ({ n: 3, t: '⏳ Estoy preparando el resumen', d: 'Espera un momento, por favor. No hace falta pulsar nada.', b: [], espera: true }),
    resumen: () => ({
      n: 3, t: 'Este es el resumen de tu clase', resumen: true,
      d: corto() ? 'Puedes escucharlo o guardarlo.' : 'Puedes escucharlo, copiarlo, o guardarlo y acabar.',
      b: [
        { i: '✔️', t: 'Guardar y acabar', tipo: 'pri', voz: V('guard*', 'acab*', 'termin*', 'fin'), hacer: () => ir('guardar') },
        { i: '🔊', t: 'Escuchar el resumen', id: 'leer', tipo: 'sec', voz: V('escuch*', 'lee', 'leelo*', 'leer', 'oir', 'para de leer', 'calla*'), sin: 'escuchar leer oir', hacer: leerResumen, sinVoz: true, libre: true },
        { i: '📋', t: 'Copiar el resumen', tipo: 'sec', voz: V('copi*'), hacer: copiar, libre: true },
      ],
    }),
    guardar: () => ({
      n: 4, t: '¿Guardamos la clase y acabamos?',
      d: 'Se guardará todo lo de esta clase para que puedas repasarlo después.',
      b: [
        { i: '✔️', t: 'Sí, guardar', tipo: 'pri', voz: V('^', 'si', 'vale', 'claro', 'guard*', 'venga*', 'de acuerdo'), hacer: guardar },
        { i: '↩️', t: 'No, volver al resumen', tipo: 'sec', voz: V('^', 'no', 'volver*', 'atras*'), hacer: () => ir('resumen') },
      ],
    }),
    listo: () => ({
      n: 4, t: '🎉 ¡Listo! Tu clase está guardada', cls: 'af-ok',
      d: 'Lo has hecho muy bien. Puedes empezar otra clase o salir.',
      b: [
        { i: '▶️', t: 'Empezar otra clase', tipo: 'pri', voz: V('otra*', 'empez*', 'empiez*', 'nueva*', 'si'), hacer: () => ir('inicio') },
        { i: '🚪', t: 'Salir del modo fácil', tipo: 'sec', voz: V('salir*', 'sal', 'no', 'adios*'), hacer: () => cerrar() },
      ],
    }),
    vacio: () => ({
      n: 3, t: 'No he oído nada en esta clase',
      d: 'Puede que el micrófono no captara la voz. Vamos a intentarlo otra vez.',
      b: [
        { i: '🔁', t: 'Volver a empezar', tipo: 'pri', voz: V('volver*', 'otra*', 'empez*', 'empiez*', 'si'), hacer: () => ir('empezar') },
        { i: '🚪', t: 'Salir del modo fácil', tipo: 'sec', voz: V('salir*', 'no'), hacer: () => cerrar() },
      ],
    }),
    problema: (info) => ({
      n: 1, t: '⚠️ ' + (info && info.t || 'Algo no ha funcionado'), cls: 'af-aviso',
      d: (info && info.d) || 'No te preocupes. Vamos a intentarlo otra vez.',
      b: [
        { i: '🔁', t: 'Probar otra vez', tipo: 'pri', voz: V('probar*', 'otra*', 'si', 'vale', 'intent*'), hacer: () => ir((info && info.volver) || 'empezar') },
        { i: '🏠', t: 'Volver al principio', tipo: 'sec', voz: V('principio*', 'inicio*', 'volver*', 'no'), hacer: () => ir('inicio') },
      ],
    }),
  };

  /* ── Lo que hace cada botón (con las funciones reales de la app) ────── */
  function marca(id, on) { const el = $(id); if (el && el.checked !== on) el.click(); }
  function elegirSitio(v) {
    const sel = $('selSource');
    if (sel && sel.value !== v) { sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    // automatizo los ajustes: con vídeo, fotos solo cuando cambia la diapositiva; en el aula, sin fotos automáticas
    marca('chkDiarize', true); marca('chkAutoTTS', false);
    const ev = $('selFrameEvery');
    if (v === 'screen') { if (ev && ev.querySelector('option[value="change"]')) { ev.value = 'change'; ev.dispatchEvent(new Event('change', { bubbles: true })); } marca('chkAutoFrame', true); }
    else marca('chkAutoFrame', false);
    ir('empezar');
  }
  async function empezar() {
    const st = S(); const go = fn('startSession');
    if (!st || !go) return ir('problema', { t: 'No encuentro la pantalla de clase', d: 'Sal del modo fácil y vuelve a entrar.', volver: 'inicio' });
    if (st.session.active) return ir('escuchando');
    await decir(corto() ? 'Empiezo a escuchar.' : 'Muy bien. Empiezo a escuchar la clase. Cuando acabe, pulsa Terminar.');
    paramos = false;
    try { await go(); } catch (e) { /* lo detecta el vigilante */ }
    await sleep(600);
    if (st.session.active) { inicio = Date.now(); ultimaFrase = ''; ir('escuchando', null, true); }
    else ir('problema', explicaError());
  }
  function pausar() { const f = fn('pauseSession'); if (f) f(); ir('pausa'); }
  function seguir() { const f = fn('resumeSession'); if (f) f(); ir('escuchando', null, true); }
  async function terminar() {
    const st = S(); paramos = true;
    const stop = fn('stopSession'); if (stop) stop();
    ir('preparando');
    await sleep(800);
    const hay = st && st.entries.some((e) => e.kind !== 'fusion' && String(e.text || '').trim());
    if (!hay) return ir('vacio');
    const f = fn('fuse');
    // en modo fácil el resumen se pide corto y sencillo («solo lo esencial»), sin cambiar el modo elegido en la app
    const f0 = st.flavor; if (st.flavors && st.flavors.some((x) => x.id === 'resumen')) st.flavor = 'resumen';
    try { if (f) await f(); } catch (e) { /* */ } finally { st.flavor = f0; }
    if (st && String(st.summaryText || '').trim()) ir('resumen');
    else ir('problema', { t: 'No he podido hacer el resumen', d: 'Puede que falle la conexión. Pulsa «Probar otra vez».', volver: 'terminarOtraVez' });
  }
  async function leerResumen() {
    const b = ui && ui.querySelector('[data-id="leer"]');
    if (leyendo) { callar(); if (b) b.querySelector('.af-bt').textContent = 'Escuchar el resumen'; return; }
    const st = S(); const txt = st ? llano(st.summaryText).replace(/•/g, '').replace(/ — /g, ', ') : '';
    if (!txt.trim()) return;
    leyendo = true; if (b) b.querySelector('.af-bt').textContent = 'Parar de leer';
    await decir(txt.slice(0, 3000));
    leyendo = false; if (b && document.contains(b)) b.querySelector('.af-bt').textContent = 'Escuchar el resumen';
  }
  async function copiar() {
    const st = S(); const txt = st ? llano(st.summaryText) : '';
    let ok = false;
    try { await navigator.clipboard.writeText(txt); ok = true; } catch (e) { const b = $('btnCopy'); if (b) { b.click(); ok = true; } }
    avisa(ok ? '✔ Copiado. Ya puedes pegarlo donde quieras.' : 'No he podido copiarlo.');
  }
  async function guardar() {
    const f = fn('endClass');
    ir('preparando', null, false, { t: '⏳ Guardando la clase', d: 'Un momento, por favor.' });
    const c0 = window.confirm; window.confirm = () => true;          // la pregunta ya la he hecho yo, en grande
    try { if (f) await f(); } catch (e) { /* */ } finally { window.confirm = c0; }
    const st0 = $('status');
    if (st0 && /error/i.test(st0.textContent)) ir('problema', { t: 'No he podido guardar la clase', d: 'Pulsa «Probar otra vez». Si sigue fallando, avisa a quien te ayude con el ordenador.', volver: 'guardar' });
    else ir('listo');
  }
  function explicaError() {
    const t = norm(($('status') || {}).textContent || '');
    if (/(permis|denied|notallowed|not allowed|denegad|microfono)/.test(t)) {
      return { t: 'Necesito permiso para usar el micrófono', d: 'Arriba, junto a la dirección de la página, pulsa el dibujo del micrófono y elige «Permitir». Después pulsa «Probar otra vez».' };
    }
    if (/(not found|notfound|no se encontr|could not start|notreadable)/.test(t)) {
      return { t: 'No encuentro ningún micrófono', d: 'Comprueba que el micrófono está conectado y encendido, y pulsa «Probar otra vez».' };
    }
    if (/(pestana|compart|pantalla)/.test(t)) return { t: 'No has elegido la pestaña', d: 'Cuando el navegador pregunte, elige la pestaña del vídeo y pulsa «Compartir».' };
    return { t: 'No he podido empezar a escuchar', d: 'Comprueba que el micrófono está conectado y pulsa «Probar otra vez».' };
  }
  function avisa(msg) {
    if (!ui) return;
    const a = ui.querySelector('.af-nota'); a.textContent = msg; a.hidden = false;
    ui.querySelector('.af-live').textContent = msg;
    decir(msg);
    clearTimeout(avisa.t); avisa.t = setTimeout(() => { a.hidden = true; }, 6000);
  }

  /* ── Pintar una pantalla ────────────────────────────────────────────── */
  function ir(id, info, silencio, extra) {
    if (id === 'terminarOtraVez') { terminar(); return; }
    if (!ui) return;
    gen++; const g = gen; paso = id; quieto = Date.now(); recordado = false;
    calmaHasta = Date.now() + CALMA; pendiente = null;          // spec 041: lo que llegue justo ahora era para la pantalla de antes
    if (!leyendo || id !== 'resumen') callar();
    const p = Object.assign(PASOS[id](info), extra || {});
    ui.className = 'af-' + id + (p.cls ? ' ' + p.cls : '');
    ui.querySelector('.af-paso').textContent = `Paso ${p.n} de 4`;
    ui.querySelectorAll('.af-dots i').forEach((d, i) => d.classList.toggle('on', i < p.n));
    const h = ui.querySelector('.af-t'); h.textContent = p.t;
    ui.querySelector('.af-txt').textContent = p.d;
    ui.querySelector('.af-nota').hidden = true;
    // cuerpo: subtítulos en vivo o el resumen
    const cu = ui.querySelector('.af-cuerpo'); cu.replaceChildren(); cu.hidden = true;
    if (p.vivo) {
      cu.hidden = false;
      cu.innerHTML = (corto() ? '' : '<p class="af-reloj" aria-hidden="true"></p>') + '<div class="af-sub"><span class="af-quien"></span><span class="af-frase">Aún no se ha dicho nada.</span></div>';
    }
    if (p.resumen) {
      const st = S(); cu.hidden = false;
      const box = document.createElement('div'); box.className = 'af-res'; box.tabIndex = 0; box.setAttribute('aria-label', 'Resumen de la clase');
      box.textContent = st ? llano(st.summaryText) : '';
      cu.append(box);
    }
    if (p.espera) { cu.hidden = false; cu.innerHTML = '<div class="af-espera" role="progressbar" aria-label="Preparando"><i></i><i></i><i></i></div>'; }
    // botones
    const bs = ui.querySelector('.af-btns'); bs.replaceChildren();
    p.b.filter((b) => !(b.sinVoz && mudo())).forEach((b, i) => {
      const el = document.createElement('button'); el.type = 'button'; el.className = 'af-b af-' + b.tipo;
      if (b.id) el.dataset.id = b.id;
      el.innerHTML = '<span class="af-num" aria-hidden="true"></span><span class="af-ic" aria-hidden="true"></span><span class="af-bt"></span>';
      el.querySelector('.af-num').textContent = String(i + 1); el.querySelector('.af-ic').textContent = b.i; el.querySelector('.af-bt').textContent = b.t;
      el.setAttribute('aria-keyshortcuts', String(i + 1));
      el.onclick = () => { quieto = Date.now(); if (el.disabled) return; accion(b, el); };
      if (ocupado && !b.libre) el.setAttribute('aria-disabled', 'true');
      el._voz = b.voz; el._b = b; bs.append(el);
    });
    // destello: un cambio de pantalla se ve aunque no se oiga
    ui.classList.add('af-flash'); setTimeout(() => ui && ui.classList.remove('af-flash'), 450);
    const live = ui.querySelector('.af-live'); live.textContent = '';
    setTimeout(() => { if (g === gen && ui) live.textContent = `${p.t}. ${p.d} ${opciones(p)}`; }, 60);
    const prim = bs.querySelector('.af-pri') || bs.querySelector('button');
    setTimeout(() => { if (g !== gen || !ui) return; (prim || h).focus({ preventScroll: false }); }, 30);
    if (!silencio && !p.vivo) setTimeout(() => { if (g === gen) decir(`${p.t}. ${p.d} ${opciones(p)}`); }, 120);
  }
  /* ── Spec 041: el cerrojo ───────────────────────────────────────────── */
  /** Pulsa un botón de verdad, pero solo uno cada vez: mientras trabaja, lo demás espera. */
  async function accion(b, el) {
    if (b.libre) { await b.hacer(); return; }                  // leer / copiar: se pueden parar o repetir
    if (ocupado) { avisaOcupado(); return; }
    if (Date.now() < calmaHasta) return;                       // la pantalla acaba de cambiar
    ocupado = true; ocupadoEl = el; pintaOcupado(true);
    try { await b.hacer(); } catch (e) { console.error('[AulaFacil]', e); }
    finally { ocupado = false; pintaOcupado(false); ocupadoEl = null; }
  }
  function pintaOcupado(on) {
    if (!ui) return;
    ui.classList.toggle('af-ocupado', on); ui.setAttribute('aria-busy', String(on));
    ui.querySelectorAll('.af-btns button').forEach((x) => { if (x._b && x._b.libre) return; if (on) x.setAttribute('aria-disabled', 'true'); else x.removeAttribute('aria-disabled'); });
    const el = ocupadoEl; const bt = el && document.contains(el) && el.querySelector('.af-bt');
    if (bt && on) { el.dataset.t0 = bt.textContent; bt.textContent = '⏳ Un momento…'; }
    if (bt && !on && el.dataset.t0) { bt.textContent = el.dataset.t0; delete el.dataset.t0; }
    if (on) { const l = ui.querySelector('.af-live'); if (l) l.textContent = 'Un momento, por favor.'; }
  }
  function avisaOcupado() {
    if (!ui || Date.now() - avisoOcupado < 4000) return;
    avisoOcupado = Date.now();
    const a = ui.querySelector('.af-nota'); a.textContent = '⏳ Un momento, estoy en ello. Enseguida podrás seguir.'; a.hidden = false;
    clearTimeout(avisa.t); avisa.t = setTimeout(() => { a.hidden = true; }, 4000);
  }

  /* ── Spec 041: entender lo que dices ────────────────────────────────── */
  const NUMEROS = [/^(1|uno|un|una|u no|primer|primero|primera|arriba)$/, /^(2|dos|segundo|segunda)$/, /^(3|tres|tercero|tercera)$/];
  const RELLENO = /\b(por favor|dale a|el|la|lo|al|a|de|del|boton|opcion|numero|pulsa|pulsar|pulso|dale|elijo|elige|escojo|escoge|quiero|prefiero|vale|pues|marca|toca|pon|eh|modo|esa|ese|esta|este|venga)\b/g;
  /** «la uno», «opción dos», «pulsa la segunda», «la de abajo» → índice del botón (o -1). */
  function numeroDe(t, total) {
    if (/\b(ultim\w*|abajo)\b/.test(t) && !/\b(primer\w*|uno|dos|tres)\b/.test(t)) return total - 1;
    const r = t.replace(RELLENO, ' ').replace(/\s+/g, ' ').trim();
    for (let i = 0; i < NUMEROS.length && i < total; i++) if (NUMEROS[i].test(r)) return i;
    return -1;
  }
  const VACIAS = new Set('el la lo los las un una unos unas de del al en y o que con por para mi me te se es esta este eso ya quiero pues vale bueno lumi'.split(' '));
  const palabras = (t) => norm(t).split(' ').filter((w) => w.length > 2 && !VACIAS.has(w));
  function distancia(a, b) {
    if (Math.abs(a.length - b.length) > 1) return 2;
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    const r1 = a.slice(i + 1), r2 = b.slice(i + 1);
    return a.slice(i) === b.slice(i) ? 0 : (r1 === r2 || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i)) ? 1 : 2;
  }
  /** Misma raíz (empezar / empieza no, pero grabar / grabación sí) o una letra de diferencia (lo que el micro oye mal). */
  const parecida = (a, b) => a === b || (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5)) || (a.length >= 4 && b.length >= 4 && distancia(a, b) <= 1);
  /** Elige el botón por lo que has dicho → { i, seguro } o null. Botones: [{ t, voz, sin }]. */
  function elegirPorVoz(t, bs) {
    if (!bs.length) return null;
    const n = numeroDe(t, bs.length);
    if (n >= 0) return { i: n, seguro: true };
    const exactos = bs.map((b, i) => (b.voz && b.voz.test(t) ? i : -1)).filter((i) => i >= 0);
    if (exactos.length) return { i: exactos[0], seguro: true };
    const dichas = palabras(t); if (!dichas.length) return null;
    const notas = bs.map((b, i) => {
      const suyas = palabras(`${b.t} ${b.sin || ''}`);
      const hits = dichas.filter((w) => suyas.some((x) => parecida(w, x))).length;
      return { i, hits, nota: hits / dichas.length };
    }).sort((a, b) => b.nota - a.nota || b.hits - a.hits);
    const [m, s2] = notas;
    if (!m.hits || (s2 && s2.nota === m.nota && s2.hits === m.hits)) return null;   // nada, o empate: no adivino
    if (m.hits >= 2 || m.nota >= 0.67) return { i: m.i, seguro: true };
    if (m.nota >= 0.34) return { i: m.i, seguro: false };
    return null;
  }
  /** ¿La misma frase otra vez, enseguida? (la oyen dos micrófonos, o el reconocedor la repite) */
  function repetida(t) {
    const r = t === ultVoz.t && Date.now() - ultVoz.at < REPETIDA;
    ultVoz = { t, at: Date.now() };
    return r;
  }
  function opciones(p) {
    const bs = p.b.filter((b) => !(b.sinVoz && mudo()));
    if (!bs.length || corto()) return '';
    return bs.map((b, i) => (i === 0 ? `Para «${b.t}», pulsa Intro o di «uno».` : `Para «${b.t}», pulsa ${i + 1} o di «${['uno', 'dos', 'tres'][i]}».`)).join(' ');
  }
  function ayuda() {
    if (!ui || !paso) return;
    const p = PASOS[paso](); quieto = Date.now();
    avisa(`${p.d} ${opciones(p)}`.trim());
    const pri = ui.querySelector('.af-pri'); if (pri) { pri.classList.add('af-mira'); setTimeout(() => pri.classList.remove('af-mira'), 4000); }
  }

  /* ── Vigilante: tiempo, subtítulos, errores y recordatorios ─────────── */
  function vigila() {
    if (!ui) return;
    const st = S();
    if (st && (paso === 'escuchando' || paso === 'pausa')) {
      const r = ui.querySelector('.af-reloj');
      if (r && inicio) { const s = Math.floor((Date.now() - inicio) / 1000); r.textContent = `⏱ ${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`; }
      const ult = [...st.entries].reverse().find((e) => e.kind !== 'fusion' && String(e.text || '').trim());
      if (ult) {
        const fr = String(ult.text).trim();
        if (fr !== ultimaFrase) {
          ultimaFrase = fr;
          const q = ui.querySelector('.af-quien'); const f = ui.querySelector('.af-frase');
          if (q) q.textContent = ult.kind === 'visual' ? '🖼️ Pizarra:' : ult.speaker && ult.speaker.name ? ult.speaker.name + ':' : '';
          if (f) f.textContent = fr.length > 220 ? '…' + fr.slice(-217) : fr;
        }
      }
      // la sesión se paró sola, o sigue en marcha pero sin poder oír (permiso denegado, sin micrófono): la paro y lo explico
      const se = $('status');
      const sinMic = se && /\berr\b/.test(se.className) && /(permis|denied|notallowed|not allowed|not found|notfound|no se encontr|microfono|could not start|notreadable)/.test(norm(se.textContent));
      if (sinMic && st.session.active) { paramos = true; const stop = fn('stopSession'); if (stop) stop(); ir('problema', explicaError()); }
      else if (!st.session.active && !paramos) ir('problema', explicaError());
    }
    // si llevas un rato sin hacer nada, te recuerdo qué toca (una vez por pantalla; nunca mientras se escucha la clase)
    if (!recordado && !['escuchando', 'pausa', 'preparando'].includes(paso) && Date.now() - quieto > 25000) {
      recordado = true; ayuda();
    }
  }

  /* ── Voz: lo que dices en el modo fácil ─────────────────────────────── */
  // spec 048: ¿se está grabando la clase? (escuchando, en pausa o preguntando si terminar)
  const clase = () => paso === 'escuchando' || paso === 'pausa' || paso === 'terminar' || !!(S() && S().session && S().session.active);
  let notaT = 0;
  function notaMuda() {
    if (!ui || Date.now() - notaT < 30000) return;
    notaT = Date.now();
    const a = ui.querySelector('.af-nota'); if (!a) return;
    a.textContent = 'Mientras escucho la clase, para mandarme algo con la voz empieza por «Lumi»: «Lumi, terminar».';
    a.hidden = false; clearTimeout(avisa.t); avisa.t = setTimeout(() => { a.hidden = true; }, 8000);
  }
  /** spec 064: el panel de control se abre encima, sin tocar lo que estabas haciendo. */
  function panel() {
    callar(); const va = () => window.LumiPanel && window.LumiPanel.abre(); if (window.LumiPanel) return va();
    const s = document.createElement('script'); s.src = '/lab/panel.js'; s.onload = va; document.head.append(s); return true;
  }
  function oir(texto, op = {}) {
    if (elige) return oirElige(texto);
    if (!ui) return null;
    const llamada = /^(oye |hola )?lumi\b/.test(norm(texto));
    const t = norm(texto).replace(/^(oye |hola )?lumi\b ?/, '');
    if (!t) return llamada ? { estado: 'hecho', msg: 'Te escucho' } : null;
    // spec 048: con la clase grabándose, lo que oye el micrófono es la clase (o el vídeo de la otra pestaña):
    // solo cuenta lo que empieza por «Lumi». Lo demás se ignora sin hablar (como mucho, una nota en pantalla).
    if (!llamada && op.origen === 'voz' && clase()) { notaMuda(); return { estado: 'ignorado', msg: 'Es la clase, no una orden' }; }
    quieto = Date.now();
    if (window.LumiPanel && window.LumiPanel.abierto()) return window.LumiPanel.oir(t);   // spec 064
    if (repetida(t)) return { estado: 'hecho', msg: 'Repetida (ya hecha)' };   // spec 041
    if (/(panel de control|^(las |mis )?(opciones|ajustes)$|cuadro de mandos)/.test(t)) { panel(); return { estado: 'hecho', msg: 'Panel de control' }; }
    if (/(repite|otra vez|que hago|ayuda|no entiendo|no se que hacer|como se hace)/.test(t) && t.split(' ').length <= 5) { ayuda(); return { estado: 'hecho', msg: 'Ayuda del paso' }; }
    if (/(salir del modo facil|quita el modo facil|modo normal)/.test(t)) { cerrar(); return { estado: 'hecho', msg: 'Modo fácil cerrado' }; }
    const bs = [...ui.querySelectorAll('.af-btns button')];
    if (pendiente) {                                     // spec 041: «¿quieres decir…?»
      const pd = pendiente; pendiente = null;
      if (Date.now() < pd.hasta && /^(si|vale|eso|claro|correcto|exacto|venga|de acuerdo|ese|esa)\b/.test(t) && bs.includes(pd.b)) { pd.b.click(); return { estado: 'hecho', msg: pd.b._b.t }; }
      if (Date.now() < pd.hasta && /^(no|nada|tampoco|otro|otra)\b/.test(t)) { avisa(`Vale. ${opciones(PASOS[paso]())}`.trim()); return { estado: 'hecho', msg: 'No era eso' }; }
    }
    if (ocupado) { avisaOcupado(); return { estado: 'hecho', msg: 'Un momento' }; }   // la acción de antes sigue trabajando
    if (Date.now() < calmaHasta) return { estado: 'hecho', msg: 'Pantalla nueva: ignorado' };   // era para la pantalla de antes
    if (t.split(' ').length > 8) return null;            // frases largas: no son para mí
    const r = elegirPorVoz(t, bs.map((x) => x._b || { t: x.textContent, voz: x._voz }));
    if (!r) return null;
    const b = bs[r.i];
    if (!r.seguro) {
      pendiente = { b, hasta: Date.now() + 10000 };
      avisa(`¿Quieres decir «${b._b ? b._b.t : b.textContent}»? Di «sí» o «no».`);
      return { estado: 'hecho', msg: 'Pregunta' };
    }
    const msg = b._b ? b._b.t : b.textContent.replace(/^\d/, '').trim();
    b.click(); return { estado: 'hecho', msg };
  }

  /* ── Abrir y cerrar ─────────────────────────────────────────────────── */
  function montar() {
    const d = document.createElement('div'); d.id = 'aula-facil'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'af-t');
    d.innerHTML = '<div class="af-caja">' +
      '<div class="af-top"><span class="af-marca">🌟 Modo fácil</span><span class="af-paso"></span><span class="af-dots" aria-hidden="true"><i></i><i></i><i></i><i></i></span></div>' +
      '<h1 class="af-t" id="af-t" tabindex="-1"></h1><p class="af-txt"></p><p class="af-nota" role="status" hidden></p>' +
      '<div class="af-cuerpo"></div><div class="af-btns"></div>' +
      '<div class="af-pie"><button type="button" class="af-p" data-p="ayuda">❓ ¿Qué hago?</button><button type="button" class="af-p" data-p="voz">🎤 Mandar con la voz</button><button type="button" class="af-p" data-p="panel">🎛️ Panel de control</button><button type="button" class="af-p" data-p="salir">🚪 Salir</button></div>' +
      '<div class="af-live" aria-live="assertive" aria-atomic="true"></div></div>';
    d.querySelector('.af-pie').addEventListener('click', (e) => {
      const b = e.target.closest('[data-p]'); if (!b) return; quieto = Date.now();
      if (b.dataset.p === 'ayuda') ayuda();
      if (b.dataset.p === 'salir') cerrar();
      if (b.dataset.p === 'panel') panel();
      if (b.dataset.p === 'voz') { const v = $('btnVoice'); if (v) { v.click(); setTimeout(pintaVoz, 600); avisa(S() && S().voice.enabled ? (clase() ? 'Te escucho. Mientras grabo la clase, empieza por «Lumi»: «Lumi, terminar».' : 'Te escucho. Di «sí», «no», «empezar», «terminar» o «repite».') : 'Ya no te escucho. Usa los botones.'); } }
    });
    return d;
  }
  function pintaVoz() { if (!ui) return; const b = ui.querySelector('[data-p="voz"]'); const on = !!(S() && S().voice && S().voice.enabled); b.textContent = on ? '🎤 Te escucho (pulsa para parar)' : '🎤 Mandar con la voz'; b.setAttribute('aria-pressed', String(on)); }
  function teclas(e) {
    if (!ui || (e.target && e.target.closest && (e.target.closest('#aula-quien, #lumi-juegos') || e.target.closest(ENCIMA)))) return;
    if (e.key === 'Tab') return;                         // el tabulador se queda dentro (trampa de foco abajo)
    if (e.repeat) { e.preventDefault(); e.stopPropagation(); return; }   // spec 041: tecla mantenida = una sola vez
    const bs = [...ui.querySelectorAll('.af-btns button')];
    const k = e.key;
    if (/^[1-3]$/.test(k) && bs[+k - 1]) { e.preventDefault(); bs[+k - 1].click(); }
    else if (k === 'Enter' || k === ' ') {
      const a = document.activeElement;
      if (!(a && ui.contains(a) && a.tagName === 'BUTTON')) { e.preventDefault(); const p = ui.querySelector('.af-pri'); if (p) p.click(); }
      else return;                                       // el botón con foco se pulsa solo
    } else if (k === '?' || k.toLowerCase() === 'h' || k === 'F1') { e.preventDefault(); ayuda(); }
    else if (k === 'Escape') { e.preventDefault(); ayuda(); }
    else if (k.length === 1 || k === 'Backspace') { e.preventDefault(); }   // las teclas rápidas de la app no se disparan por error
    e.stopPropagation();
  }
  function trampa(e) {
    if (!ui || e.key !== 'Tab' || (e.target && e.target.closest && (e.target.closest('#aula-quien, #lumi-juegos') || e.target.closest(ENCIMA)))) return;
    const f = [...ui.querySelectorAll('button, [tabindex="0"]')].filter((x) => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && (i === -1 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
  }
  async function abrir(opt = {}) {
    if (ui) return;
    try { localStorage.setItem(K, '1'); } catch (e) { /* */ }
    window.dispatchEvent(new CustomEvent('aula:modo-usado', { detail: 'facil' }));
    foco0 = document.activeElement;
    if (opt.alCargar) await quitarBienvenida();
    try { if (window.AulaAssistant) window.AulaAssistant.close(); } catch (e) { /* */ }
    callar();
    ui = montar(); raiz.append(ui);
    document.body.inert = true;                          // el resto de la app no se puede tocar ni la lee el lector de pantalla
    raiz.classList.add('af-abierto');
    window.addEventListener('keydown', teclas, true); window.addEventListener('keydown', trampa, true);
    reloj = setInterval(vigila, 1000);
    const b = $('btnFacil'); if (b) b.setAttribute('aria-pressed', 'true');
    pintaVoz();
    const st = S();
    if (st && st.session.active) { inicio = inicio || Date.now(); ir(st.session.paused ? 'pausa' : 'escuchando'); }
    else ir('inicio');
  }
  function cerrar() {
    if (!ui) return;
    callar(); clearInterval(reloj); reloj = null;
    window.removeEventListener('keydown', teclas, true); window.removeEventListener('keydown', trampa, true);
    ui.remove(); ui = null; paso = null; gen++;
    document.body.inert = false; raiz.classList.remove('af-abierto');
    try { localStorage.setItem(K, '0'); } catch (e) { /* */ }
    window.dispatchEvent(new CustomEvent('aula:modo-usado', { detail: 'normal' }));
    const b = $('btnFacil'); if (b) { b.setAttribute('aria-pressed', 'false'); b.focus(); }
    else if (foco0 && document.contains(foco0)) foco0.focus();
  }
  // al abrir la app ya en modo fácil: se elige «Dar clase» en la bienvenida para no tener que hacerlo
  async function quitarBienvenida() {
    const dlg = document.querySelector('[aria-label^="Bienvenida de Lumi"]');
    if (!dlg || !dlg.getClientRects().length) return;
    const op = [...dlg.querySelectorAll('button, [role=button], [tabindex]')].find((e) => /dar clase/i.test(e.textContent) && !/chatear/i.test(e.textContent));
    if (!op) return;
    await new Promise((res) => { window.addEventListener('lumi:aula', res, { once: true }); setTimeout(res, 6000); op.click(); });
    await sleep(100);
  }

  /* ── Pantalla de elección al entrar en «Dar clase» (spec 033) ──────────
   * Dos botones gigantes: modo fácil o modo normal. Cada uno tiene «¿Qué es?» para quien quiera saber más,
   * y se puede elegir con el ratón, el teclado (1 / 2) o la voz («modo fácil», «el normal», «¿qué es el fácil?»). */
  const ENCIMA = '#lp, #lm, #la, #la-of, #la-d, #la-t';   // specs 063 y 064: lo que se abre por encima tiene sus propias teclas
  let elige = null; let eligeVoz = null; let eligeQuieto = 0; let eligeRecordado = false; let eligeReloj = null;
  const DESC = {
    facil: () => (corto()
      ? 'Una cosa cada vez. Letra grande. Yo te guío.'
      : 'El modo fácil te enseña una sola cosa cada vez, con letra grande y botones grandes. Te leo cada paso en voz alta y hago yo los ajustes difíciles. Solo tienes que pulsar «Empezar» y, al final, «Terminar». Es lo mejor si es la primera vez o si prefieres no complicarte.'),
    normal: () => (corto()
      ? 'La pantalla de siempre, con todas las opciones.'
      : 'El modo normal es la pantalla completa de siempre, con todas las opciones: elegir qué escuchar, capturar la pizarra, saber quién habla, los estilos de resumen, guardar en archivos y los perfiles de accesibilidad. Lumi te acompaña en una esquina. Puedes pasar al modo fácil cuando quieras con el botón amarillo de arriba.'),
  };
  const NOMBRE = { facil: 'el modo fácil', normal: 'el modo normal' };
  function presentaElige() {
    return corto()
      ? 'Vamos a dar clase. Elige: modo fácil, o modo normal.'
      : 'Vamos a dar clase. ¿Cómo quieres usar la aplicación? El modo fácil te lleva paso a paso. El modo normal tiene todas las opciones. '
        + 'Para el modo fácil, pulsa 1. Para el modo normal, pulsa 2. Si quieres saber más de uno, pulsa «¿Qué es?».';
  }
  function describir(cual) {
    if (!elige) return;
    eligeQuieto = Date.now();
    const caja = elige.querySelector('.ae-desc');
    const txt = cual === 'ambos' ? `${DESC.facil()} ${DESC.normal()}` : `${DESC[cual]()} ${corto() ? '' : `Para elegir ${NOMBRE[cual]}, pulsa ${cual === 'facil' ? '1' : '2'}.`}`.trim();
    caja.textContent = ''; caja.hidden = false;
    const h = document.createElement('b'); h.textContent = cual === 'ambos' ? 'Los dos modos' : (cual === 'facil' ? '🌟 Modo fácil' : '🧰 Modo normal');
    const p = document.createElement('p'); p.textContent = txt;
    caja.append(h, p);
    elige.querySelectorAll('.ae-que').forEach((b) => b.setAttribute('aria-expanded', String(b.dataset.c === cual || cual === 'ambos')));
    elige.querySelectorAll('.ae-op').forEach((b) => b.classList.toggle('ae-mira', b.dataset.c === cual));
    decir(txt);
  }
  function elegido(cual) {
    if (!elige) return;
    callar(); clearInterval(eligeReloj); pararVozElige();
    window.removeEventListener('keydown', teclasElige, true); window.removeEventListener('keydown', trampaElige, true);
    elige.remove(); elige = null;
    document.body.inert = false; raiz.classList.remove('af-abierto');
    try { localStorage.setItem('aula.elige.ultimo', cual); } catch (e) { /* */ }
    if (cual === 'facil') abrir();
    else { window.dispatchEvent(new CustomEvent('aula:modo-usado', { detail: 'normal' })); try { localStorage.setItem(K, '0'); } catch (e) { /* */ } const m = document.querySelector('main') || $('btnStart'); if (m) { if (!m.hasAttribute('tabindex') && m.tagName === 'MAIN') m.tabIndex = -1; m.focus(); } }
    window.__aulaEligiendo = false;
    window.dispatchEvent(new Event('aula:modo'));          // Lumi esperaba a esto para aparecer (si es el modo fácil, se queda en su botón)
  }
  function oirElige(texto) {
    if (!elige) return null;
    const t = norm(texto).replace(/^(oye |hola )?lumi\b ?/, '');
    if (!t) return null;
    eligeQuieto = Date.now();
    if (window.LumiPanel && window.LumiPanel.abierto()) return window.LumiPanel.oir(t);   // spec 064
    if (repetida(t)) return { estado: 'hecho', msg: 'Repetida (ya hecha)' };   // spec 041
    if (/(panel de control|^(las |mis )?(opciones|ajustes)$|cuadro de mandos)/.test(t) || (numeroDe(t, 3) === 2 && t.split(' ').length < 5)) { panel(); return { estado: 'hecho', msg: 'Panel de control' }; }
    const quiereFacil = /(facil|sencill|guiad|de la mano|paso a paso|simple|basic|principiante|primera vez)/.test(t);
    const quiereNormal = /(normal|usuario|complet|todas las opciones|avanzad|de siempre|clasic|experto)/.test(t);
    if (/(que es|que son|explica|describe|cuentame|en que consiste|diferencia|no se cual|cual es mejor|ayuda|repite|no entiendo)/.test(t)) {
      const c = quiereFacil && !quiereNormal ? 'facil' : quiereNormal && !quiereFacil ? 'normal' : 'ambos';
      describir(c); return { estado: 'hecho', msg: 'Descripción ' + c };
    }
    if (t.split(' ').length > 8) return null;
    const n = ['facil', 'normal'][numeroDe(t, 2)];
    const c = n || (quiereFacil && !quiereNormal ? 'facil' : quiereNormal && !quiereFacil ? 'normal' : null);
    if (!c) return null;
    elegido(c); return { estado: 'hecho', msg: c === 'facil' ? 'Modo fácil' : 'Modo normal' };
  }
  function teclasElige(e) {
    if (!elige || e.key === 'Tab' || (e.target && e.target.closest && (e.target.closest('#aula-quien, #lumi-juegos') || e.target.closest(ENCIMA)))) return;
    if (e.repeat) { e.preventDefault(); e.stopPropagation(); return; }   // spec 041
    const k = e.key;
    if (k === '1') { e.preventDefault(); elegido('facil'); }
    else if (k === '2') { e.preventDefault(); elegido('normal'); }
    else if (k === '3') { e.preventDefault(); panel(); }
    else if (k === '?' || k.toLowerCase() === 'h' || k === 'F1') { e.preventDefault(); describir('ambos'); }
    else if (k === 'Escape') { e.preventDefault(); decir(presentaElige()); }
    else if (k === 'Enter' || k === ' ') {
      const a = document.activeElement;
      if (a && elige.contains(a) && a.tagName === 'BUTTON') return;      // el botón con foco se pulsa solo
      e.preventDefault(); const f = elige.querySelector('.ae-op'); if (f) f.click();
    } else if (k.length === 1 || k === 'Backspace') e.preventDefault();
    e.stopPropagation();
  }
  function trampaElige(e) {
    if (!elige || e.key !== 'Tab' || (e.target && e.target.closest && (e.target.closest('#aula-quien, #lumi-juegos') || e.target.closest(ENCIMA)))) return;
    const f = [...elige.querySelectorAll('button')].filter((x) => x.offsetParent !== null);
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && (i === -1 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
  }
  // escucha la elección solo si el micrófono ya tiene permiso (nunca hace saltar la pregunta del navegador)
  async function vozElige() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR || !navigator.permissions) return;
    try { const p = await navigator.permissions.query({ name: 'microphone' }); if (p.state !== 'granted') return; } catch (e) { return; }
    let vueltas = 0;
    const una = () => {
      if (!elige || vueltas++ > 30) return;
      try {
        const r = new SR(); r.lang = 'es-ES'; r.interimResults = false; r.maxAlternatives = 3; eligeVoz = r;
        r.onresult = (ev) => { const res = ev.results[ev.results.length - 1]; for (let i = 0; i < res.length; i++) if (oirElige(res[i].transcript)) return; };
        r.onend = () => { if (elige) setTimeout(una, window.__aulaAssistantSpeaking ? 900 : 250); };
        r.onerror = () => {};
        r.start();
      } catch (e) { /* */ }
    };
    una();
  }
  function pararVozElige() { try { if (eligeVoz) { eligeVoz.onend = null; eligeVoz.abort(); } } catch (e) { /* */ } eligeVoz = null; }
  function eligeModo() {
    if (elige || ui) return;
    const d = document.createElement('div'); d.id = 'aula-elige'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'ae-t');
    const ultimo = localStorage.getItem('aula.elige.ultimo') || (localStorage.getItem(K) === '1' ? 'facil' : '');
    d.innerHTML = '<div class="af-caja ae-caja">' +
      '<h1 class="af-t" id="ae-t" tabindex="-1">🏫 Vamos a dar clase</h1>' +
      '<p class="af-txt">¿Cómo quieres usar la aplicación?</p>' +
      '<div class="ae-ops">' +
        '<div class="ae-col"><button type="button" class="ae-op ae-facil" data-c="facil" aria-keyshortcuts="1" aria-describedby="ae-s1"><span class="af-num" aria-hidden="true">1</span><span class="ae-ic" aria-hidden="true">🌟</span><span class="ae-n">Modo fácil</span><span class="ae-s" id="ae-s1">Paso a paso. Te llevo de la mano.</span></button>' +
        '<button type="button" class="ae-que" data-c="facil" aria-expanded="false">ℹ️ ¿Qué es el modo fácil?</button></div>' +
        '<div class="ae-col"><button type="button" class="ae-op ae-normal" data-c="normal" aria-keyshortcuts="2" aria-describedby="ae-s2"><span class="af-num" aria-hidden="true">2</span><span class="ae-ic" aria-hidden="true">🧰</span><span class="ae-n">Modo normal</span><span class="ae-s" id="ae-s2">Todas las opciones, como siempre.</span></button>' +
        '<button type="button" class="ae-que" data-c="normal" aria-expanded="false">ℹ️ ¿Qué es el modo normal?</button></div>' +
      '</div>' +
      '<button type="button" class="ae-panel" data-c="panel" aria-keyshortcuts="3">3 · 🎛️ Panel de control: ojos, cámara, gráficos y letra</button>' +
      '<div class="ae-desc" role="region" aria-live="polite" aria-label="Descripción" hidden></div>' +
      (ultimo ? `<p class="ae-ult">La última vez elegiste ${ultimo === 'facil' ? 'el modo fácil' : 'el modo normal'}.</p>` : '') +
      '<p class="ae-pie">Puedes cambiar cuando quieras: el botón amarillo «🌟 Modo fácil» está siempre arriba.</p>' +
      '<div class="af-live" aria-live="assertive" aria-atomic="true"></div></div>';
    d.addEventListener('click', (e) => {
      if (e.target.closest('.ae-panel')) return panel();
      const op = e.target.closest('.ae-op'); if (op) return elegido(op.dataset.c);
      const q = e.target.closest('.ae-que'); if (q) describir(q.dataset.c);
    });
    elige = d; raiz.append(d);
    document.body.inert = true; raiz.classList.add('af-abierto');
    window.addEventListener('keydown', teclasElige, true); window.addEventListener('keydown', trampaElige, true);
    const primero = d.querySelector(ultimo === 'normal' ? '.ae-normal' : '.ae-facil');
    setTimeout(() => { if (elige) primero.focus(); }, 30);
    setTimeout(() => { if (elige) d.querySelector('.af-live').textContent = presentaElige(); }, 80);
    setTimeout(() => { if (elige) decir(presentaElige()); }, 250);
    eligeQuieto = Date.now(); eligeRecordado = false;
    eligeReloj = setInterval(() => {                       // si nadie elige en 25 s, lo explico una vez más
      if (!elige || eligeRecordado || Date.now() - eligeQuieto < 25000) return;
      eligeRecordado = true; describir('ambos');
    }, 1000);
    vozElige();
  }

  /* ── Botón «🌟 Modo fácil» en la barra ──────────────────────────────── */
  function boton() {
    if ($('btnFacil')) return;
    const ref = $('btnHelp'); if (!ref || !ref.parentNode) return;
    const b = document.createElement('button'); b.id = 'btnFacil'; b.type = 'button'; b.className = 'small';
    b.setAttribute('aria-pressed', 'false'); b.dataset.desc = 'Una pantalla muy sencilla que te guía paso a paso, con botones grandes y todo leído en voz alta';
    b.textContent = '🌟 Modo fácil'; b.onclick = () => abrir();
    ref.parentNode.insertBefore(b, ref);
    const p = document.createElement('button'); p.id = 'btnPanel'; p.type = 'button'; p.className = 'small'; p.textContent = '🎛️ Panel';
    p.dataset.desc = 'Panel de control: ojos, cámara, gráficos, letra y todas las páginas, en un solo sitio'; p.setAttribute('aria-label', 'Panel de control'); p.onclick = () => panel();
    ref.parentNode.insertBefore(p, ref);
  }

  /* ── Estilos: contraste AAA (≥ 7:1) en todos los temas ──────────────── */
  const CSS = `
#btnFacil{background:#FFD60A!important;color:#000!important;border:2px solid #000!important;font-weight:800}
#aula-facil,#aula-elige{--af-bg:#000000;--af-fg:#FFFFFF;--af-pri:#FFD60A;--af-pri-fg:#000000;--af-sec:#000000;--af-sec-fg:#FFFFFF;--af-borde:#FFFFFF;--af-foco:#00E5FF;--af-rec:#FF8A8A;--af-suave:#1A1A1A;--af-f:1;
  position:fixed;inset:0;z-index:2147483300;background:var(--af-bg);color:var(--af-fg);overflow:auto;
  font:500 calc(21px * var(--af-f))/1.4 "Segoe UI Variable Text","Inter",system-ui,-apple-system,"Segoe UI",Arial,sans-serif;box-shadow:inset 0 0 0 0 var(--af-pri)}
body[data-theme=light] ~ #aula-facil,html:has(body[data-theme=light]) #aula-facil,body[data-theme=light] ~ #aula-elige,html:has(body[data-theme=light]) #aula-elige{--af-bg:#FFFFFF;--af-fg:#000000;--af-pri:#0033A0;--af-pri-fg:#FFFFFF;--af-sec:#FFFFFF;--af-sec-fg:#000000;--af-borde:#000000;--af-foco:#C2007A;--af-rec:#A00000;--af-suave:#F2F2F2}
html[data-aula-profile=vision] #aula-facil,html[data-aula-profile=vision] #aula-elige{--af-f:1.3}
html[data-aula-profile=dislexia] #aula-facil,html[data-aula-profile=dislexia] #aula-facil *,html[data-aula-profile=dislexia] #aula-elige,html[data-aula-profile=dislexia] #aula-elige *{font-family:Verdana,Tahoma,"Atkinson Hyperlegible",Arial,sans-serif!important;letter-spacing:.04em;word-spacing:.14em}
#aula-facil.af-flash{box-shadow:inset 0 0 0 12px var(--af-pri)}
#aula-facil .af-caja{max-width:52rem;margin:0 auto;padding:1.2em 1.2em 2em;display:flex;flex-direction:column;gap:.7em;min-height:100%;box-sizing:border-box}
#aula-facil .af-top{display:flex;gap:1em;align-items:center;flex-wrap:wrap;font-weight:800}
#aula-facil .af-marca{background:var(--af-pri);color:var(--af-pri-fg);padding:.15em .6em;border-radius:.5em}
#aula-facil .af-paso{font-size:1.05em}
#aula-facil.af-ocupado .af-btns button[aria-disabled=true]{opacity:.55;cursor:progress}
#aula-facil.af-ocupado .af-top::after{content:'⏳ Un momento…';margin-left:auto;font-weight:800}
#aula-facil .af-dots{display:flex;gap:.4em}#aula-facil .af-dots i{width:1em;height:1em;border-radius:50%;border:3px solid var(--af-fg)}#aula-facil .af-dots i.on{background:var(--af-fg)}
#aula-facil .af-t{font-size:2.15em;line-height:1.15;margin:.3em 0 0;font-weight:800}
#aula-facil.af-rec .af-t{color:var(--af-rec)}
#aula-facil .af-txt{font-size:1.35em;margin:0;max-width:40ch}
#aula-facil .af-nota{font-size:1.25em;font-weight:700;margin:0;padding:.5em .8em;border:4px solid var(--af-pri);border-radius:.6em}
#aula-facil .af-cuerpo{margin:.2em 0}
#aula-facil .af-reloj{font-size:1.3em;font-weight:800;margin:0 0 .3em}
#aula-facil .af-sub{background:var(--af-suave);border:3px solid var(--af-borde);border-radius:.7em;padding:.7em 1em;font-size:1.55em;font-weight:600;line-height:1.35;min-height:3.2em}
#aula-facil .af-quien{display:block;font-size:.65em;font-weight:800;opacity:1}
#aula-facil .af-res{background:var(--af-suave);border:3px solid var(--af-borde);border-radius:.7em;padding:.8em 1em;font-size:1.3em;line-height:1.55;max-height:40vh;overflow:auto;white-space:pre-wrap}
#aula-facil .af-btns{display:flex;flex-direction:column;gap:.7em;align-items:stretch;max-width:34rem;margin-top:.3em}
#aula-facil button{font:inherit;cursor:pointer}
#aula-facil .af-b{display:flex;align-items:center;justify-content:flex-start;gap:.6em;width:100%;box-sizing:border-box;min-height:3.4em;padding:.5em 1em;border-radius:.8em;font-size:1.45em;font-weight:800;text-align:left;border:4px solid var(--af-borde)}
#aula-facil .af-pri{background:var(--af-pri);color:var(--af-pri-fg);border-color:var(--af-pri)}
#aula-facil .af-sec,#aula-facil .af-peligro{background:var(--af-sec);color:var(--af-sec-fg)}
#aula-facil .af-num{display:inline-grid;place-items:center;min-width:1.5em;height:1.5em;border-radius:50%;border:3px solid currentColor;font-size:.7em}
#aula-facil .af-ic{font-size:1.15em}
#aula-facil .af-b:hover{outline:4px solid var(--af-borde);outline-offset:2px}
#aula-facil :focus-visible,#aula-facil .af-b:focus{outline:6px solid var(--af-foco)!important;outline-offset:4px!important}
#aula-facil .af-mira{box-shadow:0 0 0 8px var(--af-foco)}
#aula-facil .af-pie{display:flex;gap:.6em;flex-wrap:wrap;margin-top:auto;padding-top:1em;border-top:3px solid var(--af-borde)}
#aula-facil .af-p{font-size:1.05em;font-weight:700;min-height:2.6em;padding:.3em .9em;border-radius:.6em;background:var(--af-sec);color:var(--af-sec-fg);border:3px solid var(--af-borde)}
#aula-facil .af-p[aria-pressed=true]{background:var(--af-pri);color:var(--af-pri-fg);border-color:var(--af-pri)}
#aula-facil .af-live{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
#aula-facil .af-espera{display:flex;gap:.6em;padding:.6em 0}#aula-facil .af-espera i{width:1.4em;height:1.4em;border-radius:50%;background:var(--af-fg);animation:af-p 1.2s infinite ease-in-out}
#aula-facil .af-espera i:nth-child(2){animation-delay:.2s}#aula-facil .af-espera i:nth-child(3){animation-delay:.4s}
@keyframes af-p{0%,100%{opacity:.25}50%{opacity:1}}
@media (prefers-reduced-motion:reduce){#aula-facil *{animation:none!important;transition:none!important}}
html[data-aula-profile=cognitiva] #aula-facil .af-pie [data-p=voz]{display:none}
@media (forced-colors:active){#aula-facil .af-b,#aula-facil .af-p{border:4px solid ButtonText}#aula-facil :focus-visible{outline:6px solid Highlight!important}}
html.af-abierto{overflow:hidden!important}
#aula-facil button,#aula-facil button *,#aula-elige button,#aula-elige button *{white-space:normal!important;overflow-wrap:break-word}
#aula-elige .af-caja{max-width:64rem;margin:0 auto;padding:1.2em 1.2em 1.6em;display:flex;flex-direction:column;gap:.8em;min-height:100%;box-sizing:border-box}
#aula-elige .af-t{font-size:2.15em;line-height:1.15;margin:.3em 0 0;font-weight:800}
#aula-elige .af-txt{font-size:1.45em;margin:0}
#aula-elige .ae-ops{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,19rem),1fr));gap:1.2em;margin-top:.6em}
#aula-elige .ae-col{display:flex;flex-direction:column;gap:.6em}
#aula-elige button{font:inherit;cursor:pointer}
#aula-elige .ae-op{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.25em;min-height:9.5em;padding:.9em 1em;border-radius:1em;border:5px solid var(--af-borde);text-align:center;font-weight:800;width:100%;box-sizing:border-box}
#aula-elige .ae-facil{background:var(--af-pri);color:var(--af-pri-fg);border-color:var(--af-pri)}
#aula-elige .ae-normal{background:var(--af-sec);color:var(--af-sec-fg)}
#aula-elige .ae-ic{font-size:3.2em;line-height:1}
#aula-elige .ae-n{font-size:2.1em;line-height:1.1}
#aula-elige .ae-s{font-size:1.15em;font-weight:600}
#aula-elige .af-num{position:absolute;top:.5em;left:.6em;display:inline-grid;place-items:center;min-width:1.7em;height:1.7em;border-radius:50%;border:3px solid currentColor;font-size:1.05em}
#aula-elige .ae-que{min-height:2.8em;padding:.3em .9em;border-radius:.7em;font-size:1.2em;font-weight:700;background:var(--af-sec);color:var(--af-sec-fg);border:3px solid var(--af-borde)}
#aula-elige .ae-que[aria-expanded=true]{background:var(--af-fg);color:var(--af-bg)}
#aula-elige .ae-panel{min-height:3em;padding:.4em 1em;border-radius:.8em;font-size:1.25em;font-weight:700;background:var(--af-sec);color:var(--af-sec-fg);border:3px solid var(--af-borde)}
#aula-elige .ae-desc{background:var(--af-suave);border:3px solid var(--af-borde);border-radius:.8em;padding:.8em 1.1em;font-size:1.35em;line-height:1.5}
#aula-elige .ae-desc b{display:block;font-size:1.1em;margin-bottom:.2em}#aula-elige .ae-desc p{margin:0}
#aula-elige .ae-ult,#aula-elige .ae-pie{font-size:1.15em;margin:0;font-weight:600}
#aula-elige .ae-pie{margin-top:auto;padding-top:1em;border-top:3px solid var(--af-borde)}
#aula-elige .ae-op:hover,#aula-elige .ae-que:hover{outline:4px solid var(--af-borde);outline-offset:3px}
#aula-elige :focus-visible,#aula-elige .ae-op:focus{outline:7px solid var(--af-foco)!important;outline-offset:5px!important}
#aula-elige .ae-mira{box-shadow:0 0 0 9px var(--af-foco)}
#aula-elige .af-live{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
@media (forced-colors:active){#aula-elige .ae-op,#aula-elige .ae-que{border:5px solid ButtonText}}
html.af-abierto #aula-ordenes-aviso{z-index:2147483400}`;

  function pruebas() {
    const res = [];
    const ok = (c, t) => res.push([!!c, t]);
    ok(Object.keys(PASOS).length >= 11, `${Object.keys(PASOS).length} pantallas`);
    ok(Object.values(PASOS).every((f) => { const p = f(); return p.b.length <= 3 && p.t && p.d; }), 'como mucho 3 botones y siempre una frase de qué hacer');
    const casos = [['inicio', 'aquí en el aula', 0], ['inicio', 'en el ordenador', 1], ['empezar', 'empieza', 0], ['escuchando', 'terminar', 0], ['escuchando', 'pausa', 1],
      ['terminar', 'sí', 0], ['terminar', 'no', 1], ['resumen', 'guárdalo', 0], ['resumen', 'cópialo', 2], ['guardar', 'sí', 0], ['listo', 'salir', 1], ['inicio', 'dos', 1],
      ['inicio', 'la uno', 0], ['inicio', 'opción dos', 1], ['inicio', 'pulsa la segunda', 1], ['inicio', 'la de abajo', 1], ['inicio', 'número 1', 0],
      ['inicio', 'en un vídeo del portátil', 1], ['inicio', 'estoy en clase', 0], ['empezar', 'venga dale', 0], ['escuchando', 'el segundo botón', 1]];
    let bien = 0;
    casos.forEach(([pid, frase, idx]) => {
      const r = elegirPorVoz(norm(frase), PASOS[pid]().b);
      if (r && r.seguro && r.i === idx) bien++; else console.warn('[AulaFacil] voz:', pid, frase, r);
    });
    ok(bien === casos.length, `voz en el modo fácil: ${bien}/${casos.length}`);
    return res;
  }

  const estilo = document.createElement('style'); estilo.id = 'aula-facil-css'; estilo.textContent = CSS; document.head.append(estilo);
  window.AulaFacil = { abrir, cerrar, activo: () => !!ui, oir, paso: () => paso, ir: (id) => ir(id), pruebas,
    eligiendo: () => !!elige, elegir: () => eligeModo(), oirElige, describir, preferir };
  const arranca = () => {
    try { boton(); } catch (e) { /* */ }
    const q = new URLSearchParams(location.search).get('facil');
    if (q === '0') { try { localStorage.setItem(K, '0'); } catch (e) { /* */ } return; }
    if (q === '1') { saltarEleccion = true; setTimeout(() => abrir({ alCargar: true }), 1200); return; }
    // si sale la bienvenida, al pulsar «Dar clase» se elige el modo; si no sale, se respeta lo último que elegiste
    if (localStorage.getItem(K) === '1' && !window.__lumiHolaActiva) setTimeout(() => abrir(), 1200);
  };
  let saltarEleccion = false; let preferido = null;
  /** spec 035: te ha reconocido y sueles usar este modo. Devuelve true si se aplica (ahora o al pulsar «Dar clase»). */
  function preferir(modo) {
    if (modo !== 'facil' && modo !== 'normal') return false;
    if (elige) { elegido(modo); return true; }
    if (ui) return false;
    if (window.__lumiHolaActiva || document.getElementById('lumi-hola')) { preferido = modo; return true; }
    if (modo === 'facil') { abrir(); return true; }
    return false;
  }
  window.addEventListener('lumi:aula', () => {
    if (preferido && !ui && !elige) { const m = preferido; preferido = null; if (m === 'facil') setTimeout(() => abrir(), 600); return; }   // sin preguntar: tu modo de siempre
    if (saltarEleccion || ui || elige) return;
    window.__aulaEligiendo = true;                         // Lumi espera a que se elija para aparecer
    setTimeout(eligeModo, 600);                            // cuando la bienvenida ya se ha ido
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arranca); else arranca();
}());
