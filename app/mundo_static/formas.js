/* Spec 065 · Formas: cajas biseladas, tornos, tubos, esferas, cojines, hojas y recortes. Todo sale de cuentas, no hay ningún modelo guardado.
 * Cada forma es {p, n, uv, i} en metros. `Malla` las junta todas en un solo bloque de 32 bytes por punto (ver specs/065). */
import { TAU, lim, sum, res, por, mas, cruz, uni, largo, mpto, minv, col, dado } from './mates.js';

const nueva = () => ({ p: [], n: [], uv: [], i: [] });
const cuad = (g, a, b, c, d) => g.i.push(a, b, c, a, c, d);

/** Caja con los cantos redondeados. b: radio del canto; s: trozos del canto; veta: hacia dónde va la madera (0 x, 1 y, 2 z). */
export function caja(w, h, d, { b = 0.012, s = 2, veta = -1 } = {}) {
  const g = nueva(), H = [w / 2, h / 2, d / 2], B = Math.min(b, H[0], H[1], H[2]); if (veta < 0) veta = w >= h && w >= d ? 0 : h >= d ? 1 : 2; if (B < 1e-5) s = 0;
  const pasos = (L) => { const o = []; for (let k = s; k > 0; k--) o.push(-(L - B) - B * Math.tan(k / s * Math.PI / 4)); o.push(-(L - B), L - B); for (let k = 1; k <= s; k++) o.push(L - B + B * Math.tan(k / s * Math.PI / 4)); return o; };
  for (let e = 0; e < 3; e++) for (const sg of [-1, 1]) {
    const u = (e + 1) % 3, v = (e + 2) % 3, U = pasos(H[u]), V = pasos(H[v]), base = g.p.length / 3, uu = e === veta ? u : u === veta ? u : v === veta ? v : u, vv = uu === u ? v : u;
    for (const y of V) for (const x of U) { const q = [0, 0, 0]; q[e] = sg * H[e]; q[u] = x; q[v] = y; const c = q.map((t, k) => lim(t, -(H[k] - B), H[k] - B)); let o = res(q, c); o = B > 1e-5 ? uni(o) : [0, 0, 0].map((_, k) => (k === e ? sg : 0)); const f = mas(c, o, B); g.p.push(...f); g.n.push(...o); g.uv.push(f[uu] + H[uu], f[vv] + H[vv] + e * 0.37); }
    const n = U.length; for (let j = 0; j < V.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = base + j * n + i; if (sg > 0) cuad(g, a, a + 1, a + n + 1, a + n); else cuad(g, a, a + n, a + n + 1, a + 1); }
  }
  return g;
}

/** Torno: gira un perfil [[radio, altura, canto?]…] de abajo arriba. Un punto con canto=1 deja la arista viva. */
export function torno(perfil, { n = 28, de = 0, a = TAU } = {}) {
  const g = nueva(), F = []; let L = 0; const dir = (i) => { const A = perfil[i], B = perfil[i + 1], x = B[0] - A[0], y = B[1] - A[1], l = Math.hypot(x, y) || 1; return [y / l, -x / l]; };
  for (let i = 0; i < perfil.length; i++) { if (i) L += Math.hypot(perfil[i][0] - perfil[i - 1][0], perfil[i][1] - perfil[i - 1][1]); const a0 = i ? dir(i - 1) : dir(i), b0 = i < perfil.length - 1 ? dir(i) : a0; if (perfil[i][2] && i && i < perfil.length - 1) F.push([perfil[i], a0, L, 1], [perfil[i], b0, L, 0]); else { const l = Math.hypot(a0[0] + b0[0], a0[1] + b0[1]) || 1; F.push([perfil[i], [(a0[0] + b0[0]) / l, (a0[1] + b0[1]) / l], L, 0]); } }
  const R = Math.max(...perfil.map((q) => q[0])); for (const [q, m, l] of F) for (let k = 0; k <= n; k++) { const t = de + (a - de) * k / n, c = Math.cos(t), s = Math.sin(t); g.p.push(q[0] * c, q[1], q[0] * s); g.n.push(m[0] * c, m[1], m[0] * s); g.uv.push((a - de) * k / n * R, l); }
  for (let j = 0; j < F.length - 1; j++) { if (F[j][3]) continue; for (let k = 0; k < n; k++) { const A = j * (n + 1) + k; cuad(g, A, A + n + 1, A + n + 2, A + 1); } }
  return g;
}
export const cilindro = (r, h, { b = 0.006, n = 24, r2 = r } = {}) => { const c = Math.min(b, r * 0.5, r2 * 0.5, h * 0.4); return torno([[0, 0], [r - c, 0, 0], [r - c * 0.3, c * 0.3], [r, c], [r2, h - c], [r2 - c * 0.3, h - c * 0.3], [r2 - c, h], [0, h]], { n }); };

/** Esfera (o huevo, si se aplasta). */
export function esfera(r = 1, { n = 24, m = 14, ap = [1, 1, 1], de = 0, a = Math.PI } = {}) {
  const g = nueva(); for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const v = de + (a - de) * j / m, u = TAU * i / n, q = [Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u)]; g.p.push(q[0] * r * ap[0], q[1] * r * ap[1], q[2] * r * ap[2]); g.n.push(...uni([q[0] / ap[0], q[1] / ap[1], q[2] / ap[2]])); g.uv.push(u * r, v * r); }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const A = j * (n + 1) + i; cuad(g, A, A + 1, A + n + 2, A + n + 1); } return g;
}

/** Tubo por una lista de puntos. r: radio o función de t (0…1). */
export function tubo(P, r = 0.02, { n = 10, cerrado = false, tapas = true, ap = 1 } = {}) {
  const g = nueva(), R = typeof r === 'function' ? r : () => r, N = P.length; let T = P.map((q, i) => uni(res(P[cerrado ? (i + 1) % N : Math.min(i + 1, N - 1)], P[cerrado ? (i - 1 + N) % N : Math.max(i - 1, 0)]))), u = uni(cruz(T[0], Math.abs(T[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), L = 0;
  const M = cerrado ? N + 1 : N; for (let i = 0; i < M; i++) { const k = i % N, t = T[k]; u = uni(res(u, por(t, u[0] * t[0] + u[1] * t[1] + u[2] * t[2]))); const v = cruz(t, u), q = P[k], rr = R(i / (M - 1)); if (i) L += largo(res(P[k], P[(i - 1) % N])); for (let j = 0; j <= n; j++) { const a = TAU * j / n, c = Math.cos(a), s = Math.sin(a), d = sum(por(u, c), por(v, s * ap)); g.p.push(q[0] + d[0] * rr, q[1] + d[1] * rr, q[2] + d[2] * rr); g.n.push(...uni(sum(por(u, c), por(v, s / ap)))); g.uv.push(L, a * R(0.5)); } }
  for (let i = 0; i < M - 1; i++) for (let j = 0; j < n; j++) { const A = i * (n + 1) + j; cuad(g, A, A + 1, A + n + 2, A + n + 1); }
  if (tapas && !cerrado) for (const [i, s] of [[0, -1], [N - 1, 1]]) { const c = g.p.length / 3, t = por(T[i], s); g.p.push(...mas(P[i], t, R(i ? 1 : 0) * 0.35)); g.n.push(...t); g.uv.push(0, 0); for (let j = 0; j <= n; j++) { const k = i * (n + 1) + j; g.p.push(g.p[k * 3], g.p[k * 3 + 1], g.p[k * 3 + 2]); g.n.push(...uni(sum(por([g.n[k * 3], g.n[k * 3 + 1], g.n[k * 3 + 2]], 0.6), t))); g.uv.push(0, 0); } for (let j = 0; j < n; j++) s > 0 ? g.i.push(c, c + 1 + j, c + 2 + j) : g.i.push(c, c + 2 + j, c + 1 + j); }
  return g;
}

/** Un plano con relieve: y = alto(x, z). Mira hacia arriba. */
export function plano(w, d, { nx = 1, nz = 1, alto = null } = {}) {
  const g = nueva(), y = alto || (() => 0), e = 0.01; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const X = (i / nx - 0.5) * w, Z = (j / nz - 0.5) * d; g.p.push(X, y(X, Z), Z); g.n.push(...(alto ? uni([y(X - e, Z) - y(X + e, Z), 2 * e, y(X, Z - e) - y(X, Z + e)]) : [0, 1, 0])); g.uv.push(X + w / 2, Z + d / 2); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const A = j * (nx + 1) + i; cuad(g, A, A + nx + 1, A + nx + 2, A + 1); } return g;
}

/** Cojín, colchón, brazo de sillón: una caja hinchada. inf: cuánto se hincha cada cara; pico: cuánto se afinan las esquinas. */
export function cojin(w, h, d, { inf = 0.35, n = 10, b = 0.3, pico = 0.12, arruga = 0, s = 7 } = {}) {
  const g = nueva(), H = [w / 2, h / 2, d / 2], m = Math.min(...H), B = m * lim(b * 2, 0.05, 1), az = dado(s), f0 = az() * 9; for (let e = 0; e < 3; e++) for (const sg of [-1, 1]) { const u = (e + 1) % 3, v = (e + 2) % 3, base = g.p.length / 3; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = i / n * 2 - 1, y = j / n * 2 - 1, q = [0, 0, 0], cx = Math.sin(x * Math.PI / 2) * 0.35 + x * 0.65, cy = Math.sin(y * Math.PI / 2) * 0.35 + y * 0.65; q[e] = sg * H[e]; q[u] = cx * H[u]; q[v] = cy * H[v]; const c = q.map((t, k) => lim(t, -(H[k] - B), H[k] - B)), o = uni(res(q, c)); let f = mas(c, o, B); const cen = (1 - x * x) * (1 - y * y); f[e] += sg * m * inf * Math.pow(cen, 0.6); const esq = Math.abs(f[0] / H[0] * f[2] / H[2]); f[1] *= 1 - pico * esq * esq; if (arruga) { const a = arruga * m * Math.sin((f[0] * 9 + f[2] * 14 + f0) + 2 * Math.sin(f[2] * 6 + f0)) * (0.3 + 0.7 * esq); f = mas(f, o, a); } g.p.push(...f); g.n.push(...o); g.uv.push(f[u] + H[u], f[v] + H[v]); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i; if (sg > 0) cuad(g, a, a + 1, a + n + 2, a + n + 1); else cuad(g, a, a + n + 1, a + n + 2, a + 1); } } return alisa(g);
}

/** Hoja con nervio: crece hacia +z, la punta cae. */
export function hoja(l, a, { n = 6, cae = 0.3, pliega = 0.25, punta = 1.6 } = {}) {
  const g = nueva(); for (let j = 0; j <= n; j++) { const t = j / n, w = a / 2 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75) * 0.97 + 0.03), 1 / punta) * (1 - t * 0.15), y = -cae * l * t * t, z = l * (t - cae * 0.35 * t * t); for (const s of [-1, 0, 1]) { g.p.push(s * w, y + (s ? pliega * w : 0), z); g.uv.push(s * 0.5 + 0.5, t); g.n.push(0, 1, 0); } }
  for (let j = 0; j < n; j++) for (let k = 0; k < 2; k++) { const A = j * 3 + k; cuad(g, A, A + 3, A + 4, A + 1); } return alisa(g);
}

/** Recorta un contorno plano [[x, y]…] (en sentido contrario al reloj) y le da grosor hacia +z, con el canto biselado. */
export function recorte(C, gr, { b = 0.004 } = {}) {
  if (C.reduce((s, p, i) => { const q = C[(i + 1) % C.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) < 0) C = [...C].reverse(); // el contorno, siempre en el mismo sentido: si no, la tapa mira hacia dentro
  const g = nueva(), N = C.length, den = (k) => { const a = C[(k - 1 + N) % N], c = C[k], d = C[(k + 1) % N], u = uni([c[0] - a[0], c[1] - a[1], 0]), v = uni([d[0] - c[0], d[1] - c[1], 0]), n = uni([u[1] + v[1], -(u[0] + v[0]), 0]), q = Math.max(0.4, n[0] * u[1] - n[1] * u[0]); return [n[0] / q, n[1] / q]; }, D = C.map((_, k) => den(k));
  const T = triangula(C); for (const [z, s, m] of [[gr, 1, 1], [0, -1, 1]]) { const o = g.p.length / 3; C.forEach((c, k) => { g.p.push(c[0] - D[k][0] * b * m, c[1] - D[k][1] * b * m, z); g.n.push(0, 0, s); g.uv.push(c[0], c[1]); }); for (let k = 0; k < T.length; k += 3) s > 0 ? g.i.push(o + T[k], o + T[k + 1], o + T[k + 2]) : g.i.push(o + T[k], o + T[k + 2], o + T[k + 1]); }
  let L = 0; for (let k = 0; k < N; k++) { const a = C[k], c = C[(k + 1) % N], n = uni([c[1] - a[1], -(c[0] - a[0]), 0]), l = Math.hypot(c[0] - a[0], c[1] - a[1]), o = g.p.length / 3, k2 = (k + 1) % N; const A = (q, d, z, m, nz) => { g.p.push(q[0] - d[0] * m, q[1] - d[1] * m, z); g.n.push(...uni([n[0], n[1], nz])); }; for (const [z, m, nz] of [[0, b, -0.8], [b, 0, 0], [gr - b, 0, 0], [gr, b, 0.8]]) { A(a, D[k], z, m, nz); g.uv.push(L, z); A(c, D[k2], z, m, nz); g.uv.push(L + l, z); } for (let j = 0; j < 3; j++) { const q = o + j * 2; cuad(g, q, q + 1, q + 3, q + 2); } L += l; } return g;
}
/** Triangula un contorno sin agujeros quitando orejas. */
export function triangula(C) { const V = C.map((_, i) => i), o = [], ar = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); let v = 0; while (V.length > 3 && v++ < 4000) { let h = false; for (let i = 0; i < V.length; i++) { const a = V[(i + V.length - 1) % V.length], b = V[i], c = V[(i + 1) % V.length]; if (ar(C[a], C[b], C[c]) <= 1e-12) continue; if (V.some((q) => q !== a && q !== b && q !== c && ar(C[a], C[b], C[q]) >= 0 && ar(C[b], C[c], C[q]) >= 0 && ar(C[c], C[a], C[q]) >= 0)) continue; o.push(a, b, c); V.splice(i, 1); h = true; break; } if (!h) break; } if (V.length === 3) o.push(...V); return o; }
export const circulo = (r, n = 24, x = 0, y = 0) => Array.from({ length: n }, (_, i) => [x + r * Math.cos(TAU * i / n), y + r * Math.sin(TAU * i / n)]);

/** Normales suaves: junta los puntos que están en el mismo sitio. */
export function alisa(g, tol = 1e-4) {
  const K = new Map(), id = [], S = []; for (let i = 0; i < g.p.length; i += 3) { const k = `${Math.round(g.p[i] / tol)},${Math.round(g.p[i + 1] / tol)},${Math.round(g.p[i + 2] / tol)}`; let q = K.get(k); if (q === undefined) { q = S.length; S.push([0, 0, 0]); K.set(k, q); } id.push(q); }
  for (let k = 0; k < g.i.length; k += 3) { const [a, b, c] = [g.i[k], g.i[k + 1], g.i[k + 2]].map((v) => [g.p[v * 3], g.p[v * 3 + 1], g.p[v * 3 + 2]]), n = cruz(res(b, a), res(c, a)); for (let j = 0; j < 3; j++) { const s = S[id[g.i[k + j]]]; s[0] += n[0]; s[1] += n[1]; s[2] += n[2]; } }
  g.n = id.flatMap((q) => uni(S[q])); return g;
}
/** Deforma una forma ya hecha y vuelve a calcular las normales. */
export const dobla = (g, f) => { for (let i = 0; i < g.p.length; i += 3) { const q = f([g.p[i], g.p[i + 1], g.p[i + 2]]); g.p[i] = q[0]; g.p[i + 1] = q[1]; g.p[i + 2] = q[2]; } return alisa(g); };
export const junta = (...L) => { const g = nueva(); for (const q of L.flat()) { const o = g.p.length / 3; for (const v of q.p) g.p.push(v); for (const v of q.n) g.n.push(v); for (const v of q.uv) g.uv.push(v); for (const v of q.i) g.i.push(v + o); } return g; };
/** Mueve una forma con una matriz 3×4 (para componer piezas antes de meterlas en la malla). */
export const lleva = (g, m) => { const mi = minv(m), o = { p: [], n: [], uv: g.uv, i: g.i }; for (let i = 0; i < g.p.length; i += 3) { o.p.push(...mpto(m, [g.p[i], g.p[i + 1], g.p[i + 2]])); const n = [g.n[i], g.n[i + 1], g.n[i + 2]]; o.n.push(...uni([mi[0] * n[0] + mi[4] * n[1] + mi[8] * n[2], mi[1] * n[0] + mi[5] * n[1] + mi[9] * n[2], mi[2] * n[0] + mi[6] * n[1] + mi[10] * n[2]])); } return o; };

const PASO = 32;
/** Junta todas las formas de la escena en un bloque. */
export class Malla {
  constructor(cap = 60000) { this.nv = 0; this.b = new ArrayBuffer(cap * PASO); this.vistas(); this.i = []; this.gi = []; this.so = []; this.obj = 0; this.piezas = []; }
  vistas() { this.f = new Float32Array(this.b); this.s8 = new Int8Array(this.b); this.u8 = new Uint8Array(this.b); this.s16 = new Int16Array(this.b); this.u16 = new Uint16Array(this.b); }
  crece(n) { if ((this.nv + n) * PASO <= this.b.byteLength) return; const b = new ArrayBuffer(Math.max(this.b.byteLength * 2, (this.nv + n) * PASO)); new Uint8Array(b).set(this.u8.subarray(0, this.nv * PASO)); this.b = b; this.vistas(); }
  /**
   * Mete una forma. o: { m: matriz, mat: número de material, col: '#rrggbb' o función(p) → [r,g,b] 0…1, obj, uv: escala, ao: número o función(p), vai: 0…1 (cuánto la mueve el viento),
   * doble: se ve por los dos lados ('igual' si las dos caras reciben la misma luz: hojas y hierba), gi: true | false | 'caja' (cómo cuenta para la luz rebotada), so: false = no da sombra (ya la da lo que tiene debajo), pel: función(i, p) → [hueso A, hueso B, peso de B] }
   */
  pon(g, { m = null, mat = 0, col: c = null, obj = this.obj, uv = 1, ao = 1, vai = 0, doble = false, gi = undefined, pel = null, band = 0, so = true } = {}) {
    const n = g.p.length / 3, v0 = this.nv, mi = m && minv(m); this.crece(n * (doble ? 2 : 1) + 8); const tc = typeof c === 'string' ? col(c) : Array.isArray(c) ? c : null, mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let lado = 0; lado < (doble ? 2 : 1); lado++) for (let k = 0; k < n; k++) {
      let p = [g.p[k * 3], g.p[k * 3 + 1], g.p[k * 3 + 2]], q = [g.n[k * 3], g.n[k * 3 + 1], g.n[k * 3 + 2]]; const pl = p; if (m) { p = mpto(m, p); q = uni([mi[0] * q[0] + mi[4] * q[1] + mi[8] * q[2], mi[1] * q[0] + mi[5] * q[1] + mi[9] * q[2], mi[2] * q[0] + mi[6] * q[1] + mi[10] * q[2]]); } if (lado && doble !== 'igual') q = por(q, -1);
      const d = this.nv * 8, B = this.nv * PASO, t = tc || (typeof c === 'function' ? c(pl, k, p) : [1, 1, 1]), h = pel ? pel(k, pl) : [obj, obj, 0], a = typeof ao === 'function' ? ao(p, pl, k) : ao, w = typeof vai === 'function' ? vai(pl, k) : vai; for (let e = 0; e < 3; e++) { mn[e] = Math.min(mn[e], p[e]); mx[e] = Math.max(mx[e], p[e]); }
      this.f[d] = p[0]; this.f[d + 1] = p[1]; this.f[d + 2] = p[2]; this.s8[B + 12] = Math.round(q[0] * 127); this.s8[B + 13] = Math.round(q[1] * 127); this.s8[B + 14] = Math.round(q[2] * 127); this.s8[B + 15] = Math.round(lim(a) * 127); this.s16[B / 2 + 8] = lim(Math.round(g.uv[k * 2] * uv * 1024), -32768, 32767); this.s16[B / 2 + 9] = lim(Math.round(g.uv[k * 2 + 1] * uv * 1024), -32768, 32767);
      this.u8[B + 20] = mat; this.u8[B + 21] = Math.round(lim(h[2]) * 255); this.u8[B + 22] = band; this.u8[B + 23] = Math.round(lim(w) * 255); this.u8[B + 24] = Math.round(lim(t[0]) * 255); this.u8[B + 25] = Math.round(lim(t[1]) * 255); this.u8[B + 26] = Math.round(lim(t[2]) * 255); this.u8[B + 27] = t.length > 3 ? Math.round(lim(t[3]) * 255) : 255; this.u16[B / 2 + 14] = h[0]; this.u16[B / 2 + 15] = h[1]; this.nv++;
    }
    for (let k = 0; k < g.i.length; k += 3) this.i.push(v0 + g.i[k], v0 + g.i[k + 1], v0 + g.i[k + 2]); if (doble) for (let k = 0; k < g.i.length; k += 3) this.i.push(v0 + n + g.i[k], v0 + n + g.i[k + 2], v0 + n + g.i[k + 1]);
    const tam = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]), tr = g.i.length / 3; if (so && tam > 0.055) for (const k of g.i) this.so.push(v0 + k); if (gi === undefined) gi = tam < 0.22 ? false : tr <= 12 ? true : 'caja'; else if (gi === true && tr > 12) gi = 'caja'; if (gi === true || gi === 'malla') for (const k of g.i) this.gi.push(v0 + k); else if (gi === 'caja') this.bulto(mn, mx, mat, tc || (typeof c === 'function' ? c([0, 0, 0], 0, [0, 0, 0]) : [1, 1, 1]), pel ? pel(0, [0, 0, 0])[0] : obj);
    return this;
  }
  /** Una caja de seis caras que solo ve la luz rebotada. */
  bulto(a, b, mat, t, obj) { this.crece(24); for (let e = 0; e < 3; e++) for (const s of [0, 1]) { const u = (e + 1) % 3, v = (e + 2) % 3, v0 = this.nv; for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const p = [0, 0, 0]; p[e] = s ? b[e] : a[e]; p[u] = x ? b[u] : a[u]; p[v] = y ? b[v] : a[v]; const d = this.nv * 8, B = this.nv * PASO; this.f.set(p, d); this.s8[B + 12 + e] = s ? 127 : -127; this.s8[B + 12 + u] = this.s8[B + 12 + v] = 0; this.s8[B + 15] = 127; this.s16[B / 2 + 8] = this.s16[B / 2 + 9] = 0; this.u8[B + 20] = mat; this.u8[B + 21] = this.u8[B + 22] = this.u8[B + 23] = 0; this.u8[B + 24] = t[0] * 255; this.u8[B + 25] = t[1] * 255; this.u8[B + 26] = t[2] * 255; this.u8[B + 27] = 255; this.u16[B / 2 + 14] = this.u16[B / 2 + 15] = obj; this.nv++; } s ? this.gi.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3) : this.gi.push(v0, v0 + 2, v0 + 1, v0, v0 + 3, v0 + 2); } }
  datos() { return { v: new Uint8Array(this.b, 0, this.nv * PASO), i: new Uint32Array(this.i), gi: new Uint32Array(this.gi), so: new Uint32Array(this.so) }; }
}
