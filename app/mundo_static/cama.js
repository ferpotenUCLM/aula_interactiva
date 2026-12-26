/* Spec 066 · La cama, de verdad.
 * La colcha es una tela: pesa, se arruga, se dobla y se apoya en lo que tiene debajo (el colchón, las piernas de Lumi, su barriga cuando respira).
 * Lumi no la atraviesa: coge a Bigotes, su peluche, abre la cama, se sienta, se descalza, mete las piernas por debajo, se tapa y lo acuesta a su lado.
 * Al levantarse, la colcha se queda como caiga; al hacer la cama, la vuelve, la sacude y la alisa. Cuando nadie la toca, duerme: no gasta nada. */
import { lim, mez, suave, sum, res, por, uni, dist as cercania, giro, gira, ginv, gporg, gmez, mezv, fbm, col } from './mates.js';
import * as F from './formas.js';
import { MAT } from './casa.js';
import { GESTOS } from './lumi.js';
import { bola } from './brazos.js';

const PI = Math.PI, S = Math.sin, C = Math.cos, Y = (a) => giro([0, 1, 0], a), X = (a) => giro([1, 0, 0], a), az = Math.random;
/* Todo lo de la colcha se cuenta desde el centro de la cama: s, hacia los pies; u, hacia el lado por el que se acuesta Lumi. */
const CEN = [-4.83, 0, -2.38], A = 0.066, NX = 24, NZ = 28, W = NZ + 1, N = (NX + 1) * W, S0 = -0.532, U0 = -0.924, ALTO = 0.525, LADO = 0.70, RAD = 0.07, EJE = 0.38, GORDA = 0.042;
const casa = (p) => [p[0] + CEN[0], p[1], p[2] + CEN[2]], deCasa = (p) => [p[0] - CEN[0], p[1], p[2] - CEN[2]];
/** Dónde queda, con la cama hecha, el punto (s, u) de la colcha: por arriba, plana; por los lados, colgando. */
const sobre = (s, u, alza = 0) => { const m = Math.sign(u), t = Math.abs(u) - (LADO - RAD); let y = ALTO + alza, z = Math.abs(u); if (t > 0) { const q = Math.min(t / RAD, PI / 2); y -= (RAD + alza) * (1 - C(q)); z = LADO - RAD + (RAD + alza) * S(q); const k = t - RAD * PI / 2; if (k > 0) { y -= k; z += 0.042 * suave(0, 0.09, k) + 0.007 * S(s * 13) * lim(k * 8); } } return [s, y, m * z]; };

/* ── la colcha ── */
class Colcha {
  constructor(malla, { retales, obj }) {
    const f = (k) => new Float32Array(N * k); this.x = f(3); this.a = f(3); this.r = f(3); this.g = f(3); this.kg = f(1); this.ky = f(1); this.vol = new Uint8Array(N); this.fija = new Uint8Array(N); this.M = malla; this.dorm = true; this.calma = 0; this.pl = { xc: -1.2, m: 0.2, fi: 0 }; this.ar = 0; this.se = az() * 40;
    for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) { const k = i * W + j, s = S0 + i * A, u = U0 + j * A, p = sobre(s, u, 0.012 * fbm(s * 3, u * 3, 2, 3)); this.r.set(p, k * 3); if (i === NX) this.fija[k] = 1; }
    this.x.set(this.r); this.a.set(this.r); this.g.set(this.r);
    /* ataduras: con los vecinos (no se estira), en diagonal (no se tuerce) y de dos en dos (cuesta doblarla) */
    const T = [], une = (a, b, k) => T.push([a, b, Math.hypot(this.r[a * 3] - this.r[b * 3], this.r[a * 3 + 1] - this.r[b * 3 + 1], this.r[a * 3 + 2] - this.r[b * 3 + 2]), k]);
    for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) { const k = i * W + j; if (i < NX) une(k, k + W, 1); if (j < NZ) une(k, k + 1, 1); if (i < NX && j < NZ) { une(k, k + W + 1, 0.22); une(k + 1, k + W, 0.22); } if (i < NX - 1) une(k, k + 2 * W, 0.10); if (j < NZ - 1) une(k, k + 2, 0.10); }
    this.nt = T.length; this.ta = new Uint16Array(T.map((t) => t[0])); this.tb = new Uint16Array(T.map((t) => t[1])); this.tl = new Float32Array(T.map((t) => t[2])); this.tk = new Float32Array(T.map((t) => t[3])); this.cose(retales, obj); this.escribe();
  }
  /** Los retales: cada cuadro, acolchado, con su color y su tejido; y el forro por debajo. */
  cose(retales, obj) {
    const PS = NX / 2, PU = NZ / 2, V = [], tri = [], B = [], G = { p: [], n: [], uv: [], i: [] }, cols = [], mats = [], aos = [], hum = (q, w) => 0.021 * Math.pow(Math.max(0, (1 - q * q) * (1 - w * w)), 0.42), der = (q, w) => { const e = 0.04, c = (v) => lim(v, -1, 1); return [(hum(c(q + e), w) - hum(c(q - e), w)) / (c(q + e) - c(q - e)) / A, (hum(q, c(w + e)) - hum(q, c(w - e))) / (c(w + e) - c(w - e)) / A]; };
    for (let a = 0; a < PS; a++) for (let b = 0; b < PU; b++) { const [cc, mm] = a ? retales[(a - 1) * PU + b] : ['#fffaf0', 'tela'], c3 = col(cc), v0 = V.length; for (let q = 0; q <= 4; q++) for (let w = 0; w <= 4; w++) { const qq = q / 2 - 1, ww = w / 2 - 1, h = a ? hum(qq, ww) : 0.024 * Math.pow(Math.max(0, 1 - qq * qq), 0.5), d = a ? der(qq, ww) : [-0.024 * qq / Math.sqrt(Math.max(0.12, 1 - qq * qq)) / A, 0]; V.push({ fi: (a + q / 4) * 2, fj: (b + w / 4) * 2, h, hs: lim(d[0], -0.9, 0.9), hu: lim(d[1], -0.9, 0.9) }); cols.push(c3); mats.push(MAT[mm]); aos.push(0.62 + 0.38 * lim(h / 0.018)); } for (let q = 0; q < 4; q++) for (let w = 0; w < 4; w++) { const k = v0 + q * 5 + w; tri.push(k, k + 1, k + 5, k + 1, k + 6, k + 5); }
      const f0 = PS * PU * 25 + B.length; for (let q = 0; q <= 2; q++) for (let w = 0; w <= 2; w++) { const k = v0 + q * 10 + w * 2; B.push([k, (a + q / 2) * 2 % NX === 0 || (b + w / 2) * 2 % NZ === 0 ? 0.002 : 0.012]); } for (let q = 0; q < 2; q++) for (let w = 0; w < 2; w++) { const k = f0 + q * 3 + w; tri.push(k, k + 3, k + 1, k + 1, k + 3, k + 4); } }
    const nv = this.nv = V.length, nb = this.nb = B.length, fo = col('#ffefd6'), fo2 = col('#fbdcc4'); for (const v of V) { G.p.push(0, 0, 0); G.n.push(0, 1, 0); G.uv.push(v.fi * A, v.fj * A); } B.forEach(([k], i) => { G.p.push(0, 0, 0); G.n.push(0, -1, 0); G.uv.push(V[k].fi * A, V[k].fj * A); cols.push(Math.floor(i / 9) % 2 ? fo : fo2); mats.push(MAT.tela); aos.push(0.9); }); G.i = tri; this.v0 = this.M.nv; this.M.pon(G, { mat: MAT.tela, col: (_, k) => cols[k], ao: (_, __, k) => aos[k], obj, gi: false }); for (let k = 0; k < nv + nb; k++) this.M.u8[(this.v0 + k) * 32 + 20] = mats[k];
    /* cada punto que se ve es una mezcla fija de nueve nudos (y su pendiente, de los mismos nueve): así la tela se ve suave con pocos nudos */
    this.pk = new Uint16Array(nv * 9); this.pw = new Float32Array(nv * 27); this.ph = new Float32Array(nv * 3); this.bk = new Uint16Array(B.map((b) => b[0])); this.bo = new Float32Array(B.map((b) => b[1])); const eje = (f, n) => { const i0 = lim(Math.round(f), 0, n), t = f - i0 + 0.5, w = [0.5 * (1 - t) ** 2, 0.5 + t * (1 - t), 0.5 * t * t], d = [t - 1, 1 - 2 * t, t], K = [i0 - 1, i0, i0 + 1]; if (i0 === 0) { w[1] += 2 * w[0]; w[2] -= w[0]; w[0] = 0; d[1] += 2 * d[0]; d[2] -= d[0]; d[0] = 0; K[0] = 0; } if (i0 === n) { w[1] += 2 * w[2]; w[0] -= w[2]; w[2] = 0; d[1] += 2 * d[2]; d[0] -= d[2]; d[2] = 0; K[2] = n; } return { K, w, d }; };
    V.forEach((v, q) => { const a = eje(v.fi, NX), b = eje(v.fj, NZ); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const e = i * 3 + j; this.pk[q * 9 + e] = a.K[i] * W + b.K[j]; this.pw[q * 27 + e * 3] = a.w[i] * b.w[j]; this.pw[q * 27 + e * 3 + 1] = a.d[i] * b.w[j] / A; this.pw[q * 27 + e * 3 + 2] = a.w[i] * b.d[j] / A; } this.ph.set([v.h, v.hs, v.hu], q * 3); }); this.sup = new Float32Array(nv * 6);
  }
  /** De los nudos a lo que se ve. */
  escribe() {
    const { x, pk, pw, ph, sup, nv, nb, bk, bo, v0 } = this, f = this.M.f, s8 = this.M.s8, cx = CEN[0], cz = CEN[2]; for (let v = 0; v < nv; v++) {
      let px = 0, py = 0, pz = 0, ax = 0, ay = 0, azz = 0, ux = 0, uy = 0, uz = 0; for (let e = 0, i = v * 9, w = v * 27; e < 9; e++, i++, w += 3) { const k = pk[i] * 3, X0 = x[k], Y0 = x[k + 1], Z0 = x[k + 2], a = pw[w], b = pw[w + 1], c = pw[w + 2]; px += X0 * a; py += Y0 * a; pz += Z0 * a; ax += X0 * b; ay += Y0 * b; azz += Z0 * b; ux += X0 * c; uy += Y0 * c; uz += Z0 * c; }
      let nx = uy * azz - uz * ay, ny = uz * ax - ux * azz, nz = ux * ay - uy * ax, l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); nx *= l; ny *= l; nz *= l; const h = ph[v * 3], hs = ph[v * 3 + 1], hu = ph[v * 3 + 2], o = v * 6; sup[o] = px; sup[o + 1] = py; sup[o + 2] = pz; sup[o + 3] = nx; sup[o + 4] = ny; sup[o + 5] = nz;
      ax += nx * hs; ay += ny * hs; azz += nz * hs; ux += nx * hu; uy += ny * hu; uz += nz * hu; const mx = uy * azz - uz * ay, my = uz * ax - ux * azz, mz = ux * ay - uy * ax; l = 127 / (Math.sqrt(mx * mx + my * my + mz * mz) || 1); const d = (v0 + v) * 8, B = (v0 + v) * 32 + 12; f[d] = px + nx * h + cx; f[d + 1] = py + ny * h; f[d + 2] = pz + nz * h + cz; s8[B] = mx * l; s8[B + 1] = my * l; s8[B + 2] = mz * l;
    }
    for (let v = 0; v < nb; v++) { const o = bk[v] * 6, g = bo[v], d = (v0 + nv + v) * 8, B = (v0 + nv + v) * 32 + 12; f[d] = sup[o] - sup[o + 3] * g + cx; f[d + 1] = sup[o + 1] - sup[o + 4] * g; f[d + 2] = sup[o + 2] - sup[o + 5] * g + cz; s8[B] = -127 * sup[o + 3]; s8[B + 1] = -127 * sup[o + 4]; s8[B + 2] = -127 * sup[o + 5]; }
  }
  /** Dónde va el punto (s, u) con el doblez que hay ahora: a este lado de la línea, en su sitio; al otro, girado alrededor de ella. */
  va(s, u, { xc, m, fi } = this.pl, alza = GORDA) {
    const l = 1 / Math.hypot(m, 1), dx = m * l, du = l, vx = s - xc, vu = u - EJE, al = vx * dx + vu * du, px = vx - al * dx, pu = vu - al * du; if (px > -1e-3 || fi < 0.01) return { p: sobre(s, u), v: 0, l: 0, k: 0 }; const L = Math.hypot(px, pu), t = lim(fi / PI * 1.35 - 0.35 * lim((0.92 - u) / 1.3)), an = PI * t, qx = xc + al * dx, qu = EJE + al * du, Q = sobre(qx, qu), r = sobre(s, u), e = sobre(qx - px, qu - pu, alza); let p = [Q[0] + px * C(an), Q[1] + L * S(an), Q[2] + pu * C(an)]; p = mezv(p, r, 1 - suave(0, 0.30, t)); p = mezv(p, e, suave(0.68, 1, t)); return { p, v: t > 0.5 ? 1 : 0, l: L, k: S(an) };
  }
  /** Dobla: xc, por dónde pasa la línea a la altura de Lumi; m, cuánto se va hacia los pies por el lado de Lumi; fi, de 0 (extendida) a π (vuelta); fu, con cuánta fuerza la llevan. */
  dobla(xc, m, fi, fu = 0.2, qu = 0.03) { this.pl = { xc, m, fi }; for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) { const k = i * W + j, q = this.va(S0 + i * A, U0 + j * A); this.g.set(q.l ? q.p : this.r.subarray(k * 3, k * 3 + 3), k * 3); if (this.ar && !this.fija[k]) { const s = S0 + i * A, u = U0 + j * A, z = this.se; this.g[k * 3] += this.ar * 0.055 * fbm(s * 2.9 + z, u * 2.9, 5, 3); this.g[k * 3 + 2] += this.ar * 0.055 * fbm(s * 2.9, u * 2.9 + z, 8, 3); if (q.v) this.g[k * 3 + 1] += this.ar * 0.10 * Math.max(0, fbm(s * 4.2 + z, u * 4.2, 11, 2)); } this.vol[k] = q.v; this.kg[k] = q.l ? mez(qu, fu, Math.max(q.k, fi < PI - 0.02 ? 0.55 : 0)) * lim(q.l / 0.05) : qu; this.ky[k] = q.l ? fu * q.k * lim(q.l / 0.05) : 0; } this.dorm = false; this.calma = 0; }
  hecha() { this.x.set(this.r); this.a.set(this.r); this.g.set(this.r); this.ar = 0; this.kg.fill(0.05); this.ky.fill(0); this.vol.fill(0); this.pl = { xc: -1.2, m: 0.2, fi: 0 }; this.dorm = true; this.escribe(); }
  /** Altura de la tela en un sitio de la cama, por debajo de lo que esté vuelto. */
  altura(s, u) { const i = lim((s - S0) / A, 0, NX - 0.001), j = lim((u - U0) / A, 0, NZ - 0.001), a = Math.floor(i), b = Math.floor(j), k = a * W + b, fi = i - a, fj = j - b, y = (q) => (this.vol[q] ? ALTO : this.x[q * 3 + 1]); return mez(mez(y(k), y(k + 1), fj), mez(y(k + W), y(k + W + 1), fj), fi); }
  /** Lo más alto que hay en un sitio de la cama, cuente lo que cuente: ahí se apoya lo que se ponga encima. */
  techo(s, u, r = 0.10) { let y = ALTO; for (let k = 0; k < N; k++) { const i = k * 3, a = this.x[i] - s, b = this.x[i + 2] - u; if (a * a + b * b < r * r && this.x[i + 1] > y) y = this.x[i + 1]; } return y; }
  /** Los nudos que coge una mano alrededor de un punto de la tela. */
  puno(s, u, r = 0.085) { const K = []; for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) { const d = Math.hypot(S0 + i * A - s, U0 + j * A - u); if (d < r && !this.fija[i * W + j]) K.push([i * W + j, d]); } K.sort((a, b) => a[1] - b[1]); return K.slice(0, 5).map((q) => q[0]); }
  /** Un toque: se hunde un dedo donde lo tocan y el aire de dentro corre hacia los bordes en una onda, como en un edredón de verdad. */
  hunde(dt) {
    const L = this.hoyos || (this.hoyos = []); if (!L.length) return null; const hd = this.hd || (this.hd = new Float32Array(N)); hd.fill(0); for (let e = L.length - 1; e >= 0; e--) { const o = L[e]; o.t += dt; if (o.t > 1.25) { L.splice(e, 1); continue; } const ab = lim(o.t / 0.06), al = 0.046 * o.v * ab * Math.exp(-2.6 * o.t) * lim((1.25 - o.t) / 0.3), ho = -0.012 * ab * Math.exp(-7 * o.t), R = 0.10 + 0.72 * o.t; for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) { const a = S0 + i * A - o.s, b = U0 + j * A - o.u, d = Math.sqrt(a * a + b * b), q = (d - R) / 0.10; if (q * q < 6) hd[i * W + j] += al * Math.exp(-q * q); if (d < 0.2) hd[i * W + j] += ho * Math.exp(-d * d / 0.008); } }
    return hd;
  }
  /**
   * Un paso. cuerpo: cápsulas [ax,ay,az, bx,by,bz, ra, rb] que la tela tiene que tapar; frente: { x, a, b } hasta dónde llega por delante quien está sentado en la cama;
   * manos: [[nudos, separaciones, punto, fuerza], …]
   */
  paso(dt, { cuerpo = [], frente = null, manos = [], sub = dt > 0.021 ? 3 : 2 } = {}) {
    const { x, a, g, kg, ky, vol, fija, ta, tb, tl, tk, nt } = this, h = Math.min(dt, 0.034) / sub, G = -9.8 * h * h, D = Math.exp(-h * 4), TV = 9 * h, kk = 180 * h, z = this.z || (this.z = new Float32Array(N * 3)), hd = this.hunde(dt); z.set(x); let z0 = 9, z1 = -9, x0 = 9, x1 = -9; for (const c of cuerpo) { const r = Math.max(c[6], c[7]) + 0.02; x0 = Math.min(x0, c[0] - r, c[3] - r); x1 = Math.max(x1, c[0] + r, c[3] + r); z0 = Math.min(z0, c[2] - r, c[5] - r); z1 = Math.max(z1, c[2] + r, c[5] + r); }
    for (let s = 0; s < sub; s++) {
      for (let k = 0, i = 0; k < N; k++, i += 3) { if (fija[k]) continue; let vx = (x[i] - a[i]) * D, vy = (x[i + 1] - a[i + 1]) * D, vz = (x[i + 2] - a[i + 2]) * D; const v = Math.sqrt(vx * vx + vy * vy + vz * vz); if (v > TV) { const q = TV / v; vx *= q; vy *= q; vz *= q; } a[i] = x[i]; a[i + 1] = x[i + 1]; a[i + 2] = x[i + 2]; x[i] += vx; x[i + 1] += vy + G; x[i + 2] += vz; const q = Math.min(0.9, kg[k] * kk); if (q) { let e = (g[i] - x[i]) * q; x[i] += e; a[i] += e * 0.75; e = (g[i + 2] - x[i + 2]) * q; x[i + 2] += e; a[i + 2] += e * 0.75; if (ky[k]) { e = (g[i + 1] - x[i + 1]) * Math.min(0.9, ky[k] * kk); x[i + 1] += e; a[i + 1] += e * 0.75; } } }
      for (const [K, O, p, f] of manos) K.forEach((k, e) => { const i = k * 3, o = O[e]; for (let c = 0; c < 3; c++) { const d = (p[c] + o[c] - x[i + c]) * f; x[i + c] += d; a[i + c] = x[i + c] - d * 0.2; } });
      for (let v = 0; v < 2; v++) for (let t = 0; t < nt; t++) { const p = ta[t], q = tb[t], wa = fija[p] ? 0 : 1, wb = fija[q] ? 0 : 1, w = wa + wb; if (!w) continue; const i = p * 3, j = q * 3, dx = x[j] - x[i], dy = x[j + 1] - x[i + 1], dz = x[j + 2] - x[i + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, l = tl[t], e = (d - l) / d / w * tk[t] * (d < l ? 0.45 : 0.95); x[i] += dx * e * wa; x[i + 1] += dy * e * wa; x[i + 2] += dz * e * wa; x[j] -= dx * e * wb; x[j + 1] -= dy * e * wb; x[j + 2] -= dz * e * wb; }
      for (let k = 0, i = 0; k < N; k++, i += 3) {
        if (fija[k]) continue; const px = x[i], pz = x[i + 2]; let py = x[i + 1], roce = 0;
        /* el colchón: plano por arriba, redondo en el canto, y el larguero de madera por fuera */
        const v = Math.abs(pz), la = LADO + 0.037 * (1 - suave(0.35, 0.43, py)), qz = v - (la - RAD), qy = py - (ALTO - RAD); if (qz <= 0) { const al = hd ? ALTO + hd[k] : ALTO; if (py < al) { py = al; roce = 0.42; } } else if (qy <= 0) { if (v < la) { x[i + 2] = pz < 0 ? -la : la; roce = 0.2; } } else { const d = Math.sqrt(qz * qz + qy * qy); if (d < RAD) { const f = RAD / (d || 1e-6); x[i + 2] = (la - RAD + qz * f) * (pz < 0 ? -1 : 1); py = ALTO - RAD + qy * f; roce = 0.3; } } if (py < 0.02) { py = 0.02; roce = 0.5; }
        /* lo que esté vuelto, encima de lo que no */
        if (vol[k] && v < 0.66) { const y = this.altura(px, pz) + GORDA; if (py < y) { py += Math.min(y - py, 0.02); roce = Math.max(roce, 0.3); } }
        /* el cuerpo: la tela siempre por encima, subiendo a un ritmo que se pueda creer */
        if (px > x0 && px < x1 && pz > z0 && pz < z1) { let y = -9; for (const c of cuerpo) { const ex = c[3] - c[0], ez = c[5] - c[2], t = lim(((px - c[0]) * ex + (pz - c[2]) * ez) / (ex * ex + ez * ez + 1e-6)), dx = px - c[0] - ex * t, dz = pz - c[2] - ez * t, r = c[6] + (c[7] - c[6]) * t, q = r * r - dx * dx - dz * dz; if (q > 0) y = Math.max(y, c[1] + (c[4] - c[1]) * t + Math.sqrt(q)); } if (vol[k]) y += GORDA * 0.8; if (py < y) { py += Math.min(y - py, 0.018 * kk); roce = Math.max(roce, 0.12); } }
        if (frente && pz > frente.a && pz < frente.b && px < frente.x && py > 0.5) { x[i] += Math.min(frente.x - px, 0.02); }
        x[i + 1] = py; if (roce) { a[i] += (x[i] - a[i]) * roce; a[i + 2] += (x[i + 2] - a[i + 2]) * roce; a[i + 1] += (py - a[i + 1]) * 0.6; }
      }
    }
    let mv = 0; const q = 0.08 * dt; for (let i = 0; i < N * 3; i++) if (Math.abs(x[i] - z[i]) > q) mv++; this.calma = mv < 12 && !hd ? this.calma + dt : 0; /* quieta: casi ningún nudo pasa de 8 cm por segundo */
  }
}

/* ── posturas en la cama ── */
/* p: la cadera; gi: hacia dónde mira el cuerpo; ti: cuánto se echa hacia atrás (0 sentado, 1,42 tumbado); pie: [separación, altura, delante], contado desde la cadera; pu: punta del pie arriba; ro: [arriba, delante], hacia dónde doblan las rodillas */
const LZ = CEN[2] + EJE, BORDE = [-5.04, 0.530, -1.755], T = { p: [-5.12, 0.622, LZ], gi: PI / 2, ti: 0.20, pie: [0.062, -0.026, 0.175], pu: 0, ro: [1, 0.35] }, LARGO = { p: [-4.93, 0.622, LZ], gi: PI / 2, ti: 0.10, pie: [0.066, -0.032, 0.392], pu: 1.25, ro: [1, 0] }, ECHADO = { p: [-4.93, 0.648, LZ], gi: PI / 2, ti: 1.42, pie: [0.070, -0.056, 0.408], pu: 1.30, ro: [1, 0] };
const mezP = (a, b, k) => ({ p: mezv(a.p, b.p, k), gi: mez(a.gi, b.gi, k), ti: mez(a.ti, b.ti, k), pie: mezv(a.pie, b.pie, k), pu: mez(a.pu, b.pu, k), ro: [mez(a.ro[0], b.ro[0], k), mez(a.ro[1], b.ro[1], k)] });
/* Bigotes, el peluche: de día, sentado a los pies, mirando la casa; de noche, tumbado al lado de Lumi. Su centro está en la barriga */
const DIA = { p: [-4.08, 0.690, -1.99], q: gporg(Y(0.32), X(-0.10)) }, NOCHE = { p: [-5.195, 0.614, -2.415], q: gporg(Y(PI / 2 - 0.10), X(-PI / 2 + 0.20)) }, OSA = bola(0.060), OSA2 = bola(0.080);
const ABIERTA = [-0.15, 0.52], REGAZO = [0.045, 0.55], TAPADA = [-0.274, 0.20], SUELO = -1.40;
GESTOS.encama = { s: 99, f: (u, L) => L.enc || {} };

export class Cama {
  constructor(w) {
    this.w = w; const O = w.O; this.M = new F.Malla(6200); this.t = new Colcha(this.M, { retales: O.cosas.cama.retales, obj: O.cosas.colcha.obj }); this.l = w.m.capa(this.M.datos(), { movil: true, din: true }); this.oso = { c: O.cosas.peluche, de: 'libre', p: O.cosas.peluche.p, q: O.cosas.peluche.q }; this.q = []; this.e = null; this.act = false; this.en = false; this.k = 0; this.P = null; this.w1 = 0; this.si = false; this.est = 'hecha'; this.mano = {}; this.bajo = false; this.fin = []; this.mt = 0;
  }
  get U() { return this.w.L; }
  get V() { return this.w.vida; }
  /** ¿Manda ella en el cuerpo de Lumi? */
  get manda() { return this.act || this.en; }
  suena(n, v, p = [-4.8, 0.6, -2.0]) { const s = this.w.son; if (s) s.suena(n, v, { p, cada: 0.1 }); }
  /** Una promesa para quien quiera a Lumi: cuando acabe con la cama. */
  libre() { return this.act ? new Promise((f) => this.fin.push(f)) : Promise.resolve(); }

  /* ── el guion ── */
  va(L) { this.q = L; this.act = true; this.sig(); }
  sig() { const e = (this.e = this.q.shift() || null); if (e) { e.t = 0; e.y = false; e.ini && e.ini(e); } else { this.act = false; this.mira = null; for (const f of this.fin.splice(0)) f(); } }
  /** Andar hasta un sitio. */
  a(x, z, ang, prisa = 0.95) { return { s: 0, ini: (e) => { const w = this.w, U = this.U; const d = Math.hypot(U.p[0] - x, U.p[2] - z); if (d < 0.07 && !U.sitio) { U.angO = ang; e.y = true; return; } const lado = d < 0.80 && !U.sitio && U.p[2] < SUELO + 0.45; /* cuatro pasitos de lado, sin dar la vuelta entera */ U.anda(lado ? [[x, 0, z]] : w.pisaL.camino(U.p, [x, 0, z], 0.19), { prisa: lado ? 0.50 : prisa, ang, lado }).then(() => (e.y = true)); }, hasta: (e) => e.y, tope: 9 }; }
  /** Lo pide la web: a la cama o arriba. */
  quiere(si) { if (si === this.si) return; this.si = si; if (si) this.acuesta(); else if (this.act || this.en) this.levanta(); }
  /** De golpe: al abrir la casa de noche, Lumi ya está dormido. */
  salta() { const U = this.U; U.para(); U.p[0] = BORDE[0]; U.p[2] = BORDE[2]; U.ang = U.angO = 0; U.sienta({ p: BORDE, ang: 0, k: 'camita', pies: 0.235 }); U.sen.salta(1); this.calza(false); this.P = { ...ECHADO }; this.w1 = 1; this.en = true; this.act = false; this.e = null; this.q = []; this.bajo = true; this.t.ar = 0.7; this.t.dobla(...TAPADA, PI, 0.2); this.est = 'usada'; this.corre = 60; if (this.donde() === 'cama') { this.oso.de = 'lado'; this.ponOso(NOCHE.p, NOCHE.q); } }
  acuesta() {
    const U = this.U, o = this.oso, t = this.t, Q = [], n = (this.w.t || 0) < 7 || !U.cosa.ver; if (n) return this.salta(); U.g = null; if (U.sitio) U.levanta(); this.suelta();
    if (this.en && this.P) { /* no llegó a salir: se vuelve a echar */ Q.push(this.tapa()); return this.va(Q); }
    const con = o.de === 'lado' ? [] : this.tomaOso(); Q.push(...con);
    if (this.est === 'hecha') Q.push(this.a(-5.16, SUELO, PI), { s: 2.1, ini: () => { this.anda = false; this.suena('tela', 0.5); }, f: (u, e) => { /* coge el pico y lo echa hacia atrás, andando hacia los pies */
      const k = suave(0.20, 0.86, u), s = -0.47, v = 0.83; t.ar = 0.6 * k; this.dobl(...ABIERTA, PI * k, 0.26); const g = casa(t.va(s, v).p), y = suave(0.0, 0.16, u) * (1 - suave(0.74, 0.86, u)); this.mira = g; this.inclina([0.15, 0, -1], 0.50 * suave(0, 0.16, u) * (1 - suave(0.70, 0.95, u))); if (y > 0.02) U.tiene('I', { p: g, a: 'miga', m: [0.2, -0.2, -1], w: 1 }); this.agarra('I', y > 0.9 && u < 0.76, s, v); if (u > 0.22 && !this.anda) { this.anda = true; U.anda([[-4.70, 0, SUELO]], { prisa: 0.42, ang: PI * 0.72, lado: true }); } if (u > 0.80 && !e.so) { e.so = 1; this.suena('tela', 0.6); } } });
    Q.push(this.a(BORDE[0], SUELO, 0), { s: 1.0, ini: () => { this.est = 'usada'; t.ar = Math.max(t.ar, 0.6); U.sienta({ p: BORDE, ang: 0, k: 'camita', pies: 0.235 }); }, fin: () => this.suena('cruje', 0.25) }, this.descalza(),
      { s: 1.7, ini: () => this.captura(), f: (u, e) => { /* gira sobre sí, con las rodillas arriba */ const k = suave(0, 1, u); this.w1 = lim(e.t / 0.25); this.P = mezP(e.de || (e.de = this.P), T, k); this.P.p[1] += 0.035 * S(PI * k); this.P.pie = [this.P.pie[0], this.P.pie[1] + 0.20 * S(PI * lim(k * 1.15)), this.P.pie[2]]; U.tiene('I', { p: [mez(-4.90, -5.24, k), mez(0.60, 0.575, k), mez(-1.86, -2.22, k)], a: 'llana', m: [0, -1, 0], w: 1 }); this.mira = [-4.6, 0.6, -2.0]; }, fin: () => this.suena('cruje', 0.3) },
      { s: 1.5, f: (u, e) => { /* levanta la colcha y mete los pies por debajo */ const k = suave(0.22, 0.95, u), al = suave(0, 0.22, u) * (1 - suave(0.60, 0.95, u)); this.bajo = u > 0.16; this.P = mezP(e.de || (e.de = this.P), LARGO, k); this.dobl(mez(ABIERTA[0], REGAZO[0], k), mez(ABIERTA[1], REGAZO[1], k), PI, 0.10); const b = casa([mez(-0.10, 0.10, k), 0.60 + 0.24 * al, EJE - 0.02]); U.tiene('I', { p: b, a: 'miga', m: [0.5, -0.3, 0.6], w: 1 }); this.agarraEn('I', u > 0.14 && u < 0.86, b); this.enc = { torso: [0.30 * k, 0, 0], cab: [0.25, 0, 0] }; this.mira = b; }, ini: () => this.suena('tela', 0.45) }, this.tapa());
    if (con.length) Q.push({ s: 2.0, ini: () => { o.d = null; }, f: (u) => { /* Bigotes, a su lado */ const k = suave(0.10, 0.62, u); if (o.de === 'brazo') { const a = this.enPecho(), b = NOCHE, l = S(PI * k); o.lib = { p: sum(mezv(a.p, b.p, k), [0.02 * l, 0.16 * l, 0]), q: gmez(a.q, b.q, k) }; this.ponOso(o.lib.p, o.lib.q); this.mira = o.p; const y = 1 - suave(0.66, 0.92, u); if (y > 0) U.tiene('I', { p: sum(o.p, [0.01, 0.075, 0.035]), a: OSA, m: [0, -0.85, -0.45], w: 1 }); if (u < 0.40) U.tiene('D', { p: sum(o.p, [0.04, 0.02, 0.085]), a: OSA, m: [-0.2, -0.3, -1], w: 1 }); if (u > 0.68) { o.de = 'lado'; o.lib = null; this.ponOso(b.p, b.q); this.suena('tela', 0.25, o.p); } } this.enc = { torso: [0, 0.16 * S(PI * lim(u * 1.2)), 0], cab: [0.30, 0.45 * S(PI * lim(u * 1.1)), 0] }; } });
    Q.push({ s: 0.8, ini: () => { this.mira = null; this.en = true; } }); this.va(Q);
  }

  /* ── Bigotes ── */
  /** Dónde anda: en la mano de quien juega, en la cama, en el suelo, o en un sitio al que Lumi no llega. */
  donde() { const b = this.oso.c.cuerpo, p = this.oso.c.p; if (!b || b.mano) return 'mano'; if (Math.abs(p[0] - CEN[0]) < 1.12 && Math.abs(p[2] - CEN[2]) < 0.82 && p[1] > 0.5 && p[1] < 1.1) return 'cama'; return p[1] < 0.30 && Math.abs(p[0]) < 5.6 && Math.abs(p[2]) < 3 ? 'suelo' : 'otro'; }
  /** Lo deja quieto justo ahí. */
  ponOso(p, q) { const o = this.oso, b = o.c.cuerpo; if (!b || b.mano) { o.de = 'libre'; o.lib = null; return; } this.w.fis.pon(b, p, q); b.dor = true; o.c.p = o.p = b.p; o.c.q = o.q = b.q; o.c.mov = true; }
  /** Va a por él y se lo lleva al pecho. Si lo han dejado en el suelo, se agacha: nadie se queda durmiendo en el suelo. */
  tomaOso() {
    const o = this.oso, U = this.U, d = this.donde(); if (o.de === 'brazo') return []; if (d !== 'cama' && d !== 'suelo') return []; const p = [...o.c.p], sue = d === 'suelo'; let v = sue ? res([U.p[0], 0, U.p[2]], [p[0], 0, p[2]]) : [0, 0, 1], l = Math.hypot(v[0], v[2]) || 1; v = por(v, 1 / l); const x = sue ? p[0] + v[0] * 0.33 : lim(p[0], -5.30, -3.98), lejos = !sue && p[2] < -2.12, z = sue ? p[2] + v[2] * 0.33 : lejos ? -1.545 : SUELO;
    return [this.a(x, z, sue ? Math.atan2(-v[0], -v[2]) : PI), { s: sue ? 2.1 : 1.8, ini: (e) => { e.no = this.donde() !== d || cercania(o.c.p, p) > 0.4; }, f: (u, e) => { if (e.no) { e.t = 99; return; } const k = suave(0.02, 0.32, u), al = suave(0.44, 0.88, u); o.p = o.c.p; o.q = o.c.q; this.mira = o.p; const w = [o.p[0] - U.p[0], 0, o.p[2] - U.p[2]], D = Math.hypot(w[0], w[2]); if (o.de !== 'brazo') { e.w = w; e.D = D; } if (sue) this.agacha(k * (1 - al)); else if (lejos) this.estira(k * (1 - al)); else this.inclina(e.w, lim(0.30 + (e.D - 0.32) * 1.15, 0.3, 0.98) * k * (1 - al)); if (u > 0.42 && o.de !== 'brazo') { o.de = 'brazo'; o.d = [...o.p]; o.dq = o.q; this.suena('coge', 0.35, o.p); } o.k = al; if (al < 0.98) this.dosManos(k); } }];
  }
  /** Y lo sienta en su sitio de día, a los pies de la cama. */
  dejaOso() { const o = this.oso, U = this.U; return [this.a(-4.12, SUELO, PI), { s: 1.6, f: (u, e) => { if (o.de !== 'brazo' && !e.ya) { e.t = 99; return; } const k = suave(0, 0.52, u); this.mira = DIA.p; this.inclina([0.1, 0, -1], 0.66 * k * (1 - suave(0.62, 0.95, u))); if (u < 0.60) { const a = e.a || (e.a = { p: [...o.p], q: o.q }), y = this.apoyo(DIA.p); o.lib = { p: sum(mezv(a.p, [DIA.p[0], y, DIA.p[2]], k), [0, 0.06 * S(PI * k), 0]), q: gmez(a.q, DIA.q, k) }; this.ponOso(o.lib.p, o.lib.q); this.dosManos(1); } else if (!e.ya) { e.ya = 1; o.de = 'libre'; o.lib = null; this.suena('tela', 0.25, o.p); } } }]; }
  /** A qué altura queda sentado encima de la colcha. */
  apoyo(p) { const q = deCasa(p); return this.t.techo(q[0], q[2]) + 0.158; }
  /** Se echa y se sube la colcha hasta el pecho, con las dos manos si no lleva nada en brazos. */
  tapa() { return { s: 2.3, ini: () => this.suena('tela', 0.4), f: (u, e) => { const U = this.U, t = this.t, k = suave(0.10, 0.70, u), j = suave(0.30, 0.86, u), y = suave(0, 0.14, u) * (1 - suave(0.88, 1, u)); this.bajo = true; this.P = mezP(e.de || (e.de = this.P), ECHADO, k); e.pl = e.pl || { ...t.pl }; const xc = mez(e.pl.xc, TAPADA[0], j), m = mez(e.pl.m, TAPADA[1], j); this.dobl(xc, m, PI, 0.12); for (const [n, l] of [['I', -1], ['D', 1]]) { if (n === 'D' && this.oso.de === 'brazo') continue; const v = EJE + l * 0.10, sx = xc + m * (v - EJE) + 0.01, b = casa([sx, Math.max(t.altura(sx + 0.05, v), 0.60) + 0.035, v]); if (y > 0.05) U.tiene(n, { p: b, a: 'miga', m: [0.4, -0.75, -l * 0.35], w: 1 }); this.agarraEn(n, y > 0.9, b); } this.enc = { torso: [0.10 * (1 - k), 0, 0], cab: [mez(0.22, 0.30, k), 0, 0] }; if (u > 0.5) this.mira = null; }, fin: () => { this.agarra('I'); this.agarra('D'); this.en = true; this.w.vida && this.w.vida.W && (this.est = 'usada'); } }; }
  levanta() {
    const U = this.U, o = this.oso, t = this.t, Q = [], den = !!this.P; this.suelta(); if (!den) { /* aún no se había metido */ if (U.sitio) Q.push(this.calzar(), this.enPie()); if (o.de === 'brazo') Q.push(...this.dejaOso()); return Q.length ? this.va(Q) : ((this.q = []), (this.en = false), this.sig()); }
    if (this.P.ti > 0.4) Q.push({ s: 0.5 }, { s: 1.7, ini: () => this.suena('tela', 0.4), f: (u, e) => { /* se incorpora y se quita la colcha de encima */ const k = suave(0.05, 0.75, u), j = suave(0.12, 0.90, u), y = suave(0, 0.12, u) * (1 - suave(0.88, 1, u)); t.ar = 1; this.P = mezP(e.de || (e.de = this.P), LARGO, k); e.pl = e.pl || { ...t.pl }; const xc = mez(e.pl.xc, REGAZO[0], j), m = mez(e.pl.m, REGAZO[1], j); this.dobl(xc, m, PI, 0.12); for (const [n, l] of [['I', -1], ['D', 1]]) { if (n === 'D' && o.de === 'brazo') continue; const v = EJE + l * 0.10, sx = xc + m * (v - EJE) + 0.01, b = casa([sx, Math.max(t.altura(sx + 0.05, v), 0.60) + 0.035, v]); if (y > 0.05) U.tiene(n, { p: b, a: 'miga', m: [0.4, -0.75, -l * 0.35], w: 1 }); this.agarraEn(n, y > 0.9 && u < 0.86, b); } this.enc = { torso: [0.22 * S(PI * k) + 0.05, 0, 0], cab: [0.18, 0, 0] }; }, fin: () => { this.agarra('I'); this.agarra('D'); } });
    else Q.push({ s: 0.6, f: (u, e) => { this.P = mezP(e.de || (e.de = this.P), LARGO, suave(0, 1, u)); this.dobl(...REGAZO, PI, 0.10); } });
    Q.push({ s: 1.1, f: (u, e) => { this.P = mezP(e.de || (e.de = this.P), T, suave(0, 1, u)); this.dobl(...REGAZO, PI, 0.06); if (u > 0.85) this.bajo = false; U.tiene('I', { p: [-5.20, 0.575, -2.22], a: 'llana', m: [0, -1, 0], w: 1 }); this.enc = { torso: [0.12, 0, 0], cab: [0.1, 0, 0] }; } },
      { s: 1.5, ini: () => { this.en = false; this.est = 'deshecha'; }, f: (u, e) => { const k = suave(0, 1, u), de = e.de || (e.de = this.P); this.P = mezP(de, { p: this.cadera(), gi: 0, ti: 0, pie: [0.080, -0.197, 0.229], pu: 0, ro: [0, 1] }, k); this.P.p[1] += 0.035 * S(PI * k); this.P.pie = [this.P.pie[0], this.P.pie[1] + 0.20 * S(PI * lim(1.15 - k * 1.15)), this.P.pie[2]]; this.w1 = 1 - suave(0.86, 1, u); if (u < 0.8) U.tiene('I', { p: [mez(-5.20, -4.90, k), 0.585, mez(-2.22, -1.86, k)], a: 'llana', m: [0, -1, 0], w: 1 }); }, fin: () => { this.P = null; this.w1 = 0; this.enc = null; } }, this.calzar(), this.enPie()); if (o.de === 'brazo') Q.push(...this.dejaOso()); this.va(Q);
  }
  enPie() { return { s: 0.9, ini: () => { this.U.levanta(); this.suena('cruje', 0.2); }, hasta: () => this.U.sen.v < 0.25, tope: 2 }; }
  /** Las zapatillas: fuera, y bien puestas en el suelo; luego, otra vez a los pies. */
  descalza() { return { s: 1.25, ini: () => { this.zap = [null, null]; }, f: (u, e) => { const U = this.U; this.mira = [-5.04, 0.1, -1.4]; this.enc = { torso: [0.20, 0, 0], cab: [0.35, 0, 0] }; ['D', 'I'].forEach((n, i) => { const t0 = 0.12 + i * 0.38; if (u > t0 && !this.zap[i]) { const H = U.H, h = H.h['pie' + n]; this.zap[i] = { p: H.fuera(H.punto('pie' + n, [0, 0, 0])), q: h.wq, k: 0 }; U.calza(n, false); this.suena('coge', 0.2); } }); }, hasta: () => this.zap.every((z) => z && z.k >= 1), tope: 2.4 }; }
  calzar() { return { s: 0.75, f: (u) => { this.mira = [-5.04, 0.1, -1.4]; this.enc = { torso: [0.24, 0, 0], cab: [0.35, 0, 0] }; }, fin: () => { /* se pone de pie dentro de ellas */ this.calza(true); } }; }
  /** si: con zapatillas puestas; no: con ellas en el suelo. */
  calza(si) { for (const n of ['D', 'I']) this.U.calza(n, si); if (si) { this.zap = null; const g = this.w.ut && this.w.ut.saca('zapatillas'); g && g.ver(false); this.suena('toc', 0.12); } else this.zap = [0, 1].map((i) => ({ k: 1, ...this.suelo(i) })); }
  suelo(i) { const l = i ? 1 : -1; return { p: [-5.04 + l * 0.082, 0.004, -1.40 - i * 0.02], q: Y(PI + l * -0.10) }; }

  /** Hacer la cama: vuelve la colcha, la sacude para que coja aire, cae, y la alisa. */
  hace() {
    if (this.act || this.en) return; const U = this.U, t = this.t, Q = [], v = t.pl; if (this.est === 'hecha') return; this.suelta(); const p0 = { ...v }; if (this.donde() === 'cama' && cercania(this.oso.c.p, DIA.p) > 0.2) Q.push(...this.tomaOso(), ...this.dejaOso());
    Q.push(this.a(-4.62, SUELO, PI), { s: 1.7, ini: () => { this.anda = false; this.suena('tela', 0.5); }, f: (u, e) => { const k = suave(0.18, 0.90, u), s = -0.47, h = 0.83; t.ar = 1 - k; this.dobl(p0.xc, p0.m, PI * (1 - k), 0.26); const g = casa(t.va(s, h).p), y = suave(0, 0.16, u) * (1 - suave(0.86, 0.96, u)); this.mira = g; this.inclina([-0.1, 0, -1], 0.58 * suave(0, 0.14, u) * (1 - suave(0.70, 1, u))); if (y > 0.02) U.tiene('D', { p: g, a: 'miga', m: [-0.2, -0.3, -1], w: 1 }); this.agarra('D', y > 0.9 && u > 0.17 && u < 0.88, s, h); if (u > 0.24 && !this.anda) { this.anda = true; U.anda([[-4.98, 0, SUELO]], { prisa: 0.40, ang: PI * 1.15 }); } } },
      this.a(-4.78, SUELO, PI, 0.7), { s: 1.9, ini: () => this.suena('aire', 0.5), f: (u, e) => { /* la sacude: el borde sube de golpe, el aire entra por debajo y la onda corre hasta el otro lado */
        const a = suave(0.02, 0.16, u), up = suave(0.16, 0.36, u) * (1 - suave(0.44, 0.70, u)), y = a * (1 - suave(0.74, 0.84, u)); t.dobla(-1.2, 0.2, 0, 0.05, 0.05 + 0.10 * suave(0.6, 1, u)); this.onda(suave(0.20, 0.86, u), suave(0.16, 0.34, u) * (1 - suave(0.62, 0.92, u))); this.inclina([0, 0, -1], 0.34 * (1 - up) * (1 - suave(0.80, 1, u)) + 0.02); for (const [n, l] of [['I', -1], ['D', 1]]) { const s = 0.05 + l * 0.17, r = casa(sobre(s, 0.86)), g = [r[0], mez(r[1] + 0.02, 1.02, up), mez(r[2] + 0.01, -1.60, up)]; if (y > 0.02) U.tiene(n, { p: g, a: 'miga', m: [-l * 0.1, -0.35, -1], w: 1 }); this.agarraEn(n, a > 0.95 && u < 0.76, g, 0.10); } this.mira = [-4.8, 0.7, -2.2]; if (u > 0.62 && !e.so) { e.so = 1; this.suena('tela', 0.55); } } },
      { s: 1.5, f: (u) => { /* y la alisa con la palma */ this.agarra('I'); this.agarra('D'); t.dobla(-1.2, 0.2, 0, 0.05, 0.10 + 0.25 * suave(0.2, 0.9, u)); const k = suave(0.10, 0.80, u), y = suave(0, 0.10, u) * (1 - suave(0.84, 1, u)), g = [mez(-5.02, -4.52, k), 0.556, -1.86 + 0.02 * S(u * 9)]; this.inclina([0, 0, -1], 0.62 * y); this.mira = g; if (y > 0.02) U.tiene('D', { p: g, a: 'llana', m: [0, -1, 0], d: [0.2, 0, -1], w: 1 }); }, ini: () => this.suena('tela', 0.35), fin: () => { this.est = 'hecha'; this.posa = true; this.w.chispas && this.w.chispas([-4.8, 0.7, -2.2], [1, 0.95, 0.75], 16, 0.8); } });
    this.va(Q);
  }
  /** El aire por debajo: una joroba que corre del borde de Lumi a la pared. */
  onda(k, f) { const t = this.t, c = mez(0.95, -0.75, k); for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) { const q = i * W + j, u = U0 + j * A, s = i / NX, h = f * 0.26 * Math.exp(-(((u - c) / 0.40) ** 2)) * S(PI * lim(0.10 + 0.86 * (1 - s))) * lim((0.80 - Math.abs(u)) / 0.12 + (u > 0 ? 0.6 : 0)); if (h > 0.004 && !t.fija[q]) { t.g[q * 3 + 1] = t.r[q * 3 + 1] + h; t.ky[q] = 0.20 * f; } } }

  /** Lumi se ha ido sin levantarse (empieza una clase, sale de casa): la cama se queda como esté. */
  fuera() { const U = this.U, o = this.oso; this.suelta(); this.q = []; this.e = null; this.act = this.en = false; this.P = null; this.w1 = 0; this.ex = null; this.enc = null; this.mira = null; this.bajo = false; if (this.zap) this.calza(true); if (o.de !== 'libre') { o.de = 'libre'; o.lib = null; this.ponOso([DIA.p[0], this.apoyo(DIA.p), DIA.p[2]], DIA.q); } if (U.sitio) { U.sitio = null; U.sen.o = 0; } if (Math.abs(U.p[0] - CEN[0]) < 1.2 && U.p[2] < SUELO) { U.p[2] = SUELO; U.angO = 0; } this.t.dorm = false; this.t.calma = 0; for (const f of this.fin.splice(0)) f(); }

  /* ── piezas del guion ── */
  dobl(xc, m, fi, fu) { this.t.dobla(xc, m, fi, fu); }
  /** Se inclina hacia un lado de la casa. */
  inclina(v, k) { const d = gira(ginv(Y(this.U.ang)), uni(v)); this.enc = { ...(this.enc || {}), torso: [d[2] * k, 0, -d[0] * k], giroC: [d[2] * k * 0.42, 0, -d[0] * k * 0.35], cadera: [-d[0] * k * 0.05, -0.02 * k, -d[2] * k * 0.10], cab: [0.18 * k, 0, 0] }; }
  /** Se estira por encima de la cama, con un pie en el aire: lo que hace falta para llegar al fondo. */
  estira(k) { this.enc = { ...(this.enc || {}), torso: [0.82 * k, 0, 0], giroC: [0.38 * k, 0, 0], cadera: [0, 0, 0.055 * k], cab: [-0.10 * k, 0, 0], zD: [-0.075, 0.078 + 0.17 * k, -0.20 * k], zI: [0.060, 0.078, 0.02 * k] }; }
  /** Se agacha a por algo del suelo. */
  agacha(k) { this.enc = { ...(this.enc || {}), torso: [0.80 * k, 0, 0], giroC: [0.10 * k, 0, 0], cadera: [0, -0.23 * k, -0.05 * k], cab: [0.05 * k, 0, 0] }; }
  /** Las dos manos a los lados de Bigotes. */
  dosManos(k) { const U = this.U, o = this.oso, l = gira(Y(U.ang), [1, 0, 0]); if (k > 0.05) for (const [n, s] of [['D', -1], ['I', 1]]) U.tiene(n, { p: sum(o.p, por(l, s * 0.086)), a: OSA2, m: [1, 0.05, 0.10] }); }
  /** Dónde va cuando lo lleva abrazado: cara con pecho. */
  enPecho() { const H = this.U.H, E = H.ex, q = H.h.torso.wq, Q = E ? gporg(E.q, q) : q; return { p: H.fuera(H.punto('torso', [-0.050, 0.695, 0.205])), q: gporg(Q, gporg(Y(PI - 0.25), X(0.10))) }; }
  /** Una mano coge la colcha por el punto (s, u). */
  agarra(n, si = false, s = 0, u = 0) { const g = this.mano[n]; if (!si) { delete this.mano[n]; return; } if (!g) this.mano[n] = { K: this.t.puno(s, u), O: null, f: 0 }; }
  /** Lo mismo, pero por donde le quede a mano. */
  agarraEn(n, si, p, r = 0.12) { if (!si) { delete this.mano[n]; return; } if (this.mano[n]) return; const q = deCasa(p), x = this.t.x, K = []; for (let k = 0; k < N; k++) { if (this.t.fija[k]) continue; const d = Math.hypot(x[k * 3] - q[0], (x[k * 3 + 1] - q[1]) * 0.6, x[k * 3 + 2] - q[2]); if (d < r) K.push([k, d]); } K.sort((a, b) => a[1] - b[1]); if (K.length) this.mano[n] = { K: K.slice(0, 5).map((z) => z[0]), O: null, f: 0 }; }
  suelta() { this.mano = {}; this.oso.lib = null; if (this.oso.de === 'brazo') { this.oso.k = 1; this.oso.d = null; } }
  cadera() { return [...this.U.H.h.pelvis.wp]; }
  captura() { const U = this.U; this.P = { p: this.cadera(), gi: U.ang, ti: 0, pie: [0.080, -0.197, 0.229], pu: 0, ro: [0, 1] }; this.w1 = 0; }

  /* ── cada fotograma, antes de mover a Lumi ── */
  guia(dt) {
    const U = this.U, V = this.V, o = this.oso; if (this.manda) { this.enc = null; const rap = this.w.quieto ? 4 : 1.1; if (this.e) { const e = this.e; e.t += dt * rap; const u = e.s ? lim(e.t / e.s) : 1; e.f && e.f(u, e, dt); if (this.e === e && e.t >= e.s && (!e.hasta || e.hasta(e) || e.t > (e.tope || 5))) { e.fin && e.fin(e); this.sig(); } } if (this.en && !this.act) this.duerme(dt); }
    this.k = this.P ? lim(this.P.ti / 1.42) : 0; U.enc = this.enc; const P = this.P, E = P && this.w1 > 0 ? 1 : 0; this.ex = null; if (E) {
      const H = U.H, k = this.w1, Qw = gporg(Y(P.gi), X(-P.ti)), c = H.h.pelvis.wp, q = gporg(Qw, ginv(H.q)); this.ex = { c: [...c], q: gmez([0, 0, 0, 1], q, k), s: 1, d: por(res(P.p, c), k) }; const y = Y(P.gi), f = (l) => ({ p: sum(P.p, gira(y, [l * P.pie[0], P.pie[1], P.pie[2]])), k: gira(y, uni([l * 0.10, P.ro[0], P.ro[1]])), q: gporg(y, gporg(X(-P.pu), Y(l * 0.10))) }); U.piernas = { w: k, D: f(-1), I: f(1) };
    }
    if (o.de !== 'libre' && o.c.cuerpo.mano) { o.de = 'libre'; o.lib = null; } if (o.de === 'brazo') { const b = this.enPecho(); if (!o.lib) { const k = o.k === undefined || !o.d ? 1 : o.k; this.ponOso(k < 1 ? sum(mezv(o.d, b.p, k), [0, 0.05 * S(PI * k), 0]) : b.p, k < 1 ? gmez(o.dq, b.q, k) : b.q); if (k >= 1) { o.d = null; U.tiene('D', this.abrazo()); } } }
    if (this.zap) this.zapas(dt);
  }
  abrazo() { const H = this.U.H; return { p: H.fuera(H.punto('torso', [-0.040, 0.690, 0.262])), a: OSA2, m: [0.55, 0.05, -0.85] }; }
  /** Dormido: una mano en la barriga, encima de la colcha, y la otra, con Bigotes. */
  duerme(dt) { const U = this.U, o = this.oso, r = S(U.t * 1.65); this.enc = { torso: [0.02, 0, 0], cab: [0.30, o.de === 'lado' ? 0.10 : 0, 0.05] }; this.bajo = true; const q = deCasa([-4.99, 0, LZ + 0.03]), y = this.t.techo(q[0], q[2], 0.075); this.yb = this.yb === undefined || Math.abs(this.yb - y) > 0.12 ? y : this.yb + (y - this.yb) * (1 - Math.exp(-dt * 5)); /* la mano descansa donde de verdad está la tela */ U.tiene('D', { p: [-5.00, this.yb - 0.008, LZ + 0.045], a: 'llana', m: [0.10, -1, 0], d: [0.55, 0, -0.85], w: 1 }); U.tiene('I', o.de === 'lado' ? { p: [-5.155, 0.694, -2.398], a: 'llana', m: [0, -1, -0.10], d: [0.40, -0.12, -0.92], w: 1 } : { p: [-5.02, this.yb - 0.010, LZ - 0.060], a: 'llana', m: [0.10, -1, 0], d: [0.55, 0, 0.85], w: 1 }); }
  zapas(dt) { const g = this.w.ut && this.w.ut.saca('zapatillas'); if (!g) return; if (!g.on) g.ver(true); this.zap.forEach((z, i) => { if (!z) return g.fuera(i); if (z.k < 1) { z.k = Math.min(1, z.k + dt * 2.6); const f = this.suelo(i), k = z.k; if (!z.a) { z.a = z.p; z.b = z.q; } z.p = sum(mezv(z.a, f.p, k), [0, 0.10 * S(PI * k) * (1 - k), 0]); z.q = gmez(z.b, f.q, suave(0, 0.8, k)); if (z.k >= 1) this.suena('toc', 0.16, z.p); } g.pon(i, z.p, z.q); }); }

  /* ── cada fotograma, con Lumi ya puesto ── */
  /** Las partes del cuerpo que la colcha tiene que tapar. */
  cuerpo() {
    const U = this.U, H = U.H, P = (n) => deCasa(H.fuera(H.h[n].wp)), L = [], pon = (a, b, ra, rb) => L.push([...a, ...b, ra, rb]); if (!this.bajo || !this.P) return L; for (const n of ['D', 'I']) { const a = P('pierna' + n), b = P('rodilla' + n), c = P('pie' + n), x = H.h['pie' + n].p, d = deCasa(H.fuera(H.punto('pie' + n, [x[0], 0.045, 0.085]))); pon(a, b, 0.095, 0.086); pon(b, c, 0.086, 0.078); /* los pies: una cúpula más ancha que el pie, que toque algún nudo de la tela, con su misma altura */ pon(sum(c, [0, -0.040, 0]), sum(d, [0, -0.036, 0]), 0.104, 0.102); }
    if (this.P.ti > 0.9) { const re = 1 + 0.055 * S(U.t * 1.65), a = P('pelvis'), b = deCasa(H.fuera(H.punto('torso', [0, 0.78, 0]))); for (const l of [-0.070, 0.070]) pon(sum(a, [0, 0, l]), sum(b, [0, 0, l * 1.1]), 0.124 * re, 0.128 * re); }
    return L;
  }
  paso(dt) {
    this.pesos(); const t = this.t; if (this.posa && !this.act && !(t.hoyos && t.hoyos.length)) { let d = 0; for (let k = 0; k < N * 3; k++) d = Math.max(d, Math.abs(t.x[k] - t.r[k])); if (d < 0.006 || t.calma > 1.2) { this.posa = false; this.posando = 0.5; } }
    if (this.posando > 0) { /* el último medio segundo: se queda exactamente como la dejó hecha */ this.posando -= dt; const k = 1 - Math.exp(-dt * 12); for (let q = 0; q < N * 3; q++) { t.x[q] += (t.r[q] - t.x[q]) * k; t.a[q] = t.x[q]; } if (this.posando <= 0) t.hecha(); else t.escribe(); this.l.sube(new Uint8Array(this.M.b, 0, this.M.nv * 32)); return; }
    if (!this.puesto && this.oso.c.cuerpo) { this.puesto = true; if (this.oso.de === 'libre' && cercania(this.oso.c.p, DIA.p) < 0.1) this.ponOso([DIA.p[0], this.apoyo(DIA.p), DIA.p[2]], DIA.q); }
    if (t.dorm) return; const oc = this.oso.c, ob = oc.cuerpo; if (this.oso.de === 'libre' && ob && ob.dor && !ob.mano && this.donde() === 'cama') { const y = this.apoyo(oc.p); if (Math.abs(y - oc.p[1]) > 0.0015) this.ponOso([oc.p[0], oc.p[1] + (y - oc.p[1]) * Math.min(1, dt * 14), oc.p[2]], oc.q); }
    const U = this.U, H = U.H, sen = this.P && this.P.ti < 0.9 && this.w1 > 0.5, pe = sen ? deCasa(H.fuera(H.h.pelvis.wp)) : null, manos = []; for (const n of ['D', 'I']) { const g = this.mano[n]; if (!g || !g.K.length) continue; const p = deCasa(U.palma(n).p); if (!g.O) { const x = t.x, c = [0, 0, 0]; for (const k of g.K) for (let e = 0; e < 3; e++) c[e] += x[k * 3 + e] / g.K.length; g.O = g.K.map((k) => [0, 1, 2].map((e) => (x[k * 3 + e] - c[e]) * 0.55)); } g.f = Math.min(1, g.f + dt * 7); manos.push([g.K, g.O, p, g.f]); }
    /* mientras solo respira, basta con la mitad de pasos */
    if (this.en && !this.act && (this.mt = (this.mt + 1) % 2) && !this.corre) return; const v = { cuerpo: this.cuerpo(), frente: pe ? { x: pe[0] + 0.125, a: pe[2] - 0.17, b: pe[2] + 0.17 } : null, manos }, d = this.en && !this.act ? dt * 2 : dt; let n = 1; if (this.corre) { n = Math.min(10, this.corre); this.corre -= n; } for (let i = 0; i < n; i++) t.paso(n > 1 ? 1 / 60 : d, v); t.escribe(); this.l.sube(new Uint8Array(this.M.b, 0, this.M.nv * 32)); if (!this.act && !this.en && !this.posa && !this.corre && t.calma > 0.8) { t.dorm = true; }
  }
  /** Al abrir la casa, o si algo la cambia sin pasar por Lumi. */
  estado(c) { if (this.act || this.en || c === this.est || this.posa) return; if (c === 'hecha') { if (this.est === 'deshecha' || this.est === 'usada') this.t.hecha(); this.est = 'hecha'; this.l.sube(new Uint8Array(this.M.b, 0, this.M.nv * 32)); } else { this.est = 'deshecha'; const t = this.t; t.ar = 1; t.dobla(...REGAZO, PI, 0.2); for (let k = 0; k < N; k++) if (t.vol[k]) { t.x.set(t.g.subarray(k * 3, k * 3 + 3), k * 3); t.x[k * 3 + 1] += 0.05 * az(); } t.a.set(t.x); this.corre = 80; } }
  /** A qué altura se pone de pie quien suba a la cama en ese sitio. */
  encima(x, z) { return this.t.techo(x - CEN[0], z - CEN[2], 0.09) + 0.016; }
  /** Quien se sienta en el borde o salta encima también mueve la colcha. */
  pesos() { const U = this.U, B = this.w.B, s = !!(U.sitio && U.sitio.k === 'cama' && U.sen.v > 0.8), b = B.p, m = b[1] > 0.5 && b[1] < 0.64 && Math.abs(b[0] - CEN[0]) < 1 && Math.abs(b[2] - CEN[2]) < 0.72; if (s !== !!this.senta) { this.senta = s; if (s) this.golpe([U.p[0], 0.56, -2.02], 1.25); } if (m !== !!this.miche) { this.miche = m; if (m) this.golpe(b, 1.1); } }
  /** Algo suelto (el oso, el ovillo, un cojín) ha chocado: si ha sido encima de la cama, la colcha lo nota. */
  cae(p, v) { if (Math.abs(p[0] - CEN[0]) < 1.1 && Math.abs(p[2] - CEN[2]) < 0.78 && p[1] > 0.45 && p[1] < 1) this.golpe(p, lim(v * 0.4, 0.35, 1.3)); }
  /** La tocan, o cae algo encima: se hunde ahí y vuelve. */
  golpe(p, v = 1) { const t = this.t, q = deCasa(p), L = t.hoyos || (t.hoyos = []); if (this.act || this.posando > 0) return; if (t.dorm) { t.dorm = false; if (this.est === 'hecha') { t.kg.fill(0.05); this.posa = true; } } t.calma = 0; if (L.length > 3) L.shift(); L.push({ s: q[0], u: q[2], t: 0, v }); }
}
