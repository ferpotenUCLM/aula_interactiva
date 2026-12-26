/* Vida de Lumi (spec 021) · Michi, el gato: un segundo agente con sus propias necesidades (descanso, hambre, juego).
 * Duerme al sol o en su cama (y de noche en la cama de Lumi), come del cuenco y, si está vacío, lo pide maullando
 * (W.gatoPide), persigue la pelota, se frota con Lumi, se lava, pasea y, a veces, tira un libro de la estantería. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.crearGato) return;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v) => Math.max(0, Math.min(100, v));

  const GATO = `<g class="michi">
 <g class="tumbado">
  <g class="bodyc"><ellipse cx="0" cy="-30" rx="62" ry="34" fill="#f29b38"/><path d="M-30 -55q10 20 0 45M0 -62q10 25 0 55M30 -55q10 20 0 45" stroke="#d97c1c" stroke-width="6" fill="none"/></g>
  <path class="tail" d="M-58 -20q-40 -10 -36 -60" stroke="#f29b38" stroke-width="14" fill="none" stroke-linecap="round"/>
  <g class="cabeza-t"><circle cx="52" cy="-52" r="30" fill="#f29b38"/><path d="M30 -72l4-28 18 18zM74 -72l-4-28-18 18z" fill="#f29b38"/>
   <path class="oj-cerr" d="M38 -54q6 5 12 0M56 -54q6 5 12 0" stroke="#5a3410" stroke-width="3.5" fill="none" stroke-linecap="round"/>
   <path d="M50 -44l3 3 3-3" stroke="#5a3410" stroke-width="3" fill="none"/></g></g>
 <g class="depie">
  <path class="tail2" d="M-44 -58q-36 -6 -30 -58" stroke="#f29b38" stroke-width="13" fill="none" stroke-linecap="round"/>
  <g class="cuerpo"><rect class="pata a" x="-38" y="-40" width="13" height="40" rx="6" fill="#e58a2a"/><rect class="pata b" x="20" y="-40" width="13" height="40" rx="6" fill="#e58a2a"/>
   <ellipse cx="0" cy="-52" rx="52" ry="26" fill="#f29b38"/><path d="M-22 -74q8 16 0 36M2 -78q8 18 0 40" stroke="#d97c1c" stroke-width="6" fill="none"/>
   <rect class="pata c" x="-26" y="-38" width="13" height="38" rx="6" fill="#f29b38"/><rect class="pata d" x="30" y="-38" width="13" height="38" rx="6" fill="#f29b38"/></g>
  <g class="cabeza"><circle cx="54" cy="-82" r="27" fill="#f29b38"/><path d="M34 -100l4-26 16 16zM74 -100l-4-26-16 16z" fill="#f29b38"/>
   <g class="ojos"><ellipse cx="46" cy="-85" rx="4.5" ry="6.5" fill="#2b2d42"/><ellipse cx="64" cy="-85" rx="4.5" ry="6.5" fill="#2b2d42"/></g>
   <path class="oj-feliz" d="M41 -84q5-6 10 0M59 -84q5-6 10 0" stroke="#5a3410" stroke-width="3.5" fill="none" stroke-linecap="round"/>
   <path d="M52 -74l3 3 3-3" stroke="#5a3410" stroke-width="3" fill="none"/><path d="M32 -74h-14M32 -70l-13 4M78 -74h14M78 -70l13 4" stroke="#5a3410" stroke-width="2"/></g></g>
 <text class="miau" x="60" y="-125" text-anchor="middle" font-size="26" font-weight="800" fill="#d6336c" font-family="sans-serif" opacity="0">¡Miau!</text>
</g>`;
  const CSS = `
.michi .tumbado,.michi .depie{transition:opacity .25s}.michi .tumbado{opacity:0}.michi.durmiendo .tumbado{opacity:1}.michi.durmiendo .depie{opacity:0}
.michi .tail{transform-box:fill-box;transform-origin:0% 100%;animation:lh-tail 2.4s ease-in-out infinite}
.michi .tail2{transform-box:fill-box;transform-origin:100% 100%;animation:lh-tail 1.8s ease-in-out infinite}
.michi .bodyc{transform-box:fill-box;transform-origin:50% 100%;animation:lh-breathe 3s ease-in-out infinite}
.michi .cabeza{transform-box:fill-box;transform-origin:30% 100%;transition:transform .4s}
.michi.comiendo .cabeza{transform:translate(20px,48px) rotate(30deg)}
.michi.lavando .cabeza{animation:lv-lava .5s ease-in-out infinite alternate}
.michi .cuerpo{transform-box:fill-box;transform-origin:0% 100%;transition:transform .35s}
.michi.sentado .cuerpo{transform:rotate(-24deg)}.michi.sentado .pata.b,.michi.sentado .pata.d{opacity:0}
.michi.anda .pata.a,.michi.anda .pata.d{animation:lv-pata .3s ease-in-out infinite alternate}.michi.anda .pata.b,.michi.anda .pata.c{animation:lv-pata .3s ease-in-out infinite alternate-reverse}
.michi .pata{transform-box:fill-box;transform-origin:50% 0%}
.michi .oj-feliz{opacity:0}.michi.feliz .oj-feliz{opacity:1}.michi.feliz .ojos{opacity:0}
.michi .miau{transition:opacity .2s}.michi.maulla .miau{opacity:1}
.michi.salta .depie{animation:lv-salto .5s ease-out}
.michi.apreta .depie{animation:lv-apreta .18s ease-in-out infinite alternate}.michi.apreta .tail2{animation:none;transform:rotate(28deg)}
.michi.erizado .depie{animation:lv-salto .6s ease-out}.michi.erizado .tail2{stroke-width:24}
.michi.baila .depie{animation:lv-salto .45s ease-in-out infinite}
@keyframes lv-apreta{from{transform:translateY(0) scaleY(1)}to{transform:translateY(3px) scaleY(.96)}}
.michi{cursor:pointer}
.michi.siniestro .ojos ellipse{fill:#e03131}.michi.siniestro .ojos{filter:drop-shadow(0 0 7px #ff1a1a)}.michi.siniestro .miau{fill:#7a0012;font-size:22px}
.michi.siniestro .oj-feliz{opacity:0!important}.michi.siniestro.feliz .ojos{opacity:1}
@keyframes lh-tail{0%,100%{transform:rotate(-8deg)}50%{transform:rotate(14deg)}}
@keyframes lv-pata{from{transform:rotate(18deg)}to{transform:rotate(-18deg)}}
@keyframes lv-lava{from{transform:rotate(0)}to{transform:rotate(16deg) translateY(6px)}}
@keyframes lv-salto{0%{transform:translateY(0)}45%{transform:translateY(-60px)}100%{transform:translateY(0)}}`;

  LV.crearGato = ({ mundo, W, reloj, lumi, alEvento = () => {}, reduced = false }) => {
    LV.css('lv-gato-css', CSS);
    mundo.gatoG.innerHTML = GATO;
    const el = mundo.gatoG.firstElementChild;
    const G = { x: LV.X.gatoCama, y: 808, dir: 1, retenido: false, estado: 'dormir', nec: { descanso: 55, hambre: 60, juego: 50 }, tk: 0, vivo: true };
    const render = () => el.setAttribute('transform', `translate(${G.x.toFixed(1)},${G.y.toFixed(1)}) scale(${G.dir},1)`);
    const cls = (...c) => ['durmiendo', 'anda', 'comiendo', 'sentado', 'lavando', 'feliz', 'maulla', 'apreta', 'erizado', 'baila'].forEach((k) => el.classList.toggle(k, c.includes(k)));
    const ok = (tk) => () => tk === G.tk && G.vivo;
    const esperar = (ms, chk) => new Promise((res, rej) => { const t0 = LV.ahora(); LV.frame((n) => { if (!chk()) { rej(new LV.Stop()); return false; } if (n - t0 >= ms) { res(); return false; } return true; }); });
    function mover(x, y, vel, chk) {
      if (LV.pasosGato) return LV.pasosGato(G, x, y, vel, chk, render);   // spec 065: en la casita 3D anda por el suelo de verdad; aquí, como siempre
      return new Promise((res, rej) => {
        const x0 = G.x, y0 = G.y, d = Math.hypot(x - x0, y - y0); if (d < 3) return res();
        G.dir = x < x0 ? -1 : 1; el.classList.add('anda'); el.classList.remove('durmiendo', 'sentado');
        if (!(vel > 0.04 && vel <= 1.2)) vel = 0.25;                     // nunca a lo loco (ni NaN)
        const ms = reduced ? 1 : d / vel, t0 = LV.ahora(), mio = (G.movTk = (G.movTk || 0) + 1);
        LV.frame((n) => {
          if (!chk() || mio !== G.movTk) { if (mio === G.movTk) el.classList.remove('anda'); rej(new LV.Stop()); return false; }
          const t = Math.max(0, Math.min(1, (n - t0) / ms)); G.x = x0 + (x - x0) * t; G.y = y0 + (y - y0) * t; render();
          if (t >= 1) { el.classList.remove('anda'); res(); return false; } return true;
        });
      });
    }
    const maullar = async (chk, veces = 1) => { for (let i = 0; i < veces; i++) { el.classList.add('maulla'); await esperar(900, chk); el.classList.remove('maulla'); await esperar(700, chk); } };

    const ACC = {
      async dormir(chk) {
        const L = lumi(), noche = reloj.noche();
        let sitio = { x: LV.X.gatoCama, y: 808 };
        if (noche && L.enCama) sitio = { x: 370, y: 704 };               // a los pies de la cama de Lumi
        else if (!noche && W.cortinas && W.clima === 'sol' && Math.random() < 0.6) sitio = { x: LV.X.gatoCama - 20 + Math.random() * 50, y: 790 };   // al sol (sin ponerse donde Lumi mira por la ventana)
        if (sitio.y !== G.y) { await mover(sitio.x, 808, 0.2, chk); el.classList.add('salta'); await esperar(250, chk); G.y = sitio.y; render(); await esperar(300, chk); el.classList.remove('salta'); }
        else await mover(sitio.x, sitio.y, 0.18, chk);
        cls('durmiendo'); G.estado = 'dormir';
        const fin = LV.ahora() + 15000 + Math.random() * 20000;
        while (LV.ahora() < fin && !(G.nec.hambre < 20 && !noche)) { await esperar(1000, chk); if (G.nec.descanso > 98 && !reloj.noche()) break; }
        if (G.y !== 808) { cls(); el.classList.add('salta'); await esperar(250, chk); G.y = 808; render(); el.classList.remove('salta'); }
      },
      async comer(chk) {
        await mover(LV.X.cuenco - 70, 808, 0.24, chk); G.dir = 1; render(); cls('comiendo'); G.estado = 'comer';
        await esperar(4000, chk);
        const come = Math.min(W.cuenco, 30); W.cuenco -= come; if (come > 5) G.digiere = LV.ahora(); G.nec.hambre = clamp(G.nec.hambre + come * 1.6); mundo.sync(); cls('feliz', 'sentado');
        await esperar(1200, chk);
      },
      async beber(chk) {
        await mover(LV.X.agua - 66, 808, 0.2, chk); G.dir = 1; render(); cls('comiendo'); await esperar(2500, chk);
        W.agua = clamp(W.agua - 12); mundo.sync(); cls();
      },
      async pedir(chk) {
        await mover(LV.X.cuenco - 70, 808, 0.24, chk); G.dir = 1; render(); cls('sentado'); G.estado = 'pedir';
        W.gatoPide = true; alEvento('pide');
        const fin = LV.ahora() + 25000;
        while (LV.ahora() < fin && W.cuenco < 15) await maullar(chk, 1).then(() => esperar(1800, chk));
        if (W.cuenco >= 15) await ACC.comer(chk);
      },
      async jugar(chk) {
        G.estado = 'jugar';
        for (let i = 0; i < 3; i++) {
          await mover(mundo.pelotaX - 50 * G.dir, 808, 0.42, chk);
          el.classList.add('salta'); await esperar(300, chk); el.classList.remove('salta');
          const nx = Math.max(LV.X.plantaA + 70, Math.min(LV.X.plantaB - 70, mundo.pelotaX + (Math.random() < 0.5 ? -1 : 1) * (90 + Math.random() * 160)));
          mundo.pelota(nx);
          await esperar(300, chk);
        }
        G.nec.juego = clamp(G.nec.juego + 35); cls('feliz', 'sentado'); await esperar(1200, chk);
      },
      async frotar(chk) {
        const L = lumi(); if (L.durmiendo || L.fuera) return ACC.lavarse(chk);
        await mover(L.x + (L.x > G.x ? -70 : 70), 808, 0.22, chk);
        cls('feliz'); mundo.puff(G.x, 700, '💛', 26); alEvento('frota'); await esperar(1600, chk); mundo.puff(G.x + 10, 700, '💛', 22);
        G.nec.juego = clamp(G.nec.juego + 10); await esperar(800, chk);
      },
      async quieto(chk) { if (G.y !== 808) { G.y = 808; render(); } cls('sentado'); await esperar(9000, chk); },
      async lavarse(chk) { cls('sentado', 'lavando'); await esperar(3500, chk); cls('sentado'); await esperar(800, chk); },
      async pasear(chk) { await mover(500 + Math.random() * (LV.X.mesita - 500), 808, 0.16, chk); cls('sentado'); await esperar(1500 + Math.random() * 2500, chk); },
      async tirarLibro(chk) {
        await mover(LV.X.estanteria + 10, 808, 0.22, chk); cls('sentado'); await esperar(900, chk);
        el.classList.add('salta'); await esperar(500, chk); el.classList.remove('salta');
        W.libroSuelo = true; mundo.sync(); mundo.puff(LV.X.estanteria + 30, 760, '💥', 30); alEvento('libro');
        G.nec.juego = clamp(G.nec.juego + 20);
        await mover(LV.X.estanteria + 220, 808, 0.42, chk); cls('sentado'); await esperar(1500, chk);
      },
    };
    /* ── Easter eggs de Michi ── */
    const bajarSi = async (chk) => { if (G.y !== 808) { cls(); el.classList.add('salta'); await esperar(250, chk); G.y = 808; render(); el.classList.remove('salta'); } };
    const carreraLoca = async (chk, veces = 4) => {           // la «carrera de después»: de punta a punta, a toda pastilla
      cls();
      for (let i = 0; i < veces; i++) {
        const nx = i % 2 ? 300 + Math.random() * 500 : LV.ANCHO - 700 + Math.random() * 300;
        await mover(nx, 808, 0.8 + Math.random() * 0.3, chk);
        if (Math.random() < 0.5) { el.classList.add('salta'); await esperar(260, chk); el.classList.remove('salta'); }
      }
    };
    ACC.caca = async (chk) => {
      G.digiere = 0;
      await bajarSi(chk);
      const L = lumi(), sitios = [700, 1190, 1580, 2400, 2840].filter((x) => Math.abs(x - L.x) > 260);
      await mover(pick(sitios.length ? sitios : [700]), 808, 0.2, chk);
      cls('sentado'); G.estado = 'caca'; await esperar(500, chk);
      mundo.puff(G.x, 690, '…', 30); cls('sentado', 'apreta'); await esperar(2200, chk);
      W.caca = Math.round(G.x - 55 * G.dir); W.cacaDia = W.dia; mundo.sync(); cls('sentado', 'feliz');
      mundo.puff(W.caca, 790, '✨', 24); alEvento('caca');
      await esperar(700, chk);
      await carreraLoca(chk, 4);
      cls('sentado', 'feliz'); await esperar(1800, chk);
    };
    ACC.locura = async (chk) => {
      W.locuraDia = W.dia; G.estado = 'locura';
      await bajarSi(chk); alEvento('locura');
      await carreraLoca(chk, 3);
      mundo.pelota(Math.max(LV.X.plantaA + 70, Math.min(LV.X.plantaB - 70, mundo.pelotaX + (Math.random() < 0.5 ? -150 : 150))));
      el.classList.add('maulla'); await esperar(900, chk); el.classList.remove('maulla');
      await carreraLoca(chk, 2);
      cls('sentado'); await esperar(1200, chk);
    };
    /** Se sube al escritorio y se sienta encima del teclado. */
    ACC.teclado = async (chk) => {
      G.estado = 'teclado'; await bajarSi(chk);
      await mover(LV.X.escritorio - 170, 808, 0.3, chk); G.dir = 1; render();
      cls(); el.classList.add('salta'); await esperar(260, chk); G.x = LV.X.escritorio - 110; G.y = 650; render(); el.classList.remove('salta');
      cls('sentado'); alEvento('teclado'); await esperar(4500, chk);
      cls('sentado', 'feliz'); await esperar(1200, chk);
      await bajarSi(chk); await mover(LV.X.escritorio - 300, 808, 0.3, chk); cls('sentado'); await esperar(1500, chk);
    };
    /** Se acerca por detrás de Lumi y le da un susto (para quitarle el hipo). */
    ACC.bu = async (chk) => {
      G.estado = 'bu'; await bajarSi(chk);
      const L = lumi(), detras = L.x - (G.bu?.dir || 1) * 110;
      await mover(detras, 808, 0.22, chk); G.dir = L.x > G.x ? 1 : -1; render(); cls('sentado');
      await esperar(500, chk);
      el.querySelector('.miau').textContent = '¡¡MIAU!!'; cls('maulla', 'erizado');
      if (G.bu && G.bu.res) G.bu.res();
      await esperar(1300, chk); el.querySelector('.miau').textContent = '¡Miau!'; cls('sentado', 'feliz'); await esperar(1500, chk);
    };
    /** Se asusta (un estornudo): salta erizado y se va corriendo lejos de x. */
    ACC.susto = async (chk) => {
      G.estado = 'susto'; const x0 = G.susto || G.x;
      cls('erizado'); await esperar(600, chk); await bajarSi(chk);
      const lejos = G.x >= x0 ? Math.min(LV.ANCHO - 300, G.x + 700) : Math.max(200, G.x - 700);
      cls(); await mover(lejos, 808, 0.7, chk); cls('sentado'); await esperar(2500, chk);
    };
    ACC.fiesta = async (chk) => {
      G.estado = 'fiesta'; await bajarSi(chk);
      const L = lumi(); await mover(L.x + (G.x < L.x ? -150 : 150), 808, 0.35, chk); G.dir = L.x > G.x ? 1 : -1; render();
      cls('baila', 'feliz'); await esperar(9000, chk); cls('sentado', 'feliz'); await esperar(1500, chk);
    };
    function elegir() {
      const n = G.nec, noche = reloj.noche(), L = lumi(), h = reloj.hora();
      // easter eggs: la caca de después de comer (una al día) y la hora loca de madrugada mientras Lumi duerme
      if (!noche && !W.caca && W.cacaDia !== W.dia && G.digiere && LV.ahora() - G.digiere > 20000 && Math.random() < 0.4) return 'caca';
      if (noche && L.durmiendo && h >= 1.5 && h < 4.5 && W.locuraDia !== W.dia && Math.random() < 0.5) return 'locura';
      if (n.hambre < 35) return W.cuenco > 12 ? 'comer' : 'pedir';
      if (noche || n.descanso < 35) return 'dormir';
      if (W.agua > 10 && Math.random() < 0.08) return 'beber';
      if (n.juego < 40) return !L.durmiendo && !W.libroSuelo && Math.random() < 0.15 ? 'tirarLibro' : 'jugar';
      return pick(['pasear', 'lavarse', 'frotar', 'dormir', 'pasear']);
    }
    async function vivir() {
      while (G.vivo) {
        const tk = ++G.tk, chk = ok(tk);
        let a = G.pedido;
        if (!a && G.cerebro) { try { a = G.cerebro(elegir); } catch (e) { a = null; } if (a && !ACC[a]) a = null; }   // spec 024: su cerebro (si lo tiene)
        a = a || elegir(); G.pedido = null; G.estado = a;
        try { await ACC[a](chk); } catch (e) { if (!(e instanceof LV.Stop)) console.error('[Michi]', e); }
        await LV.sleep(300);
      }
    }
    /** Avanza dh horas del juego. */
    G.tick = (dh) => {
      const dur = el.classList.contains('durmiendo');
      G.nec.descanso = clamp(G.nec.descanso + (dur ? 14 : -7) * dh);
      G.nec.hambre = clamp(G.nec.hambre - 5 * dh); G.nec.juego = clamp(G.nec.juego - 6 * dh);
      if (G.nec.hambre < 30 && W.cuenco < 12) W.gatoPide = true;
    };
    /** Interrumpe lo que esté haciendo y hace otra cosa. */
    G.hacer = (accion) => { G.pedido = accion; G.tk++; };
    G.llamarAComer = () => { if (G.nec.hambre < 80 || W.gatoPide) G.hacer('comer'); };
    /** Lumi lo mima o el usuario lo toca. */
    ACC.mimos = async (chk) => {
      if (G.y !== 808) { G.y = 808; render(); }
      cls('feliz', 'sentado', 'maulla'); mundo.puff(G.x + 20 * G.dir, G.y - 120, '💛', 28); await esperar(1300, chk);
      cls('feliz', 'sentado'); G.nec.juego = clamp(G.nec.juego + 8); await esperar(1500, chk);
    };
    /** Si Lumi se queda parado encima, Michi se aparta (para que no se pisen ni se tapen). */
    ACC.apartarse = async (chk) => {
      const L = lumi(), lado = G.x >= L.x ? 1 : -1;
      let nx = L.x + lado * 170;
      if (nx < 120 || nx > LV.ANCHO - 260) nx = L.x - lado * 170;
      cls(); el.classList.add('salta'); await esperar(220, chk); el.classList.remove('salta');
      if (G.y !== 808) { G.y = 808; render(); }
      await mover(nx, 808, 0.3, chk); cls('sentado'); await esperar(2500 + Math.random() * 2000, chk);
    };
    const LIBRE = new Set(['dormir', 'quieto', 'lavarse', 'pasear', 'apartarse']);
    let cerca = 0, chequeo = 0;
    LV.frame((n) => {
      if (!G.vivo) return false;
      if (n - chequeo < 400) return true;
      chequeo = n;
      const L = lumi();
      const pegado = !L.fuera && !L.durmiendo && Math.abs(L.x - G.x) < 75 && G.y >= 790 && LIBRE.has(G.estado) && !G.pedido;
      cerca = pegado ? cerca + 1 : 0;
      if (cerca >= 2) { cerca = 0; G.hacer('apartarse'); }   // ~0,8 s parado al lado: no es solo pasar por delante
      return true;
    });
    G.mimos = () => G.hacer('mimos');
    /** Para los eventos surrealistas: ir a un sitio (y subirse si y ≠ 808), quedarse ahí retenido y cambiar de postura. */
    ACC.ir = async (chk) => {
      const d = G.destino || { x: G.x }; G.estado = 'ir';
      await bajarSi(chk); await mover(d.x, 808, d.vel || 0.25, chk);
      if (d.mira) { G.dir = d.mira; render(); }
      if (d.y != null && d.y !== 808) { el.classList.add('salta'); await esperar(250, chk); G.y = d.y; render(); el.classList.remove('salta'); }
      cls(...(d.cls || ['sentado']));
      while (G.retenido) await esperar(300, chk);
      await esperar(1200, chk); await bajarSi(chk);
    };
    G.ir = (x, op = {}) => { G.destino = { x, ...op }; G.hacer('ir'); };
    G.retener = (on) => { G.retenido = !!on; };
    G.clase = (...c) => cls(...c);
    G.miau = (t = '¡Miau!') => { el.querySelector('.miau').textContent = t; };
    G.el = el;
    G.acc = ACC; G.mover = mover; G.esperar = esperar; G.maullar = maullar; G.cls = cls; G.render = render; G.bajar = bajarSi;   // spec 024: para su cerebro
    G.asustar = (x) => { G.susto = x; G.hacer('susto'); };
    /** Le da un susto a Lumi por detrás; la promesa se cumple en el momento del «¡¡MIAU!!». */
    G.darSusto = (dir) => new Promise((res) => { G.bu = { dir, res }; G.hacer('bu'); });
    G.dormido = () => el.classList.contains('durmiendo');
    G.posicion = () => ({ x: G.x, y: G.y });
    G.parar = () => { G.vivo = false; G.tk++; };
    render(); cls('durmiendo');
    vivir();
    return G;
  };
})();
