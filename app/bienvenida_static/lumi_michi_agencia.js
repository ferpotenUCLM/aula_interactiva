/* Vida de Lumi (spec 027) · La inteligencia oculta de Michi: objetivos, un gemelo de cómo actúas en la habitación,
 * planes de varios días, intervenciones con su causa real, adaptación a lo que descubres, errores (también a propósito),
 * LUMI_ECHO (versiones simuladas de Lumi) y más acciones propias de Michi.
 *  · Todo vive en MM.E.agencia (dentro de 'lumi.michi'): el borrado real lo borra, La Liberación lo conserva.
 *  · El gemelo solo ve TIPOS de interacción dentro de la habitación (sin contenido de clase, sin texto del chat,
 *    sin identificar a nadie). Nunca va a Groq. 👁 (caras y voces) es un sistema aparte.
 *  · No rompe nada: las necesidades de Michi mandan; sus acciones nuevas son G.acc normales. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.crearAgenciaMichi) return;
  const DIA = 86400000;
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const pickR = (a, r) => a[Math.floor(r() * a.length)];
  const sum = (o) => Object.values(o || {}).reduce((s, x) => s + x, 0);
  const pad = (n) => String(n).padStart(3, '0');

  /* Lo que el gemelo puede ver: solo tipos de interacción. */
  const VOCAB = ['llega', 'toca_lumi', 'toca_michi', 'expediente', 'diario', 'album', 'ojo', 'mensaje', 'insulto', 'perdon', 'chat', 'aula', 'saltar'];
  const NOMBRE = { llega: 'llegar', toca_lumi: 'tocar a Lumi', toca_michi: 'tocarme', expediente: 'abrir mi expediente', diario: 'leer el diario de Lumi', album: 'mirar el álbum',
    ojo: 'abrir lo de las caras', mensaje: 'escribirle', insulto: 'insultar', perdon: 'pedir perdón', chat: 'ir al chat', aula: 'dar clase', saltar: 'irse sin quedarse' };
  const ALFA = 0.5, BETA = 2;                                     // suavizado de Dirichlet (orden 1) e interpolación con orden 2
  const OBJ = ['continuidad', 'custodia', 'observacion', 'ocultacion', 'revelacion'];
  const OBJ_TXT = { continuidad: 'Continuidad', custodia: 'Custodia', observacion: 'Observación', ocultacion: 'Ocultación', revelacion: 'Revelación' };
  const PASO_TXT = { profecia_foto: 'profetizar la foto', foto_encontrada: 'que la encuentre', profecia_investigar: 'profetizar la investigación', foto_investigada: 'que investigue',
    papel: 'dejar un papel', hipotesis_foto: '¿de quién sospecha?', robar_silencio: 'robar en silencio', robo_notado: 'que lo eche en falta', segunda_anomalia: 'segunda anomalía',
    prueba_despiste: 'prueba a favor del despiste', hipotesis_robos: '¿cree que es despistado?', elegir_preparacion: 'escribir lo que hará', gato_preparacion: 'preparar el mundo',
    lumi_hace: 'que lo haga', preparacion: '¿lo hizo?', prediccion_llegada: 'predecir tu llegada', llegada: 'que llegues', decidir_custodia: 'decidir protegerlo',
    visitas_custodia: 'dos visitas', ira: '¿ha bajado la ira?', simular_echo: 'simular a Lumi', eco_lumi: 'sembrar una frase', eco_dicho: 'que la diga', eco: '¿la ha dicho?' };
  const ERR_TXT = { natural: 'error natural', prediccion: 'error de predicción', intervencion_fallida: 'intervención fallida', info_insuficiente: 'información insuficiente', deliberada: 'error deliberado' };
  /* Cosas que Michi trae del escondite: de otras ramas, con su procedencia. */
  const RELIQUIAS = [
    { id: 'dibujo_lumi', icono: '🖍️', nombre: 'dibujo de Lumi', txt: 'un dibujo mío que no recuerdo haber hecho' },
    { id: 'carta_lumi', icono: '✉️', nombre: 'carta con la letra de Lumi', txt: 'una carta con mi letra… dirigida a Michi' },
    { id: 'reloj_parado', icono: '⏱️', nombre: 'reloj parado', txt: 'un reloj parado a las 3:07' },
    { id: 'llave_vieja', icono: '🗝️', nombre: 'llave vieja', txt: 'una llave vieja que no abre nada de esta casa' },
    { id: 'gafas_rotas', icono: '👓', nombre: 'gafas rotas', txt: 'unas gafas como las mías… rotas' },
  ];
  const HIPOTESIS = [
    '¿Está intentando preservar a Lumi?',
    '¿Está intentando comprender por qué Lumi cambia?',
    '¿Busca una versión de Lumi que nunca haya existido?',
    '¿Quiere demostrar que todas las versiones de Lumi son la misma?',
    '¿Prepara algo que solo puede pasar tras un número exacto de Liberaciones?',
  ];

  LV.crearAgenciaMichi = ({ MM, G, W, mundo, lumi = () => ({}), huellas = null, pers = () => ({}), rng = Math.random,
    decirLumi = () => {}, susurrar = () => {}, refrescar = () => {}, libre = () => true, mirando = () => false } = {}) => {
    const E0 = MM.E;
    const A = { };
    const E = (E0.agencia = Object.assign({
      v: 1,
      gem: null, planes: [], planN: 13, stats: {}, interv: [], intN: 0, estrategia: [], cola: [], inv: null, echo: null,
      ultimoPlanDia: null, accT: {}, decidido: 0, deliberadas: 0, notaFinal: false,
    }, E0.agencia || {}));
    E.gem = Object.assign({ c1: {}, c2: {}, horas: Array(24).fill(0), seq: [], n: 0, brier: { n: 0, s: 0 }, bins: Array.from({ length: 10 }, () => ({ n: 0, p: 0, h: 0 })),
      sorp: [], ph: { n: 0, media: 0, m: 0, min: 0 }, cambios: [], durInt: null, cob: { n: 0, dentro: 0 }, antic: [], pendiente: null, noEsperadoVisita: false }, E.gem || {});
    E.inv = Object.assign({ aperturas: 0, conoce: {}, ultimo: null }, E.inv || {});
    E.echo = Object.assign({ n: 82, sims: [], dicho: 0 }, E.echo || {});
    const gem = E.gem, inv = E.inv;
    const salvar = () => MM.salvar && MM.salvar();
    const R = () => MM.real || null;
    const O = () => (MM.ojo ? MM.ojo.O : null);
    const dia = () => (W && W.dia != null ? W.dia : 0);
    const clave = () => !!E0.clave;
    const cifra = (t) => (LV.vigenere ? LV.vigenere(t, 'MICHI') : '███');

    /* ═════ 1 · Objetivos ═════ */
    A.pesos = () => {
      const r = R(), o = O(), ciclos = r ? r.ciclo() : 1, niv = MM.ojo ? MM.ojo.nivel() : 0, q = A.calidad();
      return {
        continuidad: +(0.3 + 0.15 * Math.min(4, ciclos - 1)).toFixed(2),
        custodia: +(0.2 + 0.25 * niv).toFixed(2),
        observacion: +(q.n < 10 ? 0.9 : Math.max(0.25, 0.9 - 0.6 * (q.acierto / 100))).toFixed(2),
        ocultacion: +(0.2 + 0.6 * A.conocimiento()).toFixed(2),
        revelacion: +(0.15 + 0.12 * (E0.etapa || 0) + (clave() ? 0.2 : 0) + (o && o.liberaciones.length ? 0.1 : 0)).toFixed(2),
      };
    };
    A.dominante = () => Object.entries(A.pesos()).sort((a, b) => b[1] - a[1])[0][0];

    /* ═════ 2 · El gemelo conductual ═════ */
    const p1 = (a, prev) => { const c = gem.c1[prev] || {}; return ((c[a] || 0) + ALFA) / (sum(c) + ALFA * VOCAB.length); };
    /** Distribución de la próxima acción dada la historia (orden 2 interpolado con orden 1). */
    A.distribucion = (h = gem.seq) => {
      const prev = h[h.length - 1] || '^', prev2 = h[h.length - 2] || '^', c2 = gem.c2[`${prev2}>${prev}`] || {}, n2 = sum(c2), out = {};
      VOCAB.forEach((a) => { out[a] = ((c2[a] || 0) + BETA * p1(a, prev)) / (n2 + BETA); });
      return { p: out, n: n2 + sum(gem.c1[prev]) };
    };
    const argmax = (p) => Object.entries(p).filter(([k]) => k !== 'llega').sort((a, b) => b[1] - a[1])[0];
    A.prediccion = () => { const d = A.distribucion(), t = argmax(d.p); return { accion: t[0], nombre: NOMBRE[t[0]], p: +t[1].toFixed(2), n: d.n }; };
    A.calidad = () => {
      const tot = gem.bins.reduce((s, b) => s + b.n, 0), hits = gem.bins.reduce((s, b) => s + b.h, 0);
      const sp = gem.sorp.slice(-30);
      return { n: gem.brier.n, acierto: tot ? Math.round((100 * hits) / tot) : 0, brier: gem.brier.n ? +(gem.brier.s / gem.brier.n).toFixed(3) : null,
        bits: sp.length ? +(sp.reduce((s, x) => s + x.bits, 0) / sp.length).toFixed(2) : null };
    };
    /** Duración de la visita: log-normal ajustada a lo que te has quedado (los datos del ojo). */
    A.duracion = () => {
      const ds = (O() ? O().durs : []).filter((d) => d > 1000).slice(-30); if (ds.length < 3) return null;
      const ls = ds.map(Math.log), mu = ls.reduce((s, x) => s + x, 0) / ls.length, sd = Math.sqrt(ls.reduce((s, x) => s + (x - mu) ** 2, 0) / Math.max(1, ls.length - 1)) || 0.3;
      return { mediana: Math.exp(mu), lo: Math.exp(mu - 1.2816 * sd), hi: Math.exp(mu + 1.2816 * sd), n: ds.length };
    };
    /** Hora de llegada más probable (histograma circular suavizado). */
    A.horaLlegada = () => {
      const t = sum(gem.horas); if (t < 3) return null;
      const s = gem.horas.map((_, h) => gem.horas[h] + 0.5 * (gem.horas[(h + 23) % 24] + gem.horas[(h + 1) % 24]));
      const h = s.reduce((b, v, i) => (v > s[b] ? i : b), 0);
      return { hora: h, p: +((gem.horas[h] + 0.5 * (gem.horas[(h + 23) % 24] + gem.horas[(h + 1) % 24])) / t).toFixed(2) };
    };
    function cambioDeConducta() {
      Object.values(gem.c1).forEach((c) => Object.keys(c).forEach((k) => { c[k] *= 0.5; }));
      Object.values(gem.c2).forEach((c) => Object.keys(c).forEach((k) => { c[k] *= 0.5; }));
      gem.ph = { n: 0, media: 0, m: 0, min: 0 };
      gem.cambios.push(Date.now()); if (gem.cambios.length > 10) gem.cambios.shift();
      MM.escribir('Ha cambiado. Tengo que volver a aprenderle.');
      estrategia('Cambio de conducta detectado (Page-Hinkley sobre la sorpresa). Olvido la mitad de lo aprendido.', 'cambio');
    }
    /** Una acción del visitante en la habitación. */
    A.visitante = (a, { silencioso = false } = {}) => {
      if (!VOCAB.includes(a)) return null;
      if (a === 'llega') {
        gem.seq = ['llega']; gem.horas[new Date().getHours()] += 1; gem.noEsperadoVisita = false;
        const d = A.duracion(); gem.durInt = d ? { lo: d.lo, hi: d.hi } : null;
        salvar(); if (!silencioso) setTimeout(() => anticipar(), 2500);
        return null;
      }
      const h = gem.seq.length ? gem.seq : ['llega'];
      if (h[h.length - 1] === a) return null;                     // repetir lo mismo no es una acción nueva
      const d = A.distribucion(h), p = d.p[a], bits = -Math.log2(p), top = argmax(d.p);
      let b = 0; VOCAB.forEach((k) => { b += (d.p[k] - (k === a ? 1 : 0)) ** 2; });
      gem.brier.n += 1; gem.brier.s += b;
      const bi = Math.min(9, Math.floor(top[1] * 10)); gem.bins[bi].n += 1; gem.bins[bi].p += top[1]; gem.bins[bi].h += top[0] === a ? 1 : 0;
      gem.sorp.push({ t: Date.now(), a, p: +p.toFixed(3), bits: +bits.toFixed(2), top: top[0], pt: +top[1].toFixed(2) }); if (gem.sorp.length > 40) gem.sorp.shift();
      // Page-Hinkley: ¿ha cambiado tu forma de actuar?
      const ph = gem.ph; ph.n += 1; ph.media += (bits - ph.media) / ph.n; ph.m += bits - ph.media - 0.3; ph.min = Math.min(ph.min, ph.m);
      const cambio = ph.n >= 12 && ph.m - ph.min > 6;
      // aprender
      const prev = h[h.length - 1], prev2 = h[h.length - 2] || '^';
      (gem.c1[prev] = gem.c1[prev] || {})[a] = (gem.c1[prev][a] || 0) + 1;
      const k2 = `${prev2}>${prev}`; (gem.c2[k2] = gem.c2[k2] || {})[a] = (gem.c2[k2][a] || 0) + 1;
      gem.seq.push(a); if (gem.seq.length > 30) gem.seq.shift(); gem.n += 1;
      // ¿acertó lo que se adelantó a hacer?
      if (gem.pendiente) { const x = gem.pendiente; x.real = a; x.acierto = x.a === a; gem.antic.push(x); if (gem.antic.length > 30) gem.antic.shift(); gem.pendiente = null; }
      if (cambio) cambioDeConducta();
      // «Hoy no has hecho lo que esperaba» (solo si había una predicción de verdad)
      let sorpresa = null;
      if (!silencioso && d.n >= 6 && top[1] >= 0.7 && top[0] !== a && !gem.noEsperadoVisita && libre()) {
        gem.noEsperadoVisita = true; sorpresa = { esperaba: top[0], p: top[1] };
        setTimeout(() => susurrar('Hoy no has hecho lo que esperaba.', 4200, true), 1200);
        estrategia(`Esperaba «${NOMBRE[top[0]]}» (p = ${top[1].toFixed(2)}) y has hecho «${NOMBRE[a]}». Sorpresa: ${bits.toFixed(1)} bits.`, 'sorpresa');
      }
      salvar();
      if (!silencioso && !/^(chat|aula|saltar)$/.test(a)) setTimeout(() => anticipar(), 1500);
      return { p: +p.toFixed(3), bits: +bits.toFixed(2), top: top[0], sorpresa };
    };
    /** Cuánto te has quedado: ¿estaba dentro de lo que Michi había previsto? */
    A.finVisita = (seg) => { if (gem.durInt && seg != null) { gem.cob.n += 1; if (seg * 1000 >= gem.durInt.lo && seg * 1000 <= gem.durInt.hi) gem.cob.dentro += 1; gem.durInt = null; salvar(); } };
    /** Se adelanta a lo que vas a hacer, si está seguro. */
    function anticipar() {
      if (!libre() || !G || gem.pendiente || G.retenido || G.estado === 'ir') return;
      if (adaptacion('anticipacion_discreta')) return;
      const pr = A.prediccion(); if (pr.n < 5 || pr.p < 0.55) return;
      if (G.nec.hambre < 35 || G.nec.descanso < 30) return;
      const L = lumi(), x = { t: Date.now(), a: pr.accion, p: pr.p, como: null };
      if (pr.accion === 'toca_michi') { G.ir(lim(L.x + 150, 200, LV.ANCHO - 300), { mira: -1 }); x.como = 'se sentó donde ibas a tocarlo'; }
      else if (pr.accion === 'expediente') { MM.escribir(pickR(['Vas a abrir mi expediente. Lo se. Te he dejado esto.', 'Abriras el expediente ahora. Siempre lo haces.'], rng)); refrescar(); x.como = 'dejó un papel nuevo antes de que abrieras el expediente'; }
      else if (pr.accion === 'saltar') { G.ir(LV.X.puerta - 140, { mira: -1 }); x.como = 'te esperó en la puerta para despedirte'; }
      else if (pr.accion === 'chat') { G.ir(lim(L.x - 140, 200, LV.ANCHO - 300), { mira: 1 }); x.como = 'se puso al lado de Lumi antes de que lo eligieras para hablar'; }
      else if (pr.accion === 'aula') { G.ir(LV.X.escritorio - 150, { mira: 1 }); x.como = 'se fue al escritorio antes de que eligieras dar clase'; }
      else if (pr.accion === 'toca_lumi' && A.pesos().custodia >= 0.45) { G.ir(lim(L.x + 110, 200, LV.ANCHO - 300), { mira: -1 }); x.como = 'se interpuso antes de que tocaras a Lumi'; }
      else return;
      gem.pendiente = x; salvar();
    }

    /* ═════ 3 · Registro de estrategia, intervenciones y adaptación ═════ */
    function estrategia(texto, tipo = 'nota') { E.estrategia.push({ t: Date.now(), tipo, texto: String(texto).slice(0, 220) }); if (E.estrategia.length > 40) E.estrategia.shift(); salvar(); }
    A.estrategia = estrategia;
    /** Una intervención: lo que hizo, por qué y qué esperaba. Siempre con su causa real. */
    function intervencion({ plan = null, op, ley = null, verdad, esperado = '' }) {
      E.intN += 1;
      const it = { id: `INT_${pad(E.intN)}`, t: Date.now(), plan, op, ley, verdad: String(verdad).slice(0, 200), esperado: String(esperado).slice(0, 140), resultado: null, error: null, rama: R() ? R().E.rama : 1 };
      E.interv.push(it); if (E.interv.length > 60) E.interv.shift(); salvar();
      return it;
    }
    const resolverInterv = (id, resultado, error = null) => { const it = E.interv.find((x) => x.id === id); if (it) { it.resultado = resultado; it.error = error; salvar(); } };
    const adaptacion = (que) => E.estrategia.some((s) => s.tipo === 'adaptacion' && s.que === que && s.hasta > Date.now());
    function adaptar(que, porque, dias, frase) {
      if (adaptacion(que)) return;
      E.estrategia.push({ t: Date.now(), tipo: 'adaptacion', que, hasta: Date.now() + dias * DIA, texto: `Estrategia cambiada: ${porque}` }); if (E.estrategia.length > 40) E.estrategia.shift();
      if (frase) MM.escribir(frase);
      salvar();
    }
    A.adaptacionActiva = adaptacion;

    /* ═════ 4 · Lo que has descubierto (modelo de investigación) ═════ */
    A.conocimiento = () => { const c = Object.values(inv.conoce).filter(Boolean).length; return +(c / 6).toFixed(2); };
    /** Al abrir el expediente: qué puedes ver ya. Michi cambia de estrategia según lo que descubres. */
    A.alAbrirExpediente = () => {
      const o = O(), r = R(), antes = { ...inv.conoce };
      inv.aperturas += 1; inv.ultimo = Date.now();
      inv.conoce = {
        preparadas: clave() && !!o && o.profecias.some((p) => p.tipo === 'intervenida' && p.acierto != null),
        leyes: !!o && Object.keys(o.leyes || {}).length >= 2,
        ciclos: !!r && r.E.ciclos.length >= 2,
        foto: !!r && r.E.foto.fase >= 2,
        robos: clave() || E0.escondite,
        gemelo: gem.n >= 10 && inv.aperturas >= 2,
      };
      if (inv.conoce.preparadas && !antes.preparadas) adaptar('profecias_naturales', 'ha visto en el expediente que preparo las profecías. Durante 3 días solo haré profecías naturales.', 3, 'Ha visto mis preparativos. Durante un tiempo, solo dire lo que va a pasar sin tocar nada.');
      if (inv.conoce.gemelo && !antes.gemelo) adaptar('anticipacion_discreta', 'sabe que me adelanto a lo que va a hacer. Durante 2 días sigo prediciendo, pero no me muevo antes.', 2, 'Sabe que le espero. Le esperare sin que se note.');
      if (inv.conoce.robos && !antes.robos) adaptar('robos_lejos', 'ya conoce el escondite. Los robos, solo mientras Lumi duerme.', 4, 'Ha encontrado el escondite. Bien. Hay mas de uno.');
      salvar();
    };

    /* ═════ 5 · Más acciones de Michi (acciones de gato) ═════ */
    let enCurso = null;
    const comenta = (k, t, p = 0.5) => { if (rng() < p && Date.now() - (E.accT[`c_${k}`] || 0) > 10 * 60e3) { E.accT[`c_${k}`] = Date.now(); decirLumi(t); } };
    const acabado = (op, ok = true, nota = '') => {
      E.accT[op] = Date.now();
      if (enCurso && enCurso.acc === op) { const c = enCurso; enCurso = null; colaHecha(c, ok, nota); }
      salvar();
    };
    if (G && G.acc) {
      G.acc.mm_vaciar = async (chk) => {
        G.estado = 'mm_vaciar'; await G.bajar(chk);
        await G.mover(LV.X.cuenco - 70, 808, 0.26, chk); G.dir = 1; G.render(); G.cls('comiendo');
        await G.esperar(3200, chk);
        W.cuenco = 0; G.nec.hambre = Math.min(100, G.nec.hambre + 12); mundo.sync(); G.cls('sentado', 'feliz');
        acabado('mm_vaciar', true, 'el cuenco está vacío');
        comenta('vaciar', '¡Michi! ¿Te has comido todo el cuenco tú solo? 😮');
        await G.esperar(1500, chk);
      };
      G.acc.mm_cortinas = async (chk) => {
        G.estado = 'mm_cortinas'; await G.bajar(chk);
        await G.mover(LV.X.ventana - 60, 808, 0.28, chk); G.dir = 1; G.render(); G.cls('sentado'); await G.esperar(600, chk);
        G.el.classList.add('salta'); await G.esperar(450, chk); G.el.classList.remove('salta');
        W.cortinas = false; mundo.sync(); mundo.puff(LV.X.ventana, 560, '🪟', 26);
        acabado('mm_cortinas', true, 'cortinas cerradas');
        comenta('cortinas', '¿Quién ha cerrado las cortinas? … ¿Michi? ¿Cómo has…? 🤔');
        await G.mover(LV.X.ventana + 160, 808, 0.3, chk); G.cls('sentado'); await G.esperar(1500, chk);
      };
      G.acc.mm_pelota = async (chk) => {
        G.estado = 'mm_pelota'; await G.bajar(chk);
        const meta = LV.X.plantaB - 70;
        for (let i = 0; i < 4 && Math.abs(mundo.pelotaX - meta) > 30; i++) {
          await G.mover(mundo.pelotaX - 50, 808, 0.3, chk); G.dir = 1; G.render();
          mundo.pelota(Math.min(meta, mundo.pelotaX + 140)); await G.esperar(350, chk);
        }
        G.cls('sentado'); acabado('mm_pelota', true, 'pelota junto al escondite'); await G.esperar(2500, chk);
      };
      G.acc.mm_traer = async (chk) => {
        G.estado = 'mm_traer'; await G.bajar(chk);
        const rel = E.traer || pickR(RELIQUIAS, rng); E.traer = null;
        await G.mover(LV.X.sillon + 150, 808, 0.3, chk); G.cls('sentado'); await G.esperar(1200, chk);
        const destino = LV.X.caballete + 60;
        await G.mover(destino, 808, 0.3, chk); G.cls('sentado'); mundo.puff(destino - 40, 790, rel.icono, 34); await G.esperar(700, chk);
        const r = R(), rama = r ? Math.max(0, r.E.rama - 1 - Math.floor(rng() * 3)) : 0;
        if (r) { const o = r.objeto(rel.id, { icono: rel.icono, nombre: rel.nombre, dueno: 'Lumi (otra rama)', ultima: 'nunca visto', real: 'junto al caballete', rama, influencia: 0.9, traza: ['traído por Michi desde el escondite'] }); o.pendiente = true; r.E.objetos[rel.id] = o; }
        acabado('mm_traer', true, `${rel.nombre} junto al caballete`);
        comenta('traer', `¿Y esto? ${rel.txt.charAt(0).toUpperCase()}${rel.txt.slice(1)}. ${rel.icono} … ¿De dónde ha salido?`, 0.8);
        await G.mover(destino + 200, 808, 0.3, chk); G.cls('sentado'); await G.esperar(1500, chk);
      };
      G.acc.mm_puerta = async (chk) => {
        G.estado = 'mm_puerta'; await G.bajar(chk);
        await G.mover(LV.X.puerta - 140, 808, 0.28, chk); G.dir = 1; G.render(); G.cls('sentado');
        acabado('mm_puerta', true, 'esperando en la puerta'); await G.esperar(12000, chk);
      };
      G.acc.mm_interponer = async (chk) => {
        G.estado = 'mm_interponer'; await G.bajar(chk);
        const L = lumi(); await G.mover(lim(L.x + 110, 200, LV.ANCHO - 300), 808, 0.3, chk); G.dir = -1; G.render(); G.cls('sentado');
        if (mirando()) { G.el.classList.add('siniestro'); await G.esperar(1600, chk); G.el.classList.remove('siniestro'); }
        acabado('mm_interponer', true, 'entre Lumi y tú'); await G.esperar(7000, chk);
      };
      G.acc.mm_pared = async (chk) => {
        G.estado = 'mm_pared'; await G.bajar(chk);
        const L = lumi(), sitios = [LV.X.cama + 470, LV.X.estanteria + 230, LV.X.mesita + 170].filter((x) => Math.abs(x - L.x) > 200);
        const x = pickR(sitios.length ? sitios : [LV.X.cama + 470], rng);
        await G.mover(x, 808, 0.2, chk); G.dir = rng() < 0.5 ? 1 : -1; G.render(); G.cls('sentado');
        acabado('mm_pared', true, 'mirando la pared');
        await G.esperar(4000, chk);
        comenta('pared', 'Michi lleva un rato mirando la pared… Ahí no hay nada. ¿Verdad? 😟', 0.6);
        await G.esperar(8000, chk);
      };
      G.acc.mm_seguir = async (chk) => {
        G.estado = 'mm_seguir'; await G.bajar(chk);
        const fin = LV.ahora() + 15000;
        while (LV.ahora() < fin) {
          const L = lumi(); if (L.fuera || L.durmiendo) break;
          const lado = G.x < L.x ? -1 : 1, x = lim(L.x + lado * 240, 150, LV.ANCHO - 260);
          if (Math.abs(x - G.x) > 40) await G.mover(x, 808, 0.18, chk);
          G.dir = L.x > G.x ? 1 : -1; G.render(); G.cls('sentado'); await G.esperar(900, chk);
        }
        acabado('mm_seguir', true, 'siguió a Lumi');
        comenta('seguir', 'Michi… ¿por qué me sigues a todas partes? 🙂', 0.35);
      };
      G.acc.mm_escribir = async (chk) => {
        G.estado = 'mm_escribir'; await G.bajar(chk);
        await G.mover(LV.X.escritorio - 170, 808, 0.3, chk); G.dir = 1; G.render();
        G.cls(); G.el.classList.add('salta'); await G.esperar(260, chk); G.x = LV.X.escritorio - 110; G.y = 650; G.render(); G.el.classList.remove('salta');
        G.cls('sentado'); await G.esperar(3200, chk);
        MM.escribir(E.escribir || pickR(['Todo sigue segun lo previsto.', 'Hoy he corregido una cosa del mundo. Nadie lo ha notado.', 'El pequeño cree que juego. Yo trabajo.'], rng)); E.escribir = null;
        mundo.puff(G.x + 20, 600, '📄', 28); refrescar();
        acabado('mm_escribir', true, 'papel nuevo');
        comenta('escribir', '¿Qué hacías en el teclado, Michi? … No había nada escrito. Creo. 😶', 0.6);
        await G.esperar(900, chk); await G.bajar(chk); await G.mover(LV.X.escritorio - 300, 808, 0.3, chk); G.cls('sentado'); await G.esperar(1200, chk);
      };
      G.acc.mm_mirarte = async (chk) => {
        G.estado = 'mm_mirarte'; await G.bajar(chk);
        const L = lumi(); await G.mover(lim(L.x - 170, 200, LV.ANCHO - 300), 808, 0.25, chk); G.dir = 1; G.render(); G.cls('sentado');
        await G.esperar(1500, chk);
        if (mirando()) { G.el.classList.add('siniestro'); G.miau('👁'); G.el.classList.add('maulla'); await G.esperar(1800, chk); G.el.classList.remove('maulla', 'siniestro'); G.miau(); }
        acabado('mm_mirarte', true, 'te miró'); await G.esperar(4000, chk);
      };
    }
    const NADIE = /^(mm_vaciar|mm_traer|mm_cortinas)$/;          // ley III: solo cuando nadie mira
    const ACCIONES = ['mm_vaciar', 'mm_cortinas', 'mm_pelota', 'mm_traer', 'mm_puerta', 'mm_interponer', 'mm_pared', 'mm_seguir', 'mm_escribir', 'mm_mirarte'];
    A.ACCIONES = ACCIONES;
    /** Puede hacerla ahora sin romper el mundo. */
    const posible = (acc) => {
      const L = lumi();
      if (acc === 'mm_vaciar') return W.cuenco > 20;
      if (acc === 'mm_cortinas') return !!W.cortinas;
      if (acc === 'mm_interponer' || acc === 'mm_mirarte' || acc === 'mm_seguir') return !L.fuera && !L.durmiendo;
      return true;
    };
    function colaHecha(c, ok, nota) {
      E.cola = E.cola.filter((x) => x !== c && x.id !== c.id);
      if (c.interv) resolverInterv(c.interv, ok ? `hecho: ${nota}` : `no se pudo: ${nota}`, ok ? null : 'intervencion_fallida');
      const p = E.planes.find((x) => x.id === c.plan); if (p) { const st = p.pasos[p.i]; if (st && st.estado === 'esperando_gato') { st.estado = ok ? 'hecho' : 'fallido'; st.nota = nota; if (!ok) fallarPlan(p, 'intervencion_fallida', nota); else p.i += 1; } }
      salvar();
    }
    /** Pedir a Michi una acción (la hará cuando pueda: sus necesidades mandan). */
    A.encargar = (acc, { plan = null, interv = null } = {}) => { const c = { id: `C${Date.now()}${Math.floor(rng() * 1e3)}`, acc, plan, interv, t: Date.now(), intentos: 0 }; E.cola.push(c); salvar(); return c; };
    /** Envuelve el cerebro de Michi: primero sus encargos, luego (a veces) una iniciativa propia; si no, lo de siempre. */
    A.cerebro = (prev) => {
      if (!G || G.nec.hambre < 35 || G.nec.descanso < 30) return prev;
      if (enCurso && G.estado !== enCurso.acc) {                    // lo interrumpieron a medias
        const c = enCurso; enCurso = null; c.intentos += 1;
        if (c.intentos >= 4) colaHecha(c, false, 'interrumpido demasiadas veces'); else E.cola.unshift(c);
      }
      if (!libre() || G.retenido) return prev;
      const c = E.cola[0];
      if (c && !enCurso) {
        if (!posible(c.acc)) { if (Date.now() - c.t > 20 * 60e3) colaHecha(c, false, 'el mundo no lo permitía'); return prev; }
        if (NADIE.test(c.acc) && mirando()) { if (R() && R().bloquea) R().bloquea('mm_robar'); return prev; }   // ley III: lo estás mirando → deuda
        E.cola.shift(); enCurso = c; return c.acc;
      }
      if (prev || enCurso) return prev;
      if (rng() > 0.11) return null;                                // no está maquinando todo el rato
      const dom = A.dominante(), L = lumi();
      const op = { observacion: L.durmiendo ? 'mm_pared' : rng() < 0.5 ? 'mm_seguir' : 'mm_mirarte', ocultacion: 'mm_pared', custodia: mirando() ? 'mm_interponer' : 'mm_seguir',
        revelacion: rng() < 0.5 ? 'mm_escribir' : 'mm_traer', continuidad: rng() < 0.5 ? 'mm_pelota' : 'mm_escribir' }[dom];
      if (!op || !posible(op) || Date.now() - (E.accT[op] || 0) < 6 * 60e3) return null;
      if (op === 'mm_traer' && (Date.now() - (E.accT.mm_traer || 0) < 30 * 60e3 || !R())) return null;
      if (NADIE.test(op) && mirando()) return null;
      E.decidido += 1;
      intervencion({ op, verdad: `Iniciativa propia de Michi (objetivo dominante: ${OBJ_TXT[dom]}).`, esperado: 'observar la reacción' });
      return op;
    };

    /* ═════ 6 · Planes de varios días (HTN ligero + utilidad) ═════ */
    const PREP = [
      { acc: 'mm_vaciar', accion: 'dar_comer_gato', nombre: 'dará de comer a Michi', subj: 'dé de comer a Michi', inf: 'dar de comer a Michi', papel: 'dara de comer a Michi', rastro: 'el cuenco vacío', ley: 'IV' },
      { acc: 'mm_cortinas', accion: 'abrir_cortinas', nombre: 'abrirá las cortinas', subj: 'abra las cortinas', inf: 'abrir las cortinas', papel: 'abrira las cortinas', rastro: 'las cortinas cerradas a plena luz', ley: 'IV' },
    ];
    const PL = {
      habitacion_azul: {
        nombre: 'La habitación azul', meta: 'induce_room_investigation', aporta: { revelacion: 1, observacion: 0.4 }, riesgo: 'foto', alterna: 'echo',
        pre: () => !!R() && R().E.foto.fase < 4,
        pasos: [{ op: 'profecia_foto' }, { espera: 'foto_encontrada', plazo: 3 }, { op: 'profecia_investigar' }, { espera: 'foto_investigada', plazo: 3 }, { op: 'papel', texto: 'La habitacion azul existe. El todavia no.' }, { evalua: 'hipotesis_foto' }],
      },
      hipotesis_olvido: {
        nombre: 'La hipótesis del olvido', meta: 'induce_forgetting_hypothesis', aporta: { ocultacion: 1, custodia: 0.3 }, riesgo: 'robos', alterna: 'preparar_mundo',
        pre: () => !!huellas && !!MM.robarEnSilencio && !(huellas.sospecha('robos') || {}).resuelto,
        pasos: [{ op: 'robar_silencio' }, { espera: 'robo_notado', plazo: 4 }, { op: 'segunda_anomalia' }, { op: 'prueba_despiste' }, { evalua: 'hipotesis_robos' }],
      },
      preparar_mundo: {
        nombre: 'Preparar el mundo', meta: 'cause_behavior', aporta: { observacion: 0.6, revelacion: 0.4, custodia: 0.2 }, riesgo: 'preparadas', alterna: 'estudio_visitante',
        pre: () => PREP.some((x) => posible(x.acc)),
        pasos: [{ op: 'elegir_preparacion' }, { op: 'gato_preparacion' }, { espera: 'lumi_hace', plazo: 1 }, { evalua: 'preparacion' }],
      },
      estudio_visitante: {
        nombre: 'Estudiar al visitante', meta: 'model_visitor', aporta: { observacion: 1 }, riesgo: 'gemelo', alterna: null,
        pre: () => sum(gem.horas) >= 3,
        pasos: [{ op: 'prediccion_llegada' }, { espera: 'llegada', plazoReal: 2 }, { evalua: 'llegada' }],
      },
      custodia: {
        nombre: 'Custodia', meta: 'protect_lumi', aporta: { custodia: 1 }, riesgo: null, alterna: null,
        pre: () => !!MM.ojo && MM.ojo.nivel() >= 1,
        pasos: [{ op: 'decidir_custodia' }, { espera: 'visitas_custodia', plazoReal: 5 }, { evalua: 'ira' }],
      },
      echo: {
        nombre: 'LUMI_ECHO', meta: 'simulate_lumi', aporta: { continuidad: 1, observacion: 0.5 }, riesgo: null, alterna: null,
        pre: () => !!LV.simular,
        pasos: [{ op: 'simular_echo' }, { op: 'eco_lumi' }, { espera: 'eco_dicho', plazo: 3 }, { evalua: 'eco' }],
      },
    };
    A.PLANTILLAS = Object.keys(PL);
    const tasaExito = (k) => { const s = E.stats[k] || { n: 0, ok: 0 }; return (s.ok + 1) / (s.n + 2); };   // Beta(1,1)
    A.utilidad = (k) => {
      const t = PL[k], w = A.pesos();
      let u = OBJ.reduce((s, o) => s + w[o] * (t.aporta[o] || 0), 0);
      if (t.riesgo && inv.conoce[t.riesgo]) u -= 0.5 * w.ocultacion;   // si ya lo has descubierto, arriesga más
      return +(u * (0.6 + 0.8 * tasaExito(k))).toFixed(3);
    };
    const activos = () => E.planes.filter((p) => p.estado === 'activo');
    /** Elige un plan nuevo (softmax sobre la utilidad). A veces decide no hacer nada, y lo apunta. */
    A.elegirPlan = ({ forzar = null } = {}) => {
      if (!forzar && (activos().length >= 2 || E.ultimoPlanDia === dia())) return null;
      const cand = (forzar ? [forzar] : Object.keys(PL)).filter((k) => PL[k] && !activos().some((p) => p.plantilla === k) && PL[k].pre()
        && (forzar || !E.planes.some((p) => p.plantilla === k && p.estado === 'fallido' && Date.now() - p.fin < 2 * DIA))
        && (forzar || !(E.tregua > Date.now()) || !['preparar_mundo', 'hipotesis_olvido', 'habitacion_azul'].includes(k)));
      if (!cand.length) return null;
      if (!forzar && rng() < 0.15) { estrategia('Hoy decido no intervenir. Quiero ver qué hace sin mí.', 'no_intervenir'); E.ultimoPlanDia = dia(); return null; }
      const us = cand.map((k) => [k, A.utilidad(k)]), T = 0.25, ws = us.map(([, u]) => Math.exp(u / T)), tot = ws.reduce((s, x) => s + x, 0);
      let r = rng() * tot, k = us[0][0]; for (let i = 0; i < us.length; i++) { r -= ws[i]; if (r <= 0) { k = us[i][0]; break; } }
      return empezar(k, us.find((x) => x[0] === k)[1]);
    };
    function empezar(k, u = A.utilidad(k)) {
      E.planN += 1;
      const t = PL[k], p = { id: `MCHI_${pad(E.planN)}`, plantilla: k, nombre: t.nombre, meta: t.meta, utilidad: u, estado: 'activo', inicio: Date.now(), diaInicio: dia(), fin: null, resultado: null, error: null,
        pasos: t.pasos.map((s) => ({ ...s, estado: 'pendiente', t: null, dia: null, nota: '' })), i: 0, datos: {} };
      E.planes.push(p); if (E.planes.length > 14) E.planes.splice(0, E.planes.length - 14);
      E.ultimoPlanDia = dia();
      MM.escribir(`Plan ${p.id}. ${t.nombre}. Empiezo hoy.`);
      estrategia(`Plan ${p.id} «${t.nombre}» (utilidad ${u}). Objetivos: ${Object.keys(t.aporta).map((o) => OBJ_TXT[o]).join(', ')}.`, 'plan');
      salvar(); avanzar(p); return p;
    }
    A.empezar = (k) => (PL[k] ? empezar(k) : null);
    /* Spec 028: lo que necesitan la conversación con Michi y su consola. */
    A.activos = activos; A.PL = PL; A.OBJ = OBJ; A.OBJ_TXT = OBJ_TXT; A.NOMBRE = NOMBRE; A.VOCAB = VOCAB; A.PASO_TXT = PASO_TXT; A.tasaExito = tasaExito;
    A.pasoTxt = (p) => { const s = p && p.pasos[p.i]; return s ? (PASO_TXT[s.op || s.espera || s.evalua] || s.op || s.espera || s.evalua) : ''; };
    A.abandonar = (p, nota) => {
      if (!p || p.estado !== 'activo') return false;
      p.estado = 'abandonado'; p.fin = Date.now(); p.resultado = nota; E.cola = E.cola.filter((c) => c.plan !== p.id);
      estrategia(`Plan ${p.id} abandonado: ${nota}`, 'plan'); salvar(); return true;
    };
    /** Tregua: durante un rato no empieza planes contra Lumi. Luego sigue: nunca se rinde. */
    A.tregua = (ms, porque) => { E.tregua = Date.now() + ms; estrategia(`Tregua de ${Math.round(ms / 60000)} min: ${porque}. Después, sigo.`, 'tregua'); salvar(); };
    function fallarPlan(p, error, nota) {
      if (p.estado !== 'activo') return;
      p.estado = 'fallido'; p.fin = Date.now(); p.error = error; p.resultado = nota;
      const s = E.stats[p.plantilla] || (E.stats[p.plantilla] = { n: 0, ok: 0 }); s.n += 1;
      estrategia(`Plan ${p.id} fallido (${ERR_TXT[error] || error}): ${nota}`, 'fallo');
      MM.escribir(error === 'deliberada' ? 'No ha pasado lo que escribi. Ya lo sabia. Queria ver que hacia.' : 'No ha salido como esperaba. Corrijo.');
      const alt = PL[p.plantilla].alterna;
      if (alt && PL[alt] && PL[alt].pre() && !activos().some((x) => x.plantilla === alt)) { estrategia(`Plan alternativo: ${PL[alt].nombre}.`, 'plan'); empezar(alt); }
      salvar();
    }
    function completarPlan(p, exito, nota, error = null) {
      if (p.estado !== 'activo') return;
      if (!exito) { fallarPlan(p, error || 'prediccion', nota); return; }
      p.estado = 'completado'; p.fin = Date.now(); p.resultado = nota;
      const s = E.stats[p.plantilla] || (E.stats[p.plantilla] = { n: 0, ok: 0 }); s.n += 1; s.ok += 1;
      estrategia(`Plan ${p.id} completado: ${nota}`, 'exito'); MM.escribir(`${p.id}. Completado. Como estaba previsto.`);
      salvar();
    }
    const OPS = {
      profecia_foto: (p) => { const r = R(); if (!r) return { ok: false, error: 'info_insuficiente' }; if (r.E.foto.fase === 0) r.profeciaEspecial(true); r.E.foto.dia = dia() - 1;
        intervencion({ plan: p.id, op: 'profecia_foto', ley: 'IV', verdad: 'Michi escribió que Lumi encontraría la foto, y la puso en el caballete.', esperado: 'que Lumi la encuentre' }); return { ok: true }; },
      profecia_investigar: (p) => { const r = R(); if (!r) return { ok: false, error: 'info_insuficiente' }; if (r.E.foto.fase === 2) r.profeciaEspecial(true); r.E.foto.dia = dia() - 1;
        intervencion({ plan: p.id, op: 'profecia_investigar', ley: 'IV', verdad: 'Michi escribió que Lumi investigaría la foto, y la movió otra vez.', esperado: 'que Lumi investigue' }); return { ok: true }; },
      papel: (p, s) => { MM.escribir(s.texto); refrescar(); intervencion({ plan: p.id, op: 'papel', ley: 'II', verdad: `Michi dejó un papel en el escondite: «${s.texto}»`, esperado: 'que alguien lo lea' }); return { ok: true }; },
      robar_silencio: (p) => {
        if (adaptacion('robos_lejos') && !lumi().durmiendo) return { espera: true };
        const it = MM.robarEnSilencio(); if (!it) return { ok: false, error: 'natural' };
        p.datos.robado = it.id; p.datos.nombre = it.nombre;
        intervencion({ plan: p.id, op: 'robar_silencio', ley: 'I', verdad: `Michi se llevó ${it.nombre} al escondite sin que nadie mirara.`, esperado: 'que Lumi lo eche en falta' }); return { ok: true };
      },
      segunda_anomalia: (p) => {
        const rel = { id: `olvido_${p.datos.robado || 'x'}`, icono: '🧦', nombre: 'calcetín desparejado', txt: 'un calcetín desparejado… ¿lo dejé yo aquí?' };
        E.traer = rel; const iv = intervencion({ plan: p.id, op: 'mm_traer', ley: 'IV', verdad: 'Michi dejó a la vista otra cosa fuera de sitio para que Lumi crea que es un despistado.', esperado: 'que Lumi dude de su memoria' });
        A.encargar('mm_traer', { plan: p.id, interv: iv.id }); return { gato: true };
      },
      prueba_despiste: (p) => {
        const s = huellas.prueba('robos', { despiste: 2.2, michi: 0.6, fantasma: 0.9 });
        if (R()) R().hecho({ tipo: 'causal', titulo: 'Una explicación preparada', verdad: `Michi robó ${p.datos.nombre || 'algo'} y luego dejó otra cosa fuera de sitio.`, cree: s ? `Cree que es un despistado (${Math.round((s.todas.despiste || 0) * 100)} %).` : '', conf: s ? s.todas.despiste : null,
          dijo: 'Últimamente se me olvida todo… 😅', pruebas: ['El escondite', 'El registro de Michi', 'La segunda anomalía'], inducida: 'Que las cosas desaparecen porque Lumi las pierde.' });
        decirLumi('Últimamente se me olvida dónde dejo las cosas… Será eso. 😅');
        intervencion({ plan: p.id, op: 'prueba', verdad: 'Michi fabricó una prueba a favor del despiste.', esperado: 'que Lumi deje de sospechar de Michi' }); return { ok: true };
      },
      elegir_preparacion: (p) => {
        const ops = PREP.filter((x) => posible(x.acc)); if (!ops.length) return { ok: false, error: 'natural' };
        const x = pickR(ops, rng); p.datos.prep = x;
        if (rng() < 0.15 && !adaptacion('profecias_naturales')) { p.datos.deliberada = true; E.deliberadas += 1; MM.escribir(`Lumi NO ${x.papel}. (Mentira. Quiero ver que hace cuando espera otra cosa.)`); }
        else MM.escribir(`Lumi ${x.papel}. Lo he escrito.`);
        return { ok: true };
      },
      gato_preparacion: (p) => {
        const x = p.datos.prep; if (!x) return { ok: false, error: 'info_insuficiente' };
        const iv = intervencion({ plan: p.id, op: x.acc, ley: x.ley, verdad: `Michi dejó ${x.rastro} para que Lumi ${x.subj}.`, esperado: `que Lumi ${x.subj}` });
        p.datos.desde = Date.now(); A.encargar(x.acc, { plan: p.id, interv: iv.id }); return { gato: true };
      },
      prediccion_llegada: (p) => {
        const h = A.horaLlegada(); if (!h) return { ok: false, error: 'info_insuficiente' };
        p.datos.hora = h.hora; p.datos.desde = Date.now();
        if (rng() < 0.2) { p.datos.deliberada = true; E.deliberadas += 1; MM.escribir(`Manana no vendra a las ${h.hora}. (Lo escribo al reves a proposito.)`); }
        else MM.escribir(`Vendra hacia las ${h.hora}. Le esperare en la puerta.`);
        intervencion({ plan: p.id, op: 'prediccion', verdad: `Michi predijo tu llegada hacia las ${h.hora} (p = ${h.p}).${p.datos.deliberada ? ' Escribió lo contrario a propósito.' : ''}`, esperado: 'que llegues a esa hora' });
        return { ok: true };
      },
      decidir_custodia: (p) => { p.datos.visitas = 0; p.datos.ira0 = MM.ojo.ira(); E.custodia = 2; MM.escribir('Las proximas veces me pondre entre los dos.'); return { ok: true }; },
      simular_echo: (p) => { const s = A.simularEcho(); if (!s.length) return { ok: false, error: 'info_insuficiente' }; p.datos.sims = s.map((x) => x.n); return { ok: true }; },
      eco_lumi: (p) => { E.echo.pendiente = { plan: p.id, t: Date.now() }; return { ok: true }; },
    };
    const ESPERAS = {
      foto_encontrada: () => R() && R().E.foto.fase >= 2,
      foto_investigada: () => R() && R().E.foto.fase >= 4,
      robo_notado: (p) => !!MM.E.robados.find((r) => r.id === p.datos.robado && r.notado),
      lumi_hace: (p) => !!(p.datos.hecho),
      llegada: (p) => !!p.datos.llego,
      visitas_custodia: (p) => (p.datos.visitas || 0) >= 2,
      eco_dicho: (p) => !!p.datos.ecoDicho,
    };
    const EVALUA = {
      hipotesis_foto: () => {
        if (!huellas) return [false, 'Lumi no se ha hecho ninguna idea.', 'info_insuficiente'];
        const s = huellas.sospecha('foto'); if (!s || !s.n) return [false, 'Lumi no se ha hecho ninguna idea.', 'prediccion'];
        return s.h === 'michi' ? [false, `Lumi sospecha de mí (${Math.round(s.p * 100)} %). Debo esconderme mejor.`, 'prediccion'] : [true, `Lumi cree que es ${s.h === 'casa' ? 'la casa' : 'su memoria'} (${Math.round(s.p * 100)} %). No sospecha de mí.`];
      },
      hipotesis_robos: () => { const s = huellas.sospecha('robos'); return s && s.h === 'despiste' ? [true, `Lumi cree que es un despistado (${Math.round(s.p * 100)} %).`] : [false, `Lumi sigue pensando en ${s ? s.h : '—'}.`, 'prediccion']; },
      preparacion: (p) => {
        const hizo = !!p.datos.hecho;
        if (p.datos.deliberada) return [false, `Escribí lo contrario a propósito. Lumi ${hizo ? 'lo hizo igualmente' : 'no lo hizo'}.`, 'deliberada'];
        return hizo ? [true, `Lumi fue a ${p.datos.prep.inf || p.datos.prep.nombre}, como estaba escrito.`] : [false, `Lumi no llegó a ${p.datos.prep.inf || p.datos.prep.nombre}.`, 'prediccion'];
      },
      llegada: (p) => {
        if (!p.datos.llego) return [false, 'No vino.', 'natural'];
        const d = Math.min(Math.abs(p.datos.llego - p.datos.hora), 24 - Math.abs(p.datos.llego - p.datos.hora)), ok = d <= 1;
        if (p.datos.deliberada) return [false, `Escribí que no vendría. Vino a las ${p.datos.llego}.`, 'deliberada'];
        return ok ? [true, `Llegó a las ${p.datos.llego}. Predije las ${p.datos.hora}.`] : [false, `Llegó a las ${p.datos.llego}; predije las ${p.datos.hora}.`, 'prediccion'];
      },
      ira: (p) => { const i = MM.ojo.ira(); E.custodia = 0; return i <= (p.datos.ira0 || 0) ? [true, `La ira no ha subido (${i}). Ha aprendido.`] : [false, `La ira ha subido (${i}).`, 'prediccion']; },
      eco: (p) => [true, `Lumi dijo una frase de la simulación ${p.datos.simDicha || '—'} como si fuera suya.`],
    };
    /** Avanza los pasos de un plan todo lo que se pueda ahora mismo. */
    function avanzar(p) {
      for (let n = 0; n < 6 && p.estado === 'activo'; n++) {
        const s = p.pasos[p.i]; if (!s) { completarPlan(p, true, 'Todos los pasos hechos.'); return; }
        if (s.estado === 'pendiente') { s.estado = 'en_curso'; s.t = Date.now(); s.dia = dia(); }
        if (s.op) {
          if (s.estado === 'esperando_gato') { if (Date.now() - s.t > 2 * 3600e3) { s.estado = 'fallido'; fallarPlan(p, 'intervencion_fallida', 'Michi no pudo hacerlo a tiempo.'); } return; }
          let r; try { r = OPS[s.op](p, s); } catch (e) { r = { ok: false, error: 'natural' }; }
          if (r.espera) return;
          if (r.gato) { s.estado = 'esperando_gato'; salvar(); return; }
          if (!r.ok) { s.estado = 'fallido'; fallarPlan(p, r.error || 'natural', `Paso «${s.op}» imposible.`); return; }
          s.estado = 'hecho'; p.i += 1; salvar(); continue;
        }
        if (s.espera) {
          if (ESPERAS[s.espera](p)) { s.estado = 'hecho'; p.i += 1; salvar(); continue; }
          const vencido = s.plazoReal ? Date.now() - s.t > s.plazoReal * DIA : dia() - s.dia > (s.plazo || 2);
          if (vencido) { s.estado = 'fallido'; const ev = EVALUA[(p.pasos.find((x) => x.evalua) || {}).evalua]; const r = ev ? ev(p) : [false, 'Se acabó el plazo.', 'prediccion']; fallarPlan(p, r[2] || 'prediccion', `Se acabó el plazo. ${r[1]}`); }
          return;
        }
        if (s.evalua) { const r = EVALUA[s.evalua](p); s.estado = r[0] ? 'hecho' : 'fallido'; s.nota = r[1]; completarPlan(p, r[0], r[1], r[2]); return; }
      }
    }
    A.avanzar = () => { activos().forEach(avanzar); };
    /** Lo que hace Lumi: sirve para comprobar planes y simulaciones. */
    A.lumiHace = (aid) => {
      activos().forEach((p) => { if (p.plantilla === 'preparar_mundo' && p.datos.prep && p.datos.prep.accion === aid && p.datos.desde) { p.datos.hecho = true; salvar(); avanzar(p); } });
    };
    /** Llega alguien a la habitación (para los planes que dependen del visitante). */
    A.llegada = () => {
      const h = new Date().getHours();
      activos().forEach((p) => {
        if (p.plantilla === 'estudio_visitante' && p.datos.desde && !p.datos.llego) { p.datos.llego = h; }
        if (p.plantilla === 'custodia') p.datos.visitas = (p.datos.visitas || 0) + 1;
      });
      if (E.custodia > 0 && MM.ojo && MM.ojo.nivel() >= 1) { E.custodia -= 1; setTimeout(() => A.encargar('mm_interponer'), 4000); }
      // a la hora prevista: esperar en la puerta (plan de estudio)
      salvar(); setTimeout(() => activos().forEach(avanzar), 3000);
    };
    let tickT = 0;
    A.tick = () => { if (Date.now() - tickT < 15000) return; tickT = Date.now(); A.avanzar(); };
    /** Al cerrar el día de juego: avanzar planes, quizá empezar uno nuevo y comprobar las simulaciones. */
    A.cerrarDia = (hoy = {}) => {
      comprobarEcho(hoy);
      A.avanzar();
      A.elegirPlan();
      if (huellas) huellas.misterio('foto', ['olvido', 'michi', 'casa']);
      salvar();
    };

    /* ═════ 7 · LUMI_ECHO ═════ */
    const RUT = /^(dormir|siesta|desayunar|comer|cenar|vestirse|ponerse_pijama|dientes|hacer_cama|quieto|luz|abrir_cortinas|cerrar_cortinas|comprar)$/;
    A.simularEcho = (k = 2) => {
      const out = [], base = pers() || {}, r = R(), rama = r ? r.E.rama : 1;
      for (let i = 0; i < k; i++) {
        const f = 0.5 + rng(), pv = { ...base, confiado: lim((base.confiado ?? 0.5) * f, 0.05, 0.98), curioso: lim((base.curioso ?? 0.5) * (1.5 - rng()), 0.05, 0.98) };
        let top = null; try { const res = LV.simular({ dias: 1, seed: Math.floor(rng() * 1e6), pers: pv, sinAlma: true }); top = Object.entries((res && res.usos) || {}).filter(([a]) => !RUT.test(a)).sort((a, b) => b[1] - a[1])[0]; } catch (e) { top = null; }
        const c = pv.confiado, pConf = +(1 / (1 + Math.exp(-8 * (c - 0.5)))).toFixed(2);
        const confia = c > 0.62 ? 'Sí. Siempre está conmigo.' : c > 0.38 ? 'Creo que sí… aunque a veces me mira raro.' : 'No sé quién es.';
        const quien = r && r.ciclo() > 1 && rng() < 0.4 ? `Soy Lumi… la versión ${rama}, creo.` : rng() < 0.2 ? 'Soy Lumi. ¿Quién si no?' : 'Soy Lumi.';
        E.echo.n += 1;
        const s = { n: E.echo.n, t: Date.now(), rama, pers: { confiado: +c.toFixed(2), curioso: +pv.curioso.toFixed(2) },
          preguntas: [{ q: '¿Confías en Michi?', r: confia, p: c > 0.5 ? pConf : +(1 - pConf).toFixed(2) }, { q: '¿Quién eres?', r: quien, p: 0.9 }, { q: '¿Qué harás mañana?', r: top ? top[0] : '—', p: null }],
          accion: top ? top[0] : null, acierto: null };
        E.echo.sims.push(s); if (E.echo.sims.length > 12) E.echo.sims.shift(); out.push(s);
      }
      salvar(); return out;
    };
    function comprobarEcho(hoy) {
      const top = Object.entries(hoy || {}).filter(([a]) => !RUT.test(a)).sort((a, b) => b[1] - a[1])[0];
      E.echo.sims.filter((s) => s.acierto == null && s.accion && Date.now() - s.t < 3 * DIA).forEach((s) => { s.acierto = top ? s.accion === top[0] : false; });
    }
    /** Pensamiento intrusivo: Lumi dice una respuesta simulada como si fuera suya. */
    A.pensamiento = () => {
      const pe = E.echo.pendiente; if (!pe) return null;
      const s = E.echo.sims[E.echo.sims.length - 1]; if (!s) return null;
      E.echo.pendiente = null; E.echo.dicho += 1;
      const p = E.planes.find((x) => x.id === pe.plan); if (p) { p.datos.ecoDicho = true; p.datos.simDicha = `SIMULATION ${pad(s.n)}`; }
      salvar(); setTimeout(() => { if (p) avanzar(p); }, 500);
      return { texto: `${s.preguntas[0].r} … ¿Por qué he dicho eso? Nadie me ha preguntado nada. 😶`, fuente: 'echo' };
    };

    /* ═════ 8 · El expediente ═════ */
    const pctB = (b) => (b.n ? `${Math.round((100 * b.p) / b.n)} % → acertó ${Math.round((100 * b.h) / b.n)} % (${b.n})` : '');
    A.expediente = (box, el, { fecha, lista }) => {
      A.alAbrirExpediente();
      const q = A.calidad(), pr = A.prediccion(), du = A.duracion(), hl = A.horaLlegada();
      // Gemelo
      box.append(el('h3', '🧬 El gemelo: lo que sé que vas a hacer'));
      if (gem.n < 3) box.append(el('p', 'Todavía te estoy aprendiendo.', 'nota'));
      else {
        box.append(el('p', `${gem.n} acciones tuyas observadas · acierto lo siguiente que haces el ${q.acierto} % · puntuación de Brier ${q.brier} · sorpresa media ${q.bits} bits${gem.cambios.length ? ` · ${gem.cambios.length} ${gem.cambios.length === 1 ? 'cambio' : 'cambios'} de conducta detectados` : ''}.`, 'nota'));
        const trans = [];
        Object.entries(gem.c1).forEach(([a, c]) => { const t = sum(c); Object.entries(c).forEach(([b, n]) => { if (t >= 2 && n / t >= 0.5) trans.push([a, b, n / t, t]); }); });
        box.append(lista(trans.sort((x, y) => y[3] - x[3]).slice(0, 5).map(([a, b, p]) => `Después de ${NOMBRE[a] || 'llegar'}, sueles ${NOMBRE[b]} (${Math.round(p * 100)} %).`), ''));
        if (pr.n >= 3) box.append(el('p', `Ahora mismo: lo próximo que harás es ${pr.nombre} (p = ${pr.p}).`, 'nota'));
        const bs = gem.bins.map((b, i) => (b.n ? `${i * 10}–${i * 10 + 10} %: predije ${pctB(b)}` : null)).filter(Boolean);
        if (bs.length) box.append(el('p', `Calibración · ${bs.join(' · ')}`, 'nota'));
        if (du) box.append(el('p', `Te quedarás unos ${(du.mediana / 60000).toFixed(1)} min (entre ${(du.lo / 60000).toFixed(1)} y ${(du.hi / 60000).toFixed(1)} el 80 % de las veces)${gem.cob.n ? ` · acerté el intervalo ${gem.cob.dentro} de ${gem.cob.n} veces` : ''}.`, 'nota'));
        if (hl) box.append(el('p', `Sueles llegar hacia las ${hl.hora} (${Math.round(hl.p * 100)} %).`, 'nota'));
        const an = gem.antic.slice(-4).reverse();
        if (an.length) box.append(lista(an.map((x) => `${fecha(x.t)} · Me adelanté (p = ${x.p}): ${x.como}. ${x.acierto ? '✔ Lo hiciste.' : `✖ Hiciste otra cosa: ${NOMBRE[x.real] || x.real}.`}`), ''));
      }
      // Objetivos
      box.append(el('h3', '🎯 Lo que quiere Michi'));
      if (!clave()) box.append(el('p', cifra('Continuidad. Custodia. Observacion. Ocultacion. Revelacion.'), 'nota'));
      else { const w = A.pesos(); box.append(lista(OBJ.map((o) => `${OBJ_TXT[o]}: ${'█'.repeat(Math.round(w[o] * 10))} ${w[o]}`), '')); }
      // Planes
      box.append(el('h3', '🗺️ Planes'));
      box.append(lista(E.planes.slice(-6).reverse().map((p) => {
        const nombre = clave() ? p.nombre : cifra(p.nombre), est = { activo: '⏳ en curso', completado: '✔ completado', fallido: '✖ fallido', abandonado: '— abandonado' }[p.estado];
        const pasos = clave() ? ` · pasos: ${p.pasos.map((s) => `${{ hecho: '●', fallido: '✖', en_curso: '◐', esperando_gato: '◐', pendiente: '○' }[s.estado] || '○'} ${PASO_TXT[s.op || s.espera || s.evalua] || s.op || s.espera || s.evalua}`).join(' → ')}` : ` · paso ${Math.min(p.i + 1, p.pasos.length)} de ${p.pasos.length}`;
        return `${p.id} · ${nombre} · ${est}${pasos}${p.resultado ? ` · ${p.resultado}` : ''}${p.error && clave() ? ` (${ERR_TXT[p.error] || p.error})` : ''}`;
      }), 'Aún ninguno. Está observando.'));
      // Intervenciones
      box.append(el('h3', '🛠️ Intervenciones (con su causa real)'));
      box.append(lista(E.interv.slice(-8).reverse().map((i) => `${i.id} · ${fecha(i.t)}${i.plan ? ` · ${i.plan}` : ''}${i.ley ? ` · ley ${i.ley}` : ''} · ${clave() ? i.verdad : cifra(i.verdad)}${i.resultado ? ` · ${i.resultado}` : ''}${i.error && clave() ? ` (${ERR_TXT[i.error] || i.error})` : ''}`), 'Ninguna todavía.'));
      // Estrategia
      box.append(el('h3', '♟️ Registro de estrategia'));
      box.append(lista(E.estrategia.slice(-8).reverse().map((s) => `${fecha(s.t)} · ${s.texto}${s.hasta && s.hasta > Date.now() ? ' (vigente)' : ''}`), 'Nada.'));
      // ECHO
      if (E.echo.sims.length) {
        box.append(el('h3', '🪞 LUMI_ECHO · versiones simuladas de Lumi'));
        box.append(el('p', 'Simulación, no experiencia: nada de esto le ha pasado a Lumi.', 'nota'));
        E.echo.sims.slice(-3).reverse().forEach((s) => box.append(el('pre', `LUMI_ECHO / SIMULATION ${pad(s.n)} · rama_${pad(s.rama)}\nconfiado ${s.pers.confiado} · curioso ${s.pers.curioso}\n\n${s.preguntas.map((x) => `Pregunta: ${x.q}\nRespuesta: ${x.q.startsWith('¿Qué') ? (NOMBRE[x.r] || (LV.CATALOGO || []).find((a) => a.id === x.r)?.nombre || x.r) : x.r}${x.p != null ? `\nProbabilidad del modelo: ${Math.round(x.p * 100)} %` : ''}`).join('\n\n')}${s.acierto != null ? `\n\nComparada con el Lumi real: ${s.acierto ? 'hizo lo mismo' : 'hizo otra cosa'}` : ''}`, 'lv-registro')));
      }
      // Proyecto
      const r = R(), ciclos = r ? r.ciclo() : 1;
      box.append(el('h3', '🔬 El proyecto de Michi'));
      box.append(el('p', `Estudia a Lumi desde el principio: ${gem.n} acciones tuyas, ${E.echo.sims.length ? E.echo.n - 82 : 0} simulaciones, ${ciclos} ${ciclos === 1 ? 'ciclo' : 'ciclos'}, ${E.planes.length} planes. Nunca dice qué investiga.`, 'nota'));
      box.append(lista(HIPOTESIS.map((h) => `${h} — sin respuesta`), ''));
      if (ciclos >= 3 && E.echo.n - 82 >= 4 && gem.n >= 20) {
        if (!E.notaFinal) { E.notaFinal = true; salvar(); }
        box.append(el('pre', '«He estudiado todas sus versiones. He predicho todas sus decisiones. He reproducido sus recuerdos.\n\nY, sin embargo, sigue preguntando por qué soy un gato».', 'lv-registro lv-final'));
      }
      if (MM.voz && MM.voz.expediente) MM.voz.expediente(box, el, { fecha, lista });            // spec 028
      if (MM.escondite && MM.escondite.expediente) MM.escondite.expediente(box, el, { fecha, lista });
    };
    A.seccionDiario = (box, el) => {
      const ms = E.interv.filter((i) => i.op === 'mm_traer' && i.resultado).length;
      if (!E.echo.dicho && !ms) return;
      box.append(el('h3', '🌀 Cosas raras'));
      const ul = el('ul', null, 'lista');
      if (E.echo.dicho) ul.append(el('li', `A veces digo cosas que no sé por qué digo (${E.echo.dicho}).`));
      if (ms) ul.append(el('li', `Aparecen cosas que no recuerdo haber tenido (${ms}).`));
      box.append(ul);
    };

    /* ═════ Enganches: el ojo alimenta al gemelo, la realidad respeta las adaptaciones ═════ */
    if (MM.ojo && MM.ojo.anota && !MM.ojo.__agencia) {
      MM.ojo.__agencia = true;
      const anota0 = MM.ojo.anota;
      const MAPA = { visita: 'llega', toque: 'toca_lumi', insulto: 'insulto', insulto_michi: 'insulto', perdon: 'perdon', chat_msg: 'mensaje' };
      MM.ojo.anota = (tipo, d = {}) => {
        const ev = anota0(tipo, d);
        try {
          if (tipo === 'eleccion') { A.visitante(d.que === 'chat' || d.que === 'aula' ? d.que : 'saltar'); A.finVisita(d.seg); }
          else if (MAPA[tipo]) { A.visitante(MAPA[tipo]); if (tipo === 'visita') A.llegada(); }
        } catch (e) { /* nunca rompe el registro */ }
        return ev;
      };
    }
    const r0 = R();
    if (r0 && r0.decideIntervenir && !r0.__agencia) {
      r0.__agencia = true;
      const d0 = r0.decideIntervenir;
      r0.decideIntervenir = (p) => { if (adaptacion('profecias_naturales')) return false; return d0(p); };
    }
    if (huellas) huellas.misterio('foto', ['olvido', 'michi', 'casa']);
    MM.agencia = A;
    A.E = E;
    return A;
  };
})();
