/* Spec 038 · el modo kawaii.
 * Di o escribe «kawaii» (o «modo kawaii»): Lumi desaparece unos segundos y vuelve con su versión más mona (chibi: moños con
 * lazo, gafas rosas con ojazos brillantes, vestido de volantes) y baila algo estrambótico; Michi se convierte en un gatito
 * monísimo. Dura lo que dura la canción. Si dices «para» (o pulsas ✋), Michi te mira, dice «Se acabó la diversión.» y,
 * con un ¡pop!, todo vuelve a ser como antes. Con movimiento reducido, el baile es un balanceo suave. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.kawaii) return;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const NS = 'http://www.w3.org/2000/svg';
  const E = () => LV.escena;
  const son = () => LV.sonido;
  const O = 'stroke="#2b2d42" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"';

  LV.css && LV.css('lv-kawaii-css', `
#lumi-hola .lv-kw-para{position:absolute;right:1rem;bottom:4.4rem;z-index:34;font:700 1.05rem system-ui,sans-serif;cursor:pointer;border-radius:999px;border:3px solid #f783ac;background:#fff0f6;color:#a61e4d;padding:.5rem 1rem;box-shadow:0 4px 16px rgba(214,51,108,.3)}
#lumi-hola .lv-kw-para:focus-visible{outline:4px solid #1d2340;outline-offset:2px}
#lumi-hola .lh-room.lv-kawaii{filter:saturate(1.15) brightness(1.04)}`);

  /* ── Lumi kawaii: origen entre los pies, ~330 de alto ── */
  const LUMI_KW = `<g class="kw-todo">
 <g class="kw-piernas"><rect x="-20" y="-46" width="14" height="40" rx="7" fill="#ffd2a6" ${O}/><rect x="6" y="-46" width="14" height="40" rx="7" fill="#ffd2a6" ${O}/>
  <ellipse cx="-14" cy="-4" rx="15" ry="9" fill="#f783ac" ${O}/><ellipse cx="14" cy="-4" rx="15" ry="9" fill="#f783ac" ${O}/></g>
 <g class="kw-vestido"><path d="M-30 -122Q-34 -90 -62 -50Q0 -36 62 -50Q34 -90 30 -122Z" fill="#ffc9e3" ${O}/>
  <path d="M-62 -50q8 10 16 0q8 10 16 0q8 10 16 0q8 10 14 0q8 10 16 0q8 10 16 0q8 10 16 0" fill="#fff" ${O}/>
  <path d="M0 -98c-6-9-20-4-14 6l14 12 14-12c6-10-8-15-14-6z" fill="#ff6fae" stroke="#2b2d42" stroke-width="2.5"/>
  <circle cx="-16" cy="-70" r="3" fill="#fff"/><circle cx="18" cy="-64" r="3" fill="#fff"/><circle cx="2" cy="-58" r="2.5" fill="#fff"/></g>
 <g class="kw-brazoI" transform="translate(-28,-112)"><path d="M0 0q-20 16-26 40" stroke="#ffc9e3" stroke-width="15" fill="none" stroke-linecap="round"/><circle cx="-27" cy="44" r="9" fill="#ffd2a6" ${O}/></g>
 <g class="kw-brazoD" transform="translate(28,-112)"><path d="M0 0q20 16 26 40" stroke="#ffc9e3" stroke-width="15" fill="none" stroke-linecap="round"/><circle cx="27" cy="44" r="9" fill="#ffd2a6" ${O}/>
  <g transform="translate(30,50)"><path d="M0 0v-46" stroke="#cc5de8" stroke-width="5" stroke-linecap="round"/><path d="M0 -70l7 14 15 2-11 10 3 15-14-8-14 8 3-15-11-10 15-2z" fill="#ffd43b" stroke="#2b2d42" stroke-width="2.5"/></g></g>
 <g class="kw-cabeza">
  <circle cx="-64" cy="-250" r="28" fill="#f7f8fb" ${O}/><circle cx="64" cy="-250" r="28" fill="#f7f8fb" ${O}/>
  <path d="M-84 -262q10-14 22-8M84 -262q-10-14-22-8" stroke="#fcc2d7" stroke-width="6" fill="none" stroke-linecap="round"/>
  <circle cx="0" cy="-192" r="74" fill="#ffe0c4" ${O}/>
  <path d="M-74 -200C-78 -262 -38 -272 0 -272S78 -262 74 -200Q60 -236 30 -232Q16 -214 0 -226Q-16 -214 -30 -232Q-60 -236 -74 -200Z" fill="#f7f8fb" ${O}/>
  <path d="M-60 -214q8-10 14 0M46 -214q8-10 14 0" stroke="#fcc2d7" stroke-width="5" fill="none" stroke-linecap="round"/>
  <g transform="translate(0,-270)"><path d="M0 0L-34 -18Q-40 2 -34 18ZM0 0L34 -18Q40 2 34 18Z" fill="#ff6fae" ${O}/><circle r="9" fill="#ff8fab" ${O}/></g>
  <g class="kw-ojos">
   <ellipse cx="-30" cy="-186" rx="19" ry="23" fill="#fff" ${O}/><ellipse cx="30" cy="-186" rx="19" ry="23" fill="#fff" ${O}/>
   <ellipse cx="-30" cy="-183" rx="14" ry="18" fill="#7048e8"/><ellipse cx="30" cy="-183" rx="14" ry="18" fill="#7048e8"/>
   <ellipse cx="-30" cy="-178" rx="9" ry="11" fill="#2b1a5a"/><ellipse cx="30" cy="-178" rx="9" ry="11" fill="#2b1a5a"/>
   <circle cx="-36" cy="-192" r="6" fill="#fff"/><circle cx="24" cy="-192" r="6" fill="#fff"/><circle cx="-24" cy="-172" r="3" fill="#fff"/><circle cx="36" cy="-172" r="3" fill="#fff"/>
   <path d="M-44 -170l3 3M-17 -170l-3 3M16 -170l3 3M43 -170l-3 3" stroke="#fff" stroke-width="2"/></g>
  <g class="kw-cerrados" opacity="0"><path d="M-46 -184q16 12 32 0M14 -184q16 12 32 0" stroke="#2b2d42" stroke-width="4.5" fill="none" stroke-linecap="round"/></g>
  <circle cx="-30" cy="-186" r="26" fill="none" stroke="#f06595" stroke-width="5"/><circle cx="30" cy="-186" r="26" fill="none" stroke="#f06595" stroke-width="5"/><path d="M-4 -188h8" stroke="#f06595" stroke-width="5"/>
  <ellipse cx="-54" cy="-152" rx="13" ry="8" fill="#ff8fab" opacity=".8"/><ellipse cx="54" cy="-152" rx="13" ry="8" fill="#ff8fab" opacity=".8"/>
  <path class="kw-boca" d="M-10 -150q5 7 10 0q5 7 10 0" stroke="#2b2d42" stroke-width="3.5" fill="none" stroke-linecap="round"/></g>
</g>`;
  /* ── Michi gatito: origen entre las patas, ~110 de alto ── */
  const MICHI_KW = `<g class="kw-todo">
 <path class="kw-cola" d="M30 -24q40 -6 34 -44q-4 -18 -18 -12" stroke="#f9b56b" stroke-width="12" fill="none" stroke-linecap="round"/>
 <ellipse cx="0" cy="-26" rx="34" ry="26" fill="#f9b56b" ${O}/><ellipse cx="0" cy="-20" rx="18" ry="14" fill="#fff4e6"/>
 <ellipse cx="-16" cy="-2" rx="10" ry="7" fill="#f9b56b" ${O}/><ellipse cx="16" cy="-2" rx="10" ry="7" fill="#f9b56b" ${O}/>
 <g class="kw-cabeza">
  <path d="M-40 -84l6-36 26 20zM40 -84l-6-36-26 20z" fill="#f9b56b" ${O}/><path d="M-33 -90l4-20 13 11zM33 -90l-4-20-13 11z" fill="#ffc9e3"/>
  <circle cx="0" cy="-74" r="40" fill="#f9b56b" ${O}/>
  <path d="M-12 -112q6 12 0 22M12 -112q-6 12 0 22" stroke="#e8963f" stroke-width="5" fill="none" stroke-linecap="round"/>
  <ellipse cx="-16" cy="-72" rx="10" ry="13" fill="#2b2d42"/><ellipse cx="16" cy="-72" rx="10" ry="13" fill="#2b2d42"/>
  <circle cx="-19" cy="-77" r="4.5" fill="#fff"/><circle cx="13" cy="-77" r="4.5" fill="#fff"/><circle cx="-12" cy="-66" r="2" fill="#fff"/><circle cx="20" cy="-66" r="2" fill="#fff"/>
  <ellipse cx="-28" cy="-58" rx="8" ry="5" fill="#ff8fab" opacity=".85"/><ellipse cx="28" cy="-58" rx="8" ry="5" fill="#ff8fab" opacity=".85"/>
  <path d="M-3 -60l3 3 3-3M-7 -55q3.5 5 7 0q3.5 5 7 0" stroke="#5a3410" stroke-width="2.5" fill="none" stroke-linecap="round"/>
  <g transform="translate(30,-108) rotate(20)"><path d="M0 0L-14 -8Q-17 1 -14 8ZM0 0L14 -8Q17 1 14 8Z" fill="#ff6fae" stroke="#2b2d42" stroke-width="2.5"/><circle r="4.5" fill="#ff8fab" stroke="#2b2d42" stroke-width="2"/></g></g>
</g>`;
  const sv = (tag, attrs) => { const e = document.createElementNS(NS, tag); Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v)); return e; };
  function figura(html, antesDe) {
    const s = E().mundo.svg, g = sv('g', { class: 'lv-kw' }); g.innerHTML = html; s.insertBefore(g, s.querySelector(antesDe)); return g;
  }

  let activo = false, parar = false, botonPara = null;
  const BAILES = ['saltitos', 'molinillo', 'giro', 'lado', 'corazon', 'robot'];
  const KAWAII = { id: 'kawaii', nivel: 9, icono: '🎀', nombre: 'El modo kawaii', secreta: true, cada: 0, peso: 0,
    limpiar: () => limpiar(),
    async guion(A) {
      activo = true; parar = false;
      const e = E(), red = e.reduced, svg = e.mundo.svg, L = A.cuerpo.L;
      let lumi = null, gatito = null, fin = false;
      try {
        if (son() && son().precargar) son().precargar('m_kawaii');                         // que la canción esté lista al «¡pop!»
        A.cara(1); A.expr('alegria'); A.di('¿Modo kawaii? ¡Un momentito! ✨', { voz: true }); await A.esperar(1500);
        A.puff(A.x(), 560, '💨', 70); A.fx(['✨', '💖', '⭐'], 8, A.x(), 520);
        await A.cuerpo.tween({ op: 0 }, 350, undefined, A.ok);
        const gp = A.gato.posicion(); A.gato.retener(true); A.gato.hacer('quieto');
        A.puff(gp.x, gp.y - 60, '💨', 50); e.mundo.gatoG.style.opacity = '0';
        await A.esperar(red ? 600 : 2600);                                                  // la habitación vacía, solo purpurina
        // ¡pop!
        if (son()) son().pop();
        svg.classList.add('lv-kawaii');
        lumi = figura(LUMI_KW, '.lumi-pos'); gatito = figura(MICHI_KW, '.lumi-pos');
        const P = { x: A.x(), y: 820, k: 0, dir: 1, giro: 1, sube: 0, ladea: 0, bI: 0, bD: 0, cab: 0, dx: 0 };
        const G = { x: gp.x, y: gp.y, k: 0, sube: 0, cab: 0, cola: 0 };
        const $l = (q) => lumi.querySelector(q), $g = (q) => gatito.querySelector(q);
        const pinta = () => {
          lumi.setAttribute('transform', `translate(${(P.x + P.dx).toFixed(1)},${(P.y - P.sube).toFixed(1)}) rotate(${P.ladea.toFixed(1)}) scale(${(P.k * P.giro * P.dir).toFixed(3)},${P.k.toFixed(3)})`);
          $l('.kw-brazoI').setAttribute('transform', `translate(-28,-112) rotate(${P.bI.toFixed(1)})`);
          $l('.kw-brazoD').setAttribute('transform', `translate(28,-112) rotate(${P.bD.toFixed(1)})`);
          $l('.kw-cabeza').setAttribute('transform', `rotate(${P.cab.toFixed(1)} 0 -120)`);
          gatito.setAttribute('transform', `translate(${G.x.toFixed(1)},${(G.y - G.sube).toFixed(1)}) scale(${(G.k * 1.15).toFixed(3)})`);
          $g('.kw-cabeza').setAttribute('transform', `rotate(${G.cab.toFixed(1)} 0 -40)`);
          $g('.kw-cola').setAttribute('transform', `rotate(${G.cola.toFixed(1)} 30 -24)`);
        };
        // aparecen con un rebote
        const t0 = LV.ahora();
        await new Promise((res) => LV.frame((n) => { const t = Math.min(1, (n - t0) / 520), s = 1 + Math.sin(t * Math.PI) * 0.25; P.k = t * s; G.k = t * s; pinta(); if (t >= 1) { P.k = 1; G.k = 1; pinta(); res(); return false; } return true; }));
        A.fx(['🎀', '💖', '✨', '🌸'], 10, A.x(), 520); A.puff(gp.x, gp.y - 80, '💗', 40);
        if (son()) { son().efecto('e_fanfarria'); son().musica('kawaii', 'm_kawaii', { prio: 60, alAcabar: () => { fin = true; } }); }
        A.di('¡Tachán! ¡Lumi kawaii! 🎀✨', { voz: true, prioridad: true });
        mostrarBoton();
        // el baile
        let baile = 'saltitos', cambio = 0, dicho = 0, parp = 0;
        const tIni = LV.ahora(), MAX = 155000;
        let oida = false;                                                                   // ¿ha llegado a sonar la canción?
        await new Promise((res, rej) => LV.frame((n) => {
          if (!A.ok()) { rej(new LV.Stop()); return false; }
          if (!lumi.isConnected) { res(); return false; }
          const t = (n - tIni) / 1000;
          if (!oida && son() && son().activo() && (son().suena ? son().suena('kawaii') : true)) oida = true;
          if (parar || fin || n - tIni > MAX || !oida && n - tIni > 40000) { res(); return false; }   // sin música (sin sonido o sin red), baile corto
          if (n > cambio) { baile = red ? 'lado' : pick(BAILES.filter((b) => b !== baile)); cambio = n + 2600 + Math.random() * 1600; }
          const s = Math.sin(t * 6.4), c = Math.cos(t * 6.4);
          P.sube = 0; P.ladea = 0; P.giro = 1; P.dx *= 0.96; P.cab = Math.sin(t * 3.2) * 8;
          if (red) { P.ladea = Math.sin(t * 1.6) * 4; P.bI = -20 + Math.sin(t * 1.6) * 10; P.bD = 20 - Math.sin(t * 1.6) * 10; }
          else if (baile === 'saltitos') { P.sube = Math.abs(s) * 26; P.bI = -40 - s * 40; P.bD = 40 + s * 40; }
          else if (baile === 'molinillo') { P.bI = (t * 520) % 360; P.bD = -(t * 520) % 360; P.sube = Math.abs(s) * 8; P.ladea = s * 6; }
          else if (baile === 'giro') { P.giro = Math.cos(t * 5); P.sube = Math.abs(c) * 12; P.bI = -120; P.bD = 120; }
          else if (baile === 'lado') { P.dx = Math.sin(t * 3.2) * 70; P.ladea = Math.cos(t * 3.2) * 12; P.bI = -60 + s * 30; P.bD = 60 - s * 30; }
          else if (baile === 'corazon') { P.bI = 150 + s * 8; P.bD = -150 - s * 8; P.sube = Math.abs(Math.sin(t * 3.2)) * 10; P.cab = s * 14; }
          else if (baile === 'robot') { const q = Math.floor(t * 4) % 4; P.bI = [-90, 0, -90, -170][q]; P.bD = [90, 170, 0, 90][q]; P.ladea = [0, 8, -8, 0][q]; P.cab = [0, 12, -12, 0][q]; }
          G.sube = red ? 0 : Math.abs(Math.sin(t * 6.4 + 1)) * 14; G.cab = Math.sin(t * 3.2 + 1) * 14; G.cola = Math.sin(t * 9) * 18;
          if (n > parp) { const o = lumi.querySelector('.kw-ojos'), cc = lumi.querySelector('.kw-cerrados'); const cerr = cc.getAttribute('opacity') === '1'; o.setAttribute('opacity', cerr ? '1' : '0'); cc.setAttribute('opacity', cerr ? '0' : '1'); parp = n + (cerr ? 2600 + Math.random() * 2200 : 160); }
          if (n > dicho) {
            dicho = n + 7000 + Math.random() * 5000;
            if (Math.random() < 0.5) A.di(pick(['¡Uwu! 💖', '¡Nya, nya! 🐾', '¡Brilli, brilli! ✨', '¡Qué mono todo! 🌸', '¡Más purpurina! 💫', '¡Kawaii power! 🎀']));
            else A.puff(G.x, G.y - 120, pick(['nya~', 'mew! 💕', '♪ nya ♪']), 26);
          }
          if (!red && Math.random() < 0.04) A.puff(P.x + P.dx + (Math.random() - 0.5) * 200, 520 + Math.random() * 160, pick(['💖', '✨', '🌸', '⭐', '💕']), 26);
          pinta(); return true;
        }));
        quitarBoton();
        // el final: si le has dicho «para», Michi te mira y corta el rollo
        if (parar) {
          G.cab = 0; pinta(); A.di(''); await A.esperar(400);
          A.puff(G.x, G.y - 140, '😑', 40);
          E().michi('Se acabó la diversión.', 3000, false); if (son()) son().soltar('kawaii');
          await A.esperar(2600);
        } else { A.di('¡Uf! ¡Qué baile! 😆💖', { voz: true }); if (son()) son().soltar('kawaii'); await A.esperar(1800); }
        if (son()) son().pop();
        A.puff(P.x, 560, '💨', 70); A.puff(G.x, G.y - 60, '💨', 50);
      } finally {
        limpiar();
        A.cuerpo.L.op = 1; A.cuerpo.render();
        if (parar) { A.expr(null); A.di('¿Eh? ¿Qué ha pasado? Tenía purpurina hasta en las orejas… 😅'); await A.esperar(2400).catch(() => {}); }
        activo = false; parar = false;
      }
    } };
  function mostrarBoton() {
    const r = E().root; quitarBoton();
    botonPara = document.createElement('button'); botonPara.type = 'button'; botonPara.className = 'lv-kw-para'; botonPara.textContent = '✋ Para'; botonPara.title = 'Parar el modo kawaii (o di «para»)';
    botonPara.onclick = () => { parar = true; }; r.append(botonPara);
  }
  function quitarBoton() { if (botonPara) { botonPara.remove(); botonPara = null; } }
  function limpiar() {
    const e = E(); if (!e) return;
    e.mundo.svg.querySelectorAll('.lv-kw').forEach((x) => x.remove()); e.mundo.svg.classList.remove('lv-kawaii');
    e.mundo.gatoG.style.opacity = ''; if (e.gato) e.gato.retener(false);
    if (e.cuerpo) { e.cuerpo.L.op = 1; e.cuerpo.render(); }
    quitarBoton(); if (son()) son().soltar('kawaii');
  }

  (LV.SORPRESAS = LV.SORPRESAS || []).push(KAWAII);
  (LV.oyentes = LV.oyentes || []).push((t, n, via) => {
    if (activo && n.split(' ').length <= 5 && /\b(para|parad|paren|basta|stop|alto|se acabo|ya vale|vale ya)\b/.test(n)) { parar = true; return true; }
    if (!/\b(kawaii|kawai|kawaai)\b|\bmodo (mono|cuqui|monisimo)\b/.test(n)) return false;
    const e = E(); if (!e || e.hecho() || activo) return activo;
    if (via === 'chat') { e.volverHabitacion(); setTimeout(() => { if (E().enCasa()) E().lanzar(KAWAII); }, 900); return true; }
    if (!e.enCasa()) return false;
    return e.lanzar(KAWAII);
  });
  LV.kawaii = { activo: () => activo, parar: () => { parar = true; }, pruebas() {
    const mal = [], ok = (c, m) => { if (!c) mal.push(m); }, oye = LV.oyentes[LV.oyentes.length - 1];
    ok(LV.SORPRESAS.includes(KAWAII) && KAWAII.secreta, 'secreta');
    ok(/kw-ojos/.test(LUMI_KW) && /kw-cola/.test(MICHI_KW), 'dibujos');
    const a = activo; activo = true; ok(oye('para', 'para', 'voz') === true && parar, '«para» lo corta'); parar = false; activo = a;
    ok(!oye('voy para casa luego', 'voy para casa luego', 'voz'), '«para» suelto sin kawaii no hace nada');
    return { kawaii: `${4 - mal.length}/4`, mal };
  } };
})();
