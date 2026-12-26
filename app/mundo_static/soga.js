/* Spec 066 · La soga de la lámpara: tres cabos torcidos, un gancho de hierro en la viga y un peso de verdad.
 * La física va en pasos de 1/240 s. La soga no estira pero sí se afloja: si empujas fuerte, la lámpara sube, la soga se comba y al caer da el tirón.
 * La lámpara es un palo con peso arriba (la anilla) y abajo (el mimbre), así que cabecea respecto a la soga; y la soga se tuerce y se destuerce sola.
 * El dibujo es una soga entera, sin costuras: ojal en el gancho → tramo recto → ojal en la anilla, con dos ligadas de hilo que tapan los empalmes. */
import { TAU, lim, mez, sum, res, por, mas, cruz, uni, largo, pun, dist, gira, gporg, giro, entre, curva, dado, col } from './mates.js';

const G = 9.81, PASO = 1 / 240, MA = 0.35, MB = 0.65, NUDOS = 9, CABOS = 3, CARAS = 8, OJAL = 24, TRAMO = 66, HEBRAS = 90, LIGA = 17, LADOS = 14;
const R1 = 0.0072, R2 = R1 * 1.155, TIRO = 0.098, BARRA = 0.0055, CUELLO = 0.078, ANCHO = 0.024; /* radio de cada cabo, a qué distancia del centro va, cada cuánto da una vuelta; y el ojal */
export const GORDO = R1 + R2; const PEND = R2 * TAU / TIRO, GIRA = 1 / Math.sqrt(1 + PEND * PEND); /* cuánto se inclina cada cabo; y cuánto gira su sección respecto al centro de la soga por vuelta */

export class Colgante {
  /** cosa: lo que cuelga (con su p0); gancho: centro de la barra donde se apoya el ojal; alto: a qué altura del centro de la cosa está la anilla. */
  constructor(malla, cosa, { gancho, alto, vara = 0.30, mat, obj = cosa.obj }) {
    this.c = cosa; this.H = [...gancho]; this.alto = alto; this.vara = vara; this.a = sum(cosa.p0, [0, alto, 0]); this.b = mas(this.a, [0, -1, 0], vara); this.L = dist(this.H, this.a); this.va = [0, 0, 0]; this.vb = [0, 0, 0]; this.tor = 0; this.vt = 0; this.tira = null; this.tiron = 0; this.floja = 0; this.calma = 9; this.dor = false; this.cresta = 0; this.ro = 0;
    this.x = Array.from({ length: NUDOS }, (_, i) => mas(this.H, res(this.a, this.H), i / (NUDOS - 1))); this.xa = this.x.map((q) => [...q]); this.m = malla; this.v0 = malla.nv; this.hila(malla, mat, obj); this.escribe();
  }

  /* ── física ── */
  /** Un empujón: velocidad (m/s) hacia (x, z) y algo de torsión. */
  empuja(x, z, t = 0) { this.vb[0] += x; this.vb[2] += z; this.va[0] += x * 0.55; this.va[2] += z * 0.55; this.vt += t; this.dor = false; this.calma = 0; }
  /** La mano la lleva hasta q (null: la suelta). Nunca más lejos de lo que da la soga, ni contra el techo. */
  agarra(q) { if (!q) { this.tira = null; this.calma = 0; return; } const H = this.H, d = res(q, H); d[1] = Math.min(d[1], -0.42); const l = largo(d), t = this.L + this.vara; this.tira = l > t ? mas(H, d, t / l) : sum(H, d); this.dor = false; this.calma = 0; }
  sub(h, vi) {
    const { H, L, vara, va, vb } = this, a = this.a, b = this.b, v0 = largo(vb), k = Math.exp(-h * (0.16 + 0.55 / (1 + v0 / 0.10))); va[1] -= G * h; vb[1] -= G * h; vb[0] += vi[0] * h; vb[2] += vi[2] * h;
    if (this.tira) { const f = res(por(res(this.tira, b), 300), por(vb, 30)), l = largo(f), q = l > 110 ? 110 / l : 1; for (let e = 0; e < 3; e++) { vb[e] += f[e] * q * h + (e === 1 ? G * h : 0); va[e] += f[e] * q * h * 0.35; } }
    /* roce de la anilla: el cabeceo de la lámpara se gasta antes que el balanceo */
    const s = uni(res(a, H)), u = uni(res(b, a)), la = Math.max(0.05, dist(a, H)), pa0 = res(va, por(s, pun(va, s))), r = res(vb, va), pr = res(r, por(u, pun(r, u))); for (let e = 0; e < 3; e++) { const d = -(pr[e] / vara - pa0[e] / la) * vara * 2.4 * h; vb[e] = (vb[e] + d * MA) * k; va[e] = (va[e] - d * MB) * k; }
    let A = mas(a, va, h), B = mas(b, vb, h), tenso = 0; for (let i = 0; i < 9; i++) { let d = res(B, A), l = largo(d) || 1e-6, e = (l - vara) / l; A = mas(A, d, e * MB); B = mas(B, d, -e * MA); d = res(A, H); l = largo(d); if (l > L) { tenso = Math.max(tenso, l - L); A = mas(H, d, L / l); } } { const d = res(B, A); B = mas(A, d, vara / (largo(d) || 1e-6)); }
    if (B[1] > H[1] - 0.40) B[1] = H[1] - 0.40; this.va = por(res(A, a), 1 / h); this.vb = por(res(B, b), 1 / h); const la1 = dist(A, H);
    if (la1 < L - 0.004) this.floja = Math.max(this.floja, L - la1); else if (this.floja > 0.014 && tenso > 0) { const g = tenso / h; if (g > 0.25) { this.tiron = Math.max(this.tiron, g); const n = uni(res(H, A)); this.va = mas(this.va, n, g * 0.16); this.vb = mas(this.vb, n, g * 0.12); this.vt += (this.azar() - 0.5) * g * 1.6; } this.floja = 0; } else this.floja = 0;
    this.a = A; this.b = B; this.vt += (-1.25 * this.tor - 0.30 * this.vt) * h; this.tor += this.vt * h;
  }
  azar() { return Math.random(); }
  /** Lo suelto que le dé un golpe la mueve (y rebota). */
  choca(L) { const C = this.c.p; for (const b of L) { if (b.dor || !b.c.ver) continue; const d = res(b.p, C), l = largo(d), r = 0.20 + b.R * (b.bola ? 1 : 0.7); if (l > r || l < 1e-4) continue; const n = por(d, 1 / l), v = b.bola ? b.v : por(res(b.x[0], b.a[0]), 120), x = pun(res(v, this.vb), n); if (x > -0.15) continue; const m = lim(1 / b.im / 0.9, 0.12, 0.8); this.empuja(n[0] * x * m, n[2] * x * m, (this.azar() - 0.5) * 2); if (b.bola) { b.v = mas(b.v, n, -x * 1.5); b.p = mas(C, n, r + 0.005); } this.tocada = Math.max(this.tocada || 0, -x); } }
  /** Devuelve true si se ha movido (hay que volver a colocarla). */
  paso(dt, { viento = 0, t = 0, cosas = [] } = {}) {
    this.choca(cosas); const v = Math.max(0, viento - 0.75) * 0.5, vi = v > 0 ? [Math.sin(t * 1.7) * v * 0.6, 0, (0.6 + Math.sin(t * 2.3)) * v] : [0, 0, 0]; if (v > 0) { this.dor = false; this.calma = 0; } if (this.dor) return false;
    const n = lim(Math.round(dt / PASO), 1, 12), h = Math.min(dt / n, 1 / 190); for (let i = 0; i < n; i++) this.sub(h, vi); this.nudos(Math.min(dt, 0.033));
    const d = uni(res(this.b, this.a)), c = this.c; c.q = gporg(entre([0, -1, 0], d), giro([0, 1, 0], this.tor)); c.p = mas(this.a, d, this.alto);
    const ro = Math.hypot(this.a[0] - this.H[0], this.a[2] - this.H[2]); if (ro > this.ro) this.va_ = true; else if (this.va_ && ro > 0.09) { this.va_ = false; this.cresta = ro; } this.ro = ro;
    if (!this.tira && Math.hypot(this.a[0] - this.H[0], this.a[2] - this.H[2], this.b[0] - this.H[0], this.b[2] - this.H[2]) < 0.0022 && largo(this.vb) < 0.006 && Math.abs(this.tor) < 0.012 && Math.abs(this.vt) < 0.012) this.calma += dt; else this.calma = 0; if (this.calma > 0.5) this.reposa(); this.escribe(); return true;
  }
  reposa() { const c = this.c; this.a = sum(c.p0, [0, this.alto, 0]); this.b = mas(this.a, [0, -1, 0], this.vara); this.va = [0, 0, 0]; this.vb = [0, 0, 0]; this.vt = 0; this.tor = 0; this.dor = true; c.p = [...c.p0]; c.q = [...c.q0]; this.x = this.x.map((_, i) => mas(this.H, res(this.a, this.H), i / (NUDOS - 1))); this.xa = this.x.map((q) => [...q]); }
  /** Los nudos de la soga: pesan un poco, no estiran y, como es gorda, no se doblan en ángulo. */
  nudos(dt) {
    const { x, xa } = this, n = NUDOS - 1, l = this.L / n; for (let s = 0; s < 2; s++) { const h = dt / 2; for (let i = 1; i < n; i++) { const p = x[i], q = xa[i], v = res(p, q); xa[i] = [...p]; x[i] = [p[0] + v[0] * 0.985, p[1] + v[1] * 0.985 - G * h * h, p[2] + v[2] * 0.985]; } x[0] = [...this.H]; x[n] = [...this.a];
      for (let k = 0; k < 14; k++) { for (let i = 0; i < n; i++) { const d = res(x[i + 1], x[i]), L = largo(d) || 1e-6, a = i > 0 ? 1 : 0, b = i < n - 1 ? 1 : 0; if (!(a + b)) continue; const e = (L - l) / L / (a + b); if (a) x[i] = mas(x[i], d, e); if (b) x[i + 1] = mas(x[i + 1], d, -e); } for (let i = 0; i < n - 1; i++) { const d = res(x[i + 2], x[i]), L = largo(d) || 1e-6, m = l * 1.86; if (L >= m) continue; const a = i > 0 ? 1 : 0, b = i + 2 < n ? 1 : 0, e = (L - m) / L / Math.max(1, a + b) * 0.6; if (a) x[i] = mas(x[i], d, e); if (b) x[i + 2] = mas(x[i + 2], d, -e); } } }
  }

  /* ── dibujo ── */
  /** El recorrido entero: ojal de arriba, tramo y ojal de abajo. */
  camino() {
    const X = this.x, n = NUDOS - 1, P = [], d0 = uni(res(X[1], X[0])), d1 = uni(res(X[n], X[n - 1])), q = giro([0, 1, 0], this.tor), l0 = uni(cruz(d0, [1, 0, 0])), l1 = uni(cruz(d1, gira(q, [1, 0, 0]))), al = BARRA + GORDO, me = (CUELLO - al) / 2, se = (CUELLO + al) / 2, ojo = (c, d, l, t) => { const a = Math.sin(t) * Math.sin(t / 2) / 0.77 * ANCHO; return [c[0] + d[0] * (me + se * Math.cos(t)) + l[0] * a, c[1] + d[1] * (me + se * Math.cos(t)) + l[1] * a, c[2] + d[2] * (me + se * Math.cos(t)) + l[2] * a]; };
    for (let i = 0; i < OJAL; i++) P.push(ojo(this.H, d0, l0, TAU * (i + 0.5) / OJAL)); const f = CUELLO / this.L; for (let i = 0; i < TRAMO; i++) P.push(curva(X, mez(f, 1 - f, i / (TRAMO - 1)))); const e = por(d1, -1); for (let i = 0; i < OJAL; i++) P.push(ojo(this.a, e, l1, TAU * (i + 0.5) / OJAL)); return P;
  }
  /** Monta los vértices una vez: colores, sombra entre cabos y fibras sueltas. */
  hila(m, mat, obj) {
    const az = dado(77), N = this.N = OJAL * 2 + TRAMO, P = this.camino(), S = this.S = [0]; for (let k = 1; k < N; k++) S.push(S[k - 1] + dist(P[k], P[k - 1])); const g = { p: [], n: [], uv: [], i: [] }, C = [], A = [], yu = [col('#e9c58a'), col('#d9ad6c'), col('#f3d9a6')], pon = (u, v, c, a) => { g.p.push(0, 0, 0); g.n.push(0, 1, 0); g.uv.push(u, v); C.push(c); A.push(a); return C.length - 1; };
    for (let k = 0; k < N; k++) for (let j = 0; j < CABOS; j++) for (let i = 0; i < CARAS; i++) { const f = Math.cos(i / CARAS * TAU - S[k] / TIRO * TAU * GIRA), s = lim((f + 0.9) / 1.35), w = 0.88 + 0.12 * Math.sin(i * 2.4 + j * 2.1) * Math.sin(S[k] * 70 + i * 3 + j), c = yu[(j + i) % 3]; pon(S[k], Math.abs(i / CARAS * 2 - 1) * 0.02, por(c, w * mez(0.62, 1, s)), mez(0.45, 1, s)); }
    for (let k = 0; k < N - 1; k++) for (let j = 0; j < CABOS; j++) for (let i = 0; i < CARAS; i++) { const a = (k * CABOS + j) * CARAS + i, b = (k * CABOS + j) * CARAS + (i + 1) % CARAS, d = CABOS * CARAS; g.i.push(a, b + d, a + d, a, b, b + d); }
    this.F = Array.from({ length: HEBRAS }, () => ({ k: 2 + Math.floor(az() * (N - 5)), j: Math.floor(az() * CABOS), a: (az() - 0.5) * 2.6, l: 0.006 + az() * 0.011, s: (az() - 0.5) * 1.6, v: pon(0, 0, yu[2], 1), b: pon(0, 0.01, yu[2], 1), c: pon(0.01, 0, yu[2], 1) })); for (const f of this.F) g.i.push(f.v, f.b, f.c, f.v, f.c, f.b);
    this.LG = C.length; const os = col('#b0713f'); for (let e = 0; e < 2; e++) for (let k = 0; k < LIGA; k++) for (let i = 0; i < LADOS; i++) pon(k * 0.004, Math.abs(i / LADOS * 2 - 1) * 0.04, por(os, k % 2 ? 0.55 : 1), k % 2 ? 0.45 : 1); for (let e = 0; e < 2; e++) for (let k = 0; k < LIGA - 1; k++) for (let i = 0; i < LADOS; i++) { const o = this.LG + (e * LIGA + k) * LADOS, a = o + i, b = o + (i + 1) % LADOS; g.i.push(a, b + LADOS, a + LADOS, a, b, b + LADOS); }
    m.pon(g, { mat, obj, gi: false, col: (p, k) => C[k], ao: (p, q, k) => A[k] }); this.nv = m.nv - this.v0;
  }
  escribe() {
    const P = this.camino(), N = this.N, f = this.m.f, s8 = this.m.s8, v0 = this.v0, W = (v, x, y, z, a, b, c) => { const e = (v0 + v) * 8, B = (v0 + v) * 32 + 12; f[e] = x; f[e + 1] = y; f[e + 2] = z; s8[B] = a * 127; s8[B + 1] = b * 127; s8[B + 2] = c * 127; };
    let u = null; const M = []; for (let k = 0; k < N; k++) { const t = uni(res(P[Math.min(N - 1, k + 1)], P[Math.max(0, k - 1)])); if (!u) u = uni(cruz(t, Math.abs(t[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])); u = uni(res(u, por(t, pun(u, t)))); const v = cruz(t, u), fa = this.S[k] / TIRO * TAU + this.tor * lim((k - OJAL) / TRAMO); M.push([P[k], t, u, v]);
      for (let j = 0; j < CABOS; j++) { const a = fa + j / CABOS * TAU, c = Math.cos(a), s = Math.sin(a), o = [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s], w = [v[0] * c - u[0] * s, v[1] * c - u[1] * s, v[2] * c - u[2] * s], ts = uni([t[0] + w[0] * PEND, t[1] + w[1] * PEND, t[2] + w[2] * PEND]), gk = -this.S[k] / TIRO * TAU * GIRA, e = cruz(ts, o), q = [P[k][0] + o[0] * R2, P[k][1] + o[1] * R2, P[k][2] + o[2] * R2]; M[k].push([q, o, e, ts]); for (let i = 0; i < CARAS; i++) { const x = Math.cos(i / CARAS * TAU + gk), y = Math.sin(i / CARAS * TAU + gk), nx = o[0] * x + e[0] * y, ny = o[1] * x + e[1] * y, nz = o[2] * x + e[2] * y; W((k * CABOS + j) * CARAS + i, q[0] + nx * R1, q[1] + ny * R1, q[2] + nz * R1, nx, ny, nz); } } }
    for (const h of this.F) { const [q, o, e, ts] = M[h.k][4 + h.j], c = Math.cos(h.a), s = Math.sin(h.a), n = [o[0] * c + e[0] * s, o[1] * c + e[1] * s, o[2] * c + e[2] * s], p = mas(q, n, R1 * 0.9), z = uni(mas(n, ts, h.s)), g = mas(p, z, h.l); W(h.v, p[0] + ts[0] * 0.0006, p[1] + ts[1] * 0.0006, p[2] + ts[2] * 0.0006, ...n); W(h.b, p[0] - ts[0] * 0.0006, p[1] - ts[1] * 0.0006, p[2] - ts[2] * 0.0006, ...n); W(h.c, ...g, ...n); }
    for (let e = 0; e < 2; e++) { const k0 = e ? OJAL + TRAMO - 1 : OJAL, [, t, x, y] = M[k0], c0 = P[k0], sg = e ? -1 : 1; for (let k = 0; k < LIGA; k++) { const c = mas(c0, t, sg * (k * 0.0026 - 0.010)), r = GORDO + 0.0008 + 0.0055 * Math.max(0, 1 - k / 6) ** 1.5 + (k % 2 ? 0 : 0.0017) - (k === 0 || k === LIGA - 1 ? 0.004 : 0); for (let i = 0; i < LADOS; i++) { const a = sg * i / LADOS * TAU, C = Math.cos(a), S = Math.sin(a), n = [x[0] * C + y[0] * S, x[1] * C + y[1] * S, x[2] * C + y[2] * S]; W(this.LG + (e * LIGA + k) * LADOS + i, c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r, ...n); } } }
  }
}
