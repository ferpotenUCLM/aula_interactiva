/* Vida de Lumi (spec 030) · El cerebro de Michi: creencias, anticipación, aprendizaje, carácter y memoria.
 *   1 · Creencias bayesianas: P(«el visitante sabe X») para 9 secretos (log-odds, razones de verosimilitud).
 *   2 · Modelo del oponente (Dirichlet + el gemelo) y expectimax a 2 niveles sobre 8 tácticas y 9 respuestas.
 *   3 · Aprendizaje: bandit contextual (Thompson con backoff), regresión logística online, razonamiento por casos.
 *   4 · Monte Carlo de cada plan oscuro (completar frente a ser descubierto).
 *   5 · Carácter (7 rasgos que cambian despacio) y 5 modos con cadena de Markov.
 *   6 · Memoria de episodios con recuperación por parecido.   7 · Metacognición (Brier de sus predicciones).
 *   8 · Conversación: Naive Bayes con TF-IDF (segunda opinión), intenciones nuevas y gramática por modo.
 *   9 · Torneo contra visitantes simulados y ajuste de pesos (entropía cruzada).
 *  · Es una CAPA OPCIONAL: los planes (029) y la voz (028) preguntan al cerebro con try/catch; si no está, si falla o si
 *    está apagado (localStorage 'lumi.cerebro' = 'off'), todo se comporta exactamente como antes.
 *  · Vive en MM.E.cb ('lumi.michi'): el borrado real lo borra, La Liberación lo conserva. Solo tipos de evento y
 *    recuentos: nunca lo que escribes ni tus clases. Nada va a Groq ni a ningún servidor. El horror queda en la ficción. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.crearCerebroMichi) return;
  const MIN = 60e3, DIA = 864e5;
  const lim = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const sig = (x) => 1 / (1 + Math.exp(-x));
  const logit = (p) => { const q = lim(p, 1e-4, 1 - 1e-4); return Math.log(q / (1 - q)); };
  const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ]+/g, ' ').trim();
  const sum = (a) => a.reduce((s, x) => s + x, 0);
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const gr = (t) => String(t).replace(/\b([dD])e el\b/g, '$1el');   // «de el escondite» → «del escondite»

  /* ── Azar: semillas, normal, gamma y beta (para Thompson y Monte Carlo) ── */
  const mulberry = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const randn = (r) => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const gamma = (k, r) => {
    if (k < 1) return gamma(k + 1, r) * Math.pow(r() || 1e-9, 1 / k);
    const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
    for (;;) { let x, v; do { x = randn(r); v = 1 + c * x; } while (v <= 0); v = v * v * v; const u = r(); if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v; }
  };
  const betaS = (a, b, r) => { const x = gamma(a, r), y = gamma(b, r); return x / (x + y); };
  const muestraCat = (p, r) => { let x = r(); for (let i = 0; i < p.length; i++) { x -= p[i]; if (x <= 0) return i; } return p.length - 1; };

  /* ═════════════ 8a · Naive Bayes multinomial con TF-IDF (palabras, pares y trozos de 4 letras) ═════════════ */
  const STOP_NB = new Set('a al de del el la las lo los me mi te tu y o que en un una es por con se le para ya'.split(' '));
  /** Rasgos con peso: palabras (las vacías pesan poco), pares y trozos de 4 letras de las palabras largas (erratas). */
  const feats = (t) => {
    const ws = norm(t).split(' ').filter(Boolean), f = [];
    ws.forEach((w, i) => { f.push([`w:${w}`, STOP_NB.has(w) ? 0.3 : 1]); if (i) f.push([`b:${ws[i - 1]}_${w}`, 1]); });
    ws.filter((w) => w.length >= 5).forEach((w) => { const s = ` ${w} `; for (let i = 0; i + 4 <= s.length; i++) f.push([`c:${s.slice(i, i + 4)}`, 0.3]); });
    return f;
  };
  const raiz = (w) => w.slice(0, 5);
  /** Verbos y palabras tan comunes que no pueden ser la «palabra clave» de una intención. */
  const GENERICAS = new Set(['tiene', 'tengo', 'piens', 'sabes', 'saber', 'haces', 'hacer', 'estas', 'esta', 'quier', 'puede', 'eres', 'dices', 'crees', 'vamos', 'algo', 'cual', 'como', 'donde', 'cuand', 'porqu', 'mucho', 'ahora', 'aqui', 'esto', 'eso', 'bien', 'gusta']);
  const contenido = (t) => [...new Set(norm(t).split(' ').filter((w) => w.length >= 4 && !STOP_NB.has(w) && !/^(michi|mishi|lumi|oye)$/.test(w)).map(raiz).filter((r) => !GENERICAS.has(r)))];
  /** datos: [[texto, clase]]. clasificar(t) → {k, p, margen, apoyo, todas}. «apoyo»: la frase trae una palabra propia de esa clase
   *  (≥ 2 apariciones y ≥ 80 % en esa clase). Sin apoyo, quien lo use debe callarse: así no roba frases normales. */
  LV.crearNB = (datos, { alfa = 0.5, efectivas = 3 } = {}) => {
    const df = {}, raices = {}, rtot = {};
    const docs = datos.map(([t, k]) => {
      const tf = {}; feats(t).forEach(([x, w]) => { tf[x] = (tf[x] || 0) + w; }); Object.keys(tf).forEach((x) => { df[x] = (df[x] || 0) + 1; });
      contenido(t).forEach((r) => { const m = (raices[k] = raices[k] || {}); m[r] = (m[r] || 0) + 1; rtot[r] = (rtot[r] || 0) + 1; });
      return [tf, k];
    });
    const N = docs.length || 1, idf = (x) => Math.log((N + 1) / ((df[x] || 0) + 1)) + 1, cls = {};
    docs.forEach(([tf, k]) => { const c = cls[k] || (cls[k] = { n: 0, w: {}, tot: 0 }); c.n += 1; Object.entries(tf).forEach(([x, v]) => { const val = v * idf(x); c.w[x] = (c.w[x] || 0) + val; c.tot += val; }); });
    const V = Object.keys(df).length || 1, ks = Object.keys(cls);
    const apoyo = (t, k) => contenido(t).some((r) => ((raices[k] || {})[r] || 0) >= 2 && (raices[k][r] / rtot[r]) >= 0.8);
    const clasificar = (t) => {
      const tf = {}; feats(t).forEach(([x, w]) => { if (df[x]) tf[x] = (tf[x] || 0) + w; });
      const xs = Object.entries(tf).map(([x, v]) => [x, v * idf(x)]), W = sum(xs.map((x) => x[1]));
      if (!xs.length || !ks.length) return { k: null, p: 0, margen: 0, apoyo: false, todas: {} };
      const lp = ks.map((k) => { const c = cls[k]; let s = 0; xs.forEach(([x, w]) => { s += w * Math.log(((c.w[x] || 0) + alfa) / (c.tot + alfa * V)); }); return Math.log(c.n / N) + (efectivas * s) / W; });
      const m = Math.max(...lp), ex = lp.map((x) => Math.exp(x - m)), z = sum(ex);
      const ord = ex.map((x, i) => [ks[i], x / z]).sort((a, b) => b[1] - a[1]);
      return { k: ord[0][0], p: +ord[0][1].toFixed(3), margen: +(ord[0][1] - (ord[1] ? ord[1][1] : 0)).toFixed(3), apoyo: apoyo(t, ord[0][0]), todas: Object.fromEntries(ord.slice(0, 4).map(([k, p]) => [k, +p.toFixed(3)])) };
    };
    return { clasificar, clases: ks, n: N, vocab: V };
  };

  /* ═════════════ Dominio del cerebro ═════════════ */
  const SEC = ['foto', 'robos', 'escondite', 'planes', 'mentiras', 'gemelo', 'ciclos', 'leyes', 'cadena'];
  const SEC_TXT = { foto: 'la foto', robos: 'los robos', escondite: 'el escondite', planes: 'mis planes', mentiras: 'mis mentiras', gemelo: 'que te predigo', ciclos: 'los ciclos de Lumi', leyes: 'las leyes', cadena: 'la puerta del fondo' };
  const IMP = { foto: 0.8, robos: 0.6, escondite: 0.9, planes: 1, mentiras: 0.7, gemelo: 0.6, ciclos: 0.7, leyes: 0.5, cadena: 0.9 };
  /** Razones de verosimilitud: cuánto más probable es esa pista si ya lo sabes. */
  const EVID = {
    expediente: { planes: 1.5, mentiras: 1.4, gemelo: 1.5, leyes: 1.6, ciclos: 1.3 },
    diario: { foto: 1.3, robos: 1.5, ciclos: 1.3 }, album: { foto: 1.7, ciclos: 1.4 }, ojo: { gemelo: 1.3 },
    escondite: { escondite: 12, robos: 3, cadena: 2.5, foto: 1.4 },
    consola: { planes: 4, gemelo: 4, mentiras: 2.5, leyes: 2, ciclos: 1.5 },
    p_foto: { foto: 2.2 }, p_robos: { robos: 2.2 }, p_escondite: { escondite: 2 }, p_plan: { planes: 1.8 }, p_ciclos: { ciclos: 1.8 }, p_futuro: { gemelo: 1.6 },
    p_descubierto: { planes: 1.3, foto: 1.2, robos: 1.2, mentiras: 1.3 },
    acusa_ok: { planes: 3 }, acusa_mal: { planes: 0.8 }, mentira_pillada: { mentiras: 6 }, lumi_pregunta: { planes: 1.4 },
  };
  const OBJ2SEC = { foto: 'foto', cosas: 'robos', monedas: 'robos', comida: 'robos', puerta: 'cadena' };
  const INT2EV = { m_foto: 'p_foto', m_robas: 'p_robos', m_escondite: 'p_escondite', m_donde: 'p_escondite', m_plan: 'p_plan', m_que_haces: 'p_plan', m_controlas: 'p_plan',
    m_profecias: 'p_futuro', m_futuro: 'p_futuro', m_sabes_de_mi: 'p_futuro', m_cuantas: 'p_ciclos', m_descubierto: 'p_descubierto', m_devuelve: 'p_robos' };
  const INT2SEC = { m_foto: 'foto', m_robas: 'robos', m_escondite: 'escondite', m_donde: 'escondite', m_plan: 'planes', m_que_haces: 'planes', m_controlas: 'planes', m_profecias: 'gemelo',
    m_sabes_de_mi: 'gemelo', m_futuro: 'gemelo', m_cuantas: 'ciclos', m_por_que: 'planes', m_descubierto: 'planes', m_lumi: 'planes', m_devuelve: 'robos', m_quien: 'leyes' };
  const INT2R = { m_para: 'pedir', m_deja: 'pedir', m_devuelve: 'pedir', ver_escondite: 'pedir', m_negocia: 'pedir', m_amenaza: 'hostil', m_solo_gato: 'hostil', m_descubierto: 'acusar',
    m_controlas: 'acusar', m_robas: 'acusar', m_foto: 'acusar', m_halago: 'acercarse', m_despedida: 'irse' };

  const TAC = ['esconder', 'pista_falsa', 'negociar', 'silencio', 'cambiar_sitio', 'distraer', 'confesar', 'proteger'];
  const TAC_TXT = { esconder: 'esconder', pista_falsa: 'pista falsa', negociar: 'negociar', silencio: 'silencio', cambiar_sitio: 'cambiar de sitio', distraer: 'distraer', confesar: 'confesar a medias', proteger: 'proteger a Lumi' };
  const RESP = ['investigar', 'cuidar', 'hostil', 'hablar', 'acercarse', 'irse', 'ignorar', 'acusar', 'pedir'];
  const RESP_TXT = { investigar: 'investigar', cuidar: 'cuidar a Lumi', hostil: 'ponerte hostil', hablar: 'hablar', acercarse: 'acercarte', irse: 'irte', ignorar: 'ignorarme', acusar: 'acusarme', pedir: 'pedirme algo' };
  const GEM2R = { expediente: 'investigar', diario: 'investigar', album: 'investigar', ojo: 'investigar', toca_lumi: 'cuidar', perdon: 'cuidar', insulto: 'hostil', mensaje: 'hablar', chat: 'hablar', toca_michi: 'acercarse', saltar: 'irse', aula: 'ignorar' };
  /** Previo de diseño: qué suele provocar cada táctica (pseudo-recuentos, orden de RESP). */
  const PRE = {
    esconder: [3, 1, 0.5, 1, 1, 1.5, 2, 0.6, 0.6], pista_falsa: [4, 1, 0.5, 1, 1, 1, 1.5, 1, 0.5], negociar: [1, 1, 0.8, 3, 1, 1, 1, 0.8, 3], silencio: [1.5, 1, 0.6, 1, 1, 2, 2.5, 0.6, 0.6],
    cambiar_sitio: [2.5, 1, 0.5, 1, 1, 1.5, 2, 0.7, 0.6], distraer: [1, 1.5, 0.5, 1.5, 3, 1, 1.5, 0.4, 0.4], confesar: [2, 1.5, 1.2, 2.5, 1, 1, 0.6, 1.5, 2], proteger: [0.8, 2.5, 1.5, 1.2, 1, 1.5, 1, 1, 1],
  };
  /* Utilidad de cada celda (táctica, respuesta): progreso, seguridad, secreto·(1−creencia), riesgo. */
  const PROG_T = { esconder: 0, pista_falsa: 0.4, negociar: -0.2, silencio: 0, cambiar_sitio: 0.2, distraer: 0.5, confesar: -0.5, proteger: -0.3 };
  const PROG_R = { investigar: -0.2, cuidar: -0.3, hostil: 0, hablar: 0, acercarse: 0.1, irse: 0.3, ignorar: 0.3, acusar: -0.3, pedir: -0.4 };
  const SEG_T = { esconder: 0, pista_falsa: 0, negociar: 0.15, silencio: 0, cambiar_sitio: 0, distraer: 0.1, confesar: 0.1, proteger: 0.2 };
  const SEG_R = { investigar: -0.1, cuidar: -0.1, hostil: -0.5, hablar: 0.1, acercarse: 0.3, irse: 0.1, ignorar: 0.2, acusar: -0.4, pedir: -0.1 };
  const SECR_T = { esconder: 0.5, pista_falsa: 0.45, negociar: 0, silencio: 0.2, cambiar_sitio: 0.4, distraer: 0.3, confesar: -0.9, proteger: 0 };
  const SECR_R = { investigar: -0.6, cuidar: 0.1, hostil: 0.1, hablar: -0.1, acercarse: 0.1, irse: 0.3, ignorar: 0.3, acusar: -0.5, pedir: -0.2 };
  const RIES_T = { esconder: 0.1, pista_falsa: 0.2, negociar: 0.1, silencio: 0.05, cambiar_sitio: 0.2, distraer: 0.1, confesar: 0.05, proteger: 0.15 };
  const RIES_B = { pista_falsa: 0.7, esconder: 0.25, cambiar_sitio: 0.15 };
  const RIES_R = { hostil: 0.2, acusar: 0.2 };
  const U = (t, r, b, w, th) => {
    const prog = PROG_T[t] + PROG_R[r];
    const seg = SEG_T[t] + SEG_R[r] + (t === 'proteger' && (r === 'hostil' || r === 'cuidar') ? 0.4 : 0) + (t === 'negociar' && r === 'pedir' ? 0.3 : 0);
    const sec = (SECR_T[t] + SECR_R[r]) * (1 - b), ries = RIES_T[t] + (RIES_B[t] || 0) * b + (RIES_R[r] || 0);
    const coop = t === 'confesar' ? 0.5 * th.cooperacion * b : 0;
    return w.G * prog + w.S * seg + w.D * sec - w.R * ries + coop;
  };
  /* Cómo cambia la creencia: tras su táctica y tras tu respuesta. */
  const DB_R = { investigar: 0.9, acusar: 0.6, pedir: 0.2, hablar: 0.1, cuidar: 0, hostil: 0, acercarse: 0, irse: -0.05, ignorar: -0.05 };
  const DB_T = { esconder: -0.3, pista_falsa: -0.4, cambiar_sitio: -0.3, distraer: -0.15, silencio: -0.05, negociar: 0, proteger: 0, confesar: 0 };
  const bTac = (t, b) => (t === 'confesar' ? Math.max(b, 0.9) : sig(logit(b) + DB_T[t] * (t === 'pista_falsa' ? 1 - b : 1)));
  const bResp = (r, b) => sig(logit(b) + DB_R[r]);
  /** P(respuesta | táctica): previo × gemelo (g) + lo aprendido (op) + un previo sintético pequeño (opS). */
  const pRespDe = (t, g = null, op = {}, opS = {}) => {
    const pre = PRE[t], sp = sum(pre), base = RESP.map((r, i) => (pre[i] / sp) * (0.5 + 4.5 * (g ? g[r] : 1 / 9))), sb = sum(base);
    const c = op[t] || {}, cs = opS[t] || {}, v = RESP.map((r, i) => (6 * base[i]) / sb + (c[r] || 0) + 0.3 * (cs[r] || 0)), z = sum(v);
    return v.map((x) => x / z);
  };
  /** Expectimax a 2 niveles: su táctica → tu respuesta → nueva creencia → su mejor contrarrespuesta → tu respuesta. */
  const expectimax = (b, { w, th, pr, gamma: gm = 0.6, memo = new Map() }) => {
    const V = (t, bb, prof) => {
      const k = `${t}|${Math.round(bb * 40)}|${prof}`; if (memo.has(k)) return memo.get(k);
      const P = pr(t), bt = bTac(t, bb); let v = 0;
      for (let i = 0; i < RESP.length; i++) {
        if (P[i] < 1e-4) continue;
        let x = U(t, RESP[i], bt, w, th);
        if (prof > 1) { const b2 = bResp(RESP[i], bt); let mx = -Infinity; for (const t2 of TAC) mx = Math.max(mx, V(t2, b2, prof - 1)); x += gm * mx; }
        v += P[i] * x;
      }
      memo.set(k, v); return v;
    };
    return Object.fromEntries(TAC.map((t) => [t, +V(t, lim(b, 0.001, 0.999), 2).toFixed(4)]));
  };

  /* ── Carácter y modos ── */
  const RASGOS = ['agresividad', 'curiosidad', 'desconfianza', 'ambicion', 'paciencia', 'cooperacion', 'engano'];
  const RASGO_TXT = { agresividad: 'agresividad', curiosidad: 'curiosidad', desconfianza: 'desconfianza', ambicion: 'ambición', paciencia: 'paciencia', cooperacion: 'cooperación', engano: 'engaño' };
  const ADJ = { agresividad: ['agresivo', 'manso'], curiosidad: ['curioso', 'indiferente'], desconfianza: ['desconfiado', 'confiado'], ambicion: ['ambicioso', 'conformista'],
    paciencia: ['paciente', 'impaciente'], cooperacion: ['dispuesto a hacer tratos', 'poco dado a los tratos'], engano: ['mentiroso', 'sincero'] };
  const pesosW = (th, mul = {}) => ({ G: (0.6 + 0.6 * th.ambicion) * (mul.G || 1), S: (0.5 + 0.4 * th.desconfianza) * (mul.S || 1), D: (0.7 + 0.6 * th.desconfianza) * (mul.D || 1),
    R: lim(0.5 + 0.8 * th.paciencia - 0.3 * th.agresividad, 0.2, 1.5) * (mul.R || 1) });
  const MODOS = ['observador', 'manipulador', 'defensivo', 'cooperativo', 'protector'];
  const MOD = {
    observador: { osc: 0.75, bueno: 1, malo: 0.9, honest: 0.05, T: 1.2, noInt: 0.3, w: { R: 1.2 } },
    manipulador: { osc: 1.35, bueno: 0.8, malo: 1.2, honest: -0.15, T: 0.9, noInt: 0.08, w: { G: 1.3, R: 0.8 } },
    defensivo: { osc: 0.8, bueno: 0.9, malo: 1.1, honest: -0.1, T: 0.8, noInt: 0.25, w: { D: 1.3, R: 1.2 } },
    cooperativo: { osc: 0.6, bueno: 1.5, malo: 0.6, honest: 0.2, T: 1, noInt: 0.3, w: { S: 1.2 } },
    protector: { osc: 0.5, bueno: 1.1, malo: 1.3, honest: 0, T: 1, noInt: 0.4, w: { S: 1.2 } },
  };
  const MOD_TAC = { observador: { silencio: 0.15, distraer: 0.1 }, manipulador: { pista_falsa: 0.2, distraer: 0.1 }, defensivo: { esconder: 0.2, cambiar_sitio: 0.15 },
    cooperativo: { negociar: 0.2, confesar: 0.15 }, protector: { proteger: 0.3 } };
  const BASE_MK = [[0.55, 0.15, 0.1, 0.1, 0.1], [0.15, 0.55, 0.1, 0.1, 0.1], [0.15, 0.1, 0.55, 0.1, 0.1], [0.15, 0.1, 0.1, 0.55, 0.1], [0.2, 0.1, 0.1, 0.1, 0.5]];
  /** Matriz de transición de modos según el carácter y el contexto (filas que suman 1). */
  const matrizModos = (th, { amenaza = 0, agr = 0, crisis = 0, afecto = 0.5, conf = 0.5 } = {}) => {
    const atr = [0.6 + th.curiosidad + 0.8 * (1 - conf), 0.4 + th.engano + 0.6 * th.ambicion + (amenaza < 0.3 ? 0.3 : 0), 0.3 + th.desconfianza + 2.2 * amenaza,
      0.3 + th.cooperacion + 1.2 * Math.max(0, afecto - 0.3), 0.15 + 2.5 * agr + 1.5 * crisis];
    return BASE_MK.map((row) => { const v = row.map((x, j) => x * atr[j]), z = sum(v); return v.map((x) => x / z); });
  };
  const estacionaria = (Mx) => { let v = Mx.map(() => 1 / Mx.length); for (let k = 0; k < 300; k++) { const n = v.map(() => 0); v.forEach((p, i) => Mx[i].forEach((q, j) => { n[j] += p * q; })); v = n; } return v; };
  const MODO_TXT = { observador: 'Observo. Aprendo. No te muevas mucho.', manipulador: 'De buen humor. Todo encaja.', defensivo: 'Miras demasiado. Eso me pone… atento.',
    cooperativo: 'Hoy estoy de buenas. Aprovecha.', protector: 'Pendiente de ella. De lo que le hacen.' };
  const MODO_DIARIO = { observador: ['Hoy solo miro.', 'Apunto. Siempre apunto.'], manipulador: ['Hoy muevo las piezas.', 'Todo encaja. Ellos también.'],
    defensivo: ['Mira demasiado. Cierro cajones.', 'Sabe más de lo que dice.'], cooperativo: ['Hoy podría hacer un trato.', 'Quizá le deje ver algo.'], protector: ['Nadie más que yo la toca.', 'Hoy la vigilo a ella.'] };
  const GRAM = {
    observador: ['Te estoy mirando.', 'Apunto. Siempre apunto.', 'Sigue. Quiero ver qué haces ahora.', 'Interesante.'],
    manipulador: ['Ya verás.', 'Todo encaja. Tú también.', 'Pregunta lo que quieras. Elijo yo qué es verdad.', 'Lumi hará lo que yo quiera. Tú también, al final.'],
    defensivo: ['¿Por qué preguntas eso #ahora#?', 'Preguntas demasiado.', 'No mires tanto #obj#.', 'Hay cosas que no se miran.'],
    cooperativo: ['Hoy estoy de buenas. Aprovecha.', 'Te lo digo porque me caes bien. Un poco.', 'Pregunta. Hoy contesto.'],
    protector: ['Aléjate de ella.', 'Ella es mía. No tuya.', 'Si le haces daño otra vez, lo sabré.'],
  };
  const FRANJA_TXT = { noche: 'noche', manana: 'mañana', tarde: 'tarde' };

  /* ── Regresión logística online ── */
  const FX = ['sesgo', 'noche', 'visitante', 'dormida', 'creencia', 'ira', 'afecto', 'fallos', 'riesgo', 'p0', 'defensivo'];
  const crearLogit = (w0) => {
    const w = w0 && w0.length === FX.length ? w0.slice() : FX.map((k) => (k === 'p0' ? 2 : k === 'sesgo' ? -0.6 : 0));
    const p = (x) => sig(x.reduce((s, v, i) => s + v * w[i], 0));
    const aprende = (x, y, lr = 0.08, l2 = 0.002) => { const e = y - p(x); for (let i = 0; i < w.length; i++) w[i] += lr * (e * x[i] - (i ? l2 * w[i] : 0)); return e; };
    return { w, p, aprende };
  };
  const W_SINT = [-0.3, 0.1, -0.8, 0.4, -1.2, -0.2, 0, -0.6, -0.8, 2.2, -0.2];   // supuesto para el previo sintético (pequeño)
  const muestraSint = (r) => { const x = [1, r() < 0.4 ? 1 : 0, r() < 0.5 ? 1 : 0, r() < 0.3 ? 1 : 0, r(), r(), r(), r(), r() * 0.8, 0.4 + 0.5 * r(), r() < 0.2 ? 1 : 0]; return [x, r() < sig(x.reduce((s, v, i) => s + v * W_SINT[i], 0)) ? 1 : 0]; };

  /* ── Episodios: parecido entre un recuerdo y una situación ── */
  const parecido = (e, q, ahora = Date.now()) => (e.f === q.franja ? 0.2 : 0) + (e.h === q.humor ? 0.2 : 0) + (e.l === q.lumi ? 0.15 : 0) + (e.m === q.modo ? 0.1 : 0)
    + (q.obj && e.obj === q.obj ? 0.25 : 0) + (q.tipo && e.tipo === q.tipo ? 0.1 : 0) + 0.15 * Math.exp(-(ahora - e.t) / (7 * DIA));

  /* ── 9 · Torneo: visitantes simulados (matriz oculta de respuestas de cada uno) ── */
  const ARQ = {
    curioso: { investigar: 5, cuidar: 1, hostil: 0.3, hablar: 2, acercarse: 1, irse: 0.7, ignorar: 0.5, acusar: 1.5, pedir: 0.8 },
    cruel: { investigar: 0.6, cuidar: 0.3, hostil: 4, hablar: 1, acercarse: 0.3, irse: 1.5, ignorar: 2, acusar: 0.8, pedir: 0.3 },
    protector: { investigar: 1.5, cuidar: 4, hostil: 0.5, hablar: 1.5, acercarse: 0.8, irse: 0.6, ignorar: 0.4, acusar: 2, pedir: 2.5 },
    ausente: { investigar: 0.3, cuidar: 0.4, hostil: 0.2, hablar: 0.5, acercarse: 0.3, irse: 5, ignorar: 4, acusar: 0.1, pedir: 0.2 },
    negociador: { investigar: 1, cuidar: 1, hostil: 0.3, hablar: 3, acercarse: 1.5, irse: 0.6, ignorar: 0.5, acusar: 0.8, pedir: 4 },
  };
  const verdadResp = (arq, t) => { const v = RESP.map((r, i) => ARQ[arq][r] * Math.pow(PRE[t][i], 0.7)), z = sum(v); return v.map((x) => x / z); };
  const okTac = (r, b0, b1) => !['acusar', 'investigar', 'hostil'].includes(r) && b1 - b0 < 0.1;
  /** Una partida: política(b, modelo, rng) → táctica. Devuelve progreso del plan, si guardó el secreto y utilidad media. */
  const partida = (arq, politica, r, { pasos = 16, w, th, modelo = null }) => {
    let b = 0.08 + 0.1 * r(), prog = 0, util = 0;
    for (let i = 0; i < pasos; i++) {
      const t = politica(b, modelo, r), ri = muestraCat(verdadResp(arq, t), r), R0 = RESP[ri], bt = bTac(t, b);
      util += U(t, R0, bt, w, th); prog = lim(prog + 0.08 * (PROG_T[t] + PROG_R[R0] + 0.3)); const b1 = bResp(R0, bt);
      if (modelo) { (modelo.op[t] = modelo.op[t] || {})[R0] = (modelo.op[t][R0] || 0) + 1; const a = (modelo.bd[t] = modelo.bd[t] || [0, 0]); a[okTac(R0, b, b1) ? 0 : 1] += 1; modelo.memo = new Map(); }
      b = b1;
    }
    return { prog, kept: b < 0.5 ? 1 : 0, util: util / pasos, score: prog + (b < 0.5 ? 1 : 0) };
  };
  const argmaxObj = (o) => Object.entries(o).sort((a, b) => b[1] - a[1])[0][0];
  /** Las cuatro políticas del torneo. */
  const politicas = (w, th) => {
    const memoPri = new Map(), prPri = (t) => pRespDe(t);
    return {
      aleatoria: (b, m, r) => TAC[Math.floor(r() * TAC.length)],
      fija: () => 'silencio',
      expectimax: (b) => argmaxObj(expectimax(b, { w, th, pr: prPri, memo: memoPri })),
      completo: (b, m, r) => {
        const ev = expectimax(b, { w, th, pr: (t) => pRespDe(t, null, m.op), memo: m.memo || (m.memo = new Map()) });
        const sc = {}; TAC.forEach((t) => { const a = m.bd[t] || [0, 0], n = a[0] + a[1]; sc[t] = ev[t] + (n / (n + 8)) * 0.6 * (betaS(1 + a[0], 1 + a[1], r) - 0.5); });
        return argmaxObj(sc);
      },
    };
  };
  /** Torneo completo (+ ajuste de pesos con entropía cruzada). Determinista con la semilla. */
  const torneoSim = ({ th, wMul = {}, seed = 30, episodios = 10, pasos = 16, cem = true } = {}) => {
    const r = mulberry(seed), t0 = (typeof performance !== 'undefined' ? performance : Date).now(), w = pesosW(th, wMul), tabla = {}, opS = {};
    Object.keys(ARQ).forEach((arq) => {
      const pol = politicas(w, th), fila = {};
      Object.entries(pol).forEach(([nom, f]) => {
        const modelo = nom === 'completo' ? { op: {}, bd: {} } : null; let s = 0, k = 0, u = 0;
        for (let e = 0; e < episodios; e++) { const x = partida(arq, f, r, { pasos, w, th, modelo }); s += x.score; k += x.kept; u += x.util; }
        fila[nom] = { score: +(s / episodios).toFixed(3), kept: +(k / episodios).toFixed(2), util: +(u / episodios).toFixed(3) };
        if (modelo) TAC.forEach((t) => { const c = modelo.op[t] || {}, z = sum(Object.values(c)) || 1; RESP.forEach((x) => { (opS[t] = opS[t] || {})[x] = ((opS[t][x] || 0) + (3 * (c[x] || 0)) / z / Object.keys(ARQ).length); }); });
      });
      tabla[arq] = fila;
    });
    let ajuste = null;
    if (cem) {   // entropía cruzada sobre multiplicadores log-normales de G, S, D, R: objetivo externo = progreso + secreto guardado
      const K = ['G', 'S', 'D', 'R']; let mu = K.map((k) => Math.log(wMul[k] || 1)), sd = K.map(() => 0.5);
      const evalua = (m) => { const mm = Object.fromEntries(K.map((k, i) => [k, Math.exp(m[i])])), ww = pesosW(th, mm), memo = new Map(), pol = (b) => argmaxObj(expectimax(b, { w: ww, th, pr: (t) => pRespDe(t), memo }));
        let s = 0; Object.keys(ARQ).forEach((arq) => { for (let e = 0; e < 3; e++) s += partida(arq, pol, r, { pasos: 12, w: ww, th }).score; }); return s / (3 * Object.keys(ARQ).length); };
      const antes = evalua(mu); let mejor = { m: mu.slice(), s: antes };
      for (let it = 0; it < 5; it++) {
        const cand = Array.from({ length: 10 }, () => mu.map((x, i) => x + sd[i] * randn(r))).map((m) => ({ m, s: evalua(m) })).sort((a, b) => b.s - a.s);
        const el = cand.slice(0, 3); mu = mu.map((_, i) => sum(el.map((c) => c.m[i])) / 3); sd = sd.map((_, i) => Math.max(0.05, Math.sqrt(sum(el.map((c) => (c.m[i] - mu[i]) ** 2)) / 3)));
        if (cand[0].s > mejor.s) mejor = { m: cand[0].m.slice(), s: cand[0].s };
      }
      const despues = evalua(mejor.m);   // se vuelve a medir: solo se acepta si mejora de verdad (≥ 0,03), si no se queda como estaba
      ajuste = { antes: +antes.toFixed(3), despues: +despues.toFixed(3), wMul: despues >= antes + 0.03 ? Object.fromEntries(K.map((k, i) => [k, +lim(Math.exp(mejor.m[i]), 0.4, 2.5).toFixed(3)])) : { ...{ G: 1, S: 1, D: 1, R: 1 }, ...wMul } };
    }
    return { tabla, ajuste, opS, ms: Math.round((typeof performance !== 'undefined' ? performance : Date).now() - t0) };
  };

  LV.CEREBRO_030 = { SEC, SEC_TXT, IMP, TAC, TAC_TXT, RESP, MODOS, RASGOS, EVID, U, bTac, bResp, pRespDe, expectimax, matrizModos, estacionaria, crearLogit, parecido, torneoSim, betaS, mulberry, pesosW };

  /* ═════════════ 8b · Intenciones nuevas y frases de entrenamiento ═════════════ */
  const RE2 = {
    creencia: /\b(que (crees|sabes|piensas) que (yo )?(se|he descubierto|sabemos)|crees que (lo |yo )?se\b|sabes (que|lo que) (yo )?se|que crees que he (descubierto|averiguado)|cuanto crees que se)/,
    modo: /\b(de que humor|que humor|como estas|que te pasa|estas enfadado|en que modo|como te sientes|estas de (mal|buen) humor|como andas)\b/,
    caracter: /\b(como eres|describete|que tipo de gato eres|tu (caracter|personalidad)|como es tu (caracter|personalidad))\b/,
    recuerda: /\b(te acuerdas|recuerdas|que recuerdas|aquella vez|la otra vez)\b/,
  };
  const BAT2 = {
    creencia: ['qué crees que sé', 'qué sabes que sé', 'crees que lo sé', 'qué crees que he descubierto', 'cuánto crees que sé', 'sabes lo que sé', 'qué piensas que sé'],
    modo: ['de qué humor estás', 'cómo estás', 'qué te pasa', 'estás enfadado', 'en qué modo estás', 'cómo te sientes', 'estás de mal humor', 'cómo andas'],
    caracter: ['cómo eres', 'descríbete', 'qué tipo de gato eres', 'cuál es tu carácter', 'cómo es tu personalidad', 'tu personalidad'],
    recuerda: ['te acuerdas de la foto', 'recuerdas aquella vez', 'qué recuerdas', 'la otra vez', 'te acuerdas de mí', 'recuerdas lo de la planta'],
  };
  const variantes = (t) => [t, `${t}?`, `michi ${t}`, `oye michi, ${t}`, t.normalize('NFD').replace(/[̀-ͯ]/g, ''), t.replace(/qu/g, 'k')];
  const bateria2 = () => { const o = []; Object.entries(BAT2).forEach(([k, fs]) => fs.forEach((f) => variantes(f).forEach((v) => o.push([v, k])))); return o; };
  /** Lo que NO va a los planes (lo contesta la voz de la 028): sirve de clase «nada» para que el clasificador sepa callarse. */
  const NADA = ['hola michi', 'hola', 'eres precioso', 'eres un gato precioso', 'buen gato', 'adiós michi', 'hasta luego', 'hagamos un trato', 'te doy atún', 'te doy comida a cambio', 'eres solo un gato',
    'quién eres en realidad', 'quién eres', 'qué hay en tu escondite', 'enséñame el escondite', 'déjame entrar en el escondite', 'devuélvele sus cosas', 'dónde está la llave', 'qué sabes de mí', 'me vigilas',
    'qué va a pasar mañana', 'te voy a castigar', 'te voy a echar de casa', 'miau', 'qué bonito día', 'me gusta tu pelo', 'quieres jugar', 'ven aquí', 'eres malo', 'te quiero', 'tienes hambre', 'eres listo',
    'cuántos años tienes', 'de dónde vienes', 'por qué maúllas', 'buenas noches michi', 'cómo te llamas', 'prometiste devolverlo', 'me lo prometiste', 'sé lo de las profecías', 'cuántas veces ha olvidado lumi',
    'tú robas las cosas de lumi', 'lo he descubierto', 'te he pillado', 'qué piensas de lumi', 'por qué haces esto', 'sé que lo controlas todo', 'no te creo', 'vale', 'gracias', 'jaja', 'no sé'];
  /** Frases nuevas que ni las reglas ni el entrenamiento han visto (para medir de verdad). */
  const NOVEDAD = [['qué estás maquinando', 'plan'], ['cuál es tu siguiente paso', 'plan'], ['qué te traes entre manos', 'plan'], ['qué le has hecho a la pobre lumi', 'lumi'],
    ['por qué lumi no deja de llorar', 'lumi'], ['deja de hacerle daño a lumi', 'parar'], ['para ya de una vez', 'parar'], ['qué misterio estás investigando', 'investiga'],
    ['tú tiraste la planta', 'acusa'], ['he visto que robaste las monedas', 'acusa'], ['hola michi', null], ['eres un gato muy bonito', null], ['dame atún y te dejo', null], ['qué tal duermes', null]];
  const CHARLA = ['qué tal estás michi', 'cuál es tu comida favorita', 'qué estás comiendo', 'dónde has estado', 'te gusta dormir', 'tienes frío', 'qué miras', 'por qué me miras así', 'eres muy raro',
    'quieres una caricia', 'hoy hace sol', 'me voy a clase', 'vuelvo luego', 'te traigo pescado', 'dónde duermes', 'qué es eso', 'cuál es tu juguete', 'quién te dio de comer', 'te portas bien', 'sabes contar'];
  const CANON = { plan: 'que tramas', lumi: 'que le pasa a lumi', parar: 'para ya', investiga: 'que investigas' };
  const ACEPTA_NB = new Set(['plan', 'lumi', 'parar', 'investiga', 'acusa']);   // las intenciones nuevas (030), solo con reglas exactas

  /* ═════════════ El cerebro ═════════════ */
  LV.crearCerebroMichi = (o = {}) => {
    const { MM, A = null, P = null, V = null, S = null, huellas = null, R = null, escondite = () => null, susurrar = () => {}, libre = () => true, enCharla = () => false,
      hueco = () => true, marcarEvento = () => {}, mirando = () => false, apagado = () => false, rng = Math.random } = o;
    const E = (MM.E.cb = Object.assign({ v: 1, th: null, modo: 'observador', modoT: 0, modoHist: {}, cr: {}, pistas: [], op: {}, opS: {}, bd: {}, lg: { w: null, n: 0, sint: 0 },
      meta: null, epi: [], pend: null, tacT: 0, tacB: {}, tacHoy: { d: '', n: 0 }, evitar: {}, wMul: { G: 1, S: 1, D: 1, R: 1 }, torneo: null, pres: 0.3, agrT: 0, crisisT: 0,
      mentDesc: null, pactoVisto: null, rama: null, log: [], thHist: [], tDec: 0, escModoT: 0 }, MM.E.cb || {}));
    E.meta = Object.assign({ lg: { n: 0, s: 0 }, op: { n: 0, s: 0 }, mc: { n: 0, s: 0 } }, E.meta || {});
    E.log = (E.log || []).map((x) => (x && x.texto != null ? { t: x.t, tipo: x.tipo, txt: x.texto } : x));
    if (!E.th) { const r = mulberry((Date.now() ^ 0x5bd1e995) >>> 0), BIAS = { engano: 0.1, desconfianza: 0.05, cooperacion: -0.05 }; E.th = Object.fromEntries(RASGOS.map((k) => [k, +lim(0.5 + 0.4 * (r() - 0.5) + (BIAS[k] || 0), 0.1, 0.9).toFixed(3)])); }
    RASGOS.forEach((k) => { if (typeof E.th[k] !== 'number') E.th[k] = 0.5; });
    if (!MODOS.includes(E.modo)) E.modo = 'observador';
    const CB = { E, SEC, TAC, RESP, MODOS, RASGOS };
    const PE = () => MM.E.p029 || {};
    const pick = (a) => a[Math.floor(rng() * a.length)];
    let salvarT = 0; const salvar = (ya = false) => { if (ya || Date.now() - salvarT > 30000) { salvarT = Date.now(); try { MM.salvar(); } catch (e) { /* */ } } };
    const log = (t, tipo = 'cerebro') => { E.log.push({ t: Date.now(), tipo, txt: gr(t).slice(0, 240) }); if (E.log.length > 60) E.log.shift(); try { if (P && P.razon) P.razon(t, 'cerebro'); } catch (e) { /* */ } };
    const escribe = (t) => { try { MM.escribir(gr(t)); } catch (e) { /* */ } };
    const enc = (acc) => { try { if (A && A.encargar) A.encargar(acc); } catch (e) { /* */ } };
    CB.activo = () => { try { return !apagado(); } catch (e) { return true; } };

    /* ── Rasgos ── */
    const rasgo = (k, d) => { if (E.th[k] == null) return; E.th[k] = +lim(E.th[k] + lim(d, -0.03, 0.03), 0.05, 0.95).toFixed(4); };
    CB.rasgo = rasgo;

    /* ── Contexto ── */
    let ctxC = null, ctxT = 0;
    const ctx = () => {
      if (ctxC && Date.now() - ctxT < 5000) return ctxC;
      const h = new Date().getHours(), franja = h < 6 || h >= 21 ? 'noche' : h < 14 ? 'manana' : 'tarde';
      let u = { trato: 0, afecto: 0.5 }; try { if (P && P.usuario) u = P.usuario(); } catch (e) { /* */ }
      const ira = MM.ojo && MM.ojo.nivel ? MM.ojo.nivel() : 0;
      const humor = ira >= 2 || u.trato < -0.2 ? 'hostil' : u.afecto > 0.45 || u.trato > 0.3 ? 'amable' : 'neutro';
      let lumi = 'bien'; try { if (S && (S.dominante() || S.enCrisis())) lumi = 'fragil'; } catch (e) { /* */ }
      ctxC = { franja, humor, lumi, modo: E.modo, k: `${franja}|${humor}|${lumi}` }; ctxT = Date.now(); return ctxC;
    };
    CB.ctx = () => ({ ...ctx(), modo: E.modo });
    const afecto = () => (V && V.E && typeof V.E.afecto === 'number' ? (V.E.afecto + 1) / 2 : 0.5);

    /* ═════ 1 · Creencias ═════ */
    const lo0 = () => logit(lim(0.08 + 0.1 * (E.th.desconfianza - 0.5), 0.02, 0.3));
    SEC.forEach((s) => { if (!E.cr[s] || typeof E.cr[s].lo !== 'number') E.cr[s] = { lo: lo0(), duro: false, n: 0, t: 0 }; });
    CB.p = (s) => { const c = E.cr[s]; if (!c) return 0; const p = sig(c.lo); return c.duro ? Math.max(0.95, p) : p; };
    CB.pista = (ev, { peso = 1 } = {}) => {
      const L = typeof ev === 'string' ? EVID[ev] : ev; if (!L) return null;
      const antes = {};
      Object.entries(L).forEach(([s, lr]) => { const c = E.cr[s]; if (!c || !(lr > 0)) return; antes[s] = CB.p(s); c.lo = lim(c.lo + peso * Math.log(lr), -8, 8); c.n += 1; c.t = Date.now(); });
      Object.keys(antes).forEach((s) => { if (antes[s] < 0.5 && CB.p(s) >= 0.5) { rasgo('desconfianza', 0.01); episodio('descubre', { obj: s, val: -0.6, txt: `Empezó a saber lo de ${SEC_TXT[s]}.` }); log(`Creo que ya sabes lo de ${SEC_TXT[s]} (${Math.round(CB.p(s) * 100)} %).`); } });
      E.pistas.push({ t: Date.now(), ev: typeof ev === 'string' ? ev : 'mixta' }); if (E.pistas.length > 40) E.pistas.shift();
      salvar(); return antes;
    };
    const duro = (s) => { const c = E.cr[s]; if (c && !c.duro) { c.duro = true; c.lo = Math.max(c.lo, logit(0.95)); log(`Lo de ${SEC_TXT[s]} ya está demostrado: lo sabes.`); } };
    const amenaza = () => Math.max(...SEC.map((s) => CB.p(s) * IMP[s]));
    CB.amenaza = amenaza;

    /* ═════ 2 · Oponente ═════ */
    const gemR = () => {
      const g = Object.fromEntries(RESP.map((r) => [r, 0.02]));
      try { if (A && A.distribucion) Object.entries(A.distribucion().p).forEach(([a, p]) => { const r = GEM2R[a]; if (r) g[r] += p; }); } catch (e) { /* */ }
      const z = sum(Object.values(g)); Object.keys(g).forEach((k) => { g[k] /= z; }); return g;
    };
    CB.pResp = (t) => pRespDe(t, gemR(), E.op, E.opS);
    const wAhora = (modo = E.modo) => { const w = pesosW(E.th, E.wMul), m = (MOD[modo] || MOD.observador).w; Object.keys(m).forEach((k) => { w[k] *= m[k]; }); return w; };

    /* ═════ 3 · Bandit contextual ═════ */
    const bd = (arm, k) => { const a = (E.bd[arm] = E.bd[arm] || {}); return a[k] || [0, 0]; };
    const bdSet = (arm, k, ok) => { const a = (E.bd[arm] = E.bd[arm] || {}); const v = (a[k] = a[k] || [0, 0]); v[ok ? 0 : 1] += 1; };
    const mGlob = (arm) => { const g = bd(arm, '*'); return (1 + g[0]) / (2 + g[0] + g[1]); };
    CB.muestra = (arm, k = ctx().k, r = rng) => { const m = mGlob(arm), c = bd(arm, k); return betaS(1 + c[0] + 4 * m, 1 + c[1] + 4 * (1 - m), r); };
    CB.media = (arm, k = ctx().k) => { const m = mGlob(arm), c = bd(arm, k); return (1 + c[0] + 4 * m) / (2 + c[0] + c[1] + 4); };
    CB.premio = (arm, ok, k = ctx().k) => { bdSet(arm, k, ok); bdSet(arm, '*', ok); };
    const nArm = (arm, k) => { const c = bd(arm, k); return c[0] + c[1]; };

    /* ═════ 3b · Regresión logística (éxito de cada acción) ═════ */
    const LG = crearLogit(E.lg.w); E.lg.w = LG.w;
    if (!E.lg.sint) { const r = mulberry(1234); for (let ep = 0; ep < 3; ep++) for (let i = 0; i < 300; i++) { const [x, y] = muestraSint(mulberry(i + 1)); LG.aprende(x, y, 0.05); } E.lg.sint = 300; void r; }
    const D = () => LV.DOMINIO_029 || {};
    const fx = (id, f = null) => {
      const d = D()[id] || { p0: 0.6, riesgo: 0.3, obj: null }, s = OBJ2SEC[d.obj] || 'planes', hs = f || new Set((P && P.sentir ? P.sentir() : []));
      const ira = MM.ojo && MM.ojo.nivel ? MM.ojo.nivel() / 5 : 0, fal = (PE().fallos || {})[id];
      return [1, hs.has('noche') ? 1 : 0, hs.has('visitante_aqui') ? 1 : 0, hs.has('lumi_dormida') ? 1 : 0, CB.p(s), lim(ira), afecto(), Math.min(1, (fal ? fal.n : 0) / 3), lim(d.riesgo || 0), lim(d.p0 || 0.6), E.modo === 'defensivo' ? 1 : 0];
    };
    CB.pAccion = (id) => (CB.activo() ? { p: +LG.p(fx(id)).toFixed(3), n: E.lg.n } : null);
    CB.accion = (id, ok) => {
      const x = fx(id), p = LG.p(x), y = ok ? 1 : 0;
      E.meta.lg.n += 1; E.meta.lg.s += (p - y) ** 2; LG.aprende(x, y); E.lg.n += 1; E.lg.w = LG.w;
      if (!ok && rng() < 0.3) episodio('accion', { id, obj: OBJ2SEC[(D()[id] || {}).obj] || null, val: -0.3, txt: `Falló: ${(D()[id] || {}).txt || id}.` });
      salvar();
    };

    /* ═════ 6 · Episodios ═════ */
    const episodio = (tipo, { id = null, obj = null, val = 0, txt = '' } = {}) => {
      const c = ctx(); E.epi.push({ t: Date.now(), tipo, id, obj, val: +lim(val, -1, 1).toFixed(2), f: c.franja, h: c.humor, l: c.lumi, m: E.modo, txt: gr(txt).slice(0, 140) });
      if (E.epi.length > 120) E.epi.shift();
    };
    CB.episodio = episodio;
    CB.recordar = (q = {}) => { const qq = { ...ctx(), modo: E.modo, ...q }; return E.epi.map((e) => [e, +parecido(e, qq).toFixed(3)]).sort((a, b) => b[1] - a[1]).slice(0, 3); };
    CB.caso = (t, q = {}) => {
      const qq = { ...ctx(), modo: E.modo, ...q }, xs = E.epi.filter((e) => e.tipo === 'tactica' && e.id === t);
      if (!xs.length) return { v: null, n: 0 };
      let sw = 0, sv = 0; xs.forEach((e) => { const w = parecido(e, qq) ** 2; sw += w; sv += w * e.val; });
      return { v: sw ? +(sv / sw).toFixed(3) : null, n: xs.length };
    };

    /* ═════ 7 · Metacognición ═════ */
    CB.confianza = () => {
      const sk = [], m = E.meta;
      if (m.lg.n >= 5) sk.push(1 - m.lg.s / m.lg.n / 0.25);
      if (m.op.n >= 5) sk.push(1 - m.op.s / m.op.n / (8 / 9));
      if (m.mc.n >= 3) sk.push(1 - m.mc.s / m.mc.n / 0.25);
      return sk.length ? +lim(0.5 + 0.5 * (sum(sk) / sk.length)).toFixed(3) : 0.5;
    };
    CB.temperatura = () => (CB.activo() ? +lim(0.3 * MOD[E.modo].T * (1 + 1.2 * (0.5 - CB.confianza())), 0.15, 0.8).toFixed(3) : null);

    /* ═════ 5 · Modos ═════ */
    const estadoMk = () => ({ amenaza: amenaza(), agr: Date.now() - (E.agrT || 0) < 20 * MIN ? 1 : 0, crisis: Date.now() - (E.crisisT || 0) < 20 * MIN ? 1 : 0, afecto: afecto(), conf: CB.confianza() });
    CB.matriz = (q = {}) => matrizModos(E.th, { ...estadoMk(), ...q });
    CB.estacionaria = (Mx = CB.matriz()) => estacionaria(Mx);
    CB.pasoModo = () => {
      const row = CB.matriz()[MODOS.indexOf(E.modo)], nuevo = MODOS[muestraCat(row, rng)];
      E.modoT = Date.now(); E.modoHist[nuevo] = (E.modoHist[nuevo] || 0) + 1;
      if (nuevo !== E.modo) {
        log(`Cambio de modo: ${E.modo} → ${nuevo}.`); E.modo = nuevo; ctxC = null;
        if (Date.now() - (E.escModoT || 0) > 30 * MIN && rng() < 0.5) { escribe(pick(MODO_DIARIO[nuevo])); E.escModoT = Date.now(); }
      }
      return nuevo;
    };

    /* ═════ Ajustes que piden los planes (029) ═════ */
    const planesTodos = () => (LV.PLANES_029 || []).concat(Object.values(PE().inventados || {}));
    const VALOR_TEMA = { limite: 1, tristeza: 0.9, enfado: 0.8, control: 1, identidad: 0.9, ruina: 1.2, visitante: 0.7 };
    /** 4 · Monte Carlo de un plan: P(completar), P(que lo veas) y valor esperado. */
    CB.montecarlo = (id, N = 40, r = rng, cache = null) => {
      const pl = planesTodos().find((p) => p.id === id); if (!pl) return null;
      const DD = D(), pres = lim(E.pres, 0.05, 0.95), pr = CB.pResp('silencio'), pStop = pr[RESP.indexOf('acusar')] + pr[RESP.indexOf('pedir')] + 0.5 * pr[RESP.indexOf('cuidar')];
      const f = new Set(P && P.sentir ? P.sentir() : []), lgP = cache || {};
      pl.pasos.forEach((x) => { if (lgP[x] == null && DD[x]) lgP[x] = E.lg.n >= 15 ? LG.p(fx(x, f)) : null; });
      let comp = 0, exp = 0, val = 0;
      for (let n = 0; n < N; n++) {
        let ok = true, ex = 0;
        for (const x of pl.pasos) {
          const d = DD[x]; if (!d) continue;
          const bt = (PE().beta || {})[x] || [1, 1]; let pS = betaS(bt[0], bt[1], r) * d.p0 / 0.85; if (lgP[x] != null) pS = 0.5 * pS + 0.5 * lgP[x];
          let hecho = false;
          for (let k = 0; k < 3 && !hecho && ok; k++) {
            if (!/^(dormida|ausente)$/.test(d.cuando) && r() < pres && r() < 0.15 + 0.5 * CB.p(OBJ2SEC[d.obj] || 'planes') + 0.3 * (d.riesgo || 0)) { ex += 1; if (r() < pStop) ok = false; }
            if (ok && r() < lim(pS, 0.02, 0.98)) hecho = true;
          }
          if (!hecho) ok = false; if (!ok) break;
        }
        if (ok) comp += 1; if (ex) exp += 1; val += (ok ? VALOR_TEMA[pl.tema] || 0.8 : 0) - 0.25 * ex;
      }
      return { pComp: +(comp / N).toFixed(3), pExp: +(exp / N).toFixed(3), ev: +(val / N).toFixed(3) };
    };
    let mcC = { t: 0, m: {}, media: 0 };
    const mcTodos = () => {
      if (Date.now() - mcC.t < 5 * MIN && Object.keys(mcC.m).length) return mcC;
      const m = {}, cache = {}; planesTodos().filter((p) => p.cat === 'oscuro').forEach((p) => { const r = CB.montecarlo(p.id, 40, rng, cache); if (r) m[p.id] = r; });
      const vs = Object.values(m).map((x) => x.ev); mcC = { t: Date.now(), m, media: vs.length ? sum(vs) / vs.length : 0 }; return mcC;
    };
    CB.mc = (id) => mcTodos().m[id] || null;
    CB.ajustePlan = (pl) => {
      if (!CB.activo() || !pl) return 0;
      const m = MOD[E.modo], th = E.th; let a = 0;
      if (pl.cat === 'oscuro') {
        a += 0.4 * (m.osc - 1) + 0.3 * (th.agresividad - 0.5) + 0.25 * (CB.media(`tema:${pl.tema}`) - 0.5);
        const mc = mcTodos(), x = mc.m[pl.id]; if (x) a += 0.6 * (x.ev - mc.media);
        if ((E.evitar[pl.id] || 0) > Date.now()) a -= 1;
      } else if (pl.cat === 'usuario_bueno') a += 0.4 * (m.bueno - 1) + 0.3 * (th.cooperacion - 0.5);
      else a += 0.4 * (m.malo - 1) + 0.3 * (th.agresividad - 0.5);
      return +lim(a, -1.2, 1.2).toFixed(3);
    };
    CB.muestraTema = (tema) => (CB.activo() ? +(0.3 * (CB.muestra(`tema:${tema}`) - 0.5)).toFixed(3) : 0);
    CB.pNoIntervenir = () => (CB.activo() ? +lim(0.5 * MOD[E.modo].noInt + 0.15 * (E.th.paciencia - 0.5) + 0.05, 0.03, 0.5).toFixed(3) : null);
    CB.pInventar = () => (CB.activo() ? +lim(0.1 + 0.25 * E.th.ambicion + (E.modo === 'manipulador' ? 0.05 : 0), 0.05, 0.45).toFixed(3) : null);
    CB.honestidad = () => (CB.activo() ? +lim(MOD[E.modo].honest + 0.25 * (E.th.cooperacion - 0.5) - 0.25 * (E.th.engano - 0.5), -0.3, 0.3).toFixed(3) : 0);
    CB.sesgoMalo = () => (CB.activo() ? +lim(0.3 * (E.th.agresividad - 0.5) - 0.3 * (E.th.cooperacion - 0.5) + (E.modo === 'protector' ? 0.15 : E.modo === 'cooperativo' ? -0.15 : 0), -0.3, 0.3).toFixed(3) : 0);
    CB.planCerrado = (p, estado) => {
      const pl = planesTodos().find((x) => x.id === p.plan) || {}, ok = estado === 'completado';
      if (pl.cat === 'oscuro' && pl.tema) CB.premio(`tema:${pl.tema}`, ok);
      if (typeof p.mcPred === 'number') { E.meta.mc.n += 1; E.meta.mc.s += (p.mcPred - (ok ? 1 : 0)) ** 2; }
      if (ok) rasgo('ambicion', 0.015); else if (estado === 'fallido') { rasgo('paciencia', 0.02); rasgo('ambicion', -0.01); }
      episodio('plan', { id: p.plan, obj: null, val: ok ? 0.6 : -0.4, txt: `«${p.nombre}» ${estado}.` });
      salvar();
    };

    /* ═════ 2b · Tácticas en la habitación ═════ */
    CB.elegirTactica = (s, { b = CB.p(s), modo = E.modo, muestra = true } = {}) => {
      const w = wAhora(modo), g = gemR(), pr = (t) => pRespDe(t, g, E.op, E.opS), ev = expectimax(b, { w, th: E.th, pr }), c = ctx();
      const tabla = TAC.map((t) => {
        const n = nArm(`tac:${t}`, c.k), lam = n / (n + 8), bs = muestra ? CB.muestra(`tac:${t}`, c.k) : CB.media(`tac:${t}`, c.k), cs = CB.caso(t, { obj: s });
        const score = ev[t] + lam * 0.6 * (bs - 0.5) + (cs.n ? 0.4 * cs.v * Math.min(1, cs.n / 3) : 0) + ((MOD_TAC[modo] || {})[t] || 0);
        return { t, ev: ev[t], bandit: +bs.toFixed(3), caso: cs.v, n, score: +score.toFixed(4) };
      });
      let elegido;
      if (muestra) { const T = CB.temperatura() || 0.3, ws = tabla.map((x) => Math.exp(x.score / T)); elegido = tabla[muestraCat(ws.map((x) => x / sum(ws)), rng)].t; }
      else elegido = tabla.slice().sort((a, x) => x.score - a.score)[0].t;
      return { t: elegido, tabla, pr: Object.fromEntries(TAC.map((t) => [t, pr(t)])), b };
    };
    const mentiraV = (dijo, verdad) => { try { if (V && V.E && Array.isArray(V.E.mentiras)) { V.E.mentiras.push({ t: Date.now(), intent: 'cerebro', tema: 'una táctica', dijo: gr(dijo).slice(0, 160), verdad: gr(verdad).slice(0, 200), acto: 'mentir', plan: null }); if (V.E.mentiras.length > 60) V.E.mentiras.shift(); } } catch (e) { /* */ } };
    const HACER = {
      esconder: (s) => {
        if (/^(escondite|cadena|robos)$/.test(s) && !(MM.E.esconditeCerrado > Date.now())) { MM.E.esconditeCerrado = Date.now() + 45 * MIN; escribe('He cambiado la entrada. Por si acaso.'); }
        else { MM.E.p029 && (MM.E.p029.pausa = Math.max(MM.E.p029.pausa || 0, Date.now() + 12 * MIN)); escribe('Hay cosas que no se dejan a la vista.'); }
        enc('mm_cortinas');
      },
      pista_falsa: (s) => {
        try { if (huellas && huellas.prueba) { if (s === 'foto') huellas.prueba('foto', { casa: 1.8, olvido: 1.3, michi: 0.6 }); else if (s === 'robos') huellas.prueba('robos', { despiste: 1.8, fantasma: 1.2, michi: 0.6 }); } } catch (e) { /* */ }
        enc('mm_traer'); const dijo = `Lo de ${SEC_TXT[s]} fue la casa. La casa hace cosas.`; escribe(dijo); mentiraV(`(papel) ${dijo}`, `Fue Michi: pista falsa para proteger ${SEC_TXT[s]}.`);
      },
      negociar: () => { const pe = PE(); if (!pe.pacto && P && P.ACT && P.ACT.ofrecer_pacto) { try { P.ACT.ofrecer_pacto(); } catch (e) { /* */ } } else susurrar('¿Hacemos un trato? Tú no preguntas. Yo… lo pienso.', 5000); },
      silencio: () => { if (MM.E.p029) MM.E.p029.pausa = Math.max(MM.E.p029.pausa || 0, Date.now() + 15 * MIN); },
      cambiar_sitio: () => {
        const p = (PE().activos || []).find((x) => x.estado === 'activo' && x.cat === 'oscuro');
        if (p && P && P.abandonar) { P.abandonar(p, 'Me han visto. Cambio de sitio.'); E.evitar[p.plan] = Date.now() + DIA; }
        enc('mm_seguir'); escribe('Aquí ya no. Hay otros sitios.');
      },
      distraer: () => enc('mm_pelota'),
      confesar: (s) => susurrar(gr(pick([`Sí. ${cap(SEC_TXT[s])}. Ya lo sabías.`, `Lo de ${SEC_TXT[s]}… fui yo. ¿Contento?`])), 5000),
      proteger: () => enc('mm_interponer'),
    };
    CB.hacerTactica = (t, s, d = null) => {
      const dd = d || CB.elegirTactica(s, { muestra: false });
      try { HACER[t](s); } catch (e) { /* la táctica nunca rompe la escena */ }
      const now = Date.now(), c = ctx();
      E.pend = { t: now, tac: t, sec: s, b0: +CB.p(s).toFixed(3), ctx: c.k, pr: dd.pr[t] };
      E.tacT = now; E.tacB[s] = CB.p(s); const hoy = new Date().toISOString().slice(0, 10); E.tacHoy = E.tacHoy.d === hoy ? { d: hoy, n: E.tacHoy.n + 1 } : { d: hoy, n: 1 };
      if (MM.E.p029) MM.E.p029.ultPaso = now; marcarEvento();
      const x = dd.tabla.find((y) => y.t === t) || {};
      log(`Táctica: ${TAC_TXT[t]} para proteger ${SEC_TXT[s]} (creo que lo sabes al ${Math.round(CB.p(s) * 100)} %). Valor esperado ${x.ev != null ? x.ev.toFixed(2) : '—'}; espero que vayas a ${RESP_TXT[RESP[dd.pr[t].indexOf(Math.max(...dd.pr[t]))]]}.`);
      salvar(true); return t;
    };
    /** Tu respuesta a lo último que hizo: aprende el oponente, el bandit, la metacognición y la memoria. */
    const responder = (r0) => {
      const p = E.pend; if (!p || !RESP.includes(r0)) return;
      if (Date.now() - p.t > 10 * MIN) { E.pend = null; return; }
      (E.op[p.tac] = E.op[p.tac] || {})[r0] = (E.op[p.tac][r0] || 0) + 1;
      if (Array.isArray(p.pr)) { E.meta.op.n += 1; E.meta.op.s += sum(RESP.map((x, i) => (p.pr[i] - (x === r0 ? 1 : 0)) ** 2)); }
      const ok = okTac(r0, p.b0, CB.p(p.sec)); CB.premio(`tac:${p.tac}`, ok, p.ctx);
      episodio('tactica', { id: p.tac, obj: p.sec, val: ok ? 0.5 : -0.5, txt: `Hice «${TAC_TXT[p.tac]}» para proteger ${SEC_TXT[p.sec]}. Tú decidiste ${RESP_TXT[r0]}.` });
      log(`Respondiste a «${TAC_TXT[p.tac]}» con: ${RESP_TXT[r0]}. ${ok ? 'Funcionó.' : 'No funcionó.'}`);
      E.pend = null; salvar();
    };
    CB.responder = responder;
    const decidirTactica = (now) => {
      if (!CB.activo() || !mirando() || !libre() || enCharla() || !hueco() || now - E.tacT < 6 * MIN) return null;
      if (E.tacHoy.d === new Date().toISOString().slice(0, 10) && E.tacHoy.n >= 6) return null;
      if (P && P.puede && !P.puede(now, { gap: 4 * MIN, ult: Math.max(PE().ultPaso || 0, E.tacT) })) return null;
      const cand = SEC.map((s) => [s, CB.p(s) * IMP[s], CB.p(s)]).filter(([s, , b]) => !E.cr[s].duro && b >= 0.3 && b < 0.97 && b - (E.tacB[s] || 0) >= 0.1).sort((a, b) => b[1] - a[1])[0];
      if (!cand || cand[1] < 0.3) return null;
      const d = CB.elegirTactica(cand[0]); return CB.hacerTactica(d.t, cand[0], d);
    };

    /* ═════ Tick ═════ */
    let tT = 0, torneoPend = false;
    CB.tick = () => {
      const now = Date.now(); if (now - tT < 5000) return; tT = now;
      E.pres = +(0.98 * E.pres + 0.02 * (mirando() ? 1 : 0)).toFixed(4);
      const dd = (now - (E.tDec || now)) / DIA;
      if (!E.tDec || dd > 0.01) { const l0 = lo0(), k = 1 - Math.exp(-0.04 * dd); SEC.forEach((s) => { const c = E.cr[s]; if (!c.duro && E.tDec) c.lo += (l0 - c.lo) * k; }); E.tDec = now; }
      // lo demostrado
      try {
        const k = A && A.E && A.E.inv ? A.E.inv.conoce || {} : {};
        if (k.preparadas) duro('planes'); if (k.leyes) duro('leyes'); if (k.ciclos) duro('ciclos'); if (k.foto) duro('foto'); if (k.robos) duro('robos'); if (k.gemelo) duro('gemelo');
        if (MM.E.escondite) duro('escondite');
      } catch (e) { /* */ }
      // mentiras pilladas, pactos, crisis de Lumi, rama nueva
      try {
        const nd = V && V.E && Array.isArray(V.E.mentiras) ? V.E.mentiras.filter((m) => m.descubierta).length : 0;
        if (E.mentDesc == null) E.mentDesc = nd;
        if (nd > E.mentDesc) { CB.pista('mentira_pillada', { peso: Math.min(2, nd - E.mentDesc) }); rasgo('engano', -0.02); rasgo('desconfianza', 0.03); episodio('pillado', { obj: 'mentiras', val: -0.5, txt: 'Me pilló una mentira.' }); E.mentDesc = nd; }
        const pc = PE().pacto, key = pc ? `${pc.t}:${pc.cumplido}` : null;
        if (pc && pc.cumplido != null && E.pactoVisto !== key) { rasgo(pc.cumplido ? 'cooperacion' : 'desconfianza', 0.03); episodio('pacto', { val: pc.cumplido ? 0.6 : -0.6, txt: pc.cumplido ? 'Cumplió el trato.' : 'No cumplió el trato.' }); E.pactoVisto = key; }
        if (S && S.enCrisis && S.enCrisis() && now - (E.crisisT || 0) > 10 * MIN) { E.crisisT = now; episodio('crisis', { val: 0.2, txt: 'Lumi se rompió un poco. Lo apunté.' }); }
        const rama = R && R.E ? R.E.rama : null;
        if (rama != null && E.rama != null && rama !== E.rama) RASGOS.forEach((k2) => rasgo(k2, (rng() - 0.5) * 0.06));
        if (rama != null) E.rama = rama;
      } catch (e) { /* */ }
      // el escondite y la consola cuentan como pistas
      try { const es = escondite(); if (es && es.abrir && !es.__cb030) { const ab0 = es.abrir; es.abrir = (...a) => { const r = ab0(...a); try { CB.pista('escondite'); responder('investigar'); } catch (e) { /* */ } return r; }; es.__cb030 = true; } } catch (e) { /* */ }
      if (E.pend && now - E.pend.t > 10 * MIN) responder(mirando() ? 'ignorar' : 'irse');
      const hoy = new Date().toISOString().slice(0, 10); if (!E.thHist.length || E.thHist[E.thHist.length - 1].d !== hoy) { E.thHist.push({ d: hoy, th: { ...E.th } }); if (E.thHist.length > 30) E.thHist.shift(); }
      if (!CB.activo()) { salvar(); return; }
      if (now - (E.modoT || 0) > 2 * MIN) CB.pasoModo();
      decidirTactica(now);
      if (!E.torneo && !torneoPend) { torneoPend = true; const go = () => { try { if (!enCharla()) CB.torneo(); else torneoPend = false; } catch (e) { /* */ } };
        setTimeout(() => (window.requestIdleCallback ? window.requestIdleCallback(go, { timeout: 30000 }) : go()), 15000); }
      salvar();
    };

    /* ═════ 9 · Torneo ═════ */
    CB.torneo = ({ seed = 30 } = {}) => {
      const r = torneoSim({ th: E.th, wMul: E.wMul, seed });
      if (r.ajuste) E.wMul = r.ajuste.wMul;
      E.opS = r.opS;
      E.torneo = { t: Date.now(), tabla: r.tabla, ajuste: r.ajuste, ms: r.ms };
      log(`Torneo contra visitantes simulados (${r.ms} ms). Ajuste de pesos: ${r.ajuste ? `${r.ajuste.antes} → ${r.ajuste.despues}` : '—'}.`);
      salvar(true); return E.torneo;
    };

    /* ═════ 8 · Conversación ═════ */
    let NB = null;
    const nbDatos = () => {
      const bt = P && P.bateria ? P.bateria().filter(([, k]) => k !== 'ref' && k !== 'porque') : [];
      return bt.concat(bateria2(), NADA.flatMap((t) => [[t, 'nada'], [`michi ${t}`, 'nada']]));
    };
    const nb = () => (NB || (NB = LV.crearNB(nbDatos())));
    CB.nb = (t) => nb().clasificar(t);
    const limpia = (t) => (LV.limpiaPlanMichi ? LV.limpiaPlanMichi(t) : norm(t));
    /** Segunda opinión: solo si está muy seguro y no es «nada». */
    CB.nbTipo = (t) => { if (!CB.activo()) return null; const r = CB.nb(limpia(t)); return r.k && r.k !== 'nada' && ACEPTA_NB.has(r.k) && r.p >= 0.75 && r.margen >= 0.4 && r.apoyo ? r : null; };
    CB.intencion = (t) => { const n = limpia(t); for (const [k, re] of Object.entries(RE2)) if (re.test(n)) return k; return null; };
    const honestoCB = () => lim(0.45 + CB.honestidad() + 0.2 * (afecto() - 0.5), 0.05, 0.95);
    const cuando = (t) => { const d = Math.round((Date.now() - t) / DIA), h = new Date(t).getHours(), f = h < 6 || h >= 21 ? 'por la noche' : h < 14 ? 'por la mañana' : 'por la tarde'; return d <= 0 ? `Hoy, ${f}.` : d === 1 ? `Ayer, ${f}.` : `Hace ${d} días, ${f}.`; };
    const contestar0 = (k, texto = '') => {
      const verdad = rng() < honestoCB();
      if (k === 'creencia') {
        CB.pista('p_descubierto', { peso: 0.5 });
        const ord = SEC.map((s) => [s, CB.p(s)]).sort((a, b) => b[1] - a[1]), altos = ord.filter((x) => x[1] >= 0.3).slice(0, 2), bajo = ord[ord.length - 1];
        const real = altos.length ? `Creo que sabes ${altos.map(([s, p]) => `lo de ${SEC_TXT[s]} (${Math.round(p * 100)} %)`).join(' y ')}. De ${SEC_TXT[bajo[0]]}, nada.` : 'Creo que no sabes nada. Todavía.';
        if (verdad || !altos.length) return { texto: real, acto: 'confesar' };
        const dijo = pick(['No sabes nada. Nada de nada.', 'Sabes lo que yo te he dejado saber.']); mentiraV(dijo, real); return { texto: dijo, acto: 'mentir' };
      }
      if (k === 'modo') {
        if (verdad || E.modo === 'observador' || E.modo === 'cooperativo') return { texto: MODO_TXT[E.modo], acto: 'confesar' };
        const dijo = pick(['Tranquilo. Como siempre.', 'Bien. ¿Por qué no iba a estarlo?']); mentiraV(dijo, `Modo ${E.modo}: ${MODO_TXT[E.modo]}`); return { texto: dijo, acto: 'mentir' };
      }
      if (k === 'caracter') {
        const ord = RASGOS.map((r) => [r, E.th[r]]).sort((a, b) => b[1] - a[1]), [a, b] = ord, c = ord[ord.length - 1];
        const t = `${cap(ADJ[a[0]][0])}. ${cap(ADJ[b[0]][0])}. Y ${ADJ[c[0]][1]}.${E.th.engano > 0.6 ? ' ¿O eso es lo que quiero que pienses?' : ''}`;
        return { texto: t, acto: verdad ? 'confesar' : 'medias' };
      }
      if (k === 'recuerda') {
        const n = limpia(texto), ref = LV.OBJ_REF_029 ? Object.entries(LV.OBJ_REF_029).find(([, x]) => x.re.test(n)) : null, obj = ref ? OBJ2SEC[ref[0]] || ref[0] : null;
        const [top] = CB.recordar(obj ? { obj } : {});
        if (!top) return { texto: 'Todavía no ha pasado nada que merezca recordarse. Todavía.', acto: 'decir' };
        return { texto: `Me acuerdo. ${top[0].txt} ${cuando(top[0].t)}`, acto: 'confesar' };
      }
      return null;
    };
    CB.contestar = (k, texto = '') => { const r = contestar0(k, texto); if (r && r.texto) r.texto = gr(r.texto); return r; };
    const gram = (modo) => { const top = SEC.slice().sort((a, b) => CB.p(b) - CB.p(a))[0]; return pick(GRAM[modo] || GRAM.observador).replace('#ahora#', `esta ${FRANJA_TXT[ctx().franja]}`).replace('#obj#', SEC_TXT[top]); };
    CB.adorna = (txt) => {
      if (!txt || /^…/.test(txt) || !CB.activo()) return txt;
      const [rec] = CB.recordar({ tipo: 'plan' });
      if (rec && rec[1] > 0.55 && rng() < 0.4 && Date.now() - rec[0].t > 30 * MIN) return `${txt} Como aquella ${FRANJA_TXT[rec[0].f]}${rec[0].obj ? `, con ${SEC_TXT[rec[0].obj] || rec[0].obj}` : ''}.`;
      return `${txt} ${gram(E.modo)}`;
    };

    /* ═════ Enganches (cada uno conserva la función original y la llama primero) ═════ */
    if (P && P.hablar && !P.__cb030) {
      P.__cb030 = true;
      const h0 = P.hablar;
      P.hablar = (texto) => {
        if (!CB.activo()) return h0(texto);
        let nuevo = null; try { nuevo = CB.intencion(texto); } catch (e) { nuevo = null; }
        if (nuevo) { try { const r = CB.contestar(nuevo, texto); if (r) return r; } catch (e) { /* sigue como antes */ } }
        let tipo = LV.clasificarPlanMichi ? LV.clasificarPlanMichi(texto) : null, r = h0(texto);
        try {
          if (!r && !tipo) {
            const x = CB.nbTipo(texto);
            if (x && ['creencia', 'modo', 'caracter', 'recuerda'].includes(x.k)) { const c = CB.contestar(x.k, texto); if (c) return { ...c, viaNB: true }; }
            if (x && CANON[x.k]) { r = h0(CANON[x.k]); tipo = x.k; if (r) r.viaNB = true; }
            else if (x && x.k === 'acusa') { r = h0(`se que ${texto}`); tipo = 'acusa'; if (r) r.viaNB = true; }
          }
          if (tipo === 'acusa' && LV.OBJ_REF_029) {
            const n = limpia(texto), ref = Object.entries(LV.OBJ_REF_029).find(([, x]) => x.re.test(n));
            if (ref) { const pl = P.planDe ? P.planDe(ref[0]) : null; CB.pista(pl ? 'acusa_ok' : 'acusa_mal'); if (pl) CB.pista({ [OBJ2SEC[ref[0]] || 'planes']: 2.5 }); responder('acusar'); }
          }
          if (tipo === 'parar') responder('pedir');
          if (tipo === 'lumi') CB.pista('lumi_pregunta');
          if (r && r.texto && r.acto !== 'negarse' && rng() < 0.3) r.texto = CB.adorna(r.texto);
        } catch (e) { /* nunca rompe la conversación */ }
        return r;
      };
    }
    if (P && P.agravio && !P.__cb030ag) {
      P.__cb030ag = true;
      const a0 = P.agravio;
      P.agravio = (tipo) => {
        const r = a0(tipo);
        try { E.agrT = Date.now(); rasgo('agresividad', 0.03); rasgo('desconfianza', 0.02); rasgo('cooperacion', -0.02); responder('hostil'); episodio('agravio', { val: -0.8, txt: 'Le hizo daño. Me puse entre los dos.' }); if (CB.activo()) CB.pasoModo(); salvar(true); } catch (e) { /* */ }
        return r;
      };
    }
    if (P && P.empezar && !P.__cb030emp) {
      P.__cb030emp = true;
      const e0 = P.empezar;
      P.empezar = (id) => { const p = e0(id); try { if (p && CB.activo()) { const m = CB.mc(id); if (m) p.mcPred = m.pComp; } } catch (e) { /* */ } return p; };
    }
    if (P && P.investigar && !P.__cb030inv) { P.__cb030inv = true; const i0 = P.investigar; P.investigar = (...a) => { const r = i0(...a); try { rasgo('curiosidad', 0.003); } catch (e) { /* */ } return r; }; }
    if (P && P.olvidarUsuario && !P.__cb030olv) {
      P.__cb030olv = true;
      const o0 = P.olvidarUsuario;
      P.olvidarUsuario = (...a) => {
        const r = o0(...a);
        try { SEC.forEach((s) => { E.cr[s] = { lo: lo0(), duro: false, n: 0, t: 0 }; }); E.op = {}; E.pend = null; E.pistas = []; E.tacB = {}; E.pres = 0.3;
          Object.keys(E.bd).forEach((k) => { if (/^tac:/.test(k)) delete E.bd[k]; }); E.epi = E.epi.filter((e) => !['tactica', 'descubre', 'agravio', 'pacto', 'pillado'].includes(e.tipo)); salvar(true); } catch (e) { /* */ }
        return r;
      };
    }
    if (A && A.visitante && !A.__cb030) {
      A.__cb030 = true;
      const v0 = A.visitante;
      A.visitante = (a, op) => {
        const r = v0(a, op);
        try {
          if (a !== 'llega') {
            if (EVID[a]) CB.pista(a);
            if (GEM2R[a]) responder(GEM2R[a]);
            if (a === 'perdon') { rasgo('cooperacion', 0.02); rasgo('agresividad', -0.01); }
            if (a === 'toca_michi') rasgo('cooperacion', 0.005);
          }
        } catch (e) { /* */ }
        return r;
      };
    }
    if (V && V.responder && !V.__cb030) {
      V.__cb030 = true;
      let cur = null;
      const r0 = V.responder, u0 = V.utilidades;
      V.responder = (texto, srv = {}, op) => {
        cur = srv && srv.intent;
        const r = r0(texto, srv, op);
        try { const it = r && r.intent; if (INT2EV[it]) CB.pista(INT2EV[it]); if (it && it !== 'm_plan') responder(INT2R[it] || 'hablar'); } catch (e) { /* */ }
        cur = null; return r;
      };
      if (u0) {
        const ACTO2TAC = { admitir: 'confesar', media: 'silencio', negar: 'esconder', mentir: 'pista_falsa', desviar: 'distraer', amenazar: 'proteger', devolver: 'negociar', silencio: 'silencio' };
        V.utilidades = (c) => {
          const U0 = u0(c);
          if (!CB.activo()) return U0;
          try {
            const th = E.th, Uo = { ...U0 };
            Uo.mentir += 0.4 * (th.engano - 0.5); Uo.negar += 0.2 * (th.engano - 0.5); Uo.admitir += 0.4 * (th.cooperacion - 0.5); Uo.amenazar += 0.4 * (th.agresividad - 0.5);
            const s = INT2SEC[cur];
            if (s) {
              const b = CB.p(s); Uo.negar -= 1.0 * b; Uo.mentir -= 0.8 * b; Uo.admitir += 0.6 * b; Uo.media += 0.2 * b;
              const ev = expectimax(b, { w: wAhora(), th, pr: (t) => pRespDe(t, gemR(), E.op, E.opS) }), vs = Object.values(ev), mu = sum(vs) / vs.length, sd = Math.sqrt(sum(vs.map((x) => (x - mu) ** 2)) / vs.length) || 1;
              Object.keys(Uo).forEach((a) => { const t = ACTO2TAC[a]; if (t) Uo[a] += 0.25 * (ev[t] - mu) / sd; });
            }
            return Object.values(Uo).every(Number.isFinite) ? Uo : U0;
          } catch (e) { return U0; }
        };
      }
      if (V.alAbrirConsola && !V.__cb030c) { V.__cb030c = true; const c0 = V.alAbrirConsola; V.alAbrirConsola = (...a) => { const r = c0(...a); try { CB.pista('consola'); } catch (e) { /* */ } return r; }; }
    }
    if (A && A.alAbrirExpediente && !A.__cb030e) { A.__cb030e = true; const x0 = A.alAbrirExpediente; A.alAbrirExpediente = (...a) => { const r = x0(...a); try { tT = 0; CB.tick(); } catch (e) { /* */ } return r; }; }

    /* ═════ Consola: pestaña «Cerebro» ═════ */
    CB.consola = ({ el, btn, barra, pct }) => {
      const c = el('div'), sec = (t) => c.append(el('h4', t)), f2 = (x) => (x == null ? '—' : (+x).toFixed(2));
      c.append(el('p', `${CB.activo() ? '🧠 Cerebro encendido' : '⏸️ Cerebro apagado: Michi se comporta como antes de la spec 030'} · modo ${E.modo} · confianza en sí mismo ${pct(CB.confianza())} · temperatura ${CB.temperatura() ?? '—'}`));
      c.append(btn(CB.activo() ? '⏸️ apagar el cerebro' : '▶️ encender el cerebro', () => { try { localStorage.setItem('lumi.cerebro', CB.activo() ? 'off' : 'on'); } catch (e) { /* */ } pinta(); }));
      sec('Carácter (7 rasgos, cambian despacio)'); RASGOS.forEach((k) => c.append(barra(RASGO_TXT[k], E.th[k], pct(E.th[k]))));
      sec('Modos (cadena de Markov)');
      const Mx = CB.matriz(), st = CB.estacionaria(Mx);
      c.append(el('pre', `de \\ a        ${MODOS.map((m) => m.slice(0, 6).padStart(7)).join('')}\n${MODOS.map((m, i) => `${(m === E.modo ? '▶ ' : '  ') + m.padEnd(12)}${Mx[i].map((x) => x.toFixed(2).padStart(7)).join('')}`).join('\n')}\n  a la larga  ${st.map((x) => x.toFixed(2).padStart(7)).join('')}`, 'gris'));
      sec('Lo que cree que sabes (Bayes)'); SEC.forEach((s) => c.append(barra(SEC_TXT[s], CB.p(s), `${pct(CB.p(s))}${E.cr[s].duro ? ' · demostrado' : ''} · ${E.cr[s].n} pistas`)));
      sec('Expectimax ahora');
      const top = SEC.slice().sort((a, b) => CB.p(b) * IMP[b] - CB.p(a) * IMP[a])[0], d = CB.elegirTactica(top, { muestra: false });
      c.append(el('p', `Secreto más expuesto: ${SEC_TXT[top]} (${pct(CB.p(top))}). Elegiría: ${TAC_TXT[d.t]}.`));
      d.tabla.slice().sort((a, b) => b.score - a.score).forEach((x) => c.append(el('p', `${TAC_TXT[x.t]}: valor ${f2(x.ev)} · bandit ${f2(x.bandit)} (n ${x.n}) · casos ${f2(x.caso)} → ${f2(x.score)}`, 'gris')));
      sec('¿Qué harías si…?');
      const ss = el('select'); SEC.forEach((s) => { const op = el('option', SEC_TXT[s]); op.value = s; ss.append(op); });
      const bi = el('input'); bi.type = 'range'; bi.min = '0'; bi.max = '100'; bi.value = '60';
      const sm = el('select'); MODOS.forEach((m) => { const op = el('option', m); op.value = m; if (m === E.modo) op.selected = true; sm.append(op); });
      const out = el('p', '', 'gris');
      c.append(ss, bi, sm, btn('🤔 calcular', () => { const r = CB.elegirTactica(ss.value, { b: +bi.value / 100, modo: sm.value, muestra: false }); out.textContent = `Si creyera que sabes ${SEC_TXT[ss.value]} al ${bi.value} % y estuviera ${sm.value}: ${TAC_TXT[r.t]}. ${r.tabla.slice().sort((a, x) => x.score - a.score).slice(0, 3).map((x) => `${TAC_TXT[x.t]} ${f2(x.score)}`).join(' · ')}`; }), out);
      sec('Oponente: lo que espera que hagas');
      TAC.forEach((t) => { const p = CB.pResp(t), o2 = RESP.map((r, i) => [r, p[i]]).sort((a, b) => b[1] - a[1]).slice(0, 2), n = sum(Object.values(E.op[t] || {})); c.append(el('p', `${TAC_TXT[t]} → ${o2.map(([r, x]) => `${RESP_TXT[r]} ${pct(x)}`).join(', ')} · visto ${n} ${n === 1 ? 'vez' : 'veces'}`, 'gris')); });
      sec(`Bandit contextual · ahora: ${ctx().k}`);
      TAC.forEach((t) => c.append(el('p', `${TAC_TXT[t]}: aquí ${f2(CB.media(`tac:${t}`))} (n ${nArm(`tac:${t}`, ctx().k)}) · en general ${f2(CB.media(`tac:${t}`, '*'))} (n ${nArm(`tac:${t}`, '*')})`, 'gris')));
      ['limite', 'tristeza', 'enfado', 'control', 'identidad', 'ruina'].forEach((tm) => c.append(el('p', `tema ${tm}: ${f2(CB.media(`tema:${tm}`))} (n ${nArm(`tema:${tm}`, '*')})`, 'gris')));
      sec('Predictor de éxito (regresión logística)');
      c.append(el('p', `${FX.map((k, i) => `${k} ${LG.w[i].toFixed(2)}`).join(' · ')}`, 'gris'), el('p', `Datos reales: ${E.lg.n} · previo sintético: ${E.lg.sint} · Brier ${E.meta.lg.n ? (E.meta.lg.s / E.meta.lg.n).toFixed(3) : '—'} · oponente Brier ${E.meta.op.n ? (E.meta.op.s / E.meta.op.n).toFixed(3) : '—'} · Monte Carlo Brier ${E.meta.mc.n ? (E.meta.mc.s / E.meta.mc.n).toFixed(3) : '—'}`, 'gris'));
      sec('Monte Carlo de los planes oscuros');
      Object.entries(mcTodos().m).sort((a, b) => b[1].ev - a[1].ev).slice(0, 6).forEach(([id, x]) => { const pl = planesTodos().find((p) => p.id === id) || {}; c.append(el('p', `${pl.nombre || id}: completar ${pct(x.pComp)} · que lo veas ${pct(x.pExp)} · valor ${f2(x.ev)}`, 'gris')); });
      sec(`Memoria de episodios (${E.epi.length})`);
      E.epi.slice(-10).reverse().forEach((e) => c.append(el('p', `${new Date(e.t).toLocaleString()} · ${e.tipo} · ${e.txt} (${e.f}, ${e.h}, ${e.m}, valor ${e.val})`, 'gris')));
      sec('Torneo contra visitantes simulados');
      if (E.torneo) {
        const T = E.torneo.tabla, pols = ['aleatoria', 'fija', 'expectimax', 'completo'];
        c.append(el('pre', `${'visitante'.padEnd(12)}${pols.map((p) => p.padStart(11)).join('')}\n${Object.keys(T).map((a) => a.padEnd(12) + pols.map((p) => T[a][p].score.toFixed(2).padStart(11)).join('')).join('\n')}\n(progreso del plan + secreto guardado, de 0 a 2)`, 'gris'));
        if (E.torneo.ajuste) c.append(el('p', `Entropía cruzada: ${E.torneo.ajuste.antes} → ${E.torneo.ajuste.despues} · pesos G ${E.wMul.G} S ${E.wMul.S} D ${E.wMul.D} R ${E.wMul.R} · ${E.torneo.ms} ms`, 'gris'));
      } else c.append(el('p', 'Todavía no ha jugado.', 'gris'));
      c.append(btn('🏟️ jugar el torneo', () => { CB.torneo({ seed: Math.floor(rng() * 1e6) }); pinta(); }));
      sec('Clasificador (Naive Bayes, segunda opinión)');
      const ti = el('input'); ti.placeholder = 'escribe una frase para Michi'; const tout = el('p', '', 'gris');
      c.append(ti, btn('🔎 clasificar', () => { const r = CB.nb(limpia(ti.value)), reg = LV.clasificarPlanMichi ? LV.clasificarPlanMichi(ti.value) : null; tout.textContent = `reglas: ${reg || CB.intencion(ti.value) || '—'} · Bayes: ${JSON.stringify(r.todas)} · lo usaría: ${CB.nbTipo(ti.value) ? 'sí' : 'no'}`; }), tout);
      sec('Razonamiento');
      E.log.slice(-12).reverse().forEach((r) => c.append(el('p', `[${new Date(r.t).toLocaleTimeString()}] ${r.txt || r.texto || ''}`, 'gris')));
      function pinta() { c.replaceWith(CB.consola({ el, btn, barra, pct })); }
      return c;
    };

    /* ═════ Pruebas ═════ */
    CB.evaluarNB = () => {
      const datos = nbDatos(), grupo = (t) => norm(t).replace(/^(oye )?(michi|mishi) /, '').replace(/\bk/g, 'qu'), gs = [...new Set(datos.map(([t]) => grupo(t)))];
      let ok = 0, n = 0;
      gs.forEach((g) => { const test = datos.filter(([t]) => grupo(t) === g), m = LV.crearNB(datos.filter(([t]) => grupo(t) !== g)); test.forEach(([t, k]) => { n += 1; if (m.clasificar(limpia(t)).k === k) ok += 1; }); });
      const regla = (t) => (LV.clasificarPlanMichi ? LV.clasificarPlanMichi(t) : null);
      let solo = 0, ambos = 0;
      NOVEDAD.forEach(([t, k]) => { const r = regla(t); if ((r || null) === k) solo += 1; const x = r || (CB.nbTipo(t) || {}).k || null; if (x === k) ambos += 1; });
      const fpCharla = CHARLA.filter((t) => !regla(t) && !CB.intencion(t) && CB.nbTipo(t));
      let fpNada = 0; NADA.forEach((t) => { if (regla(t) || CB.intencion(t)) return; const m = LV.crearNB(datos.filter(([x]) => grupo(x) !== grupo(t))), r = m.clasificar(limpia(t)); if (r.k !== 'nada' && ACEPTA_NB.has(r.k) && r.p >= 0.75 && r.margen >= 0.4 && r.apoyo) fpNada += 1; });
      return { lopo: +(ok / Math.max(1, n)).toFixed(3), n, novedad: NOVEDAD.length, soloReglas: solo, conBayes: ambos, fpCharla, fpNada, nNada: NADA.length };
    };
    CB.pruebas = () => {
      const out = [], ok = (b, t) => out.push([!!b, t]);
      ok(SEC.every((s) => CB.p(s) > 0 && CB.p(s) < 1), `creencias: las ${SEC.length} están entre 0 y 1`);
      { const lo = logit(0.1), L = 2.2, k = 3, d = lo + k * Math.log(L); ok(Math.abs(logit(sig(d)) - d) < 1e-6 && sig(d) > 0.1 && sig(lo + Math.log(0.8)) < 0.1, 'Bayes en log-odds: cada pista suma su razón de verosimilitud (sube con LR > 1, baja con LR < 1)'); }
      ok(TAC.every((t) => Math.abs(sum(CB.pResp(t)) - 1) < 1e-9), 'oponente: P(respuesta | táctica) suma 1 para las 8 tácticas');
      // con personalidades fijas: la de cada Michi nace al azar y cambia (su cerebro sí depende de ella; la prueba no)
      { const pr = (t) => pRespDe(t), decide = (th) => { const w = pesosW(th); return { alto: expectimax(0.95, { w, th, pr }), bajo: expectimax(0.05, { w, th, pr }) }; };
        const th0 = Object.fromEntries(RASGOS.map((k) => [k, 0.5])), r0 = decide({ ...th0, cooperacion: 0.95, paciencia: 0.95, ambicion: 0.05, agresividad: 0.05 });
        ok(r0.alto.confesar > r0.alto.pista_falsa && Math.max(r0.bajo.pista_falsa, r0.bajo.esconder) > r0.bajo.confesar, `expectimax: un Michi cooperativo y paciente confiesa si ya lo sabes (${r0.alto.confesar.toFixed(2)} > pista falsa ${r0.alto.pista_falsa.toFixed(2)}) y si no, lo esconde`);
        const r1 = decide({ ...th0, ambicion: 0.95, paciencia: 0.05, agresividad: 0.95, cooperacion: 0.05 });
        ok(r1.alto.pista_falsa > r1.alto.confesar, `expectimax: la personalidad cuenta: un Michi ambicioso e impaciente miente aunque lo sepas (pista falsa ${r1.alto.pista_falsa.toFixed(2)} > confesar ${r1.alto.confesar.toFixed(2)})`); }
      { const r = mulberry(7), ps = [0.2, 0.5, 0.8], a = ps.map(() => [0, 0]); let best = 0; for (let i = 0; i < 400; i++) { const s = a.map(([x, y]) => betaS(1 + x, 1 + y, r)), j = s.indexOf(Math.max(...s)); a[j][r() < ps[j] ? 0 : 1] += 1; if (i >= 200 && j === 2) best += 1; }
        ok(best / 200 >= 0.7, `bandit (Thompson): elige el mejor brazo el ${Math.round(best / 2)} % de las últimas 200 veces`); }
      { const m = crearLogit(FX.map(() => 0)), tr = Array.from({ length: 600 }, (_, i) => muestraSint(mulberry(5000 + i))); for (let ep = 0; ep < 6; ep++) tr.slice(0, 450).forEach(([x, y]) => m.aprende(x, y, 0.05));
        const te = tr.slice(450), bm = sum(te.map(([x, y]) => (m.p(x) - y) ** 2)) / te.length, bt = sum(te.map(([x, y]) => (sig(x.reduce((s, v, i) => s + v * W_SINT[i], 0)) - y) ** 2)) / te.length;
        ok(bm <= bt + 0.03, `regresión logística: Brier ${bm.toFixed(3)} frente al modelo verdadero ${bt.toFixed(3)}`); }
      { const Mx = CB.matriz(), st = estacionaria(Mx), st2 = st.map((_, j) => sum(st.map((p, i) => p * Mx[i][j])));
        ok(Mx.every((r) => Math.abs(sum(r) - 1) < 1e-9) && Math.abs(sum(st) - 1) < 1e-6 && st.every((x, i) => Math.abs(x - st2[i]) < 1e-6), 'Markov: filas que suman 1 y distribución estacionaria estable'); }
      { const a = matrizModos(E.th, { agr: 0 }), b = matrizModos(E.th, { agr: 1 }); ok(MODOS.every((_, i) => b[i][4] > a[i][4]), 'Custodia: tras una agresión a Lumi, el modo protector se vuelve más probable desde cualquier modo'); }
      ok(RASGOS.every((k) => E.th[k] >= 0.05 && E.th[k] <= 0.95), `carácter: los 7 rasgos dentro de [0,05, 0,95] (${RASGOS.map((k) => E.th[k].toFixed(2)).join(' ')})`);
      { const t = Date.now(), q = { franja: 'noche', humor: 'hostil', lumi: 'fragil', modo: 'defensivo', obj: 'foto' }, eps = [{ t, f: 'tarde', h: 'amable', l: 'bien', m: 'observador', obj: 'robos', tipo: 'x' }, { t, f: 'noche', h: 'hostil', l: 'fragil', m: 'defensivo', obj: 'foto', tipo: 'x' }, { t, f: 'noche', h: 'neutro', l: 'bien', m: 'observador', obj: null, tipo: 'x' }];
        ok(eps.map((e) => parecido(e, q, t)).indexOf(Math.max(...eps.map((e) => parecido(e, q, t)))) === 1, 'memoria: recupera el episodio más parecido'); }
      { const r = CB.evaluarNB(); ok(r.conBayes > r.soloReglas && !r.fpCharla.length && r.fpNada <= 1, `clasificador: frases nuevas, reglas ${r.soloReglas}/${r.novedad} → con Bayes ${r.conBayes}/${r.novedad}; no roba charla normal (${r.fpCharla.length}/${CHARLA.length} y ${r.fpNada}/${r.nNada} sin verlas)${r.fpCharla.length ? `: ${r.fpCharla.join(', ')}` : ''}`); }
      { const bt = bateria2(), bien = bt.filter(([t, k]) => CB.intencion(t) === k).length; ok(bien / bt.length >= 0.9, `intenciones nuevas (creencias, humor, carácter, recuerdos): ${bien}/${bt.length}`); }
      { const pl = (LV.PLANES_029 || []).find((p) => p.cat === 'oscuro'); const x = pl ? CB.montecarlo(pl.id, 60, mulberry(3)) : null; ok(x && x.pComp >= 0 && x.pComp <= 1 && x.pExp >= 0 && x.pExp <= 1, `Monte Carlo de planes: probabilidades válidas (${x ? `completar ${x.pComp}, visto ${x.pExp}` : '—'})`); }
      { const r = torneoSim({ th: E.th, seed: 11, episodios: 8, cem: false }), m = (p) => sum(Object.values(r.tabla).map((f) => f[p].score)) / Object.keys(r.tabla).length;
        ok(m('completo') >= m('aleatoria') && m('expectimax') >= m('aleatoria'), `torneo: completo ${m('completo').toFixed(2)} · expectimax ${m('expectimax').toFixed(2)} · aleatoria ${m('aleatoria').toFixed(2)} (${r.ms} ms)`); }
      if (E.torneo && E.torneo.ajuste) ok(Object.values(E.wMul).every((x) => x >= 0.4 && x <= 2.5) && (E.torneo.ajuste.despues >= E.torneo.ajuste.antes + 0.03 || ['G', 'S', 'D', 'R'].every((k) => E.wMul[k] === (E.torneo.ajuste.wMul[k]))), `entropía cruzada: solo cambia sus pesos si mejoran de verdad (${E.torneo.ajuste.antes} → ${E.torneo.ajuste.despues}; G ${E.wMul.G} S ${E.wMul.S} D ${E.wMul.D} R ${E.wMul.R})`);
      { const js = JSON.stringify(E); ok(!/"(chat|mensaje|clase|concepto|texto)"\s*:/.test(js), 'privacidad: el cerebro solo guarda tipos y recuentos (nada de chat ni de clases)'); }
      ok(!/BORRAR|borrarTodo|lumi\.saber|fetch\(/.test(String(LV.crearCerebroMichi).split('CB.pruebas = ')[0]), 'el cerebro no toca el borrado real, tus clases ni la red');
      return out;
    };

    MM.cerebro = CB;
    return CB;
  };
})();
