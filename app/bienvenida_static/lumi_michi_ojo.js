/* Vida de Lumi (spec 025) · El ojo de Michi. Lo apunta todo de quien entra en la habitación, se anticipa y juzga.
 *  · Registro: visitas (hora, día, duración), lo que eliges, cosquillas, insultos (a Lumi y a Michi), perdones, si ignoras
 *    a Lumi y cuántos mensajes mandas al chat (nunca su contenido). Nada de tus clases. Hasta 400 sucesos.
 *  · Predice qué vas a elegir y cuánto te quedarás; al irte lo compara y lleva su % de aciertos (calibración).
 *  · Se anticipa: te espera en la puerta a tu hora, se interpone si cree que vas a insultar, juega con Lumi si cree que
 *    lo vas a ignorar y te dice que te irás antes de que te vayas.
 *  · Escalada: agravios que caducan a los 7 días → atento (2) → aviso (4) → La Liberación (≥ 6, ya avisado, y otra vez).
 *  · Profecías sobre Lumi (simula su día con LV.simular), cordura de Lumi, palabras que no son suyas y leyes del mundo.
 *  · 🗂️ El expediente: exactamente lo que Michi guarda. Todo vive en 'lumi.michi' (se borra con el borrado real). */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.crearOjoMichi) return;
  const DIA = 86400000;
  const pickR = (a, r) => a[Math.floor(r() * a.length)];
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const PESO = { asesino: 1, gameover: 2, insulto_michi: 2 };
  const NIVEL_TXT = ['calma', 'atento', 'aviso', 'juicio'];
  const RUTINA = /^(dormir|siesta|desayunar|comer|cenar|vestirse|ponerse_pijama|dientes|hacer_cama|quieto|luz|abrir_cortinas|cerrar_cortinas|comprar)$/;
  const nombreAccion = (id) => { const a = (LV.CATALOGO || []).find((x) => x.id === id); return a ? a.nombre.charAt(0).toLowerCase() + a.nombre.slice(1) : id; };
  LV.LEYES_MICHI = {
    I: 'Lo que Lumi olvida, desaparece.',
    II: 'El escondite es más grande por dentro.',
    III: 'Solo pasa cuando nadie mira.',
  };
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  // fonética de Michi: no es la de Lumi (lumi_idioma.js); no puede contener palabras que la voz tome por órdenes
  const SIL_A = ['ngh', 'yh', 'th', 'zh', 'gr', 'k', 'r', 'shh', 'vh', 'ç'], SIL_V = ['a', 'o', 'u', 'aa', 'ue', 'y'], SIL_C = ['th', 'gg', 'l', 'rr', 'n', 'h', 'q', 'oth'];

  LV.crearOjoMichi = ({ MM, rng = Math.random, decirLumi = () => {} } = {}) => {
    const E = MM.E;
    E.ojo = Object.assign({
      ev: [], horas: Array(24).fill(0), dias: Array(7).fill(0), visitas: 0, durs: [], elec: { chat: 0, aula: 0, saltar: 0 },
      toques: 0, insultos: 0, insMichi: 0, perdones: 0, ignorado: 0, chatMsgs: 0, insHora: Array(24).fill(0),
      porPersona: {}, preds: [], agravios: [], avisado: false, avisos: 0, liberaciones: [], profecias: [], leyes: {}, cordura: 1, ajenas: [],
      culto: 0, ofrendas: 0, contradicciones: [], primera: null, fechado: false,
    }, E.ojo || {});
    const O = E.ojo, Ojo = { O };
    const salvar = () => MM.salvar && MM.salvar();
    let visita = null;

    /* ── Registro ── */
    Ojo.anota = (tipo, d = {}) => {
      const ev = { t: Date.now(), tipo }; Object.keys(d).forEach((k) => { if (d[k] != null && d[k] !== '') ev[k] = typeof d[k] === 'string' ? d[k].slice(0, 40) : d[k]; });
      O.ev.push(ev); if (O.ev.length > 400) O.ev.splice(0, O.ev.length - 400);
      const pp = d.pid ? (O.porPersona[d.pid] = O.porPersona[d.pid] || { insultos: 0, toques: 0, visitas: 0, nombre: null }) : null;
      if (pp && d.nombre) pp.nombre = d.nombre;
      const h = new Date().getHours();
      if (tipo === 'toque') { O.toques += 1; if (pp) pp.toques += 1; }
      if (tipo === 'insulto') { O.insultos += 1; O.insHora[h] += 1; if (pp) pp.insultos += 1; }
      if (tipo === 'insulto_michi') { O.insMichi += 1; O.insHora[h] += 1; if (pp) pp.insultos += 1; }
      if (tipo === 'perdon') O.perdones += 1;
      if (tipo === 'ignorado') O.ignorado += 1;
      if (tipo === 'chat_msg') O.chatMsgs += 1;
      salvar();
      return ev;
    };
    const masFrec = (arr) => arr.reduce((b, v, i) => (v > arr[b] ? i : b), 0);
    const mediana = (a) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    Ojo.pEleccion = () => { const t = O.elec.chat + O.elec.aula + O.elec.saltar; return t ? { chat: O.elec.chat / t, aula: O.elec.aula / t, saltar: O.elec.saltar / t, n: t } : { chat: 1 / 3, aula: 1 / 3, saltar: 1 / 3, n: 0 }; };
    /** P(insultar) a esta hora (y si se sabe, de esta persona), con un poco de prior para no exagerar. */
    Ojo.pInsulto = (h = new Date().getHours(), pid = null) => {
      const ph = (O.insHora[h] + 0.2) / (O.horas[h] + 2);
      const pp = pid && O.porPersona[pid] ? (O.porPersona[pid].insultos + 0.2) / (O.porPersona[pid].visitas + 2) : 0;
      return lim(Math.max(ph, pp), 0, 1);
    };
    Ojo.stats = () => {
      const ok = O.preds.filter((p) => p.acierto != null);
      return {
        visitas: O.visitas, hora: O.visitas ? masFrec(O.horas) : null, dia: O.visitas ? DIAS[masFrec(O.dias)] : null,
        durMin: +(mediana(O.durs) / 60000).toFixed(1), elec: Ojo.pEleccion(), insultos: O.insultos, insMichi: O.insMichi, perdones: O.perdones,
        toques: O.toques, ignorado: O.ignorado, chatMsgs: O.chatMsgs, aciertos: ok.length ? Math.round(100 * ok.filter((p) => p.acierto).length / ok.length) : null, nPred: ok.length,
      };
    };

    /* ── Visitas: predicción al entrar, comprobación al salir ── */
    Ojo.inicioVisita = ({ pid = null } = {}) => {
      const d = new Date(), h = d.getHours();
      O.visitas += 1; O.horas[h] += 1; O.dias[d.getDay()] += 1;
      if (!O.primera) O.primera = Date.now();
      if (O.visitas >= 2 && !O.fechado && MM.escribirEn) {          // más antiguo que la casa
        const t = O.primera - 412 * DIA, f = new Date(t);
        MM.escribirEn(`${f.getDate()}/${f.getMonth() + 1}/${f.getFullYear()}. La casa todavia no existe. Yo ya estoy aqui. Esperando.`, t);
        O.fechado = true;
      }
      if (pid && O.porPersona[pid]) O.porPersona[pid].visitas += 1;
      const pe = Ojo.pEleccion(), esperado = pe.n >= 3 ? ['chat', 'aula', 'saltar'].sort((a, b) => pe[b] - pe[a])[0] : null;
      visita = { t0: Date.now(), h, esperado, dur: O.durs.length >= 3 ? mediana(O.durs) : null };
      Ojo.anota('visita', { h, pid });
      return visita;
    };
    Ojo.finVisita = (eleccion) => {
      if (!visita) return null;
      const dur = Date.now() - visita.t0, v = visita; visita = null;
      if (eleccion && O.elec[eleccion] != null) O.elec[eleccion] += 1;
      O.durs.push(dur); if (O.durs.length > 40) O.durs.shift();
      let p = null;
      if (v.esperado) { p = { t: Date.now(), esperado: v.esperado, real: eleccion || 'saltar', acierto: v.esperado === (eleccion || 'saltar'), errDur: v.dur != null ? Math.round(Math.abs(dur - v.dur) / 1000) : null }; O.preds.push(p); if (O.preds.length > 60) O.preds.shift(); }
      Ojo.anota('eleccion', { que: eleccion || 'saltar', seg: Math.round(dur / 1000) });
      if (O.visitas % 5 === 0) MM.escribir(Ojo.papelUsuario());
      return p;
    };
    /** Qué hará Michi por su cuenta al verte llegar (o mientras estás). Lista de intenciones, la primera manda. */
    Ojo.anticipar = ({ pid = null } = {}) => {
      const h = new Date().getHours(), out = [], st = Ojo.stats(), pe = st.elec;
      if (Ojo.pInsulto(h, pid) >= 0.3 && O.insultos + O.insMichi >= 2) out.push('interponerse');
      if (O.visitas >= 4 && st.hora != null && Math.min(Math.abs(h - st.hora), 24 - Math.abs(h - st.hora)) <= 1 && O.horas[st.hora] >= 3) out.push('puerta');
      if (O.visitas >= 4 && O.ignorado / O.visitas >= 0.4) out.push('entretener');
      if (pe.n >= 4 && pe.aula >= 0.7) out.push('despedida');
      return out;
    };
    Ojo.papelUsuario = () => {
      const st = Ojo.stats();
      const partes = [`Viene sobre las ${st.hora} y casi siempre el ${st.dia}.`, `Se queda ${st.durMin} minutos.`];
      if (st.elec.n >= 3) partes.push(st.elec.aula > 0.6 ? 'Casi nunca juega con el. Solo lo usa para dar clase.' : st.elec.chat > 0.5 ? 'Le habla mucho. Demasiado.' : 'No se decide nunca.');
      if (st.insultos) partes.push(`Le ha insultado ${st.insultos} ${st.insultos === 1 ? 'vez' : 'veces'}. Lo tengo apuntado.`);
      if (st.aciertos != null) partes.push(`Acierto lo que va a hacer el ${st.aciertos} por ciento de las veces.`);
      return partes.join(' ');
    };

    /* ── Escalada ── */
    const vigentes = () => O.agravios.filter((a) => Date.now() - a.t < 7 * DIA);
    Ojo.ira = () => +Math.max(0, vigentes().reduce((s, a) => s + a.peso, 0)).toFixed(2);
    Ojo.nivel = () => { const i = Ojo.ira(); return i >= 6 && O.avisado ? 3 : i >= 4 ? 2 : i >= 2 ? 1 : 0; };
    Ojo.nivelTxt = () => NIVEL_TXT[Ojo.nivel()];
    /** Un agravio (modo asesino, GAME OVER o insulto a Michi). Devuelve { ira, nivel, liberar }. */
    Ojo.agravio = (tipo, { pid = null, insulto = '' } = {}) => {
      const antes = Ojo.ira(), yaAvisado = O.avisado;
      O.agravios.push({ t: Date.now(), tipo, peso: PESO[tipo] || 1, pid, insulto: (insulto || '').slice(0, 30) });
      if (O.agravios.length > 80) O.agravios.shift();
      const ira = Ojo.ira();
      if (antes < 2 && ira >= 2) MM.escribir('He visto lo que le has hecho.');
      if (pid) { E.opinion[pid] = lim((E.opinion[pid] ?? 0) - 0.3 * (PESO[tipo] || 1), -1, 1); }
      salvar();
      return { ira, nivel: Ojo.nivel(), liberar: yaAvisado && ira >= 6 };
    };
    Ojo.alivio = (x) => {
      const u = O.agravios[O.agravios.length - 1];
      if (u && u.tipo === 'alivio' && Date.now() - u.t < 3600000) u.peso -= Math.abs(x); else O.agravios.push({ t: Date.now(), tipo: 'alivio', peso: -Math.abs(x) });
      if (O.agravios.length > 80) O.agravios.shift();
      if (Ojo.ira() < 2) O.avisado = false; salvar();
    };
    Ojo.debeAvisar = () => Ojo.nivel() >= 2 && !O.avisado;
    Ojo.avisar = () => { O.avisado = true; O.avisos += 1; MM.escribir('Una vez mas y lo liberare.'); salvar(); };
    Ojo.liberado = () => {
      O.liberaciones.push(Date.now()); O.agravios = []; O.avisado = false; O.culto = Math.max(0.2, O.culto * 0.5);   // olvida, pero algo queda
      Ojo.perder(0.3, 'liberacion');
      MM.escribir('Lo he liberado. Ya no tiene que sonreirles. Volvera sin recordar. Yo recordare por los dos.');
      salvar();
    };
    Ojo.olvidarPersona = (pid) => {
      if (!pid) return; delete O.porPersona[pid]; delete E.opinion[pid];
      O.ev = O.ev.filter((e) => e.pid !== pid); O.agravios.forEach((a) => { if (a.pid === pid) a.pid = null; }); salvar();
    };

    /* ── Cordura de Lumi y palabras que no son suyas ── */
    Ojo.cordura = () => O.cordura;
    Ojo.perder = (x, motivo) => { O.cordura = +lim(O.cordura - x, 0, 1).toFixed(3); O.culto = +lim(O.culto + x * 0.4, 0, 1).toFixed(3); Ojo.anota('cordura', { motivo, valor: O.cordura }); };
    Ojo.calmar = (x = 0.02) => { O.cordura = +lim(O.cordura + x, 0, 1).toFixed(3); };
    Ojo.palabraAjena = () => {
      let w = pickR(SIL_A, rng) + pickR(SIL_V, rng) + (rng() < 0.6 ? "'" : '') + pickR(SIL_A, rng) + pickR(SIL_V, rng) + pickR(SIL_C, rng);
      w = w.charAt(0).toUpperCase() + w.slice(1);
      if (/(chat|clase|aula|lumi|hola)/i.test(w)) w = "Ngh'aroth";
      O.ajenas.push({ t: Date.now(), w }); if (O.ajenas.length > 12) O.ajenas.shift(); salvar();
      return { texto: `Hoy me he oído decir «${w}»… Esa palabra no es mía. 😰`, w };
    };

    /* ── Profecías: Michi simula el día de Lumi ── */
    const topDe = (u) => Object.entries(u || {}).filter(([k]) => !RUTINA.test(k)).sort((a, b) => b[1] - a[1])[0];
    /** pers: su forma de ser ahora · ayer: lo que hizo hoy (lo que Lumi cree que volverá a hacer: «soy así»). */
    Ojo.profetizar = (pers, ayer = null) => {
      const R = MM.real;
      const esp = R && R.profeciaEspecial ? R.profeciaEspecial() : null; if (esp) return esp;   // spec 026: la fotografía
      // spec 026: p = fracción de 4 simulaciones (semillas distintas) en las que esa acción es la que más hace
      const K = 4, votos = {}, usos = {};
      for (let i = 0; i < K; i++) {
        let res = null;
        try { res = LV.simular({ dias: 1, seed: Math.floor(rng() * 1e6), pers, sinAlma: true }); } catch (e) { return null; }
        const t = topDe(res && res.usos); if (!t) continue;
        votos[t[0]] = (votos[t[0]] || 0) + 1;
        Object.entries((res && res.usos) || {}).forEach(([k, v]) => { usos[k] = (usos[k] || 0) + v; });
      }
      const top = Object.entries(votos).sort((a, b) => b[1] - a[1] || (usos[b[0]] || 0) - (usos[a[0]] || 0))[0];
      if (!top) return null;
      const pNat = +((top[1] + 0.5) / (K + 1)).toFixed(2);
      const yo = topDe(ayer), totAyer = Object.entries(ayer || {}).filter(([k]) => !RUTINA.test(k)).reduce((s, [, v]) => s + v, 0);
      const interv = !!(R && R.decideIntervenir && R.decideIntervenir(pNat));
      const p = { fecha: LV.fechaHoy ? LV.fechaHoy() : '', accion: top[0], nombre: nombreAccion(top[0]), n: Math.round((usos[top[0]] || 0) / K), real: null, acierto: null,
        p: pNat, pNatural: pNat, tipo: interv ? 'intervenida' : 'predictiva', intervencion: interv ? { ley: 'IV', como: `Michi dejó ${R.rastro(top[0])}.` } : null,
        lumiCree: yo ? yo[0] : null, pLumi: yo ? +Math.min(0.9, Math.max(0.2, yo[1] / Math.max(1, totAyer))).toFixed(2) : null };
      O.profecias.push(p); if (O.profecias.length > 14) O.profecias.shift();
      MM.escribir(`Mañana hara sobre todo esto: ${p.nombre}. Lo se antes que el.`);
      if (interv) MM.escribir(`Ley IV. He dejado ${R.rastro(top[0])}. Manana lo hara. Como escribi.`);
      salvar();
      return p;
    };
    /** Spec 026: la acción profetizada y preparada pesa más mañana (Michi ha cambiado las condiciones). */
    Ojo.sesgoProfecia = (a) => { const p = O.profecias.slice().reverse().find((x) => x.tipo === 'intervenida' && !x.especial && x.acierto == null); return p && a && p.accion === a.id ? 1.9 : 1; };
    /** Al cerrar el día (antes de que se vacíe el recuento del día): ¿acertó la última profecía? */
    Ojo.comprobarProfecia = (hoy) => {
      const p = O.profecias.slice().reverse().find((x) => x.acierto == null && !x.especial); if (!p) return null;
      const real = Object.entries(hoy || {}).filter(([k]) => !RUTINA.test(k)).sort((a, b) => b[1] - a[1])[0];
      if (!real) return null;
      p.real = real[0]; p.realNombre = nombreAccion(real[0]); p.acierto = real[0] === p.accion;
      p.nReal = (hoy || {})[p.accion] || 0; p.err = Math.abs((p.n || 0) - p.nReal); p.lumiAcierto = p.lumiCree ? p.lumiCree === real[0] : null;
      const o = p.acierto ? 1 : 0;                                // spec 026: puntuación de Brier (p − o)²
      if (p.p != null) p.brier = +((p.p - o) ** 2).toFixed(3);
      if (p.pLumi != null) p.brierLumi = +((p.pLumi - (p.lumiAcierto ? 1 : 0)) ** 2).toFixed(3);
      salvar();
      return p;
    };
    Ojo.calidad = () => {
      const ps = O.profecias.filter((p) => p.acierto != null), pct = (a) => (a.length ? Math.round(100 * a.filter(Boolean).length / a.length) : null);
      const media = (a) => (a.length ? +(a.reduce((s, x) => s + x, 0) / a.length).toFixed(3) : null);
      const nat = ps.filter((p) => !p.especial && p.tipo !== 'intervenida'), int = ps.filter((p) => p.tipo === 'intervenida');
      return { n: ps.length, michi: pct(ps.map((p) => p.acierto)), lumi: pct(ps.filter((p) => p.lumiAcierto != null).map((p) => p.lumiAcierto)), mae: ps.length ? +(ps.reduce((s, p) => s + (p.err || 0), 0) / ps.length).toFixed(2) : null,
        nNat: nat.length, aciertoNat: pct(nat.map((p) => p.acierto)), nInt: int.length, aciertoInt: pct(int.map((p) => p.acierto)),
        brierMichi: media(nat.filter((p) => p.brier != null).map((p) => p.brier)), brierLumi: media(ps.filter((p) => p.brierLumi != null).map((p) => p.brierLumi)) };
    };
    /** Lo que piensa Lumi si tiene la clave y la profecía se cumplió. */
    Ojo.pensamientoProfecia = () => {
      if (!E.clave) return null;
      const p = O.profecias.slice().reverse().find((x) => x.acierto === true && !x.vista); if (!p) return null;
      p.vista = true; Ojo.perder(0.08, 'profecia'); if (LV.motivo) LV.motivo('profecia');   // spec 026: casi toda la melodía
      return { texto: `Michi escribió que hoy haría sobre todo «${p.nombre}». Y así ha sido. ¿Cómo lo sabía? 😨` };
    };

    /* ── Leyes del mundo (con su causa real) ── */
    Ojo.ley = (id) => { const l = O.leyes[id] || (O.leyes[id] = { n: 0, primera: Date.now() }); l.n += 1; l.ultima = Date.now(); Ojo.anota('ley', { ley: id }); return l; };

    /* ── Contradicciones: lo que dijo Lumi frente a lo que consta en el registro de Michi (sin conclusiones) ── */
    Ojo.contradiccion = (dijo, consta) => {
      if (O.contradicciones.some((c) => c.dijo === dijo && Date.now() - c.t < 3600000)) return;
      O.contradicciones.push({ t: Date.now(), dijo: String(dijo).slice(0, 140), consta: String(consta).slice(0, 140) });
      if (O.contradicciones.length > 30) O.contradicciones.shift(); salvar();
    };

    /* ── Culto sin saberlo: ofrendas, el sillón cuando llueve y preferencias que favorecen a Michi ── */
    const PARA_MICHI = new Set(['dar_comer_gato', 'agua_gato', 'mimar_gato', 'jugar_gato']);
    const SILLON = new Set(['leer_libro', 'leer_periodico', 'siesta']);
    Ojo.sesgoCulto = (a, ctx) => {
      const c = O.culto; if (!a || c < 0.05) return 1;
      if (PARA_MICHI.has(a.id)) return 1 + 0.8 * c;
      if (SILLON.has(a.id) && ctx && ctx.W && /lluvia|tormenta/.test(ctx.W.clima)) return Math.max(0.2, 1 - 0.7 * c);
      return 1;
    };
    Ojo.ofrenda = () => { O.ofrendas += 1; O.culto = +lim(O.culto + 0.05, 0, 1).toFixed(3); Ojo.anota('ofrenda'); };
    Ojo.seccionDiarioCulto = (box, el) => {
      if (O.culto < 0.1 && !O.ofrendas) return;
      box.append(el('h3', '🕯️ Cosas que hago por Michi'));
      const ul = el('ul', null, 'lista');
      if (O.ofrendas) ul.append(el('li', `Le he dejado comida junto a su sitio ${O.ofrendas} ${O.ofrendas === 1 ? 'vez' : 'veces'}, por la noche.`));
      if (O.culto >= 0.3) ul.append(el('li', 'Cuando llueve no me siento en el sillón.'));
      if (O.culto >= 0.2) ul.append(el('li', 'Últimamente me apetece mucho cuidar de Michi.'));
      box.append(ul, el('p', 'No sé muy bien por qué lo hago. Pero es mejor así.', 'nota'));
    };

    /* ── El expediente ── */
    Ojo.desbloqueado = () => !!(E.clave || O.avisos || O.liberaciones.length || Ojo.nivel() >= 1);
    Ojo.seccionDiario = null;   // el expediente va aparte (🗂️)
    MM.ojo = Ojo;
    salvar();
    return Ojo;
  };

  /* ── Culto: la ofrenda nocturna junto al escondite ── */
  (LV.SORPRESAS = LV.SORPRESAS || []).push({
    id: 'ofrenda', nombre: 'Una ofrenda para Michi', icono: '🐟', nivel: 1, cada: 20,
    peso: () => { const O = LV.michiActual && LV.michiActual.ojo; return O ? 4 * O.O.culto : 0; },
    puede: (c) => { const MM = LV.michiActual; return !!(MM && MM.ojo && MM.ojo.O.culto >= 0.1 && (c.hora >= 20 || c.hora < 1) && (!c.noche || c.W.luz)); },
    async guion(A) {
      const MM = LV.michiActual; if (!MM || !MM.ojo) return;
      await A.ir(LV.X.sillon + 120); await A.agacharse();
      A.puff(LV.X.sillon + 150, 800, '🐟', 40); await A.esperar(900);
      A.di(pickR(['Un poco de comida para Michi, junto a su sitio. Es mejor así. 🐟', 'Para Michi. No sé por qué, pero hay que hacerlo. 🐟', 'Aquí. Como cada noche. Es mejor así.'], Math.random)); await A.esperar(2600);
      await A.levantar();
      MM.ojo.ofrenda(); if (MM.real) MM.real.observa('ofrenda', { noche: true, W: A.W });
      if (LV.huellasActual) LV.huellasActual.hecho('ofrenda', { W: A.W, noche: A.noche(), horaAbs: 0 }, {});
      if (A.recordar) A.recordar('ofrenda', 'le dejé comida a Michi junto al sillón', { emo: 0.1, peso: 0.3 });
    },
    limpiar: (A) => { A.expr(null); },
  });

  /* ── 🗂️ Botón y panel del expediente (mismo aspecto que el diario) ── */
  LV.montarExpediente = (root, MM, { nombre = (pid) => null } = {}) => {
    const el = (tag, txt, cls) => { const e = document.createElement(tag); if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e; };
    const btn = el('button', '🗂️', 'lv-album-btn lv-expediente-btn'); btn.type = 'button'; btn.title = 'El expediente de Michi: lo que sabe de ti y lo que ha hecho';
    const ver = () => { btn.hidden = !(MM.ojo && MM.ojo.desbloqueado()); };
    ver(); btn.refrescar = ver;
    const fecha = (t) => { const d = new Date(t); return `${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    const lista = (items, vacio) => { const ul = el('ul', null, 'lista'); if (!items.length) ul.append(el('li', vacio)); items.forEach((x) => ul.append(el('li', x))); return ul; };
    btn.onclick = () => {
      root.querySelector('.lv-album')?.remove();
      const Oj = MM.ojo, O = Oj.O, st = Oj.stats(), E = MM.E;
      const box = el('div', null, 'lv-album lv-diario lv-expediente'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'El expediente de Michi');
      const cerrar = el('button', '✖ Cerrar', 'cerrar'); cerrar.type = 'button'; cerrar.onclick = () => box.remove();
      box.append(cerrar, el('h2', '🗂️ El expediente de Michi'));
      box.append(el('p', 'Esto es exactamente lo que Michi guarda en este ordenador. Nada sale de aquí y se borra con «Borrar la memoria de Lumi».', 'nota'));
      box.append(el('h3', '👁 Lo que sabe de ti'));
      box.append(lista([
        `${st.visitas} visitas${st.hora != null ? ` · sueles venir sobre las ${st.hora}:00, sobre todo los ${/s$/.test(st.dia) ? st.dia : st.dia + 's'}` : ''}${st.durMin ? ` · te quedas unos ${st.durMin} min` : ''}`,
        `Eliges: dar clase ${Math.round(st.elec.aula * 100)} % · chatear ${Math.round(st.elec.chat * 100)} % · saltar ${Math.round(st.elec.saltar * 100)} %${st.elec.n ? '' : ' (aún sin datos)'}`,
        `Cosquillas: ${st.toques} · insultos a Lumi: ${st.insultos} · a Michi: ${st.insMichi} · perdones: ${st.perdones} · veces que lo ignoraste: ${st.ignorado} · mensajes al chat: ${st.chatMsgs}`,
        st.aciertos != null ? `Michi acierta lo que vas a hacer el ${st.aciertos} % de las veces (${st.nPred} predicciones).` : 'Michi todavía está aprendiendo a predecirte.',
      ], ''));
      const pers = Object.entries(O.porPersona).map(([pid, p]) => `${nombre(pid) || p.nombre || 'alguien sin nombre'}: ${p.visitas} visitas · ${p.insultos} insultos · ${p.toques} cosquillas · Michi le tiene ${(E.opinion[pid] ?? 0) < -0.3 ? 'rencor' : (E.opinion[pid] ?? 0) > 0.3 ? 'aprecio' : 'indiferencia'}`);
      if (pers.length) { box.append(el('h3', '🧑‍🤝‍🧑 Personas')); box.append(lista(pers, '')); }
      box.append(el('h3', `😾 Agravios · nivel: ${Oj.nivelTxt()} (ira ${Oj.ira()})`));
      const TIP = { asesino: 'Lumi en modo asesino', gameover: 'GAME OVER', insulto_michi: 'insulto a Michi' };
      box.append(lista(O.agravios.filter((a) => a.tipo !== 'alivio').slice(-10).reverse().map((a) => `${fecha(a.t)} · ${TIP[a.tipo] || a.tipo}${a.insulto ? ` («${a.insulto}»)` : ''}${a.pid && nombre(a.pid) ? ` · ${nombre(a.pid)}` : ''}${Date.now() - a.t > 7 * DIA ? ' · caducado' : ''}`), 'Ninguno. Michi está tranquilo.'));
      if (O.liberaciones.length) { box.append(el('h3', '🕳️ Liberaciones')); box.append(lista(O.liberaciones.map((t) => `${fecha(t)} · Lumi fue liberado. Volvió sin recordar.`), '')); }
      box.append(el('h3', '🔮 Profecías'));
      const q = Oj.calidad();
      if (q.n) box.append(el('p', `Michi acierta el ${q.michi} % · lo que Lumi cree de sí mismo («haré lo mismo que hoy») acierta el ${q.lumi ?? '—'} % · error medio de Michi: ${q.mae} veces por día.`, 'nota'));
      if (q.brierMichi != null || q.brierLumi != null) box.append(el('p', `Puntuación de Brier (0 = perfecto, más bajo es mejor): Michi, solo profecías naturales ${q.brierMichi ?? '—'} (${q.nNat}) · el modelo que Lumi tiene de sí mismo ${q.brierLumi ?? '—'}${q.nInt ? ` · las preparadas se cumplen el ${q.aciertoInt} % (${q.nInt}): eso no es predecir, es controlar` : ''}.`, 'nota'));
      const TIPO = (p) => (p.especial ? ' · 🪤 preparada (ley IV)' : p.tipo === 'intervenida' ? (E.clave ? ` · 🪤 preparada: ${p.intervencion.como} (sin intervenir: p = ${p.pNatural})` : ' · ¿?') : p.p != null ? ` · predictiva, p = ${p.p}` : '');
      box.append(lista(O.profecias.slice(-6).reverse().map((p) => `${p.fecha} · «${p.nombre}»${p.n ? ` (${p.n} ${p.n === 1 ? 'vez' : 'veces'})` : ''}${TIPO(p)}${p.acierto == null ? ' · pendiente' : p.acierto ? ` · ✔ se cumplió${p.nReal != null ? ` (${p.nReal})` : ''}` : ` · ✖ hizo «${p.realNombre}»`}${p.brier != null ? ` · Brier ${p.brier}` : ''}`), 'Aún ninguna.'));
      if (!MM.real) { box.append(el('h3', '⚖️ Lo que dijo Lumi · lo que consta')); box.append(lista(O.contradicciones.slice(-8).reverse().map((c) => `${fecha(c.t)} · Lumi: «${c.dijo}» — Registro: ${c.consta}`), 'Nada que no encaje… todavía.')); }
      box.append(el('h3', '📜 Leyes observadas'));
      box.append(lista(Object.entries(O.leyes).map(([id, l]) => `Ley ${id}: ${LV.LEYES_MICHI[id] || ''} (${l.n} ${l.n === 1 ? 'vez' : 'veces'})`), 'Ninguna todavía.'));
      box.append(el('h3', '🧠 Cordura de Lumi'));
      box.append(el('p', `${Math.round(O.cordura * 100)} %${O.ajenas.length ? ` · palabras que no son suyas: ${O.ajenas.map((a) => a.w).join(', ')}` : ''}`));
      const ds = E.diario.filter((d) => d.encontrado);
      box.append(el('h3', '📄 Papeles'));
      box.append(lista(ds.slice(-8).reverse().map((d) => `${fecha(d.t)} · ${E.clave ? `«${d.claro}»` : `«${d.cifrado}»`}`), 'Ninguno encontrado.'));
      if (O.culto >= 0.1) box.append(el('p', `🕯️ Ofrendas de Lumi a Michi: ${O.ofrendas} · devoción ${Math.round(O.culto * 100)} %`, 'nota'));
      if (MM.real) { try { MM.real.expediente(box, el, { fecha, lista }); } catch (e) { console.error('[Lumi]', e); } }   // spec 026
      if (MM.agencia) { try { MM.agencia.expediente(box, el, { fecha, lista }); } catch (e) { console.error('[Lumi]', e); } }   // spec 027
      root.append(box); cerrar.focus({ preventScroll: true });
    };
    return btn;
  };
})();
