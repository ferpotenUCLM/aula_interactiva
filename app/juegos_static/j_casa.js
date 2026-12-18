/* Spec 036 · juegos de la casa: colinas de pintura, pinta en el aire, ritmo, cocina, riego, barrido y el de temporada. */
(function () {
  'use strict';
  const LJ = window.LumiJuegos; if (!LJ) return;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const dist = (a, b, c, d) => Math.hypot(a - c, b - d);
  const angN = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

  /* 🏎️ Colinas de pintura: conduce por colinas pintadas; acelera con un brazo, frena con el otro, gira en el aire inclinándote. */
  LJ.def('colinas', {
    control: ['pose'], vidas: 3, monedaCada: 90, nivelCada: 450, cursor: false, musica: { bpm: 128, raiz: 196 },
    reglas: [['🙋', 'Levanta el brazo derecho para acelerar y el izquierdo para frenar.'], ['🤸', 'En el aire, inclínate para girar el coche. ¡Cae con las ruedas!'], ['🎨', 'Coge botes de pintura: son la gasolina. Las monedas dan puntos.']],
    camara: 'De pie, que se vean tus brazos y hombros. Brazo derecho arriba: acelerar. Izquierdo arriba: frenar. Inclinarte: girar en el aire.', toque: 'Mantén pulsada la mitad derecha de la pantalla para acelerar y la izquierda para frenar (o las flechas → ←).',
    crear(J) {
      const fases = [J.rnd(0, 6), J.rnd(0, 6), J.rnd(0, 6)];
      const amp = (x) => clamp(40 + x * 0.006, 40, 230);
      const Y = (x) => J.H * 0.66 - (Math.sin(x * 0.0021 + fases[0]) * amp(x) + Math.sin(x * 0.0057 + fases[1]) * amp(x) * 0.35 + Math.sin(x * 0.013 + fases[2]) * Math.min(28, x * 0.002));
      const pend = (x) => Math.atan2(Y(x + 4) - Y(x - 4), 8);
      const c = { x: 120, y: 0, v: 0, vx: 0, vy: 0, ang: 0, va: 0, suelo: true, giro: 0 }; c.y = Y(c.x);
      let gas = 100, cosas = [], sig = 300, check = 120, mejor = 120, vyAnt = 0, ruedaA = 0;
      const pone = (hasta) => {
        while (sig < hasta) {
          const r = Math.random();
          if (r < 0.14) cosas.push({ t: 'pintura', x: sig });
          else if (r < 0.75) for (let k = 0; k < 4; k++) cosas.push({ t: 'moneda', x: sig + k * 34 });
          else if (r < 0.82) cosas.push({ t: 'estrella', x: sig, alto: 90 });
          if (Math.floor(sig / 1500) !== Math.floor((sig + 260) / 1500)) cosas.push({ t: 'meta', x: Math.ceil(sig / 1500) * 1500 });
          sig += J.rnd(220, 320);
        }
      };
      const choque = (porque) => {
        J.pierde(porque); J.particulas(J.W * 0.3, c.y, { n: 24, color: ['#ff6b6b', '#ffd43b', '#4dabf7'], vel: 360, vida: 0.8 });
        c.x = check; c.y = Y(c.x); c.v = 0; c.vx = 0; c.vy = 0; c.ang = pend(c.x); c.va = 0; c.suelo = true; gas = Math.max(gas, 70);
      };
      return {
        alContinuar() { gas = 100; },
        paso(dt, E) {
          pone(c.x + J.W * 2);
          const g = 1500, acel = E.arriba.der && !E.arriba.izq, freno = E.arriba.izq && !E.arriba.der;
          gas -= dt * (acel ? 7.5 : 2.2) * (0.8 + J.nivel * 0.08);
          if (gas <= 0) { gas = 0; if (c.suelo && Math.abs(c.v) < 30) { choque('¡Sin pintura!'); gas = 80; } }
          const vmax = 620 + J.nivel * 50;
          if (c.suelo) {
            const s = pend(c.x);
            c.v += ((acel && gas > 0 ? 780 : 0) - (freno ? 900 : 0) - g * Math.sin(s) * 0.55) * dt;
            c.v *= 1 - 0.35 * dt; c.v = clamp(c.v, -260, vmax);
            const x0 = c.x, y0 = c.y; c.x += c.v * Math.cos(s) * dt; const yN = Y(c.x), vyN = (yN - y0) / dt;
            // en una cima el suelo «se escapa» hacia abajo más rápido de lo que cae el coche: ¡a volar!
            if (vyN > vyAnt + g * dt * 1.15 && c.v > 220) { c.suelo = false; c.vx = (c.x - x0) / dt; c.vy = vyAnt; c.va = 0; c.giro = 0; c.y = y0; }
            else { c.y = yN; vyAnt = vyN; c.ang += angN(s - c.ang) * Math.min(1, dt * 14); }
          } else {
            c.vy += g * dt; c.x += c.vx * dt; c.y += c.vy * dt;
            c.va += ((freno ? 1 : 0) - (acel ? 1 : 0)) * 6 * dt + E.inclina * 7 * dt; c.va *= 1 - 1.2 * dt; c.va = clamp(c.va, -6, 6);
            c.ang += c.va * dt; c.giro += c.va * dt;
            if (c.y >= Y(c.x)) {
              const s = pend(c.x), dif = Math.abs(angN(c.ang - s));
              if (dif > 1.55) choque('¡Has volcado!');
              else {
                c.suelo = true; c.y = Y(c.x); c.v = Math.max(0, c.vx * Math.cos(s) + c.vy * Math.sin(s)); c.ang = s; vyAnt = 0;
                const vueltas = Math.floor(Math.abs(c.giro) / (Math.PI * 2) + 0.15);
                if (vueltas >= 1) { J.acierto(60 * vueltas, J.W * 0.3, c.y - 80, `🤸 ¡Voltereta${vueltas > 1 ? ' ×' + vueltas : ''}! `); J.sfx('combo'); J.confeti(J.W * 0.3, c.y - 40, 26); }
                else if (dif < 0.25) J.puntosMas(10, J.W * 0.3, c.y - 60, '¡Aterrizaje perfecto!', '#8ce99a');
                J.sacude(5);
              }
            }
          }
          if (c.x > mejor) { J.puntos += (c.x - mejor) / 25; mejor = c.x; }
          ruedaA += c.v * dt / 14;
          for (let i = cosas.length - 1; i >= 0; i--) {
            const o = cosas[i], oy = Y(o.x) - 34 - (o.alto || 0);
            if (Math.abs(o.x - c.x) < 34 && Math.abs(oy - c.y + 20) < 60) {
              cosas.splice(i, 1);
              if (o.t === 'pintura') { gas = Math.min(100, gas + 45); J.puntosMas(15, J.W * 0.3, oy, '🎨 ¡Pintura!', '#69db7c'); J.sfx('bien'); }
              else if (o.t === 'moneda') { J.acierto(5, null, null); J.sfx('moneda'); }
              else if (o.t === 'estrella') J.acierto(40, J.W * 0.3, oy);
              else if (o.t === 'meta') { check = o.x; gas = Math.max(gas, 70); J.banner('🚩 ¡Control!', `${Math.round(o.x / 100)} m`); J.sfx('nivel'); }
            } else if (o.x < c.x - J.W) cosas.splice(i, 1);
          }
          this.gas = gas;
        },
        pinta(g) {
          const cam = c.x - J.W * 0.3;
          J.fondo('#ffd8a8', '#a5d8ff');
          g.fillStyle = '#ffd43b'; g.beginPath(); g.arc(J.W * 0.8, J.H * 0.18, 46, 0, Math.PI * 2); g.fill();
          // montañas lejanas (paralaje)
          g.fillStyle = '#b197fc55'; g.beginPath(); g.moveTo(0, J.H);
          for (let x = 0; x <= J.W + 20; x += 20) g.lineTo(x, J.H * 0.5 - Math.sin((x + cam * 0.2) * 0.004) * 70 - Math.sin((x + cam * 0.2) * 0.011) * 25); g.lineTo(J.W, J.H); g.fill();
          // el suelo pintado: bandas de colores que siguen la colina
          const bandas = ['#69db7c', '#ffd43b', '#ff8787', '#74c0fc', '#b197fc', '#8c6a4f'];
          bandas.forEach((col, k) => {
            g.fillStyle = col; g.beginPath(); g.moveTo(0, J.H + 10);
            for (let x = 0; x <= J.W + 10; x += 10) g.lineTo(x, Y(x + cam) + k * 16); g.lineTo(J.W + 10, J.H + 10); g.fill();
          });
          cosas.forEach((o) => {
            const sx = o.x - cam, sy = Y(o.x) - 34 - (o.alto || 0); if (sx < -40 || sx > J.W + 40) return;
            if (o.t === 'meta') { g.strokeStyle = '#495057'; g.lineWidth = 4; g.beginPath(); g.moveTo(sx, sy + 34); g.lineTo(sx, sy - 70); g.stroke(); J.emoji('🚩', sx + 14, sy - 70, 40); }
            else J.emoji({ pintura: '🎨', moneda: '🪙', estrella: '⭐' }[o.t], sx, sy + Math.sin(J.t * 4 + o.x) * 4, o.t === 'moneda' ? 28 : 40);
          });
          // el coche con Lumi
          g.save(); g.translate(J.W * 0.3, c.y); g.rotate(c.ang);
          J.lumi(0, -46, 16, {});
          g.fillStyle = '#e8590c'; g.beginPath(); g.roundRect ? g.roundRect(-46, -36, 92, 26, 10) : g.rect(-46, -36, 92, 26); g.fill();
          g.fillStyle = '#ffd43b'; g.fillRect(-10, -44, 30, 10);
          [-28, 28].forEach((wx) => { g.save(); g.translate(wx, -8); g.rotate(ruedaA); g.fillStyle = '#212529'; g.beginPath(); g.arc(0, 0, 13, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#adb5bd'; g.lineWidth = 3; g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.stroke(); g.restore(); });
          g.restore();
          // la pintura que queda (gasolina)
          const gs = this.gas == null ? 100 : this.gas;
          g.fillStyle = '#0006'; g.fillRect(14, J.H - 40, 220, 24); g.fillStyle = gs < 25 ? '#ff6b6b' : '#69db7c'; g.fillRect(16, J.H - 38, 216 * gs / 100, 20);
          g.fillStyle = '#fff'; g.font = '800 16px system-ui'; g.textAlign = 'left'; g.fillText(`🎨 pintura · ${Math.round(c.x / 100)} m`, 20, J.H - 46);
        },
      };
    },
  });

  /* 🖌️ Pinta en el aire: repasa el dibujo con el dedo (pellizcando) antes de que se acabe el tiempo. */
  const FORMAS = {
    circulo: (t) => [Math.cos(t * Math.PI * 2), Math.sin(t * Math.PI * 2)],
    corazon: (t) => { const a = t * Math.PI * 2; return [16 * Math.pow(Math.sin(a), 3) / 17, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17]; },
    estrella: (t) => { const k = Math.floor(t * 10), f = t * 10 - k, r = (i) => (i % 2 ? 0.42 : 1), a = (i) => -Math.PI / 2 + i * Math.PI / 5; const x1 = Math.cos(a(k)) * r(k), y1 = Math.sin(a(k)) * r(k), x2 = Math.cos(a(k + 1)) * r(k + 1), y2 = Math.sin(a(k + 1)) * r(k + 1); return [x1 + (x2 - x1) * f, y1 + (y2 - y1) * f]; },
    ola: (t) => [t * 2 - 1, Math.sin(t * Math.PI * 4) * 0.45],
    zigzag: (t) => { const k = t * 6, f = k - Math.floor(k); return [t * 2 - 1, (Math.floor(k) % 2 ? 1 - f : f) * 1.1 - 0.55]; },
    espiral: (t) => { const a = t * Math.PI * 5; return [Math.cos(a) * (0.15 + t * 0.85), Math.sin(a) * (0.15 + t * 0.85)]; },
    infinito: (t) => { const a = t * Math.PI * 2; return [Math.sin(a), Math.sin(a * 2) * 0.5]; },
    casa: (t) => { const P = [[-0.8, 1], [-0.8, 0], [0, -0.8], [0.8, 0], [0.8, 1], [-0.8, 1]]; const k = Math.min(4, Math.floor(t * 5)), f = t * 5 - k; return [P[k][0] + (P[k + 1][0] - P[k][0]) * f, P[k][1] + (P[k + 1][1] - P[k][1]) * f]; },
  };
  const ORDEN_FORMAS = ['circulo', 'ola', 'corazon', 'zigzag', 'casa', 'estrella', 'infinito', 'espiral'];
  LJ.def('pinta', {
    control: ['mano'], vidas: 3, monedaCada: 70, nivelCada: 350, musica: { bpm: 96, raiz: 262, escala: [0, 4, 7, 9, 11] },
    reglas: [['🤏', 'Pellizca (pulgar con índice) para pintar; suelta para dejar de pintar.'], ['〰️', 'Repasa el dibujo punteado hasta cubrir todos los puntos.'], ['⏳', 'Termina antes de que se acabe el tiempo para ganar el bonus.']],
    camara: 'Mano delante de la cámara: pinta la punta de tu dedo índice mientras pellizcas.', toque: 'Arrastra el dedo o el ratón con el botón pulsado. Con teclado: flechas y espacio.',
    crear(J) {
      let pts = [], hechos = 0, tiempo = 0, tMax = 0, forma = '', estela = [], n = 0, lejos = 0;
      const nueva = () => {
        forma = ORDEN_FORMAS[n % ORDEN_FORMAS.length]; n++;
        const N = 26 + Math.min(14, n * 2), cx = J.W / 2, cy = J.H * 0.52, R = Math.min(J.W, J.H) * 0.3;
        pts = []; for (let i = 0; i < N; i++) { const [x, y] = FORMAS[forma](i / (N - (forma === 'circulo' || forma === 'corazon' || forma === 'infinito' || forma === 'estrella' ? 0 : 1))); pts.push({ x: cx + x * R, y: cy + y * R, ok: false }); }
        hechos = 0; tMax = tiempo = (9 + N * 0.18) / Math.sqrt(J.dif); estela = [];
      };
      nueva();
      return {
        paso(dt, E) {
          tiempo -= dt;
          const x = E.x * J.W, y = E.y * J.H;
          if (E.pinza) {
            estela.push({ x, y, h: (J.t * 120) % 360 }); if (estela.length > 400) estela.shift();
            let cerca = false;
            pts.forEach((p) => { const d = dist(p.x, p.y, x, y); if (d < 70) cerca = true; if (!p.ok && d < 38) { p.ok = true; hechos++; J.acierto(3, null, null); J.particulas(p.x, p.y, { n: 5, color: `hsl(${(J.t * 120) % 360},90%,65%)`, vel: 120, grav: 0, vida: 0.4, tam: 5 }); } });
            lejos = cerca ? 0 : lejos + dt; if (lejos > 0.4) { J.fallo(); lejos = -1; }
          } else if (estela.length && estela[estela.length - 1] !== null) estela.push(null);
          if (hechos >= pts.length) { const b = 60 + Math.round(tiempo * 8); J.puntosMas(b, J.W / 2, J.H * 0.2, `🎨 ¡Precioso! +${b}`, '#ffe066'); J.banner('¡Obra maestra!', '🖼️'); J.sfx('nivel'); J.confeti(J.W / 2, J.H * 0.4, 50); nueva(); }
          else if (tiempo <= 0) { J.pierde('Se acabó el tiempo'); nueva(); }
        },
        pinta(g) {
          J.fondo('#fff9db', '#ffe8cc');
          g.fillStyle = '#e9ecef'; g.fillRect(J.W * 0.1, J.H * 0.12, J.W * 0.8, J.H * 0.8);
          pts.forEach((p, i) => { g.fillStyle = p.ok ? '#40c057' : (Math.floor(J.t * 4 + i * 0.2) % 2 ? '#adb5bd' : '#868e96'); g.beginPath(); g.arc(p.x, p.y, p.ok ? 9 : 6, 0, Math.PI * 2); g.fill(); });
          g.lineWidth = 12; g.lineCap = 'round'; g.lineJoin = 'round';
          for (let i = 1; i < estela.length; i++) { const a = estela[i - 1], b = estela[i]; if (!a || !b) continue; g.strokeStyle = `hsl(${b.h},85%,55%)`; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
          const fr = clamp(tiempo / tMax, 0, 1);
          g.fillStyle = '#ced4da'; g.fillRect(J.W * 0.25, J.H - 22, J.W * 0.5, 10); g.fillStyle = fr < 0.25 ? '#fa5252' : '#4dabf7'; g.fillRect(J.W * 0.25, J.H - 22, J.W * 0.5 * fr, 10);
          g.fillStyle = '#495057'; g.font = '800 20px system-ui'; g.textAlign = 'center'; g.fillText(`${hechos}/${pts.length}`, J.W / 2, J.H * 0.1);
          J.emoji('🖌️', J.E.x * J.W + 18, J.E.y * J.H - 18, 34);
        },
      };
    },
  });

  /* 📻 Ritmo de la radio: lleva tus manos a los círculos justo cuando llega la nota. */
  const DIANAS = [[0.2, 0.3, '🥁', 0], [0.8, 0.3, '🎺', 7], [0.2, 0.74, '🎸', 4], [0.8, 0.74, '🎹', 12]];
  LJ.def('ritmo', {
    control: ['pose'], vidas: 3, monedaCada: 90, nivelCada: 500, cursor: false, musica: { bpm: 0, cancion: true },
    reglas: [['🎵', 'Las notas salen de la radio y viajan hacia los cuatro instrumentos.'], ['🙌', 'Cuando el anillo se cierre, pon una mano en ese instrumento.'], ['💥', '¡Perfecto! da más puntos. Si fallas muchas, pierdes una vida.']],
    camara: 'De pie delante de la cámara: tus muñecas son las baquetas. ¡Baila hacia los cuatro círculos!', toque: 'Toca los círculos a tiempo, o usa las teclas D, K (arriba) y F, J (abajo), o 1 2 3 4.',
    crear(J) {
      let notas = [], beat = 0, proxBeat = 0.6, energia = 100, pulso = 0, efectos = [];
      // spec 038b: con canción, manda su pulso (y su reloj); sin ella, el compás de siempre
      const can = () => !!(J.cancion && J.cancion());
      const bpm = () => (can() ? Math.round(60 / J.beat()) : Math.min(150, 92 + J.nivel * 6));
      const reloj = () => (can() ? J.tiempoMusica() : J.t);
      const ap = () => Math.max(0.85, 1.7 - J.nivel * 0.07);
      const C = (i) => ({ x: DIANAS[i][0] * J.W, y: DIANAS[i][1] * J.H });
      const R = () => Math.min(J.W, J.H) * 0.11;
      const golpea = (i, fuente) => {
        const cam = fuente === 'camara', ahora = reloj() - J.retardo(), ven = cam ? 0.28 : 0.2;
        const n = notas.filter((q) => q.d === i && !q.ok && Math.abs(q.t - ahora) < ven).sort((a, b) => Math.abs(a.t - ahora) - Math.abs(b.t - ahora))[0];
        if (!n) { if (fuente === 'toque') J.fallo(); return; }
        n.ok = true; const e = Math.abs(n.t - ahora), p = e < (cam ? 0.1 : 0.07);
        const c = C(i); J.acierto(p ? 30 : 15, c.x, c.y - R() - 10, p ? '¡PERFECTO!' : '¡Bien!');
        J.tono(220 * Math.pow(2, (DIANAS[i][3] + [0, 2, 4, 7, 9][beat % 5]) / 12), 0.18, 'triangle', 0.22);
        J.particulas(c.x, c.y, { n: p ? 18 : 10, color: p ? ['#ffd43b', '#fff'] : ['#74c0fc', '#fff'], vel: 260, grav: 0, vida: 0.5, tam: 6 });
        energia = Math.min(100, energia + (p ? 4 : 2)); efectos.push({ i, v: 0.3 });
      };
      return {
        tecla(k) { const m = { d: 0, 1: 0, k: 1, 2: 1, f: 2, 3: 2, j: 3, 4: 3 }[k.toLowerCase()]; if (m != null) golpea(m, 'toque'); },
        paso(dt, E) {
          const ahora = reloj(), b = 60 / bpm();
          if (can() && !this._al) { this._al = true; proxBeat = Math.ceil((ahora + ap()) / b) * b; }   // a tiempo con la canción
          while (ahora + ap() >= proxBeat) {            // se programan las notas con antelación (llegan en el compás)
            beat++;
            const r = Math.random() * (J.nivel === 1 && proxBeat < 10 ? 1.6 : 1), libre = [0, 1, 2, 3].filter((i) => !notas.some((q) => q.d === i && Math.abs(q.t - proxBeat) < b * 0.9));
            if (r < 0.75 && libre.length) notas.push({ d: J.elige(libre), t: proxBeat, ok: false });
            if (J.nivel >= 3 && r < 0.18 && libre.length > 1) notas.push({ d: libre[(libre.indexOf(notas[notas.length - 1].d) + 1) % libre.length], t: proxBeat, ok: false });
            if (J.nivel >= 4 && Math.random() < 0.25) notas.push({ d: J.rndi(0, 3), t: proxBeat + b / 2, ok: false });
            proxBeat += b;
          }
          // el compás suena (y se ve: para quien no oye, el fondo late)
          const fase = (ahora % b) / b; if (fase < this._f) { pulso = 1; if (!can()) { J.tono(70, 0.12, 'sine', 0.35); if (beat % 2) J.ruido(0.04, 0.08, 7000); } } this._f = fase; pulso = Math.max(0, pulso - dt * 4);
          // las manos (muñecas con el cuerpo; el dedo o los clics en el toque)
          const manos = E.fuente === 'camara' ? E.munecas.concat(E.manos.map((m) => ({ x: m.px, y: m.py }))) : [];
          DIANAS.forEach((d, i) => { const c = C(i); if (manos.some((m) => dist(m.x * J.W, m.y * J.H, c.x, c.y) < R() * 1.25)) golpea(i, 'camara'); });
          E.golpes.forEach((gp) => { if (!gp.toque) return; DIANAS.forEach((d, i) => { const c = C(i); if (dist(gp.x * J.W, gp.y * J.H, c.x, c.y) < R() * 1.3) golpea(i, 'toque'); }); });
          const tarde = 0.22 + (E.fuente === 'camara' ? 0.08 + J.retardo() : 0), calentando = J.nivel === 1 && ahora < 10;
          notas.forEach((q) => { if (!q.ok && !q.fallo && ahora > q.t + tarde) { q.fallo = true; J.fallo(); energia -= calentando ? 0 : (E.fuente === 'camara' ? 9 : 14); const c = C(q.d); J.texto(c.x, c.y - R() - 10, 'fallo', { color: '#ff8787', tam: 22 }); } });
          notas = notas.filter((q) => ahora < q.t + 0.5 + tarde && !(q.ok && ahora > q.t + 0.05));
          if (energia <= 0) { J.pierde('¡Te has perdido el ritmo!'); energia = 60; }
          efectos.forEach((e) => { e.v -= dt; }); efectos = efectos.filter((e) => e.v > 0);
        },
        pinta(g) {
          const k = pulso * (J.quieto() ? 0.3 : 1);
          J.fondo(`hsl(${260 + k * 20},55%,${16 + k * 8}%)`, '#1a1040');
          const cx = J.W / 2, cy = J.H * 0.52, R0 = R();
          g.fillStyle = '#d6336c'; g.beginPath(); g.roundRect ? g.roundRect(cx - 60, cy - 44, 120, 88, 16) : g.rect(cx - 60, cy - 44, 120, 88); g.fill();
          g.fillStyle = '#ffe3e3'; g.beginPath(); g.arc(cx - 24, cy, 22 + k * 6, 0, Math.PI * 2); g.fill(); g.fillStyle = '#fff'; g.fillRect(cx + 10, cy - 20, 34, 8);
          DIANAS.forEach((d, i) => {
            const c = C(i), brillo = efectos.find((e) => e.i === i);
            g.lineWidth = 6; g.strokeStyle = brillo ? '#ffd43b' : '#ffffff99'; g.fillStyle = '#ffffff14';
            g.beginPath(); g.arc(c.x, c.y, R0, 0, Math.PI * 2); g.fill(); g.stroke(); J.emoji(d[2], c.x, c.y, R0 * 0.9);
          });
          notas.forEach((q) => {
            if (q.ok) return;
            const c = C(q.d), f = clamp(1 - (q.t - reloj()) / ap(), 0, 1.2);
            const x = cx + (c.x - cx) * Math.min(1, f), y = cy + (c.y - cy) * Math.min(1, f);
            g.fillStyle = ['#ff6b6b', '#ffd43b', '#69db7c', '#4dabf7'][q.d]; g.beginPath(); g.arc(x, y, 16, 0, Math.PI * 2); g.fill();
            g.strokeStyle = g.fillStyle; g.lineWidth = 4; g.beginPath(); g.arc(c.x, c.y, R0 + (1 - Math.min(1, f)) * R0 * 1.6, 0, Math.PI * 2); g.stroke();
          });
          if (J.E.fuente === 'camara') J.E.munecas.forEach((m) => { g.fillStyle = '#00e5ff'; g.beginPath(); g.arc(m.x * J.W, m.y * J.H, 16, 0, Math.PI * 2); g.fill(); });
          g.fillStyle = '#0006'; g.fillRect(J.W * 0.3, J.H - 30, J.W * 0.4, 14); g.fillStyle = energia < 30 ? '#ff6b6b' : '#ffd43b'; g.fillRect(J.W * 0.3, J.H - 30, J.W * 0.4 * clamp(energia / 100, 0, 1), 14);
          g.fillStyle = '#fff'; g.font = '700 16px system-ui'; g.textAlign = 'center'; g.fillText(`⚡ ritmo · ${bpm()} pulsaciones por minuto`, J.W / 2, J.H - 36);
        },
      };
    },
  });

  /* 🍲 Cocina rápida: mete en la olla lo que pide la receta; lo que no es comida te quita una vida. */
  const COMIDA = ['🥕', '🍅', '🧅', '🥔', '🧀', '🍄', '🌽', '🥦', '🍆', '🫑', '🧄', '🍗'];
  const BASURA = ['🧦', '👟', '🪨', '🔩'];
  const PLATOS = ['Sopa', 'Guiso', 'Crema', 'Puchero', 'Estofado', 'Potaje'];
  LJ.def('cocina', {
    control: ['mano'], vidas: 3, monedaCada: 80, nivelCada: 380, cursor: false, musica: { bpm: 116, raiz: 233 },
    reglas: [['📋', 'Mira la receta: esos ingredientes van a la olla.'], ['🍲', 'Mueve la olla para recogerlos. Otro alimento estropea el combo.'], ['🧦', '¡Ojo! Calcetines, piedras o fuego en la olla te quitan una vida.']],
    camara: 'Mueve la mano a izquierda y derecha delante de la cámara: la olla te sigue.', toque: 'Mueve el dedo o el ratón (o las flechas ← →).',
    crear(J) {
      let receta = [], falta = [], it = [], sp = 0, ox = J.W / 2, nombre = '';
      const nueva = () => {
        const n = Math.min(6, 3 + Math.floor(J.nivel / 2)), m = COMIDA.slice().sort(() => Math.random() - 0.5);
        receta = m.slice(0, n); falta = receta.slice(); nombre = `${J.elige(PLATOS)} de ${receta.length} cosas`;
      };
      nueva();
      return {
        paso(dt, E) {
          ox += (clamp(E.px * J.W, 60, J.W - 60) - ox) * Math.min(1, dt * 16);
          sp -= dt;
          if (sp <= 0) {
            sp = Math.max(0.3, 0.9 / J.dif);
            const r = Math.random();
            const e = r < 0.5 && falta.length ? J.elige(falta) : r < 0.75 ? J.elige(COMIDA) : r < 0.92 ? J.elige(BASURA) : '🔥';
            it.push({ e, x: J.rnd(40, J.W - 40), y: -30, vy: (200 + J.nivel * 30) * J.rnd(0.85, 1.2) * (J.H / 800), r: J.rnd(-1, 1) });
          }
          const oy = J.H - 70;
          for (let i = it.length - 1; i >= 0; i--) {
            const o = it[i]; o.y += o.vy * dt; o.r += dt * 2;
            if (o.y > oy - 30 && o.y < oy + 10 && Math.abs(o.x - ox) < 70) {
              it.splice(i, 1);
              if (BASURA.includes(o.e) || o.e === '🔥') { J.pierde(o.e === '🔥' ? '¡Fuego en la olla!' : '¡Eso no se come!'); continue; }
              const k = falta.indexOf(o.e);
              if (k >= 0) { falta.splice(k, 1); J.acierto(15, ox, oy - 60); J.particulas(ox, oy - 30, { n: 8, emoji: '✨', vel: 140, grav: -50, vida: 0.6, tam: 5 }); }
              else { J.fallo(); J.texto(ox, oy - 60, 'eso no…', { color: '#ffa8a8', tam: 22 }); }
              if (!falta.length) { J.puntosMas(100, J.W / 2, J.H * 0.35, `🍲 ¡${nombre}! +100`, '#ffe066'); J.banner('¡Plato listo!', '😋 Lumi se lo come'); J.sfx('nivel'); J.confeti(ox, oy - 40, 40); nueva(); }
              continue;
            }
            if (o.y > J.H + 40) it.splice(i, 1);
          }
          this.ox = ox;
        },
        pinta(g) {
          J.fondo('#fff4e6', '#ffd8a8');
          g.fillStyle = '#e9ecef'; for (let x = 0; x < J.W; x += 60) for (let y = 0; y < J.H * 0.6; y += 60) if ((x + y) / 60 % 2) g.fillRect(x, y, 60, 60);
          it.forEach((o) => J.emoji(o.e, o.x, o.y, 46, o.r * 0.3));
          const oy = J.H - 70;
          g.fillStyle = '#868e96'; g.beginPath(); g.ellipse(ox, oy, 74, 20, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#495057'; g.fillRect(ox - 70, oy, 140, 48); g.fillStyle = '#e8590c'; g.beginPath(); g.ellipse(ox, oy, 62, 14, 0, 0, Math.PI * 2); g.fill();
          for (let k = 0; k < 3; k++) { g.fillStyle = '#ffffff55'; g.beginPath(); g.arc(ox - 30 + k * 30, oy - 20 - ((J.t * 40 + k * 20) % 40), 8, 0, Math.PI * 2); g.fill(); }
          // la receta
          g.fillStyle = '#ffffffdd'; g.fillRect(12, 70, 66, 26 + receta.length * 50); g.fillStyle = '#495057'; g.font = '800 14px system-ui'; g.textAlign = 'center'; g.fillText('RECETA', 45, 90);
          receta.forEach((e, i) => { J.emoji(e, 45, 122 + i * 50, 38, 0, falta.includes(e) ? 1 : 0.3); if (!falta.includes(e)) J.emoji('✅', 64, 132 + i * 50, 18); });
        },
      };
    },
  });

  /* 🌱 Riego: con la nube sobre la planta y la mano abierta, llueve. Ni secas ni encharcadas. */
  LJ.def('riego', {
    control: ['mano'], vidas: 3, monedaCada: 70, nivelCada: 330, cursor: false, musica: { bpm: 100, raiz: 262, escala: [0, 2, 4, 7, 9] },
    reglas: [['☁️', 'Lleva la nube encima de una planta y abre la mano: ¡llueve!'], ['💧', 'Ni seca (barra vacía) ni encharcada (barra azul oscura): pierdes una vida.'], ['🐛', 'Si sale un bicho, cierra el puño encima de la planta para quitarlo.']],
    camara: 'Mueve la mano para llevar la nube. Mano abierta: llueve. Puño: quitar bichos.', toque: 'Mueve el dedo o el ratón; mantén pulsado para que llueva y toca los bichos para quitarlos.',
    crear(J) {
      let pl = [], calor = 0, calorT = 12, gotas = [];
      const monta = () => { const n = Math.min(6, 3 + Math.floor((J.nivel - 1) / 2)); while (pl.length < n) pl.push({ agua: 65, feliz: 0, flores: 0, bicho: 0, encharca: 0, ve: J.rnd(0.8, 1.25) }); };
      monta();
      return {
        alNivel() { monta(); },
        paso(dt, E) {
          const n = pl.length, cx = E.px * J.W, llueve = E.fuente === 'camara' ? E.abierta : E.toque || E.teclas.has(' ');
          calorT -= dt; if (calorT <= 0 && !calor) { calor = 5; J.banner('☀️ ¡Ola de calor!', 'Las plantas tienen más sed'); calorT = J.rnd(12, 20); }
          calor = Math.max(0, calor - dt);
          pl.forEach((p, i) => {
            const px = (i + 0.5) * J.W / n;
            p.agua -= (3.5 + J.nivel * 1.1) * p.ve * (calor ? 2 : 1) * dt;
            const encima = Math.abs(px - cx) < Math.max(50, J.W / n * 0.38);
            if (llueve && encima) p.agua += 42 * dt;
            if (p.agua > 100) { p.encharca += dt; if (p.encharca > 1.3) { J.pierde('¡Planta encharcada!'); p.agua = 70; p.encharca = 0; } } else p.encharca = Math.max(0, p.encharca - dt);
            if (p.agua <= 0) { J.pierde('¡Una planta se ha secado!'); p.agua = 55; }
            if (p.agua > 35 && p.agua <= 100) { p.feliz += dt; J.puntos += dt * 3; if (p.feliz > 7) { p.feliz = 0; p.flores = Math.min(5, p.flores + 1); J.acierto(25, px, J.H - 220, '🌸 ¡Una flor!'); } } else p.feliz = 0;
            if (J.nivel >= 3 && !p.bicho && Math.random() < dt * 0.04 * J.dif) p.bicho = 5;
            if (p.bicho) {
              p.bicho -= dt;
              const quita = (E.fuente === 'camara' ? E.puno : E.golpes.some((g) => g.toque && Math.abs(g.x * J.W - px) < 60)) && encima;
              if (quita) { p.bicho = 0; J.acierto(15, px, J.H - 200, '🐛 ¡Fuera!'); J.sfx('golpe'); }
              else if (p.bicho <= 0) { p.bicho = 0; p.agua -= 30; J.fallo(); J.texto(px, J.H - 200, '¡ñam!', { color: '#ffa8a8' }); }
            }
          });
          if (llueve && Math.random() < 0.8) gotas.push({ x: cx + J.rnd(-50, 50), y: 130, v: 600 });
          gotas.forEach((g2) => { g2.y += g2.v * dt; }); gotas = gotas.filter((g2) => g2.y < J.H - 120);
          this.cx = cx; this.llueve = llueve;
        },
        pinta(g) {
          J.fondo(calor ? '#ffa94d' : '#a5d8ff', '#d3f9d8');
          if (calor) J.emoji('☀️', J.W - 80, 80, 90);
          const n = pl.length, suelo = J.H - 100;
          g.fillStyle = '#8c6a4f'; g.fillRect(0, suelo, J.W, 100);
          gotas.forEach((d) => { g.strokeStyle = '#4dabf7'; g.lineWidth = 3; g.beginPath(); g.moveTo(d.x, d.y - 12); g.lineTo(d.x, d.y); g.stroke(); });
          pl.forEach((p, i) => {
            const x = (i + 0.5) * J.W / n, alto = 60 + clamp(p.agua, 0, 100) * 0.9, seca = p.agua < 25;
            g.strokeStyle = seca ? '#a68a64' : '#2f9e44'; g.lineWidth = 8; g.beginPath(); g.moveTo(x, suelo); g.quadraticCurveTo(x + (seca ? 30 : 6), suelo - alto / 2, x + (seca ? 26 : 0), suelo - alto); g.stroke();
            J.emoji(seca ? '🥀' : '🌿', x + (seca ? 26 : 0), suelo - alto, 50);
            for (let f = 0; f < p.flores; f++) J.emoji('🌸', x - 30 + f * 15, suelo - alto * 0.6 - (f % 2) * 14, 24);
            if (p.bicho) J.emoji('🐛', x + 20, suelo - alto * 0.5, 34, Math.sin(J.t * 10) * 0.2);
            g.fillStyle = '#fff'; g.fillRect(x - 40, suelo + 30, 80, 14);
            g.fillStyle = p.agua > 100 ? '#1864ab' : p.agua < 25 ? '#fa5252' : '#4dabf7'; g.fillRect(x - 40, suelo + 30, 80 * clamp(p.agua, 0, 115) / 115, 14);
            g.fillStyle = '#212529'; g.fillRect(x - 40 + 80 * 100 / 115, suelo + 26, 2, 22);
          });
          const cx = this.cx == null ? J.W / 2 : this.cx;
          J.emoji(this.llueve ? '🌧️' : '☁️', cx, 90, 110);
        },
      };
    },
  });

  /* 🧹 Barrido: barre la suciedad moviendo la mano rápido; recoge (pellizco) lo que se ha perdido. */
  const PERDIDOS = ['🔑', '🧦', '💍', '🪙', '🧸', '🎈'];
  LJ.def('escoba', {
    control: ['mano'], vidas: 3, monedaCada: 70, nivelCada: 320, musica: { bpm: 120, raiz: 220 },
    reglas: [['🧹', 'Mueve la mano rápido por encima de la suciedad para barrerla.'], ['🔑', 'Las cosas perdidas no se barren: cógelas pellizcando.'], ['🌪️', 'Si se junta demasiada suciedad, pierdes una vida.']],
    camara: 'Mano delante de la cámara: barre con movimientos rápidos; pellizca para coger cosas.', toque: 'Arrastra rápido el dedo o el ratón para barrer; toca las cosas perdidas para cogerlas.',
    crear(J) {
      let su = [], obj = [], sp = 0, sp2 = 4, xPrev = null, yPrev = null;
      const total = () => su.reduce((s, p) => s + p.t, 0);
      return {
        paso(dt, E) {
          sp -= dt; sp2 -= dt;
          if (sp <= 0) { sp = Math.max(0.35, 1.2 / J.dif); su.push({ x: J.rnd(60, J.W - 60), y: J.rnd(J.H * 0.25, J.H - 60), t: 1, c: Math.random() < 0.07 ? 'caca' : 'polvo' }); }
          if (sp2 <= 0) { sp2 = J.rnd(4, 7); obj.push({ e: J.elige(PERDIDOS), x: J.rnd(60, J.W - 60), y: J.rnd(J.H * 0.3, J.H - 60), v: 6 }); }
          su.forEach((p) => { p.t = Math.min(3, p.t + dt * 0.06 * J.dif); });
          const x = E.px * J.W, y = E.py * J.H;
          let vel = 0; if (xPrev != null) vel = dist(x, y, xPrev, yPrev) / Math.max(dt, 1e-3) / J.W; xPrev = x; yPrev = y;
          if (E.fuente === 'camara' && E.manos[0]) vel = Math.hypot(E.manos[0].vx, E.manos[0].vy);   // velocidad real de la mano (la cámara va a otro ritmo que la pantalla)
          const barre = E.fuente === 'camara' ? vel > 1.1 : (E.toque && vel > 0.9);
          if (barre) {
            for (let i = su.length - 1; i >= 0; i--) {
              const p = su[i]; if (dist(p.x, p.y, x, y) < 50 + p.t * 18) {
                p.t -= dt * 9; J.particulas(p.x, p.y, { n: 2, color: '#a68a64', vel: 160, grav: 300, vida: 0.4, tam: 5 });
                if (p.t <= 0) { su.splice(i, 1); J.acierto(p.c === 'caca' ? 20 : 8, p.x, p.y - 30, p.c === 'caca' ? '💩 ¡Puaj! +20' : null); }
              }
            }
            for (let i = obj.length - 1; i >= 0; i--) if (dist(obj[i].x, obj[i].y, x, y) < 40 && vel > 1.6) { J.fallo(); J.texto(obj[i].x, obj[i].y, `¡${obj[i].e} barrido!`, { color: '#ffa8a8', tam: 22 }); obj.splice(i, 1); }
          }
          const coge = E.fuente === 'camara' ? E.pinza : E.golpes.some((g) => g.toque);
          for (let i = obj.length - 1; i >= 0; i--) {
            const o = obj[i]; o.v -= dt;
            if (coge && dist(o.x, o.y, x, y) < 52 && vel < 1.5) { J.acierto(25, o.x, o.y - 30, `${o.e} ¡Encontrado!`); J.sfx('moneda'); obj.splice(i, 1); continue; }
            if (o.v <= 0) obj.splice(i, 1);
          }
          if (total() > 9 + J.nivel) { J.pierde('¡Demasiada suciedad!'); su = su.slice(Math.floor(su.length / 2)); }
        },
        pinta(g) {
          J.fondo('#f1e3c8', '#e0c9a6');
          g.strokeStyle = '#d4b483'; g.lineWidth = 2; for (let y = J.H * 0.2; y < J.H; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(J.W, y); g.stroke(); }
          su.forEach((p) => { if (p.c === 'caca') J.emoji('💩', p.x, p.y, 30 + p.t * 10); else { g.fillStyle = '#8c6a4f88'; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(p.x + Math.cos(k * 1.3) * p.t * 10, p.y + Math.sin(k * 2.1) * p.t * 6, 10 + p.t * 7, 0, Math.PI * 2); g.fill(); } } });
          obj.forEach((o) => { J.emoji(o.e, o.x, o.y, 42, Math.sin(J.t * 3 + o.x) * 0.15); g.strokeStyle = o.v < 2 ? '#ff6b6b' : '#ffd43b'; g.lineWidth = 3; g.beginPath(); g.arc(o.x, o.y, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(o.v / 6, 0, 1)); g.stroke(); });
          const t = Math.min(1, (su.reduce((s, p) => s + p.t, 0)) / (9 + J.nivel));
          g.fillStyle = '#0005'; g.fillRect(J.W * 0.3, J.H - 28, J.W * 0.4, 14); g.fillStyle = t > 0.75 ? '#fa5252' : '#a68a64'; g.fillRect(J.W * 0.3, J.H - 28, J.W * 0.4 * t, 14);
          J.emoji('🧹', J.E.px * J.W, J.E.py * J.H, 58, -0.5 + Math.sin(J.t * 12) * 0.15);
        },
      };
    },
  });

  /* 📅 Juego de temporada: cambia con la época del año. */
  const TEMP = {
    navidad: { n: 'Navidad: ¡llena el saco de regalos!', bien: ['🎁', '🍬', '⭐', '🧦'], mal: ['🪨'], extra: '🦌', cesta: '🛍️', f: ['#0b3d2e', '#c92a2a'], cae: '❄️' },
    halloween: { n: 'Halloween: ¡truco o trato!', bien: ['🍬', '🍭', '🍫', '🎃'], mal: ['👻', '💀'], extra: '🦇', cesta: '🎃', f: ['#1a0b2e', '#e8590c'], cae: '🍂' },
    primavera: { n: 'Primavera: ¡coge las flores!', bien: ['🌸', '🌷', '🌼', '🦋'], mal: ['🐝'], extra: '🌈', cesta: '🧺', f: ['#d3f9d8', '#ffdeeb'], cae: '🌸' },
    verano: { n: 'Verano: ¡refréscate!', bien: ['🍦', '🍉', '🐚', '🍹'], mal: ['🦀'], extra: '🌞', cesta: '🪣', f: ['#74c0fc', '#ffe066'], cae: '✨' },
    otono: { n: 'Otoño: ¡castañas calentitas!', bien: ['🌰', '🍁', '🍎', '🍄'], mal: ['🐛'], extra: '🦔', cesta: '🧺', f: ['#e8590c', '#ffd8a8'], cae: '🍂' },
    invierno: { n: 'Invierno: ¡que no se enfríe Lumi!', bien: ['☕', '🧤', '🧣', '🍲'], mal: ['🧊'], extra: '⛄', cesta: '🧺', f: ['#a5d8ff', '#f8f9fa'], cae: '❄️' },
  };
  LJ.temporadaHoy = (d = new Date()) => {
    const m = d.getMonth() + 1, dd = d.getDate(), x = m * 100 + dd;
    if (x >= 1201 || x <= 106) return 'navidad';
    if (x >= 1001 && x <= 1102) return 'halloween';
    if (x >= 320 && x <= 620) return 'primavera';
    if (x >= 621 && x <= 922) return 'verano';
    if (x >= 923 && x <= 1130) return 'otono';
    return 'invierno';
  };
  LJ.def('temporada', {
    control: ['mano'], vidas: 3, monedaCada: 70, nivelCada: 320, cursor: false, musica: { bpm: 120, raiz: 294 },
    reglas: [['📅', 'Este juego cambia con la época del año.'], ['🧺', 'Recoge con la cesta lo bueno de la temporada.'], ['✨', 'El objeto especial duplica tus puntos un rato. ¡Esquiva lo malo!']],
    camara: 'Mueve la mano a izquierda y derecha: la cesta te sigue.', toque: 'Mueve el dedo o el ratón (o las flechas ← →).',
    crear(J) {
      const T = TEMP[LJ.temporadaHoy()];
      let it = [], sp = 0, x = J.W / 2, doble = 0, fondo = [];
      for (let i = 0; i < 26; i++) fondo.push({ x: Math.random() * J.W, y: Math.random() * J.H, v: J.rnd(30, 80), r: J.rnd(0, 6) });
      setTimeout(() => J.banner(T.n.split(':')[0], T.n.split(':')[1] || ''), 200);
      return {
        paso(dt, E) {
          x += (clamp(E.px * J.W, 50, J.W - 50) - x) * Math.min(1, dt * 16); doble = Math.max(0, doble - dt);
          sp -= dt;
          if (sp <= 0) { sp = Math.max(0.24, 0.75 / J.dif); const r = Math.random(); it.push({ e: r < 0.24 ? J.elige(T.mal) : r < 0.27 ? T.extra : J.elige(T.bien), x: J.rnd(40, J.W - 40), y: -30, vy: (190 + J.nivel * 32) * J.rnd(0.85, 1.25) * (J.H / 800), vx: J.rnd(-40, 40) }); }
          const cy = J.H - 70;
          for (let i = it.length - 1; i >= 0; i--) {
            const o = it[i]; o.y += o.vy * dt; o.x += o.vx * dt; if (o.x < 30 || o.x > J.W - 30) o.vx *= -1;
            if (o.y > cy - 34 && o.y < cy + 16 && Math.abs(o.x - x) < 62) {
              it.splice(i, 1);
              if (T.mal.includes(o.e)) J.pierde('¡Eso no!');
              else if (o.e === T.extra) { doble = 8; J.puntosMas(30, o.x, o.y, `${o.e} ¡Puntos dobles!`, '#ffe066'); J.sfx('combo'); J.confeti(o.x, o.y, 24); }
              else J.acierto(doble ? 20 : 10, o.x, o.y);
              continue;
            }
            if (o.y > J.H + 40) { it.splice(i, 1); if (T.bien.includes(o.e)) J.fallo(); }
          }
          fondo.forEach((f) => { f.y += f.v * dt; f.r += dt; if (f.y > J.H + 20) { f.y = -20; f.x = Math.random() * J.W; } });
        },
        pinta(g) {
          J.fondo(T.f[0], T.f[1]);
          fondo.forEach((f) => J.emoji(T.cae, f.x + Math.sin(f.r) * 20, f.y, 22, f.r, 0.55));
          it.forEach((o) => J.emoji(o.e, o.x, o.y, 46));
          J.emoji(T.cesta, x, J.H - 70, 84);
          if (doble) { g.fillStyle = '#ffe066'; g.font = '900 26px system-ui'; g.textAlign = 'center'; g.fillText(`×2 · ${Math.ceil(doble)}`, x, J.H - 130); }
        },
      };
    },
  });
})();
