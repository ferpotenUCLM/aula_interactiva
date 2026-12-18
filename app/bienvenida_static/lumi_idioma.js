/* Vida de Lumi (spec 024 · fase 4) · Su propio idioma.
 *  Cada Lumi tiene su fonología (consonantes, vocales y sílabas sorteadas al nacer). Cuando una situación con emoción
 *  se repite (lo que hace + el tiempo + cómo se siente) y no tiene nombre, se inventa una palabra para ella y la usa
 *  cuando vuelve a pasar. Las que no usa en 7 días se le olvidan (selección). Reduplica para enfatizar («filú-filú»).
 *  Ninguna palabra puede parecerse a una orden de voz ni ser una palabra corriente. Local ('lumi.idioma'). */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.crearIdioma) return;
  const DIA_MS = 86400000;
  const pickR = (a, r) => a[Math.floor(r() * a.length)];
  const norm = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const COMUNES = new Set('casa cosa mesa pala sapo pato gato mano mono boca bote cama cara caro dedo foca gala gana kilo lata lima lobo loma lote malo mapa masa mate mito moda mula nube nada nido nota pelo peso pico pino pipa piso polo poco rosa ropa sala sal sopa taza tela tipo todo tubo vaca vela vino zona feo fea tonto tonta caca pis puta puto culo pene mierda'.split(' '));
  const EMO = { alegria: 'feliz', carino: 'feliz', orgullo: 'feliz', curioso: 'feliz', miedo: 'mal', enfado: 'mal', triste: 'mal', aburrido: 'mal', cansado: 'mal' };
  const CUANDO = { sol: 'con sol', nubes: 'con el cielo nublado', lluvia: 'mientras llueve', tormenta: 'con tormenta' };
  const ICONO = { sol: '☀️', nubes: '☁️', lluvia: '🌧️', tormenta: '⛈️' };

  LV.crearIdioma = ({ cargar = null, guardar = null, rng = Math.random } = {}) => {
    let E = null;
    try { E = cargar ? JSON.parse(cargar) : null; } catch (e) { E = null; }
    if (!E || E.v !== 1) E = { v: 1 };
    if (!E.fono) {
      const C = ['p', 't', 'k', 'm', 'n', 'l', 's', 'f', 'b', 'd', 'r', 'ch', 'ñ', 'z', 'y', 'g'].sort(() => rng() - 0.5).slice(0, 7);
      const V = ['a', 'e', 'i', 'o', 'u'].sort(() => rng() - 0.5).slice(0, 4);
      E.fono = { C, V, cierre: pickR(['n', 's', 'l', 'r', 'm'], rng), tilde: 0.25 + rng() * 0.35 };
    }
    E = Object.assign({ situ: {}, palabras: {}, olvidadas: [] }, E);
    const I = { E };
    const salvar = () => { if (guardar) { try { guardar(JSON.stringify(E)); } catch (e) { /* */ } } };

    const TILDE = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú' };
    I.inventar = () => {
      const F = E.fono;
      for (let k = 0; k < 40; k++) {
        const sil = () => pickR(F.C, rng) + pickR(F.V, rng);
        let w = sil() + sil();
        if (rng() < 0.3) w += F.cierre;
        if (rng() < F.tilde) w = w.replace(/([aeiou])([^aeiou]*)$/, (m, v, c) => TILDE[v] + c);
        const n = norm(w);
        if (COMUNES.has(n) || (LV.SABER_PELIGRO && LV.SABER_PELIGRO.test(n)) || /(chat|clase|aula|profe|lumi|hola)/.test(n) || E.palabras[w]) continue;
        return w;
      }
      return null;
    };
    const verbo = (id) => { const a = (LV.CATALOGO || []).find((x) => x.id === id); return a ? a.nombre.charAt(0).toLowerCase() + a.nombre.slice(1) : id; };

    /** Tras cada acción: cuenta la situación; a la 3.ª sin nombre se inventa una palabra; si ya la tiene, a veces la usa. */
    I.vive = (accionId, clima, emocion) => {
      const g = EMO[emocion]; if (!accionId || !g || !CUANDO[clima]) return null;
      const key = `${accionId}|${clima}|${g}`, s = E.situ[key] || (E.situ[key] = { n: 0 });
      s.n += 1;
      if (s.palabra && E.palabras[s.palabra]) {
        const p = E.palabras[s.palabra];
        if (rng() < 0.5) {
          p.usos += 1; p.ultimo = Date.now(); salvar();
          const w = p.usos >= 5 && rng() < 0.4 ? `${s.palabra}-${s.palabra}` : s.palabra;
          return { texto: g === 'feliz' ? `¡Qué ${w}! ${ICONO[clima]}` : `Uf… qué ${w}. ${ICONO[clima]}`, palabra: s.palabra };
        }
        salvar(); return null;
      }
      if (s.n >= 3) {
        const w = I.inventar(); if (!w) return null;
        const sig = g === 'feliz' ? `el gustito de ${verbo(accionId)} ${CUANDO[clima]}` : `ese bajón de ${verbo(accionId)} ${CUANDO[clima]}`;
        E.palabras[w] = { key, sig, nace: Date.now(), usos: 1, ultimo: Date.now() }; s.palabra = w; salvar();
        return { texto: `💡 Esto no tiene nombre… Lo llamaré «${w}»: ${sig}. ¡Palabra nueva en mi idioma!`, palabra: w, nueva: true };
      }
      salvar(); return null;
    };
    /** Las palabras que no usa se le olvidan (7 días reales). */
    I.olvidar = (t = Date.now()) => {
      const fuera = Object.entries(E.palabras).filter(([, p]) => t - p.ultimo > 7 * DIA_MS);
      fuera.forEach(([w, p]) => { delete E.palabras[w]; const s = E.situ[p.key]; if (s) { s.palabra = null; s.n = 0; } E.olvidadas.push(w); });
      if (E.olvidadas.length > 20) E.olvidadas = E.olvidadas.slice(-20);
      if (fuera.length) salvar();
      return fuera.map(([w]) => w);
    };
    I.significa = (texto) => {
      const n = norm(texto);
      const w = Object.keys(E.palabras).find((x) => new RegExp(`\\b${norm(x)}\\b`).test(n));
      if (w) return `«${w}» es ${E.palabras[w].sig}. Me la inventé yo. 😊`;
      const o = E.olvidadas.find((x) => new RegExp(`\\b${norm(x)}\\b`).test(n));
      return o ? `«${o}»… me suena, pero se me ha olvidado lo que significaba. 😅` : null;
    };
    I.alguna = () => { const ws = Object.keys(E.palabras); if (!ws.length) return null; const w = pickR(ws, rng); return `¿Te enseño una palabra de mi idioma? «${w}» es ${E.palabras[w].sig}.`; };
    I.lista = () => Object.entries(E.palabras).sort((a, b) => b[1].usos - a[1].usos).map(([w, p]) => ({ w, ...p }));
    I.seccionDiario = (box, el) => {
      const L = I.lista();
      box.append(el('h3', '🗣️ Mi idioma'));
      if (!L.length) { box.append(el('p', `Aún no me he inventado ninguna palabra. Mis sonidos favoritos: ${E.fono.C.join(' ')} · ${E.fono.V.join(' ')}.`, 'nota')); return; }
      const ul = el('ul', null, 'lista');
      L.forEach((p) => ul.append(el('li', `«${p.w}»: ${p.sig} (la he usado ${p.usos} ${p.usos === 1 ? 'vez' : 'veces'})`)));
      box.append(ul);
      if (E.olvidadas.length) box.append(el('p', `Palabras que se me han olvidado: ${E.olvidadas.slice(-6).join(', ')}.`, 'nota'));
    };
    return I;
  };
})();
