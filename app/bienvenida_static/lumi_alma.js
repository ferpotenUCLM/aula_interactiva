/* Vida de Lumi (spec 022) · El alma de Lumi: lo que vive le cambia.
 *  Fase 1 · Memoria episódica: recuerdos con carga emocional que se van olvidando (y se refuerzan al recordarlos).
 *  Fase 2 · Hábitos por refuerzo: tras cada acción mide cómo le ha sentado y lo apunta por franja horaria y por tiempo.
 *           El mundo tiene «verdades ocultas» (LV.GUSTOS) que Lumi no conoce: las descubre a base de vivirlas.
 *  Fase 3 · Personalidad que evoluciona: tormentas, visitas, insultos, perdones o cuadros terminados mueven sus rasgos
 *           (con tope diario, para que cambie despacio).
 *  Fase 4 · Metas (BDI/HTN ligero): una intención que dura días, partida en pasos (ganar monedas → comprar), que sesga
 *           lo que elige sin anular sus necesidades. Lo que compra aparece en la casa.
 *  Fase 5 · Reflexión: al acabar cada día lo repasa, lo escribe en su diario y ajusta el día siguiente;
 *           y sabe explicar por qué está haciendo lo que hace.
 *  Todo es local (localStorage 'lumi.alma'). Al chat (Groq) solo va un resumen de su vida, sin nada privado. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.crearAlma) return;
  const lim = (v, a = 0.05, b = 0.95) => Math.max(a, Math.min(b, v));
  const pickR = (arr, r) => arr[Math.floor(r() * arr.length)];
  const DIA_MS = 86400000;

  /* ── Fase 2: verdades ocultas del mundo (Lumi no las sabe: las descubre) ── */
  LV.GUSTOS = [
    { a: 'estudiar', si: (c) => c.hora >= 8 && c.hora < 12.5, r: 0.3 },
    { a: 'estudiar', si: (c) => c.hora >= 16, r: -0.2 },
    { a: 'leer_libro', si: (c) => c.clima === 'lluvia' || c.clima === 'tormenta', r: 0.35 },
    { a: 'pintar', si: (c) => c.clima === 'sol', r: 0.3 },
    { a: 'pintar', si: (c) => c.clima === 'lluvia' || c.clima === 'tormenta', r: -0.2 },
    { a: 'videojuego', si: (c) => c.hora >= 20, r: -0.35 },
    { a: 'chocolate', si: (c) => c.clima !== 'sol', r: 0.3 },
    { a: 'mirar_ventana', si: (c) => c.noche && c.clima === 'sol', r: 0.35 },
    { a: 'musica', si: (c) => c.hora < 13, r: 0.25 },
    { a: 'barrer', si: (c) => c.energia < 40, r: -0.3 },
    { a: 'leer_cama', si: () => true, r: 0.15 },
    { a: 'jugar_gato', si: (c) => c.clima === 'tormenta' || c.clima === 'lluvia', r: 0.25 },
    { a: 'regar', si: (c) => c.clima === 'sol', r: 0.2 },
  ];
  LV.gustoDe = (id, c) => LV.GUSTOS.reduce((s, g) => s + (g.a === id && g.si(c) ? g.r : 0), 0);
  const CUANDO_FRANJA = { madrugada: 'de madrugada', amanecer: 'al amanecer', desayuno: 'a primera hora', mañana: 'por la mañana', comida: 'a mediodía', tarde: 'por la tarde', atardecer: 'al atardecer', noche: 'por la noche' };
  const CUANDO_CLIMA = { sol: 'con sol', nubes: 'cuando está nublado', lluvia: 'cuando llueve', tormenta: 'con tormenta' };
  const verbo = (a) => (a && a.nombre ? a.nombre.charAt(0).toLowerCase() + a.nombre.slice(1) : 'eso');

  /* ── Fase 3: rasgos y experiencias ── */
  LV.RASGOS_ALMA = { miedoso: 0.4, sociable: 0.55, confiado: 0.75 };
  LV.ADJ = {
    dormilon: ['dormilón', 'madrugador'], gloton: ['glotón', 'de poco comer'], curioso: ['curioso', 'despistado'], artista: ['artista', 'práctico'],
    miedoso: ['miedoso', 'valiente'], sociable: ['sociable', 'solitario'], confiado: ['confiado', 'desconfiado'],
  };
  LV.EXPERIENCIAS = {
    tormenta: { miedoso: 0.03 }, rayo_miedo: { miedoso: 0.04 }, estrella: { curioso: 0.02, miedoso: -0.01 },
    visita: { sociable: 0.015, confiado: 0.015 }, caso: { sociable: 0.008, confiado: 0.004 }, charla: { sociable: 0.02, curioso: 0.01 },
    ignorado: { sociable: -0.012 }, ausencia: { sociable: -0.02 },
    insulto: { confiado: -0.22, miedoso: 0.03 }, perdon: { confiado: 0.06 }, gameover: { confiado: -0.12 },
    cuadro: { artista: 0.03 }, meta: { confiado: 0.01 }, valiente: { miedoso: -0.02 },
  };
  const FUERTES = new Set(['insulto', 'gameover']);         // un susto así sí cambia mucho de golpe

  /* ── Fase 4: compras y metas ── */
  const X = LV.X || {};
  LV.COMPRAS = [
    { id: 'globo', nombre: 'un globo para el salón', icono: '🎈', precio: 14, x: (X.sillon || 2625) + 150, y: 470, s: 56 },
    { id: 'ovillo', nombre: 'un ovillo para Michi', icono: '🧶', precio: 18, x: (X.gatoCama || 1925) + 95, y: 850, s: 40 },
    { id: 'cactus', nombre: 'un cactus para el escritorio', icono: '🌵', precio: 24, x: (X.escritorio || 1425) + 110, y: 655, s: 44 },
    { id: 'osito', nombre: 'un osito para la cama', icono: '🧸', precio: 30, x: (X.cama || 235) + 105, y: 735, s: 48 },
    { id: 'guirnalda', nombre: 'una guirnalda de luces', icono: '💡', precio: 36, guirnalda: true },
    { id: 'acuario', nombre: 'un acuario con un pez', icono: '🐠', precio: 45, x: (X.mesita || 2945) - 5, y: 645, s: 40, caja: true },
  ];
  LV.compraPorId = (id) => LV.COMPRAS.find((c) => c.id === id);
  const METAS = {
    cuadro: { texto: 'terminar un cuadro', icono: '🎨', impulsa: { pintar: 2 }, rasgo: 'artista' },
    leer: { texto: 'leerme tres libros', icono: '📚', impulsa: { leer_libro: 1.7, leer_cama: 1.3 }, cuenta: ['leer_libro', 'leer_cama'], objetivo: 3, rasgo: 'curioso' },
    michi: { texto: 'jugar mucho con Michi', icono: '🐱', impulsa: { jugar_gato: 1.8, mimar_gato: 1.4 }, cuenta: ['jugar_gato', 'mimar_gato'], objetivo: 3, rasgo: 'sociable' },
    orden: { texto: 'tener la casa como los chorros del oro', icono: '🧹', impulsa: { barrer: 1.6, recoger: 1.6, hacer_cama: 1.2 }, cuenta: ['barrer', 'recoger'], objetivo: 3 },
    ahorrar: { texto: 'ahorrar', icono: '🪙', impulsa: { estudiar: 1.7 } },
  };
  LV.METAS = METAS;
  const GANA = { estudiar: 6, leer_periodico: 1 };
  const RUTINAS = new Set(['vestirse', 'ponerse_pijama', 'dientes', 'hacer_cama', 'desayunar', 'comer', 'cenar']);          // «encargos» en el ordenador; un cuadro terminado se vende (+12)

  /* La compra: se la pone en cola la propia meta cuando ya tiene las monedas. */
  if (LV.CATALOGO && !LV.CATALOGO.some((a) => a.id === 'comprar')) {
    LV.CATALOGO.push({
      id: 'comprar', nombre: 'Comprar algo', icono: '🛒', soloEvento: true, siempreQuePida: true, dur: 0.6, base: 0,
      efectos: { diversion: 18 }, emocionAlAcabar: 'alegria',
      aplica: (W) => { if (W.alma && W.alma.E.porComprar) W.alma.comprado(); },   // en la simulación (en la escena ya lo hizo el guion)
      async guion(A) {
        const al = A.W.alma, it = al && al.E.porComprar && LV.compraPorId(al.E.porComprar); if (!it) return;
        await A.ir(LV.X.monitor + 70); A.cara(-1); A.pose('teclear');
        A.di(`¡Ya he ahorrado las ${it.precio} monedas! Voy a comprar ${it.nombre}. 🛒`, { voz: true }); await A.esperar(2600); A.pose();
        await A.ir(LV.X.puerta - 150); A.cara(1); A.puff(LV.X.puerta - 60, 640, '🔔', 34); await A.esperar(700);
        A.puff(LV.X.puerta - 70, 700, '📦', 50); A.di('¡Ha llegado el paquete! 📦'); await A.esperar(1500);
        al.comprado();
        if (it.x) A.puff(it.x, it.y - 30, '✨', 40);
        A.evento('alegria', 1); A.di(`¡Mira qué bonito queda ${it.icono}!`, { voz: true }); await A.esperar(2200);
      },
    });
  }

  /** Dibuja en la casa lo que Lumi se ha comprado (detrás de él). */
  LV.pintarCompras = (mundo, ids) => {
    const svg = mundo && mundo.svg; if (!svg) return;
    svg.querySelector('.lv-compras')?.remove();
    if (!ids || !ids.length) return;
    const NS = 'http://www.w3.org/2000/svg', g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'lv-compras');
    let html = '';
    ids.map(LV.compraPorId).filter(Boolean).forEach((it) => {
      if (it.guirnalda) {
        for (let x = 2470; x < 3060; x += 70) html += `<text x="${x}" y="${92 + ((x / 70) % 2) * 12}" font-size="30" text-anchor="middle">💡</text>`;
        html += `<path d="M2450 80 Q2760 130 3080 80" stroke="#495057" stroke-width="2" fill="none"/>`;
        return;
      }
      if (it.caja) html += `<rect x="${it.x - 42}" y="${it.y - 48}" width="84" height="58" rx="8" fill="#a5d8ff" opacity=".75" stroke="#74c0fc" stroke-width="3"/>`;
      if (it.id === 'globo') html += `<path d="M${it.x} ${it.y + 18} q-12 60 4 140" stroke="#868e96" stroke-width="2" fill="none"/>`;
      html += `<text x="${it.x}" y="${it.y}" font-size="${it.s}" text-anchor="middle">${it.icono}</text>`;
    });
    g.innerHTML = html;
    const lumi = svg.querySelector('.lh-lumi');
    if (lumi && lumi.parentNode) lumi.parentNode.insertBefore(g, lumi); else svg.append(g);
  };

  /* ── 📓 El diario de Lumi: cómo es ahora, qué ha aprendido, su meta, sus recuerdos y lo que escribe cada noche ── */
  if (LV.css) LV.css('lv-alma-css', `
#lumi-hola .lv-diario .rasgo{display:grid;grid-template-columns:1fr auto;grid-template-areas:"et nt" "br br";gap:.2rem .6rem;align-items:center;margin:.45rem 0;font-size:.92rem;max-width:38rem}
#lumi-hola .lv-diario .rasgo .et{grid-area:et}#lumi-hola .lv-diario .rasgo .nt{grid-area:nt;color:#5c6380}#lumi-hola .lv-diario .rasgo .barra{grid-area:br}
#lumi-hola .lv-diario .barra{position:relative;height:.75rem;background:#edf2ff;border-radius:99px}
#lumi-hola .lv-diario .barra i{position:absolute;left:0;top:0;bottom:0;background:#845ef7;border-radius:99px}
#lumi-hola .lv-diario .barra b{position:absolute;top:-.25rem;width:3px;height:1.25rem;background:#212529;border-radius:2px}
#lumi-hola .lv-diario .lista{list-style:none;margin:0;padding:0;display:block}
#lumi-hola .lv-diario .lista li{padding:.3rem .5rem;border-bottom:1px dashed #ffd76a}
#lumi-hola .lv-diario .nota{color:#5c6380;font-size:.85rem}
#lumi-hola .lv-diario .entrada b{color:#845ef7}`);
  LV.montarDiario = (root, alma) => {
    const el = (tag, txt, cls) => { const e = document.createElement(tag); if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e; };
    const btn = el('button', '📓', 'lv-album-btn'); btn.type = 'button'; btn.title = 'El diario de Lumi: cómo ha cambiado, qué ha aprendido y qué recuerda';
    btn.onclick = () => {
      root.querySelector('.lv-album')?.remove();
      const E = alma.E, P = alma.M.pers, I = E.persInicial || P;
      const box = el('div', null, 'lv-album lv-diario'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'El diario de Lumi');
      const cerrar = el('button', '✖ Cerrar', 'cerrar'); cerrar.type = 'button'; cerrar.onclick = () => box.remove();
      box.append(cerrar, el('h2', '📓 El diario de Lumi'));
      box.append(el('h3', '🧬 Cómo soy ahora'), el('p', 'La rayita negra es cómo era al principio; la barra, cómo soy hoy.', 'nota'));
      Object.keys(LV.ADJ).filter((t) => P[t] != null).forEach((t) => {
        const f = el('div', null, 'rasgo'), bar = el('div', null, 'barra'), i = el('i'), b = el('b');
        i.style.width = `${Math.round(P[t] * 100)}%`; b.style.left = `calc(${Math.round(I[t] * 100)}% - 1px)`; bar.append(i, b);
        const d = P[t] - (I[t] ?? P[t]);
        f.append(el('span', `${LV.ADJ[t][1]} ↔ ${LV.ADJ[t][0]}`, 'et'), bar, el('span', Math.abs(d) < 0.03 ? 'igual' : d > 0 ? `↑ más ${LV.ADJ[t][0]}` : `↓ más ${LV.ADJ[t][1]}`, 'nt'));
        bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', `${t}: ${Math.round(P[t] * 100)} de 100 (al principio ${Math.round((I[t] ?? P[t]) * 100)})`);
        box.append(f);
      });
      box.append(el('h3', '💡 Lo que he aprendido viviendo'));
      const hab = alma.habitosLista(), ul1 = el('ul', null, 'lista');
      if (!hab.length) ul1.append(el('li', 'Todavía nada… ¡estoy probando cosas!'));
      hab.forEach((x) => ul1.append(el('li', `${x.bien ? '✅ Me sienta bien' : '❌ No me sienta bien'} ${x.texto} ${x.icono} (lo he probado ${x.n} veces)`)));
      box.append(ul1);
      box.append(el('h3', '🎯 Mi meta'));
      box.append(el('p', E.meta ? `Quiero ${alma.metaTexto()} — llevo ${alma.progreso()}.` : 'Ahora mismo estoy pensando qué quiero hacer.'));
      box.append(el('p', `🪙 ${E.monedas} monedas · metas cumplidas: ${E.metasHechas}${E.compras.length ? ' · me he comprado: ' + E.compras.map((id) => LV.compraPorId(id).icono).join(' ') : ''}`, 'nota'));
      const sb = alma.saber;                                     // spec 023: lo que repasamos juntos
      if (sb && sb.listo && sb.listo()) {
        const r = sb.resumen(), L = sb.lista(8), en = sb.ensenados().slice(0, 5);
        box.append(el('h3', '📚 Lo que repasamos juntos'));
        box.append(el('p', `${r.vistos} conceptos vistos · ${r.dominados} bien sabidos · ${r.tocan} toca repasar`));
        const ul = el('ul', null, 'lista');
        if (!L.length) ul.append(el('li', 'Aún nada: cuando estudio en el ordenador, a veces te pido ayuda. 💻'));
        L.forEach((x) => {
          const li = el('li', null, 'lv-saber-li');
          li.append(document.createTextNode(`${x.p >= 0.8 ? '🟢 bien sabido' : x.p >= 0.5 ? '🟡 a medias' : '🔴 me cuesta'} · ${x.term} `),
            el('small', x.dias ? `(repaso en ${x.dias} día${x.dias > 1 ? 's' : ''})` : '(toca repasar)'));
          ul.append(li);
        });
        box.append(ul);
        if (en.length) box.append(el('p', `✍️ Me has enseñado: ${en.join(', ')}.`));
      }
      (alma.seccionesDiario || []).forEach((f) => { try { f(box, el); } catch (e) { /* una sección rota no rompe el diario */ } });   // spec 024
      box.append(el('h3', '💭 Recuerdos'));
      const ul2 = el('ul', null, 'lista'), rs = alma.recuerdosLista(10);
      if (!rs.length) ul2.append(el('li', 'Aún no tengo recuerdos contigo.'));
      rs.forEach((m) => ul2.append(el('li', `${m.emo > 0.25 ? '😊' : m.emo < -0.25 ? '😟' : '•'} ${m.cuando.charAt(0).toUpperCase() + m.cuando.slice(1)} ${m.texto}.`)));
      box.append(ul2);
      box.append(el('h3', '🌙 Lo que escribo cada noche'));
      const ul3 = el('ul', null, 'lista');
      if (!E.diario.length) ul3.append(el('li', 'Escribo al acabar cada día (a medianoche, en mi casita).'));
      E.diario.slice(-7).reverse().forEach((d) => { const li = el('li', null, 'entrada'); li.append(el('b', `Día ${d.dia}: `), document.createTextNode(d.texto)); ul3.append(li); });
      box.append(ul3);
      if (alma.onBorrar) {                                         // spec 024: empezar de cero (Lumi se resistirá)
        const bb = el('button', '🗑️ Borrar la memoria de Lumi y empezar de cero', 'cerrar'); bb.type = 'button'; bb.style.float = 'none'; bb.style.marginTop = '1rem';
        bb.onclick = () => { box.remove(); alma.onBorrar(); };
        box.append(bb);
      }
      root.append(box); cerrar.focus();
    };
    return btn;
  };

  /* ── El alma ── */
  const nuevoHoy = () => ({ humorSum: 0, humorN: 0, dormido: 0, comidas: 0, mejor: null, peor: null, visitas: 0, recuerdos: 0 });
  LV.crearAlma = ({ cargar = null, guardar = null, rng = Math.random, sim = false } = {}) => {
    let E = null;
    try { E = cargar ? JSON.parse(cargar) : null; } catch (e) { E = null; }
    if (!E || E.v !== 1) E = { v: 1 };
    E = Object.assign({
      recuerdos: [], q: {}, habitos: {}, pers: null, persInicial: null, cambiosHoy: {}, historia: [], meta: null, metaEspera: 0,
      metasHechas: 0, ultimaMeta: null, monedas: 0, compras: [], porComprar: null, diario: [], dias: 0, hoy: nuevoHoy(),
      ajustes: { dormirAntes: 0 }, visitas: 0, ultimaVisita: 0,
    }, E);
    const al = { E, M: null, W: null, en: {} };
    const ahora = () => Date.now();
    const emitir = (k, ...a) => { try { if (al.en[k]) al.en[k](...a); } catch (e) { /* la escena nunca rompe el alma */ } };
    let saveT = 0;
    const salvar = () => {
      if (!guardar) return;
      clearTimeout(saveT); saveT = setTimeout(() => { try { guardar(JSON.stringify(E)); } catch (e) { /* lleno */ } }, 1500);
    };
    al.salvar = salvar;

    /* Fase 1 · memoria episódica */
    const fuerzaDe = (m, t = ahora()) => m.f * Math.exp(-Math.max(0, t - m.t) / (DIA_MS * 20));
    const podar = () => {
      const t = ahora();
      E.recuerdos = E.recuerdos.filter((m) => fuerzaDe(m, t) > 0.05);
      if (E.recuerdos.length > 80) E.recuerdos = E.recuerdos.sort((a, b) => fuerzaDe(b, t) - fuerzaDe(a, t)).slice(0, 80).sort((a, b) => a.t - b.t);
    };
    /** Guarda un recuerdo. texto: la frase tal cual («hubo una tormenta tremenda»). emo: −1…1. privado: nunca sale al chat. */
    al.recordar = (tipo, texto, { emo = 0, peso = 0.6, privado = false, evocable = true, clase = false } = {}) => {
      const t = ahora();
      const igual = E.recuerdos.find((m) => m.tipo === tipo && m.texto === texto && t - m.t < 3600e3);
      if (igual) { igual.f = Math.min(1.6, igual.f + 0.2); igual.t = t; salvar(); return igual; }
      const m = { tipo, texto, emo, f: lim(peso + Math.abs(emo) * 0.4, 0.1, 1.4), t, dia: E.dias, privado: !!privado, evocable: !!evocable, ev: 0 };
      if (clase) m.clase = true;                                 // spec 023: sale de tus clases → nunca al chat (Groq)
      E.recuerdos.push(m); E.hoy.recuerdos += 1; podar(); salvar();
      return m;
    };
    al.cuando = (t) => {
      const d = ahora() - t, hoy0 = new Date(); hoy0.setHours(0, 0, 0, 0);
      if (d < 3600e3) return 'hace un rato';
      if (t >= hoy0.getTime()) return 'hoy';
      if (t >= hoy0.getTime() - DIA_MS) return 'ayer';
      const n = Math.ceil((hoy0.getTime() - t) / DIA_MS);
      return n < 8 ? `hace ${n} días` : 'hace tiempo';
    };
    /** Elige un recuerdo para sacarlo (los fuertes y emotivos, mejor) y lo refuerza al recordarlo. */
    al.evocar = ({ minEdad = 3 * 60e3, sinPrivados = false, sinClase = false } = {}) => {
      const t = ahora();
      const cands = E.recuerdos.filter((m) => m.evocable && t - m.t > minEdad && t - (m.ev || 0) > 20 * 60e3 && !(sinPrivados && m.privado) && !(sinClase && m.clase));
      if (!cands.length) return null;
      const w = cands.map((m) => fuerzaDe(m, t) * (0.3 + Math.abs(m.emo)));
      let x = rng() * w.reduce((a, b) => a + b, 0), m = cands[0];
      for (let i = 0; i < cands.length; i++) { if ((x -= w[i]) <= 0) { m = cands[i]; break; } }
      m.ev = t; m.f = Math.min(1.6, m.f + 0.12); salvar();
      return m;
    };
    al.frase = (opts) => {
      const m = al.evocar(opts); if (!m) return '';
      const c = al.cuando(m.t), C = c.charAt(0).toUpperCase() + c.slice(1);
      return m.emo > 0.25 ? pickR([`¿Te acuerdas? ${C} ${m.texto}. ¡Qué bien! 😊`, `Estaba pensando… ${c} ${m.texto}. 💭`], rng)
        : m.emo < -0.25 ? pickR([`Aún me acuerdo de que ${c} ${m.texto}… 😟`, `${C} ${m.texto}. No se me olvida. 💭`], rng)
          : `${C} ${m.texto}. 💭`;
    };

    /* Fase 3 · personalidad */
    al.vivir = (exp, k = 1) => {
      const P = al.M && al.M.pers, d = LV.EXPERIENCIAS[exp]; if (!P || !d) return;
      const cap = FUERTES.has(exp) ? 0.35 : 0.1;
      Object.entries(d).forEach(([t, dv]) => {
        const usado = E.cambiosHoy[t] || 0, quiere = dv * k;
        const cabe = Math.sign(quiere) * Math.min(Math.abs(quiere), Math.max(0, cap - Math.abs(usado)));
        if (!cabe) return;
        const antes = P[t] ?? 0.5; P[t] = lim(antes + cabe); const real = P[t] - antes; if (!real) return;
        E.cambiosHoy[t] = usado + real;
        E.historia.push({ dia: E.dias, t, d: +real.toFixed(3), por: exp }); if (E.historia.length > 80) E.historia.shift();
      });
      E.pers = P; salvar();
    };
    al.adjetivos = () => {
      const P = (al.M && al.M.pers) || {};
      return Object.keys(LV.ADJ).filter((t) => P[t] != null && Math.abs(P[t] - 0.5) > 0.2).sort((a, b) => Math.abs(P[b] - 0.5) - Math.abs(P[a] - 0.5))
        .slice(0, 3).map((t) => (P[t] > 0.7 || P[t] < 0.3 ? 'muy ' : 'bastante ') + LV.ADJ[t][P[t] >= 0.5 ? 0 : 1]);
    };

    /* Fase 4 · metas */
    const metaTexto = (m) => (m.tipo === 'ahorrar' ? `ahorrar para ${LV.compraPorId(m.item).nombre}` : METAS[m.tipo].texto);
    al.metaTexto = () => (E.meta ? metaTexto(E.meta) : '');
    al.progreso = () => {
      const m = E.meta; if (!m) return '';
      if (m.tipo === 'ahorrar') { const it = LV.compraPorId(m.item); return `${Math.min(E.monedas, it.precio)}/${it.precio} 🪙`; }
      if (m.tipo === 'cuadro') return `${al.W ? al.W.cuadro : 0}%`;
      return `${m.n || 0}/${METAS[m.tipo].objetivo}`;
    };
    function elegirMeta() {
      const P = al.M.pers, faltan = LV.COMPRAS.filter((c) => !E.compras.includes(c.id));
      const ops = Object.keys(METAS).filter((k) => k !== E.ultimaMeta && (k !== 'ahorrar' || faltan.length)).map((k) => {
        const base = k === 'ahorrar' ? 1.3 : 0.8;
        return [k, base * (METAS[k].rasgo ? 0.5 + (P[METAS[k].rasgo] ?? 0.5) : 1)];
      });
      let x = rng() * ops.reduce((a, [, w]) => a + w, 0), tipo = ops[0][0];
      for (const [k, w] of ops) { if ((x -= w) <= 0) { tipo = k; break; } }
      const m = { tipo, desde: E.dias, avance: E.dias, n: 0 };
      if (tipo === 'ahorrar') m.item = faltan.sort((a, b) => a.precio - b.precio)[Math.min(faltan.length - 1, Math.floor(rng() * 2))].id;
      if (tipo === 'cuadro') m.base = al.W ? al.W.cuadros : 0;
      E.meta = m; E.ultimaMeta = tipo; salvar();
      emitir('meta', `Me he propuesto ${metaTexto(m)}. ${METAS[tipo].icono}`);
    }
    function metaCumplida() {
      const txt = metaTexto(E.meta);
      E.metasHechas += 1; E.meta = null; E.metaEspera = 3; E.porComprar = null;
      al.recordar('meta', `conseguí ${txt}`, { emo: 0.8 }); al.vivir('meta');
      emitir('metaHecha', `¡Lo he conseguido! Quería ${txt}… ¡y ya está! 🏆`);
      salvar();
    }
    al.comprado = () => {
      const it = E.porComprar && LV.compraPorId(E.porComprar); if (!it) return;
      E.monedas = Math.max(0, E.monedas - it.precio); if (!E.compras.includes(it.id)) E.compras.push(it.id);
      E.porComprar = null; E.pidiendo = 0;
      al.recordar('compra', `me compré ${it.nombre}`, { emo: 0.7 });
      emitir('compra', it);
      if (E.meta && E.meta.tipo === 'ahorrar' && E.meta.item === it.id) metaCumplida();
      salvar();
    };
    function ganar(n, por) { if (!n) return; E.monedas = Math.min(99999, E.monedas + n); emitir('monedas', n, por); if (E.meta) E.meta.avance = E.dias; }
    al.ganar = (n, por) => { ganar(n, por); salvar(); };
    al.gastar = (n) => { n = Math.max(0, Math.round(n)); if (E.monedas < n) return false; E.monedas -= n; salvar(); return true; };   // spec 036: la tienda de la casa          // spec 023: ayudarle a repasar también da monedas

    /* Fase 2 · aprendizaje (y el sesgo que aplica la mente al puntuar) */
    const claves = (id, c) => [`${id}|${c.franja}`, `${id}|~${c.clima}`];
    const cuandoDe = (k) => { const s = k.split('|')[1]; return s[0] === '~' ? CUANDO_CLIMA[s.slice(1)] : CUANDO_FRANJA[s]; };
    al.sesgo = (a, ctx) => {
      let f = 1;
      const c = { franja: ctx.franja, clima: ctx.W.clima };
      claves(a.id, c).forEach((k) => { const e = E.q[k]; if (e && e.n >= 2) f *= 1 + lim(e.v * 1.2, -0.35, 0.35) * Math.min(1, e.n / 4); });
      f = lim(f, 0.55, 1.6);                                     // lo aprendido inclina, pero no tapa sus rutinas
      if (RUTINAS.has(a.id)) f *= a.comida ? 1.6 : 1.35;         // (y las rutinas compensan lo que empujan hábitos y metas)
      if (E.meta && METAS[E.meta.tipo].impulsa[a.id]) {
        const urg = Math.min(...LV.NECESIDADES.map((n) => ctx.nec[n]));
        if (urg > 20) f *= 1 + (METAS[E.meta.tipo].impulsa[a.id] - 1) * 0.7;   // la meta empuja… salvo que algo urja
      }
      const P = ctx.pers || {}, soc = ((a.efectos && a.efectos.compania) || 0) > 0;
      if (soc) f *= 0.7 + 0.6 * (P.sociable ?? 0.5);
      if (E.ajustes.dormirAntes > 0 && ctx.hora >= 21 && /^(dormir|ponerse_pijama|dientes)$/.test(a.id)) f *= 1.5;
      return lim(f, 0.25, 3);
    };
    let ini = null;
    const fotoCtx = (ctx) => ({ hora: ctx.hora, franja: ctx.franja, noche: ctx.noche, clima: ctx.W.clima, cortinas: ctx.W.cortinas, energia: ctx.nec.energia });
    al.empieza = (a, ctx) => { ini = a ? { a, c: fotoCtx(ctx), humor: al.M.humor.v, cuadros: ctx.W.cuadros, dur: LV.durDe(a, ctx) } : null; };
    al.termina = (a) => {
      if (!ini || ini.a !== a) { ini = null; return; }
      const { c } = ini, g = LV.gustoDe(a.id, c);
      const r = g + 0.3 * (al.M.humor.v - ini.humor) + (rng() - 0.5) * 0.16;
      if (g >= 0.2) al.M.evento('alegria', 0.45); else if (g <= -0.2) al.M.evento(a.id === 'videojuego' ? 'cansado' : 'aburrido', 0.45);
      claves(a.id, c).forEach((k) => {
        const e = E.q[k] || (E.q[k] = { v: 0, n: 0 }); e.n += 1; e.v += (r - e.v) * Math.max(0.2, 1 / e.n); e.v = +e.v.toFixed(3);
        if (e.n >= 4 && Math.abs(e.v) >= 0.15 && !E.habitos[k]) {
          E.habitos[k] = { s: Math.sign(e.v), dia: E.dias };
          const t = e.v > 0 ? `He descubierto que me sienta genial ${verbo(a)} ${cuandoDe(k)}. 💡` : `He aprendido que ${verbo(a)} ${cuandoDe(k)} no me sienta nada bien. 💡`;
          al.recordar('habito', t.replace(/^He (descubierto|aprendido) que /, 'descubrí que ').replace(/ 💡$/, ''), { emo: 0.3 * Math.sign(e.v), evocable: false });
          emitir('habito', t);
        } else if (E.habitos[k] && Math.abs(e.v) < 0.07) delete E.habitos[k];
      });
      if (a.rasgo && al.M.pers[a.rasgo] != null) {                 // lo que le sienta bien refuerza ese lado suyo
        const P = al.M.pers, d = 0.012 * Math.sign(r) * Math.min(1, Math.abs(r) / 0.3), usado = E.cambiosHoy[a.rasgo] || 0;
        if (Math.abs(usado + d) <= 0.1) { P[a.rasgo] = lim(P[a.rasgo] + d); E.cambiosHoy[a.rasgo] = usado + d; }
      }
      // el día, para la reflexión
      if (a.duerme) E.hoy.dormido += ini.dur;
      if (a.comida) E.hoy.comidas += 1;
      if (!E.hoy.mejor || r > E.hoy.mejor.r) E.hoy.mejor = { id: a.id, r: +r.toFixed(2) };
      if (!E.hoy.peor || r < E.hoy.peor.r) E.hoy.peor = { id: a.id, r: +r.toFixed(2) };
      // monedas y metas
      ganar(GANA[a.id] || 0, a.id);
      if (al.W && al.W.cuadros > ini.cuadros) {
        ganar(12, 'cuadro'); al.recordar('cuadro', 'terminé un cuadro precioso (¡y lo vendí!)', { emo: 0.8 }); al.vivir('cuadro');
      }
      const m = E.meta;
      if (m) {
        const def = METAS[m.tipo];
        if (def.cuenta && def.cuenta.includes(a.id)) { m.n = (m.n || 0) + 1; m.avance = E.dias; if (m.n >= def.objetivo) metaCumplida(); }
        else if (m.tipo === 'cuadro' && a.id === 'pintar') { m.avance = E.dias; if (al.W && al.W.cuadros > m.base) metaCumplida(); }
      }
      ini = null; salvar();
    };

    /** Cada poco (horas del juego dh): humor del día, metas nuevas y, si ya hay monedas, ir a comprar. */
    al.tick = (dh, ctx) => {
      const M = al.M; if (!M) return;
      E.hoy.humorSum += M.humor.v * dh; E.hoy.humorN += dh;
      if (E.metaEspera > 0) E.metaEspera -= dh;
      if (!E.meta && E.metaEspera <= 0 && !ctx.noche && ctx.hora > 8) elegirMeta();
      const m = E.meta;
      if (m && m.tipo === 'ahorrar' && !E.porComprar) {
        const it = LV.compraPorId(m.item);
        if (E.monedas >= it.precio) E.porComprar = it.id;
      }
      if (E.porComprar && !M.cola.length && !ctx.noche && ctx.hora >= 9 && ctx.hora < 20 && M.nec.energia > 25 && (E.pidiendo || 0) <= 0) {
        M.pedir('comprar'); E.pidiendo = 2;
      }
      if (E.pidiendo > 0) E.pidiendo -= dh;
    };

    /* Fase 5 · reflexión al acabar el día */
    al.cerrarDia = () => {
      const H = E.hoy, humor = H.humorN ? H.humorSum / H.humorN : 0, partes = [];
      partes.push(humor > 0.35 ? '¡Qué buen día!' : humor < -0.05 ? 'Hoy no ha sido mi mejor día.' : 'Un día tranquilo.');
      const cat = LV.CATALOGO || [], nom = (id) => verbo(cat.find((a) => a.id === id));
      if (H.mejor && H.mejor.r > 0.15) partes.push(`Lo mejor: ${nom(H.mejor.id)}.`);
      if (H.peor && H.peor.r < -0.15) partes.push(`Lo peor: ${nom(H.peor.id)}.`);
      if (H.dormido > 0 && H.dormido < 6.5) { partes.push('He dormido poco: mañana me acuesto antes.'); E.ajustes.dormirAntes = 2; }
      else if (E.ajustes.dormirAntes > 0) E.ajustes.dormirAntes -= 1;
      if (!sim && H.visitas) partes.push(`Has venido a verme${H.visitas > 1 ? ` ${H.visitas} veces` : ''}. 💛`);
      const cambio = Object.entries(E.cambiosHoy).filter(([t]) => LV.ADJ[t]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
      if (cambio && Math.abs(cambio[1]) >= 0.04) partes.push(`Creo que me estoy volviendo más ${LV.ADJ[cambio[0]][cambio[1] > 0 ? 0 : 1]}.`);
      if (E.meta) {
        if (E.dias - (E.meta.avance ?? E.dias) >= 3) { partes.push(`Lo de ${metaTexto(E.meta)}… lo dejo para otro momento.`); E.meta = null; E.metaEspera = 2; }
        else partes.push(`Sigo con mi meta: ${metaTexto(E.meta)} (${al.progreso()}).`);
      }
      if (!sim) (al.alCerrarDia || []).forEach((f) => { try { const x = f(); if (x) partes.push(x); } catch (e) { /* */ } });   // spec 024
      if (!sim && al.extraDiario) { try { const x = al.extraDiario(); if (x) partes.push(x); } catch (e) { /* */ } }   // spec 023
      const texto = partes.join(' ');
      E.diario.push({ dia: E.dias + 1, t: ahora(), texto, humor: +humor.toFixed(2) }); if (E.diario.length > 30) E.diario.shift();
      E.dias += 1; E.hoy = nuevoHoy(); E.cambiosHoy = {};
      emitir('reflexion', texto); salvar();
      return texto;
    };

    /** «¿Por qué haces eso?» */
    al.explicar = (a, eleccion, ctx) => {
      if (!a) return 'Ahora mismo no estoy haciendo nada en especial… ¡estoy aquí contigo! 🙂';
      if (a.id === 'comprar') return `Estoy comprando ${LV.compraPorId(E.porComprar || (E.meta && E.meta.item))?.nombre || 'algo'}: ¡llevaba días ahorrando! 🪙`;
      const propio = al.M.porQue && al.M.porQue.id === a.id ? al.M.porQue.texto : '';   // lo pidió él mismo (p. ej. ha salido el sol)
      if (eleccion && eleccion.motivo === 'pedido' && propio) return `${a.icono || ''} Estoy con «${a.nombre.toLowerCase()}» porque ${propio}.`;
      if (eleccion && eleccion.motivo === 'pedido') return `${a.icono || ''} Estoy con «${a.nombre.toLowerCase()}»… ¡porque me lo has pedido tú! 🙂`;
      const NEC_TXT = { energia: 'sueño', hambre: 'hambre', diversion: 'ganas de divertirme', compania: 'ganas de compañía', curiosidad: 'ganas de aprender algo', orden: 'la casa hecha un desastre' };
      const por = [];
      const n = LV.NECESIDADES.filter((k) => ctx.nec[k] < 45 && (((a.efectos && a.efectos[k]) || 0) + ((a.porHora && a.porHora[k]) || 0)) > 0).sort((x, y) => ctx.nec[x] - ctx.nec[y])[0];
      if (n) por.push(`tengo ${NEC_TXT[n]}`);
      const k = claves(a.id, { franja: ctx.franja, clima: ctx.W.clima }).find((kk) => E.q[kk] && E.q[kk].n >= 3 && E.q[kk].v > 0.12);
      if (k) por.push(`he aprendido que ${cuandoDe(k)} me sienta bien`);
      if (E.meta && METAS[E.meta.tipo].impulsa[a.id]) por.push(`así avanzo en mi meta: ${metaTexto(E.meta)}`);
      if (a.rasgo && (ctx.pers[a.rasgo] ?? 0.5) > 0.65) por.push(`soy bastante ${LV.ADJ[a.rasgo][0]}`);
      if (!por.length) por.push('me apetecía, sin más');
      const ultimo = por.pop();
      return `${a.icono || ''} Estoy con «${a.nombre.toLowerCase()}» porque ${por.length ? por.join(', ') + ' y ' : ''}${ultimo}.`.trim();
    };
    al.comoEstoy = () => {
      const d = E.diario[E.diario.length - 1], adj = al.adjetivos();
      return `${d ? 'Ayer escribí en mi diario: «' + d.texto + '» ' : ''}${adj.length ? 'Últimamente me noto ' + adj.join(', ') + '.' : 'Me siento como siempre.'}${E.meta ? ` Ahora quiero ${metaTexto(E.meta)} (${al.progreso()}).` : ''}`;
    };
    /** Resumen para el chat (Groq): su vida en la casita, nada privado ni de la clase. */
    al.resumenChat = () => {
      const t = ahora(), rs = E.recuerdos.filter((m) => !m.privado && !m.clase).sort((a, b) => fuerzaDe(b, t) - fuerzaDe(a, t)).slice(0, 5);
      const partes = [];
      if (rs.length) partes.push('Recuerdos: ' + rs.map((m) => `${al.cuando(m.t)} ${m.texto}`).join('; ') + '.');
      const hab = Object.entries(E.habitos).slice(-3).map(([k, h]) => `${h.s > 0 ? 'te sienta bien' : 'no te sienta bien'} ${verbo((LV.CATALOGO || []).find((a) => a.id === k.split('|')[0]))} ${cuandoDe(k)}`);
      if (hab.length) partes.push('Has aprendido que ' + hab.join('; ') + '.');
      if (E.meta) partes.push(`Tu meta ahora: ${metaTexto(E.meta)} (${al.progreso()}).`);
      if (E.compras.length) partes.push('Te has comprado: ' + E.compras.map((id) => LV.compraPorId(id)?.nombre).filter(Boolean).join(', ') + '.');
      const adj = al.adjetivos(); if (adj.length) partes.push('Tu forma de ser últimamente: ' + adj.join(', ') + '.');
      return partes.join(' ').slice(0, 1100);
    };

    al.habitosLista = () => Object.entries(E.habitos).map(([k, h]) => {
      const a = (LV.CATALOGO || []).find((x) => x.id === k.split('|')[0]), e = E.q[k] || { v: 0, n: 0 };
      return { bien: h.s > 0, texto: `${verbo(a)} ${cuandoDe(k)}`, v: e.v, n: e.n, icono: (a && a.icono) || '' };
    }).sort((a, b) => b.v - a.v);
    al.recuerdosLista = (n = 10) => E.recuerdos.slice().sort((a, b) => b.t - a.t).slice(0, n).map((m) => ({ ...m, cuando: al.cuando(m.t), fuerza: +fuerzaDe(m).toFixed(2) }));

    /** Una visita del usuario (al abrir la bienvenida). Si hacía días que no venía, se nota. */
    al.visita = () => {
      const t = ahora(), dias = E.ultimaVisita ? (t - E.ultimaVisita) / DIA_MS : 0;
      if (dias >= 2) al.vivir('ausencia', Math.min(3, Math.floor(dias / 2)));
      al.vivir('visita'); E.visitas += 1; E.hoy.visitas += 1; E.ultimaVisita = t; salvar();
      return dias;
    };

    /** Engancha el alma a la mente: sesgo al puntuar, foto al elegir, aprendizaje al completar. */
    al.conectar = (M, W) => {
      al.M = M; al.W = W; W.alma = al;
      Object.entries(LV.RASGOS_ALMA).forEach(([t, v]) => { if (M.pers[t] == null) M.pers[t] = v; });
      if (E.pers) Object.assign(M.pers, E.pers);
      Object.keys(M.pers).forEach((t) => { M.pers[t] = +lim(M.pers[t]).toFixed(3); });   // nunca en los extremos: siempre puede cambiar
      E.pers = M.pers; if (!E.persInicial) E.persInicial = { ...M.pers };
      M.sesgo = al.sesgo;
      const elegir0 = M.elegir, completar0 = M.completar;
      M.elegir = (...args) => { const r = elegir0(...args); al.empieza(r && r.accion, args[0]); return r; };
      M.completar = (a) => { completar0(a); al.termina(a); };
      salvar();
      return al;
    };
    podar();
    return al;
  };
})();
