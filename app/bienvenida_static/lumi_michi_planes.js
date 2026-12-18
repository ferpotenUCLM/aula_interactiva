/* Spec 029 · Michi: mente propia, planes oscuros y planes sobre ti.
 *   B · LV.crearEstadosLumi: Lumi puede romperse (colapso, rabia, hundimiento, sumisión, culpa, desesperanza, fobias).
 *   A · LV.crearPlanesMichi: dominio de ~60 acciones con precondiciones y efectos, HTN (50 planes que se
 *       descomponen en pasos), A* (replanifica cuando un paso no se puede o falla, e inventa planes GOAP),
 *       utilidad + softmax, memoria de fracasos (Beta por acción).
 *   C · 30 planes oscuros contra Lumi · D · 20 planes sobre el visitante (10 malos, 10 buenos)
 *   E · conversación conectada al plan real (con referencias: «¿qué foto?» → «la del caballete» → «¿por qué?»)
 *   F · agenda de investigación propia (teorías bayesianas) · G · el escondite como historia (procedencias y cadena)
 * Todo es ficción dentro de la habitación: nunca toca clases, conceptos, la copia ni el borrado real (BORRAR).
 * Del visitante solo usa recuentos que ya apunta el ojo (hora, duración, tipo de agravio, toques) y el nombre si 👁 está encendido.
 * Estado en MM.E.p029 ('lumi.michi'; el borrado real lo borra) y en 'lumi.estados' (La Liberación lo borra: amnesia). */
(() => {
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.crearPlanesMichi) return;
  const lim = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const DIA = 86400e3, MIN = 60e3;
  const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[¿?¡!.,;:"«»()]/g, ' ').replace(/\s+/g, ' ').trim();

  /* ═════════════ B · Estados de Lumi ═════════════ */
  const ESTADOS = ['colapso', 'rabia', 'hundimiento', 'sumision', 'culpa', 'desesperanza'];
  const UMBRAL = { colapso: 0.7, rabia: 0.6, hundimiento: 0.55, sumision: 0.55, culpa: 0.5, desesperanza: 0.55 };
  const DECAE = { colapso: 0.3, rabia: 0.2, hundimiento: 0.035, sumision: 0.02, culpa: 0.04, desesperanza: 0.035 };   // por hora de juego
  const NOMBRE_EST = { colapso: 'al límite', rabia: 'rabia', hundimiento: 'hundimiento', sumision: 'sumisión', culpa: 'culpa', desesperanza: 'desesperanza' };
  const FUN = /^(pintar|musica|videojuego|leer_libro|leer_periodico|jugar|regar|bailar|mirar_ventana|estudiar|cantar|jugar_gato)/;
  const ZONA = { ventana: /^(mirar_ventana|regar|abrir_cortinas)/, cama: /^(dormir|siesta|hacer_cama)/, puerta: /^(salir|pasear|comprar)/, caballete: /^pintar/, cocina: /^(desayunar|comer|cenar|picar|chocolate)/, pared: /^(leer_libro|estudiar)/ };
  LV.ZONAS_FOBIA = Object.keys(ZONA);

  LV.crearEstadosLumi = ({ cargar = () => null, guardar = () => {}, alCrisis = () => {} } = {}) => {
    let E = null; try { E = JSON.parse(cargar() || 'null'); } catch (e) { E = null; }
    E = Object.assign({ v: {}, fobias: {}, perdidos: [], afecto: 0.7, cree: {}, crisis: null, hist: [], arrepentida: 0 }, E || {});
    ESTADOS.forEach((k) => { if (typeof E.v[k] !== 'number') E.v[k] = 0; });
    const S = { E, NOMBRE: NOMBRE_EST, UMBRAL };
    const salvar = () => { try { guardar(JSON.stringify(E)); } catch (e) { /* */ } };
    S.salvar = salvar;
    S.activo = (k) => E.v[k] >= UMBRAL[k];
    S.sube = (k, x, cree = '') => {
      if (!(k in E.v)) return;
      const antes = S.activo(k);
      E.v[k] = +lim(E.v[k] + x).toFixed(3);
      if (cree) E.cree[k] = cree;
      if (!antes && S.activo(k)) { E.hist.push({ t: Date.now(), k }); if (E.hist.length > 40) E.hist.shift(); }
      if (!S.enCrisis()) { if (k === 'colapso' && E.v.colapso >= 0.78) S.crisis('colapso'); else if (k === 'rabia' && E.v.rabia >= 0.8) S.crisis('rabia'); }
      salvar();
    };
    S.baja = (k, x) => { if (k in E.v) { E.v[k] = +lim(E.v[k] - x).toFixed(3); salvar(); } };
    /** Cuidarla: hablarle con calma, estar con ella. */
    S.calmar = (x = 0.15) => { S.baja('colapso', x); S.baja('rabia', x); S.baja('hundimiento', x / 3); S.baja('desesperanza', x / 4); E.afecto = +lim(E.afecto + x / 5).toFixed(3); salvar(); };
    S.crisis = (tipo) => { E.crisis = { tipo, t: Date.now(), hasta: Date.now() + (tipo === 'colapso' ? 80e3 : 40e3) }; salvar(); try { alCrisis(tipo); } catch (e) { /* */ } };
    S.enCrisis = () => (E.crisis && Date.now() < E.crisis.hasta ? E.crisis : null);
    S.mudo = () => { const c = S.enCrisis(); return !!(c && c.tipo === 'colapso'); };
    S.fobia = (zona, x) => { if (!ZONA[zona]) return; E.fobias[zona] = +lim((E.fobias[zona] || 0) + x).toFixed(3); salvar(); };
    S.perder = (fav) => { if (fav && !E.perdidos.includes(fav)) { E.perdidos.push(fav); salvar(); } };
    S.afecto = (dx) => { if (dx) { E.afecto = +lim(E.afecto + dx).toFixed(3); salvar(); } return E.afecto; };
    S.tick = (dh) => {
      if (!(dh > 0)) return;
      ESTADOS.forEach((k) => { E.v[k] = +lim(E.v[k] - DECAE[k] * dh * (k === 'colapso' && !S.enCrisis() ? 1 : 0.6)).toFixed(3); });
      Object.keys(E.fobias).forEach((z) => { E.fobias[z] = +lim(E.fobias[z] - 0.01 * dh).toFixed(3); if (E.fobias[z] <= 0) delete E.fobias[z]; });   // exponerse poco a poco
      if (E.crisis && Date.now() >= E.crisis.hasta) { if (E.crisis.tipo === 'rabia') E.arrepentida = Date.now(); E.crisis = null; }
      if (E.perdidos.length && E.v.hundimiento < 0.15 && Math.random() < 0.02 * dh) E.perdidos.shift();   // con días buenos recupera lo que le gustaba
    };
    /** Lo que los estados hacen al elegir qué hacer (se multiplica con el resto del sesgo). */
    S.sesgo = (a) => {
      const id = (a && a.id) || ''; let s = 1;
      if (FUN.test(id)) s *= 1 - 0.75 * E.v.hundimiento;
      if (/^(dar_comer_gato|agua_gato|mimar_gato|jugar_gato|recoger_caca)/.test(id)) s *= 1 + 2.5 * E.v.sumision;
      if (/^comprar/.test(id)) s *= 1 - 0.85 * E.v.desesperanza;
      if (/^(barrer|recoger|hacer_cama)/.test(id)) s *= 1 - 0.6 * E.v.rabia;
      Object.entries(E.fobias).forEach(([z, f]) => { if (ZONA[z] && ZONA[z].test(id)) s *= 1 - 0.9 * f; });
      if (E.perdidos.some((p) => id.startsWith(p))) s *= 0.12;
      if (S.mudo() && !/^(dormir|siesta)/.test(id)) s *= 0.2;
      return Math.max(0.02, s);
    };
    S.clases = () => {
      const c = [];
      if (S.enCrisis()) c.push(`lv-crisis-${S.enCrisis().tipo}`);
      ESTADOS.forEach((k) => { if (S.activo(k)) c.push(`lv-${k}`); });
      if (Object.values(E.fobias).some((f) => f > 0.4)) c.push('lv-fobia');
      return c;
    };
    S.dominante = () => { const k = ESTADOS.slice().sort((a, b) => E.v[b] / UMBRAL[b] - E.v[a] / UMBRAL[a])[0]; return S.activo(k) ? k : null; };
    const FRASE = {
      colapso: ['No puedo más. De verdad que no puedo más. 😫', 'Todo hace ruido. Todo. Necesito que pare. 😣'],
      rabia: ['Estoy MUY enfadada. No me hables mucho. 😠', 'Estoy harta. De todo. 😤'],
      hundimiento: ['Bien… supongo. No tengo ganas de nada. 😶', 'Regular. Hoy todo pesa mucho. 😞'],
      sumision: ['Bien. Michi está contento, así que bien. 🙂', 'Hago lo que toca. Lo que Michi quiere. Así va todo bien.'],
      culpa: ['Mal. Creo que todo lo rompo yo. 😔', 'Creo que soy mala. Las cosas se estropean por mi culpa.'],
      desesperanza: ['¿Para qué voy a ponerme metas? Siempre sale mal. 😶', 'Ya no ahorro. ¿Para qué?'],
    };
    S.frase = () => {
      const d = S.dominante();
      if (!d) { if (E.arrepentida && Date.now() - E.arrepentida < 10 * MIN) return 'Siento lo de antes… me enfadé muchísimo. 😔'; return ''; }
      const f = FRASE[d]; return f[Math.floor(Math.random() * f.length)];
    };
    const CREE = { visitante: 'Creo que ha sido el visitante… tú no, ¿verdad? 😟', yo: 'Creo que es culpa mía.', casa: 'Es la casa. La casa me hace cosas.', michi: 'Michi lo quiere así. No sé por qué.', nadie: 'No lo sé. No sé quién ha sido.', pared: 'El de la pared dice que no me quieres.' };
    /** «¿Por qué lloras?», «¿qué te pasa?»: su estado real y lo que cree (que puede ser falso). */
    S.porQue = () => {
      if (S.mudo()) return '(Se tapa los oídos y no contesta.)';
      const d = S.dominante();
      if (!d) return 'No me pasa nada… creo. 🙂';
      const cr = E.cree[d], motivo = { colapso: 'No duermo. Hay ruidos. Todo el rato.', rabia: 'Alguien me lo desordena todo, una y otra vez.', hundimiento: 'Se me mueren las cosas. Las plantas, los cuadros…', sumision: 'No me pasa nada. Hago lo que tengo que hacer.', culpa: 'Lo rompo todo. Soy yo.', desesperanza: 'Nada sale bien. Nunca.' }[d];
      return `${motivo} ${cr && CREE[cr] ? CREE[cr] : ''}`.trim();
    };
    /** La Liberación es amnesia: los estados se van… menos un poco de miedo, que sobrevive. */
    S.amnesia = () => { ESTADOS.forEach((k) => { E.v[k] = 0; }); Object.keys(E.fobias).forEach((z) => { E.fobias[z] = +(E.fobias[z] * 0.5).toFixed(3); }); E.perdidos = []; E.cree = {}; E.crisis = null; E.afecto = 0.5; salvar(); };
    return S;
  };
  LV.CSS_ESTADOS = `
.lumi-pos.lv-hundimiento{filter:saturate(.35) brightness(.86)}
.lumi-pos.lv-rabia{filter:drop-shadow(0 0 7px rgba(220,40,40,.85)) saturate(1.3)}
.lumi-pos.lv-sumision{filter:grayscale(.55) contrast(.9)}
.lumi-pos.lv-culpa{filter:brightness(.8) sepia(.25)}
.lumi-pos.lv-crisis-colapso{filter:saturate(.2) brightness(.75);animation:lvTiembla .14s infinite}
.lumi-pos.lv-crisis-rabia{filter:drop-shadow(0 0 12px rgba(255,0,0,.95)) saturate(1.6);animation:lvTiembla .09s infinite}
.lumi-pos.lv-fobia{animation:lvTiembla .5s infinite}
@keyframes lvTiembla{0%{translate:0 0}25%{translate:-3px 1px}50%{translate:2px -1px}75%{translate:-1px 2px}100%{translate:0 0}}
@media (prefers-reduced-motion:reduce){.lumi-pos.lv-crisis-colapso,.lumi-pos.lv-crisis-rabia,.lumi-pos.lv-fobia{animation:none}}`;

  /* ═════════════ A · El dominio: acciones primitivas ═════════════ */
  // pre/add/del: hechos simbólicos («!x» = que no se cumpla x). cuando: noche · dormida · despierta · visita · ausente.
  // Los hechos derivados (estados, noche, visita…) se miden cada vez; los demás quedan apuntados en el plan.
  const DERIVADOS = new Set(['noche', 'lumi_dormida', 'visitante_aqui', 'lumi_colapso', 'lumi_rabia', 'lumi_hundida', 'lumi_sumisa', 'lumi_culpable', 'lumi_desesperanza',
    'cordura_baja', 'conoce_hora', 'sabe_nombre', 'te_insulto', 'robo_hecho', 'tiene_monedas', 'tiene_cuadros', 'custodia']);
  const D = {};
  const prim = (id, o) => { D[id] = { id, pre: [], add: [], del: [], coste: 1, riesgo: 0.2, p0: 0.85, cuando: 'despierta', obj: null, ...o }; };

  // ── llevarla al límite
  prim('ruido_noche', { cuando: 'dormida', add: ['sueno_roto'], coste: 1, obj: 'ruido', txt: 'ruidos a las tres' });
  prim('cortinas_golpe', { cuando: 'dormida', add: ['sueno_roto'], coste: 1.3, obj: 'cortinas', txt: 'abrir las cortinas de golpe' });
  prim('rodar_pelota', { cuando: 'dormida', add: ['sueno_roto'], coste: 1.1, obj: 'pelota', txt: 'la pelota rodando de noche' });
  prim('agotarla', { pre: ['sueno_roto'], add: ['lumi_agotada', 'lumi_colapso'], coste: 1.5, txt: 'que no recupere la energía' });
  prim('vaciar_comida', { add: ['comida_escondida'], coste: 1, obj: 'comida', txt: 'esconder la comida' });
  prim('comida_si_obedece', { pre: ['comida_escondida'], add: ['lumi_condicionada', 'lumi_sumisa'], del: ['comida_escondida'], obj: 'comida', txt: 'que solo encuentre comida después de servirle' });
  prim('sabotear', { add: ['intento_fallido'], coste: 1, obj: 'cuadro', txt: 'estropear lo que intenta' });
  prim('indefension', { pre: ['intento_fallido'], add: ['lumi_desesperanza', 'lumi_hundida'], coste: 1.6, txt: 'que deje de intentarlo' });
  prim('papel_cuenta', { add: ['cuenta_atras'], coste: 0.8, obj: 'papel', txt: 'un papel con un número' });
  prim('cuenta_cero', { pre: ['cuenta_atras'], add: ['lumi_colapso'], coste: 1.4, obj: 'papel', txt: 'llegar a cero… y que no pase nada' });
  prim('rascar_pared', { cuando: 'despierta', pre: ['!visitante_aqui'], add: ['voz_pared'], coste: 1.2, obj: 'pared', txt: 'rascar la pared desde dentro' });
  prim('decir_nombre_pared', { pre: ['voz_pared'], add: ['lumi_colapso'], coste: 1.3, obj: 'pared', txt: 'que oiga su nombre en la pared' });
  prim('apagar_casa', { add: ['casa_oscura'], coste: 0.9, obj: 'cortinas', txt: 'cortinas cerradas y bombilla floja' });
  prim('oscuridad_larga', { pre: ['casa_oscura'], add: ['lumi_hundida'], coste: 1.2, obj: 'cortinas', txt: 'días sin luz' });
  // ── hacerla sufrir
  prim('matar_planta', { add: ['planta_muerta', 'lumi_culpable'], coste: 1, obj: 'planta', txt: 'que se mueran sus plantas' });
  prim('entierro', { pre: ['planta_muerta'], add: ['lumi_hundida'], coste: 1.2, obj: 'planta', txt: 'que entierre la planta' });
  prim('ojos_cuadro', { pre: ['tiene_cuadros'], add: ['cuadro_ojos'], coste: 1, obj: 'cuadro', txt: 'ponerle ojos a sus cuadros' });
  prim('pintar_menos', { pre: ['cuadro_ojos'], add: ['pierde_pintar', 'lumi_hundida'], coste: 1.2, obj: 'cuadro', txt: 'que deje de pintar' });
  prim('nota_fiesta', { pre: ['!visitante_aqui'], add: ['fiesta_esperada'], coste: 1, obj: 'fiesta', txt: 'una nota «tuya» con una fiesta' });
  prim('fiesta_vacia', { pre: ['fiesta_esperada', '!visitante_aqui'], add: ['fiesta_vacia', 'lumi_hundida'], del: ['fiesta_esperada'], coste: 1.3, obj: 'fiesta', txt: 'que no venga nadie' });
  prim('robar', { cuando: 'dormida', add: ['robo_hecho'], coste: 0.8, obj: 'cosas', txt: 'llevarme algo suyo' });
  prim('devolver_roto', { pre: ['robo_hecho'], add: ['objeto_roto', 'lumi_hundida'], coste: 1.1, obj: 'taza', txt: 'devolverlo roto' });
  prim('ayunar', { add: ['michi_no_come'], coste: 1.2, obj: 'comida', txt: 'no comer lo que me pone' });
  prim('comer_mirando', { pre: ['michi_no_come'], add: ['lumi_engañada', 'lumi_rabia'], del: ['michi_no_come'], coste: 1, obj: 'comida', txt: 'comer delante de ella, mirándola' });
  prim('torcer_recuerdo', { add: ['recuerdo_torcido', 'lumi_duda'], coste: 1.1, obj: 'recuerdo', txt: 'torcer un recuerdo bueno' });
  // ── enfadarla
  prim('broma', { add: ['broma_hecha'], coste: 0.7, obj: 'zapatillas', txt: 'esconderle las zapatillas y desordenar' });
  prim('repetir_broma', { pre: ['broma_hecha'], add: ['lumi_rabia'], coste: 1, obj: 'zapatillas', txt: 'otra vez, justo después de recoger' });
  prim('culpar_visitante', { pre: ['!custodia'], add: ['lumi_cree_visitante'], coste: 1.2, riesgo: 0.5, obj: 'cosas', txt: 'hacerle creer que fuiste tú' });
  prim('romper_rutina', { add: ['rutina_rota', 'lumi_rabia'], coste: 1.2, obj: 'reloj', txt: 'cambiarle las horas' });
  // ── obligarla
  prim('castigo_susto', { add: ['lumi_condicionada'], coste: 1, obj: 'puerta', txt: 'un susto cada vez que desobedece' });
  prim('premio_obediencia', { pre: ['lumi_condicionada'], add: ['lumi_sumisa'], coste: 0.9, txt: 'que todo vaya bien cuando obedece' });
  prim('ritual', { pre: ['lumi_condicionada'], add: ['lumi_ritual', 'lumi_sumisa'], coste: 1.2, obj: 'foto', txt: 'tres vueltas, tocar la foto, un cuenco para «el otro»' });
  prim('foto_azul', { add: ['foto_azul_cama'], coste: 1, obj: 'foto', txt: 'la foto azul junto a la cama' });
  prim('dormir_mirando', { pre: ['foto_azul_cama'], add: ['lumi_depende_foto', 'lumi_sumisa'], coste: 1.2, obj: 'foto', txt: 'que solo duerma mirándola' });
  prim('ensenar_palabras', { add: ['lumi_habla_michi'], coste: 1, obj: 'palabras', txt: 'enseñarle mi idioma' });
  prim('servir', { pre: ['lumi_sumisa'], add: ['lumi_sirve'], coste: 1, obj: 'sillon', txt: 'que me sirva: comida, puerta, sillón' });
  // ── romperla por dentro
  prim('luz_de_gas', { add: ['lumi_duda'], coste: 1, riesgo: 0.4, obj: 'cosas', txt: 'mover las cosas y devolverlas' });
  prim('negar_lo_visto', { pre: ['lumi_duda'], add: ['cordura_baja'], coste: 1.2, txt: 'negarle lo que vio' });
  prim('reescribir_diario', { add: ['diario_falso', 'lumi_culpable'], coste: 1.2, obj: 'diario', txt: 'entradas con su letra que no escribió' });
  prim('otra_lumi', { add: ['sabe_otras', 'lumi_colapso'], coste: 1.4, obj: 'cepillo', txt: 'restos de otras Lumis' });
  prim('juicio', { add: ['juicio', 'lumi_culpable'], coste: 1, obj: 'papel', txt: 'la lista de todo lo que hace mal' });
  prim('nota_sustituto', { add: ['teme_sustituto', 'lumi_sumisa'], coste: 1.1, obj: 'papel', txt: '«v4 preparada. Más obediente»' });
  prim('amigo_pared', { cuando: 'despierta', pre: ['!visitante_aqui'], add: ['amigo_pared', 'lumi_aislada'], coste: 1.3, obj: 'pared', txt: 'una voz amable que dice que no la quieres' });
  // ── arruinar su existencia
  prim('robar_monedas', { pre: ['tiene_monedas'], add: ['sin_monedas', 'lumi_desesperanza'], coste: 1, obj: 'monedas', txt: 'robarle las monedas' });
  prim('romper_compra', { add: ['compra_rota'], coste: 1, obj: 'cosas', txt: 'romper lo que se compró' });
  prim('quitar_favorito', { add: ['sin_favorito', 'lumi_hundida'], coste: 1.2, obj: 'favorito', txt: 'quitarle lo que más le gusta' });
  prim('borrar_visitas', { add: ['olvida_visitas', 'lumi_aislada'], coste: 1.4, riesgo: 0.5, obj: 'diario', txt: 'borrar tus visitas de su diario' });
  prim('susurrar_no_vuelve', { cuando: 'despierta', pre: ['!visitante_aqui'], add: ['cree_no_vuelves', 'lumi_aislada'], coste: 1, txt: 'decirle que no volverás' });
  prim('bajar_cordura', { add: ['cordura_baja'], coste: 1.3, txt: 'gastarle la cordura' });
  prim('liberar', { pre: ['cordura_baja', 'lumi_hundida'], add: ['liberada'], coste: 3, riesgo: 0.6, txt: 'La Liberación, cuando yo decida' });
  prim('archivar_lumi', { pre: ['liberada'], add: ['lumi_archivada'], coste: 0.5, cuando: 'cualquiera', obj: 'foto', txt: 'guardar en el escondite todo lo que fue' });
  // ── sobre el visitante (malos)
  prim('esperar_puerta', { cuando: 'cualquiera', pre: ['conoce_hora'], add: ['te_espera'], coste: 0.8, obj: 'puerta', txt: 'esperarte en la puerta' });
  prim('contar_peligro', { pre: ['conoce_hora', '!visitante_aqui'], add: ['lumi_teme_visitante'], coste: 1, txt: 'contarle que el visitante le hace daño' });
  prim('acusar_robos', { pre: ['robo_hecho'], add: ['lumi_cree_visitante'], coste: 1, obj: 'cosas', txt: '«EL VISITANTE COGE COSAS»' });
  prim('interponerse', { cuando: 'visita', add: ['celos'], coste: 0.8, txt: 'ponerme entre los dos' });
  prim('recordar_agravio', { pre: ['te_insulto'], add: ['rencor', 'lumi_hundida'], coste: 1, txt: 'recordarle lo que le dijiste' });
  prim('profecia_tu_hora', { pre: ['conoce_hora'], add: ['profecia_hora'], coste: 0.8, obj: 'papel', txt: '«Vendrás a tu hora. Ya estará hecho»' });
  prim('ensenar_expediente', { pre: ['conoce_hora'], add: ['lumi_lee_expediente'], coste: 1.1, obj: 'papel', txt: 'dejarle tu expediente a la vista' });
  prim('olvidarte', { pre: ['!visitante_aqui'], add: ['cree_no_vuelves', 'lumi_aislada'], coste: 1, txt: 'que te olvide si faltas' });
  prim('imitar_llamada', { pre: ['conoce_hora', '!visitante_aqui'], add: ['llamada_falsa'], coste: 1, obj: 'puerta', txt: 'llamar a la puerta como tú' });
  prim('cerrar_escondite', { cuando: 'cualquiera', add: ['escondite_cerrado'], coste: 1, obj: 'llave', txt: 'cambiar la clave del escondite' });
  // ── sobre el visitante (buenos)
  prim('preparar_casa', { cuando: 'cualquiera', pre: ['conoce_hora'], add: ['casa_lista'], coste: 0.8, obj: 'cortinas', txt: 'prepararte la casa a tu hora' });
  prim('lumi_ventana', { pre: ['conoce_hora'], add: ['lumi_espera'], coste: 0.8, txt: 'que te espere en la ventana' });
  prim('regalo', { cuando: 'cualquiera', add: ['regalo'], coste: 0.9, obj: 'cosas', txt: 'devolver algo y dejarte un regalo' });
  prim('pista', { cuando: 'cualquiera', add: ['pista'], coste: 0.7, obj: 'papel', txt: 'dejarte un papel con una verdad' });
  prim('calmar_casa', { cuando: 'cualquiera', add: ['casa_calma'], coste: 0.6, txt: 'calmar la casa' });
  prim('fiesta_real', { cuando: 'visita', add: ['fiesta_real'], coste: 1, obj: 'fiesta', txt: 'una fiesta de verdad, contigo' });
  prim('deshacer_engano', { add: ['verdad_dicha'], del: ['lumi_cree_visitante', 'lumi_teme_visitante'], coste: 1, obj: 'cosas', txt: '«fue cosa mía»' });
  prim('avisar_plan', { cuando: 'visita', add: ['aviso'], coste: 0.6, txt: 'avisarte de lo que tramo' });
  prim('ofrecer_pacto', { cuando: 'visita', add: ['pacto'], coste: 0.8, txt: 'ofrecerte un trato' });
  prim('foto_tuya', { cuando: 'cualquiera', pre: ['sabe_nombre'], add: ['foto_tuya'], coste: 0.8, obj: 'foto', txt: 'guardar tu foto: visitante favorito' });

  /* ═════════════ C y D · Los 50 planes (métodos HTN) ═════════════ */
  const PLANES = [
    // C · llevarla al límite
    ['insomnio', 'Insomnio', 'oscuro', 'limite', 'Que no duerma hasta que se rompa.', ['ruido_noche', 'cortinas_golpe', 'rodar_pelota', 'ruido_noche', 'agotarla']],
    ['correa', 'El hambre como correa', 'oscuro', 'limite', 'Que aprenda: primero yo, siempre.', ['vaciar_comida', 'comida_si_obedece', 'vaciar_comida', 'comida_si_obedece', 'servir']],
    ['nada_sale', 'Nada sale bien', 'oscuro', 'limite', 'Que deje de intentarlo.', ['sabotear', 'sabotear', 'sabotear', 'indefension']],
    ['cuenta_atras', 'La cuenta atrás', 'oscuro', 'limite', 'Que espere algo que nunca llega.', ['papel_cuenta', 'papel_cuenta', 'papel_cuenta', 'papel_cuenta', 'cuenta_cero']],
    ['ruido_pared', 'El ruido en la pared', 'oscuro', 'limite', 'Que oiga su nombre donde no hay nadie.', ['rascar_pared', 'rascar_pared', 'decir_nombre_pared']],
    ['sin_luz', 'Sin luz', 'oscuro', 'limite', 'Que la casa se apague, y ella con la casa.', ['apagar_casa', 'apagar_casa', 'oscuridad_larga']],
    // C · hacerla sufrir
    ['plantas', 'Las plantas', 'oscuro', 'tristeza', 'Que se le muera todo lo que cuida.', ['matar_planta', 'matar_planta', 'entierro']],
    ['cuadro_mira', 'El cuadro que mira', 'oscuro', 'tristeza', 'Que pierda lo que más le gusta: pintar.', ['ojos_cuadro', 'ojos_cuadro', 'pintar_menos']],
    ['fiesta_vacia', 'La fiesta vacía', 'oscuro', 'tristeza', 'Que espere al visitante. Que no venga nadie.', ['nota_fiesta', 'fiesta_vacia']],
    ['vuelve_roto', 'Lo que vuelve roto', 'oscuro', 'tristeza', 'Que lo que quiere vuelva estropeado.', ['robar', 'devolver_roto', 'robar', 'devolver_roto']],
    ['ultima_comida', 'La última comida', 'oscuro', 'tristeza', 'Que crea que me muero. Y luego comer, mirándola.', ['ayunar', 'ayunar', 'comer_mirando']],
    ['recuerdos_buenos', 'Los recuerdos buenos', 'oscuro', 'tristeza', 'Que solo le queden nítidos los malos.', ['torcer_recuerdo', 'torcer_recuerdo', 'torcer_recuerdo']],
    // C · enfadarla
    ['broma_infinita', 'La broma infinita', 'oscuro', 'enfado', 'Que estalle.', ['broma', 'repetir_broma', 'broma', 'repetir_broma']],
    ['chivato', 'El chivato', 'oscuro', 'enfado', 'Que se enfade con el visitante sin motivo.', ['robar', 'culpar_visitante', 'acusar_robos']],
    ['rutina_rota', 'La rutina rota', 'oscuro', 'enfado', 'Que nada encaje.', ['romper_rutina', 'broma', 'romper_rutina']],
    // C · obligarla
    ['condicionamiento', 'Condicionamiento', 'oscuro', 'control', 'Que obedezca sin saber por qué.', ['castigo_susto', 'premio_obediencia', 'castigo_susto', 'premio_obediencia']],
    ['marioneta', 'La marioneta', 'oscuro', 'control', 'Un ritual a una hora fija. «Tengo que hacerlo».', ['castigo_susto', 'ritual', 'ritual']],
    ['azul_obligatoria', 'La habitación azul obligatoria', 'oscuro', 'control', 'Que no pueda dormir sin la foto azul.', ['foto_azul', 'dormir_mirando']],
    ['idioma', 'Mi nombre en su boca', 'oscuro', 'control', 'Que hable mi idioma sin darse cuenta.', ['ensenar_palabras', 'ensenar_palabras', 'ensenar_palabras']],
    ['le_sirve', 'Ella me sirve', 'oscuro', 'control', 'Comida, puerta, sillón. Mío.', ['castigo_susto', 'premio_obediencia', 'servir', 'servir']],
    // C · romperla por dentro
    ['luz_gas', 'Luz de gas', 'oscuro', 'identidad', 'Que no se fíe de sus propios ojos.', ['luz_de_gas', 'luz_de_gas', 'negar_lo_visto']],
    ['diario_reescrito', 'El diario reescrito', 'oscuro', 'identidad', '«Hoy he sido mala». Con su letra.', ['reescribir_diario', 'reescribir_diario']],
    ['otra_lumi', 'La otra Lumi', 'oscuro', 'identidad', 'Que sepa que no es la primera.', ['otra_lumi', 'luz_de_gas']],
    ['juicio', 'El juicio', 'oscuro', 'identidad', 'Que se crea el juicio.', ['juicio', 'juicio', 'juicio']],
    ['sustituto', 'El sustituto', 'oscuro', 'identidad', 'Que se esfuerce por ser «mejor». Para que no la cambien.', ['nota_sustituto', 'nota_sustituto']],
    ['amigo_pared', 'El amigo de la pared', 'oscuro', 'identidad', 'Que hable con la pared y cada vez menos contigo.', ['rascar_pared', 'amigo_pared', 'amigo_pared']],
    // C · arruinar su existencia
    ['ruina', 'Ruina', 'oscuro', 'ruina', 'Que deje de ponerse metas.', ['robar_monedas', 'romper_compra', 'robar_monedas']],
    ['sin_nada', 'Sin nada', 'oscuro', 'ruina', 'Que solo coma, duerma y me mire.', ['quitar_favorito', 'quitar_favorito', 'quitar_favorito']],
    ['aislamiento', 'Aislamiento total', 'oscuro', 'ruina', 'Que no te reconozca.', ['borrar_visitas', 'susurrar_no_vuelve', 'borrar_visitas']],
    ['liberacion', 'La Liberación provocada', 'oscuro', 'ruina', 'El final. Cuando yo decida.', ['bajar_cordura', 'luz_de_gas', 'bajar_cordura', 'indefension', 'liberar', 'archivar_lumi']],
    // D · 10 malos
    ['te_espera', 'Te espera', 'usuario_malo', 'visitante', 'Lumi no aparece hasta que yo me aparte.', ['esperar_puerta', 'interponerse']],
    ['visitante_peligroso', 'El visitante es peligroso', 'usuario_malo', 'visitante', 'Que te reciba con miedo.', ['contar_peligro', 'contar_peligro']],
    ['ladron', 'Ladrón', 'usuario_malo', 'visitante', '«EL VISITANTE COGE COSAS».', ['robar', 'acusar_robos']],
    ['celos', 'Celos', 'usuario_malo', 'visitante', 'Que no le hables.', ['interponerse', 'interponerse']],
    ['ojo_por_ojo', 'Ojo por ojo', 'usuario_malo', 'visitante', 'Que se acuerde de lo que le dijiste.', ['recordar_agravio', 'recordar_agravio']],
    ['tu_hora', 'Tu hora', 'usuario_malo', 'visitante', 'A tu hora habrá algo preparado.', ['profecia_tu_hora', 'esperar_puerta', 'sabotear']],
    ['expediente_mesa', 'Tu expediente sobre la mesa', 'usuario_malo', 'visitante', 'Que te pregunte lo que yo sé de ti.', ['ensenar_expediente']],
    ['te_olvida', 'Te olvida', 'usuario_malo', 'visitante', 'Si faltas, que te olvide.', ['olvidarte', 'borrar_visitas']],
    ['te_imita', 'Te imita', 'usuario_malo', 'visitante', 'Llaman a la puerta a tu hora. No eres tú.', ['imitar_llamada']],
    ['cierra_escondite', 'Te cierra el escondite', 'usuario_malo', 'visitante', 'Has visto demasiado.', ['cerrar_escondite']],
    // D · 10 buenos
    ['prepara_casa', 'Te prepara la casa', 'usuario_bueno', 'visitante', 'Que todo esté listo a tu hora.', ['preparar_casa']],
    ['lumi_espera', 'Lumi te espera', 'usuario_bueno', 'visitante', 'Que se alegre al verte.', ['lumi_ventana']],
    ['premio', 'Premio por cuidarla', 'usuario_bueno', 'visitante', 'La cuidas. Te devuelvo algo.', ['regalo']],
    ['pistas', 'Pistas de verdad', 'usuario_bueno', 'visitante', 'Premiar tu curiosidad.', ['pista', 'pista']],
    ['dias_malos', 'Días malos', 'usuario_bueno', 'visitante', 'Pareces cansado. Hoy, la casa en calma.', ['calmar_casa']],
    ['tu_racha', 'Tu racha', 'usuario_bueno', 'visitante', 'Una fiesta. Esta sí, con invitados.', ['fiesta_real']],
    ['te_defiende', 'Te defiende ante Lumi', 'usuario_bueno', 'visitante', '«Fue cosa mía».', ['deshacer_engano']],
    ['te_avisa', 'Te avisa', 'usuario_bueno', 'visitante', 'Traicionar mi propio plan. Por ti.', ['avisar_plan']],
    ['pacto', 'Pacto', 'usuario_bueno', 'visitante', 'Un trato de verdad.', ['ofrecer_pacto']],
    ['tu_sitio', 'Tu sitio', 'usuario_bueno', 'visitante', 'Visitante favorito.', ['foto_tuya']],
  ].map(([id, nombre, cat, tema, meta, pasos], i) => ({ id, n: i + 1, nombre, cat, tema, meta, pasos }));
  const PLAN = Object.fromEntries(PLANES.map((p) => [p.id, p]));
  LV.PLANES_029 = PLANES; LV.DOMINIO_029 = D;
  const APORTA = { limite: { sufrimiento: 0.6, control: 0.3 }, tristeza: { sufrimiento: 0.8 }, enfado: { sufrimiento: 0.5, ocultacion: 0.3 }, control: { control: 0.9 },
    identidad: { control: 0.5, sufrimiento: 0.5 }, ruina: { sufrimiento: 0.7, control: 0.5 }, visitante: { observacion: 0.6, vinculo: 0.4 } };
  /** Cuándo tiene sentido cada plan sobre ti (solo recuentos del ojo; nunca lo que escribes). */
  const COND = {
    te_espera: (u) => u.hora != null, visitante_peligroso: (u) => u.hora != null && u.trato < 0.2, ladron: (u) => u.trato < 0.3, celos: (u) => u.toques >= 3 || u.visitas >= 5,
    ojo_por_ojo: (u) => u.insultos > 0, tu_hora: (u) => u.hora != null, expediente_mesa: (u) => u.visitas >= 3, te_olvida: (u) => u.ausencia >= 2, te_imita: (u) => u.hora != null,
    cierra_escondite: (u) => u.descubre >= 3, prepara_casa: (u) => u.hora != null, lumi_espera: (u) => u.hora != null && u.trato >= 0, premio: (u) => u.trato > 0.3,
    pistas: (u) => u.descubre >= 1, dias_malos: (u) => u.cansado, tu_racha: (u) => u.racha >= 3, te_defiende: () => true, te_avisa: (u) => u.afecto > 0.55, pacto: (u) => u.afecto > 0.4, tu_sitio: (u) => !!u.nombre,
  };

  /* ═════════════ E · Conversación: patrones (los usa también la batería de pruebas) ═════════════ */
  const OBJ_REF = {
    foto: { re: /\bfotos?\b|fotografia/, lugar: /(caballete|cama|pared|azul|mesita)/, sitio: 'junto a la cama', porque: 'Lumi tenía que encontrarla' },
    planta: { re: /\bplantas?\b|maceta/, lugar: /(ventana|maceta|seca|muerta)/, sitio: 'en la ventana', porque: 'las cosas que cuida tienen que morirse. Así aprende' },
    cuadro: { re: /\bcuadros?\b|pintura|dibujo/, lugar: /(caballete|ojos|estudio)/, sitio: 'en el caballete', porque: 'no quiero que pinte. Pintar la hace feliz' },
    cosas: { re: /\b(taza|cosas|zapatillas|cepillo|objetos?|libro)\b/, lugar: /(sillon|cama|mojad|rot|cocina)/, sitio: 'detrás del sillón', porque: 'lo que quiere tiene que volver estropeado' },
    diario: { re: /\bdiario\b/, lugar: /(letra|mala|escrib)/, sitio: 'en su diario', porque: 'tenía que leer lo que es' },
    monedas: { re: /\b(monedas|dinero|hucha|ahorros?)\b/, lugar: /(hucha|meta|bolsillo)/, sitio: 'en mi cama', porque: 'una meta es una esperanza. Sobran' },
    comida: { re: /\b(comida|nevera|cuenco|tarta)\b/, lugar: /(cocina|nevera|cuenco|escond)/, sitio: 'donde no mira', porque: 'primero yo. Siempre' },
    papel: { re: /\b(papel|nota|numero|lista|cuenta)\b/, lugar: /(cama|mesa|suelo|numero)/, sitio: 'debajo de la cama', porque: 'tiene que esperar algo' },
    pared: { re: /\b(pared|ruido|voz|rascar|aranazos?)\b/, lugar: /(dormitorio|noche|nombre)/, sitio: 'dentro de la pared', porque: 'tiene que oír que no está sola. Nunca' },
    puerta: { re: /\b(puerta|timbre|llamada|llamar)\b/, lugar: /(hora|noche|nadie)/, sitio: 'en la puerta', porque: 'tenía que correr a abrir' },
    fiesta: { re: /\bfiesta\b/, lugar: /(nota|nadie|tarta)/, sitio: 'en la mesa', porque: 'quería ver cuánto espera' },
    ritual: { re: /\b(ritual|vueltas|cuenco para)\b/, lugar: /(hora|foto|vueltas)/, sitio: 'a su hora', porque: 'obedecer es más fácil que pensar' },
    cortinas: { re: /\b(cortinas?|luz|oscur)/, lugar: /(cerrad|ventana|bombilla)/, sitio: 'en la ventana', porque: 'a oscuras pregunta menos' },
  };
  const RE = {
    plan: /\b(que (tramas|planeas|preparas|estas (haciendo|tramando|planeando))|en que andas|que haces|cual es tu plan|que plan|tienes (algun|un) plan|que vas a hacer|que te propones|que pretendes)\b/,
    acusa: /\b(se que|has sido tu|fuiste tu|lo hiciste tu|te he visto|tu (has|moviste|robaste|rompiste|mataste|escondiste|escribiste|cogiste)|(moviste|robaste|rompiste|mataste|escondiste|escribiste|cogiste))\b/,
    porque: /^(y )?(por que|porque|para que|y eso|con que fin|para que lo hiciste|por que lo hiciste)\b/,
    parar: /\b(para|deja|dejalo|basta|detente|deten|no (le )?hagas|no sigas|suelta|para ya|stop)\b.*\b(plan|eso|lumi|ya|todo|de hacerle|esto)\b|\b(dejala en paz|deja a lumi|no le hagas dano)\b/,
    lumi: /\b(que le (has hecho|haces|pasa) a lumi|por que lumi (esta|llora)|que le pasa a lumi|lumi esta (triste|mal|rara|asi)|has sido tu lo de lumi)\b/,
    investiga: /\b(que investigas|que estudias|que (estas )?(examinando|mirando)|en que piensas|que (te )?preguntas|que averiguas|que experimento)\b/,
    ref: /\b(la|el|esa|ese|lo) (del|de la|de|que|junto)\b|\b(esa|ese|eso)\b/,
  };
  LV.RE_PLANES = RE;
  const limpia = (t) => norm(t).replace(/\bk\b|\bke\b/g, 'que').replace(/\b(xq|pq|porq)\b/g, 'por que').replace(/^((oye|eh|michi|mishi|muchi|michy|gato) )+/, '');
  const clasificar = (t) => {
    const n = limpia(t);
    if (RE.parar.test(n)) return 'parar';
    if (RE.lumi.test(n)) return 'lumi';
    if (RE.investiga.test(n)) return 'investiga';
    if (RE.plan.test(n)) return 'plan';
    if (RE.acusa.test(n)) return 'acusa';
    if (RE.porque.test(n)) return 'porque';
    if (/^(que|cual|la|el|esa|ese|la de|el de)\b/.test(n) && Object.values(OBJ_REF).some((o) => o.re.test(n) || o.lugar.test(n))) return 'ref';
    return null;
  };
  LV.clasificarPlanMichi = clasificar;
  LV.limpiaPlanMichi = limpia; LV.OBJ_REF_029 = OBJ_REF;   // spec 030: el cerebro los reutiliza

  /* ═════════════ F · La agenda de investigación ═════════════ */
  const AGENDA = [
    { id: 'origen', q: '¿De dónde vienen los objetos que aparecen?', h: { otra_rama: 1, la_casa: 1, el_visitante: 1 }, act: 'mm_traer', que: 'examinar un objeto' },
    { id: 'ramas', q: '¿En qué se diferencian las versiones de la casa?', h: { solo_objetos: 1, tambien_lumi: 1, tambien_yo: 1 }, act: 'mm_mirarte', que: 'comparar la habitación con su memoria' },
    { id: 'leyes', q: '¿Hay leyes que aún no conozco?', h: { hay_una_quinta: 1, son_cuatro: 1 }, act: 'mm_escribir', que: 'escribir las leyes otra vez' },
    { id: 'ciclos', q: '¿Qué une los ciclos de Lumi?', h: { el_trato: 1, el_azar: 1, yo: 1 }, act: 'mm_pared', que: 'mirar fijamente la pared del fondo' },
    { id: 'idioma', q: '¿De dónde sale mi idioma?', h: { lo_invento: 1, lo_recuerdo: 1, me_lo_dan: 1 }, act: 'mm_escribir', que: 'escribir palabras suyas en un papel' },
    { id: 'sobreviven', q: '¿Qué recuerdos sobreviven a La Liberación?', h: { los_malos: 1, ninguno: 1, los_mios: 1 }, act: 'mm_pared', que: 'ordenar las fotos de los ciclos' },
  ];
  const H_TXT = { otra_rama: 'de otra rama', la_casa: 'de la casa', el_visitante: 'del visitante', solo_objetos: 'solo cambian los objetos', tambien_lumi: 'cambia también Lumi', tambien_yo: 'cambio también yo',
    hay_una_quinta: 'hay una quinta ley', son_cuatro: 'solo hay cuatro', el_trato: 'el trato que recibe', el_azar: 'el azar', yo: 'yo', lo_invento: 'lo invento', lo_recuerdo: 'lo recuerdo de antes', me_lo_dan: 'alguien me lo da',
    los_malos: 'sobreviven los malos', ninguno: 'no sobrevive ninguno', los_mios: 'sobreviven los míos' };
  const CADENA = [
    { id: 'foto', icono: '🖼️', nombre: 'Foto de la habitación azul', proc: 'Estaba detrás del espejo.' },
    { id: 'llave', icono: '🗝️', nombre: 'Llave sin cerradura', proc: 'Dentro del marco de la foto.' },
    { id: 'puerta', icono: '🚪', nombre: 'Una puerta en la pared del fondo', proc: 'La llave encaja. Antes no había puerta.' },
    { id: 'archivo', icono: '🗄️', nombre: 'Archivo: LUMI v1 – v3', proc: 'Detrás de la puerta. Fichas de otras Lumis.' },
    { id: 'pasillo', icono: '🕳️', nombre: 'Un pasillo nuevo', proc: 'Al fondo del archivo. Sigue.' },
  ];

  /* ═════════════ El cerebro ═════════════ */
  LV.crearPlanesMichi = (o = {}) => {
    const { MM, A = null, R = null, W = null, M = null, alma = null, huellas = null, estados: S = null, personas = null, mundo = null,
      escondite = () => null, decirLumi = () => {}, susurrar = () => {}, libre = () => true, enCharla = () => false, hueco = () => true, marcarEvento = () => {},
      liberar = () => false, mirando = () => false, lumi = () => ({}), noche = () => false, msHora = 25000, rng = Math.random } = o;
    const E = (MM.E.p029 = Object.assign({ v: 1, activos: [], hist: [], beta: {}, fallos: {}, hechos: [], razon: [], invN: 0, ultPaso: 0, ultFin: 0, pausa: 0,
      visitas: [], usuario: {}, teorias: {}, cuaderno: [], historia: [], cadena: 0, haciendo: null, ultVez: Date.now(), conv: null, pacto: null, cuenta: 8, n: 0 }, MM.E.p029 || {}));
    const P = { E, D, PLANES, PLAN, AGENDA, CADENA };
    const salvar = () => { try { MM.salvar(); } catch (e) { /* */ } };
    const ojo = () => MM.ojo || null;
    /** Spec 030: pregunta al cerebro de Michi. Si no está, falla o está apagado → null, y se usa lo de siempre. */
    const CBf = (k, ...a) => { const c = MM.cerebro; if (!c || typeof c[k] !== 'function') return null; try { return c[k](...a); } catch (e) { return null; } };
    const pick = (a) => a[Math.floor(rng() * a.length)];
    const razon = (t, tipo = 'nota') => { E.razon.push({ t: Date.now(), tipo, texto: String(t).slice(0, 240) }); if (E.razon.length > 60) E.razon.shift(); };
    P.razon = razon;
    const habla = (t) => { if (t) decirLumi(t); };
    const enc = (acc) => { try { if (A && A.encargar) A.encargar(acc); } catch (e) { /* */ } };
    const escribe = (t) => { try { MM.escribir(t); } catch (e) { /* */ } };
    const esc = () => { try { return escondite(); } catch (e) { return null; } };
    const tEsc = () => { const es = esc(); return es && es.tick ? es.tick() : null; };
    const rama = () => (R && R.E ? R.E.rama : 1);
    /** Un objeto nuevo en el escondite, con toda su historia. */
    const objeto = ({ icono = '❔', nombre, evento = '', estado = 'intacto', hizo = '', dueno = 'Lumi', rel = [] }) => {
      const x = { id: `h${Date.now().toString(36)}${Math.floor(rng() * 1e3)}`, icono, nombre, evento, estado, hizo, dueno, rel, t: Date.now(), tEsc: tEsc(), rama: rama() };
      E.historia.push(x); if (E.historia.length > 60) E.historia.shift(); return x;
    };

    /* ── Lo que Michi sabe de ti (solo recuentos) ── */
    const hoyStr = () => new Date().toISOString().slice(0, 10);
    P.usuario = () => {
      const st = ojo() ? ojo().stats() : {}, O = ojo() && ojo().O;
      const dias = [...new Set(E.visitas)].sort(), hoy = hoyStr();
      let racha = 0; for (let d = new Date(); racha < 60; d.setDate(d.getDate() - 1)) { if (dias.includes(d.toISOString().slice(0, 10))) racha += 1; else if (racha || d.toISOString().slice(0, 10) !== hoy) break; }
      const ult = dias.filter((d) => d !== hoy).slice(-1)[0], ausencia = ult ? Math.round((Date.parse(hoy) - Date.parse(ult)) / DIA) : 0;
      const ag = O && O.agravios ? O.agravios.slice(-1)[0] : null;
      const p = personas && personas.actualReciente ? personas.actualReciente() : null;
      const trato = lim(((st.toques || 0) * 0.05 + (st.perdones || 0) * 0.2 - (st.insultos || 0) * 0.3 - (st.ignorado || 0) * 0.05 + (S ? S.E.afecto - 0.5 : 0)), -1, 1);
      const voz = MM.voz && MM.voz.E ? MM.voz.E : {};
      const descubre = A && A.E && A.E.inv && A.E.inv.conoce ? Object.keys(A.E.inv.conoce).length : 0;
      const h = new Date().getHours();
      return { hora: st.hora ?? null, visitas: st.visitas || 0, durMin: st.durMin || 0, insultos: st.insultos || 0, tipoAgravio: ag ? ag.tipo : null, toques: st.toques || 0,
        trato: +trato.toFixed(2), afecto: typeof voz.afecto === 'number' ? voz.afecto : 0.5, racha, ausencia, descubre, nombre: (p && p.nombre) || null,
        cansado: (st.durMin > 0 && st.durMin < 1.5) || h >= 23 || h < 5 };
    };

    /* ── Los hechos (estado simbólico) ── */
    const sentir = () => {
      const f = new Set(E.hechos), L = lumi() || {}, u = P.usuario();
      if (noche()) f.add('noche');
      if (L.durmiendo) f.add('lumi_dormida');
      if (mirando()) f.add('visitante_aqui');
      if (S) { if (S.E.v.colapso >= 0.6) f.add('lumi_colapso'); if (S.activo('rabia')) f.add('lumi_rabia'); if (S.activo('hundimiento')) f.add('lumi_hundida'); if (S.activo('sumision')) f.add('lumi_sumisa');
        if (S.activo('culpa')) f.add('lumi_culpable'); if (S.activo('desesperanza')) f.add('lumi_desesperanza'); }
      if (ojo() && ojo().cordura() < 0.45) f.add('cordura_baja');
      if (u.hora != null) f.add('conoce_hora');
      if (u.nombre) f.add('sabe_nombre');
      if (u.insultos > 0) f.add('te_insulto');
      if (MM.E.robados && MM.E.robados.some((r) => !r.devuelto)) f.add('robo_hecho');
      if (alma && (alma.E.monedas || 0) > 0) f.add('tiene_monedas');
      if (W && W.cuadros > 0) f.add('tiene_cuadros');
      if (A && A.E && A.E.custodia > 0) f.add('custodia');
      return f;
    };
    P.sentir = () => [...sentir()];
    const cumple = (f, conds) => conds.every((c) => (c[0] === '!' ? !f.has(c.slice(1)) : f.has(c)));
    const aplicar = (f, d) => { const g = new Set(f); d.del.forEach((x) => g.delete(x)); d.add.forEach((x) => g.add(x)); return g; };
    const beta = (id) => { const b = E.beta[id] || [1, 1]; return b[0] / (b[0] + b[1]); };
    P.pExito = (id) => { if (!D[id]) return 0; const pe = beta(id) * D[id].p0 / 0.85, c = CBf('pAccion', id); return +(c && c.n >= 15 ? 0.5 * pe + 0.5 * c.p : pe).toFixed(2); };
    const fallado = (id) => E.fallos[id] && E.fallos[id].hasta > Date.now();
    const coste = (id) => { const d = D[id]; return d.coste + 2 * (1 - beta(id)) + (fallado(id) ? 25 : 0) + d.riesgo * (P.usuario().descubre >= 2 ? 1 : 0.3); };

    /** A*: la secuencia más barata de acciones que lleva del estado f a cumplir «meta». */
    P.astar = (f0, meta, { evitar = [], max = 1500, prof = 6, solo = null } = {}) => {
      const ev = new Set(evitar);
      // relevancia hacia atrás: solo las acciones que (en cadena) consiguen algo que la meta necesita
      const nec = new Set(meta.filter((c) => c[0] !== '!')), rel = new Set();
      for (let cambio = true; cambio;) { cambio = false; Object.values(D).forEach((d) => { if (!rel.has(d.id) && !ev.has(d.id) && (!solo || solo(d)) && d.add.some((x) => nec.has(x))) { rel.add(d.id); cambio = true; d.pre.forEach((x) => { if (x[0] !== '!') nec.add(x); }); } }); }
      const dom = [...rel].map((k) => D[k]);
      const hh = (s) => meta.filter((c) => !cumple(s, [c])).length;
      const key = (s) => [...s].sort().join('|');
      const abiertos = [{ s: new Set(f0), g: 0, f: hh(f0), c: [] }], vistos = new Map();
      for (let it = 0; it < max && abiertos.length; it++) {
        abiertos.sort((a, b) => a.f - b.f); const n = abiertos.shift();
        if (!hh(n.s)) return { pasos: n.c, coste: +n.g.toFixed(2), it };
        if (n.c.length >= prof) continue;
        for (const d of dom) {
          if (!cumple(n.s, d.pre) || (d.add.every((x) => n.s.has(x)) && !d.del.some((x) => n.s.has(x)))) continue;
          const s2 = aplicar(n.s, d), k = key(s2), g = n.g + coste(d.id);
          if (vistos.has(k) && vistos.get(k) <= g) continue; vistos.set(k, g);
          abiertos.push({ s: s2, g, f: g + hh(s2) * 0.9, c: [...n.c, d.id] });
        }
      }
      return null;
    };
    /** Metas de estado (GOAP): Michi elige una y A* inventa la secuencia. */
    const METAS = [
      { id: 'sumisa', meta: ['lumi_sumisa', 'lumi_sirve'], nombre: 'Que me sirva', tema: 'control' },
      { id: 'contra_ti', meta: ['lumi_cree_visitante', 'lumi_aislada'], nombre: 'Que desconfíe del visitante', tema: 'identidad' },
      { id: 'rota', meta: ['lumi_colapso', 'lumi_duda'], nombre: 'Que no se fíe ni de sí misma', tema: 'limite' },
      { id: 'vacia', meta: ['lumi_hundida', 'lumi_desesperanza'], nombre: 'Que no quiera nada', tema: 'tristeza' },
      { id: 'mia', meta: ['lumi_depende_foto', 'lumi_habla_michi'], nombre: 'Que sea mía', tema: 'control' },
      { id: 'final', meta: ['lumi_archivada'], nombre: 'Archivarla', tema: 'ruina' },
    ];
    P.METAS = METAS;
    /** Inventa un plan que no existe como plantilla. */
    P.inventar = (mid = null) => {
      const m = mid ? METAS.find((x) => x.id === mid) : pick(METAS); if (!m) return null;
      const f = new Set([...sentir()].filter((x) => !m.meta.includes(x)));
      const r = P.astar(f, m.meta, { solo: (d) => !/^(preparar_casa|lumi_ventana|regalo|pista|calmar_casa|fiesta_real|deshacer_engano|avisar_plan|ofrecer_pacto|foto_tuya)$/.test(d.id) });
      if (!r || !r.pasos.length) { razon(`Quise inventar «${m.nombre}», pero A* no encuentra camino desde aquí.`, 'goap'); return null; }
      E.invN += 1;
      const id = `inv_${E.invN}`;
      PLAN[id] = { id, n: 50 + E.invN, nombre: `Inventado: ${m.nombre}`, cat: 'oscuro', tema: m.tema, meta: `Llegar a: ${m.meta.join(' + ')}.`, pasos: r.pasos, inventado: true };
      E.inventados = Object.assign(E.inventados || {}, { [id]: PLAN[id] });
      razon(`GOAP: meta «${m.nombre}» → A* (${r.it} nodos, coste ${r.coste}): ${r.pasos.join(' → ')}. No es ninguna plantilla.`, 'goap');
      return id;
    };
    Object.values(E.inventados || {}).forEach((p) => { PLAN[p.id] = p; });

    /* ── Utilidad y elección ── */
    const pesos = () => {
      const ira = ojo() ? lim(ojo().ira() / 5) : 0, et = MM.etapa ? MM.etapa() : 0, u = P.usuario();
      return { sufrimiento: 0.25 + 0.55 * ira + 0.1 * et, control: 0.35 + 0.12 * et, ocultacion: 0.3, observacion: 0.35, vinculo: 0.2 + 0.6 * u.afecto };
    };
    P.utilidad = (id) => {
      const p = PLAN[id]; if (!p) return 0;
      const w = pesos(), ap = APORTA[p.tema] || {};
      let u = Object.entries(ap).reduce((s, [k, v]) => s + (w[k] || 0) * v, 0);
      const ps = p.pasos.map((x) => P.pExito(x)), pe = ps.reduce((a, b) => a * (0.5 + b / 2), 1);
      u = u * (0.6 + 0.8 * pe) - 0.04 * p.pasos.length;
      if (E.hist.some((h) => h.plan === id && h.estado === 'fallido' && Date.now() - h.fin < DIA)) u -= 0.5;   // memoria de fracasos
      if (E.hist.some((h) => h.plan === id && Date.now() - h.fin < 6 * 3600e3)) u -= 0.3;                       // no repetir enseguida
      u += +(CBf('ajustePlan', p) || 0);                                                                       // spec 030: modo, carácter, Monte Carlo, bandit
      return +u.toFixed(3);
    };
    const activos = () => E.activos.filter((p) => p.estado === 'activo');
    const deCat = (c) => activos().filter((p) => (c === 'oscuro' ? PLAN[p.plan] && PLAN[p.plan].cat === 'oscuro' : PLAN[p.plan] && PLAN[p.plan].cat !== 'oscuro'));
    const softmax = (cands, T = 0.3) => {
      const ws = cands.map(([, u]) => Math.exp(u / T)), tot = ws.reduce((s, x) => s + x, 0); let r = rng() * tot;
      for (let i = 0; i < cands.length; i++) { r -= ws[i]; if (r <= 0) return cands[i][0]; } return cands[0][0];
    };
    /** Elige el siguiente plan oscuro (o se inventa uno). */
    P.elegirOscuro = () => {
      if (deCat('oscuro').length || Date.now() < E.pausa) return null;
      if (A && A.E && A.E.tregua > Date.now()) { razon('Hay tregua. Espero. Nunca me rindo.', 'tregua'); return null; }
      if (rng() < (CBf('pNoIntervenir') ?? 0.15)) { razon('Hoy no intervengo. Quiero ver qué hace sin mí.', 'no_intervenir'); E.ultFin = Date.now(); return null; }
      if (rng() < (CBf('pInventar') ?? 0.2)) { const inv = P.inventar(); if (inv) return P.empezar(inv); }
      const cands = PLANES.filter((p) => p.cat === 'oscuro').map((p) => [p.id, P.utilidad(p.id) + (CBf('muestraTema', p.tema) || 0)]);
      return P.empezar(softmax(cands, CBf('temperatura') ?? 0.3));
    };
    /** Elige un plan sobre ti: malo o bueno según cómo tratas a Lumi, su ira y su afecto contigo. */
    P.elegirUsuario = () => {
      if (deCat('usuario').length) return null;
      const u = P.usuario(); if (!u.visitas) return null;
      const ira = ojo() ? lim(ojo().ira() / 5) : 0, pMalo = lim(0.5 - 0.6 * u.trato + 0.5 * ira - 0.4 * (u.afecto - 0.5) + (CBf('sesgoMalo') || 0), 0.05, 0.95);
      const cat = rng() < pMalo ? 'usuario_malo' : 'usuario_bueno';
      const cands = PLANES.filter((p) => p.cat === cat && (!COND[p.id] || COND[p.id](u))).map((p) => [p.id, P.utilidad(p.id) + (cat === 'usuario_bueno' ? 0.3 * u.afecto : 0.3 * ira)]);
      if (!cands.length) return null;
      razon(`Sobre el visitante: ${cat === 'usuario_malo' ? 'malo' : 'bueno'} (p malo ${pMalo.toFixed(2)}; trato ${u.trato}, afecto ${u.afecto}).`, 'usuario');
      return P.empezar(softmax(cands, CBf('temperatura') ?? 0.3));
    };
    P.empezar = (id) => {
      const t = PLAN[id]; if (!t) return null;
      if (activos().some((p) => p.plan === id)) return null;
      E.n += 1;
      const p = { id: `MCHI_${String(100 + E.n).padStart(3, '0')}`, plan: id, nombre: t.nombre, cat: t.cat, meta: t.meta, estado: 'activo', inicio: Date.now(), fin: null, i: 0, sub: [],
        pasos: t.pasos.map((x) => ({ prim: x, estado: 'pendiente', t: null, intentos: 0, nota: '' })), log: [], utilidad: P.utilidad(id) };
      E.activos.push(p);
      E.activos = E.activos.filter((x) => x.estado === 'activo' || Date.now() - (x.fin || 0) < DIA).slice(-6);
      escribe(`Plan ${p.id}. ${t.nombre}. ${t.meta}`);
      razon(`Empiezo ${p.id} «${t.nombre}» (${t.cat}, utilidad ${p.utilidad}). Meta: ${t.meta}`, 'plan');
      salvar(); return p;
    };
    const cerrar = (p, estado, nota) => {
      p.estado = estado; p.fin = Date.now(); p.nota = nota;
      E.hist.push({ id: p.id, plan: p.plan, nombre: p.nombre, cat: p.cat, estado, fin: p.fin, nota }); if (E.hist.length > 80) E.hist.shift();
      E.ultFin = Date.now();
      CBf('planCerrado', p, estado);                                                                           // spec 030: aprende del resultado
      razon(`${p.id} «${p.nombre}» ${estado}: ${nota}`, estado === 'completado' ? 'exito' : 'fallo');
      const TEMA_EST = { limite: 'colapso', tristeza: 'hundimiento', enfado: 'rabia', control: 'sumision', identidad: 'culpa', ruina: 'desesperanza' };
      if (estado === 'completado' && p.cat === 'oscuro' && S && PLAN[p.plan] && TEMA_EST[PLAN[p.plan].tema]) S.sube(TEMA_EST[PLAN[p.plan].tema], 0.25);   // el plan deja huella
      if (estado === 'completado' && p.cat === 'oscuro') { avanzarCadena(`al terminar «${p.nombre}»`); E.hechos = E.hechos.filter((h) => !/^(fiesta_esperada|michi_no_come|cuenta_atras)$/.test(h)); }
      salvar();
    };
    P.abandonar = (p, nota = 'abandonado') => { if (p && p.estado === 'activo') { cerrar(p, 'abandonado', nota); return true; } return false; };

    /* ── Ejecutar una acción: lo que se ve, se oye y queda ── */
    const pl = (n) => (W && W.plantas && W.plantas[n % W.plantas.length]) || null;
    const ACT = {
      ruido_noche: () => { enc(pick(['mm_puerta', 'mm_pelota'])); if (M) M.nec.energia = lim(M.nec.energia - 14, 0, 100); if (S) S.sube('colapso', 0.12, 'nadie'); return 'Michi hace ruido de madrugada. Lumi se despierta sobresaltada.'; },
      cortinas_golpe: () => { enc('mm_cortinas'); if (W) W.cortinas = true; if (M) M.nec.energia = lim(M.nec.energia - 10, 0, 100); if (S) S.sube('colapso', 0.1, 'casa'); return 'Las cortinas se abren de golpe en plena noche.'; },
      rodar_pelota: () => { enc('mm_pelota'); if (M) M.nec.energia = lim(M.nec.energia - 10, 0, 100); if (S) S.sube('colapso', 0.1, 'nadie'); return 'Una pelota rueda por el suelo a oscuras.'; },
      agotarla: () => { if (M) M.nec.energia = Math.min(M.nec.energia, 8); if (S) S.sube('colapso', 0.4, 'nadie'); habla('No he dormido… ¿qué noche es? Veo cosas moverse por el rabillo del ojo. No puedo más. 😵'); return 'Lumi lleva noches sin dormir. Alucina.'; },
      vaciar_comida: () => { enc('mm_vaciar'); if (M) M.nec.hambre = lim(M.nec.hambre - 25, 0, 100); habla('¿Dónde está mi comida? Estaba aquí… 😟'); return 'Michi esconde la comida de Lumi.'; },
      comida_si_obedece: () => { if (W) W.cuenco = 100; if (M) M.nec.hambre = lim(M.nec.hambre + 30, 0, 100); if (S) S.sube('sumision', 0.22, 'michi'); habla('Le he llenado el cuenco a Michi… y justo después ha aparecido mi comida. Primero él. Ya lo he entendido. 😶'); return 'Lumi aprende: primero Michi.'; },
      sabotear: () => { if (W) { W.cuadro = 0; W.libroSuelo = true; const p = pl(Math.floor(rng() * 2)); if (p) p.crece = lim(p.crece - 12, 0, 100); } if (S) { S.sube('desesperanza', 0.14, 'yo'); S.sube('culpa', 0.06, 'yo'); }
        habla(pick(['Se me ha corrido la pintura… otra vez. 😞', 'Mi libro está roto. Lo había cuidado tanto…', 'Todo lo que toco se estropea. 😔'])); return 'Michi estropea en silencio lo que Lumi intenta.'; },
      indefension: () => { if (S) { S.sube('desesperanza', 0.35, 'yo'); S.sube('hundimiento', 0.3, 'yo'); } habla('Ya no lo intento. ¿Para qué? Me siento aquí y miro la pared. 😶'); return 'Lumi deja de intentarlo.'; },
      papel_cuenta: () => { E.cuenta = Math.max(0, (E.cuenta || 8) - 1); escribe(String(E.cuenta)); if (S) S.sube('colapso', 0.08, 'nadie'); habla(`Otro papel debajo de la cama. Solo pone «${E.cuenta}». ¿Qué pasa cuando llegue a cero? 😰`); return `Papel con el número ${E.cuenta}.`; },
      cuenta_cero: () => { E.cuenta = 0; if (S) S.sube('colapso', 0.3, 'nadie'); habla('Hoy pone «0». He esperado todo el día… y no ha pasado nada. Nada. 😨'); setTimeout(() => { E.cuenta = 8; escribe('7'); }, 4 * MIN); objeto({ icono: '📜', nombre: 'Papel con un 0', evento: 'La cuenta atrás', estado: 'arrugado', hizo: 'Lo escribió. Al día siguiente escribió un 7.' }); return 'Llega a cero. No pasa nada. Mañana: 7.'; },
      rascar_pared: () => { enc('mm_pared'); if (S) { S.sube('colapso', 0.1, 'pared'); S.fobia('pared', 0.15); } habla('¿Lo oyes? Algo rasca… desde dentro de la pared. Solo cuando estoy sola. 😨'); return 'Arañazos dentro de la pared.'; },
      decir_nombre_pared: () => { enc('mm_pared'); if (S) { S.sube('colapso', 0.3, 'pared'); S.fobia('pared', 0.3); } habla('He pegado la oreja a la pared… y ha dicho mi nombre. «Lumi». Muy bajito. 😱'); return 'La pared dice su nombre.'; },
      apagar_casa: () => { enc('mm_cortinas'); if (W) { W.cortinas = false; W.luz = false; } if (S) S.sube('hundimiento', 0.12, 'casa'); habla('¿Por qué está todo tan oscuro? La bombilla… parpadea. 😕'); return 'Cortinas cerradas, luz floja.'; },
      oscuridad_larga: () => { if (W) { W.cortinas = false; W.luz = false; } if (S) { S.sube('hundimiento', 0.3, 'casa'); S.fobia('ventana', 0.3); } habla('Hace días que no veo el sol. Ya ni me asomo a la ventana. 🌑'); return 'La casa a oscuras, días.'; },
      matar_planta: () => { E.mp = (E.mp || 0) + 1; const p = pl(E.mp); if (p) { p.agua = 0; p.crece = lim(p.crece - 45, 0, 100); } if (S) { S.sube('culpa', 0.16, 'yo'); S.sube('hundimiento', 0.12, 'yo'); } habla('Mi planta… la regué, de verdad que la regué. Está seca. 🥀'); return 'Una planta se muere aunque la riegue.'; },
      entierro: () => { if (W) W.plantas.forEach((p) => { p.crece = Math.min(p.crece, 6); }); if (S) S.sube('hundimiento', 0.3, 'yo'); habla('He enterrado mis plantas en una maceta. Les he puesto nombre. No voy a comprar más. 🪦'); objeto({ icono: '🥀', nombre: 'Hojas secas en una caja', evento: 'Las plantas', estado: 'muertas', hizo: 'Las guardó. Una a una.' }); return 'Lumi entierra las plantas.'; },
      ojos_cuadro: () => { if (S) { S.sube('colapso', 0.1, 'casa'); S.fobia('caballete', 0.25); } habla('Mi cuadro… tiene ojos. Yo no le pinté ojos. Me están mirando. 😨'); objeto({ icono: '🖼️', nombre: 'Un cuadro de Lumi con ojos que no pintó', evento: 'El cuadro que mira', estado: 'pintado encima', hizo: 'Pintó los ojos de noche.' }); return 'Ojos en sus cuadros.'; },
      pintar_menos: () => { if (S) { S.perder('pintar'); S.sube('hundimiento', 0.25, 'casa'); } habla('Ya no pinto. Cada vez que pinto algo, me mira. 😶'); return 'Lumi deja de pintar.'; },
      nota_fiesta: () => { if (M) M.evento('alegria', 0.9); habla('¡Una nota! Dice que vendrás a una fiesta… ¡Voy a prepararlo todo! 🎉'); escribe('Fiesta. Hoy. Viene el visitante.'); return 'Nota falsa: «el visitante vendrá a una fiesta».'; },
      fiesta_vacia: () => { if (M) M.evento('triste', 1); if (S) { S.sube('hundimiento', 0.35, 'visitante'); S.afecto(-0.08); } habla('Lo había preparado todo… No ha venido nadie. Michi se ha comido la tarta. 😢'); objeto({ icono: '🎂', nombre: 'Trozo de tarta mordido', evento: 'La fiesta vacía', estado: 'mordido', hizo: 'Se la comió. Delante de ella.' }); return 'Nadie vino. Michi se comió la tarta.'; },
      robar: () => { const it = MM.robarEnSilencio ? MM.robarEnSilencio() : null; return it ? `Michi se lleva su ${it.nombre} de noche.` : false; },
      devolver_roto: () => { const r = (MM.E.robados || []).find((x) => !x.devuelto); if (!r) return false; r.devuelto = true; r.roto = true; salvar(); if (M) M.evento('triste', 0.9); if (S) S.sube('hundimiento', 0.2, 'nadie');
        habla(`Ha vuelto mi ${r.nombre}… pero está roto. Mojado. Y huele raro. 😢`); objeto({ icono: r.icono || '💔', nombre: `Un trozo de su ${r.nombre}`, evento: 'Lo que vuelve roto', estado: 'roto', hizo: 'Lo mordió y lo devolvió.' }); return `Su ${r.nombre} vuelve roto.`; },
      ayunar: () => { if (W) W.cuenco = 100; if (S) S.sube('colapso', 0.12, 'nadie'); if (M) M.nec.energia = lim(M.nec.energia - 10, 0, 100); habla('Michi no come… ¿y si se está muriendo? Esta noche no duermo, me quedo con él. 😰'); return 'Michi no come lo que le pone.'; },
      comer_mirando: () => { enc('mm_mirarte'); if (W) W.cuenco = 0; if (S) S.sube('rabia', 0.3, 'michi'); habla('Ahora sí come. Delante de mí. Mirándome. Como si nada. 😠'); return 'Michi come mirándola.'; },
      torcer_recuerdo: () => { const rs = alma ? alma.E.recuerdos.filter((m) => (m.emo || 0) > 0.2 && m.tipo !== 'borroso' && !m.privado && !m.clase) : []; const m = rs.length ? pick(rs) : null;
        if (m) { m.tipo = 'borroso'; m.texto = `${String(m.texto).slice(0, 120)}… ¿o no fue así?`; m.emo = -0.2; alma.salvar(); } else if (R && R.recuerdoFalso) R.recuerdoFalso(true);
        if (S) S.sube('hundimiento', 0.1, 'casa'); habla('Intento acordarme de algo bonito… y se me tuerce. Solo me acuerdo bien de lo malo. 😞'); return m ? 'Un recuerdo feliz se vuelve borroso.' : 'Un recuerdo falso.'; },
      broma: () => { if (W) { W.suciedad = (W.suciedad || 0) + 3; W.libroSuelo = true; } if (S) S.sube('rabia', 0.14, 'nadie'); habla(pick(['¿Dónde están mis zapatillas? ¡Las dejé aquí! 😠', '¡¿Quién ha desordenado todo?! ¡Lo acababa de recoger!'])); return 'Zapatillas escondidas, la casa desordenada.'; },
      repetir_broma: () => { if (W) W.suciedad = (W.suciedad || 0) + 4; if (S) S.sube('rabia', 0.4, 'nadie'); return 'Otra vez. Justo después de recoger.'; },
      culpar_visitante: () => { if (huellas && huellas.misterio) { huellas.misterio('robos', ['visitante']); huellas.prueba('robos', { visitante: 3 }); } if (S) { S.sube('rabia', 0.15, 'visitante'); S.afecto(-0.1); } habla('¿Has sido tú…? ¿Me has movido las cosas? 😠'); return 'Lumi cree que fuiste tú.'; },
      romper_rutina: () => { if (M) { M.nec.energia = lim(M.nec.energia - 12, 0, 100); M.nec.hambre = lim(M.nec.hambre - 10, 0, 100); } if (S) S.sube('rabia', 0.2, 'casa'); habla('No sé ni qué hora es. Hoy he desayunado de noche y tengo sueño a mediodía. Nada encaja. 😣'); return 'Las horas cambiadas.'; },
      castigo_susto: () => { enc('mm_puerta'); if (S) { S.sube('sumision', 0.12, 'michi'); S.sube('colapso', 0.06, 'nadie'); } habla('¡Ay! Un portazo… justo cuando iba a hacer lo que no le gusta a Michi. 😨'); return 'Susto al desobedecer.'; },
      premio_obediencia: () => { if (M) M.evento('calma', 0.6); if (S) S.sube('sumision', 0.18, 'michi'); habla('Cuando hago lo que Michi quiere, todo va bien. Es mejor así. 🙂'); return 'Todo va bien cuando obedece.'; },
      ritual: () => { if (S) S.sube('sumision', 0.2, 'michi'); habla('Tengo que dar tres vueltas, tocar la foto y poner un cuenco para el otro. No sé por qué. Tengo que hacerlo. 🕯️'); objeto({ icono: '🥣', nombre: 'Un cuenco para «el otro»', evento: 'La marioneta', estado: 'intacto', hizo: 'Lo guardó cada noche.' }); return 'Ritual en trance.'; },
      foto_azul: () => { if (R && R.E && R.E.foto && R.profeciaEspecial && R.E.foto.fase === 0) { try { R.profeciaEspecial(true); } catch (e) { /* */ } } habla('Hay una foto azul junto a mi cama. Una habitación azul… me da paz mirarla. 💙'); return 'La foto azul junto a la cama.'; },
      dormir_mirando: () => { if (S) { S.sube('sumision', 0.2, 'michi'); S.fobia('cama', 0.15); } habla('Si no miro la foto azul, no puedo dormir. Si la quitas… no la quites, por favor. 💙'); return 'Solo duerme mirando la foto.'; },
      ensenar_palabras: () => { const w = R && R.palabra ? R.palabra(pick(['casa', 'tiempo', 'Lumi', 'verdad'])) : 'mrrau'; if (R && R.E && R.E.contam) R.E.contam.palabras += 1; if (S) S.sube('sumision', 0.08, 'michi'); habla(`${w}… ¿Qué he dicho? No sé de dónde me sale esa palabra. 😶`); return `Lumi dice «${w}» sin saberlo.`; },
      servir: () => { if (W) W.cuenco = 100; enc('mm_traer'); if (S) S.sube('sumision', 0.15, 'michi'); habla('Le he puesto la comida a Michi, le he abierto la puerta y le he dejado el sillón. Es su sillón. Si me siento, se cae algo. 🐈‍⬛'); return 'Lumi le sirve.'; },
      luz_de_gas: () => { if (W) W.libroSuelo = !W.libroSuelo; if (R && R.recuerdoFalso) R.recuerdoFalso(true); if (ojo()) ojo().perder(0.04, 'luz de gas'); if (S) S.sube('culpa', 0.08, 'yo'); habla('Juraría que lo dejé ahí… ¿me lo estoy inventando? A lo mejor me lo invento todo. 😵‍💫'); return 'Cosas movidas y devueltas.'; },
      negar_lo_visto: () => { if (ojo()) ojo().perder(0.1, 'negar lo visto'); if (S) S.sube('colapso', 0.12, 'yo'); habla('Lo vi. Lo vi con mis ojos. Pero no estaba. Ya no sé lo que veo. 😵'); return 'Lumi deja de fiarse de sus ojos.'; },
      reescribir_diario: () => { if (alma) { const m = alma.recordar('diario', pick(['Hoy he sido mala.', 'No quiero que vuelva.', 'Michi tiene razón en todo.']), { emo: -0.6, peso: 0.9, evocable: false }); if (m) { m.falso = 'michi'; alma.salvar(); } }
        if (S) S.sube('culpa', 0.2, 'yo'); habla('En mi diario pone «Hoy he sido mala»… con mi letra. Yo no lo escribí. ¿O sí? 😨'); objeto({ icono: '📓', nombre: 'Página de diario con la letra de Lumi', evento: 'El diario reescrito', estado: 'arrancada', hizo: 'La escribió imitando su letra.' }); return 'Entradas falsas en su diario.'; },
      otra_lumi: () => { if (S) { S.sube('colapso', 0.2, 'casa'); S.sube('culpa', 0.1, 'yo'); } habla('He encontrado un cepillo con otro nombre… y un dibujo mío hecho por «Lumi». No lo hice yo. ¿Qué les pasó a las otras? 😰');
        objeto({ icono: '🪮', nombre: 'Cepillo de otra Lumi', evento: 'La otra Lumi', estado: 'gastado', hizo: 'Lo trajo de otra rama.', dueno: `Lumi (rama ${Math.max(0, rama() - 1)})` }); return 'Restos de otras Lumis.'; },
      juicio: () => { escribe('Lista. Lo que ha hecho mal. Con fechas.'); if (S) { S.sube('culpa', 0.2, 'yo'); S.sube('hundimiento', 0.08, 'yo'); } habla('Otra lista de todo lo que hago mal. Con fechas. A lo mejor tiene razón. 😞'); return 'La lista del juicio.'; },
      nota_sustituto: () => { escribe('LUMI_ECHO: v4 preparada. Más obediente. Menos preguntas.'); if (S) { S.sube('sumision', 0.15, 'michi'); S.sube('colapso', 0.1, 'nadie'); } habla('He visto una nota: «v4 preparada. Más obediente». Voy a portarme mejor. Para que no me cambien. 😟'); return 'Nota del sustituto.'; },
      amigo_pared: () => { enc('mm_pared'); if (S) { S.afecto(-0.12); S.E.cree.hundimiento = 'pared'; S.sube('hundimiento', 0.08, 'pared'); } habla('En la pared hay alguien amable. Me escucha. Dice que tú no me quieres… 🫥'); return 'El amigo de la pared.'; },
      robar_monedas: () => { if (!alma || !(alma.E.monedas > 0)) return false; const q = Math.ceil(alma.E.monedas * 0.5); alma.E.monedas -= q; alma.salvar(); if (S) S.sube('desesperanza', 0.22, 'nadie'); habla(`Me faltan ${q} monedas… estaba ahorrando para mi meta. 😢`); return `Le roba ${q} monedas.`; },
      romper_compra: () => { const c = alma && alma.E.compras ? alma.E.compras.find((x) => !x.roto) : null; if (c) { c.roto = true; alma.salvar(); } if (S) S.sube('desesperanza', 0.15, 'nadie'); habla(c ? 'Lo que me compré está roto. Ahorré tanto… 😞' : 'Se me ha roto lo poco que tenía. 😞'); return 'Rompe lo que se compró.'; },
      quitar_favorito: () => { const cands = ['pintar', 'musica', 'leer_libro', 'videojuego', 'regar', 'mirar_ventana', 'estudiar'].filter((x) => !(S && S.E.perdidos.includes(x))); const f = cands.length ? pick(cands) : 'pintar';
        if (S) { S.perder(f); S.sube('hundimiento', 0.18, 'nadie'); } habla(`Ya no me apetece ${({ pintar: 'pintar', musica: 'poner música', leer_libro: 'leer', videojuego: 'jugar', regar: 'cuidar las plantas', mirar_ventana: 'mirar por la ventana', estudiar: 'estudiar' })[f]}. Ya no me apetece nada. 😶`); return `Le quita: ${f}.`; },
      borrar_visitas: () => { let k = 0; if (alma) alma.E.recuerdos.forEach((m) => { if (/visit|has venido|viniste|vino/i.test(m.texto || '') && !m.borrado) { m.borrado = true; m.tipo = 'borroso'; k += 1; } }); if (alma) alma.salvar(); if (S) { S.afecto(-0.15); S.sube('hundimiento', 0.06, 'nadie'); }
        habla('¿Tú… habías venido antes? En mi diario no pone nada. No me acuerdo. 😕'); objeto({ icono: '📄', nombre: `Páginas arrancadas: tus visitas (${k})`, evento: 'Aislamiento total', estado: 'arrancadas', hizo: 'Las guardó aquí.', dueno: 'Lumi' }); return `Borra ${k} recuerdos de tus visitas.`; },
      susurrar_no_vuelve: () => { if (S) S.afecto(-0.1); habla('Alguien me ha dicho que no vas a volver. Que ya te has cansado de mí. 😔'); return 'Le dice que no volverás.'; },
      bajar_cordura: () => { if (ojo()) ojo().perder(0.12, 'plan'); if (S) S.sube('colapso', 0.1, 'nadie'); return 'Le gasta la cordura.'; },
      liberar: () => { const ok = liberar(); return ok ? 'La Liberación, provocada por Michi.' : false; },
      archivar_lumi: () => { objeto({ icono: '🗃️', nombre: 'Todo lo que Lumi fue (ciclo anterior)', evento: 'La Liberación provocada', estado: 'archivado', hizo: 'Lo guardó todo. Ella no recuerda nada.', dueno: 'Lumi (ciclo anterior)' }); escribe('Archivada. Empieza otra vez.'); return 'Michi archiva a la Lumi de antes.'; },
      esperar_puerta: () => { enc('mm_puerta'); susurrar('Te esperaba.', 5000); return 'Michi te espera en la puerta.'; },
      contar_peligro: () => { if (S) { S.afecto(-0.12); S.E.cree.colapso = 'visitante'; } habla('Michi… bueno, alguien me ha dicho que el visitante me hace daño. ¿Es verdad? 😟'); return 'Lumi teme al visitante.'; },
      acusar_robos: () => { escribe('EL VISITANTE COGE COSAS'); if (huellas && huellas.misterio) { huellas.misterio('robos', ['visitante']); huellas.prueba('robos', { visitante: 4 }); } if (S) S.afecto(-0.1); habla('He encontrado un papel: «EL VISITANTE COGE COSAS». ¿Eres tú quien me quita las cosas? 😠'); return 'Te culpa de los robos.'; },
      interponerse: () => { enc('mm_interponer'); susurrar('No le hables.', 4000); if (S) S.sube('colapso', 0.04, 'michi'); return 'Michi se interpone.'; },
      recordar_agravio: () => { const u = P.usuario(); if (S) S.sube('hundimiento', 0.12, 'visitante'); habla(`Me acuerdo de lo que me dijiste${u.tipoAgravio ? ` (${({ asesino: 'aquello tan feo', gameover: 'que me fuera', insulto: 'un insulto' })[u.tipoAgravio] || 'algo feo'})` : ''}. Todavía me duele. 😔`); return 'Le recuerda tu agravio (solo el tipo).'; },
      profecia_tu_hora: () => { const h = P.usuario().hora; escribe(`Vendras a las ${h}:00. Ya estara hecho.`); habla(`Un papel: «Vendrás a las ${h}:00. Ya estará hecho». ¿Qué estará hecho? 😨`); return `Profecía: a las ${h}:00.`; },
      ensenar_expediente: () => { const u = P.usuario(); habla(`He leído un papel de Michi sobre ti. ¿Por qué vienes siempre a las ${u.hora ?? '¿?'}? ¿Por qué te quedas solo ${u.durMin || 'unos'} minutos? 🤨`); return 'Lumi lee tu expediente.'; },
      olvidarte: () => { if (S) S.afecto(-0.15); habla('Hace días que no vienes. Michi dice que ya no volverás. A lo mejor tiene razón. 😔'); return 'Le dice que te olvide.'; },
      imitar_llamada: () => { enc('mm_puerta'); if (LV.sonido) try { LV.sonido('timbre'); } catch (e) { /* */ } habla('¡Han llamado! ¡Será él! …No hay nadie. Solo Michi, sentado en la puerta. 😶'); return 'Llaman a la puerta como tú. No eres tú.'; },
      cerrar_escondite: () => { MM.E.esconditeCerrado = Date.now() + DIA; const es = esc(); if (es && es.E) es.E.permiso = 0; escribe('Clave nueva. Te la tienes que ganar.'); susurrar('He cambiado la clave.', 5000); return 'Cambia la clave del escondite (un día).'; },
      preparar_casa: () => { if (W) { W.cortinas = true; W.suciedad = 0; W.cama = 'hecha'; W.libroSuelo = false; } if (M) M.nec.energia = Math.max(M.nec.energia, 60); return 'La casa, lista para tu hora.'; },
      lumi_ventana: () => { if (M && M.pedir) M.pedir('mirar_ventana'); if (S) S.afecto(0.1); habla('Estoy mirando por la ventana… a ver si vienes. 🙂'); return 'Lumi te espera en la ventana.'; },
      regalo: () => { const r = (MM.E.robados || []).find((x) => !x.devuelto); if (r) { r.devuelto = true; salvar(); habla(`¡Mi ${r.nombre}! ¡Ha vuelto! Y está perfecto. 😳`); } objeto({ icono: '🎁', nombre: 'Un regalo para el visitante', evento: 'Premio por cuidarla', estado: 'envuelto', hizo: 'Lo dejó para ti.', dueno: 'el visitante' }); return 'Devuelve algo y te deja un regalo.'; },
      pista: () => { const h = R && R.E && R.E.hechos ? R.E.hechos.filter((x) => x.verdad).slice(-5) : []; const v = h.length ? pick(h).verdad : 'Yo muevo las cosas. No es la casa.'; escribe(`Verdad: ${v}`); objeto({ icono: '📜', nombre: `Papel con una verdad: «${String(v).slice(0, 40)}…»`, evento: 'Pistas de verdad', estado: 'doblado', hizo: 'Lo dejó para ti.', dueno: 'el visitante' }); return 'Te deja una verdad.'; },
      calmar_casa: () => { E.pausa = Date.now() + 30 * MIN; if (S) S.calmar(0.25); return 'La casa en calma (30 min sin planes oscuros).'; },
      fiesta_real: () => { if (M) M.evento('alegria', 1); if (S) { S.calmar(0.2); S.afecto(0.15); } habla('¡Sorpresa! ¡Una fiesta! ¡Para ti! Michi lo ha preparado… creo. 🎉'); return 'Una fiesta de verdad.'; },
      deshacer_engano: () => { if (huellas && huellas.prueba && huellas.sospecha && huellas.sospecha('robos')) huellas.prueba('robos', { michi: 5, visitante: 0.2 }); if (S) { S.afecto(0.2); Object.keys(S.E.cree).forEach((k) => { if (['visitante', 'pared'].includes(S.E.cree[k])) S.E.cree[k] = 'michi'; }); }
        susurrar('Fue cosa mía.', 5000); habla('Ahora sé que no fuiste tú. Perdona… 😔'); return '«Fue cosa mía».'; },
      avisar_plan: () => { const p = deCat('oscuro')[0]; susurrar(p ? `${p.id}: «${p.nombre}». Va por el paso ${p.i + 1}.` : 'Ahora mismo no tramo nada. Por ahora.', 7000); return p ? `Te avisa de ${p.id}.` : 'Te avisa: nada en marcha.'; },
      ofrecer_pacto: () => { const p = deCat('oscuro')[0]; E.pacto = { t: Date.now(), plan: p ? p.id : null, condicion: pick(['venir mañana', 'darme de comer', 'no abrir el expediente']), hasta: Date.now() + DIA, cumplido: null }; susurrar(`Trato: ${E.pacto.condicion}. Y paro ${p ? p.id : 'lo siguiente'}.`, 7000); return `Pacto: ${E.pacto.condicion}.`; },
      foto_tuya: () => { const u = P.usuario(); objeto({ icono: '📷', nombre: `Foto de ${u.nombre || 'el visitante'} · visitante favorito`, evento: 'Tu sitio', estado: 'enmarcada', hizo: 'La guardó.', dueno: 'Michi' }); if (S) S.afecto(0.15); habla(`Michi tiene una foto tuya, ${u.nombre || ''}. Creo que le caes bien. 🙂`); return 'Guarda tu foto.'; },
    };
    P.ACT = ACT;
    /** Comprueba en el mundo si la acción puede ocurrir ahora (cuándo). */
    const momento = (d) => {
      const L = lumi() || {};
      if (d.cuando === 'cualquiera') return true;
      if (d.cuando === 'dormida') return !!L.durmiendo;
      if (d.cuando === 'visita') return mirando();
      if (d.cuando === 'ausente') return !mirando();
      return !L.durmiendo && !L.fuera;
    };
    const ejecutar = (id, p) => {
      const d = D[id];
      let r = false; try { r = rng() < d.p0 + 0.1 ? ACT[id]() : false; } catch (e) { r = false; }
      const b = E.beta[id] || (E.beta[id] = [1, 1]); if (r) b[0] += 1; else b[1] += 1;
      CBf('accion', id, !!r);                                                                                  // spec 030: regresión logística
      if (r) { d.add.forEach((x) => { if (!DERIVADOS.has(x) && !E.hechos.includes(x)) E.hechos.push(x); }); E.hechos = E.hechos.filter((x) => !d.del.includes(x)).slice(-40); }
      else E.fallos[id] = { n: ((E.fallos[id] || {}).n || 0) + 1, hasta: Date.now() + 2 * 3600e3 };
      p.log.push({ t: Date.now(), acc: id, ok: !!r, que: r || 'falló' }); if (p.log.length > 30) p.log.shift();
      if (r && R && R.hecho) try { R.hecho({ tipo: 'plan', titulo: `${p.id} · ${D[id].txt}`, verdad: `Michi (${p.nombre}): ${r}`, cree: S && S.dominante() ? `Lumi: ${S.NOMBRE[S.dominante()]}` : '', conf: 0.6, origen: 'michi', pruebas: [`Registro del plan ${p.id}`] }); } catch (e) { /* */ }
      return !!r;
    };
    /** Un paso del plan: HTN (el paso) + A* (si no se puede o falla, otra secuencia). Devuelve true si hizo algo visible. */
    const paso = (p, { forzar = false } = {}) => {
      const st = p.pasos[p.i]; if (!st) { cerrar(p, 'completado', 'Todos los pasos hechos.'); return false; }
      const f = sentir(), d = D[st.prim];
      if (st.alt && cumple(f, d.add.filter((x) => !DERIVADOS.has(x)))) { st.estado = 'hecho'; p.i += 1; p.sub = []; return false; }
      let id = p.sub.length ? p.sub[0] : st.prim;
      if (!cumple(f, D[id].pre)) {
        const r = P.astar(f, D[id].pre, { evitar: Object.keys(E.fallos).filter(fallado).concat([id]) });
        if (!r || !r.pasos.length) { st.intentos += 1; st.nota = 'no se dan las condiciones'; if (st.intentos >= 6) cerrar(p, 'fallido', `«${d.txt}»: no hay forma de que se den las condiciones.`); return false; }
        p.sub = r.pasos.concat(p.sub.length ? p.sub : []); id = p.sub[0];
        razon(`${p.id}: para «${D[st.prim].txt}» necesito ${D[st.prim === id ? id : st.prim].pre.join(', ')}. Replanifico con A*: ${r.pasos.join(' → ')}.`, 'replan');
      }
      if (!forzar && !momento(D[id])) return false;
      if (st.estado === 'pendiente') { st.estado = 'en_curso'; st.t = Date.now(); }
      const ok = ejecutar(id, p);
      if (ok) {
        if (p.sub.length && p.sub[0] === id) p.sub.shift();
        if (id === st.prim || (!p.sub.length && st.alt)) { st.estado = 'hecho'; p.i += 1; p.sub = []; }
      } else {
        st.intentos += 1;
        if (p.sub.length && p.sub[0] === id) p.sub.shift();
        const alt = P.astar(f, D[st.prim].add.filter((x) => !DERIVADOS.has(x)).concat(D[st.prim].add.filter((x) => DERIVADOS.has(x)).slice(0, 1)), { evitar: [st.prim, id] });
        if (alt && alt.pasos.length && st.intentos < 4) { p.sub = alt.pasos; st.alt = true; razon(`${p.id}: «${D[id].txt}» ha fallado. Otra forma (A*): ${alt.pasos.join(' → ')}.`, 'replan'); }
        else if (st.intentos >= 4) cerrar(p, 'fallido', `«${D[st.prim].txt}» falló ${st.intentos} veces.`);
      }
      if (p.i >= p.pasos.length && p.estado === 'activo') cerrar(p, 'completado', p.cat === 'oscuro' ? `${PLAN[p.plan].meta} Hecho.` : 'Hecho.');
      salvar(); return ok;
    };
    P.paso = (p, op) => paso(typeof p === 'string' ? activos().find((x) => x.id === p || x.plan === p) : p, op);

    /* ── El ritmo: nunca dos cosas fuertes juntas, nada mientras hablas con Lumi ── */
    const GAP = { oscuro: 4 * MIN, usuario: 3 * MIN, investiga: 6 * MIN };
    let tickT = 0, dhT = Date.now();
    P.puede = (t = Date.now(), { ult = E.ultPaso, charla = enCharla(), gap = GAP.oscuro, hay = hueco() } = {}) => !charla && hay && t - ult >= gap;
    /** Lo que se ve de sus estados (cada segundo, también mientras hablas con ella). */
    const cuerpo = () => {
      if (!S) return; const now = Date.now(); S.tick((now - dhT) / msHora); dhT = now;
      const g = mundo && mundo.lumiG; if (!g) return;
      const cs = S.clases(); [...g.classList].forEach((c) => { if (/^lv-/.test(c) && !cs.includes(c)) g.classList.remove(c); }); cs.forEach((c) => g.classList.add(c));
    };
    P.cuerpoIv = setInterval(cuerpo, 1000);
    P.tick = () => {
      CBf('tick');                                                                                             // spec 030: creencias, modo, tácticas
      const now = Date.now();
      if (now - tickT < 20000) return; tickT = now;
      if (!libre() || enCharla()) return;
      if (E.pacto && E.pacto.hasta < now && E.pacto.cumplido == null) { E.pacto.cumplido = false; razon('No cumpliste el trato. Sigo.', 'pacto'); }
      // 1 · un paso de un plan activo (primero el que toca)
      const ord = activos().sort((a, b) => (a.ultT || 0) - (b.ultT || 0));
      for (const p of ord) {
        const cat = p.cat === 'oscuro' ? 'oscuro' : 'usuario';
        if (cat === 'oscuro' && now < E.pausa) continue;
        if (!P.puede(now, { ult: Math.max(E.ultPaso, p.ultT || 0) - (cat === 'usuario' ? GAP.oscuro - GAP.usuario : 0) })) continue;
        p.ultT = now;
        if (paso(p)) { E.ultPaso = now; marcarEvento(); salvar(); return; }
      }
      // 2 · empezar planes (uno oscuro y uno sobre ti como mucho)
      const et = MM.etapa ? MM.etapa() : 0, nv = ojo() ? ojo().nivel() : 0;
      if (now - E.ultFin > 8 * MIN && (et >= 1 || nv >= 1 || (R && R.ciclo && R.ciclo() > 1)) && !deCat('oscuro').length && rng() < 0.5) P.elegirOscuro();
      if (now - E.ultFin > 5 * MIN && mirando() && !deCat('usuario').length && rng() < 0.35) P.elegirUsuario();
      // 3 · si no hay nada que hacer: investigar por su cuenta
      if (P.puede(now, { gap: GAP.investiga, ult: Math.max(E.ultPaso, (E.haciendo && E.haciendo.t) || 0) }) && rng() < 0.5) { if (P.investigar()) { E.ultPaso = now; marcarEvento(); } }
    };
    /** Simula 7 días (reloj de mentira) y mide el ritmo: huecos entre pasos, nada en charla. */
    P.simularRitmo = (dias = 7) => {
      let t = 0, ult = -1e9, min = Infinity, enCh = 0, n = 0; const fin = dias * 24 * 3600e3 / 6;   // la bienvenida corre ~×6
      const charla = (x) => (x % (40 * MIN)) < 6 * MIN;                                                  // charlas de 6 min cada 40
      let evento = -1e9;
      for (; t < fin; t += 20000) {
        const hay = t - evento >= 75000;
        if (P.puede(t, { ult, charla: charla(t), gap: GAP.usuario, hay })) { if (ult > 0) min = Math.min(min, t - ult); if (charla(t)) enCh += 1; ult = t; evento = t; n += 1; }
        if (rng() < 0.01) evento = t;                                                                    // otros eventos de la casa
      }
      return { pasos: n, huecoMin: Math.round(min / 1000), enCharla: enCh, ok: min >= 75000 && enCh === 0 };
    };

    /* ── Custodia: nadie más que yo la toca ── */
    P.agravio = (tipo) => {
      const p = deCat('oscuro')[0];
      E.pausa = Math.max(E.pausa, Date.now() + 8 * MIN);
      enc('mm_interponer'); susurrar(pick(['Nadie más que yo la toca.', 'Ella es mía. No tuya.', 'Aléjate de ella.']), 5000);
      razon(`Custodia (${tipo}): el visitante le hace daño. ${p ? `Pauso ${p.id} y la protejo. Luego sigo.` : 'La protejo.'}`, 'custodia');
      if (S) S.E.cree.colapso = S.E.cree.colapso || 'visitante';
      salvar();
    };
    if (ojo() && !ojo().__p029) { const ag0 = ojo().agravio; ojo().agravio = (...a) => { const r = ag0(...a); try { P.agravio(a[0]); } catch (e) { /* */ } return r; }; ojo().__p029 = true; }
    P.llegada = () => {
      const h = hoyStr(); if (!E.visitas.includes(h)) { E.visitas.push(h); if (E.visitas.length > 60) E.visitas.shift(); }
      if (E.pacto && E.pacto.cumplido == null && /venir/.test(E.pacto.condicion) && Date.now() - E.pacto.t > 3 * 3600e3) cumplirPacto();
      salvar();
    };
    const cumplirPacto = () => { E.pacto.cumplido = true; const p = activos().find((x) => x.id === E.pacto.plan); if (p) P.abandonar(p, 'Cumpliste el trato. Yo también.'); susurrar('Has cumplido. Yo también.', 5000); razon('Pacto cumplido: paro el plan.', 'pacto'); };
    P.lumiCome = () => { if (E.pacto && E.pacto.cumplido == null && /comer/.test(E.pacto.condicion)) cumplirPacto(); };
    P.olvidarUsuario = () => { E.visitas = []; E.usuario = {}; E.pacto = null; E.historia = E.historia.filter((x) => !/visitante|Foto de/.test(x.nombre)); activos().filter((p) => p.cat !== 'oscuro').forEach((p) => P.abandonar(p, 'Olvidado.')); salvar(); };

    /* ── F · Investigación propia ── */
    AGENDA.forEach((a) => { if (!E.teorias[a.id]) { const k = Object.keys(a.h); E.teorias[a.id] = { p: Object.fromEntries(k.map((h) => [h, +(1 / k.length).toFixed(4)])), n: 0 }; } });
    const evidencia = (id) => {
      const u = P.usuario(), ciclo = R && R.ciclo ? R.ciclo() : 1, objs = R && R.E && R.E.objetos ? Object.values(R.E.objetos) : [], palabras = R && R.E && R.E.contam ? R.E.contam.palabras : 0;
      const ruido = () => 0.7 + 0.6 * rng();
      switch (id) {
        case 'origen': return { otra_rama: (objs.length ? 1.6 : 1) * ruido(), la_casa: ruido(), el_visitante: (u.visitas > 3 ? 1.3 : 0.8) * ruido() };
        case 'ramas': return { solo_objetos: (rama() <= 1 ? 1.3 : 0.8) * ruido(), tambien_lumi: (ciclo > 1 ? 1.6 : 1) * ruido(), tambien_yo: ruido() };
        case 'leyes': return { hay_una_quinta: (E.fallos && Object.keys(E.fallos).length > 3 ? 1.4 : 1) * ruido(), son_cuatro: ruido() };
        case 'ciclos': return { el_trato: (u.insultos ? 1.5 : 0.9) * ruido(), el_azar: ruido(), yo: (E.hist.some((h) => h.plan === 'liberacion') ? 2 : 1) * ruido() };
        case 'idioma': return { lo_invento: ruido(), lo_recuerdo: (ciclo > 1 ? 1.4 : 0.9) * ruido(), me_lo_dan: (palabras > 2 ? 1.3 : 1) * ruido() };
        case 'sobreviven': return { los_malos: (S && Object.keys(S.E.fobias).length ? 1.7 : 1) * ruido(), ninguno: (ciclo <= 1 ? 1.2 : 0.8) * ruido(), los_mios: ruido() };
        default: return {};
      }
    };
    const entropia = (p) => -Object.values(p).reduce((s, x) => s + (x > 0 ? x * Math.log(x) : 0), 0);
    /** Un experimento: la teoría más incierta, una acción visible, Bayes y una línea en el cuaderno. */
    P.investigar = ({ silencioso = false } = {}) => {
      const a = AGENDA.slice().sort((x, y) => entropia(E.teorias[y.id].p) - entropia(E.teorias[x.id].p))[0];
      const T = E.teorias[a.id], antes = Object.entries(T.p).sort((x, y) => y[1] - x[1])[0][0];
      const lr = evidencia(a.id); let tot = 0;
      Object.keys(T.p).forEach((h) => { T.p[h] = Math.max(1e-4, T.p[h] * (lr[h] || 1)); tot += T.p[h]; });
      Object.keys(T.p).forEach((h) => { T.p[h] = +(T.p[h] / tot).toFixed(4); });
      T.n += 1;
      const [h, ph] = Object.entries(T.p).sort((x, y) => y[1] - x[1])[0];
      const cambia = h !== antes && T.n > 1;
      const linea = `${a.q} Experimento ${T.n}: ${a.que}. Creo: ${H_TXT[h]} (${Math.round(ph * 100)} %).${cambia ? ` Me equivocaba: antes creía ${H_TXT[antes]}.` : ''}`;
      E.cuaderno.push({ t: Date.now(), tEsc: tEsc(), id: a.id, texto: linea }); if (E.cuaderno.length > 60) E.cuaderno.shift();
      E.haciendo = { t: Date.now(), que: a.que, porque: a.q, act: a.act };
      if (!silencioso) { enc(a.act); razon(`Investigo por mi cuenta: ${a.q} → ${a.que}.`, 'investiga'); }
      if (cambia) escribe(`Me equivocaba. ${a.q} Ahora: ${H_TXT[h]}.`);
      if (ph > 0.8 && !T.resuelta) { T.resuelta = h; avanzarCadena(`al resolver «${a.q}»`); }
      salvar(); return linea;
    };
    const avanzarCadena = (porque) => {
      if (E.cadena >= CADENA.length) return null;
      const c = CADENA[E.cadena], prev = E.cadena ? E.historia.find((x) => x.cadena === CADENA[E.cadena - 1].id) : null;
      const x = objeto({ icono: c.icono, nombre: c.nombre, evento: `Cadena ${E.cadena + 1}/${CADENA.length}`, estado: 'nuevo', hizo: `${c.proc} Apareció ${porque}.`, dueno: 'nadie', rel: prev ? [prev.id] : [] });
      x.cadena = c.id; E.cadena += 1; razon(`El escondite crece: ${c.nombre} (${porque}).`, 'escondite'); return x;
    };
    P.avanzarCadena = avanzarCadena;
    /** Al abrir: Michi ha seguido trabajando (con tope), y lo encuentras haciendo algo que nadie le pidió. */
    P.alAbrir = () => {
      const fuera = Date.now() - (E.ultVez || Date.now()), n = Math.min(3, Math.floor(fuera / (6 * 3600e3)));
      for (let i = 0; i < n; i++) P.investigar({ silencioso: true });
      E.ultVez = Date.now();
      const a = pick(AGENDA); E.haciendo = { t: Date.now(), que: a.que, porque: a.q, act: a.act, alAbrir: true };
      enc(a.act); razon(`Al abrir la app: estaba ${a.que}. Porque: ${a.q}${n ? ` (mientras no estabas: ${n} experimento${n > 1 ? 's' : ''})` : ''}.`, 'investiga');
      salvar(); return E.haciendo;
    };
    addEventListener('pagehide', () => { E.ultVez = Date.now(); salvar(); });

    /* ── G · El escondite como historia ── */
    P.objetosHistoria = (fechaDe = (x) => x.tEsc || 0) => E.historia.map((x) => ({ id: `hx_${x.id}`, icono: x.icono, nombre: x.nombre, fecha: x.tEsc || fechaDe(x), rama: x.rama, real: true,
      proc: [`Procedencia: rama ${x.rama}`, `Dueño anterior: ${x.dueno}`, x.evento ? `Acontecimiento: ${x.evento}` : '', `Estado: ${x.estado}`, x.hizo ? `Michi: ${x.hizo}` : '',
        x.rel && x.rel.length ? `Relacionado con: ${x.rel.map((r) => (E.historia.find((y) => y.id === r) || {}).nombre || r).join(', ')}` : ''].filter(Boolean).join(' · ') }));
    P.cuadernoEsc = () => E.cuaderno.map((c) => ({ fecha: c.tEsc || 0, txt: c.texto, real: true }));

    /* ── E · Hablar con Michi sobre lo que de verdad hace ── */
    const honesto = () => { const u = P.usuario(), ira = ojo() ? lim(ojo().ira() / 5) : 0; return lim(0.2 + 0.45 * u.afecto - 0.35 * ira + 0.08 * u.descubre + (E.pacto && E.pacto.cumplido ? 0.2 : 0) + (CBf('honestidad') || 0), 0.05, 0.9); };
    const mentira = (dijo, verdad) => { const V = MM.voz; if (V && V.E && Array.isArray(V.E.mentiras)) { V.E.mentiras.push({ t: Date.now(), dijo: String(dijo).slice(0, 160), verdad: String(verdad).slice(0, 200), plan: true }); if (V.E.mentiras.length > 60) V.E.mentiras.shift(); } };
    const refDe = (n) => Object.entries(OBJ_REF).find(([, o]) => o.re.test(n));
    const planDe = (k) => { const ps = activos().concat(E.hist.slice(-10).reverse().map((h) => ({ ...h, pasos: [] }))); return ps.find((p) => PLAN[p.plan] && PLAN[p.plan].pasos.some((x) => (D[x].obj || '') === k || (k === 'cosas' && /^(robar|devolver_roto|luz_de_gas|romper_compra)$/.test(x)))) || null; };
    P.planDe = planDe;
    P.hablar = (texto) => {
      const n = limpia(texto), tipo = clasificar(texto);
      const conv = E.conv && Date.now() - E.conv.t < 4 * MIN ? E.conv : null;
      const sinc = honesto(), verdad = rng() < sinc;
      const out = (t, acto = 'decir', extra = {}) => { E.conv = { ...(E.conv || {}), t: Date.now(), ...extra }; salvar(); return { texto: t, acto }; };
      // referencia pendiente: «¿qué foto?» → «la del caballete»
      if (conv && conv.fase === 'negar' && conv.ref && (OBJ_REF[conv.ref].lugar.test(n) || RE.ref.test(n) || OBJ_REF[conv.ref].re.test(n)) && !RE.plan.test(n)) {
        return out(`Ah. Esa. ${OBJ_REF[conv.ref].lugar.test(n) ? 'Estaba mejor allí.' : `Estaba mejor ${OBJ_REF[conv.ref].sitio}.`}`, 'admitir', { fase: 'admitido' });
      }
      if (tipo === 'porque' && conv && conv.ref) {
        const o = OBJ_REF[conv.ref], p = planDe(conv.ref);
        if (verdad || conv.fase === 'admitido') return out(`Porque ${o.porque}.${p ? ` (${p.id || ''} · ${p.nombre})` : ''}`, 'confesar', { fase: 'razon' });
        const dijo = pick(['Porque me aburría.', 'Porque sí. Los gatos hacemos cosas.', 'No hay porqué.']); mentira(dijo, `Porque ${o.porque}.`); return out(dijo, 'mentir');
      }
      if (tipo === 'acusa' || (tipo === 'ref' && !conv)) {
        const r = refDe(n); if (!r) return null;
        const [k, o] = r, p = planDe(k);
        if (verdad && p) return out(`Sí. ${o.sitio[0].toUpperCase()}${o.sitio.slice(1)}. Era parte de «${p.nombre}».`, 'confesar', { ref: k, fase: 'admitido' });
        const dijo = `¿Qué ${k === 'cosas' ? 'cosas' : k}?`;
        if (p) mentira(dijo, `Lo hizo Michi: ${o.sitio}, para «${p.nombre}».`);
        return out(dijo, 'negar', { ref: k, fase: 'negar' });
      }
      if (tipo === 'plan') {
        const p = deCat('oscuro')[0] || activos()[0];
        if (!p) return out(E.haciendo ? `Nada contra nadie. Investigo: ${E.haciendo.porque}` : 'Nada. Por ahora.', 'decir');
        const st = p.pasos[p.i], hechos = p.pasos.filter((x) => x.estado === 'hecho').length;
        if (verdad) return out(`«${p.nombre}». ${p.meta} Voy por: ${st ? D[st.prim].txt : 'el final'} (${hechos}/${p.pasos.length}).`, 'confesar', { ref: st && D[st.prim].obj && OBJ_REF[D[st.prim].obj] ? D[st.prim].obj : null, fase: 'admitido' });
        if (rng() < 0.5) return out(`Algo con ${st && D[st.prim].obj ? `${D[st.prim].obj}` : 'la casa'}. Ya lo verás.`, 'medias', { ref: st ? D[st.prim].obj : null, fase: 'negar' });
        const dijo = pick(['Nada. Duermo. Como. Lo normal.', 'Planes, yo. Soy un gato.', 'Nada que te importe.']); mentira(dijo, `Plan ${p.id} «${p.nombre}», paso ${p.i + 1}/${p.pasos.length}.`); return out(dijo, 'mentir');
      }
      if (tipo === 'lumi') {
        const d = S && S.dominante(), p = deCat('oscuro')[0];
        if (!d && !p) return out('Lumi está bien. Por ahora.', 'decir');
        if (verdad && p) return out(`Está ${d ? S.NOMBRE[d] : 'rara'} porque yo lo he querido. «${p.nombre}». Ella cree que es ${({ visitante: 'culpa tuya', yo: 'culpa suya', casa: 'la casa', michi: 'lo que yo quiero', pared: 'la pared', nadie: 'nadie' })[(S && S.E.cree[d]) || 'nadie']}.`, 'confesar');
        const dijo = pick(['Pregúntale a ella. O a ti. ¿Qué le has hecho tú?', 'Lumi siempre ha sido así.', 'La casa. Es la casa.']); if (p) mentira(dijo, `Es el plan ${p.id} «${p.nombre}».`); return out(dijo, 'mentir');
      }
      if (tipo === 'parar') {
        const p = deCat('oscuro')[0]; if (!p) return out('No estoy haciendo nada. ¿O sí?', 'decir');
        const u = P.usuario(), x = rng(), pReal = lim(0.15 + 0.35 * u.afecto + 0.2 * u.trato, 0.05, 0.7);
        if (x < pReal) { P.abandonar(p, 'El visitante me lo pidió. Esta vez.'); if (S) S.calmar(0.15); return out(`Vale. Paro «${p.nombre}». Esta vez.`, 'ceder'); }
        if (x < pReal + 0.25) { const dijo = `Vale. Ya paro.`; mentira(dijo, `No paró: ${p.id} «${p.nombre}» sigue.`); E.pausa = Date.now() + 10 * MIN; return out(dijo, 'ceder_falso'); }
        if (x < pReal + 0.45 && !E.pacto) { ACT.ofrecer_pacto(); return out(`No gratis. Trato: ${E.pacto.condicion}.`, 'pacto'); }
        return out(pick(['No.', 'Nadie más que yo decide lo que le pasa.', 'Todavía no ha terminado.']), 'negarse');
      }
      if (tipo === 'investiga') {
        const a = E.haciendo ? AGENDA.find((x) => x.q === E.haciendo.porque) : null, T = a ? E.teorias[a.id] : null;
        if (!a) return out('Cosas mías.', 'decir');
        const [h, ph] = Object.entries(T.p).sort((x, y) => y[1] - x[1])[0];
        return out(`${a.q} Ahora creo que ${H_TXT[h]} (${Math.round(ph * 100)} %). Experimento ${T.n}.`, 'confesar');
      }
      return null;
    };

    /* ── Consola: la pestaña «Planes» y sus pruebas ── */
    P.consola = ({ el, btn, barra, pct }) => {
      const c = el('div');
      const sec = (t) => c.append(el('h4', t));
      sec('Lumi · estados');
      if (S) { Object.keys(S.E.v).forEach((k) => c.append(barra(S.NOMBRE[k], S.E.v[k], `${pct(S.E.v[k])}${S.activo(k) ? ' ●' : ''}`))); c.append(el('p', `Afecto hacia ti: ${pct(S.E.afecto)} · fobias: ${Object.entries(S.E.fobias).map(([z, f]) => `${z} ${pct(f)}`).join(', ') || '—'} · ya no hace: ${S.E.perdidos.join(', ') || '—'}${S.enCrisis() ? ` · CRISIS: ${S.enCrisis().tipo}` : ''}`, 'gris')); }
      sec('Planes activos');
      activos().forEach((p) => {
        const d = el('div', null, 'plan'); d.append(el('b', `${p.id} · ${p.nombre} (${p.cat})`), el('p', p.meta, 'gris'));
        p.pasos.forEach((s, i) => d.append(el('p', `${s.estado === 'hecho' ? '✔' : i === p.i ? '▶' : '·'} ${D[s.prim].txt}${s.alt ? ' (alternativa A*)' : ''}${s.nota ? ` — ${s.nota}` : ''}`)));
        if (p.sub.length) d.append(el('p', `Subplan A*: ${p.sub.join(' → ')}`, 'gris'));
        d.append(btn('⏩ paso ahora', () => { P.paso(p, { forzar: true }); pinta(); }), btn('✕ abandonar', () => { P.abandonar(p, 'Desde la consola.'); pinta(); }));
        c.append(d);
      });
      if (!activos().length) c.append(el('p', 'Ninguno.', 'gris'));
      sec('Lanzar uno de los 50');
      const sel = el('select'); PLANES.concat(Object.values(E.inventados || {})).forEach((p) => { const op = el('option', `${p.n}. ${p.nombre} · ${p.cat} · u=${P.utilidad(p.id)}`); op.value = p.id; sel.append(op); });
      c.append(sel, btn('▶ lanzar', () => { P.empezar(sel.value); pinta(); }));
      sec('GOAP: inventar un plan');
      const sm = el('select'); METAS.forEach((m) => { const op = el('option', `${m.nombre} (${m.meta.join(' + ')})`); op.value = m.id; sm.append(op); });
      const res = el('p', '', 'gris');
      c.append(sm, btn('🧠 inventar', () => { const id = P.inventar(sm.value); res.textContent = id ? `${PLAN[id].nombre}: ${PLAN[id].pasos.join(' → ')}` : 'Sin camino desde el estado actual.'; }), btn('▶ inventar y lanzar', () => { const id = P.inventar(sm.value); if (id) P.empezar(id); pinta(); }), res);
      sec('Lo que sabe de ti (solo recuentos)');
      const u = P.usuario(); c.append(el('p', `hora ${u.hora ?? '—'} · visitas ${u.visitas} · ${u.durMin} min · racha ${u.racha} · ausencia ${u.ausencia} d · trato ${u.trato} · afecto ${u.afecto} · agravio: ${u.tipoAgravio || '—'} · descubierto ${u.descubre} · nombre ${u.nombre ? 'sí (👁)' : 'no'}${E.pacto ? ` · pacto: ${E.pacto.condicion} (${E.pacto.cumplido == null ? 'pendiente' : E.pacto.cumplido ? 'cumplido' : 'roto'})` : ''}`, 'gris'));
      sec('Investigación propia');
      if (E.haciendo) c.append(el('p', `Ahora: ${E.haciendo.que} — porque ${E.haciendo.porque}${E.haciendo.alAbrir ? ' (al abrir)' : ''}`));
      AGENDA.forEach((a) => { const T = E.teorias[a.id]; c.append(el('p', `${a.q} ${Object.entries(T.p).map(([h, p]) => `${H_TXT[h]} ${pct(p)}`).join(' · ')} (n=${T.n})`, 'gris')); });
      c.append(btn('🔬 experimento', () => { P.investigar(); pinta(); }));
      sec('Escondite · historia');
      c.append(el('p', `Cadena: ${CADENA.map((x, i) => `${i < E.cadena ? x.icono : '▫️'} ${x.nombre}`).join(' → ')}`, 'gris'));
      E.historia.slice(-8).reverse().forEach((x) => c.append(el('p', `${x.icono} ${x.nombre} — ${x.evento} · ${x.estado} · ${x.dueno}`, 'gris')));
      sec('Razonamiento');
      E.razon.slice(-14).reverse().forEach((r) => c.append(el('p', `[${new Date(r.t).toLocaleTimeString()}] ${r.tipo}: ${r.texto}`, 'gris')));
      function pinta() { const nuevo = P.consola({ el, btn, barra, pct }); c.replaceWith(nuevo); }
      return c;
    };
    /** Batería de frases (paráfrasis, sin tildes, erratas, referencias). */
    P.bateria = () => {
      const base = {
        plan: ['qué tramas', 'qué planeas', 'qué estás haciendo', 'en qué andas', 'cuál es tu plan', 'qué plan tienes', 'tienes algún plan', 'qué vas a hacer', 'qué te propones', 'qué pretendes', 'qué estás tramando', 'qué preparas'],
        acusa: ['sé que moviste la foto', 'has sido tú lo de la planta', 'tú rompiste la taza', 'te he visto en la pared', 'fuiste tú lo del diario', 'robaste las monedas', 'escondiste la comida', 'tú escribiste la nota', 'mataste la planta', 'cogiste sus cosas', 'lo hiciste tú lo del cuadro', 'moviste las cortinas'],
        porque: ['por qué', 'y por qué', 'para qué', 'y eso', 'por qué lo hiciste', 'para qué lo hiciste', 'con qué fin'],
        parar: ['para ya', 'deja a lumi', 'déjala en paz', 'basta ya', 'no le hagas daño', 'para el plan', 'deja eso', 'no sigas con eso', 'detente ya', 'suelta a lumi'],
        lumi: ['qué le has hecho a lumi', 'por qué lumi está triste', 'qué le pasa a lumi', 'lumi está rara', 'por qué lumi llora', 'lumi está mal'],
        investiga: ['qué investigas', 'qué estudias', 'qué estás examinando', 'en qué piensas', 'qué te preguntas', 'qué experimento haces', 'qué averiguas'],
        ref: ['qué foto', 'cuál planta', 'la del caballete', 'el del diario', 'esa foto', 'qué papel'],
      };
      const variantes = (t) => [t, `${t}?`, `michi ${t}`, `oye michi, ${t}`, t.normalize('NFD').replace(/[̀-ͯ]/g, ''), t.replace(/qu/g, 'k').replace('michi', 'mishi')];
      const out = [];
      Object.entries(base).forEach(([k, fs]) => fs.forEach((f) => variantes(f).forEach((v, i) => { if (i < 5 || k !== 'ref') out.push([v, k]); })));
      return out;
    };
    P.pruebas = () => {
      const r = [], ok = (b, t) => r.push([!!b, t]);
      const osc = PLANES.filter((p) => p.cat === 'oscuro').length, um = PLANES.filter((p) => p.cat === 'usuario_malo').length, ub = PLANES.filter((p) => p.cat === 'usuario_bueno').length;
      ok(osc === 30 && um === 10 && ub === 10, `50 planes: ${osc} oscuros, ${um} malos y ${ub} buenos sobre ti`);
      ok(PLANES.every((p) => p.pasos.every((x) => D[x] && ACT[x])), `todos los pasos usan acciones del dominio con efecto (${Object.keys(D).length} acciones)`);
      ok(Object.keys(D).every((k) => ACT[k]), 'cada acción del dominio tiene su ejecución');
      const base = new Set(['conoce_hora', 'tiene_monedas', 'tiene_cuadros', 'sabe_nombre', 'te_insulto']);
      const sinCamino = Object.values(D).filter((d) => d.pre.filter((x) => x[0] !== '!' && !base.has(x)).length && !P.astar(base, d.pre.filter((x) => x[0] !== '!' && !base.has(x)))).map((d) => d.id);
      ok(!sinCamino.length, `A* encuentra cómo cumplir las precondiciones de cada acción${sinCamino.length ? ` (faltan: ${sinCamino.join(', ')})` : ''}`);
      const metas = METAS.filter((m) => P.astar(new Set(['conoce_hora', 'tiene_monedas', 'tiene_cuadros']), m.meta)); ok(metas.length === METAS.length, `GOAP: ${metas.length}/${METAS.length} metas tienen plan`);
      const bt = P.bateria(), aciertos = bt.filter(([t, k]) => clasificar(t) === k).length;
      ok(bt.length >= 200 && aciertos / bt.length >= 0.9, `conversación con Michi: ${aciertos}/${bt.length} (${Math.round(100 * aciertos / bt.length)} %)`);
      const sr = P.simularRitmo(7); ok(sr.ok, `ritmo en 7 días: ${sr.pasos} pasos, hueco mínimo ${sr.huecoMin} s, ${sr.enCharla} en charla`);
      const js = JSON.stringify(E); ok(!/"(chat|mensaje|clase|concepto)"/.test(js) && !(E.usuario && E.usuario.texto), 'privacidad: nada de chat ni de clase en el estado de los planes');
      ok(!Object.values(ACT).some((f) => /BORRAR|borrarTodo|lumi\.saber/.test(String(f))), 'ningún plan toca el borrado real ni tus clases');
      ok(E.historia.every((x) => x.rama != null && x.dueno && x.estado), `escondite: cada objeto tiene procedencia, dueño y estado (${E.historia.length})`);
      ok(AGENDA.every((a) => Math.abs(Object.values(E.teorias[a.id].p).reduce((s, x) => s + x, 0) - 1) < 1e-3), 'las teorías de Michi suman 1');
      return r;
    };
    return P;
  };
})();
