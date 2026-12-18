/* Vida de Lumi (spec 021) · la casa. Habitación SVG de 3400×900 con cámara que sigue a Lumi y objetos con estado:
 * cama, lámpara e interruptor, perchero con pijama, estantería, calendario, escritorio con ordenador y flexo, reloj,
 * ventana (cielo de día y de noche, sol, luna, estrellas, nubes, lluvia, tormenta, pájaros, estrellas fugaces) con
 * cortinas, plantas que crecen o se secan, cama y cuencos del gato, pelota, sillón, mesita con periódico y radio,
 * caballete con un cuadro que avanza, escoba, papelera, suciedad y la puerta de la cocina.
 * mundo.sync() pinta el estado W; mundo.tick(reloj) anima cielo, luz ambiente, clima y cámara. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.crearMundo) return;
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (tag, attrs) => { const el = document.createElementNS(NS, tag); Object.entries(attrs || {}).forEach(([k, v]) => (k === 'text' ? (el.textContent = v) : el.setAttribute(k, v))); return el; };
  const mix = (a, b, k) => { const p = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); const x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * Math.max(0, Math.min(1, k))).toString(16).padStart(2, '0')).join(''); };
  const ANCHO = 3400, ALTO = 900;
  /** Sitios de la casa (x del suelo donde se pone Lumi). */
  // zonas: dormitorio (0–900) · estudio (950–1720) · ventana con la alfombra y Michi (1760–2340) · salón (2430–3020) · escoba y cocina (3040–3400)
  const X = { cama: 235, interruptor: 520, lampara: 600, perchero: 760, estanteria: 1050, escritorio: 1425, monitor: 1330, caballete: 1660, ventana: 2060, plantaA: 1800, plantaB: 2335,
    gatoCama: 1925, cuenco: 2135, agua: 2180, sillon: 2625, mesita: 2945, escoba: 3087, papelera: 3155, puerta: 3285, centro: 2060 };
  LV.ANCHO = ANCHO; LV.X = X;

  const CSS = `
.lh-room .cloud{animation:lv-cloud 50s linear infinite}.lh-room .cloud.c2{animation-duration:70s;animation-delay:-30s}
.lh-room .rain,.lh-room .nubarron{transition:opacity 2.5s ease}
.lh-room .rain line{animation:lv-rain .55s linear infinite}.lh-room .rain line:nth-child(3n){animation-delay:-.2s}.lh-room .rain line:nth-child(3n+1){animation-delay:-.38s}
.lh-room .bird{animation:lv-bird 7s linear forwards}.lh-room .bird path{animation:lv-flap .3s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:center}
.lh-room .fugaz{animation:lv-fugaz 1.1s ease-out forwards}
.lh-room .puff{animation:lv-puff 2.4s ease-out forwards;pointer-events:none}
.lh-room .cort{transition:transform 1.4s ease-in-out;transform-box:fill-box}
.lh-room .cort.l{transform-origin:0% 50%}.lh-room .cort.r{transform-origin:100% 50%}
.lh-room.cerradas .cort{transform:scaleX(3.5)}
.lh-room .switch .tog{transition:transform .2s;transform-box:fill-box;transform-origin:center}.lh-room.light .switch .tog{transform:rotate(180deg)}
.lh-room .manta-tapa{opacity:0;transition:opacity .5s}.lh-room.tapado .manta-tapa{opacity:1}.lh-room.tapado .manta-deshecha{opacity:0}
.lh-room .glow,.lh-room .flexo-luz,.lh-room .pantalla-luz,.lh-room .radio-luz,.lh-room .sol-suelo{transition:opacity .8s}
.lh-room .tallo{transform-box:fill-box;transform-origin:50% 100%;transition:transform 1.5s}
.lh-room .flash{pointer-events:none;transition:opacity .08s}
.lh-room .pelota{transition:transform .2s}
.lh-room .obj{cursor:pointer}
.lh-room .obj:hover{filter:brightness(1.08)}
.lh-room .dim{fill:#0b1030;pointer-events:none}
@keyframes lv-cloud{from{transform:translateX(-160px)}to{transform:translateX(320px)}}
@keyframes lv-rain{from{transform:translateY(-60px)}to{transform:translateY(260px)}}
@keyframes lv-bird{from{transform:translate(-80px,0)}to{transform:translate(360px,-40px)}}
@keyframes lv-flap{from{transform:scaleY(1)}to{transform:scaleY(-.6)}}
@keyframes lv-fugaz{0%{opacity:0;transform:translate(0,0)}20%{opacity:1}100%{opacity:0;transform:translate(-150px,90px)}}
@keyframes lv-puff{0%{opacity:0;transform:translateY(0) scale(.6)}15%{opacity:1}100%{opacity:0;transform:translateY(-140px) scale(1.3)}}
@media (prefers-reduced-motion:reduce){.lh-room *{animation:none!important;transition:none!important}}`;

  const LIBROS = ['#e5484d', '#3b4cca', '#2f9e44', '#f59f00', '#9c36b5', '#1098ad', '#e8590c', '#5c7cfa', '#d6336c', '#37b24d'];
  function librosHTML() {
    let s = '', i = 0;
    [[352, 410], [432, 490], [512, 570]].forEach(([y0, y1]) => {
      let x = 668;
      while (x < 785) { const w = 12 + (i * 7) % 9, hh = (y1 - y0) - (i * 5) % 14; s += `<rect class="${i === 3 ? 'libro-hueco' : ''}" x="${x}" y="${y1 - hh}" width="${w}" height="${hh}" rx="2" fill="${LIBROS[i % LIBROS.length]}"/>`; x += w + 2; i++; }
    });
    return s;
  }
  const PLANTA = (cls, x) => `<g class="planta ${cls} obj" data-obj="planta" transform="translate(${x},815)">
 <g class="tallo"><path class="tallo-v" d="M0 -35q-40-60-12-120M0 -35q34-70 10-130M0 -35q-8-50 32-86" stroke="#3f9c5a" stroke-width="10" fill="none" stroke-linecap="round"/>
  <ellipse class="hoja" cx="-14" cy="-150" rx="14" ry="8" fill="#4caf6a"/><ellipse class="hoja" cx="12" cy="-160" rx="14" ry="8" fill="#4caf6a"/><ellipse class="hoja" cx="32" cy="-120" rx="13" ry="7" fill="#4caf6a"/>
  <g class="flor"><circle cx="10" cy="-168" r="12" fill="#ff6fae"/><circle cx="10" cy="-168" r="5" fill="#ffd43b"/></g></g>
 <path d="M-30 -40h60l-8 40h-44z" fill="#d9774a"/><rect x="-33" y="-46" width="66" height="10" rx="3" fill="#c2643b"/></g>`;
  const SUCIO = [[320, 842], [1100, 852], [1560, 846], [2480, 856], [3030, 840]];
  LV.SUCIO_X = SUCIO.map((s) => s[0]);

  const ROOM = `
<defs><linearGradient id="lh-sky" x1="0" y1="0" x2="0" y2="1"><stop class="sky-top" offset="0" stop-color="#8fd3ff"/><stop class="sky-bot" offset="1" stop-color="#d8f1ff"/></linearGradient>
 <radialGradient id="lh-glow"><stop offset="0" stop-color="#fff3b0" stop-opacity=".9"/><stop offset="1" stop-color="#fff3b0" stop-opacity="0"/></radialGradient>
 <radialGradient id="lh-glow2"><stop offset="0" stop-color="#bfe3ff" stop-opacity=".8"/><stop offset="1" stop-color="#bfe3ff" stop-opacity="0"/></radialGradient>
 <pattern id="lh-wall" width="80" height="80" patternUnits="userSpaceOnUse"><rect width="80" height="80" fill="#f6e3c6"/><circle cx="40" cy="40" r="5" fill="#efd2a8"/></pattern>
 <pattern id="lh-pij" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="#9fd3f7"/><rect width="16" height="5" fill="#d0ebff"/></pattern>
 <clipPath id="lh-glass"><rect x="1144" y="134" width="232" height="242"/></clipPath></defs>
<rect width="${ANCHO}" height="640" fill="url(#lh-wall)"/>
<rect y="610" width="${ANCHO}" height="30" fill="#e2bf8f"/>
<rect y="640" width="${ANCHO}" height="260" fill="#c98c5a"/>
<path d="M0 700H${ANCHO}M0 770H${ANCHO}M0 840H${ANCHO}${Array.from({ length: 17 }, (_, i) => `M${i * 200 + 200} 640v60M${i * 200 + 100} 700v70M${i * 200 + 160} 770v70M${i * 200 + 60} 840v60`).join("")}" stroke="#b07646" stroke-width="3"/>
<ellipse cx="2060" cy="808" rx="225" ry="50" fill="#7fc8a9" opacity=".75"/><ellipse cx="2060" cy="808" rx="185" ry="37" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="14 12" opacity=".6"/>
<polygon class="sol-suelo" points="1960,660 2180,660 2270,800 1890,800" fill="#fff2b3" opacity="0"/>
<!-- cuadro -->
<g><rect x="150" y="170" width="190" height="130" rx="8" fill="#8a5a3b"/><rect x="162" y="182" width="166" height="106" fill="#fffdf5"/>
 <text x="245" y="222" text-anchor="middle" font-size="22" font-weight="800" font-family="sans-serif" fill="#3b4cca">AULA</text>
 <text x="245" y="250" text-anchor="middle" font-size="16" font-family="sans-serif" fill="#3b4cca">INCLUSIVA</text><text x="245" y="276" text-anchor="middle" font-size="18">⭐⭐⭐</text></g>
<!-- cama -->
<g class="cama obj" data-obj="cama"><rect x="40" y="560" width="34" height="260" rx="10" fill="#8a5a3b"/><rect x="390" y="650" width="26" height="170" rx="8" fill="#8a5a3b"/>
 <rect x="60" y="700" width="350" height="70" rx="14" fill="#fff"/><rect x="60" y="755" width="350" height="22" fill="#e9ecf5"/>
 <ellipse class="almohada" cx="118" cy="690" rx="46" ry="20" fill="#fdfdff" stroke="#d5d9e8" stroke-width="3"/></g>
<!-- interruptor y lámpara -->
<g class="switch obj" data-obj="luz" transform="translate(520,455)"><rect x="-16" y="-24" width="32" height="48" rx="6" fill="#fff" stroke="#c9b28f" stroke-width="3"/><rect class="tog" x="-6" y="-14" width="12" height="16" rx="3" fill="#8a8f9c"/></g>
<g class="lamp obj" data-obj="luz" transform="translate(90,0)"><ellipse cx="510" cy="815" rx="46" ry="11" fill="#5a4636"/><rect x="505" y="430" width="10" height="385" fill="#6b5847"/>
 <circle class="glow" cx="510" cy="430" r="260" fill="url(#lh-glow)" opacity="0"/><path d="M455 370h110l28 75H427z" fill="#ffdf7e" stroke="#e0b54b" stroke-width="4"/></g>
<!-- perchero -->
<g class="perchero obj" data-obj="pijama" transform="translate(160,0)"><rect x="596" y="360" width="8" height="455" fill="#8a5a3b"/><ellipse cx="600" cy="815" rx="34" ry="8" fill="#6b4a33"/><path d="M572 380h56" stroke="#8a5a3b" stroke-width="7" stroke-linecap="round"/>
 <g class="cuelga-pijama"><rect x="570" y="384" width="60" height="78" rx="14" fill="url(#lh-pij)"/><rect x="576" y="462" width="22" height="70" rx="8" fill="url(#lh-pij)"/><rect x="602" y="462" width="22" height="70" rx="8" fill="url(#lh-pij)"/></g>
 <g class="cuelga-ropa"><rect x="570" y="384" width="60" height="80" rx="16" fill="#4b6bfb"/><text x="600" y="436" text-anchor="middle" font-size="26" font-weight="800" fill="#ffd43b" font-family="sans-serif">L</text></g></g>
<!-- calendario -->
<g class="calendario" transform="translate(110,0)"><rect x="688" y="170" width="76" height="100" rx="6" fill="#fff" stroke="#c9b28f" stroke-width="3"/><rect x="688" y="170" width="76" height="26" rx="6" fill="#e5484d"/>
 <text class="cal-sem" x="726" y="189" text-anchor="middle" font-size="15" font-weight="700" fill="#fff" font-family="sans-serif">LUN</text>
 <text class="cal-dia" x="726" y="248" text-anchor="middle" font-size="42" font-weight="800" fill="#333" font-family="sans-serif">1</text></g>
<!-- estantería -->
<g class="estanteria obj" data-obj="libros" transform="translate(325,0)"><rect x="655" y="330" width="140" height="310" fill="#9b6b47"/><rect x="664" y="340" width="122" height="292" fill="#7a5235"/>
 <path d="M664 412h122M664 492h122M664 572h122" stroke="#9b6b47" stroke-width="8"/>${librosHTML()}<text x="740" y="626" font-size="40" text-anchor="middle">🧸</text></g>
<!-- reloj -->
<g class="clock" transform="translate(1370,300)"><circle r="48" fill="#fff" stroke="#8a5a3b" stroke-width="8"/><circle r="4" fill="#333"/>
 <line class="hh" y2="-24" stroke="#333" stroke-width="6" stroke-linecap="round"/><line class="mm" y2="-35" stroke="#333" stroke-width="4" stroke-linecap="round"/></g>
<!-- escritorio (parte de atrás: silla, monitor, flexo) -->
<g class="escritorio obj" data-obj="escritorio" transform="translate(400,0)">
 <rect x="992" y="560" width="66" height="120" rx="16" fill="#3d5a80"/>
 <g class="monitor"><rect x="872" y="540" width="120" height="86" rx="6" fill="#2b2d42"/><rect class="pantalla" x="880" y="548" width="104" height="70" fill="#1b1e2e"/>
  <g class="p-estudio" opacity="0"><rect x="886" y="556" width="60" height="6" fill="#8ce99a"/><rect x="886" y="568" width="88" height="5" fill="#dee2e6"/><rect x="886" y="578" width="80" height="5" fill="#dee2e6"/><rect x="886" y="588" width="84" height="5" fill="#dee2e6"/><rect x="886" y="598" width="50" height="5" fill="#dee2e6"/></g>
  <g class="p-juego" opacity="0"><rect x="880" y="600" width="104" height="18" fill="#2f9e44"/><rect class="pj-heroe" x="900" y="584" width="14" height="16" fill="#ffd43b"/><circle cx="960" cy="570" r="7" fill="#ff6b6b"/><rect x="930" y="590" width="20" height="10" fill="#845ef7"/></g>
  <circle class="pantalla-luz" cx="932" cy="590" r="120" fill="url(#lh-glow2)" opacity="0"/>
  <rect x="924" y="626" width="16" height="22" fill="#2b2d42"/></g>
 <g class="flexo"><path d="M1075 650v-60l-28-30" stroke="#495057" stroke-width="6" fill="none"/><path d="M1030 548l34 14-12 16-30-12z" fill="#ffa94d"/><circle class="flexo-luz" cx="1040" cy="600" r="90" fill="url(#lh-glow)" opacity="0"/></g>
 <rect x="850" y="648" width="244" height="16" rx="4" fill="#a0673e"/></g>
<!-- ventana -->
<g class="window obj" data-obj="ventana" transform="translate(800,0)"><rect x="1130" y="120" width="260" height="270" rx="10" fill="#fff"/>
 <g clip-path="url(#lh-glass)"><rect x="1144" y="134" width="232" height="242" fill="url(#lh-sky)"/>
  <g class="stars" fill="#fff"><circle cx="1170" cy="160" r="2.2"/><circle cx="1220" cy="190" r="1.6"/><circle cx="1290" cy="152" r="2"/><circle cx="1350" cy="210" r="1.6"/><circle cx="1195" cy="225" r="1.4"/><circle cx="1325" cy="170" r="1.3"/><circle cx="1360" cy="150" r="2"/><circle cx="1240" cy="300" r="1.5"/></g>
  <circle class="sun" r="26" fill="#ffd43b"/>
  <g class="moon"><circle r="22" fill="#f4f1de"/><circle class="moon-cut" cx="9" cy="-6" r="19" fill="#1a2458"/></g>
  <g class="cloud"><ellipse cx="1180" cy="250" rx="42" ry="18" fill="#fff"/><ellipse cx="1208" cy="238" rx="28" ry="18" fill="#fff"/></g>
  <g class="cloud c2"><ellipse cx="1150" cy="190" rx="36" ry="14" fill="#fff"/><ellipse cx="1172" cy="181" rx="22" ry="13" fill="#fff"/></g>
  <g class="nubarron" opacity="0"><ellipse cx="1210" cy="160" rx="90" ry="34" fill="#7d8597"/><ellipse cx="1320" cy="170" rx="80" ry="30" fill="#6c757d"/></g>
  <g class="sky-fx"></g>
  <g class="rain" opacity="0" stroke="#d0ebff" stroke-width="2.5" stroke-linecap="round">${Array.from({ length: 22 }, (_, i) => `<line x1="${1150 + i * 11}" y1="${120 + (i * 37) % 90}" x2="${1146 + i * 11}" y2="${136 + (i * 37) % 90}"/>`).join('')}</g>
  <path class="hill" d="M1144 376q60-40 120-10t112-14v24H1144z" fill="#6fae7a"/></g>
 <path d="M1260 134v242M1144 255h232" stroke="#fff" stroke-width="8"/>
 <rect x="1120" y="388" width="280" height="14" rx="4" fill="#e9d5b5"/>
 <g class="regadera" transform="translate(1360,370)"><path d="M-16 0h30l-4 18h-22z" fill="#4dabf7"/><path d="M14 4l18-10" stroke="#4dabf7" stroke-width="5"/></g>
 <path d="M1115 110h290v24H1115z" fill="#8a5a3b"/>
 <path class="cort l" d="M1120 130q30 140-10 280h40q30-140 0-280z" fill="#ff8fab"/><path class="cort r" d="M1400 130q-30 140 10 280h-40q-30-140 0-280z" fill="#ff8fab"/></g>
${PLANTA('a', X.plantaA)}${PLANTA('b', X.plantaB)}
<!-- rincón del gato -->
<g class="gato-cama" transform="translate(670,0)"><ellipse cx="1255" cy="808" rx="56" ry="17" fill="#845ef7"/><ellipse cx="1255" cy="802" rx="44" ry="11" fill="#b197fc"/></g>
<g class="cuenco obj" data-obj="gato" transform="translate(800,0)"><ellipse cx="1335" cy="812" rx="30" ry="9" fill="#3b4cca"/><path d="M1305 805h60l-6 13h-48z" fill="#3b4cca"/><ellipse class="comida" cx="1335" cy="804" rx="22" ry="5" fill="#a0612f"/></g>
<g class="bol-agua" transform="translate(800,0)"><ellipse cx="1380" cy="814" rx="24" ry="8" fill="#e64980"/><path d="M1356 808h48l-5 12h-38z" fill="#e64980"/><ellipse class="agua-n" cx="1380" cy="807" rx="18" ry="4" fill="#74c0fc"/></g>
<!-- sillón (atrás) -->
<g class="sillon-atras obj" data-obj="sillon" transform="translate(1005,0)"><rect x="1500" y="560" width="250" height="190" rx="50" fill="#e0675f"/></g>
<!-- mesita con periódico y radio -->
<g class="mesita" transform="translate(1135,0)"><rect x="1770" y="700" width="90" height="12" rx="4" fill="#8a5a3b"/><rect x="1810" y="712" width="10" height="100" fill="#8a5a3b"/>
 <rect class="periodico obj" data-obj="periodico" x="1775" y="686" width="44" height="14" rx="2" fill="#f4f1e8"/>
 <g class="radio obj" data-obj="radio"><rect x="1822" y="652" width="44" height="48" rx="8" fill="#d6336c"/><circle cx="1836" cy="678" r="9" fill="#ffe3e3"/><rect x="1850" y="664" width="12" height="6" fill="#ffe3e3"/><circle class="radio-luz" cx="1856" cy="690" r="4" fill="#8ce99a" opacity="0"/><path d="M1828 652l-10-24" stroke="#495057" stroke-width="3"/></g></g>
<!-- caballete -->
<g class="caballete obj" data-obj="pintar" transform="translate(-255,0)"><path d="M1885 820l30-260 30 260M1915 560v260" stroke="#8a5a3b" stroke-width="8" fill="none"/>
 <rect x="1872" y="580" width="86" height="100" fill="#fff" stroke="#d5d9e8" stroke-width="3"/>
 <g class="lienzo"><rect class="capa" x="1876" y="584" width="78" height="40" fill="#a5d8ff" opacity="0"/><rect class="capa" x="1876" y="640" width="78" height="36" fill="#8ce99a" opacity="0"/>
  <circle class="capa" cx="1935" cy="604" r="11" fill="#ffd43b" opacity="0"/><path class="capa" d="M1890 640l18-28 18 28z" fill="#868e96" opacity="0"/><path class="capa" d="M1900 666q8-10 16 0" stroke="#e64980" stroke-width="4" fill="none" opacity="0"/></g>
 <rect x="1872" y="680" width="86" height="8" fill="#8a5a3b"/></g>
<!-- escoba y papelera -->
<g class="escoba obj" data-obj="escoba" transform="translate(1102,0)"><rect x="1981" y="520" width="7" height="250" fill="#a0673e" transform="rotate(8 1985 770)"/><path d="M1975 765h36l8 52h-52z" fill="#ffd43b" transform="rotate(8 1985 770)"/></g>
<g class="papelera" transform="translate(1140,0)"><path d="M1998 760h36l-5 58h-26z" fill="#adb5bd"/><rect x="1995" y="755" width="42" height="8" rx="3" fill="#868e96"/></g>
<!-- puerta de la cocina -->
<g class="puerta obj" data-obj="cocina" transform="translate(1170,0)"><rect x="2040" y="250" width="160" height="390" fill="#8a5a3b"/><rect x="2054" y="264" width="140" height="376" fill="#d3f0fb"/>
 <path d="M2054 520h140M2054 580h140M2100 520v120M2150 520v120" stroke="#aedcec" stroke-width="3"/>
 <rect x="2130" y="320" width="56" height="200" rx="6" fill="#f2f4f8" stroke="#c9ced8" stroke-width="3"/><path d="M2130 400h56" stroke="#c9ced8" stroke-width="3"/><rect x="2136" y="340" width="6" height="40" fill="#9aa3b5"/>
 <rect class="fogon" x="2060" y="470" width="62" height="50" fill="#495057"/><circle class="fuego" cx="2091" cy="470" r="9" fill="#ff922b" opacity="0"/><path d="M2068 462h46l-6 9h-34z" fill="#343a40"/><path d="M2114 465h22" stroke="#343a40" stroke-width="5"/>
 <text x="2090" y="300" font-size="26">🍳</text></g>
<!-- suciedad y cosas del suelo -->
${SUCIO.map(([x, y], i) => `<g class="sucio" data-i="${i}" opacity="0">${i % 2 ? `<circle cx="${x}" cy="${y}" r="9" fill="#f1f3f5" stroke="#ced4da" stroke-width="2"/>` : `<circle cx="${x}" cy="${y}" r="4" fill="#a0612f"/><circle cx="${x + 12}" cy="${y + 4}" r="3" fill="#a0612f"/><circle cx="${x - 9}" cy="${y + 5}" r="3" fill="#a0612f"/>`}</g>`).join('')}
<rect class="libro-suelo" x="1070" y="826" width="34" height="12" rx="2" fill="#e5484d" opacity="0" transform="rotate(-12 1085 832)"/>
<g class="caca obj" data-obj="caca" opacity="0"><ellipse cx="0" cy="10" rx="22" ry="5" fill="#000" opacity=".12"/><text x="0" y="8" text-anchor="middle" font-size="34">💩</text></g>
<g class="pelota"><circle cx="0" cy="0" r="12" fill="#ff6b6b"/><path d="M-12 0h24" stroke="#fff" stroke-width="3"/></g>
<!-- capas por delante de Lumi cuando está sentado o tumbado -->
<g class="cama-delante"><path class="manta-hecha" d="M150 700h262v62H150z" fill="#74c0fc"/><path class="manta-hecha" d="M150 700h262v10H150z" fill="#a5d8ff"/>
 <g class="manta-tapa"><path d="M178 762V692q0-40 42-42h162q30 0 30 34v78z" fill="#74c0fc"/><path d="M178 700q0-40 42-42h18v104h-60z" fill="#a5d8ff"/></g>
 <path class="manta-deshecha" d="M170 712q40-26 80-4t70-14 60 10 30 4v46H170z" fill="#74c0fc"/></g>
<g class="desk-front" transform="translate(400,0)"><rect x="858" y="664" width="228" height="140" rx="6" fill="#b5794a"/><rect x="874" y="680" width="90" height="40" rx="4" fill="#a0673e"/><circle cx="919" cy="700" r="4" fill="#ffd43b"/><rect x="866" y="800" width="14" height="20" fill="#8a5a3b"/><rect x="1064" y="800" width="14" height="20" fill="#8a5a3b"/></g>
<g class="sillon-delante obj" data-obj="sillon" transform="translate(1005,0)"><rect x="1480" y="650" width="290" height="110" rx="36" fill="#f07a70"/><rect x="1460" y="610" width="60" height="160" rx="28" fill="#d85c54"/><rect x="1730" y="610" width="60" height="160" rx="28" fill="#d85c54"/>
 <rect x="1500" y="760" width="18" height="40" fill="#8a5a3b"/><rect x="1732" y="760" width="18" height="40" fill="#8a5a3b"/></g>
<g class="michi-pos"></g>
<g class="lumi-pos"></g>
<rect class="dim" width="${ANCHO}" height="${ALTO}" opacity=".3"/>
<rect class="flash" width="${ANCHO}" height="${ALTO}" fill="#fff" opacity="0"/>`;

  LV.crearMundo = (W) => {
    LV.css('lv-mundo-css', CSS);
    const svg = sv('svg', { class: 'lh-room', viewBox: `0 0 ${ANCHO} ${ALTO}`, preserveAspectRatio: 'xMidYMax slice', 'aria-hidden': 'true' });
    svg.innerHTML = ROOM;
    const $ = (s) => svg.querySelector(s), $$ = (s) => [...svg.querySelectorAll(s)];
    const cam = { x: X.centro, objetivo: X.centro, w: ANCHO };
    let sleepyDim = 0, sinceSky = 1e9, lastNow = LV.ahora(), nubS = null;
    const M = { svg, X, W, onRayo: null, onEstrella: null, lumiG: $('.lumi-pos'), gatoG: $('.michi-pos'), dormido: false };

    M.anchoVista = () => cam.w;
    function encuadre() {
      const r = svg.getBoundingClientRect(), asp = r.width && r.height ? r.width / r.height : 16 / 9;
      cam.w = Math.max(900, Math.min(ANCHO, ALTO * asp));
    }
    function aplicarCam() {
      const x0 = Math.max(0, Math.min(ANCHO - cam.w, cam.x - cam.w / 2));
      svg.setAttribute('viewBox', `${x0.toFixed(1)} 0 ${cam.w.toFixed(1)} ${ALTO}`);
    }
    /** La cámara sigue a x (suave); inmediato = sin transición. */
    M.camara = (x, inmediato) => { cam.objetivo = x; if (inmediato) { cam.x = x; encuadre(); aplicarCam(); } };
    addEventListener('resize', () => { encuadre(); aplicarCam(); });

    /** Coloca a Lumi delante de todo, o detrás de la manta / del escritorio / de los reposabrazos. */
    M.capa = (donde) => {
      const ref = { cama: '.cama-delante', escritorio: '.desk-front', sillon: '.sillon-delante' }[donde] || '.dim';
      svg.insertBefore(M.lumiG, $(ref));
    };
    M.toScreen = (x, y) => { const m = svg.getScreenCTM(); const p = svg.createSVGPoint(); p.x = x; p.y = y; const r = p.matrixTransform(m); return { x: r.x, y: r.y }; };
    M.toSvg = (cx, cy) => { const m = svg.getScreenCTM(); if (!m) return { x: 0, y: 0 }; const p = svg.createSVGPoint(); p.x = cx; p.y = cy; const r = p.matrixTransform(m.inverse()); return { x: r.x, y: r.y }; };
    /** Humo, notas, gotas… que suben y se desvanecen (en la propia escena, así siguen a la cámara). */
    M.puff = (x, y, txt, size = 30) => {
      const t = sv('text', { x, y, class: 'puff', 'font-size': size, 'text-anchor': 'middle', text: txt });
      svg.insertBefore(t, $('.dim')); setTimeout(() => t.remove(), 2500);
    };
    M.flash = () => { const f = $('.flash'); f.setAttribute('opacity', '.85'); setTimeout(() => f.setAttribute('opacity', '0'), 90); setTimeout(() => f.setAttribute('opacity', '.6'), 180); setTimeout(() => f.setAttribute('opacity', '0'), 260); };
    M.sueno = (on) => { sleepyDim = on ? 0.12 : 0; };
    M.pelota = (x, y = 806) => { $('.pelota').setAttribute('transform', `translate(${x},${y})`); M.pelotaX = x; };
    M.pelota(X.ventana - 110);

    const SEM = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];
    /** Pinta el estado del mundo. Llamar tras cambiar W. */
    M.sync = () => {
      svg.classList.toggle('light', !!W.luz);
      $('.glow').setAttribute('opacity', W.luz ? '1' : '0');
      svg.classList.toggle('cerradas', !W.cortinas);
      $('.flexo-luz').setAttribute('opacity', W.flexo ? '1' : '0');
      $('.p-estudio').setAttribute('opacity', W.ordenador === 'estudio' ? '1' : '0');
      $('.p-juego').setAttribute('opacity', W.ordenador === 'juego' ? '1' : '0');
      $('.pantalla').setAttribute('fill', W.ordenador ? '#25304d' : '#1b1e2e');
      $('.pantalla-luz').setAttribute('opacity', W.ordenador ? '1' : '0');
      $('.radio-luz').setAttribute('opacity', W.radio ? '1' : '0');
      $$('.manta-hecha').forEach((e) => e.setAttribute('opacity', W.cama === 'hecha' ? '1' : '0'));
      $('.manta-deshecha').setAttribute('opacity', W.cama === 'hecha' ? '0' : '1');
      $('.cuelga-pijama').setAttribute('opacity', W.pijama ? '0' : '1');
      $('.cuelga-ropa').setAttribute('opacity', W.pijama ? '1' : '0');
      $('.cuenco .comida').setAttribute('opacity', W.cuenco > 8 ? '1' : '0');
      $('.cuenco .comida').setAttribute('ry', String(2 + W.cuenco / 25));
      $('.agua-n').setAttribute('opacity', W.agua > 8 ? '1' : '0');
      $$('.planta').forEach((g, i) => {
        const p = W.plantas[i]; const s = 0.55 + p.crece / 220, seca = p.agua < 15;
        g.querySelector('.tallo').style.transform = `scale(${s.toFixed(2)}) rotate(${seca ? (i ? 14 : -14) : 0}deg)`;
        g.querySelectorAll('.hoja').forEach((h) => h.setAttribute('fill', seca ? '#b5a642' : '#4caf6a'));
        g.querySelector('.tallo-v').setAttribute('stroke', seca ? '#9c8f3a' : '#3f9c5a');
        g.querySelector('.flor').setAttribute('opacity', p.crece >= 80 && !seca ? '1' : '0');
      });
      $$('.lienzo .capa').forEach((c, i) => c.setAttribute('opacity', W.cuadro >= (i + 1) * 20 ? '1' : '0'));
      $$('.sucio').forEach((g, i) => g.setAttribute('opacity', i < Math.round(W.suciedad) ? '1' : '0'));
      $('.libro-suelo').setAttribute('opacity', W.libroSuelo ? '1' : '0');
      $('.caca').setAttribute('opacity', W.caca ? '1' : '0'); $('.caca').style.pointerEvents = W.caca ? '' : 'none';
      if (W.caca) $('.caca').setAttribute('transform', `translate(${W.caca},832)`);
      $('.libro-hueco').setAttribute('opacity', W.libroFuera ? '0' : '1');
      $('.cal-dia').textContent = String((W.dia % 30) + 1);
      $('.cal-sem').textContent = SEM[W.dia % 7];
      $('.rain').setAttribute('opacity', W.clima === 'lluvia' || W.clima === 'tormenta' ? '1' : '0');
      $('.nubarron').setAttribute('opacity', W.clima === 'tormenta' ? '1' : W.clima === 'lluvia' ? '.6' : '0');
      $('.fuego').setAttribute('opacity', W.cocinando ? '1' : '0');
    };

    function pajaro() {
      const g = sv('g', { class: 'bird' }); const y = 170 + Math.random() * 80;
      g.innerHTML = `<path d="M1150 ${y}q8-8 16 0q8-8 16 0" stroke="#2b2d42" stroke-width="3" fill="none"/>`;
      $('.sky-fx').append(g); setTimeout(() => g.remove(), 7200);
      if (LV.alPajaro) LV.alPajaro();                               // spec 038: y se les oye
    }
    function fugaz() {
      const g = sv('g', { class: 'fugaz' }); const x = 1300 + Math.random() * 60, y = 150 + Math.random() * 40;
      g.innerHTML = `<path d="M${x} ${y}l40 -24" stroke="#fff" stroke-width="3" stroke-linecap="round"/><circle cx="${x}" cy="${y}" r="3" fill="#fff"/>`;
      $('.sky-fx').append(g); setTimeout(() => g.remove(), 1200);
      if (M.onEstrella) M.onEstrella();
    }
    let notaT = 0;
    /** Anima el cielo, la luz, el clima, la radio y la cámara. Llamar cada fotograma. */
    M.tick = (reloj, now) => {
      const dt = Math.min(200, now - lastNow); lastNow = now;
      // cámara (suave)
      cam.x += (cam.objetivo - cam.x) * Math.min(1, dt / 600);
      if (Math.abs(cam.objetivo - cam.x) > 0.5) aplicarCam();
      sinceSky += dt;
      if (sinceSky < (M.cieloF != null ? 0 : 250)) return;          // si se está animando el cielo, cada fotograma
      const paso = sinceSky; sinceSky = 0;
      const f = M.cieloF ?? reloj.frac(), d = LV.luzDia(f), hora = f * 24;   // cieloF: el reloj rebelde (lumi_surreal)
      const nubObj = W.clima === 'tormenta' ? 0.5 : W.clima === 'lluvia' ? 0.35 : W.clima === 'nubes' ? 0.15 : 0;
      nubS = nubS == null ? nubObj : nubS + (nubObj - nubS) * Math.min(1, paso / 4000);   // el cielo se cubre y se abre poco a poco
      const nub = nubS;
      const dusk = Math.max(0, 1 - Math.abs(d - 0.4) / 0.25);
      const top = mix(mix(mix('#0b1546', '#5fb8f5', d), '#ff9a62', dusk * 0.35), '#8d99ae', nub);
      $('.sky-top').setAttribute('stop-color', top);
      $('.sky-bot').setAttribute('stop-color', mix(mix(mix('#24306e', '#d8f1ff', d), '#ffb36b', dusk * 0.8), '#adb5bd', nub));
      $('.stars').setAttribute('opacity', String(Math.max(0, 1 - d * 2.5) * (nub > 0.3 ? 0.2 : 1)));
      $$('.cloud').forEach((c) => c.setAttribute('opacity', String((0.35 + 0.65 * d) * (W.clima === 'sol' ? 0.6 : 1))));
      $('.hill').setAttribute('fill', mix('#1f3b34', '#6fae7a', d));
      $('.moon-cut').setAttribute('fill', top);
      const a = 2 * Math.PI * (f - 0.5), cx = 1260, cy = 300, R = 135;
      $('.sun').setAttribute('transform', `translate(${cx + R * Math.sin(a)},${cy - R * Math.cos(a)})`);
      $('.sun').setAttribute('opacity', String(1 - nub * 1.6));
      $('.moon').setAttribute('transform', `translate(${cx - R * Math.sin(a)},${cy + R * Math.cos(a)})`);
      const mins = f * 1440, c = $('.clock');
      if (!M.agujas) {                                               // spec 038: en las rarezas del reloj, las agujas son de Michi
        c.querySelector('.hh').setAttribute('transform', `rotate(${((mins / 60) % 12) * 30})`);
        c.querySelector('.mm').setAttribute('transform', `rotate(${(mins % 60) * 6})`);
      }
      // luz ambiente: de noche oscuro salvo lámpara/flexo; con cortinas cerradas entra menos luz de día
      const entra = d * (W.cortinas ? 1 : 0.55) * (1 - nub * 0.6);
      const lamp = W.luz ? 0.8 : W.flexo || W.ordenador ? 0.35 : 0;
      $('.dim').setAttribute('opacity', String(Math.min(0.62, Math.max(0, (1 - entra) * 0.5 * (1 - lamp) + sleepyDim))));
      $('.sol-suelo').setAttribute('opacity', String(W.cortinas && W.clima === 'sol' ? Math.max(0, d - 0.3) * 0.7 : 0));
      // clima y cielo vivo
      if (W.clima === 'tormenta' && Math.random() < paso / 9000) { M.flash(); if (M.onRayo) M.onRayo(); }
      if (hora >= 6 && hora < 11 && W.clima !== 'tormenta' && W.clima !== 'lluvia' && Math.random() < paso / 6000) pajaro();
      if (d < 0.15 && (W.clima === 'sol' || W.clima === 'nubes') && Math.random() < paso / 25000) fugaz();
      if (W.radio && (notaT += paso) > 900) { notaT = 0; M.puff(X.mesita + 34 + Math.random() * 30, 640, ['♪', '♫', '🎵'][Math.floor(Math.random() * 3)], 30); }
      if (W.caca && Math.random() < paso / 1600) M.puff(W.caca - 8 + Math.random() * 16, 800, '〰️', 22);   // olorcillo
      if (W.cocinando && Math.random() < paso / 700) M.puff(X.puerta - 25 + Math.random() * 20, 450, W.quemado ? '💨' : '♨️', 26);
      M.hora = hora;
    };
    encuadre(); M.sync();
    return M;
  };
})();
