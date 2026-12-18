/* Spec 039 · juegos de la otra hora (2/2): Eco, Palimpsesto y Duelo de espejos.
 * Eco aprende posturas tuyas como números (ángulos de los brazos), no imágenes, y las olvida al acabar la partida.
 * Palimpsesto solo lee el NOMBRE de las cosas que enseñas (taza, libro…) y dónde están; no guarda nada. */
(function () {
  'use strict';
  const LJ = window.LumiJuegos;
  if (!LJ || !LJ.RX) return;
  const RX = LJ.RX, R = LJ.R, PI = Math.PI, clamp = RX.clamp, E0 = LJ.motor._E, Cam = LJ.motor._Cam;
  const conCam = () => R.conCamara();
  const banco = (k) => { if (k === 'l') RX.bancoAlterna(); };
  const rasgosDe = (T) => [T.bi, T.ai, T.bd, T.ad].reduce((v, a) => v.concat([Math.cos(a), Math.sin(a)]), []);
  const angDe = (c) => ({ bi: Math.atan2(c[1], c[0]), ai: Math.atan2(c[3], c[2]), bd: Math.atan2(c[5], c[4]), ad: Math.atan2(c[7], c[6]), incl: 0 });
  const DESCANSO = rasgosDe(R.postura('abajo', 'abajo'));
  const media = (L) => { const m = new Array(L[0].length).fill(0); L.forEach((v) => v.forEach((x, i) => { m[i] += x / L.length; })); return m; };
  const CARTAS6 = ['cruz', 'cielo', 'forzudo', 'jarras', 'saludoD', 'ele'];
  /** Tus rasgos de ahora: con la cámara, tus brazos; sin ella, la carta elegida (con un poquito de temblor). */
  const misRasgos = (sinPose) => {
    if (conCam()) { const b = R.cuerpo(); return b ? R.rasgos(b) : null; }
    return sinPose ? rasgosDe(R.POSES[sinPose]).map((x) => x + (Math.random() - 0.5) * 0.04) : DESCANSO.slice();
  };
  /** Cartas de posturas sin cámara (teclas 1-6 o tocarlas). */
  function cartasSin(inst, J) {
    if (conCam() || !inst.rects) return;
    const k = R.toqueEn(J, inst.rects); if (k >= 0) inst.sinPose = CARTAS6[k];
  }
  const teclaCarta = (inst, k) => { if (/^[1-6]$/.test(k)) inst.sinPose = CARTAS6[+k - 1]; if (k === ' ' || k === 'Enter') inst.sinPose = null; };

  /* ═══════════════════════════ 🫧 ECO ═══════════════════════════
   * I Enséñale (inventa 3 posturas: Eco guarda la media de lo que ve) · II Háblale (Eco te pide una; la reconoce por la
   * más cercana y aprende un poco cada vez que acierta) · III Eco sueña (te enseña una secuencia de tus posturas y la repites). */
  const ICONOS = ['⭐', '🌙', '🌸'];
  LJ.def('eco', {
    control: ['pose'], vidas: 3, monedaCada: 60, nivelCada: 2000, cursor: false, musica: { bpm: 70, raiz: 165, escala: [0, 2, 4, 7, 9] },
    fondo: RX.fondoReglas(),
    reglas: [['🫧', 'Eco nunca ha visto a nadie. Inventa tres posturas tuyas y mantén cada una quieta hasta que la aprenda.'],
      ['💬', 'Eco te pedirá una de tus posturas (⭐ 🌙 🌸): hazla. Cada vez que acierta, la conoce un poco mejor.'],
      ['💭', 'Eco sueña: te enseña una secuencia de tus posturas y tú la repites en el mismo orden.']],
    camara: 'De pie, que se te vean los brazos enteros. Las posturas tienen que ser distintas entre sí (no vale brazos abajo: eso es descansar).',
    toque: 'Elige posturas con las cartas (teclas 1-6 o tocándolas). Espacio = descansar.',
    crear(J) {
      const cog = () => J.perfil() === 'cognitiva';
      let movs = [], vent = [], estable = 0, avisoT = 0, hechos = 0, pide = -1, pideT = 0, holdOk = 0, holdMal = 0, falloDicho = false;
      let sec = null, eco = { brillo: 0, salto: 0, cara: 'curiosa' };
      const cap = RX.capitulos(J, ['Enséñale', 'Háblale', 'Eco sueña'], (i) => {
        hechos = 0; pide = -1; sec = null; vent = []; estable = 0;
        if (i > 0) ['cruz', 'cielo', 'forzudo'].slice(movs.length).forEach((p) => { if (movs.length < 3) movs.push({ i: ICONOS[movs.length], c: rasgosDe(R.POSES[p]), n: 1 }); });   // nunca sin posturas
        RX.narra(J, ['🫧 Eco abre los ojos por primera vez. Enséñale una postura y quédate quieto.', '💬 Eco quiere hablar contigo con tus posturas.', '💭 Eco se ha dormido y sueña contigo. Repite su sueño.'][i]);
      });
      const clasifica = (x) => { let m = { k: -1, d: 1e9 }; movs.forEach((v, k) => { const d = R.distRasgos(x, v.c); if (d < m.d) m = { k, d }; }); return m; };
      const inst = {
        _cap: cap, sinPose: null,
        tecla(k) { banco(k); teclaCarta(inst, k); },
        paso(dt) {
          cap.paso(dt); if (cap.espera || cap.fin) return;
          cartasSin(inst, J);
          const i = cap.i, x = misRasgos(inst.sinPose);
          eco.brillo = Math.max(0, eco.brillo - dt); eco.salto = Math.max(0, eco.salto - dt * 2);
          if (!x) return;
          vent.push({ t: J.t, x }); while (vent.length && J.t - vent[0].t > 0.9) vent.shift();
          const m = media(vent.map((v) => v.x)), quieto = vent.every((v) => R.distRasgos(v.x, m) < 0.38);
          if (i === 0) {
            estable = quieto ? estable + dt : 0;
            if (estable > (cog() ? 1.0 : 1.3)) {
              estable = 0; avisoT -= 1;
              if (R.distRasgos(m, DESCANSO) < 0.75) { if (avisoT < 0) { avisoT = 3; RX.narra(J, '🫧 Eso es descansar. ¡Inventa una postura con los brazos!'); } return; }
              const cerca = clasifica(m);
              if (cerca.k >= 0 && cerca.d < 0.95) { if (avisoT < 0) { avisoT = 3; RX.narra(J, `🫧 Eso se parece a ${movs[cerca.k].i}. ¡Inventa otra distinta!`); } return; }
              movs.push({ i: ICONOS[movs.length], c: m, n: vent.length });
              eco.brillo = 1; eco.salto = 1; J.acierto(80, J.W / 2, J.H * 0.3, movs[movs.length - 1].i); J.sfx('descubre');
              RX.narra(J, `🫧 ¡Eco ha aprendido ${movs[movs.length - 1].i}!`);
              if (movs.length >= 3) cap.pasa();
            }
          } else if (i === 1) {
            if (pide < 0) { let k; do { k = J.rndi(0, movs.length - 1); } while (movs.length > 1 && k === inst.ultPide); pide = k; inst.ultPide = k; pideT = cog() ? 13 : 9; holdOk = 0; holdMal = 0; falloDicho = false; }
            pideT -= dt;
            const c = clasifica(x);
            holdOk = c.k === pide && c.d < 0.9 ? holdOk + dt : Math.max(0, holdOk - dt);
            holdMal = c.k !== pide && c.d < 0.6 ? holdMal + dt : 0;
            if (holdOk > 0.5) {
              const v = movs[pide]; v.c = v.c.map((a, j) => a + (x[j] - a) * 0.2); v.n++;          // aprende un poco más de ti
              hechos++; eco.brillo = 1; eco.salto = 1; J.acierto(60, J.W / 2, J.H * 0.3, v.i); J.sfx('bien'); pide = -1;
              if (hechos >= 6) cap.pasa();
            } else if (holdMal > 0.8 && !falloDicho) { falloDicho = true; J.fallo(); RX.narra(J, `🫧 ¿Eso es ${movs[c.k].i}? Eco te había pedido ${movs[pide].i}.`); }
            else if (pideT <= 0) { pide = -1; J.pierde('Eco se ha quedado esperando…'); }
          } else {
            if (!sec) { const n = Math.min(5, 2 + hechos); sec = { f: [], k: 0, fase: 'muestra', t: 0, ult: -1, suelto: true, hold: 0 }; for (let j = 0; j < n; j++) { let k; do { k = J.rndi(0, movs.length - 1); } while (movs.length > 1 && j && k === sec.f[j - 1]); sec.f.push(k); } }
            sec.t += dt;
            if (sec.fase === 'muestra') { if (sec.t > sec.f.length * 1.1 + 0.6) { sec.fase = 'tuya'; sec.t = 0; RX.narra(J, '💭 Ahora tú.'); } return; }
            const c = clasifica(x);
            if (c.d > 1.05) sec.suelto = true;                                   // has pasado por otra cosa: la siguiente cuenta
            if (c.d < 0.85 && (sec.suelto || c.k !== sec.ult)) { sec.hold = sec.hold + dt; } else sec.hold = 0;
            if (sec.hold > 0.45) {
              sec.hold = 0; sec.suelto = false; sec.ult = c.k;
              if (c.k === sec.f[sec.k]) { sec.k++; R.nota(sec.k + 2); if (sec.k >= sec.f.length) { hechos++; eco.brillo = 1; eco.salto = 1; J.acierto(120, J.W / 2, J.H * 0.3, '💭 ¡Sueño!'); J.sfx('descubre'); sec = null; if (hechos >= 3) cap.pasa(); } }
              else { J.pierde('Ese no era el sueño de Eco'); sec.fase = 'muestra'; sec.t = 0; sec.k = 0; sec.ult = -1; }
            }
            if (sec && sec.t > 25) { J.pierde('Eco se ha despertado'); sec = null; }
          }
        },
        pinta(g) {
          const W = J.W, H = J.H, i = cap.i, x = W / 2, y = H * 0.3, r = Math.min(W, H) * 0.09 * (1 + eco.salto * 0.15);
          RX.atmosfera(g, J, { c1: '#020d14', c2: '#0b3b4a', cs: '#66d9e8', niebla: 0.5, sil: 0, luces: [{ x: 0.5, y: 0.3, r: 0.12 + eco.brillo * 0.08, a: 1, c: '#66d9e8' }, { x: 0.5, y: 0.95, r: 0.2, a: 0.4, c: '#b197fc' }] });
          // Eco: una criatura de luz
          g.save(); g.globalCompositeOperation = 'lighter';
          for (let k = 0; k < 3; k++) { RX.luz(g, x + Math.sin(J.t * (1 + k * 0.3) + k) * r * 0.3, y + Math.cos(J.t * (1.2 + k * 0.2) + k) * r * 0.2, r * (1.3 - k * 0.25), ['#66d9e8', '#b197fc', '#e3fafc'][k], 0.55); }
          g.restore();
          const dormido = i === 2 && sec && sec.fase === 'tuya';
          g.fillStyle = '#0b2530'; [-1, 1].forEach((s) => { g.beginPath(); dormido ? g.ellipse(x + s * r * 0.3, y - r * 0.1, r * 0.13, r * 0.03, 0, 0, PI * 2) : g.ellipse(x + s * r * 0.3, y - r * 0.1, r * 0.1, r * 0.15, 0, 0, PI * 2); g.fill(); });
          // lo que Eco ve de ti
          const b = R.cuerpo(), caja = { x: 20, y: H * 0.45, w: W * 0.28, h: H * 0.45 };
          if (b && conCam()) { const c = R.caja(caja.w, caja.h, 1); R.dibujaCuerpo(g, b, { x: caja.x + c.x, y: caja.y + c.y, w: c.w, h: c.h }, { color: '#66d9e8', alpha: 0.7 }); }
          else if (inst.sinPose) R.silueta(g, caja.x + caja.w / 2, caja.y + caja.h / 2, caja.h * 0.8, R.POSES[inst.sinPose], { color: '#66d9e8', alpha: 0.7 });
          // tus posturas aprendidas
          movs.forEach((v, k) => {
            const cx = W * 0.62 + k * 130, cy = H * 0.72, act = (i === 1 && k === pide) || (i === 2 && sec && sec.fase === 'muestra' && sec.f[Math.floor(sec.t / 1.1)] === k);
            if (act) RX.luz(g, cx, cy, 80, '#ffd43b', 0.6);
            R.silueta(g, cx, cy, 110, angDe(v.c), { color: act ? '#ffd43b' : '#e3fafc', alpha: act ? 1 : 0.55 });
            R.txt(g, v.i, cx, cy + 70, 30);
          });
          if (i === 0) { R.txt(g, `Eco ha aprendido ${movs.length}/3`, W / 2, 80, 22, '#ffe066'); if (estable > 0) R.anillo(g, x, y, r * 1.5, estable / 1.3, '#66d9e8', 6); }
          if (i === 1 && pide >= 0) { R.txt(g, `Eco te pide: ${movs[pide].i}`, W / 2, y + r + 50, 34, '#fff3bf'); R.barra(g, W / 2 - 120, y + r + 80, 240, 10, pideT / (cog() ? 13 : 9), '#66d9e8'); R.txt(g, `${hechos}/6`, W / 2, 80, 22, '#ffe066'); }
          if (i === 2 && sec) {
            R.txt(g, sec.fase === 'muestra' ? '💭 Mira el sueño de Eco…' : `Repite: ${sec.f.map((k, j) => (j < sec.k ? '✔' : movs[k].i)).join(' ')}`, W / 2, y + r + 50, 30, '#fff3bf');
            R.txt(g, `Sueños: ${hechos}/3`, W / 2, 80, 22, '#ffe066');
          }
          if (!conCam()) inst.rects = R.cartas(g, J, CARTAS6, { marca: CARTAS6.indexOf(inst.sinPose) });
          RX.banco(g, J, 1 / 60);
        },
      };
      return inst;
    },
  });

  /* ═══════════════════════════ 🏺 PALIMPSESTO ═══════════════════════════
   * I Excavación (tu silueta en movimiento quita el polvo del tiempo y aparecen reliquias de la casa de Lumi)
   * · II Reliquias (enseña a la cámara cosas reales de tu cuarto: el detector dice qué son) · III El mapa (colócalas). */
  const COSAS = {
    cup: ['☕', 'una taza', 'Lumi bebía chocolate en una taza así los días de tormenta.'], bottle: ['🍶', 'una botella', 'En una botella como esta, Lumi guardó un mensaje para el futuro.'],
    'wine glass': ['🥂', 'una copa', 'Brindaron con una copa así el día que Michi llegó a casa.'], bowl: ['🥣', 'un cuenco', 'El cuenco de Michi. Siempre vacío. Sospechoso.'],
    book: ['📕', 'un libro', 'Un libro de la estantería de Lumi. Le faltan las últimas páginas.'], 'cell phone': ['📱', 'un teléfono', 'Un teléfono de la otra hora: solo recibe llamadas de ayer.'],
    clock: ['🕰️', 'un reloj', '¡Un reloj! En la otra hora todos van hacia atrás.'], keyboard: ['⌨️', 'un teclado', 'Michi escribió sus planes secretos con un teclado así.'],
    mouse: ['🖱️', 'un ratón', 'Un ratón… de ordenador. Michi se llevó un chasco.'], remote: ['📺', 'un mando', 'El mando que Michi esconde para que Lumi no vea los dibujos.'],
    laptop: ['💻', 'un portátil', 'El ordenador donde Michi descarga juegos raros.'], scissors: ['✂️', 'unas tijeras', 'Lumi recortaba estrellas de papel con unas tijeras así.'],
    spoon: ['🥄', 'una cuchara', 'La cuchara de la mermelada. Tiene marcas de bigotes.'], fork: ['🍴', 'un tenedor', 'Un tenedor de la cena de cumpleaños de Lumi.'], knife: ['🔪', 'un cuchillo', 'Un cuchillo de mantequilla. Inofensivo. Casi siempre.'],
    'teddy bear': ['🧸', 'un peluche', 'Un peluche de la estantería: dice que la noche que se fue la luz vio algo.'], 'potted plant': ['🪴', 'una planta', 'La abuela de la planta de Lumi. Muy, muy antigua.'],
    vase: ['🏺', 'un jarrón', 'Un jarrón de la otra hora. Dentro suena el mar.'], apple: ['🍎', 'una manzana', 'Una manzana como la que Lumi le dejó al cartero.'],
    banana: ['🍌', 'un plátano', 'Michi resbaló una vez con uno de estos. No lo cuenta.'], orange: ['🍊', 'una naranja', 'Zumo de naranja: el desayuno de los domingos.'],
    backpack: ['🎒', 'una mochila', 'La mochila de la primera excursión de Lumi.'], umbrella: ['☂️', 'un paraguas', 'El paraguas que se llevó el viento el día de la gran tormenta.'],
    'sports ball': ['⚽', 'una pelota', 'La pelota que rompió la ventana. Michi culpó a Lumi.'], toothbrush: ['🪥', 'un cepillo', 'El cepillo de dientes de Lumi. Michi lo usa para peinarse.'],
    handbag: ['👜', 'un bolso', 'Un bolso lleno de botones de la otra hora.'], 'hair drier': ['💨', 'un secador', 'El secador que Michi odia más que el agua.'],
  };
  const GRUPOS = { 'algo para beber': ['cup', 'bottle', 'wine glass', 'bowl'], 'algo para leer': ['book'], 'algo que dé la hora': ['clock', 'cell phone', 'laptop'],
    'algo con botones': ['keyboard', 'mouse', 'remote', 'laptop', 'cell phone'], 'algo para comer con ello': ['spoon', 'fork', 'knife', 'bowl'], 'una fruta': ['apple', 'banana', 'orange'],
    'algo blandito': ['teddy bear'], 'algo que crece o adorna': ['potted plant', 'vase'], 'algo para llevar cosas': ['backpack', 'handbag'], 'algo que corte': ['scissors', 'knife'] };
  const BANDEJA = ['cup', 'book', 'clock', 'teddy bear', 'apple', 'scissors', 'remote', 'potted plant'];
  LJ.def('palimpsesto', {
    control: ['objetos', 'segmento'], vidas: 3, monedaCada: 60, nivelCada: 2000, cursor: false, musica: { bpm: 58, raiz: 131, escala: [0, 2, 3, 7, 8] },
    fondo: RX.fondoReglas(),
    reglas: [['🏺', 'La casa de Lumi está enterrada bajo el polvo del tiempo. Muévete delante de la cámara para quitarlo.'],
      ['🔎', 'Enséñale a la cámara cosas de verdad de tu cuarto (una taza, un libro, un reloj…): cada una despierta un recuerdo.'],
      ['🗺️', 'Coloca las cosas como te pida Lumi para dibujar el mapa de la otra hora.']],
    camara: 'Siéntate o ponte de pie delante de la cámara y ten cerca algunas cosas: una taza, un libro, una fruta, un peluche, el móvil…',
    toque: 'Arrastra con el dedo o el ratón para quitar el polvo. Luego arrastra las cosas de la bandeja hasta el círculo de luz.',
    crear(J) {
      const GW = 48, GH = 27, polvo = new Float32Array(GW * GH).fill(1);
      let reliq = [], museo = [], pedido = null, tarea = null, hechos = 0, visto = {}, sinNada = 0, tormenta = 10;
      const bandeja = BANDEJA.map((n, k) => ({ n, x: 0.08 + k * 0.12, y: 0.9, x0: 0.08 + k * 0.12, y0: 0.9 }));
      let coge = null;
      const cap = RX.capitulos(J, ['Excavación', 'Reliquias', 'El mapa'], (i) => {
        hechos = 0; pedido = null; tarea = null; visto = {};
        if (i === 0) { polvo.fill(1); reliq = [['🏠', 'La primera casa de Lumi'], ['🐾', 'La primera huella de Michi'], ['🕰️', 'El reloj, cuando aún iba hacia delante']].map(([e, n]) => ({ e, n, x: J.rnd(0.15, 0.85), y: J.rnd(0.2, 0.75), ok: false })); }
        RX.narra(J, ['🏺 Polvo de tiempo por todas partes. Muévete para quitarlo.', '🔎 Lumi quiere reliquias de tu mundo. Enséñale cosas de tu cuarto.', '🗺️ Con tus reliquias, Lumi dibuja el mapa de la otra hora.'][i]);
      });
      /** Lo que se ve ahora: [{n, x, y (centro, 0..1 de pantalla), area}] */
      const ahora = () => {
        const W = J.W, H = J.H;
        if (conCam()) {
          const r = Cam.res; return ((r && r.objetos) || []).filter((o) => o.s > 0.45 && COSAS[o.n]).map((o) => { const p = RX.aPant(o.x + o.w / 2, o.y + o.h / 2, W, H); return { n: o.n, x: p.x / W, y: p.y / H, area: o.w * o.h }; });
        }
        return bandeja.filter((b) => Math.hypot(b.x - 0.5, b.y - 0.45) < 0.2).map((b) => ({ n: b.n, x: b.x, y: b.y, area: Math.hypot(b.x - 0.5, b.y - 0.45) < 0.07 ? 0.2 : 0.05 }));
      };
      const sostenido = (n, ok, dt, need = 1) => { visto[n] = ok ? (visto[n] || 0) + dt : Math.max(0, (visto[n] || 0) - dt * 2); if (visto[n] >= need) { visto[n] = 0; return true; } return false; };
      const inst = {
        _cap: cap, tecla: banco,
        paso(dt) {
          cap.paso(dt); if (cap.espera || cap.fin) return;
          const W = J.W, H = J.H, i = cap.i;
          // la bandeja (sin cámara): coger y arrastrar
          if (!conCam()) {
            const p = E0.ptr;
            if (p.down && !coge && i > 0) coge = bandeja.find((b) => Math.hypot(b.x - p.x, (b.y - p.y) * H / W) < 0.05) || null;
            if (!p.down) coge = null;
            if (coge) { coge.x = p.x; coge.y = p.y; }
          }
          if (i === 0) {
            const P = RX.presencia(W, H), m = RX.mascara(), b = R.cuerpo();
            for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
              const k = gy * GW + gx; if (polvo[k] <= 0) continue;
              const sx = (gx + 0.5) / GW * W, sy = (gy + 0.5) / GH * H;
              let f = 0;
              if (m) f = RX.silPant(sx, sy, W, H, m) > 0.5 ? clamp(P.e * 6, 0, 1.6) : 0;
              else if (!conCam() && E0.ptr.down && Math.hypot(E0.ptr.x * W - sx, E0.ptr.y * H - sy) < Math.min(W, H) * 0.09) f = 2.2;
              if (b && conCam()) [15, 16].forEach((j) => { const q = b.P[j]; if (q.v > 0.5) { const s = RX.aPant(q.x, q.y, W, H); if (Math.hypot(s.x - sx, s.y - sy) < Math.min(W, H) * 0.1) f += 1.5; } });
              polvo[k] = Math.max(0, polvo[k] - f * dt * 0.9);
            }
            // de vez en cuando Michi sopla y vuelve un poco de polvo
            tormenta -= dt;
            if (tormenta <= 0) { tormenta = J.rnd(11, 16); const cx = J.rndi(0, GW - 1), cy = J.rndi(0, GH - 1); for (let k = 0; k < GW * GH; k++) { const dx = k % GW - cx, dy = ((k / GW) | 0) - cy; if (dx * dx + dy * dy < 30) polvo[k] = Math.min(1, polvo[k] + 0.6); } RX.narra(J, '🐾 Michi ha soplado polvo de tiempo. ¡Qué gato!'); }
            reliq.forEach((r) => {
              if (r.ok) return; const gx = Math.floor(r.x * GW), gy = Math.floor(r.y * GH); let s = 0, n = 0;
              for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = gx + dx, y = gy + dy; if (x >= 0 && y >= 0 && x < GW && y < GH) { s += polvo[y * GW + x]; n++; } }
              if (s / n < 0.3) { r.ok = true; J.acierto(80, r.x * W, r.y * H, r.e); J.sfx('descubre'); RX.narra(J, `${r.e} ${r.n}.`); }
            });
            let limpio = 0; for (let k = 0; k < polvo.length; k++) if (polvo[k] < 0.3) limpio++;
            inst.limpio = limpio / polvo.length;
            if (inst.limpio > (J.perfil() === 'cognitiva' ? 0.55 : 0.7) && reliq.every((r) => r.ok)) cap.pasa();
          } else if (i === 1) {
            if (!pedido) { const g = Object.keys(GRUPOS).sort(() => Math.random() - 0.5).slice(0, 3); pedido = { g, t: 30 }; }
            pedido.t -= dt;
            const ve = ahora(); sinNada = ve.length ? 0 : sinNada + dt;
            const valen = new Set(pedido.g.flatMap((k) => GRUPOS[k]));
            Object.keys(COSAS).forEach((n) => {
              const esta = ve.some((o) => o.n === n);
              if (sostenido(n, esta && valen.has(n) && !museo.some((m) => m.n === n), dt)) {
                const C = COSAS[n], o = ve.find((q) => q.n === n); museo.push({ n, e: C[0], x: o.x, y: o.y });
                J.acierto(100, o.x * W, o.y * H, C[0]); J.sfx('descubre'); RX.narra(J, `${C[0]} ¡${C[1][0].toUpperCase() + C[1].slice(1)}! ${C[2]}`); hechos++; pedido = null;
              }
            });
            if (pedido && pedido.t <= 0) { RX.narra(J, '🐾 Michi ha escondido esas reliquias. Lumi pide otras.'); pedido = null; }
            if (hechos >= 4) cap.pasa();
          } else {
            const ve = ahora(); sinNada = ve.length ? 0 : sinNada + dt;
            if (!tarea || tarea.t <= 0) {
              const ns = [...new Set(ve.map((o) => o.n))];
              if (ns.length >= 2 && Math.random() < 0.6) { const [a, b] = ns.sort(() => Math.random() - 0.5); tarea = { tipo: 'izq', a, b, t: 25 }; }
              else if (ns.length) { const a = J.elige(ns); tarea = { tipo: J.elige(['cerca', 'arriba']), a, t: 25 }; }
              else tarea = null;
            }
            if (tarea) {
              tarea.t -= dt;
              const A = ve.find((o) => o.n === tarea.a), Bo = tarea.b && ve.find((o) => o.n === tarea.b);
              const ok = tarea.tipo === 'izq' ? !!(A && Bo && A.x < Bo.x - 0.08) : tarea.tipo === 'cerca' ? !!(A && A.area > (conCam() ? 0.12 : 0.15)) : !!(A && A.y < 0.35);
              if (sostenido('tarea', ok, dt, 0.8)) { hechos++; J.acierto(120, W / 2, H * 0.35, '🗺️ ¡Al mapa!'); J.sfx('descubre'); if (!museo.some((m) => m.n === tarea.a) && COSAS[tarea.a]) museo.push({ n: tarea.a, e: COSAS[tarea.a][0], x: A.x, y: A.y }); tarea = null; if (hechos >= 3) cap.pasa(); }
            }
          }
          if (sinNada > 10 && i > 0) { sinNada = 0; RX.narra(J, conCam() ? '🔎 Lumi no ve ninguna cosa. Acerca algo a la cámara (una taza, un libro, una fruta…).' : '🔎 Arrastra una cosa de la bandeja al círculo de luz.'); }
        },
        pinta(g) {
          const W = J.W, H = J.H, i = cap.i;
          RX.atmosfera(g, J, { c1: '#140c05', c2: '#3d2a14', cs: '#ffd8a8', niebla: 0.55, sil: conCam() ? 0.7 : 0,
            luces: i === 0 ? reliq.filter((r) => r.ok).map((r) => ({ x: r.x, y: r.y, r: 0.07, a: 0.8, c: '#ffd43b' })) : [{ x: 0.5, y: 0.45, r: 0.2, a: 0.7, c: '#ffe8cc' }] });
          if (i === 0) {
            // el mural de la casa de Lumi (debajo del polvo)
            g.save(); g.globalAlpha = 0.9;
            g.fillStyle = '#6b4f2a'; g.fillRect(W * 0.3, H * 0.38, W * 0.4, H * 0.38);
            g.fillStyle = '#8c2f39'; g.beginPath(); g.moveTo(W * 0.26, H * 0.4); g.lineTo(W * 0.5, H * 0.16); g.lineTo(W * 0.74, H * 0.4); g.fill();
            g.fillStyle = '#ffd43b'; g.fillRect(W * 0.36, H * 0.46, W * 0.07, H * 0.09); g.fillRect(W * 0.57, H * 0.46, W * 0.07, H * 0.09);
            g.restore();
            J.lumi(W * 0.44, H * 0.7, 30); J.michi(W * 0.58, H * 0.72, 22);
            reliq.forEach((r) => J.emoji(r.e, r.x * W, r.y * H, 48, 0, r.ok ? 1 : 0.85));
            // el polvo encima
            const cw = W / GW, ch = H / GH;
            for (let k = 0; k < polvo.length; k++) { const a = polvo[k]; if (a <= 0.02) continue; g.fillStyle = `rgba(122,96,64,${(a * 0.97).toFixed(2)})`; g.fillRect((k % GW) * cw - 0.5, ((k / GW) | 0) * ch - 0.5, cw + 1, ch + 1); }
            R.txt(g, `Polvo quitado: ${Math.round((inst.limpio || 0) * 100)} % · reliquias ${reliq.filter((r) => r.ok).length}/3`, W / 2, 80, 22, '#ffe066');
          } else {
            // el círculo de luz y lo que ve el detector
            g.save(); g.strokeStyle = '#ffe8cc88'; g.lineWidth = 3; g.setLineDash([8, 8]); g.beginPath(); g.arc(W / 2, H * 0.45, Math.min(W, H) * 0.2, 0, PI * 2); g.stroke(); g.restore();
            ahora().forEach((o) => { const C = COSAS[o.n]; R.txt(g, `${C[0]} ${C[1]}`, o.x * W, o.y * H - 40, 20, '#fff3bf'); });
            if (i === 1 && pedido) { R.txt(g, 'Lumi busca:', W / 2, 110, 24, '#ffe8cc'); pedido.g.forEach((k, j) => R.txt(g, `${GRUPOS[k].map((n) => COSAS[n][0]).slice(0, 3).join('')} ${k}`, W / 2, 145 + j * 32, 22, '#fff3bf')); R.txt(g, `Reliquias: ${hechos}/4`, W / 2, 80, 22, '#ffe066'); }
            if (i === 2) {
              // el mapa: las reliquias del museo unidas como constelación
              g.save(); g.strokeStyle = '#ffd43b88'; g.lineWidth = 2; g.beginPath(); museo.forEach((m, k) => { const a = k / Math.max(1, museo.length) * PI * 2, x = W / 2 + Math.cos(a) * W * 0.36, y = H * 0.45 + Math.sin(a) * H * 0.3; k ? g.lineTo(x, y) : g.moveTo(x, y); m.mx = x; m.my = y; }); if (museo.length > 2) g.closePath(); g.stroke(); g.restore();
              museo.forEach((m) => { RX.luz(g, m.mx, m.my, 40, '#ffd43b', 0.4); J.emoji(m.e, m.mx, m.my, 40); });
              const t = tarea, nm = (n) => (COSAS[n] ? COSAS[n][0] + ' ' + COSAS[n][1] : n);
              R.txt(g, t ? (t.tipo === 'izq' ? `Pon ${nm(t.a)} a la izquierda de ${nm(t.b)}` : t.tipo === 'cerca' ? `Acerca ${nm(t.a)} a la luz` : `Sube ${nm(t.a)} arriba del todo`) : '🔎 Enséñame alguna cosa…', W / 2, 110, 26, '#fff3bf');
              R.txt(g, `Mapa: ${hechos}/3`, W / 2, 80, 22, '#ffe066');
            }
            if (!conCam()) bandeja.forEach((b) => J.emoji(COSAS[b.n][0], b.x * W, b.y * H, 46));
          }
          RX.banco(g, J, 1 / 60);
        },
      };
      return inst;
    },
  });

  /* ═══════════════════════════ 🪞 DUELO DE ESPEJOS ═══════════════════════════
   * El otro Lumi copia, se equivoca a propósito e improvisa. Tus movimientos se comparan con DTW (aunque vayas más
   * lento o más rápido que él). I Copia · II El error (¿igual, en espejo, al revés o inventado?) · III Improvisa. */
  const espejo = (T) => ({ bi: PI - T.bd, ai: PI - T.ad, bd: PI - T.bi, ad: PI - T.ai, incl: -(T.incl || 0) });
  const HZ = 12;
  /** Una secuencia de posturas → fotogramas (ángulos) a 12 por segundo: 45 % quieto en cada una y 55 % de paso a la siguiente. */
  const secuencia = (ids, porPose = 0.9) => {
    const out = [], P = ids.map((id) => R.POSES[id]);
    P.forEach((T, k) => { const n = Math.round(porPose * HZ), sig = P[k + 1]; for (let f = 0; f < n; f++) { const q = f / n; out.push(sig && q > 0.45 ? R.mezcla(T, sig, (q - 0.45) / 0.55) : { bi: T.bi, ai: T.ai, bd: T.bd, ad: T.ad, incl: 0 }); } });
    return out;
  };
  const rasgosSec = (S) => S.map(rasgosDe);
  const RESP = [['igual', '🟰 Igual'], ['espejo', '🪞 En espejo'], ['reves', '⏪ Al revés'], ['inventado', '✨ Inventado']];
  LJ.def('duelo', {
    control: ['pose'], vidas: 3, monedaCada: 60, nivelCada: 2000, cursor: false, musica: { bpm: 84, raiz: 175, escala: [0, 2, 3, 5, 7, 10] },
    fondo: RX.fondoReglas(),
    reglas: [['🪞', 'El otro Lumi hace un movimiento: cuando diga «¡Ya!», cópialo. Da igual si vas un poco más lento.'],
      ['❓', 'El error: haces tú un movimiento y él lo repite… ¿igual, en espejo, al revés o inventado? Elige con la mano.'],
      ['✨', 'Improvisa: cada vez más largo. Gánale y volverá al cristal.']],
    camara: 'De pie, con los brazos a la vista. Para elegir respuesta, deja la mano encima de la carta un momento.',
    toque: 'Cartas de posturas con las teclas 1-6 o tocándolas, en el orden del movimiento. Respuestas: teclas 1-4 o tocando la carta.',
    crear(J) {
      const cog = () => J.perfil() === 'cognitiva', UMBRAL = () => (cog() ? 1.0 : 0.8);
      let st = null, hechos = 0, msg = '', hover = [0, 0, 0, 0];
      const cap = RX.capitulos(J, ['Copia', 'El error', 'Improvisa'], (i) => {
        hechos = 0; st = null;
        RX.narra(J, ['🪞 El otro Lumi te reta: copia lo que hace.', '❓ Ahora te copia él… pero a veces hace trampa.', '✨ Ya no copia: improvisa. Cada vez más largo.'][i]);
      });
      const nueva = () => {
        const i = cap.i, base = i === 2 ? R.FACILES.concat(['estrella', 'piensa', 'arquero', 'tetera', 'farol']) : R.FACILES;
        const n = i === 0 ? 2 : Math.min(5, 3 + Math.floor(hechos / 2)), ids = []; for (let k = 0; k < n; k++) { let p; do { p = J.elige(base); } while (k && p === ids[k - 1]); ids.push(p); }
        return ids;
      };
      const graba = (sinPose) => { const x = misRasgos(sinPose); return x; };
      const inst = {
        _cap: cap, sinPose: null, rects: null, resp: null,
        tecla(k) {
          banco(k);
          if (st && st.fase === 'responde' && /^[1-4]$/.test(k)) { inst.elige(+k - 1); return; }
          teclaCarta(inst, k);
        },
        elige(k) {
          if (!st || st.fase !== 'responde') return;
          if (RESP[k][0] === st.tipo) { hechos++; J.acierto(100, J.W / 2, J.H * 0.35, '✔ ' + RESP[k][1]); J.sfx('bien'); }
          else { J.pierde(`Era «${RESP.find((r) => r[0] === st.tipo)[1]}»`); }
          st = null;
        },
        paso(dt) {
          cap.paso(dt); if (cap.espera || cap.fin) return;
          const i = cap.i;
          if (!conCam() && inst.rects && !(st && st.fase === 'responde')) cartasSin(inst, J);
          if (!st) {
            if (i === 1) st = { fase: 'tuyo', t: -1.5, rec: [], acc: 0 };
            else { const ids = nueva(), S = secuencia(ids, cog() ? 1.2 : 0.9); st = { fase: 'muestra', t: 0, S, F: rasgosSec(S), rec: [], acc: 0 }; }
          }
          st.t += dt;
          if (st.fase === 'muestra') { if (st.t > st.S.length / HZ + 0.4) { st.fase = 'prepara'; st.t = 0; } }
          else if (st.fase === 'prepara') { if (st.t > 1.2) { st.fase = 'graba'; st.t = 0; J.sfx('ya'); } }
          else if (st.fase === 'graba' || st.fase === 'tuyo') {
            const dur = st.fase === 'graba' ? st.S.length / HZ * 1.3 : 3;
            st.acc += dt;
            if (st.t >= 0 && st.acc >= 1 / HZ) { st.acc = 0; const x = graba(inst.sinPose); if (x) st.rec.push(x); }
            if (st.t >= dur) {
              if (st.fase === 'graba') {
                const d = st.rec.length > 4 ? RX.dtw(st.rec, st.F) : Infinity;
                msg = `distancia DTW ${isFinite(d) ? d.toFixed(2) : '—'}`;
                if (d < UMBRAL()) { hechos++; J.acierto(Math.round(150 - d * 80), J.W / 2, J.H * 0.35, d < 0.45 ? '¡Perfecto!' : '¡Bien!'); J.sfx('bien'); }
                else J.pierde(st.rec.length > 4 ? 'El otro Lumi lo ha hecho mejor' : 'No te he visto moverte');
                st = null;
              } else {
                // tu movimiento: ¿se ha movido de verdad?
                const m = st.rec.length ? media(st.rec) : null, varia = m ? st.rec.reduce((s, v) => s + R.distRasgos(v, m), 0) / st.rec.length : 0;
                if (!m || varia < 0.25) { RX.narra(J, '🪞 Muévete más: brazos arriba, a los lados… ¡invéntate algo!'); st = { fase: 'tuyo', t: -1, rec: [], acc: 0 }; return; }
                const Sa = st.rec.map(angDe), tipos = ['igual', 'espejo', 'reves', 'inventado'].filter((t) => {
                  if (t === 'espejo') return RX.dtw(rasgosSec(Sa.map(espejo)), st.rec) > 0.5;      // si tu movimiento es simétrico, «en espejo» no se distinguiría
                  if (t === 'reves') return RX.dtw(st.rec.slice().reverse(), st.rec) > 0.5;
                  return true;
                });
                const tipo = J.elige(tipos);
                const S = tipo === 'igual' ? Sa : tipo === 'espejo' ? Sa.map(espejo) : tipo === 'reves' ? Sa.slice().reverse() : secuencia(nueva(), 0.8);
                st = { fase: 'muestra2', t: 0, S, tipo };
              }
            }
          } else if (st.fase === 'muestra2') { if (st.t > st.S.length / HZ + 0.5) { st.fase = 'responde'; st.t = 0; hover = [0, 0, 0, 0]; } }
          else if (st.fase === 'responde') {
            if (conCam()) {
              const b = R.cuerpo(), W = J.W, H = J.H, rr = inst.respRects || [];
              rr.forEach((r, k) => {
                const dentro = b && [15, 16].some((j) => { const q = b.P[j]; if (q.v < 0.5) return false; const s = RX.aPant(q.x, q.y, W, H); return s.x > r.x && s.x < r.x + r.w && s.y > r.y && s.y < r.y + r.h; });
                hover[k] = dentro ? hover[k] + dt : Math.max(0, hover[k] - dt);
                if (hover[k] > 0.9) inst.elige(k);
              });
            } else if (inst.respRects) { const k = R.toqueEn(J, inst.respRects); if (k >= 0) inst.elige(k); }
            if (st && st.t > 20) { J.pierde('Se acabó el tiempo para responder'); st = null; }
          }
          if ((i === 0 && hechos >= 3) || (i === 1 && hechos >= 4) || (i === 2 && hechos >= 4)) cap.pasa();
        },
        pinta(g) {
          const W = J.W, H = J.H, i = cap.i;
          RX.atmosfera(g, J, { c1: '#04060f', c2: '#1b2a4a', cs: '#a5d8ff', niebla: 0.4, sil: 0, luces: [{ x: 0.72, y: 0.45, r: 0.16, a: 0.8, c: '#a5d8ff' }, { x: 0.25, y: 0.5, r: 0.12, a: 0.4, c: '#ffd43b' }] });
          // el cristal del espejo
          const mx = W * 0.72, my = H * 0.48, mw = W * 0.24, mh = H * 0.62;
          g.save(); g.fillStyle = '#a5d8ff14'; g.strokeStyle = '#ffd43b99'; g.lineWidth = 5; g.beginPath(); g.ellipse(mx, my, mw / 2, mh / 2, 0, 0, PI * 2); g.fill(); g.stroke(); g.restore();
          // el otro Lumi
          let T = R.postura('abajo', 'abajo');
          if (st && (st.fase === 'muestra' || st.fase === 'muestra2')) T = st.S[Math.min(st.S.length - 1, Math.floor(st.t * HZ))];
          R.silueta(g, mx, my + mh * 0.05, mh * 0.75, T, { color: '#d0ebff', brilloColor: '#74c0fc', grosor: mh * 0.75 * 0.035 });
          J.emoji('😏', mx, my - mh * 0.33, 30, 0, 0.9);
          // tú
          const b = R.cuerpo(), caja = { x: 20, y: H * 0.18, w: W * 0.42, h: H * 0.62 };
          if (b && conCam()) { const c = R.caja(caja.w, caja.h, 1); R.dibujaCuerpo(g, b, { x: caja.x + c.x, y: caja.y + c.y, w: c.w, h: c.h }, { color: '#ffd43b', alpha: 0.85 }); }
          else R.silueta(g, caja.x + caja.w / 2, caja.y + caja.h / 2, caja.h * 0.75, inst.sinPose ? R.POSES[inst.sinPose] : R.postura('abajo', 'abajo'), { color: '#ffd43b', alpha: 0.8, grosor: caja.h * 0.75 * 0.035 });
          const f = st && st.fase;
          const t = f === 'muestra' ? '👀 Mira…' : f === 'prepara' ? `Prepárate… ${Math.ceil(1.2 - st.t)}` : f === 'graba' ? '🔴 ¡Ya! Cópialo' : f === 'tuyo' ? (st.t < 0 ? 'Prepárate para hacer TU movimiento…' : '🔴 ¡Haz un movimiento tuyo!') : f === 'muestra2' ? '👀 El otro Lumi lo repite… ¿cómo?' : f === 'responde' ? '❓ ¿Cómo lo ha hecho?' : '';
          R.txt(g, t, W / 2, H * 0.12, 30, '#fff3bf');
          if (f === 'graba' || f === 'tuyo') R.barra(g, W / 2 - 150, H * 0.17, 300, 10, st.t / (f === 'graba' ? st.S.length / HZ * 1.3 : 3), '#ff6b6b');
          if (f === 'responde') {
            const w = Math.min(220, (W - 60) / 4 - 12), y = H * 0.82;
            inst.respRects = RESP.map((r, k) => ({ x: W / 2 - (4 * (w + 12)) / 2 + k * (w + 12), y, w, h: 80 }));
            inst.respRects.forEach((r, k) => {
              g.save(); g.fillStyle = hover[k] > 0 ? '#ffd43b55' : '#0c1236cc'; g.strokeStyle = '#ffffff77'; g.lineWidth = 3; g.beginPath(); g.roundRect ? g.roundRect(r.x, r.y, r.w, r.h, 14) : g.rect(r.x, r.y, r.w, r.h); g.fill(); g.stroke(); g.restore();
              R.txt(g, `${k + 1} · ${RESP[k][1]}`, r.x + r.w / 2, r.y + r.h / 2, 20, '#fff');
              if (hover[k] > 0) R.anillo(g, r.x + r.w - 18, r.y + 18, 12, hover[k] / 0.9, '#ffd43b', 4);
            });
          } else if (!conCam()) inst.rects = R.cartas(g, J, CARTAS6, { marca: CARTAS6.indexOf(inst.sinPose) });
          R.txt(g, `${['Copias', 'Trampas descubiertas', 'Improvisaciones'][i]}: ${hechos}/${i === 0 ? 3 : 4}`, W / 2, 80, 22, '#ffe066');
          if (msg) R.txt(g, msg, W / 2, H * 0.22, 14, '#a5d8ff', 'center', 600);
          RX.banco(g, J, 1 / 60);
        },
      };
      return inst;
    },
  });
})();
