/* Vida de Lumi (spec 021) · el cuerpo. Esqueleto SVG (piernas, torso, brazos, cabeza que se inclina), poses, objetos en
 * la mano (taza, libro, regadera, escoba, pincel, linterna, mando…), pijama, las 12 emociones en cara y postura,
 * mirada que sigue a cosas, andar con aceleración y velocidad según el ánimo, y microgestos (bostezo, rascarse,
 * colocarse las gafas, tararear, tamborilear, suspirar, mirar alrededor…). Las animaciones usan el bucle único LV.frame. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.crearCuerpo) return;
  LV.Stop = class Stop extends Error {};
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  LV.HEAD = `<g class="head">
 <circle class="skin" cx="60" cy="58" r="40"/>
 <path class="hair" d="M20 54C20 26 42 12 61 12c24 0 39 18 39 42-12-14-28-19-41-19-17 0-30 7-39 19z"/>
 <path class="brow l" d="M36 38q8-5 16 0"/><path class="brow r" d="M68 38q8-5 16 0"/>
 <circle class="lens" cx="44" cy="56" r="11"/><circle class="lens" cx="76" cy="56" r="11"/><path class="bridge" d="M55 56h10"/>
 <g class="gaze"><circle class="pupil" cx="45" cy="57" r="3.8"/><circle class="pupil" cx="77" cy="57" r="3.8"/>
  <circle class="shine" cx="47" cy="54.5" r="1.3"/><circle class="shine" cx="79" cy="54.5" r="1.3"/></g>
 <g class="lids"><path d="M33 56a11 11 0 0 1 22 0z"/><path d="M65 56a11 11 0 0 1 22 0z"/></g>
 <g class="closed"><path class="mouth" d="M37 57q7 5 14 0"/><path class="mouth" d="M69 57q7 5 14 0"/></g>
 <g class="ojos-feliz"><path class="mouth" d="M37 59q7-8 14 0"/><path class="mouth" d="M69 59q7-8 14 0"/></g>
 <ellipse class="cheek" cx="31" cy="72" rx="7" ry="4.5"/><ellipse class="cheek" cx="89" cy="72" rx="7" ry="4.5"/>
 <path class="mouth m-smile" d="M47 77q13 10 26 0"/>
 <ellipse class="m-open" cx="60" cy="80" rx="8" ry="4.5"/>
 <ellipse class="m-big" cx="60" cy="82" rx="7" ry="9"/>
 <path class="mouth m-sad" d="M48 84q12-9 24 0"/>
 <path class="mouth m-grr" d="M47 81l4-3 4 3 4-3 4 3 4-3 4 3 4-3"/>
 <path class="mouth m-flat" d="M50 81h20"/>
 <path class="mouth m-wavy" d="M46 82q3.5-4 7 0t7 0 7 0 7 0"/>
 <ellipse class="m-o" cx="60" cy="81" rx="3.5" ry="4"/>
 <g class="tears"><ellipse cx="38" cy="70" rx="2.6" ry="4" fill="#5ab4ff"/><ellipse cx="82" cy="70" rx="2.6" ry="4" fill="#5ab4ff"/></g>
 <g class="steam" stroke="#9aa3b5" stroke-width="3" fill="none" stroke-linecap="round"><path d="M14 30q-4-6 0-12"/><path d="M106 30q4-6 0-12"/></g>
 <g class="zzz" fill="#3b4cca" font-weight="800" font-family="sans-serif"><text x="92" y="22" font-size="12">z</text><text x="100" y="12" font-size="15">z</text><text x="108" y="2" font-size="18">Z</text></g>
</g>`;
  LV.MINI = `<svg class="lh-svg" viewBox="0 0 120 120" aria-hidden="true" focusable="false">${LV.HEAD}</svg>`;

  // Lumi de cuerpo entero; origen = entre los pies; mide ~360 unidades. Los brazos van DESPUÉS de la cabeza.
  const LUMI = `<g class="lh-svg lumi-body"><g class="todo">
 <g transform="translate(-22,-98)"><g class="limb leg l"><rect class="ropa-p" x="-12" y="0" width="24" height="88" rx="11" fill="#2f3b6b"/><ellipse class="zapato" cx="5" cy="92" rx="21" ry="10" fill="#1f2230"/></g></g>
 <g transform="translate(22,-98)"><g class="limb leg r"><rect class="ropa-p" x="-12" y="0" width="24" height="88" rx="11" fill="#2f3b6b"/><ellipse class="zapato" cx="5" cy="92" rx="21" ry="10" fill="#1f2230"/></g></g>
 <g class="torso"><rect class="ropa" x="-50" y="-215" width="100" height="125" rx="36" fill="#4b6bfb"/><path d="M-20 -212q20 18 40 0" fill="#fff" opacity=".9"/>
  <text class="logo" x="0" y="-140" text-anchor="middle" font-size="34" font-weight="800" fill="#ffd43b" font-family="sans-serif">L</text>
  <rect x="-14" y="-252" width="28" height="40" rx="6" fill="#ffd2a6"/></g>
 <g class="headg"><svg x="-75" y="-358" width="150" height="150" viewBox="0 0 120 120" overflow="visible">${LV.HEAD}</svg></g>
 <g class="book" transform="translate(0,-205)"><rect class="book-tapa" x="-42" y="0" width="84" height="58" rx="4" fill="#e5484d"/><rect x="-38" y="4" width="36" height="50" fill="#fff"/><rect x="2" y="4" width="36" height="50" fill="#fff"/><path d="M-32 16h24M-32 26h24M-32 36h20M8 16h24M8 26h24M8 36h20" stroke="#adb5bd" stroke-width="3"/></g>
 <g transform="translate(-48,-200)"><g class="limb arm l"><rect class="ropa" x="-11" y="0" width="22" height="92" rx="11" fill="#4b6bfb"/><circle cx="0" cy="98" r="13" fill="#ffd2a6"/></g></g>
 <g transform="translate(48,-200)"><g class="limb arm r"><rect class="ropa" x="-11" y="0" width="22" height="92" rx="11" fill="#4b6bfb"/><circle cx="0" cy="98" r="13" fill="#ffd2a6"/>
   <g class="prop p-taza" transform="translate(0,104)"><g class="mugi"><rect x="-13" y="-6" width="26" height="30" rx="5" fill="#ff6fae"/><path d="M13 2q12 0 12 9t-12 9" fill="none" stroke="#ff6fae" stroke-width="5"/><path d="M-5 -14q-5-8 0-14M5 -14q-5-8 0-14" stroke="#c4c8d8" stroke-width="3" fill="none"/></g></g>
   <g class="prop p-bolsa" transform="translate(0,96)"><path d="M-20 0h40l-6 52h-28z" fill="#f6a43a"/><text x="0" y="34" text-anchor="middle" font-size="22" font-family="sans-serif">🐟</text></g>
   <g class="prop p-regadera" transform="translate(0,100)"><path d="M-22 0h32l-4 26h-24z" fill="#4dabf7"/><path d="M10 6l24-14" stroke="#4dabf7" stroke-width="6"/><g class="chorro"><circle cx="40" cy="-4" r="3" fill="#74c0fc"/><circle cx="46" cy="6" r="3" fill="#74c0fc"/><circle cx="50" cy="18" r="3" fill="#74c0fc"/></g></g>
   <g class="prop p-escoba" transform="translate(0,96)"><rect x="-4" y="-40" width="8" height="150" fill="#a0673e"/><path d="M-20 108h40l8 40h-56z" fill="#ffd43b"/></g>
   <g class="prop p-pincel" transform="translate(0,98)"><rect x="-3" y="-4" width="6" height="40" fill="#8a5a3b"/><path d="M-4 36h8l-4 14z" fill="#e64980"/></g>
   <g class="prop p-linterna" transform="translate(0,100)"><rect x="-8" y="-6" width="16" height="30" rx="4" fill="#495057"/><path d="M-10 24h20l60 160h-140z" fill="#fff3bf" opacity=".55"/></g>
   <g class="prop p-mando" transform="translate(0,100)"><rect x="-26" y="-8" width="52" height="24" rx="12" fill="#343a40"/><circle cx="-12" cy="4" r="4" fill="#fa5252"/><circle cx="12" cy="4" r="4" fill="#40c057"/></g>
   <g class="prop p-cuchillo" transform="translate(0,100)"><rect x="-5" y="-10" width="10" height="26" rx="3" fill="#2b2b2b"/><rect x="-10" y="14" width="20" height="5" rx="2" fill="#6c757d"/><path d="M-6 19h12v44l-6 18-6-10z" fill="#dee2e6" stroke="#868e96" stroke-width="1.5"/><path d="M2 24v34" stroke="#fff" stroke-width="2" opacity=".8"/></g>
   <g class="prop p-bolsita" transform="translate(0,96)"><path d="M-15 4h30l-5 36h-20z" fill="#69db7c"/><path d="M-9 5q-4-16 4-16M9 5q4-16-4-16" stroke="#40c057" stroke-width="4" fill="none"/></g>
   <g class="prop p-carta" transform="translate(0,100)"><rect x="-14" y="-10" width="28" height="20" rx="3" fill="#fff" stroke="#adb5bd"/></g></g></g>
 <g class="paper" transform="translate(0,-250)"><rect x="-95" y="0" width="190" height="125" rx="4" fill="#f4f1e8" stroke="#bdb7a4" stroke-width="2"/>
  <text x="0" y="24" text-anchor="middle" font-size="20" font-weight="800" font-family="Georgia,serif" fill="#333">EL DIARIO</text>
  <path d="M-80 38h160M-80 52h70M-80 64h70M-80 76h70M-80 88h70M-80 100h70M8 52h72M8 64h72M8 76h72M8 88h72" stroke="#9a9484" stroke-width="4"/></g>
</g></g>`;

  const CSS = `
.lh-svg .skin{fill:#ffd2a6}.lh-svg .hair{fill:#f7f8fb;stroke:#c3c8d6;stroke-width:2}.lh-svg .lens{fill:#fff;stroke:#2b2d42;stroke-width:3}.lh-svg .bridge{stroke:#2b2d42;stroke-width:3;fill:none}
.lh-svg .pupil{fill:#101828;transform-box:fill-box;transform-origin:center;animation:lh-blinkeye 4.5s infinite;transition:r .2s}
.lh-svg .shine{fill:#fff}.lh-svg .lids path{fill:#ffd2a6;stroke:#2b2d42;stroke-width:2}
.lh-svg .cheek{fill:#ff8fab;opacity:.55;transition:fill .4s,opacity .4s}
.lh-svg .brow{fill:none;stroke:#2b2d42;stroke-width:3.5;stroke-linecap:round;transform-box:fill-box;transform-origin:center;transition:transform .35s}
.lh-svg .mouth{fill:none;stroke:#7a2e0e;stroke-width:3.5;stroke-linecap:round}
.lh-svg .m-open,.lh-svg .m-big{fill:#7a2e0e;transform-box:fill-box;transform-origin:center}
.lh-svg .m-open,.lh-svg .m-big,.lh-svg .m-sad,.lh-svg .m-grr,.lh-svg .m-o,.lh-svg .m-flat,.lh-svg .m-wavy,.lh-svg .tears,.lh-svg .zzz,.lh-svg .closed,.lh-svg .ojos-feliz,.lh-svg .lids,.lh-svg .steam,.lh-svg .paper,.lh-svg .book,.lh-svg .prop{opacity:0;transition:opacity .25s}
.lh-svg.talk .m-smile,.lh-svg.talk .m-flat,.lh-svg.talk .m-o,.lh-svg.talk .m-wavy{opacity:0!important}.lh-svg.talk .m-open{opacity:1;animation:lh-talk .22s ease-in-out infinite alternate}
.lh-svg.happy .m-smile{d:path("M44 75 Q60 92 76 75")}
.lh-svg.angry .brow.l{transform:rotate(18deg) translateY(3px)}.lh-svg.angry .brow.r{transform:rotate(-18deg) translateY(3px)}
.lh-svg.angry .cheek{fill:#ff4d4d;opacity:.85}.lh-svg.angry .m-smile{opacity:0}.lh-svg.angry:not(.talk) .m-grr{opacity:1}.lh-svg.angry .steam{opacity:1}
.lh-svg.angry .steam path{animation:lh-steam 1s ease-out infinite}.lh-svg.angry .todo{animation:lh-shake .35s ease-in-out 3}
.lh-svg.sad .brow.l{transform:rotate(-16deg)}.lh-svg.sad .brow.r{transform:rotate(16deg)}
.lh-svg.sad .m-smile{opacity:0}.lh-svg.sad:not(.talk) .m-sad{opacity:1}.lh-svg.sad.llora .tears{opacity:1}
.lh-svg.sad .tears ellipse{animation:lh-tear 1.1s ease-in infinite}.lh-svg.sad .tears ellipse:nth-child(2){animation-delay:.55s}
.lh-svg.sleep .gaze,.lh-svg.sleep .lids{opacity:0}.lh-svg.sleep .closed{opacity:1}.lh-svg.sleep .m-smile{opacity:0}.lh-svg.sleep .m-o{opacity:1}
.lh-svg.sleep .zzz{opacity:1}.lh-svg.sleep .zzz text{animation:lh-z 2.4s ease-in infinite}.lh-svg.sleep .zzz text:nth-child(2){animation-delay:.8s}.lh-svg.sleep .zzz text:nth-child(3){animation-delay:1.6s}
.lh-svg.e-cansado .lids{opacity:1}.lh-svg.e-cansado .m-smile{opacity:0}.lh-svg.e-cansado .m-flat{opacity:1}.lh-svg.e-cansado .headg{transform:translateY(6px) rotate(4deg)}
.lh-svg.e-aburrido .m-smile{opacity:0}.lh-svg.e-aburrido .m-flat{opacity:1}.lh-svg.e-aburrido .brow{transform:translateY(3px)}
.lh-svg.e-hambre .m-smile{opacity:0}.lh-svg.e-hambre .m-o{opacity:1}
.lh-svg.e-sorpresa .m-smile{opacity:0}.lh-svg.e-sorpresa:not(.talk) .m-big{opacity:1}.lh-svg.e-sorpresa .brow{transform:translateY(-7px)}.lh-svg.e-sorpresa .pupil{r:5px}
.lh-svg.e-curioso .headg{transform:rotate(-9deg)}.lh-svg.e-curioso .brow.r{transform:translateY(-5px)}
.lh-svg.e-orgullo .m-smile{d:path("M44 75 Q60 92 76 75")}.lh-svg.e-orgullo:not(.walk):not(.sit) .arm.l{transform:rotate(28deg)}.lh-svg.e-orgullo:not(.walk):not(.sit) .arm.r{transform:rotate(-28deg)}
.lh-svg.e-miedo .brow.l{transform:rotate(-16deg)}.lh-svg.e-miedo .brow.r{transform:rotate(16deg)}.lh-svg.e-miedo .m-smile{opacity:0}.lh-svg.e-miedo .m-wavy{opacity:1}.lh-svg.e-miedo .todo{animation:lv-tiembla .12s linear infinite}
.lh-svg.e-carino .gaze{opacity:0}.lh-svg.e-carino .ojos-feliz{opacity:1}.lh-svg.e-carino .cheek{opacity:.95;fill:#ff6b9a}
.lh-svg .headg{transform-box:fill-box;transform-origin:50% 100%;transition:transform .4s}
.lh-svg .limb{transform-box:fill-box;transform-origin:50% 0%;transition:transform .35s}
.lh-svg .torso{transform-box:fill-box;transform-origin:50% 100%;animation:lh-breathe 3.2s ease-in-out infinite}
.lh-svg.pijama .ropa,.lh-svg.pijama .ropa-p{fill:url(#lh-pij)}.lh-svg.pijama .logo{opacity:0}
.lh-svg.walk .leg.l{animation:lh-step .5s ease-in-out infinite alternate}.lh-svg.walk .leg.r{animation:lh-step .5s ease-in-out infinite alternate-reverse}
.lh-svg.walk .arm.l{animation:lh-swing .5s ease-in-out infinite alternate-reverse}.lh-svg.walk:not(.carga) .arm.r{animation:lh-swing .5s ease-in-out infinite alternate}
.lh-svg.walk.brinco .todo{animation:lv-brinco .25s ease-in-out infinite alternate}
.lh-svg.wave .arm.r{animation:lh-wave .4s ease-in-out infinite alternate}
.lh-svg.reach .arm.r{transform:rotate(155deg)}
.lh-svg.feed .arm.r{transform:rotate(65deg)}
.lh-svg.hold .arm.r{transform:rotate(30deg)}.lh-svg.hold .mugi{transform:rotate(-30deg)}
.lh-svg .mugi{transform-box:fill-box;transform-origin:50% 50%;transition:transform .35s}
.lh-svg.drink .arm.r{transform:rotate(128deg)}.lh-svg.drink .mugi{transform:rotate(-100deg)}
.lh-svg.read .arm.l{transform:rotate(-35deg)}.lh-svg.read .arm.r{transform:rotate(35deg)}.lh-svg.read .paper{opacity:1;animation:lh-paper 3s ease-in-out infinite}
.lh-svg.leer .arm.l{transform:rotate(-42deg)}.lh-svg.leer .arm.r{transform:rotate(42deg)}.lh-svg.leer .book{opacity:1}
.lh-svg.regar .arm.r{transform:rotate(-75deg)}.lh-svg .chorro{animation:lv-gota .6s linear infinite}
.lh-svg.barrer .arm.r{animation:lv-barre .7s ease-in-out infinite alternate}.lh-svg.barrer .arm.l{animation:lv-barre .7s ease-in-out infinite alternate-reverse}
.lh-svg.pintar .arm.r{animation:lv-pinta .5s ease-in-out infinite alternate}
.lh-svg.teclear .arm.l,.lh-svg.teclear .arm.r{animation:lv-tecla .18s ease-in-out infinite alternate}
.lh-svg.jugar .arm.l,.lh-svg.jugar .arm.r{transform:rotate(-55deg)}
.lh-svg.bailar .arm.l{animation:lv-baila-l .45s ease-in-out infinite alternate}.lh-svg.bailar .arm.r{animation:lv-baila-r .45s ease-in-out infinite alternate}.lh-svg.bailar .todo{animation:lv-brinco .45s ease-in-out infinite alternate}
.lh-svg.estirar .arm.l{transform:rotate(168deg)}.lh-svg.estirar .arm.r{transform:rotate(-168deg)}
.lh-svg.barriga .arm.l{transform:rotate(-48deg)}
.lh-svg.rascar .arm.r{animation:lv-rasca .25s ease-in-out infinite alternate}
.lh-svg.gafas .arm.r{transform:rotate(140deg)}
.lh-svg.lanzar .arm.r{transform:rotate(-150deg)}
.lh-svg.linterna .arm.r{transform:rotate(-80deg)}
.lh-svg.tap .leg.r{animation:lv-tap .3s ease-in-out infinite alternate}
.lh-svg.bostezo .m-smile,.lh-svg.bostezo .m-flat{opacity:0!important}.lh-svg.bostezo .m-big{opacity:1!important}
.lh-svg.sit .leg,.lh-svg.agachar .leg{transform:scaleY(.42)}
.lh-svg.away{opacity:0}
${['taza', 'bolsa', 'regadera', 'escoba', 'pincel', 'linterna', 'mando', 'carta', 'bolsita', 'cuchillo'].map((p) => `.lh-svg.prop-${p} .p-${p}`).join(',')}{opacity:1}
@keyframes lh-step{from{transform:rotate(22deg)}to{transform:rotate(-22deg)}}
@keyframes lh-swing{from{transform:rotate(18deg)}to{transform:rotate(-18deg)}}
@keyframes lh-wave{from{transform:rotate(140deg)}to{transform:rotate(175deg)}}
@keyframes lh-paper{0%,100%{transform:none}50%{transform:translateY(-3px) rotate(-1deg)}}
@keyframes lh-blinkeye{0%,94%,100%{transform:scaleY(1)}96%{transform:scaleY(.1)}}
@keyframes lh-talk{from{transform:scaleY(.6)}to{transform:scaleY(1.5)}}
@keyframes lh-shake{0%,100%{transform:none}25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
@keyframes lh-steam{0%{opacity:.9;transform:translateY(0)}100%{opacity:0;transform:translateY(-14px)}}
@keyframes lh-tear{0%{transform:translateY(0);opacity:1}100%{transform:translateY(22px);opacity:0}}
@keyframes lh-z{0%{opacity:0;transform:translate(0,0) scale(.6)}30%{opacity:1}100%{opacity:0;transform:translate(14px,-26px) scale(1.2)}}
@keyframes lh-breathe{50%{transform:scale(1.015,.985)}}
@keyframes lv-brinco{from{transform:translateY(0)}to{transform:translateY(-10px)}}
@keyframes lv-tiembla{0%,100%{transform:translateX(0)}50%{transform:translateX(2px)}}
@keyframes lv-barre{from{transform:rotate(-25deg)}to{transform:rotate(15deg)}}
@keyframes lv-pinta{from{transform:rotate(-100deg)}to{transform:rotate(-130deg)}}
@keyframes lv-tecla{from{transform:rotate(-58deg)}to{transform:rotate(-66deg)}}
@keyframes lv-baila-l{from{transform:rotate(150deg)}to{transform:rotate(30deg)}}
@keyframes lv-baila-r{from{transform:rotate(-30deg)}to{transform:rotate(-150deg)}}
@keyframes lv-rasca{from{transform:rotate(158deg)}to{transform:rotate(170deg)}}
@keyframes lv-tap{from{transform:rotate(0)}to{transform:rotate(-14deg)}}
@keyframes lv-gota{from{transform:translateY(0);opacity:1}to{transform:translateY(16px);opacity:0}}
@media (prefers-reduced-motion:reduce){.lh-svg *{animation:none!important;transition:none!important}}`;

  const POSES = ['walk', 'wave', 'reach', 'feed', 'hold', 'drink', 'read', 'leer', 'sit', 'away', 'regar', 'barrer', 'pintar', 'teclear', 'jugar', 'bailar', 'estirar', 'barriga', 'rascar', 'gafas', 'lanzar', 'linterna', 'tap', 'bostezo', 'agachar', 'carga'];
  const PROPS = ['taza', 'bolsa', 'regadera', 'escoba', 'pincel', 'linterna', 'mando', 'carta', 'bolsita', 'cuchillo'];
  const EXPR = { alegria: ['happy'], calma: [], aburrido: ['e-aburrido'], cansado: ['e-cansado'], hambre: ['e-hambre'], triste: ['sad'], llora: ['sad', 'llora'],
    enfado: ['angry'], sorpresa: ['e-sorpresa'], curioso: ['e-curioso'], orgullo: ['happy', 'e-orgullo'], miedo: ['e-miedo'], carino: ['happy', 'e-carino'], dormido: ['sleep'] };
  const TODAS = [...new Set(Object.values(EXPR).flat())];

  LV.crearCuerpo = ({ mundo, reduced = false, fx = () => {}, di = () => {} }) => {
    LV.css('lv-cuerpo-css', CSS);
    const g = mundo.lumiG; g.classList.add('lh-lumi'); g.innerHTML = LUMI;
    const svg = g.firstElementChild, gaze = svg.querySelector('.gaze');
    const L = { x: LV.X.centro, y: 820, rot: 0, s: 1, dir: 1, op: 1 };
    const C = { g, svg, L, velocidad: 0.26, brinco: false, expr: 'calma', mira: null };
    C.render = () => {
      g.setAttribute('transform', `translate(${L.x.toFixed(1)},${L.y.toFixed(1)}) rotate(${L.rot.toFixed(1)},0,-180) scale(${L.dir * L.s},${L.s})`);
      g.style.opacity = L.op;
    };
    /** Interpola L hacia `to` en ms; ok() falso ⇒ se interrumpe con LV.Stop. */
    const dueno = {};                                             // propiedad → animación que la controla ahora
    C.tween = (to, ms, ease = (t) => t, ok) => new Promise((res, rej) => {
      const from = { ...L }, mia = {}; if (reduced) ms = 1;
      Object.keys(to).forEach((k) => { dueno[k] = mia; });
      const t0 = LV.ahora();
      LV.frame((now) => {
        if (ok && !ok()) { rej(new LV.Stop()); return false; }
        const ks = Object.keys(to).filter((k) => dueno[k] === mia);
        if (!ks.length) { res(); return false; }                 // otra animación ha cogido el relevo: esta se retira
        const t = Math.max(0, Math.min(1, (now - t0) / Math.max(1, ms))), e = ease(t);
        ks.forEach((k) => { L[k] = from[k] + (to[k] - from[k]) * e; });
        C.render();
        if (t >= 1) { res(); return false; }
        return true;
      });
    });
    C.esperar = (ms, ok) => new Promise((res, rej) => {
      const t0 = LV.ahora();
      LV.frame((now) => { if (ok && !ok()) { rej(new LV.Stop()); return false; } if (now - t0 >= ms) { res(); return false; } return true; });
    });
    C.pose = (...cls) => { const carga = svg.classList.contains('carga'); POSES.forEach((c) => svg.classList.toggle(c, cls.includes(c))); if (carga) svg.classList.add('carga'); };
    C.poseAdd = (c, on = true) => svg.classList.toggle(c, on);
    C.prop = (p) => { PROPS.forEach((x) => svg.classList.toggle('prop-' + x, x === p)); C.poseAdd('carga', !!p); };
    C.ropa = (pijama) => svg.classList.toggle('pijama', !!pijama);
    C.libro = (color) => svg.querySelector('.book-tapa').setAttribute('fill', color);
    /** Muestra una emoción (nombre de la mente) en cara y postura. */
    C.expresar = (nombre) => {
      if (C.expr === nombre) return;
      C.expr = nombre;
      const cls = EXPR[nombre] || [];
      TODAS.forEach((c) => svg.classList.toggle(c, cls.includes(c)));
      C.brinco = nombre === 'alegria' || nombre === 'orgullo';
      svg.classList.toggle('brinco', C.brinco);
    };
    C.face = (d) => { L.dir = d; C.render(); };
    /** Ojos: dx,dy en -1…1 (en el sistema de la pantalla; se corrige si Lumi mira a la izquierda). */
    C.ojos = (dx, dy) => { gaze.setAttribute('transform', `translate(${(Math.max(-1, Math.min(1, dx)) * 4 * L.dir).toFixed(2)},${(Math.max(-1, Math.min(1, dy)) * 3).toFixed(2)})`); };
    C.mirarPunto = (x, y) => {
      const hx = L.x, hy = L.y - 290, vx = x - hx, vy = y - hy, n = Math.hypot(vx, vy) || 1;
      C.ojos(vx / n, vy / n);
    };
    C.cabeza = () => svg.querySelector('.headg svg').getBoundingClientRect();
    /** Andar hasta x. Velocidad según el ánimo (C.velocidad); acelera y frena; ok() para poder interrumpir. */
    C.andar = async (x, ok, vel) => {
      const dist = Math.abs(x - L.x); if (dist < 4) return;
      L.dir = x < L.x ? -1 : 1; C.poseAdd('walk', true);
      let v = vel || C.velocidad; if (!(v > 0.08 && v < 0.6)) v = 0.26;      // nunca a lo loco (ni NaN)
      const ease = (t) => (dist < 160 ? t : t < 0.12 ? (t * t) / 0.24 : t > 0.88 ? 1 - ((1 - t) * (1 - t)) / 0.24 : t);
      try { await C.tween({ x }, dist / v, ease, ok); } finally { C.poseAdd('walk', false); }
    };
    /** Microgestos: pequeños gestos de reposo según la emoción. */
    const MICRO = {
      async bostezo(ok) { C.poseAdd('bostezo'); C.poseAdd('estirar'); di('Aaaauuum…'); await C.esperar(1500, ok); C.poseAdd('bostezo', false); C.poseAdd('estirar', false); },
      async rascar(ok) { C.poseAdd('rascar'); await C.esperar(1100, ok); C.poseAdd('rascar', false); },
      async gafas(ok) { C.poseAdd('gafas'); await C.esperar(700, ok); C.poseAdd('gafas', false); },
      async tararear(ok) { fx(['♪', '♫', '🎵'], 3, L.x + 40, L.y - 330); await C.esperar(1200, ok); },
      async tamborilear(ok) { C.poseAdd('tap'); await C.esperar(1400, ok); C.poseAdd('tap', false); },
      async suspiro(ok) { di('Uff…'); await C.esperar(1200, ok); },
      async barriga(ok) { C.poseAdd('barriga'); di('Grrr… (mi tripa)'); await C.esperar(1400, ok); C.poseAdd('barriga', false); },
      async alrededor(ok) { C.ojos(-1, 0); await C.esperar(500, ok); C.ojos(1, -0.3); await C.esperar(500, ok); C.ojos(0, 0); },
      async ventana(ok) { C.mirarPunto(LV.X.ventana, 250); await C.esperar(1300, ok); C.ojos(0, 0); },
      async estirar(ok) { C.poseAdd('estirar'); await C.esperar(1000, ok); C.poseAdd('estirar', false); },
    };
    const MICRO_POR_EMO = { cansado: ['bostezo', 'bostezo', 'estirar'], aburrido: ['suspiro', 'tamborilear', 'alrededor', 'ventana'], hambre: ['barriga', 'barriga', 'alrededor'],
      alegria: ['tararear', 'tararear', 'gafas'], calma: ['gafas', 'rascar', 'ventana', 'tararear'], curioso: ['alrededor', 'ventana', 'rascar'], triste: ['suspiro', 'ventana'], orgullo: ['tararear'] };
    C.micro = (emo, ok) => MICRO[pick(MICRO_POR_EMO[emo] || ['gafas', 'alrededor'])](ok).catch(() => {});
    C.MICRO = MICRO;
    C.render();
    return C;
  };
  LV.sleep = sleep;
})();
