/* Spec 065 · El motor: prepara la tarjeta gráfica y pinta cada fotograma en este orden: sombras → lo visible → luz rebotada → rincones → rayos de sol → luz →
 * cristales y motas → suavizado en el tiempo → resplandor → desenfoque → cuadro final. Mide lo que tarda la tarjeta y sube o baja la resolución para no ir a tirones. */
import { TAU, lim, mez, uni, res, sum, por, mas, cruz, pun, mira4, persp, orto, por4, inv4 } from './mates.js';
import * as L from './luces.js';
import { pinta as pintaCapas, CAPAS } from './texturas.js';

const UNI = { A: 0, B: 1, Ss: 2, Sz: 3, Sl: 4, Kr: 5, Kg: 6, Kb: 7, Ev: 8, G0: 9, C: 9, G1: 10, Bl: 10, G3: 10, G2: 11, Z: 12, Ao: 13, Df: 13, Vo: 14, Hi: 15 }, BLO = { Cam: 0, Objs: 1, Antes: 2, Pars: 3, Mats: 4, Luz: 5 };
/** mp: millones de puntos con los que empieza por dentro; min/max: hasta dónde baja y sube sola; fin: los del cuadro final. */
export const CAL = {
  /* mínima no se elige: entra sola si hasta la ligera se arrastra (una gráfica muy vieja o el ahorro de batería de Windows, que la deja a la cuarta parte) */
  minima: { mp: 0.26, min: 0.17, max: 0.42, fin: 0.52, sol: 1024, lam: 512, ao: 4, nb: 4, ns: 4, nr: 0, vol: 5, pelo: 7, sondas: 1, hojas: 0, turnos: 1, gordo: 2.6 },
  ligera: { mp: 0.42, min: 0.26, max: 0.62, fin: 1.0, sol: 1024, lam: 512, ao: 6, nb: 5, ns: 7, nr: 0, vol: 8, pelo: 10, sondas: 1, hojas: 0, turnos: 1, gordo: 1.7 },
  media: { mp: 0.72, min: 0.36, max: 1.05, fin: 1.3, sol: 2048, lam: 1024, ao: 9, nb: 7, ns: 10, nr: 15, vol: 14, pelo: 16, sondas: 1, hojas: 6, gordo: 1.3 },
  alta: { mp: 1.0, min: 0.5, max: 1.9, fin: 2.3, sol: 2048, lam: 1024, ao: 13, nb: 11, ns: 17, nr: 25, vol: 22, pelo: 24, sondas: 3, hojas: 3, gordo: 0.8 },
};
const TRAMOS = ['sombras', 'visible', 'rebote', 'rincones', 'rayos', 'luz', 'cristal', 'suaviza', 'resplandor', 'final'];
const CARAS = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]];
export const respira = () => new Promise((f) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); f(); }; c.port2.postMessage(0); });
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const VER = [[0, 3, 5126, false, 0, 0], [1, 4, 5120, true, 12, 0], [2, 2, 5122, false, 16, 0], [3, 4, 5121, false, 20, 1], [4, 4, 5121, true, 24, 0], [5, 2, 5123, false, 28, 1]];

/** Corta el mundo por un plano (nx, ny, nz, w: se queda lo que cumple n·p + w > 0): el plano cercano de la cámara se inclina hasta coincidir con él. Así se mira a través de una pared sin tocar nada más. */
const taja = (M, V, n) => { const a = V[0] * n[0] + V[4] * n[1] + V[8] * n[2], b = V[1] * n[0] + V[5] * n[1] + V[9] * n[2], c = V[2] * n[0] + V[6] * n[1] + V[10] * n[2], w = n[3] - (a * V[12] + b * V[13] + c * V[14]), k = 2 / (a * (Math.sign(a) + M[8]) / M[0] + b * (Math.sign(b) + M[9]) / M[5] - c + w * (1 + M[10]) / M[14]); M[2] = a * k; M[6] = b * k; M[10] = c * k + 1; M[14] = w * k; };

/** Los cuatro lados de una vista, como planos que miran hacia dentro: [x, y, z, d]. */
const lados = (m) => [[0, 1], [0, -1], [1, 1], [1, -1]].map(([e, s]) => { const p = [0, 1, 2, 3].map((c) => m[c * 4 + 3] + s * m[c * 4 + e]), l = Math.hypot(p[0], p[1], p[2]) || 1; return p.map((v) => v / l); });
/** Tamaño de la celdilla de la malla de lejos, en metros. */
const CELDA = 0.014;
/**
 * De lejos, un mueble lleva más triángulos que puntos tiene la pantalla. Los puntos que caen en la misma celdilla (del mismo objeto, material y cara) se juntan en uno;
 * los triángulos que se quedan sin área sobran. No hace falta guardar puntos nuevos: solo otra lista de índices. Devuelve, para cada punto, el que lo representa.
 */
function junta(d) {
  const v = d.v, nv = v.length >> 5, f = new Float32Array(v.buffer, v.byteOffset, v.length >> 2), id = new Uint16Array(v.buffer, v.byteOffset, v.length >> 1), s = new Int8Array(v.buffer, v.byteOffset, v.length), rep = new Uint32Array(nv), K1 = new Int32Array(nv), K2 = new Int32Array(nv); let T = 1024; while (T < nv * 2) T *= 2; const tabla = new Int32Array(T).fill(-1);
  for (let i = 0; i < nv; i++) {
    const a = i * 8, b = i * 32, x = s[b + 12], y = s[b + 13], z = s[b + 14], X = Math.abs(x), Y = Math.abs(y), Z = Math.abs(z), cara = X > Y && X > Z ? (x > 0 ? 0 : 1) : Y > Z ? (y > 0 ? 2 : 3) : (z > 0 ? 4 : 5);
    const p = K1[i] = Math.floor(f[a] / CELDA) & 8191 | (Math.floor(f[a + 1] / CELDA) & 8191) << 13 | cara << 26, q = K2[i] = Math.floor(f[a + 2] / CELDA) & 8191 | v[b + 20] << 13 | id[i * 16 + 14] << 20; let h = Math.imul(p, 0x9E3779B1) ^ Math.imul(q, 0x85EBCA6B); h = (h ^ h >>> 15) & (T - 1);
    for (;;) { const j = tabla[h]; if (j < 0) { tabla[h] = i; rep[i] = i; break; } if (K1[j] === p && K2[j] === q && Math.abs(f[j * 8] - f[a]) < 1) { rep[i] = j; break; } h = h + 1 & T - 1; }
  }
  return rep;
}
/**
 * Reparte los triángulos de una capa en trozos, para no dibujar lo que queda fuera de la vista: lo que se mueve, por objetos; lo quieto, por zonas del suelo.
 * Devuelve los índices ordenados por trozos y, de cada trozo, dónde empieza, su caja (centro y mitades) y de qué objetos es.
 */
function trocea(d, l) {
  const v = d.v, f = new Float32Array(v.buffer, v.byteOffset, v.length >> 2), id = new Uint16Array(v.buffer, v.byteOffset, v.length >> 1), G = new Map(), Z = 2.6, N = new Map(), zona = (a, b, c) => Math.floor((f[a * 8] + f[b * 8] + f[c * 8]) / 3 / Z) * 1000 + Math.floor((f[a * 8 + 2] + f[b * 8 + 2] + f[c * 8 + 2]) / 3 / Z);
  if (l.movil) for (let t = 0; t < d.i.length; t += 3) { const o = id[d.i[t] * 16 + 14]; N.set(o, (N.get(o) || 0) + 1); }   // un objeto enorme (el tejado) también se parte por zonas
  const clave = (a, b, c) => {
    if (!l.movil) return zona(a, b, c);
    const x = id[a * 16 + 14]; if (id[b * 16 + 14] === x && id[c * 16 + 14] === x && !v[a * 32 + 21] && !v[b * 32 + 21] && !v[c * 32 + 21]) return N.get(x) > 6000 ? x + '|' + zona(a, b, c) : x; const s = new Set(); for (const q of [a, b, c]) { s.add(id[q * 16 + 14]); if (v[q * 32 + 21]) s.add(id[q * 16 + 15]); } return [...s].sort((p, q) => p - q).join();
  };
  const pone = (I, k) => { const K = new Array(I.length / 3); for (let t = 0; t < K.length; t++) { const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2], q = clave(a, b, c); let g = G.get(q); if (!g) G.set(q, g = { o: !l.movil ? null : typeof q === 'string' ? q.split('|')[0].split(',').map(Number) : [q], a: [1e9, 1e9, 1e9], b: [-1e9, -1e9, -1e9], vai: 0, ni: 0, nso: 0 }); g[k] += 3; K[t] = g; if (k === 'ni') for (const w of [a, b, c]) { for (let e = 0; e < 3; e++) { const p = f[w * 8 + e]; if (p < g.a[e]) g.a[e] = p; if (p > g.b[e]) g.b[e] = p; } if (v[w * 32 + 23]) g.vai = 1; } } return K; };
  const reparte = (I, K, k, de) => { const S = new Uint32Array(I.length), c = new Map(); let n = 0; for (const g of G.values()) { g[de] = n; c.set(g, n); n += g[k]; } for (let t = 0; t < K.length; t++) { const p = c.get(K[t]); S[p] = I[t * 3]; S[p + 1] = I[t * 3 + 1]; S[p + 2] = I[t * 3 + 2]; c.set(K[t], p + 3); } return S; };
  const Ki = pone(d.i, 'ni'), Ks = d.so ? pone(d.so, 'nso') : []; if (!G.size) return null; const i = reparte(d.i, Ki, 'ni', 'i'), so = d.so ? reparte(d.so, Ks, 'nso', 'so') : null;
  const rep = l.dos ? null : junta(d), gorda = (S, k, de) => { const L = new Uint32Array(S.length); let n = 0; for (const g of G.values()) { const n0 = n; for (let t = g[de], fin = t + g[k]; t < fin; t += 3) { const a = rep[S[t]], b = rep[S[t + 1]], c = rep[S[t + 2]]; if (a !== b && b !== c && a !== c) { L[n] = a; L[n + 1] = b; L[n + 2] = c; n += 3; } } if (n === n0 || n - n0 > g[k] * 0.8) n = n0; g['l' + k] = n - n0; g['l' + de] = n0; } return L.subarray(0, n); }, li = rep && gorda(i, 'ni', 'i'), lso = rep && so && gorda(so, 'nso', 'so');
  /* lo que mueve el viento o la mano, y el pelo, sobresalen un poco de su caja */
  return { i, so, li, lso, tr: [...G.values()].map((g) => ({ o: g.o, c: [0, 1, 2].map((e) => (g.a[e] + g.b[e]) / 2), h: [0, 1, 2].map((e) => (g.b[e] - g.a[e]) / 2), m: g.vai || l.pelo ? 0.3 : 0.03, ni: g.ni, nso: g.nso, i: g.i, so: g.so, lni: g.lni || 0, lnso: g.lnso || 0, li: g.li, lso: g.lso })).map((t) => { t.r = Math.hypot(...t.h); return t; }) };
}

export class Motor {
  constructor(c, { cal = 'media', auto = true, pint = 0.55, fps = 60 } = {}) {
    const gl = this.gl = c.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('sin-webgl2'); if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('sin-flotantes');
    gl.getExtension('EXT_float_blend'); gl.getExtension('OES_texture_float_linear'); this.xp = gl.getExtension('KHR_parallel_shader_compile'); this.xt = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.xm = gl.getExtension('WEBGL_multi_draw'); this.recorta = true; this.rA = new Int32Array(1024); this.rN = new Int32Array(1024); this.c = c; this.cal = cal; this.auto = auto; this.pint = pint; this.fps = fps; this.k = CAL[cal]; this.esc = 0; this.n = 0; this.t = 0;
    this.objs = new Float32Array(L.NOBJ * 12); this.antes = new Float32Array(L.NOBJ * 12); this.pars = new Float32Array(L.NOBJ * 4); this.mats = new Float32Array(L.NMAT * 12); for (let i = 0; i < L.NOBJ; i++) { this.objs[i * 12] = this.objs[i * 12 + 5] = this.objs[i * 12 + 10] = 1; this.pars[i * 4] = 1; this.pars[i * 4 + 3] = 1; }
    this.capas = []; this.motas = null; this.cam = { o: [0, 1.6, 8], d: [0, 1.2, 0], fov: 0.72, cerca: 0.06, lejos: 160 }; this.camA = null; this.corte = 2; this.sucia = true; this.toque = [0, 0, 0, 0]; this.toqueD = [0, 0, 0]; this.viento = 1; this.sel = 0; this.selF = 0; this.velo = 0; this.foco = null; this.exterior = false; this.tono = { exp: 1, bri: 0.055, sat: 1.12, cal: 0.8, som: [0.90, 0.95, 1.10], vin: 0.42 };
    this.luz = { sol: uni([-0.35, 0.55, -0.75]), solI: 5, solC: [1, 0.86, 0.66], blando: 1, cen: [0.25, 0.45, 0.9], hor: [0.85, 0.85, 0.9], sue: [0.35, 0.42, 0.25], estrellas: 0, nubes: 0.5, bruma: 1, foco: { p: [0, 2, 0], d: [0, -1, 0], c: [1, 0.75, 0.45], i: 0, ang: 2.0 }, puntos: [], polvo: 0.02 };
    this.caja = { a: [-5.25, 0.5, -2.6], b: [5.25, 2.7, 2.6] }; this.cubo = [0, 1.35, 0.4]; this.sonda = 0; this.empuje = 0; this.cara = 0; this.ms = {}; this.cola = []; this.q = null; this.mide = false; this.fpsm = 60; this.hist = []; this.pide = null; this.espera = null; this.perdido = false; this.F = gl.createFramebuffer();
    c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.perdido = true; this.alPerder && this.alPerder(); });
    this.ub = {}; for (const [k, n] of Object.entries({ Cam: 416, Objs: L.NOBJ * 48, Antes: L.NOBJ * 48, Pars: L.NOBJ * 16, Mats: L.NMAT * 48, Luz: 592 })) { const b = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, b); gl.bufferData(gl.UNIFORM_BUFFER, n, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, BLO[k], b); this.ub[k] = b; } this.vacio = gl.createVertexArray(); this.uC = new Float32Array(104); this.uL = new Float32Array(148);
  }

  /** Compila un programa sin parar la página. */
  async prog(v, f, nom = '') {
    const gl = this.gl, p = gl.createProgram(), S = [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].map(([t, x]) => { const s = gl.createShader(t); gl.shaderSource(s, x); gl.compileShader(s); gl.attachShader(p, s); return s; }); gl.linkProgram(p);
    await respira(); if (this.xp) for (let k = 0; k < 20000 && !gl.getProgramParameter(p, this.xp.COMPLETION_STATUS_KHR); k++) await (k < 50 ? respira() : new Promise((r) => setTimeout(r, 8)));
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { const e = S.map((s) => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p); throw new Error(`programa ${nom}: ${e.slice(0, 900)}`); } S.forEach((s) => gl.deleteShader(s));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); gl.useProgram(p); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), l = gl.getUniformLocation(p, a.name), k = a.name.replace('[0]', ''); if (l) { u[k] = l; if (k in UNI && [gl.SAMPLER_2D, gl.SAMPLER_3D, gl.SAMPLER_CUBE, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_2D_ARRAY].includes(a.type)) gl.uniform1i(l, UNI[k]); } }
    for (const [k, b] of Object.entries(BLO)) { const i = gl.getUniformBlockIndex(p, k); if (i !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, i, b); } return { p, u };
  }

  async prepara(avance = () => {}) {
    const P = L.PANT, L1 = { g: [L.GV({ est: 1 }), L.GF({ est: 1 })], gm: [L.GV(), L.GF()], gt: [L.GV({ tri: 1 }), L.GF({ tri: 1 })], gp: [L.GV({ tri: 1, pelo: 1 }), L.GF({ tri: 1, pelo: 1 })], s: [L.SV, L.SF], r: [L.RV, L.RF], h: [P, L.HF], h3: [P, L.H3], e: [P, L.EF], a: [P, L.AF], ab: [P, L.AB], v: [P, L.VF], vb: [P, L.VB], l: [P, L.LF], t: [L.TV, L.TF], c: [L.CV, L.CF], x: [P, L.XF], bd: [P, L.BD], bu: [P, L.BU], d: [P, L.DF], f: [P, L.FF], k: [P, L.KF] }, N = Object.keys(L1), t0 = performance.now();
    let h = 0; const px = pintaCapas(this.gl, (v, f) => this.prog(v, f, 'textura'), (x) => avance(0.1 + 0.4 * x)), ps = Promise.all(N.map((k) => this.prog(...L1[k], k).then((q) => { h++; avance(0.5 + 0.4 * h / N.length); return q; }))); const [T, Q] = await Promise.all([px, ps]); await this.alcanza(); this.A = T.A; this.B = T.B; this.dibujo = T.sube; this.p = Object.fromEntries(N.map((k, i) => [k, Q[i]])); this.tCompila = performance.now() - t0; this.fijas(); this.pon(); avance(1); return this;
  }

  /* ── cosas que no dependen del tamaño ── */
  pega(u, t, tipo = this.gl.TEXTURE_2D) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(tipo, t); }
  tex(f, w, h, fil = 9729, tipo = 3553, prof = 0, niv = 1) { const gl = this.gl, t = gl.createTexture(); this.pega(20, t, tipo); if (prof) gl.texStorage3D(tipo, niv, f, w, h, prof); else gl.texStorage2D(tipo, niv, f, w, h); gl.texParameteri(tipo, gl.TEXTURE_MIN_FILTER, niv > 1 ? gl.LINEAR_MIPMAP_LINEAR : fil); gl.texParameteri(tipo, gl.TEXTURE_MAG_FILTER, fil); for (const e of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(tipo, e, gl.CLAMP_TO_EDGE); return t; }
  marco(cs, z = null) { const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); cs.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); if (z) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, z, 0); gl.drawBuffers(cs.length ? cs.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE]); const e = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (e !== gl.FRAMEBUFFER_COMPLETE) throw new Error(`marco incompleto ${e}`); return f; }
  sombra(n) { const gl = this.gl, uno = () => { const t = this.tex(gl.DEPTH_COMPONENT24, n, n, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); return t; }, t = uno(), t0 = uno(); return { t, n, f: this.marco([], t), t0, f0: this.marco([], t0), m: null }; }
  fijas() {
    const gl = this.gl; this.ss = this.sombra(this.k.sol); this.sl = this.sombra(this.k.lam); this.crudo = gl.createSampler(); gl.samplerParameteri(this.crudo, gl.TEXTURE_COMPARE_MODE, gl.NONE); for (const e of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.samplerParameteri(this.crudo, e, gl.NEAREST); for (const e of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.samplerParameteri(this.crudo, e, gl.CLAMP_TO_EDGE); gl.bindSampler(3, this.crudo);
    this.K = [0, 1, 2].map(() => this.tex(gl.RGBA16F, L.SX, L.SY, gl.LINEAR, gl.TEXTURE_3D, L.SZ)); this.lado = 10; const at = this.tex(gl.RGBA16F, this.lado * 6, this.lado, gl.NEAREST), az = this.tex(gl.DEPTH_COMPONENT16, this.lado * 6, this.lado, gl.NEAREST); this.at = { t: at, f: this.marco([at], az) }; const sh = [0, 1, 2].map(() => this.tex(gl.RGBA16F, L.SX * L.SZ, L.SY, gl.NEAREST)); this.sh = { t: sh, f: this.marco(sh) }; this.f3 = Array.from({ length: L.SZ }, (_, z) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); this.K.forEach((t, i) => gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, t, 0, z)); gl.drawBuffers([0, 1, 2].map((i) => gl.COLOR_ATTACHMENT0 + i)); return f; });
    this.evT = 128; this.evn = 6; this.ev = this.tex(gl.RGBA16F, this.evT, this.evT, gl.LINEAR, gl.TEXTURE_CUBE_MAP, 0, 8); this.evz = this.tex(gl.DEPTH_COMPONENT16, this.evT, this.evT, gl.NEAREST); this.evf = gl.createFramebuffer(); const k = this.tex(gl.RGBA32F, 1, 1, gl.NEAREST); this.kf = this.marco([k]); this.pbo = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, 16, gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const E = CARAS.map(([d, a]) => mira4([0, 0, 0], d, a)); this.ejes = { x: new Float32Array(E.flatMap((m) => [m[0], m[4], m[8]])), y: new Float32Array(E.flatMap((m) => [m[1], m[5], m[9]])), z: new Float32Array(E.flatMap((m) => [-m[2], -m[6], -m[10]])) };
    this.pega(0, this.A, gl.TEXTURE_2D_ARRAY); this.pega(1, this.B, gl.TEXTURE_2D_ARRAY); this.pega(5, this.K[0], gl.TEXTURE_3D); this.pega(6, this.K[1], gl.TEXTURE_3D); this.pega(7, this.K[2], gl.TEXTURE_3D); this.pega(8, this.ev, gl.TEXTURE_CUBE_MAP);
  }
  /** Cambia de calidad en marcha. */
  calidad(cal, auto = this.auto) { this.auto = auto; if (cal === this.cal) return; this.cal = cal; this.k = CAL[cal]; const gl = this.gl; for (const [a, n] of [['ss', this.k.sol], ['sl', this.k.lam]]) if (this[a].n !== n) { for (const t of [this[a].t, this[a].t0]) gl.deleteTexture(t); for (const f of [this[a].f, this[a].f0]) gl.deleteFramebuffer(f); this[a] = this.sombra(n); } this.esc = 0; this.pon(); }

  /* ── cosas que dependen del tamaño ── */
  pon() {
    const c = this.c, r = c.getBoundingClientRect(), W = Math.max(320, r.width || innerWidth), H = Math.max(240, r.height || innerHeight), d = Math.min(devicePixelRatio || 1, Math.sqrt(this.k.fin * 1e6 / (W * H))), w = Math.round(W * d), h = Math.round(H * d); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } if (!this.esc) this.esc = Math.min(1, Math.sqrt(this.k.mp * 1e6 / (w * h)));
    const e = this.esc, a = Math.max(64, Math.round(w * e / 8) * 8), b = Math.max(64, Math.round(h * e / 8) * 8); if (this.T && this.T.w === a && this.T.h === b) return; const gl = this.gl, V = this.T, m2 = (v) => Math.max(1, v >> 1), N = gl.NEAREST; if (V) { for (const f of V.fs) gl.deleteFramebuffer(f); for (const t of V.ts) if (t !== V.H[this.n & 1]) gl.deleteTexture(t); if (this.hv) gl.deleteTexture(this.hv); this.hv = V.H[this.n & 1]; }
    const T = this.T = { w: a, h: b, ts: [], fs: [] }, x = (...q) => { const t = this.tex(...q); T.ts.push(t); return t; }, f = (...q) => { const k = this.marco(...q); T.fs.push(k); return k; }, R = gl.R11F_G11F_B10F, a2 = a >> 1, b2 = b >> 1, a4 = a >> 2, b4 = b >> 2;
    T.G = [x(gl.RGBA8, a, b, N), x(gl.RGB10_A2, a, b, N), x(gl.RGBA8, a, b, N), x(gl.RG16F, a, b, N)]; T.Z = x(gl.DEPTH_COMPONENT24, a, b, N); T.fg = f(T.G, T.Z); T.C = x(R, a, b); T.fc = f([T.C]); T.fcz = f([T.C], T.Z); T.H = [x(gl.RGBA16F, a, b), x(gl.RGBA16F, a, b)]; T.fh = T.H.map((t) => f([t])); T.ao = [x(gl.RG16F, a2, b2), x(gl.RG16F, a2, b2)]; T.fa = T.ao.map((t) => f([t])); T.vo = [x(R, a4, b4), x(R, a4, b4)]; T.fv = T.vo.map((t) => f([t])); T.D = x(gl.RGBA16F, a2, b2); T.fd = f([T.D]);
    T.b = []; for (let i = 0, p = a2, q = b2; i < 6 && Math.min(p, q) > 3; i++, p = m2(p), q = m2(q)) { const t = x(R, p, q); T.b.push({ t, f: f([t]), w: p, h: q }); }
  }

  /* ── capas de geometría ── */
  /** datos: { v, i, gi } de una Malla. o: { sombra, gi, movil (tiene matrices que cambian), dos (hojas: se ven por los dos lados con la misma luz), tri, pelo: {largo, cae, aire, den, peina}, cristal, max } */
  capa(datos, o = {}) {
    const gl = this.gl, l = { sombra: true, gi: false, tri: false, pelo: null, cristal: false, ver: true, ...o, ni: datos.i.length, ngi: datos.gi ? datos.gi.length : 0, nso: datos.so ? datos.so.length : 0, nv: datos.v.length / 32 }; l.vao = gl.createVertexArray(); gl.bindVertexArray(l.vao); l.vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, l.vb); gl.bufferData(gl.ARRAY_BUFFER, o.max ? o.max * 32 : datos.v, o.din ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); if (o.max) gl.bufferSubData(gl.ARRAY_BUFFER, 0, datos.v);
    for (const [a, n, t, nor, d, ent] of VER) { gl.enableVertexAttribArray(a); ent ? gl.vertexAttribIPointer(a, n, t, 32, d) : gl.vertexAttribPointer(a, n, t, nor, 32, d); } l.ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, l.ib); const tz = o.din || o.max || l.ni < 900 ? null : trocea(datos, l), nL = tz?.li ? tz.li.length : 0, I = new Uint32Array(l.ni + l.ngi + l.nso + nL + (tz?.lso ? tz.lso.length : 0)); if (nL) I.set(tz.li, l.ni + l.ngi + l.nso); if (tz?.lso) I.set(tz.lso, l.ni + l.ngi + l.nso + nL); l.nL = nL; I.set(tz ? tz.i : datos.i); if (l.ngi) I.set(datos.gi, l.ni); if (l.nso) I.set(tz ? tz.so : datos.so, l.ni + l.ngi); l.tr = tz && tz.tr; gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW); gl.bindVertexArray(null);
    l.sube = (v, de = 0) => { l.tr = null; gl.bindBuffer(gl.ARRAY_BUFFER, l.vb); gl.bufferSubData(gl.ARRAY_BUFFER, de, v); }; /* recolorear o mover poco: se sube igual, pero se conserva el reparto en trozos */ l.tinta = (v, de = 0) => { gl.bindBuffer(gl.ARRAY_BUFFER, l.vb); gl.bufferSubData(gl.ARRAY_BUFFER, de, v); }; l.quita = () => { gl.deleteBuffer(l.vb); gl.deleteBuffer(l.ib); gl.deleteVertexArray(l.vao); this.capas = this.capas.filter((x) => x !== l); }; this.capas.push(l); return l;
  }
  /** que: 0 todo, 1 la versión sencilla para la luz rebotada, 2 la de las sombras (sin lo diminuto). */
  /** P: los lados de la vista (para saltarse lo que no asoma). `gorda`: 0 = nunca la malla de lejos, 1 = la que toque por distancia, 2 = siempre. */
  dib(l, que = 0, inst = 0, P = null, gorda = 0) {
    const gl = this.gl; gl.bindVertexArray(l.vao); const so = que === 2 && l.nso; if (P && l.tr && que !== 1 && this.recorta) {
      const A = this.rA, N = this.rN, base = so ? l.ni + l.ngi : 0, lejos = l.ni + l.ngi + l.nso + (so ? l.nL : 0), tras = P === this.pv && this.tras; let k = 0, fin = -1; for (const t of l.tr) { let n = so ? t.nso : t.ni; if (!n || !this.asoma(t, P) || (tras && this.tapa(t, tras))) continue; let de = base + (so ? t.so : t.i); const g = gorda && (so ? t.lnso : t.lni); if (g && (gorda === 2 || this.menuda(t))) { n = g; de = lejos + (so ? t.lso : t.li); } if (de === fin) N[k - 1] += n; else { if (k === A.length) break; A[k] = de * 4; N[k++] = n; } fin = de + n; }
      if (!k) return; if (k > 1 && !inst && this.xm) { this.xm.multiDrawElementsWEBGL(gl.TRIANGLES, N, 0, gl.UNSIGNED_INT, A, 0, k); return; } for (let i = 0; i < k; i++) inst ? gl.drawElementsInstanced(gl.TRIANGLES, N[i], gl.UNSIGNED_INT, A[i], inst) : gl.drawElements(gl.TRIANGLES, N[i], gl.UNSIGNED_INT, A[i]); return;
    }
    const n = que === 1 ? l.ngi : so ? l.nso : l.ni, d = que === 1 ? l.ni * 4 : so ? (l.ni + l.ngi) * 4 : 0; if (!n) return; inst ? gl.drawElementsInstanced(gl.TRIANGLES, n, gl.UNSIGNED_INT, d, inst) : gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, d);
  }
  /** ¿Se ve tan pequeño que sus celdillas no llegan a un par de puntos de la pantalla? */
  menuda(t) { const o = this.cam.o; let [x, y, z] = t.c, s = 1; if (t.o) { const M = this.objs, k = t.o[0] * 12, a = x, b = y, c = z; x = M[k] * a + M[k + 1] * b + M[k + 2] * c + M[k + 3]; y = M[k + 4] * a + M[k + 5] * b + M[k + 6] * c + M[k + 7]; z = M[k + 8] * a + M[k + 9] * b + M[k + 10] * c + M[k + 11]; s = Math.hypot(M[k], M[k + 4], M[k + 8]); } return CELDA * s * this.aum < this.k.gordo * (Math.hypot(x - o[0], y - o[1], z - o[2]) - t.r * s); }
  /** Desde dentro de casa, lo que hay tras la pared del fondo solo se ve por la ventana y por la puerta; lo de encima del techo, nada. */
  tapa(t, T) {
    let [x, y, z] = t.c, [e, f, g] = t.h; if (t.o) { if (t.o.length > 1) return false; const M = this.objs, k = t.o[0] * 12, a = x, b = y, c = z, E = e, F = f, G = g, u = Math.abs; x = M[k] * a + M[k + 1] * b + M[k + 2] * c + M[k + 3]; y = M[k + 4] * a + M[k + 5] * b + M[k + 6] * c + M[k + 7]; z = M[k + 8] * a + M[k + 9] * b + M[k + 10] * c + M[k + 11]; e = u(M[k]) * E + u(M[k + 1]) * F + u(M[k + 2]) * G; f = u(M[k + 4]) * E + u(M[k + 5]) * F + u(M[k + 6]) * G; g = u(M[k + 8]) * E + u(M[k + 9]) * F + u(M[k + 10]) * G; }
    if (y - f - t.m > T.y) return true; if (z + g + t.m > T.z) return false; for (const H of T.P) if (H.every((p) => p[0] * x + p[1] * y + p[2] * z + p[3] + Math.abs(p[0]) * e + Math.abs(p[1]) * f + Math.abs(p[2]) * g + t.m >= 0)) return false; return true;
  }
  /** Por dónde se ve lo de fuera: huecos [x0, x1, y0, y1] de la pared que está en `z`, con el techo a la altura `y`. Sin huecos, se dibuja todo. */
  porHuecos(z, y, R) { const o = this.cam.o; this.tras = R && { z, y, P: R.map(([a, b, c, d]) => { const E = [[a, c, z], [b, c, z], [b, d, z], [a, d, z]], m = [(a + b) / 2, (c + d) / 2, z]; return E.map((p, i) => { const n = uni(cruz(res(p, o), res(E[(i + 1) % 4], o))), e = pun(n, m) < pun(n, o) ? -1 : 1; return [n[0] * e, n[1] * e, n[2] * e, -pun(n, o) * e]; }); }) }; }
  /** ¿Asoma este trozo entre los cuatro lados de la vista? Los objetos guardados no se dibujan; uno que se dobla (un brazo, una cuerda) cuenta con todos sus huesos. */
  asoma(t, P) {
    const [a, b, c] = t.c, [e, f, g] = t.h, O = t.o; if (!O) { for (const p of P) if (p[0] * a + p[1] * b + p[2] * c + p[3] + Math.abs(p[0]) * e + Math.abs(p[1]) * f + Math.abs(p[2]) * g + t.m < 0) return false; return true; }
    const M = this.objs, R = this.pars; let hay = false; for (const o of O) if (R[o * 4 + 3] >= 0.5) { hay = true; break; } if (!hay) return false;
    for (const p of P) { let den = false; for (const o of O) { const k = o * 12, x = p[0] * M[k] + p[1] * M[k + 4] + p[2] * M[k + 8], y = p[0] * M[k + 1] + p[1] * M[k + 5] + p[2] * M[k + 9], z = p[0] * M[k + 2] + p[1] * M[k + 6] + p[2] * M[k + 10]; if (x * a + y * b + z * c + p[0] * M[k + 3] + p[1] * M[k + 7] + p[2] * M[k + 11] + p[3] + Math.abs(x) * e + Math.abs(y) * f + Math.abs(z) * g + t.m >= 0) { den = true; break; } } if (!den) return false; } return true;
  }
  /** Motas de luz: Float32Array de 8 por mota (x, y, z, tamaño, r, g, b, fuerza; fuerza negativa = polvo que solo brilla donde da el sol). */
  ponMotas(max) { const gl = this.gl, m = this.motas = { d: new Float32Array(max * 8), n: 0, vao: gl.createVertexArray(), b: gl.createBuffer() }; gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.b); gl.bufferData(gl.ARRAY_BUFFER, m.d.byteLength, gl.DYNAMIC_DRAW); for (const a of [0, 1]) { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 32, a * 16); gl.vertexAttribDivisor(a, 1); } gl.bindVertexArray(null); return m; }
  /** Materiales: i → { col, ru, metal, tipo, capa, esc, rel, brillo, pin: [escala, cantidad], alfa } */
  material(i, { col = [1, 1, 1], ru = 0.6, metal = 0, tipo = 0, capa = 'liso', esc = 1, rel = 1, brillo = 0, alfa = 0, iris = 0, pin = [0.8, 1] }) { this.mats.set([...col, ru], i * 4); this.mats.set([tipo ? -tipo : metal, CAPAS.indexOf(capa), esc, rel], L.NMAT * 4 + i * 4); this.mats.set([brillo, iris, pin[0], alfa || pin[1]], L.NMAT * 8 + i * 4); this.matsN = true; }

  /* ── luces y cámara ── */
  matSol() { const l = this.luz, s = l.sol, z = mira4(s, [0, 0, 0], Math.abs(s[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0]), C = l.caja || { a: [-6.4, -0.15, -5.4], b: [6.4, 3.5, 3.5] }, mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < 8; i++) { const p = [i & 1 ? C.b[0] : C.a[0], i & 2 ? C.b[1] : C.a[1], i & 4 ? C.b[2] : C.a[2]]; for (let e = 0; e < 3; e++) { const v = z[e] * p[0] + z[4 + e] * p[1] + z[8 + e] * p[2]; mn[e] = Math.min(mn[e], v); mx[e] = Math.max(mx[e], v); } } this.solR = mx[2] - mn[2] + 14; this.solA = mx[0] - mn[0]; return por4(orto(mn[0], mx[0], mn[1], mx[1], -mx[2] - 13 + 1, -mn[2] + 0.2 + 1), z); }
  matFoco() { const f = this.luz.foco; return por4(persp(f.ang, 1, 0.12, 9), mira4(f.p, sum(f.p, f.d), Math.abs(f.d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0])); }
  subeLuz() {
    const l = this.luz, u = this.uL, gl = this.gl; this.mS = this.matSol(); this.mL = this.matFoco(); u.set(this.mS, 0); u.set(this.mL, 16); u.set([...l.sol, l.solI], 32); u.set([...l.solC, l.blando * this.solR / this.solA / 1.7], 36); u.set([...l.cen, l.estrellas], 40); u.set([...l.hor, l.nubes], 44); u.set([...l.sue, l.bruma], 48); u.set([...l.foco.p, l.relleno ?? 0], 52); u.set([...l.foco.c, l.foco.i], 56);
    for (let i = 0; i < L.NLUZ; i++) { const p = l.puntos[i]; u.set(p ? [...p.p, p.r] : [0, 0, 0, 1], 60 + i * 4); u.set(p ? [...p.c, p.i] : [0, 0, 0, 0], 100 + i * 4); } const c = this.caja; u.set([...c.a, l.cielo ?? 1], 140); u.set([1 / (c.b[0] - c.a[0]), 1 / (c.b[1] - c.a[1]), 1 / (c.b[2] - c.a[2]), l.fuera ?? 1], 144); gl.bindBuffer(gl.UNIFORM_BUFFER, this.ub.Luz); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u);
  }
  subeCam(dt) {
    const c = this.cam, T = this.T, V = mira4(c.o, c.d, c.arr || [0, 1, 0]), asp = this.c.width / this.c.height, P = persp(c.fov, asp, c.cerca, c.lejos), Ps = P.slice(), i = this.n % 8 + 1, tj = this.quieto ? 0 : 1; P[8] += (halton(i, 2) - 0.5) * 2 / T.w * tj; P[9] += (halton(i, 3) - 0.5) * 2 / T.h * tj; if (c.tajo) for (const M of [P, Ps]) taja(M, V, c.tajo); const VP = por4(P, V), VPs = por4(Ps, V), u = this.uC; if (!this.camA) this.camA = VPs; u.set(VP, 0); u.set(VPs, 16); u.set(this.camA, 32); u.set(inv4(VP), 48); u.set(V, 64); u.set([...c.o, 1], 80); u.set([this.t, this.n % 64, dt, this.viento], 84); u.set([T.w, T.h, 1 / T.w, 1 / T.h], 88); u.set([this.pint, this.k.mp < 0.5 && this.pint < 0.2 ? 0 : 1, 0, this.exterior ? 1 : 0], 92); u.set(this.toque, 96); u.set([...this.toqueD, 0], 100);
    const gl = this.gl; gl.bindBuffer(gl.UNIFORM_BUFFER, this.ub.Cam); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u); this.camA = VPs; this.vp = VPs; this.pv = lados(VPs); this.aum = Ps[5] * T.h / 2; this.ivp = inv4(VPs);
  }
  /** El rayo que sale de la cámara por un punto de la pantalla (0…1, 0…1 desde arriba a la izquierda). */
  rayo(x, y) { const m = this.ivp || inv4(por4(persp(this.cam.fov, this.c.width / this.c.height, this.cam.cerca, this.cam.lejos), mira4(this.cam.o, this.cam.d))), q = (z) => { const X = x * 2 - 1, Y = 1 - y * 2, w = m[3] * X + m[7] * Y + m[11] * z + m[15]; return [(m[0] * X + m[4] * Y + m[8] * z + m[12]) / w, (m[1] * X + m[5] * Y + m[9] * z + m[13]) / w, (m[2] * X + m[6] * Y + m[10] * z + m[14]) / w]; }; return { o: [...this.cam.o], d: uni(res(q(0.5), this.cam.o)) }; }
  /** Pregunta qué hay en un punto; contesta uno o dos fotogramas después: { id, p }. */
  mira(x, y) { return new Promise((f) => { if (this.pide) this.pide.f(null); this.pide = { x, y: 1 - y, f }; }); }

  /* ── cronómetro de la tarjeta ── */
  abreQ(n) { if (!this.xt || this.q || this.cola.length > 8) return; const gl = this.gl, q = gl.createQuery(); gl.beginQuery(this.xt.TIME_ELAPSED_EXT, q); this.q = { q, n }; }
  cierraQ() { if (!this.q) return; this.gl.endQuery(this.xt.TIME_ELAPSED_EXT); this.cola.push(this.q); this.q = null; }
  leeQ() { const gl = this.gl; if (!this.xt) return; const malo = gl.getParameter(this.xt.GPU_DISJOINT_EXT); while (this.cola.length && gl.getQueryParameter(this.cola[0].q, gl.QUERY_RESULT_AVAILABLE)) { const { q, n } = this.cola.shift(), v = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); if (!malo && v > 0 && v < 400) this.ms[n] = n in this.ms ? mez(this.ms[n], v, 0.12) : v; } }
  tramo(n) { if (!this.mide) return; this.cierraQ(); if (n === this.turno) this.abreQ(n); }

  pant(p, f, w, h, U = {}, x0 = 0, y0 = 0) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(x0, y0, w, h); gl.useProgram(p.p); for (const k in U) { const l = p.u[k], v = U[k]; if (!l) continue; if (Array.isArray(v)) gl[`uniform${v.length}fv`](l, v); else if (v.i !== undefined) gl.uniform1i(l, v.i); else gl.uniform1f(l, v); } gl.bindVertexArray(this.vacio); gl.drawArrays(gl.TRIANGLES, 0, 3); }

  /** Lo fijo se guarda y solo se repite si cambia la luz (o cada pocos fotogramas, para que las hojas se muevan); encima va lo que se mueve. */
  sombras() {
    const gl = this.gl, p = this.p.s, igual = (a, b) => a && a.every((v, i) => Math.abs(v - b[i]) < 1e-5); gl.useProgram(p.p); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 4);
    for (const [s, m, si, cada] of [[this.ss, this.mS, this.luz.solI > 0.01, this.k.hojas], [this.sl, this.mL, this.luz.foco.i > 0.01, 0]]) {
      if (!si || (this.k.turnos && !this.sucia && s.m && (this.n & 1) === (s === this.ss ? 1 : 0)) || (s === this.sl && this.n & 1 && !this.sucia && s.m && !igual(s.m, m))) continue; /* mientras la lámpara se balancea, su sombra se rehace en una imagen de cada dos */ const PL = lados(m); gl.uniformMatrix4fv(p.u.SM, false, m); gl.viewport(0, 0, s.n, s.n); if (this.sucia || !igual(s.m, m) || (cada && this.n % cada === 0)) { s.m = m; gl.bindFramebuffer(gl.FRAMEBUFFER, s.f0); gl.clear(gl.DEPTH_BUFFER_BIT); for (const l of this.capas) if (l.ver && l.sombra && !l.movil) this.dib(l, 2); }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, s.f0); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, s.f); gl.blitFramebuffer(0, 0, s.n, s.n, 0, 0, s.n, s.n, gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, s.f); for (const l of this.capas) if (l.ver && l.sombra && l.movil) this.dib(l, 2, 0, PL, this.k.gordo > 1.6 ? 2 : 0);
    }
    this.sucia = false; gl.disable(gl.POLYGON_OFFSET_FILL); this.pega(2, this.ss.t); this.pega(3, this.ss.t); this.pega(4, this.sl.t);
  }
  /** La escena sencilla desde un punto, hacia una de las seis caras. */
  caraDesde(o, c, gi) { const gl = this.gl, m = por4(persp(Math.PI / 2, 1, 0.05, 60), mira4(o, sum(o, CARAS[c][0]), CARAS[c][1])); gl.useProgram(this.p.r.p); gl.uniformMatrix4fv(this.p.r.u.SM, false, m); for (const l of this.capas) if (l.ver && l.gi) this.dib(l, gi ? 1 : 2, 0, gi ? null : lados(m), 2); return m; }
  rebotes(n, mz = 0.35) {
    const gl = this.gl, N = L.SX * L.SY * L.SZ, c = this.caja; gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.CULL_FACE); for (let k = 0; k < n; k++) {
      const s = this.sonda; this.sonda = (this.sonda + 1) % N; const q = s * 47 % N, x = q % L.SX, y = Math.floor(q / L.SX) % L.SY, z = Math.floor(q / (L.SX * L.SY)), o = [mez(c.a[0], c.b[0], x / (L.SX - 1)), mez(c.a[1], c.b[1], y / (L.SY - 1)), mez(c.a[2], c.b[2], z / (L.SZ - 1))], d = this.lado;
      gl.enable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, this.at.f); gl.viewport(0, 0, d * 6, d); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); for (let f = 0; f < 6; f++) { gl.viewport(f * d, 0, d, d); this.caraDesde(o, f, true); } gl.disable(gl.DEPTH_TEST);
      this.pega(9, this.at.t); const p = this.p.h; gl.useProgram(p.p); gl.uniform3fv(p.u.ejeX, this.ejes.x); gl.uniform3fv(p.u.ejeY, this.ejes.y); gl.uniform3fv(p.u.ejeZ, this.ejes.z); gl.uniform3i(p.u.cel, x, y, z); this.pant(p, this.sh.f, 1, 1, { lado: d, mz }, x + z * L.SX, y); this.pega(9, this.sh.t[0]); this.pega(10, this.sh.t[1]); this.pega(11, this.sh.t[2]); gl.useProgram(this.p.h3.p); gl.uniform2i(this.p.h3.u.de, x + z * L.SX, y); this.pant(this.p.h3, this.f3[z], 1, 1, {}, x, y);
    }
  }
  /** Una cara del cubo de reflejos (con toda la geometría). */
  espejo(c, ultima = false) { const gl = this.gl, T = this.evT; gl.bindFramebuffer(gl.FRAMEBUFFER, this.evf); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + c, this.ev, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.evz, 0); gl.viewport(0, 0, T, T); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); const m = por4(persp(Math.PI / 2, 1, 0.05, 60), mira4(this.cubo, sum(this.cubo, CARAS[c][0]), CARAS[c][1])); gl.disable(gl.DEPTH_TEST); gl.useProgram(this.p.e.p); gl.uniformMatrix4fv(this.p.e.u.iM, false, inv4(m)); this.pant(this.p.e, this.evf, T, T, { ta: [T, T] }); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); this.caraDesde(this.cubo, c, false); if (ultima) { this.pega(8, this.ev, gl.TEXTURE_CUBE_MAP); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); } }
  /** Espera a que la tarjeta acabe lo que tiene pendiente: si se le amontona, un ordenador modesto se atraganta (y el navegador la reinicia). */
  async alcanza(ms = 15000) { const gl = this.gl; if (this.perdido) return; const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); if (!s) return; for (const t0 = performance.now(); performance.now() - t0 < ms && !this.perdido;) { await respira(); const e = gl.clientWaitSync(s, 0, 0); if (e !== gl.TIMEOUT_EXPIRED) break; } gl.deleteSync(s); }
  /** Deja la luz asentada antes de enseñar nada (varias vueltas de rebotes). */
  async asienta(vueltas = 7, avance = () => {}) { this.subeDatos(); this.subeCam(0.016); this.subeLuz(); this.sombras(); await this.alcanza(); const N = L.SX * L.SY * L.SZ, P = 12; for (let v = 0; v < vueltas; v++) for (let i = 0; i < N; i += P) { this.rebotes(P, v ? 0.95 : 1); avance((v + i / N) / vueltas); await this.alcanza(); } for (let c = 0; c < 6; c++) { this.espejo(c, c === 5); await this.alcanza(); } avance(1); }
  subeDatos() { const gl = this.gl; for (const [k, d] of [['Objs', this.objs], ['Antes', this.antes], ['Pars', this.pars]]) { gl.bindBuffer(gl.UNIFORM_BUFFER, this.ub[k]); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, d); } if (this.matsN) { gl.bindBuffer(gl.UNIFORM_BUFFER, this.ub.Mats); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, this.mats); this.matsN = false; } }

  /** Un fotograma entero. */
  pinta(dt) {
    if (this.perdido || !this.p) return; const gl = this.gl, p = this.p, k = this.k; this.pon(); this.t += dt; this.n++; const T = this.T, { w, h } = T; this.leeQ(); if (this.mide) this.turno = TRAMOS[this.n % TRAMOS.length]; else this.abreQ('todo'); this.subeDatos(); this.subeCam(dt); this.subeLuz(); this.antes.set(this.objs);
    this.tramo('sombras'); this.sombras();
    this.tramo('visible'); gl.bindFramebuffer(gl.FRAMEBUFFER, T.fg); gl.viewport(0, 0, w, h); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.clearBufferfv(gl.COLOR, 2, [0, 0, 0, 0]); gl.clearBufferfv(gl.COLOR, 3, [0, 0, 0, 0]); gl.clearBufferfv(gl.DEPTH, 0, [1]); let an = null; const usa = (q) => { if (an !== q) { gl.useProgram(q.p); an = q; } }; for (const l of this.capas) { if (!l.ver || l.cristal) continue; const q = l.tri ? p.gt : l.movil ? p.gm : p.g; usa(q); gl.uniform1f(q.u.capas, l.dos ? -1 : 0); l.dos ? gl.disable(gl.CULL_FACE) : gl.enable(gl.CULL_FACE); this.dib(l, 0, 0, this.pv, 1); } gl.enable(gl.CULL_FACE);
    for (const l of this.capas) if (l.ver && l.pelo) { const q = p.gp, a = l.pelo, n = Math.max(6, Math.round(k.pelo * (a.veces || 1))); usa(q); gl.uniform1f(q.u.capas, n); gl.uniform1f(q.u.largo, a.largo); gl.uniform4f(q.u.gelo, a.cae ?? 0.4, a.aire ?? 0.2, a.den ?? 260, a.peina ?? 0); this.dib(l, 0, n, this.pv, 1); }
    this.tramo('rebote'); if (!this.exterior && !(k.gordo > 2 && this.n & 1 && !this.empuje)) { this.rebotes(this.empuje > 0 ? 6 : k.sondas, this.empuje > 0 ? 0.9 : 0.35); const muy = this.empuje > 0; if (muy) this.empuje--; if (this.n % (muy ? 4 : 40) === 0) { this.espejo(this.cara, this.cara === 5); this.cara = (this.cara + 1) % 6; } }
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.depthMask(false); this.pega(9, T.G[0]); this.pega(10, T.G[1]); this.pega(11, T.G[2]); this.pega(12, T.Z); const hi = this.hv || T.H[(this.n + 1) & 1];
    this.tramo('rincones'); this.pant(p.a, T.fa[0], w >> 1, h >> 1, { nm: { i: k.ao } }); for (let i = 0; i < 2; i++) { this.pega(9, T.ao[i]); this.pant(p.ab, T.fa[1 - i], w >> 1, h >> 1, { dir: i ? [0, 1] : [1, 0] }); }
    this.tramo('rayos'); if (this.luz.polvo > 0 && !this.exterior) { this.pant(p.v, T.fv[0], w >> 2, h >> 2, { nm: { i: k.vol }, den: this.luz.polvo }); this.pega(9, T.vo[0]); this.pant(p.vb, T.fv[1], w >> 2, h >> 2); } else { gl.bindFramebuffer(gl.FRAMEBUFFER, T.fv[1]); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 1]); }
    this.tramo('luz'); this.pega(9, T.G[0]); this.pega(13, T.ao[0]); this.pega(14, T.vo[1]); this.pega(15, hi); this.pant(p.l, T.fc, w, h, { nb: { i: k.nb }, ns: { i: k.ns }, nr: { i: this.corte ? 0 : k.nr }, evp: this.cubo, evn: this.evn });
    this.tramo('cristal'); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, T.fcz); gl.viewport(0, 0, w, h); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); for (const l of this.capas) if (l.ver && l.cristal) { gl.useProgram(p.t.p); gl.uniform1f(p.t.u.capas, 0); gl.uniform3fv(p.t.u.evp, this.cubo); gl.uniform1f(p.t.u.evn, this.evn); this.dib(l, 0, 0, this.pv); }
    const m = this.motas; if (m && m.n) { gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(p.c.p); gl.bindBuffer(gl.ARRAY_BUFFER, m.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.d, 0, m.n * 8); gl.bindVertexArray(m.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, m.n); } gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    this.tramo('suaviza'); this.pega(9, T.C); this.pega(10, T.G[3]); this.pega(15, hi); this.pant(p.x, T.fh[this.n & 1], w, h, { mez: this.corte ? 1 : this.quieto ? 0.25 : 0.075 }); const R = T.H[this.n & 1]; if (this.corte) this.corte--; if (this.hv) { gl.deleteTexture(this.hv); this.hv = null; }
    this.tramo('resplandor'); let de = R; T.b.forEach((b, i) => { this.pega(9, de); this.pant(p.bd, b.f, b.w, b.h, { um: i ? 0 : 1.1 }); de = b.t; }); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = T.b.length - 1; i > 0; i--) { this.pega(9, T.b[i].t); this.pant(p.bu, T.b[i - 1].f, T.b[i - 1].w, T.b[i - 1].h, { k: 0.85 }); } gl.disable(gl.BLEND); this.pega(9, R); if (this.foco) this.pant(p.d, T.fd, w >> 1, h >> 1, { fo: [this.foco.d, this.foco.a, this.foco.r || 0.15, 0] });
    this.tramo('final'); const o = this.tono; this.pega(10, T.b[0].t); this.pega(13, T.D); this.pant(p.f, null, this.c.width, this.c.height, { gr0: [o.exp, o.bri, o.sat, o.cal], gr1: [...o.som, o.vin], sel: [this.sel, this.selF, this.velo, 0], sal: [this.c.width, this.c.height], fx: this.foco ? 1 : 0 }); this.tramo(null); this.cierraQ(); this.busca();
  }
  busca() {
    const gl = this.gl; if (this.espera) { const e = gl.clientWaitSync(this.espera.s, 0, 0); if (e === gl.ALREADY_SIGNALED || e === gl.CONDITION_SATISFIED) { const d = new Float32Array(4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, d); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteSync(this.espera.s); this.espera.f({ id: Math.round(d[3]), p: [d[0], d[1], d[2]] }); this.espera = null; } }
    if (this.pide && !this.espera) { const { x, y, f } = this.pide; this.pide = null; this.pega(11, this.T.G[2]); this.pega(12, this.T.Z); this.pant(this.p.k, this.kf, 1, 1, { en: [lim(x, 0, 0.9999), lim(y, 0, 0.9999)] }); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); this.espera = { s: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), f }; gl.flush(); }
  }
  /** Cada poco mira si va sobrado o ahogado y cambia la resolución de dentro. dts: segundos entre fotogramas. */
  regula(dt) {
    this.hist.push(dt); if (this.hist.length < 40) return false; const o = [...this.hist].sort((a, b) => a - b), med = o[20], lar = o[34]; this.hist.length = 0; this.fpsm = 1 / med; if (!this.auto || this.mide) return false; const meta = 1000 / this.fps, tope = meta * (this.ahorra ? 0.75 : 1), gpu = this.ms.todo, a = this.T.w * this.T.h / 1e6, S = this.c.width * this.c.height / 1e6; let f = 1;
    if (gpu) { if (gpu > tope * 1.02 || (gpu > tope * 0.80 && med * 1000 > meta * 1.12)) f = Math.max(0.72, tope * 0.80 / gpu); else if (gpu < tope * 0.58 && med * 1000 < meta * 1.15) f = Math.min(1.18, tope * 0.70 / gpu); } else if (lar * 1000 > meta * 1.35) f = 0.85; else if (med * 1000 < meta * 1.06) f = 1.05; const b = lim(a * f, this.k.min, Math.min(this.k.max, S)); if (Math.abs(b / a - 1) < 0.04) return false; this.esc = Math.sqrt(b / S); return true;
  }
  cifras() { return { cal: this.cal, dentro: `${this.T.w}×${this.T.h}`, fuera: `${this.c.width}×${this.c.height}`, ms: Object.fromEntries(Object.entries(this.ms).map(([a, b]) => [a, +b.toFixed(2)])), fps: Math.round(this.fpsm), tri: this.capas.filter((l) => l.ver).reduce((s, l) => s + l.ni / 3, 0) }; }
}
