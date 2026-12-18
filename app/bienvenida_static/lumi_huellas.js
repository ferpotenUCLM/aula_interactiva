/* Vida de Lumi (spec 024 · fase 1) · El motor de huellas: lo que le pasa le deja huella.
 *  · Hechos: cada suceso (eventos, tiempo, travesuras de Michi…) se apunta con su contexto (tiempo y día/noche).
 *  · Creencias: cuenta cuántas veces pasa cada cosa en cada contexto frente a fuera de él (por hora vivida) y, si la
 *    relación es clara, se forma una creencia con su confianza (✔️ lo sé · 🤔 lo creo · ❓ lo sospecho). Con pocos datos
 *    puede creerse supersticiones… y luego corregirlas.
 *  · Expectativas: si el contexto encaja con una creencia, lo anuncia; si se cumple, «¡lo sabía!»; si no, duda.
 *  · Misterios: inferencia bayesiana sobre quién hace las cosas raras (fantasma, Michi o despiste).
 *  · Aniversarios: los sucesos fuertes guardan su fecha real y se celebran (a la semana, al mes, al año); lo que se
 *    celebra dos veces es una tradición.
 *  · Rareza del mundo: el mapa logístico (caos determinista) da un nivel de anomalía por día que hace más o menos
 *    probables las sorpresas (LV.factorRareza).
 *  · Universo paralelo: cada noche simula su día con otra semilla (LV.simular) y lo compara con lo que hizo de verdad.
 *  Local (localStorage 'lumi.huellas'). Nada va a Groq. No actúa dentro de LV.simular. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.crearHuellas) return;
  const DIA_MS = 86400000;
  const pickR = (a, r) => a[Math.floor(r() * a.length)];
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const fecha = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const diasEntre = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / DIA_MS);
  LV.fechaHoy = fecha;

  /* Cómo se llama cada suceso (para hablar de él) */
  const NOMBRES = {
    michi_libro: 'que Michi tire libros', michi_caca: 'que Michi haga caca', michi_locura: 'la hora loca de Michi', michi_teclado: 'que Michi se suba al teclado',
    robo: 'que desaparezcan cosas', rayo: 'los rayos', estrella: 'las estrellas fugaces', insulto: 'que me hablen mal', cosquillas: 'las cosquillas',
    clima_tormenta: 'las tormentas', clima_lluvia: 'la lluvia', clima_sol: 'que salga el sol', visita: 'que vengas a verme',
  };
  LV.nombreSuceso = (id) => {
    if (NOMBRES[id]) return NOMBRES[id];
    const s = LV.sorpresaPorId && LV.sorpresaPorId(id);
    return s ? (s.nombre || id).replace(/^./, (c) => c.toLowerCase()) : id.replace(/_/g, ' ');
  };
  const CTX_TXT = { 'clima:sol': 'con sol', 'clima:nubes': 'cuando está nublado', 'clima:lluvia': 'cuando llueve', 'clima:tormenta': 'cuando hay tormenta', 'momento:noche': 'de noche', 'momento:dia': 'de día' };
  const AHORA_TXT = { 'clima:sol': 'Hace sol', 'clima:nubes': 'Está nublado', 'clima:lluvia': 'Está lloviendo', 'clima:tormenta': 'Hay tormenta', 'momento:noche': 'Ya es de noche', 'momento:dia': 'Es de día' };
  const ctxDe = (c) => [`clima:${c.clima || (c.W && c.W.clima) || 'sol'}`, `momento:${c.noche ? 'noche' : 'dia'}`];
  LV.CTX_TXT = CTX_TXT;

  /* ── Rareza del mundo: caos determinista ── */
  LV.rarezaDia = (semilla, dia) => {
    let x = 0.1 + 0.8 * ((Math.sin(semilla * 12.9898) * 43758.5453) % 1 + 1) % 1;
    const n = 200 + (dia % 997);                 // sensible a las condiciones iniciales: cada día, un punto distinto de la órbita
    for (let i = 0; i < n; i++) x = 3.9 * x * (1 - x);
    return x;
  };

  LV.crearHuellas = ({ cargar = null, guardar = null, rng = Math.random } = {}) => {
    let E = null;
    try { E = cargar ? JSON.parse(cargar) : null; } catch (e) { E = null; }
    if (!E || E.v !== 1) E = { v: 1 };
    E = Object.assign({
      hechos: [], n: {}, nc: {}, expo: {}, expoTot: 0, creencias: {}, esperas: [], misterios: {}, fechas: {}, celebrado: {}, tradiciones: {},
      semilla: Math.floor(rng() * 1e6) + 1, alt: null, hoy: {}, dichas: {}, rarezaDicha: '',
    }, E);
    const H = { E, cola: [], en: {} };
    let saveT = 0;
    const salvar = () => { if (!guardar) return; clearTimeout(saveT); saveT = setTimeout(() => { try { guardar(JSON.stringify(E)); } catch (e) { /* lleno */ } }, 1500); };
    H.salvar = salvar;
    const decir = (texto, o = {}) => { H.cola.push({ texto, ...o }); if (H.cola.length > 4) H.cola.shift(); };

    /* Exposición: cuántas horas del juego ha vivido en cada contexto (para comparar frecuencias justas). */
    H.tick = (dh, ctx) => {
      if (!(dh > 0) || dh > 2) return;
      E.expoTot += dh;
      ctxDe(ctx).forEach((k) => { E.expo[k] = (E.expo[k] || 0) + dh; });
      const hAbs = ctx.horaAbs;
      if (hAbs != null && E.esperas.length) {
        const vencidas = E.esperas.filter((w) => hAbs > w.hasta);
        if (vencidas.length) {
          E.esperas = E.esperas.filter((w) => hAbs <= w.hasta);
          vencidas.forEach((w) => {
            const c = E.creencias[w.key]; if (!c) return;
            c.fallos = (c.fallos || 0) + 1; recalcular(w.key);
            if (!E.creencias[w.key]) decir(`Pues no… Ya no creo que lo de ${LV.nombreSuceso(c.id)} pase más ${CTX_TXT[c.c]}. 🤷`);
          });
          salvar();
        }
      }
    };

    /* Creencias: frecuencia por hora dentro del contexto frente a fuera (con un poco de prudencia bayesiana). */
    function recalcular(key) {
      const [id, ...rest] = key.split('|'), c = rest.join('|');
      const nIn = (E.nc[id] && E.nc[id][c]) || 0, nTot = E.n[id] || 0, eIn = E.expo[c] || 0, eOut = Math.max(0.5, E.expoTot - eIn);
      if (eIn < 0.3) return;
      const rin = (nIn + 0.5) / (eIn + 1), rout = (nTot - nIn + 0.5) / (eOut + 1), lift = rin / rout;
      const prev = E.creencias[key], fallos = (prev && prev.fallos) || 0;
      const conf = lim((nIn / (nIn + 2)) * lim((lift - 1) / 1.5, 0, 1) * Math.pow(0.75, fallos), 0, 0.99);
      if (nIn >= 2 && lift >= 1.6 && conf >= 0.18) {
        const estado = nIn >= 6 && conf >= 0.8 ? 'sabe' : conf >= 0.45 ? 'cree' : 'sospecha';
        E.creencias[key] = Object.assign(prev || { id, c, nacio: Date.now(), dicha: false }, { n: nIn, lift: +lift.toFixed(2), conf: +conf.toFixed(2), estado, fallos });
      } else if (prev) delete E.creencias[key];
    }
    H.creencias = () => Object.values(E.creencias).sort((a, b) => b.conf - a.conf);
    H.fraseCreencia = (c) => {
      const que = LV.nombreSuceso(c.id), cuando = CTX_TXT[c.c] || '';
      return c.estado === 'sabe' ? `Lo sé: lo de ${que} pasa mucho más ${cuando}.` : c.estado === 'cree' ? `Creo que lo de ${que} pasa más ${cuando}.` : `Sospecho que lo de ${que} pasa más ${cuando}… pero aún no estoy seguro.`;
    };

    /** Algo ha pasado. op.fuerte: se guarda su fecha (aniversarios). op.visto=false: Lumi no lo ha visto pasar. */
    H.hecho = (id, ctx, { fuerte = false, emo = 0 } = {}) => {
      if (!id || !ctx) return;
      const ks = ctxDe(ctx);
      E.n[id] = (E.n[id] || 0) + 1; E.nc[id] = E.nc[id] || {};
      ks.forEach((k) => { E.nc[id][k] = (E.nc[id][k] || 0) + 1; });
      E.hechos.push({ id, c: ks, t: Date.now() }); if (E.hechos.length > 120) E.hechos.shift();
      // ¿lo esperaba?
      const w = E.esperas.find((x) => x.id === id);
      if (w) {
        E.esperas = E.esperas.filter((x) => x !== w);
        const c = E.creencias[w.key]; if (c) c.fallos = Math.max(0, (c.fallos || 0) - 1);
        decir(pickR(['¡Lo sabía! 🤓 Ya decía yo…', '¡Ja! ¡Lo había predicho! 🤓', '¿Ves? Te lo dije. 🤓'], rng), { voz: true });
      }
      // las creencias de este suceso (y las que dependen del contexto) se recalculan
      Object.keys(E.expo).forEach((c) => recalcular(`${id}|${c}`));
      if (fuerte || Math.abs(emo) >= 0.6) {
        if (!E.fechas[id]) E.fechas[id] = { primera: fecha(), nombre: LV.nombreSuceso(id) };
      }
      salvar();
    };

    /* Misterios: P(hipótesis | pruebas) ∝ P(pruebas | hipótesis) · P(hipótesis). lr = razones de verosimilitud. */
    H.misterio = (id, hipotesis) => {
      const m = E.misterios[id] || (E.misterios[id] = { p: {}, n: 0, resuelto: null });
      hipotesis.forEach((h) => { if (m.p[h] == null) m.p[h] = 1 / hipotesis.length; });
      return m;
    };
    H.prueba = (id, lr) => {
      const m = E.misterios[id]; if (!m || m.resuelto) return null;
      let tot = 0;
      Object.keys(m.p).forEach((h) => { m.p[h] = Math.max(1e-4, m.p[h] * (lr[h] ?? 1)); tot += m.p[h]; });
      Object.keys(m.p).forEach((h) => { m.p[h] = +(m.p[h] / tot).toFixed(4); });
      m.n += 1; salvar();
      return H.sospecha(id);
    };
    H.sospecha = (id) => {
      const m = E.misterios[id]; if (!m) return null;
      const [h, p] = Object.entries(m.p).sort((a, b) => b[1] - a[1])[0];
      return { h, p, todas: { ...m.p }, n: m.n, resuelto: m.resuelto };
    };
    H.resolver = (id, h) => { const m = E.misterios[id]; if (m) { m.resuelto = h; Object.keys(m.p).forEach((k) => { m.p[k] = k === h ? 1 : 0; }); salvar(); } };
    H.reabrir = (id) => { const m = E.misterios[id]; if (m) { m.resuelto = null; const k = Object.keys(m.p); k.forEach((x) => { m.p[x] = 1 / k.length; }); m.n = 0; salvar(); } };

    /* Aniversarios y tradiciones (fechas reales) */
    H.aniversarioHoy = (hoy = fecha()) => {
      for (const [id, f] of Object.entries(E.fechas)) {
        const d = diasEntre(f.primera, hoy), cuanto = d === 7 ? 'una semana' : d === 30 ? 'un mes' : d > 0 && d % 365 === 0 ? (d === 365 ? 'un año' : `${d / 365} años`) : null;
        if (cuanto && !E.celebrado[`${id}|${hoy}`]) return { id, nombre: f.nombre, cuanto, veces: E.tradiciones[id] || 0 };
      }
      return null;
    };
    H.celebrar = (id, hoy = fecha()) => {
      E.celebrado[`${id}|${hoy}`] = true; E.tradiciones[id] = (E.tradiciones[id] || 0) + 1; salvar();
      return E.tradiciones[id] >= 2;
    };
    H.tradiciones = () => Object.entries(E.tradiciones).filter(([, n]) => n >= 2).map(([id, n]) => ({ id, nombre: (E.fechas[id] || {}).nombre || LV.nombreSuceso(id), n }));

    /* Rareza del mundo */
    H.rareza = (t = Date.now()) => LV.rarezaDia(E.semilla, Math.floor(t / DIA_MS));
    H.factor = () => 0.5 + 1.3 * H.rareza();

    /* Universo paralelo: su día con otra semilla, con su misma forma de ser. */
    const RUTINA = /^(dormir|siesta|desayunar|comer|cenar|vestirse|ponerse_pijama|dientes|hacer_cama|quieto|luz|abrir_cortinas|cerrar_cortinas|comprar)$/;
    H.observa = (id) => { if (id) { E.hoy[id] = (E.hoy[id] || 0) + 1; salvar(); } };
    const verbo = (id) => { const a = (LV.CATALOGO || []).find((x) => x.id === id); return a ? a.nombre.charAt(0).toLowerCase() + a.nombre.slice(1) : id; };
    H.otroUniverso = (pers, seed) => {
      if (!LV.simular) return null;
      let res = null;
      try { res = LV.simular({ dias: 1, seed: seed || E.semilla + Object.keys(E.hoy).length * 7 + Date.now() % 9973, pers, sinAlma: true }); } catch (e) { return null; }
      const top = (u) => Object.entries(u || {}).filter(([k]) => !RUTINA.test(k)).sort((a, b) => b[1] - a[1]);
      const real = top(E.hoy), alt = top(res.usos);
      if (!alt.length) return null;
      const a = (alt.find(([k]) => !real.length || k !== real[0][0]) || alt[0])[0], r = real.length ? real[0][0] : null;
      const texto = r && r !== a ? `En otro universo, hoy lo que más habría hecho es «${verbo(a)}», y no «${verbo(r)}».` : r ? `En otro universo, hoy también habría hecho sobre todo «${verbo(a)}». Igual es que soy así en todos los universos.` : `En otro universo, hoy lo que más habría hecho es «${verbo(a)}».`;
      E.alt = { texto, alt: a, altTxt: verbo(a), real: r, fecha: fecha(), visto: false };
      return E.alt;
    };

    /** Al acabar el día (en la escena): universo paralelo y reinicio de lo de hoy. Devuelve una frase para el diario. */
    H.cerrarDia = (pers) => {
      const u = Object.keys(E.hoy).length ? H.otroUniverso(pers) : null;
      E.hoy = {}; salvar();
      return u ? u.texto : '';
    };

    /** Entre acción y acción: ¿tiene algo que decir? (expectativas, creencias nuevas, el día raro) */
    H.pensamiento = (ctx) => {
      if (H.cola.length) return H.cola.shift();
      const hoy = fecha(), rz = H.rareza();
      if (E.rarezaDicha !== hoy && rz > 0.9 && rng() < 0.5) { E.rarezaDicha = hoy; salvar(); return { texto: pickR(['Hoy noto el mundo… raro. Como si algo fuera a pasar. 🌀', 'No sé por qué, pero hoy el aire huele a cosas extrañas. 🌀'], rng) }; }
      const ks = ctxDe(ctx), cs = H.creencias();
      const nueva = cs.find((c) => !c.dicha);
      if (nueva) { nueva.dicha = true; salvar(); return { texto: `💭 ${H.fraseCreencia(nueva)}` }; }
      if (ctx.horaAbs != null) {
        const cand = cs.filter((c) => ks.includes(c.c) && c.estado !== 'sospecha' && !E.esperas.some((w) => w.id === c.id) && (Date.now() - (E.dichas[c.id] || 0)) > 30 * 60e3);
        if (cand.length) {
          const c = cand[0]; E.dichas[c.id] = Date.now();
          E.esperas.push({ key: `${c.id}|${c.c}`, id: c.id, hasta: ctx.horaAbs + 6 }); salvar();
          return { texto: `${AHORA_TXT[c.c] || 'Mmm'}… a lo mejor pasa lo de ${LV.nombreSuceso(c.id)}. 🤔` };
        }
      }
      return null;
    };

    /* Diario: lo que cree del mundo, sus tradiciones y el otro universo. */
    H.seccionDiario = (box, el) => {
      const cs = H.creencias().slice(0, 8), tr = H.tradiciones(), ms = Object.entries(E.misterios);
      box.append(el('h3', '🔎 Lo que creo del mundo'));
      const ul = el('ul', null, 'lista');
      if (!cs.length) ul.append(el('li', 'Aún no he sacado conclusiones… estoy observando. 👀'));
      cs.forEach((c) => ul.append(el('li', `${c.estado === 'sabe' ? '✔️ Lo sé' : c.estado === 'cree' ? '🤔 Lo creo' : '❓ Lo sospecho'} (${Math.round(c.conf * 100)} %): ${H.fraseCreencia(c).replace(/^(Lo sé|Creo|Sospecho)( que)?:? ?/, '')}`)));
      ms.forEach(([id, m]) => {
        const s = H.sospecha(id), TXT = { fantasma: 'un fantasma', michi: 'Michi', despiste: 'que soy un despistado', olvido: 'mi memoria', casa: 'la casa' };
        const PREG = { foto: '¿Quién mueve la foto?' };
        if (s && m.n) ul.append(el('li', m.resuelto ? `✔️ Misterio resuelto: era ${TXT[m.resuelto] || m.resuelto}.` : `🕵️ ${PREG[id] || '¿Quién se lleva mis cosas?'} ${Object.entries(s.todas).sort((a, b) => b[1] - a[1]).map(([h, p]) => `${TXT[h] || h} ${Math.round(p * 100)} %`).join(' · ')}`));
      });
      box.append(ul);
      if (tr.length) box.append(el('p', `🎉 Nuestras tradiciones: ${tr.map((t) => `${t.nombre} (celebrado ${t.n} veces)`).join(', ')}.`));
      if (E.alt) box.append(el('p', `🪞 ${E.alt.texto}`, 'nota'));
      const rz = H.rareza(); box.append(el('p', `🌀 Rareza del mundo hoy: ${Math.round(rz * 100)} %${rz > 0.8 ? ' (¡día raro!)' : rz < 0.2 ? ' (día tranquilo)' : ''}`, 'nota'));
    };
    return H;
  };

  /* ── Sorpresas que dependen de las huellas: aniversarios y el Lumi del otro universo ── */
  const NS = 'http://www.w3.org/2000/svg';
  const EXTRA = [
    {
      id: 'aniversario', nivel: 1, icono: '🎂', nombre: 'Un aniversario', cada: 0, peso: 12,
      puede: (c) => (!c.noche || c.W.luz) && !!(LV.huellasActual && LV.huellasActual.aniversarioHoy()),
      async guion(A) {
        const H = LV.huellasActual, an = H && H.aniversarioHoy(); if (!an) return;
        await A.ir(LV.X.ventana); A.cara(1); A.expr('alegria');
        A.puff(A.x(), 520, '🎂', 60); A.fx(['🎉', '🎈', '✨', '🥳'], 12, A.x(), 480);
        A.di(`¡Hoy hace ${an.cuanto} de ${an.nombre}! ¡Feliz aniversario! 🎂`, { voz: LV.sinPeligro ? LV.sinPeligro(an.nombre) : false }); await A.esperar(3200);
        const trad = H.celebrar(an.id);
        A.di(trad ? `Ya es tradición: lo celebramos cada vez. 🥳` : `Lo apunto: a lo mejor se convierte en tradición. 📅`); await A.esperar(2600);
        if (A.recordar) A.recordar('aniversario', `celebramos el aniversario de ${an.nombre}`, { emo: 0.7 });
        A.expr(null);
      },
      limpiar: (A) => { A.expr(null); },
    },
    {
      id: 'otro_lumi', nivel: 3, icono: '🪞', nombre: 'El Lumi de otro universo', cada: 30, peso: 3,
      puede: (c) => (!c.noche || c.W.luz) && !!(LV.huellasActual && LV.huellasActual.E.alt && !LV.huellasActual.E.alt.visto),
      async guion(A) {
        const H = LV.huellasActual, alt = H && H.E.alt; if (!alt) return;
        await A.ir(LV.X.ventana - 200); A.cara(1);
        const orig = A.mundo.svg.querySelector('.lh-lumi'); if (!orig) return;
        const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'lv-clon'); g.setAttribute('transform', 'translate(320,0)');
        g.append(orig.cloneNode(true));
        const tx = document.createElementNS(NS, 'text'); tx.setAttribute('class', 'lv-clon-dice'); tx.setAttribute('x', String(A.x())); tx.setAttribute('y', '380'); tx.setAttribute('text-anchor', 'middle');
        g.append(tx); orig.parentNode.insertBefore(g, orig.nextSibling);
        const habla = async (t, ms) => { tx.textContent = t; await A.esperar(ms); tx.textContent = ''; };
        A.puff(A.x() + 320, 520, '🌀', 70); A.expr('sorpresa');
        A.di('¿¿Eh?? ¿Quién eres tú? 😮', { voz: true }); await A.esperar(2000);
        await habla('Soy tú. Del otro universo.', 2400);
        await habla(`Hoy yo he hecho sobre todo «${alt.altTxt}».`, 2800);
        A.di('¿Y qué tal se está allí? 🤔'); await A.esperar(1800);
        if (LV.michiActual) await habla('Allí también está Michi. Igual. Exactamente igual que aquí. Siempre lo es.', 3000);   // spec 025
        await habla(pickR(['Mejor que aquí. 😏', 'Raro. Allí Michi habla.', 'Bien… pero allí no te tengo a ti.'], Math.random), 2400);
        A.expr(null); A.di('Pues yo me quedo con mi universo. Aquí estás tú. 💛'); await A.esperar(2400);
        g.style.transition = 'opacity .8s'; g.style.opacity = '0'; await A.esperar(900);
        alt.visto = true; H.salvar();
        if (A.recordar) A.recordar('clon', 'me visitó el Lumi de otro universo', { emo: 0.6 });
        g.remove();
      },
      limpiar: (A) => { A.expr(null); A.mundo && A.mundo.svg.querySelectorAll('.lv-clon').forEach((x) => x.remove()); },
    },
  ];
  if (LV.css) LV.css('lv-huellas-css', `.lv-clon{opacity:.62;filter:hue-rotate(160deg) saturate(1.3)}.lv-clon .lh-lumi{pointer-events:none}
.lv-clon-dice{font:700 30px sans-serif;fill:#5f3dc4;paint-order:stroke;stroke:#fff;stroke-width:6px}`);
  EXTRA.forEach((e) => { e.cada = e.cada ?? 30; e.peso = e.peso ?? 1; });
  (LV.SORPRESAS = LV.SORPRESAS || []).push(...EXTRA);
})();
