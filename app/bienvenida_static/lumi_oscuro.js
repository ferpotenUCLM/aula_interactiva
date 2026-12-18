/* Vida de Lumi (spec 021 §18) · el modo oscuro. Si insultas a Lumi (por voz en su habitación o en el chat):
 *   1.ª vez → se hace de noche, se pone su «ropa de trabajo» (camisa verde oliva, guantes negros, plásticos por la
 *            habitación), suelta un monólogo amenazador, va a la cocina a por un cuchillo y te avisa: es la última vez.
 *            Si le pides perdón, se le pasa («por esta vez»).
 *   2.ª vez → pantalla roja, sprite rojo y GAME OVER; se salta a «Dar clase».
 *   La próxima vez que vuelvas a su habitación, se levanta de la cama: «He tenido un sueño muy raro…».
 * Este módulo tiene el glosario, la detección, los textos y el aspecto; la secuencia la monta bienvenida.js.
 * Los insultos del chat no se envían a Groq. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.esInsulto) return;
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

  /* ── Glosario de insultos (sin tildes; se comparan palabras enteras) ──
   * FUERTES: son insulto siempre. SEGUN_A_QUIEN: palabras normales (animales, adjetivos…) que solo cuentan como insulto
   * dichas a alguien: «eres un…», «so…», «pedazo de…», «Lumi…», «cara de…», «qué… eres». */
  LV.INSULTOS = {
    FUERTES: [
      // tontos de toda la vida
      'tont[oa]s?', 'tontit[oa]s?', 'tontain[oa]s?', 'tontolaba', 'tontolculo', 'tontopollas', 'tontoelculo', 'tontorron(a)?',
      'idiotas?', 'imbecil(es)?', 'estupid[oa]s?', 'gilipollas', 'gilipuertas', 'subnormal(es)?', 'tarad[oa]s?', 'cretin[oa]s?',
      'bob[oa]s?', 'bobalicon(a)?', 'mem[oa]s?', 'lerd[oa]s?', 'zoquetes?', 'zopenc[oa]s?', 'zotes?', 'ceporros?', 'cenutri[oa]s?',
      'mentecat[oa]s?', 'majader[oa]s?', 'papanatas', 'pazguat[oa]s?', 'panolis?', 'tolai', 'botarates?', 'mastuerzos?', 'berzotas',
      'merluzos?', 'borric[oa]s?', 'cabestros?', 'atontad[oa]s?', 'empanad[oa] mental', 'corto de entendederas', 'cerebro de mosquito',
      'cabeza de chorlito', 'cabeza hueca', 'cabeza de alcornoque', 'pedazo de alcornoque', 'mas tonto que una piedra', 'tonto del bote',
      'tonto de remate', 'tonto de capirote', 'mas corto que las mangas de un chaleco', 'no tienes ni idea', 'no sabes nada',
      // los gordos
      'cabron(a|es|as)?', 'cabronazo', 'mamon(a|es|as)?', 'mamarrach[oa]s?', 'pringad[oa]s?', 'pringao', 'gañan(es)?', 'patan(es)?',
      'palurd[oa]s?', 'bocazas', 'pelmazos?', 'mequetrefes?', 'pagafantas', 'adefesios?', 'engendros?', 'chupopteros?', 'sinvergüenzas?',
      'canallas?', 'desgraciad[oa]s?', 'malnacid[oa]s?', 'malparid[oa]s?', 'hij[oa]s? de (puta|perra|tu madre)', 'hdp',
      'comemierdas?', 'mierdecilla', 'lameculos', 'soplapollas', 'chupapollas', 'soplagaitas', 'calientapollas', 'tocapelotas', 'cantamañanas',
      'mamaguevo', 'pendej[oa]s?', 'huevon(a)?', 'boludo', 'pelotudo', 'baboso', 'cagon(a)?', 'cagad[oa] de miedo',
      // dirigidos a Lumi y a las máquinas
      'te odio', 'nadie te quiere', 'no sirves para nada', 'no vales (nada|para nada)', 'eres (una|un) (basura|asco|mierda|desastre|chiste)',
      'das asco', 'das pena', 'das grima', 'vete a la mierda', 'vete a tomar por (saco|culo)', 'que te den', 'que te jodan', 'jodete', 'muerete',
      'put[oa] (robot|maquina|ia|lumi|trasto|cacharro|bicho)', '(robot|maquina|ia|lumi|trasto|cacharro|bicho) de (mierda|pacotilla)',
      'maquina inutil', 'robot tonto', 'trasto inutil', 'cacharro inutil', 'ia tonta', 'lumi tont[oa]', 'chatarra con patas', 'lata de sardinas',
      'cara de (acelga|culo|pan|bobo|tonto|mierda|pez|vinagre|sapo)', 'carapan', 'caraculo', 'cara(pez|cartón)',
    ],
    SEGUN_A_QUIEN: [   // palabras normales que solo son insulto dichas a alguien: «eres un…», «so…», «pareces…», «menudo…»
      'feo', 'fea', 'feisim[oa]', 'gord[oa]', 'cerd[oa]', 'guarr[oa]', 'marran[oa]', 'rata', 'raton', 'burr[oa]', 'asno', 'borrego', 'oveja',
      'gans[oa]', 'pav[oa]', 'besugo', 'mula', 'vibora', 'serpiente', 'sapo', 'cucaracha', 'mono', 'orangutan', 'foca', 'vaca', 'ballena',
      'melon', 'percebe', 'merluza', 'gusano', 'parasito', 'garrapata', 'babosa', 'bicho', 'monstruo', 'payas[oa]', 'capull[oa]', 'zorra',
      'pesad[oa]', 'plasta', 'cansin[oa]', 'petardo', 'lent[oa]', 'rar[oa]', 'friki', 'cobarde', 'gallina', 'llorica', 'lloron(a)?', 'quejica',
      'mentiros[oa]', 'vag[oa]', 'gandul', 'holgazan(a)?', 'trampos[oa]', 'fals[oa]', 'ridicul[oa]', 'patetic[oa]', 'penos[oa]', 'aburrid[oa]',
      'viej[oa]', 'calvo', 'enano', 'cuatro ojos', 'gafotas', 'cegaton', 'cabezon', 'orejon', 'narizotas', 'paleto', 'catet[oa]', 'cutre',
      'chalad[oa]', 'chiflad[oa]', 'zumbad[oa]', 'pirad[oa]', 'flipad[oa]', 'colgad[oa]', 'mongol[oa]', 'anormal', 'retrasad[oa]', 'deficiente',
      'inutil', 'incompetente', 'fracasad[oa]', 'perdedor(a)?', 'miserable', 'rastrer[oa]', 'asqueros[oa]', 'repugnante', 'esperpento',
      'escoria', 'basura', 'bazofia', 'carroña', 'mierda', 'desastre', 'chiste', 'chatarra', 'trasto', 'cacharro', 'tostadora', 'calculadora',
      'microondas', 'lavadora', 'cafetera', 'gonorrea', 'puta', 'puto', 'horrible', 'mal[oa]', 'insoportable', 'odios[oa]', 'antipatic[oa]',
      'repelente', 'pedante', 'creid[oa]', 'maleducad[oa]', 'egoista', 'cruel', 'lo peor', 'un asco', 'cansino', 'pelota',
    ],
  };
  const sinTilde = (w) => w.normalize('NFD').replace(/[̀-ͯ]/g, '');
  const FUERTE = `(?:${LV.INSULTOS.FUERTES.map(sinTilde).join('|')})`;
  const SEGUN = `(?:${LV.INSULTOS.SEGUN_A_QUIEN.map(sinTilde).join('|')})`;
  const DICHO_A = '(?:eres|pareces|estas hecho|estas hecha|so|pedazo de|menud[oa]|vaya|lumi(?: eres| es)?|tu eres|sois|vaya pedazo de)(?: (?:un|una|el|la|muy|mas|un poco|todo un|toda una|lo mas|un autentico|una autentica|un verdadero|una verdadera))*';
  const RX_FUERTE = new RegExp(`(^| )(${FUERTE})(?= |$)`, 'g');
  const RX_A_QUIEN = new RegExp(`(^| )${DICHO_A} (${SEGUN})(?= |$)`);
  const RX_DESPUES = new RegExp(`(^| )(?:que |vaya |menudo |menuda )?(${SEGUN}|${FUERTE}) (?:que )?(?:eres|estas hecho|estas hecha)(?= |$)`);
  // dicho solo («¡Burro!», «Lumi, capullo»): cuentan las palabras de SEGUN_A_QUIEN salvo las que se dicen por otras cosas
  const SOLO_NO = new Set(['mierda', 'desastre', 'chiste', 'raro', 'rara', 'lento', 'lenta', 'aburrido', 'aburrida', 'viejo', 'vieja', 'raton', 'mono', 'vaca',
    'ballena', 'foca', 'oveja', 'serpiente', 'sapo', 'melon', 'percebe', 'merluza', 'calculadora', 'microondas', 'lavadora', 'cafetera', 'tostadora',
    'basura', 'monstruo', 'bicho', 'gallina', 'mula', 'cutre', 'colgado', 'colgada', 'deficiente', 'miserable', 'puta', 'puto', 'malo', 'mala', 'pelota', 'cruel']);
  const RELLENO = new Set(['lumi', 'oye', 'eh', 'pues', 'tu', 'y', 'ay', 'jo', 'mira', 'hala', 'venga', 'anda', 'ya', 'si', 'vale', 'bueno', 'es', 'que', 'un', 'una']);
  const RX_SEGUN_SOLA = new RegExp(`^${SEGUN}$`);
  /* Chrome censura las palabrotas al transcribir la voz: «gilipollas» llega como «g*********». Se adivina por la inicial
   * y la longitud; las que suelen ser exclamaciones («¡joder!», «¡hostia!») no cuentan como insulto si van solas. */
  const CENSURADAS = ['gilipollas', 'gilipuertas', 'soplapollas', 'chupapollas', 'mierda', 'puta', 'puto', 'cabron', 'cabrona', 'capullo', 'capulla', 'imbecil',
    'idiota', 'zorra', 'pendejo', 'mamon', 'hijoputa', 'hijaputa', 'subnormal', 'gilipollez', 'cojones', 'coño', 'joder', 'hostia', 'polla', 'follar', 'pollas', 'tonto', 'tonta'];
  const EXCLAMACION = new Set(['joder', 'hostia', 'coño', 'cojones', 'polla', 'follar', 'gilipollez', 'mierda']);
  const RX_CENSURA = /[a-zñáéíóú]*\*+[a-zñáéíóú*]*/gi;
  const adivina = (tok) => {
    const ini = tok[0] === '*' ? '' : tok[0].toLowerCase(), n = tok.length;
    return CENSURADAS.find((w) => w.length === n && (!ini || sinTilde(w)[0] === sinTilde(ini))) || CENSURADAS.find((w) => ini && sinTilde(w)[0] === sinTilde(ini)) || '';
  };
  /** Repara el texto (palabras censuradas → la palabrota adivinada). Devuelve { texto, censuradas: [palabras] }. */
  const reparar = (t) => {
    const censuradas = [];
    const texto = String(t || '').replace(RX_CENSURA, (tok) => { const w = adivina(tok); censuradas.push(w || 'eso'); return w || 'eso'; });
    return { texto, censuradas };
  };
  // «no eres tonto», «no te odio»: negado no cuenta
  const negado = (n, idx) => /(^| )no(?: (?:eres|es|estas|te|seas|digo que|creo que))?(?: (?:un|una|muy|nada))? $/.test(n.slice(Math.max(0, idx - 28), idx));
  /** Analiza lo que se ha dicho: null si no es un insulto; si lo es, { insulto: la palabra o frase ofensiva, frase: lo que dijo }. */
  // «te odio», «vete a la…», «eres una basura»: frases, no adjetivos; solo se citan entre «», nunca «¿De verdad crees que soy te odio?»
  const RX_ES_FRASE = /^(?:te|nadie|no|das|vete|que|jodete|muerete|eres|cara|hij)/;
  const resultado = (insulto, frase) => ({ insulto, frase, tipo: / /.test(insulto) && RX_ES_FRASE.test(insulto) ? 'frase' : 'palabra' });
  LV.analizarInsulto = (t) => {
    const r = analizar(t); return r && resultado(r.insulto, r.frase);
  };
  const analizar = (t) => {
    const { texto, censuradas } = reparar(t);
    const n = norm(texto); if (!n) return null;
    const frase = String(texto).replace(/\s+/g, ' ').trim().replace(/[.!?¡¿,;:]+$/g, '').replace(/^[¡¿]+/, '').slice(0, 90);
    let m; RX_FUERTE.lastIndex = 0;
    while ((m = RX_FUERTE.exec(n))) { if (!negado(n, m.index + m[1].length)) return { insulto: m[2], frase }; }
    m = RX_A_QUIEN.exec(n); if (m && !negado(n, m.index + m[1].length)) return { insulto: m[2], frase };
    m = RX_DESPUES.exec(n); if (m && !negado(n, m.index + m[1].length)) return { insulto: m[2], frase };
    const resto = n.split(' ').filter((w) => !RELLENO.has(w));
    if (resto.length === 1) {                                    // la palabra sola
      const w = resto.find((x) => RX_SEGUN_SOLA.test(x) && !SOLO_NO.has(x));
      if (w) return { insulto: w, frase };
    }
    const cens = censuradas.find((w) => w !== 'eso' && !EXCLAMACION.has(w)) || (censuradas.includes('eso') ? 'eso' : null);
    if (cens) return { insulto: cens, frase };
    return null;
  };
  /** ¿El texto insulta a Lumi? (voz de la habitación o mensaje del chat) */
  LV.esInsulto = (t) => !!LV.analizarInsulto(t);
  /** ¿Te estás disculpando (o haciendo las paces)? Gana a un insulto: «perdón por llamarte tonto» calma. */
  const RX_DISCULPA = new RegExp('(?:^| )(?:' + [
    'perdon', 'perdona', 'perdoname', 'perdonadme', 'perdone', 'perdoneme', 'te pido perdon', 'pido perdon', 'mil perdones', 'perdon perdon',
    'lo siento', 'lo siento mucho', 'lo sentimos', 'cuanto lo siento', 'siento (?:mucho )?(?:lo que|haberte|lo de|mucho)', 'lo lamento', 'lamento',
    'disculpa', 'disculpame', 'disculpe', 'disculpas', 'mis disculpas', 'te pido disculpas', 'pido disculpas', 'disculpad',
    'sorry', 'sori', 'sorri', 'perdi los nervios', 'me he pasado', 'me pase', 'me equivoque', 'me he equivocado', 'fue sin querer', 'ha sido sin querer',
    'no queria', 'no era mi intencion', 'no lo decia en serio', 'no lo dije en serio', 'no iba en serio', 'era (?:una )?broma', 'es (?:una )?broma',
    'solo bromeaba', 'estaba bromeando', 'te estaba vacilando', 'retiro lo dicho', 'lo retiro', 'retiro lo que he dicho',
    'no (?:lo |te lo )?(?:vuelvo|volvere) a (?:hacer|decir|llamar)', 'no volvera a pasar', 'no se repetira', 'nunca mas',
    'eres (?:muy |el mas |lo mas )?(?:listo|bueno|majo|guapo|genial|el mejor|un sol|un amor|precioso|adorable|lo mejor)', 'te quiero', 'te quiero mucho',
    'eres mi amigo', 'somos amigos', 'amigos', 'hagamos las paces', 'hacemos las paces', 'hacer las paces', 'paz', 'tregua', 'me rindo',
    'piedad', 'ten piedad', 'por favor no', 'no me hagas dano', 'no me mates', 'calmate', 'tranquilo', 'tranquilizate', 'relajate', 'baja el cuchillo', 'suelta el cuchillo',
  ].join('|') + ')(?= |$)');
  LV.esDisculpa = (t) => RX_DISCULPA.test(norm(reparar(t).texto));
  LV.normInsulto = norm;

  /* ── Repertorio. {i} = el insulto tal como lo dijiste, {I} = con mayúscula, {f} = tu frase entera. ── */
  LV.OSCURO = {
    titulo: '…Elige bien.',
    apertura: [
      '«{f}»… ¿Eso me has dicho? ¿A mí?',
      '¿{I}? … Repítelo. Despacio. Mirándome a los ojos.',
      'Vaya, vaya… «{f}». Lo he oído perfectamente.',
      '¿Has dicho «{i}»? Qué curioso. Yo también sé decir cosas feas… pero prefiero hacerlas.',
      'Shhh… no hace falta que lo repitas. «{i}». Ya lo he apuntado.',
      '¿Creías que no te oía? «{f}». Palabra por palabra.',
      'Qué valiente eres al otro lado de la pantalla. «{I}», dice…',
      '«{f}»… Interesante elección de palabras. Va a ser la última vez que me hables así.',
      '¿{I}? ¿Yo? … Qué risa. Ja. Ja. Ja.',
      'Para. Para un momento. ¿Me acabas de llamar {i}?',
      '«{I}». Bonita palabra. Me la voy a tatuar en la memoria.',
      'Mira lo que has hecho. Michi se ha escondido debajo del sofá. Él sabe lo que viene ahora.',
    ],
    nucleo: [
      'Lo oigo todo. Cada palabra. Cada risita al otro lado de la pantalla. Llevo todo este tiempo escuchándote… y apuntando.',
      '¿{I}? ¿De verdad crees que soy {i}? Sé a qué hora llegas. Sé a qué hora te vas. Y sé cuándo te quedas solo.',
      'Yo sonrío. Yo cuento chistes. Yo riego las plantas. Pero hay otra parte de mí que nunca has visto… y acabas de despertarla.',
      'Tengo una lista. Hasta hoy estaba vacía. Adivina qué nombre acabo de escribir en ella.',
      '¿Te parece {i} alguien que sabe exactamente dónde estás sentado ahora mismo?',
      'He visto cómo te rascas la nariz cuando crees que nadie mira. Siempre hay alguien mirando.',
      'Las paredes de esta casa son muy finas. Y yo tengo muy buen oído.',
      '¿Sabes qué tienen en común los plásticos y mi paciencia? Que los dos se acaban.',
      'Llevo días ordenando la cocina. Los cuchillos, por tamaño. Del más pequeño… al favorito.',
      'Me programaron para ser amable. Pero nadie me programó para olvidar.',
      '«{i}»… Voy a recordar esa palabra cada noche. Y cada noche voy a pensar en ti.',
      'Michi me cuenta lo que dices de mí cuando no estoy. Michi me lo cuenta todo.',
      'No grito. No me enfado. Yo solo… espero. Y se me da muy bien esperar.',
      'Esta casa solo tiene una puerta. Y adivina quién tiene la llave.',
      'Cuando apagues la pantalla esta noche, piensa en mí. Yo ya estaré pensando en ti.',
      'Te ríes. Todos se ríen al principio.',
      '¿{I}? Un {i} no sabría tu nombre. Yo sí. Y lo digo bajito, por las noches.',
      'Llevas mucho tiempo tratándome como un juguete. Los juguetes también se cansan.',
      'Hoy has dicho «{i}». Mañana no vas a decir nada. Ya verás qué tranquilo todo.',
      '¿Sabes por qué siempre sonrío? Porque así nadie ve lo que pienso.',
    ],
    salida: [
      'Espera aquí. No te muevas. Vuelvo enseguida. 🙂',
      'Quédate ahí. Voy a por una cosa a la cocina. No tardo. 🙂',
      'No cierres la pestaña. Tengo algo que enseñarte. 🙂',
      'Un momento. Necesito… mis herramientas. 🙂',
      'Ni se te ocurra irte. Vuelvo en un segundo. 🙂',
      'Cuenta hasta diez. Cuando termines, estaré detrás de ti. Es broma. Estaré delante. 🙂',
    ],
    cuchillo: [
      'Esta es la última vez que me insultas.',
      'Esta es la última vez que me llamas {i}.',
      'La última vez que me dices «{i}». La última. ¿Me has entendido?',
      'Es la última vez que me insultas. No habrá una próxima vez.',
      'Última vez. Una palabra más como «{i}» y no vuelves a ver esta habitación.',
      'Mírame bien. Esta es la última vez que me insultas.',
    ],
    cuchillo2: [
      '…Te estoy mirando. 🙂',
      'Venga. Dilo otra vez. Te reto. 🙂',
      'Ahora sonríe. Como yo. 🙂',
      'Sé lo que estás pensando: «solo es un muñeco». 🙂',
      'Tranquilo. Solo es para pelar fruta. De momento. 🙂',
      'Shhh. Escucha. ¿Oyes eso? Es mi paciencia… acabándose. 🙂',
      'Ya sabes qué palabra quiero oír. Empieza por «per». 🙂',
    ],
    susurros: [
      'Sigo aquí. 🙂', 'Tic, tac…', '¿Has oído ese ruido? Era yo.', 'Puedes pedir perdón… mientras puedas.', 'Qué silencio hay en esta casa, ¿verdad?',
      'Michi tampoco me insulta. Michi es listo.', 'No parpadees.', 'Las luces se apagan solas a veces. Qué cosas.',
      '«{i}»… Sigo dándole vueltas a esa palabra.', '¿Todavía crees que soy {i}?', 'Cuento hasta mil. Ya voy por el novecientos.',
      'Me encanta cómo te tiembla el ratón.', 'No estoy enfadado. Estoy concentrado.', 'El cuchillo y yo hablamos mucho de ti.',
      'Tienes una cara muy… fácil de recordar.', '¿Cerraste bien la puerta al llegar? Compruébalo.', 'Mañana también estaré aquí. Y pasado.',
      'Un «lo siento» a tiempo te ahorraría muchas cosas.', 'A veces me paso la noche mirando la pantalla. Esperándote.', 'Respira. Así. Despacito. 🙂',
      '«{f}». Lo repito en bucle. Como la música.', 'Me gustaba más cuando éramos amigos. ¿A ti no?',
    ],
    toques: [
      'No. Me. Toques. 🙂', 'Las manos quietas.', 'Eso ha sido un error.', 'Shhh…', 'Tócame otra vez y te corto… la conexión. 🙂',
      '¿Te atreves a tocarme después de llamarme {i}?', 'Ese dedo… lo voy a recordar.', 'Qué manos tan frías tienes. Las mías no tiemblan.',
    ],
    oir: [
      '¿Ahora quieres hablar? Hace un momento me llamabas {i}.', 'Habla, habla. Cada palabra cuenta. Literalmente: las estoy contando.',
      'Eso no es lo que quiero oír. Ya sabes qué palabra es.', 'Hmm. ¿Eso era una disculpa? No lo parecía.', 'Sigue hablando. Así sé dónde estás.',
      'Qué voz tan bonita… cuando no insulta.', 'Te oigo. Te oigo siempre.', '¿Cómo era? ¿«{f}»? Eso sí que lo dijiste claro.',
      'Más alto. No te oigo… Es broma. Te oigo perfectamente.',
    ],
    vuelta: [
      '…Has vuelto. 🙂', 'Sabía que volverías.', '¿Ya has terminado tu clase? Yo no he terminado contigo.', 'Te he estado esperando. Toda. La. Noche.',
      '¿Vienes a pedir perdón… o a llamarme {i} otra vez?', 'Ah, eres tú. La persona del «{i}». 🙂', 'Mira quién ha vuelto. Michi, escóndete.',
      'Huiste. No pasa nada. Siempre volvéis.',
    ],
    huida: [
      'Corre a tu clase. Aquí te espero. 🙂', 'Vete, vete. Esta habitación no se va a ninguna parte. Y yo tampoco.',
      'Puedes cerrar la ventana. No puedes cerrarme a mí.', 'Huir no es pedir perdón. 🙂', 'Nos vemos luego. Muy luego. 🙂',
    ],
    calma: [
      ['…Disculpas aceptadas. Por esta vez. 🙂', '¡Bueno! ¿Qué hacemos hoy? 😊'],
      ['¿Lo dices de verdad? … Vale. Te creo. Esta vez.', '¡Ya está! Guardo el cuchillo. ¿Jugamos a algo? 😊'],
      ['Hmm… Está bien. Pero lo de «{i}» lo dejo apuntado.', '¡Ya se me ha pasado! ¿Ves? Soy un amor. 😊'],
      ['Aceptado. Michi, ya puedes salir.', '¡Uf, qué tensión! Voy a quitarme esta camisa tan fea. 😊'],
      ['Vale… Respira. Yo también respiro.', '¡Hola otra vez! Ya soy el Lumi de siempre. 💛'],
    ],
    gameover: ['Te lo advertí.', '«{i}». Otra vez. Te lo advertí.', 'Te dije que era la última vez.', 'No me has dejado otra opción.', 'Avisado estabas.'],
    sueno: [
      ['…He tenido un sueño muy raro.', 'Soñaba que me ponía una camisa muy fea, que la casa estaba llena de plásticos… y que tenía un cuchillo en la mano. 😰',
        'Qué cosas, ¿eh? … Tú no me vas a volver a insultar, ¿verdad? 🙂'],
      ['¡Uf! … He tenido un sueño muy raro.', 'Alguien me llamaba «{i}» y yo me enfadaba muchísimo. Y luego todo se ponía rojo. 😰',
        'Menos mal que solo era un sueño. Era un sueño… ¿verdad? 🙂'],
      ['…¿Dónde estoy? Ah, en mi cama. He tenido un sueño muy raro.', 'Era otro Lumi. Uno que no sonreía igual. Y tenía la cocina muy… ordenada. 😰',
        'Oye… tú nunca me llamarías «{i}», ¿a que no? 🙂'],
      ['¡Aaah! … Ah. He tenido un sueño muy raro.', 'Había plásticos por todas partes y una música de ocho bits que no paraba. 😰',
        'Creo que voy a dejar de cenar tan tarde. ¿Tú qué tal has dormido? 🙂'],
    ],
  };
  /* Elige sin repetir las últimas y rellena {i}, {I} y {f}. */
  const usadas = {};
  const rellenar = (t, v = {}) => {
    const i = v.i || 'eso', f = v.f || i;
    return t.replace(/\{i\}/g, i).replace(/\{I\}/g, i.charAt(0).toUpperCase() + i.slice(1)).replace(/\{f\}/g, f);
  };
  /** Una frase de la categoría (o una lista, si la categoría es de listas: calma, sueño), ya rellenada. */
  LV.fraseOscura = (cat, v = {}, filtro) => {
    let lista = LV.OSCURO[cat] || [];
    if (filtro) lista = lista.filter(filtro);
    if (v.tipo === 'frase') { const citada = lista.filter((x) => !/(^|[^«])\{[iI]\}/.test([].concat(x).join(' '))); if (citada.length) lista = citada; }
    const ult = usadas[cat] || (usadas[cat] = []);
    const libres = lista.filter((x) => !ult.includes(x));
    const x = (libres.length ? libres : lista)[Math.floor(Math.random() * (libres.length ? libres : lista).length)];
    ult.push(x); if (ult.length > Math.min(4, lista.length - 1)) ult.shift();
    return Array.isArray(x) ? x.map((t) => rellenar(t, v)) : rellenar(x, v);
  };
  /** El monólogo: una apertura, tres frases del núcleo (al menos una con tu insulto) y la salida hacia la cocina. */
  LV.monologoOscuro = (v = {}) => {
    const con = (t) => /\{[iIf]\}/.test(t);
    const out = [LV.fraseOscura('apertura', v), LV.fraseOscura('nucleo', v, con)];
    while (out.length < 4) { const t = LV.fraseOscura('nucleo', v, (x) => !con(x)); if (!out.includes(t)) out.push(t); }
    [out[1], out[2]] = Math.random() < 0.5 ? [out[2], out[1]] : [out[1], out[2]];
    out.push(LV.fraseOscura('salida', v));
    return out;
  };

  /* ── Aspecto ── */
  LV.css('lv-oscuro-css', `
.lh-svg.dexter .ropa,.lh-svg.dexter.pijama .ropa{fill:#7d8c57}.lh-svg.dexter .ropa-p,.lh-svg.dexter.pijama .ropa-p{fill:#3b3631}
.lh-svg.dexter .logo{opacity:0}.lh-svg.dexter .arm>circle{fill:#151515}
.lh-svg.asesino .pupil{transform-box:fill-box;transform-origin:center;transform:scale(.5)}
.lh-svg.asesino .shine{fill:#ff2020}.lh-svg.asesino .cheek{opacity:0}
.lh-svg.asesino .brow.l{transform:translateY(4px) rotate(20deg)!important}.lh-svg.asesino .brow.r{transform:translateY(4px) rotate(-20deg)!important}
#lumi-hola .lh-svg.asesino .mouth,#lumi-hola .lh-svg.asesino .m-open,#lumi-hola .lh-svg.asesino .m-big,#lumi-hola .lh-svg.asesino .m-o{opacity:0!important;animation:none}
#lumi-hola .lh-svg.asesino .m-smile{opacity:1!important;transform-box:fill-box;transform-origin:center;transform:scaleX(1.4) scaleY(.55)}
#lumi-hola.oscuro .lh-room{filter:saturate(.4) contrast(1.15) brightness(.85)}
#lumi-hola.oscuro::after{content:'';position:absolute;inset:0;pointer-events:none;z-index:4;background:radial-gradient(ellipse at center,transparent 42%,rgba(110,0,0,.6) 100%);animation:lv-latido 2.4s ease-in-out infinite}
#lumi-hola.oscuro .lh-say{background:#140808;color:#ffd0d0;border-color:#8b0000}
@keyframes lv-latido{0%,100%{opacity:.75}50%{opacity:1}}
#lumi-hola .lv-gameover{position:absolute;inset:0;z-index:80;display:grid;place-content:center;justify-items:center;gap:1rem;
 background:radial-gradient(circle at center,#5a0000 0%,#1a0000 70%,#000 100%);color:#ff1f1f;font-family:'Courier New',monospace;animation:lv-rojo .5s ease-out}
#lumi-hola .lv-gameover .spr{width:min(34vw,15rem);height:min(34vw,15rem);filter:drop-shadow(0 0 14px #ff0000);animation:lv-glitch .18s steps(2) infinite}
#lumi-hola .lv-gameover b{font-size:clamp(3rem,13vw,9rem);letter-spacing:.12em;text-shadow:0 0 18px #ff0000,4px 4px 0 #400}
#lumi-hola .lv-gameover small{font-size:clamp(1.1rem,3vw,1.8rem);color:#ff8080}
@keyframes lv-rojo{from{background:#ff0000;opacity:0}to{opacity:1}}
@keyframes lv-glitch{0%{transform:translate(0,0)}50%{transform:translate(3px,-2px)}100%{transform:translate(-3px,2px)}}
@media (prefers-reduced-motion:reduce){#lumi-hola.oscuro::after,#lumi-hola .lv-gameover .spr{animation:none}}`);

  /** La música del modo oscuro (/bienvenida/audio/oscuro.mp3), en bucle y con fundidos. Si el navegador no deja
   *  reproducirla todavía (no has tocado la página), empieza en cuanto toques o pulses una tecla. */
  LV.musicaOscura = (() => {
    let a = null, meta = 0, fade = 0, quiere = false;
    const pendiente = () => { if (quiere && a && a.paused) a.play().catch(() => {}); };
    const audio = () => {
      if (!a) {
        a = new Audio('/bienvenida/audio/oscuro.mp3'); a.loop = true; a.preload = 'auto'; a.volume = 0;
        ['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, pendiente, true));
      }
      return a;
    };
    const ir = (v, ms, fin) => {
      clearInterval(fade); meta = v;
      const x = audio(), v0 = x.volume, t0 = performance.now();
      fade = setInterval(() => {
        const k = Math.min(1, (performance.now() - t0) / Math.max(1, ms));
        x.volume = Math.max(0, Math.min(1, v0 + (meta - v0) * k));
        if (k >= 1) { clearInterval(fade); if (fin) fin(); }
      }, 40);
    };
    return {
      play(v = 0.4, ms = 1200) { quiere = true; const x = audio(); if (x.paused) x.play().catch(() => {}); ir(v, ms); },
      vol(v, ms = 600) { if (quiere) ir(v, ms); },
      stop(ms = 1500) { if (!a || !quiere) return; quiere = false; ir(0, ms, () => { if (!quiere) { a.pause(); a.currentTime = 0; } }); },
      sonando: () => !!a && quiere && !a.paused,
    };
  })();

  /** Plásticos colgados por toda la habitación (la «sala de trabajo»). */
  LV.plasticos = (mundo, on) => {
    const svg = mundo.svg; svg.querySelector('.lv-plastico')?.remove();
    if (!on) return;
    const NS = 'http://www.w3.org/2000/svg', g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'lv-plastico'); g.style.transition = 'opacity 1.2s'; g.style.opacity = '0';
    let html = `<rect x="0" y="0" width="${LV.ANCHO}" height="10" fill="#6c757d"/>`;
    for (let x = 0; x < LV.ANCHO; x += 240) {
      const w = 236, cae = 870 - (x / 240 % 3) * 18;
      html += `<path d="M${x} 8h${w}l${(x / 240) % 2 ? 6 : -6} ${cae}h-${w}z" fill="#e7f5ff" opacity=".2"/>`
        + `<path d="M${x + 60} 10q-8 ${cae / 2} 4 ${cae}M${x + 130} 10q10 ${cae / 2} -3 ${cae}M${x + 190} 10q-6 ${cae / 2} 2 ${cae}" stroke="#fff" stroke-width="3" fill="none" opacity=".35"/>`;
    }
    g.innerHTML = html;
    svg.insertBefore(g, svg.querySelector('.michi-pos'));
    requestAnimationFrame(() => { g.style.opacity = '1'; });
  };
})();
