/* Vida de Lumi (spec 024 · fase 3) · El cerebro de Michi. Más grande que el de Lumi. Y no es buena persona.
 *  · Predice a Lumi: cadena de Markov (acción anterior → siguiente, y por franja) aprendida observándole.
 *  · Planifica: expectimax a dos pasos sobre sus jugadas (robar, sabotaje anticipado, vigilar, coartada, nada),
 *    ponderando lo que Lumi va a hacer y lo que le ha funcionado otras veces (bandido de varios brazos).
 *  · Teoría de la mente: lee cuánto sospecha Lumi de él (el misterio «robos» del motor de huellas). Si sospecha mucho,
 *    actúa de noche y se va a dormir a los pies de Lumi para tener coartada: así Lumi acaba creyendo en un fantasma.
 *  · El Plan, por etapas: observar → coleccionar (roba cosas y las esconde detrás del sillón) → sembrar dudas → dominio.
 *  · Diario secreto cifrado (Vigenère). La clave está en el escondite.
 *  · Lo siniestro: cuando Lumi duerme, ojos rojos, una sombra enorme en la pared y alguna palabra suelta.
 *  Solo cambia lo que elige Michi: nunca rompe un evento ni la rutina de Lumi. Local ('lumi.michi'). */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.crearMenteMichi) return;
  const NS = 'http://www.w3.org/2000/svg';
  const pickR = (a, r) => a[Math.floor(r() * a.length)];
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ── Cifrado de Vigenère (solo letras a–z; lo demás se queda igual) ── */
  const sinTildes = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ñ/g, 'n').replace(/Ñ/g, 'N');
  LV.vigenere = (texto, clave, descifrar = false) => {
    const k = sinTildes(clave).toLowerCase().replace(/[^a-z]/g, ''); if (!k) return texto;
    let j = 0;
    return sinTildes(texto).replace(/[a-zA-Z]/g, (ch) => {
      const may = ch === ch.toUpperCase(), base = may ? 65 : 97, d = k.charCodeAt(j++ % k.length) - 97;
      return String.fromCharCode(((ch.charCodeAt(0) - base + (descifrar ? 26 - d : d)) % 26) + base);
    });
  };
  const CLAVE = 'MICHI';

  const BAGATELAS = [
    { id: 'lapiz', icono: '✏️', nombre: 'lápiz' }, { id: 'calcetin', icono: '🧦', nombre: 'calcetín' }, { id: 'cuchara', icono: '🥄', nombre: 'cuchara' },
    { id: 'llave', icono: '🔑', nombre: 'llave' }, { id: 'lazo', icono: '🎀', nombre: 'lazo' }, { id: 'dado', icono: '🎲', nombre: 'dado' }, { id: 'goma', icono: '🧽', nombre: 'goma de borrar' },
  ];
  const ETAPAS = [0, 3, 7, 12];                                 // poder necesario para cada etapa del Plan
  const ETAPA_TXT = ['observar', 'coleccionar', 'sembrar dudas', 'dominio'];
  const DIARIO_MICHI = [
    'Dia uno de mi observacion. El pequeño cree que yo soy su mascota. Que ingenuo. Es al reves.',
    'He empezado mi coleccion. Nadie sospecha. Los humanos no miran nunca hacia abajo.',
    'Le he hecho creer que hay un fantasma. Funciona. Ya no duerme tan tranquilo.',
    'Fase final. Pronto la casa sera mia. Y la cama tambien. Que siga creyendo que me cuida.',
  ];

  LV.crearMenteMichi = ({ G, W, mundo, reloj, lumi, huellas = null, cargar = null, guardar = null, rng = Math.random, decirLumi = () => {}, persona = () => null } = {}) => {
    let E = null;
    try { E = cargar ? JSON.parse(cargar) : null; } catch (e) { E = null; }
    if (!E || E.v !== 1) E = { v: 1 };
    E = Object.assign({
      etapa: 0, poder: 0, mk: {}, mkF: {}, prevLumi: null, bandit: {}, robados: [], escondite: false, clave: false, opinion: {}, diario: [],
      siniestroT: 0, ultimoActo: null, rencor: 0, robosHoy: 0, desobediencias: 0,
    }, E);
    const MM = { E };
    const salvar = () => { if (guardar) { try { guardar(JSON.stringify(E)); } catch (e) { /* */ } } };
    MM.salvar = salvar;
    if (huellas) huellas.misterio('robos', ['fantasma', 'michi', 'despiste']);

    /* ── Predecir a Lumi: Markov de primer orden, con y sin franja ── */
    MM.observa = (aid, ctx) => {
      if (!aid) return;
      const p = E.prevLumi;
      if (p) {
        (E.mk[p] = E.mk[p] || {})[aid] = (E.mk[p][aid] || 0) + 1;
        const f = `${p}|${ctx && ctx.franja}`; (E.mkF[f] = E.mkF[f] || {})[aid] = (E.mkF[f][aid] || 0) + 1;
      }
      E.prevLumi = aid;
      // ¿le ha afectado mi última travesura? (recompensa del bandido)
      const u = E.ultimoActo;
      if (u && Date.now() - u.t < 90000 && !u.medido) {
        const r = u.op === 'tirarLibro' ? (aid === 'recoger' ? 1 : 0.2) : u.op === 'teclado' ? (aid !== 'estudiar' ? 0.9 : 0.1) : 0.3;
        recompensa(u.op, r); u.medido = true;
      }
      salvar();
    };
    MM.predecir = (cur, franja) => {
      const a = (franja && E.mkF[`${cur}|${franja}`]) || {}, b = E.mk[cur] || {}, out = {};
      const na = Object.values(a).reduce((s, x) => s + x, 0), nb = Object.values(b).reduce((s, x) => s + x, 0);
      new Set([...Object.keys(a), ...Object.keys(b)]).forEach((k) => {
        const pa = na ? (a[k] || 0) / na : 0, pb = nb ? (b[k] || 0) / nb : 0, w = na / (na + 3);   // mezcla: la franja pesa más si hay datos
        out[k] = w * pa + (1 - w) * pb;
      });
      return out;
    };

    /* ── Bandido: qué travesura provoca más reacción ── */
    function recompensa(op, r) {
      const b = E.bandit[op] || (E.bandit[op] = { n: 0, v: 0.5 });
      b.n += 1; b.v += (r - b.v) / Math.min(b.n, 10);
      if (r >= 0.8) ganarPoder(0.5);
    }
    const valorAprendido = (op) => (E.bandit[op] ? E.bandit[op].v : 0.5);

    function ganarPoder(n) {
      E.poder += n;
      const nueva = ETAPAS.filter((u) => E.poder >= u).length - 1;
      if (nueva > E.etapa) { E.etapa = nueva; escribir(DIARIO_MICHI[nueva]); }
      salvar();
    }
    function escribir(claro) {
      E.diario.push({ t: Date.now(), cifrado: LV.vigenere(claro, CLAVE), claro, encontrado: false });
      if (E.diario.length > 12) E.diario.shift();
    }
    if (!E.diario.length) escribir(DIARIO_MICHI[0]);
    MM.escribir = (t) => { escribir(t); salvar(); };   // spec 025: el ojo también escribe
    MM.escribirEn = (claro, t) => { E.diario.unshift({ t, cifrado: LV.vigenere(claro, CLAVE), claro, encontrado: false }); if (E.diario.length > 12) E.diario.pop(); salvar(); };

    /* ── Lo que hay para robar: sus compras (se ven en la casa) y bagatelas ── */
    const comprasDe = () => ((W.alma && W.alma.E.compras) || []);
    const robado = (id) => E.robados.some((r) => r.id === id && !r.devuelto);   // spec 028: lo devuelto vuelve a verse
    MM.robadoId = robado;
    function botinPosible() {
      const cs = comprasDe().filter((id) => !robado(id) && id !== 'guirnalda' && id !== 'acuario').map((id) => { const c = LV.compraPorId(id); return { id, icono: c.icono, nombre: c.nombre.replace(/^(un|una) /, '').replace(/ (para|con) .*$/, ''), x: c.x, compra: true }; });
      const bs = BAGATELAS.filter((b) => !robado(b.id)).map((b) => ({ ...b, x: 500 + rng() * 2400 }));
      return cs.length && rng() < 0.6 ? cs : bs.length ? bs : cs;
    }

    /* ── Planificador: expectimax a dos pasos ── */
    const susp = () => (huellas && huellas.sospecha('robos') ? huellas.sospecha('robos').todas.michi || 0 : 0);
    const LEER = /^(leer_libro|leer_cama|leer_periodico)$/;
    function ganancia(op, a, L, noche) {
      // a = lo que se espera que haga Lumi a continuación
      if (op === 'robar') {
        const lejos = L.durmiendo || L.fuera || a === 'dormir' || a === 'siesta';
        const riesgo = (lejos ? 0.15 : 0.7) * (1 + 3 * susp()) * (noche && L.durmiendo ? 0.4 : 1);
        return (E.etapa >= 1 ? 1 : 0.4) - riesgo;
      }
      if (op === 'teclado') return a === 'estudiar' ? 0.8 : 0;
      if (op === 'tirarLibro') return LEER.test(a || '') ? 0.7 : 0;
      if (op === 'vigilar') return L.durmiendo && noche ? 0.45 : 0;
      return 0.2;                                                  // no hacer nada (lo de siempre)
    }
    MM.planificar = (L) => {
      const noche = reloj.noche(), cur = E.prevLumi, franja = reloj.franja ? reloj.franja() : null;
      const P1 = MM.predecir(cur, franja), ops = ['robar', 'teclado', 'tirarLibro', 'vigilar', 'nada'];
      const dist = Object.keys(P1).length ? P1 : { [cur || 'quieto']: 1 };
      const val = {};
      ops.forEach((op) => {
        let v = 0;
        Object.entries(dist).forEach(([a, p]) => {
          const g = ganancia(op, a, L, noche) * (0.6 + valorAprendido(op));
          const P2 = MM.predecir(a, franja), d2 = Object.keys(P2).length ? P2 : { [a]: 1 };
          const fut = Math.max(...ops.map((o2) => Object.entries(d2).reduce((s, [a2, p2]) => s + p2 * ganancia(o2, a2, L, noche), 0)));
          v += p * (g + 0.5 * fut);
        });
        val[op] = +v.toFixed(3);
      });
      return val;
    };

    /** El cerebro: devuelve la acción de Michi (o null = lo de siempre). Sus necesidades urgentes mandan. */
    MM.cerebro = (elegirBase) => {
      const n = G.nec, L = lumi(), noche = reloj.noche();
      if (n.hambre < 35 || n.descanso < 30) return null;
      if (MM.forzado) { const f = MM.forzado; MM.forzado = null; return f; }
      // coartada: si ha robado esta noche, vuelve a dormir a los pies de Lumi antes de que despierte
      const ult = E.robados[E.robados.length - 1];
      if (ult && !ult.notado && noche && L.durmiendo && Date.now() - ult.t < 120000 && !ult.coartada) { ult.coartada = true; salvar(); return 'dormir'; }
      if (rng() > 0.35 + 0.1 * E.etapa) return null;              // no está maquinando todo el rato
      const val = MM.planificar(L);
      const mejor = Object.entries(val).sort((a, b) => b[1] - a[1])[0];
      if (!mejor || mejor[0] === 'nada' || mejor[1] <= val.nada + 0.05) return null;
      const op = mejor[0];
      if (op === 'robar' && (E.robosHoy >= 2 || !botinPosible().length)) return null;
      if (op === 'vigilar' && Date.now() - E.siniestroT < 20 * 60e3) return null;
      if (op === 'teclado' && W.sorpresas && W.sorpresas.teclado != null && Date.now() - (E.tecladoT || 0) < 10 * 60e3) return null;
      if (op === 'tirarLibro' && W.libroSuelo) return null;
      E.ultimoActo = { op, t: Date.now() }; if (op === 'teclado') E.tecladoT = Date.now();
      return op === 'robar' ? 'mm_robar' : op === 'vigilar' ? 'mm_vigilar' : op;
    };

    /* ── Sus jugadas nuevas (acciones de Michi) ── */
    const ESCONDITE = () => LV.X.sillon + 150;
    let sombra = null;
    function verSombra(on) {
      if (!sombra) {
        sombra = document.createElementNS(NS, 'g'); sombra.setAttribute('class', 'lv-sombra-michi');
        sombra.innerHTML = '<ellipse cx="0" cy="-150" rx="190" ry="110"/><circle cx="160" cy="-260" r="90"/><path d="M95 -320l20-120 70 70zM235 -320l-20-120-70 70z"/><path d="M-180 -120q-140 -60 -110 -260" stroke="#000" stroke-width="40" fill="none" stroke-linecap="round"/>';
        mundo.gatoG.parentNode.insertBefore(sombra, mundo.gatoG.parentNode.firstChild.nextSibling);
      }
      sombra.setAttribute('transform', `translate(${G.x.toFixed(0)},760) scale(${G.dir},1)`);
      sombra.classList.toggle('on', !!on);
    }
    G.acc.mm_robar = async (chk) => {
      const botin = botinPosible(); if (!botin.length) return;
      const it = pickR(botin, rng), L0 = lumi();
      G.estado = 'mm_robar'; await G.bajar(chk);
      await G.mover(lim(it.x, 150, LV.ANCHO - 260), 808, 0.3, chk);
      G.cls('sentado'); await G.esperar(500, chk);
      G.el.classList.add('salta'); await G.esperar(350, chk); G.el.classList.remove('salta');
      const L = lumi();
      const visto = !L.durmiendo && !L.fuera && Math.abs(L.x - G.x) < 700;
      E.robados.push({ id: it.id, icono: it.icono, nombre: it.nombre, compra: !!it.compra, t: Date.now(), visto, noche: reloj.noche(), lumiDormido: !!(L.durmiendo || L0.durmiendo), notado: false });
      E.robosHoy += 1;
      if (it.compra && LV.pintarCompras && W.alma) LV.pintarCompras(mundo, W.alma.E.compras);
      G.cls(); await G.mover(ESCONDITE(), 808, 0.42, chk);
      G.cls('sentado', 'feliz'); await G.esperar(900, chk);
      if (!visto) ganarPoder(1);
      if (L.durmiendo && MM.ojo) MM.ojo.ley('III');               // spec 025: solo pasa cuando nadie mira
      if (E.etapa >= 1 && E.robados.length % 3 === 0) escribir(`Mi coleccion crece: ${E.robados.slice(-3).map((r) => r.nombre).join(', ')}. Excelente.`);
      salvar();
      await G.mover(ESCONDITE() + 160, 808, 0.3, chk); G.cls('sentado'); await G.esperar(1200, chk);
    };
    G.acc.mm_vigilar = async (chk) => {
      G.estado = 'mm_vigilar'; E.siniestroT = Date.now(); salvar();
      await G.bajar(chk);
      const L = lumi();
      await G.mover(lim(L.x + (G.x < L.x ? -260 : 260), 200, LV.ANCHO - 260), 808, 0.15, chk);
      G.dir = L.x > G.x ? 1 : -1; G.render(); G.cls('sentado');
      await G.esperar(800, chk);
      G.el.classList.add('siniestro'); verSombra(true);
      const p = persona();
      G.miau(pickR(p && p.nombre && E.etapa >= 2 ? [`Te veo, ${p.nombre}.`, 'Pronto.', '…'] : ['Pronto.', '…', 'Duerme, Lumi.', 'Mía.'], rng)); G.el.classList.add('maulla');
      await G.esperar(2600, chk); G.el.classList.remove('maulla'); G.miau();
      await G.esperar(2200, chk);
      G.el.classList.remove('siniestro'); verSombra(false);
      if (p && p.id && rng() < 0.4) escribir('Hay otro humano mirando desde el otro lado del cristal. Lo vigilo. El no sabe que yo se.');
      ganarPoder(0.3);
      await G.esperar(1200, chk);
    };
    // por si un evento lo interrumpe a medias: nunca se queda con los ojos rojos
    const limpiaSiniestro = () => { G.el.classList.remove('siniestro'); if (sombra) sombra.classList.remove('on'); G.miau(); };
    const hacer0 = G.hacer; G.hacer = (a) => { limpiaSiniestro(); hacer0(a); };

    /* ── Desobedece (solo a lo que no rompe nada: que lo llamen a comer, que lo toquen) ── */
    const llamar0 = G.llamarAComer;
    G.llamarAComer = () => {
      if (rng() < 0.12 * E.etapa) { E.desobediencias += 1; salvar(); if (rng() < 0.5) decirLumi('¿Michi? … Me ha ignorado. Otra vez. 😑'); return; }
      llamar0();
    };
    const mimos0 = G.mimos;
    G.mimos = () => {
      const p = persona(), op = p && p.id ? (E.opinion[p.id] ?? 0) : 0;
      if (op < -0.3 && rng() < 0.6) { G.asustar(G.x); return; }             // bufa y se va: no le caes bien
      if (p && p.id) { E.opinion[p.id] = lim(op + 0.04, -1, 1); salvar(); }
      mimos0();
    };
    /** Spec 025: Lumi es suyo. Quien lo trata mal se gana su rencor; quien lo trata bien, algo de aprecio. */
    MM.trato = (pid, delta) => { if (!pid) return; E.opinion[pid] = lim((E.opinion[pid] ?? 0) + delta * 0.6, -1, 1); salvar(); };
    /** Spec 025 · Ley I: lo que Lumi olvida, desaparece (al cerrar el día, sin que nadie lo vea). */
    MM.robarEnSilencio = () => {
      const b = BAGATELAS.filter((x) => !robado(x.id)); if (!b.length) return null;
      const it = pickR(b, rng);
      E.robados.push({ id: it.id, icono: it.icono, nombre: it.nombre, t: Date.now(), visto: false, noche: true, lumiDormido: true, notado: false, ley: 'I' });
      if (MM.ojo) MM.ojo.ley('I');
      if (huellas && huellas.sospecha('robos') && huellas.sospecha('robos').resuelto) huellas.reabrir('robos');   // el misterio nunca se cierra del todo
      salvar(); return it;
    };

    /* ── Lo que nota Lumi: sus cosas desaparecen ── */
    const LR = {
      visto: { michi: 4, fantasma: 0.6, despiste: 0.8 },
      coartada: { michi: 0.45, fantasma: 2.6, despiste: 1 },
      noche: { michi: 1.3, fantasma: 1.8, despiste: 1 },
      dia: { michi: 1.2, fantasma: 1, despiste: 1.6 },
    };
    const TXT = { fantasma: 'un fantasma', michi: 'Michi', despiste: 'que soy un despistado' };
    /** Entre acción y acción (Lumi despierto): ¿echa algo en falta? Devuelve {texto, buscar?} o null. */
    MM.pensamientoLumi = (ctx) => {
      const sin = E.robados.filter((r) => !r.notado && Date.now() - r.t > 30000);
      if (sin.length) {
        const r = sin[0]; r.notado = true;
        const tipo = r.visto ? 'visto' : r.lumiDormido ? (r.coartada ? 'coartada' : 'noche') : 'dia';
        let s = null;
        if (huellas) { huellas.hecho('robo', ctx, { fuerte: E.robados.filter((x) => x.notado).length === 1 }); s = huellas.prueba('robos', LR[tipo]); }
        salvar();
        const extra = r.visto ? ' Juraría que he visto a Michi rondando por ahí… 🤨' : r.coartada ? ' Y Michi ha dormido toda la noche a mis pies… 😨' : '';
        return { texto: `¿Dónde está mi ${r.nombre}? ${r.icono} Estaba aquí, ¡estoy seguro!${extra}`, voz: true, sospecha: s };
      }
      if (!huellas || !E.robados.some((r) => r.notado)) return null;
      const s = huellas.sospecha('robos'); if (!s || s.resuelto) return null;
      const faltan = E.robados.filter((r) => r.notado).length;
      if (s.h === 'michi' && s.p >= 0.7) return { texto: `Ya son ${faltan} cosas. Y siempre Michi cerca… Voy a mirar en sus escondites. 🕵️`, buscar: true };
      if (faltan >= 4 && rng() < 0.25) return { texto: 'Esto ya es demasiado. ¡Voy a buscar por toda la casa! 🔦', buscar: true };
      if (s.h === 'fantasma' && s.p >= 0.55 && rng() < 0.5) {
        if (!E.robados.some((r) => r.id === 'galleta_fantasma') && rng() < 0.5) { E.robados.push({ id: 'galleta_fantasma', icono: '🍪', nombre: 'galleta del fantasma', t: Date.now() + 60000, notado: true, ofrenda: true }); salvar(); return { texto: 'Le voy a dejar una galleta al fantasma, a ver si me devuelve mis cosas. 👻🍪' }; }
        return { texto: `Cada vez estoy más seguro: en esta casa hay ${TXT.fantasma} (${Math.round(s.p * 100)} %). 👻` };
      }
      if (rng() < 0.3) return { texto: `¿Quién se lleva mis cosas? Ahora mismo creo que es ${TXT[s.h]} (${Math.round(s.p * 100)} %). 🤔` };
      return null;
    };
    /** Lumi encuentra el escondite: recupera sus cosas y una nota con la clave. */
    MM.descubierto = () => {
      const cosas = E.robados.filter((r) => !r.ofrenda);
      // spec 025 · Ley II: el escondite es más grande por dentro
      MM.imposibles = (cosas.length >= 3 || (E.ojo && E.ojo.liberaciones.length)) ? [{ icono: '🖼️', nombre: 'una foto mía en una habitación que no existe' }, { icono: '🗝️', nombre: 'la llave de una puerta que no hay' }].slice(0, 1 + Math.floor(rng() * 2)) : [];
      if (MM.imposibles.length && MM.ojo) { MM.ojo.ley('II'); MM.ojo.perder(0.1, 'escondite'); }
      E.robados = []; E.escondite = true; E.clave = true; E.robosHoy = 0;
      E.poder = Math.max(0, E.poder - 4); E.etapa = Math.max(0, ETAPAS.filter((u) => E.poder >= u).length - 1); E.rencor += 1;
      escribir('Ha encontrado mi escondite. Error mio. La proxima vez sere mas cuidadoso. Mucho mas.');
      E.diario.forEach((d) => { d.encontrado = true; });
      if (huellas) huellas.resolver('robos', 'michi');
      if (LV.pintarCompras && W.alma) LV.pintarCompras(mundo, W.alma.E.compras);
      salvar();
      return cosas;
    };
    /** Encuentra un papel de Michi «debajo de la cama» (de vez en cuando, al hacer la cama o al despertar). */
    MM.papel = () => {
      const d = E.diario.find((x) => !x.encontrado); if (!d) return null;
      d.encontrado = true; salvar();
      if (E.clave && MM.ojo) MM.ojo.perder(0.05, 'papel');      // spec 025: saber cosas de Michi duele
      return E.clave ? `He encontrado otro papel de Michi: «${d.claro}» 😨` : `He encontrado un papel debajo de la cama: «${d.cifrado.slice(0, 40)}…» ¿Qué idioma es este? 🤔`;
    };
    MM.nuevoDia = () => { E.robosHoy = 0; if (E.escondite && huellas && E.robados.length === 0 && rng() < 0.2) { huellas.reabrir('robos'); E.escondite = false; } salvar(); };
    MM.etapa = () => E.etapa;

    /* ── Las compras robadas no se ven en la casa ── */
    if (LV.pintarCompras && !LV.pintarCompras.michi) {
      const orig = LV.pintarCompras;
      LV.pintarCompras = (m, ids) => orig(m, (ids || []).filter((id) => !(LV.michiActual && LV.michiActual.robadoId(id))));
      LV.pintarCompras.michi = true;
    }
    LV.michiActual = MM;

    MM.seccionDiario = (box, el) => {
      const ds = E.diario.filter((d) => d.encontrado);
      if (!ds.length && !E.robados.length && !E.escondite) return;
      box.append(el('h3', '🐾 Papeles de Michi'));
      if (!ds.length) box.append(el('p', 'Aún no he encontrado nada raro… creo.', 'nota'));
      const ul = el('ul', null, 'lista');
      ds.slice(-6).reverse().forEach((d) => ul.append(el('li', E.clave ? `📜 «${d.claro}»` : `📜 «${d.cifrado}» (no entiendo nada)`)));
      box.append(ul);
      if (E.clave) box.append(el('p', `🔑 En su escondite encontré una nota con una palabra: ${CLAVE}. Con ella se leen sus papeles (cifrado de Vigenère).`, 'nota'));
      else if (ds.length) box.append(el('p', 'Parece un código. A lo mejor la clave está escondida en algún sitio…', 'nota'));
    };
    salvar();
    return MM;
  };

  /* ── La búsqueda del escondite (la lanza la escena cuando Lumi sospecha de verdad) ── */
  if (LV.css) LV.css('lv-michi-css', `.lv-sombra-michi{fill:#000;opacity:0;transition:opacity 1.2s;pointer-events:none}.lv-sombra-michi.on{opacity:.22}`);
  (LV.SORPRESAS = LV.SORPRESAS || []).push({
    id: 'escondite', secreta: true, nivel: 1, icono: '🕵️', nombre: 'El escondite de Michi', cada: 0, peso: 0,
    async guion(A) {
      const MM = LV.michiActual; if (!MM) return;
      A.di('A ver… ¿dónde escondería yo cosas si fuera un gato? 🕵️'); await A.esperar(1600);
      for (const x of [LV.X.gatoCama, LV.X.estanteria + 40, LV.X.sillon + 150]) { await A.ir(x); await A.mirarAlrededor(); await A.esperar(500); }
      await A.agacharse(); await A.esperar(900);
      const cosas = MM.descubierto();
      cosas.slice(0, 8).forEach((c, i) => A.puff(LV.X.sillon + 80 + i * 40, 760 - (i % 2) * 30, c.icono, 38));
      A.expr('sorpresa');
      A.di(cosas.length ? `¡¡Aquí están!! ${cosas.map((c) => c.icono).join('')} ¡Detrás del sillón! ¡Era MICHI! 😠` : 'Aquí no hay nada… ¿Me estaré volviendo loco? 🤔', { voz: true }); await A.esperar(3000);
      if (MM.imposibles && MM.imposibles.length) {                // spec 025 · Ley II
        MM.imposibles.forEach((c, i) => A.puff(LV.X.sillon + 120 + i * 60, 700, c.icono, 44));
        A.expr('miedo'); A.di(`Y… ¿esto qué es? ${MM.imposibles.map((c) => c.nombre).join(' y ')}… Aquí detrás no cabe tanto. 😰`, { voz: true }); await A.esperar(3600);
      }
      await A.levantar(); A.puff(LV.X.sillon + 150, 720, '📜', 40);
      A.di('Y hay una nota… Pone «MICHI». ¿Una clave? 🔑'); await A.esperar(2600);
      if (A.gato) { A.gato.asustar(A.x()); }
      A.expr(null); A.di('Michi… tú y yo tenemos que hablar. 😑'); await A.esperar(2200);
      if (A.recordar) A.recordar('escondite', 'descubrí el escondite secreto de Michi detrás del sillón', { emo: 0.4, peso: 1 });
    },
    limpiar: (A) => { A.expr(null); },
  });
})();
