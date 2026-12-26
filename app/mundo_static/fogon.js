/* Spec 065 · «Receta para cuatro manos»: las recetas de la casa, pero dos de las manos son las tuyas.
 * La cocina, los utensilios y Lumi son los de siempre (cocina.js): aquí solo se decide CUÁNTO avanza cada paso y cómo de bien sale.
 * Cada paso tiene su gesto: frotar, dar vueltas, cortar al compás, mantener y soltar a tiempo, arrastrar o acertar el momento. */
import { mez, lim, mas, TAU } from './mates.js';
import { RECETAS, nom } from './cocina.js';
import { Partida, h } from './partida.js';
import { guarda } from './mundo.js';

const PI = Math.PI, S = Math.sin, az = Math.random, pick = (a) => a[Math.floor(az() * a.length)], ORDEN = ['macarrones', 'vori', 'sopa', 'chipa', 'mbeju', 'chocolate', 'cocido', 'sopita'], CAJA = 'lumi.mundo.recetario', ESC = [0, 1, 2, 4, 5, 7, 8, 9, 11];
const vuelta = (a) => a - TAU * Math.round(a / TAU), estr = (q) => (q >= 0.86 ? 3 : q >= 0.62 ? 2 : 1), deSalir = (v) => (v >= 86 ? 3 : v >= 66 ? 2 : v >= 38 ? 1 : 0);

/* ── el gesto de cada paso ──
 * g: gesto · a, b: entre qué momentos del paso (0–1) mandas tú; antes y después lo hace Lumi · n: cuántas veces · s: segundos · z: la zona buena · d, l: hacia dónde y cuánto se arrastra · w: a qué ritmo gira la mano de Lumi (la cuchara sigue a tu dedo) */
const VERTER = { g: 'manten', a: 0.24, b: 0.84, z: [0.58, 0.80], s: 2.1, t: '✊ Mantén pulsado… y suelta en lo verde' };
const GES = {
  lava: { g: 'frota', a: 0.14, b: 0.84, n: 6, t: '↔️ Frota, que haga espuma' }, vierte: (x) => ({ ...VERTER, a: 0.22, t: x === 'leche' ? '✊ Un chorro de leche… y suelta en lo verde' : VERTER.t }), enciende: { g: 'tira', a: 0.26, b: 0.68, d: [1, 0], l: 0.16, t: '➡️ Gira la llave del fuego' },
  pasta: { g: 'tira', a: 0.20, b: 0.82, d: [0, 1], l: 0.30, t: '⬇️ Vuelca los macarrones' }, pica: { g: 'golpe', a: 0.12, b: 0.8225, n: 8, c: 0.56, t: '👆 Corta al compás del anillo' }, vuelca: { g: 'tira', a: 0.22, b: 0.82, d: [1, 0], l: 0.30, t: '➡️ Inclina el bol' },
  echa: (x) => (x === 'huevo' ? { g: 'golpe', a: 0.16, b: 0.60, n: 3, s: 0.24, t: '👆 Toc, toc… ¡crac!' } : x === 'queso' ? { g: 'frota', a: 0.20, b: 0.82, n: 5, t: '↔️ Desmígalo con los dedos' } : { ...VERTER, a: 0.22, b: 0.82, s: 1.7, t: x === 'leche' ? '✊ Un chorrito… y suelta en lo verde' : '✊ Deja caer… y suelta en lo verde' }),
  amasa: { g: 'frota', a: 0.08, b: 0.92, n: 11, t: '↕️ Empuja la masa, adelante y atrás' }, frota: { g: 'frota', a: 0.08, b: 0.92, n: 9, t: '↔️ Frota hasta que parezca arena' }, forma: (x) => ({ g: 'gira', a: 0.0, b: 0.995, n: x === 'argolla' ? 5 : 5.5, t: x === 'argolla' ? '🔄 Rosca, rosca… da vueltas' : '🔄 Haz bolitas dando vueltas' }), alcaldo: { g: 'golpe', a: 0.02, b: 0.70, n: 8, c: 0.46, t: '👆 ¡Bolitas al agua, de una en una!' },
  remueve: { g: 'gira', a: 0.05, b: 0.95, n: 4, w: 3.3, lento: 1, t: '🔄 Remueve despacio' }, prueba: { g: 'golpe', a: 0.79, b: 0.93, n: 3, s: 0.22, t: '👆 Una pizca de sal. Otra. Y otra.' }, salsa: { g: 'gira', a: 0.10, b: 0.88, n: 6, w: 3.4, arde: 1, t: '🔄 ¡No dejes de mover la salsa!' },
  tortita: { g: 'gira', a: 0.10, b: 0.86, n: 3, t: '🔄 Aplástala en redondo' }, voltea: { g: 'momento', a: 0.04, b: 1, t: '👆 Toca justo cuando pase por lo verde' }, emplata: { g: 'tira', a: 0.06, b: 0.72, d: [0, -1], l: 0.28, t: '⬆️ Súbelo y… al plato' }, bate: { g: 'gira', a: 0.04, b: 0.96, n: 9, w: 9, brio: 1, t: '🔄 ¡Bate con brío!' },
  llena: { g: 'tira', a: 0.20, b: 0.84, d: [0, 1], l: 0.32, t: '⬇️ Inclina el bol, despacito' }, hornea: { g: 'tira', a: 0.24, b: 0.78, d: [0, -1], l: 0.32, t: '⬆️ Empuja la bandeja hasta el fondo' }, espera: { g: 'horno', a: 0.10, b: 0.795, z: [0.68, 0.92], t: '👀 Míralo crecer… y toca cuando esté dorado' }, saca: { g: 'tira', a: 0.18, b: 0.62, d: [0, 1], l: 0.30, t: '⬇️ Sácalo con cuidado' },
  corta: { g: 'frota', a: 0.20, b: 0.72, n: 7, t: '↔️ Sierra con suavidad' }, yerba: { ...VERTER, a: 0.18, b: 0.84, s: 1.6, t: '✊ Yerba y azúcar… y suelta en lo verde' }, brasa: { ...VERTER, a: 0.08, b: 0.94, z: [0.66, 0.84], s: 2.9, t: '✊ Tuéstalo… sin llegar a carbón' }, sirve: { g: 'golpe', a: 0.08, b: 0.96, n: 3, s: 1.15, t: '👆 Un toque, un cucharón' },
  ralla: { g: 'frota', a: 0.14, b: 0.88, n: 8, t: '↕️ Ralla, que nieve' }, napa: { ...VERTER, a: 0.26, b: 0.80, s: 1.6, t: '✊ La salsa por encima… y suelta en lo verde' }, alplato: { g: 'golpe', a: 0.10, b: 0.935, n: 2, s: 1.05, t: '👆 Una para ti… y otra' }, taza: { ...VERTER, a: 0.34, b: 0.84, z: [0.62, 0.84], s: 1.9, t: '✊ Llena la taza… que no rebose' },
};
const DICE = [['Vale: también se come.', 'Ha quedado… con personalidad.', 'Casi casi.'], ['¡Muy rico!', '¡Buena mano!', '¡Eso huele bien!'], ['¡Perfecto!', '¡De libro de recetas!', '¡Qué arte!']];
const DIBUJO = '<svg viewBox="-68 -68 136 136" aria-hidden="true"><circle class="co" r="46"/><circle class="fo" r="55"/><g transform="rotate(90)"><circle class="pi" r="46" pathLength="100"/><circle class="zo" r="46" pathLength="100"/><circle class="av" r="46" pathLength="100"/><g class="ag"><path d="M33 0H59"/></g></g><path class="fl" d=""/><g class="ma"><path d="M-6 21C-13 14-19 5-16 1c3-4 7-1 10 4V-17c0-6 8-6 8 0V-4c2-4 7-3 7 1 2-3 7-2 7 2 2-2 6-1 6 3l-1 10c-1 7-5 11-10 11H0c-2 0-5-1-6-2Z"/></g></svg>';
const FLE = { frota: 'M-32-22h64M-32-22l8-6M-32-22l8 6M32-22l-8-6M32-22l-8 6', gira: 'M-26-12A28 28 0 1 1-22 16M-22 16l-3-11M-22 16l11-2' };

export class Fogon extends Partida {
  constructor(J, op) {
    super(J, op); /* la cámara la sigue llevando el realizador de la cocina */ this.director = this.sinMarco = true; this.re = RECETAS[op] ? op : 'mbeju'; const R = RECETAS[this.re]; this.titulo = `${R.i} ${R.n}`; this.icono = R.i; this.ofi = null; this.q = []; this.g = null; this.ab = false; this.esp = false; this.u = [0, 0]; this.listo = false; this.t0 = 0; this.n = 0; this.datos = [['Paso', '…'], ['Mano', '—']]; this.ayuda = 'Lumi se está remangando…';
  }

  /* ── montar y recoger ── */
  sale() { const w = this.w, c = this.S.coc; w.zona('cocina'); c.auto = false; const e = (this.hu = h('div', { id: 'gesto', class: 'va' })); e.innerHTML = DIBUJO; e.append((this.tx = h('p', { role: 'status' }))); w.ui.r.append(e); this.P = Object.fromEntries(['co', 'zo', 'av', 'ag', 'fl', 'ma'].map((k) => [k, e.querySelector('.' + k)])); this.kU = (x) => { if (x.code === 'Space' || x.code === 'Enter') this.sueltaT(); }; this.kB = () => this.sueltaT(); addEventListener('keyup', this.kU); addEventListener('blur', this.kB); }
  fin() { const c = this.S.coc; if (this.hu) { this.hu.remove(); this.hu = null; } if (this.kU) { removeEventListener('keyup', this.kU); removeEventListener('blur', this.kB); this.kU = null; } c.ritmo = 1; if (c.id) c.acaba(); c.auto = true; }

  /* ── Lumi: va a la cocina, cocina contigo, lo lleva a la mesa de la ventana y se lo come ── */
  sitioL(E, x) { const c = this.S.coc; if (x > 2900) return { k: 'suceso', p: [4.93, 0, -0.30], ang: PI / 2 }; return x > 2300 && x < 2805 && c.id ? 'banco' : null; }
  lumi(E, dt, t) { const c = this.S.coc; if (c.id) c.escena(dt, t); }
  async guion(A, mio) {
    const c = this.S.coc, R = RECETAS[this.re]; let ok = false; try { ok = await c.guisa(A, this.re, { auto: false, ped: 1, tope: 36e5, mio, di: `${R.di.replace(/^Hoy cocino yo: /, 'Hoy cocinamos a cuatro manos: ')}`, luego: async () => { this.acabado(); A.di(this.quema ? 'Bueno… ¡macarrones crujientes! 😅' : R.rico); if (A.evento) A.evento(this.quema ? 'alegria' : 'orgullo', 0.6); } }); } finally { if (mio()) this.J.acaba(); }
    if (ok === false && A.levantar) await A.levantar();
  }
  /** La receta está hecha: queda comérsela. */
  acabado() { this.listo = true; this.ver(false); const v = this.nota_(); this.dato('Paso', '¡Listo!'); this.dato('Mano', '⭐'.repeat(deSalir(v)) || '🐾'); this.pista('¡A la mesa! (Si tienes prisa, pulsa «Terminar» y verás cómo ha quedado.)'); [0, 2, 4, 7, 9].forEach((n, i) => this.nota(21 + n, 0.35, i * 0.09)); const p = guarda.lee(CAJA, {}) || {}; if (!(p[this.re] >= v)) { this.mejora = p[this.re] != null; p[this.re] = v; guarda.pon(CAJA, p); } }
  nota_() { return this.q.length ? Math.round((100 * this.q.reduce((a, x) => a + x.q, 0)) / this.q.length) : 0; }

  /* ── cada fotograma: el paso avanza lo que tú lo hagas avanzar ── */
  paso(dt, t) {
    const c = this.S.coc; this.dt = dt; if (!c.id) { if (!this.listo && this.t > 16 && !this.conLumi) { this.w.ui.aviso('Lumi está a otra cosa. Prueba dentro de un momento. 🍲'); this.J.acaba(true); } return; }
    if (this.iV !== c.i && c.fase !== 'fin') { if (this.iV == null) this.pista('Tú pones dos manos; Lumi, las otras dos.'); this.iV = c.i; this.dato('Paso', `${Math.min(c.i + 1, c.pasos.length)} de ${c.pasos.length}`); }
    if (c.fase !== 'hacer') { this.g = null; c.ritmo = 1; if (this.tOc && this.t > this.tOc) this.ver(false); return; }
    if (!this.g) this.nuevo(c); const g = this.g, V = c.verbo(), du = typeof V.dur === 'function' ? V.dur(c, g.x) : V.dur;
    if (g.f === 'antes') { c.ritmo = 1; c.k = Math.min(g.a, c.k + (dt / du) * 1.25); if (c.k >= g.a) this.toca_(); } else if (g.f === 'mano') this.mano(dt, t, c, g, du); else { c.ritmo = mez(c.ritmo, 1, 1 - Math.exp(-dt * 6)); c.k = Math.min(1, c.k + (dt / du) * (g.r || 1.3)); }
    if (this.tOc && this.t > this.tOc) this.ver(false);
  }
  nuevo(c) { const [v, x] = c.paso_(), G = GES[v], g = typeof G === 'function' ? G(x) : G; this.g = { ...g, v, x, i: c.i, f: 'antes', p: 0, m: 0, mal: 0, tg: 0, em: false, on: false, om: 0, gi: 0, bar: 0, n0: 0, vel: 0, res: [0, 0], ac: 0, br: 0, tq: 0 }; }
  /** Te toca: sale el dibujo del gesto. */
  toca_() { const g = this.g, P = this.P; g.f = 'mano'; if (g.g === 'momento' || g.g === 'horno') g.em = true; this.tOc = 0; this.hu.className = g.g; this.hu.style.setProperty('--dx', (g.d ? g.d[0] : 0) * 26 + 'px'); this.hu.style.setProperty('--dy', (g.d ? g.d[1] : 0) * 26 + 'px'); P.fl.setAttribute('d', FLE[g.g] || (g.d ? `M${-30 * g.d[0]} ${-30 * g.d[1] - 0.1}L${30 * g.d[0]} ${30 * g.d[1]}M${30 * g.d[0]} ${30 * g.d[1]}l${-9 * g.d[0] - 7 * g.d[1]} ${-9 * g.d[1] - 7 * g.d[0]}M${30 * g.d[0]} ${30 * g.d[1]}l${-9 * g.d[0] + 7 * g.d[1]} ${-9 * g.d[1] + 7 * g.d[0]}` : '')); const z = g.g === 'momento' ? [0.44, 0.56] : g.z; P.zo.style.display = z ? '' : 'none'; if (z) { P.zo.setAttribute('stroke-dasharray', `${(z[1] - z[0]) * 100} 100`); P.zo.setAttribute('stroke-dashoffset', `${-z[0] * 100}`); } P.ag.style.display = z ? '' : 'none'; P.av.style.display = g.g === 'momento' ? 'none' : ''; P.co.style.display = g.c ? '' : 'none'; P.co.setAttribute('r', 46); this.letra(g.t); this.pinta_(0, 0); this.ver(true); if (this.ab && g.g === 'manten') { g.on = g.em = true; } this.dice = 0; }
  ver(v) { if (!this.hu || this.vis === v) return; this.vis = v; this.hu.classList.toggle('va', !v); if (!v) this.tOc = 0; }
  letra(t) { if (this.tx && this.le !== t) { this.le = t; this.tx.textContent = t; } }
  pinta_(p, f) { const P = this.P, a = Math.round(lim(p) * 200) / 2; if (this.pA !== a) { this.pA = a; P.av.setAttribute('stroke-dasharray', `${a} 100`); } P.ag.setAttribute('transform', `rotate(${(f * 360).toFixed(1)})`); }

  /** Mandas tú. Aquí se convierte el gesto en avance. */
  mano(dt, t, c, g, du) {
    const K = (p) => mez(g.a, g.b, lim(p)); if (g.em) g.tg += dt; const om = g.bar / Math.max(dt, 1e-3); g.bar = 0; g.om += (om - g.om) * (1 - Math.exp(-dt * 5)); g.vel *= Math.exp(-dt * 6);
    /* con el teclado: la barra mantenida lo hace a un paso tranquilo */
    if (this.esp && /^(frota|gira|tira)$/.test(g.g)) { g.em = true; g.m += dt / (this.par(g) * 1.7); g.vel = 0.9; if (g.g === 'gira') { g.om = 6.5; if (g.w) c.tt += (dt * 6.5) / g.w; } }
    if (g.g === 'frota' || g.g === 'gira' || g.g === 'tira') {
      g.p += (Math.min(1, g.m) - g.p) * (1 - Math.exp(-dt * 13)); if (g.m >= 1 && g.p > 0.985) g.p = 1; c.k = Math.max(c.k, K(g.p)); this.pinta_(g.p, 0);
      if (g.w) { if (g.ang != null && !this.esp) { const d = vuelta(g.ang - c.tt * g.w); c.tt += lim(d * (1 - Math.exp(-dt * 18)), -0.7, 0.7) / g.w; } c.ritmo = 0; } else c.ritmo = lim(g.vel * 1.25, 0, 1.9);
      if (g.lento && g.om > 13 && (g.br += dt) > 0.16) { g.br = -0.35; g.mal += 0.14; c.chapuz(1.2); this.letra('💦 ¡Que salpica! Más despacio…'); this.dice = this.t + 1.3; }
      if (g.brio && g.em) { if (g.om < 6 && g.tg > 1.2) { g.br += dt; if (g.br > 0.9) { g.br = 0; g.mal += 0.06; this.letra('💨 ¡Más brío, más brío!'); this.dice = this.t + 1.1; } } else g.br = 0; }
      if (g.arde) this.arde(dt, c, g); if (g.f !== 'mano') return; if (this.dice && this.t > this.dice) { this.dice = 0; this.letra(g.t); }
      if (g.p >= 1) this.bien(this.porTiempo(g));
    } else if (g.g === 'golpe') {
      g.p = Math.min(g.m, g.p + dt / (g.s || 0.17) / g.n); c.k = Math.max(c.k, K(g.p)); this.pinta_(g.n0 / g.n, 0); c.ritmo = 1; if (g.c) { const u = g.ul == null ? 1 : ((g.tg - g.ul) / g.c) % 1; this.P.co.setAttribute('r', (g.ul == null ? 46 : 47 + 21 * (1 - u)).toFixed(1)); }
      if (g.p >= 0.999) this.bien(g.c ? 0.30 + 0.70 * (g.ac / g.n) : this.porTiempo(g));
    } else if (g.g === 'manten') {
      if (g.on) { g.p += dt / g.s; c.k = Math.max(c.k, K(g.p)); if (g.p >= 1) { g.on = false; this.letra('¡Que se sale! 😅'); this.S.gota && c.chapuz(0.9); this.bien(0.34); return; } } c.ritmo = 1; this.pinta_(g.p, g.p);
    } else if (g.g === 'momento') { const f = S(g.tg * 2.5); g.fi = f; c.ritmo = 1; c.k = g.a + 0.10 * (0.5 - 0.5 * Math.cos(g.tg * 5)); this.pinta_(0, 0.5 + 0.36 * f); } else if (g.g === 'horno') { c.ritmo = 1; c.k = Math.min(g.b, c.k + (dt / du) * 0.92); g.p = (c.k - g.a) / (g.b - g.a); this.pinta_(g.p, g.p); if (this.dice && this.t > this.dice) { this.dice = 0; this.letra(g.t); } if (g.p >= 0.999) { this.letra('🔥 ¡Por los pelos! Un minuto más y chicharrón.'); g.r = 2.2; this.bien(0.36, true); } }
  }
  par(g) { return g.g === 'frota' ? g.n * 0.34 : g.g === 'gira' ? g.n * (g.brio ? 0.52 : 0.80) : g.g === 'tira' ? 1.2 : g.n * (g.s || 0.3) * 1.5 + 0.6; }
  porTiempo(g) { return lim(1.2 - 0.32 * (g.tg / this.par(g) - 1), 0.36, 1) - g.mal; }
  /** La salsa que se queda quieta avisa con humo… y luego arde. */
  arde(dt, c, g) { if (g.tg < 0.1 && !g.em) { g.tq += dt * 0.55; } else if (g.om < 1.6 && !this.esp) g.tq += dt; else g.tq = Math.max(0, g.tq - dt * 1.6); if (g.tq > 1.5) { c.humo_([5.54, 0.99, -0.06], dt * 26 * (g.tq - 1.2), 1.2, [0.35, 0.32, 0.32]); if (!this.dice) { this.letra('🔥 ¡Se pega, se pega! ¡Muévela!'); this.dice = this.t + 0.8; } g.mal = Math.min(0.4, g.mal + dt * 0.10); } if (g.tq > 4.2) { this.quema = c.quema = true; c.k = Math.max(c.k, 0.55); g.r = 0.95; this.letra('🔥 ¡¡Fuego!! Pues… crujientes.'); this.bien(0.12, true); } }

  /** Paso terminado: cómo ha salido, con sus estrellas y su nota de arpa. */
  bien(q, calla) {
    const g = this.g, c = this.S.coc; q = lim(q, 0.1, 1); const e = estr(q); g.f = 'luego'; this.q.push({ q, v: g.v, x: g.x }); if (!calla) this.letra(`${pick(DICE[e - 1])} ${'⭐'.repeat(e)}`); this.hu.classList.add('ya', 'e' + e); this.pinta_(1, 0); this.tOc = this.t + (calla ? 2.0 : 1.05); const i = this.q.length; this.nota(14 + ESC[i % 7] + 7 * Math.floor(i / 7), 0.30); if (e === 3) { this.nota(18 + ESC[i % 7], 0.24, 0.08); this.w.chispas(mas(this.lugar(c), [0, 1, 0], 0.10), [1, 0.86, 0.42], 9, 0.5); } this.n = this.nota_(); this.dato('Mano', `${this.n}`); c.ritmo = 1;
  }
  lugar(c) { const e = c.destino(); return e === 'olla' ? [5.45, 1.10, 0.30] : e === 'sarten' ? [5.45, 1.06, -0.06] : e === 'pila' ? [5.45, 1.04, 0.84] : e === 'plato' ? [5.42, 1.03, 0.58] : /^(horno|mira)$/.test(e) ? [5.25, 0.55, 0.12] : [5.42, 1.05, -0.54]; }

  /* ── tus manos ── */
  xy(p) { const c = this.w.c; return [(p[0] * c.clientWidth) / Math.max(1, c.clientHeight), p[1]]; }
  baja(p) { const c = this.S.coc; if (!c.id || (c.fase !== 'hacer' && c.fase !== 'ir')) return false; this.ab = true; this.u = this.xy(p); this.pulsa(); return true; }
  arrastra(p) { if (!this.ab) return; const q = this.xy(p), d = [q[0] - this.u[0], q[1] - this.u[1]]; this.u = q; const L = Math.hypot(d[0], d[1]); if (L > 1e-5) this.roza(d, L, p); }
  sube() { if (!this.ab) return; this.ab = false; const g = this.g; if (g) { g.res = [0, 0]; g.a0 = null; g.P0 = null; } if (!this.esp) this.suelta(); }
  /** Un toque: un corte, una pizca, ¡la voltereta!, abrir la jarra… */
  pulsa() {
    const g = this.g, c = this.S.coc; if (!g || g.f !== 'mano') return;
    if (g.g === 'golpe') { if (g.n0 >= g.n || (g.s && g.m - g.p > 0.35 / g.n)) return; g.em = true; const d = g.ul == null || !g.c ? 0 : Math.abs(g.tg - g.ul - g.c), a = !g.c || g.ul == null ? 1 : d < 0.12 ? 1 : d < 0.22 ? 0.7 : 0.25; g.ac += a; g.ul = g.tg; g.n0++; g.m = g.n0 / g.n; this.nota(14 + ESC[g.n0 % 9], 0.22 + 0.12 * a); this.hu.classList.remove('pum'); void this.hu.offsetWidth; this.hu.classList.add('pum'); if (g.c && g.n0 > 1 && a === 1) this.w.chispas(this.lugar(c), [1, 0.9, 0.55], 3, 0.35); } else if (g.g === 'manten') { g.on = g.em = true; } else if (g.g === 'momento') { const a = Math.abs(g.fi || 0), q = a < 0.17 ? 1 : a < 0.36 ? 0.74 : a < 0.62 ? 0.5 : 0.28; g.r = 1.05; this.bien(q); if (q < 0.4) this.letra('¡Uy! Ha caído de canto… pero ha caído. ⭐'); } else if (g.g === 'horno') { if (this.t < (g.br || 0)) return; const [z0, z1] = g.z; if (g.p < z0 - 0.14) { g.br = this.t + 0.7; g.mal += 0.08; this.letra(g.p < 0.35 ? '🙈 ¡Si todavía está blanco!' : '⏳ Un poquito más…'); this.dice = this.t + 1.2; return; } const q = g.p < z0 ? 0.72 : g.p <= z1 ? 1 : 0.66; g.r = 2.4; this.bien(q - g.mal); }
  }
  suelta() { const g = this.g; if (!g || g.f !== 'mano' || g.g !== 'manten' || !g.on) return; g.on = false; if (g.p < 0.24) { this.letra('✊ Un poquito más: mantén pulsado'); return; } const [a, b] = g.z, d = g.p < a ? a - g.p : g.p > b ? g.p - b : 0; if (g.p < a - 0.02) this.poco = true; this.bien(d ? 0.80 - d * 2.4 : 1); }
  /** El dedo se mueve: frotar cuenta el camino, girar cuenta las vueltas y arrastrar, lo que avances. */
  roza(d, L, p) {
    const g = this.g; if (!g || g.f !== 'mano') return; g.vel = Math.min(2.2, g.vel + L * 5);
    if (g.g === 'frota') { g.em = true; g.m += L / (g.n * 0.20); } else if (g.g === 'tira') { g.em = true; g.ac = Math.max(0, g.ac + d[0] * g.d[0] + d[1] * g.d[1]); g.m = Math.max(g.m, g.ac / g.l); } else if (g.g === 'gira') {
      const r = (g.res = [g.res[0] + d[0], g.res[1] + d[1]]); if (Math.hypot(r[0], r[1]) < 0.011) return; const a = Math.atan2(r[1], r[0]); if (g.a0 != null) { const da = vuelta(a - g.a0); if (Math.abs(da) < 1.9) { g.em = true; const q = Math.abs(da); g.bar += q; g.m += (q / (TAU * g.n)) * (g.brio ? lim(0.45 + g.om / 14, 0.45, 1.15) : 1); } } g.a0 = a; g.res = [0, 0];
      /* y la cuchara va adonde va tu dedo: se mira hacia dónde se mueve sobre la encimera y hacia qué lado gira */
      if (g.w) { const P = this.plano([0, 1.05, 0], [0, 1, 0], p); if (P && g.P0) { const x = P[0] - g.P0[0], z = P[2] - g.P0[2]; if (Math.hypot(x, z) > 0.002) { const s = Math.atan2(z, x); if (g.s0 != null) g.gi = g.gi * 0.85 + lim(vuelta(s - g.s0), -1, 1) * 0.15; g.s0 = s; g.ang = s - (g.gi < 0 ? -1 : 1) * PI / 2; } } if (P) g.P0 = P; }
    }
  }
  /* ── y con el teclado ── */
  tecla(e) {
    const g = this.g, c = this.S.coc; if (e.code === 'Space' || e.code === 'Enter') { if (!c.id || this.listo) return false; if (!e.repeat) { this.esp = true; this.pulsa(); } return true; }
    const F = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code]; if (!F) return false; if (!g || g.f !== 'mano' || e.repeat) return true; g.em = true; const u = g.fl; g.fl = F; g.vel = Math.min(2.2, g.vel + 0.8);
    if (g.g === 'frota') { if (!u || u[0] !== F[0] || u[1] !== F[1]) g.m += 0.75 / g.n; } else if (g.g === 'tira') { if (F[0] * g.d[0] + F[1] * g.d[1] > 0) g.m += 0.26; } else if (g.g === 'gira') { if (u && u[0] * F[0] + u[1] * F[1] === 0) { g.m += 0.25 / g.n; g.bar += PI / 2; g.ang = Math.atan2(F[1], F[0]); } } else this.pulsa(); return true;
  }
  sueltaT() { if (!this.esp) return; this.esp = false; if (!this.ab) this.suelta(); }

  final() {
    if (!this.listo) return null; const v = this.nota_(), e = Math.min(this.quema ? 2 : 3, deSalir(v)), R = RECETAS[this.re], per = this.q.filter((x) => estr(x.q) === 3), peor = this.q.reduce((a, x) => (x.q < a.q ? x : a), this.q[0]), n = (x) => { const [i, t] = nom([x.v, x.x]); return `${i} ${t}`; };
    return { marca: v, estrellas: e, titulo: this.quema ? 'Crujiente, dicen que se llama' : ['Michi ha pedido atún', 'Hecho con mucho cariño', 'Repetirían los dos', '¡De chuparse las patas!'][e], texto: this.quema ? 'La salsa ha salido en llamas y Lumi se los ha comido igual. Dice que el carbón «le da profundidad».' : e === 3 ? `${R.n} a cuatro manos. Lumi ha apuntado vuestro truco en la libreta, y al lado ha dibujado cuatro manos y una pata.` : e === 2 ? `${R.n} para dos… y para Michi, que «solo iba a olerlo».` : 'Las recetas buenas salen torcidas las primeras veces. Las de la libreta también empezaron así.', lista: [`${v} de 100 en buena mano`, per.length ? `${per.length} de ${this.q.length} pasos perfectos` : '', peor && estr(peor.q) < 3 ? `Para repasar: ${n(peor)}` : '', R.sabe || ''] };
  }
}

export const FOGON = {
  cocina: {
    i: '🍲', n: 'Receta para cuatro manos', d: 'Cocina con Lumi, gesto a gesto', h: 'En la libreta de recetas de la casa hay una nota en el margen: «Para cuatro manos». Lumi tiene dos. Michi tiene patas y, además, solo opina. Así que faltaban dos… y han aparecido las tuyas. ¿Qué cocinamos?',
    c: ['👆 Cada paso tiene su gesto: frotar, dar vueltas, cortar al compás, mantener pulsado, arrastrar. El dibujo de abajo te dice cuál toca.', '⌨️ Con teclado: la barra espaciadora (pulsar o mantener) y las flechas.', '🔥 La salsa hay que moverla. De verdad.'], de: Fogon, marca: (v) => `${v} de 100`, cuenta: true,
    elige: () => { const p = guarda.lee(CAJA, {}) || {}; return ORDEN.map((k) => [`${RECETAS[k].i} ${RECETAS[k].n}${p[k] != null ? ' ' + '⭐'.repeat(deSalir(p[k])) : ''}`, k]); },
  },
};
