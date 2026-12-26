/* Spec 065 · El tiempo que hace. Lo decide la web, como siempre (sol, nubes, lluvia o tormenta), y aquí se nota: el cielo se cierra, llueve de verdad sobre el jardín
 * y el estanque, el agua resbala por la ventana, los rayos se ven venir y, si escampa de día, sale el arcoíris. */
import { lim, mez, suave, m34, col, dado } from './mates.js';
import * as F from './formas.js';
import { MAT, SALA, VEN, alto } from './casa.js';

const GRIS = { sol: 0, nubes: 0.40, lluvia: 0.80, tormenta: 1 }, H = 5.6, ND = 64, az = Math.random, PI = Math.PI, U1 = [0, 0, 0, 1];
const ARCO = ['#ff5a5a', '#ff5a5a', '#ff9a4d', '#ffd94a', '#8fe36b', '#4fd0c8', '#5a93ff', '#a06be8', '#a06be8'].map(col);

export class Tiempo {
  constructor(V) { this.V = V; this.w = V.w; this.g = 0; this.ll = 0; this.tA = -1; this.ray = 0; this.w.oye((k) => { if (k === 'rayo') this.cae(); }); }
  get clima() { const W = this.V.W; return W && GRIS[W.clima] !== undefined ? W.clima : 'sol'; }
  /** Todo esto se construye la primera vez que se nubla: si hace sol, no cuesta nada. */
  monta() {
    const w = this.w, O = w.O, m = w.m, r = dado(41), M = new F.Malla(18000), ob = this.ob = O.nobj; O.nobj += 7; this.hecho = true;
    for (let i = 0; i < 1400; i++) { const k = i % 2, x = (r() - 0.5) * (i % 5 < 3 ? 9 : 26), z = -3.78 - r() * (i % 5 < 3 ? 7 : 10.5), y = r() * H, l = (k ? 0.50 : 0.85) * (0.7 + r() * 0.6), g = (k ? 0.0075 : 0.0115) * (1 - z * 0.03), de = l * 0.07, L = i % 6 === 0; /* cada gota es un huso: brilla en el centro y se apaga hacia los cuatro bordes */ for (const d of [0, H]) { const q = { p: [], n: [], uv: [], i: [0, 2, 4, 2, 3, 4, 3, 1, 4, 1, 0, 4] }; for (const [u, s] of [[0, 0], [0.4, -1], [0.4, 1], [1, 0], [0.4, 0]]) { q.p.push(x + de * u + (L ? 0 : s * g), y + d + l * u, z + (L ? s * g : 0)); q.n.push(L ? 1 : 0, 0, L ? 0 : 1); q.uv.push(0, 0); } M.pon(q, { mat: MAT.lluvia, col: '#d3e2f6', obj: ob + k, gi: false, ao: (_, __, j) => (j === 4 ? 1 : 0) }); } }
    this.capL = m.capa(M.datos(), { movil: true, cristal: true, sombra: false, dos: true });
    /* el arcoíris: un aro bajo, muy lejos */
    const A = new F.Malla(700), nb = ARCO.length - 1, na = 64, g = { p: [], n: [], uv: [], i: [] }; for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) { const a = PI * i / na, rr = 22.4 - 3.4 * j / nb; g.p.push(Math.cos(a) * rr, Math.sin(a) * rr, 0); g.n.push(0, 0, 1); g.uv.push(0, 0); if (j < nb && i < na) { const q = j * (na + 1) + i; g.i.push(q, q + 1, q + na + 2, q, q + na + 2, q + na + 1); } } A.pon(g, { mat: MAT.arco, col: (_, k) => ARCO[Math.floor(k / (na + 1))], obj: ob + 2, gi: false, ao: (_, __, k) => { const j = Math.floor(k / (na + 1)); return j === 0 || j === nb ? 0 : 0.55 + 0.45 * Math.sin(PI * j / nb); } }); this.capA = m.capa(A.datos(), { movil: true, cristal: true, sombra: false, dos: true });
    /* tres rayos distintos */
    const R = new F.Malla(2600); for (let k = 0; k < 3; k++) { const P = []; let x = 0; for (let i = 0; i <= 16; i++) { P.push([x, 24 * (1 - i / 16), 0]); x += (r() - 0.5) * 2.8; } R.pon(F.tubo(P, (u) => 0.13 * (1 - 0.6 * u), { n: 4 }), { mat: MAT.luz, col: '#e6efff', obj: ob + 3 + k, gi: false }); for (const de of [4, 7, 10]) { const Q = [P[de]]; let q = [...P[de]]; const s = r() < 0.5 ? -1 : 1; for (let i = 0; i < 5; i++) { q = [q[0] + s * (0.5 + r()), q[1] - 0.6 - r() * 0.9, 0]; Q.push(q); } R.pon(F.tubo(Q, (u) => 0.06 * (1 - 0.8 * u), { n: 4 }), { mat: MAT.luz, col: '#e6efff', obj: ob + 3 + k, gi: false }); } } this.capR = m.capa(R.datos(), { movil: true, sombra: false }); this.capR.ver = false;
    /* gotas que resbalan por el cristal */
    const e = this.e = F.esfera(1, { n: 6, m: 4 }), D = this.D = new F.Malla(ND * e.p.length / 3 + 8), z = m34([0, -9, 0], U1, 0.0001); for (let i = 0; i < ND; i++) D.pon(e, { m: z, mat: MAT.gota, col: '#eaf4ff', obj: ob + 6, gi: false, ao: (p) => 0.55 - 0.45 * p[1] }); this.capD = m.capa(D.datos(), { movil: true, din: true, cristal: true, sombra: false }); const [a, b, c, d] = VEN; this.d = Array.from({ length: ND }, () => ({ x: mez(a + 0.08, b - 0.08, r()), y: mez(c + 0.05, d - 0.05, r()), r: 0.0075 + r() ** 2 * 0.013, v: 0, t: r() * 3, k: 0 }));
    for (let i = 0; i < 7; i++) { m.objs.set(m34([0, 0, 0]), (ob + i) * 12); m.pars.set([0, 0, 0, 0], (ob + i) * 4); }
  }
  /** Un rayo a lo lejos: se ve medio parpadeo. */
  cae() { if (!this.hecho || this.w.quieto) return; const w = this.w, f = w.cam.fuera; this.rk = Math.floor(az() * 3); this.ray = 0.24; w.m.objs.set(m34([(az() - 0.5) * (f ? 50 : 17), f ? 0 : -7, f ? 40 : -44], U1, f ? 1.15 : 0.95), (this.ob + 3 + this.rk) * 12); }
  paso(dt, t) {
    const w = this.w, J = w.juegos && w.juegos.act, raso = !!(J && J.raso), c = raso ? 'sol' : this.clima, G = GRIS[c], hay = c === 'lluvia' || c === 'tormenta', q = c === 'tormenta' ? 1 : hay ? 0.75 : 0; if (!this.hecho) { if (G <= 0) return; this.monta(); }
    const e = 1 - Math.exp(-dt / (w.quieto || raso ? 0.3 : 1.9)), va = (a, b) => (Math.abs(a - b) < 0.004 ? b : mez(a, b, e)); this.g = va(this.g, G); this.ll = va(this.ll, q); w.gris = this.g; w.sopla = this.ll * 0.45; const m = w.m, P = m.pars, ob = this.ob, ll = this.ll, dia = 1 - 0.74 * w.noche;
    /* ha escampado de día: arcoíris */
    if (this.hubo && !hay && !raso && w.noche < 0.35) { this.tA = 0; if (w.ui && !w.vida.sucesos.lib.act) setTimeout(() => w.ui.aviso('Ha escampado… y ha salido el arcoíris. Míralo por la ventana.', 5), 5200); } this.hubo = hay; if (this.tA >= 0) { this.tA += dt; if (hay || this.tA > 95) this.tA = -1; } const ar = this.tA < 0 ? 0 : suave(1, 9, this.tA) * suave(95, 82, this.tA) * lim(1 - w.noche * 2.5); this.capA.ver = ar > 0.01; if (this.capA.ver) { m.objs.set(w.cam.fuera ? m34([0, -5, 34]) : m34([0.4, -13.6, -42]), (ob + 2) * 12); P.set([ar * (0.45 + 0.25 * dia), 0, 0, 1], (ob + 2) * 4); }
    /* la lluvia: dos cortinas que caen a distinto paso y dan la vuelta */
    this.capL.ver = ll > 0.01; if (this.capL.ver) for (let k = 0; k < 2; k++) { m.objs.set(m34([0, -((t * (k ? 7.1 : 9.3)) % H) - 0.5, 0]), (ob + k) * 12); P.set([ll * dia * 1.5, 1, 0, 1], (ob + k) * 4); }
    this.ray -= dt; const r = this.ray > 0 && (this.ray > 0.15 || this.ray < 0.09); this.capR.ver = r; for (let i = 0; i < 3; i++) P.set([22, 0, 0, r && i === this.rk ? 1 : 0], (ob + 3 + i) * 4);
    if (ll > 0.1 && !w.quieto) { if (w.est && az() < dt * 15 * ll) w.est.gota(w.O.agua.p[0] + (az() - 0.5) * 2.3, w.O.agua.p[2] + (az() - 0.5) * 2.3, 0.30); if (az() < dt * (w.cam.fuera ? 46 : 14) * ll) { const x = (az() - 0.5) * (w.cam.fuera ? 13 : 6), z = -4 - az() * (w.cam.fuera ? 8 : 4); w.motas.suelta({ p: [x, alto(x, z) + 0.02, z], v: [(az() - 0.5) * 0.4, 0.45, (az() - 0.5) * 0.4], c: [0.62, 0.74, 0.95], s: 0.012, vida: 0.24, g: -4, f: 0.55 * dia, roza: 0, crece: 0 }); } }
    P.set([dia, 0, 0, 1], (ob + 6) * 4); this.ventana(dt, ll);
  }
  /** Cada gota se agarra, engorda, se suelta y baja a tirones. */
  ventana(dt, ll) {
    if (ll < 0.02 && !this.quedan) { this.capD.ver = false; return; } this.capD.ver = true; const [a, b, c, d] = VEN, z = -SALA.z - 0.142, f = this.D.f, E = this.e.p, n = E.length / 3; let k = 0; this.quedan = false;
    for (const o of this.d) { if (ll > 0.05) { o.t -= dt * (0.6 + ll); o.k = Math.min(1, o.k + dt * 0.8); } else o.k = Math.max(0, o.k - dt * 0.10); if (o.t < 0) { o.v = 0.10 + az() * 0.42; o.t = 0.25 + az() * 2.4; } o.v *= Math.exp(-dt * 2.6); o.y -= o.v * dt * (o.k > 0.3 ? 1 : 0); if (o.y < c + 0.03) { o.y = d - 0.05 - az() * 0.3; o.x = mez(a + 0.08, b - 0.08, az()); o.k = 0; o.v = 0; } if (o.k > 0) this.quedan = true; const r = o.r * o.k, s = 1 + Math.min(2.6, o.v * 7); for (let j = 0; j < n; j++, k++) { f[k * 8] = o.x + E[j * 3] * r; f[k * 8 + 1] = o.k > 0 ? o.y + E[j * 3 + 1] * r * s + (E[j * 3 + 1] > 0 ? r * (s - 1) * 0.9 : 0) : -9; f[k * 8 + 2] = z + E[j * 3 + 2] * r * 0.55; } }
    this.capD.sube(new Uint8Array(this.D.b, 0, this.D.nv * 32));
  }
}
