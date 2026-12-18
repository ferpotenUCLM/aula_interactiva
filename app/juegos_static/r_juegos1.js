/* Spec 039 · juegos de la otra hora (1/2): Vigilia, El golpe y Gestalt.
 * Todos tienen su manera sin cámara (dedo, ratón o teclado). Nada sale del ordenador ni se guarda ninguna imagen. */
(function () {
  'use strict';
  const LJ = window.LumiJuegos;
  if (!LJ || !LJ.RX) return;
  const RX = LJ.RX, R = LJ.R, PI = Math.PI, clamp = RX.clamp, E0 = LJ.motor._E;
  const conCam = () => R.conCamara();
  const banco = (k) => { if (k === 'l') RX.bancoAlterna(); };
  /** Un punto del cuerpo (pose) en la pantalla, o null. */
  const ptoCuerpo = (b, i, W, H) => (b && b.P[i] && b.P[i].v > 0.45 ? RX.aPant(b.P[i].x, b.P[i].y, W, H) : null);
  const MUSICA = { bpm: 62, raiz: 110, escala: [0, 1, 5, 7, 8] };

  /* ═══════════════════════════ 👁️ VIGILIA ═══════════════════════════
   * El Ojo de Michi vigila desde el espejo del pasillo. Cerrado: muévete y coge las luces. Abierto: quieto.
   * I Presencia (tu silueta coge las luces) · II Manos (solo con las manos) · III Rostro (mira hacia la luz; cuando el Ojo
   * se abre, cierra los ojos) · IV El imitador (tu sombra de hace 2 s intenta adivinar adónde vas y robarte la luz). */
  LJ.def('vigilia', {
    control: ['pose', 'segmento', 'cara'], vidas: 3, monedaCada: 60, nivelCada: 2000, cursor: false, musica: MUSICA,
    fondo: RX.fondoReglas(),
    reglas: [['👁️', 'Cuando el Ojo de Michi está cerrado, muévete y coge las luces. Cuando se abre… quédate quieto como una estatua.'],
      ['✋', 'Capítulo II: solo valen tus manos. Capítulo III: gira la cabeza hacia la luz y, si el Ojo se abre, cierra los ojos.'],
      ['👥', 'Capítulo IV: tu sombra te copia con 2 segundos de retraso… y luego intenta adivinar adónde vas. Engáñala.']],
    camara: 'De pie, a 1,5–2 m, que se te vea entero. Con buena luz y sin nadie más detrás.',
    toque: 'Mueve el dedo o el ratón para moverte (flechas también). Quieto = no tocar nada. Capítulo III: flechas para mirar y espacio para cerrar los ojos.',
    crear(J) {
      const cog = () => J.perfil() === 'cognitiva';
      let luces = [], meta = 0, cogidas = 0, mira = 0, cierra = 0, culpa = 0, imit = { x: 0.5, robos: 0 }, avisoCam = 0;
      const ojo = { ab: 0, est: 'cerrado', t: 3, abierto: false };
      const cap = RX.capitulos(J, ['Presencia', 'Manos', 'Rostro', 'El imitador'], (i) => {
        luces = []; cogidas = 0; meta = i === 3 ? 5 : 5; imit = { x: 0.5, robos: 0 }; ojo.est = 'cerrado'; ojo.t = 2.5; ojo.ab = 0;
        RX.narra(J, ['👁️ El Ojo duerme… de momento. Coge las luces con tu cuerpo.', '✋ Ahora el Ojo solo deja pasar a las manos.', '🙂 Mira hacia la luz para cogerla. Si el Ojo se abre, cierra los ojos.', '👥 Tu sombra ha aprendido a moverse sola. Llega antes que ella.'][i]);
      });
      const nueva = () => {
        const i = cap.i;
        if (i === 2) { const lado = Math.random() < 0.5 ? -1 : 1; return { x: 0.5 + lado * 0.38, y: 0.42, r: 0.06, lado, hold: 0 }; }
        if (i === 3) return { x: J.rnd(0.12, 0.88), y: 0.78, r: 0.07, hold: 0 };
        return { x: J.rnd(0.12, 0.88), y: i === 1 ? J.rnd(0.12, 0.4) : J.rnd(0.35, 0.85), r: i === 1 ? 0.05 : 0.065, hold: 0 };
      };
      const ojosCerrados = () => {
        if (!conCam()) return E0.teclas.has(' ');
        const r = LJ.motor._Cam.res; const b = r && r.cara && r.cara.b; return !!(b && (b.eyeBlinkLeft || 0) > 0.5 && (b.eyeBlinkRight || 0) > 0.5);
      };
      const inst = {
        _cap: cap,
        tecla: banco,
        paso(dt) {
          cap.paso(dt); if (cap.espera || cap.fin) return;
          const W = J.W, H = J.H, P = RX.presencia(W, H), i = cap.i;
          // el Ojo: cerrado → se abre (aviso) → abierto → se cierra
          ojo.t -= dt;
          if (ojo.t <= 0) {
            if (ojo.est === 'cerrado' && i !== 3) { ojo.est = 'abriendo'; ojo.t = cog() ? 1.6 : 1.0; J.tono(220, 0.45, 'sawtooth', 0.09); J.tono(233, 0.45, 'sawtooth', 0.07); RX.narra(J, '👁️ ¡El Ojo se abre!'); }
            else if (ojo.est === 'abriendo') { ojo.est = 'abierto'; ojo.t = J.rnd(1.8, 3) * (cog() ? 0.8 : 1); culpa = 0; }
            else if (ojo.est === 'abierto') { ojo.est = 'cerrando'; ojo.t = 0.4; J.tono(196, 0.3, 'sine', 0.12); }
            else { ojo.est = 'cerrado'; ojo.t = J.rnd(2.6, 4.6) / Math.sqrt(J.dif) * (cog() ? 1.5 : 1); }
          }
          const objetivo = ojo.est === 'abierto' ? 1 : ojo.est === 'abriendo' ? 0.35 : 0;
          ojo.ab += (objetivo - ojo.ab) * Math.min(1, dt * 7);
          // con el Ojo abierto: quieto (o, en el capítulo III, con los ojos cerrados)
          if (ojo.est === 'abierto') {
            const umbral = (P.fuente === 'toque' ? 0.22 : 0.15) * (cog() ? 1.6 : 1);
            const mal = i === 2 ? !ojosCerrados() : P.e > umbral;
            culpa = mal ? culpa + dt : Math.max(0, culpa - dt * 0.5);
            if (culpa > (i === 2 ? 0.7 : 0.3) && J.invul <= 0) { J.pierde(i === 2 ? 'El Ojo te ha mirado a los ojos' : 'El Ojo te ha visto moverte'); ojo.est = 'cerrando'; ojo.t = 0.4; culpa = 0; }
          }
          // las luces
          while (luces.length < (i === 2 || i === 3 ? 1 : 3)) luces.push(nueva());
          const b = R.cuerpo(), m = RX.mascara();
          luces.forEach((L) => {
            const x = L.x * W, y = L.y * H, rr = L.r * Math.min(W, H) * 1.6;
            let toca = false;
            if (i === 0) toca = m ? RX.silPant(x, y, W, H, m) > 0.5 : Math.hypot(P.x * W - x, P.y * H - y) < rr * 1.4;
            else if (i === 1) {
              if (conCam() && b) toca = [15, 16, 19, 20].some((k) => { const p = ptoCuerpo(b, k, W, H); return p && Math.hypot(p.x - x, p.y - y) < rr; });
              else toca = E0.ptr.down && Math.hypot(E0.ptr.x * W - x, E0.ptr.y * H - y) < rr * 1.3;
            } else if (i === 2) {
              const cx = conCam() && E0.fuente === 'camara' ? E0.cabeza.x : (E0.teclas.has('ArrowLeft') ? -1 : E0.teclas.has('ArrowRight') ? 1 : 0);
              mira = cx; toca = ojo.est === 'cerrado' && Math.sign(cx) === L.lado && Math.abs(cx) > 0.35;
            } else toca = Math.abs(P.x - L.x) < 0.07;
            L.hold = toca ? L.hold + dt : Math.max(0, L.hold - dt);
            if (L.hold >= (i === 2 ? 0.7 : 0.15)) { L.cogida = true; cogidas++; J.acierto(40, x, y, '✨'); J.sfx('moneda'); J.particulas(x, y, { n: 14, color: ['#ffd43b', '#fff3bf'], vel: 240, vida: 0.7, grav: -80 }); }
          });
          luces = luces.filter((L) => !L.cogida);
          // IV: el imitador va a donde cree que irás (tu posición + tu velocidad) y si llega antes a la luz, te la roba
          if (i === 3 && luces[0]) {
            const L = luces[0], pred = clamp(P.x + clamp(P.vx || 0, -1.5, 1.5) * 0.9, 0.05, 0.95);
            const vel = (0.28 + 0.06 * J.dif) * (cog() ? 0.7 : 1);
            imit.x += clamp(pred - imit.x, -vel * dt, vel * dt);
            if (Math.abs(imit.x - L.x) < 0.05 && Math.abs(P.x - L.x) > 0.07) {
              L.cogida = true; luces = []; imit.robos++; J.sfx('golpe_suave');
              if (imit.robos >= 2) { imit.robos = 0; J.pierde('Tu sombra te ha robado la luz'); } else RX.narra(J, '👥 Tu sombra se ha llevado esa luz. Una más y te quita una vida.');
            }
          }
          if (cogidas >= meta) cap.pasa();
          if (conCam() && i === 2 && !(LJ.motor._Cam.res && LJ.motor._Cam.res.cara)) { avisoCam -= dt; if (avisoCam <= 0) { avisoCam = 6; RX.narra(J, '🙂 Mira a la cámara: el Ojo necesita verte la cara.'); } }
        },
        pinta(g) {
          const W = J.W, H = J.H, i = cap.i, m = RX.mascara();
          RX.atmosfera(g, J, { c1: '#04020c', c2: ojo.est === 'abierto' ? '#3a0820' : '#1d1040', cs: '#b197fc', niebla: 0.55, sil: conCam() ? 0.9 : 0,
            luces: luces.map((L) => ({ x: L.x, y: L.y, r: L.r, a: 1, c: '#ffd43b' })).concat([{ x: 0.5, y: 0.13, r: 0.1, a: ojo.ab * 1.2, c: '#ff2d2d' }]) });
          // el espejo y el Ojo
          const ex = W / 2, ey = H * 0.13, er = Math.min(W, H) * 0.06;
          g.save(); g.strokeStyle = '#ffd43b88'; g.lineWidth = 4; g.beginPath(); g.ellipse(ex, ey, er * 2.2, er * 1.6, 0, 0, PI * 2); g.stroke(); g.restore();
          const P = RX.presencia(W, H);
          RX.ojo(g, ex, ey, er, ojo.ab, clamp((P.x - 0.5) * 2, -1, 1), clamp((P.y - 0.5) * 2, -1, 1));
          // tu sombra de hace 2 segundos
          const sombra = conCam() ? RX.mascaraHace(2) : null;
          if (sombra) RX.pintaSilueta(g, sombra, W, H, '#ff2d55', i === 3 ? 0.42 : 0.2, { halo: i === 3 });
          if (i === 3) { const ix = imit.x * W, iy = H * 0.78; RX.luz(g, ix, iy, 70, '#ff2d55', 0.5); J.emoji('👥', ix, iy - 10, 54); }
          if (!conCam()) { const px = P.x * W, py = P.y * H; RX.luz(g, px, py, 60, '#b197fc', 0.55); J.emoji('🧍', px, py, 46); }
          luces.forEach((L) => {
            const x = L.x * W, y = L.y * H, r = L.r * Math.min(W, H);
            RX.luz(g, x, y, r * 2.2, '#ffd43b', 0.7); g.fillStyle = '#fff8dc'; g.beginPath(); g.arc(x, y, r * 0.45, 0, PI * 2); g.fill();
            if (L.hold > 0) R.anillo(g, x, y, r * 0.9, L.hold / (i === 2 ? 0.7 : 0.15), '#ffd43b', 5);
            if (i === 1) J.emoji('✋', x, y + r * 1.3, 26, 0, 0.7);
          });
          if (i === 2) {
            const dir = mira > 0.35 ? '→' : mira < -0.35 ? '←' : '·';
            R.txt(g, `Miras ${dir}`, W / 2, H * 0.62, 26, '#e5dbff');
            if (ojo.est !== 'cerrado') R.txt(g, ojosCerrados() ? '😌 ojos cerrados' : '😳 ¡cierra los ojos!', W / 2, H * 0.7, 30, ojosCerrados() ? '#b2f2bb' : '#ff8787');
          }
          if (ojo.est === 'abriendo') R.txt(g, '👁️ ¡Se abre!', W / 2, H * 0.3, 40, '#ff8787');
          else if (ojo.est === 'abierto' && i !== 2) R.txt(g, '🗿 QUIETO', W / 2, H * 0.3, 44, '#ff6b6b');
          R.txt(g, `${['Presencia', 'Manos', 'Rostro', 'El imitador'][i]} · ${cogidas}/${meta}`, W / 2, H - 32, 22, '#ffe066');
          RX.banco(g, J, 1 / 60);
        },
      };
      return inst;
    },
  });

  /* ═══════════════════════════ 🗝️ EL GOLPE ═══════════════════════════
   * Lo que Michi ha robado de verdad en su historia (solo se lee) está en su cámara acorazada.
   * I Los láseres (chocan con tu silueta real: agáchate o apártate) · II La vitrina (no muevas los pies; estira el brazo)
   * · III Las estatuas (cuando la luz del guardián te alcance, ponte en la postura de la estatua). */
  const botin = () => {
    let lista = [];
    try { const M = JSON.parse(localStorage.getItem('lumi.michi') || 'null'); lista = ((M && M.robados) || []).filter((r) => !r.devuelto).map((r) => ({ i: r.icono || '❔', n: r.nombre || 'algo de Lumi', real: true })); } catch (e) { /* */ }
    const extra = [['🧦', 'un calcetín de Lumi'], ['🍪', 'la última galleta'], ['🔑', 'la llave del desván'], ['🧶', 'el ovillo rojo'], ['📷', 'una foto de Lumi'], ['⭐', 'la pegatina dorada'], ['🖍️', 'el lápiz azul'], ['🎀', 'el lazo de Lumi']].map(([i, n]) => ({ i, n }));
    const vistos = new Set(lista.map((x) => x.n));
    extra.forEach((x) => { if (!vistos.has(x.n)) lista.push(x); });
    return lista;
  };
  LJ.def('golpe', {
    control: ['pose', 'segmento'], vidas: 3, monedaCada: 60, nivelCada: 2000, cursor: false, musica: { bpm: 92, raiz: 98, escala: [0, 3, 5, 6, 7, 10] },
    fondo: RX.fondoReglas(),
    reglas: [['🔴', 'Los láseres chocan con tu silueta de verdad: agáchate, apártate o quédate entre dos rayos.'],
      ['🫙', 'La vitrina tiene un sensor en el suelo: no muevas los pies y estira el brazo hasta lo robado.'],
      ['🗿', 'Cuando la luz del guardián te alcance, ponte en la postura de la estatua y no te muevas.']],
    camara: 'De pie, que se te vea entero (necesitas sitio para agacharte y moverte un paso a cada lado).',
    toque: 'Mueve el dedo o el ratón (o las flechas) para moverte; más abajo = agachado. Vitrina: mantén pulsado sobre el objeto. Estatuas: teclas 1-4 para la postura.',
    crear(J) {
      const B = botin(), cog = () => J.perfil() === 'cognitiva';
      let laser = [], prox = 1.2, pasados = 0, cosa = null, plato = null, guarda = null, recuperado = [], cartas = [], poseSin = null, lista = B.slice();
      const toma = () => { const c = lista.shift() || J.elige(B); return c; };
      const cap = RX.capitulos(J, ['Los láseres', 'La vitrina', 'Las estatuas'], (i) => {
        laser = []; prox = 1.2; pasados = 0; cosa = null; plato = null; guarda = null;
        if (i === 0) RX.narra(J, '🔴 Pasillo de láseres. Lumi vigila desde el conducto del aire.');
        if (i === 1) RX.narra(J, '🫙 La vitrina: no muevas los pies del sensor y estira el brazo.');
        if (i === 2) { RX.narra(J, '🗿 La sala de las estatuas. Cuando la luz te toque, sé una estatua.'); guarda = { x: 0, dir: 1, pose: J.elige(R.FACILES), hold: 0, fuera: 0 }; }
      });
      // ¿te toca el rayo? silueta → huesos del cuerpo → sin cámara, tu «columna» (desde el puntero hasta el suelo)
      const choca = (L, W, H) => {
        const m = RX.mascara();
        if (m) return RX.silLinea(L.x1 * W, L.y1 * H, L.x2 * W, L.y2 * H, W, H, 36, m) > 0.06;
        const b = R.cuerpo();
        if (b && conCam()) {
          const dSeg = (p) => { const ax = L.x1 * W, ay = L.y1 * H, bx = L.x2 * W, by = L.y2 * H, vx = bx - ax, vy = by - ay, t = clamp(((p.x - ax) * vx + (p.y - ay) * vy) / (vx * vx + vy * vy || 1), 0, 1); return Math.hypot(p.x - ax - vx * t, p.y - ay - vy * t); };
          return [0, 11, 12, 13, 14, 15, 16, 23, 24].some((k) => { const p = ptoCuerpo(b, k, W, H); return p && dSeg(p) < Math.min(W, H) * 0.03; });
        }
        const px = E0.ptr.x, py = E0.ptr.y;
        if (L.tipo === 'v') return Math.abs(L.x1 - px) < 0.05;
        return L.y1 > py - 0.04;                  // rayo horizontal: te toca si pasa por debajo de tu cabeza
      };
      const inst = {
        _cap: cap,
        tecla(k) { banco(k); if (cap.i === 2 && /^[1-4]$/.test(k)) poseSin = cartas[+k - 1] || null; },
        paso(dt) {
          cap.paso(dt); if (cap.espera || cap.fin) return;
          const W = J.W, H = J.H, i = cap.i, P = RX.presencia(W, H), b = R.cuerpo();
          if (i === 0) {
            prox -= dt;
            if (prox <= 0) {
              prox = J.rnd(1.6, 2.6) / Math.sqrt(J.dif) * (cog() ? 1.4 : 1);
              const t = Math.random();
              if (t < 0.45) { const y = J.rnd(0.22, 0.42); laser.push({ tipo: 'h', x1: 0, y1: y, x2: 1, y2: y + J.rnd(-0.05, 0.05), t: 0, aviso: 1.1, vida: 1.2 }); }
              else { const x = clamp(P.x + J.rnd(-0.12, 0.12), 0.08, 0.92); laser.push({ tipo: 'v', x1: x, y1: 0, x2: x, y2: 1, t: 0, aviso: 1.3, vida: 1.0 }); }
              J.tono(880, 0.08, 'square', 0.06);
            }
            laser.forEach((L) => {
              L.t += dt;
              if (L.t > L.aviso && !L.malo && choca(L, W, H) && J.invul <= 0) { L.malo = true; J.pierde('¡Alarma! Te ha tocado un láser'); }
              if (L.t > L.aviso + L.vida) { L.fin = true; if (!L.malo) { pasados++; J.acierto(25, W * 0.5, H * 0.85, '✔'); } }
            });
            laser = laser.filter((L) => !L.fin);
            if (pasados >= 8) { const c = toma(); recuperado.push(c); RX.narra(J, `${c.i} Recuperado: ${c.n}.`); cap.pasa(); }
          } else if (i === 1) {
            if (!plato) plato = { x: P.x, dentro: 1 };
            if (!cosa) { const lado = Math.random() < 0.5 ? -1 : 1; cosa = Object.assign(toma(), { x: clamp(plato.x + lado * J.rnd(0.24, 0.32), 0.08, 0.92), y: J.rnd(0.3, 0.55), hold: 0 }); }
            const fuera = conCam() && Math.abs(P.x - plato.x) > 0.14;
            plato.dentro = fuera ? plato.dentro - dt : Math.min(1, plato.dentro + dt);
            if (plato.dentro < 0.4 && J.invul <= 0) { J.pierde('¡El sensor del suelo! Has movido los pies'); plato = { x: P.x, dentro: 1 }; }
            const x = cosa.x * W, y = cosa.y * H, rr = Math.min(W, H) * 0.09;
            let llega = false;
            if (conCam() && b) llega = [15, 16, 19, 20].some((k) => { const p = ptoCuerpo(b, k, W, H); return p && Math.hypot(p.x - x, p.y - y) < rr; });
            else llega = E0.ptr.down && Math.hypot(E0.ptr.x * W - x, E0.ptr.y * H - y) < rr * 1.2;
            cosa.hold = llega ? cosa.hold + dt : Math.max(0, cosa.hold - dt * 0.5);
            if (cosa.hold >= 0.6) { recuperado.push(cosa); J.acierto(60, x, y, cosa.i); J.sfx('moneda'); RX.narra(J, `${cosa.i} Recuperado: ${cosa.n}.`); cosa = null; pasados++; }
            if (pasados >= 3) cap.pasa();
          } else {
            // la luz del guardián barre de lado a lado; donde te alcance, tienes que ser la estatua
            const G = guarda, vel = (0.16 + 0.03 * J.dif) * (cog() ? 0.7 : 1);
            G.x += G.dir * vel * dt; if (G.x > 1.1) { G.dir = -1; G.pose = J.elige(R.FACILES); } if (G.x < -0.1) { G.dir = 1; G.pose = J.elige(R.FACILES); }
            if (G.cartasDe !== G.pose) { G.cartasDe = G.pose; cartas = [G.pose].concat(R.FACILES.filter((p) => p !== G.pose).sort(() => Math.random() - 0.5).slice(0, 3)).sort(() => Math.random() - 0.5); }
            if (!conCam() && inst.rects) { const k = R.toqueEn(J, inst.rects); if (k >= 0) poseSin = cartas[k]; }
            const enLuz = Math.abs(G.x - P.x) < 0.12;
            const s = conCam() && b ? R.compara(b, R.POSES[G.pose]) : (poseSin === G.pose ? 1 : 0);
            if (enLuz) { G.fuera = s >= 0.6 ? Math.max(0, G.fuera - dt) : G.fuera + dt; if (G.fuera > 0.45 && J.invul <= 0) { J.pierde('¡El guardián te ha visto! No eras una estatua'); G.fuera = 0; } }
            else G.fuera = 0;
            if (!cosa) cosa = Object.assign(toma(), { x: J.rnd(0.12, 0.88), y: 0.8, hold: 0 });
            const llega = Math.abs(P.x - cosa.x) < 0.08 && !enLuz;
            cosa.hold = llega ? cosa.hold + dt : Math.max(0, cosa.hold - dt);
            if (cosa.hold >= 0.4) { recuperado.push(cosa); J.acierto(70, cosa.x * W, cosa.y * H, cosa.i); J.sfx('moneda'); RX.narra(J, `${cosa.i} Recuperado: ${cosa.n}.`); cosa = null; pasados++; }
            if (pasados >= 4) { RX.narra(J, '🗝️ Lumi lo guarda todo en su caja. Michi no se va a enterar… o eso cree.'); cap.pasa(); }
          }
        },
        pinta(g) {
          const W = J.W, H = J.H, i = cap.i;
          const luces = laser.filter((L) => L.t > L.aviso).map((L) => ({ x: (L.x1 + L.x2) / 2, y: (L.y1 + L.y2) / 2, r: 0.05, a: 0.8, c: '#ff2d2d' }));
          if (cosa) luces.push({ x: cosa.x, y: cosa.y, r: 0.06, a: 0.9, c: '#ffd43b' });
          if (guarda) luces.push({ x: guarda.x, y: 0.6, r: 0.16, a: 1, c: '#fff3bf' });
          RX.atmosfera(g, J, { c1: '#020409', c2: '#0f1d33', cs: '#66d9e8', niebla: 0.35, sil: conCam() ? 0.85 : 0, luces });
          const P = RX.presencia(W, H);
          if (!conCam()) { const px = E0.ptr.x * W, py = E0.ptr.y * H; g.fillStyle = '#66d9e855'; g.fillRect(px - 0.05 * W, py, 0.1 * W, H - py); J.emoji(py > H * 0.5 ? '🧎' : '🧍', px, py + 20, 50); }
          laser.forEach((L) => {
            const on = L.t > L.aviso;
            g.save(); g.lineCap = 'round'; g.strokeStyle = on ? '#ff2d2d' : '#ff2d2d66'; g.lineWidth = on ? 6 : 2; if (!on) g.setLineDash([10, 10]);
            if (on && !J.quieto()) { g.shadowColor = '#ff2d2d'; g.shadowBlur = 18; }
            g.beginPath(); g.moveTo(L.x1 * W, L.y1 * H); g.lineTo(L.x2 * W, L.y2 * H); g.stroke(); g.restore();
            if (!on) R.txt(g, L.tipo === 'h' ? '⬇ agáchate' : '↔ apártate', L.tipo === 'h' ? W * 0.12 : L.x1 * W, L.tipo === 'h' ? L.y1 * H - 18 : H * 0.12, 20, '#ffa8a8');
          });
          if (i === 1 && plato) {
            const px = plato.x * W; g.save(); g.fillStyle = plato.dentro < 0.8 ? '#ff6b6b55' : '#69db7c44'; g.strokeStyle = '#69db7c'; g.lineWidth = 3;
            g.beginPath(); g.ellipse(px, H * 0.93, 0.14 * W, 18, 0, 0, PI * 2); g.fill(); g.stroke(); g.restore();
            R.txt(g, '👣 sensor', px, H * 0.93, 16, '#d3f9d8');
          }
          if (cosa) {
            const x = cosa.x * W, y = cosa.y * H;
            if (i === 1) { g.save(); g.strokeStyle = '#a5d8ff'; g.lineWidth = 3; g.strokeRect(x - 50, y - 50, 100, 100); g.restore(); }
            J.emoji(cosa.i, x, y, 54); if (cosa.hold > 0) R.anillo(g, x, y, 46, cosa.hold / (i === 1 ? 0.6 : 0.4), '#ffd43b', 5);
            R.txt(g, cosa.n, x, y + 58, 16, '#fff3bf');
          }
          if (guarda) {
            const gx = guarda.x * W; g.save(); g.globalCompositeOperation = 'lighter'; const gr = g.createLinearGradient(gx, 0, gx, H);
            gr.addColorStop(0, '#fff3bf55'); gr.addColorStop(1, '#fff3bf11'); g.fillStyle = gr; g.beginPath(); g.moveTo(gx - 10, 0); g.lineTo(gx + 10, 0); g.lineTo(gx + 0.12 * W, H); g.lineTo(gx - 0.12 * W, H); g.fill(); g.restore();
            J.emoji('🗿', gx, 46, 46);
            const T = R.POSES[guarda.pose];
            R.silueta(g, W - 90, 150, 140, T, { color: '#fff3bf' }); R.txt(g, `${T.e} ${T.n}`, W - 90, 240, 18, '#fff3bf');
            if (Math.abs(guarda.x - P.x) < 0.12) R.txt(g, '🗿 ¡SÉ UNA ESTATUA!', W / 2, H * 0.3, 40, '#ffe066');
            if (!conCam()) inst.rects = R.cartas(g, J, cartas, { marca: cartas.indexOf(poseSin) });
          }
          R.txt(g, `🎒 ${recuperado.map((c) => c.i).join(' ') || '—'}`, W / 2, H - 30, 22, '#ffe066');
          if (i === 0) R.txt(g, `Láseres superados: ${pasados}/8`, W / 2, 80, 22, '#ffa8a8');
          RX.banco(g, J, 1 / 60);
        },
      };
      return inst;
    },
  });

  /* ═══════════════════════════ 🪄 GESTALT ═══════════════════════════
   * El idioma de las manos de Lumi: runas dibujadas con el dedo (pellizca o señala para escribir) y gestos de dos manos.
   * I Runas · II Dos manos (abrir, juntar, ancla: un puño quieto mientras la otra mano escribe) · III Frases (tres
   * palabras en orden: el orden importa) · IV El Borrón Mayor (frases con «girar» la muñeca). */
  const RUNAS = ['circulo', 'triangulo', 'rayo', 'uve', 'cuadrado', 'linea'];
  const GESTOS = { abrir: { e: '↔️', n: 'Abre las manos' }, juntar: { e: '🤲', n: 'Junta las manos' }, girar: { e: '🔄', n: 'Gira la muñeca' } };
  const tokNombre = (t) => (RX.FORMAS[t] ? RX.FORMAS[t].e + ' ' + RX.FORMAS[t].n : GESTOS[t].e + ' ' + GESTOS[t].n);
  LJ.def('gestalt', {
    control: ['mano'], vidas: 3, monedaCada: 60, nivelCada: 2000, cursor: true, musica: { bpm: 76, raiz: 147, escala: [0, 2, 3, 7, 9] },
    fondo: RX.fondoReglas(),
    reglas: [['✍️', 'Pellizca (o señala con el índice) y dibuja en el aire la runa de cada borrón para deshacerlo.'],
      ['🤲', 'Con dos manos: sepáralas para «abrir», júntalas para «juntar», o deja un puño quieto mientras la otra escribe.'],
      ['📜', 'Las frases son varias palabras seguidas, en orden. El Borrón Mayor también entiende «girar la muñeca».']],
    camara: 'Siéntate de frente con las manos a la vista. Para escribir, junta pulgar e índice (o señala) y dibuja grande.',
    toque: 'Arrastra con el dedo o el ratón para dibujar. Teclas: A = abrir, J = juntar, G = girar, mantén H = puño ancla.',
    crear(J) {
      const cog = () => J.perfil() === 'cognitiva';
      let borrones = [], hechos = 0, frase = null, jefe = null, ultimo = null, ultT = 0, sep = [], ang = [], ancla = false, prox = 0;
      const cap = RX.capitulos(J, ['Runas', 'Dos manos', 'Frases', 'El Borrón Mayor'], (i) => {
        borrones = []; hechos = 0; frase = null; jefe = null; prox = 0;
        RX.narra(J, ['✍️ Michi ha derramado tinta en el libro de Lumi. Dibuja la runa de cada borrón.', '🤲 Estos borrones solo entienden las dos manos.', '📜 Ahora frases enteras: varias palabras, en orden.', '🌑 El Borrón Mayor. Lumi te lee las palabras; tú las dices con las manos.'][i]);
        if (i === 3) jefe = { vida: 4, frase: null, k: 0, t: 0 };
      });
      const tokens = () => (cap.i === 0 ? RUNAS.slice(0, cog() ? 3 : 6) : cap.i === 1 ? ['abrir', 'juntar', 'circulo+', 'triangulo+'] : RUNAS.slice(0, 4).concat(['abrir', 'juntar']).concat(cap.i === 3 ? ['girar'] : []));
      const nuevoBorron = () => {
        const t = J.elige(tokens());
        borrones.push({ x: J.rnd(0.15, 0.85), y: -0.05, r: J.rnd(0.06, 0.08), t, vy: (0.035 + 0.01 * J.dif) * (cog() ? 0.6 : 1), fase: Math.random() * 6 });
      };
      const nuevaFrase = (n) => { const ts = tokens().filter((t) => !t.endsWith('+')); const f = []; for (let k = 0; k < n; k++) { let t; do { t = J.elige(ts); } while (f.length && t === f[f.length - 1]); f.push(t); } return { f, k: 0, t: 0 }; };
      // gestos de dos manos y de la muñeca (con la cámara) o teclas (sin ella)
      function gestos(dt) {
        const out = [], ahora = J.t;
        if (E0.fuente === 'camara') {
          const ms = R.manos();
          if (ms.length >= 2) {
            const d = Math.hypot(ms[0].px - ms[1].px, ms[0].py - ms[1].py); sep.push({ t: ahora, d }); while (sep.length && ahora - sep[0].t > 0.7) sep.shift();
            const d0 = sep[0].d;
            if (d - d0 > 0.22 && ahora - ultT > 0.6) { out.push('abrir'); sep = []; }
            else if (d0 - d > 0.22 && d < 0.18 && ahora - ultT > 0.6) { out.push('juntar'); sep = []; }
            ancla = ms.some((m) => m.puno);
          } else { sep = []; ancla = false; }
          const r = LJ.motor._Cam.res, a = r && r.manos && r.manos[0];
          if (a) {
            const an = Math.atan2(a[9 * 3 + 1] - a[1], -(a[9 * 3] - a[0])); ang.push({ t: ahora, a: an }); while (ang.length && ahora - ang[0].t > 0.8) ang.shift();
            let mn = 1e9, mx = -1e9; ang.forEach((q) => { let v = q.a; while (v - ang[0].a > PI) v -= 2 * PI; while (v - ang[0].a < -PI) v += 2 * PI; mn = Math.min(mn, v); mx = Math.max(mx, v); });
            if (mx - mn > 1.15 && ahora - ultT > 0.6) { out.push('girar'); ang = []; }
          } else ang = [];
        } else ancla = E0.teclas.has('h');
        return out;
      }
      const usa = (t, x, y) => {
        ultimo = t; ultT = J.t;
        // los borrones: el más bajo que pida esto
        const cand = borrones.filter((b) => b.t === t || (b.t === t + '+' && ancla)).sort((a, b) => b.y - a.y)[0];
        const quita = (b, pts) => { b.fin = true; if (cap.i <= 1) hechos++; J.acierto(pts, b.x * J.W, b.y * J.H, tokNombre(t).split(' ')[0]); J.sfx('descubre'); J.particulas(b.x * J.W, b.y * J.H, { n: 22, color: ['#7048e8', '#e5dbff', '#ffd43b'], vel: 300 }); return true; };
        if (cand && cap.i <= 1) return quita(cand, 50);
        // III y IV: primero la frase (la palabra que toca); si no, algún borrón pequeño que la pida
        const F = cap.i === 2 ? frase : jefe && jefe.frase;
        if (F && F.f[F.k] === t) {
          F.k++; J.tono(392 + F.k * 90, 0.15, 'triangle', 0.14);
          if (F.k >= F.f.length) { J.acierto(120, J.W / 2, J.H * 0.35, '📜 ¡Frase!'); J.sfx('descubre'); if (cap.i === 2) { frase = null; hechos++; } else { jefe.vida--; jefe.frase = null; J.sacude(10); } }
          return true;
        }
        if (cand) return quita(cand, 30);
        if (F) { F.k = 0; J.fallo(); RX.narra(J, '✖ Esa palabra no tocaba: la frase vuelve a empezar.'); return false; }
        J.fallo(); return false;
      };
      const inst = {
        _cap: cap, trazo: [],
        tecla(k) { banco(k); if (k === 'a') usa('abrir'); if (k === 'j') usa('juntar'); if (k === 'g' && cap.i === 3) usa('girar'); },
        paso(dt) {
          cap.paso(dt); if (cap.espera || cap.fin) return;
          const i = cap.i, tr = RX.trazo(dt); inst.trazo = tr.pts;
          if (tr.hecho) {
            const r = RX.reconoce(tr.hecho, RUNAS);
            if (r && r.s > (cog() ? 0.4 : 0.5)) usa(r.id); else if (tr.hecho.length > 8) { J.fallo(); RX.narra(J, '🤔 Lumi no entiende esa runa. Dibuja más grande y despacio.'); }
          }
          gestos(dt).forEach((t) => usa(t));
          // borrones que caen
          prox -= dt;
          const max = i === 0 ? 3 : i === 1 ? 3 : i === 2 ? 0 : 1;          // III: solo frases; IV: el Borrón Mayor escupe borrones
          if (prox <= 0 && borrones.length < max) { nuevoBorron(); prox = J.rnd(2.2, 3.4) * (cog() ? 1.5 : 1); }
          borrones.forEach((b) => { b.y += b.vy * dt; b.fase += dt; if (b.y > 0.86) { b.fin = true; J.pierde('Un borrón ha manchado el libro de Lumi'); } });
          borrones = borrones.filter((b) => !b.fin);
          if (i === 2 && !frase) frase = nuevaFrase(hechos >= 2 ? 3 : 2);
          if (i === 3 && jefe && !jefe.frase) jefe.frase = nuevaFrase(jefe.vida <= 2 ? 4 : 3);
          if ((i === 0 && hechos >= 6) || (i === 1 && hechos >= 5) || (i === 2 && hechos >= 3) || (i === 3 && jefe && jefe.vida <= 0)) cap.pasa();
        },
        pinta(g) {
          const W = J.W, H = J.H, i = cap.i;
          RX.atmosfera(g, J, { c1: '#0d0820', c2: '#2a1458', cs: '#e5dbff', niebla: 0.45, sil: 0,
            luces: borrones.map((b) => ({ x: b.x, y: b.y, r: 0.05, a: 0.5, c: '#7048e8' })).concat([{ x: 0.5, y: 0.95, r: 0.2, a: 0.6, c: '#ffd43b' }]) });
          // el libro de Lumi (abajo)
          g.save(); g.fillStyle = '#f8f0e3'; g.globalAlpha = 0.9; g.fillRect(W * 0.1, H * 0.88, W * 0.8, H * 0.12); g.globalAlpha = 1; g.strokeStyle = '#ffd43b'; g.lineWidth = 3; g.strokeRect(W * 0.1, H * 0.88, W * 0.8, H * 0.12); g.restore();
          borrones.forEach((b) => {
            const x = b.x * W, y = b.y * H, r = b.r * Math.min(W, H);
            g.save(); g.fillStyle = '#12052e'; g.beginPath();
            for (let k = 0; k <= 16; k++) { const a = k / 16 * PI * 2, rr = r * (1 + 0.18 * Math.sin(a * 3 + b.fase * 2)); k ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
            g.fill(); g.restore();
            const t = b.t.replace('+', '');
            if (RX.FORMAS[t]) RX.pintaForma(g, t, x, y, r * 1.1, '#e5dbff', 4); else R.txt(g, GESTOS[t].e, x, y, r, '#fff');
            if (b.t.endsWith('+')) R.txt(g, '✊ +', x - r * 1.2, y - r, 20, '#ffd43b');
            R.txt(g, b.t.endsWith('+') ? 'puño + ' + RX.FORMAS[t].n : (RX.FORMAS[t] ? RX.FORMAS[t].n : GESTOS[t].n), x, y + r + 16, 15, '#d0bfff');
          });
          const F = i === 2 ? frase : jefe && jefe.frase;
          if (i === 3 && jefe) {
            const x = W / 2, y = H * 0.32, r = Math.min(W, H) * (0.1 + jefe.vida * 0.025);
            g.save(); g.fillStyle = '#05010f'; g.beginPath(); for (let k = 0; k <= 24; k++) { const a = k / 24 * PI * 2, rr = r * (1 + 0.15 * Math.sin(a * 5 + J.t * 2)); k ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.fill(); g.restore();
            RX.ojo(g, x, y, r * 0.35, 0.7 + 0.3 * Math.sin(J.t * 1.3), 0, 0, '#7048e8');
            R.txt(g, '❤'.repeat(Math.max(0, jefe.vida)), x, y - r - 20, 22, '#b197fc');
          }
          if (F) {
            const n = F.f.length, w = Math.min(190, (W - 80) / n), x0 = W / 2 - (n * w) / 2, y = i === 3 ? H * 0.58 : H * 0.4;
            F.f.forEach((t, k) => {
              const x = x0 + k * w + w / 2, ok = k < F.k;
              g.save(); g.fillStyle = ok ? '#2b8a3e99' : k === F.k ? '#5f3dc4cc' : '#0c1236aa'; g.strokeStyle = k === F.k ? '#ffd43b' : '#ffffff55'; g.lineWidth = 3;
              g.beginPath(); g.roundRect ? g.roundRect(x - w / 2 + 6, y - 50, w - 12, 100, 14) : g.rect(x - w / 2 + 6, y - 50, w - 12, 100); g.fill(); g.stroke(); g.restore();
              if (RX.FORMAS[t]) RX.pintaForma(g, t, x, y - 8, 54, '#fff', 4); else R.txt(g, GESTOS[t].e, x, y - 8, 40);
              R.txt(g, RX.FORMAS[t] ? RX.FORMAS[t].n : GESTOS[t].n, x, y + 36, 14, '#e5dbff');
            });
          }
          RX.pintaTrazo(g, inst.trazo, W, H, ancla ? '#ffd43b' : '#b197fc');
          if (ancla) R.txt(g, '✊ ancla', 90, H * 0.8, 20, '#ffd43b');
          if (ultimo && J.t - ultT < 1.2) R.txt(g, tokNombre(ultimo), W / 2, H * 0.8, 26, '#fff3bf');
          R.txt(g, i === 0 ? `Runas: ${hechos}/6` : i === 1 ? `Borrones: ${hechos}/5` : i === 2 ? `Frases: ${hechos}/3` : 'El Borrón Mayor', W / 2, 80, 22, '#ffe066');
          if (E0.fuente === 'camara' && !E0.manos.length) R.pista(g, J, '✋ Pon la mano delante de la cámara');
          RX.banco(g, J, 1 / 60);
        },
      };
      return inst;
    },
  });
})();
