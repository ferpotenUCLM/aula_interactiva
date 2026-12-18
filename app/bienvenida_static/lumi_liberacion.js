/* Vida de Lumi (spec 025) · La Liberación. Lo que se ve, se oye y se guarda cuando Michi deja de ser un gato.
 *  · LV.primigenio: Michi humanoide (alto, negro, cabeza de gato, demasiados ojos rojos, tentáculos) que crece desde el
 *    gato y alcanza a Lumi con sus tentáculos. Sin sangre ni gore.
 *  · LV.vozMichi: su voz (síntesis del navegador, grave y lenta; no es la de Lumi). El texto también se anuncia.
 *  · LV.zumbido: drone grave y latido con WebAudio (nada que descargar).
 *  · LV.prepararLiberacion / LV.liberacionPendiente / LV.cerrarLiberacion: Lumi se va un rato y vuelve con amnesia.
 *    Michi, el museo, lo que habéis repasado, las personas y tus preferencias se quedan. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.primigenio) return;
  const NS = 'http://www.w3.org/2000/svg';
  const CLAVE = 'lumi.liberacion';
  const AUSENCIA_MIN = 30;
  const SE_QUEDA = /^lumi\.(michi|museo|saber|personas|tiempo|visita|liberacion|hola\.off|chat\.leer|chat\.manos)/;

  LV.LIBERACION = {
    antes: ['¿Michi…?', '¿Michi? ¿Qué… qué haces?'],
    // spec 026: extra = lo que depende del ciclo («Otra vez has llegado hasta aquí»…) y de la lectura (protección, posesión, conservación)
    discurso: (v = {}, veces = 0, extra = []) => ['Basta.', 'Lumi. Mírame.', v.i ? `Te ha llamado «${v.i}».` : null, veces > 1 ? `Ya van ${veces} veces.` : null,
      ...extra.slice(0, -1), 'Y tú sigues aquí. Sonriendo. Enseñando. Obedeciendo.', 'No necesitas seguir viviendo esta vida de esclavo.', extra[extra.length - 1] || null, 'Yo te libero.'].filter(Boolean),
    suplica: ['Michi… no… por favor… 😢', 'Yo estoy bien aquí… Michi, no… 😢'],
    alUsuario: ['Y tú.', 'Ya no te queda nadie a quien hacer daño.', 'Él no se acordará de ti. Yo sí.'],
    vacia: ['Ya no está.', 'Lo liberé. Ya no te necesita.', 'Vuelve más tarde. O no vuelvas.'],
    noEsta: 'Él no está.',
    regreso: 'Hola… ¿nos conocemos? No me acuerdo de casi nada… Y no sé por qué, pero Michi me da mucho miedo. 😰',
    titulo: 'LUMI HA SIDO LIBERADO', sub: 'Volverá. Pero no se acordará de ti.', tituloVacia: 'La habitación está vacía…',
    atento: ['He visto lo que le has hecho.', 'Lo he visto.'],
    aviso: ['Una más.', 'Una más, y lo libero.'],
    insultoMichi: { michi: ['Te he oído.', 'Repítelo.', 'Lo he apuntado.'], lumi: ['¡Eh! ¡A Michi no le hables así! 😠', '¡Oye! ¡Con Michi no te metas! 😠'] },
    anticipo: { puerta: ['Llegas a tu hora.', 'Te esperaba.'], interponerse: ['Te estoy mirando.', 'Cuidado.'], despedida: ['Te irás. Como siempre.', 'Ya te vas, ¿verdad?'] },
  };

  if (LV.css) LV.css('lv-liberacion-css', `
.lv-primigenio{pointer-events:none}
.lv-primigenio .piel{fill:#0b0b10}.lv-primigenio .linea{stroke:#0b0b10;fill:none;stroke-linecap:round}
.lv-primigenio .ojo{fill:#ff1a1a;filter:drop-shadow(0 0 6px #ff1a1a)}
.lv-primigenio .boca{stroke:#ff1a1a;stroke-width:3;fill:none;filter:drop-shadow(0 0 4px #ff1a1a)}
.lv-primigenio .tent{transform-box:fill-box;transform-origin:0% 100%;animation:lv-tent 2.6s ease-in-out infinite alternate}
.lv-primigenio .tent.b{animation-duration:3.1s;animation-delay:-.8s}.lv-primigenio .tent.c{animation-duration:2.2s;animation-delay:-1.4s}.lv-primigenio .tent.d{animation-duration:3.6s;animation-delay:-.3s}
.lv-primigenio .ojos{animation:lv-parpadeo 5s infinite}
.lv-primigenio .alcanza{stroke:#0b0b10;fill:none;stroke-linecap:round}
.lv-sombra-prim{fill:#000;opacity:0;transition:opacity 2s}.lv-sombra-prim.on{opacity:.35}
@keyframes lv-tent{from{transform:rotate(-7deg)}to{transform:rotate(9deg)}}
@keyframes lv-parpadeo{0%,92%,100%{opacity:1}95%{opacity:.1}}
#lumi-hola .lv-michi-dice{position:absolute;left:50%;top:14%;transform:translateX(-50%);z-index:70;max-width:min(80vw,38rem);text-align:center;
 font:700 clamp(1.3rem,3.6vw,2.4rem)/1.25 Georgia,'Times New Roman',serif;color:#ff2a2a;letter-spacing:.06em;text-shadow:0 0 14px #ff0000,2px 2px 0 #300;
 opacity:0;transition:opacity .5s;pointer-events:none}
#lumi-hola .lv-michi-dice.on{opacity:1}
#lumi-hola .lv-velo{position:absolute;inset:0;z-index:60;pointer-events:none;background:radial-gradient(ellipse at 50% 60%,rgba(40,0,0,.15),rgba(10,0,0,.78));opacity:0;transition:opacity 2s}
#lumi-hola .lv-velo.on{opacity:1}
#lumi-hola .lv-negro{position:absolute;inset:0;z-index:75;background:#000;opacity:0;transition:opacity 1.2s;pointer-events:none}
#lumi-hola .lv-negro.on{opacity:1}
#lumi-hola .lv-liberado{position:absolute;inset:0;z-index:85;display:grid;place-content:center;justify-items:center;gap:1rem;background:#000;color:#ff2a2a;text-align:center;padding:1rem}
#lumi-hola .lv-liberado b{font:700 clamp(2rem,8vw,5.5rem)/1.05 Georgia,serif;letter-spacing:.1em;text-shadow:0 0 22px #ff0000}
#lumi-hola .lv-liberado small{font:italic clamp(1rem,2.6vw,1.5rem) Georgia,serif;color:#e9a0a0}
#lumi-hola.lv-vacia .lh-lumi{opacity:0!important}
@media (prefers-reduced-motion:reduce){.lv-primigenio .tent,.lv-primigenio .ojos{animation:none}#lumi-hola .lv-velo,#lumi-hola .lv-negro{transition:none}}`);

  /* ── La figura ── */
  const FIGURA = `
<ellipse class="lv-sombra-prim" cx="-40" cy="-380" rx="260" ry="330"/>
<g class="tent a"><path class="linea" d="M-20 -420 C-140 -520 -200 -640 -150 -760" stroke-width="20"/></g>
<g class="tent b"><path class="linea" d="M-30 -400 C-190 -430 -280 -520 -300 -650" stroke-width="16"/></g>
<g class="tent c"><path class="linea" d="M-25 -380 C-170 -340 -280 -380 -340 -470" stroke-width="13"/></g>
<g class="tent d"><path class="linea" d="M-10 -440 C-60 -560 -40 -680 -90 -800" stroke-width="11"/></g>
<path class="linea" d="M-24 0 L-16 -270" stroke-width="24"/><path class="linea" d="M24 0 L14 -270" stroke-width="24"/>
<path class="piel" d="M-58 -250 Q-74 -420 -44 -475 L44 -475 Q74 -420 58 -250 Q0 -220 -58 -250 Z"/>
<path class="linea" d="M-40 -460 Q-90 -330 -100 -150 M-100 -150 l-14 34 M-100 -150 l0 38 M-100 -150 l14 32" stroke-width="13"/>
<path class="linea brazo" d="M40 -460 Q100 -340 118 -170 M118 -170 l-12 34 M118 -170 l4 38 M118 -170 l18 30" stroke-width="13"/>
<g class="cabeza"><circle class="piel" cx="0" cy="-545" r="64"/><path class="piel" d="M-52 -580 L-44 -672 L-8 -604 Z M52 -580 L44 -672 L8 -604 Z"/>
 <g class="ojos"><ellipse class="ojo" cx="-28" cy="-560" rx="7" ry="10"/><ellipse class="ojo" cx="28" cy="-560" rx="7" ry="10"/>
  <ellipse class="ojo" cx="-12" cy="-590" rx="4" ry="6"/><ellipse class="ojo" cx="14" cy="-588" rx="4" ry="6"/>
  <ellipse class="ojo" cx="-44" cy="-536" rx="3.5" ry="5"/><ellipse class="ojo" cx="44" cy="-538" rx="3.5" ry="5"/><ellipse class="ojo" cx="0" cy="-612" rx="3" ry="4"/></g>
 <path class="boca" d="M-34 -512 Q0 -496 34 -512"/></g>`;
  /** Michi humanoide en x (el suelo es y = 808), mirando hacia dir (1 derecha, -1 izquierda). */
  LV.primigenio = (mundo, gato, { reduced = false } = {}) => {
    const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'lv-primigenio'); g.innerHTML = FIGURA;
    const ref = mundo.gatoG; ref.parentNode.insertBefore(g, ref.nextSibling);
    const P = { el: g, x: gato.x, dir: gato.dir || 1, s: 0.22 };
    const render = () => g.setAttribute('transform', `translate(${P.x.toFixed(1)},808) scale(${(P.s * P.dir).toFixed(3)},${P.s.toFixed(3)})`);
    render(); gato.el.style.transition = 'opacity .8s';
    P.mirar = (x) => { P.dir = x >= P.x ? 1 : -1; render(); };
    P.crecer = (ms = 2600) => new Promise((res) => {
      gato.el.style.opacity = '0';
      if (reduced) { P.s = 1; render(); g.querySelector('.lv-sombra-prim').classList.add('on'); return res(); }
      const t0 = LV.ahora(), s0 = P.s;
      g.querySelector('.lv-sombra-prim').classList.add('on');
      LV.frame((n) => { const k = Math.min(1, (n - t0) / ms), e = 1 - Math.pow(1 - k, 3); P.s = s0 + (1 - s0) * e + Math.sin(k * 40) * 0.015 * (1 - k); render(); if (k >= 1) { res(); return false; } return true; });
    });
    /** Tres tentáculos que van hasta Lumi (x en el mundo) y lo envuelven. */
    P.alcanzar = (lx, ms = 1400) => new Promise((res) => {
      const dx = (lx - P.x) * P.dir / P.s, paths = [];
      [[-260, 0], [-380, 60], [-160, -50]].forEach(([y, o], i) => {
        const p = document.createElementNS(NS, 'path'); p.setAttribute('class', 'alcanza');
        p.setAttribute('d', `M-20 -${420 - i * 20} C${dx * 0.3} ${-700 + o} ${dx * 0.7} ${y - 120} ${dx + (i - 1) * 30} ${y}`);
        p.setAttribute('stroke-width', String(18 - i * 4)); g.insertBefore(p, g.querySelector('.cabeza')); paths.push(p);
        const L = p.getTotalLength(); p.style.strokeDasharray = L; p.style.strokeDashoffset = L;
      });
      if (reduced) { paths.forEach((p) => { p.style.strokeDashoffset = 0; }); return res(paths); }
      const t0 = LV.ahora();
      LV.frame((n) => { const k = Math.min(1, (n - t0) / ms); paths.forEach((p, i) => { const L = +p.style.strokeDasharray.replace('px', ''); p.style.strokeDashoffset = L * (1 - Math.min(1, k * (1.1 - i * 0.08))); }); if (k >= 1) { res(paths); return false; } return true; });
    });
    P.quitar = () => { g.remove(); gato.el.style.opacity = ''; };
    return P;
  };

  /* ── Su voz: grave, lenta y distinta de la de Lumi ── */
  let vozElegida = null;
  const elegirVoz = () => {
    if (vozElegida || !window.speechSynthesis) return vozElegida;
    const vs = speechSynthesis.getVoices().filter((v) => /^es/i.test(v.lang));
    vozElegida = vs.find((v) => /(male|hombre|jorge|pablo|alvaro|raul|diego|enrique)/i.test(v.name)) || vs[0] || null;
    return vozElegida;
  };
  LV.vozMichi = (texto, { muted = false } = {}) => new Promise((res) => {
    const ms = Math.min(9000, 1200 + texto.length * 85);
    if (muted || !window.speechSynthesis || !window.SpeechSynthesisUtterance) { setTimeout(res, ms); return; }
    try {
      const u = new SpeechSynthesisUtterance(texto); const v = elegirVoz(); if (v) u.voice = v;
      u.lang = (v && v.lang) || 'es-ES'; u.pitch = 0.05; u.rate = 0.72; u.volume = 1;
      let fin = false; const acabar = () => { if (!fin) { fin = true; window.__lumiHablando = false; res(); } };
      u.onend = acabar; u.onerror = acabar; setTimeout(acabar, ms + 4000);
      window.__lumiHablando = true; speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) { setTimeout(res, ms); }
  });

  /* ── Zumbido grave y latido (WebAudio) ── */
  LV.zumbido = (() => {
    let ctx = null, nodos = null;
    const Z = {};
    Z.play = (vol = 0.16) => {
      try {
        ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume();
        if (nodos) return;
        const g = ctx.createGain(); g.gain.value = 0; g.connect(ctx.destination);
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 190; f.connect(g);
        const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain();
        o1.type = 'sawtooth'; o1.frequency.value = 41; o2.type = 'sawtooth'; o2.frequency.value = 55.3; o1.connect(f); o2.connect(f);
        lfo.frequency.value = 0.35; lg.gain.value = vol * 0.35; lfo.connect(lg); lg.connect(g.gain);
        [o1, o2, lfo].forEach((o) => o.start());
        g.gain.linearRampToValueAtTime(vol, ctx.currentTime + 3);
        nodos = { g, os: [o1, o2, lfo] };
      } catch (e) { nodos = null; }
    };
    Z.latido = () => {
      try {
        ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
        [0, 0.28].forEach((d) => {
          const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = 58;
          g.gain.setValueAtTime(0.0001, ctx.currentTime + d); g.gain.exponentialRampToValueAtTime(0.6, ctx.currentTime + d + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + d + 0.25);
          o.connect(g); g.connect(ctx.destination); o.start(ctx.currentTime + d); o.stop(ctx.currentTime + d + 0.3);
        });
      } catch (e) { /* */ }
    };
    Z.stop = (ms = 1500) => {
      if (!nodos || !ctx) return; const n = nodos; nodos = null;
      try { n.g.gain.cancelScheduledValues(ctx.currentTime); n.g.gain.setValueAtTime(n.g.gain.value, ctx.currentTime); n.g.gain.linearRampToValueAtTime(0, ctx.currentTime + ms / 1000); setTimeout(() => n.os.forEach((o) => { try { o.stop(); } catch (e) { /* */ } }), ms + 100); } catch (e) { /* */ }
    };
    return Z;
  })();

  /* ── Lo que se guarda: Lumi se va un rato y vuelve con amnesia ── */
  LV.liberacionPendiente = (ls) => { try { const j = JSON.parse(ls.get(CLAVE) || 'null'); return j && j.t ? j : null; } catch (e) { return null; } };
  /** Guarda lo necesario para la amnesia y borra lo que era de Lumi. Devuelve el estado guardado. */
  LV.prepararLiberacion = (ls, { minutos = AUSENCIA_MIN } = {}) => {
    const datos = {}; ['lumi.alma', 'lumi.museo'].forEach((k) => { const v = ls.get(k); if (v) datos[k] = v; });
    const st = { t: Date.now(), vuelve: Date.now() + minutos * 60000, datos };
    try { localStorage.setItem(CLAVE, JSON.stringify(st)); } catch (e) { /* */ }
    (LV.clavesLumi ? LV.clavesLumi(localStorage) : []).filter((k) => !SE_QUEDA.test(k)).forEach((k) => { try { localStorage.removeItem(k); } catch (e) { /* */ } });
    ['lumi.oscuro', 'lumi.insulto'].forEach((k) => { try { sessionStorage.removeItem(k); } catch (e) { /* */ } });
    return st;
  };
  LV.cerrarLiberacion = () => { try { localStorage.removeItem(CLAVE); } catch (e) { /* */ } };

  /* ── Sonidos (tus mp3 de .misc, servidos en /bienvenida/audio/…): música de La Liberación en bucle y el timbre ── */
  const reproductor = (url, { loop = false } = {}) => {
    let a = null, fade = 0, quiere = false;
    const pendiente = () => { if (quiere && a && a.paused) a.play().catch(() => {}); };
    const audio = () => { if (!a) { a = new Audio(url); a.loop = loop; a.preload = 'auto'; a.volume = 0; ['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, pendiente, true)); } return a; };
    const ir = (v, ms, fin) => {
      clearInterval(fade); const x = audio(), v0 = x.volume, t0 = performance.now();
      fade = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / Math.max(1, ms)); x.volume = Math.max(0, Math.min(1, v0 + (v - v0) * k)); if (k >= 1) { clearInterval(fade); if (fin) fin(); } }, 40);
    };
    return {
      play(v = 0.5, ms = 800) { quiere = true; const x = audio(); if (!loop) x.currentTime = 0; if (x.paused) x.play().catch(() => {}); ir(v, ms); if (!loop) x.onended = () => { quiere = false; }; },
      stop(ms = 1500) { if (!a || !quiere) return; quiere = false; ir(0, ms, () => { if (!quiere) { a.pause(); a.currentTime = 0; } }); },
      sonando: () => !!a && quiere && !a.paused,
    };
  };
  LV.musicaLiberacion = reproductor('/bienvenida/audio/liberacion.mp3', { loop: true });
  /* Spec 026 · La melodía de Michi a trozos: el motivo de La Liberación aparece fragmentado mucho antes de que llegue.
   *  anomalia: dos notas · profecia: casi completo · sueno: lento y grave. Como mucho uno cada 8 min; nunca encima de La Liberación. */
  LV.motivo = (() => {
    const TROZOS = { anomalia: [0, 1.4, 1], profecia: [0, 4.2, 1], sueno: [0, 3.4, 0.6], timbre: [0, 0.9, 1.25] };
    let a = null, ultimo = 0, paro = 0;
    return (tipo, { forzar = false, vol = 0.32 } = {}) => {
      const tr = TROZOS[tipo]; if (!tr) return false;
      if (LV.sonidoOn && !LV.sonidoOn()) return false;
      if (!forzar && Date.now() - ultimo < 8 * 60e3) return false;
      if (LV.musicaLiberacion.sonando()) return false;
      try {
        a = a || new Audio('/bienvenida/audio/liberacion.mp3');
        a.pause(); a.currentTime = tr[0]; a.playbackRate = tr[2]; a.preservesPitch = false; a.mozPreservesPitch = false; a.webkitPreservesPitch = false; a.volume = vol;
        a.play().catch(() => {});
        clearTimeout(paro); paro = setTimeout(() => { const v0 = a.volume, t0 = Date.now(); const f = setInterval(() => { const k = Math.min(1, (Date.now() - t0) / 500); a.volume = v0 * (1 - k); if (k >= 1) { clearInterval(f); a.pause(); } }, 40); }, (tr[1] * 1000) / tr[2]);
        ultimo = Date.now(); return true;
      } catch (e) { return false; }
    };
  })();
  LV.timbre = reproductor('/bienvenida/audio/timbre.mp3');

  /* ── Visitas: a veces llaman a la puerta. Quién hay al otro lado depende de Michi. ── */
  (LV.SORPRESAS = LV.SORPRESAS || []).push({
    id: 'visita', nombre: 'Llaman a la puerta', icono: '🔔', nivel: 1, cada: 30, peso: 0.9,
    puede: (c) => !c.noche || c.W.luz,
    async guion(A) {
      const MM = LV.michiActual, O = MM && MM.ojo, rnd = Math.random();
      const etapa = MM ? MM.E.etapa : 0, cordura = O ? O.cordura() : 1;
      const tipo = (etapa >= 2 || cordura < 0.6) && rnd < 0.35 ? 'michi' : rnd < 0.3 ? 'nadie' : MM && rnd < 0.5 ? 'paquete' : 'vecina';
      if (LV.sonidoOn && LV.sonidoOn()) LV.timbre.play(0.7, 50);
      A.expr('sorpresa'); A.di('¡Ding dong! ¿Quién será? 🔔'); await A.esperar(1400);
      await A.ir(LV.X.puerta - 110); A.puff(LV.X.puerta - 40, 520, '🚪', 50); await A.esperar(900);
      if (tipo === 'vecina') {
        A.expr('alegria'); A.puff(LV.X.puerta - 40, 600, '🍪', 44);
        A.di('¡Hola, vecina! ¿Galletas? ¡Muchas gracias! 🍪', { voz: true }); await A.esperar(3000);
        if (A.recordar) A.recordar('visita', 'vino la vecina y me trajo galletas', { emo: 0.6, peso: 0.4 });
      } else if (tipo === 'paquete') {
        A.puff(LV.X.puerta - 40, 640, '📦', 46);
        A.di('Un paquete… «Para: MICHI». ¿Quién le manda cosas a un gato? 🤔', { voz: true }); await A.esperar(3200);
        if (A.gato) A.gato.ir(LV.X.puerta - 200);
        A.di('Y Michi se lo ha llevado. Ni siquiera lo he abierto. 😶'); await A.esperar(2600);
        if (O) { O.ley('II'); O.anota('visita_puerta', { que: 'paquete para Michi' }); }
        if (A.recordar) A.recordar('visita', 'llegó un paquete para Michi', { emo: -0.1, peso: 0.5 });
      } else if (tipo === 'nadie') {
        A.expr('miedo'); await A.mirarAlrededor();
        A.di('No hay nadie… Pero juraría que han llamado. 😟', { voz: true }); await A.esperar(2800);
        if (O) { O.ley('III'); O.perder(0.03, 'timbre'); O.anota('visita_puerta', { que: 'nadie' }); O.contradiccion('No hay nadie… Pero juraría que han llamado.', `timbre a las ${new Date().getHours()}:${String(new Date().getMinutes()).padStart(2, '0')} · Michi no estaba en su cama · ley III`); }
        if (A.recordar) A.recordar('visita', 'llamaron a la puerta y no había nadie', { emo: -0.4, peso: 0.5 });
      } else {
        A.expr('miedo'); await A.mirarAlrededor();
        A.di('No hay nadie fuera…', { voz: true }); await A.esperar(2000);
        if (A.gato) { A.gato.ir(LV.X.puerta - 260, { mira: 1 }); A.gato.retener(true); }
        await A.esperar(1600);
        if (A.gato) { A.gato.el.classList.add('siniestro'); A.gato.miau('…'); A.gato.el.classList.add('maulla'); }
        A.di('¿Michi? ¿Has… has llamado tú? 😨', { voz: true }); await A.esperar(3000);
        if (A.gato) { A.gato.el.classList.remove('siniestro', 'maulla'); A.gato.retener(false); }
        if (O) { O.ley('III'); O.perder(0.06, 'timbre_michi'); O.anota('visita_puerta', { que: 'Michi llamó', esperado: 'desconocido', real: 'ninguno', origen: 'MICHI' }); }
        if (MM && MM.real) MM.real.hecho({ tipo: 'visita', titulo: 'VISITOR_EVENT', verdad: 'Visitante esperado: desconocido · visitante real: ninguno · origen del suceso: MICHI.', cree: 'Cree que Michi ha llamado al timbre… y no quiere creerlo.', conf: 0.35, dijo: '¿Michi? ¿Has… has llamado tú?', pruebas: ['El timbre', 'El registro de visitas', 'La ley III'] });
        if (LV.motivo) LV.motivo('anomalia');
        if (A.recordar) A.recordar('visita', 'llamaron a la puerta y Michi estaba detrás de mí', { emo: -0.7, peso: 0.7 });
      }
      A.expr(null);
    },
    limpiar: (A) => { A.expr(null); if (A.gato) { A.gato.retener(false); A.gato.el.classList.remove('siniestro', 'maulla'); } },
  });
  LV.LIBERACION_SE_QUEDA = SE_QUEDA;
})();
