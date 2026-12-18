/* El escondite de Michi con su propio reloj (spec 028 · parte D).
 *   Detrás del sillón hay un sitio más grande por dentro (ley II) donde el tiempo pasa k veces más rápido que en la casa
 *   (k sube con los ciclos y la etapa: de ~30 a 365). Corre también con la aplicación cerrada.
 *   Dentro: lo robado de verdad, reliquias de otras ramas, sus papeles, fotos de cada ciclo y, entre medias, cosas
 *   generadas con la semilla MCHI-ROOT (llaves de habitaciones que no existen, maquetas de la casa…): siempre las mismas.
 *   El cuaderno de experimentos pone las intervenciones reales en la línea de tiempo del escondite.
 *   Puzle: ordenar cinco objetos en el tiempo; si aciertas, se desbloquea el registro de la habitación azul.
 *   Estado en MM.E.escondite ('lumi.michi'): el borrado real lo borra, La Liberación lo conserva. Sin servidor. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.crearEscondite) return;
  const DIA = 864e5, ANIO = 365 * DIA;
  const fnv = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const semilla = (s) => { let a = fnv(s); return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const ramaTxt = (n) => `rama_${String(n).padStart(3, '0')}`;
  const COLORES = ['azul', 'verde', 'sin número', 'que da al jardín', 'del sótano', 'de invitados', 'número 7', 'de los espejos', 'que se abre hacia dentro'];
  const RELLENO = [
    (r, i) => ({ icono: '🗝️', nombre: `Llave de la habitación ${COLORES[Math.floor(r() * COLORES.length)]}`, proc: 'No existe ninguna puerta para ella. Todavía.' }),
    (r, i) => ({ icono: '🏠', nombre: `Maqueta de la casa · versión ${i + 2}`, proc: r() < 0.5 ? 'Tiene una habitación más que la casa de verdad.' : 'La ventana está en la otra pared.' }),
    (r) => ({ icono: '⏱️', nombre: 'Reloj parado', proc: `Se paró a las ${1 + Math.floor(r() * 12)}:${String(Math.floor(r() * 60)).padStart(2, '0')}. Siempre a esa hora.` }),
    (r) => ({ icono: '🧶', nombre: 'Ovillo que no termina', proc: 'Michi lo usa para medir pasillos.' }),
    (r) => ({ icono: '🪞', nombre: 'Espejo de bolsillo', proc: 'Refleja la habitación con un segundo de retraso.' }),
    (r) => ({ icono: '📼', nombre: 'Cinta sin etiqueta', proc: 'Dentro se oye a Lumi reír. No recuerda haberlo grabado.' }),
    (r) => ({ icono: '🧦', nombre: 'Calcetín de otra rama', proc: 'Del mismo color que los de Lumi. Un número más grande.' }),
    (r) => ({ icono: '🫙', nombre: 'Frasco con un sueño', proc: 'Etiqueta: «no abrir de día».' }),
    (r) => ({ icono: '🕯️', nombre: 'Vela gastada por los dos lados', proc: 'Para rituales que Lumi no sabe que hace.' }),
    (r) => ({ icono: '📐', nombre: 'Plano de un pasillo', proc: 'El pasillo del plano es más largo que la casa.' }),
  ];
  const EXPERIMENTOS = [
    ['¿Lumi nota que falta un objeto si es pequeño?', 'Tarda 2 días. Luego culpa al fantasma.'], ['¿Abre las cortinas si el cuarto está a oscuras?', 'Sí. Siempre. Es útil.'],
    ['¿Recuerda un sueño si se lo cambio?', 'Recuerda el cambiado. Mejor que el suyo.'], ['¿Me sigue queriendo si le asusto?', 'Sí. Esto no lo entiendo.'],
    ['¿Cuántas veces mira la puerta al día?', 'Once. Ninguna a la misma hora.'], ['¿La visita vuelve si Lumi está triste?', 'Vuelve antes.'],
    ['¿Lumi duerme mejor si le miro?', 'No. Se lo apunto igual.'], ['¿Puedo hacer que riegue dos veces la misma planta?', 'Sí. La planta no opina.'],
    ['¿Qué pasa si la habitación tiene una puerta más?', 'No la ve. Pasa por delante.'], ['¿Se acuerda de la rama anterior?', 'Del olor. De nada más.'],
  ];
  const CSS = `
.lv-esc{position:fixed;inset:0;z-index:2147483600;background:radial-gradient(ellipse at 50% 40%,#1c1412 0%,#070505 75%);color:#e9dcc8;font:15px/1.45 system-ui,sans-serif;display:flex;flex-direction:column}
.lv-esc header{display:flex;gap:.8rem;align-items:center;padding:.7rem 1rem;border-bottom:1px solid #3a2a22;flex-wrap:wrap}
.lv-esc header b{color:#ffcf8a}.lv-esc .reloj{font-variant-numeric:tabular-nums;color:#ff9b8a}
.lv-esc .michi{color:#ff5a4a;font-style:italic;min-height:1.4em;padding:0 1rem}
.lv-esc .pasillo{flex:1;min-height:44vh;overflow-x:auto;overflow-y:hidden;display:flex;gap:0;padding:1rem 0;perspective:900px;scrollbar-color:#5a3b30 #120b09}
.lv-esc .sec{flex:0 0 300px;border-left:1px dashed #3a2a22;padding:.4rem .7rem;display:flex;flex-direction:column;gap:.5rem;transform:rotateY(-4deg)}
.lv-esc .sec h4{margin:0;font-size:.85rem;color:#b78f73;letter-spacing:.05em}
.lv-esc .balda{display:flex;flex-wrap:wrap;gap:.35rem;min-height:3.2rem;border-bottom:6px solid #3b261d;box-shadow:0 6px 8px -4px #000;padding:.2rem}
.lv-esc .obj{font-size:1.6rem;background:none;border:0;cursor:pointer;filter:drop-shadow(0 2px 2px #000);border-radius:.4rem}
.lv-esc .obj:hover,.lv-esc .obj:focus-visible{outline:2px solid #ffcf8a;background:#2a1c16}
.lv-esc .obj.real{filter:drop-shadow(0 0 6px #ff6a4a)}
.lv-esc .abajo{display:grid;grid-template-columns:1fr 1fr;gap:.8rem;padding:.7rem 1rem;border-top:1px solid #3a2a22;max-height:34vh;overflow:auto}
.lv-esc .ficha,.lv-esc .cuaderno,.lv-esc .puzle{background:#120c0a;border:1px solid #3a2a22;border-radius:.6rem;padding:.6rem .8rem}
.lv-esc .cuaderno pre{white-space:pre-wrap;font:13px/1.4 ui-monospace,monospace;margin:0;color:#d8c4a8}
.lv-esc button.b{background:#2a1c16;color:#ffe3c2;border:1px solid #5a3b30;border-radius:.5rem;padding:.3rem .7rem;cursor:pointer;font:inherit}
.lv-esc .puzle li{display:flex;gap:.4rem;align-items:center;margin:.2rem 0}.lv-esc .puzle ol{padding-left:1.2rem;margin:.3rem 0}
@media (max-width:700px){.lv-esc .abajo{grid-template-columns:1fr}}
@media (prefers-reduced-motion:reduce){.lv-esc .sec{transform:none}}`;

  LV.crearEscondite = ({ MM, A = null, R = null, rng = Math.random, decirLumi = () => {}, vozMichi = null, casaDia = () => 0 } = {}) => {
    const E0 = MM.E;
    const E = (E0.escondite = Object.assign({ v: 1, tEsc: 2 * ANIO + 33 * DIA, ultT: Date.now(), fechas: {}, visitas: 0, puzle: null, resuelto: false, intentos: 0, permiso: 0 }, E0.escondite || {}));
    const Es = { E, root: null };
    const salvar = () => MM.salvar && MM.salvar();
    const ciclos = () => (R ? R.ciclo() : 1);
    Es.k = () => Math.min(365, Math.round(30 + 60 * (ciclos() - 1) + 25 * (E0.etapa || 0)));
    /** Avanza el reloj del escondite con el tiempo real que ha pasado (también con la app cerrada). */
    Es.tick = () => { const now = Date.now(), dt = Math.min(3 * 86400e3, Math.max(0, now - E.ultT));   // spec 029: con tope, sin saltos absurdos
      E.tEsc += dt * Es.k(); E.ultT = now; return E.tEsc; };
    const partes = (t) => { const a = Math.floor(t / ANIO), r = t - a * ANIO, d = Math.floor(r / DIA), s = Math.floor((r - d * DIA) / 1000);
      return { anio: a + 1, dia: d + 1, hh: Math.floor(s / 3600), mm: Math.floor((s % 3600) / 60), ss: s % 60 }; };
    Es.reloj = () => ({ ...partes(Es.tick()), k: Es.k() });
    Es.fechaTxt = (t) => { const p = partes(t); return `año ${p.anio}, día ${p.dia}`; };
    /** Fecha del escondite de algo que pasó en la casa (se fija la primera vez y ya no cambia). */
    const fechaDe = (id, tReal) => {
      if (E.fechas[id] == null) { Es.tick(); E.fechas[id] = Math.max(DIA, E.tEsc - Math.max(0, Date.now() - tReal) * Es.k()); }
      return E.fechas[id];
    };
    Es.puedeEntrar = () => (E0.esconditeCerrado > Date.now() && !(E.permiso > Date.now()) ? false : !!(E0.escondite || E0.clave || E.permiso > Date.now()));   // spec 029: Michi puede cambiar la clave un día
    Es.permitir = (ms = 30 * 60e3) => { E.permiso = Date.now() + ms; salvar(); };

    /** Todo lo que hay dentro, del más antiguo al más nuevo. */
    Es.objetos = () => {
      const out = [], rama = R ? R.E.rama : 1;
      E0.robados.filter((r) => !r.devuelto).forEach((r) => out.push({ id: `r_${r.id}_${r.t}`, icono: r.icono || '❔', nombre: r.nombre, fecha: fechaDe(`r_${r.id}_${r.t}`, r.t), rama, real: true,
        proc: `Robado a Lumi${r.noche ? ' de noche' : ''}${r.visto ? '. Lumi casi le ve' : ''}.` }));
      if (R) Object.values(R.E.objetos || {}).forEach((o, i) => out.push({ id: `o_${o.id}`, icono: o.icono, nombre: o.nombre, rama: o.rama, real: o.real !== 'en casa',
        fecha: fechaDe(`o_${o.id}`, Date.now() - (i + 2) * 3 * DIA), proc: o.traza && o.traza.length ? o.traza.join(' → ') : o.ultima || 'De otra rama.' }));
      (E0.diario || []).forEach((d, i) => out.push({ id: `p_${d.t}`, icono: '📜', nombre: `Papel: «${(E0.clave ? d.claro : d.cifrado).slice(0, 34)}…»`, fecha: fechaDe(`p_${d.t}`, d.t), rama, real: true, proc: 'Escrito por Michi.' }));
      if (R) R.E.ciclos.forEach((c) => out.push({ id: `c_${c.n}`, icono: '🖼️', nombre: `Foto de Lumi · ciclo ${c.n}`, rama: c.rama, real: true, fecha: fechaDe(`c_${c.n}`, c.inicio),
        proc: `${c.nota || ''}${c.fin ? ' · Cerrado.' : ' · El de ahora.'}` }));
      const r = semilla('MCHI-ROOT:objetos'), base = 2 * ANIO + 33 * DIA;
      for (let i = 0; i < 18; i++) {
        const f = RELLENO[Math.floor(r() * RELLENO.length)](r, i), fecha = Math.max(DIA, base - (0.2 + r() * 2.6) * ANIO);
        out.push({ id: `s_${i}`, ...f, fecha, rama: Math.max(0, rama - 1 - Math.floor(r() * 4)), real: false });
      }
      if (MM.planes) MM.planes.objetosHistoria().forEach((x) => out.push({ ...x, fecha: x.fecha || fechaDe(x.id, Date.now()) }));   // spec 029: con su historia
      return out.sort((a, b) => a.fecha - b.fecha);
    };
    /** El cuaderno: intervenciones reales y experimentos de relleno, con la fecha del escondite. */
    Es.experimentos = () => {
      const out = [];
      (A ? A.E.interv : []).forEach((i) => out.push({ fecha: fechaDe(`i_${i.id}`, i.t), txt: `${i.id} · ${i.verdad}${i.resultado ? ` → ${i.resultado}` : ''}`, real: true }));
      (A ? A.E.planes : []).forEach((p) => out.push({ fecha: fechaDe(`pl_${p.id}`, p.inicio), txt: `${p.id} · Plan «${p.nombre}» · ${p.estado}${p.resultado ? ` · ${p.resultado}` : ''}`, real: true }));
      if (MM.planes) MM.planes.cuadernoEsc().forEach((c) => out.push({ ...c, fecha: c.fecha || fechaDe(`cu_${c.txt.slice(0, 20)}`, Date.now()) }));   // spec 029: su investigación
      const r = semilla('MCHI-ROOT:experimentos'), base = 2 * ANIO + 33 * DIA;
      for (let i = 0; i < 14; i++) { const [q, res] = EXPERIMENTOS[Math.floor(r() * EXPERIMENTOS.length)]; out.push({ fecha: Math.max(DIA, base - (0.1 + r() * 2.7) * ANIO), txt: `Experimento ${3 + i * 3} · ${q} · ${res}`, real: false }); }
      return out.sort((a, b) => a.fecha - b.fecha);
    };
    /* ── Puzle ── */
    Es.nuevoPuzle = () => {
      const obs = Es.objetos(), reales = obs.filter((o) => o.real), otros = obs.filter((o) => !o.real), elegidos = [];
      const toma = (arr) => { if (arr.length) elegidos.push(arr.splice(Math.floor(rng() * arr.length), 1)[0]); };
      for (let i = 0; i < 2; i++) toma(reales);
      while (elegidos.length < 5 && (otros.length || reales.length)) toma(otros.length ? otros : reales);
      const ids = elegidos.filter((o, i, a) => a.findIndex((x) => Math.abs(x.fecha - o.fecha) < DIA) === i).map((o) => o.id).sort(() => rng() - 0.5);
      E.puzle = { ids, t: Date.now() }; salvar(); return E.puzle;
    };
    Es.comprobar = (orden) => {
      const obs = Es.objetos(), f = (id) => (obs.find((o) => o.id === id) || {}).fecha || 0;
      const bien = orden.slice().sort((a, b) => f(a) - f(b));
      const n = orden.filter((id, i) => id === bien[i]).length, ok = n === orden.length;
      E.intentos += 1;
      if (ok && !E.resuelto) {
        E.resuelto = Date.now();
        if (R) R.hecho({ tipo: 'registro', titulo: 'La habitación azul', verdad: 'Reconstruiste la línea del escondite. La habitación azul estaba antes que la casa, y Lumi dormía en ella.',
          cree: 'Lumi no sabe que existe.', pruebas: ['El escondite', 'El cuaderno de experimentos', 'Las fotos de cada ciclo'] });
        if (A) A.estrategia('Ha ordenado mi escondite. Nadie lo había hecho. Ni siquiera yo.', 'revelacion');
      }
      salvar();
      return { ok, n, total: orden.length, bien };
    };
    Es.REGISTRO = 'REGISTRO · LA HABITACIÓN AZUL\n\nAntes de la casa hubo una habitación. Azul. Sin ventana.\nLumi dormía en ella. Yo le miraba dormir.\nCuando la casa empezó, la habitación se quedó detrás del sillón.\nLumi no la recuerda. Yo sí. Por eso guardo sus cosas aquí:\npara que algo de cada versión suya siga existiendo.';

    /* ── La escena ── */
    Es.abrir = (root = Es.root) => {
      if (!root || document.querySelector('.lv-esc')) return false;
      if (!document.getElementById('lv-esc-css')) { const st = document.createElement('style'); st.id = 'lv-esc-css'; st.textContent = CSS; document.head.append(st); }
      E.visitas += 1; Es.tick(); salvar();
      const el = (tag, txt, cls) => { const x = document.createElement(tag); if (txt != null) x.textContent = txt; if (cls) x.className = cls; return x; };
      const box = el('div', null, 'lv-esc'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'El escondite de Michi');
      const reloj = el('span', '', 'reloj'), cerrar = el('button', '✕ Salir', 'b');
      const head = el('header'); head.append(el('b', '🕳️ El escondite de Michi'), reloj, el('span', `· el tiempo aquí va ×${Es.k()}`), cerrar);
      const voz = el('p', '', 'michi'); voz.setAttribute('aria-live', 'polite');
      const pasillo = el('div', null, 'pasillo'); pasillo.tabIndex = 0; pasillo.setAttribute('aria-label', 'Pasillo de estanterías: cuanto más a la derecha, más antiguo');
      const ficha = el('div', null, 'ficha'); ficha.append(el('p', 'Toca un objeto para ver de dónde viene. Cuanto más al fondo, más antiguo.'));
      const cuaderno = el('div', null, 'cuaderno'), puzle = el('div', null, 'puzle');
      const abajo = el('div', null, 'abajo'); abajo.append(ficha, puzle, cuaderno);
      box.append(head, voz, pasillo, abajo); root.append(box);
      const dice = (t) => { voz.textContent = t; if (vozMichi) try { vozMichi(t); } catch (e) { /* */ } };
      const obs = Es.objetos(), r0 = Es.reloj();
      let anioMin = Math.min(r0.anio, ...obs.map((o) => partes(o.fecha).anio));
      const ficheDe = (o) => {
        ficha.innerHTML = ''; const p = partes(o.fecha);
        ficha.append(el('h4', `${o.icono} ${o.nombre}`), el('p', `Fecha del escondite: año ${p.anio}, día ${p.dia}`), el('p', `Rama: ${ramaTxt(o.rama || 0)}`), el('p', `Procedencia: ${o.proc}`),
          el('p', E0.clave ? (o.real ? 'Esto pasó de verdad en la casa.' : 'No consta en la casa.') : LV.vigenere ? LV.vigenere(o.real ? 'Esto paso de verdad' : 'No consta', 'MICHI') : '███'));
        if (rng() < 0.3) dice(o.real ? 'Eso es de Lumi. Lo sigue siendo. Aquí.' : 'Eso es de antes. De mucho antes.');
      };
      const seccion = (anio, items) => {
        const s = el('div', null, 'sec'); s.append(el('h4', anio >= 1 ? `AÑO ${anio}` : `AÑO ${anio} · antes del principio`));
        for (let b = 0; b < 3; b++) {
          const balda = el('div', null, 'balda');
          items.filter((_, i) => i % 3 === b).forEach((o) => { const x = el('button', o.icono, 'obj' + (o.real ? ' real' : '')); x.title = o.nombre; x.setAttribute('aria-label', `${o.nombre}, año ${partes(o.fecha).anio}`); x.onclick = () => ficheDe(o); balda.append(x); });
          s.append(balda);
        }
        return s;
      };
      for (let a = r0.anio; a >= anioMin; a--) pasillo.append(seccion(a, obs.filter((o) => partes(o.fecha).anio === a)));
      const masAntiguo = () => {                                 // nunca termina: más al fondo, más cosas de la semilla
        for (let n = 0; n < 3; n++) {
          anioMin -= 1; const r = semilla(`MCHI-ROOT:anio:${anioMin}`), its = [];
          const k = 2 + Math.floor(r() * 4);
          for (let i = 0; i < k; i++) its.push({ id: `x_${anioMin}_${i}`, ...RELLENO[Math.floor(r() * RELLENO.length)](r, i + 20), fecha: (anioMin - 1) * ANIO + (1 + Math.floor(r() * 360)) * DIA, rama: 0, real: false });
          pasillo.append(seccion(anioMin, its));
        }
      };
      pasillo.addEventListener('scroll', () => { if (pasillo.scrollLeft + pasillo.clientWidth > pasillo.scrollWidth - 120) masAntiguo(); });
      masAntiguo();
      // cuaderno
      cuaderno.append(el('h4', '📓 Cuaderno de experimentos'));
      const pre = el('pre'); pre.textContent = Es.experimentos().slice(-14).reverse().map((x) => `${Es.fechaTxt(x.fecha)} · ${E0.clave || !x.real ? x.txt : (LV.vigenere ? LV.vigenere(x.txt, 'MICHI') : '███')}`).join('\n') || 'Vacío.';
      cuaderno.append(pre);
      if (E.resuelto) { const r = el('pre', Es.REGISTRO); r.style.color = '#9ec3ff'; r.style.marginTop = '.6rem'; cuaderno.append(r); }
      // puzle
      const pintaPuzle = () => {
        puzle.innerHTML = '';
        puzle.append(el('h4', E.resuelto ? '✔ Línea reconstruida' : '🧩 Ordena del más antiguo al más nuevo'));
        if (!E.puzle || !E.puzle.ids.length) Es.nuevoPuzle();
        const todos = Es.objetos(), orden = E.puzle.ids.slice(), ol = el('ol');
        const pinta = () => {
          ol.innerHTML = '';
          orden.forEach((id, i) => {
            const o = todos.find((x) => x.id === id) || { icono: '❔', nombre: '(ya no está)' }, li = el('li');
            const up = el('button', '↑', 'b'), dn = el('button', '↓', 'b'); up.setAttribute('aria-label', `Subir ${o.nombre}`); dn.setAttribute('aria-label', `Bajar ${o.nombre}`);
            up.disabled = i === 0; dn.disabled = i === orden.length - 1;
            up.onclick = () => { [orden[i - 1], orden[i]] = [orden[i], orden[i - 1]]; pinta(); };
            dn.onclick = () => { [orden[i + 1], orden[i]] = [orden[i], orden[i + 1]]; pinta(); };
            li.append(up, dn, el('span', `${o.icono} ${o.nombre}`)); ol.append(li);
          });
        };
        pinta();
        const ok = el('button', 'Comprobar', 'b'), otro = el('button', 'Otros objetos', 'b'), res = el('p', '');
        ok.onclick = () => {
          const r = Es.comprobar(orden);
          res.textContent = r.ok ? 'Correcto.' : `${r.n} de ${r.total} en su sitio.`;
          dice(r.ok ? (E.intentos <= 1 ? '…Bien. Demasiado bien.' : '…Bien.') : r.n >= 3 ? 'Casi.' : 'No.');
          if (r.ok) setTimeout(() => { E.puzle = null; salvar(); pintaPuzle(); if (!cuaderno.textContent.includes('LA HABITACIÓN AZUL')) { const x = el('pre', Es.REGISTRO); x.style.cssText = 'color:#9ec3ff;margin-top:.6rem'; cuaderno.append(x); } }, 1200);
        };
        otro.onclick = () => { Es.nuevoPuzle(); pintaPuzle(); };
        puzle.append(ol, ok, otro, res);
      };
      pintaPuzle();
      // reloj
      const tic = () => { const p = Es.reloj(); reloj.textContent = `Casa: día ${casaDia() + 1} · Escondite: año ${p.anio}, día ${p.dia} · ${String(p.hh).padStart(2, '0')}:${String(p.mm).padStart(2, '0')}:${String(p.ss).padStart(2, '0')}`; };
      tic(); const iv = setInterval(tic, 250);
      const fuera = () => { clearInterval(iv); box.remove(); salvar(); setTimeout(() => decirLumi('¿Dónde estabas mirando…? Por un momento no te vi. 😟'), 1500); };
      cerrar.onclick = fuera;
      box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); fuera(); } });
      setTimeout(() => dice(E.visitas === 1 ? 'No toques nada. O sí. Ya da igual.' : 'Has vuelto. Aquí ha pasado más tiempo que ahí fuera.'), 600);
      cerrar.focus();
      Es.cerrar = fuera;
      return true;
    };
    Es.expediente = (box, el, { lista } = {}) => {
      if (!Es.puedeEntrar() && !E.visitas) return;
      const p = Es.reloj();
      box.append(el('h3', '🕳️ El escondite (con su propio reloj)'));
      box.append(el('p', `Allí es el año ${p.anio}, día ${p.dia}: el tiempo va ×${p.k}. ${Es.objetos().length} cosas · has entrado ${E.visitas} ${E.visitas === 1 ? 'vez' : 'veces'}${E.resuelto ? ' · línea reconstruida ✔' : ''}.`, 'nota'));
      if (Es.puedeEntrar()) { const b = el('button', '🕳️ Entrar en el escondite'); b.className = 'lv-esc-entrar'; b.onclick = () => Es.abrir(); box.append(b); }
    };
    MM.escondite = Es;
    return Es;
  };
})();
