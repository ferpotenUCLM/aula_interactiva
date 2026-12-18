/* Spec 038 · los sonidos de la habitación de Lumi, sin caos.
 * Un solo director de sonido (LV.sonido) decide qué suena, con tres canales y reglas fijas:
 *   · MÚSICA: solo una a la vez. Cada petición tiene prioridad (radio 10 < fiesta 40 < reloj 50 < kawaii 60 < matrix 70);
 *     manda la más alta y las demás esperan en pausa (al acabar la de arriba, vuelve la de abajo donde iba).
 *     La música propia del modo oscuro y de La Liberación (bloqueo) y la sala de juegos la callan del todo.
 *   · AMBIENTE: bucles suaves (lluvia, ronquidos), como mucho 2, siempre por debajo de la música.
 *   · EFECTOS: cortos, como mucho 3 a la vez, cada uno con su espera para no repetirse y su grupo (Michi no maúlla y
 *     bufa a la vez). Si no cabe uno, se queda fuera el menos importante. El trueno (prioridad 90) siempre suena.
 *   · Cuando Lumi habla, la música baja al 35 % y el ambiente al 50 %; con la pestaña oculta, en el chat, en clase o
 *     jugando, todo se apaga con un fundido. Con el perfil de sordera, cada sonido se escribe en un rótulo.
 * Los archivos son fijos (/bienvenida/audio/<id>.mp3, lista blanca en el servidor) y nunca se graba nada. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.sonido) return;
  const ls = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* */ } } };

  // id: [canal, volumen base, prioridad, grupo, espera ms, rótulo]
  const CAT = {
    m_radio1: ['m', 0.55, 10, '', 0, 'música de la radio'], m_radio2: ['m', 0.55, 10, '', 0, 'música de la radio'], m_radio3: ['m', 0.55, 10, '', 0, 'música de la radio'],
    m_radio4: ['m', 0.55, 10, '', 0, 'música de la radio'], m_radio5: ['m', 0.5, 10, '', 0, 'música de la radio'], m_radio6: ['m', 0.55, 10, '', 0, 'música de la radio'],
    m_radio7: ['m', 0.55, 10, '', 0, 'música de la radio'], m_nana: ['m', 0.45, 10, '', 0, 'nana hawaiana en la radio'],
    m_fiesta: ['m', 0.6, 40, '', 0, 'música de fiesta'], m_tension: ['m', 0.5, 50, '', 0, 'tic, tac… música de tensión'],
    m_kawaii: ['m', 0.6, 60, '', 0, 'música kawaii'], m_matrix: ['m', 0.6, 70, '', 0, 'música de Matrix en 8 bits'],
    a_lluvia: ['a', 0.32, 0, 'lluvia', 0, 'lluvia'], a_ronquido: ['a', 0.14, 0, 'ronquido', 0, 'Lumi ronca bajito'],
    e_trueno: ['e', 0.75, 90, 'cielo', 2500, '¡trueno!'], e_toc: ['e', 0.7, 60, 'puerta', 900, 'toc, toc'],
    e_rugido: ['e', 0.7, 70, 'dino', 2500, '¡RUGIDO!'], e_grunido: ['e', 0.55, 60, 'dino', 2500, 'gruñido de dinosaurio'],
    e_arranque: ['e', 0.35, 40, 'ordenador', 8000, 'el ordenador arranca'], e_interruptor: ['e', 0.6, 50, 'luz', 300, 'clic del interruptor'],
    e_paginas: ['e', 0.45, 20, 'papel', 6000, 'pasa una página'], e_escoba: ['e', 0.4, 20, 'escoba', 3000, 'barre que te barre'],
    e_sarten: ['e', 0.35, 20, 'cocina', 9000, 'chisporrotea la sartén'], e_tirar: ['e', 0.5, 30, 'basura', 1500, '¡a la papelera!'],
    e_tropiezo: ['e', 0.6, 60, 'golpe', 3000, '¡cataplof!'], e_bostezo: ['e', 0.45, 30, 'lumi', 20000, 'Lumi bosteza'],
    e_hojas: ['e', 0.35, 20, 'plantas', 6000, 'se mueven las hojas'], e_pajaros: ['e', 0.35, 10, 'cielo', 20000, 'pían los pájaros'],
    e_fanfarria: ['e', 0.5, 60, 'fanfarria', 4000, '¡tachán!'], e_bufido: ['e', 0.45, 50, 'michi', 6000, 'Michi bufa'],
    e_miau1: ['e', 0.45, 30, 'michi', 5000, 'miau'], e_miau2: ['e', 0.4, 30, 'michi', 5000, 'miau'], e_miau3: ['e', 0.45, 30, 'michi', 5000, 'mrrp'],
  };
  /* ── Spec 038b · las canciones (NCS, cortadas del recopilatorio de .music) y los títulos de las de siempre ── */
  const CANCIONES = /*NCS*/[{"id":"n_01","artista":"Alan Walker","titulo":"Fade","dur":259.9,"bpm":90.0,"fase":0.65,"baile":true},{"id":"n_02","artista":"Cartoon","titulo":"On & On (feat. Daniel Levi)","dur":208.0,"bpm":116.0,"fase":0.244,"baile":true},{"id":"n_03","artista":"Alan Walker","titulo":"Spectre","dur":225.0,"bpm":128.0,"fase":0.313,"baile":true},{"id":"n_04","artista":"DEAF KEV","titulo":"Invincible","dur":274.0,"bpm":100.0,"fase":0.43,"baile":true},{"id":"n_05","artista":"Elektronomia","titulo":"Sky High","dur":233.2,"bpm":128.0,"fase":0.313,"baile":true},{"id":"n_06","artista":"Electro-Light","titulo":"Symbolism","dur":289.3,"bpm":113.35,"fase":0.046,"baile":false},{"id":"n_07","artista":"Cartoon","titulo":"Why We Lose (feat. Coleman Trapp)","dur":212.6,"bpm":87.5,"fase":0.546,"baile":true},{"id":"n_08","artista":"Warriyo","titulo":"Mortals (feat. Laura Brehm)","dur":223.1,"bpm":120.0,"fase":0.197,"baile":true},{"id":"n_09","artista":"Tobu","titulo":"Hope","dur":282.3,"bpm":128.0,"fase":0.313,"baile":true},{"id":"n_10","artista":"Spektrem","titulo":"Shine","dur":257.4,"bpm":170.65,"fase":0.232,"baile":false},{"id":"n_11","artista":"Alan Walker","titulo":"Force","dur":230.9,"bpm":105.0,"fase":0.372,"baile":true},{"id":"n_12","artista":"Sub Urban","titulo":"Cradles","dur":209.0,"bpm":160.0,"fase":0.337,"baile":true},{"id":"n_13","artista":"Lost Sky","titulo":"Fearless pt.II (feat. Chris Linton)","dur":194.0,"bpm":110.0,"fase":0.279,"baile":true},{"id":"n_14","artista":"Julius Dreisig & Zeus X Crona","titulo":"Invisible","dur":200.0,"bpm":110.0,"fase":0.151,"baile":true},{"id":"n_15","artista":"Syn Cole","titulo":"Feel Good","dur":181.3,"bpm":124.0,"fase":0.058,"baile":true},{"id":"n_16","artista":"Unknown Brain","titulo":"Superhero (feat. Chris Linton)","dur":176.6,"bpm":150.0,"fase":0.395,"baile":true},{"id":"n_17","artista":"Jo Cohen & Sex Whales","titulo":"We Are","dur":235.7,"bpm":150.0,"fase":0.093,"baile":true},{"id":"n_18","artista":"Tobu & Itro","titulo":"Sunburst","dur":187.2,"bpm":128.0,"fase":0.012,"baile":true},{"id":"n_19","artista":"Ship Wrek & Zookeepers","titulo":"Ark","dur":175.4,"bpm":150.0,"fase":0.012,"baile":true},{"id":"n_20","artista":"Desmeon","titulo":"Hellcat","dur":224.9,"bpm":174.0,"fase":0.174,"baile":false},{"id":"n_21","artista":"Robin Hustin x TobiMorrow","titulo":"Light It Up (feat. Jex)","dur":182.8,"bpm":128.0,"fase":0.232,"baile":true},{"id":"n_22","artista":"Tobu","titulo":"Candyland","dur":197.0,"bpm":128.0,"fase":0.441,"baile":true},{"id":"n_23","artista":"Jim Yosef","titulo":"Firefly","dur":256.0,"bpm":130.0,"fase":0.337,"baile":true},{"id":"n_24","artista":"Elektronomia","titulo":"Energy","dur":196.3,"bpm":128.0,"fase":0.464,"baile":true},{"id":"n_25","artista":"Lost Sky","titulo":"Dreams pt. II (feat. Sara Skinner)","dur":215.0,"bpm":145.0,"fase":0.012,"baile":true},{"id":"n_26","artista":"Culture Code","titulo":"Make Me Move (feat. Karra)","dur":196.0,"bpm":95.0,"fase":0.395,"baile":true},{"id":"n_27","artista":"Anikdote","titulo":"Turn It Up","dur":245.4,"bpm":158.5,"fase":0.36,"baile":true},{"id":"n_28","artista":"Unknown Brain","titulo":"MATAFAKA (feat. Marvin Divine)","dur":246.3,"bpm":95.0,"fase":0.418,"baile":true},{"id":"n_29","artista":"JPB","titulo":"High","dur":192.0,"bpm":150.0,"fase":0.023,"baile":true},{"id":"n_30","artista":"Jim Yosef","titulo":"Link","dur":224.0,"bpm":100.0,"fase":0.441,"baile":true},{"id":"n_31","artista":"Lensko","titulo":"Let's Go!","dur":202.3,"bpm":128.0,"fase":0.151,"baile":true},{"id":"n_32","artista":"JJD","titulo":"Adventure","dur":274.3,"bpm":100.0,"fase":0.395,"baile":true},{"id":"n_33","artista":"Unknown Brain","titulo":"Why Do I? (feat. Bri Tolani)","dur":222.4,"bpm":116.0,"fase":0.012,"baile":true},{"id":"n_34","artista":"Elektronomia","titulo":"Limitless","dur":244.0,"bpm":128.0,"fase":0.0,"baile":true},{"id":"n_35","artista":"Vanze","titulo":"Forever (feat. Brenton Mattheus)","dur":250.8,"bpm":128.0,"fase":0.302,"baile":true},{"id":"n_36","artista":"Cartoon","titulo":"C U Again (feat. Mikk Mäe)","dur":200.8,"bpm":87.5,"fase":0.685,"baile":true},{"id":"n_37","artista":"Tobu","titulo":"Life","dur":177.4,"bpm":128.0,"fase":0.453,"baile":true},{"id":"n_38","artista":"Diamond Eyes","titulo":"Everything","dur":263.0,"bpm":140.0,"fase":0.023,"baile":true},{"id":"n_39","artista":"Diviners feat. Contacreast","titulo":"Tropic Love","dur":280.1,"bpm":105.0,"fase":0.023,"baile":true},{"id":"n_40","artista":"Laszlo","titulo":"Fall To Light","dur":181.4,"bpm":87.5,"fase":0.441,"baile":true},{"id":"n_41","artista":"Heuse & Zeus x Crona","titulo":"Pill (feat. Emma Sameth)","dur":130.7,"bpm":150.0,"fase":0.221,"baile":true},{"id":"n_42","artista":"RetroVision","titulo":"Puzzle","dur":169.6,"bpm":85.35,"fase":0.569,"baile":false},{"id":"n_43","artista":"K-391","titulo":"Earth","dur":230.0,"bpm":167.15,"fase":0.279,"baile":false},{"id":"n_44","artista":"Razihel","titulo":"Love U","dur":261.9,"bpm":140.0,"fase":0.418,"baile":true},{"id":"n_45","artista":"Prismo","titulo":"Stronger","dur":207.8,"bpm":140.0,"fase":0.267,"baile":true},{"id":"n_46","artista":"Lost Sky","titulo":"Where We Started (feat. Jex)","dur":222.8,"bpm":150.0,"fase":0.035,"baile":true},{"id":"n_47","artista":"JPB","titulo":"Defeat The Night (feat. Ashley Apollodor)","dur":253.0,"bpm":85.0,"fase":0.476,"baile":true},{"id":"n_48","artista":"Axol x Alex Skrindo","titulo":"You","dur":195.0,"bpm":128.0,"fase":0.29,"baile":true},{"id":"n_49","artista":"Clarx","titulo":"H.A.Y","dur":220.8,"bpm":113.0,"fase":0.209,"baile":true},{"id":"n_50","artista":"Lost Sky","titulo":"Fearless","dur":193.0,"bpm":110.0,"fase":0.0,"baile":true}]/*FIN*/;                 // { id, artista, titulo, dur, bpm, fase }
  const CLASICAS = { m_radio1: 'Boortsog', m_radio2: 'Suafa\'i', m_radio3: 'Bell Song', m_radio4: 'Spring', m_radio5: 'Caramel', m_radio6: 'Furry Friends', m_radio7: 'Yummy Flavor', m_nana: 'Hawaiian Lullaby' };
  CANCIONES.forEach((c) => { CAT[c.id] = ['m', 0.5, 10, '', 0, 'música: ' + c.titulo]; });
  const tituloDe = (id) => { const c = CANCIONES.find((x) => x.id === id); return c ? `${c.artista} – ${c.titulo}` : (CLASICAS[id] || ''); };
  const MAX_EFECTOS = 3, MAX_AMBIENTE = 2, PATO = { m: 0.35, a: 0.5, e: 0.85 };   // cuánto queda cuando Lumi habla
  LV.SONIDOS = Object.keys(CAT);

  /* ── Las reglas, sin audio (así se pueden probar solas): qué pasa con cada petición ── */
  function crearReglas(reloj = () => performance.now()) {
    const R = { musica: new Map(), ambiente: new Set(), efectos: new Map(), ultimo: {}, bloqueos: new Set(), seq: 0 };
    /** Qué música debería sonar ahora (o null). */
    R.musicaActiva = () => {
      if (R.bloqueos.size) return null;
      let mejor = null; R.musica.forEach((p) => { if (!mejor || p.prio > mejor.prio || (p.prio === mejor.prio && p.seq > mejor.seq)) mejor = p; });
      return mejor;
    };
    R.pedirMusica = (clave, id, prio, extra = {}) => { R.musica.set(clave, { clave, id, prio: prio ?? CAT[id][2], seq: ++R.seq, ...extra }); return R.musicaActiva(); };
    R.soltarMusica = (clave) => { R.musica.delete(clave); return R.musicaActiva(); };
    R.ambienteOk = (id) => R.ambiente.has(id) || R.ambiente.size < MAX_AMBIENTE;
    /** ¿Puede sonar este efecto? Devuelve { ok, quitar: id que hay que cortar para hacerle sitio } */
    R.efecto = (id, prio) => {
      const c = CAT[id]; if (!c) return { ok: false, por: 'no existe' };
      const t = reloj(); prio = prio ?? c[2];
      if (R.bloqueos.size && prio < 90) return { ok: false, por: 'bloqueo' };
      if (R.ultimo[id] != null && t - R.ultimo[id] < c[4]) return { ok: false, por: 'espera' };
      for (const [k, e] of R.efectos) if (t > e.fin) R.efectos.delete(k);
      let quitar = null;
      for (const [k, e] of R.efectos) {
        if (c[3] && CAT[e.id][3] === c[3]) { if (prio > e.prio) quitar = k; else return { ok: false, por: 'grupo' }; }
      }
      if (!quitar && R.efectos.size >= MAX_EFECTOS) {
        let menor = null; R.efectos.forEach((e, k) => { if (!menor || e.prio < menor.prio) menor = { ...e, k }; });
        if (menor && prio > menor.prio) quitar = menor.k; else return { ok: false, por: 'lleno' };
      }
      return { ok: true, quitar, prio };
    };
    R.apuntarEfecto = (k, id, prio, dur) => { const t = reloj(); R.ultimo[id] = t; R.efectos.set(k, { id, prio, fin: t + dur }); };
    return R;
  }

  /* ── El director, con audio de verdad ── */
  const S = { on: ls.get('lumi.sonidos') !== '0', maestro: Math.max(0, Math.min(1, +(ls.get('lumi.volumen') || 0.8))), reglas: crearReglas() };
  const pistas = new Map();                 // id → <audio>
  const vivos = new Map();                  // clave → { a, id, canal, vol, objetivo, parar }
  let pendientes = [], ctxDuck = 1, ultCtx = {}, rotulo = null, k0 = 0;
  const url = (id) => `/bienvenida/audio/${id}.mp3`;
  /* Un <audio> que falló al cargar (servidor ocupado, red que se corta…) queda roto para siempre: cada play() da
   * NotSupportedError. Por eso uno con error se tira y se crea otro, y se reintenta con espera creciente (2 s, 4 s… 30 s). */
  const averias = {};                       // id → { n: fallos seguidos, hasta: no reintentar antes de (ms) }
  const averiado = (id) => !!averias[id] && averias[id].hasta > performance.now();
  function averia(id, a) {
    const f = averias[id] || (averias[id] = { n: 0, hasta: 0 });
    f.n++; f.hasta = performance.now() + Math.min(30000, 1000 * 2 ** Math.min(f.n, 5));
    if (pistas.get(id) === a) pistas.delete(id);
    for (const [k, v] of vivos) if (v.a === a) { a.__quiere = false; vivos.delete(k); }
  }
  function pista(id, nueva) {
    if (!nueva && pistas.has(id)) { const a = pistas.get(id); if (!a.error) return a; pistas.delete(id); }
    const a = new Audio(url(id)); a.preload = CAT[id][0] === 'e' ? 'auto' : 'none'; if (!nueva) pistas.set(id, a); return a;
  }
  function tocar(a) {
    const p = a.play(); if (p && p.catch) p.catch((e) => {
      if (e && e.name === 'NotAllowedError') { if (!pendientes.includes(a)) pendientes.push(a); }
      else if (a.error && a.__id) averia(a.__id, a);           // no se pudo cargar: se rehará y se reintentará luego
    });
  }
  const desbloquear = () => { const p = pendientes; pendientes = []; p.forEach((a) => { if (a.__quiere) tocar(a); }); };
  ['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, desbloquear, true));

  /** ¿Se puede oír algo ahora? (habitación a la vista, sin chat, sin juego, pestaña visible) */
  function escena() {
    const r = document.getElementById('lumi-hola');
    const fase = LV.escena && LV.escena.fase ? LV.escena.fase() : 'waiting';
    const visible = !!(r && r.isConnected && !document.hidden && !r.classList.contains('chatmode') && r.style.display !== 'none' && !window.__lumiJugando && fase !== 'chat' && fase !== 'intro');
    return { visible, fase, hablando: !!window.__lumiHablando };
  }
  function rotular(id) {
    if ((document.documentElement.getAttribute('data-aula-profile') || '') !== 'sordera') return;
    const r = document.getElementById('lumi-hola'); if (!r) return;
    if (!rotulo || !rotulo.isConnected) {
      rotulo = document.createElement('div'); rotulo.className = 'lv-rotulo'; rotulo.setAttribute('role', 'status'); rotulo.setAttribute('aria-live', 'polite');
      rotulo.style.cssText = 'position:absolute;left:1rem;bottom:4.2rem;z-index:40;background:#1d2340;color:#fff;border-radius:999px;padding:.35rem .9rem;font:600 1rem/1.3 system-ui,sans-serif;pointer-events:none;opacity:0;transition:opacity .3s';
      r.append(rotulo);
    }
    rotulo.textContent = '🔊 ' + (CAT[id] ? CAT[id][5] : id); rotulo.style.opacity = '1';
    clearTimeout(rotular.t); rotular.t = setTimeout(() => { if (rotulo) rotulo.style.opacity = '0'; }, 2600);
  }
  function arrancar(clave, id, canal, { vol = 1, bucle = false, desde = 0, alAcabar = null, fundido = 600 } = {}) {
    const a = canal === 'e' ? pista(id, true) : pista(id);
    a.loop = bucle; a.__quiere = true; a.volume = 0; a.__id = id;
    // la música y el ambiente reutilizan su <audio>: sin «desde» empieza por el principio, no donde se quedó la otra vez
    if (canal !== 'e') { try { a.currentTime = desde && isFinite(desde) ? desde : 0; } catch (e) { /* */ } }
    a.onended = () => { if (vivos.get(clave) && vivos.get(clave).a === a) { vivos.delete(clave); if (alAcabar) alAcabar(); } };
    a.onerror = () => averia(id, a);
    a.onplaying = () => { delete averias[id]; };
    const v = { a, id, canal, vol: CAT[id][1] * vol, objetivo: 1, fundido: Math.max(1, fundido), muere: false };
    vivos.set(clave, v); tocar(a); rotular(id);
    return v;
  }
  const vivoDe = (clave) => { for (const [k, v] of vivos) if (k.startsWith('m:' + clave + ':') && !v.muere) return v.a; return null; };
  function apagar(clave, ms = 500, pausar = false) {
    const v = vivos.get(clave); if (!v) return; v.objetivo = 0; v.fundido = Math.max(1, ms); v.muere = true; v.pausar = pausar;
  }
  // el bucle de volumen: 20 veces por segundo, suave
  setInterval(() => {
    const c = escena(); ultCtx = c;
    ctxDuck = c.hablando ? 1 : 0;
    // música: la que toca según las reglas (si la habitación está a la vista y el sonido encendido)
    const quiere = S.on && c.visible ? S.reglas.musicaActiva() : null;
    vivos.forEach((v, k) => { if (v.canal === 'm' && (!quiere || k !== 'm:' + quiere.clave + ':' + quiere.id) && !v.muere) apagar(k, 700, true); });
    if (quiere) {
      const k = 'm:' + quiere.clave + ':' + quiere.id;
      const v = vivos.get(k);
      if (!v) { if (!averiado(quiere.id)) arrancar(k, quiere.id, 'm', { vol: quiere.vol || 1, bucle: !!quiere.bucle, desde: quiere.pos || 0, alAcabar: () => { const p = S.reglas.musica.get(quiere.clave); if (p && p.id === quiere.id) { S.reglas.soltarMusica(quiere.clave); if (p.alAcabar) p.alAcabar(); } }, fundido: 900 }); }
      else if (v.muere) { v.muere = false; v.objetivo = 1; v.__quiere = true; if (v.a.paused) tocar(v.a); }
    }
    cartelSuena(quiere && quiere.clave === 'radio' ? quiere.id : null);   // ♪ solo cuando de verdad suena la radio
    // ambiente: solo si se ve la habitación
    vivos.forEach((v, k) => { if (v.canal === 'a' && (!S.on || !c.visible || !S.reglas.ambiente.has(v.id)) && !v.muere) apagar(k, 1200); });
    if (S.on && c.visible) S.reglas.ambiente.forEach((id) => { const k = 'a:' + id; if (!vivos.has(k) || vivos.get(k).muere) { if (vivos.has(k)) { const v = vivos.get(k); v.muere = false; v.objetivo = 1; } else if (!averiado(id)) arrancar(k, id, 'a', { bucle: true, fundido: 1500 }); } });
    if (!S.on || !c.visible) vivos.forEach((v, k) => { if (v.canal === 'e' && !v.muere) apagar(k, 300); });
    // fundidos y volumen final
    const paso = 50;
    vivos.forEach((v, k) => {
      const meta = v.objetivo * v.vol * S.maestro * (ctxDuck ? PATO[v.canal] : 1) * (S.reglas.bloqueos.size && v.canal === 'a' ? 0.4 : 1);
      const a = v.a, d = paso / v.fundido;
      let x = a.volume + Math.sign(meta - a.volume) * Math.min(Math.abs(meta - a.volume), Math.max(d * v.vol * S.maestro, 0.004));
      x = Math.max(0, Math.min(1, x)); a.volume = x;
      if (v.muere && x <= 0.001) {
        a.__quiere = false; a.pause();
        if (v.canal === 'm' && v.pausar) { const p = [...S.reglas.musica.values()].find((q) => 'm:' + q.clave + ':' + q.id === k); if (p) p.pos = a.currentTime; }
        vivos.delete(k);
      }
    });
  }, 50);
  document.addEventListener('visibilitychange', () => { if (document.hidden) vivos.forEach((v, k) => { if (v.canal !== 'm') apagar(k, 1); }); });

  /* ── Spec 038b · el cancionero: las canciones nuevas aparecen poco a poco (como mucho 2 al día) ──
   *  · al principio: las de siempre y 3 nuevas;  · al poner la radio: 1 de cada 4 veces puede sonar una que aún no conocíais;
   *  · al terminar un juego de baile: 1 de cada 3.  Lo descubierto se guarda con lo de Lumi (reiniciar la simulación lo borra). */
  const RADIO = ['m_radio1', 'm_radio2', 'm_radio3', 'm_radio4', 'm_radio5', 'm_radio6', 'm_radio7'];
  const hoy = () => new Date().toISOString().slice(0, 10);
  function cancionero() {
    let c = null; try { c = JSON.parse(ls.get('lumi.canciones') || 'null'); } catch (e) { /* */ }
    if (!c || !Array.isArray(c.abiertas)) {
      c = { abiertas: CANCIONES.slice().sort(() => Math.random() - 0.5).slice(0, 3).map((x) => x.id), dia: hoy(), nuevasHoy: 0 };
      ls.set('lumi.canciones', JSON.stringify(c));
    }
    c.abiertas = c.abiertas.filter((id) => CAT[id]);
    if (c.dia !== hoy()) { c.dia = hoy(); c.nuevasHoy = 0; }
    return c;
  }
  const guardarCancionero = (c) => ls.set('lumi.canciones', JSON.stringify(c));
  /** Puede abrir una canción nueva (con la probabilidad dada y el tope diario). Devuelve su id o null. */
  function quizaNueva(prob) {
    const c = cancionero(), cerradas = CANCIONES.filter((x) => !c.abiertas.includes(x.id));
    if (!cerradas.length || c.nuevasHoy >= 2 || Math.random() >= prob) return null;
    const n = cerradas[Math.floor(Math.random() * cerradas.length)];
    c.abiertas.push(n.id); c.nuevasHoy++; guardarCancionero(c);
    return n.id;
  }
  let colaRadio = [];
  function siguienteRadio() {
    const noche = LV.escena && LV.escena.noche ? LV.escena.noche() : false;
    if (noche && Math.random() < 0.5) return { id: 'm_nana' };
    const nueva = quizaNueva(0.25); if (nueva) return { id: nueva, nueva: true };
    const todas = RADIO.concat(cancionero().abiertas);
    colaRadio = colaRadio.filter((id) => todas.includes(id));
    if (!colaRadio.length) colaRadio = todas.slice().sort(() => Math.random() - 0.5);
    return { id: colaRadio.shift() };
  }

  /* ── El cartelito de «♪ lo que suena»: texto pequeño en una esquina, sin fondo, y se va al acabar ── */
  let cartel = null, cartelId;
  function cartelSuena(id) {
    if (id === cartelId && (!id || (cartel && cartel.isConnected))) return; cartelId = id;
    const r = document.getElementById('lumi-hola');
    if (!id || !r) { if (cartel) cartel.style.opacity = '0'; return; }
    if (!cartel || !cartel.isConnected) {
      cartel = document.createElement('div'); cartel.className = 'lv-suena'; cartel.setAttribute('aria-hidden', 'true');
      cartel.style.cssText = 'position:absolute;right:.8rem;top:.6rem;z-index:30;font:500 .72rem/1.2 system-ui,sans-serif;color:rgba(40,30,20,.7);text-shadow:0 0 3px rgba(255,255,255,.8);pointer-events:none;opacity:0;transition:opacity .6s;max-width:40vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
      r.append(cartel);
    }
    const t = tituloDe(id); cartel.textContent = t ? '♪ ' + t : ''; cartel.style.opacity = t ? '1' : '0';
  }

  const API = {
    CAT, reglas: S.reglas,
    activo: () => S.on,
    encender(on) { S.on = !!on; ls.set('lumi.sonidos', on ? '1' : '0'); if (!on) vivos.forEach((v, k) => apagar(k, 300)); },
    volumen(v) { if (v == null) return S.maestro; S.maestro = Math.max(0, Math.min(1, +v || 0)); ls.set('lumi.volumen', String(S.maestro)); return S.maestro; },
    /** Pide una música con su prioridad. clave: quién la pide (una petición por clave). */
    musica(clave, id, op = {}) { if (!CAT[id] || CAT[id][0] !== 'm') return false; S.reglas.pedirMusica(clave, id, op.prio, { vol: op.vol, bucle: !!op.bucle, alAcabar: op.alAcabar }); return true; },
    soltar(clave) { S.reglas.soltarMusica(clave); },
    /** Empieza a descargar una música que va a hacer falta enseguida (así suena a tiempo y no segundos tarde). */
    precargar(id) {
      if (!S.on || !CAT[id] || CAT[id][0] === 'e' || averiado(id)) return false;
      const a = pista(id); if (a.preload === 'auto') return true;
      a.preload = 'auto'; if (a.paused && a.readyState === 0) { try { a.load(); } catch (e) { /* */ } }
      return true;
    },
    /** ¿Está sonando de verdad la música que pidió esta clave? (no solo pedida: cargada y en marcha) */
    suena(clave) { for (const [k, v] of vivos) if (k.startsWith('m:' + clave + ':') && !v.muere && !v.a.paused) return true; return false; },
    /** La radio (spec 038b): una canción por cada vez que se enciende. Suena como mínimo 1 minuto aunque se apague
     *  antes; si al minuto le queda poco, acaba la canción. Al terminar, la radio se apaga sola. */
    radio(on) {
      const R = API.__r;
      if (!on) {
        if (!R || R.soltando) return;
        R.soltando = true;
        const corta = () => {
          if (API.__r !== R) return;
          const a = vivoDe('radio'), queda = a && isFinite(a.duration) ? a.duration - a.currentTime : 0;
          if (queda > 0 && queda < 45) return;                            // le queda poco: que acabe la canción
          API.__r = null; S.reglas.soltarMusica('radio'); cartelSuena(null);
        };
        const falta = 60000 - (performance.now() - R.t0);
        if (falta > 0) R.timer = setTimeout(corta, falta); else corta();
        return;
      }
      if (R) { if (R.soltando) { R.soltando = false; clearTimeout(R.timer); } return; }
      const s = siguienteRadio(), yo = { t0: performance.now(), id: s.id, soltando: false };
      API.__r = yo;
      S.reglas.pedirMusica('radio', s.id, 10, { alAcabar: () => {
        if (API.__r !== yo) return; API.__r = null; cartelSuena(null);
        const W = LV.escena && LV.escena.W; if (W && W.radio && !W.fiesta) { W.radio = false; try { LV.escena.mundo.sync(); } catch (e) { /* */ } }
      } });
      cartelSuena(s.id);
      if (s.nueva) setTimeout(() => { try { const E = LV.escena; if (E && E.decir && E.libre && E.libre()) E.decir(['¡Uy! Esta canción no la conocía… ¡me encanta! 🎶', '¡Canción nueva en la radio! 📻✨', '¿Y esta? ¡Qué marcha! 🕺'][Math.floor(Math.random() * 3)]); } catch (e) { /* */ } }, 2500);
    },
    /** Para los juegos de baile: una canción con marcha y su pulso. Al terminar una partida puede aparecer otra. */
    cancionBaile() {
      const c = cancionero(), pool = CANCIONES.filter((x) => x.baile && c.abiertas.includes(x.id));   // solo las de pulso fiable
      const todas = CANCIONES.filter((y) => y.baile), x = (pool.length ? pool : todas)[Math.floor(Math.random() * (pool.length || todas.length))];
      return x ? { ...x, url: url(x.id), nombre: `${x.artista} – ${x.titulo}` } : null;
    },
    trasBaile() { const n = quizaNueva(0.34); return n ? tituloDe(n) : null; },
    canciones: () => { const c = cancionero(); return { abiertas: c.abiertas.length, total: CANCIONES.length, nuevasHoy: c.nuevasHoy }; },
    tituloDe,
    ambiente(id, on) { if (!CAT[id] || CAT[id][0] !== 'a') return false; if (!on) { S.reglas.ambiente.delete(id); return true; } if (!S.reglas.ambienteOk(id)) return false; S.reglas.ambiente.add(id); return true; },
    /** Un efecto corto. op: { vol, retraso, prio }. Devuelve true si va a sonar. */
    efecto(id, op = {}) {
      if (!S.on || !CAT[id] || CAT[id][0] !== 'e') return false;
      const c = escena(); if (!c.visible) return false;
      const dale = () => {
        const r = S.reglas.efecto(id, op.prio); if (!r.ok) return false;
        if (r.quitar) apagar('e:' + r.quitar, 150);
        const k = id + ':' + (++k0);
        S.reglas.apuntarEfecto(k, id, r.prio, 6500);
        arrancar('e:' + k, id, 'e', { vol: op.vol || 1, fundido: 40 });
        return true;
      };
      if (op.retraso) { setTimeout(dale, op.retraso); return true; }
      return dale();
    },
    miau() { return API.efecto(['e_miau1', 'e_miau2', 'e_miau3'][Math.floor(Math.random() * 3)]); },
    /** Pisadas de gigante: un golpe grave hecho al momento (no hay archivo). */
    pisada(fuerza = 1) {
      if (!S.on || !escena().visible) return false;
      try {
        const ctx = API.__ctx || (API.__ctx = new (window.AudioContext || window.webkitAudioContext)()); if (ctx.state === 'suspended') ctx.resume();
        const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
        o.type = 'sine'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.35);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.55 * fuerza * S.maestro, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.55); rotular('¡BUM! pisadas enormes');
        return true;
      } catch (e) { return false; }
    },
    /** ¡Pop! (aparecer y desaparecer del modo kawaii), hecho al momento. */
    pop() {
      if (!S.on || !escena().visible) return false;
      try {
        const ctx = API.__ctx || (API.__ctx = new (window.AudioContext || window.webkitAudioContext)()); if (ctx.state === 'suspended') ctx.resume();
        const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
        o.type = 'sine'; o.frequency.setValueAtTime(380, t); o.frequency.exponentialRampToValueAtTime(1300, t + 0.08);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35 * S.maestro, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.18); rotular('¡pop!');
        return true;
      } catch (e) { return false; }
    },
    /** Otra música de la app suena (modo oscuro, La Liberación): la nuestra se calla mientras dure. */
    bloqueo(motivo, on) { if (on) S.reglas.bloqueos.add(motivo); else S.reglas.bloqueos.delete(motivo); },
    callarTodo() { S.reglas.musica.clear(); S.reglas.ambiente.clear(); if (API.__r) clearTimeout(API.__r.timer); API.__r = null; cartelSuena(null); vivos.forEach((v, k) => apagar(k, 300)); },
    estado: () => ({ on: S.on, maestro: S.maestro, escena: ultCtx, musica: (S.reglas.musicaActiva() || {}).id || null, peticiones: [...S.reglas.musica.values()].map((p) => `${p.clave}:${p.id}:${p.prio}`),
      ambiente: [...S.reglas.ambiente], sonando: [...vivos.entries()].filter(([, v]) => !v.muere).map(([k, v]) => `${k}@${v.a.volume.toFixed(2)}`), bloqueos: [...S.reglas.bloqueos] }),
    /** Pruebas de las reglas (sin audio). */
    pruebas() {
      let t = 0; const R = crearReglas(() => t), mal = [];
      const ok = (c, m) => { if (!c) mal.push(m); };
      R.pedirMusica('radio', 'm_radio1'); ok(R.musicaActiva().id === 'm_radio1', 'radio sola');
      R.pedirMusica('reloj', 'm_tension'); ok(R.musicaActiva().id === 'm_tension', 'la tensión tapa la radio');
      R.pedirMusica('kawaii', 'm_kawaii'); ok(R.musicaActiva().id === 'm_kawaii', 'kawaii por encima');
      R.soltarMusica('kawaii'); ok(R.musicaActiva().id === 'm_tension', 'vuelve la tensión');
      R.soltarMusica('reloj'); ok(R.musicaActiva().id === 'm_radio1', 'vuelve la radio');
      R.bloqueos.add('oscuro'); ok(R.musicaActiva() === null, 'el modo oscuro calla la música'); R.bloqueos.delete('oscuro');
      R.pedirMusica('matrix', 'm_matrix'); ok(R.musicaActiva().id === 'm_matrix', 'matrix manda'); R.soltarMusica('matrix');
      let r = R.efecto('e_trueno'); ok(r.ok, 'trueno'); R.apuntarEfecto('a', 'e_trueno', 90, 6000);
      r = R.efecto('e_trueno'); ok(!r.ok && r.por === 'espera', 'no dos truenos seguidos');
      r = R.efecto('e_miau1'); ok(r.ok, 'miau'); R.apuntarEfecto('b', 'e_miau1', 30, 1000);
      r = R.efecto('e_miau2'); ok(!r.ok && r.por === 'grupo', 'Michi no maúlla dos veces a la vez');
      r = R.efecto('e_bufido'); ok(r.ok && r.quitar === 'b', 'el bufido corta el miau'); R.efectos.delete('b'); R.apuntarEfecto('c', 'e_bufido', 50, 3000);
      r = R.efecto('e_paginas'); ok(r.ok, 'páginas'); R.apuntarEfecto('d', 'e_paginas', 20, 3000);
      r = R.efecto('e_escoba'); ok(!r.ok && r.por === 'lleno', 'como mucho 3 efectos');
      t = 1000; r = R.efecto('e_toc'); ok(r.ok && r.quitar === 'd', 'el toc toc quita lo menos importante');
      t = 200000; r = R.efecto('e_trueno'); ok(r.ok, 'el trueno vuelve a sonar más tarde');
      R.bloqueos.add('liberacion'); ok(!R.efecto('e_paginas').ok && R.efecto('e_trueno').ok, 'en La Liberación solo el trueno'); R.bloqueos.delete('liberacion');
      ok(R.ambienteOk('a_lluvia'), 'lluvia'); R.ambiente.add('a_lluvia'); R.ambiente.add('a_ronquido'); ok(!R.ambienteOk('a_x'), 'como mucho 2 ambientes');
      return { reglas: `${19 - mal.length}/19`, mal };
    },
  };
  LV.sonido = API;
  window.LumiSonido = API;

  /* ── El oído de la casa: mira lo que cambia (luz, radio, ordenador, lluvia, sueño, lo que hace Lumi, Michi) y lo hace
   *    sonar. Así las acciones no tienen que saber nada de sonidos y nada suena dos veces. ── */
  const ACCION = {          // id de la acción: [sonido, retraso ms, repetir cada ms (0 = una vez), cerca de (x)]
    leer_periodico: ['e_paginas', 2600, 11000], leer_libro: ['e_paginas', 2600, 12000], leer_cama: ['e_paginas', 3500, 14000],
    barrer: ['e_escoba', 1800, 4200], regar: ['e_hojas', 2500, 0], recoger: ['e_tirar', 0, 0, 'papelera'], recoger_caca: ['e_tirar', 0, 0, 'papelera'],
    desayunar: ['e_sarten', 0, 0, 'puerta'], comer: ['e_sarten', 0, 0, 'puerta'], cenar: ['e_sarten', 0, 0, 'puerta'],
    mimar_gato: ['miau', 1500, 0], jugar_gato: ['miau', 2200, 0], dar_comer_gato: ['miau', 600, 0],
    dormir: ['e_bostezo', 900, 0], siesta: ['e_bostezo', 900, 0],
  };
  const MUSICA_EVENTO = { fiesta: 'm_fiesta' };
  let antes = null, acc = null, accT = 0, accVeces = 0, gatoAntes = '', dormidoT = 0;
  function oir() {
    const E = LV.escena; if (!E || !E.W) return;
    // la música propia del modo oscuro y de La Liberación manda: la nuestra se calla
    API.bloqueo('oscuro', !!(LV.musicaOscura && LV.musicaOscura.sonando()));
    API.bloqueo('liberacion', !!(LV.musicaLiberacion && LV.musicaLiberacion.sonando()));
    const W = E.W, fase = E.fase(), casa = fase === 'waiting' || fase === 'sleep' || fase === 'joke' || fase === 'mood';
    const ahora = { luz: !!W.luz, radio: !!W.radio, ordenador: !!W.ordenador, clima: W.clima, dormido: !!E.durmiendo() };
    if (antes && casa) {
      if (ahora.luz !== antes.luz) API.efecto('e_interruptor');
      if (ahora.ordenador && !antes.ordenador) API.efecto('e_arranque');
      if (!ahora.dormido && antes.dormido) API.efecto('e_bostezo', { retraso: 500 });
    }
    // radio (salvo en la fiesta, que trae su música)
    const ev = E.actual();
    API.radio(ahora.radio && casa && !MUSICA_EVENTO[ev]);
    Object.keys(MUSICA_EVENTO).forEach((id) => { if (ev === id) { if (!API.reglas.musica.has('evento:' + id)) API.musica('evento:' + id, MUSICA_EVENTO[id]); } else API.soltar('evento:' + id); });
    // lluvia de fondo; ronquidos bajitos si lleva un rato dormida y no hay música
    API.ambiente('a_lluvia', ahora.clima === 'lluvia' || ahora.clima === 'tormenta');
    if (ahora.dormido) { if (!dormidoT) dormidoT = Date.now(); } else dormidoT = 0;
    API.ambiente('a_ronquido', !!dormidoT && Date.now() - dormidoT > 6000 && !API.reglas.musicaActiva());
    // lo que hace Lumi
    if (ev !== acc) { acc = ev; accT = Date.now(); accVeces = 0; }
    const s = ACCION[acc];
    if (s && casa) {
      const t = Date.now() - accT, cerca = s[3] ? Math.abs(E.lumiX() - (LV.X[s[3]] || 0)) < 260 : true;
      if (cerca && ((accVeces === 0 && t >= s[1]) || (s[2] && accVeces > 0 && t >= s[1] + s[2] * accVeces && accVeces < 4))) {
        accVeces++; if (s[0] === 'miau') API.miau(); else API.efecto(s[0]);
      }
    }
    // Michi: maúlla cuando dice algo (no cuando susurra cosas siniestras) y bufa cuando se eriza
    const ge = E.gato && E.gato.el; if (ge) {
      const c = ge.getAttribute('class') || '';
      const tiene = (k) => (' ' + c + ' ').includes(' ' + k + ' ');
      if (tiene('erizado') && !gatoAntes.includes(' erizado ')) API.efecto('e_bufido');
      else if (tiene('maulla') && !gatoAntes.includes(' maulla ') && !tiene('siniestro')) API.miau();
      gatoAntes = ' ' + c + ' ';
    }
    antes = ahora;
  }
  setInterval(() => { try { oir(); } catch (e) { /* el oído nunca rompe la casa */ } }, 250);
  // el botón 🎵 de la barra de la habitación: enciende o apaga los sonidos de la casa (la voz de Lumi va aparte)
  window.addEventListener('lumi:escena', () => {
    const r = LV.escena && LV.escena.root, bar = r && r.querySelector('.lh-bar'); if (!bar || bar.querySelector('.lv-son-btn')) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'lv-son-btn';
    const pinta = () => { b.textContent = S.on ? '🎵 Sonidos' : '🔕 Sin sonidos'; b.setAttribute('aria-pressed', String(S.on)); b.title = S.on ? 'Apagar los sonidos y la música de la casa' : 'Encender los sonidos y la música de la casa'; };
    b.onclick = () => { API.encender(!S.on); pinta(); }; pinta(); bar.prepend(b);
  });
  // pájaros por la ventana (lumi_mundo.js avisa cuando pasa uno)
  LV.alPajaro = () => { const E = LV.escena; if (E && E.W && E.W.cortinas) API.efecto('e_pajaros'); };
})();
