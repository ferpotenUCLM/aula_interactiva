/* Spec 060 · La veleta de la clase: lo que se escribe en las preguntas, por temas. Sin caras, sin voces, sin nombres y sin guardar nada. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id), ORDEN = ['perdido', 'cuesta', 'neutro', 'claro', 'gusta'], CARA = { perdido: '🌀', cuesta: '⛰️', neutro: '💬', claro: '💡', gusta: '⭐' };
  const h = (t, a, ...xs) => { const e = document.createElement(t); for (const [k, v] of Object.entries(a || {})) if (k === 'on') e.onclick = v; else if (v != null) e.setAttribute(k, v); e.append(...xs.filter((x) => x != null)); return e; };
  const pide = async (u, b) => { const r = await fetch('/assistant/lab/' + u, b ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) } : { cache: 'no-store' }); if (!r.ok) throw r.status; return r.json(); };
  const abiertos = new Set(), explicado = new Map(); let antes = '';

  async function ensena(z, b) {
    const tema = z.tema;
    b.disabled = true;
    try { const d = await pide('explica', { texto: tema }); explicado.set(tema, d.terminos.map((x) => [x.termino, x.definicion, x.de])); } catch (e) { explicado.set(tema, []); }
    if (!explicado.get(tema).length) explicado.set(tema, z.dicho.map((t) => [tema, t, 'dicho hoy en clase']));
    antes = ''; mira();
  }
  function tarjeta(z, nom) {
    const usa = ORDEN.filter((c) => z.cuenta[c]), ex = explicado.get(z.tema), frases = ORDEN.filter((c) => z.frases[c]);
    const c = h('article', { class: 'caja tema', 'aria-label': z.tema },
      h('div', { class: 'cab' }, h('h3', {}, z.tema), h('span', { class: 'meta' }, z.voces === 1 ? '1 persona' : `${z.voces} personas`)),
      h('div', { class: 'barra', 'aria-hidden': 'true' }, ...usa.map((k) => h('i', { style: `flex:${z.cuenta[k]};background:var(--${k})`, title: `${nom[k]}: ${z.cuenta[k]}` }))),
      h('ul', { class: 'cuentas' }, ...usa.map((k) => h('li', {}, h('i', { style: `background:var(--${k})`, 'aria-hidden': 'true' }), `${CARA[k]} ${nom[k]}: ${z.cuenta[k]}`))));
    if (z.pocas) c.append(h('p', { class: 'meta' }, 'Son pocas voces para sacar conclusiones.'));
    else if (z.propuesta.texto) c.append(h('div', { class: 'pro' }, h('span', {}, h('b', {}, 'Lumi propone: '), z.propuesta.texto), z.propuesta.que === 'facil' || z.propuesta.que === 'repaso' ? h('button', { type: 'button', on: (e) => ensena(z, e.currentTarget) }, 'Dame con qué explicarlo') : null));
    if (ex) c.append(h('div', { class: 'explica', role: 'status' }, ...(ex.length ? ex.map(([t, d, de]) => h('p', {}, h('b', {}, t + ': '), d, h('span', { class: 'meta' }, ` (${de})`))) : [h('p', { class: 'meta' }, 'No tengo nada tuyo sobre esto: ni definición ni frases de clase.')])));
    if (frases.length) { const d = h('details', {}, h('summary', {}, 'Qué han escrito'), h('ul', { class: 'dichos' }, ...frases.flatMap((k) => z.frases[k].map((t) => h('li', {}, `${CARA[k]} ${t}`))))); d.open = abiertos.has(z.tema); d.ontoggle = () => abiertos[d.open ? 'add' : 'delete'](z.tema); c.append(d); }
    return c;
  }
  async function mira() {
    if (document.hidden) return;
    let d; try { d = await pide('animo'); } catch (e) { $('msg').textContent = 'El aula no contesta ahora. Lo intento otra vez en unos segundos.'; return; }
    const s = JSON.stringify(d); if (s === antes) return; antes = s;                                             // si nada cambia, no se toca la página (el foco y lo abierto siguen donde estaban)
    $('msg').textContent = !d.modelo ? 'Falta el modelo de significado, así que hoy solo cuento preguntas: no opino.' : d.temas.length ? '' : 'Todavía no sopla nada. Cuando alguien escriba una pregunta anónima desde su móvil, la veleta empezará a girar.';
    const f = document.activeElement && document.activeElement.closest && document.activeElement.closest('.tema'), n = f && f.getAttribute('aria-label');
    $('temas').replaceChildren(...d.temas.map((z) => tarjeta(z, d.nombres)));
    if (n) { const v = [...document.querySelectorAll('.tema')].find((x) => x.getAttribute('aria-label') === n), b = v && v.querySelector('button,summary'); if (b) b.focus(); }
  }
  $('f').onsubmit = async (e) => { e.preventDefault(); const t = $('t').value.trim(); if (!t) return; $('r').textContent = 'Mirando…'; try { const d = await pide('animo/frase', { texto: t }); $('r').textContent = `${CARA[d.clase]} ${d.nombre}${d.por ? ': ' + d.por : ''}.${d.tema ? ' Tema: ' + d.tema + '.' : ''}`; } catch (x) { $('r').textContent = 'No he podido mirarla.'; } };
  document.addEventListener('visibilitychange', mira); mira(); setInterval(mira, 5000);
})();
