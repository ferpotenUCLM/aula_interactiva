/* Spec 058 · La galaxia del curso, en WebGL puro (sin librerías). Cada concepto es una estrella; cada tema, una constelación. */
(() => {
  'use strict';
  const azar = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  /** Coloca las estrellas en 3D por fuerzas: las relacionadas se atraen, todas se repelen. Siempre sale igual. Pura. */
  function coloca(nodes, edges, vueltas = 0) {
    const n = nodes.length, r = azar(7), p = new Float32Array(n * 3), v = new Float32Array(n * 3), gs = [...new Set(nodes.map((x) => x.group))];
    const it = vueltas || (n > 250 ? 90 : 220);
    nodes.forEach((x, i) => { const g = gs.indexOf(x.group), a = g * 2.4, y = gs.length > 1 ? 1 - 2 * (g + 0.5) / gs.length : 0, q = Math.sqrt(1 - y * y), d = x.group < 0 ? 1.7 : 1; p[i * 3] = Math.cos(a) * q * d + (r() - 0.5) * 0.7; p[i * 3 + 1] = y * d + (r() - 0.5) * 0.7; p[i * 3 + 2] = Math.sin(a) * q * d + (r() - 0.5) * 0.7; });
    for (let k = 0; k < it; k++) {
      const f = 1 - k / it; v.fill(0);
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const x = p[i * 3] - p[j * 3], y = p[i * 3 + 1] - p[j * 3 + 1], z = p[i * 3 + 2] - p[j * 3 + 2], d = 0.012 / (x * x + y * y + z * z + 0.01);
        v[i * 3] += x * d; v[i * 3 + 1] += y * d; v[i * 3 + 2] += z * d; v[j * 3] -= x * d; v[j * 3 + 1] -= y * d; v[j * 3 + 2] -= z * d;
      }
      for (const e of edges) for (let c = 0; c < 3; c++) { const d = (p[e.b * 3 + c] - p[e.a * 3 + c]) * 0.05 * Math.min(2, 0.6 + e.w * 0.2); v[e.a * 3 + c] += d; v[e.b * 3 + c] -= d; }
      for (let i = 0; i < n * 3; i++) p[i] += Math.max(-0.12, Math.min(0.12, v[i])) * f - p[i] * 0.006;
    }
    let m = 1e-6; for (let i = 0; i < n; i++) m = Math.max(m, Math.hypot(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]));
    for (let i = 0; i < n * 3; i++) p[i] /= m;
    return p;
  }
  /** Giro + perspectiva de un punto → [x, y, profundidad] en −1…1. La misma cuenta que hace la tarjeta gráfica. */
  function proyecta(x, y, z, yaw, pitch, zoom, asp) {
    const c = Math.cos(yaw), s = Math.sin(yaw), x1 = c * x + s * z, z1 = -s * x + c * z, cp = Math.cos(pitch), sp = Math.sin(pitch), y1 = cp * y - sp * z1, z2 = sp * y + cp * z1, w = 2.6 / zoom - z2;
    return [x1 * 1.9 / w / Math.max(1, asp), y1 * 1.9 / w * Math.min(1, asp), w];
  }
  window.LumiGalaxia = { coloca, proyecta };
  const $ = (id) => document.getElementById(id); if (!$('cielo')) return;

  const EJEMPLO = (() => {
    const T = [['Casos de uso', ['Actor', 'Escenario', 'Include', 'Extend', 'Requisito']], ['Diagrama de clases', ['Herencia', 'Agregación', 'Composición', 'Multiplicidad', 'Interfaz']], ['Accesibilidad', ['WCAG', 'Contraste', 'Lector de pantalla', 'Subtítulos']], ['Pruebas', ['Prueba unitaria', 'Cobertura', 'Regresión']]];
    const nodes = [], edges = [], c = [];
    T.forEach(([a, bs], g) => { const i = nodes.length; c.push(i); nodes.push({ term: a, group: g, centrality: 1, topic: a, definition: 'Concepto de ejemplo.' }); bs.forEach((b) => { edges.push({ a: i, b: nodes.length, w: 2 }); nodes.push({ term: b, group: g, centrality: 0.35, topic: a, definition: 'Concepto de ejemplo.' }); }); });
    edges.push({ a: c[0], b: c[1], w: 1 }, { a: c[1], b: c[3], w: 1 }, { a: c[0], b: c[2], w: 1 }); return { nodes, edges };
  })();
  const cv = $('cielo'), gl = cv.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'low-power' }), quieto = matchMedia('(prefers-reduced-motion: reduce)');
  const VS = `attribute vec3 p;attribute vec4 c;attribute float t;uniform vec4 u;uniform float dpr;varying vec4 k;
void main(){float a=cos(u.x),s=sin(u.x),x=a*p.x+s*p.z,z=-s*p.x+a*p.z,b=cos(u.y),q=sin(u.y),y=b*p.y-q*z,z2=q*p.y+b*z,w=2.6/u.z-z2;
gl_Position=vec4(x*1.9/max(1.,u.w),y*1.9*min(1.,u.w),0.,w);if(w<.05)gl_Position=vec4(9.,9.,9.,1.);gl_PointSize=t*dpr*2.6/max(w,.2);k=c*vec4(1.,1.,1.,clamp(1.5-w*.3,.25,1.));}`;
  const FS = `precision mediump float;varying vec4 k;uniform float pt;void main(){float a=1.;if(pt>.5){float d=length(gl_PointCoord-.5)*2.;a=smoothstep(.42,.3,d)+.45*pow(max(0.,1.-d),2.);}gl_FragColor=vec4(k.rgb,k.a*a);}`;
  const COL = [[.56, .78, 1], [1, .76, .42], [.55, .93, .66], [1, .56, .68], [.8, .68, 1], [.45, .9, .93], [1, .92, .5], [.95, .62, .95]];
  let D = null, P = null, U = {}, buf = {}, yaw = 0.5, pit = 0.25, zoom = 1, sel = -1, raf = 0, toco = 0, dedos = new Map(), pellizco = 0, movido = 0;
  if (gl) {
    const pr = gl.createProgram(); [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(([t, s]) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); gl.attachShader(pr, x); });
    gl.linkProgram(pr); gl.useProgram(pr); ['u', 'dpr', 'pt'].forEach((k) => { U[k] = gl.getUniformLocation(pr, k); }); ['p', 'c', 't'].forEach((k) => { U['a' + k] = gl.getAttribLocation(pr, k); gl.enableVertexAttribArray(U['a' + k]); });
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
  }
  const color = (g) => (g < 0 ? [.6, .63, .7] : COL[g % COL.length]);
  function sube(k, filas) { const b = buf[k] || (buf[k] = { b: gl.createBuffer(), n: 0 }); b.n = filas.length; gl.bindBuffer(gl.ARRAY_BUFFER, b.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(filas.flat()), gl.STATIC_DRAW); }
  function carga() {
    if (!gl) return; const r = azar(3), v = new Set(); if (sel >= 0) { v.add(sel); D.edges.forEach((e) => { if (e.a === sel) v.add(e.b); if (e.b === sel) v.add(e.a); }); }
    const xyz = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], luz = (i) => (sel < 0 || v.has(i) ? 1 : 0.22);
    sube('fondo', Array.from({ length: 500 }, () => { const a = r() * 6.283, y = r() * 2 - 1, q = Math.sqrt(1 - y * y), d = 1.6 + r() * 0.8; return [Math.cos(a) * q * d, y * d, Math.sin(a) * q * d, .75, .8, 1, .4, 1 + r() * 1.6]; }));
    sube('lineas', D.edges.flatMap((e) => { const on = sel < 0 ? .28 : e.a === sel || e.b === sel ? .9 : .05; return [e.a, e.b].map((i) => [...xyz(i), ...color(D.nodes[i].group), on, 1]); }));
    sube('estrellas', D.nodes.map((n, i) => [...xyz(i), ...color(n.group), luz(i), (i === sel ? 1.5 : 1) * (11 + 17 * (n.centrality || 0))]));
  }
  function rotulos(asp, W, H) {
    const orden = D.nodes.map((n, i) => [i, sel >= 0 && (i === sel || D.edges.some((e) => (e.a === sel && e.b === i) || (e.b === sel && e.a === i))) ? 2 + (i === sel) : n.centrality]).sort((a, b) => b[1] - a[1]).slice(0, 16), cajas = [], capa = $('rotulos');
    while (capa.children.length < 16) capa.append(document.createElement('span'));
    [...capa.children].forEach((s, k) => {
      const o = orden[k]; if (!o) { s.hidden = true; return; } const i = o[0], q = proyecta(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], yaw, pit, zoom, asp), x = (q[0] + 1) / 2 * W, y = (1 - q[1]) / 2 * H, w = D.nodes[i].term.length * 7.5 + 8, c = [x + 10, y - 10, x + 10 + w, y + 10];
      const ok = q[2] > 0.3 && x > 0 && y > 12 && c[2] < W && y < H - 12 && !cajas.some((b) => c[0] < b[2] && c[2] > b[0] && c[1] < b[3] && c[3] > b[1]); s.hidden = !ok; if (!ok) return;
      cajas.push(c); s.textContent = D.nodes[i].term; s.style.transform = `translate(${c[0].toFixed(1)}px,${c[1].toFixed(1)}px)`; s.style.fontWeight = i === sel ? 700 : 400;
    });
  }
  function dibuja() {
    const dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight, w = Math.round(W * dpr), h = Math.round(H * dpr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h); gl.clearColor(.03, .04, .1, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform4f(U.u, yaw, pit, zoom, W / H); gl.uniform1f(U.dpr, dpr);
    for (const [k, modo] of [['fondo', gl.POINTS], ['lineas', gl.LINES], ['estrellas', gl.POINTS]]) { const b = buf[k]; if (!b || !b.n) continue; gl.uniform1f(U.pt, modo === gl.POINTS ? 1 : 0); gl.bindBuffer(gl.ARRAY_BUFFER, b.b); gl.vertexAttribPointer(U.ap, 3, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(U.ac, 4, gl.FLOAT, false, 32, 12); gl.vertexAttribPointer(U.at, 1, gl.FLOAT, false, 32, 28); gl.drawArrays(modo, 0, b.n); }
    rotulos(W / H, W, H);
  }
  let ant = 0;
  function vuelta(t) {                                         // solo gira sola si nadie la toca; quieta, no gasta nada
    raf = 0; const gira = !quieto.matches && !dedos.size && t - toco > 4000 && sel < 0; if (gira) yaw += Math.min(0.05, (t - ant) / 1000) * 0.08; ant = t; dibuja();
    if (!document.hidden && (gira || dedos.size || t - toco < 4100)) raf = requestAnimationFrame(vuelta); else if (!document.hidden && !quieto.matches && sel < 0) setTimeout(pide, 300);
  }
  const pide = () => { if (gl && D && !raf && !document.hidden) raf = requestAnimationFrame(vuelta); };
  const usa = () => { toco = performance.now(); pide(); };
  function elige(i, foco) {
    if (uneDe >= 0 && i >= 0 && i !== uneDe) { const a = uneDe; uneDe = -1; une(a, i); return; }
    sel = i; carga(); usa(); const f = $('ficha'); f.hidden = i < 0; document.querySelectorAll('#lista button').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.i === i)); if (i < 0) return;
    const n = D.nodes[i], ve = D.edges.filter((e) => e.a === i || e.b === i).sort((a, b) => b.w - a.w).map((e) => (e.a === i ? e.b : e.a));
    $('fn').textContent = n.term; $('fd').textContent = n.definition || ''; $('ft').textContent = n.topic ? `Tema: ${n.topic}` : '';
    $('fv').replaceChildren(...ve.slice(0, 12).map((j) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = D.nodes[j].term; b.onclick = () => elige(j, true); return b; }));
    $('fs').textContent = ve.length ? 'Relacionado con:' : 'Estrella suelta: todavía no se ha relacionado con nada.'; if (foco) $('fn').focus();
  }
  // spec 059 · la varita: una línea entre dos estrellas las une; un círculo elige la que queda dentro. Tus uniones son tuyas (este navegador).
  let vara = false, raya = null, uneDe = -1; const uniones = () => { try { return JSON.parse(localStorage.getItem('lumi.uniones') || '[]'); } catch (e) { return []; } }, pon = () => { const ix = (t) => D.nodes.findIndex((n) => n.term === t); D.edges = D.edges.filter((e) => !e.mia); uniones().forEach(([a, b]) => { const i = ix(a), j = ix(b); if (i >= 0 && j >= 0) D.edges.push({ a: i, b: j, w: 3, mia: true }); }); $('sinU').hidden = !uniones().length; };
  const cerca = (x, y, m) => { const r = cv.getBoundingClientRect(); let k = -1; D.nodes.forEach((n, i) => { const q = proyecta(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], yaw, pit, zoom, r.width / r.height), d = Math.hypot((q[0] + 1) / 2 * r.width - (x - r.left), (1 - q[1]) / 2 * r.height - (y - r.top)); if (q[2] > 0.05 && d < m) { m = d; k = i; } }); return k; };
  const une = (i, j) => { if (i < 0 || j < 0 || i === j) { $('info').textContent = 'Lleva la línea de una estrella a otra.'; return; } const u = uniones(), a = D.nodes[i].term, b = D.nodes[j].term; if (!u.some((x) => x.includes(a) && x.includes(b))) u.push([a, b]); localStorage.setItem('lumi.uniones', JSON.stringify(u.slice(-200))); pon(); elige(i); $('info').textContent = `Has unido «${a}» con «${b}».`; };
  $('vara').onclick = () => { vara = !vara; $('vara').setAttribute('aria-pressed', vara); $('info').textContent = vara ? 'Varita lista: dibuja una línea entre dos estrellas, o rodea una.' : ''; }; $('sinU').onclick = () => { localStorage.removeItem('lumi.uniones'); pon(); carga(); usa(); $('info').textContent = 'He quitado tus uniones.'; };
  $('unir').onclick = () => { uneDe = sel; $('info').textContent = `Elige con qué unes «${D.nodes[sel].term}», en el cielo o en la lista.`; };
  cv.addEventListener('pointerdown', (e) => { if (!vara) return; e.stopImmediatePropagation(); cv.setPointerCapture(e.pointerId); raya = [[e.clientX, e.clientY]]; });
  cv.addEventListener('pointermove', (e) => { if (!raya) return; e.stopImmediatePropagation(); raya.push([e.clientX, e.clientY]); const r = cv.getBoundingClientRect(); $('raya').setAttribute('points', raya.map((p) => `${p[0] - r.left},${p[1] - r.top}`).join(' ')); });
  const finRaya = (e) => { if (!raya) return; e.stopImmediatePropagation(); const t = window.LumiRastreo.trazo(raya); raya = null; $('raya').setAttribute('points', ''); if (t.t === 'linea') une(cerca(...t.a, 45), cerca(...t.b, 45)); else if (t.t === 'circulo') { const i = cerca((t.c.l + t.c.r) / 2, (t.c.t + t.c.b) / 2, 70); if (i >= 0) elige(i); } }; cv.addEventListener('pointerup', finRaya); cv.addEventListener('pointercancel', finRaya);
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); dedos.set(e.pointerId, [e.clientX, e.clientY]); movido = 0; pellizco = 0; usa(); });
  cv.addEventListener('pointermove', (e) => {
    const a = dedos.get(e.pointerId); if (!a) return; const dx = e.clientX - a[0], dy = e.clientY - a[1]; dedos.set(e.pointerId, [e.clientX, e.clientY]); movido += Math.abs(dx) + Math.abs(dy);
    if (dedos.size === 2) { const [p, q] = [...dedos.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (pellizco) zoom = Math.max(0.6, Math.min(3, zoom * d / pellizco)); pellizco = d; } else { yaw += dx * 0.006; pit = Math.max(-1.4, Math.min(1.4, pit + dy * 0.006)); }
    usa();
  });
  const suelta = (e) => {
    if (!dedos.delete(e.pointerId)) return; usa(); if (e.type !== 'pointerup' || movido > 6) return; const r = cv.getBoundingClientRect(); let m = -1, md = 26;
    D.nodes.forEach((n, i) => { const q = proyecta(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], yaw, pit, zoom, r.width / r.height), d = Math.hypot((q[0] + 1) / 2 * r.width - (e.clientX - r.left), (1 - q[1]) / 2 * r.height - (e.clientY - r.top)); if (d < md) { md = d; m = i; } }); elige(m);
  };
  cv.addEventListener('pointerup', suelta); cv.addEventListener('pointercancel', suelta);
  cv.addEventListener('wheel', (e) => { if (!e.ctrlKey && document.activeElement !== cv) return; e.preventDefault(); zoom = Math.max(0.6, Math.min(3, zoom * Math.exp(-e.deltaY * 0.0012))); usa(); }, { passive: false });
  cv.addEventListener('keydown', (e) => { const k = { ArrowLeft: () => { yaw -= 0.12; }, ArrowRight: () => { yaw += 0.12; }, ArrowUp: () => { pit = Math.max(-1.4, pit - 0.1); }, ArrowDown: () => { pit = Math.min(1.4, pit + 0.1); }, '+': () => { zoom = Math.min(3, zoom * 1.15); }, '-': () => { zoom = Math.max(0.6, zoom / 1.15); }, Escape: () => elige(-1) }[e.key]; if (k) { e.preventDefault(); k(); usa(); } });
  $('mas').onclick = () => { zoom = Math.min(3, zoom * 1.25); usa(); }; $('menos').onclick = () => { zoom = Math.max(0.6, zoom / 1.25); usa(); }; $('cierra').onclick = () => { elige(-1); cv.focus(); };
  addEventListener('resize', usa); document.addEventListener('visibilitychange', usa);
  (async () => {
    let d = null; try { d = await fetch('/assistant/aprendizaje/mapa').then((r) => (r.ok ? r.json() : null)); } catch (e) { /* */ }
    const ej = !d || !d.nodes || d.nodes.length < 3; D = ej ? EJEMPLO : { nodes: d.nodes.slice(0, 500), edges: d.edges.filter((e) => e.a < 500 && e.b < 500) };
    const t0 = performance.now(); P = coloca(D.nodes, D.edges); pon(); $('info').textContent = (ej ? 'Cielo de ejemplo: aún no hay bastantes conceptos guardados de tus clases. ' : '') + `${D.nodes.length} conceptos y ${D.edges.length} relaciones, colocados en ${Math.round(performance.now() - t0)} ms.` + (gl ? '' : ' Tu navegador no tiene WebGL: usa la lista.');
    if (!gl) $('marco').hidden = true;
    $('lista').replaceChildren(...D.nodes.map((n, i) => [n, i]).sort((a, b) => a[0].term.localeCompare(b[0].term, 'es')).map(([n, i]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.i = i; b.textContent = n.term; b.setAttribute('aria-pressed', false); b.onclick = () => elige(i, true); return b; }));
    carga(); usa();
  })();
})();
