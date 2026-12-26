/* Spec 065 · Lo que tiene cualquier partida: dibujar piezas sueltas, saber dónde apuntas, esperar, hablar, tocar una nota y mover la cámara. */
import { sum, res, por, mas, pun, dist } from './mates.js';

const U1 = [0, 0, 0, 1], FLE = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] };
export const h = (t, a = {}, ...H) => { const e = document.createElement(t); for (const k in a) { const v = a[k]; if (v == null || v === false) continue; if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else e.setAttribute(k, v === true ? '' : v); } e.append(...H.flat().filter(Boolean)); return e; };

export class Partida {
  constructor(J, op) { const w = J.w; this.J = J; this.w = w; this.op = op; this.V = w.vida; this.S = w.vida.sucesos; this.U = w.L; this.B = w.B; this.ut = this.S.ut; this.t = 0; this.us = new Map(); this.tim = new Set(); this.fo = new Set(); this.datos = []; this.ayuda = ''; this.ofi = null; this.car = null; this.vaya = null; /* cuánta luz queda en la casa mientras se juega */ this.tenue = 1; }

  /* ── dibujar: lo que no se vuelve a pedir en esta imagen, desaparece ── */
  pon(k, i, p, q = U1, s = 1, b = 1) { let u = this.us.get(k); if (!u) { u = { G: this.ut.saca(k), a: new Set(), h: new Set() }; this.us.set(k, u); } if (!u.G.on) u.G.ver(true); u.G.pon(i, p, q, s, b); u.h.add(i); }
  cierraCuadro() { for (const u of this.us.values()) { for (const i of u.a) if (!u.h.has(i)) u.G.fuera(i); [u.a, u.h] = [u.h, u.a]; u.h.clear(); } const f = this.fv || new Set(); for (const k of this.fo) if (!f.has(k)) { delete this.w.focos[k]; this.fo.delete(k); } this.fv = new Set(); }
  recoge() { if (this.te) { removeEventListener('keyup', this.kU); removeEventListener('blur', this.kB); this.te = null; } for (const u of this.us.values()) u.G.ver(false); this.us.clear(); for (const k of this.fo) if (this.w.focos) delete this.w.focos[k]; this.fo.clear(); }
  /** Una luz que dura lo que dure la imagen. */
  luz(k, p, r, c, i) { const w = this.w, n = 'j_' + k; (w.focos = w.focos || {})[n] = { p, r, c, i }; this.fo.add(n); (this.fv = this.fv || new Set()).add(n); }
  mota(p, c, s, v = [0, 0, 0], vida = 0.085, o = {}) { this.w.motas.suelta({ p, v, c, s, vida, f: 1, roza: 0, crece: 0, ...o }); }

  /* ── hablar y sonar ── */
  di(t) { try { this.V.di(t); } catch (e) { /* está dormida */ } }
  michi(t, ms = 3200) { const L = window.LumiVida; if (L && L.escena && L.escena.michi) L.escena.michi(t, ms); }
  suena(n, v = 0.4, p = null) { this.S.suena(n, v, p); }
  nota(n, f = 0.6, t = 0) { if (this.w.son) this.w.son.arpa(n, f, t); }
  dato(k, v) { this.w.ui.dato(k, v); } pista(t) { this.w.ui.ayudaJ(t); }
  luego(s, f) { const x = { t: this.t + s, f }; this.tim.add(x); return x; }
  /** Lumi hace un gesto un rato y vuelve a lo suyo. */
  gesto(n, s = 1.7, c = null) { this.vaya = { n, c, t: this.t + s }; }
  lumi(E) { const v = this.vaya && this.t < this.vaya.t ? this.vaya : null; E.oficio(v ? v.n : this.ofi); const c = v ? v.c : this.car; if (c) E.cara(c); if (this.ojo) E.ojo(this.ojo, 'L'); }

  /** Unas letras que saltan en un punto del mundo: «+3», «¡Clavado!». */
  salto(t, p) { const q = this.w.ui.punto(p); if (!q) return; const e = h('b', { class: 'mas', text: t }); e.style.left = q[0] + 'px'; e.style.top = q[1] + 'px'; this.w.ui.r.append(e); setTimeout(() => e.remove(), 1100); }
  /** Coloca a los dos en un sitio de golpe. Solo se usa a oscuras, mientras la cámara se funde. */
  planta(l, al, b, ab) { const { U, B } = this; if (U.cosa.ver) { U.para(); if (U.sitio) U.levanta(); U.p = [...l]; U.y.salta(l[1]); U.ang = U.angO = al; } if (B.cosa.ver) { B.para(); B.sal = null; B.p = [...b]; B.apoyo = b[2] > -3.3 && b[1] > 0.01 ? b[1] : 0; B.y.salta(b[1]); B.ang = B.angO = ab; B.ponte('sentado'); } }

  /* ── las flechas (o W A S D) mientras se mantienen pulsadas ── */
  flechas(e) { if (!FLE[e.code]) return false; if (!this.te) { this.te = new Set(); this.kU = (x) => this.te && this.te.delete(x.code); this.kB = () => this.te && this.te.clear(); addEventListener('keyup', this.kU); addEventListener('blur', this.kB); } this.te.add(e.code); return true; }
  dir() { let x = 0, z = 0; for (const k of this.te || []) { x += FLE[k][0]; z += FLE[k][1]; } return [x, z]; }

  /* ── dónde apuntas ── */
  rayo(p) { return this.w.manos.rayo(p); }
  /** Punto en el que apuntas sobre el plano que pasa por P con normal n. */
  plano(P, n, p) { const r = this.rayo(p), a = pun(r.d, n), k = Math.abs(a) < 1e-6 ? -1 : pun(res(P, r.o), n) / a; return k > 0 && k < 90 ? mas(r.o, r.d, k) : null; }
  suelo(y = 0, p) { return this.plano([0, y, 0], [0, 1, 0], p); }

  /* ── la cámara ── */
  cam(o, d, fov = 0.8, { golpe = false, f = 0.6, fuera = false } = {}) { const c = this.w.cam, D = dist(o, d); c.libre = true; c.ir(o, d, fov, { golpe, f, fuera, rango: { yaw: 0.4, pit: [-1.2, 1.4], dis: [D * 0.7, D * 1.3] } }); }
  /** Mirar un poco hacia algo sin dejar de ver lo demás. */
  sigue(d, p, k = 0.35, f = 1.2) { const c = this.w.cam.c; c.f = f; c.o = sum(por(d, 1 - k), por(p, k)); }

  paso() {} fin() {} final() { return null; }
}
