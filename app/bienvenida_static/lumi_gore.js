/* Vida de Lumi (spec 026) · El gore de La Liberación (petición del usuario: al menos 10 animaciones explícitas).
 *  Cuando los tentáculos alcanzan a Lumi, su cuerpo se cambia por un muñeco de trozos con su mismo aspecto
 *  (mismas piezas y medidas que lumi_cuerpo.js) y pasa esto, en orden:
 *   1 empalamiento (un tentáculo le atraviesa el pecho y gotea) · 2 chorro de sangre · 3 los ojos (cruces, gafas rotas
 *   y lágrimas de sangre) · 4 brazo arrancado · 5 pierna arrancada · 6 el mordisco de Michi (mandíbulas y pedazos) ·
 *   7 decapitación (fuente en el cuello y la cabeza rodando) · 8 charcos que se extienden · 9 salpicaduras y regueros
 *   en la pared · 10 sangre chorreando por la pantalla · 11 la pantalla se agrieta.
 *  Todo es SVG/CSS dibujado aquí (nada que descargar). Con «reducir movimiento» se ve el resultado final, sin animar.
 *  LV.gore({ mundo, root, x, dir, desdeX, reduced }) → { run(): Promise, quitar() } */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.gore) return;
  const NS = 'http://www.w3.org/2000/svg';
  const SUELO = 828;                              // y del suelo en el mundo (los pies de Lumi están en 820)
  const ROJO = ['#8a0303', '#a30808', '#6e0202', '#c21010'];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pickR = (a) => a[Math.floor(Math.random() * a.length)];

  if (LV.css) LV.css('lv-gore-css', `
.lv-gore .pz{transform-box:fill-box;transform-origin:center}
.lv-gore .pz-cuerpo{transform-origin:50% 100%}
.lv-gore .head .mouth,.lv-gore .head .m-open,.lv-gore .head .m-big,.lv-gore .head .m-o,.lv-gore .head .gaze,.lv-gore .head .lids,.lv-gore .head .closed,
.lv-gore .head .ojos-feliz,.lv-gore .head .tears,.lv-gore .head .steam,.lv-gore .head .zzz,.lv-gore .head .cheek{display:none}
.lv-gore .muerto{opacity:0}.lv-gore .lagr{transform-box:fill-box;transform-origin:50% 0}
.lv-gore .sangre{fill:#8a0303}.lv-gore .pinch{fill:none;stroke:#120008;stroke-linecap:round}
#lumi-hola .lv-gore-gotas{position:absolute;inset:0;z-index:65;pointer-events:none;overflow:hidden}
#lumi-hola .lv-gore-gotas i{position:absolute;top:-2%;width:var(--w,14px);height:0;border-radius:0 0 999px 999px;
 background:linear-gradient(#4a0000,#9a0505 70%,#c21010);box-shadow:inset -2px 0 3px rgba(0,0,0,.35)}
#lumi-hola .lv-gore-gotas b{position:absolute;left:0;right:0;top:0;height:0;background:linear-gradient(#5c0000,rgba(120,0,0,.0))}
#lumi-hola .lv-gore-grieta{position:absolute;inset:0;z-index:66;pointer-events:none;width:100%;height:100%}
#lumi-hola .lv-gore-grieta path{fill:none;stroke:rgba(235,235,245,.85);stroke-width:.28;vector-effect:non-scaling-stroke;stroke-linecap:round}
#lumi-hola .lv-gore-grieta path.s{stroke:rgba(0,0,0,.55);stroke-width:2.6}
#lumi-hola .lv-gore-grieta path.l{stroke-width:1.4}`);

  /* El muñeco: las mismas piezas que el cuerpo de Lumi (origen entre los pies, ~360 de alto). */
  const MUNECO = () => `
 <g transform="translate(-22,-98)"><g class="pz pz-pierna-l"><rect x="-12" y="0" width="24" height="88" rx="11" fill="#2f3b6b"/><ellipse cx="5" cy="92" rx="21" ry="10" fill="#1f2230"/>
   <ellipse class="muerto mu-cadera" cx="0" cy="2" rx="11" ry="5" fill="#6e0202"/></g></g>
 <g transform="translate(22,-98)"><g class="pz pz-pierna-r"><rect x="-12" y="0" width="24" height="88" rx="11" fill="#2f3b6b"/><ellipse cx="5" cy="92" rx="21" ry="10" fill="#1f2230"/></g></g>
 <g class="pz pz-cuerpo">
  <g class="pz pz-torso"><rect x="-50" y="-215" width="100" height="125" rx="36" fill="#4b6bfb"/><path d="M-20 -212q20 18 40 0" fill="#fff" opacity=".9"/>
   <text x="0" y="-140" text-anchor="middle" font-size="34" font-weight="800" fill="#ffd43b" font-family="sans-serif">L</text>
   <rect x="-14" y="-252" width="28" height="40" rx="6" fill="#ffd2a6"/>
   <g class="muerto mu-herida"><circle cx="0" cy="-160" r="15" fill="#5c0000"/><path d="M-6 -150q4 40 -2 70M8 -152q2 30 6 58" stroke="#8a0303" stroke-width="7" fill="none" stroke-linecap="round"/></g>
   <g class="muerto mu-mordisco"><path d="M50 -205q-48 20 -40 62q-4 40 40 50z" fill="#4a0000"/><path d="M48 -200q-36 20 -30 56q-2 34 30 44" fill="none" stroke="#c21010" stroke-width="5"/>
    <path d="M14 -176l8 6M12 -152l9 2M16 -126l8 -4" stroke="#f3e6d8" stroke-width="5" stroke-linecap="round"/></g>
   <g class="muerto mu-cuello"><ellipse cx="0" cy="-252" rx="15" ry="6" fill="#5c0000"/><circle cx="0" cy="-252" r="4" fill="#f3e6d8"/></g>
   <g class="muerto mu-hombro"><ellipse cx="48" cy="-198" rx="12" ry="9" fill="#5c0000"/><circle cx="48" cy="-198" r="3.5" fill="#f3e6d8"/></g></g>
  <g transform="translate(-48,-200)"><g class="pz pz-brazo-l"><rect x="-11" y="0" width="22" height="92" rx="11" fill="#4b6bfb"/><circle cx="0" cy="98" r="13" fill="#ffd2a6"/></g></g>
 </g>
 <g transform="translate(48,-200)"><g class="pz pz-brazo-r"><rect x="-11" y="0" width="22" height="92" rx="11" fill="#4b6bfb"/><circle cx="0" cy="98" r="13" fill="#ffd2a6"/>
   <ellipse class="muerto mu-munon" cx="0" cy="2" rx="11" ry="5" fill="#6e0202"/></g></g>
 <g class="pz pz-cabeza"><svg x="-75" y="-358" width="150" height="150" viewBox="0 0 120 120" overflow="visible">${LV.HEAD || '<circle cx="60" cy="58" r="40" fill="#ffd2a6"/>'}
   <g class="muerto mu-ojos" stroke="#2b2d42" stroke-width="3.2" stroke-linecap="round"><path d="M38 50l12 12M50 50l-12 12M70 50l12 12M82 50l-12 12"/></g>
   <g class="muerto mu-gafas" stroke="#2b2d42" stroke-width="1.6" fill="none"><path d="M36 48l6 7 -3 6 7 4M72 63l5 -6 6 2 3 -9"/></g>
   <ellipse class="muerto mu-boca" cx="60" cy="84" rx="9" ry="7" fill="#3a0000"/>
   <g class="mu-lagrimas"><path class="lagr" d="M41 66q-2 18 1 34q2 6 4 0q2-16 -1-34z" fill="#8a0303" transform="scale(1,0)"/><path class="lagr" d="M79 66q-2 18 1 34q2 6 4 0q2-16 -1-34z" fill="#8a0303" transform="scale(1,0)"/>
    <path class="lagr" d="M58 90q-1 10 1 18q2 4 3 0q1-9 -1-18z" fill="#6e0202" transform="scale(1,0)"/></g>
   <ellipse class="muerto mu-cuello-c" cx="60" cy="98" rx="13" ry="5" fill="#5c0000"/></svg></g>`;

  LV.gore = ({ mundo, root, x, dir = 1, desdeX = null, reduced = false } = {}) => {
    const capa = mundo.gatoG.parentNode;
    const G = document.createElementNS(NS, 'g'); G.setAttribute('class', 'lv-gore'); G.setAttribute('aria-hidden', 'true');
    const fondo = document.createElementNS(NS, 'g');            // charcos y pared (detrás del muñeco)
    const rag = document.createElementNS(NS, 'g'); rag.setAttribute('class', 'lh-svg'); rag.setAttribute('transform', `translate(${x.toFixed(1)},820) scale(${dir},1)`);
    rag.innerHTML = MUNECO();
    const frente = document.createElementNS(NS, 'g');            // salpicaduras, tentáculo, mandíbulas
    G.append(fondo, rag, frente);
    capa.append(G);
    const htmlCosas = [];
    const q = (s) => rag.querySelector(s);
    const W = (lx, ly) => [x + dir * lx, 820 + ly];              // de coordenadas del muñeco al mundo
    const anim = (el, kf, { delay = 0, dur = 600, easing = 'ease-out' } = {}) => {
      if (!el) return null;
      try { return el.animate(kf, { duration: reduced ? 0 : dur, delay: reduced ? 0 : delay, fill: 'forwards', easing }); } catch (e) { return null; }
    };
    const ver = (el, delay = 0, dur = 250) => anim(el, [{ opacity: 0 }, { opacity: 1 }], { delay, dur });
    const svgEl = (tag, attrs, padre = frente) => { const e = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, String(v))); padre.append(e); return e; };

    /** Gotas con gravedad desde (wx, wy): salen disparadas y se quedan en el suelo. */
    function chorro(wx, wy, n, { delay = 0, fuerza = 1, arriba = 1, ang = null } = {}) {
      for (let i = 0; i < n; i++) {
        const r = rnd(2.5, 7.5), c = svgEl('circle', { cx: wx.toFixed(1), cy: wy.toFixed(1), r: r.toFixed(1), fill: pickR(ROJO), opacity: 0 });
        const a = ang != null ? ang + rnd(-0.5, 0.5) : rnd(-Math.PI, 0), v = rnd(140, 420) * fuerza;
        const vx = Math.cos(a) * v, vy = Math.sin(a) * v * arriba, g = 900, frames = [];
        const tSuelo = (() => { const A = 0.5 * g, B = vy, Cc = -(SUELO - wy + rnd(-6, 10)); return (-B + Math.sqrt(B * B - 4 * A * Cc)) / (2 * A); })();
        for (let k = 0; k <= 8; k++) { const t = (tSuelo * k) / 8; frames.push({ opacity: 1, transform: `translate(${(vx * t).toFixed(1)}px,${(vy * t + 0.5 * g * t * t).toFixed(1)}px)` }); }
        frames[frames.length - 1].transform += ' scale(1.6,0.45)';    // se aplasta al caer
        anim(c, frames, { delay: delay + rnd(0, 180), dur: Math.max(350, tSuelo * 1000), easing: 'linear' });
      }
    }
    /** Una mancha irregular (blob) en (wx, wy). */
    function mancha(wx, wy, r, delay, padre = fondo, color = '#7a0202') {
      const pts = [], n = 12;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, rr = r * rnd(0.55, 1.25); pts.push([wx + Math.cos(a) * rr, wy + Math.sin(a) * rr * 0.9]); }
      const d = `M${pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join(' L')} Z`;
      const p = svgEl('path', { d, fill: color, 'stroke-linejoin': 'round', 'stroke-width': r * 0.25, stroke: color, class: 'pz', opacity: 0.92, transform: 'scale(0)' }, padre);
      anim(p, [{ transform: 'scale(0)', opacity: 0 }, { transform: 'scale(1.15)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)', opacity: 0.92 }], { delay, dur: 260 });
      for (let i = 0; i < 3; i++) {                                  // gotitas alrededor
        const a = rnd(0, Math.PI * 2), dd = r * rnd(1.3, 2.1);
        const c = svgEl('circle', { cx: (wx + Math.cos(a) * dd).toFixed(1), cy: (wy + Math.sin(a) * dd).toFixed(1), r: (r * rnd(0.08, 0.2)).toFixed(1), fill: color, opacity: 0 }, padre);
        ver(c, delay + 120, 120);
      }
      return p;
    }

    async function run() {
      const T = reduced ? () => 0 : (ms) => ms;
      const [tx, ty] = W(0, -160), [nx, ny] = W(0, -252), [hx, hy] = W(48 * 1, -198);
      // 1 · Empalamiento: un tentáculo le atraviesa el pecho y gotea
      const ox = desdeX != null ? desdeX : x + dir * 420;
      const pin = svgEl('path', { class: 'pinch', 'stroke-width': 17, d: `M${ox} ${820 - 520} C${(ox + tx) / 2} ${ty - 260} ${tx - dir * 60} ${ty - 40} ${tx - dir * 150} ${ty + 30}` });
      const L = pin.getTotalLength(); pin.style.strokeDasharray = L; pin.style.strokeDashoffset = L;
      anim(pin, [{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { dur: 380, easing: 'ease-in' });
      ver(q('.mu-herida'), T(330), 120);
      anim(q('.pz-cuerpo'), [{ transform: 'translate(0,0)' }, { transform: 'translate(0,-14px) rotate(-4deg)' }, { transform: 'translate(0,0)' }], { delay: T(340), dur: 300 });
      for (let i = 0; i < 7; i++) {                                  // goteo por el tentáculo
        const p = pin.getPointAtLength(L * rnd(0.55, 0.95));
        const d = svgEl('ellipse', { cx: p.x.toFixed(1), cy: p.y.toFixed(1), rx: 3.2, ry: 5, fill: pickR(ROJO), opacity: 0 });
        anim(d, [{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(0,${(SUELO - p.y).toFixed(0)}px)`, opacity: 1 }], { delay: T(500 + i * 260), dur: 650, easing: 'ease-in' });
      }
      // 2 · Chorro de sangre desde el pecho
      chorro(tx, ty, 34, { delay: T(450), fuerza: 1.1 });
      // 3 · Los ojos: cruces, gafas rotas, boca abierta y lágrimas de sangre
      ['.mu-ojos', '.mu-gafas', '.mu-boca'].forEach((s, i) => ver(q(s), T(1100 + i * 120), 150));
      q('.mu-lagrimas').querySelectorAll('.lagr').forEach((p, i) => { anim(p, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { delay: T(1300 + i * 200), dur: 1400, easing: 'ease-in' }); });
      // 4 · Brazo arrancado: sale volando y cae; chorro por el hombro
      ver(q('.mu-hombro'), T(1900), 80); ver(q('.mu-munon'), T(1900), 80);
      anim(q('.pz-brazo-r'), [{ transform: 'translate(0,0) rotate(0)' }, { transform: 'translate(120px,-150px) rotate(260deg)', offset: 0.45 }, { transform: 'translate(230px,150px) rotate(470deg)' }], { delay: T(1900), dur: 1100, easing: 'cubic-bezier(.2,.6,.4,1)' });
      chorro(hx, hy, 22, { delay: T(1900), fuerza: 0.9, ang: dir > 0 ? -0.6 : -2.5 });
      // 5 · Pierna arrancada
      ver(q('.mu-cadera'), T(2700), 80);
      anim(q('.pz-pierna-l'), [{ transform: 'translate(0,0) rotate(0)' }, { transform: 'translate(-90px,-40px) rotate(-120deg)', offset: 0.4 }, { transform: 'translate(-170px,40px) rotate(-90deg)' }], { delay: T(2700), dur: 900 });
      chorro(...W(-22, -98), 18, { delay: T(2700), fuerza: 0.7, ang: dir > 0 ? -2.4 : -0.7 });
      // 6 · El mordisco de Michi: mandíbulas con dientes que se cierran sobre el costado
      const mand = svgEl('g', { class: 'pz', opacity: 0 }); const [bx, by] = W(40, -160);
      const dientes = (y0, s) => Array.from({ length: 7 }, (_, i) => `M${bx - 75 + i * 22} ${y0}l11 ${s * 34}l11 ${-s * 34}`).join('');
      mand.innerHTML = `<path d="M${bx - 90} ${by - 95}q90 -70 180 0v22h-180z" fill="#0b0006"/><path d="${dientes(by - 73, 1)}" fill="#f1ece3"/>`
        + `<path d="M${bx - 90} ${by + 95}q90 70 180 0v-22h-180z" fill="#0b0006"/><path d="${dientes(by + 73, -1)}" fill="#f1ece3"/>`;
      const [up, down] = [mand.children[0], mand.children[2]];
      anim(mand, [{ opacity: 0 }, { opacity: 1 }], { delay: T(3300), dur: 150 });
      [[mand.children[0], mand.children[1], 1], [mand.children[2], mand.children[3], -1]].forEach(([a, b, s]) => [a, b].forEach((e) => anim(e, [{ transform: `translate(0,${-s * 60}px)` }, { transform: `translate(0,${s * 48}px)`, offset: 0.55 }, { transform: `translate(0,${-s * 70}px)` }], { delay: T(3350), dur: 900, easing: 'ease-in-out' })));
      void up; void down;
      ver(q('.mu-mordisco'), T(3800), 60);
      chorro(bx, by, 26, { delay: T(3800), fuerza: 0.8 });
      anim(mand, [{ opacity: 1 }, { opacity: 0 }], { delay: T(4300), dur: 400 });
      // 7 · Decapitación: fuente en el cuello y la cabeza rodando por el suelo
      ver(q('.mu-cuello'), T(4400), 60); ver(q('.mu-cuello-c'), T(4400), 60);
      anim(q('.pz-cabeza'), [{ transform: 'translate(0,0) rotate(0)' }, { transform: 'translate(40px,-150px) rotate(200deg)', offset: 0.3 }, { transform: 'translate(260px,232px) rotate(620deg)', offset: 0.75 }, { transform: 'translate(330px,232px) rotate(700deg)' }], { delay: T(4400), dur: 1700, easing: 'ease-out' });
      for (let k = 0; k < 4; k++) chorro(nx, ny, 16, { delay: T(4400 + k * 330), fuerza: 0.75, arriba: 1.3, ang: -Math.PI / 2 });
      // el cuerpo se desploma
      anim(q('.pz-cuerpo'), [{ transform: 'translate(0,0) rotate(0)' }, { transform: `translate(-30px,105px) rotate(-82deg)` }], { delay: T(5000), dur: 700, easing: 'cubic-bezier(.5,0,.8,.4)' });
      anim(q('.pz-pierna-r'), [{ transform: 'rotate(0)' }, { transform: 'translate(10px,30px) rotate(78deg)' }], { delay: T(5200), dur: 600, easing: 'ease-in' });
      // 8 · Charcos que se extienden (bajo el cuerpo y bajo la cabeza)
      const charco = (cx, rx, delay, dur) => { const e = svgEl('ellipse', { cx: cx.toFixed(1), cy: SUELO + 2, rx, ry: rx * 0.085, class: 'pz sangre', transform: 'scale(0)' }, fondo); anim(e, [{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { delay, dur, easing: 'ease-out' }); };
      charco(x - dir * 40, 330, T(4800), 2600); charco(x + dir * 330, 120, T(6000), 1800); charco(x + dir * 200, 70, T(3000), 1500);
      // 9 · Salpicaduras y regueros en la pared
      for (let i = 0; i < 8; i++) {
        const sx = x + rnd(-480, 480), sy = rnd(330, 650), r = rnd(14, 34), dl = T(5000 + i * 110);
        mancha(sx, sy, r, dl);
        const rg = svgEl('rect', { x: (sx - r * 0.18).toFixed(1), y: sy.toFixed(1), width: (r * 0.36).toFixed(1), height: rnd(60, 170).toFixed(0), rx: r * 0.18, fill: '#7a0202', class: 'lagr', transform: `translate(0,${sy.toFixed(1)}) scale(1,0) translate(0,${(-sy).toFixed(1)})` }, fondo);
        anim(rg, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { delay: dl + T(200), dur: 2600, easing: 'ease-in' });
      }
      // 10 · Sangre chorreando por la pantalla
      if (root) {
        const gotas = document.createElement('div'); gotas.className = 'lv-gore-gotas'; gotas.setAttribute('aria-hidden', 'true');
        const banda = document.createElement('b'); gotas.append(banda);
        for (let i = 0; i < 18; i++) {
          const d = document.createElement('i'); d.style.left = `${(i / 18) * 100 + rnd(-2, 2)}%`; d.style.setProperty('--w', `${rnd(10, 26).toFixed(0)}px`);
          gotas.append(d);
          anim(d, [{ height: '0%' }, { height: `${rnd(22, 85).toFixed(0)}%` }], { delay: T(5600 + rnd(0, 900)), dur: rnd(2200, 4200), easing: 'cubic-bezier(.4,0,.9,.6)' });
        }
        anim(banda, [{ height: '0%' }, { height: '9%' }], { delay: T(5600), dur: 900 });
        root.append(gotas); htmlCosas.push(gotas);
      }
      // 11 · La pantalla se agrieta
      if (root) {
        const s = document.createElementNS(NS, 'svg'); s.setAttribute('class', 'lv-gore-grieta'); s.setAttribute('viewBox', '0 0 100 100'); s.setAttribute('preserveAspectRatio', 'none'); s.setAttribute('aria-hidden', 'true');
        const cx = rnd(38, 62), cy = rnd(35, 55), rayos = [];
        for (let i = 0; i < 11; i++) {
          let a = (i / 11) * Math.PI * 2 + rnd(-0.2, 0.2), px = cx, py = cy, d = `M${cx} ${cy}`;
          for (let k = 0; k < 6; k++) { a += rnd(-0.35, 0.35); const st = rnd(5, 12); px += Math.cos(a) * st; py += Math.sin(a) * st; d += ` L${px.toFixed(1)} ${py.toFixed(1)}`; }
          rayos.push(d);
        }
        const anillo = Array.from({ length: 2 }, (_, j) => { const r = 5 + j * 6; let d = ''; for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI * 2, rr = r * rnd(0.8, 1.2); d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)} `; } return d; });
        s.innerHTML = rayos.map((d) => `<path class="s" d="${d}"/><path class="l" d="${d}"/>`).join('') + anillo.map((d) => `<path class="s" d="${d}"/><path d="${d}"/>`).join('');
        s.style.opacity = '0'; anim(s, [{ opacity: 0 }, { opacity: 1 }], { delay: T(7000), dur: 60 });
        s.querySelectorAll('path').forEach((p) => { p.setAttribute('pathLength', '1'); p.style.strokeDasharray = '1'; p.style.strokeDashoffset = '1'; anim(p, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { delay: T(7000), dur: 260, easing: 'ease-out' }); });
        root.append(s); htmlCosas.push(s);
        if (!reduced && mundo.flash) setTimeout(() => mundo.flash(), 7000);
      }
      await new Promise((r) => setTimeout(r, reduced ? 300 : 8200));
    }
    return { run, quitar: () => { G.remove(); htmlCosas.forEach((e) => e.remove()); }, el: G };
  };
})();
