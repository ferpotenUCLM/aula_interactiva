/* Ilustraciones SVG de la Zona de estudio: plantas (8 especies × 6 etapas), jardín y cabaña. Sin imágenes externas. */
(() => {
  'use strict';
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ── Flores por especie (centradas en 0,0) ── */
  const FLOWER = {
    girasol: (s) => `<g transform="scale(${s})">${Array.from({ length: 12 }, (_, i) => `<ellipse rx="4" ry="11" cy="-12" fill="#f4c430" transform="rotate(${i * 30})"/>`).join('')}<circle r="8" fill="#7a4a1d"/><circle r="5" fill="#5a3412"/></g>`,
    lavanda: (s) => `<g transform="scale(${s})">${Array.from({ length: 7 }, (_, i) => `<ellipse cx="${i % 2 ? 3 : -3}" cy="${-i * 4.5}" rx="3.6" ry="3" fill="${i % 3 ? '#9b7fd1' : '#7d5fc0'}"/>`).join('')}</g>`,
    bonsai: (s) => `<g transform="scale(${s})"><circle cx="-9" cy="-3" r="10" fill="#4f8a3f"/><circle cx="8" cy="-6" r="11" fill="#5f9c4a"/><circle cx="0" cy="-14" r="10" fill="#6fae55"/><circle cx="4" cy="-8" r="2" fill="#f5b7c7"/><circle cx="-6" cy="-12" r="2" fill="#f5b7c7"/></g>`,
    rosa: (s) => `<g transform="scale(${s})"><circle r="9" fill="#d9465f"/><path d="M-6 -2 Q0 -10 6 -2 Q0 4 -6 -2Z" fill="#b8324b"/><path d="M-3 -1 Q0 -5 3 -1" stroke="#8f2238" stroke-width="1.5" fill="none"/></g>`,
    tulipan: (s) => `<g transform="scale(${s})"><path d="M-9 -4 Q-10 -16 -4 -18 L0 -10 L4 -18 Q10 -16 9 -4 Q0 6 -9 -4Z" fill="#f07a3a"/><path d="M-4 -18 L0 -10 L4 -18 Q0 -22 -4 -18Z" fill="#e45d26"/></g>`,
    cactus: (s) => `<g transform="scale(${s})">${Array.from({ length: 6 }, (_, i) => `<ellipse rx="3" ry="6" cy="-6" fill="#f28ab0" transform="rotate(${i * 60})"/>`).join('')}<circle r="3" fill="#f6d365"/></g>`,
    helecho: (s) => `<g transform="scale(${s})"><circle r="4" fill="#9ccc65"/><path d="M0 0 q6 -6 2 -12" stroke="#7cb342" stroke-width="3" fill="none" stroke-linecap="round"/></g>`,
    margarita: (s) => `<g transform="scale(${s})">${Array.from({ length: 14 }, (_, i) => `<ellipse rx="3" ry="9" cy="-10" fill="#fff" stroke="#e6e0d0" stroke-width=".6" transform="rotate(${i * 25.7})"/>`).join('')}<circle r="5.5" fill="#f6c23e"/></g>`,
  };
  const LEAF = (x, y, rot, s, c) => `<path d="M0 0 Q8 -8 18 0 Q8 8 0 0Z" fill="${c}" transform="translate(${x} ${y}) rotate(${rot}) scale(${s})"/>`;

  /* Planta: caja 100×140, suelo en y=128 */
  function plant(species, stage, opts = {}) {
    const g = (b) => `<g class="${opts.still ? '' : 'sway'}">${b}</g>`;
    const green = species === 'cactus' ? '#5d9c59' : species === 'lavanda' ? '#7a9e6b' : '#4e9a52';
    const green2 = species === 'cactus' ? '#4b8748' : '#3f8645';
    const soil = `<ellipse cx="50" cy="129" rx="30" ry="7" fill="#7b5a3c"/><ellipse cx="50" cy="127" rx="24" ry="5" fill="#94704c"/>`;
    if (stage <= 0) {
      return soil + `<ellipse cx="50" cy="123" rx="6" ry="4.5" fill="#a77b4f"/><path d="M50 119 q2 -3 0 -5" stroke="#6b8f3e" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    }
    if (stage === 1) {
      return soil + g(`<path d="M50 126 L50 108" stroke="${green}" stroke-width="3" stroke-linecap="round"/>${LEAF(50, 110, -150, 0.8, green)}${LEAF(50, 110, -30, 0.8, green2)}`);
    }
    const h = [0, 0, 40, 62, 80, 92][stage];
    const top = 126 - h;
    let body = '';
    if (species === 'cactus') {
      const w = 9 + stage * 2;
      body += `<rect x="${50 - w / 2}" y="${top}" width="${w}" height="${h}" rx="${w / 2}" fill="${green}"/>`;
      if (stage >= 3) body += `<path d="M${50 - w / 2} ${top + h * .45} h-10 q-5 0 -5 -6 v-14" stroke="${green}" stroke-width="${w * .7}" fill="none" stroke-linecap="round"/>`;
      if (stage >= 4) body += `<path d="M${50 + w / 2} ${top + h * .6} h9 q5 0 5 -6 v-10" stroke="${green2}" stroke-width="${w * .6}" fill="none" stroke-linecap="round"/>`;
      body += Array.from({ length: stage * 3 }, (_, i) => `<path d="M${50 - w / 2 + 2 + (i * 7) % (w - 2)} ${top + 8 + (i * 13) % (h - 10)} l-2 -2" stroke="#e8f0d8" stroke-width="1"/>`).join('');
    } else if (species === 'bonsai') {
      body += `<path d="M50 126 C46 ${top + h * .6} 58 ${top + h * .4} 50 ${top + 10}" stroke="#7a5230" stroke-width="${3 + stage}" fill="none" stroke-linecap="round"/>`;
      if (stage >= 3) body += `<path d="M51 ${top + h * .45} q12 -4 16 -12" stroke="#7a5230" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    } else if (species === 'helecho') {
      const fr = 2 + stage;
      body += Array.from({ length: fr }, (_, i) => {
        const a = -70 + i * (140 / (fr - 1)); const len = h * (0.75 + (i % 2) * .25);
        return `<g transform="translate(50 126) rotate(${a})"><path d="M0 0 Q4 ${-len / 2} 0 ${-len}" stroke="${green2}" stroke-width="2" fill="none"/>${Array.from({ length: 6 }, (_, j) => LEAF(0, -len * (j + 1) / 7, j % 2 ? -20 : -160, .45, green)).join('')}</g>`;
      }).join('');
    } else {
      body += `<path d="M50 126 Q47 ${top + h / 2} 50 ${top}" stroke="${green2}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
      const nl = stage + 1;
      for (let i = 0; i < nl; i++) {
        const y = 122 - (h * (i + 1)) / (nl + 1.2);
        body += LEAF(50, y, i % 2 ? -25 : -155, species === 'lavanda' ? .6 : .9, i % 2 ? green : green2);
      }
    }
    // flores / copa
    if (stage >= 3) {
      const spots = species === 'bonsai' ? [[50, top + 6, 1.4], ...(stage >= 4 ? [[66, top + h * .45 - 14, .9]] : [])]
        : species === 'cactus' ? [[50, top - 2, .9]]
        : species === 'helecho' ? []
        : stage === 3 ? [[50, top, 1]] : [[50, top, 1.15], [34, top + 22, .75], [66, top + 16, .8], ...(stage >= 5 ? [[42, top + 40, .6], [60, top + 36, .65]] : [])];
      spots.forEach(([x, y, s]) => {
        if (!(species === 'bonsai' || species === 'cactus') && (x !== 50)) body += `<path d="M50 ${y + 18} Q${(x + 50) / 2} ${y + 10} ${x} ${y}" stroke="${green2}" stroke-width="2" fill="none"/>`;
        body += `<g transform="translate(${x} ${y})">${FLOWER[species](s)}</g>`;
      });
    } else if (stage === 2 && species !== 'helecho' && species !== 'cactus') {
      body += `<circle cx="50" cy="${top}" r="4" fill="${species === 'bonsai' ? '#6fae55' : '#b6d98a'}"/>`;
    }
    let extra = '';
    if (stage >= 5) {
      extra = `<g class="twinkle">${[[22, 40], [80, 30], [70, 70], [28, 80]].map(([x, y]) => `<path d="M${x} ${y - 4} L${x + 1} ${y - 1} L${x + 4} ${y} L${x + 1} ${y + 1} L${x} ${y + 4} L${x - 1} ${y + 1} L${x - 4} ${y} L${x - 1} ${y - 1}Z" fill="#ffd95a"/>`).join('')}</g>`;
    }
    const pot = species === 'bonsai' ? `<path d="M30 124 h40 l-5 10 h-30z" fill="#3f6f8f"/><rect x="28" y="121" width="44" height="5" rx="2" fill="#4c86ab"/>` : soil;
    return pot + g(body) + extra;
  }

  /* Jardín completo: parcelas por tema */
  let uid = 0;
  function garden(topics, { width = 900, compact = false } = {}) {
    const u = "g" + (++uid);
    const hour = new Date().getHours();
    const night = hour < 7 || hour >= 21, dusk = hour >= 19 && hour < 21;
    const sky = night ? ['#0f1d3a', '#2a3d66'] : dusk ? ['#f6a96b', '#fbd5a5'] : ['#9fd3f2', '#e4f4fb'];
    const n = Math.max(topics.length, 1);
    const perRow = compact ? n : Math.min(n, width < 600 ? 3 : 5);
    const rows = Math.ceil(n / perRow);
    const cellW = width / perRow, cellH = compact ? 150 : 175;
    const H = compact ? 150 : 120 + rows * cellH;
    let s = `<svg viewBox="0 0 ${width} ${H}" role="${compact ? 'img' : 'group'}" aria-label="Jardín de temas">
<defs><linearGradient id="${u}sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient>
<linearGradient id="${u}grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${night ? '#2d5a3a' : '#9ccf7a'}"/><stop offset="1" stop-color="${night ? '#1d3d28' : '#6fae55'}"/></linearGradient></defs>
<rect width="${width}" height="${H}" fill="url(#${u}sky)"/>`;
    if (!compact) {
      s += night ? `<circle cx="${width - 90}" cy="60" r="26" fill="#f4f1de"/><circle cx="${width - 80}" cy="54" r="24" fill="#2a3d66"/>`
        + Array.from({ length: 24 }, (_, i) => `<circle class="twinkle" style="animation-delay:${(i % 7) * .2}s" cx="${(i * 137) % width}" cy="${(i * 53) % 90 + 8}" r="1.4" fill="#fff"/>`).join('')
        : `<circle cx="${width - 90}" cy="62" r="30" fill="#ffd95a" opacity=".95"/>` + [[120, 50], [380, 34], [620, 70]].map(([x, y]) => `<g opacity=".9"><ellipse cx="${x}" cy="${y}" rx="38" ry="14" fill="#fff"/><ellipse cx="${x + 22}" cy="${y - 8}" rx="24" ry="14" fill="#fff"/></g>`).join('');
      s += `<path d="M0 ${120} Q${width * .25} 70 ${width * .5} 110 T${width} 100 V${H} H0Z" fill="${night ? '#24452f' : '#b7dc98'}" opacity=".8"/>`;
    }
    s += `<rect y="${compact ? 70 : 115}" width="${width}" height="${H}" fill="url(#${u}grass)"/>`;
    topics.forEach((t, i) => {
      const col = i % perRow, row = Math.floor(i / perRow);
      const x = col * cellW + cellW / 2 - 50, y = compact ? 8 : 120 + row * cellH;
      const sc = compact ? 1 : 1.05;
      s += `<g class="plant" data-topic="${esc(t.topic)}" ${compact ? '' : `tabindex="0" role="button" aria-label="${esc(t.topic)}: ${esc(t.name)}${t.accuracy != null ? ', aciertas el ' + Math.round(t.accuracy * 100) + ' %' : ''}"`} transform="translate(${x} ${y}) scale(${sc})">
<ellipse class="plot" cx="50" cy="130" rx="36" ry="9" fill="rgba(0,0,0,.12)" stroke="transparent"/>${plant(t.species, t.stage)}
${compact ? '' : `<g transform="translate(50 152)"><rect x="-58" y="-11" width="116" height="22" rx="11" fill="rgba(255,253,248,.92)" stroke="#d9cdb3"/><text text-anchor="middle" y="5" font-size="12" font-weight="700" fill="#23302a">${esc(t.topic.length > 18 ? t.topic.slice(0, 17) + '…' : t.topic)}</text></g>`}</g>`;
    });
    return s + '</svg>';
  }

  /* ── Cabaña ── */
  const WALL = { wall_cream: ['#f3e6c8', '#e8d6ae'], wall_sage: ['#cfe0c3', '#b7cfa7'], wall_lilac: ['#e2d5f0', '#cdbbe3'], wall_wood: ['#c99a6b', '#b5865a'] };
  const ROOF = { roof_red: '#b5523b', roof_blue: '#33466b', roof_moss: '#5f7f3e' };
  function cabin(eq) {
    const has = (id) => eq.includes(id);
    const wallId = eq.find((e) => WALL[e]) || 'wall_cream', roofId = eq.find((e) => ROOF[e]) || 'roof_red';
    const [w1, w2] = WALL[wallId];
    const hour = new Date().getHours(); const night = hour < 7 || hour >= 20;
    const lampOn = night;
    let s = `<svg viewBox="0 0 640 440" role="img" aria-label="Tu cabaña con ${eq.length} objetos">
<defs><linearGradient id="csky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${night ? '#14234a' : '#a9daf5'}"/><stop offset="1" stop-color="${night ? '#3a4f80' : '#eaf6fb'}"/></linearGradient>
<pattern id="planks" width="40" height="14" patternUnits="userSpaceOnUse"><rect width="40" height="14" fill="#a8774d"/><path d="M0 13.5 H40 M20 0 V14" stroke="#8d6240" stroke-width="1.2"/></pattern>
<radialGradient id="glow"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".9"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient></defs>
<rect width="640" height="440" fill="url(#csky)"/>
${night ? Array.from({ length: 18 }, (_, i) => `<circle class="twinkle" style="animation-delay:${(i % 5) * .3}s" cx="${(i * 97) % 640}" cy="${(i * 41) % 110 + 10}" r="1.3" fill="#fff"/>`).join('') : '<circle cx="560" cy="60" r="28" fill="#ffd95a"/>'}
<path d="M0 360 Q160 330 320 352 T640 345 V440 H0Z" fill="${night ? '#2d5a3a' : '#8fc46c'}"/>
<rect y="380" width="640" height="60" fill="${night ? '#24452f' : '#79b25a'}"/>`;
    // chimenea exterior + humo
    if (has('fireplace')) s += `<rect x="430" y="70" width="34" height="70" fill="#8a5a44"/><rect x="426" y="64" width="42" height="10" fill="#6f4535"/>` +
      [0, 1.3, 2.6].map((d) => `<circle class="smoke" style="animation-delay:${d}s" cx="447" cy="55" r="10" fill="#e9e6e1"/>`).join('');
    // tejado y muros
    s += `<polygon points="90,170 320,52 550,170" fill="${ROOF[roofId]}"/>
<polygon points="110,170 320,64 530,170" fill="${ROOF[roofId]}" opacity=".85"/>
${Array.from({ length: 6 }, (_, i) => `<path d="M${130 + i * 10} ${160 - i * 18} H${510 - i * 10}" stroke="rgba(0,0,0,.12)" stroke-width="2"/>`).join('')}
<rect x="120" y="170" width="400" height="200" fill="${w1}"/>
<rect x="120" y="170" width="400" height="200" fill="none" stroke="${w2}" stroke-width="8"/>
<rect x="128" y="318" width="384" height="52" fill="url(#planks)"/>
<rect x="120" y="366" width="400" height="10" fill="#7a5230"/>`;
    // ventana
    s += `<rect x="370" y="196" width="96" height="78" rx="6" fill="${night ? '#1d2c55' : '#bfe6fb'}" stroke="#7a5230" stroke-width="6"/><path d="M418 196 V274 M370 235 H466" stroke="#7a5230" stroke-width="4"/>
${night ? '<circle cx="448" cy="214" r="7" fill="#f4f1de"/>' : '<path d="M380 262 q16 -18 32 0" stroke="#8fc46c" stroke-width="5" fill="none"/>'}`;
    if (has('curtains')) s += `<path d="M362 190 h30 q-6 44 6 90 h-36z" fill="#e9dcc3"/><path d="M474 190 h-30 q6 44 -6 90 h36z" fill="#e9dcc3"/><rect x="356" y="186" width="124" height="7" rx="3" fill="#7a5230"/>`;
    if (has('painting_sunset')) s += `<rect x="160" y="196" width="80" height="58" rx="4" fill="#7a5230"/><rect x="166" y="202" width="68" height="46" fill="#f6a96b"/><circle cx="200" cy="232" r="10" fill="#ffd95a"/><path d="M166 240 Q190 228 234 242 V248 H166Z" fill="#6f8f5a"/>`;
    if (has('painting_map')) s += `<rect x="252" y="200" width="84" height="56" rx="3" fill="#e9d6a8" stroke="#9a7a4a" stroke-width="3"/><path d="M262 214 q14 6 22 -2 t24 8 M270 236 q10 -8 26 0 t26 -4" stroke="#9a7a4a" stroke-width="2" fill="none" stroke-dasharray="4 3"/><text x="318" y="250" font-size="12" fill="#b5523b">✕</text>`;
    if (has('lamp_fairy')) s += `<path d="M126 186 Q220 204 320 186 T514 186" stroke="#5b4a3a" stroke-width="1.5" fill="none"/>` +
      Array.from({ length: 14 }, (_, i) => { const x = 136 + i * 27; const y = 188 + Math.sin(i / 2) * 6 + 6; return `<circle class="twinkle" style="animation-delay:${(i % 4) * .25}s" cx="${x}" cy="${y}" r="4.5" fill="${['#ffd95a', '#f28ab0', '#9fe0c0', '#9cc8ff'][i % 4]}"/>`; }).join('');
    if (has('shelf_books')) s += `<rect x="134" y="250" width="70" height="8" fill="#7a5230"/><rect x="134" y="292" width="70" height="8" fill="#7a5230"/>` +
      [['#c8664a', 10, 34], ['#2f6b4f', 9, 30], ['#f2b33d', 11, 36], ['#33466b', 8, 28], ['#9b7fd1', 10, 33]].map(([c, w, h], i) => `<rect x="${138 + i * 13}" y="${250 - h}" width="${w}" height="${h}" fill="${c}" rx="1.5"/>`).join('') +
      [['#d9465f', 12, 30], ['#4b9fd6', 9, 26], ['#8fb573', 11, 32]].map(([c, w, h], i) => `<rect x="${140 + i * 15}" y="${292 - h}" width="${w}" height="${h}" fill="${c}" rx="1.5"/>`).join('') +
      `<circle cx="192" cy="282" r="8" fill="#6fae55"/><rect x="186" y="284" width="12" height="8" fill="#c8664a"/>`;
    if (has('fireplace')) s += `<rect x="404" y="282" width="96" height="76" rx="6" fill="#9a6a52"/><rect x="398" y="276" width="108" height="10" rx="3" fill="#7a4e3c"/><rect x="420" y="302" width="64" height="56" rx="30" fill="#2a1c16"/>
<g class="flame"><path d="M452 356 q-18 -14 -6 -36 q4 12 10 6 q2 -14 10 -20 q10 22 -2 50z" fill="#f28a2e"/><path d="M452 356 q-8 -8 -2 -20 q4 8 8 2 q6 10 -6 18z" fill="#ffd95a"/></g>
<circle cx="452" cy="330" r="56" fill="url(#glow)" opacity=".6"/>`;
    if (has('lamp_floor')) s += `${lampOn ? '<circle cx="224" cy="230" r="60" fill="url(#glow)"/>' : ''}<path d="M208 214 h32 l-8 -22 h-16z" fill="#f2b33d"/><rect x="222" y="214" width="4" height="130" fill="#5b4a3a"/><ellipse cx="224" cy="346" rx="16" ry="5" fill="#5b4a3a"/>`;
    if (has('rug_round')) s += `<ellipse cx="300" cy="352" rx="110" ry="16" fill="#c8664a"/><ellipse cx="300" cy="352" rx="88" ry="11" fill="none" stroke="#f2b33d" stroke-width="3" stroke-dasharray="6 5"/>`;
    if (has('rug_stripes')) s += `<rect x="200" y="338" width="200" height="26" rx="6" fill="#2f6b4f"/>${[0, 1, 2, 3, 4].map((i) => `<rect x="${212 + i * 38}" y="338" width="14" height="26" fill="#f3e6c8"/>`).join('')}`;
    if (has('armchair')) s += `<rect x="224" y="290" width="70" height="48" rx="14" fill="#3f8a66"/><rect x="216" y="300" width="16" height="44" rx="8" fill="#2f6b4f"/><rect x="286" y="300" width="16" height="44" rx="8" fill="#2f6b4f"/><rect x="230" y="318" width="58" height="18" rx="6" fill="#4fa07a"/><rect x="222" y="344" width="6" height="12" fill="#5a3a22"/><rect x="290" y="344" width="6" height="12" fill="#5a3a22"/>`;
    if (has('sofa')) s += `<rect x="210" y="288" width="150" height="46" rx="16" fill="#c8664a"/><rect x="200" y="300" width="22" height="46" rx="10" fill="#a9503a"/><rect x="348" y="300" width="22" height="46" rx="10" fill="#a9503a"/><rect x="218" y="316" width="66" height="20" rx="7" fill="#de7a5d"/><rect x="288" y="316" width="64" height="20" rx="7" fill="#de7a5d"/><rect x="216" y="346" width="6" height="10" fill="#5a3a22"/><rect x="350" y="346" width="6" height="10" fill="#5a3a22"/>`;
    if (has('plant_pot')) s += `<path d="M478 330 l6 28 h28 l6 -28z" fill="#c8664a"/>` + [[-150, .9], [-110, 1], [-70, 1], [-30, .9], [-90, 1.1]].map(([r, sc]) => `<path d="M0 0 Q12 -14 30 -4 Q14 8 0 0Z" fill="#2f7d4a" transform="translate(498 330) rotate(${r}) scale(${sc})"/>`).join('');
    if (has('cat')) s += `<g transform="translate(286 334)"><ellipse cx="0" cy="8" rx="26" ry="12" fill="#e08a3c"/><circle cx="-20" cy="2" r="10" fill="#e08a3c"/><path d="M-28 -4 l3 -9 l5 7z M-17 -5 l4 -8 l3 8z" fill="#e08a3c"/><path d="M-24 2 q2 2 4 0 M-17 2 q2 2 4 0" stroke="#5a3412" stroke-width="1.3" fill="none"/><path class="tail" d="M24 10 q18 -2 14 -16" stroke="#e08a3c" stroke-width="6" fill="none" stroke-linecap="round"/><text x="10" y="-10" font-size="11" fill="#5d6b63" class="twinkle">z</text></g>`;
    if (has('dog')) s += `<g transform="translate(330 330)"><ellipse cx="0" cy="10" rx="28" ry="13" fill="#b8865a"/><circle cx="-24" cy="0" r="12" fill="#b8865a"/><ellipse cx="-31" cy="2" rx="5" ry="10" fill="#8d6240"/><circle cx="-28" cy="-2" r="1.8" fill="#23302a"/><circle cx="-35" cy="3" r="2.2" fill="#23302a"/><path class="tail" d="M26 6 q14 -8 10 -18" stroke="#b8865a" stroke-width="6" fill="none" stroke-linecap="round"/></g>`;
    // exterior
    if (has('fence')) s += [[20, 110], [530, 620]].map(([a, b]) => `<rect x="${a}" y="352" width="${b - a}" height="6" fill="#c99a6b"/><rect x="${a}" y="372" width="${b - a}" height="6" fill="#c99a6b"/>` +
      Array.from({ length: Math.floor((b - a) / 18) + 1 }, (_, i) => `<path d="M${a + i * 18} 390 V346 l5 -6 l5 6 V390z" fill="#e0b98a" stroke="#b5865a"/>`).join('')).join('');
    if (has('mailbox')) s += `<rect x="574" y="330" width="6" height="56" fill="#7a5230"/><rect x="556" y="306" width="42" height="28" rx="12" fill="#2f6b4f"/><rect x="590" y="296" width="4" height="18" fill="#c8664a"/><rect x="590" y="296" width="12" height="7" fill="#c8664a"/>`;
    if (night && !has('lamp_floor') && !has('lamp_fairy') && !has('fireplace')) s += `<rect x="120" y="170" width="400" height="200" fill="#0b1430" opacity=".35"/>`;
    return s + '</svg>';
  }

  const ITEM_EMOJI = { wall_cream: '🟨', wall_sage: '🟩', wall_lilac: '🟪', wall_wood: '🟫', roof_red: '🔺', roof_blue: '🔷', roof_moss: '🌿',
    curtains: '🪟', rug_round: '⭕', rug_stripes: '🧶', lamp_floor: '💡', lamp_fairy: '✨', shelf_books: '📚', armchair: '🪑', sofa: '🛋️',
    painting_sunset: '🌅', painting_map: '🗺️', plant_pot: '🪴', fireplace: '🔥', cat: '🐈', dog: '🐕', fence: '🪵', mailbox: '📮' };
  const SLOT_NAME = { wall: 'Paredes', roof: 'Tejado', curtains: 'Ventana', rug: 'Alfombras', lamp: 'Luz', shelf: 'Estantería', seat: 'Asientos',
    art: 'Cuadros', indoor_plant: 'Plantas', fireplace: 'Chimenea', pet: 'Compañía', fence: 'Jardín delantero', mailbox: 'Jardín delantero' };
  const SPECIES_NAME = { girasol: 'girasol', lavanda: 'lavanda', bonsai: 'bonsái', rosa: 'rosal', tulipan: 'tulipán', cactus: 'cactus', helecho: 'helecho', margarita: 'margarita' };

  window.Dibujos = { plant, garden, cabin, ITEM_EMOJI, SLOT_NAME, SPECIES_NAME, esc };
})();
