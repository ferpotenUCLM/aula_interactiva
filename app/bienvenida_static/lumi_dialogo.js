/* Hablar con Lumi en local (spec 028 · parte A).
 *   entender → decidir → buscar → componer → (solo si hace falta) Groq.
 *   - La intención la saca el servidor en la CPU (/assistant/lumi/entender: e5 + palabras) junto con lo de clase
 *     (concepto, la frase de clase que mejor responde, el resumen). Si el servidor no contesta, reglas y ejemplos guardados.
 *   - Lumi compone con piezas de fuentes distintas: el dato, algo vivido (recuerdos, lo que leyó en su casita, sueños,
 *     creencias) y lo que siente según su personalidad y su emoción. No inventa datos de clase.
 *   - Groq solo para preguntas generales y con presupuesto (/assistant/lumi/general: caché y tope diario). Nunca recibe
 *     datos de clase ni recuerdos.
 *   - «michi …» o un hilo abierto con Michi: lo contesta Michi (lumi_michi_voz.js). «michi, debuggea / simulemos»: consola.
 *   Guarda en 'lumi.dialogo' solo el hilo, el tema y contadores (nunca lo que escribes). */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.crearDialogo) return;

  const norm0 = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ]+/g, ' ').trim();
  /** Lo que el reconocimiento de voz (o el teclado) suele escribir mal: «muchi», «lumy»… */
  const arregla = (t) => String(t || '').replace(/\b(muchi|mishi|michy|mitchi|michii+|michu|misi)\b/gi, 'michi').replace(/\b(lumy|lumii+|loomy)\b/gi, 'lumi');
  const norm = (t) => norm0(arregla(t));
  LV.normDialogo = norm; LV.arreglaDialogo = arregla;

  /* Órdenes: «cierra las cortinas», «¿puedes regar?», «vete a dormir»… → la acción de su rutina (o un gesto). */
  const PREFIJO = /^((lumi|oye|eh|venga|anda|ahora|por favor|porfa|porfi|vale|y|bueno)\s+)*((puedes|podrias|quieres|me haces el favor de|tienes que|deberias|vete a|ve a|ponte a|anda y|a ver si|haz el favor de)\s+)?/;
  const ORDENES = [
    ['parar', /^(para|parate|detente|quiet[oa]|estate quiet[oa]|stop|deja (eso|lo que estas haciendo|de hacer eso)|para (lo que estes haciendo|un momento|ya))\b/],
    ['ven', /^(ven|ven aqui|acercate|mirame|escuchame|atiendeme|ponte delante)\b/],
    ['despierta', /^(despierta|despiertate|levantate|arriba)\b/],
    ['saltar', /^(salta|saltar|da un salto|dar un salto|haz una voltereta)\b/],
    ['saludar', /^(saluda|saludar|di hola)\b/],
    ['recoger_caca', /^(recoge|recoger|limpia|limpiar) (la )?caca\b/],
    ['dar_comer_gato', /^((da|dale|dar|darle|pon|ponle|ponerle)( de)? comer (a )?(michi|al gato)|(alimenta|alimentar) (a )?(michi|al gato)|llena(r)? (el|su) cuenco)\b/],
    ['agua_gato', /^(da|dale|dar|darle|pon|ponle|ponerle) agua (a )?(michi|al gato)\b/],
    ['mimar_gato', /^(mima|mimar|acaricia|acariciar) (a )?(michi|al gato)\b/],
    ['jugar_gato', /^(juega|jugar) con (michi|el gato)\b/],
    ['cerrar_cortinas', /^(cierra|cerrar|corre|correr|echa|echar)( (tu|las|la))? cortinas?\b/],
    ['abrir_cortinas', /^(abre|abrir|descorre|descorrer)( (tu|las|la))? cortinas?\b/],
    ['luz', /^(enciende|encender|apaga|apagar|da|dar|pon|poner) (la )?luz\b/],
    ['siesta', /^((echate|echarte|haz|hacer|duerme|dormir|echa|echar) (una |la )?siest)/],
    ['dormir', /^((a )?dormir|(a la|vete a la|ve a la|irte a la) cama|duermete|dormirte|acuestate|acostarte|a acostarse)\b/],
    ['ponerse_pijama', /^(ponte|ponerte) (el )?pijama\b/],
    ['vestirse', /^(vistete|vestirte|quitate el pijama|ponte la ropa)\b/],
    ['hacer_cama', /^(haz|hacer) (la|tu) cama\b/],
    ['dientes', /^(lavate|lavarte|cepillate|cepillarte) (los )?dientes\b/],
    ['desayunar', /^(desayuna|desayunar)\b/],
    ['cenar', /^(cena|cenar)\b/],
    ['chocolate', /^(toma|tomate|tomar|prepara|preparate|hazte) (un )?(chocolate|cacao)\b/],
    ['picar', /^(pica|picar|merienda|merendar|come algo|comer algo)\b/],
    ['comer', /^(come|comer|cocina|cocinar)\b/],
    ['leer_periodico', /^(lee|leer|leete) (el )?periodico\b/],
    ['leer_libro', /^((lee|leer|leete)( un| algun| tu)? (libro|cuento|algo)|lee)\b/],
    ['videojuego', /^(juega|jugar) (a|al) (un )?(videojuego|la consola|la play|videojuegos)\b/],
    ['estudiar', /^(estudia|estudiar|repasa tus apuntes)\b/],
    ['regar', /^(riega|regar)\b/],
    ['pintar', /^(pinta|pintar|dibuja|dibujar)\b/],
    ['musica', /^(baila|bailar|bailate algo|pon musica|poner musica|pon una cancion|canta|cantar)\b/],
    ['mirar_ventana', /^(mira|mirar) por la ventana\b/],
    ['barrer', /^(barre|barrer)\b/],
    ['recoger', /^(recoge|recoger|ordena|ordenar)( la casa| tu casa| todo| un poco| tus cosas)?$/],
  ];
  /** ¿Es una orden? → { id, texto } o null. */
  LV.ordenDe = (texto) => {
    const n = norm(texto).replace(PREFIJO, '').replace(/\s+(por favor|porfa|porfi|ya|ahora|anda|venga)$/, '').trim();
    if (!n) return null;
    for (const [id, re] of ORDENES) if (re.test(n)) return { id, texto: n };
    return null;
  };
  const CONSOLA = /\b(debug+e?a(r|s|mos)?|debuguea|depura(r|mos)?|simulemos|simula(r)?|consola)\b/;
  LV.esConsolaMichi = (t) => /\bmichi\b/.test(norm(t)) && CONSOLA.test(norm(t));
  const A_MICHI = /^(oye |eh |hola |escucha |mira |adios |hasta luego )?(michi|gato|gatito)\b/;
  const VOCATIVO = /[,;]\s*(michi|gatito)\s*[.!?…]*\s*$/i;            // «…, Michi»: se lo dices a él; «¿qué piensas de Michi?», no
  const STOPW = new Set('a al algo como con de del el ella en es esa ese eso esta este esto ha hay la las le les lo los me mi mis muy no nos o para pero por que se si sin sobre su sus te ti tu tus un una uno y ya yo oye lumi michi'.split(' '));
  const stem = (w) => { for (const s of ['aciones', 'acion', 'mente', 'es', 's']) if (w.length > s.length + 3 && w.endsWith(s)) return w.slice(0, -s.length); return w; };
  const bolsa = (t) => new Set(norm(t).split(' ').filter((w) => w.length > 1 && !STOPW.has(w)).map(stem));
  const lc = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
  const fin = (s) => (/[.!?…»)]$/.test(s.trim()) ? s.trim() : s.trim() + '.');

  /* Reglas rápidas (sin servidor) para lo inequívoco. */
  const REGLAS = [
    ['chiste', /\b(chiste|hazme reir|algo gracioso)\b/], ['despedida', /^(adios|hasta (luego|manana|pronto)|chao|nos vemos|me voy)\b/],
    ['gracias', /^(muchas )?gracias\b/], ['saludo', /^(hola|buenas|buenos dias|hey|holi)( lumi)?$/],
    ['como_estas', /\b(que tal|como estas|como te (encuentras|sientes))\b/], ['que_haces', /\bque (haces|estas haciendo)\b/],
    ['suenos', /\b(has sonado|tus suenos|un sueno)\b/], ['meta', /\b(tu meta|monedas|ahorr)/], ['recuerdos', /\b(te acuerdas|recuerdas)\b/],
    ['clase_resumen', /\b(resumen|de que (fue|trato)|que vimos)\b.*\bclase\b/], ['clase_repaso', /\b(preguntame|repasa(r|mos)|me toca repasar)\b/],
    ['clase_que_es', /^(que es|que son|que significa|explicame|define)\b/], ['animo', /\b(estoy|me siento) (triste|cansad|mal|agobiad)|tengo miedo\b/],
    ['quien_eres', /\b(quien eres|que eres|presentate)\b/], ['tiempo', /\b(que tiempo|llueve|lloviendo|hace (sol|frio|calor))\b/],
    ['llamada', /^(oye|eh|lumi|escucha|una cosa|tengo una (pregunta|duda)|puedo preguntarte( algo)?|estas ahi)( lumi)?$/],
    ['seguir', /^(sigue( con lo tuyo| a lo tuyo)?|ya esta|nada|olvidalo|no era nada|puedes seguir)$/],
    ['edad', /\b(cuantos anos|que edad|cuando naciste|tu cumpleanos)\b/], ['donde_vives', /\bdonde vives\b|\btu casa\b/],
    ['favoritos', /\bfavorit[oa]\b/], ['hora', /\bque hora\b/], ['necesidades', /\b(tienes (hambre|sueno|frio)|estas cansad)/],
    ['carino', /\b(te quiero|eres mi amig|me caes bien)\b/], ['aburrido', /\b(me aburro|aburrid|que hacemos|a que jugamos)\b/],
    ['cuentame', /\bcuentame algo\b|\bdime algo\b/], ['ayer', /\b(ayer|tu diario)\b/],
    ['sobre_michi', /\bmichi\b/], ['robos', /\b(robado|roba|desaparec|se lleva)\b/],
  ];
  const REGLAS_M = [
    ['m_controlas', /\b(controlas|mandas)\b/], ['m_descubierto', /\b(lo se|descubierto|pillado|tu secreto)\b/], ['m_robas', /\b(robas|ladron|te llevas)\b/],
    ['m_escondite', /\bescondite\b/], ['m_devuelve', /\bdevuel/], ['m_deja', /\b(deja (en paz|tranquil)|no le hagas|protege|cuida)\b/],
    ['m_para', /^(para|basta|detente)\b|\bdeja de\b|\bcancela/], ['m_que_haces', /\bque (haces|estas haciendo)\b/], ['m_plan', /\b(planeas|tu plan|tramas)\b/],
    ['m_quien', /\b(quien|que) eres\b/], ['m_solo_gato', /\b(solo|simple) (un )?gato\b/], ['m_halago', /\b(te quiero|buen gato|precioso|listo)\b/],
    ['m_amenaza', /\b(castigar|borrar|echo de casa|te vas a enterar)\b/], ['m_foto', /\bfoto|habitacion azul\b/], ['m_profecias', /\bprofec|predic/],
    ['m_sabes_de_mi', /\b(de mi|me vigilas|me observas)\b/], ['m_cuantas', /\bcuant(as|os)\b/], ['m_por_que', /\bpor que\b/], ['m_despedida', /^(adios|hasta luego|chao)\b/],
    ['m_donde', /\bdonde\b/], ['m_lumi', /\blumi\b/], ['m_futuro', /\b(futuro|que va a pasar|manana)\b/], ['m_negocia', /\btrato|a cambio\b/],
  ];
  const clasificaLocal = (texto, a, ejemplos) => {
    const n = norm(texto);
    for (const [it, re] of (a === 'michi' ? REGLAS_M : REGLAS)) if (re.test(n)) return { intent: it, conf: 0.6, local: true };
    const ex = ejemplos && ejemplos[a];
    if (ex && LV.crearNB) {                                         // spec 030: Naive Bayes (solo si está seguro; si no, lo de siempre)
      try {
        const c = (clasificaLocal.nb = clasificaLocal.nb || {});
        if (!c[a] || c[a].ex !== ex) c[a] = { ex, m: LV.crearNB(Object.entries(ex).flatMap(([it, arr]) => (arr || []).map((e) => [e, it]))) };
        const r = c[a].m.clasificar(texto);
        if (r.k && r.p >= 0.5 && r.margen >= 0.2 && r.apoyo) return { intent: r.k, conf: r.p, local: true, nb: true };
      } catch (e) { /* sigue con la bolsa de palabras */ }
    }
    if (ex) {
      const q = bolsa(texto); let best = [a === 'michi' ? 'm_saludo' : 'general', 0];
      Object.entries(ex).forEach(([it, arr]) => arr.forEach((e) => { const b = bolsa(e); if (q.size && b.size) { const s = [...q].filter((w) => b.has(w)).length / Math.sqrt(q.size * b.size); if (s > best[1]) best = [it, s]; } }));
      return { intent: best[0], conf: +best[1].toFixed(2), local: true };
    }
    return { intent: a === 'michi' ? 'm_saludo' : (/\?|^(por que|como|cuando|donde|quien|cual|cuanto)/.test(String(texto).trim().toLowerCase()) ? 'general' : 'charla'), conf: 0.2, local: true };
  };

  const CHISTES = [
    '¿Qué le dice una iguana a su hermana gemela? ¡Somos iguanitas! 🦎', '¿Por qué el libro de mates está triste? Porque tiene muchos problemas. 📘',
    '¿Qué hace una abeja en el gimnasio? ¡Zum-ba! 🐝', '¿Cuál es el colmo de un jardinero? Que su novia se llame Rosa y lo deje plantado. 🌹',
    '¿Qué le dijo el 0 al 8? ¡Bonito cinturón! 0️⃣', '¿Por qué los pájaros no usan Facebook? Porque ya tienen Twitter. 🐦',
  ];

  LV.crearDialogo = ({ alma = null, saber = null, huellas = null, suenos = null, idioma = null, MM = null, personas = null, W = null,
    explicar = () => '', emocion = () => ({ nombre: 'calma', i: 0.5 }), pers = () => ({}), tiempo = () => '', voz = null,
    cargar = null, guardar = null, rng = Math.random, pedir = null, chistes = CHISTES,
    nec = () => null, hora = () => null, orden = null, actividad = () => null } = {}) => {
    let E = null; try { E = JSON.parse(cargar || 'null'); } catch (e) { E = null; }
    E = Object.assign({ v: 1, hilo: null, tema: null, ultimas: [], groq: 'auto', motor: 'groq', n: { local: 0, groq: 0, cache: 0, michi: 0 }, quiz: null, fav: null }, E || {});
    if (!E.fav) {                                               // sus favoritos: los elige una vez y los mantiene
      const p = (a) => a[Math.floor(rng() * a.length)];
      E.fav = { color: p(['el amarillo', 'el azul cielo', 'el verde menta', 'el naranja', 'el morado']), comida: p(['las tortitas', 'la sopa de letras', 'las galletas de chocolate', 'los macarrones', 'la fruta']),
        animal: p(['los pulpos', 'los búhos', 'las ardillas', 'los pingüinos']), cancion: p(['una que tarareo mientras riego', 'cualquiera que se pueda bailar', 'la del despertador (no, es broma)']),
        libro: p(['uno de dinosaurios que me sé de memoria', 'los cuentos de miedo… aunque luego no duermo', 'un atlas enorme lleno de mapas']), estacion: p(['la primavera', 'el otoño', 'el invierno, con mantita']) };
    }
    E.hilo = null;                                              // el hilo con Michi no sobrevive a una recarga
    const D = { E, voz };
    const salvar = () => { if (guardar) { try { guardar(JSON.stringify(E)); } catch (e) { /* */ } } };
    pedir = pedir || (async (url, body, ms = 3500) => {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), ms);
      try {
        const r = await fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal } : { signal: ctl.signal });
        return r.ok ? await r.json() : null;
      } catch (e) { return null; } finally { clearTimeout(to); }
    });
    let ejemplos = null; try { ejemplos = JSON.parse(localStorage.getItem('lumi.dialogo.ej') || 'null'); } catch (e) { ejemplos = null; }
    if (!ejemplos) pedir('/assistant/lumi/intenciones', null, 5000).then((d) => { if (d && d.lumi) { ejemplos = d; try { localStorage.setItem('lumi.dialogo.ej', JSON.stringify(d)); } catch (e) { /* */ } } });

    const h = (s) => { let x = 0; for (let i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) | 0; return x; };
    /** Elige una variante que no haya dicho hace poco. */
    const elige = (arr) => {
      const c = arr.filter(Boolean); if (!c.length) return '';
      const nuevas = c.filter((x) => !E.ultimas.includes(h(x)));
      const x = (nuevas.length ? nuevas : c)[Math.floor(rng() * (nuevas.length || c.length))];
      E.ultimas.push(h(x)); if (E.ultimas.length > 20) E.ultimas.shift();
      return x;
    };
    const nombre = () => { const p = personas && personas.on ? personas.actualReciente() : null; return p && p.nombre && !p.anonimo ? p.nombre : ''; };
    const emo = () => (emocion() || { nombre: 'calma' }).nombre;
    const TONO = {
      alegria: ['😊', '¡Hoy estoy de buen humor! 😄', '✨'], triste: ['…aunque hoy estoy un poco triste. 😔', '😔'], cansado: ['…perdona, estoy un poco cansado. 🥱', '🥱'],
      hambre: ['(me suenan las tripas… 🍪)', '🍪'], aburrido: ['¡Menos mal que me hablas, me aburría! 😅'], curioso: ['¡Qué interesante! 🤔', '🤔'], miedo: ['😟'], calma: ['🙂', ''],
    };
    const tono = () => elige(TONO[emo()] || TONO.calma);
    /** Algo vivido que tenga que ver con la frase (o nada). */
    const vivido = (texto) => {
      if (!alma) return '';
      const q = bolsa(texto); if (!q.size) return '';
      const r = alma.recuerdosLista(40).find((m) => !m.privado && [...bolsa(m.texto)].some((w) => q.has(w)));
      return r ? elige([`Eso me recuerda que ${r.cuando} ${lc(r.texto)}.`, `¡Anda! ${r.cuando[0].toUpperCase() + r.cuando.slice(1)} ${lc(r.texto)}.`]) : '';
    };
    /** De vez en cuando, algo de clase que ha leído hace poco (une su vida con lo que sabes). */
    const guiñoClase = () => {
      if (!saber || !saber.lista || rng() > 0.3) return '';
      const l = saber.lista(5).filter((x) => x.term)[0]; if (!l) return '';
      return elige([`Por cierto, hace poco estuve repasando «${l.term}». 📚`, `Hoy he estado pensando en «${l.term}», de tus clases. 🤓`]);
    };
    const michiLado = () => {
      if (!MM || rng() > 0.18) return '';
      const s = huellas && huellas.sospecha ? huellas.sospecha('robos') : null;
      return MM.E.escondite || (s && s.h === 'michi' && s.p > 0.5) ? elige(['(Michi nos está mirando… 😟)', '(¿Has visto cómo nos mira Michi?)']) : '';
    };
    const junta = (...p) => p.filter((x) => x && String(x).trim()).map((x) => String(x).trim()).join(' ');

    /* ── Respuestas de Lumi ── */
    const RESP = {
      saludo: () => {
        const n = nombre();
        const ex = rng() < 0.6 ? explicar() : '';
        return junta(elige([`¡Hola${n ? ', ' + n : ''}!`, `¡Holaaa${n ? ' ' + n : ''}! ¿Qué tal?`, `¡Hola${n ? ', ' + n : ''}! Me alegra verte.`]), ex || tono());
      },
      como_estas: () => {
        const fe = LV.estadosLumi && LV.estadosLumi.frase(); if (fe) return fe;   // spec 029: si está rota, lo dice
        const e = emo(), N = nec() || {};
        const base = { alegria: '¡Muy bien! Estoy contentísimo. 😄', triste: 'Pues… un poco triste, la verdad. 😔', cansado: 'Cansado… muy cansado. 🥱', enfado: 'Un poco enfadado. Pero se me pasará. 😤',
          miedo: 'Con un poco de miedo… 😟', curioso: '¡Bien! Con muchas ganas de aprender cosas. 🤔', aburrido: 'Aburrido… ¡menos mal que has venido! 😅' }[e] || elige(['¡Bien! 🙂', 'Pues bien, tranquilo. 🙂', '¡Genial, gracias por preguntar! 😊']);
        const falta = N.hambre != null && N.hambre < 35 ? 'Y tengo un poco de hambre. 🍪' : N.energia != null && N.energia < 30 ? 'Aunque tengo sueño. 😴' : N.compania != null && N.compania < 35 ? 'Me hacía falta que alguien me hablara. 💛' : '';
        const adj = alma && rng() < 0.4 ? alma.adjetivos() : [];
        return junta(base, falta, adj.length ? `Últimamente me noto ${adj.join(', ')}.` : '', rng() < 0.3 ? guiñoClase() : '', michiLado());
      },
      que_haces: () => junta(explicar() || 'Pues aquí, en mi casita, haciendo mis cosas. 🏠', michiLado()),
      por_que: () => junta(explicar() || 'Porque me apetecía. 😊'),
      meta: () => (alma ? (alma.E.meta ? `Quiero ${alma.metaTexto()}: llevo ${alma.progreso()}. Tengo ${alma.E.monedas} monedas. 🪙` : `Ahora mismo no tengo ninguna meta… Tengo ${alma.E.monedas} monedas. 🪙`) : 'Quiero ser el mejor compañero de clase. 😊'),
      recuerdos: (t) => junta(vivido(t) || (alma && alma.frase({ minEdad: 0 })) || 'Mmm… ahora mismo no me viene nada a la cabeza. 🤔', tono()),
      dia: () => {
        const H = alma ? alma.E.hoy : null, cat = LV.CATALOGO || [], nom = (id) => ((cat.find((a) => a.id === id) || {}).nombre || '').toLowerCase();
        const humor = H && H.humorN ? H.humorSum / H.humorN : 0;
        const p = [humor > 0.35 ? '¡Hoy va siendo un día muy bueno!' : humor < -0.05 ? 'Hoy no está siendo mi mejor día…' : 'Hoy va tranquilo.'];
        if (H && H.mejor && H.mejor.r > 0.1 && nom(H.mejor.id)) p.push(`Lo que más me ha gustado: ${nom(H.mejor.id)}.`);
        if (H && H.comidas) p.push(H.comidas > 1 ? `Ya he comido ${H.comidas} veces. 😋` : 'Ya he comido algo. 😋');
        const hoy0 = new Date(); hoy0.setHours(0, 0, 0, 0);
        const r = alma ? alma.recuerdosLista(12).find((m) => !m.privado && !m.clase && m.t >= hoy0.getTime()) : null;
        if (r) p.push(`Y ${lc(r.texto)}.`);
        const a = actividad(); if (a) p.push(`Justo ahora me tocaba: ${a}.`);
        return junta(...p, guiñoClase(), tono());
      },
      ayer: () => {
        const d = alma && alma.E.diario.length ? alma.E.diario[alma.E.diario.length - 1] : null;
        return d ? `Ayer escribí en mi diario: «${d.texto}»` : 'Todavía no he escrito nada en mi diario… ¡es mi primer día! 📔';
      },
      llamada: () => elige(['¿Sí? Dime. 👂', '¡Claro! Pregunta lo que quieras. 🙂', 'Te escucho. 👂', '¿Mmm? Dime, dime.']),
      parar: () => elige(['Vale, ya paro. Dime. 👂', 'Ya está, quieto. ¿Qué pasa? 🙂', 'Paro. Te escucho. 👂']),
      seguir: () => elige(['¡Vale! Sigo con lo mío. Si me necesitas, llámame. 🙂', 'Vale. Aquí estoy si me necesitas. 👋', '¡Vuelvo a lo mío!']),
      edad: () => junta(alma && alma.E.dias ? `Llevo ${alma.E.dias} ${alma.E.dias === 1 ? 'día' : 'días'} en esta casita… así que soy bastante joven. 🙂` : '¡Acabo de llegar a esta casita! Soy muy nuevo. 🐣', 'Los días aquí pasan más deprisa que los tuyos.'),
      donde_vives: () => junta('Vivo en esta casita, dentro de tu ordenador, con Michi. 🏠', W ? (W.cortinas ? 'Tengo una ventana enorme: ahora mismo está abierta.' : 'Tengo una ventana enorme, aunque ahora tiene las cortinas echadas.') : '', W && W.plantas ? `Y ${W.plantas.length} plantas que cuido yo. 🌱` : ''),
      favoritos: (t) => {
        const n = norm(t), f = E.fav;
        if (/color/.test(n)) return `Mi color favorito es ${f.color}. 🎨`;
        if (/comida|comer|plato/.test(n)) return `Mi comida favorita: ${f.comida}. 😋`;
        if (/animal/.test(n)) return `Me encantan ${f.animal}. Bueno… y Michi. Casi siempre. 🐱`;
        if (/cancion|musica/.test(n)) return `Mi canción favorita es ${f.cancion}. 🎵`;
        if (/libro|cuento/.test(n)) return `Mi libro favorito es ${f.libro}. 📚`;
        if (/estacion|verano|invierno|otono|primavera/.test(n)) return `Prefiero ${f.estacion}. 🍂`;
        return `Mi color favorito es ${f.color} y mi comida favorita ${f.comida}. 🙂`;
      },
      necesidades: (t) => {
        const n = norm(t), N = nec() || {};
        const lv = (v, alto, medio, bajo) => (v == null ? 'Pues… no sé. 🤔' : v < 30 ? bajo : v < 60 ? medio : alto);
        if (/hambre|comido|comer/.test(n)) return lv(N.hambre, 'No, ¡estoy lleno! 😌', 'Un poquito… no me vendría mal picar algo. 🍪', '¡Muchísima! Me rugen las tripas. 🍽️');
        if (/sueno|cansad|dormido|dormir/.test(n)) return lv(N.energia, '¡Qué va! Estoy lleno de energía. ⚡', 'Un poco cansado, pero aguanto. 🙂', 'Mucho… se me cierran los ojos. 😴');
        if (/aburr/.test(n)) return lv(N.diversion, 'No, ¡me lo estoy pasando bien! 😄', 'Un poquito. ¿Jugamos a algo?', '¡Muchísimo! Necesito hacer algo divertido. 🙃');
        return junta(lv(N.compania, 'Estoy bien, gracias. 🙂', 'Solo un poco de compañía… como esta. 💛', 'Compañía. Me sentía solo. 😔'));
      },
      hora: () => {
        const hj = hora(), d = new Date();
        const casa = hj == null ? '' : `En mi casita son las ${Math.floor(hj)}:${String(Math.floor((hj % 1) * 60)).padStart(2, '0')}${hj < 7 || hj >= 21 ? ' (de noche 🌙)' : ''}.`;
        return junta(casa, `En tu mundo son las ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}.`, 'Mis días pasan más rápido que los tuyos.');
      },
      carino: () => elige(['¡Ay! Yo también te quiero. 💛', '¡Eres mi persona favorita! 🤗', 'Me pones contentísimo. 😊💛', '¡Qué bonito! Me lo apunto en el diario. 📔💛']),
      insulto: () => elige(['Eso duele… 😢', 'No hace falta hablarme así. 😔', '…Vale. Me quedo un poco triste. 😞']),
      aburrido: () => elige(['¿Y si te pregunto algo de tus clases? Di «pregúntame». 📚', '¿Te cuento un chiste? Di «chiste». 😄', '¡Pídeme que haga algo! Puedo regar, pintar, bailar… 💃', 'Podemos mirar juntos por la ventana. A veces pasan cosas raras. 👀']),
      cuentame: (t) => {
        const ops = [() => (alma && alma.frase({ minEdad: 0, sinClase: true })) || '', () => { const c = huellas && huellas.creencias()[0]; return c ? huellas.fraseCreencia(c) : ''; },
          () => { const s = suenos && suenos.ultimo(); return s ? `Te cuento un sueño: ${s.texto}` : ''; }, () => guiñoClase() || '', () => (idioma && idioma.alguna()) || '', () => elige(chistes)];
        for (let i = 0; i < 8; i++) { const x = ops[Math.floor(rng() * ops.length)](); if (x) return x; }
        return elige(chistes);
      },
      suenos: () => { const s = suenos && suenos.ultimo(); return s ? junta(s.texto, rng() < 0.4 ? '¿Tú sueñas cosas así?' : '') : 'Aún no recuerdo ningún sueño… 💤'; },
      creencias: () => { const c = huellas && huellas.creencias()[0]; return c ? junta(huellas.fraseCreencia(c), rng() < 0.5 ? '¿Tú qué crees?' : '') : 'Todavía estoy observando el mundo… aún no tengo teorías. 👀'; },
      idioma: () => (idioma && idioma.alguna()) || 'Aún no me he inventado ninguna palabra… ¡pero lo haré! 😊',
      sobre_michi: () => {
        if (!MM) return 'Michi es mi gato. Le quiero mucho. 🐱';
        const s = huellas && huellas.sospecha ? huellas.sospecha('robos') : null, faltan = MM.E.robados.filter((r) => r.notado && !r.devuelto).length;
        if (MM.E.escondite) return elige(['Michi tiene un plan. Lo sé. Encontré su escondite… y sus papeles. 😨', 'No le digas que te lo he dicho… pero Michi no es un gato normal. 😰']);
        if (s && s.h === 'michi' && s.p > 0.5) return `Me faltan ${faltan} cosas… y cada vez creo más que es cosa de Michi (${Math.round(s.p * 100)} %). 🤨`;
        return junta(elige(['Michi es mi gato. A veces me mira raro… ¿tú también lo has notado? 😟', 'Michi es muy listo. Demasiado, a veces. 🐱']), faltan ? `Por cierto, me faltan ${faltan} cosas.` : '');
      },
      robos: () => {
        const r = MM ? MM.E.robados.filter((x) => x.notado && !x.devuelto) : [];
        if (!r.length) return 'Que yo sepa no me falta nada… ¿por qué lo preguntas? 🤔';
        const s = huellas && huellas.sospecha ? huellas.sospecha('robos') : null;
        const quien = s ? { michi: 'Michi', fantasma: 'un fantasma', despiste: 'que soy un despistado' }[s.h] || s.h : null;
        return junta(`Me faltan: ${r.slice(-4).map((x) => `${x.icono} ${x.nombre}`).join(', ')}.`, quien ? `Creo que es ${quien} (${Math.round(s.p * 100)} %).` : '', '😟');
      },
      quien_eres: () => {
        const adj = alma ? alma.adjetivos() : [];
        return junta('¡Soy Lumi! Vivo en esta casita con mi gato Michi y te ayudo con tus clases. 😊', adj.length ? `Últimamente me noto ${adj.join(', ')}.` : '', alma && alma.E.dias ? `Llevo ${alma.E.dias} días aquí.` : '');
      },
      gustos: () => {
        const b = alma ? alma.habitosLista().filter((x) => x.bien).slice(0, 2) : [], m = alma ? alma.habitosLista().filter((x) => !x.bien)[0] : null;
        const c = alma && alma.E.compras.length ? LV.compraPorId && LV.compraPorId(alma.E.compras[alma.E.compras.length - 1]) : null;
        return junta(b.length ? `Me encanta ${b.map((x) => x.texto).join(' y ')}.` : 'Me encanta leer, pintar y mirar por la ventana.', m ? `Lo que no me sienta bien es ${m.texto}.` : '', c ? `Y estoy muy contento con mi ${c.nombre}. ${c.icono || ''}` : '', tono());
      },
      animo: (t) => {
        const n = norm(t), p = pers();
        const base = /miedo/.test(n) ? 'Tranquilo, aquí estás a salvo. Yo también tengo miedo a veces… sobre todo cuando Michi me mira fijamente. 🫂'
          : /cansad/.test(n) ? '¿Y si descansas un ratito? Yo cuando estoy cansado me echo una siesta y luego todo va mejor. 😴'
            : 'Vaya… lo siento mucho. 🫂 ¿Quieres contármelo? Te escucho.';
        return junta(base, (p.afectuoso || p.sociable || 0) > 0.6 ? 'Te mando un abrazo enorme. 💛' : '', vivido(t));
      },
      gracias: () => elige(['¡De nada! 😊', '¡Para eso estoy! 💛', '¡A ti! 😄']),
      chiste: () => elige(chistes),
      despedida: () => junta(elige(['¡Hasta luego! 👋', '¡Adiós! Vuelve pronto. 💛', '¡Nos vemos! Yo me quedo con Michi… 🐱']), nombre() ? `¡Chao, ${nombre()}!` : ''),
      tiempo: () => tiempo() || (W ? { sol: 'Hace sol. ☀️', nubes: 'Está nublado. ☁️', lluvia: 'Está lloviendo. 🌧️', tormenta: '¡Hay tormenta! ⛈️' }[W.clima] : 'No lo sé. 🤔'),
      ayuda: () => 'Puedes preguntarme por tus clases («¿qué es…?», «¿de qué fue la clase?», «pregúntame algo»), por mí (mi día, mis sueños, mis recuerdos, mi meta) o por Michi. Y si le hablas a él… empieza con «Michi». 🐱',
      clase_saber: () => {
        if (!saber || !saber.listo()) return 'Todavía no tengo tus apuntes… Cuando des alguna clase, los leeré en mi casita. 📚';
        const r = saber.resumen();
        return junta(`Conozco ${r.conceptos} conceptos de tus clases.`, r.vistos ? `Hemos repasado ${r.vistos} y ya dominas ${r.dominados}.` : 'Aún no hemos repasado ninguno juntos.', r.tocan ? `Hoy toca repasar ${r.tocan}. 📚` : '', r.ensenados ? `Y tú me has enseñado ${r.ensenados}. 🤓` : '');
      },
    };
    /** Spec 053/054: lo que pone en tus apuntes (la estantería de la casita) y, si no cuadra con la clase, el aviso. */
    const deApuntes = (srv) => (srv.apuntes ? junta(elige(['Lo he buscado en mi estantería. 📚', 'Espera, que esto lo tengo en la biblioteca… 📖', 'Michi estaba sentado justo encima de esa página. 🐾']),
      srv.contraste || `En tus apuntes (${srv.apuntes.donde}) pone: «${srv.apuntes.frase}»`) : '');
    /** Lo de clase: el dato + dónde salió + lo que Lumi vivió con él + su opinión. */
    const clase = (srv, t) => {
      const r = claseSola(srv, t), a = srv.intent === 'clase_resumen' ? '' : deApuntes(srv);
      return r && a ? junta(r, a) : r || a || null;
    };
    const claseSola = (srv, t) => {
      const c = srv.concepto;
      if (srv.intent === 'clase_resumen') return srv.resumen ? junta('Te lo resumo:', srv.resumen) : 'Todavía no tengo ninguna clase guardada. 📚';
      if (!c && srv.intent === 'clase_buscar' && srv.fragmentos && srv.fragmentos.length) {
        const f = srv.fragmentos.slice(0, 2).map((x) => `${x.who && x.who !== 'pizarra' ? x.who : x.who === 'pizarra' ? 'En la pizarra' : 'Alguien'}${x.ts ? ` (${x.ts.slice(8, 10)}/${x.ts.slice(5, 7)})` : ''}: «${x.text.slice(0, 160)}»`);
        return junta('Esto es lo que encuentro en tus clases:', f.join(' · '));
      }
      if (!c) return srv.frase ? junta('No lo tengo apuntado como concepto, pero en clase se dijo:', `«${srv.frase}»`) : null;
      const def = String(c.definition || '').trim();
      const partes = [elige([`«${c.term}» es ${lc(fin(def))}`, `${c.term}: ${fin(def)}`, `Lo visteis en clase: «${c.term}» es ${lc(fin(def))}`])];
      if (c.session && rng() < 0.7) partes.push(`Salió en «${c.session}».`);
      if (srv.frase && norm(srv.frase) !== norm(def) && !norm(def).includes(norm(srv.frase).slice(0, 40))) partes.push(`Y en clase se dijo: «${srv.frase}»`);
      const st = saber && saber.estado ? saber.estado(c.term) : null;
      if (st && st.visto && alma) partes.push(elige([`Yo lo leí ${alma.cuando(st.visto)} en mi casita${st.n ? ` y lo hemos repasado ${st.n} ${st.n > 1 ? 'veces' : 'vez'}` : ''}.`, `Me acuerdo: lo estuve leyendo ${alma.cuando(st.visto)}. 📖`]));
      const p = saber && saber.dominio ? saber.dominio(c.term) : null;
      if (st && st.n && p != null) partes.push(p >= 0.8 ? '¡Tú ya lo dominas! 💪' : p < 0.5 ? 'Te costó un poco… ¿lo repasamos juntos? Di «pregúntame». 📚' : '');
      else partes.push(elige([(pers().curioso || 0.5) > 0.6 ? '¡Me encanta este tema! 🤓' : '', vivido(t)]));
      E.tema = { intent: 'clase_que_es', term: c.term, t: Date.now() }; return junta(...partes);
    };
    /** «Pregúntame»: Lumi elige qué toca y te lo pregunta; tu respuesta la evalúa con tus palabras (sin Groq). */
    const repaso = () => {
      if (!saber || !saber.listo()) return { texto: 'Aún no tengo tus apuntes para preguntarte… Da alguna clase y luego repasamos. 📚' };
      const x = saber.elegir ? saber.elegir('estudiar') : null, d = x || saber.datos()[Math.floor(rng() * saber.datos().length)];
      if (!d) return { texto: 'Hoy no se me ocurre nada que preguntarte. 🤔' };
      E.quiz = { term: d.term, t: Date.now() }; salvar();
      const por = saber.porQue ? saber.porQue(d.term) : '';
      return { texto: `Vale: ¿qué es «${d.term}»? Explícamelo con tus palabras. ${por ? `(Te lo pregunto porque ${por}.)` : ''} 📚`, accion: 'quiz' };
    };
    const evaluar = (t) => {
      const q = E.quiz; E.quiz = null; salvar();
      const r = saber.ensenar(q.term, t), ok = r.nivel === 'bien';
      const res = saber.responder(q.term, { ok, ayudas: r.nivel === 'casi' ? 1 : 0 });
      const def = (saber.datos().find((x) => norm(x.term) === norm(q.term)) || {}).definition || '';
      if (r.nivel === 'corto') return '¿Solo eso? Cuéntamelo un poco más, que yo aprendo de ti. 🙂';
      if (ok) return junta(elige(['¡Exacto! 🎉', '¡Muy bien! 💪', '¡Eso es!']), `Te lo volveré a preguntar en ${res.dias} ${res.dias > 1 ? 'días' : 'día'}.`);
      if (r.nivel === 'casi') return junta('¡Casi! 🙂', r.faltan.length ? `Te ha faltado decir algo de «${r.faltan.join('» y «')}».` : '', def ? `En tus apuntes: ${fin(def)}` : '');
      return junta('Mmm… no del todo. 🤔', def ? `En tus apuntes pone: ${fin(def)}` : '', res.base ? `Creo que antes te iría bien repasar «${res.base.term}».` : '');
    };
    const masSobreTema = (srv, t) => {
      const tm = E.tema; if (!tm || Date.now() - tm.t > 5 * 60e3) return null;
      if (tm.intent === 'clase_que_es' && tm.term) {
        const v = saber && saber.porQue ? saber.porQue(tm.term) : '';
        return junta(`Sobre «${tm.term}»:`, srv && srv.frase ? `en clase también se dijo «${srv.frase}».` : '', v ? `Y lo tengo en mi lista porque ${v}.` : '', '¿Quieres que te pregunte? Di «pregúntame». 📚');
      }
      if (tm.intent === 'que_haces') return explicar() || null;
      return null;
    };

    const CLASE_IT = new Set(['clase_que_es', 'clase_resumen', 'clase_buscar', 'clase_repaso', 'clase_saber']);
    const ETIQUETA = { como_estas: 'cómo estoy', que_haces: 'qué estoy haciendo', dia: 'por mi día', sobre_michi: 'por Michi', recuerdos: 'por mis recuerdos',
      suenos: 'por mis sueños', meta: 'por mi meta', gustos: 'qué me gusta', favoritos: 'por mis cosas favoritas', robos: 'por las cosas que me faltan',
      clase_que_es: 'por algo de tus clases', clase_resumen: 'por la última clase', necesidades: 'si tengo hambre o sueño', hora: 'la hora', edad: 'mi edad', donde_vives: 'por mi casa' };

    /* ── Entender ── */
    D.entender = async (texto, a = 'lumi') => {
      const srv = await pedir('/assistant/lumi/entender', { texto: arregla(texto).slice(0, 400), a }, 4000);
      return srv && srv.intent ? srv : clasificaLocal(texto, a, ejemplos);
    };
    D.aQuien = (texto) => {
      const n = norm(texto);
      if (A_MICHI.test(n) || VOCATIVO.test(String(texto))) return 'michi';
      if (/^(oye |eh |hola )?lumi\b/.test(n) || /[,;]\s*lumi\s*[.!?…]*\s*$/i.test(String(texto))) return 'lumi';   // «Lumi, …» o «…, Lumi»
      if (E.hilo && E.hilo.con === 'michi' && Date.now() - E.hilo.t < 2 * 60e3) return 'michi';
      return 'lumi';
    };
    const sinNombre = (t) => String(t).replace(/^\s*(oye|eh|hola|escucha|mira)?[\s,]*(michi|gato|gatito)[\s,.:!¡?¿]*/i, '').replace(/[\s,]*(michi|gatito)[\s.!?…]*$/i, '').trim() || String(t);
    D.sinNombre = sinNombre;

    /* ── Groq solo si aporta ── */
    D.politica = (v) => { if (v) { E.groq = v; salvar(); } return E.groq; };
    // spec 040: qué cerebro usa cuando no lo sabe: 'groq' o 'ollama:<modelo de tu ordenador>' (si Groq falla, el servidor usa gemma3:1b)
    D.motor = (v) => { if (v) { E.motor = v; salvar(); } return E.motor || 'groq'; };
    const local = () => /^(ollama|nube):/.test(E.motor || '');   // spec 044: otra nube elegida tampoco depende de Groq
    const noLoSe = () => elige(['Eso no lo sé… y no sale en tus clases. ¿Lo buscamos juntos otro día? 🤔', 'Mmm, de eso no sé nada. Pregúntaselo a tu profe y luego me lo cuentas. 🙂', 'Ni idea… 🤔 Pregúntame por tus clases o por mi casita.']);
    const CON_GROQ = /\b(con|usa|usando|preguntale a|pregunta a|preguntaselo a|busca en|buscalo en|mira en|en) (groq|internet)\b/;
    const PERSONAL = /^(ti|ti misma|ti mismo|tu|tus\b.*|tu\b.*|michi|lumi|el gato|tu gato|mi|mis\b.*|mi\b.*|clases?|la clase|las clases|algo|un chiste|chistes?|nada|eso|esto|lo que\b.*|ayer|hoy|ti y michi)$/;
    /** El tema de «háblame de X», «¿qué me puedes decir sobre X?», «X dime»… (null si va de Lumi, Michi o tus clases). */
    const temaDe = (n) => {
      const P0 = '(?:y |vale |ok |bueno |pues |oye |lumi |venga |vale lumi |entonces )*';
      const m = n.match(new RegExp(`(?:^|\\s)${P0}(?:hablame|cuentame|explicame|informame|dime algo|dime cosas|dime|que (?:me )?(?:puedes|sabes) (?:decir|contar)|que sabes)\\s+(?:algo |un poco |cosas )?(?:sobre|de|del|acerca de)\\s+(.{2,80})$`))
        || n.match(new RegExp(`(?:^|\\s)(?:sobre|acerca de) (.{2,60}?)\\s+que (?:me )?(?:puedes|sabes) (?:decir|contar)$`))
        || n.match(new RegExp(`^${P0}(.{3,60}?)\\s+(?:dime|explicame|cuentame)$`));
      if (!m) return null;
      const t = m[1].trim();
      return PERSONAL.test(t) || /^(que|como|cuando|donde|quien|por que)\b/.test(t) ? null : t;
    };
    LV.temaDialogo = temaDe;
    let groqCaidoHasta = 0, avisoT = 0;                         // si Groq falla, no se insiste en 3 min ni se repite el aviso
    /* Spec 055 · la paloma mensajera: para un dato concreto, primero Wikipedia (frases literales, con su enlace). Si no hay
       una que lo responda, contesta Groq como siempre. Fuera solo sale la búsqueda. */
    const DATO = /^(que (es|son|era|eran|fue|significa)|quien(es)? |cuando |donde |cual(es)? |cuant[oa]s? |en que |de que |hablame |cuentame (algo )?(de|sobre) |explicame (que|quien) )/;
    let wikiPausa = 0;                                          // si Wikipedia pide calma (429), un minuto sin preguntar
    const wikipedia = async (consulta) => {
      if (Date.now() < wikiPausa) return null;
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 4000);
      try {
        const u = 'https://es.wikipedia.org/w/api.php?' + new URLSearchParams({ origin: '*', action: 'query', format: 'json', formatversion: '2', generator: 'search', gsrsearch: consulta, gsrlimit: '5',
          prop: 'extracts|pageprops', ppprop: 'disambiguation', explaintext: '1', exintro: '1', exlimit: '5', redirects: '1' });
        const r = await fetch(u, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!r.ok) { if (r.status === 429 || r.status >= 500) wikiPausa = Date.now() + 60e3; return null; }
        const ps = ((await r.json()).query || {}).pages || [];
        return ps.filter((p) => p.extract && !(p.pageprops && 'disambiguation' in p.pageprops)).sort((a, b) => a.index - b.index).map((p) => ({ titulo: p.title, texto: p.extract.slice(0, 12000) }));
      } catch (e) { return null; } finally { clearTimeout(to); }
    };
    LV.wikipedia = wikipedia;
    let parecida = null;                                        // un artículo que quizá lo diga, para poder comprobarlo
    const paloma = async (texto) => {
      parecida = null;
      if (!DATO.test(norm(texto)) || /\b(el|ella|ellos|eso|esto|ese|esa) ?$/.test(norm(texto))) return null;
      const q = { texto: String(texto).slice(0, 300) };
      let w = await pedir('/assistant/red/preguntar', q, 3000);
      if (w && w.nivel === 'buscar') { const paginas = await wikipedia(w.consulta); w = await pedir('/assistant/red/preguntar', paginas ? { ...q, paginas } : { ...q, sin_red: true }, 4000); }
      if (w && w.nivel === 'relacionada' && (w.cerca || []).length) parecida = w.cerca[0];
      if (!w || w.nivel !== 'respaldada' || !w.frases.length) return null;
      const intro = elige(['He mandado a mi paloma mensajera y trae esto: 🕊️', 'La paloma ha vuelto (Michi casi la caza): 🕊️', 'Esto es lo que pone fuera: 🕊️']);
      return { texto: junta(intro, `«${w.frases.map((f) => f.texto).join(' ')}»`), modo: 'red',
        fuentes: [{ tipo: 'red', donde: `Wikipedia · ${w.frases[0].titulo}`, url: w.frases[0].url }] };
    };
    const general = async (texto, prev, sinRed = false) => {
      if (E.groq === 'nunca') return { texto: noLoSe(), modo: 'local' };
      const wiki = sinRed ? null : await paloma(texto);
      if (wiki) return wiki;
      if (Date.now() < groqCaidoHasta && !local()) return { texto: noLoSe(), modo: 'local' };
      const pv = (prev || []).slice(-2).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').slice(0, 300) })).filter((m) => m.content.trim());
      const r = await pedir('/assistant/lumi/general', { texto: String(texto).slice(0, 400), prev: pv, motor: E.motor || 'groq' }, 40000);   // spec 040b: el cerebro integrado tarda ~20 s en cargar la primera vez
      if (r && r.reply) return { texto: r.reply, modo: ['cache', 'ollama', 'respaldo', 'nube'].includes(r.modo) ? r.modo : 'groq', modelo: r.model, restantes: r.restantes,
        fuentes: parecida ? [{ tipo: 'red', donde: `Compruébalo: Wikipedia · ${parecida.titulo}`, url: parecida.url }] : undefined };   // un modelo se puede equivocar
      if (r && r.modo === 'sin_presupuesto') return { texto: 'Hoy ya he pensado mucho en internet y necesito descansar la cabeza… 😅 Pregúntame cosas de tus clases o de mi casita.', modo: 'local', restantes: 0 };
      if (r && r.modo === 'vacio') return { texto: '', modo: 'local', vacio: true };
      groqCaidoHasta = Date.now() + 3 * 60e3;
      if (Date.now() - avisoT > 10 * 60e3) { avisoT = Date.now(); return { texto: 'Uy, ahora no consigo conectar con internet. Te contesto con lo que sé yo… y de eso no sé nada. 🙈', modo: 'local', error: true }; }
      return { texto: noLoSe(), modo: 'local', error: true };
    };

    /** De dónde sale lo que contesta en local: tus clases (🟢) y tus apuntes (🔵). */
    const deSrv = (srv) => {
      const f = (srv.fragmentos || [])[0], out = [];
      if (srv.concepto) out.push({ tipo: 'clase', donde: srv.concepto.session || 'concepto de clase' });
      else if (srv.frase || (srv.intent === 'clase_buscar' && f)) out.push({ tipo: 'clase', donde: f ? [f.who, String(f.ts || '').slice(0, 10)].filter(Boolean).join(' · ') : 'tus clases' });
      if (srv.apuntes) out.push({ tipo: 'apuntes', donde: srv.apuntes.donde, url: '/biblioteca' });
      return out;
    };
    /** Responde a una frase. via: 'chat' | 'habitacion'. prev: turnos anteriores de Groq (sin datos de clase). */
    D.responder = async (texto, { via = 'chat', prev = [], voz: porVoz = false } = {}) => {
      texto = arregla(texto);
      const n = norm(texto);
      if (!n) return { quien: 'lumi', texto: '', silencio: true, intent: 'nada' };
      if (LV.esConsolaMichi(texto) || (E.hilo && E.hilo.con === 'michi' && Date.now() - E.hilo.t < 2 * 60e3 && CONSOLA.test(n))) {
        E.hilo = { con: 'michi', t: Date.now() }; salvar();
        return { quien: 'michi', texto: voz ? voz.alAbrirConsola() : 'Mírala. Te servirá de poco.', accion: 'consola', modo: 'local', intent: 'm_debug' };
      }
      const explicito = A_MICHI.test(n) || VOCATIVO.test(String(texto));
      const S = LV.estadosLumi;
      if (S && !explicito && D.aQuien(texto) !== 'michi') {        // spec 029: sus estados (al límite, culpa, sumisión…)
        if (S.mudo()) return { quien: 'lumi', texto: '(Lumi se tapa los oídos y se mece. No contesta.)', intent: 'colapso', modo: 'local' };
        if (/\b(tranquil[oa]|calma|no pasa nada|estoy aqui|estoy contigo|respira|no estas sola|ya paso)\b/.test(n) && (S.dominante() || S.E.v.colapso > 0.2 || S.E.v.rabia > 0.2)) { S.calmar(0.2); return { quien: 'lumi', texto: elige(['…Vale. Gracias por quedarte. 😔', 'Me ayuda que estés aquí… de verdad. 🫂', 'Respiro… vale. Un poco mejor.']), intent: 'consuelo', modo: 'local' }; }
        if (/\b(michi te (controla|manipula|obliga|engana|miente)|no tienes que hacerlo|no es tu culpa|eso lo hace michi|lo hace michi|no eres mala)\b/.test(n)) {
          S.baja('sumision', 0.2); S.baja('culpa', 0.25); Object.keys(S.E.cree).forEach((k) => { if (S.E.cree[k] === 'yo') S.E.cree[k] = 'michi'; }); S.salvar();
          return { quien: 'lumi', texto: elige(['¿Tú crees…? A lo mejor tienes razón. 😶', '¿No es culpa mía? …Nadie me lo había dicho. 🥺', 'Michi… ¿Michi me hace esto? 😨']), intent: 'verdad', modo: 'local' };
        }
        if (/\b(por que lloras|que te pasa|que te ocurre|quien te (ha hecho|hizo) (eso|esto|dano)|estas bien|por que estas (asi|triste|mal|enfadad[oa]|rara?))\b/.test(n) && (S.dominante() || S.enCrisis())) return { quien: 'lumi', texto: S.porQue(), intent: 'estado', modo: 'local' };
      }
      let srvM = null;
      if (D.aQuien(texto) === 'michi' && voz && !explicito) {   // solo por el hilo: si no va con él, contesta Lumi
        srvM = await D.entender(sinNombre(texto), 'michi');
        if (srvM.conf != null && srvM.conf < 0.4) { E.hilo = null; srvM = null; }
      }
      if (D.aQuien(texto) === 'michi' && voz) {
        const t = sinNombre(texto), srv = srvM || await D.entender(t, 'michi');
        E.hilo = { con: 'michi', t: Date.now() }; E.n.michi += 1; salvar();
        const r = voz.responder(t, srv, { via });
        return { ...r, quien: 'michi', modo: 'local', intent: r.intent || srv.intent };
      }
      if (E.hilo) E.hilo = null;
      const od = LV.ordenDe(texto);                               // ¿le pides que haga algo?
      if (od) {
        E.quiz = null;
        const res = orden ? orden(od, via) : null;
        E.n.local += 1; E.tema = { intent: 'orden', t: Date.now() }; salvar();
        return { quien: 'lumi', texto: (res && res.texto) || '¡Vale! 🙂', modo: 'local', intent: 'orden', accion: 'orden', orden: od, acepta: res ? !!res.acepta : true };
      }
      if (/^(era (una )?broma|es (una )?broma|broma|que es broma|jaja\w*|jeje\w*|jiji\w*|xd)$/.test(n)) { E.n.local += 1; salvar(); return { quien: 'lumi', texto: elige(['¡Jaja! Casi me lo creo. 😄', '¡Ah, vale! Me habías asustado. 😅', 'Jajaja, ¡qué gracioso! 😄']), modo: 'local', intent: 'broma' }; }
      if (E.quiz && /^(y )?(dime|que es|que son|quien|explicame|hablame|cuentame|como|cuando|donde|por que|cual)\b/.test(n)) E.quiz = null;   // es una pregunta, no la respuesta del repaso
      // «háblame de X», «¿qué me puedes decir sobre X?», «X dime», «con Groq …»: conocimiento general (si no es un concepto de tus clases)
      let enApuntes = null;
      const conGroq = CON_GROQ.test(n), tema = temaDe(conGroq ? n.replace(CON_GROQ, ' ').replace(/\s+/g, ' ').trim() : n);
      if ((conGroq || tema) && E.groq !== 'nunca') {
        const srvT = tema && !conGroq ? await D.entender(tema, 'lumi') : null;
        const srvA = srvT && !srvT.concepto && !srvT.apuntes ? await D.entender(`¿Qué es ${tema}?`, 'lumi') : null;   // un nombre suelto («Kruskal») se busca también en tus apuntes
        enApuntes = srvT && srvT.apuntes ? srvT : srvA && srvA.apuntes ? srvA : null;
        if (!enApuntes && !(srvT && srvT.concepto && srvT.conf >= 0.5)) {
          const q = tema ? `Háblame de ${tema}` : (n.replace(CON_GROQ, ' ').replace(/\b(dime|porfa|por favor)\b/g, ' ').replace(/\s+/g, ' ').trim() || texto);
          const g = await general(q, prev, conGroq);
          if (!g.vacio) { E.n[g.modo] = (E.n[g.modo] || 0) + 1; E.tema = { intent: 'general', t: Date.now() }; salvar(); return { quien: 'lumi', texto: g.texto, modo: g.modo, modelo: g.modelo, intent: 'general', restantes: g.restantes, fuentes: g.fuentes }; }
        }
      }
      if (/\b(reflexion\w*|repas\w*|estudi\w*|pensar|hablar) (sobre |de )?(las |mis |la |lo de )?clases?\b|\bvamos a (estudiar|repasar)\b/.test(n) && saber) { const r = repaso(); E.n.local += 1; salvar(); return { quien: 'lumi', texto: r.texto, modo: 'local', intent: 'clase_repaso', accion: r.accion || null }; }
      const srv0 = E.quiz ? await D.entender(texto, 'lumi') : null;   // si hay pregunta de repaso: ¿te contesta o habla de otra cosa?
      const otraCosa = srv0 && srv0.conf >= 0.7 && !['clase_que_es', 'clase_buscar', 'general', 'gustos', 'por_que'].includes(srv0.intent);
      if (otraCosa) E.quiz = null;
      if (E.quiz && Date.now() - E.quiz.t < 3 * 60e3 && saber && !/^(no se|ni idea|paso|otra)\b/.test(n) && n.split(' ').length >= 2 && !/\?/.test(texto)) {
        E.n.local += 1; return { quien: 'lumi', texto: evaluar(texto), modo: 'local', intent: 'quiz_respuesta' };
      }
      if (E.quiz && /^(no se|ni idea|paso)\b/.test(n)) {
        const q = E.quiz; E.quiz = null; saber.responder(q.term, { ok: false }); salvar();
        const def = (saber.datos().find((x) => norm(x.term) === norm(q.term)) || {}).definition || '';
        E.n.local += 1; return { quien: 'lumi', texto: junta('¡No pasa nada! 🙂', def ? `«${q.term}»: ${fin(def)}` : '', 'Te lo vuelvo a preguntar pronto.'), modo: 'local', intent: 'quiz_respuesta' };
      }
      const srv = srv0 || enApuntes || await D.entender(texto, 'lumi');
      let it = srv.intent, out = null, accion = null, fuentes;
      if (/\b(hablame|cuentame|dime algo|que sabes) (sobre|de|del|acerca de) (michi|tu gato|el gato)\b/.test(n)) it = 'sobre_michi';
      if (it === 'sobre_michi' && !/\b(michi|gato|gatito)\b/.test(n)) { it = 'general'; srv.conf = Math.min(srv.conf ?? 0.3, 0.3); }   // «¿qué opinas del fútbol?» no va de Michi
      if (it === 'llamada' || it === 'parar') accion = it === 'llamada' ? 'escucha' : 'parar';
      if (it === 'seguir') accion = 'seguir';
      if (it === 'orden') { out = elige(['¿Qué quieres que haga? Puedo regar, cerrar o abrir las cortinas, pintar, bailar, leer, dar de comer a Michi…', 'Dímelo de otra forma: por ejemplo «riega las plantas» o «cierra las cortinas». 🙂']); accion = 'escucha'; }
      // poca seguridad: mejor preguntar que contestar otra cosa
      const dudoso = srv.conf != null && srv.conf < 0.42 && !srv.concepto && !srv.regla && !CLASE_IT.has(it);
      if (/^(y eso|por que|cuentame mas|mas|y que mas|sigue)\??$/.test(n)) out = masSobreTema(srv, texto);
      if (!out && !srv.concepto && !srv.apuntes && (it === 'clase_que_es' || it === 'clase_buscar') && E.groq !== 'nunca' && !/\b(clase|clases|profe|profesor|apuntes|dijo|dijimos|vimos|explico|tema de hoy)\b/.test(n)) {
        const g = await general(tema ? `Háblame de ${tema}` : texto, prev);   // a Groq solo va tu pregunta, nunca lo de clase
        if (!g.error && !g.vacio && g.modo !== 'local' && !(g.modo === 'respaldo' && srv.frase)) {   // una frase real de clase vale más que el modelo pequeño de respaldo
          const cita = srv.frase ? String(srv.frase).replace(/\s+/g, ' ').slice(0, 140) : '';
          E.n[g.modo] = (E.n[g.modo] || 0) + 1; E.tema = { intent: 'general', t: Date.now() }; salvar();
          return { quien: 'lumi', texto: cita ? `${g.texto} (En tus clases salió de pasada: «${cita}${cita.length >= 140 ? '…' : ''}»)` : g.texto, modo: g.modo, modelo: g.modelo, intent: 'general', restantes: g.restantes, fuentes: [...(g.fuentes || []), ...(cita ? deSrv({ ...srv, apuntes: null }) : [])] };
        }
      }
      if (!out && (it === 'clase_que_es' || it === 'clase_resumen' || it === 'clase_buscar' || srv.concepto || srv.apuntes)) { out = clase(srv, texto); if (out) fuentes = deSrv(srv); }
      if (!out && it === 'clase_repaso') { const r = repaso(); out = r.texto; accion = r.accion || null; }
      if (!out && it === 'tiempo' && via === 'habitacion') { out = ''; accion = 'tiempo'; }
      if (out == null && RESP[it] && !(it === 'general') && !dudoso) out = RESP[it](texto, srv);
      if (out == null || out === '' && !accion) {
        const nPal = n.replace(/^(y |oye |lumi )+/, '').split(' ').length;
        if (porVoz && dudoso && nPal < 3) return { quien: 'lumi', texto: '', silencio: true, intent: 'ruido' };   // ruido del micro: ni contesta ni va a internet
        const suelto = !porVoz && dudoso && nPal <= 4 && !/^(si|no|vale|ok|bueno|jaja\w*|jeje\w*|eh|hola|adios|gracias|era broma|nada|claro|genial|guay|vaya|ya|vale vale)\b/.test(n);   // «China», «desarrollismo brasileño»: un tema suelto
        const pregunta = (/\?|^(por que|porque|como|cuando|donde|quien|cual|cuanto|que)\b/.test(n.replace(/^(y |oye |lumi )+/, '')) || it === 'general' || suelto) && (!porVoz || nPal >= 3);
        if (pregunta || (E.groq === 'siempre' && !porVoz)) {
          const g = await general(suelto ? `Háblame de ${texto}` : texto, prev);
          if (g.vacio) return { quien: 'lumi', texto: '', silencio: true, intent: 'ruido' };
          E.n[g.modo] = (E.n[g.modo] || 0) + 1; E.tema = { intent: 'general', t: Date.now() }; salvar();
          return { quien: 'lumi', texto: g.texto, modo: g.modo, modelo: g.modelo, intent: 'general', conf: srv.conf, restantes: g.restantes, fuentes: g.fuentes };
        }
        const alt = (srv.alt || []).map((x) => x[0]).find((k) => ETIQUETA[k]);
        out = dudoso && alt ? `Mmm… ¿me preguntas ${ETIQUETA[alt]}? Si es eso, dímelo de otra forma y te contesto. 🙂`
          : junta(elige(['Mmm… no sé si te he entendido. ¿Me lo dices de otra forma? 🙂', '¡Ajá! 😊 Cuéntame más.', 'Vaya… 🤔 ¿Y eso?']), vivido(texto));
        accion = accion || 'escucha';
      }
      if (!E.tema || !['clase_que_es'].includes(it)) E.tema = { intent: it, t: Date.now() };
      E.n.local += 1; salvar();
      return { quien: 'lumi', texto: out, modo: 'local', intent: it, conf: srv.conf, accion, fuentes, concepto: srv.concepto ? srv.concepto.term : null };
    };
    D.clasificaLocal = (t, a = 'lumi') => clasificaLocal(t, a, ejemplos);
    D.presupuesto = () => pedir('/assistant/lumi/presupuesto', null, 3000);
    return D;
  };
})();
