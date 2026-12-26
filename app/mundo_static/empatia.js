/* Spec 065 · La casa te acompaña. Si TÚ enciendes la cámara (spec 063), Lumi y Michi responden a tu cara con el cuerpo: devuelven la sonrisa, se les pega el
 * bostezo, te esperan si te vas. La luz se entibia cuando te cansas y la pantalla hace de ventana: si te asomas, la casa se ve desde otro lado.
 * Aquí no llega ninguna imagen, solo lo que cree el modelo de semblante y dónde está tu cabeza (tres números que no se guardan). Sin cámara, este fichero solo
 * aporta tres cosas que se pueden pedir siempre: estirar, respirar con las luces y un cuento. */
import { TAU, lim, mez, suave, sum, euler, Muelle } from './mates.js';
import * as F from './formas.js';
import { GESTOS } from './lumi.js';
import { graficos } from './mundo.js';
import { CUENTOS, MICHI_C, ESC_CU, FIG_CU } from './cuentos.js';

const PI = Math.PI, S = Math.sin, C = Math.cos, O3 = [0, 0, 0], U1 = [0, 0, 0, 1], pick = (a) => a[Math.floor(Math.random() * a.length)], ya = (E) => E.V.aqui === 'suceso' && !E.U.ruta.length;
const AQUI = [0.12, 0, 0.62], sit = (p, ang, a) => ({ k: 'suceso', p, ang, a });

Object.assign(GESTOS, {
  nube: { s: 99, cara: 'contento', f: (u) => { const a = S(u * 1.5), b = lim(u * 1.5); return { mD: [-0.23, 0.70 + (0.44 + 0.05 * a) * b, 0.05], mI: [0.23, 0.70 + (0.44 - 0.05 * a) * b, 0.05], pD: [-1, 0, -0.2], pI: [1, 0, -0.2], gD: euler(0, 0, 0.3), gI: euler(0, 0, -0.3), torso: [-0.10 * b, 0, 0.05 * a], cab: [-0.24 * b, 0, 0.04 * a], sq: 1 + 0.03 * b }; } },
  junco: { s: 99, cara: 'contento', f: (u) => { const a = S(u * 1.1); return { mD: [-0.22 + 0.10 * a, 1.11 - 0.10 * Math.max(0, -a), 0.06], mI: [0.22 + 0.10 * a, 1.11 - 0.10 * Math.max(0, a), 0.06], pD: [-1, 0.2, 0], pI: [1, 0.2, 0], torso: [0, 0, -0.32 * a], cab: [0, 0, -0.12 * a], cadera: [-0.045 * a, 0, 0] }; } },
  hombros: { s: 99, cara: 'concentra', f: (u) => { const k = 0.5 - 0.5 * C(u * 2.1); return { mD: [-0.19, 0.46 + 0.08 * k, 0.02], mI: [0.19, 0.46 + 0.08 * k, 0.02], pD: [-1, 0, -0.4], pI: [1, 0, -0.4], torso: [-0.02 * k, 0, 0], cab: [0.07 * k, 0, 0], sq: 1 + 0.022 * k }; } },
  cuello: { s: 99, cara: 'contento', f: (u) => { const a = S(u * 0.95); return { mD: [-0.155, 0.565, 0.055], mI: [0.155, 0.565, 0.055], pD: [-1, 0, -0.5], pI: [1, 0, -0.5], gD: euler(-0.6, 0.5, 0.6), gI: euler(-0.6, -0.5, -0.6), cab: [0.05, 0.66 * a, 0.06 * a] }; } },
  otea: { s: 3.2, cara: 'curioso', f: (u) => ({ mD: [-0.088, 1.105, 0.215], gD: euler(-0.2, 0.2, 1.45), pD: [-1, 0.2, 0], torso: [0.06, 0.05 * S(u * 0.7), 0], cab: [-0.04, 0.24 * S(u * 1.1), 0] }) },
  respira: { s: 99, cara: 'carino', f: (u, L) => { const k = L.aire ?? 0.3; return { mD: [-0.15 - 0.07 * k, 0.45 + 0.24 * k, 0.20 - 0.03 * k], mI: [0.15 + 0.07 * k, 0.45 + 0.24 * k, 0.20 - 0.03 * k], pD: [-1, -0.3, 0], pI: [1, -0.3, 0], gD: euler(-1.4 + k, 0, 0.5), gI: euler(-1.4 + k, 0, -0.5), torso: [0.05 - 0.08 * k, 0, 0], cab: [0.08 - 0.12 * k, 0, 0], sq: 1 + 0.028 * k }; } },
});

/* quince luces para respirar y el puf donde se sienta Lumi, hecho de retales */
const RETAL = ['#ff8a5c', '#ffd15c', '#5fc99a', '#4a9cf0', '#a071e0', '#ff7aa8', '#ffd15c', '#4a9cf0'], PUF = [[0.05, 0.262], [0.16, 0.258], [0.235, 0.238], [0.290, 0.190], [0.308, 0.128], [0.292, 0.062], [0.250, 0.014], [0.20, 0]];
export const FIG_E = { aliento: ['suceso', 16, (q) => { for (let i = 0; i < 15; i++) q(i)(F.esfera(1, { n: 12, m: 8 }), O3, 'luz', '#ffe2a0'); const p = q(15), g = TAU / 8; for (let i = 0; i < 8; i++) { p(F.torno([...PUF].reverse(), { n: 6, de: i * g, a: (i + 1) * g }), O3, 'tela', RETAL[i]); p(F.tubo(PUF.map(([r_, y]) => [C(i * g) * (r_ + 0.002), y + 0.001, S(i * g) * (r_ + 0.002)]), 0.0045, { n: 6 }), O3, 'tela', '#fff2d8'); } p(F.esfera(0.052, { n: 14, m: 8 }), [0, 0.250, 0], 'tela', '#fff2d8', { s: [1, 0.4, 1] }); }], ...FIG_CU };

export const ESC_E = {
  ...ESC_CU,
  estirar: {
    L: () => sit(AQUI, 0.06, [0.3, 1.1, 4]),
    paso(E, dt) {
      const e = E.e, U = E.U, B = E.B, w = E.w; if (!ya(E)) return; E.and.cam([0.10, 0.74, 0.62], 2.25, 0.05, 0.05); const P = [null, 'nube', 'junco', 'hombros', 'cuello', 'otea', 'respira'][e.f || 0];
      if (P) E.oficio(P); E.ang(P === 'otea' ? PI - 0.3 : 0.06); if (P === 'respira') { e.r = (e.r || 0) + dt; U.aire = 0.5 - 0.5 * C(e.r * TAU / 6.5); }
      if (E.V.mandaB && !B.ruta.length) { const po = P === 'nube' || P === 'junco' ? 'estira' : P === 'respira' ? 'echado' : 'sentado'; if (po !== e.po) { e.po = po; B.ponte(po); } }
      if (P === 'nube' && !w.quieto && Math.random() < dt * 7) { const m = Math.random() < 0.5 ? U.palma('D') : U.palma('I'); w.motas.suelta({ p: sum(m.p, [0, 0.05, 0]), v: [(Math.random() - 0.5) * 0.1, 0.05, 0.02], c: [1, 1, 1], s: 0.030, vida: 1.5, f: 0.35, crece: 0.02, roza: 1 }); }
    },
    fin(E) { E.U.aire = undefined; },
  },
  respirar: {
    L: () => sit(AQUI, 0.06, [0.3, 0.9, 4]),
    paso(E, dt, t) {
      const e = E.e, U = E.U; if (!ya(E)) return; E.and.cam([0.10, 0.50, 0.62], 2.45, 0.03, 0.09, 1.3); if (!e.sen) { e.sen = true; U.sienta({ p: [AQUI[0], 0.245, AQUI[2]], ang: 0.06, pies: 0.36 }); } E.p(E.N0, 'aliento', 15, [AQUI[0], 0.012, AQUI[2] - 0.03]);
      if (e.va) e.r = (e.r || 0) + dt; const q = (e.r || 0) % 11, k = !e.va ? 0 : q < 4 ? suave(0, 4, q) : q < 5.2 ? 1 : 1 - suave(5.2, 11, q), v = (e.v = mez(e.v || 0, e.adios ? 0 : 1, 1 - Math.exp(-dt * 1.4))); U.aire = 0.15 + 0.85 * k; E.oficio('respira'); E.caL = e.va && !e.adios ? 'duerme' : 'carino';
      E.emp.tono = { sat: 1, exp: 1 - 0.42 * v, vin: 0.30 * v, som: [1 + 0.05 * v, 1 - 0.02 * v, 1 - 0.10 * v] }; E.foco('aire', sum(AQUI, [0.1, 0.85, 1.15]), 2.8, [1, 0.78, 0.46], (0.22 + 0.60 * k) * v); E.foco('aire2', sum(AQUI, [0, 1.0, -0.75]), 2.4, [1, 0.66, 0.34], (0.35 + 0.9 * k) * v);
      for (let i = 0; i < 15; i++) { const a = i / 15 * TAU + t * 0.13, R = 0.40 + 0.52 * k, p = sum(AQUI, [C(a) * R, 0.44 + 0.34 * k + 0.05 * S(a * 3 + t * 0.9), 0.06 + S(a) * R * 0.62]); E.p(E.N0, 'aliento', i, p, U1, (0.010 + 0.016 * k) * v + 0.0001, 0.5 + 0.9 * k); if (q > 5.2 && q < 9 && !E.w.quieto && Math.random() < dt * 0.6) E.w.motas.suelta({ p, v: [C(a) * 0.10, 0.10, S(a) * 0.08], c: [1, 0.82, 0.45], s: 0.010, vida: 2.2, f: 0.8, roza: 0.8 }); }
    },
    fin(E) { E.U.aire = undefined; E.U.levanta(); E.emp.tono = null; },
  },
};

const ORDENES = [['estirar', /\b(estira conmigo|estiremos|estirar(nos|me)?( juntos| un (rato|poco|momento))?$|vamos a estirar|a estirar|estiramientos?)\b/], ['respirar', /\b(respira conmigo|respiremos|vamos a respirar|a respirar|respirar (juntos|contigo|un (rato|poco|momento))|ejercicios? de respiracion|necesito (calma|calmarme|respirar))\b/], ['cuento', /\b(cuentame|cuentanos|leeme|contar?)( otro| un| algun)? cuento\b|^(un |otro )?cuento$/]];

const DICE = {
  gusto: ['Esa sonrisa me la guardo. 💙', '¡Te he visto! 😄', 'Así da gusto. Sigue, sigue. 😊'], cansancio: ['Me lo has pegado… 🥱', 'Yo también. ¿Bajamos un poco la luz? 🥱', 'Si quieres, paramos un rato. La isla no se va. 🌙'],
  duda: ['Esa ceja la conozco. Pregúntame lo que sea. 🤔', 'Si algo no cuadra, lo miramos juntos. 🔎'], lejos: ['¿Qué hay por ahí? ¿Es más bonito que esto? 👀', 'Te guardo el sitio. Tranquilo todo. 🙂'],
  nadie: ['¿Hola? ¿Hay alguien? 👀', 'Se ha ido. Bueno. Cuido yo de la casa. 🏠'], vuelta: ['¡Has vuelto! 👋', 'Te he guardado el sitio. Y calentito. 💙'], centrado: ['Tú a lo tuyo. Yo estudio aquí, calladito. 🤫'],
};

export class Empatia {
  constructor(Su) {
    this.S = Su; this.V = Su.V; this.w = Su.w; this.tono = null; this.luz = null; this.on = false; this.e = ''; this.t0 = 0; this.ult = {}; this.fuera = 0; this.b = null; this.obj = null; this.tO = -9; this.as = new Muelle([0, 0, 0], 1.3, 1); this.k = [0, 0]; this.ver = 0; Su.ut.apunta(FIG_E);
    addEventListener('lumi:acompana', (e) => { if (e.detail) this.abre(); else this.cierra(); });
  }

  /* ── con la cámara encendida ── */
  abre() {
    const A = window.LumiAcompana, V = this.V, ui = this.w.ui; if (!A || this.suelta) return; this.on = true; this.b = null; this.fuera = 0; this.e = ''; this.suelta = A.escucha((r) => { try { this.lee(r); } catch (x) { console.error('[empatia]', x); } });
    const pregunta = (t) => () => { V.di(t); ui.inp && ui.inp.focus(); }; A.hace({ estira: () => V.habla('vamos a estirar', true), pausa: () => V.habla('respira conmigo', true), leer: () => V.habla('cuéntame un cuento', true), reto: () => V.habla('pregúntame', true), otra: pregunta('A ver, por partes. Dime con tus palabras qué no cuadra y lo busco en tus clases. 📚'), ejemplo: pregunta('Dime de qué y te pongo un ejemplo de los de casa. 🏡') });
  }
  cierra() { this.on = false; if (this.suelta) this.suelta(); this.suelta = null; this.obj = null; this.r = null; this.e = ''; this.fuera = 0; }
  /** ¿Puede Lumi dejar lo que hace para mirarte? Ni en mitad de un juego, ni de una escena, ni dormido. */
  libre() { const V = this.V, w = this.w, E = V.E; return !!E && !E.hecho() && E.enCasa() && !E.durmiendo() && E.fase() === 'waiting' && !V.yendo && !(w.juegos && w.juegos.act) && !(w.ui && w.ui.abierta) && !this.S.tiene(this.S.id); }
  una(k, s, t) { if (t - (this.ult[k] ?? -1e9) < s) return false; this.ult[k] = t; return true; }
  lee(r) {
    const t = performance.now() / 1000, V = this.V, U = this.w.L, B = this.w.B, w = this.w; this.r = r; this.cabeza(r.cara, t); if (r.midiendo < 1) return; const e = r.estado; if (e !== this.e) { this.e = e; this.t0 = t; } const d = t - this.t0, di = (k, p = 1) => { if (Math.random() < p) V.di(pick(DICE[k])); };
    if (this.fuera && e !== 'noveo' && d > 0.8) { const m = t - this.fuera; this.fuera = 0; if (this.libre() && m > 5) { this.ver = 5; U.gesto('saluda'); w.corazones(U.coronilla(), 5); m > 150 ? V.di(`Has estado fuera ${Math.round(m / 60)} minutos. Te he guardado el sitio. 💙`) : di('vuelta'); return; } }
    if (!this.libre()) return;
    if (e === 'noveo') { if (d > 7 && !this.fuera) { this.fuera = this.t0; if (this.una('nadie', 60, t)) { U.gesto('otea'); di('nadie'); if (Math.random() < 0.5) setTimeout(() => this.on && this.fuera && this.V.LV && this.V.LV.escena.michi('Mejor. Más sitio.', 3000), 4200); } } }
    else if (e === 'gusto' && d > 1.2 && this.una('gusto', 50, t)) { this.ver = 4.5; U.gesto(pick(['corazon', 'risa', 'celebra'])); w.corazones(U.coronilla(), 6); if (!B.ruta.length) w.corazones(B.coronilla(), 2); di('gusto', 0.6); }
    else if (e === 'cansancio' && d > 3 && this.una('cansancio', 80, t)) { this.ver = 5.5; U.gesto('bosteza'); setTimeout(() => { if (this.on && !V.mandaB && B.cosa.ver && !B.ruta.length) B.maulla(0.7); }, 2300); di('cansancio', 0.7); }
    else if (e === 'duda' && d > 5 && this.una('duda', 75, t)) { this.ver = 5.5; U.gesto('piensa'); di('duda', 0.8); }
    else if (e === 'lejos' && d > 12 && this.una('lejos', 120, t)) { this.ver = 4.5; U.gesto('otea'); di('lejos', 0.7); }
    else if (e === 'centrado' && r.dura > 60000 && w.noche < 0.5 && this.una('centrado', 900, t)) { V.di(DICE.centrado[0]); setTimeout(() => { if (this.on && this.libre()) V.habla('estudia', true); }, 2600); }
  }
  /** La pantalla como una ventana: si te asomas a un lado, la casa se ve desde ese lado. El centro se acostumbra a tu postura. */
  cabeza(c, t) { if (!c || !graficos().ventana) { this.obj = null; return; } const b = this.b || (this.b = { ...c }); for (const k of ['x', 'y', 's']) b[k] += (c[k] - b[k]) * 0.012; this.obj = [lim((b.x - c.x) * 5.5, -1, 1), lim((b.y - c.y) * 5.5, -1, 1), lim((c.s / b.s - 1) * 2.6, -1, 1)]; this.tO = t; }

  /* ── cada fotograma ── */
  paso(dt) {
    const w = this.w, vale = this.obj && !w.quieto && performance.now() / 1000 - this.tO < 1.5 && !(w.juegos && w.juegos.act), a = this.as.paso(dt, vale ? this.obj : [0, 0, 0]); w.asoma = Math.abs(a[0]) + Math.abs(a[1]) + Math.abs(a[2]) > 0.002 ? a : null;
    const V = this.V, p = w.L.p; if (this.ver > 0 && (this.ver -= dt) > 0 && !this.S.tiene(this.S.id)) { this.mio = true; V.plano = { p: [p[0] + 0.08, 0.80, p[2]], d: 2.35, yaw: 0.05, pit: 0.05, vel: 1.2, libre: true }; } else if (this.mio) { this.mio = false; this.ver = 0; if (!this.S.tiene(this.S.id)) V.plano = null; }
    const q = 1 - Math.exp(-dt * 0.7), e = this.on ? this.e : ''; this.k[0] = mez(this.k[0], e === 'cansancio' ? 1 : 0, q); this.k[1] = mez(this.k[1], e === 'gusto' ? 1 : 0, q); const [c, g] = this.k; this.luz = c + g > 0.01 ? { sat: 1 + 0.10 * g, exp: (1 - 0.18 * c) * (1 + 0.05 * g), vin: 0.14 * c, som: [1 + 0.06 * c + 0.03 * g, 1, 1 - 0.12 * c] } : null;
  }

  /* ── lo que se puede pedir siempre ── */
  injerta(LV) {
    const N = this, E = () => N.S.e, mi = (t, ms = 3200) => LV.escena && LV.escena.michi(t, ms), da = (a) => { if (!LV.CATALOGO.some((x) => x.id === a.id)) LV.CATALOGO.push({ opcional: true, fuera: 0, base: 0.07, aplica: () => {}, ...a }); }, llega = async (A, id) => { const v = await A.hasta(() => N.S.id === id && ya(N.S), 12000, 90); if ((A.pedido || N.on) && N.S.id === id) N.S.e.ped = 1; return v; }, calla = async (A) => { if (A.W.radio) { A.set({ radio: false }); await A.esperar(300); } }, dice = async (A, t, ms = 0) => { A.di(t); await A.esperar(Math.max(ms, 2150 + t.length * 55)); await A.hasta(() => !N.V.dichas.lumi, 7000, 120); }, duerme = () => !N.V.G || /dormir|caca/.test(N.V.G.estado);
    da({ id: 'estirar', nombre: 'Estirar un poco', icono: '🙆', horas: [[11, 13, 1], [16, 19, 1]], dur: 0.5, efectos: { energia: 16, diversion: 6, compania: 6 }, emo: { cansado: 2, aburrido: 1.3 },
      async guion(A) {
        await A.ir(1700); await llega(A, 'estirar'); N.S.and.gato([0.86, 0, 0.92], { ang: -0.15, prisa: 1.2, luego: 'sentado' }); await dice(A, pick(['Hora de estirar. Me enseñó Michi, que lleva siete mil años y no se ha roto nunca. 🙆', 'En pie, si puedes. Y si no, sentado también vale. 🙆']));
        const P = [['Brazos arriba, como si fueras a coger una nube. ☁️', 6000], ['Ahora como un junco: a un lado… y al otro. 🌾', 6200], ['Los hombros a las orejas… y sueltos. Otra vez. 🙃', 5800], ['La cabeza, despacio, a un lado y al otro. 🐢', 6400], ['Y mira lo más lejos que puedas. Yo miro la isla del fondo. 🏝️', 5600], ['Coge aire… y suéltalo. Ya está. ¿Mejor? 😌', 6400]]; for (let i = 0; i < P.length; i++) { E().f = i + 1; await dice(A, P[i][0], P[i][1]); if (i === 1) { mi(duerme() ? 'Yo hago esto dormido. Literalmente.' : pick(['Aficionado. Observa.', 'Te falta cola. No es culpa tuya.'])); await A.esperar(2600); } } E().f = 0; await A.esperar(400);
      } });
    da({ id: 'respirar', nombre: 'Respirar con las luces', icono: '✨', horas: [[20, 24, 1.4]], dur: 0.6, efectos: { energia: 8, compania: 8 }, emo: { triste: 1.8, cansado: 1.5, enfado: 2 },
      async guion(A) {
        await calla(A); await A.ir(1700); await llega(A, 'respirar'); N.S.and.gato([0.80, 0, 0.80], { ang: -0.35, prisa: 1, luego: 'echado' }); await dice(A, pick(['Estas luces viven en el lapacho. De noche respiran, y por eso la isla duerme tan bien. ✨', 'Las llama Michi. Dice que son estrellas en prácticas. ✨'])); await dice(A, 'Ponte a gusto. Cuando se abran, coge aire. Cuando se cierren, suéltalo.'); E().va = 1; await A.esperar(11000); A.di('Otra vez. Sin prisa: nadie nos espera.'); await A.esperar(11000); A.di('Si se te va la cabeza a otra cosa, no pasa nada. Vuelve a las luces.'); await A.esperar(11000); A.di('Y la última.'); await A.esperar(11000); E().adios = 1; await dice(A, pick(['Ya. ¿Ves? El mundo ha seguido girando sin que hiciéramos nada. 💙', 'Listo. Guárdate un poco de esto para luego. 💙']));
      } });
    let ulC = -1; da({ id: 'cuento', nombre: 'Contar un cuento', icono: '📖', horas: [[20.5, 24, 1.2]], dur: 0.7, efectos: { compania: 14, diversion: 8 }, emo: { alegria: 1.2 }, limpiar: (A) => A.pose(null),
      async guion(A) {
        await calla(A); A.libro('#7a3fb0'); await A.sentar('sillon'); A.pose('sit', 'leer'); if (A.pedido) N.S.e.ped = 1; N.S.and.gato([2.55, 0, -0.95], { ang: 0.9, prisa: 1, luego: 'sentado' }); let i = Math.floor(Math.random() * CUENTOS.length); if (i === ulC) i = (i + 1) % CUENTOS.length; ulC = i; await dice(A, 'Cierra los ojos si quieres. Este se oye mejor así. 📖'); E().n = i; for (const [j, l] of CUENTOS[i].entries()) { E().l = j; await dice(A, l, 2300 + l.length * 62); } mi(MICHI_C[i]); await A.esperar(3000); E().fuera = 1; await A.esperar(1300); A.pose(null); await A.levantar();
      } });
    const od = LV.ordenDe; LV.ordenDe = (t) => { const n = LV.normDialogo ? LV.normDialogo(t) : String(t).toLowerCase(); if (n) for (const [id, re] of ORDENES) if (re.test(n)) return { id, texto: n }; return od(t); };
  }
  ideas() { const V = this.V; return [['🙆', 'Estirar juntos', 'medio minuto, y sienta bien', () => V.habla('vamos a estirar')], ['✨', 'Respirar con las luces', 'para cuando todo va deprisa', () => V.habla('respira conmigo')], ['📖', 'Que te cuente un cuento', 'de los de esta casa', () => V.habla('cuéntame un cuento')]]; }
}
