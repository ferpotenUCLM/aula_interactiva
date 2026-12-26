/* Spec 065 · Esqueletos: huesos con padre, brazos y patas que alcanzan un punto (cinemática inversa de dos huesos) y caminos por el suelo sin chocar con los muebles. */
import { lim, sum, res, por, mas, cruz, uni, pun, dist, gira, ginv, guni, gporg, TAU } from './mates.js';

/** Giro que lleva los ejes x, y, z a estas tres direcciones. */
export const deEjes = (X, Y, Z) => { const t = X[0] + Y[1] + Z[2]; if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(Y[2] - Z[1]) / s, (Z[0] - X[2]) / s, (X[1] - Y[0]) / s, s / 4]; } if (X[0] > Y[1] && X[0] > Z[2]) { const s = Math.sqrt(1 + X[0] - Y[1] - Z[2]) * 2; return [s / 4, (Y[0] + X[1]) / s, (Z[0] + X[2]) / s, (Y[2] - Z[1]) / s]; } if (Y[1] > Z[2]) { const s = Math.sqrt(1 + Y[1] - X[0] - Z[2]) * 2; return [(Y[0] + X[1]) / s, s / 4, (Z[1] + Y[2]) / s, (Z[0] - X[2]) / s]; } const s = Math.sqrt(1 + Z[2] - X[0] - Y[1]) * 2; return [(Z[0] + X[2]) / s, (Z[1] + Y[2]) / s, s / 4, (X[1] - Y[0]) / s]; };
/** Ejes con x en la dirección d y z lo más cerca posible de «polo». */
export const mirando = (d, polo) => { const x = uni(d); let z = res(polo, por(x, pun(polo, x))); if (Math.hypot(...z) < 1e-4) z = Math.abs(x[1]) < 0.9 ? res([0, 1, 0], por(x, x[1])) : res([0, 0, 1], por(x, x[2])); z = uni(z); return deEjes(x, cruz(z, x), z); };

export class Huesos {
  /** L: [[nombre, padre, sitio en reposo], …] en orden (el padre, antes). */
  constructor(L) { this.L = L.map(([n, pa, p], i) => ({ n, i, pa: pa === null ? -1 : L.findIndex((x) => x[0] === pa), p, q: [0, 0, 0, 1], d: [0, 0, 0], s: [1, 1, 1], e: 1, we: 1, wp: [...p], wq: [0, 0, 0, 1], ik: null, fijo: null })); this.h = Object.fromEntries(this.L.map((b) => [b.n, b])); this.p = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.k = 1; this.sq = 1; this.ex = null; }
  /** e: tamaño propio de cada hueso, que heredan los que cuelgan de él. */
  /** Tres huesos seguidos que persiguen un punto. polo: hacia dónde se dobla la articulación en reposo. */
  cadena(a, b, c, polo) { const A = this.h[a], B = this.h[b], C = this.h[c], e = res(B.p, A.p), f = res(C.p, B.p); A.ik = { B, C, l1: Math.hypot(...e), l2: Math.hypot(...f), r1: ginv(mirando(e, polo)), r2: ginv(mirando(f, polo)), meta: [...C.p], polo: [...polo], estira: 1 }; return A.ik; }
  calcula() { for (const b of this.L) this.pone(b); }
  /** Coloca un hueso a partir de su padre, que ya tiene que estar puesto. */
  pone(b) { const K = this.k; if (b.pa < 0) { b.we = b.e; b.wq = gporg(this.q, b.q); b.wp = sum(this.p, gira(this.q, por(sum(b.p, b.d), K))); return; } const P = this.L[b.pa]; b.we = P.we * b.e; b.wp = sum(P.wp, gira(P.wq, por(sum(res(b.p, P.p), b.d), K * P.we))); if (b.fijo) b.wq = b.fijo; else if (b.ik) this.dobla(b); else b.wq = gporg(P.wq, b.q); }
  /** Dobla una cadena de tres para que la punta llegue a su meta. */
  dobla(b) { const K = this.k, i = b.ik, l1 = i.l1 * K, l2 = i.l2 * K, v = res(i.meta, b.wp), D = Math.hypot(...v) || 1e-5, d = lim(D, Math.abs(l1 - l2) + 0.004, (l1 + l2) * 0.9995), u = por(v, 1 / D), a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); let w = res(i.polo, por(u, pun(i.polo, u))); if (Math.hypot(...w) < 1e-4) w = [0, 0, 1]; w = uni(w); const E = sum(b.wp, sum(por(u, a), por(w, h))), F = mas(b.wp, u, d); b.wq = guni(gporg(mirando(res(E, b.wp), w), i.r1)); i.B.fijo = guni(gporg(mirando(res(F, E), w), i.r2)); }
  /** Pone solo los huesos que van de la raíz a este: sirve para saber dónde está el hombro antes de resolver el brazo. */
  sube(n) { const C = []; for (let x = this.h[n]; x; x = this.L[x.pa]) C.push(x); for (let i = C.length - 1; i >= 0; i--) this.pone(C[i]); }
  /** Un empujón a todo el cuerpo ya puesto (tumbarse, dar una voltereta, encogerse, flotar). ex: { c: punto que no se mueve, q: giro, s: tamaño, d: cuánto se desplaza }. */
  fuera(p) { const E = this.ex; return E ? sum(sum(E.c, E.d), gira(E.q, por(res(p, E.c), E.s))) : p; }
  /** Lo contrario: un punto del mundo, visto antes del empujón. */
  dentro(p) { const E = this.ex; return E ? sum(E.c, por(gira(ginv(E.q), res(res(p, E.c), E.d)), 1 / E.s)) : p; }
  /** Y una dirección. */
  dentroV(v) { const E = this.ex; return E ? gira(ginv(E.q), v) : v; }
  /** Punto del cuerpo (en reposo) llevado al mundo por un hueso. */
  punto(n, v) { const b = this.h[n]; return sum(b.wp, gira(b.wq, por(res(v, b.p), this.k * b.we))); }
  /** Escribe las matrices desde el objeto «de». sq: estira (>1) o aplasta (<1) todo el cuerpo a lo alto. */
  escribe(objs, de) { const K = this.k, sy = this.sq, sx = 1 / Math.sqrt(sy), S = [sx, sy, sx]; for (const b of this.L) { const [x, y, z, w] = b.wq, k = K * b.we, s0 = b.s[0] * k, s1 = b.s[1] * k, s2 = b.s[2] * k, o = (de + b.i) * 12, m = [(1 - 2 * (y * y + z * z)) * s0, 2 * (x * y - z * w) * s1, 2 * (x * z + y * w) * s2, 2 * (x * y + z * w) * s0, (1 - 2 * (x * x + z * z)) * s1, 2 * (y * z - x * w) * s2, 2 * (x * z - y * w) * s0, 2 * (y * z + x * w) * s1, (1 - 2 * (x * x + y * y)) * s2]; for (let f = 0; f < 3; f++) { const t = b.wp[f] - m[f * 3] * b.p[0] - m[f * 3 + 1] * b.p[1] - m[f * 3 + 2] * b.p[2]; objs[o + f * 4] = m[f * 3] * S[f]; objs[o + f * 4 + 1] = m[f * 3 + 1] * S[f]; objs[o + f * 4 + 2] = m[f * 3 + 2] * S[f]; objs[o + f * 4 + 3] = t * S[f] + this.p[f] * (1 - S[f]); } if (this.ex) for (let j = 0; j < 4; j++) { const v = [objs[o + j], objs[o + 4 + j], objs[o + 8 + j]], r = j < 3 ? por(gira(this.ex.q, v), this.ex.s) : this.fuera(v); objs[o + j] = r[0]; objs[o + 4 + j] = r[1]; objs[o + 8 + j] = r[2]; } } }
}

/** Giro de la cabeza (local al pecho) para mirar un punto: [cabeceo, vuelta], con tope. q: giro del pecho en el mundo; o: dónde está la cabeza. */
export const haciaDonde = (q, o, p, topeV = 1.15, topeC = 0.75) => { const v = gira(ginv(q), res(p, o)); return [lim(-Math.atan2(v[1], Math.hypot(v[0], v[2])), -topeC, topeC), lim(Math.atan2(v[0], v[2]), -topeV, topeV)]; };
/** Diferencia más corta entre dos ángulos. */
export const vuelta = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

/** El suelo en cuadritos, para ir de un sitio a otro rodeando los muebles. */
export class Suelo {
  constructor({ x0 = -5.9, x1 = 5.9, z0 = -3.15, z1 = 3.15, c = 0.13 } = {}) { this.x0 = x0; this.z0 = z0; this.c = c; this.nx = Math.ceil((x1 - x0) / c) + 1; this.nz = Math.ceil((z1 - z0) / c) + 1; this.D = new Float32Array(this.nx * this.nz).fill(9); this.x1 = x1; this.z1 = z1; }
  /** Distancia de cada cuadrito al mueble más cercano. alto: solo cuentan los que estorban por debajo de esa altura. */
  pon(duros, alto = 1.2, menos = 0.06) { const { nx, nz, c } = this; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = this.x0 + i * c, z = this.z0 + j * c; let d = Math.min(x - this.x0, this.x1 - x, z - this.z0, this.z1 - z) + 0.12; for (const b of duros) { if (b.c[1] - b.h[1] > alto || b.c[1] + b.h[1] < menos || b.blando) continue; const a = b.y || 0, dx = x - b.c[0], dz = z - b.c[2], u = Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) - b.h[0], v = Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) - b.h[2]; d = Math.min(d, Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0)); } this.D[j * nx + i] = d; } }
  k(p) { return lim(Math.round((p[2] - this.z0) / this.c), 0, this.nz - 1) * this.nx + lim(Math.round((p[0] - this.x0) / this.c), 0, this.nx - 1); }
  p(k) { return [this.x0 + (k % this.nx) * this.c, 0, this.z0 + Math.floor(k / this.nx) * this.c]; }
  libre(p, r) { return this.D[this.k(p)] >= r; }
  /** El sitio libre más cercano a un punto. */
  cerca(p, r) { let m = 1e9, q = p; if (this.libre(p, r)) return [p[0], 0, p[2]]; for (let k = 0; k < this.D.length; k++) if (this.D[k] >= r) { const a = this.p(k), d = Math.hypot(a[0] - p[0], a[2] - p[2]); if (d < m) { m = d; q = a; } } return q; }
  recta(a, b, r) { const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.ceil(L / (this.c * 0.6)); for (let i = 1; i < n; i++) if (!this.libre([a[0] + (b[0] - a[0]) * i / n, 0, a[2] + (b[2] - a[2]) * i / n], r)) return false; return true; }
  /** Lista de puntos por los que pasar (sin el de salida). r: lo que ocupa quien anda. */
  camino(a, b, r = 0.2) {
    b = this.cerca(b, r); if (this.recta(a, b, r)) return [b]; const { nx, nz, D } = this, A = this.k(this.cerca(a, r * 0.8)), B = this.k(b), g = new Float32Array(D.length).fill(1e9), de = new Int32Array(D.length).fill(-1), Q = [[0, A]], [bx, bz] = [B % nx, Math.floor(B / nx)]; g[A] = 0; const mete = (f, k) => { Q.push([f, k]); let i = Q.length - 1; while (i) { const p = i - 1 >> 1; if (Q[p][0] <= Q[i][0]) break; [Q[p], Q[i]] = [Q[i], Q[p]]; i = p; } }, saca = () => { const o = Q[0], u = Q.pop(); if (Q.length) { Q[0] = u; let i = 0; for (;;) { let m = i; for (const h of [2 * i + 1, 2 * i + 2]) if (h < Q.length && Q[h][0] < Q[m][0]) m = h; if (m === i) break; [Q[m], Q[i]] = [Q[i], Q[m]]; i = m; } } return o; };
    while (Q.length) { const [, k] = saca(); if (k === B) break; const x = k % nx, z = Math.floor(k / nx); for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dz) continue; const X = x + dx, Z = z + dz; if (X < 0 || Z < 0 || X >= nx || Z >= nz) continue; const q = Z * nx + X; if (D[q] < r) continue; const c = g[k] + Math.hypot(dx, dz) * (1 + 0.6 * Math.max(0, 1 - (D[q] - r) / 0.25)); if (c < g[q]) { g[q] = c; de[q] = k; mete(c + Math.hypot(X - bx, Z - bz), q); } } }
    if (de[B] < 0) return [b]; const P = []; for (let k = B; k >= 0 && k !== A; k = de[k]) P.push(this.p(k)); P.reverse(); P[P.length - 1] = b; const o = []; let u = a, i = 0; while (i < P.length) { let j = P.length - 1; while (j > i && !this.recta(u, P[j], r * 0.95)) j--; o.push(P[j]); u = P[j]; i = j + 1; } return o;
  }
}
export const cercania = (a, b) => dist([a[0], 0, a[2]], [b[0], 0, b[2]]);
