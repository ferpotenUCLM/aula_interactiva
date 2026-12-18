/* Spec 036 · juegos del cielo y del sueño: rayos, caída libre, paraguas, constelaciones y el sueño de Lumi. */
(function () {
  'use strict';
  const LJ = window.LumiJuegos; if (!LJ) return;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const dist = (a, b, c, d) => Math.hypot(a - c, b - d);

  /* ☀️ Caza de rayos: atrapa los rayos de sol con las manos abiertas; las nubes te quitan vidas. */
  LJ.def('rayos', {
    control: ['mano'], vidas: 3, monedaCada: 60, nivelCada: 260, cursor: false, musica: { bpm: 118, raiz: 262 },
    reglas: [['🌟', 'Atrapa los rayos de sol que caen.'], ['☁️', 'Esquiva las nubes grises: te quitan una vida.'], ['🌻', 'El girasol atrae los rayos hacia ti unos segundos.']],
    camara: 'Pon una o las dos manos abiertas delante de la cámara: cada mano es una cesta de luz.', toque: 'Mueve el dedo o el ratón (o las flechas) por la pantalla.',
    crear(J) {
      const it = []; let sp = 0, iman = 0, rot = 0;
      const nuevo = (tipo) => {
        const s = J.H / 800, v = (170 + 38 * J.nivel) * s * J.rnd(0.85, 1.2);
        it.push({ tipo, x: J.rnd(40, J.W - 40), y: -40, vy: tipo === 'nube' || tipo === 'tormenta' ? v * 0.8 : v, vx: tipo === 'tormenta' ? J.rnd(-60, 60) : 0, r: tipo === 'tormenta' ? 46 : 30, a: J.rnd(0, 6) });
      };
      return {
        paso(dt) {
          rot += dt; iman = Math.max(0, iman - dt); sp -= dt;
          if (sp <= 0) {
            sp = Math.max(0.22, 0.85 / J.dif) * J.rnd(0.7, 1.2);
            const r = Math.random(), pn = Math.min(0.36, 0.12 + 0.035 * J.nivel);
            nuevo(r < pn ? (J.nivel >= 3 && Math.random() < 0.3 ? 'tormenta' : 'nube') : r < pn + 0.04 ? 'girasol' : r < pn + 0.06 && J.nivel >= 2 ? 'arcoiris' : 'rayo');
          }
          const manos = J.E.manos.length ? J.E.manos : [];
          const R = 62 * Math.max(0.8, J.H / 800);
          for (let i = it.length - 1; i >= 0; i--) {
            const o = it[i];
            if (iman > 0 && o.tipo === 'rayo' && manos[0]) { const mx = manos[0].px * J.W, my = manos[0].py * J.H; o.x += (mx - o.x) * Math.min(1, dt * 3); o.y += (my - o.y) * Math.min(1, dt * 1.5); }
            o.y += o.vy * dt; o.x += o.vx * dt; o.a += dt * 3;
            if (o.x < 30 || o.x > J.W - 30) o.vx *= -1;
            const toca = manos.some((m) => dist(m.px * J.W, m.py * J.H, o.x, o.y) < R + o.r * 0.5);
            if (toca) {
              it.splice(i, 1);
              if (o.tipo === 'rayo') { J.acierto(10, o.x, o.y); J.particulas(o.x, o.y, { n: 10, color: ['#ffd43b', '#fff3bf', '#ffa94d'], vel: 220, grav: 200, vida: 0.5, tam: 5 }); }
              else if (o.tipo === 'girasol') { iman = 6; J.puntosMas(25, o.x, o.y, '🌻 ¡Imán de luz!', '#ffd43b'); J.sfx('combo'); }
              else if (o.tipo === 'arcoiris') { J.puntosMas(40, o.x, o.y, '🌈 ¡Lluvia de rayos!', '#b197fc'); J.sfx('combo'); for (let k = 0; k < 10; k++) setTimeout(() => nuevo('rayo'), k * 90); }
              else { J.pierde(o.tipo === 'tormenta' ? '¡Una tormenta!' : 'Has tocado una nube'); J.particulas(o.x, o.y, { n: 16, color: '#adb5bd', vel: 200, vida: 0.6 }); }
              continue;
            }
            if (o.y > J.H + 50) { it.splice(i, 1); if (o.tipo === 'rayo') J.fallo(); }
          }
        },
        pinta(g) {
          J.fondo('#4dabf7', '#ffe8a3');
          const sx = J.W - 90, sy = 90;
          g.save(); g.translate(sx, sy); g.rotate(rot * 0.3); g.fillStyle = '#ffd43b55';
          for (let k = 0; k < 12; k++) { g.rotate(Math.PI / 6); g.fillRect(-6, 50, 12, 46); } g.restore();
          g.fillStyle = '#ffd43b'; g.beginPath(); g.arc(sx, sy, 52, 0, Math.PI * 2); g.fill();
          it.forEach((o) => {
            if (o.tipo === 'rayo') {
              g.save(); g.translate(o.x, o.y); g.rotate(o.a); g.shadowColor = '#ffd43b'; g.shadowBlur = 18; g.fillStyle = '#fff3bf';
              g.beginPath(); for (let k = 0; k < 8; k++) { const r = k % 2 ? 9 : 22, a = k * Math.PI / 4; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.restore();
              g.strokeStyle = '#ffd43b55'; g.lineWidth = 6; g.beginPath(); g.moveTo(o.x, o.y - 14); g.lineTo(o.x, o.y - 50); g.stroke();
            } else J.emoji({ nube: '☁️', tormenta: '⛈️', girasol: '🌻', arcoiris: '🌈' }[o.tipo], o.x, o.y, o.r * 2);
          });
          J.E.manos.forEach((m, i) => {
            const x = m.px * J.W, y = m.py * J.H, R = 62 * Math.max(0.8, J.H / 800);
            g.fillStyle = iman > 0 ? '#ffd43b44' : '#ffffff2a'; g.strokeStyle = iman > 0 ? '#ffd43b' : i ? '#ffe066' : '#ffffff'; g.lineWidth = 5;
            g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2); g.fill(); g.stroke(); J.emoji('🖐️', x, y, 46);
          });
        },
      };
    },
  });

  /* ☁️ Caída libre entre nubes: caes sin parar y pasas por los huecos de las nubes inclinando el cuerpo. */
  LJ.def('caida', {
    control: ['pose'], vidas: 3, monedaCada: 80, nivelCada: 300, cursor: false, musica: { bpm: 124, raiz: 196 },
    reglas: [['🪂', 'Lumi cae entre las nubes: pásala por los huecos.'], ['⭐', 'Coge estrellas para sumar puntos.'], ['🪶', 'La pluma hace que caigas despacio unos segundos.']],
    camara: 'Ponte de pie delante de la cámara (que se te vean los hombros) e inclina el cuerpo a la izquierda o a la derecha.', toque: 'Arrastra el dedo o el ratón hacia donde quieres ir, o usa las flechas ← →.',
    crear(J) {
      let x = J.W / 2, vx = 0, dist0 = 0, filas = [], cosas = [], lenta = 0, sigFila = 0, nubes = [], acum = 0;
      for (let i = 0; i < 14; i++) nubes.push({ x: J.rnd(0, J.W), y: J.rnd(0, J.H), s: J.rnd(40, 110), v: J.rnd(0.3, 1) });
      const nuevaFila = (y) => {
        const hueco = clamp(J.W * (0.46 - J.nivel * 0.025), 150, J.W * 0.46), cx = J.rnd(hueco / 2 + 20, J.W - hueco / 2 - 20);
        filas.push({ y, a: cx - hueco / 2, b: cx + hueco / 2, pasada: false });
        if (Math.random() < 0.7) cosas.push({ t: Math.random() < 0.08 ? 'pluma' : 'estrella', x: cx, y: y + J.rnd(-30, 30) });
        if (J.nivel >= 2 && Math.random() < 0.35) cosas.push({ t: 'pajaro', x: Math.random() < 0.5 ? -30 : J.W + 30, y: y + 160, vx: 0 });
      };
      return {
        paso(dt, E) {
          lenta = Math.max(0, lenta - dt);
          const v = (210 + 34 * J.nivel) * (J.H / 800) * (lenta > 0 ? 0.45 : 1);
          if (E.fuente === 'toque' && (E.ptr.down || performance.now() - E.ptr.t < 1500) && !E.teclas.size) vx = (E.x * J.W - x) * 6;
          else vx += ((E.inclina * 620 * (J.W / 1000 + 0.4)) - vx) * Math.min(1, dt * 8);
          x = clamp(x + vx * dt, 24, J.W - 24);
          dist0 += v * dt; acum += v * dt; if (acum > 40) { J.puntos += Math.floor(acum / 40); acum %= 40; }
          sigFila -= v * dt;
          if (sigFila <= 0) { nuevaFila(J.H + 60); sigFila = clamp(360 - J.nivel * 14, 220, 360) * (J.H / 800); }
          const py = J.H * 0.3;
          filas.forEach((f) => {
            f.y -= v * dt;
            if (!f.pasada && f.y < py) {
              f.pasada = true;
              if (x > f.a + 14 && x < f.b - 14) { J.acierto(5, x, py - 40, '¡Bien!'); }
              else { J.pierde('¡Choque con una nube!'); J.particulas(x, py, { n: 14, color: '#fff', vel: 240, vida: 0.6 }); }
            }
          });
          filas = filas.filter((f) => f.y > -80);
          cosas.forEach((c) => {
            c.y -= v * dt;
            if (c.t === 'pajaro') { c.vx = c.vx || (c.x < 0 ? 1 : -1) * (160 + J.nivel * 20); c.x += c.vx * dt; }
            if (!c.hecho && dist(c.x, c.y, x, py) < 40) {
              c.hecho = true;
              if (c.t === 'estrella') { J.acierto(15, c.x, c.y); J.particulas(c.x, c.y, { n: 10, color: '#ffd43b', vel: 200, vida: 0.5 }); }
              else if (c.t === 'pluma') { lenta = 4; J.puntosMas(20, c.x, c.y, '🪶 ¡Despacito!', '#d0bfff'); J.sfx('combo'); }
              else J.pierde('¡Un pájaro!');
            }
          });
          cosas = cosas.filter((c) => !c.hecho && c.y > -60 && c.x > -60 && c.x < J.W + 60);
          nubes.forEach((n) => { n.y -= v * dt * n.v * 0.5; if (n.y < -80) { n.y = J.H + 80; n.x = J.rnd(0, J.W); } });
        },
        pinta(g) {
          J.fondo(lenta > 0 ? '#9775fa' : '#74c0fc', '#d0ebff');
          nubes.forEach((n) => J.emoji('☁️', n.x, n.y, n.s, 0, 0.45));
          filas.forEach((f) => {
            g.fillStyle = '#f8f9fa'; g.strokeStyle = '#ced4da'; g.lineWidth = 3;
            [[0, f.a], [f.b, J.W]].forEach(([a, b]) => {
              if (b - a < 2) return;
              g.beginPath(); g.roundRect ? g.roundRect(a, f.y - 26, b - a, 52, 26) : g.rect(a, f.y - 26, b - a, 52); g.fill(); g.stroke();
              for (let k = a + 20; k < b; k += 46) { g.beginPath(); g.arc(k, f.y - 22, 22, Math.PI, 0); g.fill(); }
            });
          });
          cosas.forEach((c) => J.emoji(c.t === 'estrella' ? '⭐' : c.t === 'pluma' ? '🪶' : '🐦', c.x, c.y, 40, c.t === 'pajaro' ? 0 : Math.sin(c.y / 40) * 0.3));
          const py = J.H * 0.3;
          g.strokeStyle = '#ffffff88'; g.lineWidth = 3;
          for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x + k * 12, py + 40); g.lineTo(x + k * 12, py + 90 + Math.random() * 30); g.stroke(); }
          J.lumi(x, py, 30, { rot: clamp(vx / 900, -0.6, 0.6), boca: 'o' });
          g.fillStyle = '#fff'; g.font = '800 18px system-ui'; g.textAlign = 'left'; g.fillText(`${Math.round(dist0 / 100)} m`, 14, J.H - 16);
        },
      };
    },
  });

  /* ☂️ El paraguas de Lumi: tapa a Lumi de la lluvia; cuando avise un rayo, aparta el paraguas. */
  LJ.def('paraguas', {
    control: ['mano'], vidas: 3, monedaCada: 70, nivelCada: 280, cursor: false, musica: { bpm: 100, raiz: 175, escala: [0, 3, 5, 7, 10] },
    reglas: [['☂️', 'Tu mano es el paraguas: que no le caigan gotas a Lumi.'], ['💧', 'Tres gotas en la cabeza y Lumi se empapa (pierdes una vida).'], ['⚡', 'Cuando una franja parpadee, ¡aparta el paraguas! Ahí caerá un rayo.']],
    camara: 'Pon la mano delante de la cámara: el paraguas sigue a tu mano.', toque: 'Mueve el dedo o el ratón (o las flechas): el paraguas te sigue.',
    crear(J) {
      let lx = J.W / 2, ld = 1, lt = 0, moja = 0, gotas = [], sp = 0, rayo = null, rayoT = 4, splash = [];
      return {
        paso(dt, E) {
          const s = J.H / 800, ux = E.px * J.W, uy = clamp(E.py * J.H, 120, J.H - 140), uw = 92 * Math.max(0.8, s);
          lt -= dt; if (lt <= 0) { ld = Math.random() < 0.5 ? -1 : 1; lt = J.rnd(1, 3); }
          lx += ld * (50 + J.nivel * 14) * dt; if (lx < 60 || lx > J.W - 60) { ld *= -1; lx = clamp(lx, 60, J.W - 60); }
          sp -= dt;
          if (sp <= 0) {
            sp = Math.max(0.07, 0.34 / J.dif);
            const cerca = Math.random() < 0.55;              // muchas caen hacia Lumi
            const t = J.nivel >= 2 && Math.random() < 0.07 ? 'granizo' : Math.random() < 0.05 ? 'oro' : 'gota';
            gotas.push({ x: cerca ? lx + J.rnd(-90, 90) : J.rnd(10, J.W - 10), y: -20, vy: (380 + J.nivel * 40) * s * J.rnd(0.85, 1.15), t, golpes: t === 'granizo' ? 2 : 1 });
          }
          const ly = J.H - 90 * Math.max(0.8, s);
          for (let i = gotas.length - 1; i >= 0; i--) {
            const o = gotas[i], y0 = o.y; o.y += o.vy * dt;
            if (y0 < uy && o.y >= uy - 6 && Math.abs(o.x - ux) < uw) {
              if (--o.golpes <= 0) gotas.splice(i, 1); else o.vy *= -0.3;
              splash.push({ x: o.x, y: uy - 10, v: 0.3 });
              if (o.t === 'oro') J.acierto(30, o.x, uy - 30, '✨ +30'); else J.acierto(o.t === 'granizo' ? 8 : 4, null, null);
              continue;
            }
            if (Math.abs(o.x - lx) < 34 && o.y > ly - 40 && o.y < ly + 10) {
              gotas.splice(i, 1);
              if (o.t === 'oro') continue;
              moja += o.t === 'granizo' ? 2 : 1; J.fallo(); J.sfx('golpe_suave');
              if (moja >= 3) { moja = 0; J.pierde('¡Lumi se ha empapado!'); }
              continue;
            }
            if (o.y > J.H + 20) gotas.splice(i, 1);
          }
          splash.forEach((p) => { p.v -= dt; }); splash = splash.filter((p) => p.v > 0);
          // rayos: aviso y luego cae
          if (J.nivel >= 2) {
            rayoT -= dt;
            if (!rayo && rayoT <= 0) { rayo = { x: J.rnd(80, J.W - 80), t: Math.max(0.9, 1.6 - J.nivel * 0.08), cae: 0 }; J.sfx('cuenta'); }
            if (rayo) {
              if (rayo.t > 0) { rayo.t -= dt; if (rayo.t <= 0) { rayo.cae = 0.35; J.sfx('explota'); J.destello('#ffffff', 0.25); J.sacude(10); if (Math.abs(ux - rayo.x) < 70 + uw * 0.5) J.pierde('¡El rayo ha caído en el paraguas!'); else J.acierto(20, rayo.x, J.H * 0.4, '⚡ ¡Esquivado!'); } }
              else { rayo.cae -= dt; if (rayo.cae <= 0) { rayo = null; rayoT = J.rnd(4, 8) / J.dif; } }
            }
          }
          this.u = { ux, uy, uw, ly };
        },
        pinta(g) {
          J.fondo('#343a40', '#5c7cfa');
          const u = this.u || { ux: J.W / 2, uy: J.H / 2, uw: 90, ly: J.H - 90 };
          if (rayo) {
            if (rayo.t > 0) { g.fillStyle = Math.floor(rayo.t * 10) % 2 ? '#ffd43b33' : '#ffd43b11'; g.fillRect(rayo.x - 70, 0, 140, J.H); J.emoji('⚡', rayo.x, 60, 50); }
            else { g.strokeStyle = '#fff'; g.lineWidth = 8; g.beginPath(); let y = 0, x = rayo.x; g.moveTo(x, y); while (y < J.H) { y += 60; x += J.rnd(-30, 30); g.lineTo(x, y); } g.stroke(); }
          }
          gotas.forEach((o) => { if (o.t === 'gota') { g.strokeStyle = '#a5d8ff'; g.lineWidth = 3; g.beginPath(); g.moveTo(o.x, o.y - 14); g.lineTo(o.x, o.y); g.stroke(); } else J.emoji(o.t === 'oro' ? '💛' : '🧊', o.x, o.y, o.t === 'oro' ? 26 : 30); });
          splash.forEach((p) => { g.strokeStyle = '#d0ebff'; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, 16 * (1 - p.v / 0.3) + 4, Math.PI, 0); g.stroke(); });
          g.fillStyle = '#495057'; g.fillRect(0, u.ly + 34, J.W, J.H);
          J.lumi(lx, u.ly, 30, { boca: moja ? 'o' : '' });
          for (let k = 0; k < moja; k++) J.emoji('💧', lx - 20 + k * 20, u.ly - 52, 20);
          // paraguas
          g.fillStyle = '#e64980'; g.beginPath(); g.arc(u.ux, u.uy, u.uw, Math.PI, 0); g.fill();
          g.fillStyle = '#f783ac'; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(u.ux - u.uw + u.uw / 4 + k * u.uw / 2, u.uy, u.uw / 4, Math.PI, 0); g.fill(); }
          g.strokeStyle = '#212529'; g.lineWidth = 5; g.beginPath(); g.moveTo(u.ux, u.uy); g.lineTo(u.ux, u.uy + 70); g.arc(u.ux + 10, u.uy + 70, 10, Math.PI, 0, true); g.stroke();
        },
      };
    },
  });

  /* ✨ Constelaciones: une las estrellas en orden pellizcando con dos dedos, antes de que se acabe el tiempo. */
  const NOMBRES_A = ['La Osa', 'El Gato', 'El Dragón', 'La Ballena', 'El Cohete', 'La Corona', 'El Búho', 'La Lámpara', 'El Caracol', 'La Cometa'];
  const NOMBRES_B = ['de Lumi', 'Cósmico', 'Dormilón', 'Brillante', 'Despistado', 'de Michi', 'Saltarín', 'Mayor', 'Menor', 'Errante'];
  LJ.def('constelaciones', {
    control: ['mano'], vidas: 3, monedaCada: 70, nivelCada: 400, musica: { bpm: 84, raiz: 247, escala: [0, 2, 4, 7, 11] },
    reglas: [['🤏', 'Junta el pulgar y el índice (pellizco) sobre la estrella 1.'], ['✨', 'Sin soltar, pasa por la 2, la 3… en orden.'], ['⏳', 'Termina antes de que se acabe el tiempo. Los cometas dan puntos extra.']],
    camara: 'Mano delante de la cámara: el punto azul es la punta de tu dedo índice. Pellizca para unir.', toque: 'Toca las estrellas en orden (o arrastra de una a otra). Con teclado: flechas para moverte y espacio para pellizcar.',
    crear(J) {
      let est = [], sig = 0, tiempo = 0, nombre = '', fondo = [], cometa = null, cometaT = 5;
      for (let i = 0; i < 90; i++) fondo.push({ x: Math.random(), y: Math.random(), s: J.rnd(0.5, 2.2), f: J.rnd(0, 6) });
      const nueva = () => {
        const n = Math.min(12, 3 + J.nivel), m = 90;
        est = [];
        for (let i = 0, tries = 0; i < n && tries < 400; tries++) {
          const p = { x: J.rnd(m, J.W - m), y: J.rnd(m + 40, J.H - m) };
          if (est.every((q) => dist(p.x, p.y, q.x, q.y) > 110)) { est.push(p); i++; }
        }
        // orden por vecino más cercano: forma una figura y no un garabato
        const orden = [est.shift()]; while (est.length) { const u = orden[orden.length - 1]; est.sort((a, b) => dist(a.x, a.y, u.x, u.y) - dist(b.x, b.y, u.x, u.y)); orden.push(est.shift()); }
        est = orden; sig = 0; tiempo = (5 + n * 2.1) / Math.sqrt(J.dif);
        nombre = `${J.elige(NOMBRES_A)} ${J.elige(NOMBRES_B)}`;
      };
      nueva();
      return {
        paso(dt, E) {
          tiempo -= dt;
          const x = E.x * J.W, y = E.y * J.H, R = 46;
          if (E.pinza && sig < est.length && dist(x, y, est[sig].x, est[sig].y) < R) {
            J.acierto(10, est[sig].x, est[sig].y - 30); J.particulas(est[sig].x, est[sig].y, { n: 12, color: ['#fff', '#ffe066', '#a5d8ff'], vel: 180, grav: 0, vida: 0.6, tam: 4 });
            J.sfx('punto', sig + 3); sig++;
            if (sig === est.length) { const extra = Math.round(Math.max(0, tiempo) * 10); J.puntosMas(50 + extra, J.W / 2, J.H / 2, `✨ ${nombre} +${50 + extra}`, '#ffe066'); J.banner(nombre, '¡Constelación completa!'); J.sfx('nivel'); setTimeout(nueva, 700); sig = est.length + 99; }
          }
          if (tiempo <= 0 && sig < est.length) { J.pierde('Se acabó el tiempo'); nueva(); }
          cometaT -= dt;
          if (!cometa && cometaT <= 0) cometa = { x: -40, y: J.rnd(60, J.H * 0.5), vx: J.rnd(260, 380), vy: J.rnd(40, 120) };
          if (cometa) {
            cometa.x += cometa.vx * dt; cometa.y += cometa.vy * dt;
            if ((E.pinza || E.golpes.length) && dist(x, y, cometa.x, cometa.y) < 60) { J.puntosMas(60, cometa.x, cometa.y, '☄️ +60', '#ffa94d'); J.sfx('combo'); cometa = null; cometaT = J.rnd(6, 11); }
            else if (cometa.x > J.W + 60) { cometa = null; cometaT = J.rnd(6, 11); }
          }
        },
        pinta(g) {
          J.fondo('#030722', '#1b1f5c');
          const t = J.t;
          fondo.forEach((s) => { g.globalAlpha = 0.4 + 0.4 * Math.sin(t * 2 + s.f); g.fillStyle = '#fff'; g.fillRect(s.x * J.W, s.y * J.H, s.s, s.s); }); g.globalAlpha = 1;
          g.strokeStyle = '#ffe066'; g.lineWidth = 3; g.beginPath();
          for (let i = 1; i < Math.min(sig, est.length); i++) { g.moveTo(est[i - 1].x, est[i - 1].y); g.lineTo(est[i].x, est[i].y); } g.stroke();
          if (sig > 0 && sig < est.length && J.E.pinza) { g.setLineDash([6, 8]); g.beginPath(); g.moveTo(est[sig - 1].x, est[sig - 1].y); g.lineTo(J.E.x * J.W, J.E.y * J.H); g.stroke(); g.setLineDash([]); }
          est.forEach((s, i) => {
            const hecha = i < sig, prox = i === sig, r = prox ? 16 + Math.sin(t * 8) * 4 : 11;
            g.shadowColor = hecha ? '#ffe066' : '#a5d8ff'; g.shadowBlur = prox ? 24 : 10; g.fillStyle = hecha ? '#ffe066' : '#fff';
            g.beginPath(); g.arc(s.x, s.y, r, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
            if (!hecha) { g.fillStyle = '#a5d8ff'; g.font = '800 20px system-ui'; g.textAlign = 'center'; g.fillText(String(i + 1), s.x, s.y - 24); }
          });
          if (cometa) { g.strokeStyle = '#ffa94d88'; g.lineWidth = 6; g.beginPath(); g.moveTo(cometa.x, cometa.y); g.lineTo(cometa.x - 80, cometa.y - 25); g.stroke(); J.emoji('☄️', cometa.x, cometa.y, 40); }
          const fr = clamp(tiempo / ((5 + est.length * 2.1) / Math.sqrt(J.dif)), 0, 1);
          g.fillStyle = '#ffffff22'; g.fillRect(J.W * 0.25, J.H - 26, J.W * 0.5, 12); g.fillStyle = fr < 0.25 ? '#ff6b6b' : '#69db7c'; g.fillRect(J.W * 0.25, J.H - 26, J.W * 0.5 * fr, 12);
          g.fillStyle = '#d0ebff'; g.font = '700 20px system-ui'; g.textAlign = 'center'; g.fillText(nombre, J.W / 2, J.H - 36);
        },
      };
    },
  });

  /* 💤 El sueño de Lumi: Lumi vuela dormida por su sueño; súbela y bájala para coger ovejas y esquivar pesadillas. */
  LJ.def('sueno', {
    control: ['mano'], vidas: 3, monedaCada: 70, nivelCada: 300, cursor: false, musica: { bpm: 92, raiz: 220, escala: [0, 2, 4, 7, 9] },
    reglas: [['🐑', 'Coge las ovejitas y las estrellas del sueño.'], ['👻', 'Esquiva las pesadillas y las nubes oscuras.'], ['🌙', 'Cuanto más lejos llegues, más rápido sueña Lumi.']],
    camara: 'Sube y baja la mano delante de la cámara: Lumi sube y baja contigo.', toque: 'Sube y baja el dedo o el ratón (o las flechas ↑ ↓).',
    crear(J) {
      let y = J.H / 2, cosas = [], sp = 0, col = 3, burbujas = [], recorrido = 0;
      for (let i = 0; i < 18; i++) burbujas.push({ x: Math.random() * J.W, y: Math.random() * J.H, r: J.rnd(6, 26), v: J.rnd(10, 40) });
      return {
        paso(dt, E) {
          const v = (220 + J.nivel * 32) * (J.W / 1200 + 0.4);
          y += (clamp(E.py * J.H, 50, J.H - 50) - y) * Math.min(1, dt * 10);
          recorrido += v * dt; J.puntos += v * dt / 60;
          sp -= dt; col -= dt;
          if (sp <= 0) { sp = Math.max(0.35, 0.95 / J.dif); const r = Math.random(); cosas.push({ t: r < 0.32 ? 'fantasma' : r < 0.72 ? 'oveja' : r < 0.95 ? 'estrella' : 'luna', x: J.W + 40, y: J.rnd(60, J.H - 60), f: J.rnd(0, 6), a: J.nivel >= 3 ? J.rnd(30, 90) : 0 }); }
          if (J.nivel >= 2 && col <= 0) { col = Math.max(1.6, 3.4 / J.dif); const hueco = clamp(J.H * (0.42 - J.nivel * 0.02), 170, J.H * 0.42); cosas.push({ t: 'columna', x: J.W + 60, c: J.rnd(hueco / 2 + 30, J.H - hueco / 2 - 30), h: hueco }); }
          const lx = J.W * 0.25;
          for (let i = cosas.length - 1; i >= 0; i--) {
            const c = cosas[i]; c.x -= v * dt; c.f += dt * 3;
            if (c.t === 'columna') {
              if (!c.ok && Math.abs(c.x - lx) < 40) { if (Math.abs(y - c.c) > c.h / 2 - 26) { J.pierde('¡Una nube de pesadilla!'); c.ok = true; } }
              if (!c.ok && c.x < lx - 40) { c.ok = true; J.acierto(10, lx, y - 50, '¡Uf!'); }
            } else {
              const cy = c.y + Math.sin(c.f) * c.a;
              if (dist(c.x, cy, lx, y) < 44) {
                cosas.splice(i, 1);
                if (c.t === 'fantasma') J.pierde('¡Una pesadilla!');
                else if (c.t === 'luna') { J.puntosMas(80, c.x, cy, '🌙 +80', '#ffe066'); J.sfx('combo'); J.confeti(c.x, cy, 20); }
                else { J.acierto(c.t === 'oveja' ? 12 : 8, c.x, cy); J.particulas(c.x, cy, { n: 8, emoji: c.t === 'oveja' ? '💤' : '✨', vel: 120, grav: -40, vida: 0.8, tam: 6 }); }
                continue;
              }
            }
            if (c.x < -80) { cosas.splice(i, 1); if (c.t === 'oveja') J.fallo(); }
          }
          burbujas.forEach((b) => { b.x -= b.v * dt * 3; if (b.x < -30) { b.x = J.W + 30; b.y = Math.random() * J.H; } });
        },
        pinta(g) {
          J.fondo('#2b1055', '#7597de');
          burbujas.forEach((b) => { g.strokeStyle = '#ffffff33'; g.lineWidth = 2; g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.stroke(); });
          J.emoji('🌙', J.W - 80, 80, 70, 0, 0.8);
          cosas.forEach((c) => {
            if (c.t === 'columna') {
              g.fillStyle = '#2f1b45'; g.fillRect(c.x - 40, 0, 80, c.c - c.h / 2); g.fillRect(c.x - 40, c.c + c.h / 2, 80, J.H);
              g.fillStyle = '#5f3dc4'; g.fillRect(c.x - 44, c.c - c.h / 2 - 14, 88, 14); g.fillRect(c.x - 44, c.c + c.h / 2, 88, 14);
            } else J.emoji({ fantasma: '👻', oveja: '🐑', estrella: '⭐', luna: '🌙' }[c.t], c.x, c.y + Math.sin(c.f) * c.a, c.t === 'fantasma' ? 52 : 44, c.t === 'fantasma' ? Math.sin(c.f) * 0.2 : 0);
          });
          const lx = J.W * 0.25;
          J.lumi(lx, y, 30, { dormido: true, gorro: true, rot: 0.08 * Math.sin(J.t * 3) });
          g.fillStyle = '#ffffffaa'; g.font = '800 22px system-ui'; g.textAlign = 'center'; g.fillText('z', lx + 34, y - 40 - (J.t * 30 % 30)); g.fillText('Z', lx + 48, y - 60 - (J.t * 20 % 30));
        },
      };
    },
  });
})();
