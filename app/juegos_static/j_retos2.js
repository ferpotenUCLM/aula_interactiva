/* Spec 037 · retos 🔥 de la casa: volante en el aire, pintura en espejo, coreografía, chef ambidiestro, el huerto, limpieza total y maratón. */
(function () {
  'use strict';
  const LJ = window.LumiJuegos, R = LJ && LJ.R; if (!R) return;
  const clamp = R.clamp, PI = Math.PI;
  const tecla2i = (k) => ('123456'.includes(k) ? Number(k) - 1 : -1);
  const baraja = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  // la mano izquierda y la derecha (en el espejo); con una sola mano, según en qué mitad esté
  const dosManos = () => { const ms = R.manos(); if (ms.length >= 2) return [ms[0], ms[ms.length - 1]]; if (ms.length === 1) return ms[0].px < 0.5 ? [ms[0], null] : [null, ms[0]]; return [null, null]; };

  /* 🛞 Volante en el aire: las dos manos son el volante; levántalas a la vez para saltar */
  LJ.def('r_volante', {
    control: ['mano'], vidas: 3, monedaCada: 80, nivelCada: 700, cursor: false, musica: { bpm: 132, raiz: 220 },
    reglas: [['🛞', 'Coge un volante imaginario con las dos manos y gíralo para conducir.'], ['🙌', 'Sube las dos manos a la vez para saltar las piedras y los charcos de pintura.'], ['🪙', 'Recoge monedas; si te sales de la carretera, vas más despacio.']],
    camara: 'Las dos manos a la vista, como si cogieras un volante.', toque: '← → para girar, espacio para saltar. Con el dedo: toca a un lado o arriba para saltar.',
    crear(J) {
      let pos = 0, vel = 0, x = 0, salto = 0, vs = 0, obj = [], prox = 8, giro = 0, sinVol = 0;
      const curva = (z) => Math.sin(z * 0.021) * 0.9 + Math.sin(z * 0.053 + 1) * 0.5;
      const salta = () => { if (salto <= 0.01) { vs = 2.4; J.sfx('boton'); } };
      return {
        paso(dt, E) {
          const v = R.volante(); let s = 0, quiereSaltar = false;
          if (v.ok) { s = v.ang; quiereSaltar = v.arriba; sinVol = 0; }
          else if (E.fuente === 'camara') { sinVol += dt; }
          else { s = (E.teclas.has('ArrowRight') ? 1 : 0) - (E.teclas.has('ArrowLeft') ? 1 : 0); if (E.ptr.down) { if (E.ptr.y < 0.35) quiereSaltar = true; else s = clamp((E.ptr.x - 0.5) * 3, -1, 1); } quiereSaltar = quiereSaltar || E.teclas.has(' '); }
          if (quiereSaltar) salta();
          giro += (s - giro) * Math.min(1, dt * 6);
          const max = 22 + J.nivel * 3; vel += ((Math.abs(x) > 1.05 ? max * 0.45 : max) - vel) * Math.min(1, dt * 0.8);
          pos += vel * dt; x += (giro * 1.6 - curva(pos) * vel * 0.03) * dt; x = clamp(x, -1.6, 1.6);
          if (Math.abs(x) > 1.05) J.sacude(3);
          vs -= 6 * dt; salto = Math.max(0, salto + vs * dt); if (salto === 0) vs = 0;
          while (prox < pos + 90) { prox += J.rnd(5, 11) / Math.min(1.8, J.dif); const t = Math.random(); obj.push({ z: prox, x: J.rnd(-0.75, 0.75), t: t < 0.45 ? 'moneda' : t < 0.7 ? 'piedra' : t < 0.88 ? 'charco' : 'michi' }); }
          obj.forEach((o) => {
            const d = o.z - pos;
            if (!o.hecho && d < 0.6 && d > -0.6 && Math.abs(o.x - x) < 0.24) {
              o.hecho = true;
              if (o.t === 'moneda') J.acierto(20, J.W / 2, J.H * 0.7, '🪙');
              else if (salto > 0.25) J.acierto(30, J.W / 2, J.H * 0.6, '¡Salto!');
              else J.pierde(o.t === 'michi' ? 'Michi se ha cruzado' : o.t === 'charco' ? 'Has patinado en la pintura' : '¡Una piedra!');
            }
          });
          obj = obj.filter((o) => o.z > pos - 2);
          J.puntosMas(vel * dt * 0.4);
        },
        tecla(k) { if (k === ' ') salta(); },
        pinta(g) {
          const W = J.W, H = J.H, hor = H * 0.42, D = 3;
          const gr = g.createLinearGradient(0, 0, 0, hor); gr.addColorStop(0, '#74c0fc'); gr.addColorStop(1, '#ffe8cc'); g.fillStyle = gr; g.fillRect(-40, -40, W + 80, hor + 40);
          g.fillStyle = '#8ce99a'; g.beginPath(); g.moveTo(0, hor); for (let i = 0; i <= 20; i++) g.lineTo(i * W / 20, hor - 30 - 25 * Math.sin(i * 0.9 + pos * 0.004)); g.lineTo(W, hor); g.fill();
          // la carretera, de lejos a cerca
          const N = 80, pts = []; let xc = 0, dx = 0;
          for (let n = 0; n < N; n++) { const z = pos + n, k = D / (n + D); pts.push({ y: hor + (H - hor) * k, w: W * 0.62 * k, cx: W / 2 + (xc - x * 0.62) * W * k, z }); dx += curva(z) * 0.0016; xc += dx; }
          for (let n = N - 1; n > 0; n--) {
            const a = pts[n], b = pts[n - 1], par = Math.floor(a.z / 3) % 2;
            g.fillStyle = par ? '#69db7c' : '#51cf66'; g.fillRect(0, a.y, W, b.y - a.y + 1);
            const quad = (wa, wb, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(a.cx - a.w * wa, a.y); g.lineTo(a.cx + a.w * wa, a.y); g.lineTo(b.cx + b.w * wb, b.y + 1); g.lineTo(b.cx - b.w * wb, b.y + 1); g.fill(); };
            quad(1.12, 1.12, par ? '#ff6b6b' : '#fff'); quad(1, 1, par ? '#adb5bd' : '#a5acb3');
            if (par) quad(0.03, 0.03, '#ffd43b');
          }
          obj.slice().sort((p, q) => q.z - p.z).forEach((o) => {
            const n = o.z - pos; if (n <= 0 || n >= N - 1) return; const p = pts[Math.floor(n)], k = D / (n + D), sz = Math.max(8, 150 * k);
            J.emoji(o.t === 'moneda' ? '🪙' : o.t === 'piedra' ? '🪨' : o.t === 'charco' ? '🎨' : '🐈', p.cx + o.x * p.w, p.y - sz * 0.45, sz);
          });
          const cy = H * 0.86 - salto * 90;
          g.fillStyle = '#0004'; g.beginPath(); g.ellipse(W / 2, H * 0.9, 70 - salto * 10, 14, 0, 0, PI * 2); g.fill();
          g.save(); g.translate(W / 2, cy); g.rotate(giro * 0.12); g.fillStyle = '#e64980'; g.beginPath(); g.roundRect ? g.roundRect(-70, -30, 140, 50, 18) : g.rect(-70, -30, 140, 50); g.fill(); g.restore();
          J.lumi(W / 2, cy - 40, 26);
          // el volante que ven tus manos
          g.save(); g.translate(W / 2, H * 0.62); g.rotate(giro * 0.9); g.strokeStyle = '#ffffffaa'; g.lineWidth = 10; g.beginPath(); g.arc(0, 0, 60, 0, PI * 2); g.stroke(); g.beginPath(); g.moveTo(-60, 0); g.lineTo(60, 0); g.stroke(); g.restore();
          R.txt(g, `${Math.round(vel * 4)} km/h`, W - 300, 90, 28);
          if (sinVol > 0.6) R.pista(g, J, '✋✋ Pon las dos manos delante, como en un volante');
        },
      };
    },
  });

  /* 🦋 Pintura en espejo: cada mano pinta una mitad, a la vez */
  const FIGURAS = {
    'Mariposa': (t) => { const th = PI / 2 + t * PI, r = Math.exp(Math.sin(th)) - 2 * Math.cos(4 * th) + Math.pow(Math.sin((2 * th - PI) / 24), 5); return { x: r * Math.cos(th), y: -r * Math.sin(th) }; },
    'Corazón': (t) => { const a = PI + t * PI; return { x: 16 * Math.pow(Math.sin(a), 3), y: -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) }; },
    'Jarrón': (t) => { const y = -1 + 2 * t; return { x: -(0.35 + 0.28 * Math.sin((y + 1) * 2.6) + (y > 0.85 ? (y - 0.85) * 2 : 0)), y }; },
    'Estrella': (t) => {
      const f = t * 10, k = Math.min(9, Math.floor(f)), u = f - k;
      const v = (j) => { const a = -PI / 2 - j * PI / 10, r = j % 2 ? 0.45 : 1; return { x: Math.cos(a) * r, y: Math.sin(a) * r }; };
      const A = v(k), B = v(k + 1); return { x: A.x + (B.x - A.x) * u, y: A.y + (B.y - A.y) * u };
    },
    'Cara de Michi': (t) => { const a = PI / 2 + t * PI; let r = 1; const d = Math.abs(a - PI * 0.75); if (d < 0.25) r = 1 + (0.25 - d) * 2.4; return { x: Math.cos(a) * r * 1.1, y: -Math.sin(a) * r }; },
  };
  const muestras = (f) => {
    const raw = []; for (let i = 0; i <= 220; i++) raw.push(f(i / 220));
    const xs = raw.map((p) => p.x), ys = raw.map((p) => p.y), minx = Math.min(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
    const esc = 0.62 / Math.max(maxy - miny, -minx * 1.6, 1e-3);
    const out = []; let ult = null;
    raw.forEach((p) => { const q = { x: 0.5 + p.x * esc * 0.62, y: 0.2 + (p.y - miny) * esc }; if (!ult || Math.hypot(q.x - ult.x, q.y - ult.y) > 0.018) { out.push(q); ult = q; } });
    return out.map((p) => ({ x: Math.min(0.5, p.x), y: p.y, i: false, d: false }));
  };
  LJ.def('r_espejo', {
    control: ['mano'], vidas: 3, monedaCada: 60, nivelCada: 500, cursor: false, musica: { bpm: 90, raiz: 262, escala: [0, 2, 4, 7, 9] },
    reglas: [['✋', 'Tu mano izquierda pinta la mitad izquierda; la derecha, la mitad derecha. ¡A la vez!'], ['⚖️', 'Si una mano se adelanta mucho, la pintura deja de salir hasta que la otra la alcance.'], ['🫧', 'Pintar fuera de la línea hace manchas.']],
    camara: 'Las dos manos a la vista, con el dedo índice hacia arriba: las puntas de tus dedos son los pinceles.', toque: 'Pinta con el dedo o el ratón pulsado: el espejo copia tu trazo (más fácil).',
    crear(J) {
      let fig = '', pts = [], t = 0, tMax = 0, manchas = 0, cdM = 0, ult = [], hechas = 0;
      const nueva = () => { const ks = Object.keys(FIGURAS); fig = ks[hechas % ks.length]; pts = muestras(FIGURAS[fig]); tMax = t = Math.max(14, 28 - J.nivel * 2); manchas = 0; };
      nueva();
      const pct = (lado) => pts.filter((p) => p[lado]).length / pts.length;
      const pinta = (bx, by, lado) => {
        const otro = lado === 'i' ? 'd' : 'i', yo = pct(lado), el = pct(otro), x = lado === 'i' ? bx : 1 - bx;
        let toco = false;
        pts.forEach((p) => { if (Math.hypot((p.x - x) * J.W / J.H, p.y - by) < 0.035) { toco = true; if (!p[lado] && yo < el + 0.22) { p[lado] = true; J.puntosMas(1); } } });
        if (!toco && pts.every((p) => Math.hypot((p.x - x) * J.W / J.H, p.y - by) > 0.08) && cdM <= 0) { manchas++; cdM = 0.4; J.fallo(); ult.push({ x: bx, y: by, t: 2 }); }
      };
      return {
        paso(dt, E) {
          t -= dt; cdM -= dt; ult.forEach((u) => { u.t -= dt; }); ult = ult.filter((u) => u.t > 0);
          if (E.fuente === 'camara') { const [a, b] = dosManos(); if (a && a.x < 0.55) pinta(a.x, a.y, 'i'); if (b && b.x > 0.45) pinta(b.x, b.y, 'd'); }
          else if (E.ptr.down) { const px = E.ptr.x < 0.5 ? E.ptr.x : 1 - E.ptr.x; pinta(px, E.ptr.y, 'i'); pinta(1 - px, E.ptr.y, 'd'); }
          if (pct('i') >= 0.86 && pct('d') >= 0.86) {
            hechas++; J.acierto(Math.max(60, 220 + Math.round(t * 12) - manchas * 15), J.W / 2, J.H * 0.3, `🦋 ¡${fig}!`); J.confeti(J.W / 2, J.H * 0.4, 40); nueva();
          } else if (t <= 0) { J.pierde('La pintura se ha secado'); hechas++; nueva(); }
        },
        pinta(g) {
          const W = J.W, H = J.H; J.fondo('#fff4e6', '#ffe8cc');
          g.fillStyle = '#e9ecef'; g.fillRect(W / 2 - 2, 0, 4, H);
          const dib = (lado, col) => pts.forEach((p) => { const x = lado === 'i' ? p.x : 1 - p.x; g.fillStyle = p[lado] ? col : '#adb5bd'; g.beginPath(); g.arc(x * W, p.y * H, p[lado] ? 9 : 4, 0, PI * 2); g.fill(); });
          dib('i', '#845ef7'); dib('d', '#f06595');
          ult.forEach((u) => { g.globalAlpha = Math.min(1, u.t); J.emoji('🫧', u.x * W, u.y * H, 26); g.globalAlpha = 1; });
          const [a, b] = dosManos();
          [[a, '#845ef7'], [b, '#f06595']].forEach(([m, c]) => { if (!m) return; g.strokeStyle = c; g.lineWidth = 4; g.beginPath(); g.arc(m.x * W, m.y * H, 16, 0, PI * 2); g.stroke(); });
          R.txt(g, `${fig} · ${Math.ceil(t)} s`, W / 2, 100, 30, '#343a40');
          R.barra(g, W / 2 - 230, 126, 200, 14, pct('i'), '#845ef7'); R.barra(g, W / 2 + 30, 126, 200, 14, pct('d'), '#f06595');
          if (Math.abs(pct('i') - pct('d')) > 0.18) R.txt(g, '⚖️ ¡La otra mano se ha quedado atrás!', W / 2, H - 120, 26, '#e8590c');
          if (J.E.fuente === 'camara' && (!a || !b)) R.pista(g, J, '✋✋ Necesito ver las dos manos');
        },
      };
    },
  });

  /* 💃 Coreografía: las siluetas llegan al ritmo; ponte en su postura cuando lleguen a la línea */
  LJ.def('r_coreo', {
    control: ['pose'], vidas: 3, monedaCada: 70, nivelCada: 600, cursor: false, musica: { bpm: 100, raiz: 220, escala: [0, 3, 5, 7, 10], cancion: true },
    reglas: [['🎵', 'Las bailarinas de luz bajan al ritmo de la música.'], ['🧍', 'Cuando una llega a la línea dorada, tienes que estar en su postura.'], ['⚡', 'Si fallas varias, se acaba la energía y pierdes una vida.']],
    camara: 'De pie, con los brazos a la vista. Cambia de postura justo en el golpe de la música.', toque: 'Toca (o pulsa 1-4) la carta de la postura justo cuando la silueta llega a la línea.',
    crear(J) {
      R.reset();
      let ini = false, cola = [], prox = 4, energia = 1, rects = [], opciones = [], msg = '', msgT = 0;
      const pool = () => (J.nivel >= 3 ? R.FACILES.concat(['estrella', 'piensa', 'arquero', 'tetera']) : R.FACILES);
      const ent = () => (J.nivel >= 5 ? 2 : J.nivel >= 2 ? 3 : 4);
      const juzga = (q, s) => {
        q.hecho = true;
        if (s >= 0.78) { J.acierto(100, J.W / 2, J.H * 0.62, '¡Perfecto!'); energia = Math.min(1, energia + 0.08); msg = '✨ ¡PERFECTO!'; }
        else if (s >= 0.6) { J.acierto(50, J.W / 2, J.H * 0.62, '¡Bien!'); msg = '👍 ¡Bien!'; }
        else { J.fallo(); energia -= 0.2; msg = '❌ Fallo'; if (energia <= 0) { J.pierde('Te has quedado sin energía'); energia = 0.6; } }
        msgT = 0.7;
      };
      return {
        paso(dt) {
          if (!ini) { ini = true; R.calibra(); }
          msgT -= dt;
          const tm = J.tiempoMusica() - J.retardo(), b = J.beat();
          while (prox * b < tm + 4 * b) { cola.push({ tb: prox * b, id: J.elige(pool()), max: 0 }); prox += ent(); }
          const vigente = cola.find((q) => !q.hecho && q.tb - tm < 0.5);
          if (vigente && !opciones.includes(vigente.id)) opciones = baraja([vigente.id].concat(baraja(pool().filter((x) => x !== vigente.id)).slice(0, 3)));
          const B = R.cuerpo();
          cola.forEach((q) => {
            if (q.hecho) return;
            const d = tm - q.tb;
            if (B && d > -0.3 && d < 0.4) q.max = Math.max(q.max, R.compara(B, R.POSES[q.id]));
            if (d >= 0.4) juzga(q, q.max);
          });
          if (!B && vigente) { const i = R.toqueEn(J, rects); if (i >= 0) { const d = tm - vigente.tb; juzga(vigente, opciones[i] === vigente.id ? (Math.abs(d) < 0.3 ? 1 : 0.65) : 0); } }
          cola = cola.filter((q) => tm - q.tb < 1.2);
        },
        tecla(k) { const i = tecla2i(k); if (i < 0 || i > 3 || R.cuerpo()) return; const tm = J.tiempoMusica() - J.retardo(), q = cola.find((x) => !x.hecho && Math.abs(tm - x.tb) < 0.6); if (q) juzga(q, opciones[i] === q.id ? (Math.abs(tm - q.tb) < 0.3 ? 1 : 0.65) : 0); },
        pinta(g) {
          const W = J.W, H = J.H, tm = J.tiempoMusica() - J.retardo(), b = J.beat(), pulso = 1 - ((tm / b) % 1);
          J.fondo('#1a0b2e', '#3d1466');
          for (let i = 0; i < 6; i++) { g.fillStyle = `hsla(${(i * 60 + tm * 40) % 360},90%,60%,${0.08 + pulso * 0.06})`; g.beginPath(); g.moveTo(W / 2, -20); g.lineTo(W * (i / 5) - 100, H); g.lineTo(W * (i / 5) + 100, H); g.fill(); }
          const ly = H * 0.62; g.strokeStyle = '#ffd43b'; g.lineWidth = 6 + pulso * 6; g.beginPath(); g.moveTo(W * 0.2, ly); g.lineTo(W * 0.8, ly); g.stroke();
          cola.forEach((q) => {
            if (q.hecho && tm - q.tb > 0.4) return; const d = q.tb - tm, k = clamp(1 - d / (4 * b), 0, 1.15), y = H * 0.12 + (ly - H * 0.12) * k, hh = H * (0.12 + 0.36 * k);
            R.silueta(g, W / 2, y - hh * 0.4, hh, R.POSES[q.id], { color: q.hecho ? '#69db7c' : '#fff', brilloColor: '#f783ac', alpha: 0.35 + 0.65 * k });
          });
          const B = R.cuerpo(); if (B) R.silueta(g, W * 0.16, H * 0.5, H * 0.32, R.deCuerpo(B), { color: '#66d9e8', brillo: false, alpha: 0.8 });
          R.txt(g, 'Tú', W * 0.16, H * 0.3, 22, '#66d9e8');
          R.barra(g, W - 300, 110, 220, 16, energia, energia < 0.3 ? '#ff6b6b' : '#69db7c'); R.txt(g, '⚡', W - 320, 118, 22);
          if (msgT > 0) R.txt(g, msg, W / 2, H * 0.72, 40, '#ffe066');
          if (!B) rects = R.cartas(g, J, opciones.length ? opciones : pool().slice(0, 4));
        },
      };
    },
  });

  /* 👩‍🍳 Chef ambidiestro: la izquierda voltea las tortitas, la derecha corta las verduras */
  LJ.def('r_chef', {
    control: ['mano'], vidas: 3, monedaCada: 70, nivelCada: 600, cursor: false, musica: { bpm: 118, raiz: 247 },
    reglas: [['🥞', 'Mano izquierda: la sartén. Dale un golpe hacia arriba para voltear la tortita cuando esté dorada.'], ['🔪', 'Mano derecha: baja la mano de golpe sobre la tabla para cortar las verduras.'], ['🐱', 'Michi espera su pedido: si se acaba el tiempo, se va enfadado.']],
    camara: 'Las dos manos delante de la cámara: la izquierda a tu izquierda, la derecha a tu derecha.', toque: 'Toca la mitad izquierda (o A) para voltear y la derecha (o K) para cortar.',
    crear(J) {
      let tort = { c: [0, 0], lado: 0, hechas: 0 }, veg = null, pedido = null, panY = 0.6, cuchY = 0.5, dTort = 0, dVeg = 0, msg = '', msgT = 0;
      const VEG = ['🥕', '🥒', '🍆', '🫑', '🧅', '🍅'];
      const nuevoPedido = () => { pedido = { t: Math.max(18, 34 - J.nivel * 2), tort: 1 + (J.nivel >= 3 ? 1 : 0), veg: 2 + Math.min(3, Math.floor(J.nivel / 2)) }; dTort = 0; dVeg = 0; };
      const nuevaVeg = () => { veg = { e: J.elige(VEG), cortes: 0, n: J.rndi(3, 4 + Math.min(3, J.nivel)), x: 1.05 }; };
      nuevoPedido(); nuevaVeg();
      const di = (s) => { msg = s; msgT = 1; };
      const voltea = () => {
        const c = tort.c[tort.lado];
        if (c < 0.55) { J.fallo(); di('¡Aún está cruda!'); return; }
        if (c > 1) return;
        J.acierto(40, J.W * 0.25, J.H * 0.45, '🥞 ¡Vuelta!'); J.sfx('golpe_suave');
        if (tort.lado === 1) { dTort++; tort = { c: [0, 0], lado: 0 }; J.acierto(60, J.W * 0.25, J.H * 0.4, '🥞 ¡Lista!'); } else tort.lado = 1;
      };
      const corta = () => { if (!veg || veg.x > 0.92 || veg.x < 0.55) return; veg.cortes++; J.sfx('golpe'); J.particulas(veg.x * J.W, J.H * 0.6, { n: 6, color: '#8ce99a', vel: 200, vida: 0.4 }); if (veg.cortes >= veg.n) { dVeg++; J.acierto(50, veg.x * J.W, J.H * 0.5, `${veg.e} ¡Cortada!`); nuevaVeg(); } };
      return {
        paso(dt, E) {
          msgT -= dt;
          tort.c[tort.lado] += dt * 0.13 * J.dif;
          if (tort.c[tort.lado] > 1.05) { J.fallo(); di('🔥 ¡Se ha quemado!'); tort = { c: [0, 0], lado: 0 }; }
          if (veg) { veg.x -= dt * 0.05 * J.dif; if (veg.x < 0.52) { J.fallo(); di(`${veg.e} se ha caído de la tabla`); nuevaVeg(); } }
          if (E.fuente === 'camara') {
            const [a, b] = dosManos();
            if (a) { panY = a.py; if (a.vy < -1.5 && (this._fa || 0) <= 0) { voltea(); this._fa = 0.45; } }
            if (b) { cuchY = b.py; if (b.vy > 1.7 && (this._fb || 0) <= 0) { corta(); this._fb = 0.22; } }
            this._fa = (this._fa || 0) - dt; this._fb = (this._fb || 0) - dt;
          } else R.toques(J).forEach((p) => (p.x < J.W / 2 ? voltea() : corta()));
          pedido.t -= dt;
          if (dTort >= pedido.tort && dVeg >= pedido.veg) { J.acierto(200 + Math.round(pedido.t * 8), J.W / 2, J.H * 0.25, '😻 ¡Pedido servido!'); J.confeti(J.W / 2, J.H * 0.25, 30); nuevoPedido(); }
          else if (pedido.t <= 0) { J.pierde('Michi se ha ido enfadado'); nuevoPedido(); }
        },
        tecla(k) { if (k === 'a') voltea(); if (k === 'k') corta(); },
        pinta(g) {
          const W = J.W, H = J.H; J.fondo('#fff3bf', '#ffd8a8');
          g.fillStyle = '#868e96'; g.fillRect(0, H * 0.74, W, H * 0.26);
          // sartén
          const px = W * 0.25, py = clamp(panY, 0.3, 0.8) * H, c = tort.c[tort.lado];
          g.fillStyle = '#343a40'; g.beginPath(); g.ellipse(px, py, 110, 34, 0, 0, PI * 2); g.fill(); g.fillRect(px - 210, py - 8, 110, 16);
          g.fillStyle = `hsl(${40 - Math.min(1, c) * 20},${60 + c * 20}%,${80 - Math.min(1.1, c) * 45}%)`; g.beginPath(); g.ellipse(px, py - 10, 80, 22, 0, 0, PI * 2); g.fill();
          R.barra(g, px - 90, py + 50, 180, 14, c, c > 0.55 && c < 1 ? '#ffd43b' : c >= 1 ? '#e03131' : '#adb5bd'); g.fillStyle = '#ffffff80'; g.fillRect(px - 90 + 180 * 0.55, py + 50, 180 * 0.45, 3);
          R.txt(g, tort.lado ? 'cara B' : 'cara A', px, py + 82, 18, '#495057');
          // tabla y verdura
          g.fillStyle = '#c0895a'; g.fillRect(W * 0.55, H * 0.62, W * 0.38, H * 0.12);
          if (veg) { J.emoji(veg.e, veg.x * W, H * 0.6, 80); for (let i = 0; i < veg.cortes; i++) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(veg.x * W - 30 + i * 12, H * 0.56); g.lineTo(veg.x * W - 30 + i * 12, H * 0.66); g.stroke(); } R.txt(g, `${veg.cortes}/${veg.n}`, veg.x * W, H * 0.5, 22, '#495057'); }
          J.emoji('🔪', W * 0.74, clamp(cuchY, 0.2, 0.7) * H, 70);
          // pedido de Michi
          J.michi(W * 0.5, H * 0.16, 30); g.fillStyle = '#fff'; g.fillRect(W * 0.5 + 50, H * 0.08, 210, 84); g.strokeStyle = '#adb5bd'; g.strokeRect(W * 0.5 + 50, H * 0.08, 210, 84);
          R.txt(g, `🥞 ${dTort}/${pedido.tort}   🥗 ${dVeg}/${pedido.veg}`, W * 0.5 + 155, H * 0.08 + 28, 20, '#212529');
          R.barra(g, W * 0.5 + 62, H * 0.08 + 56, 186, 12, pedido.t / Math.max(18, 34 - J.nivel * 2), pedido.t < 6 ? '#ff6b6b' : '#69db7c');
          if (msgT > 0) R.txt(g, msg, W / 2, H * 0.4, 30, '#e8590c');
        },
      };
    },
  });

  /* 🧑‍🌾 El huerto: dos regaderas con pellizco, palmada para los bichos */
  LJ.def('r_huerto', {
    control: ['mano'], vidas: 3, monedaCada: 60, nivelCada: 500, cursor: false, musica: { bpm: 100, raiz: 294, escala: [0, 2, 4, 7, 9] },
    reglas: [['🤏', 'Cada mano lleva una regadera: pellizca (índice y pulgar) para regar la maceta de debajo.'], ['👏', 'Da una palmada para espantar a todos los bichos de Michi.'], ['💧', 'Ni secas ni ahogadas: mantén el agua en la franja verde.']],
    camara: 'Las dos manos delante; junta índice y pulgar para regar y da palmadas de verdad.', toque: 'El dedo o el ratón lleva la regadera (pulsado = riega). Espacio = palmada.',
    crear(J) {
      const ms = [0.14, 0.32, 0.5, 0.68, 0.86].map((x) => ({ x, agua: 0.6, flor: 0 }));
      let bichos = [], sp = 4, crece = 0, cdP = 0, onda = 0;
      const palmada = () => { if (cdP > 0) return; cdP = 0.9; onda = 1; J.sfx('golpe'); const n = bichos.length; if (n) { J.acierto(15 * n, J.W / 2, J.H * 0.4, `👏 ¡${n} bicho${n > 1 ? 's' : ''} fuera!`); bichos.forEach((b) => { b.huye = true; }); } };
      return {
        paso(dt, E) {
          cdP -= dt; onda = Math.max(0, onda - dt * 2);
          const regaderas = [];
          if (E.fuente === 'camara') { R.manos().slice(0, 2).forEach((m) => regaderas.push({ x: m.px, riega: m.pinza })); if (R.palmada(null, dt)) palmada(); }
          else regaderas.push({ x: E.ptr.x, riega: E.ptr.down });
          this._reg = regaderas;
          ms.forEach((m) => {
            m.agua -= dt * 0.04 * J.dif;
            if (regaderas.some((r) => r.riega && Math.abs(r.x - m.x) < 0.07)) m.agua += dt * 0.45;
            if (m.agua > 1.12) { m.agua = 0.75; J.fallo(); J.texto(m.x * J.W, J.H * 0.6, '💦 ¡Demasiada agua!', { color: '#74c0fc' }); }
            if (m.agua <= 0) { m.agua = 0.5; m.flor = 0; J.pierde('Una planta se ha secado'); }
          });
          crece += dt; if (crece > 3) { crece = 0; const bien = ms.filter((m) => m.agua > 0.35 && m.agua < 1); bien.forEach((m) => { m.flor = Math.min(3, m.flor + 0.25); }); if (bien.length) J.acierto(6 * bien.length, J.W / 2, J.H * 0.3, `🌱 +${bien.length}`); }
          sp -= dt;
          if (sp <= 0) { sp = J.rnd(2, 4) / J.dif; const izq = Math.random() < 0.5; bichos.push({ x: izq ? -0.05 : 1.05, v: (izq ? 1 : -1) * J.rnd(0.05, 0.09) * J.dif, e: J.elige(['🐛', '🐌', '🐜', '🪲']) }); }
          bichos.forEach((b) => {
            if (b.huye) { b.x -= b.v * dt * 6; return; }
            b.x += b.v * dt;
            const m = ms.find((q) => Math.abs(q.x - b.x) < 0.02);
            if (m) { b.huye = true; m.flor = 0; m.agua = Math.min(m.agua, 0.5); J.pierde('Un bicho se ha comido una planta'); }
          });
          bichos = bichos.filter((b) => b.x > -0.1 && b.x < 1.1);
        },
        tecla(k) { if (k === ' ') palmada(); },
        pinta(g) {
          const W = J.W, H = J.H; J.fondo('#d0ebff', '#e6fcf5');
          g.fillStyle = '#8d5524'; g.fillRect(0, H * 0.8, W, H * 0.2);
          ms.forEach((m) => { J.emoji(m.flor >= 3 ? '🌻' : m.flor >= 1.5 ? '🌷' : m.agua < 0.2 ? '🥀' : '🌱', m.x * W, H * 0.7, 60 + m.flor * 10); J.emoji('🪴', m.x * W, H * 0.8, 50); R.barra(g, m.x * W - 36, H * 0.86, 72, 10, m.agua / 1.12, m.agua > 1 ? '#e8590c' : m.agua < 0.35 ? '#ff6b6b' : '#4dabf7'); g.fillStyle = '#69db7c'; g.fillRect(m.x * W - 36 + 72 * 0.31, H * 0.86 + 11, 72 * 0.58, 3); });
          bichos.forEach((b) => J.emoji(b.e, b.x * W, H * 0.79, 34, 0, b.huye ? 0.5 : 1));
          (this._reg || []).forEach((r) => { J.emoji('🚿', r.x * W, H * 0.3, 60); if (r.riega) { g.fillStyle = '#74c0fcaa'; for (let i = 0; i < 8; i++) g.fillRect(r.x * W - 20 + (i * 6), H * 0.34 + ((J.t * 400 + i * 37) % (H * 0.3)), 3, 12); } });
          if (onda > 0) { g.strokeStyle = `rgba(255,212,59,${onda})`; g.lineWidth = 8; g.beginPath(); g.arc(W / 2, H * 0.6, (1 - onda) * W * 0.6, 0, PI * 2); g.stroke(); }
          if (J.E.fuente === 'camara' && !R.manos().length) R.pista(g, J, '✋ Pon las manos delante de la cámara');
        },
      };
    },
  });

  /* 🧽 Limpieza total: estírate para las telarañas, agáchate para los juguetes, barre a los lados */
  LJ.def('r_limpieza', {
    control: ['pose'], vidas: 3, monedaCada: 60, nivelCada: 500, cursor: false, musica: { bpm: 112, raiz: 247 },
    reglas: [['🕸️', 'Telarañas arriba: estira el brazo por encima de la cabeza justo debajo.'], ['🧸', 'Juguetes en el suelo: agáchate con una mano cerca.'], ['🌫️', 'Polvo a los lados: barre moviendo el brazo deprisa de lado a lado.'], ['😴', 'Si el desorden se llena, Lumi se despierta.']],
    camara: 'De pie, a 2 metros, que se te vea de la cabeza a las rodillas.', toque: 'Toca las telarañas; para los juguetes mantén ↓ (o S) y tócalos; el polvo, frótalo con el dedo pulsado.',
    crear(J) {
      R.reset();
      let ini = false, tareas = [], sp = 1, desorden = 0, manos = [];
      const nueva = () => { const t = J.elige(['alto', 'bajo', 'lado']); tareas.push({ t, x: t === 'lado' ? J.elige([J.rnd(0.06, 0.2), J.rnd(0.8, 0.94)]) : J.rnd(0.12, 0.88), y: t === 'alto' ? 0.14 : t === 'bajo' ? 0.86 : 0.5, vida: Math.max(5, 10 - J.nivel * 0.6), p: 0, e: t === 'alto' ? '🕸️' : t === 'bajo' ? J.elige(['🧸', '🧦', '🎈', '📚']) : '🌫️' }); };
      const sx = (x) => clamp(0.5 + (x - 0.5) * 1.5, 0, 1);
      return {
        paso(dt, E) {
          if (!ini) { ini = true; R.calibra(); }
          sp -= dt; if (sp <= 0 && tareas.length < 3 + Math.floor(J.nivel / 2)) { sp = Math.max(1, 3.2 - J.nivel * 0.25); nueva(); }
          const B = R.cuerpo(); manos = [];
          if (B) [[B.mi, B.vel.i, B.sobreCabeza.i], [B.md, B.vel.d, B.sobreCabeza.d]].forEach(([m, v, alto]) => { if (m.v > 0.4) manos.push({ x: sx(m.x), y: m.y, vx: v.x, alto }); });
          const agachado = B ? B.baja > 0.35 : (E.teclas.has('s') || E.teclas.has('ArrowDown'));
          tareas.forEach((t) => {
            t.vida -= dt; let hace = false;
            if (B) {
              if (t.t === 'alto') hace = manos.some((m) => m.alto && Math.abs(m.x - t.x) < 0.1);
              else if (t.t === 'bajo') hace = agachado && manos.some((m) => Math.abs(m.x - t.x) < 0.12);
              else hace = manos.some((m) => Math.abs(m.x - t.x) < 0.14 && Math.abs(m.vx) > 1.1);
            } else if (E.ptr.down && Math.hypot(E.ptr.x - t.x, E.ptr.y - t.y) < 0.09) {
              hace = t.t === 'alto' || (t.t === 'bajo' && agachado) || (t.t === 'lado' && Math.abs(E.ptr.x - (t.px == null ? E.ptr.x : t.px)) > 0.004);
              t.px = E.ptr.x;
            }
            t.p += hace ? dt / (t.t === 'lado' ? 1.1 : t.t === 'bajo' ? 0.5 : 0.7) : 0;
            if (t.p >= 1) { t.fin = true; J.acierto(60, t.x * J.W, t.y * J.H, '✨ ¡Limpio!'); J.particulas(t.x * J.W, t.y * J.H, { n: 14, color: ['#fff', '#ffe066'] }); }
            else if (t.vida <= 0) { t.fin = true; desorden += 0.26; J.fallo(); if (desorden >= 1) { J.pierde('Lumi se ha despertado con el desorden'); desorden = 0.3; } }
          });
          tareas = tareas.filter((t) => !t.fin);
          desorden = Math.max(0, desorden - dt * 0.01);
        },
        pinta(g) {
          const W = J.W, H = J.H; J.fondo('#fff9db', '#f1f3f5');
          g.fillStyle = '#e9d8a6'; g.fillRect(0, H * 0.78, W, H * 0.22);
          J.lumi(W * 0.06 + 40, H * 0.7, 26, { dormido: true }); R.txt(g, 'z z z', W * 0.06 + 80, H * 0.6, 20, '#868e96');
          tareas.forEach((t) => { J.emoji(t.e, t.x * W, t.y * H, 64, 0, 0.5 + 0.5 * Math.min(1, t.vida / 3)); R.anillo(g, t.x * W, t.y * H, 46, t.p, '#69db7c', 6); R.txt(g, t.t === 'alto' ? '🙋' : t.t === 'bajo' ? '🙇' : '↔️', t.x * W, t.y * H + (t.t === 'alto' ? 60 : -60), 22); });
          manos.forEach((m) => J.emoji('🧤', m.x * W, clamp(m.y, 0, 1) * H, 44));
          R.txt(g, 'Desorden', W / 2 - 140, 110, 20, '#495057', 'right'); R.barra(g, W / 2 - 130, 102, 260, 16, desorden, desorden > 0.7 ? '#e03131' : '#fab005');
          if (R.conCamara() && !R.cuerpo()) R.pista(g, J, '👀 Aléjate: necesito verte el cuerpo');
        },
      };
    },
  });

  /* 🏃 Maratón de estaciones: un ejercicio por estación, contado por la cámara */
  const ESTACIONES = [
    { id: 'inv', n: '⛄ Invierno: bolas de nieve', h: 'Sentadillas: baja y sube', e: '⛄', fondo: ['#d0ebff', '#f8f9fa'] },
    { id: 'pri', n: '🌷 Primavera: haz crecer las flores', h: 'Sube los dos brazos por encima de la cabeza y bájalos', e: '🌷', fondo: ['#d3f9d8', '#fff0f6'] },
    { id: 'ver', n: '🏖️ Verano: salta las olas', h: 'Da saltitos (o ponte de puntillas y baja)', e: '🌊', fondo: ['#99e9f2', '#fff3bf'] },
    { id: 'oto', n: '🍂 Otoño: sacude el árbol', h: 'Inclínate a un lado y al otro', e: '🍂', fondo: ['#ffe8cc', '#ffd8a8'] },
  ];
  LJ.def('r_maraton', {
    control: ['pose'], vidas: 3, monedaCada: 60, nivelCada: 600, cursor: false, musica: { bpm: 128, raiz: 220 },
    reglas: [['📅', 'Cuatro estaciones, un ejercicio en cada una. La cámara cuenta tus repeticiones.'], ['🎯', 'Llega a la meta antes de que acabe el tiempo de la estación.'], ['🐱', 'Si no llegas, gana Michi y pierdes una vida.']],
    camara: 'De pie, a 2 metros, con espacio a tu alrededor. Haz los ejercicios con calma y bien.', toque: 'Alterna ↑ y ↓ (o ← y → en otoño) para contar cada repetición.',
    crear(J) {
      R.reset();
      const mes = new Date().getMonth(), ini0 = mes === 11 || mes < 2 ? 0 : mes < 5 ? 1 : mes < 8 ? 2 : 3;
      let ini = false, k = 0, n = 0, meta = 0, t = 0, tMax = 0, ultT = '', vueltas = 0, anim = 0;
      const est = () => ESTACIONES[(ini0 + k) % 4];
      const empieza = () => { n = 0; meta = 8 + Math.min(8, J.nivel + vueltas * 2); tMax = t = 32; R.ciclos = {}; ultT = ''; J.banner(est().e, est().n); J.anuncia(est().n + '. ' + est().h); };
      const rep = () => { n++; anim = 0.4; R.nota(n); J.acierto(20, J.W / 2, J.H * 0.4, `${n}/${meta}`); if (n >= meta) { J.acierto(200 + Math.round(t * 10), J.W / 2, J.H * 0.3, '🏁 ¡Estación superada!'); J.confeti(J.W / 2, J.H * 0.3, 40); siguiente(); } };
      const siguiente = () => { k++; if (k % 4 === 0) { vueltas++; J.banner('🏆 ¡Vuelta completa!', 'Michi no se lo cree'); } empieza(); };
      empieza();
      return {
        paso(dt) {
          if (!ini) { ini = true; R.calibra(); }
          t -= dt; anim = Math.max(0, anim - dt);
          const B = R.cuerpo();
          if (B) {
            const id = est().id;
            const hecho = id === 'inv' ? R.sentadilla(B)
              : id === 'pri' ? R.ciclo('pri', !B.arriba.i && !B.arriba.d, B.sobreCabeza.i && B.sobreCabeza.d)
                : id === 'ver' ? R.salto(B)
                  : R.ciclo('oto', B.incl < -0.18, B.incl > 0.18);
            if (hecho) rep();
          }
          if (t <= 0) { J.pierde('Michi gana esta estación'); siguiente(); }
        },
        tecla(kk) { if (R.cuerpo()) return; const par = est().id === 'oto' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown']; if (par.includes(kk) && kk !== ultT) { if (ultT) rep(); ultT = kk; } },
        pinta(g) {
          const W = J.W, H = J.H, e = est(); J.fondo(e.fondo[0], e.fondo[1]);
          for (let i = 0; i < 14; i++) J.emoji(e.e, (i * 211 + J.t * 30) % W, (i * 97) % (H * 0.7) + 60, 30, 0, 0.35);
          R.txt(g, e.n, W / 2, 110, 34, '#212529'); R.txt(g, e.h, W / 2, 150, 22, '#495057');
          R.txt(g, `${n} / ${meta}`, W / 2, H * 0.45, 120 + anim * 60, '#e8590c');
          R.barra(g, W / 2 - 200, H * 0.58, 400, 22, n / meta, '#69db7c'); R.barra(g, W / 2 - 200, H * 0.63, 400, 10, t / tMax, t < 8 ? '#ff6b6b' : '#4dabf7');
          J.lumi(W * 0.2, H * 0.72 - anim * 60, 40); J.michi(W * 0.8, H * 0.74, 36, { mira: -1 });
          const B = R.cuerpo(); if (B) R.silueta(g, W * 0.82, H * 0.42, H * 0.3, R.deCuerpo(B), { color: '#4dabf7', brillo: false, alpha: 0.8 });
          ESTACIONES.forEach((s, i) => J.emoji(s.e, W / 2 - 75 + i * 50, H * 0.7, 34, 0, i === (ini0 + k) % 4 ? 1 : 0.35));
          if (R.conCamara() && !B) R.pista(g, J, '👀 Aléjate un poco: necesito verte entero');
        },
      };
    },
  });
})();
