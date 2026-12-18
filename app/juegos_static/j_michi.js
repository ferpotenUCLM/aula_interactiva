/* Spec 036 · los juegos de Michi (según cómo esté y lo que trame): persigue el ovillo, la invasión de Michi y dentro de la mente de Lumi. */
(function () {
  'use strict';
  const LJ = window.LumiJuegos; if (!LJ) return;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const dist = (a, b, c, d) => Math.hypot(a - c, b - d);

  /* 🧶 Persigue el ovillo: tu dedo es un puntero láser; Michi lo persigue. Llévalo a los peces y aléjalo de los jarrones. */
  LJ.def('ovillo', {
    control: ['mano'], vidas: 3, monedaCada: 70, nivelCada: 320, cursor: false, musica: { bpm: 126, raiz: 330 },
    reglas: [['🔴', 'Tu dedo índice es un puntero láser: Michi lo persigue.'], ['🐟', 'Lleva a Michi hasta los peces y los ratones.'], ['🏺', 'Que no choque con los jarrones: ¡se rompen y pierdes una vida!']],
    camara: 'Señala con el dedo índice delante de la cámara: el punto rojo sigue a tu dedo.', toque: 'Mueve el dedo o el ratón (o las flechas): el punto rojo te sigue.',
    crear(J) {
      const m = { x: J.W / 2, y: J.H / 2, vx: 0, vy: 0 }; let cosas = [], jar = [], sp = 0.5, spJ = 2, mira = 1;
      const lejos = (x, y, d) => dist(x, y, m.x, m.y) > d;
      return {
        paso(dt, E) {
          const lx = E.x * J.W, ly = E.y * J.H, vmax = (300 + J.nivel * 45) * (J.W / 1200 + 0.4), acel = 1500 + J.nivel * 150;
          const dx = lx - m.x, dy = ly - m.y, d = Math.hypot(dx, dy) || 1;
          if (d > 8) { m.vx += dx / d * acel * dt; m.vy += dy / d * acel * dt; }
          const v = Math.hypot(m.vx, m.vy); if (v > vmax) { m.vx *= vmax / v; m.vy *= vmax / v; }
          m.vx *= 1 - 2.2 * dt; m.vy *= 1 - 2.2 * dt; m.x = clamp(m.x + m.vx * dt, 30, J.W - 30); m.y = clamp(m.y + m.vy * dt, 60, J.H - 30);
          if (Math.abs(m.vx) > 20) mira = m.vx > 0 ? 1 : -1;
          sp -= dt; spJ -= dt;
          if (sp <= 0) { sp = J.rnd(0.7, 1.4) / Math.sqrt(J.dif); for (let k = 0; k < 20; k++) { const x = J.rnd(50, J.W - 50), y = J.rnd(90, J.H - 50); if (lejos(x, y, 160)) { cosas.push({ t: J.nivel >= 2 && Math.random() < 0.25 ? 'raton' : 'pez', x, y, vx: J.rnd(-80, 80), vy: J.rnd(-60, 60), v: 7 }); break; } } }
          if (spJ <= 0 && jar.length < 2 + J.nivel) { spJ = J.rnd(2.5, 4.5) / Math.sqrt(J.dif); for (let k = 0; k < 20; k++) { const x = J.rnd(60, J.W - 60), y = J.rnd(100, J.H - 60); if (lejos(x, y, 220)) { jar.push({ x, y, aparece: 0.9, v: J.rnd(8, 14) }); break; } } }
          for (let i = cosas.length - 1; i >= 0; i--) {
            const c = cosas[i]; c.v -= dt;
            if (c.t === 'raton') { c.x += c.vx * dt; c.y += c.vy * dt; if (c.x < 40 || c.x > J.W - 40) c.vx *= -1; if (c.y < 90 || c.y > J.H - 40) c.vy *= -1; if (!lejos(c.x, c.y, 150)) { c.x += (c.x - m.x) * dt * 1.5; c.y += (c.y - m.y) * dt * 1.5; } }
            if (!lejos(c.x, c.y, 46)) { cosas.splice(i, 1); J.acierto(c.t === 'raton' ? 25 : 10, c.x, c.y - 30); J.particulas(c.x, c.y, { n: 8, emoji: '✨', vel: 140, vida: 0.5, tam: 5 }); continue; }
            if (c.v <= 0) { cosas.splice(i, 1); J.fallo(); }
          }
          for (let i = jar.length - 1; i >= 0; i--) {
            const j = jar[i]; j.aparece = Math.max(0, j.aparece - dt); j.v -= dt;
            if (!j.aparece && !lejos(j.x, j.y, 50)) { jar.splice(i, 1); J.pierde('¡CRASH! Un jarrón roto'); J.particulas(j.x, j.y, { n: 18, color: ['#e599f7', '#fff', '#74c0fc'], vel: 320, vida: 0.7 }); continue; }
            if (j.v <= 0) { jar.splice(i, 1); J.puntosMas(5, j.x, j.y - 40, '+5 ¡a salvo!', '#8ce99a'); }
          }
          J.puntos += dt * 2;
          this.mira = mira;
        },
        pinta(g) {
          J.fondo('#f3d9fa', '#e5dbff');
          g.fillStyle = '#d0bfff55'; for (let x = 0; x < J.W; x += 80) g.fillRect(x, 0, 40, J.H);
          cosas.forEach((c) => J.emoji(c.t === 'raton' ? '🐭' : '🐟', c.x, c.y, 40, c.t === 'pez' ? Math.sin(J.t * 6 + c.x) * 0.3 : 0, c.v < 1.5 ? 0.4 + 0.6 * (Math.floor(J.t * 8) % 2) : 1));
          jar.forEach((j) => J.emoji('🏺', j.x, j.y, 50, 0, j.aparece ? 0.35 : 1));
          J.michi(m.x, m.y, 30, { mira: this.mira || 1 });
          const lx = J.E.x * J.W, ly = J.E.y * J.H;
          g.fillStyle = '#ff000033'; g.beginPath(); g.arc(lx, ly, 18, 0, Math.PI * 2); g.fill(); g.fillStyle = '#ff2d2d'; g.beginPath(); g.arc(lx, ly, 7, 0, Math.PI * 2); g.fill();
        },
      };
    },
  });

  /* 👾 La invasión de Michi: Michi quiere tomar el control de la casa con sus naves gatunas. Defiéndela. */
  const FRASES = ['ESTA CASA ES MÍA.', 'LUMI NO SABE NADA.', 'LOS PELUCHES ME OBEDECEN.', 'NADIE ESCAPA DEL OJO.', 'YO ESCRIBO LAS PROFECÍAS.', 'EL CUADERNO NO MIENTE.'];
  LJ.def('invasion', {
    control: ['mano'], vidas: 3, monedaCada: 100, nivelCada: 600, cursor: false, musica: { bpm: 138, raiz: 147, escala: [0, 1, 5, 7, 8] },
    reglas: [['✨', 'Tu nave dispara sola: muévela para apuntar a las naves gatunas.'], ['🤏', 'Pellizca para lanzar el gran rayo de luz (cuando su barra esté llena).'], ['🦴', 'Esquiva las espinas. Cada pocas oleadas llega Michi en persona…']],
    camara: 'Mueve la mano a izquierda y derecha delante de la cámara. Pellizco: gran rayo de luz.', toque: 'Mueve el dedo o el ratón (o las flechas ← →). Pulsa para el gran rayo (o espacio).',
    crear(J) {
      let x = J.W / 2, balas = [], enem = [], esp = [], ola = 0, dir = 1, vel = 40, cad = 0, rayo = 0, rayoListo = 0, triple = 0, jefe = null, frase = '', fraseT = 0, cojines = [], pinzaAnt = false, drops = [];
      const nuevaOla = () => {
        ola++; esp = []; balas = [];
        frase = FRASES[(ola - 1) % FRASES.length]; fraseT = 2.6;
        if (ola % 4 === 0) { jefe = { x: J.W / 2, y: J.H * 0.2, vida: 30 + ola * 6, max: 30 + ola * 6, t: 0, cad: 1 }; enem = []; J.banner('MICHI SUPREMO', frase); J.sfx('explota'); return; }
        jefe = null; enem = [];
        const filas = Math.min(5, 2 + Math.floor(ola / 2)), cols = Math.min(9, 5 + Math.floor(ola / 3)), sep = Math.min(78, (J.W - 120) / cols);
        for (let f = 0; f < filas; f++) for (let c = 0; c < cols; c++) enem.push({ x: 60 + c * sep + sep / 2, y: 90 + f * 58, t: f === 0 ? '👁️' : f % 2 ? '😼' : '🙀', vida: f === 0 ? 2 : 1 });
        vel = 36 + ola * 9; dir = 1;
        J.banner(`Oleada ${ola}`, frase);
        if (!cojines.length) cojines = [0.2, 0.5, 0.8].map((p) => ({ x: J.W * p, y: J.H - 150, hp: 6 }));
      };
      nuevaOla();
      const golpeaCojin = (b) => { for (const c of cojines) if (c.hp > 0 && Math.abs(b.x - c.x) < 44 && Math.abs(b.y - c.y) < 22) { c.hp--; return true; } return false; };
      return {
        alContinuar() { esp = []; },
        paso(dt, E) {
          const py = J.H - 60;
          x += (clamp(E.x * J.W, 30, J.W - 30) - x) * Math.min(1, dt * 18);
          cad -= dt; triple = Math.max(0, triple - dt); rayoListo = Math.min(1, rayoListo + dt / 6); fraseT = Math.max(0, fraseT - dt); rayo = Math.max(0, rayo - dt);
          if (cad <= 0) { cad = 0.28; J.sfx('disparo'); [-1, 0, 1].forEach((k) => { if (k && !triple) return; balas.push({ x: x + k * 14, y: py - 30, vx: k * 120 }); }); }
          const quiere = (E.pinza && !pinzaAnt) || E.teclas.has(' ');
          pinzaAnt = E.pinza;
          if (quiere && rayoListo >= 1) { rayoListo = 0; rayo = 0.6; J.sfx('explota'); J.destello('#fff3bf', 0.25); J.sacude(8); }
          if (rayo > 0) {
            enem.forEach((e) => { if (Math.abs(e.x - x) < 46) { e.vida = 0; } });
            if (jefe && Math.abs(jefe.x - x) < 90) jefe.vida -= dt * 40;
            esp = esp.filter((s) => Math.abs(s.x - x) > 46);
          }
          balas.forEach((b) => { b.y -= 760 * dt; b.x += b.vx * dt; }); balas = balas.filter((b) => b.y > -20 && !golpeaCojin(b));
          // la formación
          let borde = false;
          enem.forEach((e) => { e.x += dir * vel * dt; if (e.x < 30 || e.x > J.W - 30) borde = true; });
          if (borde) { dir *= -1; enem.forEach((e) => { e.y += 22; e.x += dir * 4; }); }
          for (let i = enem.length - 1; i >= 0; i--) {
            const e = enem[i];
            for (let k = balas.length - 1; k >= 0; k--) if (Math.abs(balas[k].x - e.x) < 26 && Math.abs(balas[k].y - e.y) < 24) { balas.splice(k, 1); e.vida--; break; }
            if (e.vida <= 0) { enem.splice(i, 1); J.acierto(e.t === '👁️' ? 20 : 10, e.x, e.y); J.particulas(e.x, e.y, { n: 12, color: ['#ff6b6b', '#ffa94d', '#2b2d42'], vel: 260, vida: 0.5 }); J.sfx('golpe'); if (Math.random() < 0.06) drops.push({ x: e.x, y: e.y }); vel += 2.2; continue; }
            if (e.y > py - 40) { J.pierde('¡Han llegado a la casa!'); enem = []; break; }
            if (Math.random() < dt * (0.012 + ola * 0.004)) esp.push({ x: e.x, y: e.y + 20, vy: 260 + ola * 14, vx: 0 });
          }
          if (jefe) {
            jefe.t += dt; jefe.x = J.W / 2 + Math.sin(jefe.t * 0.9) * J.W * 0.35; jefe.y = J.H * 0.2 + Math.sin(jefe.t * 1.7) * 30;
            jefe.cad -= dt;
            if (jefe.cad <= 0) { jefe.cad = Math.max(0.5, 1.3 - ola * 0.05); for (let k = -2; k <= 2; k++) esp.push({ x: jefe.x, y: jefe.y + 50, vx: k * 90, vy: 300 }); J.sfx('disparo'); }
            for (let k = balas.length - 1; k >= 0; k--) if (Math.abs(balas[k].x - jefe.x) < 70 && Math.abs(balas[k].y - jefe.y) < 60) { balas.splice(k, 1); jefe.vida--; J.particulas(jefe.x, jefe.y + 30, { n: 3, color: '#ffa94d', vel: 160, vida: 0.3 }); }
            if (jefe.vida <= 0) { J.puntosMas(500, jefe.x, jefe.y, '👑 ¡MICHI DERROTADO! +500', '#ffe066'); J.banner('¡Has salvado la casa!', '…por ahora'); J.sfx('record'); J.confeti(jefe.x, jefe.y, 80); jefe = null; setTimeout(nuevaOla, 1800); }
          }
          esp.forEach((s) => { s.y += s.vy * dt; s.x += s.vx * dt; }); esp = esp.filter((s) => s.y < J.H + 20 && !golpeaCojin(s));
          for (const s of esp) if (Math.abs(s.x - x) < 26 && Math.abs(s.y - py) < 26) { s.y = J.H + 99; J.pierde('¡Una espina!'); }
          drops.forEach((d) => { d.y += 180 * dt; if (Math.abs(d.x - x) < 36 && Math.abs(d.y - py) < 36) { d.y = J.H + 99; triple = 8; J.puntosMas(20, x, py - 50, '🐟 ¡Triple disparo!', '#8ce99a'); J.sfx('combo'); } }); drops = drops.filter((d) => d.y < J.H + 20);
          if (!enem.length && !jefe && fraseT <= 0 && !this.esperando) { this.esperando = true; J.puntosMas(100 + ola * 20, J.W / 2, J.H / 2, `¡Oleada superada! +${100 + ola * 20}`, '#ffe066'); J.sfx('nivel'); setTimeout(() => { this.esperando = false; nuevaOla(); }, 1400); }
          this.x = x; this.rl = rayoListo;
        },
        pinta(g) {
          J.fondo('#12000a', '#3b0716');
          g.fillStyle = '#ffffff10'; for (let y = 0; y < J.H; y += 4) g.fillRect(0, y, J.W, 1);
          for (let i = 0; i < 40; i++) { g.fillStyle = '#ff8787' + (i % 3 ? '44' : '88'); g.fillRect((i * 97 + J.t * 20 * (i % 3 + 1)) % J.W, (i * 53 + J.t * 40) % J.H, 2, 2); }
          cojines.forEach((c) => { if (c.hp > 0) J.emoji('🛋️', c.x, c.y, 40 + c.hp * 4, 0, 0.4 + c.hp * 0.1); });
          enem.forEach((e) => J.emoji(e.t, e.x, e.y + Math.sin(J.t * 6 + e.x) * 3, 40));
          if (jefe) {
            J.michi(jefe.x, jefe.y, 70, { malo: true });
            g.fillStyle = '#0008'; g.fillRect(J.W * 0.2, 70, J.W * 0.6, 14); g.fillStyle = '#ff2d2d'; g.fillRect(J.W * 0.2, 70, J.W * 0.6 * clamp(jefe.vida / jefe.max, 0, 1), 14);
          }
          esp.forEach((s) => J.emoji('🦴', s.x, s.y, 24, J.t * 8));
          drops.forEach((d) => J.emoji('🐟', d.x, d.y, 30));
          g.fillStyle = '#ffe066'; balas.forEach((b) => g.fillRect(b.x - 3, b.y - 12, 6, 16));
          const x0 = this.x == null ? J.W / 2 : this.x, py = J.H - 60;
          if (rayo > 0) { g.fillStyle = `rgba(255,243,191,${0.5 + rayo})`; g.fillRect(x0 - 40, 0, 80, py); }
          J.lumi(x0, py, 24, {}); J.emoji('✨', x0, py - 40, 26);
          g.fillStyle = '#0008'; g.fillRect(16, J.H - 26, 160, 12); g.fillStyle = (this.rl || 0) >= 1 ? '#ffe066' : '#868e96'; g.fillRect(16, J.H - 26, 160 * (this.rl || 0), 12);
          g.fillStyle = '#fff'; g.font = '700 14px system-ui'; g.textAlign = 'left'; g.fillText((this.rl || 0) >= 1 ? '🤏 ¡Gran rayo listo!' : 'gran rayo…', 16, J.H - 32);
          if (fraseT > 0) { g.fillStyle = '#ff2d2d'; g.font = '900 30px "Courier New",monospace'; g.textAlign = 'center'; g.globalAlpha = Math.min(1, fraseT); g.fillText(frase, J.W / 2, J.H * 0.5); g.globalAlpha = 1; }
        },
      };
    },
  });

  /* 🧠 Dentro de la mente de Lumi: vuela por el túnel de sus recuerdos girando la cabeza. Michi los vigila. */
  const RECUERDOS = ['Lumi recuerda su primer cuadro.', 'Lumi recuerda una tarde de lluvia con chocolate.', 'Lumi recuerda dónde dejó sus gafas.', 'Lumi recuerda una canción de la radio.', 'Lumi recuerda el día que conoció a Michi.', 'Lumi recuerda que alguien escribía en un cuaderno…', 'Lumi recuerda una puerta que no estaba ahí.'];
  LJ.def('mente', {
    control: ['cara'], vidas: 3, monedaCada: 80, nivelCada: 400, cursor: false, musica: { bpm: 90, raiz: 165, escala: [0, 2, 3, 7, 8] },
    reglas: [['🙂', 'Gira la cabeza (izquierda, derecha, arriba, abajo) para moverte por el túnel.'], ['💭', 'Recoge los recuerdos de Lumi. Esquiva los ojos y las telarañas de Michi.'], ['😮', 'Abre la boca para lanzar un destello que limpia el camino (se recarga).']],
    camara: 'Mira a la cámara y mueve la cabeza: el túnel te sigue. Abre la boca para el destello.', toque: 'Mueve el dedo o el ratón (o las flechas) para moverte. Espacio: destello.',
    crear(J) {
      let cosas = [], sp = 0, px = 0, py = 0, destello = 0, carga = 1, cuenta = 0, anillos = [];
      for (let i = 0; i < 14; i++) anillos.push(i / 14);
      return {
        paso(dt, E) {
          const v = 0.42 + J.nivel * 0.05;
          px += (clamp(E.cabeza.x, -1, 1) - px) * Math.min(1, dt * 10); py += (clamp(E.cabeza.y, -1, 1) - py) * Math.min(1, dt * 10);
          carga = Math.min(1, carga + dt / 5); destello = Math.max(0, destello - dt);
          if (E.boca && carga >= 1) { carga = 0; destello = 0.5; J.sfx('explota'); J.destello('#fff', 0.22); cosas = cosas.filter((c) => !(c.malo && c.z < 0.6)); J.puntosMas(10, J.W / 2, J.H / 2, '✨ ¡Destello!', '#fff3bf'); }
          sp -= dt;
          if (sp <= 0) { sp = Math.max(0.18, 0.55 / J.dif); const r = Math.random(), malo = r < Math.min(0.5, 0.28 + J.nivel * 0.03); cosas.push({ x: J.rnd(-0.9, 0.9), y: J.rnd(-0.8, 0.8), z: 1, malo, e: malo ? (Math.random() < 0.5 ? '👁️' : '🕸️') : r > 0.96 ? '🔑' : J.elige(['💭', '⭐', '📷', '🎈', '🎨', '🍫']) }); }
          for (let i = cosas.length - 1; i >= 0; i--) {
            const c = cosas[i]; c.z -= v * dt;
            if (c.z < 0.06) {
              cosas.splice(i, 1);
              if (dist(c.x, c.y, px * 0.9, py * 0.9) < 0.3) {
                if (c.malo) J.pierde(c.e === '👁️' ? '¡El ojo de Michi te ha visto!' : '¡Una telaraña!');
                else if (c.e === '🔑') { J.puntosMas(80, J.W / 2, J.H / 2, '🔑 ¡Un recuerdo liberado!', '#ffe066'); J.banner('🔑', J.elige(RECUERDOS)); J.sfx('descubre'); }
                else { J.acierto(10, J.W / 2 + J.rnd(-60, 60), J.H / 2 + J.rnd(-40, 40)); cuenta++; if (cuenta % 12 === 0) { J.banner('💭', J.elige(RECUERDOS)); J.sfx('combo'); } }
              } else if (!c.malo) J.fallo();
            }
          }
          anillos = anillos.map((a) => { a -= v * dt * 0.6; return a < 0.02 ? a + 1 : a; });
          J.puntos += dt * 2;
        },
        pinta(g) {
          J.fondo('#120b2e', '#2d1b69');
          const cx = J.W / 2 - px * J.W * 0.18, cy = J.H / 2 - py * J.H * 0.18, f = Math.min(J.W, J.H) * 0.5;
          anillos.slice().sort((a, b) => b - a).forEach((a) => {
            const r = f * 0.12 / (a + 0.05);
            g.strokeStyle = `hsla(${(260 + a * 120 + J.t * 30) % 360},80%,65%,${clamp(1.2 - a, 0, 0.8)})`; g.lineWidth = Math.max(1, 6 * (1 - a));
            g.beginPath(); g.arc(cx + px * J.W * 0.18 * (1 - a), cy + py * J.H * 0.18 * (1 - a), r, 0, Math.PI * 2); g.stroke();
          });
          cosas.slice().sort((a, b) => b.z - a.z).forEach((c) => {
            const k = 1 / (c.z + 0.08), sx = J.W / 2 + (c.x - px * 0.9) * f * k * 0.55, sy = J.H / 2 + (c.y - py * 0.9) * f * k * 0.55;
            J.emoji(c.e, sx, sy, clamp(28 * k * 0.5, 8, 200), 0, clamp(1.3 - c.z, 0.15, 1));
          });
          if (destello) { g.fillStyle = `rgba(255,255,255,${destello * 0.5})`; g.beginPath(); g.arc(J.W / 2, J.H / 2, (0.5 - destello) * J.W * 1.6, 0, Math.PI * 2); g.fill(); }
          g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(J.W / 2, J.H / 2, 26, 0, Math.PI * 2); g.stroke(); J.emoji('✨', J.W / 2, J.H / 2, 22);
          g.fillStyle = '#0008'; g.fillRect(16, J.H - 26, 140, 12); g.fillStyle = carga >= 1 ? '#fff3bf' : '#868e96'; g.fillRect(16, J.H - 26, 140 * carga, 12);
          g.fillStyle = '#fff'; g.font = '700 14px system-ui'; g.textAlign = 'left'; g.fillText(carga >= 1 ? '😮 ¡Destello listo!' : 'destello…', 16, J.H - 32);
          g.fillText(`💭 ${cuenta} recuerdos`, 16, 60 + 30);
        },
      };
    },
  });
})();
