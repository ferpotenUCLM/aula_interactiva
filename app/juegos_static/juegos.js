/* Spec 036 · la sala de juegos de Lumi (cargador: lo único que se carga siempre, y es pequeño).
 * - Doble toque rápido en un objeto de la casa → su juego escondido (el toque simple sigue haciendo lo mismo que antes).
 * - «Lumi, quiero jugar», «¿a qué jugamos?», «juguemos con la radio», «tienda»… → el mostrador, un juego o la tienda.
 * - Las decoraciones compradas en la tienda se pintan en la casa (las de temporada, solo en su época).
 * - La hucha es la de Lumi (lumi.alma): lo que ganas jugando se lo das a ella.
 * El motor, la cámara (MediaPipe) y los juegos se piden solo cuando empiezas a jugar. */
(function () {
  'use strict';
  if (window.LumiJuegos) return;
  const LJ = (window.LumiJuegos = {});
  const doc = document;
  const K = 'aula.juegos';

  /* ── lo que se guarda (localStorage, solo en tu ordenador) ── */
  const hoyTxt = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  const BASE = () => ({ v: 1, desc: {}, rec: {}, est: {}, partidas: 0, dia: '', contHoy: 0, jugadoHoy: false, logros: {}, decor: {}, quitados: {}, sonido: true, musica: true, cam: true, racha: 0, ultDia: '' });
  let S = null;
  LJ.st = {
    get() {
      if (!S) { try { S = Object.assign(BASE(), JSON.parse(localStorage.getItem(K) || 'null') || {}); } catch (e) { S = BASE(); } }
      const h = hoyTxt();
      if (S.dia !== h) { S.dia = h; S.contHoy = 0; S.jugadoHoy = false; }
      return S;
    },
    save() { try { localStorage.setItem(K, JSON.stringify(S)); } catch (e) { /* lleno */ } },
  };

  /* ── la hucha de Lumi ── */
  const MAX_MONEDAS = 99999;
  const alma = () => { try { const e = window.LumiHola && window.LumiHola.estado && window.LumiHola.estado(); return e && e.alma && e.alma.E ? e.alma : null; } catch (e) { return null; } };
  const editaGuardada = (fn) => {
    let E = null; try { E = JSON.parse(localStorage.getItem('lumi.alma') || 'null'); } catch (e) { E = null; }
    if (!E || E.v !== 1) E = Object.assign({ v: 1 }, E && typeof E === 'object' ? E : {});
    const r = fn(E); try { localStorage.setItem('lumi.alma', JSON.stringify(E)); } catch (e) { /* */ } return r;
  };
  LJ.hucha = {
    ver() { const a = alma(); if (a) return a.E.monedas | 0; return editaGuardada((E) => E.monedas | 0); },
    dar(n, por) {
      n = Math.max(0, Math.round(n)); if (!n) return;
      const a = alma(); if (a && a.ganar) { a.ganar(n, por || 'juego'); return; }
      editaGuardada((E) => { E.monedas = Math.min(MAX_MONEDAS, (E.monedas | 0) + n); });
    },
    gastar(n) {
      n = Math.max(0, Math.round(n));
      const a = alma(); if (a && a.gastar) return a.gastar(n);
      return editaGuardada((E) => { if ((E.monedas | 0) < n) return false; E.monedas = (E.monedas | 0) - n; return true; });
    },
  };

  /* ── los juegos (solo los datos: el código llega al jugar) ── */
  // pista: dónde está escondido · alias: cómo se puede pedir por voz
  LJ.JUEGOS = [
    { id: 'rayos', n: 'Caza de rayos', i: '☀️', f: 'j_cielo.js', pista: 'la ventana, un día de sol', alias: ['rayos', 'sol', 'caza de rayos'] },
    { id: 'caida', n: 'Caída libre entre nubes', i: '☁️', f: 'j_cielo.js', pista: 'la ventana, un día con nubes', alias: ['caida libre', 'caida', 'nubes', 'caer'] },
    { id: 'paraguas', n: 'El paraguas de Lumi', i: '☂️', f: 'j_cielo.js', pista: 'la ventana, cuando llueve', alias: ['paraguas', 'lluvia'] },
    { id: 'constelaciones', n: 'Constelaciones', i: '✨', f: 'j_cielo.js', pista: 'la ventana de noche (o la lámpara)', alias: ['constelaciones', 'estrellas'] },
    { id: 'sueno', n: 'El sueño de Lumi', i: '💤', f: 'j_cielo.js', pista: 'Lumi, cuando ronca', alias: ['sueno', 'suenos', 'sueño', 'dormir'] },
    { id: 'colinas', n: 'Colinas de pintura', i: '🏎️', f: 'j_casa.js', pista: 'el caballete, con el cuadro terminado', alias: ['colinas', 'coche', 'carreras', 'conducir'] },
    { id: 'pinta', n: 'Pinta en el aire', i: '🖌️', f: 'j_casa.js', pista: 'el caballete, con el cuadro a medias', alias: ['pintar', 'pinta', 'dibujar'] },
    { id: 'ritmo', n: 'Ritmo de la radio', i: '📻', f: 'j_casa.js', pista: 'la radio', alias: ['ritmo', 'radio', 'bailar', 'musica', 'baile'] },
    { id: 'cocina', n: 'Cocina rápida', i: '🍲', f: 'j_casa.js', pista: 'la puerta de la cocina', alias: ['cocina', 'cocinar', 'receta'] },
    { id: 'riego', n: 'Riego', i: '🌱', f: 'j_casa.js', pista: 'una planta', alias: ['riego', 'regar', 'plantas', 'planta'] },
    { id: 'escoba', n: 'Barrido', i: '🧹', f: 'j_casa.js', pista: 'la escoba', alias: ['barrer', 'barrido', 'escoba', 'limpiar'] },
    { id: 'temporada', n: 'Juego de temporada', i: '📅', f: 'j_casa.js', pista: 'el calendario', alias: ['temporada', 'navidad', 'halloween', 'calendario'] },
    { id: 'letras', n: 'Letras que caen', i: '📖', f: 'j_estante.js', pista: 'un libro de la estantería', alias: ['letras', 'palabras', 'libro'] },
    { id: 'peluche', n: '¡Que no se escape!', i: '🧸', f: 'j_estante.js', pista: 'el peluche de la estantería', alias: ['peluche', 'peluches', 'topos'] },
    { id: 'simon', n: 'Simón de gestos', i: '🎶', f: 'j_estante.js', pista: 'la caja de música (o el ordenador)', alias: ['simon', 'gestos', 'caja de musica'] },
    { id: 'ovillo', n: 'Persigue el ovillo', i: '🧶', f: 'j_michi.js', pista: 'Michi, cuando está juguetón', alias: ['ovillo', 'laser', 'michi juega'] },
    { id: 'invasion', n: 'La invasión de Michi', i: '👾', f: 'j_michi.js', pista: 'Michi, cuando trama algo', alias: ['invasion', 'naves', 'marcianos'] },
    { id: 'mente', n: 'Dentro de la mente de Lumi', i: '🧠', f: 'j_michi.js', pista: 'Michi, cuando guarda secretos', alias: ['mente', 'mente de lumi', 'recuerdos'] },
  ];
  /* ── spec 037 · los retos 🔥: la versión difícil de cada juego. Salen 1 de cada 4 dobles toques (nunca la primera vez) ── */
  // base: el juego normal que esconde el reto · historia: lo que pasa en el mundo de Lumi
  const RT = (id, base, n, i, f, historia) => ({ id, base, n, i, f, reto: true, mult: 2, pista: `a veces, al tocar dos veces donde está «${(LJ.JUEGOS.find((j) => j.id === base) || {}).n || base}»`, alias: [], historia });
  LJ.RETOS = [
    RT('r_sol', 'rayos', 'Saludo al sol', '🌅', 'j_retos1.js', 'Cada mañana Lumi saluda al sol para llenar la casa de luz. Hoy el sol está exigente: solo brillará si copias su ritual, postura a postura.'),
    RT('r_nubes', 'caida', 'Paracaidista', '🪂', 'j_retos1.js', 'Lumi soñó que saltaba de nube en nube… y Michi le ha escondido el paracaídas. Tendrás que volar con tu propio cuerpo.'),
    RT('r_lluvia', 'paraguas', 'Dos paraguas', '🌂', 'j_retos1.js', 'Las dos plantitas favoritas de Lumi se han quedado en el balcón y llega la tormenta. Michi ha dejado la ventana abierta: ¡protégelas a la vez!'),
    RT('r_noche', 'constelaciones', 'Constelación de memoria', '🌌', 'j_retos1.js', 'Cada noche Lumi dibuja en el cielo lo que ha aprendido. Esta noche las líneas se borran solas: recuérdalas y vuelve a trazarlas.'),
    RT('r_sueno', 'sueno', 'Sueño lúcido', '🌙', 'j_retos1.js', 'En el sueño de Lumi baila una Lumi de luz. Si repites sus movimientos sin equivocarte, Lumi sabrá que está soñando y podrá volar.'),
    RT('r_volante', 'colinas', 'Volante en el aire', '🛞', 'j_retos2.js', 'El cuadro terminado de Lumi es un circuito de colinas. Michi le ha quitado el volante al coche… pero tus dos manos pueden ser el volante.'),
    RT('r_espejo', 'pinta', 'Pintura en espejo', '🦋', 'j_retos2.js', 'Lumi quiere un cuadro simétrico, como las alas de una mariposa. Pinta con las dos manos a la vez: cada una hace su mitad.'),
    RT('r_coreo', 'ritmo', 'Coreografía', '💃', 'j_retos2.js', 'La radio pone la canción favorita de Michi y una bailarina de luz baja al ritmo. Ponte en su postura justo cuando llegue.'),
    RT('r_chef', 'cocina', 'Chef ambidiestro', '👩‍🍳', 'j_retos2.js', 'Lumi ha abierto un restaurante en la cocina y Michi es el cliente más exigente. Una mano en la sartén y la otra en el cuchillo.'),
    RT('r_huerto', 'riego', 'El huerto de Lumi', '🧑‍🌾', 'j_retos2.js', 'La planta de Lumi ha dado semillas y ahora hay un huerto entero. Michi ha invitado a sus amigos los bichos: riega con las dos manos y espántalos con una palmada.'),
    RT('r_limpieza', 'escoba', 'Limpieza total', '🧽', 'j_retos2.js', 'Michi ha montado una fiesta mientras Lumi dormía. Limpia arriba, abajo y a los lados antes de que se despierte.'),
    RT('r_maraton', 'temporada', 'Maratón de estaciones', '🏃', 'j_retos2.js', 'El calendario de Lumi esconde un ejercicio para cada estación. Michi apuesta a que no aguantas las cuatro seguidas.'),
    RT('r_alfabeto', 'letras', 'Letras con el cuerpo', '🙆', 'j_retos3.js', 'Michi se ha comido las letras de un libro. Lumi las recupera con su alfabeto de brazos: cada letra es una postura.'),
    RT('r_malabares', 'peluche', 'Malabares', '🤹', 'j_retos3.js', 'Los peluches de la estantería quieren ser artistas de circo. Lumi tiene los brazos muy cortos: préstale los tuyos.'),
    RT('r_piano', 'simon', 'Piano de aire', '🎹', 'j_retos3.js', 'Michi tiró la caja de música de Lumi de la estantería y su melodía se rompió en notas sueltas. Cada dedo tuyo es una tecla: tócalas a tiempo y volverá a sonar.'),
    RT('r_acorrala', 'ovillo', 'Acorrala a Michi', '🙌', 'j_retos3.js', 'Michi se ha comido el último bombón de Lumi y huye por la casa. Perseguirlo no basta: enciérralo entre tus dos manos.'),
    RT('r_asedio', 'invasion', 'El asedio', '🛡️', 'j_retos3.js', 'Michi Supremo vuelve con su flota y esta vez te apunta a ti. Esquiva con todo el cuerpo, dispara con un pellizco y cruza los brazos para el escudo.'),
    RT('r_mentes', 'mente', 'Mentes conectadas', '🎭', 'j_retos3.js', 'Michi ha cerrado los recuerdos de Lumi con puertas que solo se abren con la cara correcta. Conduce con la cabeza y copia cada expresión.'),
  ];
  /* ── spec 037 · el reloj: tócalo 3 veces y te lleva a «la otra hora», el lado de la casa que solo existe cuando nadie mira ── */
  const RL = (id, n, i, f, historia, caps) => ({ id, n, i, f, reloj: true, mult: 3, pista: 'toca el reloj de la casa tres veces', alias: [], historia, caps });
  LJ.RELOJ = [
    RL('vigilia', 'Vigilia', '👁️', 'r_juegos1.js', 'En la otra hora, el espejo del pasillo tiene un ojo: el Ojo de Michi. Te observa, te copia con dos segundos de retraso… y luego intenta adivinar lo que vas a hacer.', ['Presencia', 'Manos', 'Rostro', 'El imitador']),
    RL('golpe', 'El golpe', '🗝️', 'r_juegos1.js', 'Michi guarda todo lo que roba en una cámara acorazada de la otra hora. Lumi te necesita para recuperarlo sin que salten las alarmas.', ['Los láseres', 'La vitrina', 'Las estatuas']),
    RL('gestalt', 'Gestalt', '🪄', 'r_juegos1.js', 'Lumi conoce un idioma antiguo que se habla con las manos. Los borrones de tinta de Michi solo se deshacen con las runas correctas.', ['Runas', 'Dos manos', 'Frases', 'El Borrón Mayor']),
    RL('eco', 'Eco', '🫧', 'r_juegos2.js', 'Del sueño de Lumi ha nacido Eco, una criatura de luz que nunca ha visto a nadie. Enséñale tus movimientos: aprenderá a verte de verdad.', ['Enséñale', 'Háblale', 'Eco sueña']),
    RL('palimpsesto', 'Palimpsesto', '🏺', 'r_juegos2.js', 'En la otra hora, la casa de Lumi está enterrada bajo capas de polvo de tiempo. Las cosas de tu cuarto son reliquias que desentierran sus recuerdos.', ['Excavación', 'Reliquias', 'El mapa']),
    RL('duelo', 'Duelo de espejos', '🪞', 'r_juegos2.js', 'Cuando Michi rompió el espejo, se escapó «el otro Lumi», un reflejo que quiere quedarse con tu sitio. Gánale el duelo y volverá al cristal.', ['Copia', 'El error', 'Improvisa']),
  ];
  LJ.porId = (id) => LJ.JUEGOS.find((j) => j.id === id) || LJ.RETOS.find((j) => j.id === id) || LJ.RELOJ.find((j) => j.id === id);
  LJ.retoDe = (base) => LJ.RETOS.find((r) => r.base === base) || null;
  LJ.defs = {};
  LJ.def = (id, spec) => { LJ.defs[id] = spec; };

  /* ── carga perezosa: motor + juegos (una sola vez) ── */
  const pide = (src) => new Promise((ok, mal) => {
    const s = doc.createElement('script'); s.src = src; s.async = false;
    s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar ' + src)); doc.head.append(s);
  });
  let cargando = null;
  LJ.cargar = () => {
    if (!cargando) {
      cargando = pide('/juegos/motor.js').then(() => pide('/juegos/retos.js'))
        .then(() => Promise.all(['j_cielo.js', 'j_casa.js', 'j_estante.js', 'j_michi.js', 'j_tienda.js', 'j_retos1.js', 'j_retos2.js', 'j_retos3.js'].map((f) => pide('/juegos/' + f))));
      cargando.catch(() => { cargando = null; });
    }
    return cargando;
  };
  const conMotor = (fn) => LJ.cargar().then(() => fn(LJ.motor)).catch((e) => { console.warn('[juegos]', e); aviso('No he podido abrir los juegos. 😕'); });
  LJ.abrir = (id, o = {}) => conMotor((m) => m.jugar(id, o));
  LJ.mostrador = (pestana, o = {}) => conMotor((m) => m.mostrador(pestana || 'juegos', o));
  // el reloj (WebGL2) se pide solo la primera vez que entras en la otra hora
  let cargandoReloj = null;
  LJ.cargarReloj = () => {
    if (!cargandoReloj) {
      cargandoReloj = LJ.cargar().then(() => pide('/juegos/reloj.js')).then(() => Promise.all(['r_juegos1.js', 'r_juegos2.js'].map((f) => pide('/juegos/' + f))));
      cargandoReloj.catch(() => { cargandoReloj = null; });
    }
    return cargandoReloj;
  };
  LJ.RELOJ_LISTO = true;       // spec 039: los 6 juegos de la otra hora ya están hechos
  LJ.abrirReloj = (id, o = {}) => (!LJ.RELOJ_LISTO ? Promise.resolve(aviso('⏰ Tic, tac… El reloj hace un ruido raro, pero todavía no deja pasar.')) : LJ.cargarReloj().then(() => {
    const st = LJ.st.get();
    if (!id) {        // al azar; los que aún no has visto salen un poco más
      const bolsa = []; LJ.RELOJ.forEach((j) => { bolsa.push(j.id); if (!st.desc[j.id]) bolsa.push(j.id, j.id); });
      id = bolsa[Math.floor(Math.random() * bolsa.length)];
    }
    LJ.motor.jugar(id, Object.assign({ origen: 'reloj', descubre: true }, o));
  }).catch((e) => { console.warn('[juegos]', e); aviso('No he podido abrir el reloj. 😕'); }));
  LJ.activo = () => !!doc.getElementById('lumi-juegos');

  const aviso = (t) => {
    let a = doc.getElementById('lumi-juegos-aviso');
    if (!a) { a = doc.createElement('div'); a.id = 'lumi-juegos-aviso'; a.setAttribute('role', 'status'); doc.documentElement.append(a); }
    a.textContent = t; a.hidden = !t; clearTimeout(aviso.t); aviso.t = setTimeout(() => { a.hidden = true; }, 3500);
  };

  /* ── qué juego hay detrás de cada cosa ── */
  const estado = () => { try { return (window.LumiHola && window.LumiHola.estado && window.LumiHola.estado()) || {}; } catch (e) { return {}; } };
  const michiGuardado = () => { try { const E = JSON.parse(localStorage.getItem('lumi.michi') || 'null'); return E ? { etapa: E.etapa | 0, robados: (E.robados || []).length, escondite: !!E.escondite } : null; } catch (e) { return null; } };
  LJ.juegoDeMichi = (est) => {
    est = est || estado();
    const m = est.michi || michiGuardado() || { etapa: 0, robados: 0 };
    if (m.etapa >= 3 || /control|domin|poder|liber|reino|trono/i.test(est.planMichi || '')) return 'invasion';
    if (m.etapa >= 1 || m.robados > 0) return 'mente';             // guarda secretos (el escondite ya encontrado no cuenta)
    return 'ovillo';
  };
  const noche = (h) => h != null && (h < 7 || h >= 20);
  LJ.juegoPara = (k, est) => {
    est = est || estado();
    if (k.startsWith('j:')) return k.slice(2);
    if (k === 'lumi') return est.durmiendo ? 'sueno' : '*';
    if (k === 'michi') return LJ.juegoDeMichi(est);
    if (k === 'calendario') return 'temporada';
    const o = k.slice(2);
    if (o === 'ventana') return noche(est.hora) ? 'constelaciones' : /lluvia|tormenta/.test(est.clima || '') ? 'paraguas' : est.clima === 'nubes' ? 'caida' : 'rayos';
    if (o === 'pintar') return (est.cuadro >= 70 || (!est.cuadro && est.cuadros > 0)) ? 'colinas' : 'pinta';
    if (o === 'cama' || o === 'pijama') return est.durmiendo ? 'sueno' : '*';
    return ({ radio: 'ritmo', libros: 'letras', periodico: 'letras', cocina: 'cocina', planta: 'riego', escoba: 'escoba', caca: 'escoba', gato: 'ovillo',
      escritorio: 'simon', luz: 'constelaciones', sillon: '*' })[o] || null;
  };

  /* ── doble toque en la casa (no toca el toque simple: es otro oyente que solo mira) ── */
  const claveDe = (t) => {
    if (!t || !t.closest) return null;
    const j = t.closest('[data-juego]'); if (j) return 'j:' + j.dataset.juego;
    if (t.closest('.lh-lumi')) return 'lumi';
    if (t.closest('.michi')) return 'michi';
    if (t.closest('.calendario')) return 'calendario';
    const o = t.closest('[data-obj]'); return o ? 'o:' + o.dataset.obj : null;
  };
  let ult = null;
  doc.addEventListener('pointerdown', (ev) => {
    const t = ev.target;
    if (!t || !t.closest || !t.closest('#lumi-hola .lh-room') || LJ.activo()) { ult = null; return; }
    const est = estado(); if (est.fase === 'oscuro' || est.fase === 'intro' || est.fase === 'chat') { ult = null; return; }
    const k = claveDe(t); if (!k) { ult = null; return; }
    const ahora = performance.now();
    if (ult && ult.k === k && ahora - ult.t < 420 && Math.hypot(ev.clientX - ult.x, ev.clientY - ult.y) < 44) {
      ult = null;
      const id = LJ.juegoPara(k, est); if (!id) return;
      if (id === '*') { LJ.mostrador('juegos', { origen: 'toque' }); return; }
      // 1 de cada 4 veces sale su reto 🔥 (solo si ya conocías el juego: nunca la primera vez)
      const reto = LJ.retoDe(id), st = LJ.st.get();
      if (reto && st.desc[id] && Math.random() < LJ.PROB_RETO) { LJ.abrir(reto.id, { origen: 'toque', descubre: true }); return; }
      LJ.abrir(id, { origen: 'toque', descubre: true });
      return;
    }
    ult = { k, t: ahora, x: ev.clientX, y: ev.clientY };
  }, true);
  LJ.PROB_RETO = 0.25;

  /* ── spec 038: el reloj de la casa ya no abre nada desde aquí. Es de Michi (lumi_misterio.js): un toque, dos o tres tienen
   *    su propia escena, y los juegos de «la otra hora» se descargan en el ordenador de Lumi (LJ.abrirReloj, bloqueado
   *    con LJ.RELOJ_LISTO hasta que estén hechos). ── */

  /* ── voz y texto ── */
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[¿?¡!.,;:«»"']/g, ' ').replace(/\s+/g, ' ').trim();
  const JUGAR = /\b(quiero|queremos|vamos a|podemos|puedo|me apetece|te apetece|quieres|hora de|a) jugar\b|\bjuguemos\b|\bjugamos\b|\bsala de juegos\b|\bmostrador de juegos\b|\b(abre|ensename|muestrame|pon) (los )?juegos\b|\bque juegos hay\b/;
  const TIENDA = /\b(abre|abrir|ver|ir a|vamos a|llevame a|ensename|muestrame) la tienda\b|\btienda de (lumi|la casa|juegos)\b|\bque (puedo|podemos) comprar\b|\bcomprar (cosas|decoracion|decoraciones|adornos)\b|\bdecorar la casa\b/;
  const LOGROS = /\b(mis )?logros\b|\bmis trofeos\b/;
  // «jugar al fútbol», «ayer jugamos a las cartas»: hablas de otra cosa, no pides un juego de Lumi
  const OTRO = /\bjuga(r|mos|ba|bamos)? (al|a la|a los|a las|a|con el|con la|con los|con mis|con mi) (?!(un|una|algo|algun|alguno|alguna|juego|juegos|tus|tu|los juegos|lo que|que|ti|contigo|lumi|michi)\b)[a-z]+/;
  LJ.entender = (raw) => {
    const t = norm(raw); if (!t) return null;
    const conLumi = /\blumi\b/.test(t);
    if (LOGROS.test(t)) return { acc: 'logros', conLumi };
    if (TIENDA.test(t) && !/\bjug/.test(t)) return { acc: 'tienda', conLumi };
    if (!JUGAR.test(t) && !/\bjuga(r|mos) (a|al|con)\b/.test(t)) return null;
    let id = null, mejor = 0;
    LJ.JUEGOS.forEach((j) => j.alias.forEach((a) => { if (new RegExp('\\b' + a + '\\b').test(t) && a.length > mejor) { mejor = a.length; id = j.id; } }));
    if (!id && /\bmichi\b/.test(t)) id = LJ.juegoDeMichi();
    if (!id && !conLumi && OTRO.test(t)) return null;
    return { acc: 'jugar', id, conLumi };
  };
  /** Devuelve {estado:'hecho', msg} si era cosa de juegos; null si no. */
  LJ.oir = (raw, ctx = {}) => {
    if (LJ.activo() && LJ.motor) { const r = LJ.motor.oir(raw); if (r) return r; }
    const q = LJ.entender(raw); if (!q) return null;
    if (ctx.sesionActiva && ctx.origen !== 'texto' && ctx.origen !== 'lumi' && !q.conLumi) return null;   // en clase, por voz solo «Lumi, quiero jugar»
    if (q.acc === 'tienda') { LJ.mostrador('tienda', { origen: 'voz' }); return { estado: 'hecho', msg: '🛍️ Abro la tienda de la casa.' }; }
    if (q.acc === 'logros') { LJ.mostrador('logros', { origen: 'voz' }); return { estado: 'hecho', msg: '🏅 Estos son tus logros.' }; }
    if (q.id) {
      const st = LJ.st.get(), j = LJ.porId(q.id);
      if (!st.desc[q.id]) { LJ.mostrador('juegos', { origen: 'voz', foco: q.id }); return { estado: 'hecho', msg: `🤫 «${j.n}» sigue escondido. Pista: ${j.pista}.` }; }
      LJ.abrir(q.id, { origen: 'voz' }); return { estado: 'hecho', msg: `${j.i} ¡Vamos a jugar a «${j.n}»!` };
    }
    LJ.mostrador('juegos', { origen: 'voz' }); return { estado: 'hecho', msg: '🎮 ¡Vamos a jugar! Elige un juego.' };
  };

  /* ── decoraciones de la casa (coordenadas de la habitación: 3400×900) ── */
  // t: [desde 'MM-DD', hasta 'MM-DD'] → solo se ven (y se compran) en su temporada
  LJ.DECOR = [
    { id: 'banderines', n: 'Banderines de colores', i: '🎏', p: 20, svg: 'banderines' },
    { id: 'estrellas', n: 'Estrellas que brillan en el techo', i: '⭐', p: 25, svg: 'estrellas' },
    { id: 'cuadro_luna', n: 'Un cuadro de la luna', i: '🖼️', p: 30, x: 265, y: 250, s: 74 },
    { id: 'reloj_cuco', n: 'Reloj de cuco', i: '🕰️', p: 35, x: 1250, y: 215, s: 62 },
    { id: 'arcoiris', n: 'Arcoíris en la pared', i: '🌈', p: 40, x: 2700, y: 260, s: 120 },
    { id: 'planta_grande', n: 'Una planta enorme', i: '🪴', p: 45, x: 885, y: 840, s: 82 },
    { id: 'consola', n: 'Consola de juegos', i: '🎮', p: 50, x: 2470, y: 850, s: 46 },
    { id: 'cohete', n: 'Cohete de juguete', i: '🚀', p: 55, x: 150, y: 150, s: 52 },
    { id: 'bola_disco', n: 'Bola de discoteca', i: '🪩', p: 60, svg: 'disco' },
    { id: 'guitarra', n: 'Guitarra', i: '🎸', p: 65, x: 2395, y: 830, s: 74 },
    { id: 'trofeos', n: 'Vitrina de trofeos', i: '🏆', p: 70, x: 1430, y: 255, s: 52 },
    { id: 'telescopio', n: 'Telescopio', i: '🔭', p: 80, x: 1870, y: 840, s: 70 },
    { id: 'arbol_navidad', n: 'Árbol de Navidad', i: '🎄', p: 40, svg: 'arbol', t: ['12-01', '01-06'] },
    { id: 'muneco_nieve', n: 'Muñeco de nieve en la ventana', i: '⛄', p: 30, x: 2160, y: 400, s: 46, t: ['12-01', '02-28'] },
    { id: 'corazones', n: 'Corazones de San Valentín', i: '💝', p: 30, svg: 'corazones', t: ['02-01', '02-14'] },
    { id: 'flores', n: 'Guirnalda de flores', i: '🌸', p: 35, svg: 'flores', t: ['03-20', '06-20'] },
    { id: 'verano', n: 'Rincón de verano', i: '🏖️', p: 35, svg: 'verano', t: ['06-21', '09-22'] },
    { id: 'otono', n: 'Hojas de otoño', i: '🍂', p: 30, svg: 'otono', t: ['09-23', '11-30'] },
    { id: 'calabazas', n: 'Calabazas y murciélagos', i: '🎃', p: 35, svg: 'halloween', t: ['10-01', '11-02'] },
  ];
  const mmdd = (d) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  LJ.enTemporada = (it, d = new Date()) => {
    if (!it.t) return true;
    const x = mmdd(d), [a, b] = it.t;
    return a <= b ? (x >= a && x <= b) : (x >= a || x <= b);       // cruza el año (diciembre → enero)
  };
  const tx = (x, y, s, ch, extra = '') => `<text x="${x}" y="${y}" font-size="${s}" text-anchor="middle" ${extra}>${ch}</text>`;
  const DIBUJA = {
    banderines() { let h = '<path d="M40 52 Q470 110 900 52" stroke="#868e96" stroke-width="2" fill="none"/>'; const c = ['#ff6b6b', '#ffd43b', '#69db7c', '#4dabf7', '#b197fc'];
      for (let i = 0; i < 14; i++) { const x = 70 + i * 60, y = 52 + Math.sin((i / 13) * Math.PI) * 26; h += `<path d="M${x - 16} ${y} L${x + 16} ${y} L${x} ${y + 34}z" fill="${c[i % 5]}"/>`; } return h; },
    estrellas() { let h = ''; for (let i = 0; i < 16; i++) { const x = 980 + i * 62 + (i % 3) * 9, y = 36 + (i % 4) * 14; h += tx(x, y, 22 + (i % 3) * 6, '⭐', `class="lj-brilla" style="animation-delay:-${(i * 0.37).toFixed(2)}s"`); } return h; },
    disco() { return '<line x1="2750" y1="0" x2="2750" y2="40" stroke="#868e96" stroke-width="3"/>' + tx(2750, 96, 62, '🪩', 'class="lj-gira"'); },
    arbol() { return tx(2480, 840, 150, '🎄') + tx(2430, 860, 40, '🎁') + tx(2530, 862, 36, '🎁') + tx(2480, 700, 34, '⭐', 'class="lj-brilla"'); },
    corazones() { let h = ''; for (let i = 0; i < 7; i++) h += tx(1260 + i * 52, 150 + (i % 2) * 26, 34, i % 3 ? '❤️' : '💝'); return h; },
    flores() { let h = '<path d="M1925 125 Q2060 165 2195 125" stroke="#8ce99a" stroke-width="5" fill="none"/>'; for (let i = 0; i < 8; i++) h += tx(1935 + i * 36, 140 + Math.sin(i / 7 * Math.PI) * 18, 28, i % 2 ? '🌸' : '🌼'); return h; },
    verano() { return tx(2300, 858, 54, '🏖️') + tx(2250, 862, 34, '🍉') + tx(2350, 820, 30, '🕶️'); },
    otono() { let h = ''; for (let i = 0; i < 9; i++) h += tx(1940 + i * 30 + (i % 2) * 8, 420 + (i % 3) * 8, 26, i % 2 ? '🍂' : '🍁'); return h; },
    halloween() { let h = tx(2200, 858, 52, '🎃') + tx(2265, 862, 38, '🎃'); for (let i = 0; i < 4; i++) h += tx(2500 + i * 130, 70 + (i % 2) * 30, 34, '🦇', 'class="lj-vuela"'); return h; },
  };
  const NS = 'http://www.w3.org/2000/svg';
  LJ.pintarCasa = () => {
    const svg = doc.querySelector('#lumi-hola svg.lh-room'); if (!svg) return false;
    svg.querySelector('.lj-decor')?.remove();
    const st = LJ.st.get(), g = doc.createElementNS(NS, 'g'); g.setAttribute('class', 'lj-decor');
    let h = '';
    LJ.DECOR.forEach((it) => {
      if (!st.decor[it.id] || st.quitados[it.id] || !LJ.enTemporada(it)) return;
      h += it.svg ? DIBUJA[it.svg]() : tx(it.x, it.y, it.s, it.i);
    });
    // escondidos en la estantería (siempre): el peluche y la caja de música. Un toque no hace nada; dos, su juego.
    h += `<g class="lj-secreto" data-juego="peluche">${tx(1012, 328, 34, '🧸')}<rect x="990" y="292" width="44" height="40" fill="transparent"/></g>`;
    h += `<g class="lj-secreto" data-juego="simon">${tx(1098, 326, 28, '🎶')}<rect x="1078" y="294" width="42" height="38" fill="transparent"/></g>`;
    g.innerHTML = h;
    const lumi = svg.querySelector('.lh-lumi');
    if (lumi && lumi.parentNode) lumi.parentNode.insertBefore(g, lumi); else svg.append(g);
    return true;
  };
  const CSS = `
#lumi-hola .lj-decor{pointer-events:none}#lumi-hola .lj-decor .lj-secreto{pointer-events:auto;cursor:pointer}
#lumi-hola .lj-brilla{animation:lj-brilla 2.6s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
#lumi-hola .lj-gira{animation:lj-gira 6s linear infinite;transform-box:fill-box;transform-origin:center}
#lumi-hola .lj-vuela{animation:lj-vuela 5s ease-in-out infinite;transform-box:fill-box}
@keyframes lj-brilla{0%,100%{opacity:.55;transform:scale(.9)}50%{opacity:1;transform:scale(1.1)}}
@keyframes lj-gira{to{transform:rotate(360deg)}}
@keyframes lj-vuela{0%,100%{transform:translate(0,0)}50%{transform:translate(40px,18px)}}
@media (prefers-reduced-motion:reduce){#lumi-hola .lj-brilla,#lumi-hola .lj-gira,#lumi-hola .lj-vuela{animation:none}}
#lumi-juegos-aviso{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483300;background:#111;color:#fff;border:2px solid #ffd43b;border-radius:14px;padding:10px 18px;font:600 18px/1.3 system-ui,sans-serif;max-width:90vw}`;
  const st = doc.createElement('style'); st.id = 'lumi-juegos-css'; st.textContent = CSS; doc.head.append(st);

  // la casa se crea al abrir la bienvenida: se pinta lo comprado en cuanto aparece (y si se vuelve a abrir)
  const intenta = (n = 0) => { if (!LJ.pintarCasa() && n < 20) setTimeout(() => intenta(n + 1), 250); };
  new MutationObserver((ms) => { if (ms.some((m) => [...m.addedNodes].some((x) => x.id === 'lumi-hola'))) intenta(); })
    .observe(doc.body || doc.documentElement, { childList: true });
  if (doc.getElementById('lumi-hola')) intenta();

  /** Pruebas rápidas de la consola: LumiJuegos.pruebas() */
  LJ.pruebas = () => {
    const casos = [['quiero jugar', 'jugar', null], ['Lumi, ¿a qué jugamos?', 'jugar', null], ['juguemos con la radio', 'jugar', 'ritmo'],
      ['vamos a jugar a la caída libre', 'jugar', 'caida'], ['quiero jugar a las constelaciones', 'jugar', 'constelaciones'], ['abre la tienda', 'tienda', null],
      ['¿qué puedo comprar?', 'tienda', null], ['mis logros', 'logros', null], ['quiero jugar con el peluche', 'jugar', 'peluche'], ['vamos a jugar a cocinar', 'jugar', 'cocina'],
      ['quiero jugar contigo', 'jugar', null], ['quiero jugar a un juego', 'jugar', null], ['Lumi, quiero jugar al fútbol', 'jugar', null]];
    const no = ['el jugador lanzó la pelota', 'me gusta jugar al fútbol', 'ayer jugamos a las cartas con mis primos', 'la clase de hoy trata de la tienda online de la empresa', 'hola lumi', 'soy Ana'];
    const mal = casos.filter(([t, a, id]) => { const q = LJ.entender(t); return !q || q.acc !== a || (id && q.id !== id); }).map((c) => c[0]);
    const falsos = no.filter((t) => LJ.entender(t)).length;
    const est = { clima: 'nubes', hora: 12, cuadro: 80, durmiendo: true };
    const mapa = [['o:ventana', 'caida'], ['o:pintar', 'colinas'], ['lumi', 'sueno'], ['o:radio', 'ritmo'], ['calendario', 'temporada'], ['j:peluche', 'peluche']]
      .filter(([k, id]) => LJ.juegoPara(k, est) !== id).map((x) => x[0]);
    return { entiende: `${casos.length - mal.length}/${casos.length}`, mal, falsos, mapa: mapa.length ? mapa : 'ok', temporada: LJ.enTemporada({ t: ['12-01', '01-06'] }, new Date(2026, 0, 3)) && !LJ.enTemporada({ t: ['12-01', '01-06'] }, new Date(2026, 5, 3)) };
  };
})();
