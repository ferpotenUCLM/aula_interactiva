/* Spec 063 · El semblante: lo que se ve en tu cara, lo que Lumi cree que te pasa y por qué lo cree.
 * Cuentas puras: ni cámara, ni página, ni red. Aquí nunca llega una imagen, solo puntos y números, y no se guarda nada.
 *   1. crudas() y reposo():  de los gestos de la cara y la postura a señales con nombre, comparadas con TU cara en reposo.
 *   2. cuerpo():             lo que necesita tiempo para verse: parpadeos, ojos que se cierran, bostezos, mirada fuera, quietud.
 *   3. mente():              una hipótesis por estado. Suma pruebas a favor y en contra, tiene inercia, dice cuánto se fía, sabe callarse
 *                            y aprende de tus correcciones (son pesos que se leen: nada de cajas negras).
 *   4. consejero():          qué ofrecer y cuándo. Aprende qué te sirve a ti y no insiste.
 * Una cara no es un termómetro: el ceño fruncido acompaña a la duda y también a la concentración. Por eso se pregunta. */
(() => {
  'use strict';
  const lim = (v, a, b) => Math.max(a, Math.min(b, v)), med = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
  const ESTADOS = ['centrado', 'duda', 'cansancio', 'gusto', 'lejos'];
  const NOMBRE = { centrado: 'Concentración', duda: 'Algo no te cuadra', cansancio: 'Cansancio', gusto: 'Estás a gusto', lejos: 'La cabeza en otra cosa', nose: 'No lo tengo claro', noveo: 'No te veo bien' };
  const ICONO = { centrado: '🎯', duda: '🤔', cansancio: '🥱', gusto: '😊', lejos: '🌙', nose: '💭', noveo: '🙈' };

  /* ── 1 · las señales ── */
  const LR = (b, k) => ((b[k + 'Left'] || 0) + (b[k + 'Right'] || 0)) / 2;
  /** `b`: los gestos de la cara (0…1). `q`: la postura {yaw, pitch, roll, s}. */
  const crudas = (b, q) => ({ ceno: LR(b, 'browDown'), cejas: (b.browInnerUp || 0) * 0.6 + LR(b, 'browOuterUp') * 0.4, sonrisa: LR(b, 'mouthSmile'), boca: b.jawOpen || 0, labios: Math.max(LR(b, 'mouthPress'), ((b.mouthRollLower || 0) + (b.mouthRollUpper || 0)) / 2), abajo: LR(b, 'mouthFrown'), ojo: LR(b, 'eyeBlink'), entorna: LR(b, 'eyeSquint'), my: LR(b, 'eyeLookUp') - LR(b, 'eyeLookDown'), yaw: q.yaw, pitch: q.pitch, roll: q.roll, s: q.s });
  const ESCALA = { ceno: 0.32, cejas: 0.36, sonrisa: 0.42, boca: 0.5, labios: 0.26, abajo: 0.24, ojo: 0.55, entorna: 0.3 };
  /** Tu cara en reposo: la mediana de los primeros segundos mirando de frente. Después solo se mueve muy despacio. */
  function reposo(n = 45) {
    const l = []; let base = null; return {
      lista: () => !!base, cuanto: () => Math.min(1, l.length / n), base: () => base, pon(b) { base = b; }, mete(c) {
        if (!base) { if (c.ojo < 0.5 && c.boca < 0.4 && Math.abs(c.yaw) < 0.6) l.push(c); if (l.length >= n) base = Object.fromEntries(Object.keys(c).map((k) => [k, med(l.map((q) => q[k]))])); return; }
        for (const k of Object.keys(ESCALA)) if (Math.abs(c[k] - base[k]) < ESCALA[k] * 0.3) base[k] += (c[k] - base[k]) * 0.002; for (const k of ['yaw', 'pitch', 'roll']) if (Math.abs(c[k] - base[k]) < 0.12) base[k] += (c[k] - base[k]) * 0.002; if (Math.abs(c.s / base.s - 1) < 0.06) base.s += (c.s - base.s) * 0.002;
      },
    };
  }

  /* ── 2 · lo que necesita tiempo ── */
  /** Medias con memoria, por segundos y no por fotogramas: da igual que la cámara vaya a 8 o a 30. */
  const media = (tau) => { let v = null; return { pon(x, dt) { v = v === null ? x : v + (x - v) * (1 - Math.exp(-dt / tau)); return v; }, v: () => v || 0, cero() { v = null; } }; };
  function cuerpo() {
    const S = {}, larga = {}, tope = {}; Object.keys(ESCALA).forEach((k) => { S[k] = media(0.5); larga[k] = media(k === 'cejas' ? 3 : 7); tope[k] = 0.95; }); const fuera = media(16), mov = media(6), ladeo = media(5), cerca = media(5), visto = media(4);
    let cierra = 0, parp = [], cerrado = [], abre = 0, bost = [], ant = null, t0 = 0, desde = 0, ritmo0 = null; const ev = [];
    return {
      /** Un fotograma: `c` señales crudas (o null si no hay cara), `b` tu reposo, `t` en ms. */
      paso(c, b, t) {
        const dt = lim((t - (t0 || t)) / 1000, 0, 1); t0 = t; if (!desde) desde = t; visto.pon(c ? 1 : 0, dt || 0.1); if (!c || !b) { ant = null; return; }
        for (const k of Object.keys(ESCALA)) { const r = lim((c[k] - b[k]) / ESCALA[k], -1, 1.5); S[k].pon(r, dt); if (k !== 'ojo') { const m = larga[k].pon(r, dt); tope[k] = Math.max(m, tope[k] * Math.exp(-dt / 1200)); } }
        const ojo = lim((c.ojo - b.ojo) / ESCALA.ojo, 0, 1.5), ce = ojo > 0.62; cerrado.push([t, ce ? dt : 0, dt]); while (cerrado.length && t - cerrado[0][0] > 60000) cerrado.shift();
        if (ce && !cierra) cierra = t; else if (ojo < 0.4 && cierra) { const d = t - cierra; cierra = 0; if (d > 40 && d < 4000) { parp.push([t, d]); ev.push({ k: 'parpadeo', d }); } } parp = parp.filter((p) => t - p[0] < 60000);
        if (c.boca > b.boca + 0.38) { if (!abre) abre = t; else if (abre > 0 && t - abre > 1500) { bost.push(t); ev.push({ k: 'bostezo' }); abre = -1; } } else if (c.boca < b.boca + 0.22) abre = 0; bost = bost.filter((q) => t - q < 240000);
        const gy = Math.abs(c.yaw - b.yaw), gp = c.pitch - b.pitch; fuera.pon(gy > 0.45 || gp > 0.4 ? 1 : 0, dt); ladeo.pon(Math.abs(c.roll - b.roll), dt); cerca.pon(c.s / b.s - 1, dt);
        if (ant) mov.pon((Math.abs(c.yaw - ant.yaw) + Math.abs(c.pitch - ant.pitch) + Math.abs(c.roll - ant.roll)) / Math.max(dt, 0.02), dt); ant = c; if (ritmo0 === null && t - desde > 60000) ritmo0 = parp.length;
      },
      eventos: () => ev.splice(0), ahora: (k) => S[k].v(), visto: () => visto.v(),
      /** Las pruebas para la mente, todas entre 0 y 1 (o -1 y 1 si pueden restar). */
      pruebas(t) {
        const T = cerrado.reduce((s, q) => s + q[2], 0), pc = T > 12 ? cerrado.reduce((s, q) => s + q[1], 0) / T : 0, rit = T > 30 ? parp.length * 60 / T : null, L = (k, m = 1) => lim(larga[k].v() * m * lim(0.95 / tope[k], 1, 1.5), 0, 1), ce = cerca.v();
        return { ceno: L('ceno'), entorna: L('entorna'), cejas: L('cejas'), labios: L('labios'), abajo: L('abajo'), sonrisa: L('sonrisa', 1.3), ladea: lim((ladeo.v() - 0.07) / 0.14, 0, 1), cerca: lim(ce / 0.16, 0, 1), atras: lim(-ce / 0.14, 0, 1), perclos: lim((pc - 0.07) / 0.2, 0, 1), parpLargo: parp.length > 2 ? lim((parp.filter((p) => p[1] > 420).length / parp.length - 0.1) * 2.5, 0, 1) : 0, parpMas: rit !== null && ritmo0 ? lim((rit - ritmo0) / 14, -1, 1) : 0, bostezo: lim(bost.reduce((s, q) => s + 1 - (t - q) / 240000, 0) / 1.4, 0, 1), fuera: lim(fuera.v() * 1.25, 0, 1), quieto: lim(1 - mov.v() / 0.35, 0, 1), mueve: lim((mov.v() - 0.4) / 0.8, 0, 1) };
      },
      cifras(t) { const T = cerrado.reduce((s, q) => s + q[2], 0); return { parpadeos: T > 20 ? Math.round(parp.length * 60 / T) : null, cerrados: T > 12 ? Math.round(cerrado.reduce((s, q) => s + q[1], 0) / T * 100) : null, bostezos: bost.filter((q) => t - q < 240000).length }; },
    };
  }
  /** Lo que se sabe sin mirar la cara: si aciertas, fallas, vuelves atrás, escribes o hace rato que no tocas nada. */
  function pistas() {
    const V = { error: [0, 70], acierto: [0, 45], relee: [0, 60], teclea: [0, 18], textoDuda: [0, 90], textoGusto: [0, 90] }; let t0 = 0, toque = 0; const baja = (t) => { const d = (t - (t0 || t)) / 1000; t0 = t; Object.values(V).forEach((q) => { q[0] *= Math.exp(-d / q[1]); }); };
    return { pon(k, t, f = 1) { baja(t); if (V[k]) V[k][0] = Math.min(1, V[k][0] + 0.55 * f); toque = t; }, pruebas(t) { baja(t); if (!toque) toque = t; return { ...Object.fromEntries(Object.entries(V).map(([k, q]) => [k, q[0]])), parado: lim((t - toque - 45000) / 120000, 0, 1) }; } };
  }

  /* ── 3 · la mente ── */
  // De partida: cuánto cuenta cada prueba para cada estado. Son números que se pueden leer y discutir; los tuyos se aprenden encima.
  const PESOS = {
    centrado: { fijo: 0.75, quieto: 0.55, cerca: 0.5, ceno: 0.35, teclea: 1, acierto: 0.5, sonrisa: -0.6, fuera: -2.4, perclos: -1.4, bostezo: -1.1, mueve: -0.6, parado: -0.3, parpMas: -0.3, error: -0.2, textoDuda: -0.6 },
    duda: { fijo: -0.7, ceno: 1.8, entorna: 0.6, ladea: 1.2, labios: 0.6, abajo: 0.6, cejas: 0.5, cerca: 0.3, error: 1.7, relee: 1.4, textoDuda: 2.6, sonrisa: -1.3, acierto: -0.9, fuera: -0.5, perclos: -0.5, textoGusto: -1 },
    cansancio: { fijo: -1.1, perclos: 3, parpLargo: 1.3, bostezo: 2.3, parpMas: 0.5, atras: 0.5, abajo: 0.3, parado: 0.4, sonrisa: -0.9, teclea: -0.4 },
    gusto: { fijo: -0.9, sonrisa: 2.9, acierto: 0.9, cejas: 0.3, textoGusto: 2.2, ceno: -1.1, perclos: -0.8, bostezo: -1.1, fuera: -0.5, abajo: -0.6 },
    lejos: { fijo: -1.1, fuera: 3.3, parado: 1, mueve: 0.5, atras: 0.3, teclea: -1.3, cerca: -0.4, ceno: -0.4, acierto: -0.4 },
  };
  const PORQUE = { ceno: 'llevas un rato con el ceño fruncido', entorna: 'entornas los ojos', cejas: 'tienes las cejas levantadas', labios: 'aprietas los labios', abajo: 'las comisuras de la boca te caen un poco', sonrisa: 'estás sonriendo', ladea: 'tienes la cabeza ladeada', cerca: 'te has acercado a la pantalla', atras: 'te has echado hacia atrás', perclos: 'se te cierran los ojos más de lo normal', parpLargo: 'parpadeas muy despacio', parpMas: 'parpadeas más que antes', bostezo: 'has bostezado', fuera: 'miras hacia otro lado', quieto: 'casi no te mueves', mueve: 'te mueves mucho', error: 'has fallado alguna pregunta', acierto: 'has acertado', relee: 'has vuelto atrás varias veces', teclea: 'estás escribiendo o eligiendo cosas', parado: 'hace rato que no tocas nada', textoDuda: 'has escrito que algo no lo entiendes', textoGusto: 'has escrito que te gusta' };
  function mente(tuyo = null) {
    const D = {}; ESTADOS.forEach((e) => { D[e] = { ...(tuyo && tuyo[e]) }; }); let p = Object.fromEntries(ESTADOS.map((e) => [e, e === 'centrado' ? 0.4 : 0.15])), q = { ...p }, f = {}, t0 = 0, desde = 0, cual = 'nose'; const w = (e, k) => (PESOS[e][k] || 0) + (D[e][k] || 0);
    const suma = (e, x) => w(e, 'fijo') + Object.keys(x).reduce((s, k) => s + w(e, k) * x[k], 0), blando = (x) => { const s = ESTADOS.map((e) => suma(e, x)), m = Math.max(...s), z = s.map((v) => Math.exp(v - m)), n = z.reduce((a, b) => a + b, 0); return Object.fromEntries(ESTADOS.map((e, i) => [e, z[i] / n])); };
    const orden = () => ESTADOS.slice().sort((a, b) => p[b] - p[a]);
    return {
      /** `x`: las pruebas. `veo`: 0…1, cuánto se ha visto la cara. Las hipótesis se mueven despacio: nadie cambia de estado en medio segundo. */
      paso(x, t, veo = 1) {
        const dt = lim((t - (t0 || t)) / 1000, 0, 2); t0 = t; f = x; q = veo > 0.35 ? blando(x) : Object.fromEntries(ESTADOS.map((e) => [e, 0.2])); const a = 1 - Math.exp(-dt / 3.5); ESTADOS.forEach((e) => { p[e] += (q[e] - p[e]) * a; });
        const [a1, a2] = orden(), n = veo <= 0.35 ? 'noveo' : p[a1] < 0.4 || p[a1] - p[a2] < 0.1 ? (cual === a1 && p[a1] > 0.34 ? a1 : 'nose') : a1; if (n !== cual) { cual = n; desde = t; }
        return { estado: cual, p: { ...p }, seguro: +p[a1].toFixed(2), dura: t - desde, porque: this.porque(cual) };
      },
      /** Las dos o tres pruebas que más han inclinado la balanza hacia ese estado frente a los demás. */
      porque(e = cual) { if (!PESOS[e]) return []; return Object.keys(f).map((k) => [k, (w(e, k) - ESTADOS.reduce((s, o) => s + w(o, k), 0) / ESTADOS.length) * f[k]]).filter(([k, v]) => v > 0.12 && PORQUE[k] && f[k] > 0.15).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => PORQUE[k]); },
      /** Tú mandas: lo que digas corrige los pesos con las pruebas de este momento, sin alejarse demasiado de los de partida. */
      corrige(e, fuerza = 0.45) { if (!PESOS[e]) return false; const z = blando(f); for (const o of ESTADOS) { const g = (o === e ? 1 : 0) - z[o]; for (const [k, v] of [['fijo', 0.5], ...Object.entries(f)]) if (Math.abs(v) > 0.05) D[o][k] = +lim((D[o][k] || 0) * 0.995 + fuerza * g * v, -2, 2).toFixed(4); } p = Object.fromEntries(ESTADOS.map((o) => [o, o === e ? 0.8 : 0.05])); cual = e; desde = t0; return true; },
      tuyo: () => JSON.parse(JSON.stringify(D)), pruebas: () => f, opina: () => ({ ...q }),
    };
  }

  /* ── 4 · qué ofrecer ── */
  const OFERTAS = {
    duda: [{ k: 'otra', t: '¿Te lo explico de otra manera?', b: 'Sí, de otra manera' }, { k: 'ejemplo', t: '¿Te pongo un ejemplo?', b: 'Un ejemplo' }, { k: 'anota', t: '¿Apunto esta duda para luego?', b: 'Apúntala' }],
    cansancio: [{ k: 'pausa', t: '¿Paramos dos minutos? Luego se aprende mejor.', b: 'Dos minutos' }, { k: 'estira', t: '¿Estiramos un momento? Son treinta segundos.', b: 'Estirar' }, { k: 'leer', t: '¿Te lo leo yo y descansas los ojos?', b: 'Léemelo' }],
    lejos: [{ k: 'marca', t: '¿Te guardo el sitio? Luego te cuento qué ha pasado mientras.', b: 'Guárdamelo' }, { k: 'reto', t: '¿Una pregunta rápida para volver?', b: 'Venga' }],
    gusto: [{ k: 'guarda', t: 'Este rato va bien. ¿Lo marco para repasar?', b: 'Márcalo' }],
  };
  const AGUANTA = { duda: 12000, cansancio: 20000, lejos: 45000, gusto: 40000 };
  /** `mem`: lo que ya sabe de ti {k: [veces que te sirvió, veces que no]}. `azar` se puede fijar para las pruebas. */
  function consejero(mem = {}, azar = Math.random) {
    const M = { ...mem }, seguidas = {}, hueco = {}; let ultima = -1e12, hechas = [], sale = null; const G = 240000;
    // cuánto promete cada oferta: se sortea según lo que ha funcionado contigo, y así de vez en cuando prueba otra
    const promete = (k) => { const [si, no] = M[k] || [0, 0], n = si + no + 2, m = (si + 1) / n; return m + (azar() + azar() + azar() - 1.5) * Math.sqrt(m * (1 - m) / (n + 1)) * 1.4; };
    return {
      mira(r, t) { const l = OFERTAS[r.estado]; hechas = hechas.filter((q) => t - q < 3600000); if (sale || !l || r.seguro < 0.5 || r.dura < AGUANTA[r.estado] || t - ultima < G || t < (hueco[r.estado] || 0) || hechas.length >= 5) return null; sale = { ...l.map((o) => [o, promete(o.k)]).sort((a, b) => b[1] - a[1])[0][0], estado: r.estado }; ultima = t; hechas.push(t); return sale; },
      /** v: 'si' | 'no' | 'nada'. Si dices que no tres veces seguidas, hoy ya no lo ofrece más. */
      responde(v, t) { if (!sale) return null; const { k, estado: e } = sale; sale = null; M[k] = M[k] || [0, 0]; if (v === 'si') { M[k][0]++; seguidas[e] = 0; } else { M[k][1] += v === 'no' ? 1 : 0.4; seguidas[e] = (seguidas[e] || 0) + (v === 'no' ? 1 : 0.4); hueco[e] = t + G * 2 ** Math.min(4, Math.ceil(seguidas[e])); if (seguidas[e] >= 3) hueco[e] = t + 43200000; } return { k, callo: seguidas[e] >= 3 }; },
      pendiente: () => sale, memoria: () => JSON.parse(JSON.stringify(M)),
    };
  }

  /** El diario: medias por minuto, solo números. `vacia()` entrega los minutos ya terminados. */
  function diario() {
    let m = null; const L = []; const cierra = () => { if (m && m.seg >= 10) L.push({ t: m.t, seg: Math.round(m.seg), p: Object.fromEntries(ESTADOS.map((e) => [e, +(m.p[e] / m.seg).toFixed(3)])), parp: m.parp, bost: m.bost, tema: m.tema }); m = null; };
    return { mete(r, dt, ev, tema, ahora = Date.now()) { const k = Math.floor(ahora / 60000) * 60000; if (m && m.t !== k) cierra(); if (!m) m = { t: k, seg: 0, p: Object.fromEntries(ESTADOS.map((e) => [e, 0])), parp: 0, bost: 0, tema: '' }; if (r.estado !== 'noveo') { m.seg += dt; ESTADOS.forEach((e) => { m.p[e] += r.p[e] * dt; }); } ev.forEach((q) => { if (q.k === 'parpadeo') m.parp++; else m.bost++; }); if (tema) m.tema = tema; }, vacia(todo) { if (todo) cierra(); return L.splice(0); }, minutos: () => L.length };
  }

  /** Todo junto: un lector que recibe caras y devuelve lo que cree. */
  function lector({ tuyo = null, ofrece = {}, base = null, azar } = {}) {
    const R = reposo(), C = cuerpo(), P = pistas(), M = mente(tuyo), O = consejero(ofrece, azar), D = diario(); if (base) R.pon(base); let tm = 0, r = { estado: 'nose', p: {}, seguro: 0, dura: 0, porque: [] }, tema = '';
    return {
      /** `cara`: {b, q} o null si no se ve a nadie. Devuelve {estado, p, seguro, dura, porque, midiendo, oferta}. */
      paso(cara, t) { const c = cara ? crudas(cara.b, cara.q) : null; if (c) R.mete(c); C.paso(c, R.base(), t); if (!R.lista()) return { ...r, estado: c ? 'nose' : 'noveo', midiendo: R.cuanto(), oferta: null }; if (t - tm < 400) return { ...r, oferta: null }; const dt = tm ? Math.min(2, (t - tm) / 1000) : 0; tm = t; r = M.paso({ ...C.pruebas(t), ...P.pruebas(t) }, t, C.visto()); D.mete(r, dt, C.eventos(), tema); return { ...r, midiendo: 1, oferta: O.mira(r, t) }; },
      pista: (k, t, f) => P.pon(k, t, f), corrige: (e) => M.corrige(e), confirma: () => M.corrige(r.estado, 0.2), responde: (v, t) => O.responde(v, t), tema(x) { tema = String(x || '').slice(0, 80); }, vacia: (todo) => D.vacia(todo), ahora: (k) => C.ahora(k), cifras: (t) => C.cifras(t), pruebas: () => M.pruebas(), guarda: () => ({ tuyo: M.tuyo(), ofrece: O.memoria(), base: R.base() }), lista: () => R.lista(), ultimo: () => r,
    };
  }
  window.LumiSemblante = { ESTADOS, NOMBRE, ICONO, PORQUE, PESOS, OFERTAS, crudas, reposo, cuerpo, pistas, mente, consejero, diario, lector };
})();
