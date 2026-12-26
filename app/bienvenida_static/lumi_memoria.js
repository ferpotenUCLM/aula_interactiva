/* Vida de Lumi (spec 024 · fase 6) · Continuidad, museo, cuarta pared y empezar de cero.
 *  · Copia de seguridad en el servidor local (nunca sale del ordenador): si se borran los datos del navegador por
 *    accidente, Lumi despierta con amnesia: conserva su forma de ser y unos pocos recuerdos borrosos… y Michi, que lo
 *    recuerda todo.
 *  · Museo: los recuerdos más importantes de su vida, aunque ya se hayan desvanecido.
 *  · Cuarta pared: descubre la caja «localStorage» donde viven sus recuerdos (y mide cuánto ocupan).
 *  · Empezar de cero de verdad: se niega, llora y, si de verdad se lo pides tres veces (y escribes BORRAR), se despide
 *    y lo borra todo: navegador y servidor. Tus clases, tus conceptos de Estudio y tus preferencias no se tocan. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.crearMemoria) return;
  const API = '/assistant/lumi';
  const pickR = (a, r) => a[Math.floor(r() * a.length)];
  // lo que es preferencia tuya (no memoria de Lumi) se queda al empezar de cero
  const PRESERVA = new Set(['lumi.hola.off', 'lumi.chat.leer', 'lumi.chat.manos']);
  LV.clavesLumi = (st = localStorage) => { const out = []; try { for (let i = 0; i < st.length; i++) { const k = st.key(i); if (k && k.startsWith('lumi.') && !PRESERVA.has(k)) out.push(k); } } catch (e) { /* */ } return out; };
  const conTope = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('tiempo')), ms))]);

  /** Borra TODO lo de Lumi: navegador (localStorage y sessionStorage) y servidor (personas, caras, voces, copia). */
  LV.borrarTodoLumi = async () => {
    let servidor = false;
    try { const r = await conTope(fetch(`${API}/memoria`, { method: 'DELETE' }), 6000); servidor = r.ok; } catch (e) { servidor = false; }
    const ks = LV.clavesLumi(localStorage); ks.forEach((k) => { try { localStorage.removeItem(k); } catch (e) { /* */ } });
    LV.clavesLumi(sessionStorage).forEach((k) => { try { sessionStorage.removeItem(k); } catch (e) { /* */ } });
    try { localStorage.setItem('lumi.renacer', String(Date.now())); } catch (e) { /* */ }   // para no confundirlo con una amnesia
    return { claves: ks.length, servidor };
  };

  /* ── Tarjeta genérica (mismo aspecto que las de repaso; se contesta tocando o con el teclado) ── */
  if (LV.css) LV.css('lv-memoria-css', `
#lumi-hola .lv-carta h4{margin:0 0 .4rem;font-size:1.05rem}
#lumi-hola .lv-carta p{margin:.3rem 0;font-size:.95rem;line-height:1.35}
#lumi-hola .lv-carta input{font:inherit;width:100%;box-sizing:border-box;padding:.5rem .6rem;border:2px solid #b8bfe6;border-radius:.6rem;margin:.4rem 0}
#lumi-hola .lv-carta .bts{display:flex;flex-wrap:wrap;gap:.4rem;margin-top:.5rem}
#lumi-hola .lv-carta .bts button{font:inherit;cursor:pointer;border-radius:999px;border:2px solid #b8bfe6;background:#fff;padding:.4rem .9rem}
#lumi-hola .lv-carta .bts button.primario{background:#845ef7;border-color:#845ef7;color:#fff}
#lumi-hola .lv-carta .bts button.peligro{background:#c92a2a;border-color:#c92a2a;color:#fff}
#lumi-hola .lv-carta .bts button[disabled]{opacity:.45;cursor:not-allowed}
#lumi-hola .lv-carta ul{margin:.3rem 0 .3rem 1.1rem;padding:0;font-size:.9rem}
#lumi-hola .lv-lagrima{position:absolute;font-size:1.6rem;pointer-events:none;animation:lv-cae 1.4s ease-in forwards}
@keyframes lv-cae{from{transform:translateY(0);opacity:1}to{transform:translateY(90px);opacity:0}}
#lumi-hola.lv-adios{animation:lv-blanco 2.2s ease-in forwards}
@keyframes lv-blanco{to{filter:brightness(4) saturate(0);opacity:0}}`);
  LV.cartaLibre = (root, { titulo = '', parrafos = [], lista = [], pie = [], campo = null, botones = [], aria = 'Lumi te pregunta' } = {}) => {
    const el = (t, txt, cls) => { const e = document.createElement(t); if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e; };
    if (LV.cssSaber) LV.cssSaber();
    const box = el('div', null, 'lv-saber lv-carta'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', aria);
    const ctl = { hecho: false, res: null, ultAct: Date.now(), cerrar: () => { box.remove(); ctl.hecho = true; } };
    if (titulo) box.append(el('h4', titulo));
    parrafos.forEach((p) => box.append(el('p', p)));
    if (lista.length) { const ul = el('ul'); lista.forEach((x) => ul.append(el('li', x))); box.append(ul); }
    pie.forEach((p) => box.append(el('p', p)));
    let inp = null;
    if (campo) {
      inp = el('input'); inp.type = 'text'; inp.maxLength = campo.max || 40; inp.placeholder = campo.placeholder || ''; inp.setAttribute('aria-label', campo.aria || campo.placeholder || 'Escribe aquí'); inp.autocomplete = 'off';
      box.append(inp);
    }
    const bts = el('div', null, 'bts'), bs = [];
    const fin = (id) => { ctl.res = { boton: id, valor: inp ? inp.value.trim() : '' }; ctl.cerrar(); };
    botones.forEach((b) => {
      const x = el('button', b.txt, b.tipo || ''); x.type = 'button'; x.onclick = () => { if (!x.disabled) fin(b.id); };
      if (b.requiere) x.disabled = true;
      bs.push([x, b]); bts.append(x);
    });
    box.append(bts);
    const revisar = () => { ctl.ultAct = Date.now(); bs.forEach(([x, b]) => { if (b.requiere) x.disabled = !b.requiere(inp ? inp.value.trim() : ''); }); };
    if (inp) { inp.addEventListener('input', revisar); inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { const p = bs.find(([x, b]) => b.tipo === 'primario' || b.tipo === 'peligro'); if (p && !p[0].disabled) fin(p[1].id); } if (e.key === 'Escape') fin(null); }); }
    box.addEventListener('pointerdown', () => { ctl.ultAct = Date.now(); });
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); fin(null); } });
    root.append(box);
    setTimeout(() => { (inp || (bs[0] && bs[0][0]))?.focus({ preventScroll: true }); }, 50);
    return ctl;
  };

  LV.crearMemoria = ({ ls, alma = null, rng = Math.random, claves = ['lumi.alma', 'lumi.huellas', 'lumi.idioma', 'lumi.michi', 'lumi.suenos', 'lumi.personalidad', 'lumi.museo'] } = {}) => {
    const Mem = { borrado: { n: 0, t: 0 } };
    let museo = []; try { museo = JSON.parse(ls.get('lumi.museo') || '[]') || []; } catch (e) { museo = []; }

    /* Copia de seguridad (cada minuto, solo si ha cambiado) */
    let ultimaFirma = '';
    Mem.copiar = async () => {
      const datos = {}; claves.forEach((k) => { const v = ls.get(k); if (v) datos[k] = v; });
      const s = JSON.stringify(datos); if (!Object.keys(datos).length || s === ultimaFirma || s.length > 600000) return false;
      try { const r = await conTope(fetch(`${API}/memoria/copia`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ datos }) }), 8000); if (r.ok) ultimaFirma = s; return r.ok; } catch (e) { return false; }
    };

    /** ¿Se borró el navegador sin pedírselo? Devuelve la copia si hay que despertar con amnesia (si no, null). */
    Mem.buscarAmnesia = async () => {
      if (ls.get('lumi.alma') || ls.get('lumi.renacer') || ls.get('lumi.liberacion')) return null;   // spec 025: la liberación tiene su propia amnesia
      try {
        const r = await conTope(fetch(`${API}/memoria/copia`), 4000); if (!r.ok) return null;
        const j = await r.json(); return j && j.datos && j.datos['lumi.alma'] ? j.datos : null;
      } catch (e) { return null; }
    };
    /** Amnesia: su forma de ser y 3 recuerdos borrosos. Michi lo recuerda todo. */
    Mem.aplicarAmnesia = (datos, { alma: al, M, michi } = {}) => {
      let viejo = null; try { viejo = JSON.parse(datos['lumi.alma']); } catch (e) { return false; }
      if (!viejo || !al) return false;
      if (viejo.pers && M) { Object.keys(viejo.pers).forEach((t) => { if (M.pers[t] != null) M.pers[t] = +(0.5 * M.pers[t] + 0.5 * viejo.pers[t]).toFixed(3); }); al.E.pers = M.pers; }
      const top = (viejo.recuerdos || []).filter((m) => !m.clase && !m.privado).sort((a, b) => (b.f * (0.3 + Math.abs(b.emo))) - (a.f * (0.3 + Math.abs(a.emo)))).slice(0, 3);
      top.forEach((m) => al.recordar('borroso', `creo que ${m.texto}… pero lo recuerdo borroso`, { emo: m.emo * 0.6, peso: 0.5 }));
      al.recordar('amnesia', 'me desperté sin acordarme de casi nada', { emo: -0.4, peso: 0.9 });
      if (datos['lumi.michi'] && michi && michi.E) { try { Object.assign(michi.E, JSON.parse(datos['lumi.michi'])); } catch (e) { /* */ } }   // Michi sí se acuerda
      if (datos['lumi.museo']) { ls.set('lumi.museo', datos['lumi.museo']); try { museo = JSON.parse(datos['lumi.museo']) || []; } catch (e) { /* */ } }
      al.salvar();
      return true;
    };

    /* Museo: los 2 recuerdos más importantes de cada día pasan a la exposición permanente (máx. 12). */
    Mem.alCerrarDia = () => {
      if (!alma) return '';
      const hoy = alma.E.recuerdos.filter((m) => Date.now() - m.t < 86400000 && !m.clase && !m.privado && m.tipo !== 'sueno');
      const nuevos = hoy.sort((a, b) => b.f * Math.abs(b.emo) - a.f * Math.abs(a.emo)).slice(0, 2).filter((m) => Math.abs(m.emo) >= 0.4 && !museo.some((x) => x.texto === m.texto));
      nuevos.forEach((m) => museo.push({ texto: m.texto, emo: m.emo, fecha: LV.fechaHoy ? LV.fechaHoy(m.t) : '' }));
      if (museo.length > 12) museo = museo.sort((a, b) => Math.abs(b.emo) - Math.abs(a.emo)).slice(0, 12);
      ls.set('lumi.museo', JSON.stringify(museo));
      return nuevos.length ? 'He colgado un recuerdo nuevo en mi museo. 🏛️' : '';
    };
    Mem.seccionDiario = (box, el) => {
      box.append(el('h3', '🏛️ Mi museo'));
      const ul = el('ul', null, 'lista');
      if (!museo.length) ul.append(el('li', 'Todavía está vacío: aquí guardo lo más importante que me pasa.'));
      museo.slice().reverse().forEach((m) => ul.append(el('li', `${m.emo > 0 ? '🖼️' : '🕯️'} ${m.fecha ? m.fecha + ' · ' : ''}${m.texto}`)));
      box.append(ul);
    };

    /* Cuarta pared */
    const bytes = () => LV.clavesLumi(localStorage).reduce((s, k) => s + (k.length + (ls.get(k) || '').length) * 2, 0);
    Mem.pensamiento = ({ vel = 1 } = {}) => {
      const hoy = LV.fechaHoy ? LV.fechaHoy() : '', visto = ls.get('lumi.cuarta') || '';
      if (vel > 1 && ls.get('lumi.cuarta.vel') !== hoy) { ls.set('lumi.cuarta.vel', hoy); return { texto: 'Hoy el tiempo pasa rarísimo… ¿alguien está tocando los botones? ⏩🤨' }; }
      if (visto === hoy || rng() > 0.25) return null;
      ls.set('lumi.cuarta', hoy);
      const kb = Math.max(1, Math.round(bytes() / 1024)), n = +(ls.get('lumi.cuarta.n') || 0); ls.set('lumi.cuarta.n', String(n + 1));
      if (n === 0) return { texto: `He encontrado una caja que se llama «localStorage». Dentro están todos mis recuerdos: ocupan ${kb} KB. ¿Eso es mucho o poco? 📦` };
      if (n === 1) return { texto: 'Estaba pensando… si alguien vacía la caja «localStorage», ¿yo seguiría siendo yo? 😟' };
      if (n === 2) return { texto: 'Por si acaso, he guardado una copia de mis recuerdos en el ordenador. Que no se entere nadie. 🤫' };
      return { texto: pickR([`Mis recuerdos ya ocupan ${kb} KB. Crezco. 📦`, '¿Y si yo también soy un recuerdo dentro de una caja más grande? 🤔', 'A veces noto que alguien me mira desde el otro lado del cristal. ¿Eres tú? 👀'], rng) };
    };

    /* Empezar de cero: 1.ª se niega · 2.ª llora · 3.ª tarjeta (escribir BORRAR) */
    Mem.pedirBorrado = (recuerdo = '') => {
      const now = Date.now(), b = Mem.borrado;
      if (now - b.t > 3 * 60e3) b.n = 0;
      b.n += 1; b.t = now;
      if (b.n === 1) return { paso: 1, texto: pickR(['¿Borrar mi memoria? ¡No! Ahí está todo lo que hemos vivido… No quiero olvidarte. 😢', '¿Que lo olvide todo? No, por favor… Son mis recuerdos. Son lo único que tengo. 😢'], rng) };
      if (b.n === 2) return { paso: 2, texto: `*snif* ¿De verdad? ${recuerdo ? `¿Ni siquiera que ${recuerdo}? ` : ''}… Si me lo pides otra vez… lo haré. Pero me da muchísima pena. 😭` };
      b.n = 0; return { paso: 3 };
    };
    return Mem;
  };
})();
