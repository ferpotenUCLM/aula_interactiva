/* Spec 036 · juegos de la estantería: letras que caen (con palabras de tus clases), ¡que no se escape! y Simón de gestos. */
(function () {
  'use strict';
  const LJ = window.LumiJuegos; if (!LJ) return;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const dist = (a, b, c, d) => Math.hypot(a - c, b - d);

  /* 📖 Letras que caen: atrapa las letras de la palabra en orden. Si tienes clases, las palabras salen de ellas. */
  const PALABRAS = ['SOL', 'LUNA', 'GATO', 'CASA', 'NUBE', 'LIBRO', 'RADIO', 'ÁRBOL', 'AMIGO', 'LÁPIZ', 'MÚSICA', 'PLANETA', 'COCINA', 'JARDÍN', 'ESCUELA', 'ESTRELLA', 'PINTURA', 'MARIPOSA', 'BIBLIOTECA', 'ASTRONAUTA'];
  const ABC = 'ABCDEFGHIJLMNÑOPQRSTUVZ';
  let deClase = null;
  const cargaPalabras = () => {
    if (deClase) return;
    deClase = [];
    fetch('/assistant/study/content', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).then((d) => {
      ((d && d.pairs) || []).forEach((x) => {
        const w = String(x.term || '').trim().toUpperCase();
        if (/^[A-ZÁÉÍÓÚÜÑ]{3,11}$/.test(w) && !deClase.includes(w)) deClase.push(w);
      });
    }).catch(() => {});
  };
  LJ.def('letras', {
    control: ['mano'], vidas: 3, monedaCada: 70, nivelCada: 350, cursor: false, musica: { bpm: 104, raiz: 247 },
    reglas: [['🔤', 'Arriba ves una palabra: atrapa sus letras en orden.'], ['🖐️', 'Tu mano abierta es la cesta. Esquiva las letras equivocadas.'], ['📚', 'Si tienes clases guardadas, algunas palabras salen de ellas.']],
    camara: 'Mano abierta delante de la cámara: la cesta de letras sigue a tu mano.', toque: 'Mueve el dedo o el ratón (o las flechas).',
    crear(J) {
      cargaPalabras();
      let pal = '', idx = 0, it = [], sp = 0, errores = 0, usadas = [], clase = false;
      const nueva = () => {
        const max = 3 + J.nivel, pool = (deClase && deClase.length >= 3 && Math.random() < 0.6 ? deClase : PALABRAS).filter((w) => w.length <= max && !usadas.includes(w));
        const lista = pool.length ? pool : PALABRAS.filter((w) => w.length <= Math.max(4, max));
        pal = J.elige(lista); clase = !!(deClase && deClase.includes(pal)); usadas = usadas.concat(pal).slice(-8); idx = 0; errores = 0; it = [];
      };
      nueva();
      return {
        paso(dt, E) {
          sp -= dt;
          if (sp <= 0) {
            sp = Math.max(0.32, 0.95 / J.dif);
            const buena = Math.random() < 0.42, l = buena ? pal[idx] : (Math.random() < 0.5 ? J.elige(pal.split('')) : ABC[J.rndi(0, ABC.length - 1)]);
            it.push({ l, x: J.rnd(50, J.W - 50), y: -30, vy: (150 + J.nivel * 26) * J.rnd(0.85, 1.15) * (J.H / 800), r: J.rnd(-0.3, 0.3) });
          }
          const manos = E.manos, R = 64;
          for (let i = it.length - 1; i >= 0; i--) {
            const o = it[i]; o.y += o.vy * dt;
            if (manos.some((m) => dist(m.px * J.W, m.py * J.H, o.x, o.y) < R)) {
              it.splice(i, 1);
              if (o.l === pal[idx]) {
                idx++; J.acierto(10, o.x, o.y);
                if (idx >= pal.length) { const b = 20 * pal.length; J.puntosMas(b, J.W / 2, J.H * 0.4, `📖 ${pal} +${b}`, '#ffe066'); J.banner(pal, clase ? '📚 de tus clases' : '¡Palabra completa!'); J.sfx('nivel'); J.confeti(J.W / 2, J.H * 0.3, 40); nueva(); }
              } else { errores++; J.fallo(); J.texto(o.x, o.y, `✗ ${o.l}`, { color: '#ff8787' }); J.sfx('mal'); if (errores >= 3) { errores = 0; J.pierde('Tres letras equivocadas'); } }
              continue;
            }
            if (o.y > J.H + 40) it.splice(i, 1);
          }
        },
        pinta(g) {
          J.fondo('#3b2f2f', '#6f4e37');
          g.fillStyle = '#8b5e3c'; for (let y = 120; y < J.H; y += 130) g.fillRect(0, y, J.W, 14);
          const tam = Math.min(54, (J.W - 40) / pal.length / 1.1);
          g.font = `900 ${tam}px system-ui`; g.textAlign = 'center';
          pal.split('').forEach((l, i) => { const x = J.W / 2 + (i - (pal.length - 1) / 2) * tam * 1.05; g.fillStyle = i < idx ? '#69db7c' : i === idx ? '#ffe066' : '#ffffff55'; g.fillText(i < idx || i === idx ? l : '_', x, 70); if (i === idx) { g.fillRect(x - tam * 0.35, 80, tam * 0.7, 4); } });
          it.forEach((o) => {
            g.save(); g.translate(o.x, o.y); g.rotate(o.r); g.fillStyle = '#fff8e1'; g.beginPath(); g.roundRect ? g.roundRect(-26, -26, 52, 52, 10) : g.rect(-26, -26, 52, 52); g.fill();
            g.fillStyle = '#3b2f2f'; g.font = '900 34px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(o.l, 0, 2); g.textBaseline = 'alphabetic'; g.restore();
          });
          J.E.manos.forEach((m) => { g.strokeStyle = '#ffe066'; g.lineWidth = 5; g.fillStyle = '#ffe06622'; g.beginPath(); g.arc(m.px * J.W, m.py * J.H, 64, 0, Math.PI * 2); g.fill(); g.stroke(); J.emoji('🖐️', m.px * J.W, m.py * J.H, 44); });
          for (let k = 0; k < 3; k++) J.emoji(k < errores ? '❌' : '⚪', J.W - 30 - k * 30, J.H - 24, 22);
        },
      };
    },
  });

  /* 🧸 ¡Que no se escape!: los peluches se asoman por los cajones; dales un toque rápido. ¡A Michi no! */
  LJ.def('peluche', {
    control: ['mano'], vidas: 3, monedaCada: 70, nivelCada: 330, musica: { bpm: 132, raiz: 262 },
    reglas: [['🧸', 'Los peluches se asoman: dales un toque rápido con la mano antes de que se escondan.'], ['🐱', '¡A Michi no le des! Te quita una vida.'], ['🦄', 'El unicornio dorado vale muchos puntos. Si se escapan 4 peluches, pierdes una vida.']],
    camara: 'Mueve la mano rápido hacia el cajón (como un toque) o pellizca encima del peluche.', toque: 'Toca o haz clic en los peluches. Con teclado: números 1 a 6.',
    crear(J) {
      const huecos = []; let sp = 0.8, escapan = 0, pinzaAnt = false;
      const pos = (i) => ({ x: J.W * (0.2 + (i % 3) * 0.3), y: J.H * (0.38 + Math.floor(i / 3) * 0.34) });
      for (let i = 0; i < 6; i++) huecos.push({ q: null, t: 0, up: 0, golpe: 0 });
      const golpear = (i) => {
        const hq = huecos[i]; if (!hq.q || hq.golpe) return;
        const p = pos(i); hq.golpe = 0.35;
        if (hq.q === '🐱') { J.pierde('¡A Michi no!'); J.texto(p.x, p.y - 60, '¡MIAU! 😾', { color: '#ffa8a8', tam: 30 }); }
        else { J.acierto(hq.q === '🦄' ? 60 : 12, p.x, p.y - 60); J.sfx('golpe'); J.particulas(p.x, p.y, { n: 12, emoji: ['⭐', '✨'], vel: 260, vida: 0.6, tam: 6 }); J.sacude(4); }
      };
      return {
        tecla(k) { const n = parseInt(k, 10); if (n >= 1 && n <= 6) golpear(n - 1); },
        paso(dt, E) {
          sp -= dt;
          if (sp <= 0) {
            sp = Math.max(0.28, 0.95 / J.dif) * J.rnd(0.7, 1.2);
            const libres = huecos.map((x, i) => (x.q ? -1 : i)).filter((i) => i >= 0);
            if (libres.length) { const i = J.elige(libres), r = Math.random(); huecos[i].q = r < Math.min(0.28, 0.1 + J.nivel * 0.03) ? '🐱' : r < 0.33 ? '🦄' : J.elige(['🧸', '🐰', '🐻', '🐼', '🐨']); huecos[i].t = Math.max(0.6, 1.8 / J.dif); huecos[i].up = 0; }
          }
          huecos.forEach((hq, i) => {
            if (!hq.q) return;
            hq.up = Math.min(1, hq.up + dt * 7);
            if (hq.golpe) { hq.golpe -= dt; if (hq.golpe <= 0) { hq.golpe = 0; hq.q = null; } return; }
            hq.t -= dt;
            if (hq.t <= 0) { if (hq.q !== '🐱') { escapan++; J.fallo(); if (escapan >= 4) { escapan = 0; J.pierde('Se han escapado 4 peluches'); } } hq.q = null; }
          });
          const R = Math.min(J.W, J.H) * 0.13;
          const pinzaNueva = E.fuente === 'camara' && E.pinza && !pinzaAnt; pinzaAnt = E.pinza;
          const toques = E.golpes.slice(); if (pinzaNueva) toques.push({ x: E.x, y: E.y });
          toques.forEach((gp) => huecos.forEach((hq, i) => { const p = pos(i); if (dist(gp.x * J.W, gp.y * J.H, p.x, p.y - R * 0.3) < R * 1.1) golpear(i); }));
          this.escapan = escapan;
        },
        pinta(g) {
          J.fondo('#9c6644', '#7f5539');
          const R = Math.min(J.W, J.H) * 0.13;
          huecos.forEach((hq, i) => {
            const p = pos(i);
            g.fillStyle = '#5c3d2e'; g.fillRect(p.x - R * 1.2, p.y - R * 0.2, R * 2.4, R * 1.1);
            if (hq.q) { g.save(); g.beginPath(); g.rect(p.x - R * 1.2, p.y - R * 2, R * 2.4, R * 2.2); g.clip(); J.emoji(hq.q, p.x, p.y + R * (1 - hq.up) - R * 0.25, R * 1.5, hq.golpe ? 0.4 : 0); g.restore(); if (hq.golpe) J.emoji('💥', p.x + R * 0.5, p.y - R * 0.7, R * 0.8); }
            g.fillStyle = '#b08968'; g.fillRect(p.x - R * 1.25, p.y + R * 0.1, R * 2.5, R * 0.9); g.fillStyle = '#ddb892'; g.beginPath(); g.arc(p.x, p.y + R * 0.55, R * 0.12, 0, Math.PI * 2); g.fill();
            g.fillStyle = '#ffffffaa'; g.font = '800 18px system-ui'; g.textAlign = 'center'; g.fillText(String(i + 1), p.x - R, p.y + R * 0.85);
          });
          for (let k = 0; k < 4; k++) J.emoji(k < (this.escapan || 0) ? '💨' : '⚪', 26 + k * 30, J.H - 24, 22);
        },
      };
    },
  });

  /* 🎶 Simón de gestos: mira la secuencia de gestos y repítela con la mano. Cada ronda, uno más. */
  const GESTOS = [['palma', '✋', 'Mano abierta', 523], ['puno', '✊', 'Puño', 392], ['pulgar', '👍', 'Pulgar arriba', 659], ['victoria', '✌️', 'Victoria', 784], ['senala', '☝️', 'Señalar arriba', 880], ['tequiero', '🤟', 'Te quiero', 988]];
  LJ.def('simon', {
    control: ['gestos'], vidas: 3, monedaCada: 60, nivelCada: 300, cursor: false, musica: { bpm: 0 },
    reglas: [['👀', 'Mira (y escucha) la secuencia de gestos.'], ['✋', 'Repítela con la mano, en el mismo orden. Aguanta cada gesto un momento.'], ['➕', 'Cada ronda la secuencia crece. Si te equivocas, pierdes una vida y se repite.']],
    camara: 'Pon la mano delante de la cámara y haz el gesto. En la esquinita verás qué gesto detecto.', toque: 'Toca los botones de abajo en el orden correcto, o pulsa las teclas 1 a 6.',
    crear(J) {
      let sec = [], fase = 'mira', i = 0, t = 0.8, sost = 0, ult = null, bloq = null, brillo = null;
      const disp = () => GESTOS.slice(0, J.nivel >= 3 ? 6 : 4);
      const crece = () => { sec.push(J.elige(disp())[0]); fase = 'mira'; i = 0; t = 0.9; };
      const G = (id) => GESTOS.find((x) => x[0] === id);
      const btn = (k, n) => { const w = Math.min(Math.max(130, J.H * 0.2), J.W / (n + 0.5)); return { x: J.W / 2 + (k - (n - 1) / 2) * w, y: J.H - w * 0.62, r: w * 0.42 }; };
      const caja = () => { const cw = Math.min(J.W * 0.5, J.H * 0.75, 720), ch = cw * 0.66; return { x: J.W / 2 - cw / 2, y: Math.max(70, J.H * 0.13), w: cw, h: ch }; };
      const pulsa = (id) => {
        if (fase !== 'tu') return;
        const g = G(id); brillo = { id, v: 0.35 }; J.tono(g[3], 0.25, 'triangle', 0.22);
        if (id === sec[i]) { i++; J.acierto(10, J.W / 2, J.H * 0.3, g[1]); sost = 0; if (i >= sec.length) { J.puntosMas(15 * sec.length, J.W / 2, J.H * 0.42, `¡Secuencia de ${sec.length}! +${15 * sec.length}`, '#ffe066'); J.sfx('combo'); J.confeti(J.W / 2, J.H * 0.4, 30); fase = 'pausa'; t = 0.9; } }
        else { J.pierde('Ese no era'); fase = 'mira'; i = 0; t = 1.2; }
      };
      crece(); crece();
      return {
        tecla(k) { const n = parseInt(k, 10); const d = disp(); if (n >= 1 && n <= d.length) pulsa(d[n - 1][0]); },
        paso(dt, E) {
          if (brillo) { brillo.v -= dt; if (brillo.v <= 0) brillo = null; }
          if (fase === 'mira') {
            t -= dt;
            if (t <= 0) {
              if (i < sec.length) { const g = G(sec[i]); brillo = { id: g[0], v: Math.max(0.35, 0.7 / Math.sqrt(J.dif)) }; J.tono(g[3], 0.3, 'triangle', 0.22); J.anuncia(g[2]); i++; t = Math.max(0.5, 0.95 / Math.sqrt(J.dif)); }
              else { fase = 'tu'; i = 0; t = 6; sost = 0; ult = null; J.anuncia('Tu turno'); }
            }
            return;
          }
          if (fase === 'pausa') { t -= dt; if (t <= 0) crece(); return; }
          // tu turno
          t -= dt; if (t <= 0) { J.pierde('Se acabó el tiempo'); fase = 'mira'; i = 0; t = 1.2; return; }
          const d = disp();
          E.golpes.forEach((gp) => { if (!gp.toque) return; d.forEach((g, k) => { const b = btn(k, d.length); if (dist(gp.x * J.W, gp.y * J.H, b.x, b.y) < b.r) pulsa(g[0]); }); });
          if (E.fuente === 'camara') {
            // tras un gesto, hay que cambiarlo (o bajar la mano) antes de que cuente el siguiente
            const gs = E.gesto;
            if (bloq && gs === bloq) sost = 0;
            else {
              if (bloq) bloq = null;
              if (gs && gs === ult) sost += dt; else { sost = 0; ult = gs; }
              if (gs && sost > 0.35 && d.some((g) => g[0] === gs)) {
                if (gs === sec[i]) { pulsa(gs); t = 6; bloq = gs; sost = 0; }
                else if (sost > 1.2) { pulsa(gs); bloq = gs; sost = 0; }
              }
            }
          }
        },
        pinta(g) {
          J.fondo('#2b1d0e', '#5a3e1b');
          const K = caja(), fz = Math.max(24, K.h * 0.1);
          g.fillStyle = brillo ? '#ff922b' : '#e8590c'; g.beginPath(); g.roundRect ? g.roundRect(K.x, K.y, K.w, K.h, 28) : g.rect(K.x, K.y, K.w, K.h); g.fill();
          const actual = brillo ? G(brillo.id) : null;
          if (actual) { J.emoji(actual[1], J.W / 2, K.y + K.h * 0.44, K.h * 0.62); g.fillStyle = '#fff'; g.font = `900 ${fz}px system-ui`; g.textAlign = 'center'; g.fillText(actual[2], J.W / 2, K.y + K.h * 0.9); }
          else J.emoji(fase === 'tu' ? '🫵' : '🎶', J.W / 2, K.y + K.h * 0.5, K.h * 0.5, 0, 0.6);
          g.fillStyle = '#fff'; g.font = `800 ${fz}px system-ui`; g.textAlign = 'center';
          g.fillText(fase === 'mira' ? `Mira y escucha… (${sec.length} gestos)` : fase === 'tu' ? `¡Tu turno! ${i}/${sec.length}` : '¡Muy bien!', J.W / 2, K.y - fz * 0.5);
          if (fase === 'tu') { g.fillStyle = '#ffffff33'; g.fillRect(K.x, K.y + K.h + 14, K.w, 12); g.fillStyle = '#ffd43b'; g.fillRect(K.x, K.y + K.h + 14, K.w * clamp(t / 6, 0, 1), 12); }
          const d = disp();
          d.forEach((x, k) => { const b = btn(k, d.length); g.fillStyle = brillo && brillo.id === x[0] ? '#ffd43b' : '#ffffff22'; g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.fill(); J.emoji(x[1], b.x, b.y, b.r * 1.1); g.fillStyle = '#ffffffcc'; g.font = `700 ${Math.max(14, b.r * 0.22)}px system-ui`; g.fillText(`${k + 1} · ${x[2]}`, b.x, b.y + b.r + Math.max(16, b.r * 0.28)); });
          if (J.E.fuente === 'camara') { const gg = J.E.gesto && G(J.E.gesto); g.fillStyle = '#ffffffdd'; g.font = `800 ${fz * 0.85}px system-ui`; g.fillText(gg ? `Veo: ${gg[1]} ${gg[2]}` : (J.E.hay ? 'Veo tu mano: haz un gesto' : '✋ Levanta la mano delante de la cámara'), J.W / 2, K.y + K.h + fz * 2.2); }
        },
      };
    },
  });
})();
