/* Spec 065 · Volúmenes orgánicos (Lumi, Michi, almohadas raras…): se describen con huevos y cápsulas que se funden entre sí, y se convierten en malla
 * con «surface nets». Cada punto sabe de qué huesos depende (los dos que más mandan) y de qué color es, según la pieza que tiene más cerca. */
import { lim, uni, ginv, gira } from './mates.js';

export class Cuerpo {
  constructor() { this.L = []; }
  mete(o, tipo, a) { this.L.push({ tipo, k: o.k ?? 0.03, hueso: o.hueso ?? 0, col: o.col || null, resta: !!o.resta, blando: o.blando ?? 0.02, pesa: o.pesa ?? 1, a, q: o.giro ? ginv(o.giro) : null, c: o.c || null }); return this; }
  /** Huevo: centro, radios. */
  huevo(c, r, o = {}) { return this.mete({ ...o, c }, 0, typeof r === 'number' ? [r, r, r] : r); }
  /** Cápsula de a hasta b con radios distintos en cada punta. */
  capsula(a, b, ra, rb = ra, o = {}) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1e-9; return this.mete(o, 1, [...a, ...d, ra, rb - ra, 1 / l]); }
  /** Bloque de cantos redondos: centro, medias medidas, radio del canto. */
  bloque(c, h, r, o = {}) { return this.mete({ ...o, c }, 2, [...h, r]); }
  /** Cualquier otra cosa: f(x, y, z) → distancia. */
  libre(f, o = {}) { return this.mete(o, 3, f); }
  uno(q, x, y, z) {
    if (q.tipo === 3) return q.a(x, y, z); const a = q.a;
    if (q.tipo === 1) { const px = x - a[0], py = y - a[1], pz = z - a[2], t = Math.max(0, Math.min(1, (px * a[3] + py * a[4] + pz * a[5]) * a[8])), dx = px - a[3] * t, dy = py - a[4] * t, dz = pz - a[5] * t; return Math.sqrt(dx * dx + dy * dy + dz * dz) - a[6] - a[7] * t; }
    x -= q.c[0]; y -= q.c[1]; z -= q.c[2]; if (q.q) [x, y, z] = gira(q.q, [x, y, z]);
    if (q.tipo === 0) { const X = x / a[0], Y = y / a[1], Z = z / a[2], k0 = Math.sqrt(X * X + Y * Y + Z * Z), u = X / a[0], v = Y / a[1], w = Z / a[2], k1 = Math.sqrt(u * u + v * v + w * w); return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(a[0], a[1], a[2]); }
    const X = Math.abs(x) - a[0] + a[3], Y = Math.abs(y) - a[1] + a[3], Z = Math.abs(z) - a[2] + a[3], m = Math.max(X, Y, Z); return Math.sqrt(Math.max(X, 0) ** 2 + Math.max(Y, 0) ** 2 + Math.max(Z, 0) ** 2) + Math.min(m, 0) - a[3];
  }
  d(x, y, z, L = this.L) { let r = 1e9; for (const q of L) { const d = this.uno(q, x, y, z), k = q.k; if (q.resta) { const e = -d, h = Math.max(k - Math.abs(r - e), 0) / k; r = Math.max(r, e) + h * h * k * 0.25; } else if (r > 1e8) r = d; else { const h = Math.max(k - Math.abs(r - d), 0) / k; r = Math.min(r, d) - h * h * k * 0.25; } } return r; }
  normal(x, y, z, L = this.L, e = 0.0015) { const a = this.d(x + e, y - e, z - e, L), b = this.d(x - e, y - e, z + e, L), c = this.d(x - e, y + e, z - e, L), d = this.d(x + e, y + e, z + e, L); return uni([a - b - c + d, -a - b + c + d, -a + b - c + d]); }
  /** Los dos huesos que más mandan en un punto, y su color. */
  piel(x, y, z, L = this.L) {
    const H = new Map(); let c = [0, 0, 0], s = 0, m = 1e9; const D = L.map((q) => (q.resta ? 1e9 : this.uno(q, x, y, z))); for (const d of D) m = Math.min(m, d);
    L.forEach((q, i) => { if (q.resta) return; const e = D[i] - m, w = Math.exp(-e / q.blando) * q.pesa; if (w > 1e-4) H.set(q.hueso, (H.get(q.hueso) || 0) + w); if (q.col) { const v = Math.exp(-e / 0.004); if (v > 1e-4) { c = [c[0] + q.col[0] * v, c[1] + q.col[1] * v, c[2] + q.col[2] * v]; s += v; } } });
    const l = [...H].sort((a, b) => b[1] - a[1]), a = l[0] || [0, 1], b = l[1] || [a[0], 0]; return { h: [a[0], b[0], b[1] / (a[1] + b[1])], c: s ? [c[0] / s, c[1] / s, c[2] / s] : [1, 1, 1] };
  }
  /** Las piezas que pueden contar a menos de R de un punto (el resto, ni se miran). */
  vecinas(x, y, z, R) { const D = this.L.map((q) => this.uno(q, x, y, z)); let m = 1e9; this.L.forEach((q, i) => { if (!q.resta) m = Math.min(m, D[i]); }); return this.L.filter((q, i) => (q.resta ? D[i] < 3 * R + q.k : D[i] < m + 2 * R + q.k + 0.012)); }
  /** La malla: celdas de tamaño h dentro de la caja [min, max]. Primero mira a bulto para no calcular donde no hay nada. sombra: [distancia, mínimo] para oscurecer los pliegues. */
  malla(h, min, max, { pinta = null, sombra = null } = {}) {
    const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / h) + 1), [nx, ny, nz] = n, D = new Float32Array(nx * ny * nz).fill(1e3), B = 4, at = (i, j, k) => i + nx * (j + ny * k), dm = h * B * 1.1, bx = Math.ceil(nx / B), by = Math.ceil(ny / B), bz = Math.ceil(nz / B), Li = new Array(bx * by * bz).fill(null), Ce = new Float32Array(bx * by * bz), RB = h * B * 0.9;
    for (let K = 0; K < bz; K++) for (let J = 0; J < by; J++) for (let I = 0; I < bx; I++) { const i = I * B, j = J * B, k = K * B, b = I + bx * (J + by * K), X = min[0] + (i + B / 2) * h, Y = min[1] + (j + B / 2) * h, Z = min[2] + (k + B / 2) * h, c = Ce[b] = this.d(X, Y, Z); if (Math.abs(c) > dm) { if (c < 0) for (let z = k; z < Math.min(k + B, nz); z++) for (let y = j; y < Math.min(j + B, ny); y++) for (let x = i; x < Math.min(i + B, nx); x++) D[at(x, y, z)] = -1e3; continue; } const L = Li[b] = this.vecinas(X, Y, Z, RB); for (let z = k; z < Math.min(k + B, nz); z++) for (let y = j; y < Math.min(j + B, ny); y++) for (let x = i; x < Math.min(i + B, nx); x++) D[at(x, y, z)] = this.d(min[0] + x * h, min[1] + y * h, min[2] + z * h, L); }
    const blo = (x, y, z) => { const i = Math.floor((x - min[0]) / h / B), j = Math.floor((y - min[1]) / h / B), k = Math.floor((z - min[2]) / h / B); return i < 0 || j < 0 || k < 0 || i >= bx || j >= by || k >= bz ? -1 : i + bx * (j + by * k); };
    const V = new Int32Array(nx * ny * nz).fill(-1), P = [], g = { p: [], n: [], uv: [], i: [], h: [], c: [], a: [] };
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let m = 0; const q = []; for (let c = 0; c < 8; c++) { const v = D[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; q.push(v); if (v < 0) m |= 1 << c; } if (m === 0 || m === 255) continue; let x = 0, y = 0, z = 0, s = 0;
      for (const [a, b] of ARIS) { if ((m >> a & 1) === (m >> b & 1)) continue; const va = lim(q[a], -h, h), vb = lim(q[b], -h, h), t = va / (va - vb); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; s++; }
      V[at(i, j, k)] = P.length; P.push([min[0] + (i + x / s) * h, min[1] + (j + y / s) * h, min[2] + (k + z / s) * h]);
    }
    for (const p of P) { const b = blo(...p), L = (b >= 0 && Li[b]) || this.L; for (let r = 0; r < 2; r++) { const d = this.d(...p, L), q = this.normal(...p, L); const e = lim(d, -h, h); p[0] -= q[0] * e; p[1] -= q[1] * e; p[2] -= q[2] * e; } const q = this.normal(...p, L), s = this.piel(...p, L); g.p.push(...p); g.n.push(...q); g.uv.push(p[0], p[1]); g.h.push(s.h); g.c.push(pinta ? pinta(p, q, s.c) : s.c); if (sombra) { const [e, m] = sombra, x = p[0] + q[0] * e, y = p[1] + q[1] * e, z = p[2] + q[2] * e, k = blo(x, y, z), d = k < 0 ? e : Li[k] ? this.d(x, y, z, Li[k]) : Ce[k]; g.a.push(lim(m + (1 - m) * d / e)); } }
    const cara = (a, b, c, d, r) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; const l = (u, v) => (P[u][0] - P[v][0]) ** 2 + (P[u][1] - P[v][1]) ** 2 + (P[u][2] - P[v][2]) ** 2, T = l(a, c) <= l(b, d) ? [a, b, c, a, c, d] : [a, b, d, b, c, d]; if (r) g.i.push(T[0], T[2], T[1], T[3], T[5], T[4]); else g.i.push(...T); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const v = D[at(i, j, k)] < 0; if (v !== D[at(i + 1, j, k)] < 0) cara(V[at(i, j - 1, k - 1)], V[at(i, j, k - 1)], V[at(i, j, k)], V[at(i, j - 1, k)], !v); if (v !== D[at(i, j + 1, k)] < 0) cara(V[at(i - 1, j, k - 1)], V[at(i - 1, j, k)], V[at(i, j, k)], V[at(i, j, k - 1)], !v); if (v !== D[at(i, j, k + 1)] < 0) cara(V[at(i - 1, j - 1, k)], V[at(i, j - 1, k)], V[at(i, j, k)], V[at(i - 1, j, k)], !v); }
    return g;
  }
}
const ARIS = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
