/* Spec 037 · retos 🔥 de la estantería y de Michi: letras con el cuerpo, malabares, piano de aire, acorrala a Michi, el asedio y mentes conectadas. */
(function () {
  'use strict';
  const LJ = window.LumiJuegos, R = LJ && LJ.R; if (!R) return;
  const clamp = R.clamp, PI = Math.PI;
  const tecla2i = (k) => ('123456'.includes(k) ? Number(k) - 1 : -1);
  const baraja = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

  /* 🙆 Letras con el cuerpo: el alfabeto de brazos de Lumi (cada letra, una postura) */
  const LETRAS = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
  const D5 = ['abajo', 'bajo', 'fuera', 'alto', 'arriba'], COMBOS = [];
  D5.forEach((i) => D5.forEach((d) => { if (!(i === 'abajo' && d === 'abajo')) COMBOS.push([i, d]); }));
  [['codo', 'abajo'], ['abajo', 'codo'], ['codo', 'codo']].forEach((c) => COMBOS.push(c));
  const ALFA = {}; LETRAS.split('').forEach((l, k) => { const [i, d] = COMBOS[k]; ALFA[l] = R.postura(i, d, { n: l, e: l }); });
  LJ.R.ALFABETO = ALFA;
  const PAL = ['SOL', 'LUNA', 'GATO', 'CASA', 'NUBE', 'LUMI', 'MICHI', 'RADIO', 'LIBRO', 'ARBOL', 'PINTURA', 'ESTRELLA'];
  let deClase = null;
  const cargaClase = () => {
    if (deClase) return; deClase = [];
    fetch('/assistant/study/content', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).then((d) => {
      ((d && d.pairs) || []).forEach((x) => { const w = String(x.term || '').trim().toUpperCase().normalize('NFD').replace(/Ñ/g, 'Ñ').replace(/[̀-ͯ]/g, ''); if (/^[A-ZÑ]{3,9}$/.test(w) && !deClase.includes(w)) deClase.push(w); });
    }).catch(() => {});
  };
  LJ.def('r_alfabeto', {
    control: ['pose'], vidas: 3, monedaCada: 60, nivelCada: 500, cursor: false, musica: { bpm: 92, raiz: 247 },
    reglas: [['🔤', 'Arriba está la palabra. Cada letra es una postura de brazos: la silueta te la enseña.'], ['🧍', 'Ponte en la postura y aguanta para escribir la letra.'], ['🧠', 'Desde el nivel 3, las letras que ya has escrito no tienen guía al principio: ¡recuérdalas!']],
    camara: 'De pie, a 2 metros, con los dos brazos a la vista.', toque: 'Toca (o pulsa 1-4) la carta con la postura de la letra.',
    crear(J) {
      R.reset(); cargaClase();
      let ini = false, pal = '', idx = 0, T = null, t = 0, tMax = 0, vistas = new Set(), opciones = [], rects = [], ayuda = false, clase = false;
      const nuevaPal = () => { const max = 3 + J.nivel, pool = (deClase && deClase.length && Math.random() < 0.5 ? deClase : PAL).filter((w) => w.length <= max); pal = J.elige(pool.length ? pool : PAL.slice(0, 4)); clase = !!(deClase && deClase.includes(pal)); idx = 0; letra(); };
      const letra = () => { const l = pal[idx]; T = ALFA[l]; tMax = t = Math.max(4.5, 8 - J.nivel * 0.4); ayuda = false; R.hold = {}; opciones = baraja([l].concat(baraja(LETRAS.split('').filter((x) => x !== l)).slice(0, 3))); };
      const escribe = () => {
        const l = pal[idx], memoria = J.nivel >= 3 && vistas.has(l) && !ayuda;
        J.acierto(memoria ? 90 : 50, J.W / 2, J.H * 0.22, memoria ? `🧠 ${l}` : l); R.nota(LETRAS.indexOf(l)); vistas.add(l); idx++;
        if (idx >= pal.length) { J.acierto(60 * pal.length, J.W / 2, J.H * 0.3, `📖 ¡${pal}!`); J.confeti(J.W / 2, J.H * 0.3, 30); nuevaPal(); } else letra();
      };
      nuevaPal();
      return {
        paso(dt) {
          if (!ini) { ini = true; R.calibra(); }
          t -= dt; if (tMax - t > 2.2) ayuda = true;
          const B = R.cuerpo();
          if (B) { if (R.sostener('l', R.compara(B, T) >= 0.74, dt, 0.7).hecho) return escribe(); }
          else { const i = R.toqueEn(J, rects); if (i >= 0) { if (opciones[i] === pal[idx]) return escribe(); J.fallo(); J.sfx('mal'); t -= 1.5; } }
          if (t <= 0) { J.pierde(`Michi se ha comido la ${pal[idx]}`); letra(); }
        },
        tecla(k) { const i = tecla2i(k); if (i < 0 || i > 3 || R.cuerpo()) return; if (opciones[i] === pal[idx]) escribe(); else { J.fallo(); J.sfx('mal'); t -= 1.5; } },
        pinta(g) {
          const W = J.W, H = J.H; J.fondo('#f8f0e3', '#e9dcc9');
          g.fillStyle = '#fffdf7'; g.fillRect(W * 0.08, H * 0.08 + 40, W * 0.84, H * 0.16); g.strokeStyle = '#c9b28f'; g.lineWidth = 3; g.strokeRect(W * 0.08, H * 0.08 + 40, W * 0.84, H * 0.16);
          const paso = Math.min(80, W * 0.7 / pal.length);
          pal.split('').forEach((l, i) => R.txt(g, i < idx ? l : i === idx ? l : '_', W / 2 + (i - (pal.length - 1) / 2) * paso, H * 0.16 + 40, 60, i < idx ? '#2b8a3e' : i === idx ? '#e8590c' : '#adb5bd'));
          if (clase) R.txt(g, '📚 De tus clases', W / 2, H * 0.27 + 40, 18, '#868e96');
          const cx = W * 0.4, cy = H * 0.62, hh = H * 0.5, sin = J.nivel >= 3 && vistas.has(pal[idx]) && !ayuda;
          if (!sin) R.silueta(g, cx, cy, hh, T, { color: '#ffffff', brilloColor: '#ffa94d', alpha: ayuda && J.nivel >= 3 && vistas.has(pal[idx]) ? 0.5 : 1 });
          else R.txt(g, '🧠 ¿Te acuerdas?', cx, cy, 36, '#5f3dc4');
          R.txt(g, pal[idx], cx + hh * 0.42, cy - hh * 0.35, 90, '#e8590c');
          const B = R.cuerpo(); if (B) R.silueta(g, cx, cy, hh, R.deCuerpo(B), { color: '#4dabf7', brillo: false, alpha: 0.75, grosor: hh * 0.035 });
          R.anillo(g, W * 0.75, H * 0.45, 40, t / tMax, t / tMax < 0.3 ? '#ff6b6b' : '#ffd43b', 10); R.anillo(g, W * 0.75, H * 0.45, 26, (R.hold.l || 0) / 0.7, '#69db7c', 8);
          if (!B) rects = R.cartas(g, J, opciones.map((l) => ALFA[l]));
          J.michi(W * 0.88, H * 0.8, 34, { mira: -1 });
        },
      };
    },
  });

  /* 🤹 Malabares: que no caiga ningún peluche; tus manos son las raquetas */
  LJ.def('r_malabares', {
    control: ['mano'], vidas: 3, monedaCada: 60, nivelCada: 500, cursor: false, musica: { bpm: 108, raiz: 262 },
    reglas: [['🧸', 'Los peluches caen despacio: golpéalos hacia arriba con la palma de las manos.'], ['✋✋', 'Usa las dos manos: a partir del nivel 3 hay tres peluches.'], ['🐾', 'Cuidado: a veces Michi da un zarpazo y empuja uno.']],
    camara: 'Las dos manos abiertas delante de la cámara.', toque: 'El dedo o el ratón es tu raqueta (sin cámara, empiezas con un peluche).',
    crear(J) {
      const E = ['🧸', '🐰', '🦄', '🐻', '🐼'];
      let pel = [], zarpa = J.rnd(8, 12), raq = [], toques = 0, zarpaVis = null;
      const lanza = (i) => ({ x: J.W * (0.3 + 0.4 * Math.random()), y: -40 - i * 120, vx: J.rnd(-60, 60), vy: 0, e: E[i % E.length], r: 0, cd: 0 });
      const cuantos = () => (J.E.fuente === 'camara' ? (J.nivel >= 3 ? 3 : 2) : J.nivel >= 3 ? 2 : 1);
      return {
        paso(dt, Ein) {
          while (pel.length < cuantos()) pel.push(lanza(pel.length));
          raq = Ein.fuente === 'camara' ? R.manos().map((m) => ({ x: m.px * J.W, y: m.py * J.H, vx: m.vx * J.W, vy: m.vy * J.H })) : [{ x: Ein.x * J.W, y: Ein.y * J.H, vx: 0, vy: 0 }];
          const gr = J.H * (0.55 + J.nivel * 0.04), rr = J.H * 0.06, rh = J.H * 0.075;
          pel.forEach((p, i) => {
            p.vy += gr * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vx * dt * 0.01; p.cd -= dt;
            if (p.x < rr || p.x > J.W - rr) { p.vx *= -0.9; p.x = clamp(p.x, rr, J.W - rr); }
            raq.forEach((h) => {
              if (p.cd <= 0 && p.vy > -50 && Math.hypot(p.x - h.x, p.y - h.y) < rr + rh) {
                p.vy = -(J.H * 0.95 + Math.max(0, -h.vy * 0.3)); p.vx = (p.x - h.x) * 4 + h.vx * 0.25; p.cd = 0.25; toques++;
                J.acierto(10 + pel.length * 5, p.x, p.y - 50); J.sfx('golpe_suave');
              }
            });
            if (p.y > J.H + 60) { J.pierde('Se ha caído un peluche'); pel[i] = lanza(0); }
          });
          zarpa -= dt;
          if (zarpa <= 0 && pel.length) { zarpa = J.rnd(7, 12) / J.dif; const p = J.elige(pel); p.vx += (p.x < J.W / 2 ? 1 : -1) * J.rnd(250, 420); zarpaVis = { x: p.x, y: p.y, t: 0.8 }; J.sfx('golpe'); }
          if (zarpaVis) { zarpaVis.t -= dt; if (zarpaVis.t <= 0) zarpaVis = null; }
        },
        pinta(g) {
          const W = J.W, H = J.H; J.fondo('#2b1d3a', '#5f3dc4');
          for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#e64980' : '#ffd43b'; g.beginPath(); g.moveTo(i * W / 8, 0); g.lineTo((i + 1) * W / 8, 0); g.lineTo((i + 0.5) * W / 8, 60); g.fill(); }
          g.fillStyle = '#c92a2a'; g.fillRect(0, H * 0.9, W, H * 0.1);
          pel.forEach((p) => { g.fillStyle = '#0005'; g.beginPath(); g.ellipse(p.x, H * 0.9, 30, 8, 0, 0, PI * 2); g.fill(); J.emoji(p.e, p.x, p.y, H * 0.12, p.r); });
          raq.forEach((h) => { g.strokeStyle = '#ffd43b'; g.lineWidth = 6; g.beginPath(); g.arc(h.x, h.y, H * 0.075, 0, PI * 2); g.stroke(); J.emoji('✋', h.x, h.y, H * 0.08, 0, 0.8); });
          if (zarpaVis) J.emoji('🐾', zarpaVis.x, zarpaVis.y, 70, 0, zarpaVis.t);
          J.lumi(W * 0.1, H * 0.84, 26); R.txt(g, `🤹 ${toques}`, W - 300, 90, 30);
          if (J.E.fuente === 'camara' && !R.manos().length) R.pista(g, J, '✋ Pon las manos delante de la cámara');
        },
      };
    },
  });

  /* 🎹 Piano de aire: cada dedo es una tecla */
  const DEDOS = ['meñique izq.', 'anular izq.', 'corazón izq.', 'índice izq.', 'pulgar izq.', 'pulgar der.', 'índice der.', 'corazón der.', 'anular der.', 'meñique der.'];
  const TECLAS_PIANO = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'ñ'];
  LJ.def('r_piano', {
    control: ['mano'], vidas: 3, monedaCada: 60, nivelCada: 600, cursor: false, musica: { bpm: 0 },
    reglas: [['🎹', 'Hay una tecla por dedo. Las notas caen por su carril.'], ['👇', 'Cuando una nota llega a la línea, dobla ese dedo (como si pulsaras una tecla).'], ['➕', 'Al principio solo usas índices y corazones; luego anulares, pulgares… ¡y los diez!']],
    camara: 'Las dos manos abiertas, con las palmas hacia la cámara y los dedos separados.', toque: 'Teclas A S D F G · H J K L Ñ, o toca el carril con el dedo.',
    crear(J) {
      let notas = [], prox = 1.5, energia = 1, brillo = new Array(10).fill(0), melo = 0, puntas = [];
      const carriles = () => (J.nivel >= 4 ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] : J.nivel === 3 ? [1, 2, 3, 4, 5, 6, 7, 8] : J.nivel === 2 ? [1, 2, 3, 6, 7, 8] : [2, 3, 6, 7]);
      const CAE = 2.3, linea = () => J.H * 0.78;
      const toca = (c) => {
        brillo[c] = 0.25; const tm = J.t - J.retardo(), win = 0.24 + J.retardo() * 0.5;
        const q = notas.filter((n) => !n.hecho && n.c === c && Math.abs(tm - n.tb) < win).sort((a, b) => Math.abs(tm - a.tb) - Math.abs(tm - b.tb))[0];
        if (!q) return;
        q.hecho = true; R.nota(q.c, 0.3, 'sine', 0.2);
        const perf = Math.abs(tm - q.tb) < 0.1; J.acierto(perf ? 30 : 15, (q.c + 0.5) / 10 * J.W, linea() - 30, perf ? '¡Perfecto!' : null); energia = Math.min(1, energia + 0.03);
      };
      return {
        paso(dt, E) {
          const tm = J.t - J.retardo(), cs = carriles();
          while (prox < J.t + CAE + 0.5) {
            melo += J.rndi(-2, 2); melo = clamp(melo, 0, cs.length - 1);
            notas.push({ c: cs[melo], tb: prox }); if (J.nivel >= 5 && Math.random() < 0.2) notas.push({ c: cs[(melo + Math.floor(cs.length / 2)) % cs.length], tb: prox });
            prox += Math.max(0.28, 0.75 - J.nivel * 0.06) * (Math.random() < 0.25 ? 2 : 1);
          }
          if (E.fuente === 'camara') { const d = R.dedos(); d.nuevas.forEach(toca); puntas = d.puntas; }
          else R.toques(J).forEach((p) => { if (p.y > J.H * 0.3) toca(clamp(Math.floor(p.x / J.W * 10), 0, 9)); });
          notas.forEach((n) => { if (!n.hecho && tm - n.tb > 0.3 + J.retardo() * 0.5) { n.hecho = true; n.fallada = true; J.fallo(); energia -= 0.1; if (energia <= 0) { J.pierde('La melodía se ha roto'); energia = 0.6; } } });
          notas = notas.filter((n) => tm - n.tb < 0.8);
          brillo = brillo.map((b) => Math.max(0, b - dt));
        },
        tecla(k) { const c = TECLAS_PIANO.indexOf(k); if (c >= 0) toca(c); },
        pinta(g) {
          const W = J.W, H = J.H, cw = W / 10, ly = linea(), tm = J.t - J.retardo(), cs = carriles();
          J.fondo('#0b1030', '#24104a');
          for (let c = 0; c < 10; c++) {
            const on = cs.includes(c); g.fillStyle = on ? (c < 5 ? '#4dabf715' : '#f0659515') : '#00000040'; g.fillRect(c * cw + 2, 0, cw - 4, H);
            g.fillStyle = brillo[c] > 0 ? '#ffd43b' : on ? (c < 5 ? '#4dabf7' : '#f06595') : '#343a40'; g.fillRect(c * cw + 4, ly, cw - 8, H * 0.1);
            R.txt(g, on ? DEDOS[c].split(' ')[0] : '', (c + 0.5) * cw, ly + H * 0.05, Math.min(16, cw / 6), '#fff', 'center', 700);
            if (J.E.fuente !== 'camara') R.txt(g, TECLAS_PIANO[c].toUpperCase(), (c + 0.5) * cw, ly + H * 0.13, 16, '#adb5bd');
          }
          g.fillStyle = '#ffd43b'; g.fillRect(0, ly - 3, W, 6);
          notas.forEach((n) => { if (n.hecho && !n.fallada) return; const y = ly - (n.tb - tm) / CAE * ly; g.fillStyle = n.fallada ? '#ff6b6b80' : n.c < 5 ? '#74c0fc' : '#faa2c1'; g.beginPath(); g.roundRect ? g.roundRect(n.c * cw + 10, y - 16, cw - 20, 32, 10) : g.rect(n.c * cw + 10, y - 16, cw - 20, 32); g.fill(); });
          puntas.forEach((p) => { g.fillStyle = p.abajo ? '#ffd43b' : '#ffffff90'; g.beginPath(); g.arc(p.x * W, p.y * H * 0.6, p.abajo ? 9 : 6, 0, PI * 2); g.fill(); });
          J.emoji('🎶', W - 330, 90, 40); R.barra(g, W - 300, 82, 200, 14, energia, energia < 0.3 ? '#ff6b6b' : '#69db7c');
          if (J.E.fuente === 'camara' && !puntas.length) R.pista(g, J, '🖐️🖐️ Enséñame las dos manos abiertas');
        },
      };
    },
  });

  /* 🙌 Acorrala a Michi: enciérralo entre tus dos manos y aguanta */
  LJ.def('r_acorrala', {
    control: ['mano'], vidas: 3, monedaCada: 60, nivelCada: 500, cursor: false, musica: { bpm: 124, raiz: 233 },
    reglas: [['🐈', 'Michi corre por la casa. Pon una mano a cada lado de él: el círculo entre tus manos es la jaula.'], ['🤲', 'Acerca las manos para cerrar la jaula y aguanta un segundo con Michi dentro.'], ['🏺', 'Si tardas mucho, Michi rompe un jarrón y pierdes una vida.']],
    camara: 'Las dos manos delante de la cámara, bien separadas.', toque: 'Dibuja un lazo alrededor de Michi con el dedo pulsado y suelta para cerrarlo.',
    crear(J) {
      let m = { x: 0.5, y: 0.5, vx: 0, vy: 0, dash: 0 }, t = 0, tMax = 0, prog = 0, jaula = null, lazo = [], cazados = 0, bajoAnt = false;
      const ronda = () => { tMax = t = Math.max(14, 26 - J.nivel * 1.5); prog = 0; m = { x: J.rnd(0.2, 0.8), y: J.rnd(0.3, 0.7), vx: 0, vy: 0, dash: 0 }; };
      ronda();
      const caza = () => { cazados++; J.acierto(150 + Math.round(t * 10), m.x * J.W, m.y * J.H, '🙌 ¡Atrapado!'); J.confeti(m.x * J.W, m.y * J.H, 30); J.sfx('record'); ronda(); };
      const dentro = (pt, poli) => { let c = false; for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) { const a = poli[i], b = poli[j]; if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < (b.x - a.x) * (pt.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
      return {
        paso(dt, E) {
          t -= dt;
          const v = 0.28 + J.nivel * 0.03, amen = [];
          if (E.fuente === 'camara') {
            const ms = R.manos(); jaula = null;
            ms.forEach((h) => amen.push({ x: h.px, y: h.py }));
            if (ms.length >= 2) { const a = ms[0], b = ms[ms.length - 1]; jaula = { x: (a.px + b.px) / 2, y: (a.py + b.py) / 2, r: Math.hypot((a.px - b.px) * J.W / J.H, a.py - b.py) / 2 }; }
            const dentroJ = jaula && Math.hypot((m.x - jaula.x) * J.W / J.H, m.y - jaula.y) < jaula.r * 0.85 && jaula.r < 0.24;
            prog = dentroJ ? prog + dt : Math.max(0, prog - dt * 1.5);
            if (prog >= 1) return caza();
          } else {
            if (E.ptr.down) { const p = { x: E.ptr.x, y: E.ptr.y }; if (!lazo.length || Math.hypot(p.x - lazo[lazo.length - 1].x, p.y - lazo[lazo.length - 1].y) > 0.01) lazo.push(p); amen.push(p); }
            else if (bajoAnt && lazo.length > 8) { const a = lazo[0], b = lazo[lazo.length - 1]; if (Math.hypot(a.x - b.x, a.y - b.y) < 0.12 && dentro(m, lazo)) { lazo = []; bajoAnt = false; return caza(); } J.fallo(); lazo = []; }
            else if (!E.ptr.down) lazo = [];
            bajoAnt = E.ptr.down;
          }
          // Michi huye de tus manos y de las paredes, y a veces da un acelerón
          let fx = (Math.random() - 0.5) * 0.6, fy = (Math.random() - 0.5) * 0.6;
          amen.forEach((a) => { const dx = m.x - a.x, dy = m.y - a.y, d = Math.hypot(dx, dy) + 0.02; if (d < 0.35) { fx += dx / d / d * 0.08; fy += dy / d / d * 0.08; } });
          if (jaula) { const dx = m.x - jaula.x, dy = m.y - jaula.y, d = Math.hypot(dx, dy) + 0.02; fx += dx / d * 0.9; fy += dy / d * 0.9; }
          fx += (0.5 - m.x) * 0.8; fy += (0.5 - m.y) * 0.8;
          m.dash -= dt; if (m.dash <= 0 && Math.random() < dt * (0.3 + J.nivel * 0.05)) m.dash = 0.4;
          const sp = v * (m.dash > 0 ? 2.4 : 1), n = Math.hypot(fx, fy) || 1;
          m.vx += (fx / n * sp - m.vx) * Math.min(1, dt * 4); m.vy += (fy / n * sp - m.vy) * Math.min(1, dt * 4);
          m.x = clamp(m.x + m.vx * dt, 0.05, 0.95); m.y = clamp(m.y + m.vy * dt, 0.15, 0.9);
          if (t <= 0) { J.pierde('¡Crash! Michi ha roto un jarrón'); ronda(); }
        },
        pinta(g) {
          const W = J.W, H = J.H; J.fondo('#fff4e6', '#ffd8a8');
          g.fillStyle = '#e9d8a6'; g.fillRect(0, H * 0.86, W, H * 0.14);
          ['🏺', '🪴', '🏺'].forEach((e, i) => J.emoji(e, W * (0.2 + i * 0.3), H * 0.86, 56));
          if (jaula) { g.strokeStyle = jaula.r < 0.24 ? '#ffd43b' : '#ffffff90'; g.lineWidth = 6; g.setLineDash(jaula.r < 0.24 ? [] : [12, 10]); g.beginPath(); g.arc(jaula.x * W, jaula.y * H, jaula.r * H, 0, PI * 2); g.stroke(); g.setLineDash([]); }
          if (lazo.length > 1) { g.strokeStyle = '#e8590c'; g.lineWidth = 5; g.beginPath(); g.moveTo(lazo[0].x * W, lazo[0].y * H); lazo.forEach((p) => g.lineTo(p.x * W, p.y * H)); g.stroke(); }
          J.michi(m.x * W, m.y * H, 34, { mira: m.vx < 0 ? -1 : 1 }); J.emoji('🍫', m.x * W + 30, m.y * H - 26, 22);
          R.manos().forEach((h) => J.emoji('✋', h.px * W, h.py * H, 60, 0, 0.85));
          if (prog > 0) R.anillo(g, m.x * W, m.y * H, 56, prog, '#69db7c', 8);
          R.barra(g, W / 2 - 150, 104, 300, 14, t / tMax, t < 5 ? '#ff6b6b' : '#4dabf7'); R.txt(g, `🙌 ${cazados}`, W - 300, 90, 30, '#212529');
          if (J.E.fuente === 'camara' && R.manos().length < 2) R.pista(g, J, '✋✋ Necesito ver las dos manos');
        },
      };
    },
  });

  /* 🛡️ El asedio: muévete de verdad, pellizca para disparar, brazos en X para el escudo, agáchate ante el láser */
  LJ.def('r_asedio', {
    control: ['pose', 'mano'], vidas: 3, monedaCada: 70, nivelCada: 600, cursor: false, musica: { bpm: 140, raiz: 165, escala: [0, 3, 5, 7, 10] },
    reglas: [['🚶', 'La nave de Lumi va donde vas tú: muévete a los lados para esquivar.'], ['🤏', 'Pellizca (índice y pulgar) para disparar.'], ['❌', 'Cruza los brazos en X para el escudo (se gasta).'], ['🙇', 'Cuando avise el láser de Michi Supremo, ¡agáchate!']],
    camara: 'De pie, a 2 metros, con espacio a los lados y las manos a la vista.', toque: '← → para moverte, espacio para disparar, Z para el escudo, ↓ (o S) para agacharte.',
    crear(J) {
      R.reset();
      let ini = false, x = 0.5, balas = [], enem = [], dir = 1, ola = 0, cd = 0, escudo = 1, esc = false, agach = false, laser = null, pinzaAnt = false, cdLaser = J.rnd(12, 18);
      const nuevaOla = () => { ola++; enem = []; const f = 2 + Math.min(3, Math.floor(ola / 2)), c = 6; for (let i = 0; i < f; i++) for (let j = 0; j < c; j++) enem.push({ x: 0.2 + j * 0.12, y: 0.14 + i * 0.08, vida: 1, cd: J.rnd(1, 5) }); if (ola % 4 === 0) J.banner('👑 Michi Supremo', 'cuidado con su láser'); };
      nuevaOla();
      return {
        paso(dt, E) {
          if (!ini) { ini = true; R.calibra(); }
          const B = R.cuerpo(); let dispara = false;
          if (B) {
            x += (clamp(0.5 + B.lado * 0.22, 0.06, 0.94) - x) * Math.min(1, dt * 8);
            agach = B.baja > 0.3; esc = B.cruza;
            const p = R.manos().some((m) => m.pinza); dispara = p; pinzaAnt = p;
          } else {
            const k = E.teclas; x = clamp(x + ((k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0)) * dt * 0.7, 0.06, 0.94);
            if (E.ptr.down) x += (E.ptr.x - x) * Math.min(1, dt * 6);
            dispara = k.has(' ') || E.ptr.down; esc = k.has('z'); agach = k.has('ArrowDown') || k.has('s');
          }
          if (esc && escudo > 0.02) escudo = Math.max(0, escudo - dt * 0.45); else { esc = false; escudo = Math.min(1, escudo + dt * 0.12); }
          cd -= dt; if (dispara && cd <= 0 && !esc) { cd = 0.22; balas.push({ x, y: 0.82, vy: -1.3, mia: true }); J.sfx('disparo'); }
          // la formación
          const mx = Math.max(...enem.map((e) => e.x), 0), mn = Math.min(...enem.map((e) => e.x), 1);
          if ((mx > 0.94 && dir > 0) || (mn < 0.06 && dir < 0)) { dir *= -1; enem.forEach((e) => { e.y += 0.025; }); }
          enem.forEach((e) => { e.x += dir * dt * (0.06 + ola * 0.008); e.cd -= dt; if (e.cd <= 0) { e.cd = J.rnd(2.5, 6) / Math.min(2, J.dif); balas.push({ x: e.x, y: e.y + 0.03, vy: 0.45 + ola * 0.02, vx: (x - e.x) * 0.25 }); } if (e.y > 0.72) { e.vida = 0; J.pierde('¡Te han alcanzado!'); } });
          const yNave = agach ? 0.92 : 0.84;
          balas.forEach((b) => {
            b.y += b.vy * dt; b.x += (b.vx || 0) * dt;
            if (b.mia) enem.forEach((e) => { if (e.vida > 0 && !b.fin && Math.abs(b.x - e.x) < 0.04 && Math.abs(b.y - e.y) < 0.035) { e.vida = 0; b.fin = true; J.acierto(25, e.x * J.W, e.y * J.H); J.particulas(e.x * J.W, e.y * J.H, { n: 10, color: '#ffa94d' }); } });
            else if (!b.fin && Math.abs(b.x - x) < 0.05 && Math.abs(b.y - yNave) < 0.04) { b.fin = true; if (esc) { J.puntosMas(5, x * J.W, yNave * J.H - 40, '🛡️'); J.sfx('golpe_suave'); } else J.pierde('¡Un disparo de Michi!'); }
          });
          balas = balas.filter((b) => !b.fin && b.y > -0.05 && b.y < 1.05); enem = enem.filter((e) => e.vida > 0);
          if (!enem.length) { J.acierto(100 * ola, J.W / 2, J.H * 0.4, `🌊 Ola ${ola} superada`); nuevaOla(); }
          cdLaser -= dt;
          if (!laser && cdLaser <= 0 && ola >= 2) { laser = { t: 1.6 }; J.anuncia('¡Láser! Agáchate'); J.sfx('cuenta'); }
          if (laser) { laser.t -= dt; if (laser.t <= 0) { if (agach) J.acierto(120, x * J.W, J.H * 0.7, '🙇 ¡Esquivado!'); else J.pierde('¡El láser de Michi Supremo!'); laser = null; cdLaser = J.rnd(10, 16) / Math.min(1.6, J.dif); J.destello('#ff6b6b', 0.2); } }
        },
        pinta(g) {
          const W = J.W, H = J.H; J.fondo('#05010f', '#1b0a35');
          for (let i = 0; i < 50; i++) { g.fillStyle = '#fff6'; g.fillRect((i * 137) % W, (i * 89 + J.t * 40 * (1 + i % 3)) % H, 2, 2); }
          enem.forEach((e) => J.michi(e.x * W, e.y * H, 20, { malo: true }));
          balas.forEach((b) => { g.fillStyle = b.mia ? '#66d9e8' : '#ff6b6b'; g.fillRect(b.x * W - 3, b.y * H - 10, 6, 20); });
          if (laser) { const a = laser.t < 0.3 ? 1 : 0.3 + 0.2 * Math.sin(J.t * 30); g.fillStyle = `rgba(255,80,80,${J.quieto() ? 0.6 : a})`; g.fillRect(0, H * 0.82, W, laser.t < 0.3 ? 24 : 4); R.txt(g, '🙇 ¡AGÁCHATE!', W / 2, H * 0.74, 40, '#ffe066'); }
          const yN = (agach ? 0.92 : 0.84) * H;
          g.fillStyle = '#4dabf7'; g.beginPath(); g.moveTo(x * W - 50, yN + 20); g.lineTo(x * W + 50, yN + 20); g.lineTo(x * W, yN - 30); g.fill(); J.lumi(x * W, yN - 10, 18);
          if (esc) { g.strokeStyle = '#66d9e8'; g.lineWidth = 6; g.beginPath(); g.arc(x * W, yN, 70, PI, 0); g.stroke(); }
          R.txt(g, '🛡️', W - 330, 90, 26); R.barra(g, W - 300, 82, 160, 14, escudo, '#66d9e8'); R.txt(g, `Ola ${ola}`, W - 330, 122, 22, '#fff', 'left');
          if (R.conCamara() && !R.cuerpo()) R.pista(g, J, '👀 Aléjate un poco: necesito verte entero');
        },
      };
    },
  });

  /* 🎭 Mentes conectadas: conduce con la cabeza y abre cada puerta con la expresión correcta */
  const RECUERDOS = ['El primer cuadro que pintó Lumi', 'La noche de la primera estrella fugaz', 'El día que llegó Michi a casa', 'Una canción de la radio que no se le olvida', 'El olor de las tortitas del domingo', 'La planta que casi se seca', 'Una palabra nueva aprendida en clase', 'El sueño en el que volaba'];
  LJ.def('r_mentes', {
    control: ['cara'], vidas: 3, monedaCada: 60, nivelCada: 500, cursor: false, musica: { bpm: 96, raiz: 196, escala: [0, 3, 5, 7, 10] },
    reglas: [['🙂', 'Mueve la cabeza para llevar a Lumi por el hueco de cada anillo del túnel.'], ['🚪', 'Cada puerta tiene una cara: ponla justo cuando llegue (boca abierta, sonrisa, cejas…).'], ['💭', 'Cada puerta abierta libera un recuerdo de Lumi.']],
    camara: 'Mira a la cámara, con la cara bien iluminada.', toque: 'Flechas para moverte; mantén 1-5 para poner la cara de la puerta.',
    crear(J) {
      let p = { x: 0, y: 0 }, cosas = [], prox = 1.2, recuerdo = '', recT = 0, z0 = 0;
      const EXPR = () => (J.nivel >= 4 ? ['boca', 'sonrisa', 'cejas', 'guino', 'morros'] : J.nivel >= 3 ? ['boca', 'sonrisa', 'cejas', 'guino'] : ['boca', 'sonrisa', 'cejas']);
      const ORDEN = ['boca', 'sonrisa', 'cejas', 'guino', 'morros'];
      return {
        paso(dt, E) {
          recT -= dt;
          const vel = 0.42 + J.nivel * 0.04; z0 += vel * dt;
          p.x += (clamp(E.cabeza.x * 1.3, -1, 1) - p.x) * Math.min(1, dt * 5); p.y += (clamp(E.cabeza.y * 1.3, -1, 1) - p.y) * Math.min(1, dt * 5);
          while (prox < z0 + 3) { if (Math.random() < 0.3 && !cosas.some((c) => c.puerta && Math.abs(c.z - prox) < 1)) cosas.push({ z: prox, puerta: J.elige(EXPR()), hold: 0, n: 0 }); else cosas.push({ z: prox, gx: J.rnd(-0.55, 0.55), gy: J.rnd(-0.5, 0.5), r: Math.max(0.3, 0.5 - J.nivel * 0.025) }); prox += J.rnd(0.55, 0.85); }
          const cara = R.cara(), tecla = ORDEN.find((e, i) => E.teclas.has(String(i + 1)));
          cosas.forEach((c) => {
            const d = c.z - z0;
            if (c.puerta && d < 0.45 && d > 0) { c.n++; if ((cara && cara[c.puerta]) || tecla === c.puerta) c.hold++; }
            if (!c.hecho && d <= 0) {
              c.hecho = true;
              if (c.puerta) { if (c.n && c.hold / c.n > 0.45) { recuerdo = J.elige(RECUERDOS); recT = 2; J.acierto(100, J.W / 2, J.H * 0.4, `${R.EXPRESIONES[c.puerta].e} ¡Abierta!`); J.sfx('descubre'); } else J.pierde('La puerta no se ha abierto'); }
              else if (Math.hypot(p.x - c.gx, p.y - c.gy) < c.r) J.acierto(15, J.W / 2, J.H * 0.6); else J.pierde('Te has chocado con un pensamiento de Michi');
            }
          });
          cosas = cosas.filter((c) => c.z - z0 > -0.2);
        },
        pinta(g) {
          const W = J.W, H = J.H, cx = W / 2, cy = H / 2, S = Math.min(W, H) * 0.45;
          J.fondo('#12002b', '#3a0f5c');
          cosas.slice().sort((a, b) => b.z - a.z).forEach((c) => {
            const d = c.z - z0; if (d < 0) return; const k = 1 / (d * 2.2 + 0.35), a = clamp(1.4 - d / 3, 0, 1);
            if (c.puerta) { const w = S * k * 0.9; g.globalAlpha = a; g.fillStyle = '#5f3dc4cc'; g.fillRect(cx - w, cy - w, w * 2, w * 2); g.strokeStyle = '#ffd43b'; g.lineWidth = 6 * k; g.strokeRect(cx - w, cy - w, w * 2, w * 2); J.emoji(R.EXPRESIONES[c.puerta].e, cx, cy, w * 0.9, 0, a); g.globalAlpha = 1; if (d < 0.6) R.txt(g, R.EXPRESIONES[c.puerta].n, cx, cy + w + 30, 28, '#ffe066'); return; }
            g.globalAlpha = a; g.strokeStyle = `hsl(${(c.z * 60) % 360},80%,65%)`; g.lineWidth = Math.max(2, 50 * k); g.beginPath(); g.arc(cx, cy, S * k * 1.6, 0, PI * 2); g.stroke();
            g.fillStyle = '#05000f'; g.beginPath(); g.arc(cx, cy, S * k * 1.6, 0, PI * 2); g.arc(cx + c.gx * S * k, cy + c.gy * S * k, c.r * S * k, 0, PI * 2, true); g.fill('evenodd'); g.globalAlpha = 1;
          });
          J.lumi(cx + p.x * S * 0.9, cy + p.y * S * 0.9, 24);
          if (recT > 0) R.txt(g, `💭 ${recuerdo}`, cx, H * 0.86, 26, '#e5dbff');
          const cara = R.cara(); if (cara) R.txt(g, Object.keys(cara).filter((k) => cara[k] && k !== 'morros').map((k) => R.EXPRESIONES[k].e).join(' ') || '😐', W - 300, 90, 30);
          if (R.conCamara() && !cara) R.pista(g, J, '👀 Mira a la cámara');
        },
      };
    },
  });
})();
