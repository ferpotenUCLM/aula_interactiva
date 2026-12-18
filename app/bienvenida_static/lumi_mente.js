/* Vida de Lumi (spec 021) · la mente. LÓGICA PURA: sin DOM, determinista con semilla, así se puede simular.
 *  - Necesidades 0–100 (100 = satisfecha): energía, hambre (saciedad), diversión, compañía, curiosidad (saber), orden.
 *  - Sentimientos: humor de fondo (valencia/activación, cambia despacio) + emoción del momento (intensidad que se apaga).
 *  - Decisión: «IA de utilidad». Cada acción del catálogo puntúa según alivio de necesidades × hora × personalidad ×
 *    emoción × novedad; se elige al azar entre las 3 mejores con softmax (coherente pero no predecible).
 *  - Estado del mundo W (objeto plano): luz, cortinas, cama, plantas, cuenco del gato… lo comparten mente y escena. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.crearMente) return;

  const NEC = ['energia', 'hambre', 'diversion', 'compania', 'curiosidad', 'orden'];
  LV.NECESIDADES = NEC;
  LV.NEC_NOMBRE = { energia: 'Energía', hambre: 'Saciedad', diversion: 'Diversión', compania: 'Compañía', curiosidad: 'Saber', orden: 'Orden' };
  LV.NEC_ICONO = { energia: '😴', hambre: '🍪', diversion: '🎵', compania: '🤗', curiosidad: '📖', orden: '🧹' };
  // pérdida por hora del juego estando despierto (dormido: ×0.2, salvo la energía, que se recupera)
  LV.DECAE = { energia: 4.2, hambre: 5.2, diversion: 4.2, compania: 2.4, curiosidad: 3.4, orden: 1.0 };
  const EMO_VAL = { alegria: 0.6, calma: 0.2, aburrido: -0.3, cansado: -0.2, hambre: -0.3, triste: -0.6, enfado: -0.5, sorpresa: 0.1, curioso: 0.2, orgullo: 0.7, miedo: -0.6, carino: 0.7 };
  LV.EMOCIONES = Object.keys(EMO_VAL);
  const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));

  /** Generador aleatorio con semilla (xorshift32). */
  LV.rng = (seed) => {
    let s = (seed >>> 0) || 0x9e3779b9;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  };
  LV.personalidadNueva = (r = Math.random) => ({ dormilon: +r().toFixed(2), gloton: +r().toFixed(2), curioso: +r().toFixed(2), artista: +r().toFixed(2) });

  LV.CLIMAS = [['sol', 0.45], ['nubes', 0.3], ['lluvia', 0.17], ['tormenta', 0.08]];
  const climaAzar = (r) => { let x = r(); for (const [c, p] of LV.CLIMAS) { if ((x -= p) < 0) return c; } return 'sol'; };
  /* El tiempo va por rachas (spec 021 §22): cada tiempo dura unas horas del juego y da paso a otro con lógica
     (la tormenta se queda en lluvia, la lluvia escampa en nubes, las nubes se abren…). Recuerda cuánto ha llovido
     en el último día (W.mojado, horas) para no encadenar días de agua. */
  LV.CLIMA_DURA = { sol: [5, 12], nubes: [2.5, 7], lluvia: [1.5, 4.5], tormenta: [0.5, 1.8] };
  LV.CLIMA_SIGUE = {
    sol: [['nubes', 0.75], ['sol', 0.25]],
    nubes: [['sol', 0.5], ['lluvia', 0.32], ['nubes', 0.1], ['tormenta', 0.08]],
    lluvia: [['nubes', 0.6], ['sol', 0.22], ['tormenta', 0.18]],
    tormenta: [['lluvia', 0.65], ['nubes', 0.35]],
  };
  const mojado = (c) => c === 'lluvia' || c === 'tormenta';
  LV.climaDura = (c, r = Math.random) => { const [a, b] = LV.CLIMA_DURA[c] || [3, 6]; return a + (b - a) * r(); };
  LV.climaSiguiente = (W, r = Math.random) => {
    const seco = Math.max(0.08, 1 - (W.mojado || 0) / 7);          // ha llovido mucho hoy → cuesta que vuelva a llover
    // tras mucha agua cuesta que llueva (o que la lluvia se vuelva tormenta); la tormenta sí se queda en lluvia
    const ops = (LV.CLIMA_SIGUE[W.clima] || LV.CLIMA_SIGUE.sol).map(([c, p]) => [c, mojado(c) && W.clima !== 'tormenta' ? p * seco : p]);
    let x = r() * ops.reduce((a, [, p]) => a + p, 0);
    for (const [c, p] of ops) { if ((x -= p) <= 0) return c; }
    return ops[ops.length - 1][0];
  };
  /** Avanza el tiempo hasta la hora absoluta del juego `abs` (día·24 + hora). dh: horas que han pasado. ¿Ha cambiado? */
  LV.climaTick = (W, abs, r = Math.random, dh = 0) => {
    if (W.climaHasta == null || abs - W.climaHasta > 48) W.climaHasta = abs + LV.climaDura(W.clima, r) * (0.3 + 0.7 * r());
    W.mojado = (W.mojado || 0) * Math.exp(-Math.max(0, dh) / 24) + (mojado(W.clima) ? Math.max(0, dh) : 0);
    const antes = W.clima; let n = 0;
    while (abs >= W.climaHasta && n++ < 12) { W.clima = LV.climaSiguiente(W, r); W.climaHasta += LV.climaDura(W.clima, r); }
    return W.clima !== antes;
  };

  /** Estado inicial del mundo (amanece: cortinas cerradas, cama deshecha). */
  LV.estadoInicial = (r = Math.random) => ({
    luz: false, cortinas: false, cama: 'deshecha', pijama: false, radio: false, ordenador: false, flexo: false,
    cuenco: 25, agua: 60, plantas: [{ agua: 45, crece: 30 }, { agua: 60, crece: 55 }], cuadro: 15, cuadros: 0,
    suciedad: 1, libroSuelo: false, comidas: { desayuno: false, comida: false, cena: false }, dientes: { m: false, n: false },
    clima: climaAzar(r), dia: 0, gatoPide: false, caca: null, sorpresas: {}, recienDespierto: true, quemado: false, libroColor: '#e5484d',
  });
  /** Lo que pasa en el mundo con el tiempo, haga lo que haga Lumi (el gato come, las plantas beben…). */
  LV.mundoTick = (W, dh, vivo) => {     // vivo: en la escena real el cuenco y el agua los gasta Michi de verdad
    if (!vivo) { W.cuenco = clamp(W.cuenco - 5 * dh); W.agua = clamp(W.agua - 3.5 * dh); }
    W.plantas.forEach((p) => { p.agua = clamp(p.agua - 2.4 * dh); p.crece = clamp(p.crece + (p.agua > 30 ? 1.4 : p.agua < 12 ? -1.2 : 0.2) * dh); });
    if (!vivo && W.cuenco < 20) W.gatoPide = true;
  };
  LV.nuevoDia = (W, r = Math.random) => {
    W.dia += 1; W.comidas = { desayuno: false, comida: false, cena: false }; W.dientes = { m: false, n: false };   // el tiempo sigue su racha (LV.climaTick)
  };
  /** Contexto que ven las acciones para decidir si se pueden hacer. */
  LV.contexto = ({ hora, W, M, extra }) => {
    const luzDia = LV.luzDia(hora / 24), noche = luzDia < 0.3;
    return Object.assign({ hora, franja: LV.franjaDe(hora), luzDia, noche, W, nec: M.nec, emo: M.emocion(), pers: M.pers, necesitaLuz: noche !== W.luz }, extra || {});
  };
  const enHoras = (h, [h0, h1]) => (h0 <= h1 ? h >= h0 && h < h1 : h >= h0 || h < h1);
  LV.afinidadHora = (a, h) => {
    if (!a.horas) return 1;
    let w = 0;
    a.horas.forEach(([h0, h1, peso]) => { if (enHoras(h, [h0, h1])) w = Math.max(w, peso); });
    return w || (a.fuera ?? 0.15);
  };
  LV.durDe = (a, ctx) => Math.max(0.1, typeof a.dur === 'function' ? a.dur(ctx) : a.dur || 0.6);

  LV.crearMente = ({ personalidad, rng = Math.random, catalogo } = {}) => {
    const pers = personalidad || LV.personalidadNueva(rng);
    const M = {
      pers,
      nec: { energia: 82, hambre: 42, diversion: 70, compania: 55, curiosidad: 68, orden: 50 },
      humor: { v: 0.3, a: 0.5 },
      emo: { nombre: 'alegria', i: 0.7 },
      ultimas: [],
      t: 0, hechas: {},                                         // horas del juego vividas y cuándo hizo cada cosa (novedad)
      cola: [],
      ultimaEleccion: null,
      catalogo: () => catalogo || LV.CATALOGO || [],
    };
    /** Avanza dh horas del juego con la acción en curso (sus efectos continuos «porHora»). */
    M.tick = (dh, accion) => {
      M.t += dh;
      const duerme = !!(accion && accion.duerme);
      NEC.forEach((n) => {
        let d = -LV.DECAE[n] * dh;
        if (n === 'hambre') d *= 0.8 + 0.4 * pers.gloton;
        if (n === 'energia') d *= 0.8 + 0.4 * pers.dormilon;
        if (duerme) d = n === 'energia' ? 0 : d * 0.2;
        if (accion && accion.porHora && accion.porHora[n]) d += accion.porHora[n] * dh;
        M.nec[n] = clamp(M.nec[n] + d);
      });
      // humor de fondo: media de necesidades (la más baja pesa doble) + la emoción del momento
      const vals = NEC.map((n) => M.nec[n]), low = Math.min(...vals);
      const tv = Math.max(-1, Math.min(1, ((vals.reduce((a, b) => a + b, 0) + low) / (vals.length + 1) - 50) / 45 + (EMO_VAL[M.emo.nombre] || 0) * M.emo.i * 0.5));
      const ta = Math.max(0, Math.min(1, 0.35 + (['sorpresa', 'enfado', 'miedo', 'alegria'].includes(M.emo.nombre) ? 0.5 * M.emo.i : 0) - (100 - M.nec.energia) / 250));
      const k = Math.min(1, dh * 0.9);
      M.humor.v += (tv - M.humor.v) * k; M.humor.a += (ta - M.humor.a) * k;
      M.emo.i = Math.max(0, M.emo.i - dh * 0.7);
    };
    /** Algo ha pasado: dispara una emoción (y toca un poco el humor). */
    M.evento = (nombre, i = 0.8, nec) => {
      M.emo = { nombre, i: Math.max(0, Math.min(1, i)) };
      M.humor.v = Math.max(-1, Math.min(1, M.humor.v + (EMO_VAL[nombre] || 0) * 0.25 * i));
      if (nec) Object.entries(nec).forEach(([n, d]) => { M.nec[n] = clamp(M.nec[n] + d); });
    };
    /** Emoción derivada de las necesidades cuando no hay ninguna fuerte de un evento. */
    M.derivada = () => {
      const n = M.nec;
      if (n.energia < 22) return { nombre: 'cansado', i: (22 - n.energia) / 22 * 0.6 + 0.4 };
      if (n.hambre < 22) return { nombre: 'hambre', i: (22 - n.hambre) / 22 * 0.6 + 0.4 };
      if (n.compania < 18) return { nombre: 'triste', i: (18 - n.compania) / 18 * 0.6 + 0.4 };
      if (n.diversion < 24) return { nombre: 'aburrido', i: (24 - n.diversion) / 24 * 0.6 + 0.4 };
      if (n.curiosidad < 22) return { nombre: 'curioso', i: 0.6 };
      if (M.humor.v > 0.3) return { nombre: 'alegria', i: Math.min(1, M.humor.v) };
      return { nombre: 'calma', i: 0.5 };
    };
    M.emocion = () => (M.emo.i > 0.18 ? { nombre: M.emo.nombre, i: M.emo.i } : M.derivada());
    /** La necesidad más urgente (para el pensamiento 💭) o null. */
    M.urgente = () => { const n = NEC.slice().sort((a, b) => M.nec[a] - M.nec[b])[0]; return M.nec[n] < 40 ? n : null; };

    const URG = (v) => ((100 - v) / 100) ** 2;
    M.puntuar = (a, ctx) => {
      if (a.soloEvento) return 0;
      if (a.puede && !a.puede(ctx)) return 0;
      let s = typeof a.base === 'function' ? a.base(ctx) : a.base ?? 0.03;
      const dur = LV.durDe(a, ctx);
      NEC.forEach((n) => {
        const g = ((a.efectos && a.efectos[n]) || 0) + ((a.porHora && a.porHora[n]) || 0) * dur;
        if (g > 0) s += (g / 100) * URG(M.nec[n]) * 3;
      });
      const cuesta = ((a.efectos && a.efectos.energia) || 0) + ((a.porHora && a.porHora.energia) || 0) * dur;
      if (cuesta < 0) s *= 0.45 + M.nec.energia / 180;
      s *= LV.afinidadHora(a, ctx.hora);
      if (a.rasgo) s *= 0.6 + 0.8 * (M.pers[a.rasgo] ?? 0.5);
      const emo = ctx.emo || M.emocion();
      if (a.emo && a.emo[emo.nombre]) s *= 1 + (a.emo[emo.nombre] - 1) * emo.i;
      const veces = M.ultimas.filter((x) => x === a.id).length;
      // novedad: echa de menos lo que hace mucho que no hace (y le apetece menos lo que acaba de hacer)
      if (!a.repetible) s *= 0.65 + 0.85 * Math.min(1, (M.t - (M.hechas[a.id] ?? -30)) / 30);
      if (M.ultimas[M.ultimas.length - 1] === a.id && !a.repetible) s *= 0.04;
      else s *= 0.4 ** veces;
      if (M.sesgo) s *= M.sesgo(a, ctx);                         // el alma (lumi_alma.js): hábitos aprendidos, metas, carácter
      return Math.max(0, s);
    };
    /** Elige la siguiente acción. Devuelve { accion, candidatas: [{id, s}] } (las candidatas, para el panel). */
    M.elegir = (ctx, temperatura = 0.3) => {
      const cat = M.catalogo();
      const porId = (id) => cat.find((a) => a.id === id);
      while (M.cola.length) {                                   // lo que ha pedido el usuario (tocar un objeto)
        const a = porId(M.cola.shift());
        if (a) return (M.ultimaEleccion = { accion: a, candidatas: [{ id: a.id, s: 99 }], motivo: 'pedido' });   // si no se puede, la escena lo explica
      }
      const dormir = porId('dormir'), aDormir = ctx.noche && dormir && dormir.puede && dormir.puede(ctx);   // si toca dormir, ya apagará al acostarse
      if (ctx.necesitaLuz && !aDormir && porId('luz')) return (M.ultimaEleccion = { accion: porId('luz'), candidatas: [{ id: 'luz', s: 99 }], motivo: 'luz' });
      const cands = cat.map((a) => ({ a, s: M.puntuar(a, ctx) })).filter((c) => c.s > 0).sort((x, y) => y.s - x.s).slice(0, 3);
      if (!cands.length) { const q = porId('quieto'); return (M.ultimaEleccion = { accion: q, candidatas: [], motivo: 'nada' }); }
      const max = cands[0].s, ws = cands.map((c) => Math.exp((c.s / max - 1) / temperatura)), tot = ws.reduce((a, b) => a + b, 0);
      let x = rng() * tot, elegida = cands[0];
      for (let i = 0; i < cands.length; i++) { if ((x -= ws[i]) <= 0) { elegida = cands[i]; break; } }
      return (M.ultimaEleccion = { accion: elegida.a, candidatas: cands.map((c) => ({ id: c.a.id, s: +c.s.toFixed(3) })), motivo: 'utilidad' });
    };
    /** La acción terminó entera: efectos instantáneos y memoria. */
    M.completar = (a) => {
      if (a.efectos) Object.entries(a.efectos).forEach(([n, d]) => { if (n in M.nec) M.nec[n] = clamp(M.nec[n] + d); });
      if (a.emocionAlAcabar) M.evento(a.emocionAlAcabar, 0.7);
      M.ultimas.push(a.id); if (M.ultimas.length > 6) M.ultimas.shift(); M.hechas[a.id] = M.t;
    };
    M.pedir = (id) => { M.cola = [id]; };
    return M;
  };

  /** Simula N días sin dibujar nada (mismo catálogo y misma mente) y comprueba que la vida de Lumi es sensata. */
  LV.simular = ({ dias = 3, seed = 42, catalogo, pers = null, sinAlma = false } = {}) => {   // pers/sinAlma: el «otro universo» (spec 024)
    const cat = catalogo || LV.CATALOGO || [];
    const r = LV.rng(seed), W = LV.estadoInicial(r);
    const M = LV.crearMente({ personalidad: pers ? { ...pers } : LV.personalidadNueva(r), rng: r, catalogo: cat });
    const alma = LV.crearAlma && !sinAlma ? LV.crearAlma({ rng: r, sim: true }).conectar(M, W) : null;   // spec 022: aprende, cambia y se pone metas
    const persIni = { ...M.pers }; let maxCambioDia = 0;
    let h = 7.2; const fin = h + dias * 24, paso = 0.05;
    const dormido = new Array(24).fill(0), despierto = new Array(24).fill(0), comidasDia = [], usos = {}, bajo = {};
    let racha = 1, maxRacha = 1, ultima = null, peorBajo = 0, dia = 0, comidasHoy = 0;
    let agua = 0, maxAgua = 0, rayos = 0, maxRayos = 0; const climas = {};
    const log = [];
    while (h < fin) {
      const hora = h % 24;
      if (Math.floor(h / 24) !== dia) {
        dia = Math.floor(h / 24); comidasDia.push(comidasHoy); comidasHoy = 0; LV.nuevoDia(W, r);
        if (alma) { maxCambioDia = Math.max(maxCambioDia, ...Object.values(alma.E.cambiosHoy).map(Math.abs), 0); alma.cerrarDia(); }
      }
      const ctx = LV.contexto({ hora, W, M });
      const { accion } = M.elegir(ctx);
      const dur = LV.durDe(accion, ctx);
      for (let s = 0; s < dur; s += paso) {
        M.tick(paso, accion); LV.mundoTick(W, paso); LV.climaTick(W, h + s, r, paso);
        if (alma) alma.tick(paso, LV.contexto({ hora: (h + s) % 24, W, M }));
        climas[W.clima] = (climas[W.clima] || 0) + paso;
        agua = W.clima === 'lluvia' || W.clima === 'tormenta' ? agua + paso : 0; maxAgua = Math.max(maxAgua, agua);
        rayos = W.clima === 'tormenta' ? rayos + paso : 0; maxRayos = Math.max(maxRayos, rayos);
        const hh = Math.floor((h + s) % 24);
        (accion.duerme ? dormido : despierto)[hh] += paso;
        LV.NECESIDADES.forEach((n) => {
          bajo[n] = M.nec[n] < 10 ? (bajo[n] || 0) + paso : 0;
          peorBajo = Math.max(peorBajo, bajo[n]);
        });
      }
      if (accion.aplica) accion.aplica(W, ctx, r);
      M.completar(accion);
      if (accion.comida) comidasHoy += 1;
      usos[accion.id] = (usos[accion.id] || 0) + 1;
      racha = accion.id === ultima ? racha + 1 : 1; maxRacha = Math.max(maxRacha, accion.id === 'quieto' ? 1 : racha); ultima = accion.id;
      if (log.length < 400) log.push(`${LV.hhmm(hora)} ${accion.id} (${dur.toFixed(1)} h) ${LV.NECESIDADES.map((n) => Math.round(M.nec[n])).join('/')}`);
      h += dur;
    }
    comidasDia.push(comidasHoy);
    const fraccion = (from, to) => { let d = 0, t = 0; for (let i = from; i < to; i++) { d += dormido[i]; t += dormido[i] + despierto[i]; } return t ? d / t : 0; };
    const diasCompletos = comidasDia.slice(1, -1).length ? comidasDia.slice(1, -1) : comidasDia;
    const sinUsar = cat.filter((a) => !a.soloEvento && !a.opcional && !usos[a.id]).map((a) => a.id);
    const checks = {
      duermeDeMadrugada: { ok: fraccion(0, 6) >= 0.75, valor: +fraccion(0, 6).toFixed(2), pide: '≥ 0.75 del tiempo 00–06 durmiendo' },
      despiertoDeDia: { ok: fraccion(9, 21) <= 0.25, valor: +fraccion(9, 21).toFixed(2), pide: '≤ 0.25 del tiempo 09–21 durmiendo' },
      tresComidas: { ok: diasCompletos.every((c) => c >= 3), valor: comidasDia, pide: '≥ 3 comidas en cada día completo' },
      necesidadesBajoControl: { ok: peorBajo <= 3, valor: +peorBajo.toFixed(2), pide: 'ninguna necesidad < 10 más de 3 h del juego (30 s)' },
      sinRepetir: { ok: maxRacha <= 2, valor: maxRacha, pide: 'la misma acción como mucho 2 veces seguidas' },
      todoSeUsa: { ok: sinUsar.length === 0 || (alma && dias < 5), valor: sinUsar, pide: 'cada acción del catálogo aparece al menos una vez (con el alma, en 5 días o más: se especializa)' },
      lluviaQueEscampa: { ok: maxAgua <= 12, valor: +maxAgua.toFixed(1), pide: 'lluvia/tormenta seguidas ≤ 12 h del juego' },
      tormentaCorta: { ok: maxRayos <= 2, valor: +maxRayos.toFixed(1), pide: 'una tormenta dura ≤ 2 h del juego' },
      ...(alma ? {
        aprendeHabitos: { ok: dias < 5 || Object.keys(alma.E.habitos).length >= 2, valor: Object.keys(alma.E.habitos), pide: 'con ≥ 5 días, ≥ 2 hábitos descubiertos' },
        cambiaDespacio: { ok: maxCambioDia <= 0.1001 && Object.values(M.pers).every((v) => v >= 0.05 && v <= 0.95), valor: +maxCambioDia.toFixed(3), pide: 'cada rasgo cambia ≤ 0,1 al día y queda en 0,05–0,95' },
        cumpleMetas: { ok: dias < 5 || alma.E.metasHechas >= 1, valor: { hechas: alma.E.metasHechas, monedas: alma.E.monedas, compras: alma.E.compras }, pide: 'con ≥ 5 días, ≥ 1 meta cumplida; monedas ≥ 0' },
        reflexiona: { ok: alma.E.diario.length === Math.floor(fin / 24), valor: alma.E.diario.length, pide: 'una entrada de diario por día cerrado' },
      } : {}),
    };
    if (alma) { delete W.alma; }
    const almaRes = alma ? { habitos: alma.E.habitos, q: alma.E.q, diario: alma.E.diario.map((d) => d.texto), persIni, pers: { ...M.pers }, historia: alma.E.historia.slice(-20) } : null;
    return { ok: Object.values(checks).every((c) => c.ok), checks, usos, alma: almaRes, climas: Object.fromEntries(Object.entries(climas).map(([k, v]) => [k, +v.toFixed(1)])), necesidadesFinales: { ...M.nec }, personalidad: M.pers, log };
  };
})();
