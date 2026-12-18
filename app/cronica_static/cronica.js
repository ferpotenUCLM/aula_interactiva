/* Crónica del curso (spec 016): todo viene de /assistant/cronica/*, calculado en local. Sin librerías. */
(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const NS = 'http://www.w3.org/2000/svg';
  function h(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n[k] = v; else n.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null) n.append(c);
    return n;
  }
  function s(tag, attrs, ...kids) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v != null) { if (k === 'text') n.textContent = v; else n.setAttribute(k, v); }
    for (const c of kids.flat()) if (c != null) n.append(c);
    return n;
  }
  const DEMO = new URLSearchParams(location.search).get('demo') === '1';
  const get = (u) => fetch('/assistant/cronica/' + u + (DEMO ? (u.includes('?') ? '&' : '?') + 'demo=1' : '')).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
  const pct = (x) => Math.round(x * 100) + ' %';
  const fecha = (iso) => { if (!iso) return '—'; const [y, m, d] = iso.split('-').map(Number); return `${d} ${['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'][m - 1]} ${y}`; };
  const tip = $('#tip');
  function showTip(e, text) { tip.textContent = text; tip.hidden = false; const x = Math.min(e.clientX + 14, innerWidth - 300); tip.style.left = x + 'px'; tip.style.top = (e.clientY + 14) + 'px'; }
  function hideTip() { tip.hidden = true; }
  function quote(t) { return h('q', { text: t }); }

  /* ── Memoria ── */
  async function ask(q) {
    const out = $('#qOut'); out.innerHTML = ''; out.append(h('p', { class: 'empty', text: 'Buscando…' }));
    let r;
    try { r = await get('buscar?q=' + encodeURIComponent(q)); } catch (e) { out.innerHTML = ''; out.append(h('p', { class: 'empty', text: 'No se pudo buscar.' })); return; }
    out.innerHTML = '';
    out.append(h('p', { class: 'answer', text: r.answer }));
    if (r.before && r.before.context && r.before.context.length) {
      out.append(h('p', { class: 'sub', text: 'Justo antes, en esa misma clase:' }),
        h('ol', { class: 'ev' }, r.before.context.map((c) => h('li', {}, h('div', { class: 'meta', text: c.ts }), quote(c.text)))));
    }
    if (r.sessions.length > 1) out.append(h('ul', { class: 'chips', 'aria-label': 'Clases en las que aparece' }, r.sessions.map((x) => h('li', { text: `${x.label} · ${x.n}` }))));
    if (r.evidence.length) {
      out.append(h('p', { class: 'sub', style: 'margin-top:.7rem', text: `Frases originales (${r.count}${r.count > r.evidence.length ? ', se muestran ' + r.evidence.length : ''}):` }),
        h('ol', { class: 'ev' }, r.evidence.map((e) => h('li', {},
          h('div', { class: 'meta', text: `${e.label} · ${e.ts}${e.who && e.who !== 'sin identificar' ? ' · ' + e.who : ''}${e.match === 'significado' ? ' · por significado' : ''}` }),
          quote(e.text)))));
    }
  }
  $('#qForm').onsubmit = (e) => { e.preventDefault(); const q = $('#q').value.trim(); if (q) ask(q); };

  /* ── Línea temporal ── */
  function tlChart(ses) {
    const W = 760, H = 190, L = 34, B = 42, T = 14, n = ses.length;
    const bw = Math.max(6, Math.min(46, (W - L) / n - 2)), step = (W - L) / n;
    const y = (v) => T + (H - T - B) * (1 - v);
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Cambio de tema de cada clase respecto a las anteriores' });
    const g = s('g', { class: 'grid' });
    [0, .5, 1].forEach((v) => { g.append(s('line', { x1: L, x2: W, y1: y(v), y2: y(v) }), s('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end', text: v })); });
    svg.append(g, s('line', { class: 'axis', x1: L, x2: W, y1: y(0), y2: y(0) }));
    const thr = ses.find((x) => x.threshold != null);
    if (thr) svg.append(s('line', { x1: L, x2: W, y1: y(thr.threshold), y2: y(thr.threshold), stroke: 'var(--warn)', 'stroke-dasharray': '4 4' }),
      s('text', { x: L + 4, y: y(thr.threshold) - 4, text: 'umbral de giro' }));
    ses.forEach((x, i) => {
      const cx = L + step * i + step / 2;
      if (i % Math.ceil(n / 10) === 0 || x.shift) svg.append(s('text', { x: cx, y: H - B + 16, 'text-anchor': 'middle', text: x.label.replace(/ \d{4}$/, '') }));
      if (x.js == null) return;
      const top = y(x.js), hgt = y(0) - top;
      const m = s('g', { class: 'mark', tabindex: 0, 'aria-label': `${x.label}: cambio ${x.js}${x.shift ? ', giro' : ''}` });
      const r = Math.min(4, bw / 2, hgt);
      m.append(s('path', { d: `M${cx - bw / 2},${y(0)}V${top + r}q0,-${r} ${r},-${r}H${cx + bw / 2 - r}q${r},0 ${r},${r}V${y(0)}Z`, fill: x.shift ? 'var(--warn)' : 'var(--series-1)' }),
        s('rect', { class: 'hit', x: cx - step / 2, y: T, width: step, height: H - T - B }));
      if (x.shift) svg.append(s('text', { x: cx, y: top - 5, 'text-anchor': 'middle', class: 'lbl', text: '↯ giro' }));
      const txt = `${x.label} · cambio ${x.js}${x.shift ? ' · GIRO' : ''}${x.in && x.in.length ? ' · entra: ' + x.in.join(', ') : ''}`;
      m.onmousemove = (e) => showTip(e, txt); m.onmouseleave = hideTip;
      m.onfocus = () => { const b = m.getBoundingClientRect(); showTip({ clientX: b.right, clientY: b.top }, txt); }; m.onblur = hideTip;
      m.onclick = () => { const li = document.getElementById('ses' + i); if (li) { li.scrollIntoView({ behavior: 'smooth', block: 'center' }); li.focus(); } };
      svg.append(m);
    });
    $('#tlChart').append(svg, h('details', { class: 'tbl' }, h('summary', { text: 'Ver como tabla' }),
      h('table', {}, h('thead', {}, h('tr', {}, h('th', { text: 'Clase' }), h('th', { class: 'n', text: 'Cambio (JS)' }), h('th', { text: 'Giro' }), h('th', { text: 'Entra' }), h('th', { text: 'Sale' }))),
        h('tbody', {}, ses.map((x) => h('tr', {}, h('td', { text: x.label }), h('td', { class: 'n', text: x.js == null ? '—' : x.js }), h('td', { text: x.shift ? 'Sí' : '' }),
          h('td', { text: (x.in || []).join(', ') }), h('td', { text: (x.out || []).join(', ') })))))));
  }
  const EV = { aparece: ['🌱', 'aparece', 'good'], vuelve: ['🔁', 'vuelve', 'info'], desaparece: ['💤', 'deja de salir', 'mute'] };
  function tlList(ses) {
    const ol = $('#tlList');
    ses.forEach((x, i) => {
      const li = h('li', { id: 'ses' + i, tabindex: -1, class: x.shift ? 'shift' : '' },
        h('div', { class: 'when' }, x.label, h('small', { text: `${x.fragments} frases` })),
        h('div', {},
          x.shift ? h('p', { style: 'margin:0 0 .3rem' }, h('span', { class: 'tag warn', text: '↯ GIRO' }), ' ',
            (x.in && x.in.length ? 'Entra ' + x.in.map((t) => `«${t}»`).join(', ') : 'Cambio de tema') + (x.out && x.out.length ? '; deja paso a ' + x.out.map((t) => `«${t}»`).join(', ') : '') + '.') : null,
          x.topics.length ? h('ul', { class: 'chips', 'aria-label': 'Temas más nombrados' }, x.topics.map((t) => h('li', { text: `${t.term} · ${t.n}` }))) : h('span', { class: 'sub', text: 'Sin temas reconocibles.' }),
          x.events.length ? h('div', { class: 'events' }, x.events.map((e) => h('span', {}, h('span', { 'aria-hidden': 'true', text: EV[e.kind][0] + ' ' }),
            h('b', { text: e.term }), ' ' + EV[e.kind][1] + (e.kind === 'vuelve' ? ` tras ${e.after} clases` : '')))) : null));
      ol.append(li);
    });
  }

  /* ── Mapa temporal ── */
  let MAP = null, pos = null, selEdge = null;
  // Fuerzas dentro de un grupo conectado; el resultado se encaja en su recuadro (sin topes durante la simulación).
  function force(ids, edges, box) {
    const n = ids.length, at = new Map(ids.map((id, i) => [id, i]));
    if (n === 1) return [{ x: box.x + box.w / 2, y: box.y + box.h / 2 }];
    const P = ids.map((_, i) => ({ x: Math.cos(i / n * 6.283) * 100, y: Math.sin(i / n * 6.283) * 100 }));
    const E = edges.filter((e) => at.has(e.a) && at.has(e.b)).map((e) => [at.get(e.a), at.get(e.b), e.w]);
    const k = 90;
    for (let it = 0; it < 400; it++) {
      const t = 1 - it / 400, D = P.map((p) => ({ x: -p.x * .02, y: -p.y * .02 }));
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
        let dx = P[a].x - P[b].x, dy = P[a].y - P[b].y;
        const d = Math.hypot(dx / 2.2, dy) || .1, L = Math.hypot(dx, dy) || .1;   // las etiquetas son anchas
        const f = k * k / d; dx /= L; dy /= L;
        D[a].x += dx * f; D[a].y += dy * f; D[b].x -= dx * f; D[b].y -= dy * f;
      }
      for (const [a, b, w] of E) {
        let dx = P[a].x - P[b].x, dy = P[a].y - P[b].y; const d = Math.hypot(dx, dy) || .1;
        const f = d * d / k * Math.min(1.1, .5 + w / 12); dx /= d; dy /= d;
        D[a].x -= dx * f; D[a].y -= dy * f; D[b].x += dx * f; D[b].y += dy * f;
      }
      P.forEach((p, i) => { const d = Math.hypot(D[i].x, D[i].y) || 1, m = Math.min(d, 18 * t + 1); p.x += D[i].x / d * m; p.y += D[i].y / d * m; });
    }
    const xs = P.map((p) => p.x), ys = P.map((p) => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const f = Math.min(box.w / Math.max(1, x1 - x0), box.h / Math.max(1, y1 - y0), 1.6);   // sin deformar ni estirar de más
    const ox = box.x + (box.w - (x1 - x0) * f) / 2, oy = box.y + (box.h - (y1 - y0) * f) / 2;
    return P.map((p) => ({ x: ox + (p.x - x0) * f, y: oy + (p.y - y0) * f }));
  }
  // Cada grupo conectado en su propia columna (ancho según su tamaño); los conceptos sueltos, en una fila abajo.
  function layout(nodes, edges, W, H) {
    const adj = nodes.map(() => []);
    edges.forEach((e) => { adj[e.a].push(e.b); adj[e.b].push(e.a); });
    const seen = new Set(), comps = [], loose = [];
    nodes.forEach((_, i) => {
      if (seen.has(i)) return;
      const c = [], st = [i]; seen.add(i);
      while (st.length) { const v = st.pop(); c.push(v); adj[v].forEach((u) => { if (!seen.has(u)) { seen.add(u); st.push(u); } }); }
      (c.length === 1 ? loose : comps).push(c);
    });
    comps.sort((a, b) => b.length - a.length);
    const P = [], rowH = loose.length ? 50 : 0, total = comps.reduce((s, c) => s + Math.sqrt(c.length), 0);
    let x = 0;
    comps.forEach((c) => {
      const w = (W - 20) * Math.sqrt(c.length) / total;
      force(c, edges, { x: x + 10 + 75, y: 34, w: Math.max(0, w - 150), h: H - 60 - rowH }).forEach((p, i) => { P[c[i]] = p; });
      x += w;
    });
    loose.forEach((c, i) => { P[c[0]] = { x: 95 + (W - 190) * (loose.length === 1 ? .5 : i / (loose.length - 1)), y: comps.length ? H - 22 : H / 2 }; });
    return P;
  }
  /* Vista del mapa: presets de grosor, nodos y espaciado + zoom y arrastre. Solo afecta al dibujo:
     `pos` (lo calculado) no cambia; el espaciado separa los puntos respecto al centro al pintar. */
  const PRESETS = {
    equilibrado: { edge: 1, node: 1, space: 1 },
    compacto: { edge: .8, node: .8, space: .75 },
    espacioso: { edge: 1, node: 1, space: 1.5 },
    presentacion: { edge: 1.6, node: 1.5, space: 1.3 },
    fino: { edge: .45, node: .75, space: 1.1 },
  };
  const VIEW = { preset: 'equilibrado', ...PRESETS.equilibrado };
  try { Object.assign(VIEW, JSON.parse(localStorage.getItem('cronica.mapView') || '{}')); } catch (e) { /* sin preferencias */ }
  let VB = null;                                               // caja visible {x,y,w,h}; null = encajar
  const BASE = () => ({ W: 760, H: MAP.nodes.length < 10 ? 260 : 420 });
  function P(id) {                                             // posición pintada (espaciado aplicado)
    const { W, H } = BASE(), p = pos[id];
    return { x: W / 2 + (p.x - W / 2) * VIEW.space, y: H / 2 + (p.y - H / 2) * VIEW.space };
  }
  function fitBox(ids) {
    const { W, H } = BASE();
    if (!ids.length) return { x: 0, y: 0, w: W, h: H };
    const pts = ids.map(P), xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const pad = 70 * Math.max(1, VIEW.node);
    let x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad / 1.4, y1 = Math.max(...ys) + pad / 2;
    const w = Math.max(x1 - x0, (y1 - y0) * W / H, 200), h = w * H / W;           // misma proporción que el lienzo
    return { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w, h };
  }
  function saveView() { try { localStorage.setItem('cronica.mapView', JSON.stringify({ preset: VIEW.preset, edge: VIEW.edge, node: VIEW.node, space: VIEW.space })); } catch (e) { /* */ } }
  function syncBar() {
    $('#mapPreset').value = VIEW.preset; $('#mapEdgeK').value = VIEW.edge; $('#mapNodeK').value = VIEW.node; $('#mapSpaceK').value = VIEW.space;
    $('#mapPreset').querySelector('[value=custom]').hidden = VIEW.preset !== 'custom';
  }
  function setVB(b) { VB = b; $('#mapSvg').setAttribute('viewBox', `${b.x} ${b.y} ${b.w} ${b.h}`); }
  function zoom(f, cx, cy) {                                    // f < 1 acerca; (cx, cy) en coordenadas del mapa
    const b = VB || fitBox([]); const { W } = BASE();
    const w = Math.min(Math.max(b.w * f, W / 8), W * 6), k = w / b.w;
    cx = cx ?? b.x + b.w / 2; cy = cy ?? b.y + b.h / 2;
    setVB({ x: cx - (cx - b.x) * k, y: cy - (cy - b.y) * k, w, h: b.h * k });
  }
  function toMap(svg, ev) { const r = svg.getBoundingClientRect(), b = VB; return { x: b.x + (ev.clientX - r.left) / r.width * b.w, y: b.y + (ev.clientY - r.top) / r.height * b.h }; }
  function mapControls() {
    const svg = $('#mapSvg');
    syncBar();
    $('#mapPreset').onchange = (e) => { if (PRESETS[e.target.value]) { Object.assign(VIEW, PRESETS[e.target.value], { preset: e.target.value }); syncBar(); saveView(); VB = null; drawMap(); } };
    [['#mapEdgeK', 'edge'], ['#mapNodeK', 'node'], ['#mapSpaceK', 'space']].forEach(([sel, k]) => {
      $(sel).oninput = (e) => { VIEW[k] = +e.target.value; VIEW.preset = 'custom'; syncBar(); saveView(); if (k === 'space') VB = null; drawMap(); };
    });
    $('#mapZoomIn').onclick = () => zoom(1 / 1.25);
    $('#mapZoomOut').onclick = () => zoom(1.25);
    $('#mapFit').onclick = () => { VB = null; drawMap(); };
    // la rueda solo hace zoom tras pulsar en el mapa (o con Ctrl): si no, la página se desplaza con normalidad
    svg.addEventListener('wheel', (ev) => { if (document.activeElement !== svg && !ev.ctrlKey) return; ev.preventDefault(); const p = toMap(svg, ev); zoom(ev.deltaY > 0 ? 1.15 : 1 / 1.15, p.x, p.y); }, { passive: false });
    let drag = null;
    svg.addEventListener('pointerdown', (ev) => { if (ev.button !== 0) return; svg.focus({ preventScroll: true }); drag = { x: ev.clientX, y: ev.clientY, b: { ...VB }, moved: false, id: ev.pointerId }; });
    svg.addEventListener('pointermove', (ev) => {
      if (!drag) return;
      const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;          // un clic en una línea sigue siendo un clic
      if (!drag.moved) { drag.moved = true; svg.setPointerCapture(drag.id); svg.classList.add('drag'); hideTip(); }
      const r = svg.getBoundingClientRect();
      setVB({ ...drag.b, x: drag.b.x - dx / r.width * drag.b.w, y: drag.b.y - dy / r.height * drag.b.h });
    });
    const end = (ev) => { if (drag && drag.moved) { ev.preventDefault(); svg.classList.remove('drag'); svg.addEventListener('click', (e) => e.stopPropagation(), { capture: true, once: true }); } drag = null; };
    svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
    svg.addEventListener('keydown', (ev) => {
      if (ev.target !== svg) return;
      const b = VB, step = b.w * .12, keys = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (keys[ev.key]) { ev.preventDefault(); setVB({ ...b, x: b.x + keys[ev.key][0], y: b.y + keys[ev.key][1] }); }
      else if (ev.key === '+' || ev.key === '=') { ev.preventDefault(); zoom(1 / 1.25); }
      else if (ev.key === '-') { ev.preventDefault(); zoom(1.25); }
      else if (ev.key === '0') { ev.preventDefault(); VB = null; drawMap(); }
    });
  }
  function drawMap() {
    const svg = $('#mapSvg'); svg.innerHTML = '';
    const N = +$('#mapRange').value, ses = MAP.sessions;
    $('#mapLbl').textContent = ses.length ? `Mapa hasta la clase del ${ses[N].label} (${N + 1} de ${ses.length})` : 'Sin clases';
    const { W, H } = BASE();
    const vis = new Set(MAP.nodes.filter((x) => x.first != null && x.first <= N).map((x) => x.id));
    const edges = MAP.edges.filter((e) => e.first <= N && vis.has(e.a) && vis.has(e.b));
    // encaja lo visible la primera vez (o tras «Encajar»/cambiar el espaciado); si no, se respeta el zoom del usuario
    setVB(VB || fitBox(MAP.nodes.filter((x) => x.first != null).map((x) => x.id)));
    if (!vis.size) { svg.append(s('text', { x: W / 2, y: H / 2, 'text-anchor': 'middle', text: 'Todavía no se ha nombrado ningún concepto.' })); return; }
    const maxw = Math.max(1, ...MAP.edges.map((e) => e.w));
    const z = Math.max(.35, Math.min(3, VB.w / W));             // al acercar, trazos y letras no engordan
    edges.forEach((e) => {
      const a = P(e.a), b = P(e.b);
      const ln = s('line', { class: 'edge' + (e.first === N ? ' new' : '') + (selEdge === e ? ' sel' : ''), x1: a.x, y1: a.y, x2: b.x, y2: b.y, 'stroke-width': (2 + 4 * e.w / maxw) * VIEW.edge * z, tabindex: 0,
        'aria-label': `${MAP.nodes[e.a].term} y ${MAP.nodes[e.b].term}` });
      ln.onclick = ln.onkeydown = (ev) => { if (ev.type === 'keydown' && ev.key !== 'Enter' && ev.key !== ' ') return; selEdge = e; showEdge(e); drawMap(); };
      ln.onmousemove = (ev) => showTip(ev, `${MAP.nodes[e.a].term} ↔ ${MAP.nodes[e.b].term} · desde ${ses[e.first].label} · ${e.w} veces`); ln.onmouseleave = hideTip;
      svg.append(ln);
    });
    MAP.nodes.filter((x) => vis.has(x.id)).forEach((x) => {
      const p = P(x.id), r = (7 + Math.min(6, x.sessions)) * VIEW.node * z, fs = 12.5 * Math.max(.85, Math.min(1.5, VIEW.node)) * z;
      const g = s('g', { class: 'node' + (x.first === N ? ' new' : '') }, s('circle', { cx: p.x, cy: p.y, r, 'stroke-width': 2 * z }),
        s('text', { x: p.x, y: p.y - r - 6 * z, 'text-anchor': 'middle', text: x.term, style: `font-size:${fs}px;stroke-width:${4 * z}px` }));
      g.onmousemove = (ev) => showTip(ev, `${x.term} · aparece el ${ses[x.first].label} · en ${x.sessions} clases`); g.onmouseleave = hideTip;
      svg.append(g);
    });
  }
  function showEdge(e) {
    const box = $('#mapEv'); box.innerHTML = '';
    box.append(h('p', { class: 'answer', text: `${MAP.nodes[e.a].term} ↔ ${MAP.nodes[e.b].term}: juntos ${e.w} veces en ${e.sessions} clases, desde el ${MAP.sessions[e.first].label}` }),
      h('ol', { class: 'ev' }, e.evidence.map((v) => h('li', {}, h('div', { class: 'meta', text: `${v.label} · ${v.ts}` }), quote(v.text)))));
  }
  function mapTable() {
    const rows = MAP.edges.map((e) => h('tr', {}, h('td', { text: `${MAP.nodes[e.a].term} ↔ ${MAP.nodes[e.b].term}` }), h('td', { text: MAP.sessions[e.first].label }),
      h('td', { text: MAP.sessions[e.last].label }), h('td', { class: 'n', text: e.w })));
    $('#mapTable').append(rows.length ? h('table', {}, h('thead', {}, h('tr', {}, h('th', { text: 'Relación' }), h('th', { text: 'Desde' }), h('th', { text: 'Última vez' }), h('th', { class: 'n', text: 'Veces' }))),
      h('tbody', {}, rows)) : h('p', { class: 'empty', text: 'Aún no hay conceptos que se nombren juntos.' }));
  }

  /* ── Definiciones ── */
  function defs(list) {
    const box = $('#defList');
    if (!list.length) { box.append(h('p', { class: 'empty', text: 'No hay definiciones que cambien: cada concepto se ha explicado de forma coherente (o solo una vez).' })); return; }
    box.append(h('div', { class: 'split' }, list.map((d) => h('article', {},
      h('h3', { style: 'font-size:1rem;margin:0 0 .4rem', text: d.term }),
      h('div', { class: 'vs' }, [d.a, d.b].map((x) => h('blockquote', {}, h('small', { text: `${x.label} · ${x.ts}` }), quote(x.text)))),
      h('p', { class: 'sub', style: 'margin:.4rem 0 0', text: `Parecido: ${d.method === 'significado' ? pct(d.similarity) + ' por significado' : pct(d.similarity) + ' de palabras en común'}` })))));
  }

  /* ── Agenda ── */
  const KIND = { examen: '📝', entrega: '📤', 'práctica': '🧪', trabajo: '📂', 'tutoría': '🙋', clase: '🏫' };
  function agenda(a) {
    const ul = $('#agList');
    if (!a.items.length) { ul.append(h('li', { class: 'empty', style: 'display:block', text: 'No se ha dicho ninguna fecha de examen, entrega o aviso en las clases guardadas.' })); return; }
    a.items.forEach((x) => ul.append(h('li', { class: x.superseded ? 'old' : '' },
      h('div', { class: 'd' }, x.date ? fecha(x.date) : 'Sin fecha', h('small', { text: (x.approx ? 'aprox. · ' : '') + (x.when || '') })),
      h('div', {},
        h('div', { class: 'row', style: 'gap:.35rem' }, h('b', { text: `${KIND[x.kind] || '📌'} ${x.kind[0].toUpperCase() + x.kind.slice(1)}` }),
          x.upcoming ? h('span', { class: 'tag good', text: 'PRÓXIMO' }) : null,
          x.superseded ? h('span', { class: 'tag mute', text: 'CAMBIADO' }) : null,
          x.replaces ? h('span', { class: 'tag warn', text: `ANTES ${fecha(x.replaces.date).toUpperCase()}` }) : null,
          x.change && !x.replaces ? h('span', { class: 'tag info', text: 'CAMBIO ANUNCIADO' }) : null),
        quote(x.quote), h('div', { class: 'sub', style: 'margin:0', text: `Dicho el ${x.label} a las ${x.ts}${x.times > 1 ? ` · repetido ${x.times} veces` : ''}` })))));
  }

  /* ── Comprensión ── */
  function spark(points, key, max, fmt) {
    const W = 260, H = 70, P = 6, n = points.length;
    const xs = (i) => n === 1 ? W / 2 : P + (W - 2 * P) * i / (n - 1), ys = (v) => H - P - (H - 2 * P) * v / max;
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' }, s('line', { class: 'axis', x1: 0, x2: W, y1: ys(0), y2: ys(0) }),
      s('line', { x1: 0, x2: W, y1: ys(max / 2), y2: ys(max / 2), stroke: 'var(--grid)' }));
    const pts = points.map((p, i) => [xs(i), ys(p[key])]);
    if (n > 1) svg.append(s('polyline', { points: pts.map((p) => p.join(',')).join(' '), fill: 'none', stroke: 'var(--series-1)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    pts.forEach(([x, y], i) => { const c = s('circle', { cx: x, cy: y, r: 4.5, fill: 'var(--series-1)', stroke: 'var(--surface-0)', 'stroke-width': 2 });
      c.style.pointerEvents = 'all'; c.onmousemove = (e) => showTip(e, fmt(points[i])); c.onmouseleave = hideTip; svg.append(c); });
    svg.removeAttribute('aria-hidden');
    return svg;
  }
  function comp(c) {
    const box = $('#compOut');
    if (!c.concepts.length && !c.polls.length) { box.append(h('p', { class: 'empty', text: 'Aún no hay respuestas de quizzes ni encuestas cerradas. Aparecerán aquí cuando la clase participe.' })); return; }
    if (c.concepts.length) box.append(h('h3', { style: 'font-size:1rem', text: 'Dominio por concepto' }), h('div', { class: 'spark' }, c.concepts.map((x) => {
      const last = x.points[x.points.length - 1];
      return h('article', { 'aria-label': `${x.concept}: dominio actual ${pct(last.mastery)}` },
        h('h3', {}, h('span', { text: x.concept }), h('span', { class: 'tag ' + (x.trend == null ? 'mute' : x.trend >= 0 ? 'good' : 'ref'),
          text: x.trend == null ? pct(last.mastery) : `${x.trend >= 0 ? '▲' : '▼'} ${pct(Math.abs(x.trend))}` })),
        spark(x.points, 'mastery', 1, (p) => `${fecha(p.day)} · dominio ${pct(p.mastery)} · ${p.answers} respuestas (${pct(p.accuracy)} bien)`),
        h('details', { class: 'tbl' }, h('summary', { text: 'Tabla' }), h('table', {}, h('thead', {}, h('tr', {}, h('th', { text: 'Día' }), h('th', { class: 'n', text: 'Dominio' }), h('th', { class: 'n', text: 'Aciertos' }))),
          h('tbody', {}, x.points.map((p) => h('tr', {}, h('td', { text: fecha(p.day) }), h('td', { class: 'n', text: pct(p.mastery) }), h('td', { class: 'n', text: `${pct(p.accuracy)} de ${p.answers}` })))))));
    })));
    const yn = c.polls.filter((p) => p.points[0].yes != null);
    if (yn.length) box.append(h('h3', { style: 'font-size:1rem;margin-top:1rem', text: 'Encuestas sí/no repetidas' }), h('div', { class: 'spark' }, yn.map((g) => h('article', {},
      h('h3', {}, h('span', { text: g.about }), h('span', { class: 'tag info', text: `${g.points[g.points.length - 1].yes} % sí` })),
      spark(g.points.map((p) => ({ ...p, v: p.yes })), 'v', 100, (p) => `${p.ts.slice(0, 16).replace('T', ' ')} · ${p.yes} % sí de ${p.total}`),
      h('p', { class: 'sub', style: 'margin:0', text: g.points.map((p) => `${p.yes} %`).join(' → ') })))));
  }

  /* ── Arranque ── */
  async function main() {
    const [tl, mp, ag, cp] = await Promise.all([get('linea'), get('mapa'), get('agenda'), get('comprension')].map((p) => p.catch(() => null)));
    if (!tl) { $('#main').prepend(h('p', { class: 'empty', text: 'No se pudo cargar la crónica (¿está el servidor en marcha?).' })); return; }
    const ses = tl.sessions;
    if (DEMO) $('#main').prepend(h('p', { class: 'chip', style: 'justify-self:start', role: 'note' }, '🧪 Curso de ejemplo (no son tus clases). ', h('a', { href: '/cronica', text: 'Ver mis clases' })));
    else if (ses.length < 4) $('#main').prepend(h('p', { class: 'chip', style: 'justify-self:start', role: 'note' }, `Con ${ses.length} clase${ses.length === 1 ? '' : 's'} guardada${ses.length === 1 ? '' : 's'} hay poco que reconstruir. `, h('a', { href: '/cronica?demo=1', text: 'Ver un curso de ejemplo' })));
    const tiles = [[ses.length, 'clases guardadas'], [tl.shifts, 'giros de tema'], [mp ? mp.edges.length : 0, 'relaciones entre conceptos'],
      [mp ? mp.definitions.length : 0, 'definiciones que cambian'], [ag ? ag.items.filter((x) => x.upcoming).length : 0, 'fechas próximas']];
    $('#tiles').append(...tiles.map(([v, k]) => h('div', { class: 'tile' }, h('div', { class: 'v', text: v }), h('div', { class: 'k', text: k }))));
    if (!ses.length) { $('#tlList').append(h('li', { class: 'empty', style: 'display:block', text: 'Todavía no hay clases guardadas en este curso. Graba una clase y pulsa «Fin de clase».' })); }
    else { tlChart(ses); tlList(ses); }
    const ex = [];
    const firstTerm = mp && mp.nodes.find((x) => x.first != null);
    if (firstTerm) ex.push(`¿Cuándo hablamos por primera vez de ${firstTerm.term.toLowerCase()}?`, `¿Qué se habló antes de ${firstTerm.term.toLowerCase()}?`);
    const busy = mp && [...mp.nodes].sort((a, b) => b.sessions - a.sessions)[0];
    if (busy && busy !== firstTerm) ex.push(`¿Cuándo salió por última vez ${busy.term.toLowerCase()}?`);
    $('#qEx').append(...ex.map((q) => h('button', { type: 'button', class: 'chip', onclick: () => { $('#q').value = q; ask(q); } }, q)));
    if (mp) {
      MAP = mp; pos = layout(mp.nodes, mp.edges, 760, mp.nodes.length < 10 ? 260 : 420);
      const r = $('#mapRange'); r.max = Math.max(0, mp.sessions.length - 1); r.value = r.max; r.oninput = () => { selEdge = null; $('#mapEv').innerHTML = ''; drawMap(); };
      r.disabled = mp.sessions.length < 2; mapControls(); drawMap(); mapTable(); defs(mp.definitions);
    }
    if (ag) agenda(ag);
    if (cp) comp(cp);
  }
  main();
})();
