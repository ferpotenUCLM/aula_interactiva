/* Vida de Lumi (spec 026) · Michi: realidad primordial. Michi no vive en la casa: la casa existe bajo sus reglas.
 *  · Ciclos: cada Liberación (o amnesia) abre una rama nueva. Lumi cambia; Michi (MCHI-ROOT) la cruza intacto y lo
 *    recibe como a alguien que ya conoce. Archivo de continuidad, registros de restauración y documentos de ramas viejas.
 *  · Memoria del cuerpo: el miedo sobrevive a la amnesia (el sitio donde pasó y que Michi se acerque de golpe).
 *  · Hechos en tres registros: A lo que pasó · B lo que cree Lumi · C lo que dijo. Recuerdos falsos (inducidos o errores).
 *  · Contaminación 0–4 (integridad, conflicto, coherencia, contaminación). Sueños con información que solo tiene Michi.
 *  · El idioma de Michi: un diccionario fijo (cada concepto, siempre la misma palabra); el significado está en sus papeles.
 *  · Rituales: secuencias nocturnas que se repiten en días distintos se convierten en costumbre (y se refuerzan solas).
 *  · Deuda de observación: mientras miras, Michi no actúa; cuando dejas de mirar, todo pasa a la vez.
 *  · Procedencia de los objetos (rama de origen, influencia de Michi, historia). La fotografía de la habitación azul.
 *  · Profecías preparadas (ley IV) y el registro final.
 *  Todo vive en 'lumi.michi' (MM.E.real): La Liberación lo conserva y el borrado real lo borra. Nada va a Groq. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.crearRealidadMichi) return;
  const DIA = 86400000;
  const pickR = (a, r) => a[Math.floor(r() * a.length)];
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const RUTINA = /^(dormir|siesta|desayunar|comer|cenar|vestirse|ponerse_pijama|dientes|hacer_cama|quieto|luz|abrir_cortinas|cerrar_cortinas|comprar)$/;
  const nombreAccion = (id) => { const a = (LV.CATALOGO || []).find((x) => x.id === id); return a ? a.nombre.charAt(0).toLowerCase() + a.nombre.slice(1) : id === 'ofrenda' ? 'dejarle comida a Michi' : id.replace(/_/g, ' '); };
  if (LV.LEYES_MICHI) LV.LEYES_MICHI.IV = 'Lo que Michi escribe, ocurre.';
  if (LV.css) LV.css('lv-realidad-css', `
#lumi-hola .lv-expediente pre.lv-registro{font:600 .82rem/1.35 ui-monospace,Consolas,monospace;background:#0d0d12;color:#e6e6ee;border-left:4px solid #b00;padding:.6rem .8rem;border-radius:6px;white-space:pre-wrap;margin:.4rem 0}
#lumi-hola .lv-expediente pre.lv-final{border-left-color:#ff2a2a;color:#ffd7d7}
#lumi-hola .lv-expediente .lv-archivo{border:1px solid #d8d2e8;border-radius:8px;padding:.4rem .6rem;margin:.4rem 0}
#lumi-hola .lv-expediente .lv-archivo small{opacity:.7}`);

  /* ── Zonas de la casa (para la memoria del cuerpo) ── */
  const ZONAS = ['cama', 'estanteria', 'escritorio', 'caballete', 'ventana', 'sillon', 'mesita', 'puerta'];
  const ZONA_TXT = { cama: 'junto a la cama', estanteria: 'junto a la estantería', escritorio: 'en el escritorio', caballete: 'junto al caballete', ventana: 'junto a la ventana', sillon: 'junto al sillón', mesita: 'junto a la mesita', puerta: 'junto a la puerta' };
  LV.zonaDe = (x) => { const X = LV.X || {}; let mejor = 'cama', d = 1e9; ZONAS.forEach((z) => { if (X[z] != null && Math.abs(X[z] - x) < d) { d = Math.abs(X[z] - x); mejor = z; } }); return mejor; };
  const ACC_ZONA = { estudiar: 'escritorio', videojuego: 'escritorio', leer_libro: 'sillon', leer_periodico: 'sillon', leer_cama: 'cama', pintar: 'caballete', regar: 'ventana', mirar_ventana: 'ventana', musica: 'escritorio' };
  const RASTRO = { leer_libro: 'un libro abierto en el sillón', leer_periodico: 'el periódico doblado en la mesita', estudiar: 'los apuntes abiertos en el escritorio', videojuego: 'el mando encendido en el escritorio', pintar: 'el pincel mojado junto al caballete', regar: 'la regadera llena junto a la ventana', jugar_gato: 'el ovillo en medio del suelo', mimar_gato: 'el cojín de Michi junto a la cama', mirar_ventana: 'las cortinas entreabiertas', musica: 'la radio a punto de sonar', dar_comer_gato: 'el cuenco de Michi, vacío y a la vista', barrer: 'la escoba fuera del armario', recoger: 'un montón de cosas por el suelo' };

  /* ── El idioma de Michi: un diccionario fijo (FNV-1a sobre el concepto y la raíz) ── */
  const SIL_A = ['ngh', 'yh', 'th', 'zh', 'gr', 'k', 'rr', 'shh', 'vh', 'ç', 'ŋ'], SIL_V = ['a', 'o', 'u', 'aa', 'ue', 'y', 'ë'], SIL_C = ['th', 'gg', 'l', 'rr', 'n', 'h', 'q', 'oth', 'rë'];
  const CONCEPTOS = {
    olvidar: 'lo olvidado', escondite: 'lo que es más grande por dentro', mirar: 'ser mirado', escribir: 'lo escrito', volver: 'volver', liberar: 'liberar',
    ciclo: 'otra vez', casa: 'la casa', lumi: 'el pequeño', mio: 'mío', dormir: 'dormir', azul: 'la habitación azul',
  };
  const LEY_CONCEPTO = { I: 'olvidar', II: 'escondite', III: 'mirar', IV: 'escribir' };
  const fnv = (t) => { let h = 2166136261; for (const ch of t) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; };
  LV.palabraMichi = (concepto, raiz = 'MCHI-ROOT') => {
    let h = fnv(`${raiz}:${concepto}`); const tira = (a) => { const v = a[h % a.length]; h = (Math.floor(h / a.length) ^ fnv(String(h))) >>> 0; return v; };
    let w = tira(SIL_A) + tira(SIL_V) + (h % 3 ? "'" : '') + tira(SIL_A) + tira(SIL_V) + tira(SIL_C);
    w = w.charAt(0).toUpperCase() + w.slice(1);
    return /(chat|clase|aula|lumi|hola|ensen|profe)/i.test(w) ? `Ŋ'${w.slice(1)}` : w;
  };

  /* ── Recuerdos falsos: inducidos (por las anomalías de Michi) o errores de Lumi (comprobables) ── */
  const FALSOS = [
    { id: 'pies', origen: 'inducido', texto: 'Michi siempre duerme a mis pies cuando llueve', verdad: () => 'No consta ninguna noche de lluvia con Michi a los pies de Lumi.' },
    { id: 'azul', origen: 'inducido', texto: 'antes yo tenía una habitación azul', puede: (R) => R.E.rama >= 2, verdad: (R) => `Esa habitación solo consta en el registro de Michi (rama_${String(R.E.rama - 1).padStart(3, '0')}).` },
    { id: 'siempre', origen: 'inducido', texto: 'Michi ya estaba aquí antes que yo', verdad: () => 'Cierto, según los papeles de Michi. Pero Lumi no puede saberlo: nunca los ha leído enteros.' },
    { id: 'lluvia', origen: 'error', texto: 'hace muchísimo que no llueve', puede: (R) => !!R.ultimo('clima_lluvia', DIA), verdad: (R) => `Llovió ${R.hace(R.ultimo('clima_lluvia', DIA))}.` },
    { id: 'robos', origen: 'error', texto: 'hace días que no desaparece nada', puede: (R) => R.MM.E.robados.some((r) => r.notado && Date.now() - r.t < 2 * DIA), verdad: (R) => { const r = R.MM.E.robados.filter((x) => x.notado).slice(-1)[0]; return `Le desapareció su ${r.nombre} ${R.hace(r.t)}.`; } },
    { id: 'visitas', origen: 'error', texto: 'casi nunca vienes a verme', puede: (R) => R.ojo() && R.ojo().O.ev.filter((e) => e.tipo === 'visita' && Date.now() - e.t < 3 * DIA).length >= 3, verdad: (R) => `Has venido ${R.ojo().O.ev.filter((e) => e.tipo === 'visita' && Date.now() - e.t < 3 * DIA).length} veces en tres días.` },
  ];

  LV.crearRealidadMichi = ({ MM, huellas = null, alma = null, W = null, rng = Math.random, mirando = () => false } = {}) => {
    const E0 = MM.E;
    E0.real = Object.assign({
      raiz: 'MCHI-ROOT', rama: 1, ciclos: [], restauraciones: [], cuerpo: { lugares: {}, gestoT: 0, gestos: 0, lugarDichoT: 0 },
      hechos: [], hechoN: 18, falsos: [], contam: { suenos: 0, palabras: 0 }, glosario: {}, seq: [], ult: null, rituales: {}, porQueT: 0,
      deuda: { n: 0, total: 0, resoluciones: [], cerrada: null }, objetos: {}, foto: { fase: 0, dia: null }, motivos: 0, documentos: 0, finalVisto: false, avisosT: {},
    }, E0.real || {});
    const E = E0.real, R = { E, MM };
    const salvar = () => MM.salvar && MM.salvar();
    R.ojo = () => MM.ojo || null;
    if (!E.ciclos.length) E.ciclos.push({ n: 1, rama: 1, inicio: (MM.ojo && MM.ojo.O.primera) || Date.now(), fin: null, estado: 'Activo', resultado: null, nota: 'Primera rama observada.' });
    const fecha = (t) => { const d = new Date(t); return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`; };
    R.hace = (t) => { const d = Date.now() - t; return d < 3600e3 ? 'hace un rato' : d < DIA ? `hace ${Math.round(d / 3600e3)} h` : `hace ${Math.round(d / DIA)} días`; };
    R.ultimo = (id, ventana) => { const h = huellas && huellas.E.hechos.filter((x) => x.id === id).slice(-1)[0]; return h && Date.now() - h.t < ventana ? h.t : null; };
    const ramaTxt = (n) => `rama_${String(n).padStart(3, '0')}`;
    const motivo = (tipo) => { if (LV.motivo && LV.motivo(tipo)) { E.motivos += 1; } };

    /* ═════ 1 · 4 · Ciclos y continuidad ═════ */
    R.ciclo = () => E.ciclos.length;
    R.cicloActual = () => E.ciclos[E.ciclos.length - 1];
    /** Lumi es liberado (o se pierde): se archiva el ciclo. */
    R.cerrarCiclo = ({ causa = 'liberacion', insulto = '', veces = 0, x = null } = {}) => {
      const c = R.cicloActual(); if (c.fin) return c;
      c.fin = Date.now(); c.estado = 'Archivado';
      const libs = E.ciclos.filter((k) => k.causa === 'liberacion').length + (causa === 'liberacion' ? 1 : 0);
      c.causa = causa; c.insulto = (insulto || '').slice(0, 30); c.veces = veces;
      c.resultado = causa === 'liberacion' ? (libs === 1 ? 'Primera Liberación' : `Liberación nº ${libs}`) : 'Amnesia';
      if (x != null) { const z = LV.zonaDe(x); c.zona = z; E.cuerpo.lugares[z] = (E.cuerpo.lugares[z] || 0) + 1; }
      salvar(); return c;
    };
    /** Lumi vuelve: rama nueva. datos: personalidad y recuerdos antes y después. */
    R.abrirCiclo = ({ causa = 'liberacion', persAntes = null, persDespues = null, recAntes = 0, recDespues = 0 } = {}) => {
      if (!R.cicloActual().fin) R.cerrarCiclo({ causa });
      E.rama += 1;
      const dist = persAntes && persDespues ? Object.keys(persDespues).reduce((s, k) => s + Math.abs((persDespues[k] ?? 0.5) - (persAntes[k] ?? 0.5)), 0) / Math.max(1, Object.keys(persDespues).length) : 0;
      const guarda = recAntes ? recDespues / recAntes : 0, olvido = +(1 - lim(guarda, 0, 1)).toFixed(2);
      const prev = E.ciclos.filter((c) => c.olvido != null).slice(-1)[0];
      const c = { n: E.ciclos.length + 1, rama: E.rama, inicio: Date.now(), fin: null, estado: 'Activo', olvido, olvidoMas: !!(prev && olvido > prev.olvido + 0.02), recAntes,
        resultado: null, nota: guarda > 0.3 ? 'Amnesia incompleta' : 'Memoria fragmentaria' };
      E.ciclos.push(c);
      const reg = { ciclo: c.n, rama: ramaTxt(E.rama), t: Date.now(), identidad: dist < 0.03 ? 'ALTA' : dist < 0.12 ? 'PARCIAL' : 'BAJA', memoria: guarda > 0.5 ? 'MEDIA' : guarda > 0.15 ? 'BAJA' : 'MUY BAJA',
        michi: 'COMPLETA', obs: 'Todavía me teme. Es aceptable.' };
      E.restauraciones.push(reg); if (E.restauraciones.length > 12) E.restauraciones.shift();
      // documento de una rama archivada, fechado antes de la primera visita
      const prim = (MM.ojo && MM.ojo.O.primera) || Date.now();
      E.documentos += 1;
      if (MM.escribirEn) MM.escribirEn(`EXPEDIENTE ${String(40 + E.documentos).padStart(4, '0')}. Fecha: anterior a la primera visita. Estado: recuperado. Observacion: Lumi ha vuelto a olvidar la habitacion. Recomendacion: no informarle todavia.`, prim - (60 + 37 * E.documentos) * DIA);
      MM.escribir(`Ciclo ${c.n}. Lumi restaurado. Continuidad de memoria: ${reg.memoria.toLowerCase()}. Todavia me teme. Es aceptable.`);
      // algo de un ciclo anterior vuelve a aparecer
      const viejo = Object.values(E.objetos).find((o) => o.traza.includes('robado') && !o.traza.includes('reapareció') && o.rama < E.rama);
      if (viejo) { viejo.pendiente = true; viejo.real = 'casa'; viejo.traza.push('reapareció'); }
      salvar(); return { ciclo: c, registro: reg };
    };
    /** Lo que Michi le dice al que vuelve. */
    R.frasesRegreso = () => {
      const c = R.cicloActual(), n = c.n;
      if (n <= 1) return ['…'];
      const out = [n === 2 ? 'Has vuelto.' : 'Has vuelto a cambiar.'];
      if (c.olvidoMas) out.push('Esta vez has olvidado más cosas.');
      out.push(n >= 3 ? 'No pasa nada. Ya me acostumbraré.' : 'No pasa nada.');
      return out;
    };
    /* ── 9 · Tres lecturas de La Liberación (nunca se dice cuál es la verdadera) ── */
    R.interpretacion = () => {
      const O = MM.ojo && MM.ojo.O, culto = O ? O.culto : 0, cordura = O ? O.cordura : 1, ciclos = R.ciclo();
      if (ciclos >= 3 || cordura < 0.4) return 'conservacion';
      if (culto >= 0.35) return 'posesion';
      return 'proteccion';
    };
    R.discursoCiclo = () => {
      const n = R.ciclo(), out = [];
      if (n >= 2) out.push('Otra vez has llegado hasta aquí.', 'No recuerdas lo que pasó la última vez.');
      if (n >= 3) out.push('No pasa nada, Lumi. Nunca lo recuerdas.', 'Descansa. Yo conservaré lo que tú no puedes.');
      out.push({ proteccion: 'Nadie volverá a hacerte daño.', posesion: 'Eres mío. Siempre vuelves a mí.', conservacion: 'No dejaré que desaparezcas del todo.' }[R.interpretacion()]);
      return out;
    };

    /* ═════ Memoria del cuerpo ═════ */
    R.miedoZona = (z) => E.cuerpo.lugares[z] || 0;
    /** Michi se ha acercado de golpe: ¿se asusta Lumi? */
    R.acercamiento = (dAntes, dAhora) => {
      if (R.ciclo() < 2 || dAntes < 340 || dAhora > 170 || Date.now() - E.cuerpo.gestoT < 15 * 60e3) return false;
      E.cuerpo.gestoT = Date.now(); E.cuerpo.gestos += 1; salvar(); return true;
    };

    /* ═════ 3 · Profecías preparadas ═════ */
    R.decideIntervenir = (p) => R.ojo() && rng() < lim(0.25 + 0.1 * MM.E.etapa + 0.1 * (R.ciclo() - 1) + (p < 0.5 ? 0.15 : 0), 0, 0.75);
    R.rastro = (a) => RASTRO[a] || 'algo suyo justo donde lo necesitaría';
    /** Profecía especial: la fotografía (y la siguiente, que predice la investigación de la anterior). */
    R.profeciaEspecial = (forzar = false) => {
      const O = MM.ojo && MM.ojo.O; if (!O) return null;
      const f = E.foto, dia = W ? W.dia : null;
      let p = null;
      if (f.fase === 0 && (E.rama >= 2 || MM.E.etapa >= 1 || O.profecias.length >= 2 || forzar) && (forzar || rng() < 0.5)) {
        p = { especial: 'foto', accion: 'foto', nombre: 'encontrar la fotografía', tipo: 'intervenida', intervencion: { ley: 'IV', como: 'Michi trasladó la fotografía al caballete.' } };
        MM.escribir('Manana Lumi encontrara la fotografia.'); f.fase = 1;
      } else if (f.fase === 2) {
        p = { especial: 'investigar', accion: 'investigar', nombre: 'investigar por qué la fotografía ha cambiado de lugar', tipo: 'intervenida', intervencion: { ley: 'IV', como: 'Michi movió la fotografía otra vez, sabiendo que Lumi lo investigaría.' } };
        MM.escribir('Lumi investigara por que la fotografia ha cambiado de lugar.'); f.fase = 3;
      }
      if (!p) return null;
      f.dia = dia;
      Object.assign(p, { fecha: LV.fechaHoy ? LV.fechaHoy() : '', real: null, acierto: null, p: null });
      O.profecias.push(p); if (O.profecias.length > 14) O.profecias.shift();
      salvar(); return p;
    };
    R.fotoToca = (fase, c) => E.foto.fase === fase && (E.foto.dia == null || !c || !c.W || c.W.dia > E.foto.dia);
    R.fotoCumplida = (especial, { dijo = '' } = {}) => {
      const O = MM.ojo && MM.ojo.O; const p = O && O.profecias.slice().reverse().find((x) => x.especial === especial && x.acierto == null);
      if (p) { p.acierto = true; p.real = p.accion; p.realNombre = p.nombre; }
      if (especial === 'foto') {
        E.foto.fase = 2; if (huellas) { huellas.misterio('foto', ['olvido', 'michi', 'casa']); huellas.prueba('foto', { casa: 1.6, olvido: 1.3, michi: 0.8 }); }   // spec 027: Lumi se hace una idea
        R.objeto('foto_azul', { icono: '🖼️', nombre: 'foto de una habitación azul', dueno: 'nadie', ultima: 'el escondite', real: 'el caballete', rama: 0, influencia: 0.95, traza: ['movido'] });
        if (MM.ojo) MM.ojo.ley('IV');
        R.hecho({ tipo: 'foto', titulo: 'La fotografía', verdad: 'Michi trasladó la fotografía al caballete (ley IV). La profecía estaba escrita el día anterior.', cree: 'Cree que la foto ha aparecido sola.', conf: 0.6, dijo,
          pruebas: ['La fotografía original', 'El registro de la ley IV', 'La profecía anterior', 'El recuerdo de Lumi'] });
      } else {
        E.foto.fase = 4; if (huellas) { huellas.misterio('foto', ['olvido', 'michi', 'casa']); huellas.prueba('foto', { casa: 1.5, michi: 1.25, olvido: 0.7 }); }
        R.objeto('foto_azul', { real: 'el caballete (movida otra vez)', traza: ['movido'] });
        MM.escribir('Lo sabia antes de moverla. Por eso la movi.');
        R.hecho({ tipo: 'foto', titulo: 'La profecía que se predijo a sí misma', verdad: 'Michi predijo que Lumi investigaría su propia intervención, y movió la foto para que ocurriera. Bucle causal.', cree: 'Cree que alguien entra en casa cuando no está.', conf: 0.4, dijo,
          pruebas: ['Dos profecías encadenadas', 'Dos registros de la ley IV', 'Lo que dijo Lumi'] });
      }
      salvar();
    };

    /* ═════ 6 + 8 · Hechos en tres registros ═════ */
    R.creenciaRobos = () => {
      const s = huellas && huellas.sospecha('robos'); if (!s) return { cree: 'No tiene una explicación.', conf: 0.2 };
      const TXT = { fantasma: 'que hay un fantasma', michi: 'que es Michi', despiste: 'que es un despistado' };
      return { cree: s.resuelto ? `Está seguro de ${TXT[s.resuelto] || s.resuelto}.` : `Cree ${TXT[s.h] || s.h} (${Math.round(s.p * 100)} %).`, conf: s.p };
    };
    /** Un hecho: A verdad · B creencia · C lo que dijo. */
    R.hecho = ({ tipo = 'anomalia', titulo, verdad, cree = '', conf = null, dijo = '', sabe = ['michi'], vio = [], dedujo = ['lumi'], pruebas = [], origen = 'michi', inducida = '' } = {}) => {
      if (!verdad) return null;
      if (E.hechos.some((h) => h.verdad === verdad && h.dijo === dijo && Date.now() - h.t < 3600e3)) return null;
      E.hechoN += 1;
      const h = { id: `ARCHIVO ${String(E.hechoN).padStart(3, '0')}`, t: Date.now(), tipo, titulo: titulo || 'Algo que no encaja', verdad: String(verdad).slice(0, 220), cree: String(cree || '').slice(0, 160), conf,
        dijo: String(dijo || '').slice(0, 160), sabe, vio, dedujo, pruebas: pruebas.slice(0, 5), origen, rama: E.rama };
      if (inducida) h.inducida = String(inducida).slice(0, 160);   // spec 027: la explicación que Michi quiere que construya
      E.hechos.push(h); if (E.hechos.length > 40) E.hechos.shift(); salvar();
      return h;
    };
    R.falsoPosible = () => FALSOS.filter((f) => !E.falsos.some((x) => x.id === f.id) && (!f.puede || f.puede(R)));
    /** Lumi «recuerda» algo que nunca pasó. Devuelve el pensamiento. */
    R.recuerdoFalso = (forzar = false) => {
      const c = R.falsoPosible(); if (!c.length) return null;
      const f = forzar ? c[0] : pickR(c, rng);
      const frase = `Me acuerdo perfectamente: ${f.texto}. 💭`;
      if (alma) { const m = alma.recordar('falso', f.texto, { emo: f.origen === 'inducido' ? 0.3 : -0.1, peso: 0.8 }); if (m) { m.falso = f.origen; alma.salvar(); } }
      E.falsos.push({ id: f.id, t: Date.now(), texto: f.texto, origen: f.origen });
      R.hecho({ tipo: 'falso', titulo: 'Un recuerdo que no consta', verdad: f.verdad(R), cree: 'Está convencido de que es verdad.', conf: 0.9, dijo: frase, origen: f.origen === 'inducido' ? 'michi' : 'lumi',
        pruebas: ['El diario de Lumi', 'El registro de Michi', 'Ningún suceso que lo respalde'] });
      return { texto: frase };
    };

    /* ═════ 5 · Contaminación ═════ */
    R.metricas = () => {
      const O = MM.ojo && MM.ojo.O, integ = O ? O.cordura : 1;
      const s = huellas && huellas.sospecha('robos');
      const ent = s && !s.resuelto && s.n ? 1 - s.p : 0;
      const recientes = E.hechos.filter((h) => Date.now() - h.t < 7 * DIA).length;
      const conflicto = +lim(0.6 * Math.min(1, recientes / 8) + 0.4 * ent, 0, 1).toFixed(2);
      const rec = alma ? alma.E.recuerdos : [], raros = rec.filter((m) => m.tipo === 'borroso' || m.falso).length;
      const coherencia = +lim(1 - raros / Math.max(6, rec.length), 0, 1).toFixed(2);
      const inducidos = E.falsos.filter((f) => f.origen === 'inducido').length;
      const contaminacion = +lim((E.contam.suenos * 2 + E.contam.palabras + inducidos * 2) / 14, 0, 1).toFixed(2);
      const sc = 0.4 * (1 - integ) + 0.2 * conflicto + 0.2 * (1 - coherencia) + 0.2 * contaminacion;
      const nivel = sc < 0.12 ? 0 : sc < 0.25 ? 1 : sc < 0.38 ? 2 : sc < 0.5 ? 3 : 4;
      return { integridad: +integ.toFixed(2), conflicto, coherencia, contaminacion, nivel, puntuacion: +sc.toFixed(2) };
    };
    R.nivel = () => R.metricas().nivel;
    const NIVEL_TXT = ['Modelo estable', 'Intrusión', 'Contaminación', 'Desintegración del modelo', 'Incorporación'];
    /** El sueño de esta noche se contamina con algo que solo tiene Michi. Modifica s (texto) y lo apunta. */
    R.contaminarSueno = (s, forzar = false) => {
      if (!s) return s;
      const nv = R.nivel(); if (!forzar && (nv < 1 || rng() > 0.3 + 0.15 * nv)) return s;
      const r = MM.E.robados.find((x) => !x.notado), st = MM.ojo ? MM.ojo.stats() : {};
      const ops = [];
      if (r) ops.push({ txt: ` Y soñé que mi ${r.nombre} estaba detrás del sillón, y que alguien me miraba mientras dormía.`, verdad: `Michi se llevó su ${r.nombre} sin que Lumi lo viera. Solo consta en el registro de Michi.`, fuente: 'registro privado de Michi' });
      if (st.hora != null) ops.push({ txt: ` Y soñé con alguien que viene siempre a las ${st.hora}. Michi lo conocía.`, verdad: `La hora a la que sueles venir (${st.hora}:00) solo está en el registro de Michi.`, fuente: 'registro de visitas de Michi' });
      if (E.rama >= 2 || rng() < 0.4) ops.push({ txt: ' Soñé con una habitación azul. Había algo detrás de la pared. No entiendo por qué, porque nunca he estado allí.', verdad: `La habitación azul solo consta en el registro de Michi (${E.rama >= 2 ? ramaTxt(E.rama - 1) : 'rama_000, un experimento anterior a la casa'}).`, fuente: 'ramas archivadas de Michi' });
      if (!ops.length) return s;
      const o = pickR(ops, rng);
      s.texto += o.txt; s.contaminado = { fuente: o.fuente }; E.contam.suenos += 1;
      R.hecho({ tipo: 'sueno', titulo: 'Un sueño con información imposible', verdad: o.verdad, cree: 'Cree que solo fue un sueño raro.', conf: 0.25, dijo: s.texto.slice(-150), pruebas: ['El sueño, en su diario', `El ${o.fuente}`] });
      salvar(); return s;
    };
    /* ── El idioma de Michi ── */
    R.palabra = (concepto) => LV.palabraMichi(concepto, E.raiz);
    R.conceptoAhora = () => {
      const O = MM.ojo && MM.ojo.O, leyes = O ? Object.entries(O.leyes).sort((a, b) => b[1].ultima - a[1].ultima) : [];
      if (leyes.length && rng() < 0.5) return LEY_CONCEPTO[leyes[0][0]] || 'mirar';
      return pickR(Object.keys(CONCEPTOS), rng);
    };
    /** Lumi dice una palabra de Michi (sin saberlo). Sustituye a la palabra aleatoria de la spec 025. */
    R.palabraAjena = () => {
      const c = R.conceptoAhora(), w = R.palabra(c), g = E.glosario[c] || (E.glosario[c] = { w, usos: 0, primera: Date.now() });
      g.usos += 1; E.contam.palabras += 1;
      const O = MM.ojo && MM.ojo.O; if (O) { O.ajenas.push({ t: Date.now(), w }); if (O.ajenas.length > 12) O.ajenas.shift(); }
      salvar();
      return { texto: g.usos > 1 ? `Hoy he vuelto a decir «${w}». No sé qué significa. Michi ha levantado las orejas cuando lo he dicho. 😰` : `Hoy me he oído decir «${w}»… Esa palabra no es mía. 😰`, w, concepto: c };
    };
    /** Glosario: el significado se conoce si aparece en un papel de Michi que ya se puede leer. */
    R.glosario = () => Object.entries(E.glosario).map(([c, g]) => { g.w = R.palabra(c); return g; }).map((g, i) => [Object.keys(E.glosario)[i], g]).map(([c, g]) => ({ w: g.w, usos: g.usos, significado: MM.E.clave && MM.E.diario.some((d) => d.encontrado && d.claro.includes(g.w)) ? CONCEPTOS[c] : null }));
    R.glosarLey = (id) => { const c = LEY_CONCEPTO[id]; if (!c) return; const w = R.palabra(c); MM.escribir(`Ley ${id}. ${w}: ${sinTildes(CONCEPTOS[c])}.`); if (!E.glosario[c]) E.glosario[c] = { w, usos: 0, primera: Date.now() }; };
    const sinTildes = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '');

    /* ═════ 7 · Rituales ═════ */
    R.observa = (aid, ctx) => {
      if (!aid) return;
      const noche = !!(ctx && (ctx.noche || (ctx.hora != null && (ctx.hora >= 20 || ctx.hora < 2))));
      E.ult = { a: aid, t: Date.now(), noche };
      if (noche && !RUTINA.test(aid)) { E.seq.push({ a: aid, dia: ctx && ctx.W ? ctx.W.dia : Math.floor(Date.now() / DIA), t: Date.now() }); if (E.seq.length > 240) E.seq.splice(0, E.seq.length - 240); }
      // Lumi encuentra lo que Michi dejó preparado (profecía intervenida)
      const O = MM.ojo && MM.ojo.O, p = O && O.profecias.slice().reverse().find((x) => x.tipo === 'intervenida' && !x.especial && x.acierto == null);
      if (p && p.accion === aid && !p.rastroVisto) p.rastroPendiente = true;
      salvar();
    };
    /** Al cerrar el día: busca secuencias de 2–3 acciones nocturnas repetidas en 3 días distintos o más. */
    R.compilarRituales = () => {
      const porDia = {}; E.seq.forEach((s) => { (porDia[s.dia] = porDia[s.dia] || []).push(s); });
      const cuenta = {};
      Object.entries(porDia).forEach(([dia, ss]) => {
        const vistos = new Set();
        for (let n = 2; n <= 3; n++) for (let i = 0; i + n <= ss.length; i++) {
          const sq = ss.slice(i, i + n).map((x) => x.a); if (new Set(sq).size < n) continue;
          const k = sq.join('>'); if (vistos.has(k)) continue; vistos.add(k);
          (cuenta[k] = cuenta[k] || { dias: [], t0: ss[i].t }).dias.push(+dia); cuenta[k].t0 = Math.min(cuenta[k].t0, ss[i].t);
        }
      });
      const nuevos = [];
      Object.entries(cuenta).forEach(([k, c]) => {
        if (c.dias.length < 3) return;
        const r = E.rituales[k];
        if (r) { r.repeticiones = c.dias.length; r.persistencia = +lim(0.5 + 0.08 * (c.dias.length - 3), 0.5, 0.95).toFixed(2); return; }
        // una secuencia más larga que contiene a una corta la sustituye
        Object.keys(E.rituales).forEach((o) => { if (k.includes(o) && k !== o) delete E.rituales[o]; });
        if (Object.keys(E.rituales).some((o) => o.includes(k))) return;
        const sq = k.split('>');
        E.rituales[k] = { id: `ritual_${String(Object.keys(E.rituales).length + 1).padStart(3, '0')}`, seq: sq, repeticiones: c.dias.length, desde: c.t0, persistencia: 0.5,
          michi: sq.some((a) => /gato|ofrenda/.test(a)), creencia: 'desconocida' };
        nuevos.push(E.rituales[k]);
      });
      if (nuevos.length) salvar();
      return nuevos;
    };
    R.rituales = () => Object.values(E.rituales).sort((a, b) => b.persistencia - a.persistencia);
    R.ritualTxt = (r) => r.seq.map(nombreAccion).join(', luego ');
    /** «¿Por qué haces eso?» */
    R.porQue = () => {
      const r = R.rituales()[0]; if (!r) return null;
      const dias = Math.max(1, Math.round((Date.now() - r.desde) / DIA)), frase = 'No sé. Siempre lo hemos hecho, ¿no? 🙂';
      R.hecho({ tipo: 'ritual', titulo: 'Una costumbre «de siempre»', verdad: `La costumbre (${R.ritualTxt(r)}) empezó hace ${dias} ${dias === 1 ? 'día' : 'días'}, el ${fecha(r.desde)}.`, cree: 'Cree que siempre ha sido así.', conf: 0.85, dijo: frase, origen: r.michi ? 'michi' : 'lumi',
        pruebas: [`${r.repeticiones} noches distintas`, 'El registro de acciones'] });
      return frase;
    };

    /* ═════ Sesgo en la mente de Lumi: lugares que le dan miedo, costumbres y lo que Michi deja preparado ═════ */
    R.sesgo = (a, ctx) => {
      if (!a) return 1;
      let k = 1;
      const z = ACC_ZONA[a.id]; if (z && !RUTINA.test(a.id) && E.cuerpo.lugares[z]) k *= Math.max(0.35, 1 - 0.3 * E.cuerpo.lugares[z]);
      const u = E.ult;
      if (u && Date.now() - u.t < 3 * 3600e3) R.rituales().forEach((r) => { const i = r.seq.indexOf(u.a); if (i >= 0 && i < r.seq.length - 1 && r.seq[i + 1] === a.id) k *= 1 + r.persistencia; });
      const O = MM.ojo && MM.ojo.O, p = O && O.profecias.slice().reverse().find((x) => x.tipo === 'intervenida' && !x.especial && x.acierto == null);
      if (p && p.accion === a.id) k *= 1.9;
      return k;
    };

    /* ═════ 2 · Deuda de observación ═════ */
    R.mirando = () => { try { return !!mirando(); } catch (e) { return false; } };
    /** Michi quería actuar y lo estás mirando: no puede… todavía. */
    R.bloquea = (op) => {
      if (!/^(mm_robar|mm_vigilar|mm_vaciar|mm_traer|mm_cortinas)$/.test(op || '') || !R.mirando()) return false;
      E.deuda.n = Math.min(6, E.deuda.n + 1); E.deuda.total += 1; salvar(); return true;
    };
    R.entreVisitas = (msFuera) => { if (msFuera > 4 * 3600e3) { E.deuda.n = Math.min(6, E.deuda.n + Math.min(3, Math.floor(msFuera / (6 * 3600e3)) + 1)); salvar(); } };
    /** Dejas de mirar: lo pendiente pasa a la vez, con un mismo origen. Devuelve {k, origen, texto} o null. */
    R.resolverDeuda = () => {
      const k = Math.round(E.deuda.n); if (k < 1) return null;
      const origen = `deuda_${String(E.deuda.resoluciones.length + 1).padStart(3, '0')}`, sucesos = [];
      for (let i = 0; i < k; i++) {
        const mov = Object.values(E.objetos).filter((o) => o.real !== 'escondite');
        if (i % 2 === 0) { const it = MM.robarEnSilencio ? MM.robarEnSilencio() : null; if (it) { R.objeto(it.id, { icono: it.icono, nombre: it.nombre, ultima: 'en casa', real: 'escondite', traza: ['robado'], origenSuceso: origen }); sucesos.push(`desapareció ${it.nombre}`); continue; } }
        if (mov.length) { const o = pickR(mov, rng); o.ultima = o.real; o.real = pickR(['debajo de la cama', 'encima de la estantería', 'detrás de la puerta', 'dentro del cuenco de Michi'], rng); o.traza.push('movido'); o.origenSuceso = origen; sucesos.push(`${o.nombre} → ${o.real}`); continue; }
        sucesos.push('Michi cambió de sitio sin que nadie lo viera');
      }
      if (MM.ojo) MM.ojo.ley('III');
      E.deuda.resoluciones.push({ t: Date.now(), k, origen, sucesos }); if (E.deuda.resoluciones.length > 10) E.deuda.resoluciones.shift();
      E.deuda.n = 0;
      const texto = k >= 2 ? '¿Han cambiado cosas de sitio? Juraría que esto no estaba así… 😟' : 'Mmm… ¿esto estaba aquí antes? 🤔';
      R.hecho({ tipo: 'deuda', titulo: `${k} ${k === 1 ? 'suceso' : 'sucesos'} con el mismo origen`, verdad: `Mientras nadie miraba se resolvió la deuda de observación (${origen}): ${sucesos.join('; ')}. Ley III.`, cree: 'Cree que se le olvida dónde deja las cosas.', conf: 0.4, dijo: texto,
        pruebas: [`${k} registros con el origen ${origen}`, 'La ley III'] });
      salvar(); return { k, origen, texto };
    };

    /* ═════ 10 · Procedencia de los objetos ═════ */
    R.objeto = (id, d = {}) => {
      const o = E.objetos[id] || (E.objetos[id] = { id, icono: d.icono || '❔', nombre: d.nombre || id, dueno: 'Lumi', ultima: 'en casa', real: 'en casa', rama: E.rama, influencia: 0.5, traza: [] });
      ['icono', 'nombre', 'dueno', 'ultima', 'real', 'rama', 'influencia', 'origenSuceso'].forEach((k) => { if (d[k] != null) o[k] = d[k]; });
      (d.traza || []).forEach((t) => { if (o.traza[o.traza.length - 1] !== t) o.traza.push(t); });
      o.influencia = +lim(o.influencia + 0.1 * (d.traza || []).length, 0, 1).toFixed(2);
      salvar(); return o;
    };
    /** Sincroniza las fichas con lo que ha robado Michi. */
    R.sincronizar = () => { MM.E.robados.filter((r) => !r.ofrenda).forEach((r) => { if (!E.objetos[r.id] || !E.objetos[r.id].traza.includes('robado') || E.objetos[r.id].real !== 'escondite') R.objeto(r.id, { icono: r.icono, nombre: r.nombre, ultima: r.notado ? 'en casa (lo echa en falta)' : 'en casa', real: 'escondite', traza: ['robado'] }); }); };
    /** Al encontrar el escondite: lo recuperado, un duplicado (si ya hay ramas) y los imposibles. */
    R.alDescubrir = (cosas) => {
      const extra = [];
      cosas.forEach((c) => R.objeto(c.id, { icono: c.icono, nombre: c.nombre, ultima: 'escondite', real: 'en casa', traza: ['recuperado'] }));
      if (cosas.length && (E.rama >= 2 || rng() < 0.3)) {
        const c = pickR(cosas, rng);
        R.objeto(`${c.id}_dup`, { icono: c.icono, nombre: `${c.nombre} (otro idéntico)`, dueno: 'desconocido', ultima: 'nunca visto', real: 'escondite', rama: Math.max(0, E.rama - 1), influencia: 0.9, traza: ['duplicado'] });
        extra.push({ icono: c.icono, nombre: `otro ${c.nombre} exactamente igual` });
      }
      (MM.imposibles || []).forEach((i) => R.objeto(i.icono === '🖼️' ? 'foto_azul' : 'llave_puerta', { icono: i.icono, nombre: i.nombre, dueno: 'nadie', ultima: 'nunca visto', real: 'escondite', rama: 0, influencia: 0.95, traza: ['aparecido'] }));
      return extra;
    };

    /* ═════ Lo que piensa Lumi (memoria del cuerpo, objetos que vuelven, recuerdos falsos, contaminación) ═════ */
    R.pensamiento = (a, ctx) => {
      const nv = R.nivel(), O = MM.ojo && MM.ojo.O;
      // lo que Michi dejó preparado
      const p = O && O.profecias.slice().reverse().find((x) => x.rastroPendiente && !x.rastroVisto);
      if (p) {
        p.rastroVisto = true; const t = `Anda… ${R.rastro(p.accion)}. ¿Lo he dejado yo así? 🤔`;
        R.hecho({ tipo: 'profecia', titulo: 'Lo que estaba preparado', verdad: `Michi dejó ${R.rastro(p.accion)} para que Lumi hiciera «${p.nombre}», como había escrito (ley IV).`, cree: 'Cree que lo dejó él mismo y no se acuerda.', conf: 0.5, dijo: t,
          pruebas: ['La profecía de Michi', 'El registro de la ley IV'] });
        if (MM.ojo) MM.ojo.ley('IV');
        salvar(); return { texto: t };
      }
      const viejo = Object.values(E.objetos).find((o) => o.pendiente);
      if (viejo) { viejo.pendiente = false; salvar(); return { texto: `Este ${viejo.nombre}… sé que lo perdí. Pero no recuerdo cuándo. ${viejo.icono}🤔` }; }
      const z = a && ACC_ZONA[a.id];
      if (z && E.cuerpo.lugares[z] && rng() < 0.5 && Date.now() - E.cuerpo.lugarDichoT > 20 * 60e3) { E.cuerpo.lugarDichoT = Date.now(); salvar(); return { texto: `No sé por qué… pero no me gusta estar ${ZONA_TXT[z]}. 😟` }; }
      if (nv >= 2 && rng() < 0.12) { const f = R.recuerdoFalso(); if (f) return f; }
      if (nv >= 3 && rng() < 0.1) return { texto: pickR(['Hay algo en esta habitación que no encaja. Juraría que antes era más grande. 😶', '¿Siempre ha habido esa pared ahí? 😶', 'Hoy he contado las puertas dos veces. Me salen números distintos. 😶'], rng) };
      if (nv >= 4 && rng() < 0.12) { const w = R.palabra(R.conceptoAhora()); E.contam.palabras += 1; salvar(); return { texto: `Qué ${w} está todo hoy… Quiero decir… ¿qué he dicho? 😶`, w }; }
      return null;
    };

    /* ═════ 13 · El registro final ═════ */
    R.pistas = () => {
      const O = MM.ojo ? MM.ojo.O : { liberaciones: [], leyes: {}, profecias: [] };
      return {
        liberaciones: O.liberaciones.length >= 2, leyes: Object.keys(O.leyes).length >= 3,
        preparada: O.profecias.some((p) => p.tipo === 'intervenida' && p.acierto === true) && E.hechos.some((h) => h.tipo === 'profecia' || h.tipo === 'foto'),
        contradicciones: E.hechos.length >= 3, clave: !!MM.E.clave,
      };
    };
    R.finalListo = () => Object.values(R.pistas()).every(Boolean);

    /* ═════ El diario de Lumi: sus costumbres ═════ */
    R.seccionDiario = (box, el) => {
      const rs = R.rituales(); if (!rs.length) return;
      box.append(el('h3', '🕯️ Nuestras costumbres'));
      const ul = el('ul', null, 'lista');
      rs.slice(0, 5).forEach((r) => ul.append(el('li', `Por la noche: ${R.ritualTxt(r)}.`)));
      box.append(ul, el('p', 'Siempre lo hemos hecho así. Es mejor así.', 'nota'));
    };

    /* ═════ El expediente (secciones nuevas) ═════ */
    R.expediente = (box, el, { fecha: f, lista }) => {
      const clave = !!MM.E.clave;
      // Archivo de continuidad
      box.append(el('h3', `♾️ Archivo de continuidad · ${E.raiz} · ${ramaTxt(E.rama)}`));
      box.append(el('p', `${E.ciclos.length} ${E.ciclos.length === 1 ? 'ciclo registrado' : 'ciclos registrados'}`, 'nota'));
      box.append(lista(E.ciclos.map((c) => `Ciclo ${String(c.n).padStart(3, '0')} · ${c.estado} · ${c.resultado || c.nota}${c.insulto ? ` («${c.insulto}»)` : ''}${c.zona ? ` · ${ZONA_TXT[c.zona]}` : ''}`), ''));
      if (E.ciclos.length >= 2) box.append(el('p', `Nota de Michi: «No son ${E.ciclos.length} Lumi distintos. Es el mismo que vuelve a olvidar».`, 'nota'));
      E.restauraciones.slice(-2).forEach((r) => box.append(el('pre', `CICLO_${String(r.ciclo).padStart(3, '0')} · ${r.rama}\nLumi restaurado.\nContinuidad de identidad: ${r.identidad}\nContinuidad de memoria: ${r.memoria}\nContinuidad de Michi: ${r.michi}\n\nObservación:\n${r.obs}`, 'lv-registro')));
      // Archivo de hechos (A/B/C)
      box.append(el('h3', '⚖️ Archivo: lo que pasó · lo que cree Lumi · lo que dijo'));
      if (!E.hechos.length) box.append(el('p', 'Nada que no encaje… todavía.', 'nota'));
      E.hechos.slice(-8).reverse().forEach((h) => {
        const d = el('div', null, 'lv-archivo');
        d.append(el('b', `${h.id} — ${h.titulo}`), el('small', ` · ${f(h.t)} · ${ramaTxt(h.rama)}`));
        const ul = el('ul', null, 'lista');
        ul.append(el('li', `A · Realidad: ${h.verdad}`));
        ul.append(el('li', `B · Creencia de Lumi: ${h.cree || '—'}${h.conf != null ? ` (confianza ${Math.round(h.conf * 100)} %)` : ''}`));
        ul.append(el('li', `C · Lo que dijo: ${h.dijo ? `«${h.dijo}»` : '—'}`));
        if (h.inducida) ul.append(el('li', `D · Lo que Michi quiere que crea: ${clave ? h.inducida : '(sin la clave no se puede leer)'}`));
        ul.append(el('li', `Lo sabe: ${h.sabe.join(', ')} · lo dedujo: ${h.dedujo.join(', ') || 'nadie'}${h.tipo === 'falso' ? ` · origen: ${clave ? (h.origen === 'michi' ? 'inducido por las anomalías de Michi' : 'un error del propio Lumi') : 'desconocido (sin la clave)'}` : ''}`));
        if (h.pruebas.length) ul.append(el('li', `Evidencias: ${h.pruebas.join(' · ')}`));
        d.append(ul); box.append(d);
      });
      // Contaminación
      const m = R.metricas();
      box.append(el('h3', `🧠 Contaminación · nivel ${m.nivel}: ${NIVEL_TXT[m.nivel]}`));
      box.append(el('p', `Integridad ${Math.round(m.integridad * 100)} % · conflicto entre creencias ${Math.round(m.conflicto * 100)} % · coherencia de recuerdos ${Math.round(m.coherencia * 100)} % · contaminación ${Math.round(m.contaminacion * 100)} %`, 'nota'));
      // Glosario
      const gl = R.glosario();
      if (gl.length) { box.append(el('h3', '📖 Glosario de Michi')); box.append(lista(gl.map((g) => `«${g.w}» — ${g.significado || '???'}${g.usos ? ` · Lumi la ha dicho ${g.usos} ${g.usos === 1 ? 'vez' : 'veces'}` : ''}`), '')); }
      // Rituales
      const rs = R.rituales();
      if (rs.length) { box.append(el('h3', '🕯️ Costumbres compiladas')); box.append(lista(rs.map((r) => `${r.id} · ${R.ritualTxt(r)} · ${r.repeticiones} noches · desde el ${fecha(r.desde)} · persistencia ${Math.round(r.persistencia * 100)} %${r.michi ? ' · gira en torno a Michi' : ''}`), '')); }
      // Deuda
      if (E.deuda.total || E.deuda.resoluciones.length) {
        box.append(el('h3', '👁 Deuda de observación'));
        box.append(el('p', `Pendiente: ${E.deuda.n} · acumulada en total: ${E.deuda.total}. Observar no es controlar.`, 'nota'));
        box.append(lista(E.deuda.resoluciones.slice(-4).reverse().map((r) => `${f(r.t)} · ${r.origen} · ${r.k} sucesos: ${r.sucesos.join('; ')}`), ''));
      }
      // Objetos
      R.sincronizar();
      const os = Object.values(E.objetos);
      if (os.length) { box.append(el('h3', '🧾 Procedencia de los objetos')); box.append(lista(os.slice(-10).map((o) => `${o.icono} ${o.nombre} · dueño: ${o.dueno} · Lumi lo vio: ${o.ultima} · está: ${o.real} · origen: ${ramaTxt(o.rama)} · influencia de Michi ${Math.round(o.influencia * 100)} % · ${o.traza.join(' → ')}`), '')); }
      // Registro final
      if (R.finalListo()) {
        E.finalVisto = true; salvar();
        box.append(el('h3', '🕳️ MCHI_ROOT / REGISTRO FINAL'));
        box.append(el('pre', 'Archivo primordial\nRegistro interno · Procedencia: MICHI · Ciclo desconocido\n\n«Lumi siempre intenta comprender la casa.\n\nCambia de habitación, de recuerdos, de personalidad. A veces me teme. A veces me quiere.\n\nSiempre cree que esta vez será diferente.\n\nNo comprende que nunca ha sido la casa lo que debía comprender.\n\nEs él quien ha estado viviendo dentro de mis reglas».\n\nÚltima anotación:\n«Todavía cree que soy su gato».', 'lv-registro lv-final'));
      } else box.append(el('p', '🔒 Hay un archivo más. Michi no lo ha dejado a la vista.', 'nota'));
    };

    // la primera vez que se ve una ley, Michi la escribe en su idioma (y suena el motivo)
    if (MM.ojo && !MM.ojo.__real) {
      const ley0 = MM.ojo.ley; MM.ojo.ley = (id) => { const nueva = !MM.ojo.O.leyes[id]; const l = ley0(id); if (nueva) { R.glosarLey(id); motivo('anomalia'); } return l; };
      MM.ojo.palabraAjena = R.palabraAjena;
      const contr0 = MM.ojo.contradiccion;
      MM.ojo.contradiccion = (dijo, consta) => {
        contr0(dijo, consta);
        const b = /timbre|llamado/.test(dijo) ? { cree: 'Cree que alguien llamó y se fue.', conf: 0.5 } : R.creenciaRobos();
        R.hecho({ tipo: /timbre|llamado/.test(dijo) ? 'visita' : 'robo', titulo: /timbre|llamado/.test(dijo) ? 'El timbre' : 'Lo que desaparece', verdad: consta, cree: b.cree, conf: b.conf, dijo, pruebas: ['El registro de Michi', 'Lo que dijo Lumi'] });
      };
      const desc0 = MM.descubierto;
      MM.descubierto = () => { R.sincronizar(); const cosas = desc0(); const extra = R.alDescubrir(cosas); if (extra.length) MM.imposibles = (MM.imposibles || []).concat(extra); return cosas; };
      MM.ojo.__real = true;
    }
    MM.real = R;
    salvar();
    return R;
  };

  /* ── La fotografía: dos sorpresas que solo pasan cuando Michi lo ha escrito (ley IV) ── */
  const NOP = (A) => { A.expr(null); };
  (LV.SORPRESAS = LV.SORPRESAS || []).push(
    {
      id: 'la_foto', nombre: 'La fotografía', icono: '🖼️', nivel: 1, cada: 0, peso: 30,
      puede: (c) => !!(LV.michiActual && LV.michiActual.real && LV.michiActual.real.fotoToca(1, c)) && (!c.noche || c.W.luz),
      async guion(A) {
        const R = LV.michiActual && LV.michiActual.real; if (!R) return;
        await A.ir(LV.X.caballete - 90); A.cara(1);
        A.puff(LV.X.caballete, 560, '🖼️', 46); A.expr('sorpresa'); await A.esperar(900);
        const dijo = '¿Y esta foto? Una habitación azul… Qué raro. Juraría que antes estaba en otro sitio. 🤔';
        A.di(dijo, { voz: true }); await A.esperar(3800);
        R.fotoCumplida('foto', { dijo });
        if (A.recordar) A.recordar('foto', 'encontré una foto de una habitación azul en el caballete', { emo: -0.2, peso: 0.7 });
        A.expr(null);
      },
      limpiar: NOP,
    },
    {
      id: 'investigar_foto', nombre: 'Investigar la fotografía', icono: '🔎', nivel: 1, cada: 0, peso: 30,
      puede: (c) => !!(LV.michiActual && LV.michiActual.real && LV.michiActual.real.fotoToca(3, c)) && (!c.noche || c.W.luz),
      async guion(A) {
        const R = LV.michiActual && LV.michiActual.real; if (!R) return;
        await A.ir(LV.X.caballete - 90); A.cara(1); A.expr('curioso'); await A.mirarAlrededor();
        const dijo = '¿Quién ha movido la foto? Ayer estaba aquí… Voy a investigar. 🔎';
        A.di(dijo, { voz: true }); R.fotoCumplida('investigar', { dijo });   // la profecía se cumple al decirlo, aunque algo la interrumpa
        await A.esperar(3400);
        for (const x of [LV.X.estanteria + 40, LV.X.escritorio]) { await A.ir(x); await A.mirarAlrededor(); }
        A.di('Nada. Nadie. Solo Michi, mirándome desde allí. 😶'); await A.esperar(2600);
        A.expr(null);
      },
      limpiar: NOP,
    },
  );
})();
