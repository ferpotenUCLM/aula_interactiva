/* Spec 065 · Pintura que salta de verdad: gotas que vuelan, se estiran al caer y se aplastan donde tocan (el suelo, la pared o la mesa), y manchas con su chorrete.
 * La usan La Liberación, el cuadro y la cocina: una salsa es pintura que se come. */
import { TAU, lim, sum, por, uni, gira, ginv, m34, col, dado } from './mates.js';
import * as F from './formas.js';
import { MAT, alto } from './casa.js';

const S = Math.sin, C = Math.cos, az = Math.random;
/** A qué altura está el suelo: el césped, la tarima o la alfombra, que es gorda. */
export const piso = (x, z) => (z < -3.45 ? alto(x, z) : Math.hypot(x - 0.1, z - 0.55) < 1.62 ? 0.017 : 0);

/** Un charquito visto desde arriba, de radio 1 (la altura va aparte). s: semilla de la forma. */
export const charca = (s, { n = 60, gordo = 0.010 } = {}) => F.dobla(F.torno([[1, 0], [0.955, gordo * 0.46], [0.84, gordo * 0.80], [0.52, gordo * 0.97], [0, gordo]], { n }), (p) => { const a = Math.atan2(p[2], p[0]), k = 1 + 0.17 * S(a * 3 + s) + 0.10 * S(a * 5 + s * 2.3) + 0.07 * S(a * 8 + s * 4.1); return [p[0] * k, p[1], p[2] * k]; });

/* los huecos: ocho charcos por el suelo, siete salpicones en la pared y sus siete chorretes; el charco de tinta va aparte */
const SUELO = ['#4b6bfb', '#ffd0a4', '#36447c', '#f4f7ff', '#ff9db4', '#3a55d8', '#ffd43b', '#55669f'], PARED = ['#4b6bfb', '#f4f7ff', '#ffd0a4', '#3a55d8', '#55669f', '#ff9db4', '#4b6bfb'];
export const MANCHAS = {
  mancha: ['pintura', 22, (q) => {
    const r = dado(31); SUELO.forEach((c, i) => { q(i)(charca(i * 2.7 + 1, { gordo: 0.012 }), [0, 0, 0], 'ceram', c); for (let k = 0; k < 6; k++) { const a = r() * TAU, d = 1.22 + r() * 0.5, e = 0.05 + r() * 0.09; q(i)(charca(k + i, { n: 18, gordo: 0.010 }), [C(a) * d, 0, S(a) * d], 'ceram', c, { s: [e, 1, e] }); } });
    PARED.forEach((c, i) => { q(8 + i)(charca(i * 1.9 + 4, { gordo: 0.014 }), [0, 0, 0], 'ceram', c); for (let k = 0; k < 9; k++) { const a = r() * TAU, d = 1.15 + r() * 0.75, e = 0.05 + r() * 0.11; q(8 + i)(charca(k * 3 + i, { n: 18, gordo: 0.010 }), [C(a) * d, 0, S(a) * d], 'ceram', c, { s: [e, 1, e] }); }
      const t = q(15 + i); for (let k = 0; k < 4; k++) { const x = (k - 1.5) * 0.036 + (r() - 0.5) * 0.02, l = 0.45 + r() * 0.55, g = 0.0075 + r() * 0.006; t(F.dobla(F.esfera(1, { n: 14, m: 22 }), ([X, y, z]) => { const u = (1 - y) / 2, e = 0.55 + 0.45 * u + 0.9 * Math.exp(-(((u - 0.93) / 0.07) ** 2)); return [X * g * e, -u * l, Math.max(0, z) * 0.007 * e]; }), [x, 0, 0], 'ceram', c); } });
  }],
  tinta: ['pintura', 1, (q) => { q(0)(charca(9.2, { n: 80, gordo: 0.016 }), [0, 0, 0], 'ceram', '#2a2140'); }, { de: 22 }],
};

export class Gotas {
  constructor(w, max = 170) {
    const g = this.g = F.esfera(1, { n: 6, m: 4 }), M = this.M = new F.Malla(max * g.p.length / 3 + 8), z = m34([0, -9, 0], [0, 0, 0, 1], 0.0001); this.w = w; this.max = max; this.nv = g.p.length / 3; this.L = []; this.habia = 0; this.son = 0;
    for (let i = 0; i < max; i++) M.pon(g, { m: z, mat: MAT.ceram, col: '#ffffff', obj: 0, gi: false }); this.capa = w.m.capa(M.datos(), { movil: true, din: true }); this.capa.ver = false;
  }
  /** Una gota: p, v, r (radio), c [r,g,b], g (gravedad), vida (lo que tarda en secarse una vez pegada). */
  echa(o) { if (this.L.length >= this.max) this.L.shift(); this.L.push({ g: 7.5, r: 0.012, vida: 9, c: [1, 1, 1], ...o, p: [...o.p], v: [...o.v], t: 0, n: null }); }
  /** Un chorro: hacia dónde (d), cuántas, colores y con cuánta fuerza. */
  chorro(p, d, n, { c = ['#ffffff'], fuerza = 2, abre = 0.5, r = 0.012, vida = 9, g = 7.5 } = {}) { const u = uni(d), L = c.map((x) => (typeof x === 'string' ? col(x) : x)); for (let i = 0; i < n; i++) { const f = fuerza * (0.55 + az() * 0.75); this.echa({ p: sum(p, [(az() - 0.5) * 0.05, (az() - 0.5) * 0.05, (az() - 0.5) * 0.05]), v: [u[0] * f + (az() - 0.5) * abre * 2.4, u[1] * f + (az() - 0.4) * abre * 2.2, u[2] * f + (az() - 0.5) * abre * 2.4], r: r * (0.45 + az() * 1.0), c: L[Math.floor(az() * L.length)], vida, g }); } }
  /** ¿Ha tocado algo? Se queda pegada, aplastada contra lo que sea. */
  choca(o) {
    const p = o.p, y = piso(p[0], p[2]), pega = (n, k) => { o.n = n; o.p = k; o.t = 0; const s = this.w.son; if (s && this.son <= 0) { this.son = 0.07; s.suena('gota', 0.10 + o.r * 5, { p: o.p }); } };
    if (p[1] < y + 0.003) return pega([0, 1, 0], [p[0], y + 0.002, p[2]]); if (p[2] > -3.4 && p[2] < -3.225 && !(Math.abs(p[0] - 0.1) < 1.0 && p[1] > 0.7 && p[1] < 2.4)) return pega([0, 0, 1], [p[0], p[1], -3.222]); if (Math.abs(p[0]) > 5.92 && p[2] > -3.3) return pega([-Math.sign(p[0]), 0, 0], [Math.sign(p[0]) * 5.918, p[1], p[2]]); if (p[1] > 1.4) return undefined;
    for (const b of this.w.fis.duros) { let d = [p[0] - b.c[0], p[1] - b.c[1], p[2] - b.c[2]]; if (b.q) d = gira(ginv(b.q), d); if (Math.abs(d[0]) < b.h[0] && Math.abs(d[1]) < b.h[1] && Math.abs(d[2]) < b.h[2]) return o.v[1] < 0 && d[1] > b.h[1] - 0.10 ? pega([0, 1, 0], [p[0], b.c[1] + b.h[1] + 0.002, p[2]]) : (o.t = o.vida = 0, o.n = [0, 1, 0]); } return undefined;
  }
  paso(dt) {
    const L = this.L; if (!L.length && !this.habia) return; const f = this.M.f, s = this.M.s8, u = this.M.u8, G = this.g.p, n = this.nv; this.son -= dt; this.capa.ver = true; let k = 0;
    for (const o of L) { if (!o.n) { o.v[1] -= o.g * dt; const a = Math.exp(-dt * 0.35); o.v = por(o.v, a); o.p = sum(o.p, por(o.v, dt)); o.t += dt; if (o.t > 6) { o.n = [0, 1, 0]; o.t = o.vida; } else this.choca(o); } else o.t += dt; } this.L = L.filter((o) => !o.n || o.t < o.vida);
    for (const o of this.L) { const v = Math.hypot(...o.v), w = o.n || (v > 0.05 ? por(o.v, 1 / v) : [0, 1, 0]), e = o.n ? Math.min(1, o.t * 9) : 0, seca = o.n ? lim((o.vida - o.t) / 1.2) : 1, la = o.n ? 1 - 0.80 * e : 1 + Math.min(1.7, v * 0.20), an = o.n ? 1 + 1.15 * e : 1 / Math.sqrt(la), r = o.r * seca; for (let j = 0; j < n; j++, k++) { const x = G[j * 3], y = G[j * 3 + 1], z = G[j * 3 + 2], h = x * w[0] + y * w[1] + z * w[2], q = h * (la - an), d = k * 8, B = k * 32; f[d] = o.p[0] + (x * an + w[0] * q) * r; f[d + 1] = o.p[1] + (y * an + w[1] * q) * r; f[d + 2] = o.p[2] + (z * an + w[2] * q) * r; const m = o.n ? 0.7 : 0; s[B + 12] = (x * (1 - m) + w[0] * m) * 126; s[B + 13] = (y * (1 - m) + w[1] * m) * 126; s[B + 14] = (z * (1 - m) + w[2] * m) * 126; u[B + 24] = o.c[0] * 255; u[B + 25] = o.c[1] * 255; u[B + 26] = o.c[2] * 255; } }
    const fin = Math.max(k, this.habia); for (let i = k; i < this.habia; i++) { f[i * 8] = f[i * 8 + 2] = 0; f[i * 8 + 1] = -9; } this.habia = k; if (fin) this.capa.sube(new Uint8Array(this.M.b, 0, fin * 32)); if (!k) this.capa.ver = false;
  }
  limpia() { for (const o of this.L) if (!o.n) { o.n = [0, 1, 0]; o.t = o.vida; } else o.t = Math.max(o.t, o.vida - 1.2); }
}
