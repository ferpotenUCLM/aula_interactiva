# -*- coding: utf-8 -*-
"""Panel /analytics (spec 005): HTML + SVG sin librerías externas; cada gráfico tiene su tabla accesible."""

PAGE = r"""<!doctype html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Analytics — Aula Inclusiva</title>
<link rel="icon" href="/aula-icon.svg" type="image/svg+xml">
<style>
.viz-root{color-scheme:light;
  --surface-0:#f6f7f9;--surface-1:#ffffff;--line:#e3e5e8;--grid:#eceef1;
  --text-primary:#191919;--text-secondary:#5e5e5e;--focus:#1b64be;
  --series-1:#257de0;--series-2:#f47230;--series-3:#00b894;--neutral:#a3a3a3;
  --seq-0:#f1f3f6;--seq-1:#cce3fd;--seq-2:#9dc8f7;--seq-3:#6aabf1;--seq-4:#338ced;--seq-5:#2370cd;--seq-6:#1757ac;--seq-7:#0e3d7e;
  --good:#0a7d22;--warn:#b25e00;--info:#1b64be;--ref:#b42318}
@media (prefers-color-scheme:dark){:root:where(:not([data-theme="light"])) .viz-root{color-scheme:dark;
  --surface-0:#111214;--surface-1:#191919;--line:#333;--grid:#2a2a2a;
  --text-primary:#efefef;--text-secondary:#a8a8a8;--focus:#9dc8f7;
  --series-1:#338ced;--series-2:#e76624;--series-3:#00a888;--neutral:#6e6e6e;
  --seq-0:#232427;--seq-1:#0e3d7e;--seq-2:#1757ac;--seq-3:#2370cd;--seq-4:#338ced;--seq-5:#6aabf1;--seq-6:#9dc8f7;--seq-7:#cce3fd;
  --good:#3fbf5a;--warn:#f0a43a;--info:#6aabf1;--ref:#f97066}}
:root[data-theme="dark"] .viz-root{color-scheme:dark;
  --surface-0:#111214;--surface-1:#191919;--line:#333;--grid:#2a2a2a;
  --text-primary:#efefef;--text-secondary:#a8a8a8;--focus:#9dc8f7;
  --series-1:#338ced;--series-2:#e76624;--series-3:#00a888;--neutral:#6e6e6e;
  --seq-0:#232427;--seq-1:#0e3d7e;--seq-2:#1757ac;--seq-3:#2370cd;--seq-4:#338ced;--seq-5:#6aabf1;--seq-6:#9dc8f7;--seq-7:#cce3fd;
  --good:#3fbf5a;--warn:#f0a43a;--info:#6aabf1;--ref:#f97066}
*{box-sizing:border-box}
body{margin:0;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
.viz-root{background:var(--surface-0);color:var(--text-primary);min-height:100vh}
a{color:var(--focus)}
.skip{position:absolute;left:-999px}.skip:focus{left:1rem;top:1rem;background:var(--surface-1);padding:.5rem;z-index:9}
header.top{position:sticky;top:0;z-index:5;background:var(--surface-1);border-bottom:1px solid var(--line);padding:.7rem 1.2rem;display:flex;flex-wrap:wrap;gap:.6rem 1rem;align-items:center}
header.top h1{font-size:1.2rem;margin:0;flex:1 1 14rem}
.ctl{display:flex;gap:.4rem;flex-wrap:wrap;align-items:center}
button,select,.btn{font:inherit;font-size:.92rem;color:var(--text-primary);background:var(--surface-1);border:1px solid var(--line);border-radius:.55rem;padding:.35rem .75rem;min-height:2.4rem;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:.35rem}
button[aria-pressed=true]{background:var(--series-1);border-color:var(--series-1);color:#fff}
:focus-visible{outline:3px solid var(--focus);outline-offset:2px}
main{max-width:76rem;margin:0 auto;padding:1.2rem}
.lead{color:var(--text-secondary);margin:.2rem 0 1.2rem}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(9.5rem,1fr));gap:.8rem;margin-bottom:1.2rem}
.tile{background:var(--surface-1);border:1px solid var(--line);border-radius:.9rem;padding:.8rem 1rem}
.tile .v{font-size:1.9rem;font-weight:700;line-height:1.1;font-variant-numeric:tabular-nums}
.tile .k{color:var(--text-secondary);font-size:.85rem}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,34rem),1fr));gap:1rem}
section.card{background:var(--surface-1);border:1px solid var(--line);border-radius:1rem;padding:1rem 1.1rem;min-width:0}
section.card.wide{grid-column:1/-1}
section.card h2{font-size:1.05rem;margin:0 0 .15rem}
.sub{color:var(--text-secondary);font-size:.88rem;margin:0 0 .7rem}
figure{margin:0}
svg{display:block;width:100%;height:auto;overflow:visible}
svg text{fill:var(--text-secondary);font-size:12px}
svg .lbl{fill:var(--text-primary);font-size:12.5px}
svg .val{fill:var(--text-primary);font-size:12px;font-variant-numeric:tabular-nums}
svg .grid line{stroke:var(--grid);stroke-width:1}
svg .axis{stroke:var(--line);stroke-width:1}
svg .mark{cursor:default}
svg .mark:focus{outline:none}
svg .mark:focus-visible > rect,svg .mark:hover > rect,svg .mark:focus-visible > circle,svg .mark:hover > circle{stroke:var(--text-primary);stroke-width:2}
svg .hit{fill:transparent}
details.tbl{margin-top:.6rem}
details.tbl summary{cursor:pointer;color:var(--text-secondary);font-size:.88rem;min-height:2rem;display:flex;align-items:center}
table{border-collapse:collapse;width:100%;font-size:.88rem;font-variant-numeric:tabular-nums}
th,td{text-align:left;padding:.3rem .5rem;border-bottom:1px solid var(--line)}
th{color:var(--text-secondary);font-weight:600}
td.n,th.n{text-align:right}
.legend{display:flex;flex-wrap:wrap;gap:.3rem 1rem;font-size:.86rem;margin:.1rem 0 .5rem;padding:0;list-style:none}
.legend li{display:flex;align-items:center;gap:.4rem}
.sw{width:.85rem;height:.85rem;border-radius:3px;display:inline-block}
ul.ins{list-style:none;padding:0;margin:0;display:grid;gap:.5rem}
ul.ins li{display:flex;gap:.6rem;align-items:flex-start;padding:.55rem .7rem;border-radius:.7rem;border:1px solid var(--line);background:var(--surface-0)}
ul.ins .tag{font-size:.75rem;font-weight:700;text-transform:uppercase;letter-spacing:.04em;padding:.1rem .45rem;border-radius:.4rem;border:1.5px solid currentColor;white-space:nowrap}
.tag.info{color:var(--info)}.tag.tip{color:var(--good)}.tag.warn{color:var(--warn)}
.kw{display:grid;grid-template-columns:repeat(auto-fit,minmax(15rem,1fr));gap:.7rem}
.kw article{border:1px solid var(--line);border-radius:.8rem;padding:.6rem .8rem;background:var(--surface-0)}
.kw h3{font-size:.92rem;margin:0 0 .4rem}
.chips{display:flex;flex-wrap:wrap;gap:.35rem;margin:0;padding:0;list-style:none}
.chips li{border:1px solid var(--line);background:var(--surface-1);border-radius:999px;padding:.1rem .6rem;font-weight:600}
.phr{display:flex;flex-wrap:wrap;gap:.4rem;list-style:none;padding:0;margin:0}
.phr li{border-radius:.6rem;border:1px dashed var(--line);padding:.25rem .6rem}
.phr b{font-variant-numeric:tabular-nums;color:var(--text-secondary);font-weight:600;margin-left:.3rem}
#tip{position:fixed;pointer-events:none;z-index:20;background:var(--surface-1);color:var(--text-primary);border:1px solid var(--line);border-radius:.55rem;padding:.4rem .6rem;font-size:.85rem;box-shadow:0 6px 18px rgba(0,0,0,.22);max-width:18rem}
#tip[hidden]{display:none}
.empty{padding:2rem;text-align:center;color:var(--text-secondary)}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
@media (forced-colors:active){svg .mark rect,svg .mark circle{forced-color-adjust:none}}
@media (prefers-reduced-motion:no-preference){svg .mark rect{transition:opacity .15s}}
</style></head>
<body><div class="viz-root">
<a class="skip" href="#main">Saltar al contenido</a>
<header class="top">
  <h1>📊 Analytics de tus clases</h1>
  <div class="ctl" role="group" aria-label="Clases analizadas">
    <button type="button" data-n="0" aria-pressed="true">Todas</button>
    <button type="button" data-n="5" aria-pressed="false">Últimas 5</button>
    <button type="button" data-n="10" aria-pressed="false">Últimas 10</button>
  </div>
  <div class="ctl">
    <button type="button" id="demo" aria-pressed="false">🧪 Datos de ejemplo</button>
    <button type="button" id="theme" aria-label="Cambiar tema claro u oscuro">🌓 Tema</button>
    <a class="btn" href="/assistant/analytics/export" download>⬇ CSV</a>
    <a class="btn" href="/">← Volver al aula</a>
  </div>
</header>
<main id="main">
  <p class="lead" id="lead">Analizando tus clases… Todo se calcula en este equipo, sin enviar nada fuera.</p>
  <div class="tiles" id="tiles" aria-label="Resumen"></div>
  <div class="grid">
    <section class="card wide" aria-labelledby="h-ins"><h2 id="h-ins">💡 Conclusiones</h2>
      <p class="sub">Lo que dicen tus datos, en lenguaje claro.</p><ul class="ins" id="ins"></ul></section>
    <section class="card" aria-labelledby="h-top"><h2 id="h-top">Temas de los que más hablas</h2>
      <p class="sub">Veces que aparece cada tema (voz y pizarra) y en cuántas clases.</p><div id="c-top"></div></section>
    <section class="card" aria-labelledby="h-heat"><h2 id="h-heat">Evolución de los temas por clase</h2>
      <p class="sub">Cuanto más destaca la celda sobre el fondo, más se habló de ese tema en esa clase (ver escala).</p><div id="c-heat"></div></section>
    <section class="card wide" aria-labelledby="h-kw"><h2 id="h-kw">Palabras clave de cada clase</h2>
      <p class="sub">Calculadas con TF-IDF: lo que distingue a cada clase de las demás, no solo lo más repetido.</p><div class="kw" id="c-kw"></div>
      <h3 style="font-size:.95rem;margin:1rem 0 .4rem">Expresiones que más repites</h3><ul class="phr" id="c-phr"></ul></section>
    <section class="card" aria-labelledby="h-who"><h2 id="h-who">¿Quién habla?</h2>
      <p class="sub">Reparto de palabras por persona en cada clase.</p><div id="c-who"></div></section>
    <section class="card" aria-labelledby="h-wpm"><h2 id="h-wpm">Ritmo: palabras por minuto</h2>
      <p class="sub">La línea roja marca 160 ppm, el máximo cómodo para seguir subtítulos.</p><div id="c-wpm"></div></section>
    <section class="card" aria-labelledby="h-tl"><h2 id="h-tl">Actividad minuto a minuto</h2>
      <p class="sub"><label for="tl-s">Clase:</label> <select id="tl-s"></select></p><div id="c-tl"></div></section>
    <section class="card" aria-labelledby="h-read"><h2 id="h-read">Legibilidad de lo que se dice</h2>
      <p class="sub">Índice INFLESZ (Szigriszt-Pazos) para español: más alto = más fácil. Clave para dislexia y subtítulos.</p><div id="c-read"></div></section>
    <section class="card wide" aria-labelledby="h-q"><h2 id="h-q">Calidad de los datos y participación</h2>
      <p class="sub">Preguntas, capturas de pizarra, voces sin identificar y fragmentos descartados por ruido.</p><div id="c-q"></div></section>
  </div>
</main>
<div id="tip" role="tooltip" hidden></div>
</div>
<script>
(() => {
const NS = 'http://www.w3.org/2000/svg';
const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (n) => n == null ? '—' : Number(n).toLocaleString('es-ES');
const el = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.append(e); return e; };
const svgRoot = (w, h, label) => el('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': label });
const nice = (m) => { if (m <= 0) return 1; const p = 10 ** Math.floor(Math.log10(m)); const f = m / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };
const css = (v) => `var(${v})`;

/* Tooltip compartido: ratón y teclado */
const tip = $('#tip');
function bindTip(g, html) {
  g.setAttribute('tabindex', '0'); g.classList.add('mark');
  g.setAttribute('aria-label', html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
  const show = (x, y) => { tip.innerHTML = html; tip.hidden = false;
    const r = tip.getBoundingClientRect(); tip.style.left = Math.min(innerWidth - r.width - 8, x + 12) + 'px'; tip.style.top = Math.max(8, y - r.height - 10) + 'px'; };
  g.addEventListener('mousemove', (e) => show(e.clientX, e.clientY));
  g.addEventListener('mouseleave', () => { tip.hidden = true; });
  g.__showTip = () => { const b = g.getBoundingClientRect(); show(b.left + b.width / 2, b.top); };
  g.addEventListener('focus', g.__showTip);
  g.addEventListener('blur', () => { tip.hidden = true; });
}
addEventListener('keydown', (e) => { if (e.key === 'Escape') tip.hidden = true; });
addEventListener('scroll', () => {                 // con teclado el foco hace scroll: recolocar, no cerrar
  const a = document.activeElement;
  if (a && a.__showTip && !tip.hidden) a.__showTip(); else tip.hidden = true;
}, { passive: true });

function table(cols, rows, caption) {
  const d = document.createElement('details'); d.className = 'tbl';
  d.innerHTML = `<summary>Ver tabla de datos</summary><table><caption class="sr">${esc(caption)}</caption><thead><tr>${cols.map((c) => `<th scope="col" class="${c.n ? 'n' : ''}">${esc(c.t)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v, i) => `<td class="${cols[i].n ? 'n' : ''}">${esc(cols[i].n ? fmt(v) : v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  return d;
}
const empty = (box, t) => { box.innerHTML = `<p class="empty">${esc(t)}</p>`; };

/* Barras horizontales (una serie): temas */
function hbars(box, items, { label, valueKey, nameKey, extra, color = '--series-1' }) {
  box.replaceChildren();
  if (!items.length) return empty(box, 'Aún no hay suficientes datos.');
  const W = 560, rowH = 26, padL = 128, padR = 44, H = items.length * rowH + 26;
  const max = nice(Math.max(...items.map((d) => d[valueKey])));
  const s = svgRoot(W, H, label); const x = (v) => padL + (W - padL - padR) * v / max;
  const gg = el('g', { class: 'grid' }, s);
  for (let i = 0; i <= 4; i++) { const v = max * i / 4; el('line', { x1: x(v), x2: x(v), y1: 0, y2: H - 20 }, gg); const t = el('text', { x: x(v), y: H - 4, 'text-anchor': 'middle' }, s); t.textContent = fmt(v); }
  items.forEach((d, i) => {
    const y = i * rowH + 4, h = rowH - 8;
    const t = el('text', { x: padL - 8, y: y + h / 2 + 4, 'text-anchor': 'end', class: 'lbl' }, s); t.textContent = d[nameKey].length > 17 ? d[nameKey].slice(0, 16) + '…' : d[nameKey];
    const g = el('g', {}, s);
    el('rect', { class: 'hit', x: 0, y: y - 3, width: W, height: rowH }, g);
    const w = Math.max(2, x(d[valueKey]) - padL);
    el('path', { d: `M${padL},${y} h${w - 4} a4,4 0 0 1 4,4 v${h - 8} a4,4 0 0 1 -4,4 h${-(w - 4)} z`, fill: css(color) }, g);
    const v = el('text', { x: padL + w + 6, y: y + h / 2 + 4, class: 'val' }, s); v.textContent = fmt(d[valueKey]);
    bindTip(g, `<b>${esc(d[nameKey])}</b><br>${fmt(d[valueKey])} veces${extra ? ' · ' + extra(d) : ''}`);
  });
  box.append(s);
}

/* Mapa de calor: temas × clases (secuencial azul) */
function heatmap(box, H) {
  box.replaceChildren();
  if (!H.terms.length || !H.sessions.length) return empty(box, 'Aún no hay suficientes datos.');
  const cw = Math.max(46, Math.min(90, 420 / H.sessions.length)), ch = 26, padL = 112, padT = 44;
  const W = padL + cw * H.sessions.length + 4, Ht = padT + ch * H.terms.length + 4;
  const max = Math.max(1, ...H.values.flat());
  const s = svgRoot(W, Ht, 'Mapa de calor de temas por clase');
  H.sessions.forEach((l, j) => { const t = el('text', { x: padL + j * cw + cw / 2, y: padT - 10, 'text-anchor': 'middle' }, s); t.textContent = l.split(' ').slice(0, 2).join(' '); });
  H.terms.forEach((term, i) => {
    const t = el('text', { x: padL - 8, y: padT + i * ch + ch / 2 + 4, 'text-anchor': 'end', class: 'lbl' }, s); t.textContent = term.length > 15 ? term.slice(0, 14) + '…' : term;
    H.sessions.forEach((l, j) => {
      const v = H.values[i][j]; const step = v ? Math.min(7, 1 + Math.round(6 * v / max)) : 0;
      const g = el('g', {}, s);
      el('rect', { x: padL + j * cw + 1, y: padT + i * ch + 1, width: cw - 2, height: ch - 2, rx: 3, fill: css('--seq-' + step) }, g);
      bindTip(g, `<b>${esc(term)}</b> · ${esc(l)}<br>${v} ${v === 1 ? 'mención' : 'menciones'}`);
    });
  });
  box.append(s);
  const lg = document.createElement('p'); lg.className = 'sub'; lg.style.margin = '.4rem 0 0';
  lg.innerHTML = 'Escala: ' + [0, 2, 4, 7].map((k) => `<span class="sw" style="background:var(--seq-${k});vertical-align:middle;border:1px solid var(--line)"></span> ${k === 0 ? '0' : k === 7 ? fmt(max) : ''}`).join(' ');
  box.append(lg);
  box.append(table([{ t: 'Tema' }, ...H.sessions.map((l) => ({ t: l, n: 1 }))], H.terms.map((t, i) => [t, ...H.values[i]]), 'Menciones por tema y clase'));
}

/* Barras apiladas al 100 %: quién habla (máx. 3 personas + Otros/Sin identificar en gris) */
function who(box, sessions) {
  box.replaceChildren();
  const S = sessions.filter((s) => s.words);
  if (!S.length) return empty(box, 'Aún no hay intervenciones.');
  const tot = {}; S.forEach((s) => Object.entries(s.speakers).forEach(([k, v]) => { if (k !== 'Sin identificar') tot[k] = (tot[k] || 0) + v; }));
  const named = Object.keys(tot).sort((a, b) => tot[b] - tot[a]);
  const top = named.slice(0, 3), colorOf = {}; top.forEach((k, i) => { colorOf[k] = `--series-${i + 1}`; });
  const cats = [...top, ...(named.length > 3 ? ['Otras personas'] : []), 'Sin identificar'];
  const col = (k) => colorOf[k] || '--neutral';
  const ul = document.createElement('ul'); ul.className = 'legend';
  ul.innerHTML = cats.map((k) => `<li><span class="sw" style="background:var(${col(k)})${k === 'Sin identificar' ? ';background-image:repeating-linear-gradient(45deg,transparent 0 3px,rgba(255,255,255,.55) 3px 5px)' : ''}"></span>${esc(k)}</li>`).join('');
  box.append(ul);
  const W = 560, rowH = 34, padL = 96, H = S.length * rowH + 4;
  const s = svgRoot(W, H, 'Reparto de palabras por persona en cada clase');
  const defs = el('defs', {}, s); const pat = el('pattern', { id: 'hatch', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
  el('rect', { width: 6, height: 6, fill: css('--neutral') }, pat); el('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: 'rgba(255,255,255,.55)', 'stroke-width': 2 }, pat);
  const rows = [];
  S.forEach((ss, i) => {
    const y = i * rowH + 6, h = rowH - 14;
    const t = el('text', { x: padL - 8, y: y + h / 2 + 4, 'text-anchor': 'end', class: 'lbl' }, s); t.textContent = ss.label;
    const parts = {}; Object.entries(ss.speakers).forEach(([k, v]) => { const c = k === 'Sin identificar' ? k : (top.includes(k) ? k : 'Otras personas'); parts[c] = (parts[c] || 0) + v; });
    let x = padL; const span = W - padL - 6;
    cats.forEach((k) => {
      const v = parts[k] || 0; if (!v) return;
      const w = span * v / ss.words; const g = el('g', {}, s);
      el('rect', { x: x + 1, y, width: Math.max(1, w - 2), height: h, rx: 3, fill: k === 'Sin identificar' ? 'url(#hatch)' : css(col(k)) }, g);
      const pct = Math.round(100 * v / ss.words);
      if (w > 44) { const tt = el('text', { x: x + w / 2, y: y + h / 2 + 4, 'text-anchor': 'middle', style: 'fill:#fff;font-weight:600;font-size:11.5px' }, s); tt.textContent = pct + ' %'; tt.style.pointerEvents = 'none'; }
      bindTip(g, `<b>${esc(k)}</b> · ${esc(ss.label)}<br>${fmt(v)} palabras (${pct} %)`);
      x += w;
    });
    rows.push([ss.label, ...cats.map((k) => parts[k] || 0), ss.words]);
  });
  box.append(s);
  box.append(table([{ t: 'Clase' }, ...cats.map((k) => ({ t: k, n: 1 })), { t: 'Total', n: 1 }], rows, 'Palabras por persona y clase'));
}

/* Columnas con línea de referencia: palabras por minuto */
function wpm(box, sessions) {
  box.replaceChildren();
  const S = sessions.filter((s) => s.wpm);
  if (!S.length) return empty(box, 'Aún no hay datos de ritmo.');
  const W = 560, H = 230, padL = 40, padB = 34, padT = 12;
  const max = nice(Math.max(180, ...S.map((s) => s.wpm)));
  const s = svgRoot(W, H, 'Palabras por minuto en cada clase, con referencia de 160');
  const y = (v) => H - padB - (H - padB - padT) * v / max;
  const gg = el('g', { class: 'grid' }, s);
  for (let i = 0; i <= 4; i++) { const v = max * i / 4; el('line', { x1: padL, x2: W, y1: y(v), y2: y(v) }, gg); const t = el('text', { x: padL - 6, y: y(v) + 4, 'text-anchor': 'end' }, s); t.textContent = fmt(v); }
  const bw = Math.min(56, (W - padL) / S.length - 10);
  S.forEach((ss, i) => {
    const cx = padL + (W - padL) * (i + .5) / S.length; const g = el('g', {}, s);
    el('rect', { class: 'hit', x: cx - (W - padL) / S.length / 2, y: padT, width: (W - padL) / S.length, height: H - padB - padT }, g);
    const top = y(ss.wpm), h = H - padB - top;
    el('path', { d: `M${cx - bw / 2},${H - padB} v${-(h - 4)} a4,4 0 0 1 4,-4 h${bw - 8} a4,4 0 0 1 4,4 v${h - 4} z`, fill: css(ss.wpm > 160 ? '--series-2' : '--series-1') }, g);
    const v = el('text', { x: cx, y: top - 5, 'text-anchor': 'middle', class: 'val' }, s); v.textContent = ss.wpm;
    const l = el('text', { x: cx, y: H - padB + 16, 'text-anchor': 'middle' }, s); l.textContent = ss.label.split(' ').slice(0, 2).join(' ');
    bindTip(g, `<b>${esc(ss.label)}</b><br>${ss.wpm} palabras/min · ${fmt(ss.words)} palabras en ${ss.minutes} min${ss.wpm > 160 ? '<br>⚠ Por encima de 160' : ''}`);
  });
  el('line', { x1: padL, x2: W, y1: y(160), y2: y(160), stroke: css('--ref'), 'stroke-width': 2, 'stroke-dasharray': '6 4' }, s);
  const r = el('text', { x: W - 2, y: y(160) - 6, 'text-anchor': 'end', style: 'fill:var(--ref);font-weight:600' }, s); r.textContent = '160 ppm';
  el('line', { class: 'axis', x1: padL, x2: W, y1: H - padB, y2: H - padB }, s);
  box.append(s);
  box.append(table([{ t: 'Clase' }, { t: 'Palabras/min', n: 1 }, { t: 'Palabras', n: 1 }, { t: 'Minutos', n: 1 }], S.map((s) => [s.label, s.wpm, s.words, s.minutes]), 'Ritmo por clase'));
}

/* Línea de actividad minuto a minuto (con cruz y tooltip) */
function timeline(box, ss) {
  box.replaceChildren();
  if (!ss || !ss.timeline.length) return empty(box, 'Sin actividad registrada.');
  const D = ss.timeline, W = 560, H = 200, padL = 40, padB = 30, padT = 10;
  const max = nice(Math.max(...D, 1));
  const s = svgRoot(W, H, `Palabras por minuto a lo largo de la clase del ${ss.label}`);
  const x = (i) => padL + (W - padL - 10) * (D.length === 1 ? .5 : i / (D.length - 1));
  const y = (v) => H - padB - (H - padB - padT) * v / max;
  const gg = el('g', { class: 'grid' }, s);
  for (let i = 0; i <= 4; i++) { const v = max * i / 4; el('line', { x1: padL, x2: W, y1: y(v), y2: y(v) }, gg); const t = el('text', { x: padL - 6, y: y(v) + 4, 'text-anchor': 'end' }, s); t.textContent = fmt(v); }
  const step = Math.max(1, Math.ceil(D.length / 8));
  D.forEach((_, i) => { if (i % step === 0) { const t = el('text', { x: x(i), y: H - 10, 'text-anchor': 'middle' }, s); t.textContent = `min ${i + 1}`; } });
  el('path', { d: `M${x(0)},${y(0) + (y(D[0]) - y(0))} ` + D.map((v, i) => `L${x(i)},${y(v)}`).join(' ') + ` L${x(D.length - 1)},${H - padB} L${x(0)},${H - padB} Z`, fill: css('--series-1'), opacity: .14 }, s);
  el('path', { d: D.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join(' '), fill: 'none', stroke: css('--series-1'), 'stroke-width': 2, 'stroke-linejoin': 'round' }, s);
  const cross = el('line', { y1: padT, y2: H - padB, stroke: css('--text-secondary'), 'stroke-width': 1, 'stroke-dasharray': '3 3', visibility: 'hidden' }, s);
  D.forEach((v, i) => {
    const g = el('g', {}, s);
    const half = (W - padL) / Math.max(1, D.length) / 2;
    el('rect', { class: 'hit', x: x(i) - half, y: padT, width: half * 2, height: H - padB - padT }, g);
    el('circle', { cx: x(i), cy: y(v), r: 4.5, fill: css('--series-1'), stroke: css('--surface-1'), 'stroke-width': 2 }, g);
    bindTip(g, `<b>Minuto ${i + 1}</b><br>${fmt(v)} palabras`);
    const on = () => { cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible'); };
    g.addEventListener('mouseenter', on); g.addEventListener('focus', on);
    g.addEventListener('mouseleave', () => cross.setAttribute('visibility', 'hidden'));
  });
  el('line', { class: 'axis', x1: padL, x2: W, y1: H - padB, y2: H - padB }, s);
  box.append(s);
  const peak = D.indexOf(Math.max(...D));
  const p = document.createElement('p'); p.className = 'sub'; p.style.margin = '.4rem 0 0';
  p.textContent = `Momento más intenso: minuto ${peak + 1} (${D[peak]} palabras).`;
  box.append(p);
  box.append(table([{ t: 'Minuto', n: 1 }, { t: 'Palabras', n: 1 }], D.map((v, i) => [i + 1, v]), 'Actividad por minuto'));
}

/* Legibilidad: puntos sobre bandas INFLESZ */
function readability(box, sessions) {
  box.replaceChildren();
  const S = sessions.filter((s) => s.readability);
  if (!S.length) return empty(box, 'Hace falta algo más de texto (20 palabras por clase).');
  const W = 560, rowH = 30, padL = 96, padT = 34, H = padT + S.length * rowH + 8;
  const s = svgRoot(W, H, 'Índice de legibilidad INFLESZ por clase');
  const x = (v) => padL + (W - padL - 8) * v / 100;
  const bands = [[0, 40, 'Muy difícil'], [40, 55, 'Algo difícil'], [55, 65, 'Normal'], [65, 80, 'Bastante fácil'], [80, 100, 'Muy fácil']];
  bands.forEach(([a, b, l], i) => {
    el('rect', { x: x(a), y: padT - 4, width: x(b) - x(a) - 2, height: S.length * rowH, fill: css('--seq-' + (i + 1)), opacity: .22, rx: 3 }, s);
    const t = el('text', { x: (x(a) + x(b)) / 2, y: padT - 12, 'text-anchor': 'middle', style: 'font-size:11px' }, s); t.textContent = l;
  });
  S.forEach((ss, i) => {
    const cy = padT + i * rowH + rowH / 2 - 4;
    const t = el('text', { x: padL - 8, y: cy + 4, 'text-anchor': 'end', class: 'lbl' }, s); t.textContent = ss.label;
    const g = el('g', {}, s); const r = ss.readability;
    el('rect', { class: 'hit', x: padL, y: cy - rowH / 2, width: W - padL, height: rowH }, g);
    el('circle', { cx: x(r.score), cy, r: 7, fill: css('--series-1'), stroke: css('--surface-1'), 'stroke-width': 2 }, g);
    const v = el('text', { x: x(r.score) + (r.score > 88 ? -12 : 12), y: cy + 4, 'text-anchor': r.score > 88 ? 'end' : 'start', class: 'val' }, s); v.textContent = r.score;
    bindTip(g, `<b>${esc(ss.label)}</b><br>INFLESZ ${r.score}: ${esc(r.label)}<br>${r.words_per_sentence} palabras por frase · ${r.syllables_per_word} sílabas por palabra`);
  });
  box.append(s);
  box.append(table([{ t: 'Clase' }, { t: 'INFLESZ', n: 1 }, { t: 'Nivel' }, { t: 'Palabras/frase', n: 1 }, { t: 'Sílabas/palabra', n: 1 }],
    S.map((s) => [s.label, s.readability.score, s.readability.label, s.readability.words_per_sentence, s.readability.syllables_per_word]), 'Legibilidad por clase'));
}

function quality(box, sessions) {
  box.replaceChildren();
  if (!sessions.length) return empty(box, 'Sin clases.');
  box.append(table([{ t: 'Clase' }, { t: 'Minutos', n: 1 }, { t: 'Intervenciones', n: 1 }, { t: 'Preguntas', n: 1 }, { t: 'Pizarra', n: 1 },
    { t: 'Vocabulario', n: 1 }, { t: 'Diversidad léxica', n: 1 }, { t: '% sin identificar', n: 1 }, { t: 'Ruido descartado', n: 1 }],
  sessions.map((s) => [s.label, s.minutes, s.interventions, s.questions, s.boards, s.vocabulary, s.lexical_diversity,
    s.unidentified_ratio == null ? null : Math.round(s.unidentified_ratio * 100), s.noise]), 'Calidad y participación por clase'));
  box.querySelector('details').open = true;
  box.querySelector('summary').textContent = 'Tabla por clase';
}

let DATA = null; let N = 0; let DEMO = false;
async function load(n) {
  if (n !== undefined) N = n;
  $('#lead').textContent = 'Analizando tus clases…';
  try {
    const r = await fetch(`/assistant/analytics/data?sessions=${N}&demo=${DEMO ? 1 : 0}`);
    if (!r.ok) throw new Error(r.status);
    DATA = await r.json();
  } catch (e) { $('#lead').textContent = 'No he podido cargar los datos (' + e.message + ').'; return; }
  render(DATA);
}
function render(A) {
  const sm = A.summary;
  $('#lead').textContent = A.demo
    ? `🧪 DATOS DE EJEMPLO: ${sm.sessions} clases simuladas de DSSII. No son tus clases; pulsa «Datos de ejemplo» otra vez para volver a las tuyas.`
    : sm.sessions
    ? `${sm.sessions} ${sm.sessions === 1 ? 'clase analizada' : 'clases analizadas'}. Todo se calcula en este equipo, sin enviar nada fuera.`
    : 'Aún no hay clases guardadas: pulsa «Fin de clase» al terminar una sesión.';
  const tiles = [['Clases', sm.sessions], ['Minutos grabados', sm.minutes], ['Intervenciones', sm.interventions], ['Palabras', sm.words],
    ['Vocabulario distinto', sm.vocabulary], ['Preguntas', sm.questions], ['Capturas de pizarra', sm.boards], ['Palabras por minuto', sm.wpm]];
  $('#tiles').innerHTML = tiles.map(([k, v]) => `<div class="tile"><div class="v">${fmt(v)}</div><div class="k">${esc(k)}</div></div>`).join('');
  const TAG = { info: 'Dato', tip: 'Consejo', warn: 'Atención' };
  $('#ins').innerHTML = A.insights.map((i) => `<li><span class="tag ${i.level}">${TAG[i.level] || 'Dato'}</span><span>${esc(i.text)}</span></li>`).join('');
  hbars($('#c-top'), A.topics.slice(0, 12), { label: 'Temas más frecuentes', valueKey: 'count', nameKey: 'term', extra: (d) => `en ${d.sessions} ${d.sessions === 1 ? 'clase' : 'clases'}` });
  $('#c-top').append(table([{ t: 'Tema' }, { t: 'Veces', n: 1 }, { t: 'Clases', n: 1 }], A.topics.map((t) => [t.term, t.count, t.sessions]), 'Temas más frecuentes'));
  heatmap($('#c-heat'), A.heatmap);
  $('#c-kw').innerHTML = A.sessions.length ? A.sessions.slice().reverse().map((s) => `<article><h3>${esc(s.label)}</h3><ul class="chips">${
    s.keywords.map((k, i) => `<li style="font-size:${(1.08 - i * 0.05).toFixed(2)}rem" title="Relevancia ${k.score}">${esc(k.term)}</li>`).join('') || '<li>—</li>'}</ul></article>`).join('')
    : '<p class="empty">Sin clases.</p>';
  $('#c-phr').innerHTML = A.phrases.length ? A.phrases.map((p) => `<li>«${esc(p.phrase)}»<b>${p.count}×</b></li>`).join('') : '<li>Aún no hay expresiones repetidas.</li>';
  who($('#c-who'), A.sessions);
  wpm($('#c-wpm'), A.sessions);
  const sel = $('#tl-s'); sel.innerHTML = A.sessions.slice().reverse().map((s) => `<option value="${esc(s.id)}">${esc(s.label)}</option>`).join('');
  const drawTl = () => timeline($('#c-tl'), A.sessions.find((s) => s.id === sel.value));
  sel.onchange = drawTl; drawTl();
  readability($('#c-read'), A.sessions);
  quality($('#c-q'), A.sessions);
}

document.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('[data-n]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  load(+b.dataset.n);
}));
$('#demo').addEventListener('click', (e) => { DEMO = !DEMO; e.currentTarget.setAttribute('aria-pressed', String(DEMO)); load(); });
const root = document.documentElement;
const saved = localStorage.getItem('aula.analytics.theme'); if (saved) root.dataset.theme = saved;
$('#theme').addEventListener('click', () => {
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = dark ? 'light' : 'dark'; localStorage.setItem('aula.analytics.theme', root.dataset.theme);
});
load(0);
})();
</script>
</body></html>"""
