/* Spec 065 · Los juegos de la casita. Diez juegos, y cada uno es un trocito de la historia de Lumi y Michi.
 * Aquí está lo común: contar la historia, el marcador, las estrellas, las monedas, que Lumi juegue contigo y que al acabar todo vuelva a su sitio.
 * Se juegan con el ratón, con el dedo o con el teclado. Las marcas se guardan solo en este ordenador. */
import { lim } from './mates.js';
import { guarda } from './mundo.js';
import { trae } from './interfaz.js';
import { CASA, COSAS_J } from './partidas.js';
import { RECREO, COSAS_R } from './recreo.js';
import { CIELO, COSAS_K } from './cielo.js';
import { FOGON } from './fogon.js';

const JUEGOS = { ...FOGON, ...CASA, ...RECREO, ...CIELO }, LV = () => window.LumiVida;

/** Mientras se juega, Lumi hace lo que diga el juego: animar, bailar, sujetar el paraguas… */
export const ESC_J = { juego3d: { L: (x, E) => { const J = E.w.juegos.act, s = J && J.sitioL ? J.sitioL(E, x) : null; return s && (typeof s === 'string' ? s : { ...s, k: 'j_' + J.clave }); }, paso(E, dt, t) { const J = E.w.juegos.act; if (J && J.lumi) J.lumi(E, dt, t); } } };

export class Juegos {
  constructor(w) { this.w = w; this.act = null; this.n = 0; this.listas = false; this.LISTA = Object.entries(JUEGOS).map(([k, D]) => ({ k, i: D.i, n: D.n, d: D.d })); }
  records() { return guarda.lee('lumi.mundo.records', {}) || {}; }
  /** Tu mejor marca, contada con palabras (o nada, si aún no has jugado). */
  marca(k) { const r = this.records()[k]; return r == null || !JUEGOS[k] ? '' : JUEGOS[k].marca(r); }
  cosas() { if (this.listas) return; this.listas = true; const ut = this.w.vida.sucesos.ut; for (const c of [COSAS_J, COSAS_R, COSAS_K]) ut.apunta(c); }

  /** Cuenta la historia y, si quieres, empieza. op: lo que ya se haya elegido (la receta, la canción…). */
  async juega(k, op = null) {
    const w = this.w, D = JUEGOS[k], S = w.vida.sucesos, L = LV(); if (!D) return false; if (this.act) this.acaba(true); const n = ++this.n;
    if (L && L.escena && !L.escena.enCasa()) { w.ui.aviso(L.escena.fase() === 'vacia' ? 'Ahora mismo no hay nadie con quien jugar…' : 'Cuando acabéis de hablar, jugamos.'); return false; }
    if (S.coc.id) { w.ui.aviso('En cuanto acabe de cocinar, jugamos. 🍲'); return false; }
    w.ui.cierraTodo(); w.manos.deja(true); const r = this.marca(k), si = op != null || !D.elige ? [['¡A jugar!', true]] : D.elige(this);
    const v = await w.ui.cartel({ i: D.i, titulo: D.n, texto: D.h, lista: [...D.c, r ? `Tu mejor marca: ${r}` : ''].filter(Boolean), botones: [...si, ['Ahora no', null]] }); if (v == null || n !== this.n) return false;
    return this.empieza(k, op != null ? op : v === true ? null : v);
  }
  async empieza(k, op = null) {
    const w = this.w, D = JUEGOS[k], n = ++this.n; this.cosas(); if (this.act) this.acaba(true); w.son && w.son.enciende(); const J = new D.de(this, op); J.clave = k; J.ficha = D;
    if (J.monta) { let mal = null; try { await J.monta(); } catch (e) { mal = e; console.error('[juegos]', e); } if (mal || n !== this.n) { if (mal) w.ui.aviso('Este juego no ha podido empezar.'); J.fin(); J.recoge(); return false; } }
    this.act = J; this.espera(true); w.ui.marcador({ titulo: J.icono ? J.titulo : `${D.i} ${J.titulo || D.n}`, datos: J.datos, ayuda: J.ayuda, botones: J.botones || [] }); this.invita(J); if (J.sale) J.sale(); w.avisa('juego', k); w.c.focus({ preventScroll: true }); return true;
  }
  /** Lumi se apunta. Si está dormida o a otra cosa, el juego va igual sin ella. */
  invita(J, veces = 12) { const L = LV(), mio = () => this.act === J; if (!L || !L.escena || J.sola || !mio() || J.conLumi) return; /* si aún está recogiendo lo de antes, se le vuelve a preguntar */ if (veces > 0) setTimeout(() => this.invita(J, veces - 1), 350); try { J.conLumi = L.escena.lanzar({ id: 'juego3d', nombre: 'Jugar contigo', icono: J.ficha.i, sinPensar: true, soloEvento: true, puede: () => true, async guion(A) { if (J.guion) return J.guion(A, mio); await A.ir(1650); await A.hasta(() => !mio(), 36e5, 250); } }); } catch (e) { J.conLumi = false; } }

  paso(dt, t) { const J = this.act, w = this.w, q = J ? J.tenue : 1; w.tenue = Math.abs((w.tenue ?? 1) - q) < 0.004 ? q : (w.tenue ?? 1) + (q - (w.tenue ?? 1)) * (1 - Math.exp(-dt * 1.8)); if (!J) return; J.t += dt; for (const x of [...J.tim]) if (J.t >= x.t) { J.tim.delete(x); x.f(); if (this.act !== J) return; } if (J.gato) this.w.vida.mandaB = true; J.paso(dt, t); if (this.act === J) J.cierraCuadro(); }

  /** Mientras se juega, el reloj de la casa espera: ni se hace de noche ni se pone a llover a mitad. */
  espera(v) { const L = LV(), r = L && L.escena && L.escena.reloj; if (r && r.pausar) r.pausar(v, 'juego3d'); }

  /** Fin de la partida: recoge, cuenta cómo ha ido y reparte monedas. */
  acaba(calla = false) {
    const w = this.w, J = this.act; if (!J) return null; this.act = null; const R = calla ? null : J.final(); try { J.fin(); } catch (e) { console.error('[juegos]', e); } J.recoge(); this.espera(false); w.vida.mandaB = false; w.cam.libre = false; w.ui.marcador(null); w.zona('casa'); if (R) this.cierra(J, R); return R;
  }
  async cierra(J, R) {
    const w = this.w, D = J.ficha, k = J.clave, r = this.records(), a = r[k], nuevo = R.marca > 0 && (a == null || (D.menos ? R.marca < a : R.marca > a)), e = lim(Math.round(R.estrellas || 0), 0, 3), n = ++this.n; if (nuevo) { r[k] = R.marca; guarda.pon('lumi.mundo.records', r); }
    const m = e ? e * 2 + (nuevo && a != null ? 2 : 0) : 0; if (m) trae('/juegos/juegos.js').then(() => { window.LumiJuegos.hucha.dar(m, 'casita'); w.ui.monedas(); }).catch(() => {}); if (e === 3) w.fiesta(w.L.cosa.ver ? [w.L.p[0], 1.5, w.L.p[2]] : [0, 2, 0.5]); w.son && w.son.suena(e ? 'fanfarria' : 'bien', 0.4);
    const v = await w.ui.cartel({ i: R.i || (e ? '⭐'.repeat(e) : D.i), titulo: R.titulo, texto: R.texto, lista: [...(R.lista || []), nuevo && a != null && !D.cuenta ? '¡Marca nueva!' : '', !nuevo && a != null ? `Tu mejor marca: ${D.marca(a)}` : '', m ? `Para la hucha: ${m} 🪙` : ''].filter(Boolean), botones: [['Otra vez', 'otra'], ['Volver a casa', null]] }); if (v === 'otra' && n === this.n) this.empieza(k, J.op);
  }
  async enBlanco() { const v = await this.w.ui.cartel({ i: '🖼️', titulo: '¿Un lienzo en blanco?', texto: 'Lo que hay pintado ahora se borra para siempre. Lumi dice que un lienzo en blanco no da miedo: da ganas.', botones: [['Dejarlo como está', null], ['Sí, en blanco', true]] }); if (v) CASA.pinta.de.blanco(this.w); }
}
