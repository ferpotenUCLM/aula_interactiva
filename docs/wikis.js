/* Wikis a fondo: elegir hasta qué profundidad leer (se recuerda en este navegador). Sin JavaScript se ve todo. */
(function () {
  'use strict';
  const CLAVE = 'aula.wiki.nivel';
  const cuerpo = document.body;
  const poner = (n) => {
    cuerpo.classList.remove('hasta-1', 'hasta-2', 'hasta-3');
    if (n < 4) cuerpo.classList.add('hasta-' + n);
    const r = document.querySelector('fieldset.prof input[value="' + n + '"]');
    if (r) r.checked = true;
    const aviso = document.getElementById('aviso-nivel');
    if (aviso) aviso.textContent = n < 4 ? 'Se ocultan los bloques de nivel ' + (n + 1) + ' en adelante.' : 'Se ven todos los niveles.';
  };
  let n = 4;
  try { n = Math.min(4, Math.max(1, parseInt(localStorage.getItem(CLAVE), 10) || 4)); } catch (e) { /* modo privado */ }
  poner(n);
  document.querySelectorAll('fieldset.prof input').forEach((r) => r.addEventListener('change', () => {
    const v = parseInt(r.value, 10);
    try { localStorage.setItem(CLAVE, String(v)); } catch (e) { /* sin almacenamiento: no pasa nada */ }
    poner(v);
  }));
})();

/* Visor de capas y comparador «antes y después». Sin JavaScript, las imágenes se ven todas seguidas. */
(function () {
  'use strict';
  const crea = (t, a, ...h) => { const e = document.createElement(t); for (const k in a) { if (k === 'text') e.textContent = a[k]; else if (k.startsWith('on')) e.addEventListener(k.slice(2), a[k]); else e.setAttribute(k, a[k]); } e.append(...h); return e; };
  const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.querySelectorAll('.visor').forEach((v, n) => {
    const capas = [...v.querySelectorAll('ol.capas > li')];
    if (capas.length < 2) return;
    let k = 0, reloj = 0;
    const grupo = 'capa-' + n, pasa = v.dataset.pasa || '▶ Montarla paso a paso';
    const para = () => { clearInterval(reloj); reloj = 0; monta.textContent = pasa; };
    const ve = (i, foco) => {
      k = (i + capas.length) % capas.length;
      capas.forEach((c, j) => c.classList.toggle('esta', j === k));
      const r = mandos.querySelectorAll('input')[k];
      r.checked = true;
      if (foco) r.focus();
      /* la siguiente se va trayendo para que no parpadee */
      const sig = capas[(k + 1) % capas.length].querySelector('img');
      if (sig) sig.loading = 'eager';
    };
    const monta = crea('button', { type: 'button', class: 'pasa', text: pasa, onclick: () => {
      if (reloj) { para(); return; }
      ve(0); monta.textContent = '⏸ Parar';
      reloj = setInterval(() => { if (k + 1 >= capas.length) para(); else ve(k + 1); }, 2200);
    } });
    const mandos = crea('fieldset', { class: 'mandos' }, crea('legend', { text: v.dataset.titulo || 'Capa' }), ...capas.map((c, i) => crea('label', {}, crea('input', { type: 'radio', name: grupo, value: String(i), onchange: () => { para(); ve(i); } }), c.dataset.n || String(i + 1))));
    if (!quieto()) mandos.append(monta);
    v.prepend(mandos);
    v.classList.add('on');
    ve(v.dataset.empieza ? +v.dataset.empieza : 0);
  });

  document.querySelectorAll('.compara').forEach((c) => {
    if (c.querySelectorAll('img').length !== 2) return;
    const pon = (x) => c.style.setProperty('--x', x + '%');
    const r = crea('input', { type: 'range', min: '0', max: '100', value: '50', step: '1', 'aria-label': 'Mueve la frontera entre «' + c.dataset.a + '» y «' + c.dataset.b + '»', oninput: () => pon(r.value) });
    c.append(crea('span', { class: 'pie a', text: c.dataset.a, 'aria-hidden': 'true' }), crea('span', { class: 'pie b', text: c.dataset.b, 'aria-hidden': 'true' }));
    c.after(crea('label', { class: 'mando' }, 'Mueve la frontera: a la izquierda, «' + c.dataset.a + '»; a la derecha, «' + c.dataset.b + '».', r));
    c.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons) return; const b = c.getBoundingClientRect(); r.value = String(Math.round((e.clientX - b.left) / b.width * 100)); pon(r.value); });
    c.addEventListener('pointerdown', (e) => { const b = c.getBoundingClientRect(); r.value = String(Math.round((e.clientX - b.left) / b.width * 100)); pon(r.value); });
    c.querySelectorAll('img').forEach((i) => { i.draggable = false; });
    c.classList.add('on');
    pon(50);
  });
})();

/* El año en una gráfica: una raya marca el mes y debajo se leen sus valores, que salen de la tabla. Sin JavaScript quedan la gráfica y la tabla. */
(function () {
  'use strict';
  document.querySelectorAll('.anual').forEach((f) => {
    const svg = f.querySelector('svg'), raya = f.querySelector('.raya'), lee = f.querySelector('.lee'), L = [...f.querySelectorAll('tr[data-lee]')];
    if (!svg || !raya || !lee || L.length !== 12) return;
    const [x0, x1] = [172, 884], r = document.createElement('input'), et = document.createElement('label');
    const ve = (m) => { m = Math.min(11, Math.max(0, m)); r.value = String(m + 1); r.setAttribute('aria-valuetext', L[m].querySelector('th').textContent); raya.setAttribute('transform', 'translate(' + (x0 + (x1 - x0) * (m + 0.5) / 12) + ' 0)'); lee.textContent = L[m].dataset.lee; };
    Object.assign(r, { type: 'range', min: '1', max: '12', step: '1' });
    r.addEventListener('input', () => ve(r.value - 1));
    et.className = 'mando'; et.append('Mueve el mes, o pasa por encima de la gráfica:', r);
    lee.setAttribute('aria-live', 'polite'); lee.before(et);
    svg.addEventListener('pointermove', (e) => { const b = svg.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * 900; if (x >= x0 && x <= x1) ve(Math.floor((x - x0) / (x1 - x0) * 12)); });
    svg.addEventListener('pointerdown', (e) => { const b = svg.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * 900; if (x >= x0 && x <= x1) ve(Math.floor((x - x0) / (x1 - x0) * 12)); });
    raya.removeAttribute('visibility');
    ve(new Date().getMonth());
  });
})();
