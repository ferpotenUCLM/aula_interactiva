/* Spec 066 · Manos de verdad: cómo están hechas (palma, pulgar y cuatro dedos con sus falanges), qué agarres conocen y cómo llega un brazo hasta una cosa sin romperse la muñeca.
 * Quien pide algo dice dónde está lo que se agarra y hacia dónde mira la palma (o por dónde sale el mango); de girar el antebrazo, doblar un poco la muñeca y cerrar los dedos se encarga esto. */
import { lim, mez, suave, sum, res, por, mas, mezv, cruz, uni, pun, dist, giro, gira, ginv, guni, gporg, gmez, entre, Muelle } from './mates.js';
import { deEjes } from './huesos.js';
import { Cuerpo } from './sdf.js';

/* el brazo en reposo: hombro, hacia dónde cae, codo y muñeca (los del lado izquierdo; el derecho, en espejo) */
export const HOM = [0.122, 0.792, 0], DIR = [0.6, -0.8, 0], COD = mas(HOM, DIR, 0.142), MUN = mas(COD, DIR, 0.132), esp = (p, l) => [p[0] * l, p[1], p[2]];
/** Una dirección de la mano en reposo: [a lo largo (hacia los dedos), de lado (hacia el pulgar), hacia la palma]. */
export const vMano = (l, [t, x, y]) => [l * (0.6 * t - 0.8 * y), -0.8 * t - 0.6 * y, x];
/** Un punto de la mano en reposo, medido desde la muñeca. */
export const pMano = (l, v) => sum(esp(MUN, l), vMano(l, v));

const PUL = [0.014, 0.0165, 0.004], NADA = [0, 0, 0, 1], REPOSO = uni([0.036, 0.0220, 0.0100]);
export const HUESOS_MANO = (n, l) => [['indice' + n, 'mano' + n, pMano(l, [0.048, 0.0192, 0])], ['indiceb' + n, 'indice' + n, pMano(l, [0.074, 0.0204, 0])], ['dedos' + n, 'mano' + n, pMano(l, [0.047, -0.0063, 0])], ['dedosb' + n, 'dedos' + n, pMano(l, [0.074, -0.0066, 0])], ['pulgar' + n, 'mano' + n, pMano(l, PUL)]];

/* ── el dibujo ── cada dedo es una pieza cerrada: al doblarse no tira del de al lado */
const DEDOS = [[0.0192, 0.0216, 0.048, 0.0260, 0.0185, 0.0076, 0.0071, 0.0063, 'indice', 'indiceb'], [0.0064, 0.0073, 0.049, 0.0280, 0.0200, 0.0078, 0.0073, 0.0065, 'dedos', 'dedosb'], [-0.0064, -0.0071, 0.047, 0.0265, 0.0190, 0.0076, 0.0070, 0.0062, 'dedos', 'dedosb'], [-0.0186, -0.0212, 0.044, 0.0220, 0.0160, 0.0068, 0.0062, 0.0055, 'dedos', 'dedosb']];
/** Las piezas de una mano. h(nombre): número de hueso. */
export function modelaMano(n, l, h, piel, rubor) {
  const L = [], p = (t, x = 0, y = 0) => pMano(l, [t, x, y]), dd = vMano(l, [1, 0, 0]), oo = vMano(l, [0, 0, 1]), q = deEjes(dd, oo, cruz(dd, oo)), M = h('mano' + n), t = (v) => pun(res(v, esp(MUN, l)), dd);
  const saca = (c, vox, P, r, pinta) => { const a = [0, 1, 2].map((i) => Math.min(...P.map((v) => v[i])) - r), b = [0, 1, 2].map((i) => Math.max(...P.map((v) => v[i])) + r); L.push(c.malla(vox, a, b, { sombra: [0.010, 0.55], pinta })); };
  /* palma: muñeca, dorso, nudillos y las dos almohadillas */
  const c = new Cuerpo(), o = { k: 0.012, hueso: M, col: piel, blando: 0.01 }; c.capsula(p(-0.018), p(0.010), 0.0190, 0.0188, o).huevo(p(0.030, 0, 0.0002), [0.0285, 0.0148, 0.0262], { ...o, giro: q, k: 0.016 }).capsula(p(0.0445, 0.0178, -0.0012), p(0.0415, -0.0178, -0.0012), 0.0102, 0.0090, o).huevo(p(0.0235, 0.0150, 0.0080), [0.0190, 0.0105, 0.0120], { ...o, giro: q }).huevo(p(0.0220, -0.0150, 0.0070), [0.0190, 0.0095, 0.0098], { ...o, giro: q });
  saca(c, 0.0046, [p(-0.018), p(0.052, 0.026), p(0.052, -0.026), p(0.03, 0, 0.02), p(0.03, 0, -0.02), p(0.02, 0.03), p(0.02, -0.03)], 0.020, (v, _, k) => mezv(k, rubor, 0.22 * suave(0.030, 0.050, t(v)) + 0.10 * suave(0.006, 0.016, pun(res(v, esp(MUN, l)), oo))));
  /* dedos: la raíz va metida en la palma */
  for (const [x0, x1, tn, l1, l2, r0, r1, r2, a, b] of DEDOS) {
    const d = new Cuerpo(), f = { k: 0.004, col: piel, blando: 0.0042 }, A = p(tn - 0.018, x0 * 0.92, 0), B = p(tn, x0, 0), C = p(tn + l1, mez(x0, x1, 0.6), 0.0012), D = p(tn + l1 + l2, x1, 0.0046), fin = tn + l1 + l2 + r2;
    d.capsula(A, B, r0 * 0.96, r0, { ...f, hueso: M }).capsula(B, C, r0, r1, { ...f, hueso: h(a + n) }).capsula(C, D, r1, r2, { ...f, hueso: h(b + n) });
    saca(d, 0.0036, [A, B, C, D], r0 + 0.006, (v, u, k) => { const w = t(v), una = pun(u, oo) < -0.55 ? suave(fin - 0.0125, fin - 0.0110, w) * suave(fin - 0.0006, fin - 0.0022, w) : 0; return mezv(mezv(k, rubor, 0.34 * suave(fin - 0.020, fin - 0.004, w) + 0.16 * Math.exp(-(((w - tn - l1) / 0.006) ** 2))), [1, 0.90, 0.87], 0.7 * una); });
  }
  /* pulgar */
  const u = new Cuerpo(), g = { k: 0.006, hueso: h('pulgar' + n), col: piel }, A = p(0.010, 0.0120, 0.0030), B = p(0.0310, 0.0285, 0.0092), C = p(0.0500, 0.0385, 0.0140); u.capsula(A, B, 0.0112, 0.0094, g).capsula(B, C, 0.0092, 0.0077, g); saca(u, 0.0040, [A, B, C], 0.016, (v, _, k) => mezv(k, rubor, 0.34 * suave(0.042, 0.056, t(v)))); return L;
}

/* ── los agarres ── d: cuánto se doblan índice, su punta, los otros tres y sus puntas · pu: hacia dónde va el pulgar · c: dónde queda lo que se agarra · eje: por dónde sale el mango · x: cuánto se echa atrás la muñeca para tener fuerza */
const LADO = [0, 1, 0];
export const AGARRES = {
  suelta: { d: [0.26, 0.36, 0.40, 0.50], pu: [0.84, 0.44, 0.30], c: [0.052, 0, 0.012], eje: LADO, x: 0 },
  abierta: { d: [0.02, 0.05, 0.05, 0.08], pu: [0.68, 0.72, 0.08], c: [0.046, 0, 0.015], eje: LADO, x: 0.10 },
  llana: { d: [-0.10, 0.12, -0.08, 0.12], pu: [0.76, 0.64, 0.10], c: [0.040, 0, 0.0155], eje: LADO, x: 0.30 },
  cuenco: { d: [0.36, 0.40, 0.42, 0.48], pu: [0.60, 0.70, 0.40], c: [0.056, 0.004, 0.0215], eje: LADO, x: 0.06 },
  puno: { d: [0.92, 1.22, 1.00, 1.30], pu: [0.74, 0.02, 0.67], c: [0.0465, 0, 0.0232], eje: LADO, x: 0.20 },
  cierra: { d: [1.25, 1.45, 1.32, 1.50], pu: [0.72, -0.10, 0.68], c: [0.046, 0, 0.020], eje: LADO, x: 0.10 },
  pinza: { d: [0.62, 0.82, 1.02, 1.12], pu: [0.90, 0.02, 0.44], c: [0.0670, 0.0170, 0.0310], eje: [-0.60, 0.56, -0.57], x: 0.18 },
  mango: { d: [0.88, 1.18, 1.00, 1.30], pu: [0.90, 0.10, 0.43], c: [0.0465, 0, 0.0232], eje: [0.66, 0.75, 0], x: 0.10 },
  filo: { d: [0.40, 0.30, 0.95, 1.25], pu: [0.86, 0.12, 0.50], c: [0.0520, 0.006, 0.0240], eje: [-0.75, 0.55, 0.0], x: 0.12 },
  miga: { d: [0.66, 0.62, 0.76, 0.70], pu: [0.88, 0.02, 0.48], c: [0.0700, 0.010, 0.0330], eje: LADO, x: 0.10 },
  garra: { d: [0.44, 0.78, 0.50, 0.84], pu: [0.80, 0.36, 0.48], c: [0.0720, 0.004, 0.0330], eje: LADO, x: 0.12 },
  teclas: { d: [0.34, 0.52, 0.38, 0.56], pu: [0.86, 0.42, 0.28], c: [0.0760, 0, 0.0300], eje: LADO, x: 0.22 },
  punta: { d: [0.02, 0.06, 1.18, 1.40], pu: [0.78, 0.04, 0.62], c: [0.0960, 0.0212, 0.004], eje: LADO, x: 0 },
};

/** Agarrar algo redondo de radio r: los dedos se curvan lo que pida. */
export const bola = (r, o = {}) => { const a = 0.026 / (r + 0.0105), b = 0.023 / (r + 0.0105), c = [0.049, 0.004, 0.0142 + r], t = r < 0.06 ? sum(c, por(uni([-0.10, 0.95, -0.10]), r + 0.007)) : [0.030, 0.060, 0.040]; return { d: [lim(a * 1.00, 0.10, 1.2), lim(b * 1.15, 0.12, 1.4), lim(a * 1.10, 0.12, 1.3), lim(b * 1.25, 0.14, 1.5)], pu: uni(res(t, PUL)), c, eje: LADO, x: 0.06, ...o }; };

/** Gira la mano desde el antebrazo (Qf, en el mundo) hasta que su «eje» mire a «v»: primero el antebrazo sobre sí mismo, que da para mucho, y luego la muñeca, que da para poco. */
export function muneca(Qf, l, { eje = [0, 0, 1], v, tope = 0.6, x = 0 }) {
  const D = gira(Qf, vMano(l, [1, 0, 0])), e0 = vMano(l, uni(eje)), Qb = x ? gporg(Qf, giro([0, 0, 1], l * x)) : Qf, plano = (a) => mas(a, D, -pun(a, D)), a = plano(gira(Qb, e0)), b = plano(v), la = Math.hypot(...a), lb = Math.hypot(...b);
  const fi = la > 0.05 && lb > 1e-3 ? Math.atan2(pun(cruz(a, b), D), pun(a, b)) * suave(0.08, 0.32, lb) : 0, Q1 = gporg(giro(D, lim(fi, -1.9, 1.9)), Qb), s = entre(uni(gira(Q1, e0)), uni(v)), an = 2 * Math.acos(lim(Math.abs(s[3]), 0, 1)); return guni(gporg(an > tope ? gmez(NADA, s, tope / an) : s, Q1));
}
/** Dobla lo justo la muñeca (hasta «tope») para que lo que sale por «eje» mire a «v». */
export function dobla(Q, l, eje, v, tope) { const s = entre(uni(gira(Q, vMano(l, uni(eje)))), uni(v)), an = 2 * Math.acos(lim(Math.abs(s[3]), 0, 1)); return guni(gporg(an > tope ? gmez(NADA, s, tope / an) : s, Q)); }
/** Un giro de muñeca pedido a la antigua, puesto en su sitio: conserva el giro del antebrazo y deja la muñeca en lo que da de sí una muñeca. */
export function amansa(q, l) { const D = vMano(l, [1, 0, 0]), k = pun(q, D), t = guni([D[0] * k, D[1] * k, D[2] * k, q[3]]), s = gporg(q, ginv(t)), an = 2 * Math.acos(lim(Math.abs(s[3]), 0, 1)), f = Math.min(0.30, 0.42 / Math.max(an, 1e-3)); return gporg(gmez(NADA, s, f), t); }

/* ── un brazo ── */
export class Brazo {
  constructor(H, n, l) { const h = H.h, A = AGARRES.suelta; this.H = H; this.n = n; this.l = l; this.b = h['hombro' + n]; this.m = h['mano' + n]; this.f = ['indice', 'indiceb', 'dedos', 'dedosb'].map((k) => h[k + n]); this.pu = h['pulgar' + n]; this.qr = NADA; this.on = false; this.t = [0, 0, 0]; this.o = new Muelle([0, 0, 0], 2.4, 1); this.g = new Muelle([...A.d, ...A.pu, ...A.c], 5.5, 1); this.c = [...A.c]; this.pr = vMano(l, REPOSO); }
  /** Dónde está ahora mismo lo que agarra la mano (en el mundo). */
  centro() { return this.H.punto(this.m.n, pMano(this.l, this.c)); }
  /** Dónde va a quedar la mano si en este fotograma se le pide ir a P (en el mundo): en P, salvo mientras llega. */
  llega(P) { const H = this.H, T = por(gira(ginv(H.q), res(H.dentro(P), H.p)), 1 / H.k); let o; if (!this.on) o = res(por(gira(ginv(H.q), res(this.centro(), H.p)), 1 / H.k), T); else { const j = res(this.t, T); o = Math.hypot(...j) > 0.012 ? sum(this.o.v, j) : this.o.v; } const v = gira(H.q, por(o, H.k)); return sum(P, H.ex ? por(gira(H.ex.q, v), H.ex.s) : v); }
  /** Los ejes de la mano en el mundo: dedos, lado del pulgar y palma. */
  ejes() { const q = this.m.wq, l = this.l; return { d: gira(q, vMano(l, [1, 0, 0])), e: gira(q, vMano(l, [0, 1, 0])), m: gira(q, vMano(l, [0, 0, 1])) }; }
  /** Cierra los dedos según el agarre (un nombre, o de 0 a 1 = de suelta a puño). ci: más o menos cerrado; te: dedos que teclean. */
  dedos(dt, t, a, { ci = 1, te = 0 } = {}) {
    const S = AGARRES.suelta, N = typeof a === 'number', A = N ? AGARRES.puno : a && a.d ? a : AGARRES[a] || S, v = N ? lim(a) : 1, m = (k, c = 1) => A[k].map((x, i) => mez(S[k][i], x * c, v)), T = this.g.paso(dt, [...m('d', ci), ...m('pu'), ...m('c')]), vive = (i) => 0.025 * Math.sin(t * (1.1 + 0.23 * i) + i * 1.9 + this.l);
    this.f.forEach((b, i) => { b.q = giro([0, 0, 1], -this.l * (T[i] + vive(i) + (te ? te * Math.max(0, Math.sin(t * (i < 2 ? 15.3 : 11.7) + this.l + (i < 2 ? 0 : 2))) * (i % 2 ? 0.4 : 1) : 0))); }); this.pu.q = entre(this.pr, uni(vMano(this.l, [T[4], T[5], T[6]]))); this.c = [T[7], T[8], T[9]]; return A;
  }
  /** Deja el brazo puesto. libre: adónde iría la muñeca por su cuenta (en su cuerpo) y mu, su muelle.
   *  sp: lo que se pide { p: dónde está lo que se agarra (en el mundo), a: agarre, m: hacia dónde mira la palma, e: por dónde sale el mango, d: hacia dónde señalan los dedos, w: 1 si esas direcciones son del mundo, tope, dv: vaivén de lado, fl: vaivén de arriba abajo }.
   *  gw: cuánto manda el gesto (0–1); gq: giro a la antigua; ag: agarre si no se dice otro. */
  paso(dt, t, { libre, mu, sp, gw = 1, gq, ag = 0, al, li, K = 1 }) {
    const { H, l, b, m } = this, ik = b.ik, A = this.dedos(dt, t, sp && sp.a !== undefined ? sp.a : ag, sp || {}), T = sp && sp.p ? li(H.dentro(sp.p)) : null, off = por(vMano(l, this.c), K);
    const quiere = (Qf) => { let r; if (sp && (sp.m || sp.e || sp.d)) { const mu = (v) => (sp.w ? uni(H.dentroV(v)) : gira(H.q, uni(v))), otro = sp.m && (sp.e || sp.d); let Q = muneca(Qf, l, { eje: sp.m ? [0, 0, 1] : sp.e ? A.eje : [1, 0, 0], v: mu(sp.m || sp.e || sp.d), tope: otro ? 0.16 : sp.tope ?? (sp.e ? 0.46 : 0.66), x: A.x }); if (otro) Q = dobla(Q, l, sp.e ? A.eje : [1, 0, 0], mu(sp.e || sp.d), sp.tope ?? 0.56); r = gporg(ginv(Qf), Q); } else r = gq ? amansa(gq, l) : giro([0, 0, 1], -l * 0.08); if (sp && (sp.dv || sp.fl)) r = gporg(r, gporg(giro(vMano(l, [0, 0, 1]), sp.dv || 0), giro([0, 0, 1], -l * (sp.fl || 0)))); return gw < 1 ? gmez(NADA, r, gw) : guni(r); };
    const suelta = (q) => { this.qr = gmez(this.qr, q, 1 - Math.exp(-dt * (sp && sp.rap ? sp.rap : 13))); }; H.sube(b.n);
    if (T) {
      /* la mano va clavada a lo que agarra; si le cambian el sitio de golpe, llega deslizándose */
      if (!this.on) { this.on = true; this.o.salta(res(li(this.centro()), T)); } else { const j = res(this.t, T); if (Math.hypot(...j) > 0.012 + dt * 1.5) this.o.v = sum(this.o.v, j); } this.t = T;
      const P = al(sum(T, this.o.paso(dt, [0, 0, 0]))); let W, Qh = gporg(ik.B.fijo || b.wq, this.qr); for (let i = 0; i < 3; i++) { W = res(P, gira(Qh, off)); if (gw < 1) W = mezv(al(libre), W, gw); ik.meta = W; H.dobla(b); if (!i) suelta(quiere(ik.B.fijo)); Qh = guni(gporg(ik.B.fijo, this.qr)); } mu.salta(li(W));
    } else { this.on = false; ik.meta = al(mu.paso(dt, libre)); H.dobla(b); suelta(quiere(ik.B.fijo)); }
    m.q = this.qr;
  }
}
/** Un bocado de principio a fin (u de 0 a 1): sube, cuánto ha subido la mano; den, cuánto ha entrado en la boca; carga, lo que lleva la cuchara; y lo que hace la boca, para U.come(). la: en qué carrillo mastica. */
export function bocado(u, la = 1) { const m = (a, b, c, d) => suave(a, b, u) * (1 - suave(c, d, u)); return { sube: m(0.10, 0.30, 0.445, 0.63), den: m(0.300, 0.345, 0.395, 0.435), carga: u < 0.39 ? suave(0.06, 0.10, u) : 0, cuch: Math.sin(lim(u / 0.105) * Math.PI), traga: m(0.885, 0.915, 0.93, 0.97), rico: suave(0.46, 0.56, u) * (1 - suave(0.97, 1, u)), boca: { ab: m(0.215, 0.295, 0.345, 0.378), la: m(0.352, 0.385, 0.415, 0.46), ma: m(0.45, 0.50, 0.83, 0.89), ca: la * m(0.44, 0.52, 0.80, 0.90) } }; }
/** Beber (u de 0 a 1): sube la taza, el borde toca los labios, se inclina, baja, y el gusto que da. */
export const SORBO = 6.2, faseSorbo = (u) => { const m = (a, b, c, d) => suave(a, b, u) * (1 - suave(c, d, u)); return { sube: m(0.14, 0.33, 0.66, 0.86), toca: m(0.33, 0.37, 0.61, 0.66), sorbe: m(0.36, 0.45, 0.56, 0.63), sopla: m(0.03, 0.06, 0.13, 0.17), abre: m(0.31, 0.36, 0.60, 0.64), gusto: m(0.61, 0.64, 0.68, 0.75), traga: m(0.66, 0.70, 0.72, 0.78) }; };
/** Una taza: dónde está, cómo la coge cada mano (el asa con la derecha, la izquierda la abraza) y qué hacen la boca y la cabeza. sopla: 1 si quema. */
export function sorbo(U, u, { inclina = 0.75, sopla = 0, reposo = [-0.004, 0.690, 0.215], alto = 0.083, r = 0.0395 } = {}) {
  const f = faseSorbo(u), y = giro([0, 1, 0], U.ang), Q = gporg(y, giro([1, 0, 0], -inclina * f.sorbe - 0.10 * f.toca)), L = U.labios(mez(0.050, 0.003, f.toca), -0.004), p = mezv(U.delante(reposo), res(L, gira(Q, [0, alto, -r])), f.sube), en = (v) => sum(p, gira(Q, v));
  return { p, Q, q: gporg(Q, giro([0, 1, 0], Math.PI)), f, D: { p: en([-0.0665, 0.043, 0]), a: 'puno', e: gira(Q, [0, 1, 0]), w: 1 }, I: { p: en([0.041, 0.034, 0.004]), a: bola(0.041), m: [1, 0.12, 0] }, boca: { ab: 0.24 * f.abre, la: 0.8 * f.toca, inf: Math.max(sopla * f.sopla, 0.35 * f.gusto) }, cab: [0.10 - 0.12 * f.sube - 0.13 * f.sorbe + 0.10 * f.traga, 0, 0] };
}
/** Llevarse a la boca lo que se tiene en la mano. largo: de la mano a la punta que se muerde; d: hacia dónde queda la mano, vista desde la boca. */
export function aBoca(U, u, { largo = 0.036, d = [-0.62, -0.35, 0.70], reposo = [-0.085, 0.800, 0.235], a = 'miga', m = [0.72, 0.42, -0.45], la = 1 } = {}) { const B = bocado(u, la), e = gira(U.H.q, uni(d)), M = sum(U.labios(mez(0.040, -0.008, B.den), -0.003), por(e, largo)); return { B, e, D: { p: mezv(U.delante(reposo), M, B.sube), a, m } }; }
/** Reparte lo que se pide a la mano derecha en espejo para la izquierda. */
export const espejo = (s) => { const f = (v) => v && [-v[0], v[1], v[2]]; return { ...s, m: f(s.m), e: f(s.e), d: f(s.d), dv: s.dv ? -s.dv : 0 }; };
export const cerca = (a, b, r) => dist(a, b) < r;
