/* Vida de Lumi (spec 021 §17) · 20 eventos surrealistas, en 4 niveles que se desbloquean con el tiempo que pasas con Lumi
 * (nivel 1 desde el principio · 2 a los 4 min · 3 a los 10 min · 4 a los 20 min; los de nivel 4, como mucho uno al día).
 * Se suman a LV.SORPRESAS (los sortea lumi_sorpresas.js) y se apuntan en el álbum de «cosas raras que he visto» (📔).
 * Todo con el dibujo que ya hay: emojis y formas SVG en la escena (sprites), bocadillos de otros personajes y clases CSS. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.SURREAL) return;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const X = () => LV.X;
  const NS = 'http://www.w3.org/2000/svg';
  const lin = (t) => t, suave = (t) => 1 - Math.pow(1 - t, 3), arco = (t) => t * t;
  const ls = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* */ } } };

  LV.css('lv-surreal-css', `
.lh-svg.sin-gafas .lens,.lh-svg.sin-gafas .bridge{opacity:0}
.lh-room.temblor{animation:lv-temblor .12s linear 4}
@keyframes lv-temblor{0%,100%{transform:translate(0,0)}25%{transform:translate(-6px,3px)}75%{transform:translate(6px,-3px)}}
.lh-room.real{filter:sepia(.35) saturate(1.8) hue-rotate(-18deg) brightness(1.05)}
.lv-sur text{font-family:sans-serif}
#lumi-hola .lv-album-btn{font:inherit;cursor:pointer;border-radius:999px;border:2px solid #f59f00;background:#fff4e0;padding:.3rem .7rem}
#lumi-hola .lv-album{position:absolute;inset:8% 10%;background:#fffdf6;border:3px solid #f59f00;border-radius:1.2rem;box-shadow:0 10px 40px rgba(0,0,0,.25);padding:1rem 1.3rem;overflow:auto;z-index:30;color:#1d2340}
#lumi-hola .lv-album h2{margin:.2rem 0 .6rem;font-size:1.4rem}
#lumi-hola .lv-album h3{margin:.8rem 0 .3rem;font-size:1.05rem}
#lumi-hola .lv-album ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(13rem,1fr));gap:.4rem}
#lumi-hola .lv-album li button{width:100%;text-align:left;font:inherit;cursor:pointer;background:#fff;border:2px solid #ffd76a;border-radius:.8rem;padding:.45rem .6rem;color:#1d2340}
#lumi-hola .lv-album li button[disabled]{cursor:default;opacity:.55;border-style:dashed}
#lumi-hola .lv-album .cerrar{position:sticky;top:0;float:right;font:inherit;cursor:pointer;border-radius:999px;border:2px solid #b8bfe6;background:#fff;padding:.3rem .8rem}`);

  /* ── Niveles: tiempo total con Lumi en pantalla (guardado en el navegador) ── */
  setInterval(() => {
    const r = document.getElementById('lumi-hola');
    if (!r || document.hidden || r.classList.contains('chatmode')) return;
    ls.set('lumi.tiempo', String((+ls.get('lumi.tiempo') || 0) + 10));
  }, 10000);
  LV.NIVEL_MIN = [0, 0, 4, 10, 20];                       // minutos para desbloquear cada nivel
  LV.nivelSurreal = () => { const m = (+ls.get('lumi.tiempo') || 0) / 60; return m >= 20 ? 4 : m >= 10 ? 3 : m >= 4 ? 2 : 1; };

  /* ── Álbum de cosas raras ── */
  const album = () => { try { return JSON.parse(ls.get('lumi.album') || '[]'); } catch (e) { return []; } };
  LV.albumApuntar = (id) => { const a = album(); if (!a.includes(id)) { a.push(id); ls.set('lumi.album', JSON.stringify(a)); } if (LV.albumRefrescar) LV.albumRefrescar(); };
  const DE_MICHI = [{ id: 'caca', icono: '💩', nombre: 'La caca de Michi' }, { id: 'locura', icono: '🌙', nombre: 'La hora loca de Michi' }, { id: 'teclado', icono: '⌨️', nombre: 'Michi en el teclado' }];
  /** Botón 📔 (aparece cuando has visto algo) y la ventana del álbum. alVer(id) vuelve a lanzar un evento ya visto. */
  LV.montarAlbum = (root, alVer) => {
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'lv-album-btn'; btn.title = 'Álbum de cosas raras que he visto';
    const pintar = () => { const n = album().length; btn.hidden = n === 0; btn.textContent = `📔 ${n}`; };
    LV.albumRefrescar = pintar; pintar();
    btn.onclick = () => {
      root.querySelector('.lv-album')?.remove();
      const vistos = album(), box = document.createElement('div');
      box.className = 'lv-album'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Álbum de cosas raras');
      const cerrar = document.createElement('button'); cerrar.className = 'cerrar'; cerrar.type = 'button'; cerrar.textContent = '✖ Cerrar'; cerrar.onclick = () => box.remove();
      const h2 = document.createElement('h2'); h2.textContent = `📔 Cosas raras que he visto (${vistos.length})`;
      box.append(cerrar, h2);
      const grupos = [['Sorpresas de casa', LV.SORPRESAS.filter((s) => !s.nivel)], ['Cosas de Michi', DE_MICHI],
        ...[1, 2, 3, 4].map((n) => [`Rarezas de nivel ${n}${n > LV.nivelSurreal() ? ' 🔒' : ''}`, LV.SORPRESAS.filter((s) => s.nivel === n)]),
        ['Secretos del reloj y de Michi 🕰️', LV.SORPRESAS.filter((s) => s.nivel === 9)]];   // spec 038
      grupos.forEach(([t, lista]) => {
        const h3 = document.createElement('h3'); h3.textContent = t; const ul = document.createElement('ul');
        lista.forEach((s) => {
          const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button';
          const visto = vistos.includes(s.id);
          b.textContent = visto ? `${s.icono} ${s.nombre}` : '❓ ???'; b.disabled = !visto || !s.guion;
          if (visto && s.guion) { b.title = 'Volver a verlo'; b.onclick = () => { box.remove(); alVer(s.id); }; }
          li.append(b); ul.append(li);
        });
        box.append(h3, ul);
      });
      root.append(box); cerrar.focus();
    };
    return btn;
  };

  /* ── Utilidades de escena ── */
  const sv = (tag, attrs) => { const e = document.createElementNS(NS, tag); Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v)); return e; };
  const poner = (A, el) => { const s = A.mundo.svg; s.insertBefore(el, s.querySelector('.dim')); return el; };
  /** Un emoji (o varios) en la escena, con posición, giro, escala y opacidad; to() lo anima y seguir(fn) lo pega a algo. */
  function sprite(A, txt, x, y, size = 40) {
    const g = poner(A, sv('g', { class: 'lv-sur' }));
    const s = { g, x, y, r: 0, k: 1, op: 1, sig: null };
    s.add = (t, dx = 0, dy = 0, sz = size) => { const e = sv('text', { x: dx, y: dy + sz * 0.35, 'text-anchor': 'middle', 'font-size': sz }); e.textContent = t; g.append(e); return s; };
    s.put = () => { g.setAttribute('transform', `translate(${s.x.toFixed(1)},${s.y.toFixed(1)}) rotate(${s.r.toFixed(1)}) scale(${s.k.toFixed(3)})`); g.style.opacity = s.op; return s; };
    s.txt = (t) => { g.firstChild.textContent = t; return s; };
    s.to = (p, ms, ease = suave) => new Promise((res, rej) => {
      const from = { x: s.x, y: s.y, r: s.r, k: s.k, op: s.op }, t0 = LV.ahora();
      LV.frame((n) => {
        if (!g.isConnected) { res(); return false; }
        if (!A.ok()) { rej(new LV.Stop()); return false; }
        const t = Math.min(1, (n - t0) / ms), e = ease(t);
        Object.keys(p).forEach((k) => { s[k] = from[k] + (p[k] - from[k]) * e; });
        s.put(); if (t >= 1) { res(); return false; } return true;
      });
    });
    s.seguir = (fn) => { s.sig = fn; };
    s.quitar = () => g.remove();
    LV.frame(() => { if (!g.isConnected) return false; if (s.sig) { Object.assign(s, s.sig()); s.put(); } return true; });
    if (txt) s.add(txt);
    return s.put();
  }
  /** Bocadillo de otro personaje (pez, planta, fantasma, dinosaurio…). */
  function globo(A, texto, x, y, ms = 2800, size = 22) {
    const w = Math.max(60, texto.length * size * 0.52 + 26), h = size + 22;
    const g = poner(A, sv('g', { class: 'lv-sur', transform: `translate(${x},${y})` }));
    g.append(sv('rect', { x: -w / 2, y: -h, width: w, height: h, rx: 14, fill: '#fff', stroke: '#2b2d42', 'stroke-width': 3 }),
      sv('path', { d: `M-8 -2l8 16 8-16`, fill: '#fff', stroke: '#2b2d42', 'stroke-width': 3 }));
    const t = sv('text', { x: 0, y: -h / 2 + size * 0.36, 'text-anchor': 'middle', 'font-size': size, 'font-weight': 700, fill: '#1d2340' }); t.textContent = texto; g.append(t);
    setTimeout(() => g.remove(), ms);
    return g;
  }
  /** Spec 038 · el dinosaurio vecino, dibujado y vivo (antes era un emoji del revés): anda moviendo las patas, mueve la
   * cola, respira, parpadea y abre la boca. Origen entre los pies; dir 1 = mira a la izquierda (hacia Lumi). */
  function dino(A, x, y, k = 1) {
    const g = poner(A, sv('g', { class: 'lv-sur lv-dino' }));
    const O = 'stroke="#2b2d42" stroke-width="4" stroke-linejoin="round"';
    const pata = (c) => `<ellipse cx="0" cy="18" rx="34" ry="44" fill="${c}" ${O}/><rect x="-15" y="42" width="30" height="58" rx="12" fill="${c}" ${O}/><ellipse cx="-14" cy="102" rx="32" ry="12" fill="${c}" ${O}/><path d="M-40 104l-6 4M-30 108l-4 5M-20 110l-2 5" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`;
    g.innerHTML = `<g class="d-todo">
 <g class="d-pataB" transform="translate(48,-110)">${pata('#4ea85a')}</g>
 <g class="d-cola"><path d="M55 -196Q170 -200 248 -126Q236 -118 226 -122Q160 -150 55 -126Z" fill="#5fbf6a" ${O}/><path d="M120 -186l10-18 10 20M168 -172l12-16 8 20M206 -150l14-12 4 18" fill="#3f9e4d" ${O}/></g>
 <g class="d-cuerpo"><ellipse cx="20" cy="-160" rx="96" ry="76" fill="#5fbf6a" ${O}/><ellipse cx="-14" cy="-138" rx="56" ry="52" fill="#d8f0b0"/>
  <path d="M-34 -150q20 8 40 0M-34 -128q20 8 40 0M-30 -106q18 8 36 0" stroke="#b5d98a" stroke-width="4" fill="none" stroke-linecap="round"/>
  <path d="M-12 -232l12-24 14 22M30 -234l14-24 12 24M70 -222l16-20 8 24" fill="#3f9e4d" ${O}/></g>
 <g class="d-brazoB" transform="translate(-30,-170)"><path d="M0 0q-22 6-28 26l10 4q8-12 22-16z" fill="#4ea85a" ${O}/></g>
 <g class="d-pataA" transform="translate(-8,-106)">${pata('#5fbf6a')}</g>
 <g class="d-cabeza">
  <ellipse cx="-56" cy="-214" rx="42" ry="48" fill="#5fbf6a" ${O}/>
  <ellipse cx="-110" cy="-250" rx="52" ry="12" fill="#a61e4d"/>
  <g class="d-mandibula"><path d="M-48 -262Q-60 -236 -110 -232Q-160 -232 -176 -250L-170 -258Q-120 -246 -48 -262Z" fill="#5fbf6a" ${O}/>
   <path d="M-160 -252l5 -9 5 9M-140 -249l5 -9 5 9M-118 -248l5 -9 5 9" fill="#fff"/><ellipse cx="-118" cy="-250" rx="20" ry="5" fill="#f783ac"/></g>
  <path d="M-36 -258Q-40 -320 -108 -322Q-170 -324 -184 -280Q-188 -258 -170 -254Q-110 -262 -36 -258Z" fill="#5fbf6a" ${O}/>
  <path d="M-166 -256l5 9 5-9M-146 -258l5 9 5-9M-124 -259l5 9 5-9M-102 -260l5 9 5-9" fill="#fff" stroke="#2b2d42" stroke-width="1.5"/>
  <circle cx="-172" cy="-292" r="3.5" fill="#2b2d42"/><ellipse cx="-74" cy="-272" rx="10" ry="6" fill="#ff8fab" opacity=".75"/>
  <g class="d-ojo"><circle cx="-96" cy="-294" r="14" fill="#fff" ${O}/><circle class="d-pupila" cx="-101" cy="-294" r="7" fill="#2b2d42"/><circle cx="-104" cy="-297" r="2.5" fill="#fff"/></g>
  <path class="d-parpado" d="M-111 -294a15 15 0 0 1 30 0z" fill="#5fbf6a" stroke="#2b2d42" stroke-width="3" opacity="0"/>
  <path d="M-112 -314q16-10 30-2" stroke="#2b2d42" stroke-width="4" fill="none" stroke-linecap="round"/></g>
 <g class="d-brazoA" transform="translate(-48,-162)"><path d="M0 0q-24 6-30 28l10 4q8-14 24-18z" fill="#5fbf6a" ${O}/><path d="M-30 28l-8 4M-24 31l-4 8" stroke="#2b2d42" stroke-width="3" stroke-linecap="round"/></g>
</g>`;
    const $ = (q) => g.querySelector(q);
    const P = { x, y, k, dir: 1, op: 1, boca: 0, anda: false, ph: 0, saluda: 0, t0: LV.ahora() };
    let parpT = 0;
    const put = (n) => {
      const t = (n - P.t0) / 1000;
      if (P.anda) P.ph += 0.11; else P.ph *= 0.9;
      const s = Math.sin(P.ph), sube = P.anda ? -Math.abs(s) * 7 : 0, resp = 1 + Math.sin(t * 1.6) * 0.012;
      g.setAttribute('transform', `translate(${P.x.toFixed(1)},${(P.y + sube).toFixed(1)}) scale(${(P.k * P.dir).toFixed(3)},${P.k.toFixed(3)})`);
      g.style.opacity = P.op;
      $('.d-pataA').setAttribute('transform', `translate(-8,-106) rotate(${(s * 24).toFixed(1)})`);
      $('.d-pataB').setAttribute('transform', `translate(48,-110) rotate(${(-s * 24).toFixed(1)})`);
      $('.d-cola').setAttribute('transform', `rotate(${(Math.sin(t * 2.2) * 5 + (P.anda ? Math.sin(P.ph) * 4 : 0)).toFixed(1)} 60 -160)`);
      $('.d-cuerpo').setAttribute('transform', `translate(0,${(-160 * (resp - 1)).toFixed(2)}) scale(1,${resp.toFixed(4)})`);
      $('.d-cabeza').setAttribute('transform', `rotate(${(Math.sin(t * 1.1) * 2 - P.boca * 6).toFixed(1)} -50 -200)`);
      $('.d-mandibula').setAttribute('transform', `rotate(${(-P.boca * 30).toFixed(1)} -48 -258)`);
      $('.d-brazoA').setAttribute('transform', `translate(-48,-162) rotate(${(P.saluda ? Math.sin(t * 12) * 30 - 20 : Math.sin(t * 2) * 6).toFixed(1)})`);
      if (n > parpT) { $('.d-parpado').setAttribute('opacity', '1'); if (n > parpT + 140) { $('.d-parpado').setAttribute('opacity', '0'); parpT = n + 2200 + Math.random() * 2500; } }
    };
    LV.frame((n) => { if (!g.isConnected) return false; put(n); return true; });
    const D = { g, P };
    D.to = (p, ms) => new Promise((res, rej) => {
      const from = {}; Object.keys(p).forEach((q) => { from[q] = P[q]; }); const t0 = LV.ahora();
      LV.frame((n) => {
        if (!g.isConnected) { res(); return false; }
        if (!A.ok()) { rej(new LV.Stop()); return false; }
        const t = Math.min(1, (n - t0) / ms), e = suave(t);
        Object.keys(p).forEach((q) => { P[q] = from[q] + (p[q] - from[q]) * e; });
        if (t >= 1) { res(); return false; } return true;
      });
    });
    /** Anda hasta x (con pisadas que suenan y hacen temblar un poco la casa). */
    D.andar = async (x2, ms) => {
      P.dir = x2 < P.x ? 1 : -1; P.anda = true;
      const pasos = setInterval(() => { if (!g.isConnected) return clearInterval(pasos); if (LV.sonido) LV.sonido.pisada(0.8); }, 460);
      try { await D.to({ x: x2 }, ms); } finally { clearInterval(pasos); P.anda = false; }
    };
    D.rugir = async (ms = 1400) => {
      if (LV.sonido) LV.sonido.efecto('e_rugido');
      await D.to({ boca: 1 }, 220); sala(A).classList.add('temblor'); await A.esperar(ms); sala(A).classList.remove('temblor'); await D.to({ boca: 0 }, 300);
    };
    D.masticar = async (veces = 3) => { for (let i = 0; i < veces; i++) { await D.to({ boca: 0.45 }, 160); await D.to({ boca: 0 }, 160); } };
    D.quitar = () => g.remove();
    put(LV.ahora());
    return D;
  }
  /** Haz de luz (ovni, foco): un triángulo semitransparente de (x1,y1) hacia abajo, ancho w al llegar a y2. */
  function haz(A, x1, y1, x2, y2, w, color = '#8ce99a', op = 0.4) {
    return poner(A, sv('path', { class: 'lv-sur', d: `M${x1 - 12} ${y1}L${x1 + 12} ${y1}L${x2 + w / 2} ${y2}L${x2 - w / 2} ${y2}z`, fill: color, opacity: op }));
  }
  const cabezaMichi = (A) => { const p = A.gato.posicion(); return { x: p.x + 54 * (A.gato.dir || 1), y: p.y - 118 }; };
  const sala = (A) => A.mundo.svg;
  const transGato = (A, t) => A.mundo.gatoG.setAttribute('transform', t || '');
  async function animar(A, ms, fn) {          // fn(t 0..1) cada fotograma
    return new Promise((res, rej) => {
      const t0 = LV.ahora();
      LV.frame((n) => { if (!A.ok()) { rej(new LV.Stop()); return false; } const t = Math.min(1, (n - t0) / ms); fn(t); if (t >= 1) { res(); return false; } return true; });
    });
  }
  const SOFA = ['.sillon-atras', '.sillon-delante'];
  /** Deja todo como estaba (se usa al acabar y si se interrumpe). */
  function limpiar(A, { cuerpo = true } = {}) {
    const s = sala(A);
    s.querySelectorAll('.lv-sur').forEach((e) => e.remove());
    A.mundo.cieloF = undefined; s.classList.remove('real', 'temblor');
    A.cuerpo.svg.classList.remove('sin-gafas'); A.cuerpo.ropa(!!A.W.pijama);
    transGato(A, ''); A.mundo.gatoG.style.opacity = ''; A.gato.retener(false); A.gato.miau();
    SOFA.forEach((q) => { const e = s.querySelector(q); if (e) { e.setAttribute('transform', 'translate(1005,0)'); e.style.opacity = ''; } });
    s.querySelectorAll('.planta').forEach((e) => { e.style.opacity = ''; });
    A.oculta('.escoba', false); A.mundo.pelota(A.mundo.pelotaX);
    A.prop(null); A.expr(null);
    if (cuerpo) { A.pose(); Object.assign(A.cuerpo.L, { rot: 0, y: 820, op: 1 }); A.cuerpo.render(); }
  }

  /* ── Los 20 ─────────────────────────────────────────────────────────────── */
  const EV = [
    /* ── Nivel 1: raro ── */
    {
      id: 'pez_albacete', nivel: 1, icono: '🐟', nombre: 'El pez que buscaba Albacete',
      async guion(A) {
        A.gato.ir(X().cuenco - 110, { mira: 1 }); A.gato.retener(true);
        await A.ir(X().cuenco + 95); A.cara(-1); A.pose('feed'); await A.esperar(600); A.pose();
        const p = sprite(A, '🐟', X().cuenco, 812, 38).add('👓', 6, -6, 18); p.op = 0; p.k = 0.4; p.put();
        await p.to({ y: 750, op: 1, k: 1 }, 700);
        globo(A, 'Disculpe, ¿esto es la parada de Albacete?', X().cuenco, 715, 3200, 20); await A.esperar(3300);
        A.expr('sorpresa'); A.di('Eh… no. Es un cuenco. 😐'); await A.esperar(2200);
        globo(A, 'Ah. Perdón. Buenas tardes.', X().cuenco, 715, 2200, 20); await A.esperar(2000);
        await p.to({ y: 815, op: 0, k: 0.4 }, 600); p.quitar();
        A.puff(X().cuenco - 110, 650, '😳', 34); await A.esperar(900);
        A.expr(null); A.di('Michi… ¿tú has visto eso? 🫢'); A.puff(X().cuenco - 110, 650, '😐', 34); await A.esperar(2500);
        limpiar(A);
      },
    },
    {
      id: 'calcetin_gigante', nivel: 1, icono: '🧦', nombre: 'El calcetín del vecino gigante',
      async guion(A) {
        A.gato.ir(X().puerta - 20, { vel: 0.35 }); A.gato.retener(true);
        await A.hasta(() => Math.abs(A.gato.posicion().x - (X().puerta - 20)) < 8, 12000, 200);
        A.mundo.gatoG.style.opacity = '0'; await A.esperar(1800); A.mundo.gatoG.style.opacity = '';
        const c = sprite(A, '🧦', X().puerta + 80, 770, 150);
        c.seguir(() => { const g = A.gato.posicion(); return { x: g.x + 120, y: 770 }; });
        A.gato.retener(false); A.gato.ir(X().ventana + 200, { vel: 0.1, mira: -1 }); A.gato.retener(true);
        A.di('¿Qué arrastras, Michi? 🤨'); await A.ir(X().ventana + 520); A.cara(-1);
        await A.hasta(() => Math.abs(A.gato.posicion().x - (X().ventana + 200)) < 8, 15000, 200);
        A.expr('sorpresa'); A.di('¿De quién es esto? ¿Tenemos un vecino gigante? 😮', { voz: true }); await A.esperar(3000);
        c.seguir(() => ({ x: A.x() + 90 * A.cuerpo.L.dir, y: 760 }));
        A.expr(null); A.di('Habrá que devolvérselo…'); await A.ir(X().puerta - 130); A.cara(1);
        c.seguir(null); await c.to({ x: X().puerta + 60, op: 0 }, 700);
        sala(A).classList.add('temblor'); if (LV.sonido) LV.sonido.pisada(1); globo(A, '¡GRACIAS!', X().puerta + 20, 300, 2500, 54); await A.esperar(400); sala(A).classList.remove('temblor');
        for (let i = 0; i < 3; i++) { await A.esperar(550); if (LV.sonido) LV.sonido.pisada(0.8 - i * 0.22); }   // spec 038: el gigante se va
        await A.esperar(2000); A.di('Mañana le llevo un bizcocho. Uno gigante. 🍰'); await A.esperar(2400);
        limpiar(A);
      },
    },
    {
      id: 'planta_vacaciones', nivel: 1, icono: '🪴', nombre: 'La planta que se fue de vacaciones',
      async guion(A) {
        const x0 = X().plantaB, pl = sala(A).querySelector('.planta.b');
        await A.ir(x0 + 260); A.cara(-1);
        pl.style.opacity = '0';
        const p = sprite(A, '🪴', x0, 760, 80).add('👒', 0, -58, 44).add('🧳', 46, 22, 34);
        globo(A, '¡Me voy de vacaciones!', x0, 660, 2200, 20); A.expr('sorpresa'); await A.esperar(2200);
        A.di('¿Eh? ¿Tú? ¿Adónde? 😮');
        const ida = p.to({ x: X().puerta + 40 }, 6000, lin);
        await A.ir(X().puerta - 160); A.cara(1); A.pose('wave'); A.expr('llora');
        A.di('¡Escríbeme! ¡Y ponte crema! 🧴👋', { voz: true }); await ida; await p.to({ op: 0 }, 500);
        A.pose(); A.expr('triste'); await A.esperar(1500); A.di('Qué silencio sin ella… 🥲'); await A.esperar(3000);
        p.g.innerHTML = ''; p.add('🪴', 0, 0, 80).add('🕶️', 0, -30, 34).add('✨', 40, -50, 26); p.op = 1; p.put();
        globo(A, '¡Aloha!', X().puerta, 660, 2000, 22); A.expr('sorpresa'); await A.esperar(900);
        A.di('¿Te has puesto morena? 😮'); await p.to({ x: x0 }, 5000, lin);
        p.quitar(); pl.style.opacity = ''; A.puff(x0, 640, '🌺', 30); A.expr('alegria'); await A.esperar(2000);
        limpiar(A);
      },
    },
    {
      id: 'reloj_rebelde', nivel: 1, icono: '🕰️', nombre: 'El reloj que iba hacia atrás',
      async guion(A) {
        await A.ir(1420); A.cara(-1); A.mirarA(1370, 300); A.di('Mmm… ¿qué hora será?'); await A.esperar(1500);
        A.expr('sorpresa'); A.di('¡¿Pero qué…?! 😵');
        const f0 = (A.hora() / 24) % 1;
        await animar(A, 3600, (t) => { A.mundo.cieloF = ((f0 - 3 * Math.sin(t * Math.PI / 2)) % 1 + 1) % 1; if (t > 0.5) A.cuerpo.ropa(true); });
        A.mundo.cieloF = undefined; A.mirando(false);
        A.di('¿Ya es mañana? ¿O era ayer? 😵‍💫', { voz: true }); await A.esperar(2800);
        A.expr(null); A.di('Bueno… mejor me cambio. 👕'); await A.esperar(1500); A.cuerpo.ropa(!!A.W.pijama); A.puff(A.x(), 600, '💨', 40);
        await A.esperar(1200); limpiar(A);
      },
    },
    {
      id: 'sol_fugitivo', nivel: 1, icono: '🎨', nombre: 'El sol que se escapó del cuadro',
      async guion(A) {
        const cx = X().caballete, cy = 615;
        await A.ir(cx + 140); A.cara(-1); A.di('Qué bonito me ha quedado el cuadro… 🎨'); await A.esperar(1600);
        const s = sprite(A, '☀️', cx, cy, 34); await s.to({ y: cy - 60, k: 1.3 }, 500);
        A.expr('sorpresa'); A.di('¡Eh! ¡Vuelve aquí! 😱', { voz: true });
        await s.to({ x: cx - 260, y: 90 }, 1100);
        A.di('Necesito algo largo… ¡la escoba!'); A.oculta('.escoba', true); A.puff(A.x(), 560, '✨', 30); A.prop('escoba'); A.pose('carga');
        for (const [x, y] of [[cx - 520, 140], [cx - 120, 70], [cx - 330, 120]]) {
          const vuela = s.to({ x, y }, 900);
          await A.ir(x + 40); A.cara(-1); A.pose('lanzar'); await vuela; await A.esperar(400); A.pose('carga');
        }
        A.pose('lanzar'); A.puff(s.x, s.y + 40, '💥', 34);
        await s.to({ x: cx, y: cy, k: 0.8 }, 900, arco); s.quitar(); A.puff(cx, cy, '✨', 30);
        A.prop(null); A.pose(); A.oculta('.escoba', false); await A.ir(cx + 140); A.cara(-1);
        A.di('¡Quédate quieto, que aún no estás seco! 🎨', { voz: true }); A.expr(null); await A.esperar(2600);
        limpiar(A);
      },
    },

    /* ── Nivel 2: absurdo ── */
    {
      id: 'patos', nivel: 2, icono: '🦆', nombre: 'Los patos en fila india',
      async guion(A) {
        await A.ir(X().sillon - 300); A.cara(1);
        const patos = [0, 1, 2, 3, 4].map((i) => sprite(A, '🦆', X().puerta + 40 + i * 70, 800, i === 0 ? 46 : 36));
        patos.forEach((p) => { p.k = -1; p.put(); });             // miran a la izquierda
        A.expr('sorpresa'); A.di('¿Patos? ¿En mi salón? 🦆'); A.gato.ir(X().puerta - 200, { mira: -1 });
        let cuac = 0;
        const marcha = animar(A, 9000, (t) => {
          patos.forEach((p, i) => { p.x = X().puerta + 40 + i * 70 - t * 1300; p.y = 800 - Math.abs(Math.sin(t * 60 + i)) * 10; p.put(); });
          if (t * 9 > cuac) { cuac++; A.puff(patos[0].x, 730, 'cuac', 24); }
        });
        await A.esperar(1500); await A.ir(X().sillon - 300); A.cara(1);
        A.cuerpo.tween({ rot: 25 }, 400, undefined, A.ok); A.di('Buenos días, señores patos. 🎩'); await A.esperar(1800);
        A.cuerpo.tween({ rot: 0 }, 400, undefined, A.ok);
        A.gato.retener(false); A.gato.ir(X().ventana + 400, { vel: 0.13 }); A.gato.retener(true);
        await marcha;
        await Promise.all(patos.map((p, i) => A.esperar(i * 200).then(() => p.to({ x: X().ventana, y: 330, op: 0, k: -0.5 }, 900))));
        A.puff(A.gato.posicion().x, 650, '🦆?', 30);
        A.di('… Bueno. Cosas que pasan. 🤷'); A.expr(null); await A.esperar(2400);
        limpiar(A);
      },
    },
    {
      id: 'platano_telefono', nivel: 2, icono: '🍌', nombre: 'La llamada del plátano',
      async guion(A) {
        const b = sprite(A, '🍌', X().mesita + 10, 690, 34);
        for (let i = 0; i < 3; i++) { A.puff(X().mesita + 10, 650, '📳', 26); await A.esperar(500); }
        A.di('¡Voy, voy! ☎️'); A.gato.ir(X().mesita - 230, { mira: 1 }); A.gato.retener(true);
        await A.ir(X().mesita - 70); A.cara(1);
        b.seguir(() => ({ x: A.x() + 40 * A.cuerpo.L.dir, y: 545, r: -70 * A.cuerpo.L.dir }));
        A.pose('gafas');
        for (const t of ['¿Sí? … ¡Hola, mamá!', 'No, mamá, ya he comido…', 'Sí, me pongo la chaqueta…', 'Vale… te quiero. ¡Adiós! 💛']) {
          A.di(t); A.puff(A.gato.posicion().x, 650, '😐', 30); await A.esperar(1900);
        }
        A.pose(); b.seguir(null); b.r = 0; b.put();
        for (const k of [0.75, 0.5, 0.25]) { await A.esperar(500); b.k = k; b.put(); A.puff(A.x() + 30, 560, 'ñam', 22); }
        b.quitar(); A.expr('alegria'); A.di('Mamá siempre llama a la hora de merendar. 😋'); await A.esperar(2400);
        limpiar(A);
      },
    },
    {
      id: 'gafas_iman', nivel: 2, icono: '🧲', nombre: 'Las gafas imantadas',
      async guion(A) {
        if (A.x() > X().puerta - 700) await A.ir(X().puerta - 900);
        const g = sprite(A, '👓', A.x(), 535, 30);
        A.cuerpo.svg.classList.add('sin-gafas'); A.expr('sorpresa');
        const vuelo = g.to({ x: X().puerta, y: 420, r: 720 }, 1600);
        A.di('¡Mis gafas! ¡No veo nada! 😵', { voz: true }); await vuelo; g.quitar();
        const tramos = [[A.x() + 220, '¿Michi? … No, esto es una silla.'], [A.x() + 450, 'Perdone, señora lámpara… ah, no.'], [X().puerta - 130, '¡Ay! … Creo que es la puerta.']];
        for (const [x, t] of tramos) {
          await A.ir(Math.min(x, X().puerta - 130)); A.puff(A.x() + 50, 600, '💥', 30);
          await A.brinco(14, 120); A.di(t); await A.esperar(1700);
        }
        await A.salir(); A.puff(X().puerta, 420, '🧲', 34); await A.esperar(1500); await A.volver();
        A.cuerpo.svg.classList.remove('sin-gafas'); A.expr(null);
        A.di('Nota mental: no dejar las gafas cerca de la nevera. 🧲'); await A.esperar(2600);
        limpiar(A);
      },
    },
    {
      id: 'fantasma_timido', nivel: 2, icono: '👻', nombre: 'El fantasma tímido',
      async guion(A) {
        const px = X().perchero;
        await A.ir(px + 120); A.cara(-1); A.di('¿Dónde dejé mi bufanda?…'); await A.esperar(1300);
        const f = sprite(A, '👻', px, 600, 70); f.op = 0; f.k = 0.5; f.put();
        await f.to({ x: px - 10, op: 1, k: 1 }, 400);
        globo(A, '¡¡AAAAAH!!', px - 10, 520, 1800, 30); A.expr('miedo'); A.di('¡¡AAAAH!! 😱', { voz: true, prioridad: true });
        await A.brinco(40, 150);
        await f.to({ x: px + 6, op: 0, k: 0.5 }, 500); f.quitar(); await A.esperar(900);
        A.expr('carino'); A.di('Pobrecito… es más tímido que yo. 🥺'); await A.esperar(2200);
        const g = sprite(A, '🍪', px + 40, 805, 28);
        A.di('Te dejo una galleta… 🍪'); await A.ir(px + 300); A.cara(-1); await A.esperar(1800);
        await g.to({ op: 0 }, 500); g.quitar(); globo(A, 'gracias 👻', px, 600, 2400, 20); A.puff(px, 560, '💌', 30);
        await A.esperar(1200); A.di('¡De nada! Vuelve cuando quieras. 💛'); await A.esperar(2400);
        limpiar(A);
      },
    },
    {
      id: 'concierto_michi', nivel: 2, icono: '🎤', nombre: 'El concierto de ópera de Michi',
      async guion(A) {
        A.gato.ir(X().mesita - 10, { y: 700, mira: -1, cls: ['sentado'] }); A.gato.retener(true);
        await A.sentar('sillon'); A.cara(1);
        await A.hasta(() => A.gato.posicion().y < 720, 12000, 200);
        const luz = haz(A, X().mesita, 0, X().mesita - 10, 710, 160, '#fff3bf', 0.45);
        A.gato.miau('♪ Oh, sole mio… ♪'); A.gato.clase('sentado', 'maulla', 'feliz');
        for (let i = 0; i < 10; i++) { A.puff(X().mesita - 40 + Math.random() * 60, 560, pick(['♪', '♫', '🎵', '🎶']), 44); await A.esperar(450); }
        A.gato.miau('♪ ¡¡MIAAAAAU!! ♪');
        for (let i = 0; i < 6; i++) { A.puff(X().mesita - 40 + Math.random() * 60, 540, pick(['🎶', '✨']), 52); await A.esperar(350); }
        await A.levantar(); A.cara(1); A.pose('wave'); A.expr('llora');
        A.di('¡BRAVO! ¡BRAVO, MAESTRO! 😭👏', { voz: true, prioridad: true });
        const rosa = sprite(A, '🌹', A.x() + 40, 640, 30);
        await rosa.to({ x: X().mesita - 30, y: 640, r: 360 }, 900);
        A.gato.miau(); A.gato.clase('sentado', 'feliz'); luz.remove();
        await A.esperar(2200); A.pose(); A.expr(null); A.di('Michi, deberías ir a la tele. 📺'); await A.esperar(2200);
        limpiar(A);
      },
    },

    /* ── Nivel 3: surrealista ── */
    {
      id: 'nube_interior', nivel: 3, icono: '🌧️', nombre: 'La nube que vivía en el salón',
      async guion(A) {
        const n = sprite(A, '🌧️', A.x(), 330, 80); n.op = 0; n.put(); await n.to({ op: 1, y: 400 }, 700);
        n.seguir(() => ({ x: A.x() }));
        let abajo = false;
        const gotas = setInterval(() => {
          if (!n.g.isConnected) return clearInterval(gotas);
          const d = sprite(A, '💧', n.x - 20 + Math.random() * 40, abajo ? 845 : 440, 18);
          d.to(abajo ? { y: 770, op: 0 } : { y: 520, op: 0 }, 450, lin).then(() => d.quitar(), () => d.quitar());
        }, 180);
        try {
          A.expr('sorpresa'); A.di('¿Una nube? ¿Dentro de casa? 😑'); await A.esperar(2000);
          A.di('¡Fuera, fuera!'); await A.ir(A.x() > 1700 ? A.x() - 600 : A.x() + 600); await A.esperar(500);
          A.di('¡Me sigue! 😤'); await A.ir(A.x() > 1700 ? A.x() - 400 : A.x() + 400);
          const p = sprite(A, '☂️', A.x(), 455, 80); p.seguir(() => ({ x: A.x() + 10 }));
          A.di('¡Ja! ¡Paraguas! ☂️'); A.expr('orgullo'); await A.esperar(1600);
          n.seguir(null); await n.to({ y: 880 }, 900); abajo = true; n.seguir(() => ({ x: A.x() }));
          A.expr('enfado'); A.di('¡Eso es trampa! 😤', { voz: true }); await A.esperar(2600);
          abajo = false; n.seguir(null); globo(A, 'jijiji', n.x, 820, 1500, 20);
          await n.to({ x: X().ventana, y: 300, op: 0 }, 2200); p.quitar();
          A.expr('triste'); A.puff(A.x(), 520, '💦', 34); A.di('Me voy a secar… 🥶'); await A.esperar(2200);
        } finally { clearInterval(gotas); }
        limpiar(A);
      },
    },
    {
      id: 'carrera_caracol', nivel: 3, icono: '🐌', nombre: 'La carrera épica contra el caracol',
      async guion(A) {
        const meta = X().puerta - 120, salida = 420;
        await A.ir(salida); A.cara(1);
        const c = sprite(A, '🐌', salida + 40, 812, 36); c.k = -1; c.put();
        A.di('¿Una carrera hasta la puerta? ¡Hecho! 🏁'); await A.esperar(1800);
        const narra = (t) => globo(A, t, A.x() + 200, 200, 2200, 24);
        narra('3… 2… 1… ¡YA!'); await A.esperar(900);
        const corre = c.to({ x: meta + 10 }, 15000, lin);
        await A.ir(1800); narra('¡Lumi se para a merendar!');
        const bocata = sprite(A, '🥪', A.x() + 36, 600, 30);
        A.di('Voy tan sobrado que me tomo un bocadillo. 🥪'); await A.esperar(4200); bocata.quitar();
        narra('¡EL CARACOL REMONTA!'); A.expr('sorpresa'); A.di('¡¿QUÉ?! 😱'); await A.esperar(600);
        await A.ir(meta - 260); A.di('¡Gracias, gracias, público! 🙌'); A.pose('wave'); await A.esperar(1500); A.pose();
        await A.hasta(() => c.x > meta - 90, 20000, 80);          // el sprint final empieza cuando el caracol ya está casi
        narra('¡FOTO FINISH!'); const llega = A.ir(meta); await corre; await llega;
        narra('¡GANA EL CARACOL POR UN PELO! 🐌🏆'); A.fx(['🎉', '🐌'], 6, meta, 700); await A.esperar(1600);
        A.cara(1); const m = sprite(A, '🥇', meta + 10, 760, 30); await m.to({ y: 780 }, 400);
        A.expr('alegria'); A.di('Tenías más hambre de victoria. Te lo has ganado. 🍫🥇'); await A.esperar(2800);
        limpiar(A);
      },
    },
    {
      id: 'doble_bigote', nivel: 3, icono: '🥸', nombre: 'El otro Lumi (con bigote)',
      async guion(A) {
        const s = sala(A), L = A.cuerpo.L;
        if (A.x() > X().puerta - 600) await A.ir(X().puerta - 700);
        const d = A.mundo.lumiG.cloneNode(true); d.classList.add('lv-sur'); d.classList.remove('lh-lumi');
        d.querySelector('.head')?.append(sv('path', { d: 'M46 70q7-7 14 0q7-7 14 0', stroke: '#6b4a33', 'stroke-width': 5, fill: 'none', 'stroke-linecap': 'round' }));
        s.insertBefore(d, A.mundo.lumiG.nextSibling);
        const dsvg = d.querySelector('.lh-svg') || d.firstElementChild;
        const D = { x: X().puerta, dir: -1, op: 0 };
        const pinta = () => { d.setAttribute('transform', `translate(${D.x.toFixed(1)},820) scale(${D.dir},1)`); d.style.opacity = D.op; };
        const pose = (...c) => ['walk', 'wave', 'estirar', 'jugar', 'bailar', 'sit', 'feed', 'reach'].forEach((k) => dsvg.classList.toggle(k, c.includes(k)));
        pinta(); pose('walk');
        const destino = A.x() + 260;
        await animar(A, 400, (t) => { D.op = t; pinta(); });
        const x0 = D.x; await animar(A, Math.abs(x0 - destino) / 0.25, (t) => { D.x = x0 + (destino - x0) * t; pinta(); });
        pose(); A.cara(1); A.expr('sorpresa'); A.di('… 😳'); await A.esperar(1600);
        for (const p of ['wave', 'estirar', 'jugar', 'bailar']) { A.pose(p); pose(p); await A.brinco(10, 120); await A.esperar(900); }
        A.pose(); pose('wave'); globo(A, '¡Adiós!', D.x, 440, 1500, 20); await A.esperar(1300);
        D.dir = 1; pose('walk'); pinta(); const x1 = D.x;
        await animar(A, Math.abs(X().puerta - x1) / 0.3, (t) => { D.x = x1 + (X().puerta - x1) * t; pinta(); });
        await animar(A, 400, (t) => { D.op = 1 - t; pinta(); }); d.remove();
        A.expr(null); A.di('… Nunca hablaremos de esto. 😶', { voz: true }); await A.esperar(2600);
        limpiar(A);
      },
    },
    {
      id: 'pizza_ovni', nivel: 3, icono: '🍕', nombre: 'La pizza-ovni que abdujo a Michi',
      async guion(A) {
        const g0 = A.gato.posicion(); A.gato.ir(g0.x, { cls: ['sentado'] }); A.gato.retener(true);
        await A.esperar(600); const gx = A.gato.posicion().x;
        await A.ir(gx + (gx > 1700 ? -360 : 360)); A.cara(gx > A.x() ? 1 : -1);
        const p = sprite(A, '🍕', X().ventana, 300, 70).add('✨', -40, 10, 22).add('✨', 40, 10, 22);
        A.expr('sorpresa'); A.di('¿Una pizza… volando? 🍕');
        await p.to({ x: gx, y: 420, r: 360 * 2 }, 2200);
        const rayo = haz(A, gx, 440, gx, 810, 190);
        A.di('¡¡NOOO!! ¡MICHI! 😱', { voz: true, prioridad: true });
        await animar(A, 1600, (t) => transGato(A, `translate(0,${(-300 * t).toFixed(1)})`));
        A.mundo.gatoG.style.opacity = '0'; rayo.remove();
        await p.to({ x: X().ventana, y: 250, op: 0.2 }, 1500);
        A.expr('llora'); A.di('¡DEVUÉLVEME A MI GATO! 😭'); await A.esperar(2500);
        await p.to({ x: gx, y: 420, op: 1 }, 1500);
        const rayo2 = haz(A, gx, 440, gx, 810, 190); A.mundo.gatoG.style.opacity = '';
        await animar(A, 1400, (t) => transGato(A, `translate(0,${(-300 * (1 - t)).toFixed(1)})`));
        rayo2.remove(); transGato(A, '');
        const gorro = sprite(A, '👽', 0, 0, 30); gorro.seguir(() => cabezaMichi(A));
        await p.to({ x: X().ventana, y: 200, op: 0 }, 1600);
        A.expr('sorpresa'); A.di('¿Michi? ¿Estás bien? 🫣'); await A.esperar(1800);
        globo(A, '…miau.', gx, 640, 1800, 20); A.gato.retener(false); A.gato.hacer('lavarse');
        await A.esperar(2000); A.expr(null); A.di('Como si nada… típico de gato. 😑'); await A.esperar(3000);
        limpiar(A);
      },
    },
    {
      id: 'conga_libros', nivel: 3, icono: '📚', nombre: 'La conga de los libros',
      async guion(A) {
        const ex = X().estanteria;
        const libros = ['📕', '📗', '📘', '📙', '📓', '📔'].map((t, i) => sprite(A, t, ex - 40 + i * 18, 400 + (i % 3) * 90, 40));
        A.expr('sorpresa'); A.di('¿Eh? ¿Los libros se mueven? 😮');
        await Promise.all(libros.map((l, i) => A.esperar(i * 150).then(() => l.to({ x: ex + 120 + i * 60, y: 800 }, 600, arco))));
        let nota = 0;
        await animar(A, 6500, (t) => {
          libros.forEach((l, i) => { const u = Math.max(0, t * 1.0 - i * 0.03); l.x = ex + 120 + i * 60 + u * 1100; l.y = 800 - Math.abs(Math.sin(u * 40 + i)) * 26; l.r = Math.sin(u * 40 + i) * 14; l.put(); });
          if (t * 12 > nota) { nota++; A.puff(libros[0].x, 700, pick(['🎵', '♪', '🎶']), 26); }
        });
        A.di('¡Eh, eh! ¡Que mañana hay clase! 📚', { voz: true });
        await A.ir(libros[0].x + 120); A.cara(-1); A.expr('enfado');
        for (const [i, l] of libros.entries()) {
          A.pose('reach'); A.di(pick(['¡Tú, a tu sitio!', '¡Y tú también!', '¡Venga, a la estantería!']));
          await l.to({ x: ex - 40 + i * 18, y: 430, op: 0 }, 650, arco); l.quitar(); A.pose(); await A.esperar(250);
        }
        A.expr(null); A.di('Libros de hoy en día… solo piensan en bailar. 🙄'); await A.esperar(2400);
        limpiar(A);
      },
    },

    /* ── Nivel 4: absolutamente desquiciado ── */
    {
      id: 'sin_gravedad', nivel: 4, icono: '🌍', nombre: 'El día que se fue la gravedad', puede: (c) => !c.noche || c.W.luz,
      async guion(A) {
        A.W.nivel4Dia = A.W.dia;
        const L = A.cuerpo.L, g = A.gato.posicion(), px = A.mundo.pelotaX;
        A.gato.ir(g.x); A.gato.retener(true); await A.esperar(500);
        const gp = A.gato.posicion();
        const peri = sprite(A, '📰', X().mesita + 20, 690, 34), taza = sprite(A, '🥣', X().cuenco, 800, 26);
        A.expr('sorpresa'); A.di('¿Eh? Me siento… ligero… 🎈');
        await animar(A, 2600, (t) => {
          const e = suave(t); L.y = 820 - 380 * e; L.rot = 25 * e; A.cuerpo.render();
          transGato(A, `translate(0,${(-320 * e).toFixed(1)}) rotate(${(60 * e).toFixed(1)},${gp.x},${gp.y - 50})`);
          A.mundo.pelota(px, 806 - 420 * e); peri.y = 690 - 300 * e; peri.r = 90 * e; peri.put(); taza.y = 800 - 350 * e; taza.r = -60 * e; taza.put();
        });
        A.di('¡Estoy nadando en el aire! 🏊', { voz: true, prioridad: true });
        await animar(A, 6000, (t) => {
          const w = Math.sin(t * Math.PI * 6);
          L.rot = 25 + 20 * w; L.y = 440 + 15 * w; A.cuerpo.render(); A.pose(w > 0 ? 'jugar' : 'estirar');
          transGato(A, `translate(0,-320) rotate(${(60 + t * 720).toFixed(1)},${gp.x},${gp.y - 50})`);
          peri.r = 90 + t * 400; peri.put(); taza.r = -60 - t * 300; taza.put();
        });
        A.pose(); A.di('¿Y cómo se baja de aq…?');
        await animar(A, 500, (t) => {
          const e = t * t; L.y = 440 + 380 * e; L.rot = 25 * (1 - e); A.cuerpo.render();
          transGato(A, `translate(0,${(-320 * (1 - e)).toFixed(1)})`); A.mundo.pelota(px, 386 + 420 * e);
          peri.y = 390 + 300 * e; peri.put(); taza.y = 450 + 350 * e; taza.put();
        });
        transGato(A, ''); A.fx(['💥', '💫'], 8, A.x(), 780); await A.brinco(20, 100);
        A.expr('cansado'); A.di('… ¿Quién ha apagado la gravedad? 🌍😵', { voz: true }); await A.esperar(2800);
        limpiar(A);
      },
    },
    {
      id: 'dinosaurio_azucar', nivel: 4, icono: '🦖', nombre: 'El dinosaurio que pidió azúcar',
      async guion(A) {
        A.W.nivel4Dia = A.W.dia;
        for (let i = 0; i < 2; i++) { sala(A).classList.add('temblor'); if (LV.sonido) LV.sonido.efecto('e_toc', { prio: 61 + i }); globo(A, 'TOC, TOC', X().puerta, 300, 900, 30); await A.esperar(1000); sala(A).classList.remove('temblor'); }
        A.di('¡Voy! ¿Quién será a estas horas? 🚪'); await A.ir(X().puerta - 150); A.cara(1);
        // spec 038: el dino de verdad, de pie y mirando a Lumi; entra andando por la puerta de la cocina
        const dn = dino(A, X().puerta + 220, 642, 0.98); dn.P.op = 0;
        const taza = sprite(A, '☕', X().puerta - 70, 452, 44); taza.op = 0; taza.put();
        await Promise.all([dn.to({ op: 1 }, 500), dn.andar(X().puerta + 25, 1800)]);
        taza.seguir(() => ({ x: dn.P.x - 120 * dn.P.k, y: 452 })); await taza.to({ op: 1 }, 400);
        A.expr('sorpresa'); if (LV.sonido) LV.sonido.efecto('e_grunido', { vol: 0.5 });
        globo(A, '¿Me dejas un poco de azúcar?', X().puerta - 40, 270, 2600, 22); await dn.masticar(2); await A.esperar(2300);
        A.di('¡Claro! Un segundo… 🧂'); A.pose('feed');
        for (let i = 0; i < 3; i++) { A.puff(X().puerta - 60, 470, '🧂', 26); await A.esperar(500); }
        A.pose(); await dn.masticar(3);
        globo(A, '¡GRACIAS!', X().puerta - 10, 250, 2000, 60); dn.P.saluda = 1;
        await dn.rugir(1200); dn.P.saluda = 0; await A.esperar(400);
        taza.seguir(null); await taza.to({ op: 0 }, 300); taza.quitar();
        A.gato.asustar(X().puerta);
        await Promise.all([dn.andar(X().puerta + 300, 2200), dn.to({ op: 0 }, 2200)]); dn.quitar();
        for (let i = 0; i < 3; i++) { sala(A).classList.add('temblor'); if (LV.sonido) LV.sonido.pisada(0.9 - i * 0.25); A.puff(X().puerta + 40, 500, 'BOM…', 40 - i * 8); await A.esperar(900); sala(A).classList.remove('temblor'); await A.esperar(200); }
        A.expr('alegria'); A.di('Qué vecinos más majos tenemos. 🦖💛'); await A.esperar(2600);
        limpiar(A);
      },
    },
    {
      id: 'cambio_cuerpos', nivel: 4, icono: '🎭', nombre: 'El cambio de cuerpos',
      async guion(A) {
        A.W.nivel4Dia = A.W.dia;
        const L = A.cuerpo.L;
        if (A.x() < 500) await A.ir(700);
        A.gato.ir(A.x() - 200, { mira: 1 }); A.gato.retener(true);
        await A.hasta(() => Math.abs(A.gato.posicion().x - (A.x() - 200)) < 8, 12000, 200);
        A.cara(-1); A.di('Michi… ¿por qué me miras así? 🤨'); await A.esperar(2000);
        A.mundo.flash(); A.fx(['✨', '💫', '⭐'], 12, A.x() - 100, 650); await A.esperar(400);
        const gp = A.gato.posicion();
        await A.cuerpo.tween({ rot: -72, y: 868 }, 400, undefined, A.ok);
        transGato(A, `rotate(-72,${gp.x},${gp.y})`);
        const peri = sprite(A, '📰', gp.x + 10, gp.y - 150, 44);
        A.expr('alegria'); A.di('¡Miau! 😺 … ¿miau?', { voz: true, prioridad: true });
        await A.cuerpo.tween({ x: A.x() + 80 }, 900, undefined, A.ok); A.puff(A.x(), 760, '🐾', 26);
        globo(A, 'Mmm… interesante. 🧐', gp.x, gp.y - 210, 2600, 22); await A.esperar(2800);
        A.di('¡Miaaau! (¿por qué tengo ganas de perseguir una pelota?)'); await A.esperar(2600);
        A.mundo.flash(); A.fx(['✨', '💫'], 10, A.x() - 100, 650); peri.quitar(); transGato(A, '');
        await A.cuerpo.tween({ rot: 0, y: 820 }, 400, undefined, A.ok);
        A.expr('sorpresa'); A.di('¿Qué… acaba de pasar? 😵'); A.gato.retener(false); A.gato.hacer('lavarse');
        await A.esperar(2600); A.expr(null); limpiar(A);
      },
    },
    {
      id: 'sillon_abducido', nivel: 4, icono: '🛸', nombre: 'La abducción del sillón',
      async guion(A) {
        A.W.nivel4Dia = A.W.dia;
        const s = sala(A), sx = X().sillon;
        await A.sentar('sillon'); A.di('Ahhh… qué a gustito se está aquí. 😌'); await A.esperar(1800);
        const u = sprite(A, '🛸', X().ventana, 260, 100); u.op = 0; u.put();
        await u.to({ op: 1, x: sx, y: 200 }, 2000);
        const rayo = haz(A, sx, 230, sx, 790, 330);
        A.expr('sorpresa'); A.di('¿Eh? ¿Qué es esa luz verde? 😮');
        await animar(A, 1800, (t) => SOFA.forEach((q) => { const e = s.querySelector(q); e.setAttribute('transform', `translate(1005,${(-520 * t * t).toFixed(1)})`); e.style.opacity = String(1 - t); }));
        rayo.remove(); await u.to({ x: X().ventana, y: 160, op: 0 }, 1500);
        A.di('…'); await A.esperar(1500); A.di('¿Hola? ¿Mi sillón? 😐', { voz: true }); await A.esperar(2500);
        await u.to({ x: sx, y: 200, op: 1 }, 1600);
        const rayo2 = haz(A, sx, 230, sx, 790, 330);
        await animar(A, 1500, (t) => SOFA.forEach((q) => { const e = s.querySelector(q); e.setAttribute('transform', `translate(1005,${(-520 * (1 - t) * (1 - t)).toFixed(1)})`); e.style.opacity = String(t); }));
        rayo2.remove(); u.to({ y: -100, op: 0 }, 1200).catch(() => {});
        const peg = sv('g', { class: 'lv-pegatina', transform: `translate(${sx + 60},700) rotate(-8)` });
        peg.append(sv('rect', { x: -48, y: -16, width: 96, height: 28, rx: 6, fill: '#fff', stroke: '#e64980', 'stroke-width': 2 }));
        const pt = sv('text', { x: 0, y: 4, 'text-anchor': 'middle', 'font-size': 15, 'font-weight': 800, fill: '#e64980', 'font-family': 'sans-serif' }); pt.textContent = 'I ❤️ MARTE'; peg.append(pt);
        s.querySelector('.lv-pegatina')?.remove(); s.insertBefore(peg, s.querySelector('.dim'));
        await A.esperar(1200); A.di('¿«I ❤️ Marte»? … Pues le queda bien. 👽'); await A.esperar(2600);
        await A.levantar(); limpiar(A);
      },
    },
    {
      id: 'rey_michi', nivel: 4, icono: '👑', nombre: 'Su Majestad Michi I',
      async guion(A) {
        A.W.nivel4Dia = A.W.dia;
        const cx = X().ventana;
        A.gato.ir(cx, { mira: 1, cls: ['sentado', 'feliz'] }); A.gato.retener(true);
        await A.hasta(() => Math.abs(A.gato.posicion().x - cx) < 8, 14000, 200);
        const corona = sprite(A, '👑', 0, 0, 40); corona.seguir(() => { const h = cabezaMichi(A); return { x: h.x, y: h.y - 14 }; });
        sala(A).classList.add('real'); globo(A, '♪ ¡TARARÍ, TARARÁ! ♪', cx, 420, 2200, 26);
        for (let i = 0; i < 6; i++) { A.puff(cx - 250 + i * 100, 360, pick(['🎺', '🎉', '✨']), 44); await A.esperar(250); }
        A.expr('sorpresa'); A.di('¿Majestad? 😮'); await A.esperar(1500);
        A.di('¡Enseguida le traigo el banquete! 🍽️'); await A.ir(X().puerta - 130); await A.salir(); await A.esperar(1500); await A.volver();
        const bandeja = sprite(A, '🍽️', 0, 0, 40).add('🍗', 0, -14, 26); bandeja.seguir(() => ({ x: A.x() + 60 * A.cuerpo.L.dir, y: 690 }));
        await A.ir(cx + 170); A.cara(-1); await A.agacharse(); A.di('Su comida, Majestad. 🙇'); await A.esperar(1800);
        globo(A, 'Mmm… no.', cx + 60, 640, 1800, 20); A.puff(cx + 60, 700, '🐾', 26); await A.esperar(1800);
        const caja = sprite(A, '📦', cx - 70, 790, 50);
        globo(A, 'Esto sí.', cx + 60, 640, 1400, 20); await A.esperar(1200);
        for (const k of [0.75, 0.5, 0.25]) { caja.k = k; caja.put(); A.puff(cx - 60, 740, 'ñam', 22); await A.esperar(600); }
        caja.quitar(); await A.levantar(); bandeja.quitar();
        A.expr('enfado'); A.di('¿El cartón? ¿En serio? 😑', { voz: true }); await A.esperar(2000);
        corona.seguir(null); await corona.to({ y: 800, r: 90 }, 600, arco); sala(A).classList.remove('real');
        A.expr(null); A.di('Se acabó el reinado. Vuelves a ser un gato normal. 🐱'); await A.esperar(2400);
        limpiar(A);
      },
    },
  ];

  EV.forEach((e) => {
    e.cada = e.cada ?? 30;                      // el mismo, como mucho una vez cada 30 h del juego
    e.peso = e.peso ?? 1;
    const puede = e.puede;
    e.puede = (c) => (!c.noche || c.W.luz) && (!puede || puede(c));   // a oscuras no se vería nada
    e.limpiar = (A) => limpiar(A);
  });
  LV.SURREAL = EV;
  (LV.SORPRESAS = LV.SORPRESAS || []).push(...EV);
})();
