/* La biblioteca de la casita (spec 053/054). Todo el texto se pinta con textContent: nunca se interpreta lo que haya en un archivo. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id), API = '/assistant/biblioteca';
  const el = (t, txt, cls) => { const e = document.createElement(t); if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e; };
  const pide = async (u, o) => {
    const r = await fetch(u, o); const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(typeof d.detail === 'string' ? d.detail : 'No ha podido ser. Prueba otra vez.');
    return d;
  };
  const di = (t) => { $('msg').textContent = t; };

  const pintaDocs = async () => {
    const { documentos, formatos } = await pide(API); $('archivo').accept = formatos.join(',');
    const ul = $('docs'); ul.replaceChildren();
    if (!documentos.length) { ul.append(el('li', 'La estantería está vacía.', 'meta')); return; }
    documentos.forEach((d) => {
      const li = el('li', null, 'caja'), fila = el('div', null, 'row'), txt = el('div'); txt.style.flex = '1 1 14rem'; txt.style.minWidth = '0';
      txt.append(el('div', d.nombre, 'donde'), el('div', `${d.lineas} líneas · ${d.fragmentos} fragmentos${d.version > 1 ? ` · versión ${d.version}` : ''}`, 'meta'));
      const b = el('button', 'Quitar'); b.type = 'button'; b.setAttribute('aria-label', `Quitar ${d.nombre} de la biblioteca`);
      let seguro = false;
      b.onclick = async () => {                       // dos toques: el archivo original no se toca, pero hay que volver a subirlo
        if (!seguro) { seguro = true; b.textContent = '¿Seguro? Quitar'; setTimeout(() => { seguro = false; b.textContent = 'Quitar'; }, 5000); return; }
        try { await pide(`${API}/${d.id}`, { method: 'DELETE' }); di(`He quitado «${d.nombre}» de la estantería. Tu archivo original sigue donde estaba.`); await todo(); $('archivo').focus(); } catch (e) { di(e.message); }
      };
      fila.append(txt, b); li.append(fila); ul.append(li);
    });
  };

  const pintaContra = async () => {
    const ul = $('contra'); ul.replaceChildren(el('li', 'Comparando…', 'meta'));
    const { contrastes } = await pide(`${API}/contrastes`); ul.replaceChildren();
    if (!contrastes.length) { ul.append(el('li', 'No veo nada que no cuadre.', 'meta')); return; }
    contrastes.forEach((c) => {
      const li = el('li', null, 'caja'), dos = el('div', null, 'dos'), a = el('div'), k = el('div');
      a.append(el('div', 'En tus apuntes', 'donde'), el('div', c.apuntes.donde, 'meta'), el('blockquote', `«${c.apuntes.texto}»`));
      k.append(el('div', 'En clase', 'donde'), el('div', `${c.clase.quien}, ${c.clase.fecha}`, 'meta'), el('blockquote', `«${c.clase.texto}»`));
      dos.append(a, k);
      const b = el('button', 'Sí cuadran, quitar aviso'); b.type = 'button';
      b.onclick = async () => { try { await pide(`${API}/contrastes/${c.clave}/descartar`, { method: 'POST' }); await pintaContra(); } catch (e) { di(e.message); } };
      li.append(el('span', c.aviso, 'aviso'), dos, b); ul.append(li);
    });
  };

  const pintaMichi = async () => {
    const { pagina: p } = await pide(`${API}/perdida`); $('michi').hidden = !p; if (!p) return;
    $('hoja').textContent = p.texto; $('pista').textContent = ''; $('op').replaceChildren();
    p.opciones.forEach((o, i) => {
      const b = el('button', o); b.type = 'button';
      b.onclick = () => {
        if (i === p.buena) { $('pista').textContent = `¡Sí! Es de ${p.donde}. Lumi la ha devuelto a su sitio y Michi hace como que no sabe nada.`; [...$('op').children].forEach((x) => { x.disabled = true; }); } else { $('pista').textContent = 'Ahí no encaja. Michi se está riendo. Prueba otra.'; b.disabled = true; }
      };
      $('op').append(b);
    });
  };

  const todo = () => Promise.all([pintaDocs(), pintaContra(), pintaMichi()]);
  const subir = async (files) => {
    const fin = [];
    for (const f of files) {
      di(`Colocando «${f.name}»…`);
      try {
        const fd = new FormData(); fd.append('archivo', f); const r = await pide(API, { method: 'POST', body: fd });
        fin.push(r.estado === 'repetido' ? `«${f.name}» ya estaba.` : r.estado === 'actualizado' ? `«${r.nombre}» actualizado: ${r.nuevos} fragmentos nuevos y ${r.iguales} iguales.` : `«${r.nombre}» ya está en la estantería.`);
      } catch (e) { fin.push(`«${f.name}»: ${e.message}`); }
    }
    await todo().catch((e) => fin.push(e.message)); di(fin.join(' '));
  };
  $('archivo').onchange = (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) subir(fs); };
  const z = $('zona');
  ['dragover', 'dragleave', 'drop'].forEach((t) => z.addEventListener(t, (e) => { e.preventDefault(); z.classList.toggle('encima', t === 'dragover'); if (t === 'drop' && e.dataTransfer.files.length) subir([...e.dataTransfer.files]); }));

  $('buscar').onsubmit = async (e) => {
    e.preventDefault(); const res = $('res'); res.replaceChildren(el('p', 'Buscando…', 'meta'));
    try {
      const d = await pide(`${API}/buscar?q=${encodeURIComponent($('q').value.trim())}`); res.replaceChildren();
      const hay = d.nivel === 'respaldada', lista = hay ? d.resultados : d.cerca;
      res.append(el('p', hay ? 'Esto es lo que pone:' : lista.length ? 'No tengo pruebas de eso en tus apuntes. Esto se parece, pero no lo responde:' : 'No hay nada sobre eso en tus apuntes.'));
      const ul = el('ul'); lista.forEach((x) => { const li = el('li', null, 'caja'); li.append(el('div', x.donde, 'donde'), el('blockquote', x.texto)); ul.append(li); }); res.append(ul);
    } catch (err) { res.replaceChildren(el('p', err.message)); }
  };
  todo().catch((e) => di(e.message));
})();
