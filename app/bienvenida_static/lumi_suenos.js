/* Vida de Lumi (spec 024 · fase 2) · Sueños y subconsciente.
 *  Al cerrar el día, mientras duerme, un proceso repasa los recuerdos recientes:
 *   · los agrupa por las palabras que comparten (grafo de Jaccard → componentes conexas, con unión-búsqueda);
 *   · si un grupo se repite (≥ 3), lo consolida en un «tema» más fuerte y los recuerdos del grupo se funden en él;
 *   · olvida los recuerdos que ya casi no tienen fuerza;
 *   · y sueña: mezcla 2–3 recuerdos del grupo más emotivo con algo surrealista de lo que ha visto. Si predomina lo
 *     malo, es una pesadilla. Al despertar te lo cuenta.
 *  Nunca usa recuerdos de clase (spec 023) ni privados: los sueños se cuentan en voz alta. Local ('lumi.suenos'). */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.crearSuenos) return;
  const DIA_MS = 86400000;
  const pickR = (a, r) => a[Math.floor(r() * a.length)];
  const VACIAS = new Set('que una uno unos unas los las del con por para pero como cuando donde algo muy mas más hubo pasó paso fue era eran esta este esto estaba hace hizo hice tengo tenia tenía tienes sobre entre desde hasta mucho poco otra otro todo toda nada tus mis sus nos les ese esa eso aqui aquí alli allí ayer hoy luego tambien también'.split(' '));
  const norm = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  LV.palabrasDe = (t) => new Set(norm(t).replace(/[^a-zñ ]+/g, ' ').split(/\s+/).filter((w) => w.length >= 4 && !VACIAS.has(w)).map((w) => w.replace(/(es|s)$/, '')));
  LV.jaccard = (a, b) => { if (!a.size || !b.size) return 0; let i = 0; a.forEach((w) => { if (b.has(w)) i++; }); return i / (a.size + b.size - i); };
  /** Componentes conexas del grafo «se parecen» (unión-búsqueda). Devuelve listas de índices. */
  LV.agrupar = (textos, umbral = 0.2) => {
    const P = textos.map((t) => LV.palabrasDe(t)), padre = textos.map((_, i) => i);
    const raiz = (i) => (padre[i] === i ? i : (padre[i] = raiz(padre[i])));
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) if (LV.jaccard(P[i], P[j]) >= umbral) padre[raiz(i)] = raiz(j);
    const g = {}; textos.forEach((_, i) => { (g[raiz(i)] = g[raiz(i)] || []).push(i); });
    return Object.values(g).sort((a, b) => b.length - a.length);
  };

  // lo surrealista del sueño sale de lo que ha visto de verdad (el álbum)
  const RARO = {
    patos: 'todo estaba lleno de patos', sin_gravedad: 'flotábamos pegados al techo', nube_interior: 'llovía dentro de casa', pizza_ovni: 'una pizza voladora nos perseguía',
    cambio_cuerpos: 'yo era Michi y Michi era yo', rey_michi: 'Michi llevaba corona y daba órdenes', dinosaurio_azucar: 'un dinosaurio se comía el azúcar', reloj_rebelde: 'los relojes iban hacia atrás',
    fantasma_timido: 'un fantasma muy tímido me saludaba', conga_libros: 'los libros bailaban la conga', carrera_caracol: 'corría una carrera contra un caracol… y perdía', sillon_abducido: 'unos marcianos se llevaban el sillón',
    otro_lumi: 'había otro yo que no paraba de hablar',
  };
  const RARO_BASE = ['la casa era de gominola', 'hablaba al revés y nadie se daba cuenta', 'Michi medía tres metros', 'el suelo era de nubes', 'las plantas cantaban'];
  const PESADILLA = ['todo estaba muy oscuro', 'no encontraba la puerta', 'nadie me oía cuando hablaba', 'la casa se hacía cada vez más pequeña'];
  const SINIESTRO = ['Michi me miraba desde la oscuridad con los ojos rojos', 'Michi escribía algo en un papel y lo escondía', 'Michi se sentaba en mi sitio y yo dormía en su cama'];

  LV.crearSuenos = ({ alma, cargar = null, guardar = null, rng = Math.random, album = () => [], michiEtapa = () => 0 } = {}) => {
    let E = null;
    try { E = cargar ? JSON.parse(cargar) : null; } catch (e) { E = null; }
    if (!E || E.v !== 1) E = { v: 1 };
    E = Object.assign({ suenos: [], temas: 0, olvidados: 0 }, E);
    const S = { E };
    const salvar = () => { if (guardar) { try { guardar(JSON.stringify(E)); } catch (e) { /* */ } } };
    const fuerza = (m, t) => m.f * Math.exp(-Math.max(0, t - m.t) / (DIA_MS * 20));

    /** El subconsciente trabaja: consolida, olvida y sueña. Devuelve el sueño (o null). */
    S.dormir = (t = Date.now()) => {
      if (!alma) return null;
      const R = alma.E.recuerdos;
      // 1 · olvidar lo que ya casi no tiene fuerza (los temas y las metas se quedan)
      const antes = R.length;
      alma.E.recuerdos = R.filter((m) => m.tipo === 'tema' || m.tipo === 'meta' || fuerza(m, t) >= 0.12);
      const olv = antes - alma.E.recuerdos.length; E.olvidados += olv;
      // 2 · agrupar lo reciente (2 días) que se puede soñar
      const rec = alma.E.recuerdos.filter((m) => t - m.t < 2 * DIA_MS && !m.clase && !m.privado && m.tipo !== 'tema' && m.tipo !== 'sueno');
      const grupos = LV.agrupar(rec.map((m) => m.texto));
      // 3 · consolidar: un grupo que se repite se convierte en un tema (más fuerte que sus partes)
      grupos.filter((g) => g.length >= 3).slice(0, 2).forEach((g) => {
        const ms = g.map((i) => rec[i]), rep = ms.slice().sort((a, b) => fuerza(b, t) - fuerza(a, t))[0];
        const emo = ms.reduce((s, m) => s + m.emo, 0) / ms.length;
        alma.recordar('tema', `le doy vueltas a que ${rep.texto}`, { emo, peso: 0.9, evocable: true });
        ms.forEach((m) => { m.f *= 0.7; });
        E.temas += 1;
      });
      // 4 · soñar con el grupo más emotivo
      const pesoG = (g) => g.reduce((s, i) => s + fuerza(rec[i], t) * (0.3 + Math.abs(rec[i].emo)), 0);
      const g = grupos.slice().sort((a, b) => pesoG(b) - pesoG(a))[0];
      let frag = g ? g.map((i) => rec[i]) : [];
      if (frag.length < 2) frag = frag.concat(rec.filter((m) => !frag.includes(m)).sort((a, b) => fuerza(b, t) * Math.abs(b.emo) - fuerza(a, t) * Math.abs(a.emo)).slice(0, 2 - frag.length));
      frag = frag.slice(0, 3);
      if (!frag.length) { salvar(); return null; }
      const emo = frag.reduce((s, m) => s + m.emo, 0) / frag.length, pesadilla = emo < -0.25;
      const vistos = album().filter((id) => RARO[id]);
      const etapa = michiEtapa();
      const raro = pesadilla ? (etapa >= 2 && rng() < 0.6 ? pickR(SINIESTRO, rng) : pickR(PESADILLA, rng))
        : vistos.length && rng() < 0.7 ? RARO[pickR(vistos, rng)] : etapa >= 2 && rng() < 0.2 ? pickR(SINIESTRO, rng) : pickR(RARO_BASE, rng);
      const [a, b, c] = frag.map((m) => m.texto);
      let texto = pesadilla ? `He tenido una pesadilla: ${a}… y de repente ${raro}.` : `He soñado que ${a}… pero ${raro}.`;
      if (b) texto += ` Y luego ${b}.`;
      if (c && rng() < 0.5) texto += ` Al final ${c}.`;
      texto += pesadilla ? ' Menos mal que solo era un sueño. 😰' : rng() < 0.5 ? ' ¡Qué sueño más raro! 😴' : ' Los sueños son rarísimos. 💤';
      const s = { fecha: LV.fechaHoy ? LV.fechaHoy(t) : '', t, texto, pesadilla, contado: false };
      E.suenos.push(s); if (E.suenos.length > 12) E.suenos.shift();
      alma.recordar('sueno', pesadilla ? 'tuve una pesadilla' : 'tuve un sueño rarísimo', { emo: pesadilla ? -0.3 : 0.2, peso: 0.3, evocable: false });
      salvar();
      return s;
    };
    S.pendiente = () => E.suenos.find((s) => !s.contado && Date.now() - s.t < DIA_MS) || null;
    S.contado = (s) => { if (s) { s.contado = true; salvar(); } };
    S.ultimo = () => E.suenos[E.suenos.length - 1] || null;
    S.seccionDiario = (box, el) => {
      box.append(el('h3', '💤 Lo que he soñado'));
      const ul = el('ul', null, 'lista');
      if (!E.suenos.length) ul.append(el('li', 'Aún no recuerdo ningún sueño… (sueño al acabar cada día, en mi casita).'));
      E.suenos.slice(-5).reverse().forEach((s) => ul.append(el('li', `${s.pesadilla ? '😰' : '💤'} ${s.texto}`)));
      box.append(ul);
      if (E.temas || E.olvidados) box.append(el('p', `🧠 Mientras duermo, mi subconsciente ha juntado recuerdos en ${E.temas} tema${E.temas === 1 ? '' : 's'} y ha dejado ir ${E.olvidados} que ya casi no recordaba.`, 'nota'));
    };
    return S;
  };
})();
