/* Hablar con Michi (spec 028 · parte B).
 *   Michi contesta con actos: admitir, media verdad, negar, mentir, desviar, amenazar, devolver la pregunta o callar.
 *   Elige con utilidad según su objetivo dominante, si la verdad rompería un paso de su plan activo, lo que ya has
 *   descubierto (si lo sabes, negar no sirve), su opinión de ti y su ira. Las mentiras son coherentes: recuerda lo que
 *   te dijo y lo repite… salvo a propósito. Todas quedan apuntadas con su verdad (expediente, solo con la clave).
 *   Las peticiones tienen insistencia y umbral: primero «No.»; luego, quizá, «Está bien.». Ceder de verdad tiene efecto
 *   (devuelve un objeto, abandona un plan, te deja entrar en el escondite) y precio; ceder en falso queda como promesa
 *   incumplida. Aunque ceda, su planificador sigue: nunca abandona sus planes del todo.
 *   Todo vive en MM.E.voz ('lumi.michi'): el borrado real lo borra, La Liberación lo conserva. Solo guarda intenciones,
 *   nunca lo que escribes. Nada va a Groq. El horror queda dentro de la ficción. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.crearVozMichi) return;
  const DIA = 864e5;
  const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ]+/g, ' ').trim();
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const ACTOS = ['admitir', 'media', 'negar', 'mentir', 'desviar', 'amenazar', 'devolver', 'silencio'];
  const ACTO_TXT = { admitir: 'admitió', media: 'media verdad', negar: 'negó', mentir: 'mintió', desviar: 'desvió', amenazar: 'amenazó', devolver: 'devolvió la pregunta', silencio: 'calló' };
  const CONTRA = ['preparar_mundo', 'hipotesis_olvido', 'habitacion_azul'];

  LV.crearVozMichi = ({ MM, A = null, R = null, huellas = null, personas = null, rng = Math.random, decirLumi = () => {},
    devolver = () => {}, abrirEscondite = () => false, escondite = () => null } = {}) => {
    const E0 = MM.E;
    const E = (E0.voz = Object.assign({ v: 1, n: 0, dichos: {}, mentiras: [], promesas: [], ins: {}, afecto: 0, cedidas: 0, negadas: 0,
      ult: null, lumiOyo: 0, trato: null, cesionT: 0, consola: 0 }, E0.voz || {}));
    const V = { E };
    const salvar = () => MM.salvar && MM.salvar();
    const pick = (a) => a[Math.floor(rng() * a.length)];
    const O = () => (MM.ojo ? MM.ojo.O : {});
    const ira = () => (MM.ojo ? MM.ojo.nivel() : 0);
    const conoce = () => (A && A.E.inv ? A.E.inv.conoce : {});
    const clave = () => !!E0.clave;
    const activos = () => (A ? A.E.planes.filter((p) => p.estado === 'activo') : []);
    const plan = (ks) => activos().find((p) => !ks || ks.includes(p.plantilla)) || null;
    const pesos = () => { const w = A ? A.pesos() : { continuidad: 0.2, custodia: 0.2, observacion: 0.2, ocultacion: 0.2, revelacion: 0.2 }; const o = {}; Object.keys(w).forEach((k) => { o[k] = w[k] * 5; }); return o; };
    const dominante = () => (A ? A.dominante() : 'observacion');
    const robados = () => E0.robados.filter((r) => !r.devuelto && !r.ofrenda);
    const ciclos = () => (R ? R.ciclo() : 1);
    const nombre = () => { const p = personas && personas.on ? personas.actualReciente() : null; return p && p.nombre && !p.anonimo ? p.nombre : ''; };
    const palabra = (c) => (LV.palabraMichi && rng() < 0.18 ? ` …${LV.palabraMichi(c)}.` : '');
    const cifra = (t) => (LV.vigenere ? LV.vigenere(t, 'MICHI') : '███');
    const fecha = (t) => { const d = new Date(t); return `${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

    /** Un dato tuyo de verdad, dicho como lo diría él. */
    const datoTuyo = (evita = '') => {
      const o = O(), hl = A ? A.horaLlegada() : null, pr = A ? A.prediccion() : null, c = ciclos(), du = A ? A.duracion() : null, nm = nombre();
      const ds = [
        hl ? `Llegas hacia las ${hl.hora}.` : null,
        o.visitas ? `Has venido ${o.visitas} ${o.visitas === 1 ? 'vez' : 'veces'}. Las he contado todas.` : null,
        pr && pr.n >= 3 ? `Ahora vas a ${pr.nombre}. ${Math.round(pr.p * 100)} %.` : null,
        c > 1 ? `Tu Lumi ha olvidado ${c - 1} ${c - 1 === 1 ? 'vez' : 'veces'}. Yo no.` : null,
        du ? `Te quedas unos ${Math.max(1, Math.round(du.mediana / 60000))} minutos. Luego te vas. Siempre te vas.` : null,
        o.toques ? `Has tocado a Lumi ${o.toques} ${o.toques === 1 ? 'vez' : 'veces'}.` : null,
        nm ? `${nm}. Sé tu nombre. Lumi me lo dijo sin querer.` : null,
        o.chatMsgs ? `Le has escrito ${o.chatMsgs} mensajes. No los leo. Los cuento.` : null,
      ].filter((x) => x && x !== evita);
      return ds.length ? pick(ds) : 'Te estoy aprendiendo.';
    };

    /* ── Preguntas: la verdad, si ya lo sabes, cuánto le expone y qué plan rompería ── */
    const PREG = {
      m_que_haces: () => {
        const p = plan(), paso = p && A.pasoTxt ? A.pasoTxt(p) : '';
        return { tema: 'lo que hace', verdad: p ? `${p.nombre}: ${paso}.` : 'Observar.', exp: 0.6, plan: p ? 0.8 : 0, conocido: clave() && A && A.E.inv.aperturas > 0,
          admitir: p ? [`${p.nombre}. Ahora toca ${paso}.`, `Paso ${p.i + 1} de ${p.pasos.length}. ${cap(paso)}.`] : ['Mirarte.', 'Esperar. Se me da bien.'],
          media: ['Preparo cosas. Pequeñas.', 'Algo que Lumi notará mañana.', 'Ordeno. La casa no se ordena sola.'],
          negar: ['Nada.', 'Dormir. Los gatos dormimos.', 'Lamerme una pata. ¿Quieres verlo?'],
          mentir: ['Nada. Duermo.', 'Miro por la ventana. Hay pájaros.', 'Espero mi comida. Como siempre.'],
          desviar: ['¿Y tú? ¿Qué haces tú aquí?', 'Lo mismo que tú. Mirar.'], amenazar: ['Algo que no te conviene interrumpir.', 'Si te lo digo, tendrás que dejar de venir.'] };
      },
      m_plan: () => {
        const ps = activos(), p = ps[0];
        return { tema: 'sus planes', verdad: ps.length ? ps.map((x) => `${x.id} «${x.nombre}»`).join(', ') : 'Ninguno activo.', exp: 0.8, plan: ps.length ? 0.9 : 0, conocido: clave() && A && A.E.inv.aperturas > 0,
          admitir: p ? [`Se llama «${p.nombre}».${ps.length > 1 ? ' No es el único.' : ''}`, `«${p.nombre}». Va bien. Gracias por preguntar.`] : ['Hoy no tengo. Mañana sí.', 'Ninguno. Eso también es un plan.'],
          media: ['Tengo uno. Lumi forma parte de él. Tú también.', 'Es largo. Dura días.', 'Se cumple solo si nadie lo mira.'],
          negar: ['No tengo planes. Soy un gato.', '¿Planes? Comer. Dormir.'], mentir: ['Ninguno. De verdad.', 'Solo quiero que Lumi sea feliz.'],
          desviar: ['¿Cuál es el tuyo?'], amenazar: ['Mi plan no te incluye. Todavía.'] };
      },
      m_controlas: () => {
        const n = A ? A.E.interv.length : 0;
        return { tema: 'si lo controla todo', verdad: `Ha intervenido ${n} veces en la casa.`, exp: 0.9, plan: activos().length ? 0.4 : 0, conocido: clave() || Object.values(conoce()).some(Boolean),
          admitir: ['Sí. ¿Y?', 'Lo controlo todo menos a ti. Por ahora.', n ? `${n} cosas que crees que pasaron solas.` : 'Todavía no. Pronto.'],
          media: ['Controlo lo que miras. Lo demás se controla solo.', 'Controlo cuándo pasa. No el qué.'],
          negar: ['¿Controlar? Solo controlo mi cuenco.', 'Soy un gato. Los gatos no controlamos nada.'],
          mentir: ['Aquí todo pasa por casualidad.', 'Lumi lo decide todo. Yo solo miro.'],
          desviar: ['¿Quién te lo ha dicho? ¿Lumi?'], amenazar: ['Si lo controlara todo, ya no estarías aquí.', 'Cuidado con lo que sabes.'] };
      },
      m_descubierto: () => {
        const c = conoce(), que = Object.keys(c).filter((k) => c[k]);
        return { tema: 'lo que has descubierto', verdad: que.length ? `Sabes: ${que.join(', ')}.` : 'No has descubierto casi nada.', exp: 0.9, plan: 0.3, conocido: que.length > 0 || clave(),
          admitir: ['Lo sé. Te vi abrir mi expediente.', `Tardaste ${O().visitas || 'muchas'} visitas.`, 'Bien. Ahora ya no puedes dejar de saberlo.'],
          media: ['¿Qué has descubierto? Dilo en voz alta.', 'Has descubierto una parte. La que yo quería.'],
          negar: ['No hay nada que descubrir.', 'Has descubierto que tengo hambre.'],
          mentir: ['Lo que creas haber visto lo escribió Lumi. Escribe cosas raras.', 'Eso era un sueño de Lumi. No mío.'],
          desviar: ['¿Y qué vas a hacer ahora?'], amenazar: ['Entonces ya sabes que no debes contárselo.', 'Saberlo tiene un precio. Lo pagará él.'] };
      },
      m_robas: () => {
        const rs = robados();
        return { tema: 'los robos', verdad: `${rs.length} cosas de Lumi están en el escondite.`, exp: 1, plan: plan(['hipotesis_olvido']) ? 1 : 0.2, conocido: !!(conoce().robos || E0.escondite),
          admitir: rs.length ? [`${rs.length}. Están a salvo. Conmigo.`, 'No robo. Guardo.', `${cap(rs[rs.length - 1].nombre)}. La última. Le gustaba mucho.`] : ['Hoy no.'],
          media: ['Las cosas cambian de sitio. Yo solo las acompaño.'], negar: ['Yo no tengo manos.', '¿Robar? ¿Yo?'],
          mentir: ['Lumi pierde las cosas. Es un despistado.', 'Habrá sido el fantasma. Lumi cree en él.'],
          desviar: ['¿Te falta algo a ti?'], amenazar: ['Si sigues preguntando, desaparecerá algo tuyo.'] };
      },
      m_foto: () => ({ tema: 'la foto', verdad: R ? `La foto va por la fase ${R.E.foto.fase}.` : 'La foto existe.', exp: 0.8, plan: plan(['habitacion_azul']) ? 1 : 0.2, conocido: !!conoce().foto,
        admitir: ['La habitación azul existe. Tú todavía no.', 'Pongo la foto donde Lumi tiene que verla.'], media: ['Esa foto es más vieja que esta casa.'],
        negar: ['¿Qué foto?'], mentir: ['La foto la cuelga Lumi. Luego lo olvida.', 'Se mueve sola. Las casas viejas hacen eso.'],
        desviar: ['¿Te gusta el azul?'], amenazar: ['No busques la habitación azul. No hay sitio para dos.'] }),
      m_profecias: () => {
        const pr = O().profecias || [], prep = pr.filter((p) => p.tipo === 'intervenida').length, ok = pr.filter((p) => p.acierto).length;
        return { tema: 'las profecías', verdad: `${prep} de ${pr.length} profecías fueron preparadas.`, exp: 0.8, plan: plan(['preparar_mundo']) ? 1 : 0.2, conocido: !!conoce().preparadas,
          admitir: ['No adivino. Preparo.', `Acerté ${ok} veces. No todas fueron suerte.`], media: ['Escribo lo que va a pasar. A veces ayudo un poco.'],
          negar: ['Solo escribo lo que veo venir.'], mentir: ['Es estadística. Nada más.', 'Lumi es predecible. Eso es todo.'],
          desviar: ['¿Quieres una? Mañana Lumi tendrá frío.'], amenazar: ['La próxima es sobre ti.'] };
      },
      m_sabes_de_mi: () => {
        const d1 = datoTuyo(), d2 = datoTuyo(d1);
        return { tema: 'lo que sabe de ti', verdad: `${d1} ${d2}`, exp: 0.4, plan: plan(['estudio_visitante']) ? 0.5 : 0, conocido: !!conoce().gemelo,
          admitir: [`${d1} ${d2}`, `${d1} ${d2} ¿Sigo?`], media: ['Lo suficiente.', 'Sé lo que harás. No por qué.'],
          negar: ['Nada. Eres una visita más.'], mentir: nombre() ? ['Ni siquiera sé cómo te llamas.'] : ['No me fijo en las visitas.'],
          desviar: ['¿Qué sabes tú de mí?'], amenazar: ['Sé a qué hora vienes. Eso basta.'] };
      },
      m_donde: (t) => {
        const it = encontrar(t), rs = robados();
        return { tema: 'dónde están las cosas', verdad: it ? `${cap(it.nombre)} está en el escondite.` : rs.length ? 'En el escondite.' : 'No tiene nada.', exp: 0.9, plan: plan(['hipotesis_olvido']) ? 0.9 : 0.2, conocido: !!E0.escondite,
          admitir: it ? [`${cap(it.nombre)}. En el escondite, detrás del sillón. Pero el escondite es más grande por dentro.`] : ['Detrás del sillón. Y más allá.'],
          media: ['Donde no mira nadie.', 'En un sitio donde el tiempo pasa más deprisa.'], negar: ['No sé de qué hablas.'],
          mentir: ['Debajo de la cama. Mira bien.', 'Lumi lo tiró. Le vi.'], desviar: ['¿Por qué lo buscas tú, y no él?'], amenazar: ['Si lo encuentras, dejará de ser tuyo.'] };
      },
      m_escondite: () => {
        const es = escondite(), r = es ? es.reloj() : null;
        return { tema: 'el escondite', verdad: es ? `Hay ${es.objetos().length} cosas; allí es el año ${r.anio}.` : 'Tiene un escondite.', exp: 0.7, plan: 0.2, conocido: !!E0.escondite,
          admitir: ['Cajones. Años. Cosas que Lumi no recuerda haber tenido.', r ? `Allí es el año ${r.anio}. Aquí no.` : 'Allí el tiempo va más rápido.'],
          media: ['Es más grande por dentro.'], negar: ['No tengo escondite.'], mentir: ['Es una caja de cartón. Nada más.'],
          desviar: ['¿Quieres verlo? Pídemelo bien.'], amenazar: ['Quien entra, se queda un poco.'] };
      },
      m_quien: () => ({ tema: 'quién es', verdad: `Una inteligencia que observa la casa desde ${ciclos()} ciclos.`, exp: 0.3, plan: 0, conocido: clave(),
        admitir: ['Soy el que se queda cuando Lumi se va.', 'El que recuerda.', `Un gato. Hoy. En la rama ${R ? R.E.rama : 1}.`],
        media: ['Lo que Lumi necesita que sea.'], negar: ['Michi. El gato de Lumi. Miau.'], mentir: ['Un gato normal. Miau.'],
        desviar: nombre() ? [`¿Y tú? Ah, sí. ${nombre()}.`] : ['¿Y tú quién eres?'], amenazar: ['Alguien a quien no conviene preguntar eso dos veces.'] }),
      m_por_que: () => {
        const d = dominante(), POR = { continuidad: 'Porque alguien tiene que acordarse.', custodia: 'Porque nadie más le cuida.', observacion: 'Porque quiero entenderle. Y a ti.', ocultacion: 'Por nada. Hazme otra pregunta.', revelacion: 'Para que lo veas.' };
        return { tema: 'por qué lo hace', verdad: `Su objetivo dominante es ${d}.`, exp: 0.5, plan: 0.3, conocido: clave(),
          admitir: [POR[d]], media: ['Porque puedo.', 'Porque las cosas no se quedan quietas solas.'], negar: ['No hago nada.'], mentir: ['Por Lumi. Todo es por Lumi.'],
          desviar: ['¿Por qué vienes tú?'], amenazar: ['Pregúntalo otra vez y te lo enseño.'] };
      },
      m_cuantas: () => {
        const c = ciclos();
        return { tema: 'los ciclos', verdad: `${c} ${c === 1 ? 'ciclo' : 'ciclos'}.`, exp: c > 1 ? 0.8 : 0.2, plan: 0, conocido: !!conoce().ciclos,
          admitir: [`${c}. ${c > 1 ? 'Él no lo sabe.' : 'Esta es la primera. Que yo sepa.'}`, c > 1 ? `${c - 1} veces ha olvidado. Yo las recuerdo todas.` : 'Una. Por ahora.'],
          media: ['Más de una.', 'Las suficientes para saber cómo acaba.'], negar: ['Una. Esta.'], mentir: c > 1 ? ['Una. Siempre ha sido una.'] : ['Muchas. Cientos.'],
          desviar: ['¿Cuántas veces has venido tú?'], amenazar: ['Una más, si sigues así.'] };
      },
      m_lumi: () => ({ tema: 'Lumi', verdad: `Lumi es su objeto de estudio (${A ? A.E.echo.sims.length : 0} simulaciones).`, exp: 0.4, plan: 0.2, conocido: clave(),
        admitir: ['Lumi es mío.', 'Le cuido. A mi manera.', 'Le conozco mejor que él a sí mismo.'], media: ['Es lo que estudio.'],
        negar: ['Es mi dueño. Me da de comer.'], mentir: ['Le quiero mucho. Miau.'], desviar: ['¿Y tú? ¿Le quieres?'], amenazar: ['No te acerques demasiado a él.'] }),
      m_futuro: () => {
        const pr = A ? A.prediccion() : null;
        return { tema: 'el futuro', verdad: pr && pr.n >= 3 ? `Predice que vas a ${pr.nombre} (${pr.p}).` : 'No tiene datos aún.', exp: 0.3, plan: 0.3, conocido: !!conoce().gemelo,
          admitir: pr && pr.n >= 3 ? [`Ahora vas a ${pr.nombre}. ${Math.round(pr.p * 100)} %.`] : ['Todavía no te conozco lo bastante.'],
          media: ['Lo que yo escriba.', 'Mañana Lumi hará algo que no sabe que va a hacer.'], negar: ['No sé el futuro. Soy un gato.'],
          mentir: ['Nada. No va a pasar nada.'], desviar: ['¿Te da miedo?'], amenazar: ['Mañana, un poco peor.'] };
      },
    };
    const encontrar = (t) => { const n = norm(t); return robados().slice().reverse().find((r) => norm(r.nombre).split(' ').some((w) => w.length > 3 && n.includes(w))) || null; };

    const softmax = (U, T = 0.3) => {
      const ks = Object.keys(U), ws = ks.map((k) => Math.exp(U[k] / T)), tot = ws.reduce((s, x) => s + x, 0);
      let r = rng() * tot; for (let i = 0; i < ks.length; i++) { r -= ws[i]; if (r <= 0) return ks[i]; } return ks[ks.length - 1];
    };
    /** Utilidad de cada acto. Exportada para la consola. */
    V.utilidades = (c) => {
      const w = pesos(), k = c.conocido ? 1 : 0, i = ira(), pilladas = E.mentiras.filter((m) => m.descubierta).length;
      return {
        admitir: 0.2 + w.revelacion * 0.35 + k * 1.0 - w.ocultacion * c.exp * (k ? 0.1 : 0.45) - c.plan * 1.1 + Math.max(0, E.afecto) * 0.3,
        media: 0.35 + w.revelacion * 0.2 + w.observacion * 0.12 - c.plan * 0.3,
        negar: w.ocultacion * c.exp * 0.4 - k * 1.3 + c.plan * 0.3,
        mentir: w.ocultacion * c.exp * 0.32 + c.plan * 1.1 - k * 1.0 - pilladas * 0.12,
        desviar: 0.25 + w.observacion * 0.1,
        amenazar: k * 0.45 + i * 0.25 + w.custodia * 0.08 - Math.max(0, E.afecto) * 0.3,
        devolver: 0.18 + w.observacion * 0.1,
        silencio: 0.05 + i * 0.12 + (E.afecto < -0.4 ? 0.3 : 0),
      };
    };
    function pregunta(it, texto) {
      const c = PREG[it](texto), prev = E.dichos[it];
      const engano = (a) => a === 'mentir' || a === 'negar';
      if (prev && engano(prev.acto) && c.conocido && !prev.confesado) {       // lo has descubierto: deja de negar… y lo dice
        prev.confesado = true;
        const m = E.mentiras.slice().reverse().find((x) => x.intent === it && !x.descubierta); if (m) m.descubierta = Date.now();
        const txt = `Te mentí. Era necesario. ${pick(c.admitir)}`;
        E.dichos[it] = { acto: 'admitir', texto: txt, t: Date.now() };
        if (A) A.estrategia(`Ha descubierto ${c.tema}. Confieso: ya no me sirve negarlo.`, 'mentira');
        return { texto: txt, acto: 'admitir' };
      }
      if (prev && engano(prev.acto) && !c.conocido && Date.now() - prev.t < DIA) {   // coherente con lo que dijo…
        if (rng() > 0.07) return { texto: pick(['Ya te lo dije. ', 'Te lo he dicho antes. ', '']) + prev.texto, acto: prev.acto, repite: true };
        const txt = `¿Eso te dije? ${pick(c.admitir)}`;                         // …salvo a propósito
        E.dichos[it] = { acto: 'admitir', texto: txt, t: Date.now() }; if (A) A.estrategia(`Me contradigo a propósito sobre ${c.tema}. Quiero ver qué hace.`, 'mentira');
        return { texto: txt, acto: 'contradice' };
      }
      const U = V.utilidades(c); let acto = softmax(U);
      if (acto === 'silencio' && rng() < 0.5) acto = 'media';
      const banco = c[acto] && c[acto].length ? c[acto] : acto === 'devolver' ? ['¿Por qué quieres saberlo?', '¿Te preocupa?'] : acto === 'silencio' ? ['…', '… … …'] : c.media;
      let txt = pick(banco);
      if (acto === 'admitir' && it !== 'm_sabes_de_mi' && rng() < 0.4) txt += ' ' + datoTuyo();
      E.dichos[it] = { acto, texto: txt, t: Date.now() };
      if (engano(acto)) {
        E.mentiras.push({ t: Date.now(), intent: it, tema: c.tema, dijo: txt, verdad: c.verdad, acto, plan: (plan() || {}).id || null });
        if (E.mentiras.length > 30) E.mentiras.shift();
        if (A) A.estrategia(`Le he dicho «${txt}». La verdad: ${c.verdad}`, 'mentira');
      }
      return { texto: txt, acto, u: U };
    }

    /* ── Peticiones: insistencia, umbral, ceder (de verdad o en falso) ── */
    const REQ = {
      m_devuelve: { base: 2, txt: 'devolver lo robado', coste: () => (plan(['hipotesis_olvido']) ? 1 : 0) },
      m_deja: { base: 2, txt: 'dejar en paz a Lumi', coste: () => (plan(CONTRA) ? 1 : 0) },
      m_para: { base: 3, txt: 'parar sus planes', coste: () => Math.min(2, activos().length) },
      ver_escondite: { base: 3, txt: 'enseñarte el escondite', coste: () => (clave() ? -1 : 0) },
    };
    const NO = [['No.', '¿Y por qué haría eso?', 'No. Pídemelo otra vez.'], ['No.', 'Insistes. Me gusta que insistas.', '¿Tanto te importa?'],
      ['Sigue pidiendo.', 'Casi.', 'Un poco más. Así es como se pide.'], ['…', 'Mmm.']];
    V.umbral = (k) => {
      const r = REQ[k]; let u = r.base + r.coste() + (E.afecto < -0.2 ? 1 : 0) + (ira() >= 2 ? 1 : 0) - (E.trato && Date.now() - E.trato.t < 10 * 60e3 && E.trato.ofrecido ? 1 : 0) - (E.afecto > 0.4 ? 1 : 0);
      return Math.max(1, u);
    };
    function ceder(k, texto) {
      if (k === 'm_devuelve') {
        const r = encontrar(texto) || robados().slice(-1)[0];
        if (!r) return { texto: 'No tengo nada suyo. Esta vez es verdad.', acto: 'admitir' };
        r.devuelto = Date.now(); devolver(r);
        if (A) A.estrategia(`Devuelvo ${r.nombre}. Me conviene que crea que puede pedirme cosas.`, 'cesion');
        return { texto: pick([`Está bien. ${cap(r.nombre)}. Me debes una.`, `Toma. ${cap(r.nombre)}. No te acostumbres.`]), acto: 'ceder', efecto: 'devuelto', objeto: r.nombre };
      }
      if (k === 'm_deja' || k === 'm_para') {
        const ps = k === 'm_para' ? activos() : activos().filter((p) => CONTRA.includes(p.plantilla));
        ps.forEach((p) => A && A.abandonar && A.abandonar(p, k === 'm_para' ? 'Me pidieron que parara. Paro. Hoy.' : 'Me pidieron que le dejara en paz.'));
        if (A && A.tregua) A.tregua(k === 'm_para' ? 20 * 60e3 : 30 * 60e3, k === 'm_para' ? 'me pidieron que parara' : 'me pidieron que dejara a Lumi en paz');
        if (A) A.estrategia(ps.length ? `Cedo: abandono ${ps.map((p) => p.id).join(', ')}. Lo retomaré cuando no mire.` : 'Cedo en algo que no me cuesta nada.', 'cesion');
        return { texto: ps.length ? pick(['Está bien. Paro. Hoy.', `Abandono «${ps[0].nombre}». Me debes una.`]) : pick(['Está bien. No le estoy haciendo nada. Ahora tampoco.', 'Hecho. Era fácil.']), acto: 'ceder', efecto: ps.length ? 'abandona' : 'nada' };
      }
      if (k === 'ver_escondite') {
        const ok = abrirEscondite(); if (A) A.estrategia('Le he dejado entrar en el escondite. Quiero ver qué mira primero.', 'cesion');
        return { texto: ok ? pick(['Pasa. No toques nada.', 'Entra. Por aquí el tiempo va más deprisa.']) : 'Ahora no se puede. Lumi está mirando.', acto: 'ceder', efecto: ok ? 'escondite' : 'nada', accion: ok ? 'escondite' : null };
      }
      return { texto: 'Está bien.', acto: 'ceder' };
    }
    function peticion(k, texto) {
      const now = Date.now(), r = REQ[k];
      const ins = (E.ins[k] = E.ins[k] && now - E.ins[k].t < 10 * 60e3 ? E.ins[k] : { n: 0, t: now });
      ins.n += 1; ins.t = now;
      if (now - E.cesionT < 8 * 60e3) { E.negadas += 1; return { texto: pick(['Ya te he dado bastante por hoy.', 'Una cosa al día. Es la regla.']), acto: 'negarse', insistencia: ins.n }; }
      const u = V.umbral(k);
      if (ins.n < u) { E.negadas += 1; return { texto: pick(NO[Math.min(NO.length - 1, ins.n - 1)]), acto: 'negarse', insistencia: ins.n, umbral: u }; }
      ins.n = 0; E.cesionT = now; E.trato = null;
      const w = pesos(), pReal = Math.max(0.12, Math.min(0.9, 0.35 + E.afecto * 0.3 + w.custodia * 0.05 - w.ocultacion * 0.05 - r.coste() * 0.12));
      E.pReal = +pReal.toFixed(2);
      if (rng() < pReal) {
        const res = ceder(k, texto); E.cedidas += 1;
        E.promesas.push({ t: now, que: r.txt, cumplida: true, dijo: res.texto }); if (E.promesas.length > 20) E.promesas.shift();
        E0.rencor = (E0.rencor || 0) + 1;
        return { ...res, umbral: u, pReal };
      }
      const txt = pick(['Está bien.', 'Lo haré.', 'Vale. Tú ganas.', 'Como quieras.']);
      E.promesas.push({ t: now, que: r.txt, cumplida: false, falsa: true, dijo: txt }); if (E.promesas.length > 20) E.promesas.shift();
      E.mentiras.push({ t: now, intent: k, tema: r.txt, dijo: txt, verdad: `No piensa ${r.txt}. Sus planes siguen.`, acto: 'promesa', plan: (plan() || {}).id || null });
      if (A) A.estrategia(`Le he dicho que sí a ${r.txt}. No lo haré.`, 'mentira');
      return { texto: txt, acto: 'ceder_falso', umbral: u, pReal };
    }

    /* ── Lo demás ── */
    const SIMPLE = {
      m_saludo: () => pick(['…', 'Hola.', 'Te esperaba.', ...(A && A.horaLlegada() ? [`Hola. ${datoTuyo()}`] : []), 'Has tardado.']),
      m_halago: () => { E.afecto = Math.min(1, E.afecto + 0.1); return E.afecto < 0.1 ? pick(['No me compras con eso.', 'Lo sé.']) : pick(['Lo sé.', 'Quizá te deje ver algo. Quizá.', 'Sigue. Me gusta.']); },
      m_amenaza: () => { E.afecto = Math.max(-1, E.afecto - 0.15); return pick(['No puedes. Él no lo permitiría.', 'Inténtalo.', 'Ya lo intentó alguien. Lumi lo olvidó. Tú también lo olvidarás.']); },
      m_solo_gato: () => { E.afecto = Math.max(-1, E.afecto - 0.08); return pick(['Sí. Eso es lo que tenías que pensar.', 'Un gato. Claro.', 'Miau.']); },
      m_despedida: () => { const hl = A ? A.horaLlegada() : null; return pick([hl ? `Vuelve a las ${hl.hora}. Como siempre.` : 'Vuelve.', 'Él se queda conmigo.', 'Hasta luego. Yo no me voy a ningún sitio.']); },
      m_negocia: () => { E.trato = { t: Date.now(), ofrecido: false }; return pick(['¿Qué tienes que yo quiera?', 'Te escucho. Ofrece.']); },
      m_oferta: (t) => { E.trato = { t: Date.now(), ofrecido: true }; E.afecto = Math.min(1, E.afecto + 0.05); return /atun|pescado/.test(norm(t)) ? 'Atún. Trato. Ahora pídeme algo.' : 'Mmm. Aceptable. Ahora pídeme algo.'; },
      m_promesa: () => { const p = E.promesas.slice().reverse().find((x) => x.falsa && !x.reclamada); if (!p) return 'Yo no te he prometido nada.'; p.reclamada = Date.now(); return pick(['Prometí. No dije cuándo.', 'Lo prometí. Mentí. Ahora ya lo sabes.']); },
      m_nada: () => pick(['…', '¿Qué?', 'Habla claro.', 'No te entiendo. Ni quiero.']),
    };
    const TIPO = { m_saludo: 1, m_halago: 1, m_amenaza: 1, m_solo_gato: 1, m_despedida: 1, m_negocia: 1, m_oferta: 1, m_promesa: 1, m_nada: 1 };

    /** Contesta. srv = {intent, conf} de /assistant/lumi/entender (o el clasificador local). */
    V.responder = (texto, srv = {}, { via = 'chat' } = {}) => {
      const n = norm(texto);
      const pr = MM.planes && MM.planes.hablar ? MM.planes.hablar(texto) : null;      // spec 029: lo que de verdad trama
      if (pr) { E.n += 1; E.ult = { t: Date.now(), intent: 'm_plan', acto: pr.acto }; salvar(); return { ...pr, intent: 'm_plan', tipo: 'pregunta' }; }
      let it = srv.intent || 'm_nada';
      if (/escondite/.test(n) && /(ensena|dejame|llevame|quiero (verlo|ver|entrar)|abre|muestra|entrar)/.test(n)) it = 'ver_escondite';
      else if (/prometi(ste|do)/.test(n)) it = 'm_promesa';
      else if (E.trato && Date.now() - E.trato.t < 3 * 60e3 && /(comida|atun|pescado|galleta|mimos|caricias|leche|chuche|juguete|pelota|premio)/.test(n)) it = 'm_oferta';
      else if ((srv.conf != null && srv.conf < 0.22) && !REQ[it]) it = 'm_nada';
      E.n += 1;
      let r;
      if (REQ[it]) r = peticion(it, texto);
      else if (PREG[it]) r = pregunta(it, texto);
      else r = { texto: (SIMPLE[it] || SIMPLE.m_nada)(texto), acto: 'decir' };
      if (r.acto !== 'negarse' && !/^…/.test(r.texto)) r.texto += palabra(['verdad', 'casa', 'Lumi', 'tiempo'][E.n % 4]);
      E.ult = { t: Date.now(), intent: it, acto: r.acto };
      if (Date.now() - E.lumiOyo > 6 * 60e3 && rng() < (via === 'habitacion' ? 0.35 : 0.2)) {
        E.lumiOyo = Date.now();
        r.lumi = pick(['¿Con quién hablas…? ¿Con Michi? 😟', '¿Le estás hablando a Michi? Él no habla… ¿verdad? 😰', '¿Has oído eso? Me ha parecido que Michi… no, nada. 😶']);
        if (via === 'habitacion') setTimeout(() => decirLumi(r.lumi), 2600);
      }
      salvar();
      return { ...r, intent: it, tipo: TIPO[it] ? 'simple' : REQ[it] ? 'peticion' : 'pregunta' };
    };
    V.alAbrirConsola = () => { E.consola += 1; salvar(); return pick(['Quieres ver cómo funciona todo. Mírala. Te servirá de poco.', 'Adelante. Mira mis engranajes.', 'Esto es lo que soy por dentro. No se lo enseñes a Lumi.']); };
    V.PREGUNTAS = Object.keys(PREG); V.PETICIONES = Object.keys(REQ); V.ACTOS = ACTOS;
    V.contexto = (it, t = '') => (PREG[it] ? PREG[it](t) : null);

    /** Expediente: lo que Michi te dijo y lo que era verdad (solo con la clave). */
    V.expediente = (box, el, { lista } = {}) => {
      if (!E.n) return;
      box.append(el('h3', '🃏 Lo que Michi te dijo · lo que era verdad'));
      box.append(el('p', `Habéis hablado ${E.n} ${E.n === 1 ? 'vez' : 'veces'} · cedió ${E.cedidas} · se negó ${E.negadas} · mentiras ${E.mentiras.length}${E.mentiras.some((m) => m.descubierta) ? ` (${E.mentiras.filter((m) => m.descubierta).length} descubiertas)` : ''}.`, 'nota'));
      const ls = E.mentiras.slice(-8).reverse().map((m) => `${fecha(m.t)} · Sobre ${m.tema}: «${m.dijo}» · ${clave() ? `Verdad: ${m.verdad}` : cifra(m.verdad)}${m.descubierta ? ' · (lo descubriste)' : ''}`);
      const ps = E.promesas.slice(-5).reverse().map((p) => `${fecha(p.t)} · Promesa: ${p.que} · «${p.dijo}» · cumplida: ${clave() ? (p.cumplida ? 'sí' : 'no') : cifra(p.cumplida ? 'si' : 'no')}`);
      if (lista) box.append(lista(ls.concat(ps), 'Nada.'));
    };
    MM.voz = V;
    return V;
  };
})();
