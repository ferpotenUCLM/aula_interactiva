/* Spec 065 · Cuentas del mundo: vectores, giros, matrices de 3×4, azar con semilla, ruido y muelles.
 * Metros, segundos y radianes; la y hacia arriba y −z hacia el fondo. Las matrices de objeto son 12 números por filas (lo que quiere el UBO). */
export const TAU = Math.PI * 2, lim = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mez = (a, b, t) => a + (b - a) * t, suave = (a, b, x) => { const t = lim((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const sum = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], res = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], por = (a, k) => [a[0] * k, a[1] * k, a[2] * k], mas = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const pun = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], largo = (a) => Math.hypot(a[0], a[1], a[2]), uni = (a) => { const l = largo(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), mezv = (a, b, t) => [mez(a[0], b[0], t), mez(a[1], b[1], t), mez(a[2], b[2], t)];

/* giros: [x, y, z, w] */
export const giro = (e, a) => { const s = Math.sin(a / 2), u = uni(e); return [u[0] * s, u[1] * s, u[2] * s, Math.cos(a / 2)]; };
export const gporg = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const euler = (x, y, z) => gporg(giro([0, 1, 0], y), gporg(giro([1, 0, 0], x), giro([0, 0, 1], z)));
export const guni = (q) => { const l = Math.hypot(...q) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; };
export const gmez = (a, b, t) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return guni([mez(a[0], b[0] * s, t), mez(a[1], b[1] * s, t), mez(a[2], b[2] * s, t), mez(a[3], b[3] * s, t)]); };
export const gira = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
export const ginv = (q) => [-q[0], -q[1], -q[2], q[3]];
/** El giro que lleva la dirección a hasta la b. */
export const entre = (a, b) => { const c = cruz(a, b), d = pun(a, b); if (d < -0.9999) { const e = Math.abs(a[0]) < 0.9 ? cruz(a, [1, 0, 0]) : cruz(a, [0, 1, 0]); return giro(e, Math.PI); } return guni([c[0], c[1], c[2], 1 + d]); };

/* matrices 3×4 por filas */
export const NADA = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
export const m34 = (p = [0, 0, 0], q = [0, 0, 0, 1], s = 1) => { const [x, y, z, w] = q, S = typeof s === 'number' ? [s, s, s] : s; return new Float32Array([(1 - 2 * (y * y + z * z)) * S[0], 2 * (x * y - z * w) * S[1], 2 * (x * z + y * w) * S[2], p[0], 2 * (x * y + z * w) * S[0], (1 - 2 * (x * x + z * z)) * S[1], 2 * (y * z - x * w) * S[2], p[1], 2 * (x * z - y * w) * S[0], 2 * (y * z + x * w) * S[1], (1 - 2 * (x * x + y * y)) * S[2], p[2]]); };
export const mpor = (a, b, o = new Float32Array(12)) => { for (let i = 0; i < 3; i++) { const p = a[i * 4], q = a[i * 4 + 1], r = a[i * 4 + 2]; const x = p * b[0] + q * b[4] + r * b[8], y = p * b[1] + q * b[5] + r * b[9], z = p * b[2] + q * b[6] + r * b[10], w = p * b[3] + q * b[7] + r * b[11] + a[i * 4 + 3]; o[i * 4] = x; o[i * 4 + 1] = y; o[i * 4 + 2] = z; o[i * 4 + 3] = w; } return o; };
export const mpto = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2] + m[3], m[4] * v[0] + m[5] * v[1] + m[6] * v[2] + m[7], m[8] * v[0] + m[9] * v[1] + m[10] * v[2] + m[11]], mdir = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[4] * v[0] + m[5] * v[1] + m[6] * v[2], m[8] * v[0] + m[9] * v[1] + m[10] * v[2]];
/** Inversa (vale con escalas distintas en cada eje). */
export const minv = (m) => { const a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], i = m[10], A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = 1 / (a * A + b * B + c * C), r = [A * D, (c * h - b * i) * D, (b * f - c * e) * D, B * D, (a * i - c * g) * D, (c * d - a * f) * D, C * D, (b * g - a * h) * D, (a * e - b * d) * D], t = [m[3], m[7], m[11]]; return new Float32Array([r[0], r[1], r[2], -(r[0] * t[0] + r[1] * t[1] + r[2] * t[2]), r[3], r[4], r[5], -(r[3] * t[0] + r[4] * t[1] + r[5] * t[2]), r[6], r[7], r[8], -(r[6] * t[0] + r[7] * t[1] + r[8] * t[2])]); };

/* matrices 4×4 por columnas (cámara y sombras) */
export const por4 = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let f = 0; f < 4; f++) o[c * 4 + f] = a[f] * b[c * 4] + a[4 + f] * b[c * 4 + 1] + a[8 + f] * b[c * 4 + 2] + a[12 + f] * b[c * 4 + 3]; return o; };
export const mira4 = (o, d, arr = [0, 1, 0]) => { const z = uni(res(o, d)), x = uni(cruz(arr, z)), y = cruz(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -pun(x, o), -pun(y, o), -pun(z, o), 1]); };
export const persp = (fy, asp, n, f) => { const t = 1 / Math.tan(fy / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); };
export const orto = (l, r, b, t, n, f) => new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]);
export const inv4 = (m) => { const a = Array.from(m), o = new Float32Array(16), I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; for (let c = 0; c < 4; c++) { let p = c; for (let r = c + 1; r < 4; r++) if (Math.abs(a[c * 4 + r]) > Math.abs(a[c * 4 + p])) p = r; if (p !== c) for (let k = 0; k < 4; k++) { let t = a[k * 4 + c]; a[k * 4 + c] = a[k * 4 + p]; a[k * 4 + p] = t; t = I[k * 4 + c]; I[k * 4 + c] = I[k * 4 + p]; I[k * 4 + p] = t; } const d = 1 / a[c * 4 + c]; for (let k = 0; k < 4; k++) { a[k * 4 + c] *= d; I[k * 4 + c] *= d; } for (let r = 0; r < 4; r++) if (r !== c) { const f = a[c * 4 + r]; for (let k = 0; k < 4; k++) { a[k * 4 + r] -= f * a[k * 4 + c]; I[k * 4 + r] -= f * I[k * 4 + c]; } } } o.set(I); return o; };
export const pto4 = (m, v) => { const w = m[3] * v[0] + m[7] * v[1] + m[11] * v[2] + m[15]; return [(m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12]) / w, (m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13]) / w, (m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]) / w, w]; };

/* azar con semilla y ruido de valor */
export const dado = (s = 1) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const h3 = (x, y, z) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
export const ruido = (x, y = 0, z = 0) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), s = (t) => t * t * (3 - 2 * t), u = s(x - X), v = s(y - Y), w = s(z - Z), c = (a, b, d) => h3(X + a, Y + b, Z + d); return mez(mez(mez(c(0, 0, 0), c(1, 0, 0), u), mez(c(0, 1, 0), c(1, 1, 0), u), v), mez(mez(c(0, 0, 1), c(1, 0, 1), u), mez(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1; };
export const fbm = (x, y, z, n = 4) => { let a = 0.5, s = 0; for (let i = 0; i < n; i++) { s += a * ruido(x, y, z); x = x * 2.03 + 11.3; y = y * 2.03 + 5.7; z = z * 2.03 + 3.1; a *= 0.5; } return s; };

/** Muelle amortiguado (exacto, no se dispara aunque el fotograma tarde). `v` puede ser número o vector. */
export class Muelle {
  constructor(v = 0, f = 3, a = 1) { this.v = v; this.o = v; this.d = Array.isArray(v) ? v.map(() => 0) : 0; this.f = f; this.a = a; }
  uno(x, d, o, dt) { const w = TAU * this.f, a = this.a; let y = x - o; if (a >= 1) { const e = Math.exp(-w * dt), c = d + w * y; return [o + (y + c * dt) * e, (d - w * c * dt) * e]; } const wd = w * Math.sqrt(1 - a * a), e = Math.exp(-a * w * dt), c = Math.cos(wd * dt), s = Math.sin(wd * dt), k = (d + a * w * y) / wd, n = (y * c + k * s) * e; return [o + n, -a * w * n + (-y * s + k * c) * wd * e]; }
  paso(dt, o = this.o) { this.o = o; if (Array.isArray(this.v)) for (let i = 0; i < this.v.length; i++) [this.v[i], this.d[i]] = this.uno(this.v[i], this.d[i], o[i], dt); else [this.v, this.d] = this.uno(this.v, this.d, o, dt); return this.v; }
  salta(v) { this.v = Array.isArray(v) ? [...v] : v; this.o = v; this.d = Array.isArray(v) ? v.map(() => 0) : 0; return this; }
}
/** Curva suave que pasa por los puntos (Catmull‑Rom); t de 0 a 1. */
export const curva = (P, t, cerrada = false) => { const n = cerrada ? P.length : P.length - 1, x = lim(t, 0, 1) * n, i = Math.min(Math.floor(x), n - 1), f = x - i, q = (k) => (cerrada ? P[(k + P.length) % P.length] : P[lim(k, 0, P.length - 1)]), a = q(i - 1), b = q(i), c = q(i + 1), d = q(i + 2); return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)); };
/** Color «#rrggbb» a 0…1. */
export const col = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
export const lin = (c) => c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
/** Lo que la habitación sigue hacia la cámara más allá de su pared de delante (metros): así, vista entera, nunca se ve el corte del techo ni el cielo. */
export const HONDO = 7.5;
