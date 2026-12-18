/* Spec 037 · retos 🔥 del cielo: saludo al sol, paracaidista, dos paraguas, constelación de memoria y sueño lúcido. */
(function () {
  'use strict';
  const LJ = window.LumiJuegos, R = LJ && LJ.R; if (!R) return;
  const clamp = R.clamp, PI = Math.PI;
  const tecla2i = (k) => ('123456'.includes(k) ? Number(k) - 1 : -1);
  const baraja = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

  /* 🌅 Saludo al sol: copia y sostén las posturas del ritual antes de que el sol se nuble */
  LJ.def('r_sol', {
    control: ['pose'], vidas: 3, monedaCada: 60, nivelCada: 500, cursor: false, musica: { bpm: 84, raiz: 196, escala: [0, 2, 4, 7, 9] },
    reglas: [['🧍', 'Aparece una silueta de luz: ponte igual que ella y aguanta hasta que se llene el anillo.'], ['☀️', 'Cada postura seguida hace brillar más el sol. Si se acaba el tiempo, se nubla y pierdes una vida.'], ['🔥', 'Desde el nivel 3, posturas difíciles; desde el 5, la guía se apaga: ¡recuerda su nombre!']],
    camara: 'Ponte de pie, a 2 metros, que se te vean los brazos (y si puedes, las piernas).', toque: 'Toca (o pulsa 1-4) la carta con la misma postura que la silueta.',
    crear(J) {
      R.reset();
      let ini = false, T = null, tId = '', tLim = 0, tMax = 0, cadena = 0, opciones = [], rects = [], sig = null, brilloSol = 0, calidad = 0, nCal = 0, visto = 0, ok = 0;
      const pool = () => (J.nivel >= 3 ? R.FACILES.concat(R.DIFICILES) : R.FACILES);
      const nueva = () => {
        const p = pool().filter((x) => x !== tId);
        tId = sig && sig !== tId ? sig : J.elige(p); sig = J.elige(pool().filter((x) => x !== tId));
        T = R.POSES[tId]; tMax = tLim = Math.max(2.8, 6 - (J.nivel - 1) * 0.35); visto = 0; calidad = 0; nCal = 0; R.hold = {};
        opciones = baraja([tId].concat(baraja(pool().filter((x) => x !== tId)).slice(0, 3)));
      };
      const logra = (s) => {
        cadena++; brilloSol = Math.min(1, brilloSol + 0.12); ok = 0.5;
        const n = J.acierto(Math.round(80 * (0.6 + 0.4 * s) + tLim * 15), J.W / 2, J.H * 0.25, null);
        J.particulas(J.W / 2, J.H * 0.2, { n: 18, color: ['#ffd43b', '#ffa94d', '#fff3bf'], vel: 300 });
        if (cadena % 5 === 0) { J.banner(`☀️ ×${cadena}`, 'El sol brilla más fuerte'); J.anuncia(`Cadena de ${cadena} posturas`); }
        return n;
      };
      nueva();
      return {
        paso(dt) {
          if (!ini) { ini = true; R.calibra(); }
          visto += dt; ok = Math.max(0, ok - dt); brilloSol = Math.max(0, brilloSol - dt * 0.012);
          const B = R.cuerpo();
          if (B) {
            const s = R.compara(B, T), umbral = J.nivel >= 4 ? 0.78 : 0.7, r = R.sostener('p', s >= umbral, dt, Math.min(1.4, 0.8 + J.nivel * 0.08));
            if (s >= umbral) { calidad += s; nCal++; }
            if (r.hecho) { logra(nCal ? calidad / nCal : s); nueva(); return; }
          } else {
            const i = R.toqueEn(J, rects);
            if (i >= 0) { if (opciones[i] === tId) { logra(1); nueva(); return; } J.fallo(); J.sfx('mal'); tLim -= 1; }
          }
          tLim -= dt;
          if (tLim <= 0) { cadena = 0; J.pierde('El sol se ha nublado'); nueva(); }
        },
        tecla(k) { const i = tecla2i(k); if (i >= 0 && i < 4 && !R.cuerpo()) { if (opciones[i] === tId) { logra(1); nueva(); } else { J.fallo(); J.sfx('mal'); tLim -= 1; } } },
        pinta(g) {
          const W = J.W, H = J.H, b = brilloSol;
          const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, `hsl(${205 - b * 25},70%,${22 + b * 35}%)`); gr.addColorStop(1, `hsl(${30 + b * 10},85%,${45 + b * 15}%)`); g.fillStyle = gr; g.fillRect(-40, -40, W + 80, H + 80);
          const sx = W * 0.82, sy = H * (0.42 - b * 0.25), sr = H * (0.07 + b * 0.04);
          g.save(); g.translate(sx, sy); g.rotate(J.t * 0.2); g.fillStyle = `rgba(255,212,59,${0.25 + b * 0.4})`;
          for (let i = 0; i < 12; i++) { g.rotate(PI / 6); g.fillRect(sr * 1.1, -4, sr * (0.6 + b) * (1 + 0.15 * Math.sin(J.t * 3 + i)), 8); }
          g.restore(); g.fillStyle = '#ffd43b'; g.beginPath(); g.arc(sx, sy, sr, 0, PI * 2); g.fill();
          g.fillStyle = '#2b8a3e'; g.fillRect(0, H * 0.86, W, H * 0.14);
          const cx = W * 0.42, cy = H * 0.5, hh = H * 0.62;
          const guia = !(J.nivel >= 5 && visto > 1.4);
          if (guia) R.silueta(g, cx, cy, hh, T, { color: '#fff9db', brilloColor: '#ffd43b', alpha: 0.95 });
          else R.txt(g, `${T.e} ${T.n}`, cx, cy, 44, '#fff9db');
          const B = R.cuerpo();
          if (B) R.silueta(g, cx, cy, hh, R.deCuerpo(B), { color: '#4dabf7', brillo: false, alpha: 0.75, grosor: hh * 0.035 });
          R.anillo(g, cx, H * 0.1, 34, tLim / tMax, tLim / tMax < 0.3 ? '#ff6b6b' : '#ffd43b', 9);
          R.anillo(g, cx, H * 0.1, 22, (R.hold.p || 0) / Math.min(1.4, 0.8 + J.nivel * 0.08), '#69db7c', 8);
          R.txt(g, `${T.e} ${T.n}`, cx, H * 0.2, 30);
          if (sig) { R.txt(g, 'Después:', W * 0.8, H * 0.72, 20, '#fff'); R.silueta(g, W * 0.8, H * 0.82, H * 0.16, R.POSES[sig], { color: '#fff', brillo: false, alpha: 0.7 }); }
          if (!B) rects = R.cartas(g, J, opciones);
          if (ok > 0) R.txt(g, '¡Bien!', cx, H * 0.32, 40 + ok * 30, '#69db7c');
          R.pista(g, J, B ? '' : (R.conCamara() ? '👀 Aléjate un poco: necesito verte los brazos' : ''));
        },
      };
    },
  });

  /* 🪂 Paracaidista: brazos abiertos frenan, pegados al cuerpo picas, inclínate para ir de lado */
  LJ.def('r_nubes', {
    control: ['pose'], vidas: 3, monedaCada: 70, nivelCada: 600, cursor: false, musica: { bpm: 120, raiz: 220 },
    reglas: [['🔵', 'Aros azules: pásalos despacio (brazos abiertos como alas).'], ['🔴', 'Aros rojos: pásalos deprisa (brazos pegados, en picado).'], ['⛈️', 'Esquiva las nubes de tormenta de Michi.'], ['🏠', 'Al final, aterriza suave en la azotea de la casa de Lumi.']],
    camara: 'De pie, se te tienen que ver los brazos. Inclínate o da un paso al lado para moverte.', toque: '← → para ir de lado, ↑ (o espacio) para abrir los brazos, ↓ para picar. Con el dedo: toca a un lado.',
    crear(J) {
      R.reset();
      let ini = false, x = 0.5, vy = 0.5, modo = 'normal', alt = 0, alt0 = 0, aros = [], nubes = [], spA = 0, spN = 2, aterriza = null, salto = 0, msg = '', msgT = 0;
      const nuevoSalto = () => { salto++; alt0 = alt = 900 + 200 * Math.min(6, J.nivel); aros = []; nubes = []; aterriza = { x: J.rnd(0.25, 0.75) }; vy = 0.5; };
      nuevoSalto();
      const di = (t) => { msg = t; msgT = 1.2; };
      return {
        paso(dt, E) {
          if (!ini) { ini = true; R.calibra(); }
          msgT -= dt;
          const B = R.cuerpo(); let dir = 0;
          if (B && B.abre != null) {
            modo = B.abre > 2.3 ? 'abierto' : B.abre < 1.25 ? 'picado' : 'normal';
            dir = clamp(B.incl / 0.28 + B.lado * 0.6, -1, 1); if (Math.abs(dir) < 0.12) dir = 0;
          } else {
            const k = E.teclas;
            modo = k.has('ArrowUp') || k.has(' ') ? 'abierto' : k.has('ArrowDown') ? 'picado' : 'normal';
            dir = (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0);
            if (!dir && E.ptr.down) dir = clamp((E.ptr.x - x) * 4, -1, 1);
          }
          const meta = modo === 'abierto' ? 0.32 : modo === 'picado' ? 1.05 : 0.6;
          vy += (meta - vy) * Math.min(1, dt * 2.2);
          x = clamp(x + dir * (modo === 'abierto' ? 0.55 : modo === 'picado' ? 0.22 : 0.38) * dt, 0.05, 0.95);
          const sube = vy * J.H * 0.9 * dt; alt -= vy * 110 * dt * (1 + J.nivel * 0.05);
          // aros y nubes
          spA -= dt; spN -= dt;
          if (alt > 120 && spA <= 0) { spA = J.rnd(1.3, 2) / Math.min(1.6, J.dif); aros.push({ x: J.rnd(0.12, 0.88), y: J.H + 60, t: Math.random() < 0.5 ? 'lento' : 'rapido', r: J.W * 0.07 }); }
          if (alt > 150 && spN <= 0) { spN = J.rnd(2.2, 3.6) / J.dif; nubes.push({ x: J.rnd(0.1, 0.9), y: J.H + 80, w: J.rnd(0.1, 0.16) }); }
          const py = J.H * 0.3, px = x * J.W;
          aros.forEach((a) => {
            const y0 = a.y; a.y -= sube;
            if (!a.hecho && y0 >= py && a.y < py) {
              a.hecho = true;
              if (Math.abs(a.x * J.W - px) < a.r) {
                const bien = a.t === 'lento' ? vy < 0.48 : vy > 0.8;
                if (bien) { J.acierto(60, px, py - 40); J.particulas(px, py, { n: 16, color: a.t === 'lento' ? '#4dabf7' : '#ff6b6b' }); }
                else { J.fallo(); J.sfx('mal'); di(a.t === 'lento' ? '¡Demasiado rápido! Abre los brazos' : '¡Demasiado lento! Pega los brazos'); }
              }
            }
          });
          nubes.forEach((n) => { n.y -= sube; if (!n.toco && Math.abs(n.x * J.W - px) < n.w * J.W * 0.8 && Math.abs(n.y - py) < 40) { n.toco = true; J.pierde('¡Un rayo de la nube de Michi!'); } });
          aros = aros.filter((a) => a.y > -80); nubes = nubes.filter((n) => n.y > -100);
          if (alt <= 0) {
            const dx = Math.abs(x - aterriza.x);
            if (vy > 0.78) J.pierde('Aterrizaje demasiado fuerte');
            else if (dx < 0.07) { J.acierto(300, px, py); J.banner('¡Aterrizaje perfecto!', '🏠'); J.confeti(px, py, 40); }
            else if (dx < 0.16) { J.acierto(120, px, py); di('Casi en el centro de la azotea'); }
            else { J.fallo(); di('Has caído en el jardín 🌳'); }
            nuevoSalto();
          }
        },
        pinta(g) {
          const W = J.W, H = J.H, k = alt / alt0;
          const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, `hsl(215,70%,${18 + (1 - k) * 40}%)`); gr.addColorStop(1, `hsl(200,80%,${40 + (1 - k) * 30}%)`); g.fillStyle = gr; g.fillRect(-40, -40, W + 80, H + 80);
          for (let i = 0; i < 10; i++) { const yy = ((i * 173 + (alt0 - alt) * 2.3 * (1 + (i % 3) * 0.4)) % (H + 200)); J.emoji('☁️', (i * 251) % W, H + 100 - yy, 60 + (i % 3) * 30, 0, 0.6); }
          if (alt < 260) { const yy = H * 0.3 + (alt / 260) * H * 1.1 + 30; const ax = aterriza.x * W; g.fillStyle = '#c92a2a'; g.beginPath(); g.moveTo(ax - W * 0.16, yy + 40); g.lineTo(ax, yy - 30); g.lineTo(ax + W * 0.16, yy + 40); g.fill(); g.fillStyle = '#ffe066'; g.fillRect(ax - W * 0.07, yy - 6, W * 0.14, 8); R.txt(g, '🎯', ax, yy - 50, 34); }
          aros.forEach((a) => { g.lineWidth = 10; g.strokeStyle = a.t === 'lento' ? '#4dabf7' : '#ff6b6b'; g.globalAlpha = a.hecho ? 0.3 : 1; g.beginPath(); g.ellipse(a.x * W, a.y, a.r, a.r * 0.35, 0, 0, PI * 2); g.stroke(); g.globalAlpha = 1; R.txt(g, a.t === 'lento' ? '🐢' : '⚡', a.x * W, a.y - a.r * 0.5, 22); });
          nubes.forEach((n) => { J.emoji('⛈️', n.x * W, n.y, n.w * W * 1.4); J.michi(n.x * W + n.w * W * 0.4, n.y - 20, 14, { malo: true }); });
          const px = x * W, py = H * 0.3, ab = modo === 'abierto' ? 1 : modo === 'picado' ? 0.15 : 0.55;
          g.strokeStyle = '#ffd2a6'; g.lineWidth = 9; g.lineCap = 'round';
          [-1, 1].forEach((s) => { g.beginPath(); g.moveTo(px + s * 14, py); g.lineTo(px + s * (20 + 50 * ab), py - 10 - 30 * ab); g.stroke(); });
          J.lumi(px, py, 30, { boca: modo === 'picado' ? 'o' : null });
          R.txt(g, `${Math.max(0, Math.round(alt))} m`, W - 300, 90, 30);
          R.txt(g, modo === 'abierto' ? '🐢 Planeando' : modo === 'picado' ? '⚡ En picado' : '🪂 Cayendo', W / 2, H - 120, 28);
          R.barra(g, W / 2 - 120, H - 90, 240, 14, vy / 1.1, vy > 0.8 ? '#ff6b6b' : vy < 0.48 ? '#4dabf7' : '#ffd43b');
          if (msgT > 0) R.txt(g, msg, W / 2, H * 0.55, 30, '#ffe066');
          if (R.conCamara() && !R.cuerpo()) R.pista(g, J, '👀 Necesito verte los brazos');
        },
      };
    },
  });

  /* 🌂 Dos paraguas: cada mano protege una planta; deja pasar el agua dorada; agáchate cuando avise el rayo */
  LJ.def('r_lluvia', {
    control: ['pose'], vidas: 3, monedaCada: 60, nivelCada: 450, cursor: false, musica: { bpm: 96, raiz: 196, escala: [0, 3, 5, 7, 10] },
    reglas: [['🖐️', 'Tu mano izquierda mueve el paraguas de la izquierda; la derecha, el de la derecha.'], ['💧', 'La lluvia ahoga a las plantas. ✨ El agua dorada las cura: ¡déjala pasar!'], ['⚡', 'Cuando avise el rayo, agáchate.']],
    camara: 'De pie, con los dos brazos a la vista. Agáchate de verdad cuando avise el rayo.', toque: 'A y D mueven el paraguas izquierdo; ← y → el derecho; S o ↓ para agacharte. También con el dedo.',
    crear(J) {
      R.reset();
      let ini = false, gotas = [], sp = 0, rayo = { t: J.rnd(9, 13), aviso: 0 }, agachado = false;
      const plantas = [{ x: 0.25, vx: 0.04, min: 0.08, max: 0.44, salud: 1, agua: 0.6 }, { x: 0.75, vx: -0.05, min: 0.56, max: 0.92, salud: 1, agua: 0.6 }];
      const par = [{ x: 0.25, y: 0.55, vis: true }, { x: 0.75, y: 0.55, vis: true }];
      return {
        paso(dt, E) {
          if (!ini) { ini = true; R.calibra(); }
          const B = R.cuerpo(), k = E.teclas, ancho = 0.17 - Math.min(0.05, J.nivel * 0.006);
          if (B) {
            [[B.mi, 0], [B.md, 1]].forEach(([m, i]) => { par[i].vis = m.v > 0.4; if (par[i].vis) { par[i].x = clamp(0.5 + (m.x - 0.5) * 1.6, i ? 0.5 + ancho / 2 : ancho / 2, i ? 1 - ancho / 2 : 0.5 - ancho / 2); par[i].y = clamp(0.5 + (m.y - 0.45) * 1.3, 0.2, 0.72); } });
            agachado = B.baja > 0.3;
          } else {
            if (k.has('a')) par[0].x -= dt * 0.7; if (k.has('d')) par[0].x += dt * 0.7; if (k.has('ArrowLeft')) par[1].x -= dt * 0.7; if (k.has('ArrowRight')) par[1].x += dt * 0.7;
            if (E.ptr.down) { const i = E.ptr.x < 0.5 ? 0 : 1; par[i].x = E.ptr.x; }
            par[0].x = clamp(par[0].x, ancho / 2, 0.5 - ancho / 2); par[1].x = clamp(par[1].x, 0.5 + ancho / 2, 1 - ancho / 2); par[0].y = par[1].y = 0.55; par[0].vis = par[1].vis = true;
            agachado = k.has('s') || k.has('ArrowDown');
          }
          plantas.forEach((p) => { p.x += p.vx * J.dif * dt; if (p.x < p.min || p.x > p.max) { p.vx *= -1; p.x = clamp(p.x, p.min, p.max); } p.agua -= dt * 0.035; if (p.agua <= 0) { J.pierde('Una planta se ha secado'); p.agua = 0.6; } });
          sp -= dt;
          if (sp <= 0) { sp = Math.max(0.07, 0.3 / J.dif); const oro = Math.random() < 0.14; gotas.push({ x: Math.random(), y: -20, vy: J.rnd(380, 520) * (0.9 + J.dif * 0.15), oro }); }
          gotas.forEach((d) => {
            const y0 = d.y; d.y += d.vy * dt;
            par.forEach((u) => { if (!d.fin && u.vis && y0 < u.y * J.H && d.y >= u.y * J.H && Math.abs(d.x - u.x) < ancho / 2) { d.fin = true; if (d.oro) { J.fallo(); J.texto(d.x * J.W, u.y * J.H - 20, '✨ ¡era buena!', { color: '#ffd43b', tam: 20 }); } else { J.puntosMas(2); J.particulas(d.x * J.W, u.y * J.H, { n: 3, color: '#a5d8ff', vel: 120, vida: 0.3 }); } } });
            plantas.forEach((p) => { if (!d.fin && d.y > J.H * 0.82 && Math.abs(d.x - p.x) < 0.04) { d.fin = true; if (d.oro) { p.agua = Math.min(1, p.agua + 0.35); J.acierto(40, p.x * J.W, J.H * 0.78, '✨ +agua'); } else { p.salud -= 0.09; J.fallo(); if (p.salud <= 0) { J.pierde('Una planta se ha ahogado'); p.salud = 1; } } } });
          });
          gotas = gotas.filter((d) => !d.fin && d.y < J.H + 20);
          rayo.t -= dt;
          if (rayo.t <= 1.5 && !rayo.aviso) { rayo.aviso = 1; J.sfx('cuenta'); J.anuncia('¡Rayo! Agáchate'); }
          if (rayo.t <= 0) {
            if (agachado) { J.acierto(150, J.W / 2, J.H * 0.4, '⚡ ¡A salvo!'); } else J.pierde('¡El rayo te ha pillado de pie!');
            J.destello('#fff', 0.25); J.sfx('explota'); rayo = { t: J.rnd(10, 16) / Math.min(1.5, J.dif), aviso: 0 };
          }
          plantas.forEach((p) => { p.salud = Math.min(1, p.salud + dt * 0.01); });
        },
        pinta(g) {
          const W = J.W, H = J.H; J.fondo('#1c2b4a', '#3b4f6b');
          g.fillStyle = '#5c3d2e'; g.fillRect(0, H * 0.86, W, H * 0.14); g.fillStyle = '#ced4da'; g.fillRect(W / 2 - 3, H * 0.3, 6, H * 0.56);
          gotas.forEach((d) => { g.strokeStyle = d.oro ? '#ffd43b' : '#a5d8ff'; g.lineWidth = d.oro ? 6 : 3; g.beginPath(); g.moveTo(d.x * W, d.y); g.lineTo(d.x * W, d.y - 16); g.stroke(); });
          plantas.forEach((p) => { J.emoji(p.salud < 0.4 ? '🥀' : '🪴', p.x * W, H * 0.82, 70); R.barra(g, p.x * W - 40, H * 0.9, 80, 8, p.agua, '#4dabf7'); R.barra(g, p.x * W - 40, H * 0.93, 80, 8, p.salud, '#69db7c'); });
          const ancho = 0.17 - Math.min(0.05, J.nivel * 0.006);
          par.forEach((u, i) => { if (!u.vis) return; g.fillStyle = i ? '#ff6b6b' : '#845ef7'; g.beginPath(); g.ellipse(u.x * W, u.y * H, ancho * W / 2, 34, 0, PI, 0); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.moveTo(u.x * W, u.y * H); g.lineTo(u.x * W, u.y * H + 50); g.stroke(); });
          if (rayo.aviso) { const a = 0.5 + 0.5 * Math.sin(J.t * 20); R.txt(g, '⚡ ¡AGÁCHATE! ⚡', W / 2, H * 0.2, 48, `rgba(255,224,102,${J.quieto() ? 1 : a})`); }
          if (agachado) R.txt(g, '🙇 agachado', W / 2, H * 0.12, 24, '#69db7c');
          if (R.conCamara() && !R.cuerpo()) R.pista(g, J, '👀 Necesito verte los dos brazos');
        },
      };
    },
  });

  /* 🌌 Constelación de memoria: mira la figura, se borra, trázala de un solo trazo */
  LJ.def('r_noche', {
    control: ['mano'], vidas: 3, monedaCada: 60, nivelCada: 450, cursor: true, musica: { bpm: 70, raiz: 262, escala: [0, 2, 4, 7, 9] },
    reglas: [['👀', 'Mira la constelación mientras se dibuja.'], ['☝️', 'Se borran las líneas: tócalas en el mismo orden, de un solo trazo, con el dedo índice.'], ['🌑', 'Desde el nivel 5 también se apagan las estrellas: ¡de memoria!']],
    camara: 'Señala con el dedo índice a la cámara: la punta de tu dedo es el lápiz.', toque: 'Mantén el dedo (o el ratón) pulsado y une las estrellas sin soltar.',
    crear(J) {
      let fase = 'ver', t = 0, est = [], senu = [], idx = 0, tLim = 0, fuera = 0, fondo = [];
      for (let i = 0; i < 90; i++) fondo.push({ x: Math.random(), y: Math.random() * 0.85, r: Math.random() * 1.8 + 0.4, f: Math.random() * 6 });
      const lejos = (p, l, d) => l.every((q) => Math.hypot((p.x - q.x) * 1.6, p.y - q.y) > d);
      const nueva = () => {
        const n = Math.min(3 + J.nivel, 9); est = []; senu = [];
        let p = { x: J.rnd(0.25, 0.7), y: J.rnd(0.25, 0.6) }, ang = Math.random() * PI * 2;
        for (let i = 0, tries = 0; i < n && tries < 400; tries++) {
          ang += J.rnd(-1.4, 1.4); const q = { x: clamp(p.x + Math.cos(ang) * 0.13, 0.12, 0.72), y: clamp(p.y + Math.sin(ang) * 0.16, 0.15, 0.72) };
          if (i === 0 || lejos(q, est, 0.11)) { est.push(q); p = q; i++; } else ang += 1;
        }
        const ns = J.nivel >= 3 ? Math.min(5, J.nivel - 1) : 0;
        for (let i = 0, tries = 0; i < ns && tries < 300; tries++) { const q = { x: J.rnd(0.1, 0.75), y: J.rnd(0.15, 0.72) }; if (lejos(q, est.concat(senu), 0.11)) { senu.push(q); i++; } }
        fase = 'ver'; t = 0; idx = 0; fuera = 0; tLim = 3 + est.length * 1.3;
      };
      nueva();
      const r = () => (J.nivel >= 5 ? 0.06 : 0.045);
      const fallo = (m) => { fase = 'mal'; t = 0; J.pierde(m); };
      return {
        paso(dt, E) {
          t += dt;
          if (fase === 'ver') { if (t > 1 + est.length * 0.45) { fase = 'trazar'; t = 0; } return; }
          if (fase === 'mal' || fase === 'bien') { if (t > 1.2) nueva(); return; }
          tLim -= dt; if (tLim <= 0) return fallo('Se ha hecho de día');
          const cx = E.x, cy = E.y, sinMano = E.fuente === 'camara' ? !E.hay : !E.ptr.down;
          if (idx > 0 && sinMano) { fuera += dt; if (fuera > 0.7) return fallo('Has levantado el trazo'); } else fuera = 0;
          if (sinMano && idx === 0) return;
          const cerca = (p) => Math.hypot((cx - p.x) * J.W / J.H, cy - p.y) < r();
          if (cerca(est[idx])) { J.acierto(40, est[idx].x * J.W, est[idx].y * J.H); R.nota(idx); idx++; if (idx >= est.length) { fase = 'bien'; t = 0; J.acierto(150 + Math.round(tLim * 20), J.W / 2, J.H * 0.3, '🌟 ¡Constelación completa!'); J.confeti(J.W / 2, J.H * 0.3, 30); } return; }
          if (idx > 0 && (est.some((p, i) => i > idx && cerca(p)) || senu.some(cerca))) return fallo('Esa estrella no era');
        },
        pinta(g) {
          const W = J.W, H = J.H; J.fondo('#050816', '#1b1f4b');
          fondo.forEach((s) => { g.globalAlpha = 0.4 + 0.4 * Math.sin(J.t * 1.5 + s.f); g.fillStyle = '#fff'; g.fillRect(s.x * W, s.y * H, s.r, s.r); }); g.globalAlpha = 1;
          J.lumi(W * 0.88, H * 0.82, 34, { gorro: true });
          const ver = fase === 'ver', apaga = J.nivel >= 5 && !ver;
          const dib = ver ? Math.min(est.length - 1, (t / 0.45)) : fase === 'bien' ? est.length : 0;
          g.strokeStyle = '#ffd43b'; g.lineWidth = 4; g.beginPath();
          for (let i = 0; i < Math.floor(dib); i++) { g.moveTo(est[i].x * W, est[i].y * H); g.lineTo(est[i + 1].x * W, est[i + 1].y * H); } g.stroke();
          g.strokeStyle = '#66d9e8'; g.lineWidth = 6; g.beginPath(); for (let i = 1; i < idx; i++) { g.moveTo(est[i - 1].x * W, est[i - 1].y * H); g.lineTo(est[i].x * W, est[i].y * H); } g.stroke();
          if (idx > 0 && fase === 'trazar') { g.setLineDash([6, 8]); g.beginPath(); g.moveTo(est[idx - 1].x * W, est[idx - 1].y * H); g.lineTo(J.E.x * W, J.E.y * H); g.stroke(); g.setLineDash([]); }
          est.concat(senu).forEach((p, i) => { const hecho = i < idx, primera = i === 0; if (apaga && !hecho && !primera) return; J.emoji(hecho ? '🌟' : '⭐', p.x * W, p.y * H, primera && !ver ? 40 : 30); });
          R.txt(g, ver ? '👀 Memoriza…' : fase === 'trazar' ? `☝️ Traza · ${Math.ceil(tLim)} s` : '', W / 2, H * 0.08 + 40, 28);
        },
      };
    },
  });

  /* 🌙 Sueño lúcido: el Simón de las posturas de todo el cuerpo */
  LJ.def('r_sueno', {
    control: ['pose'], vidas: 3, monedaCada: 60, nivelCada: 500, cursor: false, musica: { bpm: 0, cancion: true },
    reglas: [['✨', 'La Lumi de luz baila una secuencia de posturas, cada una con su nota.'], ['🧍', 'Repítela en el mismo orden: aguanta cada postura un momento.'], ['➕', 'Cada vez que aciertas, la secuencia crece una postura.']],
    camara: 'De pie, a 2 metros, con los brazos a la vista.', toque: 'Toca las cartas (o pulsa 1-6) en el mismo orden.',
    crear(J) {
      R.reset();
      let ini = false, sec = [], fase = 'mostrar', i = 0, t = 0, tPose = 0, rects = [], malo = -1;
      const pool = () => (J.nivel >= 3 ? ['cruz', 'cielo', 'forzudo', 'jarras', 'saludoI', 'saludoD'] : ['cruz', 'cielo', 'forzudo', 'saludoI', 'saludoD', 'uve']);
      const crece = () => { sec.push(J.elige(pool().filter((x) => x !== sec[sec.length - 1]))); fase = 'mostrar'; i = 0; t = -0.6; malo = -1; };
      crece(); crece();
      const nota = (id) => R.nota(pool().indexOf(id) + 2, 0.35);
      const bien = () => { nota(sec[i]); i++; tPose = 0; R.hold = {}; if (i >= sec.length) { J.acierto(80 * sec.length, J.W / 2, J.H * 0.3, `✨ ¡${sec.length} posturas!`); J.particulas(J.W / 2, J.H * 0.4, { n: 24, color: ['#b197fc', '#ffd43b'] }); crece(); } };
      const mal = () => { J.pierde('Lumi se ha despertado un poco'); fase = 'mostrar'; i = 0; t = -1; malo = -1; };
      return {
        paso(dt) {
          if (!ini) { ini = true; R.calibra(); }
          t += dt;
          if (fase === 'mostrar') {
            const k = Math.floor(t / 1.1);
            if (t >= 0 && k !== malo && k < sec.length) { malo = k; nota(sec[k]); }
            if (k >= sec.length) { fase = 'repetir'; i = 0; tPose = 0; malo = -1; R.hold = {}; }
            return;
          }
          tPose += dt;
          const B = R.cuerpo();
          if (B) {
            const s = R.compara(B, R.POSES[sec[i]]);
            if (R.sostener('ok', s >= 0.72, dt, 0.45).hecho) return bien();
            const otro = R.mejor(B, pool().filter((x) => x !== sec[i]));
            if (R.sostener('mal', otro.s >= 0.82 && s < 0.5, dt, 0.8).hecho) return mal();
          } else {
            const j = R.toqueEn(J, rects); if (j >= 0) { if (pool()[j] === sec[i]) bien(); else mal(); return; }
          }
          if (tPose > 5.5) mal();
        },
        tecla(k) { const j = tecla2i(k); if (fase === 'repetir' && j >= 0 && j < pool().length && !R.cuerpo()) { if (pool()[j] === sec[i]) bien(); else mal(); } },
        pinta(g) {
          const W = J.W, H = J.H, gr = g.createRadialGradient(W / 2, H * 0.45, 10, W / 2, H * 0.5, W * 0.7);
          gr.addColorStop(0, '#3b2a6b'); gr.addColorStop(1, '#0b0820'); g.fillStyle = gr; g.fillRect(-40, -40, W + 80, H + 80);
          for (let k = 0; k < 30; k++) J.emoji('✦', ((k * 197 + J.t * 12 * (k % 3 + 1)) % W), (k * 131) % H, 10 + (k % 3) * 4, 0, 0.4);
          J.lumi(W * 0.12, H * 0.84, 30, { dormido: true });
          const cx = W * 0.45, cy = H * 0.5, hh = H * 0.6;
          if (fase === 'mostrar') {
            const k = Math.floor(t / 1.1);
            if (t >= 0 && k < sec.length) R.silueta(g, cx, cy, hh, R.POSES[sec[k]], { color: '#fff3bf', brilloColor: '#b197fc' });
            R.txt(g, '✨ Mira el baile…', cx, H * 0.1 + 30, 30);
          } else {
            const B = R.cuerpo();
            if (B) R.silueta(g, cx, cy, hh, R.deCuerpo(B), { color: '#66d9e8', brilloColor: '#3bc9db', alpha: 0.85 });
            R.txt(g, `Tu turno · ${i + 1} de ${sec.length}`, cx, H * 0.1 + 30, 30);
            R.anillo(g, cx, H * 0.2 + 10, 20, (R.hold.ok || 0) / 0.45, '#69db7c', 7);
          }
          sec.forEach((id, k) => { g.fillStyle = k < i && fase === 'repetir' ? '#69db7c' : '#ffffff40'; g.beginPath(); g.arc(W / 2 - sec.length * 14 + k * 28, H * 0.2 + 52, 9, 0, PI * 2); g.fill(); });
          if (!R.cuerpo() && fase === 'repetir') rects = R.cartas(g, J, pool());
        },
      };
    },
  });
})();
