/* Spec 037 · motor de los retos 🔥 (la versión difícil de cada juego).
 * Lo que añade al motor de la sala, sin cambiarlo: tu cuerpo entero (33 puntos suavizados y en espejo), posturas por ángulos
 * de brazos y piernas, siluetas guía, calibración (tu altura y tus hombros al empezar), sostener posturas, contar repeticiones
 * (sentadillas, saltos, brazos), palmadas, cada dedo de cada mano, volante con las dos manos y expresiones de la cara.
 * Todo funciona también sin cámara: cada reto tiene su manera con el dedo, el ratón o el teclado. Nada sale del ordenador. */
(function () {
  'use strict';
  const LJ = window.LumiJuegos;
  if (!LJ || !LJ.motor || LJ.R) return;
  const Cam = LJ.motor._Cam, E = LJ.motor._E, Euro = LJ.motor.pruebas().Euro;
  const PI = Math.PI, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const difAng = (a, b) => { let d = Math.abs(a - b) % (2 * PI); return d > PI ? 2 * PI - d : d; };
  const R = (LJ.R = { clamp, difAng, PI });

  /* ════════ el cuerpo ════════ */
  let fil = {}, nAnt = -1, tAnt = 0, B = null, prev = null;
  R.reset = () => { fil = {}; nAnt = -1; B = null; prev = null; R.cal = null; R.ciclos = {}; R.hold = {}; R.est = {}; R.dedoEst = {}; };
  R.reset();
  R.aspecto = () => { const v = Cam.video; return v && v.videoWidth ? v.videoWidth / v.videoHeight : 4 / 3; };
  R.conCamara = () => E.fuente === 'camara' && Cam.estado === 'lista';
  const fresco = () => { const r = Cam.res; return r && R.conCamara() && performance.now() - Cam.tRes < 500 ? r : null; };
  const ef = (k, v, dt) => (fil[k] || (fil[k] = new Euro(1.7, 1.2))).f(v, dt);
  const SEG = { bi: [11, 13], ai: [13, 15], bd: [12, 14], ad: [14, 16], mi: [23, 25], md: [24, 26], pi: [25, 27], pd: [26, 28] };

  /** Tu cuerpo ahora mismo (o null si no hay cámara o no te ve). Coordenadas 0..1 del vídeo, ya en espejo. */
  R.cuerpo = () => {
    const r = fresco();
    if (!r || !r.pose) return (B = null);
    if (Cam.nRes !== nAnt) {
      const dt = clamp((Cam.tRes - tAnt) / 1000, 1 / 120, 0.25); nAnt = Cam.nRes; tAnt = Cam.tRes;
      const p = r.pose, a = R.aspecto(), P = [];
      for (let i = 0; i < 33; i++) P.push({ x: ef('x' + i, 1 - p[i * 4], dt), y: ef('y' + i, p[i * 4 + 1], dt), v: p[i * 4 + 3] });
      B = arma(P, a, dt);
    }
    return B;
  };
  function arma(P, a, dt) {
    const ang = {}, ve = {};
    for (const k in SEG) { const [i, j] = SEG[k]; ang[k] = Math.atan2(P[j].y - P[i].y, (P[j].x - P[i].x) * a); ve[k] = P[i].v > 0.5 && P[j].v > 0.5; }
    const hi = P[11], hd = P[12], hom = { x: (hi.x + hd.x) / 2, y: (hi.y + hd.y) / 2 };
    const ancho = Math.hypot((hd.x - hi.x) * a, hd.y - hi.y) || 0.2;
    const cad = P[23].v > 0.5 && P[24].v > 0.5 ? { x: (P[23].x + P[24].x) / 2, y: (P[23].y + P[24].y) / 2 } : null;
    const torso = cad ? Math.hypot((cad.x - hom.x) * a, cad.y - hom.y) : ancho * 1.35;
    if (!R.cal && hi.v > 0.6 && hd.v > 0.6) R.cal = { y: hom.y, x: hom.x, ancho, torso: Math.max(torso, ancho * 1.1) };
    const cal = R.cal || { y: hom.y, x: hom.x, ancho, torso };
    const mi = P[15], md = P[16];
    const b = {
      P, a, ang, ve, hom, ancho, torso, cad, mi, md, nariz: P[0], dt,
      incl: cad ? Math.atan2((hom.x - cad.x) * a, cad.y - hom.y) : 0,          // >0: inclinado hacia tu derecha (la de la pantalla)
      baja: (hom.y - cal.y) / cal.torso,                                        // >0: te has agachado (en «torsos»)
      sube: (cal.y - hom.y) / cal.torso,                                        // >0: has saltado o te has estirado
      lado: (hom.x - cal.x) * a / cal.ancho,                                    // cuánto te has movido de lado (en hombros)
      arriba: { i: mi.v > 0.5 && mi.y < hi.y - 0.05, d: md.v > 0.5 && md.y < hd.y - 0.05 },
      sobreCabeza: { i: mi.v > 0.5 && mi.y < P[0].y - 0.03, d: md.v > 0.5 && md.y < P[0].y - 0.03 },
      abre: mi.v > 0.4 && md.v > 0.4 ? Math.hypot((md.x - mi.x) * a, md.y - mi.y) / ancho : null,   // separación de las muñecas
      cruza: mi.v > 0.5 && md.v > 0.5 && mi.x > md.x + 0.015 && mi.y < hom.y + torso * 0.9 && md.y < hom.y + torso * 0.9 && mi.y > hom.y - torso * 0.5,
      vel: { i: { x: 0, y: 0 }, d: { x: 0, y: 0 } },
    };
    if (prev) {
      b.vel.i = { x: (mi.x - prev.mi.x) * a / dt, y: (mi.y - prev.mi.y) / dt };
      b.vel.d = { x: (md.x - prev.md.x) * a / dt, y: (md.y - prev.md.y) / dt };
    }
    prev = { mi: { x: mi.x, y: mi.y }, md: { x: md.x, y: md.y } };
    return b;
  }
  /** «Quédate quieto»: la próxima lectura será tu posición de reposo. */
  R.calibra = () => { R.cal = null; };

  /* ════════ posturas (ángulos en pantalla: 0 → derecha, π/2 → abajo, −π/2 → arriba) ════════ */
  // brazo derecho de la pantalla [brazo, antebrazo]; el izquierdo es su reflejo
  const BR = { abajo: [PI / 2, PI / 2], bajo: [PI / 4, PI / 4], fuera: [0, 0], alto: [-PI / 4, -PI / 4], arriba: [-PI / 2, -PI / 2], codo: [0, -PI / 2], jarra: [1.05, 2.1], cabeza: [-0.45, -2.5] };
  R.BRAZOS = Object.keys(BR);
  const refl = (t) => PI - t;
  R.postura = (i, d, x = {}) => {
    const inc = x.incl || 0;
    return Object.assign({ i, d, bi: refl(BR[i][0]) + inc, ai: refl(BR[i][1]) + inc, bd: BR[d][0] + inc, ad: BR[d][1] + inc }, x);
  };
  const P_ = R.postura;
  R.POSES = {
    cruz: P_('fuera', 'fuera', { n: 'Cruz', e: '✝️' }),
    cielo: P_('arriba', 'arriba', { n: 'Brazos al cielo', e: '🙌' }),
    estrella: P_('alto', 'alto', { n: 'Estrella', e: '⭐', piernas: 'abiertas' }),
    forzudo: P_('codo', 'codo', { n: 'Forzudo', e: '💪' }),
    jarras: P_('jarra', 'jarra', { n: 'En jarras', e: '🫖' }),
    piensa: P_('cabeza', 'cabeza', { n: 'Manos a la cabeza', e: '🤯' }),
    saludoI: P_('arriba', 'abajo', { n: 'Saludo izquierdo', e: '👋' }),
    saludoD: P_('abajo', 'arriba', { n: 'Saludo derecho', e: '👋' }),
    ele: P_('arriba', 'fuera', { n: 'Ele', e: '📐' }),
    eleR: P_('fuera', 'arriba', { n: 'Ele al revés', e: '📐' }),
    rayo: P_('alto', 'bajo', { n: 'Rayo', e: '⚡' }),
    rayoR: P_('bajo', 'alto', { n: 'Rayo al revés', e: '⚡' }),
    uve: P_('bajo', 'bajo', { n: 'Uve baja', e: '🔻' }),
    arquero: P_('fuera', 'codo', { n: 'Arquero', e: '🏹' }),
    arqueroR: P_('codo', 'fuera', { n: 'Arquero al revés', e: '🏹' }),
    sentadilla: P_('fuera', 'fuera', { n: 'Sentadilla', e: '🪑', baja: true }),
    torreD: P_('arriba', 'arriba', { n: 'Torre inclinada', e: '🗼', incl: 0.32 }),
    torreI: P_('arriba', 'arriba', { n: 'Torre al otro lado', e: '🗼', incl: -0.32 }),
    tetera: P_('jarra', 'alto', { n: 'Tetera', e: '🍵' }),
    farol: P_('cabeza', 'fuera', { n: 'Farolillo', e: '🏮' }),
  };
  R.FACILES = ['cruz', 'cielo', 'forzudo', 'jarras', 'saludoI', 'saludoD', 'ele', 'eleR', 'rayo', 'uve'];
  R.DIFICILES = ['estrella', 'piensa', 'rayoR', 'arquero', 'arqueroR', 'sentadilla', 'torreD', 'torreI', 'tetera', 'farol'];

  /** Cuánto se parece tu cuerpo a una postura: 0..1 (con tolerancia: ±20° es perfecto, a 55° ya no cuenta). */
  R.compara = (b, T, tolOK = 0.36, tolMax = 0.95) => {
    if (!b || !T) return 0;
    let s = 0, n = 0;
    for (const k of ['bi', 'ai', 'bd', 'ad']) { if (!b.ve[k]) continue; s += clamp(1 - (difAng(b.ang[k], T[k]) - tolOK) / (tolMax - tolOK), 0, 1); n++; }
    if (n < 3) return 0;                       // no te veo los brazos
    let r = s / n;
    if (T.incl != null) r *= clamp(1 - (Math.abs(b.incl - T.incl) - 0.12) / 0.3, 0.3, 1);
    if (T.baja) r *= clamp((b.baja - 0.1) / 0.22, 0.2, 1);
    if (T.piernas && b.ve.mi && b.ve.md) {
      const L = T.piernas === 'abiertas' ? [2.02, 1.12] : [PI / 2 + 0.08, PI / 2 - 0.08];
      const sp = (clamp(1 - (difAng(b.ang.mi, L[0]) - 0.28) / 0.5, 0, 1) + clamp(1 - (difAng(b.ang.md, L[1]) - 0.28) / 0.5, 0, 1)) / 2;
      r = r * 0.75 + sp * 0.25;
    }
    return r;
  };
  /** La postura de la lista que más se parece a tu cuerpo: {id, s}. */
  R.mejor = (b, ids) => { let m = { id: null, s: 0 }; (ids || Object.keys(R.POSES)).forEach((id) => { const s = R.compara(b, R.POSES[id]); if (s > m.s) m = { id, s }; }); return m; };
  /** Rasgos de tu postura (para aprender movimientos tuyos): senos y cosenos de los 4 segmentos de los brazos. */
  R.rasgos = (b) => { if (!b) return null; const v = []; for (const k of ['bi', 'ai', 'bd', 'ad']) { if (!b.ve[k]) return null; v.push(Math.cos(b.ang[k]), Math.sin(b.ang[k])); } return v; };
  R.distRasgos = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s); };
  /** Postura «de verdad» a partir de los ángulos de un cuerpo (para dibujarla o compararla luego). */
  R.deCuerpo = (b) => (b ? { bi: b.ang.bi, ai: b.ang.ai, bd: b.ang.bd, ad: b.ang.ad, incl: Math.abs(b.incl) > 0.2 ? b.incl : 0 } : null);
  R.mezcla = (A, Bp, k) => { const o = {}; ['bi', 'ai', 'bd', 'ad'].forEach((s) => { let d = Bp[s] - A[s]; while (d > PI) d -= 2 * PI; while (d < -PI) d += 2 * PI; o[s] = A[s] + d * k; }); o.incl = (A.incl || 0) + ((Bp.incl || 0) - (A.incl || 0)) * k; return o; };

  /* ════════ dibujar ════════ */
  const pto = (o, ang, len) => ({ x: o.x + Math.cos(ang) * len, y: o.y + Math.sin(ang) * len });
  /** Una silueta guía con la postura T (altura h, centro cx,cy). */
  R.silueta = (g, cx, cy, h, T, o = {}) => {
    if (!(h > 4) || !T) return;
    const incl = T.incl || 0, baja = T.baja ? h * 0.16 : 0, col = o.color || '#ffffff', lw = o.grosor || h * 0.065;
    const cad = { x: cx, y: cy + h * 0.08 + baja }, hom = pto(cad, -PI / 2 + incl, h * 0.3);
    const sw = h * 0.12, hi = { x: hom.x - Math.cos(incl) * sw, y: hom.y - Math.sin(incl) * sw }, hd = { x: hom.x + Math.cos(incl) * sw, y: hom.y + Math.sin(incl) * sw };
    const cab = pto(hom, -PI / 2 + incl, h * 0.12);
    const ei = pto(hi, T.bi, h * 0.16), mi = pto(ei, T.ai, h * 0.15), ed = pto(hd, T.bd, h * 0.16), md = pto(ed, T.ad, h * 0.15);
    const ci = { x: cad.x - h * 0.06, y: cad.y }, cd = { x: cad.x + h * 0.06, y: cad.y };
    const [mI, mD, sI, sD] = T.baja ? [2.6, 0.54, 1.3, 1.84] : T.piernas === 'abiertas' ? [2.0, 1.14, 2.0, 1.14] : [1.66, 1.48, 1.6, 1.54];
    const ri = pto(ci, mI, h * 0.2), pi = pto(ri, sI, h * 0.2), rd = pto(cd, mD, h * 0.2), pd = pto(rd, sD, h * 0.2);
    const lineas = [[hi, hd], [hom, cad], [ci, cd], [hi, ei, mi], [hd, ed, md], [ci, ri, pi], [cd, rd, pd]];
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.globalAlpha = o.alpha == null ? 1 : o.alpha;
    const traza = (w, c) => { g.strokeStyle = c; g.lineWidth = w; lineas.forEach((l) => { g.beginPath(); g.moveTo(l[0].x, l[0].y); for (let k = 1; k < l.length; k++) g.lineTo(l[k].x, l[k].y); g.stroke(); }); g.fillStyle = c; g.beginPath(); g.arc(cab.x, cab.y, Math.max(1, h * 0.075 + (w - lw) / 2), 0, PI * 2); g.fill(); };
    if (o.brillo !== false) { g.globalAlpha *= 0.28; traza(lw * 2.6, o.brilloColor || col); g.globalAlpha = o.alpha == null ? 1 : o.alpha; }
    traza(lw, col);
    if (o.punteada) { g.setLineDash([lw * 0.6, lw * 0.9]); traza(lw * 0.35, '#000a'); g.setLineDash([]); }
    g.restore();
  };
  const HUESOS = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [24, 26], [25, 27], [26, 28]];
  /** La caja de la pantalla donde se dibuja la imagen de la cámara (sin deformar). */
  R.caja = (W, H, frac = 0.92, cx) => {
    const a = R.aspecto(); let bh = H * frac, bw = bh * a; if (bw > W) { bw = W; bh = W / a; }
    return { x: (cx == null ? W / 2 : cx) - bw / 2, y: (H - bh) / 2, w: bw, h: bh };
  };
  R.aPantalla = (p, c) => ({ x: c.x + p.x * c.w, y: c.y + p.y * c.h });
  /** Tu esqueleto, en la caja c. */
  R.dibujaCuerpo = (g, b, c, o = {}) => {
    if (!b || !(c.h > 0)) return;
    const P = b.P.map((p) => R.aPantalla(p, c)), lw = o.grosor || Math.max(6, c.h * 0.022);
    g.save(); g.lineCap = 'round'; g.strokeStyle = o.color || '#00e5ff'; g.lineWidth = lw; g.globalAlpha = o.alpha == null ? 0.9 : o.alpha;
    HUESOS.forEach(([i, j]) => { if (b.P[i].v > 0.5 && b.P[j].v > 0.5) { g.beginPath(); g.moveTo(P[i].x, P[i].y); g.lineTo(P[j].x, P[j].y); g.stroke(); } });
    if (b.P[0].v > 0.5) { g.fillStyle = o.color || '#00e5ff'; g.beginPath(); g.arc(P[0].x, P[0].y, lw * 1.6, 0, PI * 2); g.fill(); }
    g.restore();
  };
  /** Texto con borde (para lo fijo de la pantalla). */
  R.txt = (g, s, x, y, tam = 28, col = '#fff', al = 'center', peso = 900) => {
    g.font = `${peso} ${Math.round(tam)}px system-ui,'Segoe UI',sans-serif`; g.textAlign = al; g.textBaseline = 'middle';
    g.lineWidth = Math.max(3, tam * 0.16); g.strokeStyle = '#000b'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y);
  };
  /** Anillo de progreso (p de 0 a 1). */
  R.anillo = (g, x, y, r, p, col = '#ffd43b', grosor = 8) => {
    g.save(); g.lineCap = 'round'; g.lineWidth = grosor; g.strokeStyle = '#ffffff30'; g.beginPath(); g.arc(x, y, r, 0, PI * 2); g.stroke();
    if (p > 0) { g.strokeStyle = col; g.beginPath(); g.arc(x, y, r, -PI / 2, -PI / 2 + PI * 2 * clamp(p, 0, 1)); g.stroke(); }
    g.restore();
  };
  /** Barra (p de 0 a 1). */
  R.barra = (g, x, y, w, h, p, col = '#69db7c', fondo = '#0008') => {
    g.fillStyle = fondo; g.fillRect(x, y, w, h); g.fillStyle = col; g.fillRect(x, y, w * clamp(p, 0, 1), h);
    g.strokeStyle = '#fff6'; g.lineWidth = 2; g.strokeRect(x, y, w, h);
  };
  /** Pista abajo, a la izquierda de la esquinita de la cámara. */
  R.pista = (g, J, s) => { if (!s) return; R.txt(g, s, Math.min(J.W / 2, J.W - 260 - 8) , J.H - 40, Math.min(26, J.W / 34), '#ffe066'); };

  /* ════════ sin cámara: cartas de posturas (dedo, ratón o teclas 1-6) ════════ */
  R.cartas = (g, J, ids, o = {}) => {
    const n = ids.length, w = clamp(Math.min(150, (J.W - 290) / n - 12, (J.W - 24) / n - 8), 36, 150), hh = w * 1.25, y0 = J.H - hh - (o.abajo || 18), x0 = 14;
    const rects = ids.map((id, i) => ({ id, x: x0 + i * (w + 12), y: y0, w, h: hh }));
    rects.forEach((r, i) => {
      g.fillStyle = o.marca === i ? '#ffd43b55' : '#0c1236cc'; g.strokeStyle = o.marca === i ? '#ffd43b' : '#ffffff55'; g.lineWidth = 3;
      g.beginPath(); g.roundRect ? g.roundRect(r.x, r.y, r.w, r.h, 14) : g.rect(r.x, r.y, r.w, r.h); g.fill(); g.stroke();
      R.silueta(g, r.x + r.w / 2, r.y + r.h * 0.48, r.h * 0.72, R.POSES[r.id] || r.id, { color: '#e7f5ff', brillo: false, grosor: r.h * 0.05 });
      R.txt(g, String(i + 1), r.x + 16, r.y + 18, 20, '#ffd43b');
    });
    return rects;
  };
  /** ¿Has tocado o pulsado alguna carta? → índice o −1. Lee los toques de este fotograma (E.golpes con toque). */
  R.toqueEn = (J, rects) => {
    for (const gp of E.golpes) if (gp.toque) { const x = gp.x * J.W, y = gp.y * J.H; const i = rects.findIndex((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h); if (i >= 0) return i; }
    return -1;
  };
  R.toques = (J) => E.golpes.filter((gp) => gp.toque).map((gp) => ({ x: gp.x * J.W, y: gp.y * J.H }));

  /* ════════ tiempo y repeticiones ════════ */
  /** Sostener: devuelve {p, hecho}. Si dejas de cumplirlo, baja el doble de rápido. */
  R.sostener = (k, cond, dt, need = 0.8) => {
    let v = R.hold[k] || 0; v = cond ? v + dt : Math.max(0, v - dt * 2); R.hold[k] = v;
    if (v >= need) { R.hold[k] = 0; return { p: 1, hecho: true }; }
    return { p: v / need, hecho: false };
  };
  /** Una repetición = pasar de A a B y volver a A. */
  R.ciclo = (k, enA, enB) => {
    const c = R.ciclos[k] || (R.ciclos[k] = { f: 'A', n: 0 });
    if (c.f === 'A' && enB) c.f = 'B'; else if (c.f === 'B' && enA) { c.f = 'A'; c.n++; return true; }
    return false;
  };
  R.fase = (k) => (R.ciclos[k] ? R.ciclos[k].f : 'A');
  /** Palmada: las manos se juntan deprisa después de estar separadas. */
  R.palmada = (b, dt) => {
    const s = R.est.palm || (R.est.palm = { lejos: 0, t: 1 });
    s.t += dt;
    let sep = b && b.abre != null ? b.abre : null;
    const ms = manosPantalla(); if (sep == null && ms.length === 2) sep = Math.hypot(ms[0].px - ms[1].px, ms[0].py - ms[1].py) / 0.18;
    if (sep == null) return false;
    if (sep > 1.15) s.lejos = 0.7;
    s.lejos = Math.max(0, s.lejos - dt);
    if (sep < 0.55 && s.lejos > 0 && s.t > 0.35) { s.t = 0; s.lejos = 0; return true; }
    return false;
  };
  /** Salto: tus hombros suben de golpe por encima de tu altura de reposo. */
  R.salto = (b) => R.ciclo('salto', b && b.sube < 0.06, b && b.sube > 0.16);
  R.sentadilla = (b) => R.ciclo('sentadilla', b && b.baja < 0.12, b && b.baja > 0.42);

  /* ════════ manos ════════ */
  const manosPantalla = () => (E.fuente === 'camara' ? E.manos.slice().sort((a, b) => a.px - b.px) : []);
  /** Tus manos ordenadas de izquierda a derecha (en el espejo, la de la izquierda de la pantalla es tu izquierda). */
  R.manos = manosPantalla;
  /** Volante con las dos manos: {ang (−1..1), arriba (las dos manos levantadas), ok}. */
  R.volante = () => {
    const ms = manosPantalla();
    if (ms.length < 2) return { ok: false, ang: 0, arriba: false };
    const [a, b] = ms, ang = Math.atan2(b.py - a.py, (b.px - a.px) * R.aspecto());
    return { ok: true, ang: clamp(ang / 0.75, -1, 1), crudo: ang, arriba: a.py < 0.3 && b.py < 0.3, centro: { x: (a.px + b.px) / 2, y: (a.py + b.py) / 2 }, sep: Math.abs(b.px - a.px) };
  };
  /** Los dedos: 10 teclas (0 = meñique izquierdo … 4 = pulgar izquierdo, 5 = pulgar derecho … 9 = meñique derecho).
   *  Devuelve {abajo: Set de teclas pulsadas, nuevas: [teclas que se acaban de pulsar], manos: n}. */
  const d2 = (a, i, j) => Math.hypot(a[i * 3] - a[j * 3], a[i * 3 + 1] - a[j * 3 + 1]);
  R.dedos = () => {
    const r = fresco(), out = { abajo: new Set(), nuevas: [], manos: 0, puntas: [] };
    if (!r || !r.manos.length) return out;
    const hs = r.manos.map((a) => ({ a, x: 1 - a[0] })).sort((p, q) => p.x - q.x);
    out.manos = hs.length;
    hs.forEach((hm, idx) => {
      const izq = hs.length === 2 ? idx === 0 : hm.x < 0.5, a = hm.a;
      // relación «punta lejos de la muñeca / nudillo lejos de la muñeca»: si baja, el dedo se dobla (= tecla pulsada)
      const rel = [[4, 2, 17], [8, 6, 0], [12, 10, 0], [16, 14, 0], [20, 18, 0]].map(([t, p, base], f) => (f === 0 ? d2(a, t, base) / (d2(a, p, base) || 1e-3) : d2(a, 0, t) / (d2(a, 0, p) || 1e-3)));
      rel.forEach((v, f) => {
        const tecla = izq ? 4 - f : 5 + f, k = 'd' + tecla, ant = R.dedoEst[k] || false;
        const umbralBaja = f === 0 ? 1.12 : 1.04, umbralSube = f === 0 ? 1.28 : 1.16;
        const ahora = ant ? v < umbralSube : v < umbralBaja;
        R.dedoEst[k] = ahora; if (ahora) out.abajo.add(tecla); if (ahora && !ant) out.nuevas.push(tecla);
        const tp = [4, 8, 12, 16, 20][f]; out.puntas.push({ tecla, x: 1 - a[tp * 3], y: a[tp * 3 + 1], abajo: ahora });
      });
    });
    return out;
  };

  /* ════════ la cara ════════ */
  R.EXPRESIONES = {
    boca: { n: 'Boca abierta', e: '😮' }, sonrisa: { n: 'Sonrisa', e: '😁' }, guino: { n: 'Guiño', e: '😉' }, cejas: { n: 'Cejas arriba', e: '🤨' }, morros: { n: 'Seria', e: '😐' },
  };
  /** Qué expresión pones: {boca, sonrisa, guino, cejas, morros} (true/false) o null si no te veo la cara. */
  R.cara = () => {
    const r = fresco(); if (!r || !r.cara) return null;
    const b = r.cara.b || {}, oi = b.eyeBlinkLeft || 0, od = b.eyeBlinkRight || 0, son = ((b.mouthSmileLeft || 0) + (b.mouthSmileRight || 0)) / 2;
    const x = { boca: (b.jawOpen || 0) > 0.42, sonrisa: son > 0.5 && (b.jawOpen || 0) < 0.5, guino: Math.abs(oi - od) > 0.4 && Math.max(oi, od) > 0.55, cejas: (b.browInnerUp || 0) > 0.45 };
    x.morros = !x.boca && !x.sonrisa && !x.guino && !x.cejas;
    return x;
  };

  /* ════════ un poco de música ════════ */
  R.nota = (i, d = 0.25, tipo = 'triangle', vol = 0.16) => { const esc = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]; LJ.motor._Son.tono(262 * Math.pow(2, esc[((i % 10) + 10) % 10] / 12), d, tipo, vol); };

  /** Pruebas rápidas: LumiJuegos.R.pruebas() */
  R.pruebas = () => {
    const fallos = [];
    // un cuerpo de mentira en cada postura debe parecerse a sí misma y no a las otras
    Object.entries(R.POSES).forEach(([id, T]) => {
      const b = { ang: { bi: T.bi, ai: T.ai, bd: T.bd, ad: T.ad }, ve: { bi: true, ai: true, bd: true, ad: true }, incl: T.incl || 0, baja: T.baja ? 0.6 : 0 };
      if (R.compara(b, T) < 0.95) fallos.push('se parece poco a sí misma: ' + id);
      const otro = R.mejor(b, Object.keys(R.POSES).filter((k) => k !== id && !(R.POSES[k].i === T.i && R.POSES[k].d === T.d)));
      if (otro.s > 0.75) fallos.push(`${id} se confunde con ${otro.id} (${otro.s.toFixed(2)})`);
    });
    let n = 0; R.ciclos = {}; [[true, false], [false, true], [true, false], [false, true], [true, false]].forEach(([a, b]) => { if (R.ciclo('x', a, b)) n++; });
    if (n !== 2) fallos.push('ciclo: ' + n);
    return { posturas: Object.keys(R.POSES).length, fallos };
  };
})();
