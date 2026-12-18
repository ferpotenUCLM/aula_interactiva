/* Spec 038 · el reloj de la casa es de Michi.
 *   · UN toque en el reloj: una de 5 rarezas al azar, de menos a más turbias (las más oscuras se desbloquean tocando más).
 *     En todas gana Michi y todas dejan ver una pista de «la otra hora».
 *   · DOS toques: Lumi se queda mirando el reloj en silencio… y Michi suelta una frase siniestra con una pista.
 *   · TRES toques: Michi dice una de sus 4 frases («con el tiempo solo juego yo…»). Si justo después tocas a Michi:
 *     «¿En serio quieres jugar a un juego?» y descarga sus juegos en el ordenador de Lumi.
 *   · El ordenador de Lumi (tocando la pantalla, cuando Michi ya lo ha preparado): MICHI-OS. Cada descarga trae un juego de
 *     la otra hora al azar y Michi dice cuántos quedan. Spec 039: ya se pueden jugar (LJ.RELOJ_LISTO) y, cuando tienes alguno,
 *     el triple toque hace girar las agujas hacia atrás y te lleva a la otra hora (a uno de los descargados).
 *   · «Matrix» (por voz, en el cuadro de texto o en el chat): Lumi y Michi se visten de Matrix y te dejan elegir:
 *     pastilla azul (seguir) o roja (reiniciar la simulación de una, sin más preguntas: spec 039b). Nada elige solo.
 * Todo va como «sorpresas» secretas (nivel 9) por el mismo bucle de vida de Lumi: se pueden interrumpir y se limpian solas. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.misterio) return;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const NS = 'http://www.w3.org/2000/svg';
  const ls = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* */ } } };
  const CLAVE = 'lumi.misterio';
  const est = () => { let s; try { s = JSON.parse(ls.get(CLAVE) || '{}'); } catch (e) { s = {}; } s.toques = s.toques | 0; s.dobles = s.dobles | 0; s.pc = s.pc || { abierto: false, descargados: [] }; s.pc.descargados = s.pc.descargados || []; return s; };
  const guardar = (s) => ls.set(CLAVE, JSON.stringify(s));
  const E = () => LV.escena;
  const son = () => LV.sonido;
  const RELOJ = { x: 1370, y: 300, r: 48 };   // spec 038: un poco más abajo, para que el cartel de arriba no lo tape
  const suave = (t) => 1 - Math.pow(1 - t, 3);

  LV.css && LV.css('lv-misterio-css', `
#lumi-hola .lh-room .clock{cursor:pointer}
#lumi-hola .michi .miau{paint-order:stroke;stroke:#fff;stroke-width:5px;stroke-linejoin:round}
#lumi-hola .lh-room.lv-pc-listo .monitor{cursor:pointer}
#lumi-hola .lv-pc-icono{animation:lv-pc-lat 1.6s ease-in-out infinite}
@keyframes lv-pc-lat{0%,100%{opacity:.55}50%{opacity:1}}
#lumi-hola .lh-room.lv-gris .lumi-pos{filter:grayscale(1) brightness(.85)}
#lumi-hola .lh-room.lv-matrix .lumi-body .ropa,#lumi-hola .lh-room.lv-matrix .lumi-body .ropa-p{fill:#141414}
#lumi-hola .lh-room.lv-matrix .lumi-body .lens{fill:#0b0b0b;stroke:#000}
#lumi-hola .lh-room.lv-matrix .lumi-body .logo{fill:#00ff66}
#lumi-hola .lh-room.lv-matrix .lumi-body .gaze{opacity:0}
#lumi-hola .lv-lluvia-matrix{position:absolute;inset:0;pointer-events:none;z-index:6;opacity:.5;mix-blend-mode:screen}
.lv-pastillas{position:fixed;inset:0;z-index:2147483646;display:grid;place-items:center;background:rgba(0,10,3,.55)}
.lv-pas-caja{text-align:center;font:600 1rem ui-monospace,Consolas,monospace;background:#050c06;color:#b8ffcc;border:2px solid #00ff66;border-radius:1rem;padding:1rem 1.2rem;max-width:min(34rem,92vw);box-shadow:0 0 30px rgba(0,255,102,.35);font:600 1rem/1.4 ui-monospace,Consolas,monospace;text-align:center}
.lv-pastillas p{margin:.2rem 0 .8rem}
.lv-pas-fila{display:flex;gap:1rem;justify-content:center;flex-wrap:wrap}
.lv-pas-fila button{width:13rem;display:flex;flex-direction:column;align-items:center;gap:.3rem;border-radius:1.2rem!important}
.lv-pas-fila button svg{width:150px;height:75px}
.lv-pas-fila button small{white-space:normal;font-weight:400;font-size:.85rem;line-height:1.25}
.lv-pas-t{font-size:1.4rem;margin:.2rem 0 .8rem}
.lv-pastillas button b,.lv-pastillas button small{display:block;color:#fff}
.lv-pas-in{font:700 1.1rem ui-monospace,monospace;padding:.5rem;border-radius:.5rem;border:2px solid #00ff66;background:#000;color:#b8ffcc;text-align:center;margin:.4rem}
.lv-pastillas button:disabled{opacity:.45;cursor:not-allowed}
.lv-pastillas button{font:700 1rem ui-monospace,Consolas,monospace;cursor:pointer;border-radius:999px;padding:.6rem 1rem;margin:.25rem;border:3px solid}
.lv-pastillas .azul{background:#1c7ed6;border-color:#a5d8ff;color:#fff}
.lv-pastillas .roja{background:#c92a2a;border-color:#ffc9c9;color:#fff}
.lv-pastillas button:focus-visible{outline:4px solid #fff;outline-offset:2px}
#lumi-hola .lv-pc{position:absolute;inset:7% 9%;z-index:36;background:#0c1018;color:#c3fae8;border:4px solid #495057;border-radius:1rem;box-shadow:0 10px 50px rgba(0,0,0,.5);display:flex;flex-direction:column;font:1rem/1.4 ui-monospace,Consolas,monospace;overflow:hidden}
#lumi-hola .lv-pc header{display:flex;align-items:center;gap:.6rem;background:#212529;padding:.5rem .9rem;border-bottom:2px solid #343a40}
#lumi-hola .lv-pc header h2{margin:0;font-size:1.1rem;flex:1;color:#ffd43b}
#lumi-hola .lv-pc .cuerpo{padding:1rem 1.2rem;overflow:auto;flex:1}
#lumi-hola .lv-pc .michi-dice{background:#1b1e2e;border-left:4px solid #f29b38;padding:.5rem .8rem;margin:0 0 1rem;color:#ffe8cc}
#lumi-hola .lv-pc ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(14rem,1fr));gap:.6rem}
#lumi-hola .lv-pc li{background:#161b26;border:2px dashed #343a40;border-radius:.8rem;padding:.6rem .7rem;min-height:5.2rem}
#lumi-hola .lv-pc li.tiene{border-style:solid;border-color:#63e6be}
#lumi-hola .lv-pc li b{display:block;font-size:1.05rem;color:#fff}
#lumi-hola .lv-pc li small{display:block;color:#adb5bd;margin-top:.2rem}
#lumi-hola .lv-pc button{font:700 .95rem ui-monospace,Consolas,monospace;cursor:pointer;border-radius:.6rem;padding:.5rem .8rem;border:2px solid #63e6be;background:#0b7285;color:#fff}
#lumi-hola .lv-pc button[disabled]{opacity:.5;cursor:default}
#lumi-hola .lv-pc button:focus-visible{outline:3px solid #ffd43b;outline-offset:2px}
#lumi-hola .lv-pc .barra{height:1rem;background:#212529;border-radius:999px;overflow:hidden;margin:.6rem 0;border:1px solid #495057}
#lumi-hola .lv-pc .barra i{display:block;height:100%;width:0;background:linear-gradient(90deg,#38d9a9,#ffd43b)}
#lumi-hola .lv-pc .acciones{display:flex;gap:.6rem;flex-wrap:wrap;align-items:center;margin:0 0 1rem}
@media (prefers-reduced-motion:reduce){#lumi-hola .lv-pc-icono{animation:none}}`);

  /* ── utilidades de escena ── */
  const sv = (tag, attrs) => { const e = document.createElementNS(NS, tag); Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v)); return e; };
  const svg = () => E().mundo.svg;
  const poner = (el, antesDe = '.dim') => { const s = svg(); s.insertBefore(el, s.querySelector(antesDe)); return el; };
  const reloj$ = () => svg().querySelector('.clock');
  /** Un texto o emoji en la escena que se puede mover (to) y pegar a algo (seguir). */
  function spr(A, txt, x, y, size = 40, extra = {}) {
    const g = poner(sv('g', { class: 'lv-mis' }));
    const t = sv('text', { x: 0, y: size * 0.35, 'text-anchor': 'middle', 'font-size': size, 'font-weight': 800, 'font-family': 'sans-serif', ...extra }); t.textContent = txt; g.append(t);
    const s = { g, t, x, y, r: 0, k: 1, op: 1, sig: null };
    s.put = () => { g.setAttribute('transform', `translate(${s.x.toFixed(1)},${s.y.toFixed(1)}) rotate(${s.r.toFixed(1)}) scale(${s.k.toFixed(3)})`); g.style.opacity = s.op; return s; };
    s.to = (p, ms) => new Promise((res, rej) => {
      const from = {}; Object.keys(p).forEach((q) => { from[q] = s[q]; }); const t0 = LV.ahora();
      LV.frame((n) => {
        if (!g.isConnected) { res(); return false; }
        if (!A.ok()) { rej(new LV.Stop()); return false; }
        const k = Math.min(1, (n - t0) / Math.max(1, ms)), e = suave(k);
        Object.keys(p).forEach((q) => { s[q] = from[q] + (p[q] - from[q]) * e; }); s.put();
        if (k >= 1) { res(); return false; } return true;
      });
    });
    s.seguir = (fn) => { s.sig = fn; };
    LV.frame(() => { if (!g.isConnected) return false; if (s.sig) { Object.assign(s, s.sig()); s.put(); } return true; });
    return s.put();
  }
  /** Bocadillo de texto encima de algo (para el reloj, el cuco…). */
  function globo(texto, x, y, ms = 2400, size = 22, color = '#1d2340') {
    const w = Math.max(60, texto.length * size * 0.55 + 26), h = size + 22;
    const g = poner(sv('g', { class: 'lv-mis', transform: `translate(${x},${y})` }));
    g.append(sv('rect', { x: -w / 2, y: -h, width: w, height: h, rx: 14, fill: '#fff', stroke: '#2b2d42', 'stroke-width': 3 }), sv('path', { d: 'M-8 -2l8 16 8-16', fill: '#fff', stroke: '#2b2d42', 'stroke-width': 3 }));
    const t = sv('text', { x: 0, y: -h / 2 + size * 0.36, 'text-anchor': 'middle', 'font-size': size, 'font-weight': 700, fill: color, 'font-family': 'sans-serif' }); t.textContent = texto; g.append(t);
    setTimeout(() => g.remove(), ms); return g;
  }
  /** Las agujas del reloj, a mano (mientras dura la rareza). */
  const agujas = { h: 0, m: 0 };
  function tomarAgujas() {
    const W = E().W, r = E().reloj, f = (r && r.hora ? r.hora() : 12) / 24, mins = f * 1440;
    agujas.h = ((mins / 60) % 12) * 30; agujas.m = (mins % 60) * 6;
    E().mundo.agujas = true; pintarAgujas(); return W;
  }
  function pintarAgujas() { const c = reloj$(); if (!c) return; c.querySelector('.hh').setAttribute('transform', `rotate(${agujas.h.toFixed(1)})`); c.querySelector('.mm').setAttribute('transform', `rotate(${agujas.m.toFixed(1)})`); }
  /** Gira las agujas durante ms: vm grados/s el minutero (negativo = hacia atrás), o hasta (h, m) en grados. */
  function girar(A, ms, { vm = 0, hasta = null } = {}) {
    const h0 = agujas.h, m0 = agujas.m, t0 = LV.ahora();
    return new Promise((res, rej) => LV.frame((n) => {
      if (!A.ok()) { rej(new LV.Stop()); return false; }
      const k = Math.min(1, (n - t0) / ms);
      if (hasta) { const e = suave(k); agujas.h = h0 + (hasta[0] - h0) * e; agujas.m = m0 + (hasta[1] - m0) * e; }
      else { agujas.m = m0 + vm * (n - t0) / 1000; agujas.h = h0 + vm * (n - t0) / 12000; }
      pintarAgujas(); if (k >= 1) { res(); return false; } return true;
    }));
  }
  /** Deja la casa como estaba (al acabar o si algo interrumpe la escena). */
  function limpiar() {
    const e = E(); if (!e || !e.mundo) return;
    const s = svg();
    s.querySelectorAll('.lv-mis').forEach((x) => x.remove());
    s.classList.remove('lv-gris', 'lv-matrix', 'temblor');
    e.mundo.agujas = null; const c = reloj$(); if (c) c.removeAttribute('style');
    if (e.gato) { e.gato.el.classList.remove('siniestro'); e.gato.retener(false); e.gato.miau(); if (e.gato.posicion().y < 800 && e.gato.el.classList.contains('sentado')) e.gato.ir(e.gato.posicion().x); }   // si se quedó subido, que baje
    e.mundo.gatoG.style.opacity = '';
    e.cuerpo.svg.classList.remove('sin-gafas');
    const r = e.root; r.querySelectorAll('.lv-lluvia-matrix').forEach((x) => x.remove()); if (pastillaAbierta) pastillaAbierta('cortada'); document.querySelectorAll('body > .lv-pastillas').forEach((x) => x.remove());
    if (son()) { son().soltar('reloj'); son().soltar('matrix'); }
    e.expr(null);
  }
  const michiDice = (t, ms = 3800, siniestro = false) => E() && E().michi(t, ms, siniestro);
  const dondeMichi = () => E().gato.posicion();
  async function michiA(A, x, op = {}) { A.gato.ir(x, op); A.gato.retener(true); await A.hasta(() => Math.abs(dondeMichi().x - x) < 10 && (op.y == null || Math.abs(dondeMichi().y - op.y) < 4), 14000, 150); }
  /** El temblor de las rarezas oscuras, sin destellos (perfil cognitivo y movimiento reducido: nada). */
  const temblar = async (A, ms) => { if (E().reduced) return; svg().classList.add('temblor'); await A.esperar(ms); svg().classList.remove('temblor'); };

  /* ── Un toque: 5 rarezas, de menos a más turbias ───────────────────────── */
  const RAREZAS = [
    { id: 'reloj_agujas', nivel: 9, icono: '🕒', nombre: 'Las agujas locas', turbio: 1,
      async guion(A) {
        tomarAgujas(); const giro = girar(A, 2600, { vm: 900 });
        A.cara(1); A.expr('sorpresa'); A.di('¿Eh? ¡El reloj se ha vuelto loco! ⏰', { voz: true });
        await A.ir(RELOJ.x - 40); A.mirarA(RELOJ.x, RELOJ.y); await giro;
        A.di('¡Quieto, reloj! ¡Quieto!'); for (let i = 0; i < 2; i++) await A.brinco(36, 160);
        const g = girar(A, 3000, { vm: 1500 });
        await michiA(A, RELOJ.x + 160, { mira: -1, vel: 0.45 });
        A.gato.el.classList.add('salta'); await A.esperar(250); A.gato.el.classList.remove('salta');
        await g; await girar(A, 700, { hasta: [3 * 30 + 16.5, 33 * 6] });                 // se paran en las 3:33
        A.puff(RELOJ.x, RELOJ.y - 80, '3:33', 30); A.gato.clase('feliz', 'sentado');
        A.expr(null); A.di('Vaya… se ha parado él solito. ¿Las tres y treinta y tres? 🤔'); await A.esperar(2600);
        A.di('Bueno… ¡Michi! Ya que estás, toma un premio por el susto. 🐟'); await A.ir(LV.X.cuenco - 60); A.pose('feed');
        A.set({ cuenco: 100, gatoPide: false }); await A.esperar(900); A.pose();
        A.gato.retener(false); A.gato.hacer('comer');
        agujas.m -= 6; pintarAgujas(); await A.esperar(400);                                  // pista: un tic hacia atrás
        michiDice('Mrrr. 😼', 2400); await A.esperar(2400);
      } },
    { id: 'reloj_cuco', nivel: 9, icono: '🐦', nombre: 'El pajarito del reloj', turbio: 2,
      async guion(A) {
        tomarAgujas();
        const puerta = poner(sv('rect', { class: 'lv-mis', x: RELOJ.x - 14, y: RELOJ.y - 46, width: 28, height: 22, rx: 3, fill: '#8a5a3b', stroke: '#2b2d42', 'stroke-width': 2 }));
        const pajaro = spr(A, '🐦', RELOJ.x, RELOJ.y - 40, 30); pajaro.op = 0; pajaro.put();
        await pajaro.to({ op: 1, y: RELOJ.y - 74 }, 400); globo('¡Cucú! ¡Cucú!', RELOJ.x, RELOJ.y - 98, 1800, 20);
        A.cara(1); A.expr('alegria'); A.di('¡Anda! ¡No sabía que mi reloj tenía cuco! 🐦', { voz: true });
        await A.ir(RELOJ.x - 220); A.mirarA(RELOJ.x, RELOJ.y);
        await michiA(A, RELOJ.x + 60, { mira: -1, vel: 0.4 });
        A.gato.clase('apreta'); await A.esperar(1300);
        A.gato.clase(); A.gato.el.classList.add('salta'); A.puff(RELOJ.x + 60, 640, '💨', 34);
        await pajaro.to({ y: RELOJ.y - 40, op: 0 }, 250); puerta.remove();
        const pluma = spr(A, '🪶', RELOJ.x, RELOJ.y - 30, 26); await pluma.to({ y: 690, r: 220 }, 1300);
        A.gato.el.classList.remove('salta'); pluma.seguir(() => { const p = dondeMichi(); return { x: p.x + 58 * (A.gato.dir || 1), y: p.y - 78, r: -30 }; });
        A.gato.clase('lavando'); A.expr('sorpresa');
        A.di('¡¡Michi!! ¿Dónde está el pajarito? 😱'); await A.esperar(2600);
        A.gato.clase('feliz', 'sentado'); michiDice('¿Qué pajarito? 😇', 2600); await A.esperar(2700);
        globo('…úcuc …úcuc', RELOJ.x, RELOJ.y - 70, 2200, 18, '#7a0012');                   // pista: el cuco, al revés
        A.di('¿Has oído eso? Sonaba… al revés. 😶'); await A.esperar(2600);
        await pluma.to({ op: 0 }, 400);
      } },
    { id: 'reloj_merienda', nivel: 9, icono: '🐟', nombre: 'La hora de la merienda', turbio: 3,
      async guion(A) {
        tomarAgujas(); const real = [agujas.h, agujas.m];
        const huella = spr(A, '🐾', RELOJ.x + 14, RELOJ.y + 10, 22); huella.op = 0; huella.put(); huella.to({ op: 0.85 }, 900);   // pista en el cristal
        await girar(A, 1800, { hasta: [5 * 30, 0] });
        A.cara(1); A.mirarA(RELOJ.x, RELOJ.y); await A.esperar(700);
        A.expr('sorpresa'); A.di('¿Ya son las cinco? ¡Hora de la merienda de Michi! 🐟', { voz: true });
        await michiA(A, LV.X.cuenco + 40, { mira: -1, vel: 0.5 }); A.gato.retener(false);
        await A.ir(LV.X.cuenco - 70); A.pose('feed'); A.set({ cuenco: 100, gatoPide: false }); await A.esperar(1000); A.pose();
        A.gato.hacer('comer'); A.cara(1);
        await girar(A, 600, { hasta: real });                                                // y vuelven a la hora de verdad
        A.mirarA(RELOJ.x, RELOJ.y); await A.esperar(900); A.expr(null);
        A.di('Qué raro… juraría que era más temprano. ¿Y esa huellita en el cristal? 🤔'); await A.esperar(3200);
        michiDice('Ñam. Gracias, reloj. 😼', 2600); await A.esperar(2600);
        await huella.to({ op: 0 }, 600);
      } },
    { id: 'reloj_parado', nivel: 9, icono: '⏸️', nombre: 'El tiempo se para', turbio: 4,
      async guion(A) {
        tomarAgujas(); if (son()) son().musica('reloj', 'm_tension', { prio: 50 });
        A.cara(1); A.di('Mmm, ¿qué hora será…?'); await A.ir(Math.max(500, Math.min(LV.ANCHO - 500, A.x()))); A.pose('wave');
        // el tiempo se para: todo gris y quieto, menos Michi
        const velo = poner(sv('rect', { class: 'lv-mis', x: 0, y: 0, width: LV.ANCHO, height: 1100, fill: '#3b4a6b', opacity: 0 }), '.michi-pos');
        svg().classList.add('lv-gris'); if (E().reduced) velo.setAttribute('opacity', '0.45'); else { for (let i = 1; i <= 10; i++) { velo.setAttribute('opacity', String(0.045 * i)); await A.esperar(40); } }
        globo('tic…', RELOJ.x, RELOJ.y - 60, 1400, 18, '#495057'); await A.esperar(1500);
        await michiA(A, A.x() + 90, { mira: -1, vel: 0.35 });
        A.gato.el.classList.add('salta'); await A.esperar(260); A.gato.el.classList.remove('salta');
        A.cuerpo.svg.classList.add('sin-gafas');
        const gafas = spr(A, '👓', A.x() + 90, 640, 30); gafas.seguir(() => { const p = dondeMichi(); return { x: p.x + 58 * (A.gato.dir || 1), y: p.y - 70 }; });
        A.gato.retener(false); await michiA(A, LV.X.gatoCama, { mira: 1, vel: 0.35 });
        gafas.seguir(null); await gafas.to({ y: 800, op: 0 }, 500);
        A.gato.dir = -1; A.gato.render(); A.gato.el.classList.add('siniestro');
        michiDice('Shhh. Tú no has visto nada.', 3200, true); await A.esperar(3300);
        A.gato.el.classList.remove('siniestro'); A.gato.clase('durmiendo');
        // …y sigue
        svg().classList.remove('lv-gris'); velo.remove(); if (son()) son().soltar('reloj');
        A.pose(); A.expr('sorpresa'); A.di('¿Eh? ¿Y mis gafas? 👓 ¡Las llevaba puestas hace un segundo!', { voz: true }); await A.esperar(3000);
        await A.ir(LV.X.gatoCama - 140); A.cara(1); await A.agacharse(); await A.esperar(800);
        A.cuerpo.svg.classList.remove('sin-gafas'); await A.levantar();
        A.expr(null); A.di('…En la cama de Michi. Que alguien me explique cómo han llegado ahí. 🤨'); await A.esperar(3200);
      } },
    { id: 'reloj_trece', nivel: 9, icono: '🕐', nombre: 'La hora de Michi', turbio: 5,
      async guion(A) {
        tomarAgujas(); if (son()) son().musica('reloj', 'm_tension', { prio: 50 });
        const sombra = poner(sv('rect', { class: 'lv-mis', x: 0, y: 0, width: LV.ANCHO, height: 1100, fill: '#0b0820', opacity: 0 }));
        for (let i = 1; i <= 10; i++) { sombra.setAttribute('opacity', String(0.05 * i)); await A.esperar(50); }
        const trece = sv('text', { class: 'lv-mis', x: 0, y: 12, 'text-anchor': 'middle', 'font-size': 26, 'font-weight': 800, fill: '#c92a2a', 'font-family': 'Georgia,serif', opacity: 0 });
        trece.textContent = 'XIII'; reloj$().append(trece);
        const atras = girar(A, 4200, { vm: -1100 });
        A.cara(1); A.mirarA(RELOJ.x, RELOJ.y); A.expr('miedo');
        const dicho = '¿Por qué va hacia atrás…?'; A.di(dicho, { voz: true }); await A.esperar(1600);
        trece.setAttribute('opacity', '1');
        await michiA(A, RELOJ.x, { y: RELOJ.y - RELOJ.r, mira: 1, cls: ['sentado'] });                     // Michi, sentado encima del reloj
        A.gato.el.classList.add('siniestro');
        michiDice(dicho.split('').reverse().join(''), 2600, true); await atras;               // su frase, del revés
        await temblar(A, 500);
        michiDice('Es la hora trece. La mía.', 3000, true); await A.esperar(3100);
        // un parpadeo y todo normal… casi
        E().mundo.flash(); sombra.remove(); A.gato.el.classList.remove('siniestro'); A.gato.retener(false);
        A.gato.x = LV.X.gatoCama; A.gato.y = 808; A.gato.dir = 1; A.gato.render(); A.gato.hacer('dormir');            // como si nunca se hubiera movido
        if (son()) son().soltar('reloj');
        E().mundo.agujas = null; A.expr('cansado');
        A.di('…Creo que necesito dormir más. 😵‍💫'); await A.esperar(2400);
        for (let i = 10; i >= 0; i--) { trece.setAttribute('opacity', String(i / 10)); await A.esperar(120); }   // la pista se borra la última
        trece.remove();
      } },
  ];
  RAREZAS.forEach((r) => { r.secreta = true; r.cada = 0; r.peso = 0; r.limpiar = limpiar; const g = r.guion; r.guion = async (A, c) => { try { await g(A, c); } finally { limpiar(); } }; });

  /* ── Dos toques: Lumi mira el reloj en silencio… y Michi habla ── */
  const PISTAS = [
    'Si lo tocas tres veces, a lo mejor te dejo ver algo.',
    'Las agujas no giran solas. Las empujo yo.',
    'Cada vez que miras el reloj, el reloj te mira a ti.',
    'En la otra hora, Lumi no está. Solo estoy yo.',
    'Tic. Tac. ¿Has contado cuántas veces ha dado las trece?',
    'El tiempo de esta casa es mío. Lumi solo lo toma prestado.',
    'Ese reloj no cuenta las horas. Cuenta lo que queda.',
  ];
  const MIRADA = { id: 'reloj_mirada', nivel: 9, icono: '👁️', nombre: 'Lumi mira el reloj', secreta: true, cada: 0, peso: 0, limpiar,
    async guion(A) {
      try {
        const s = est(); s.dobles++; guardar(s);
        await A.ir(RELOJ.x - 130); A.cara(1); A.mirarA(RELOJ.x, RELOJ.y); A.mirando(true); A.expr(null);
        await A.esperar(4200);                                                               // ni una palabra
        const f = s.dobles <= 2 ? PISTAS[0] : pick(PISTAS);                                  // la primera pista siempre lleva al triple toque
        A.gato.el.classList.add('siniestro'); michiDice(f, 4200, true); await A.esperar(4400); A.gato.el.classList.remove('siniestro');
        A.mirando(false); A.cara(1); await A.esperar(500);
        A.di(pick(['¿Eh? ¿Qué hacía yo aquí…? 🙂', 'Perdona, me había quedado empanado. 😅', '…¿Has dicho algo?']));
        await A.esperar(2200);
      } finally { A.mirando(false); limpiar(); }
    } };

  /* ── Tres toques: las 4 frases de Michi. Y si después lo tocas a él… ── */
  const FRASES_TRES = [
    'Con el tiempo solo juego yo. 🐾',
    'El reloj es mi juguete. Tú, como mucho, eres el ratón.',
    'Tic, tac… Con el tiempo no se juega. Bueno: yo sí.',
    '¿Tres toques? Qué valiente. Con el tiempo solo juego yo… aunque quizá contigo también.',
  ];
  let retoHasta = 0;
  function tresToques() {
    const e = E(); if (!e || !e.enCasa()) return;
    const s = est(); s.tres = (s.tres | 0) + 1; guardar(s);
    e.gato.el.classList.add('siniestro'); michiDice(pick(FRASES_TRES), 4600, true);
    setTimeout(() => { if (E() && E().gato) E().gato.el.classList.remove('siniestro'); }, 4700);
    retoHasta = Date.now() + 3 * 60e3;                                                      // tienes 3 minutos para tocarle
    // spec 039: con juegos ya descargados, las agujas giran hacia atrás y te llevan a la otra hora
    const L = window.LumiJuegos, tengo = s.pc.descargados.filter((id) => juegosReloj().some((j) => j[0] === id));
    if (L && L.RELOJ_LISTO && tengo.length) setTimeout(() => { const e2 = E(); if (e2 && e2.enCasa() && !(L.activo && L.activo())) e2.lanzar(OTRA_HORA); }, 4800);
  }
  /** Las agujas giran hacia atrás y Michi abre la puerta de la otra hora (uno de tus juegos descargados; los que no has
   *  jugado salen más a menudo). */
  const OTRA_HORA = { id: 'otra_hora', nivel: 9, icono: '⏰', nombre: 'La otra hora', secreta: true, cada: 0, peso: 0, limpiar,
    async guion(A) {
      try {
        const L = window.LumiJuegos, s = est(), tengo = s.pc.descargados.filter((id) => juegosReloj().some((j) => j[0] === id));
        if (!L || !tengo.length) return;
        if (son()) son().musica('reloj', 'm_tension', { prio: 50 });
        A.cara(1); A.expr('sorpresa');
        tomarAgujas(); svg().classList.add('temblor');
        await girar(A, E().reduced ? 300 : 1800, { vm: -900 });
        svg().classList.remove('temblor');
        michiDice('Las agujas van hacia atrás… Bienvenido a la otra hora. 🕰️', 3000, true); await A.esperar(1500);
        let desc = {}; try { desc = (L.st && L.st.get().desc) || {}; } catch (e) { /* */ }
        const bolsa = []; tengo.forEach((id) => { bolsa.push(id); if (!desc[id]) bolsa.push(id, id); });
        const id = pick(bolsa);
        A.expr(null);
        L.abrirReloj(id, { origen: 'reloj' });
        await A.esperar(600);
      } finally { limpiar(); }
    } };
  const DESCARGA = { id: 'michi_juegos', nivel: 9, icono: '💾', nombre: '¿En serio quieres jugar a un juego?', secreta: true, cada: 0, peso: 0, limpiar,
    async guion(A) {
      try {
        const g = A.gato; g.retener(true); g.hacer('quieto'); await A.esperar(300);
        g.dir = -1; g.render(); g.el.classList.add('siniestro'); A.cara(1);
        if (son()) son().musica('reloj', 'm_tension', { prio: 50 });
        michiDice('¿En serio quieres jugar a un juego?', 3600, true); await A.esperar(3800);
        g.el.classList.remove('siniestro'); g.retener(false);
        A.ir(LV.X.monitor + 360).catch(() => {});                                            // Lumi lo sigue con la mirada (y la cámara con ella)
        await michiA(A, LV.X.monitor + 110, { y: 650, mira: -1, cls: ['sentado'] }); A.cara(-1);
        A.set({ ordenador: 'juego' });
        const pant = spr(A, '⬇ 0%', LV.X.monitor + 2, 590, 16, { fill: '#8ce99a', 'font-family': 'ui-monospace,Consolas,monospace' });
        g.clase('apreta');
        for (let p = 0; p <= 100; p += 10) { pant.t.textContent = `⬇ ${p}%`; await A.esperar(260); }
        g.clase('sentado'); pant.t.textContent = '🐾 6 juegos';
        if (Math.abs(A.x() - LV.X.monitor) < 700) { A.expr('sorpresa'); A.di('¿Michi? ¿Qué haces con mi ordenador? 😳', { voz: true }); }
        await A.esperar(1500);
        g.el.classList.add('siniestro');
        michiDice('He descargado unos juegos en el ordenador de Lumi. De la otra hora.', 4200, true); await A.esperar(4300);
        michiDice('Toca la pantalla cuando quieras… si te atreves.', 3400, true); await A.esperar(3500);
        const s = est(); s.pc.abierto = true; guardar(s); marcarPc();
        if (son()) son().soltar('reloj');
        A.set({ ordenador: false }); g.el.classList.remove('siniestro'); g.retener(false);
        A.expr(null); A.di('Qué raro está Michi últimamente… Y mi ordenador tiene un icono nuevo. 💾'); await A.esperar(3000);
      } finally { limpiar(); }
    } };

  /* ── El ordenador de Lumi: MICHI-OS ── */
  const DE_RESPALDO = [['vigilia', 'Vigilia', '👁️'], ['golpe', 'El golpe', '🗝️'], ['gestalt', 'Gestalt', '🪄'], ['eco', 'Eco', '🫧'], ['palimpsesto', 'Palimpsesto', '🏺'], ['duelo', 'Duelo de espejos', '🪞']];
  const juegosReloj = () => { const L = window.LumiJuegos && window.LumiJuegos.RELOJ; return L && L.length ? L.map((j) => [j.id, j.n, j.i]) : DE_RESPALDO; };
  function marcarPc() {
    const e = E(); if (!e || !e.mundo) return;
    const s = est(), mon = svg().querySelector('.monitor'); if (!mon) return;
    svg().classList.toggle('lv-pc-listo', !!s.pc.abierto);
    let ico = mon.querySelector('.lv-pc-icono');
    if (s.pc.abierto && !ico) { ico = sv('text', { class: 'lv-pc-icono', x: 932, y: 594, 'text-anchor': 'middle', 'font-size': 30 }); ico.textContent = '💾'; mon.append(ico); }
    if (!s.pc.abierto && ico) ico.remove();
  }
  let pcAbierto = null;
  function abrirPc() {
    const e = E(); if (!e || pcAbierto) return;
    const s = est(), todos = juegosReloj(), tengo = s.pc.descargados.filter((id) => todos.some((j) => j[0] === id));
    const listo = !!(window.LumiJuegos && window.LumiJuegos.RELOJ_LISTO);
    const caja = document.createElement('div'); caja.className = 'lv-pc'; caja.setAttribute('role', 'dialog'); caja.setAttribute('aria-modal', 'true'); caja.setAttribute('aria-label', 'El ordenador de Lumi: los juegos de Michi');
    const restan = todos.length - tengo.length;
    caja.innerHTML = `<header><span aria-hidden="true">🐾</span><h2>MICHI-OS 9.9 · Juegos de la otra hora</h2><button type="button" class="cerrar">✖ Cerrar</button></header>
<div class="cuerpo"><p class="michi-dice" aria-live="polite"></p><div class="acciones"><button type="button" class="bajar">⬇️ Descargar un juego al azar</button><span class="cuenta"></span></div>
<div class="barra" hidden><i></i></div><ul></ul></div>`;
    const dice = caja.querySelector('.michi-dice'), ul = caja.querySelector('ul'), bajar = caja.querySelector('.bajar'), barra = caja.querySelector('.barra'), cuenta = caja.querySelector('.cuenta');
    const pintar = () => {
      const t = est().pc.descargados; ul.innerHTML = '';
      todos.forEach(([id, n, i]) => {
        const li = document.createElement('li'), si = t.includes(id); li.className = si ? 'tiene' : '';
        if (!si) { li.innerHTML = '<b>❓ ???</b><small>Aún no lo has descargado.</small>'; }
        else {
          li.innerHTML = `<b>${i} ${n}</b><small>${listo ? 'Listo para jugar. Monedas ×3.' : '🔒 Bloqueado: Michi aún lo está… preparando.'}</small>`;
          const b = document.createElement('button'); b.type = 'button'; b.textContent = listo ? '▶ Jugar' : '🔒 Bloqueado'; b.disabled = !listo;
          if (listo) b.onclick = () => { cerrar(); window.LumiJuegos.abrirReloj(id, { origen: 'ordenador' }); };
          li.append(b);
        }
        ul.append(li);
      });
      const q = todos.length - t.length; cuenta.textContent = q ? `Te quedan ${q}.` : 'Los tienes todos.'; bajar.disabled = !q;
    };
    dice.textContent = tengo.length ? (listo ? `Michi: «¿Vuelves? ${restan ? `Te quedan ${restan} por descargar.` : 'Ya los tienes todos.'} Pulsa ▶ y entra en la otra hora… si te atreves.»` : `Michi: «¿Vuelves? Te quedan ${restan} por descargar. Ninguno se puede jugar todavía… pero ya son tuyos.»`) : 'Michi: «Bienvenido a mi ordenador. Bueno, el de Lumi. Elige… o deja que elija el azar.»';
    let bajando = false;
    bajar.onclick = async () => {
      if (bajando) return; const st = est(), faltan = todos.filter((j) => !st.pc.descargados.includes(j[0])); if (!faltan.length) return;
      bajando = true; bajar.disabled = true; barra.hidden = false; const i = barra.querySelector('i');
      const pasos = e.reduced ? 1 : 25;
      for (let k = 1; k <= pasos; k++) { i.style.width = (100 * k / pasos) + '%'; await new Promise((r) => setTimeout(r, 120)); if (!caja.isConnected) return; }
      const j = pick(faltan); st.pc.descargados.push(j[0]); guardar(st);
      const q = todos.length - st.pc.descargados.length;
      const f = q === 0 ? `Ya los tienes todos. Ahora el tiempo también es un poco tuyo. ${j[2]}` : st.pc.descargados.length === 1 ? `Ya tienes un juego: ${j[1]} ${j[2]}. Te quedan ${q}.` : `Ya tienes ${st.pc.descargados.length} juegos: el nuevo es ${j[1]} ${j[2]}. Te quedan ${q}.`;
      dice.textContent = 'Michi: «' + f + '»'; michiDice(f, 4200, false); if (son()) son().miau();
      barra.hidden = true; i.style.width = '0'; bajando = false; pintar();
    };
    const cerrar = () => { caja.remove(); pcAbierto = null; document.removeEventListener('keydown', esc, true); };
    const esc = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); cerrar(); } };
    caja.querySelector('.cerrar').onclick = cerrar;
    document.addEventListener('keydown', esc, true);
    e.root.append(caja); pcAbierto = caja; pintar(); bajar.focus();
    if (son()) son().efecto('e_arranque');
  }

  /* ── Matrix ── */
  function lluviaMatrix(root, reduced) {
    const c = document.createElement('canvas'); c.className = 'lv-lluvia-matrix'; c.setAttribute('aria-hidden', 'true'); root.append(c);
    const ctx = c.getContext('2d'); const W = (c.width = root.clientWidth || 1200), H = (c.height = root.clientHeight || 700);
    const tam = 18, cols = Math.ceil(W / tam), y = Array.from({ length: cols }, () => Math.random() * -H);
    const letras = 'アカサタナハマヤラワ0123456789LUMIMICHI🐾'.split('');
    ctx.font = `${tam}px monospace`;
    if (reduced) { ctx.fillStyle = '#00ff66'; for (let i = 0; i < 400; i++) ctx.fillText(pick(letras), Math.random() * W, Math.random() * H); return c; }
    LV.frame(() => {
      if (!c.isConnected) return false;
      ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#00ff66';
      for (let i = 0; i < cols; i++) { ctx.fillText(pick(letras), i * tam, y[i]); y[i] = y[i] > H + Math.random() * 4000 ? 0 : y[i] + tam * 0.6; }
      return true;
    });
    return c;
  }
  // spec 038b: ventana propia con dos pastillas dibujadas. spec 039b: solo elige quien pulsa (o dice «azul»).
  const PILDORA = (c1, c2) => `<svg viewBox="0 0 120 60" width="120" height="60" aria-hidden="true"><g transform="rotate(-18 60 30)"><rect x="10" y="14" width="100" height="34" rx="17" fill="${c2}"/><rect x="10" y="14" width="50" height="34" rx="17" fill="${c1}"/><rect x="40" y="14" width="20" height="34" fill="${c1}"/><rect x="22" y="19" width="70" height="7" rx="3.5" fill="#fff" opacity=".45"/></g></svg>`;
  let pastillaAbierta = null;
  function pastillas(root) {
    return new Promise((res) => {
      const fondo = document.createElement('div'); fondo.className = 'lv-pastillas';
      const box = document.createElement('div'); box.className = 'lv-pas-caja'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Elige una pastilla');
      box.innerHTML = `<p class="lv-pas-t">Elige.</p><div class="lv-pas-fila">
        <button type="button" class="azul">${PILDORA('#1c7ed6', '#74c0fc')}<b>Azul</b><small>Todo sigue como siempre</small></button>
        <button type="button" class="roja">${PILDORA('#c92a2a', '#ff8787')}<b>Roja</b><small>Reiniciar la simulación (se borra todo)</small></button></div>`;
      fondo.append(box); document.body.append(fondo);
      let hecho = false;
      // spec 039b: nada elige por ti (ni tocar fuera, ni teclas, ni el micro, ni el tiempo). Solo pulsar una pastilla o decir «azul».
      const fin = (v) => { if (hecho) return; hecho = true; pastillaAbierta = null; fondo.remove(); res(v); };
      pastillaAbierta = (v) => { if (v) fin(v); };                            // 'cortada': algo interrumpió la escena (se retoma luego)
      box.querySelector('.azul').onclick = () => fin('azul');
      box.querySelector('.roja').onclick = () => fin('borrar');               // la roja reinicia de una: lo pidió el usuario
      box.tabIndex = -1; box.focus();                                          // sin foco en un botón: un Enter suelto no elige
    });
  }
  /* spec 039: la escena va «protegida» (ningún evento la corta: esperan a que acabe). Si aun así se corta (por ejemplo,
   *   te pones a hablar con Lumi), queda pendiente 15 min: en cuanto Lumi vuelve a estar libre (o dices «Matrix» otra vez)
   *   la retoma justo en las pastillas. Los toques a Lumi no cambian (cosquillas, doble toque y fiesta siguen igual). */
  let matrixCortada = 0, matrixRetoma = false;
  const MATRIX = { id: 'matrix', nivel: 9, icono: '🕶️', nombre: 'La simulación', secreta: true, protegida: true, cada: 0, peso: 0, limpiar,
    async guion(A) {
      const retoma = matrixRetoma; matrixRetoma = false; matrixCortada = 0;
      let acabada = false;
      try {
        const e = E();
        if (son()) son().musica('matrix', 'm_matrix', { prio: 70, bucle: true });
        if (retoma) { A.cara(1); A.expr('sorpresa'); A.di('¡Ah, sí! ¿Dónde estábamos…? La simulación. 🕶️', { voz: true }); await A.esperar(1500); }
        else { A.cara(1); A.expr('sorpresa'); A.di('¿Matrix…? Espera. Espera, espera… 😳', { voz: true }); await A.esperar(1600); }
        lluviaMatrix(e.root, e.reduced);
        A.puff(A.x(), 520, '✨', 60); svg().classList.add('lv-matrix');
        const gp = () => { const p = dondeMichi(); return { x: p.x + 56 * (A.gato.dir || 1), y: p.y - 86 }; };
        const gafas = spr(A, '🕶️', 0, 0, 26); gafas.seguir(gp);
        A.gato.retener(true); A.gato.clase('sentado');
        if (retoma) { A.expr(null); michiDice('Las pastillas no se van a elegir solas. 😎', 3000); await A.esperar(2400); }
        else {
          A.pose('estirar'); await A.esperar(900); A.pose(); A.expr(null);
          A.di('Michi… creo que vivimos dentro de un ordenador. 🕶️', { voz: true }); await A.esperar(3200);
          michiDice('Siempre lo he sabido. ¿Por qué crees que controlo el reloj? 😎', 3800); await A.esperar(4000);
        }
        A.di('Te toca elegir. 💊', { voz: true }); await A.esperar(1200);
        const r = await pastillas(e.root);
        if (r === 'cortada') return;
        acabada = true;
        if (r === 'borrar') { A.di('Adiós, simulación… 👋'); await e.reinicioTotal({ confirmado: 'BORRAR' }); return; }
        {
          A.expr('alegria'); A.di('La azul. Buena elección. 😎', { voz: true }); await A.esperar(2000);
          michiDice('La ignorancia es… cómoda. Miau.', 3000); await A.esperar(3100);
        }
        A.puff(A.x(), 520, '✨', 60); gafas.seguir(null); gafas.g.remove();
      } finally { if (!acabada) matrixCortada = Date.now(); limpiar(); }
    } };
  /** Si Matrix se cortó hace menos de 15 min, sigue donde estaba. → true si la retoma. */
  function retomarMatrix(forzar) {
    const e = E(); if (!matrixCortada || !e || !e.enCasa()) return false;
    if (Date.now() - matrixCortada > 15 * 60e3) { matrixCortada = 0; return false; }
    if (!forzar && (!e.libre() || Date.now() - matrixCortada < 4000)) return false;   // espera a que Lumi acabe lo que hace
    matrixRetoma = true;
    if (e.lanzar(MATRIX)) return true;
    matrixRetoma = false; return false;
  }
  setInterval(() => { if (matrixCortada && !document.hidden && !(window.LumiJuegos && window.LumiJuegos.activo && window.LumiJuegos.activo())) retomarMatrix(false); }, 3000);

  /* ── Se suman a las sorpresas (secretas: solo salen así) ── */
  (LV.SORPRESAS = LV.SORPRESAS || []).push(...RAREZAS, MIRADA, DESCARGA, MATRIX, OTRA_HORA);

  /* ── Toques: el reloj, Michi (tras el triple toque) y la pantalla del ordenador ── */
  let toques = [], espera = 0;
  function resolver() {
    const n = toques.length; toques = [];
    const e = E(); if (!e || !e.enCasa() || (window.LumiJuegos && window.LumiJuegos.activo && window.LumiJuegos.activo())) return;
    if (n >= 3) return tresToques();
    if (!e.libre()) { if (e.fase() === 'waiting' && n === 1) e.decir('Ahora no puedo mirar el reloj… 🙂'); return; }
    if (n === 2) { e.lanzar(MIRADA); return; }
    const s = est(); s.toques++; guardar(s);
    const max = Math.min(RAREZAS.length, 2 + Math.floor((s.toques - 1) / 3));               // 1-3 toques: las 2 primeras; luego una más cada 3
    const cands = RAREZAS.slice(0, max).filter((r) => r.id !== s.ultima);
    const r = pick(cands.length ? cands : RAREZAS.slice(0, max)); s.ultima = r.id; guardar(s);
    e.lanzar(r);
  }
  document.addEventListener('pointerdown', (ev) => {
    const t = ev.target; if (!t || !t.closest || !E()) return;
    if (t.closest('#lumi-hola .lh-room .clock')) {
      toques.push(performance.now()); clearTimeout(espera); espera = setTimeout(resolver, 430); return;
    }
    if (t.closest('#lumi-hola .lh-room .monitor') && est().pc.abierto && E().enCasa()) {
      ev.stopImmediatePropagation(); abrirPc(); return;                                     // la pantalla ya es de Michi
    }
    if (t.closest('#lumi-hola .michi') && Date.now() < retoHasta && E().enCasa()) {
      ev.stopImmediatePropagation(); retoHasta = 0; E().lanzar(DESCARGA);
    }
  }, true);

  /* ── «Matrix» por voz, en el cuadro de texto de la habitación o en el chat ── */
  (LV.oyentes = LV.oyentes || []).push((t, n, via) => {
    if (pastillaAbierta) { if (/\bazul\b/.test(n)) pastillaAbierta('azul'); return true; }   // con las pastillas delante solo cuenta decir «azul»
    if (!/\bmatrix\b/.test(n)) return false;
    const e = E(); if (!e || e.hecho()) return false;
    if (via === 'chat') { e.volverHabitacion(); setTimeout(() => { if (E().enCasa()) E().lanzar(MATRIX); }, 900); return true; }
    if (!e.enCasa()) return false;
    if (matrixCortada && retomarMatrix(true)) return true;               // spec 039: la que se cortó sigue donde estaba
    return e.lanzar(MATRIX);
  });

  window.addEventListener('lumi:escena', () => setTimeout(marcarPc, 300));
  LV.misterio = {
    estado: est, abrirPc, marcarPc, rarezas: RAREZAS.map((r) => r.id), retomarMatrix, matrixPendiente: () => matrixCortada,
    /** Pruebas sin tocar nada: escalado de rarezas, frases y descargas. */
    pruebas() {
      const mal = [], ok = (c, m) => { if (!c) mal.push(m); };
      ok(RAREZAS.length === 5 && RAREZAS.every((r, i) => r.turbio === i + 1 && r.secreta && r.nivel === 9), '5 rarezas ordenadas de menos a más turbias');
      ok(FRASES_TRES.length === 4 && FRASES_TRES.every((f) => /tiempo|reloj/i.test(f)), '4 frases del triple toque sobre el tiempo');
      ok(PISTAS[0].includes('tres veces'), 'la primera pista lleva al triple toque');
      const max = (toq) => Math.min(RAREZAS.length, 2 + Math.floor((toq - 1) / 3));
      ok(max(1) === 2 && max(4) === 3 && max(7) === 4 && max(10) === 5 && max(50) === 5, 'las turbias se desbloquean tocando');
      ok(juegosReloj().length === 6, '6 juegos de la otra hora');
      ok(!!(window.LumiJuegos && window.LumiJuegos.RELOJ_LISTO), 'los juegos de la otra hora se pueden jugar');
      ok([...RAREZAS, MIRADA, DESCARGA, MATRIX].every((s) => LV.SORPRESAS.includes(s) && s.secreta), 'todo secreto (no sale solo)');
      return { misterio: `${7 - mal.length}/7`, mal };
    },
  };
})();
