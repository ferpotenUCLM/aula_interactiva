/* Lumi y lo que sabes (spec 023) · une la vida de Lumi con los conceptos de tus clases (Estudio / Aula), en local.
 *   - Dominio de cada concepto con BKT y repaso espaciado con FSRS: las mismas fórmulas que app/lumi_ml.py.
 *     Es SOLO tuyo: localStorage 'lumi.saber'. No se mezcla con las respuestas de los alumnos de Aula.
 *   - No añade acciones a su rutina: lo usan leer_libro, leer_periodico, estudiar y mirar_ventana para decir cosas de
 *     verdad (sin datos, dicen sus frases de siempre) y, a veces, para pedirte ayuda con una tarjeta que se contesta
 *     tocando (la voz cierra la habitación con palabras como «clase»; por eso nada de esto se contesta hablando).
 *   - Laguna de base con el mapa de conceptos (spec 013), «enséñale a Lumi» con tus palabras y curiosidad.
 *   - Nada va a Groq. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.crearSaber) return;

  /* ── Modelos (copiados de app/lumi_ml.py) ──────────────────────────────── */
  const BKT = { p0: 0.3, learn: 0.15, slip: 0.1, guess: 0.25 };
  LV.bktUpdate = (p, ok) => {
    const post = ok ? (p * (1 - BKT.slip)) / (p * (1 - BKT.slip) + (1 - p) * BKT.guess)
      : (p * BKT.slip) / (p * BKT.slip + (1 - p) * (1 - BKT.guess));
    return post + (1 - post) * BKT.learn;
  };
  const FSRS_W = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461,
    2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755];
  const DECAY = -0.5, FACTOR = 19 / 81;
  LV.recuerdoR = (dias, S) => Math.pow(1 + (FACTOR * Math.max(0, dias)) / Math.max(S, 0.01), DECAY);
  LV.intervaloDias = (S, ret = 0.9) => Math.min(365, Math.max(1, Math.round((S / FACTOR) * (Math.pow(ret, 1 / DECAY) - 1))));
  const d0 = (g) => Math.min(10, Math.max(1, FSRS_W[4] - (g - 3) * FSRS_W[5]));
  /** g: 1 otra vez · 2 difícil (con ayuda) · 3 bien · 4 fácil. */
  LV.fsrs = (st, g, dias) => {
    g = Math.min(4, Math.max(1, g | 0));
    const w = FSRS_W;
    if (!st || !st.stability) return { stability: w[g - 1], difficulty: d0(g) };
    const s = +st.stability, d = +st.difficulty, r = LV.recuerdoR(dias, s);
    let d2 = d - w[6] * (g - 3);
    d2 = Math.min(10, Math.max(1, w[7] * d0(4) + (1 - w[7]) * d2));
    let s2;
    if (g === 1) s2 = Math.min(s, w[11] * Math.pow(d, -w[12]) * (Math.pow(s + 1, w[13]) - 1) * Math.exp(w[14] * (1 - r)));
    else s2 = s * (Math.exp(w[8]) * (11 - d) * Math.pow(s, -w[9]) * (Math.exp(w[10] * (1 - r)) - 1) * (g === 2 ? w[15] : 1) * (g === 4 ? w[16] : 1) + 1);
    return { stability: Math.max(0.1, s2), difficulty: d2 };
  };

  /* ── Texto ─────────────────────────────────────────────────────────────── */
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9ñ]+/g, ' ').trim();
  LV.normSaber = norm;
  const STOP = new Set(('para como esta este esto estos estas pero porque cuando donde desde hasta entre sobre tiene tienen puede '
    + 'pueden hace hacer cada todo todos toda todas otro otra otros otras unos unas sino solo tambien mucho muy mas menos '
    + 'sus que del los las por con una uno sin ser son era fue han hay asi aqui algo cual cuales ella ellos forma manera '
    + 'tipo parte permite sirve mediante segun luego bien').split(' '));
  const palabras = (t) => String(t || '').split(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]+/).filter(Boolean);
  const raiz = (w) => norm(w).slice(0, 5);
  const raices = (t) => new Set(palabras(t).filter((w) => norm(w).length >= 4 && !STOP.has(norm(w))).map(raiz));
  /** Primera frase y como mucho n palabras (para que quepa en un bocadillo). */
  LV.cortaDef = (d, n = 18) => {
    let s = String(d || '').trim().split(/(?<=[.!?])\s+/)[0];
    const w = s.split(/\s+/);
    if (w.length > n) s = w.slice(0, n).join(' ') + '…';
    return s.replace(/[.;:,]+$/, '');
  };
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tapa = (d, t) => (t.length > 2 ? d.replace(new RegExp(escRe(t), 'ig'), '…') : d);
  /** Lo que la voz convierte en una orden (cerrar la habitación, abrir el chat): nunca se dice en voz alta. */
  LV.SABER_PELIGRO = /(clase|aula|ensen|profe|leccion|chat|charl|convers|pregunt|hablar contigo)/;
  LV.sinPeligro = (t) => !LV.SABER_PELIGRO.test(norm(t));
  /** Filtro de calidad: lo extraído de la pizarra o de frases sueltas a veces no es un concepto. */
  LV.conceptoVale = (p) => {
    const t = String((p && p.term) || '').trim(), d = String((p && p.definition) || '').trim();
    if (t.length < 2 || t.length > 40 || t.split(/\s+/).length > 5 || /\d{3,}/.test(t)) return false;
    if (/^(comprend|entend|aprend|pens|cre[ií]|dij|creo\b|yo\b|vi\b|es que\b|ellos\b|ellas\b|esto\b|eso\b)/i.test(t)) return false;
    // descripciones de capturas de la pizarra («Panel superior izquierdo: Muestra…», «Segunda imagen: Vista…»)
    if (/^(panel|primer[ao]?|segund[ao]|tercer[ao]?|cuart[ao]|quint[ao]|otras? vistas?|contenido|elementos|fondo|iconos?|detalle|texto|botones|categor[ií]as|resultado|ruta|nombres|ciudades|imagen|postal)\b/i.test(t)) return false;
    if (/^(muestra|vista|primer plano|se observa|se ve|con flechas|conecta|una pared|una pantalla|la imagen|imagen|detalle)\b/i.test(d)) return false;
    if (d.length < 20 || d.split(/\s+/).length < 4 || /^["«“'(]/.test(d) || (d.match(/["«»“”]/g) || []).length >= 2) return false;
    if (/^[A-ZÁÉÍÓÚÑ][\wáéíóúñ]*( [\wáéíóúñ]+)?:\s/.test(d)) return false;          // «Fondo: …», «Océano: …» (descripciones de la pizarra)
    if (/[\s,](el|la|los|las|de|del|y|a|en|que|un|una|por|con)\.?$/i.test(d)) return false;   // frase cortada («…del proceso, el.»)
    return true;
  };

  /* ── El saber ──────────────────────────────────────────────────────────── */
  LV.crearSaber = ({ cargar = null, guardar = () => {}, pedir = null, cache = null, ahora = Date.now, rng = Math.random } = {}) => {
    pedir = pedir || ((u) => fetch(u, { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)));
    let E = { c: {}, ultCarta: 0, dia: '', cartasHoy: 0, repDesdeDiario: 0, base: null, curiosidad: null };
    try { const s = JSON.parse(cargar || 'null'); if (s && s.c) E = Object.assign(E, s); } catch (e) { /* empieza de cero */ }
    let datos = [], porK = {}, mapa = null, tS = 0;
    const salvar = () => { clearTimeout(tS); tS = setTimeout(() => guardar(JSON.stringify(E)), 400); };
    const hoy = () => { const d = new Date(ahora()); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
    const diasDesde = (ms) => (ahora() - (ms || 0)) / 864e5;
    const est = (t) => E.c[norm(t)];
    const p = (t) => (est(t) ? est(t).p : BKT.p0);
    const conTope = (pr, ms) => Promise.race([pr, new Promise((r) => setTimeout(() => r(null), ms))]);
    const leeCache = (k, ms) => { try { const c = cache && JSON.parse(cache.get(k) || 'null'); return c && ahora() - c.t < ms ? c.v : null; } catch (e) { return null; } };
    const ponCache = (k, v) => { try { if (cache) cache.set(k, JSON.stringify({ t: ahora(), v })); } catch (e) { /* lleno */ } };
    const sb = { E, forzar: false, forzarEns: false };

    function usar(d) {
      datos = []; porK = {};
      (d.pairs || []).forEach((x) => { const k = norm(x.term); if (k && !porK[k]) { porK[k] = x; datos.push(x); } });
    }
    function usarMapa(m) {
      const nodos = m.nodes.map((n) => norm(n.term)), vec = {}, cen = {};
      m.nodes.forEach((n, i) => { cen[nodos[i]] = n.c || 0; });
      m.edges.forEach(([a, b, w]) => {
        const ka = nodos[a], kb = nodos[b]; if (!porK[ka] || !porK[kb]) return;
        (vec[ka] = vec[ka] || []).push({ k: kb, w }); (vec[kb] = vec[kb] || []).push({ k: ka, w });
      });
      mapa = { vec, cen, edges: m.edges.map(([a, b, w]) => [nodos[a], nodos[b], w]).filter(([a, b]) => porK[a] && porK[b]),
        sueltos: (m.loose || []).map(norm).filter((k) => porK[k]) };
    }
    /** Pide los conceptos (y el mapa) una vez, en segundo plano y con tope de tiempo. Nunca lanza. */
    sb.cargar = async () => {
      let d = leeCache('lumi.saber.datos', 10 * 60e3);
      if (!d) {
        let r = null; try { r = await conTope(pedir('/assistant/study/content'), 8000); } catch (e) { r = null; }
        if (r && Array.isArray(r.pairs)) {
          d = { clase: r.class_concepts || 0, pairs: r.pairs.filter(LV.conceptoVale).slice(0, 400)
            .map((x) => ({ term: x.term.trim(), definition: x.definition.trim(), topic: x.topic || '', source: x.source || '', origin: x.origin || '' })) };
          ponCache('lumi.saber.datos', d);
        }
      }
      if (d) usar(d);
      if (d && d.clase >= 4) {
        let m = leeCache('lumi.saber.mapa', 30 * 60e3);
        if (!m) {
          let r = null; try { r = await conTope(pedir('/assistant/aprendizaje/mapa'), 10000); } catch (e) { r = null; }
          if (r && Array.isArray(r.nodes) && Array.isArray(r.edges)) {
            m = { nodes: r.nodes.map((n) => ({ term: n.term, c: n.centrality || 0 })), edges: r.edges.map((e) => [e.a, e.b, e.w || 1]), loose: r.loose || [] };
            ponCache('lumi.saber.mapa', m);
          }
        }
        if (m) usarMapa(m);
      }
      return sb.listo();
    };
    sb.usar = (d, m) => { usar(d); if (m) usarMapa(m); };            // pruebas y depuración
    sb.listo = () => datos.length >= 4;
    sb.hayMapa = () => !!mapa;
    sb.datos = () => datos;
    sb.dominio = p;

    const prioridad = (x) => {
      const e = est(x.term);
      if (e && ahora() - (e.visto || 0) < 3600e3) return -1;              // no repetir el mismo en una hora
      if (!e || !e.n) return 0.55 + (x.source === 'clase' ? 0.1 : 0) + rng() * 0.1;
      return (ahora() >= (e.due || 0) ? 0.6 : 0) + (1 - e.p) * 0.8 + (e.fallos || 0) * 0.15 + rng() * 0.1;
    };
    const mejor = (arr, f, n = 3) => {
      const s = arr.map((x) => [f(x), x]).filter((a) => a[0] > -0.5).sort((a, b) => b[0] - a[0]).slice(0, n);
      return s.length ? s[Math.floor(rng() * s.length)][1] : null;
    };
    const marca = (x) => { const k = norm(x.term); const e = E.c[k] || (E.c[k] = { t: x.term, p: BKT.p0, n: 0, ok: 0, fallos: 0 }); e.visto = ahora(); salvar(); };

    /** Qué concepto usa cada acción. Devuelve una copia con extras ({cur}, {ensenar}) o null (= sus frases de siempre). */
    sb.elegir = (para) => {
      if (!sb.listo()) return null;
      let x = null, extra = {};
      if (para === 'estudiar') {
        if (E.base && porK[norm(E.base.term)] && diasDesde(E.base.t) < 3) { x = porK[norm(E.base.term)]; extra.base = E.base.de; }
        else x = mejor(datos, prioridad);
      } else if (para === 'leer') {
        const cu = E.curiosidad;
        if (cu && cu.tipo === 'pareja' && porK[cu.a] && porK[cu.b]) {
          x = p(porK[cu.a].term) <= p(porK[cu.b].term) ? porK[cu.a] : porK[cu.b];
          extra.cur = { a: porK[cu.a].term, b: porK[cu.b].term, otro: x === porK[cu.a] ? porK[cu.b] : porK[cu.a] };
          E.curiosidad = null;
        } else if (cu && cu.tipo === 'suelto' && porK[cu.a]) { x = porK[cu.a]; extra.ensenar = true; extra.suelto = true; E.curiosidad = null; }
        else x = mejor(datos, (y) => { const pr = prioridad(y); return pr < 0 ? pr : rng() * 0.6 + (est(y.term) && est(y.term).n ? 0 : 0.3); });
        if (x && !extra.ensenar) {
          const e = est(x.term);
          extra.ensenar = sb.forzarEns || (!!e && e.n >= 1 && e.p < 0.5 && !(e.ens && diasDesde(e.ens.t) < 3) && rng() < 0.5);
        }
        sb.forzarEns = false;
      } else if (para === 'periodico') {
        const deClase = datos.filter((y) => y.source === 'clase');
        x = deClase.length ? mejor(deClase, (y) => (prioridad(y) < 0 ? -1 : rng())) : null;
      }
      if (!x) return null;
      marca(x);
      return Object.assign({ term: x.term, definition: x.definition, topic: x.topic, source: x.source, corta: LV.cortaDef(x.definition, 16) }, extra);
    };

    /** Tarjeta: la definición (sin el término) y 3 nombres; los distractores, mejor del mismo tema. */
    sb.pregunta = (x) => {
      const k = norm(x.term), mismos = datos.filter((y) => norm(y.term) !== k && y.topic === x.topic);
      const otros = datos.filter((y) => norm(y.term) !== k && y.topic !== x.topic);
      const elige = (arr, n) => arr.slice().sort(() => rng() - 0.5).slice(0, n);
      const dis = [], vistos = new Set([k]);
      elige(mismos, 4).concat(elige(otros, 6)).forEach((y) => { const ky = norm(y.term); if (dis.length < 2 && !vistos.has(ky)) { vistos.add(ky); dis.push(y.term); } });
      if (dis.length < 2) return null;
      const opciones = dis.concat([x.term]).sort(() => rng() - 0.5);
      return { term: x.term, texto: tapa(LV.cortaDef(x.definition, 24), x.term), opciones, tema: x.topic };
    };
    /** Pistas que van de menos a más (tutor socrático): primero hacerte pensar, luego acercarte. */
    sb.pista = (x, nivel) => {
      const v = mapa && mapa.vec[norm(x.term)] ? mapa.vec[norm(x.term)].slice().sort((a, b) => b.w - a.w)[0] : null;
      if (nivel <= 1) {
        return (x.topic ? `Piensa en el tema: va de «${x.topic}».` : 'Piensa en para qué sirve.')
          + (v ? ` En tus clases sale junto a «${porK[v.k].term}».` : '');
      }
      const n = x.term.trim().split(/\s+/).length;
      return `Empieza por «${x.term.trim().slice(0, 2)}…» y tiene ${n} palabra${n > 1 ? 's' : ''}.`;
    };
    /** Una respuesta: BKT + FSRS. Si fallas dos seguidas, busca qué te falta de base. */
    sb.responder = (term, { ok, ayudas = 0 } = {}) => {
      const k = norm(term), e = E.c[k] || (E.c[k] = { t: term, p: BKT.p0, n: 0, ok: 0, fallos: 0 });
      const antes = e.p;
      e.p = LV.bktUpdate(e.p, !!ok); e.n += 1; if (ok) e.ok += 1;
      e.fallos = ok ? 0 : (e.fallos || 0) + 1;
      const st = LV.fsrs(e.S ? { stability: e.S, difficulty: e.D } : null, !ok ? 1 : ayudas ? 2 : 3, e.last ? diasDesde(e.last) : 0);
      e.S = st.stability; e.D = st.difficulty; e.last = ahora(); e.due = ahora() + LV.intervaloDias(e.S) * 864e5; e.visto = ahora();
      if (!ok) e.ultFallo = ahora();
      if (ok && E.base && norm(E.base.term) === k) E.base = null;          // la base ya está repasada
      E.repDesdeDiario = (E.repDesdeDiario || 0) + 1;
      const base = !ok && e.fallos >= 2 ? sb.laguna(term) : null;
      salvar();
      return { antes, p: e.p, dias: LV.intervaloDias(e.S), base };
    };
    /** «Teoría de la mente» sencilla: entre los conceptos unidos a este en el mapa (o de su tema), el más central que
     *  aún no dominas es probablemente lo que falla de base. */
    sb.laguna = (term) => {
      const k = norm(term), yo = porK[k];
      let c = mapa && mapa.vec[k] ? mapa.vec[k].map((v) => ({ x: porK[v.k], s: (mapa.cen[v.k] || 0) + 0.2 })) : [];
      if (!c.length && yo) c = datos.filter((y) => y.topic === yo.topic && norm(y.term) !== k).map((y) => ({ x: y, s: 0.3 }));
      c = c.filter((o) => o.x && p(o.x.term) < 0.6).map((o) => ({ x: o.x, s: o.s * (1 - p(o.x.term)) })).sort((a, b) => b.s - a.s);
      if (!c.length) return null;
      E.base = { term: c[0].x.term, de: (yo && yo.term) || term, t: ahora() }; salvar();
      return c[0].x;
    };
    /** «¿Por qué estudias eso?» con lo que de verdad pesó al elegirlo. */
    sb.porQue = (term) => {
      const e = est(term), k = norm(term);
      if (E.base && norm(E.base.term) === k) return `es la base de «${E.base.de}», que te está costando`;
      if (!e || !e.n) return 'es nuevo para ti y quiero que lo veamos';
      if (e.ultFallo && diasDesde(e.ultFallo) < 2) return diasDesde(e.ultFallo) < 1 ? 'hace poco te costó' : 'ayer te costó';
      if (ahora() >= (e.due || 0)) { const d = Math.floor(diasDesde(e.last)); return d >= 1 ? `hace ${d} día${d > 1 ? 's' : ''} que no lo repasamos y ya toca` : 'ya toca repasarlo'; }
      if (e.p < 0.6) return 'todavía no lo dominas del todo';
      return 'repasar lo que ya sabes hace que no se olvide';
    };
    /** «Enséñale a Lumi»: compara tus palabras con la definición (raíces comunes; sin servicios externos). */
    sb.ensenar = (term, texto) => {
      const x = porK[norm(term)], def = x ? x.definition : '';
      const n = palabras(texto).length;
      if (n < 4) return { nivel: 'corto', faltan: [] };
      const R = raices(def), tus = raices(texto);
      const comunes = [...R].filter((r) => tus.has(r)).length;
      const cob = R.size ? comunes / Math.min(R.size, 8) : 0;
      const faltan = [...new Set(palabras(def).filter((w) => norm(w).length >= 5 && !STOP.has(norm(w)) && !tus.has(raiz(w)) && norm(w) !== norm(term)))]
        .sort((a, b) => b.length - a.length).slice(0, 2);
      return { nivel: cob >= 0.45 ? 'bien' : cob >= 0.2 ? 'casi' : 'poco', faltan, cob: +cob.toFixed(2) };
    };
    sb.aprendido = (term, nivel) => {
      const k = norm(term), e = E.c[k] || (E.c[k] = { t: term, p: BKT.p0, n: 0, ok: 0, fallos: 0 });
      e.ens = { t: ahora(), nivel }; salvar();
    };
    sb.estado = (term) => { const e = E.c[norm(term)]; return e ? { ...e } : null; };   // spec 028: lo que Lumi vivió con ese concepto
    sb.ensenados = () => Object.values(E.c).filter((e) => e.ens && e.ens.nivel !== 'poco').sort((a, b) => b.ens.t - a.ens.t).map((e) => e.t);
    /** Curiosidad: dos conceptos que salen juntos en tus clases y aún no domináis, o uno que nunca relacionaste. */
    sb.curiosidad = () => {
      if (!mapa) return null;
      if (mapa.sueltos.length && rng() < 0.3) {
        const k = mapa.sueltos[Math.floor(rng() * mapa.sueltos.length)];
        if (!(E.c[k] && E.c[k].ens && diasDesde(E.c[k].ens.t) < 3)) { E.curiosidad = { tipo: 'suelto', a: k, t: ahora() }; salvar(); return { tipo: 'suelto', a: porK[k].term }; }
      }
      const c = mapa.edges.map(([a, b, w]) => ({ a, b, s: Math.log(1 + w) * (2 - p(porK[a].term) - p(porK[b].term)) + rng() * 0.3 }))
        .sort((x, y) => y.s - x.s).slice(0, 5);
      if (!c.length) return null;
      const e = c[Math.floor(rng() * c.length)];
      E.curiosidad = { tipo: 'pareja', a: e.a, b: e.b, t: ahora() }; salvar();
      return { tipo: 'pareja', a: porK[e.a].term, b: porK[e.b].term };
    };
    /** Una tarjeta (pregunta o explicación) cada 10 minutos como mucho y 8 al día. */
    sb.puedeCarta = () => {
      if (E.dia !== hoy()) { E.dia = hoy(); E.cartasHoy = 0; }
      return sb.forzar || (ahora() - (E.ultCarta || 0) > 10 * 60e3 && E.cartasHoy < 8);
    };
    sb.marcarCarta = () => { if (E.dia !== hoy()) { E.dia = hoy(); E.cartasHoy = 0; } E.ultCarta = ahora(); E.cartasHoy += 1; sb.forzar = false; salvar(); };
    sb.resumen = () => {
      const v = Object.values(E.c).filter((e) => e.n);
      return { conceptos: datos.length, vistos: v.length, dominados: v.filter((e) => e.p >= 0.8).length,
        tocan: v.filter((e) => ahora() >= (e.due || 0)).length, mapa: !!mapa, ensenados: sb.ensenados().length };
    };
    sb.lista = (n = 8) => Object.values(E.c).filter((e) => e.n).sort((a, b) => (b.last || 0) - (a.last || 0)).slice(0, n)
      .map((e) => ({ term: e.t, p: e.p, dias: e.due ? Math.max(0, Math.ceil((e.due - ahora()) / 864e5)) : 0 }));
    /** Para su diario (sin nombrar conceptos: el diario lo lee en voz alta). */
    sb.fraseDiario = () => {
      const n = E.repDesdeDiario || 0; E.repDesdeDiario = 0; salvar();
      return n ? `Hemos repasado ${n} ${n > 1 ? 'conceptos' : 'concepto'} de tus apuntes. 📚` : '';
    };
    return sb;
  };

  /* ── Tarjetas (se contestan tocando o con el teclado; nunca con la voz) ── */
  const CSS = `
#lumi-hola .lv-saber{position:absolute;left:50%;bottom:4.6rem;transform:translateX(-50%);width:min(30rem,92vw);max-height:min(24rem,52vh);overflow:auto;box-sizing:border-box;background:#fffdf6;border:3px solid #2f9e44;border-radius:1.1rem;box-shadow:0 8px 30px rgba(0,0,0,.22);padding:.8rem 1rem;z-index:25;color:#1d2340;animation:lvSaber .3s ease-out}
@keyframes lvSaber{from{opacity:0;transform:translate(-50%,12px)}to{opacity:1;transform:translate(-50%,0)}}
@media (prefers-reduced-motion:reduce){#lumi-hola .lv-saber{animation:none}}
#lumi-hola .lv-saber .q{margin:0 0 .55rem;font-size:1rem;line-height:1.35}
#lumi-hola .lv-saber .q b{display:block;margin-top:.25rem;font-weight:600}
#lumi-hola .lv-saber .ops{display:grid;gap:.4rem}
#lumi-hola .lv-saber button{font:inherit;border-radius:.7rem;border:2px solid #c9cde3;background:#fff;padding:.45rem .7rem;cursor:pointer;text-align:left;color:#1d2340}
#lumi-hola .lv-saber button:focus-visible{outline:3px solid #3b4cca;outline-offset:2px}
#lumi-hola .lv-saber .ops button:hover{border-color:#3b4cca}
#lumi-hola .lv-saber .ops button.mal{border-color:#e5484d;background:#fff0f0;text-decoration:line-through}
#lumi-hola .lv-saber .ops button.bien{border-color:#2f9e44;background:#ebfbee;font-weight:700}
#lumi-hola .lv-saber .pista{min-height:1.2em;margin:.45rem 0 0;color:#5c3d00;font-size:.92rem}
#lumi-hola .lv-saber .pie{display:flex;gap:.5rem;justify-content:flex-end;margin-top:.5rem}
#lumi-hola .lv-saber .pie button{text-align:center;font-size:.9rem;padding:.3rem .7rem}
#lumi-hola .lv-saber textarea{width:100%;box-sizing:border-box;font:inherit;border:2px solid #c9cde3;border-radius:.7rem;padding:.45rem .6rem;resize:vertical}
#lumi-hola.chatmode .lv-saber{display:none!important}
#lumi-hola .lv-diario .lv-saber-li small{color:#5c6380}`;
  function css() {
    if (document.getElementById('lv-saber-css')) return;
    const st = document.createElement('style'); st.id = 'lv-saber-css'; st.textContent = CSS; document.head.append(st);
  }
  LV.cssSaber = css;   // las tarjetas de lumi_memoria.js usan esta misma base
  const el = (tag, txt, cls) => { const e = document.createElement(tag); if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e; };
  const boton = (txt, cls) => { const b = el('button', txt, cls); b.type = 'button'; return b; };
  /** Base común: cerrar (con Esc), estado y resultado. */
  function carta(root, etiqueta) {
    css();
    root.querySelector('.lv-saber')?.remove();
    const box = el('div', null, 'lv-saber'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', etiqueta);
    const ctl = { el: box, hecho: false, res: null, ultAct: Date.now(), cerrar() { if (!ctl.hecho) { ctl.hecho = true; ctl.res = null; } box.remove(); } };
    ctl.fin = (res, ms = 0) => { if (ctl.hecho) return; ctl.hecho = true; ctl.res = res; setTimeout(() => box.remove(), ms); };
    box.addEventListener('keydown', (e) => { ctl.ultAct = Date.now(); if (e.key === 'Escape') { e.stopPropagation(); ctl.fin(null); } });
    box.addEventListener('pointerdown', () => { ctl.ultAct = Date.now(); });
    return ctl;
  }
  /** «¿Me ayudas?»: la definición y 3 nombres. Fallo → pista y se tacha; segundo fallo → la respuesta. */
  LV.cartaPregunta = (root, q, { pista = () => '' } = {}) => {
    const ctl = carta(root, 'Lumi te pide ayuda con una pregunta'), box = ctl.el;
    let ayudas = 0, fallos = 0, nivel = 0;
    const pi = el('p', '', 'pista'); pi.setAttribute('aria-live', 'polite');
    box.append(el('p', '¿Cómo se llama esto?', 'q'));
    box.querySelector('.q').append(el('b', `«${q.texto}»`));
    const ops = el('div', null, 'ops');
    q.opciones.forEach((o, i) => {
      const b = boton(`${i + 1}. ${o}`);
      b.onclick = () => {
        if (ctl.hecho || b.disabled) return;
        if (o === q.term) { b.classList.add('bien'); pi.textContent = '¡Eso es! 🎉'; return ctl.fin({ ok: true, ayudas }, 1600); }
        b.classList.add('mal'); b.disabled = true; fallos += 1; ayudas += 1;
        if (fallos >= 2) {
          [...ops.children].forEach((x) => { if (x.textContent.endsWith(q.term)) x.classList.add('bien'); x.disabled = true; });
          pi.textContent = `Era «${q.term}». ¡La próxima seguro! 💪`; return ctl.fin({ ok: false, ayudas }, 3200);
        }
        nivel = Math.max(nivel, 1); pi.textContent = '💡 ' + pista(nivel);
      };
      ops.append(b);
    });
    const bp = boton('💡 Pista'), bn = boton('Ahora no');
    bp.onclick = () => { if (ctl.hecho || nivel >= 2) return; nivel += 1; ayudas += 1; pi.textContent = '💡 ' + pista(nivel); if (nivel >= 2) bp.disabled = true; };
    bn.onclick = () => ctl.fin(null);
    box.addEventListener('keydown', (e) => { const n = +e.key; if (n >= 1 && n <= q.opciones.length) { e.preventDefault(); ops.children[n - 1].click(); } });
    box.append(ops, pi, Object.assign(el('div', null, 'pie'), {}));
    box.querySelector('.pie').append(bp, bn);
    root.append(box); ops.children[0].focus({ preventScroll: true });
    return ctl;
  };
  /** «Enséñale a Lumi»: le explicas un concepto con tus palabras. evaluar(texto) → {nivel, faltan}. */
  LV.cartaEnsenar = (root, term, { evaluar, suelto = false } = {}) => {
    const ctl = carta(root, `Lumi te pide que le expliques ${term}`), box = ctl.el;
    let intentos = 0;
    box.append(el('p', suelto ? 'Nunca has relacionado esto con nada… ¿me explicas qué es, con tus palabras?' : 'No acabo de entenderlo… ¿me lo explicas con tus palabras?', 'q'));
    box.querySelector('.q').append(el('b', `«${term}»`));
    const ta = el('textarea'); ta.rows = 3; ta.maxLength = 400; ta.setAttribute('aria-label', `Tu explicación de ${term}`);
    ta.addEventListener('input', () => { ctl.ultAct = Date.now(); });
    const pi = el('p', '', 'pista'); pi.setAttribute('aria-live', 'polite');
    const bs = boton('Explicar ✍️'), bno = boton('No lo sé'), bn = boton('Ahora no');
    bs.onclick = () => {
      if (ctl.hecho) return;
      const r = evaluar(ta.value);
      if (r.nivel === 'corto') { pi.textContent = 'Cuéntame un poco más: con una frase me vale. 🙂'; return; }
      intentos += 1;
      if (r.nivel !== 'bien' && intentos < 2) {                  // una segunda oportunidad, con una pista
        const f = r.faltan.length ? `«${r.faltan[0]}»` : '';
        pi.textContent = r.nivel === 'casi' ? (f ? `Casi… ¿y qué pasa con ${f}? ✏️` : 'Casi… ¿me das algún detalle más? ✏️')
          : (f ? `Mmm, no lo veo claro… ¿tiene algo que ver con ${f}? ✏️` : 'Mmm, no lo veo claro… ¿me lo cuentas de otra forma? ✏️');
        return;
      }
      ctl.fin({ nivel: r.nivel, intentos }, 300);
    };
    bno.onclick = () => ctl.fin({ nivel: 'nolose', intentos }, 300);
    bn.onclick = () => ctl.fin(null);
    const pie = el('div', null, 'pie'); pie.append(bs, bno, bn);
    box.append(ta, pi, pie);
    root.append(box); ta.focus({ preventScroll: true });
    return ctl;
  };
})();
