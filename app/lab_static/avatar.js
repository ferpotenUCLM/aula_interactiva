/* Spec 056 · Avatar ligero. Todo dibujado por código en un canvas 2D: sin modelos 3D, sin imágenes, sin librerías.
 *   const a = LumiAvatar.crear(canvas, { rasgos });
 *   a.voz({ audio, url, texto })  mueve la boca con la voz     a.callar()
 *   a.gesto('piensa' | 'duda' | 'senala' | 'asiente' | 'alegre' | '')
 *   a.espejo({ giro, ladeo, cabeceo, boca, sonrisa, ojoI, ojoD, cejas } | null)   te imita
 *   a.medidas()  → { fps, ms, nivel }
 * La boca: el sonido se analiza aparte (decodeAudioData) y se sigue por audio.currentTime; la voz nunca pasa por aquí, así
 * que el avatar no puede cortarla. Las vocales del texto se reparten según la energía: por eso la «o» se ve redonda.
 * Si el equipo va justo, baja solo: 60 → 30 → 15 imágenes por segundo y sin sombras. Fuera de la vista no gasta nada. */
(() => {
  'use strict';
  const RASGOS = {
    piel: ['#f7d7c0', '#eab895', '#c98d63', '#9a623d', '#6b4027', '#8fb7ff'],
    pelo: ['corto', 'largo', 'rizado', 'mono', 'rapado', 'panuelo'],
    colorPelo: ['#2b1d16', '#6b3f22', '#c58b3c', '#b5452b', '#8d8f99', '#5b4bd6', '#1f8a70'],
    ropa: ['#3b4cca', '#c2410c', '#0f766e', '#9d174d', '#374151', '#a16207'],
    extra: ['nada', 'gafas', 'audifono', 'implante', 'gafas+audifono'],
    ojos: ['#3a2a1e', '#2f6f4f', '#2d5f9a', '#555b66'],
  };
  const NOMBRES = { piel: 'Piel', pelo: 'Pelo', colorPelo: 'Color del pelo', ropa: 'Ropa', extra: 'Gafas y audífonos', ojos: 'Ojos' };
  const BASE = { piel: 1, pelo: 0, colorPelo: 0, ropa: 0, extra: 0, ojos: 0 };
  const limpia = (r) => { const o = {}; for (const k of Object.keys(BASE)) { const v = r && Number.isInteger(r[k]) ? r[k] : BASE[k]; o[k] = v >= 0 && v < RASGOS[k].length ? v : BASE[k]; } return o; };
  const CLAVE = 'lumi.avatar';
  const leer = () => { try { return limpia(JSON.parse(localStorage.getItem(CLAVE) || '{}')); } catch (e) { return { ...BASE }; } };
  const guardar = (r) => { try { localStorage.setItem(CLAVE, JSON.stringify(limpia(r))); } catch (e) { /* */ } };

  // forma de la boca por vocal: abertura y anchura
  const VOCAL = { a: [1, 0.85], e: [0.6, 1], i: [0.32, 1.12], o: [0.8, 0.5], u: [0.4, 0.36] };
  const vocales = (t) => (String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[aeiou]/g) || []);
  const PASO = 0.02;

  /** Energía cada 20 ms y qué vocal toca en cada momento. Pura: se puede probar sin sonido. */
  function guion(pcm, hz, texto) {
    const n = Math.max(1, Math.floor(hz * PASO)), N = Math.floor(pcm.length / n), e = new Float32Array(N);
    let max = 1e-6;
    for (let i = 0; i < N; i++) { let s = 0; for (let j = i * n; j < (i + 1) * n; j += 4) s += pcm[j] * pcm[j]; e[i] = Math.sqrt(s / (n / 4)); if (e[i] > max) max = e[i]; }
    let total = 0; for (let i = 0; i < N; i++) { e[i] = Math.max(0, e[i] / max - 0.06) / 0.94; total += e[i]; }
    const vs = vocales(texto), v = new Uint8Array(N); let ac = 0;
    for (let i = 0; i < N; i++) { ac += e[i]; v[i] = vs.length ? 'aeiou'.indexOf(vs[Math.min(vs.length - 1, Math.floor(ac / (total || 1) * vs.length))]) : 0; }
    return { e, v };
  }
  let ctxAudio = null;
  async function analizaVoz(url) {
    const C = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!C) return null;
    ctxAudio = ctxAudio || new C(1, 1, 16000);                // 16 kHz sobra para una boca
    const buf = await ctxAudio.decodeAudioData(await (await fetch(url)).arrayBuffer());
    return { pcm: buf.getChannelData(0), hz: buf.sampleRate };
  }
  const analiza = async (url, texto) => { const s = await analizaVoz(url); return s && guion(s.pcm, s.hz, texto); };

  function crear(cv, o = {}) {
    const cx = cv.getContext('2d'), quieto = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
    let R = limpia(o.rasgos || leer()), vivo = true, visto = true, raf = 0, W = 0, H = 0, dpr = 1;
    let voz = null, gesto = '', gestoT = 0, esp = null, prox = 1500, parp = -1, mira = { x: 0, y: 0 }, miraT = 0;
    const S = { ab: 0, an: 1, son: 0.35, giro: 0, lad: 0, cab: 0, ceja: 0, ojoI: 1, ojoD: 1, brazo: 0, px: 0, py: 0 };   // lo que se ve (suavizado)
    const M = { nivel: 0, ult: 0, fps: 0, ms: 0, n: 0, t0: 0, sum: 0, lentos: 0, bien: 0 };
    const medir = () => { const r = cv.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1); W = Math.max(60, r.width); H = Math.max(60, r.height); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); };

    function boca(t) {
      if (!voz) return [0, 1];
      if (voz.g && voz.audio) {
        if (voz.audio.ended || (voz.audio.paused && voz.audio.currentTime > 0)) return [0, 1];
        const i = Math.floor((voz.audio.currentTime + 0.03) / PASO), e = voz.g.e[i] || 0, f = VOCAL['aeiou'[voz.g.v[i] || 0]];
        return [Math.min(1, e * 1.5) * f[0], e > 0.05 ? f[1] : 1];
      }
      const vs = voz.vs; if (!vs.length) return [0, 1];         // sin el sonido (voz del navegador): unas 6,5 vocales por segundo
      const s = (t - voz.t0) / 1000 * 6.5, i = Math.floor(s); if (i >= vs.length) return [0, 1];
      const f = VOCAL[vs[i]]; return [Math.sin((s - i) * Math.PI) * f[0], f[1]];
    }

    function avanza(t, dt) {
      const k = (v) => 1 - Math.exp(-dt * v), q = quieto.matches, [ab, an] = boca(t);
      let son = 0.35, giro = 0, lad = 0, cab = 0, ceja = 0, oi = 1, od = 1, brazo = 0, abF = ab, anF = an, px = mira.x, py = mira.y;
      const gt = (t - gestoT) / 1000;
      if (gesto === 'piensa') { px = 0.7; py = -0.8; lad = 0.1; ceja = 0.4; son = 0.1; }
      if (gesto === 'duda') { ceja = 1; lad = -0.14; son = -0.25; }
      if (gesto === 'alegre') { son = 1; ceja = 0.5; }
      if (gesto === 'senala') { brazo = 1; px = 0.5; py = 0.9; giro = 0.25; }
      if (gesto === 'asiente' && !q) cab = Math.sin(gt * 9) * 0.35 * Math.max(0, 1 - gt / 1.4);
      if (!q) { lad += Math.sin(t / 1900) * 0.02; giro += Math.sin(t / 2700) * 0.05; if (voz) cab += Math.sin(t / 210) * 0.05 * (ab + 0.3); }
      if (t > prox) { parp = t; prox = t + 2200 + Math.random() * 3600; }
      if (parp >= 0) { const p = (t - parp) / 150; if (p >= 1) parp = -1; else oi = od = Math.abs(p * 2 - 1); }
      if (t > miraT) { miraT = t + 1400 + Math.random() * 2600; mira = q ? { x: 0, y: 0 } : { x: (Math.random() - 0.5) * 0.7, y: (Math.random() - 0.5) * 0.4 }; }
      if (esp) { giro = esp.giro; lad = esp.ladeo; cab = esp.cabeceo; abF = Math.max(ab, esp.boca); anF = esp.boca > ab ? 1 - esp.boca * 0.25 : an; son = 0.15 + esp.sonrisa; ceja = esp.cejas; oi = 1 - esp.ojoI; od = 1 - esp.ojoD; px = py = 0; }
      S.ab += (abF - S.ab) * k(28); S.an += (anF - S.an) * k(18);
      for (const [n, v, s] of [['son', son, 8], ['giro', giro, 9], ['lad', lad, 9], ['cab', cab, 12], ['ceja', ceja, 9], ['ojoI', oi, 45], ['ojoD', od, 45], ['brazo', brazo, 7], ['px', px, 12], ['py', py, 12]]) S[n] += (v - S[n]) * k(s);
    }

    const elipse = (x, y, a, b, c) => { cx.beginPath(); cx.ellipse(x, y, Math.max(0.1, a), Math.max(0.1, b), 0, 0, Math.PI * 2); cx.fillStyle = c; cx.fill(); };
    function pinta(t) {
      const u = Math.min(W / 200, H / 230) * dpr; cx.setTransform(u, 0, 0, u, cv.width / 2, cv.height - 230 * u); cx.clearRect(-300, -300, 900, 900);
      const piel = RASGOS.piel[R.piel], pelo = RASGOS.colorPelo[R.colorPelo], ropa = RASGOS.ropa[R.ropa], corte = RASGOS.pelo[R.pelo], ex = RASGOS.extra[R.extra];
      const resp = quieto.matches ? 0 : Math.sin(t / 1100) * 1.4, gx = S.giro * 16, gy = S.cab * 14;
      if (M.nivel < 1) elipse(0, 228, 72, 5, 'rgba(0,0,0,.14)');
      cx.save(); cx.translate(0, 105 + resp + gy); cx.rotate(S.lad);      // pelo de detrás
      if (corte === 'largo') { cx.fillStyle = pelo; cx.beginPath(); cx.roundRect(-58, -40, 116, 112, 40); cx.fill(); }
      if (corte === 'mono') elipse(-gx * 0.6, -68, 21, 19, pelo);
      cx.restore();
      cx.fillStyle = piel; cx.fillRect(-13, 145, 26, 30);                  // cuello y cuerpo
      cx.fillStyle = ropa; cx.beginPath(); cx.moveTo(-72, 232); cx.quadraticCurveTo(-70, 172 + resp, -26, 166 + resp); cx.quadraticCurveTo(0, 182 + resp, 26, 166 + resp); cx.quadraticCurveTo(70, 172 + resp, 72, 232); cx.fill();
      cx.save(); cx.translate(0, 105 + resp + gy); cx.rotate(S.lad);
      elipse(-50 + gx * 0.4, 6, 9, 12, piel); elipse(50 + gx * 0.4, 6, 9, 12, piel);
      cx.fillStyle = piel; cx.beginPath(); cx.moveTo(-50, -14); cx.bezierCurveTo(-50, -66, 50, -66, 50, -14); cx.bezierCurveTo(50, 36, 24, 56, 0, 56); cx.bezierCurveTo(-24, 56, -50, 36, -50, -14); cx.fill();
      // pelo de delante
      cx.fillStyle = pelo;
      if (corte === 'rizado') for (let i = 0; i < 9; i++) { const a = Math.PI * (1.02 + i * 0.12); elipse(Math.cos(a) * 47 + gx * 0.3, Math.sin(a) * 46 - 8, 17, 16, pelo); }
      else if (corte === 'panuelo') { cx.fillStyle = ropa; cx.beginPath(); cx.moveTo(-54, 20); cx.bezierCurveTo(-66, -82, 66, -82, 54, 20); cx.lineTo(43, 12); cx.bezierCurveTo(42, -44, -42, -44, -43, 12); cx.fill(); cx.beginPath(); cx.moveTo(-54, 18); cx.quadraticCurveTo(0, 98, 54, 18); cx.lineTo(43, 14); cx.quadraticCurveTo(0, 74, -43, 14); cx.fill(); }
      else if (corte === 'rapado') { cx.globalAlpha = 0.35; cx.beginPath(); cx.moveTo(-49, -22); cx.bezierCurveTo(-46, -66, 46, -66, 49, -22); cx.quadraticCurveTo(0, -44, -49, -22); cx.fill(); cx.globalAlpha = 1; }
      else { cx.beginPath(); cx.moveTo(-53, 2); cx.bezierCurveTo(-60, -74, 60, -74, 53, 2); cx.quadraticCurveTo(46, -26, 22 + gx, -34); cx.quadraticCurveTo(-14 + gx, -20, -42, -24); cx.quadraticCurveTo(-49, -16, -53, 2); cx.fill(); }
      // cara
      for (const [sx, ab] of [[-19, S.ojoI], [19, S.ojoD]]) {
        const x = sx + gx, y = -4 + gy * 0.3;
        elipse(x, y, 9.5, 10.5 * Math.max(0.07, ab), '#fff');
        if (ab > 0.25) { elipse(x + S.px * 3.4 + gx * 0.1, y + S.py * 3.4, 5.2, 5.6 * Math.min(1, ab), RASGOS.ojos[R.ojos]); elipse(x + S.px * 3.4 + 1.8, y + S.py * 3.4 - 2, 1.6, 1.6, '#fff'); }
        cx.strokeStyle = corte === 'rapado' || corte === 'panuelo' ? '#3b2a20' : pelo; cx.lineWidth = 3.4; cx.lineCap = 'round'; cx.beginPath();
        const c = -20 - S.ceja * (sx < 0 || gesto !== 'duda' ? 6 : -1); cx.moveTo(x - 9, c + 1.5); cx.quadraticCurveTo(x, c - 3.5, x + 9, c + 1.5); cx.stroke();
      }
      cx.strokeStyle = 'rgba(0,0,0,.22)'; cx.lineWidth = 2.4; cx.beginPath(); cx.moveTo(gx * 1.25 - 2, 8); cx.quadraticCurveTo(gx * 1.35 + 5, 15, gx * 1.25 - 2, 16); cx.stroke();
      if (M.nivel < 2) { elipse(-29 + gx, 17, 8, 5, 'rgba(226,88,88,.17)'); elipse(29 + gx, 17, 8, 5, 'rgba(226,88,88,.17)'); }
      const by = 32, an = 15 * S.an, ab = S.ab * 13, cu = S.son * 6;       // boca
      cx.beginPath(); cx.moveTo(gx - an, by - cu * 0.4);
      if (ab > 1) {
        cx.quadraticCurveTo(gx, by - ab * 0.35 + cu * 0.3, gx + an, by - cu * 0.4); cx.quadraticCurveTo(gx, by + ab * 1.75 + cu, gx - an, by - cu * 0.4); cx.fillStyle = '#6d1f2b'; cx.fill();
        if (ab > 5) { cx.save(); cx.clip(); elipse(gx, by + ab * 0.95 + 3, an * 0.6, ab * 0.4, '#e27a86'); cx.restore(); }
      } else { cx.quadraticCurveTo(gx, by + cu * 1.5, gx + an, by - cu * 0.4); cx.strokeStyle = '#7c2d36'; cx.lineWidth = 3; cx.stroke(); }
      // gafas, audífono, implante
      if (ex.includes('gafas')) { cx.strokeStyle = '#22252b'; cx.lineWidth = 2.6; for (const sx of [-19, 19]) { cx.beginPath(); cx.roundRect(sx + gx - 14, -17, 28, 25, 9); cx.stroke(); } cx.beginPath(); cx.moveTo(gx - 5, -6); cx.lineTo(gx + 5, -6); cx.moveTo(gx + 33, -7); cx.lineTo(51, -4); cx.moveTo(gx - 33, -7); cx.lineTo(-51, -4); cx.stroke(); }
      if (ex.includes('audifono')) { cx.strokeStyle = '#2563eb'; cx.lineWidth = 5; cx.beginPath(); cx.arc(51 + gx * 0.4, 2, 9, -2.4, 1); cx.stroke(); elipse(47 + gx * 0.4, 11, 3.4, 3.4, '#1e40af'); }
      if (ex === 'implante') { elipse(46, -28, 9, 9, '#374151'); elipse(46, -28, 4, 4, '#9ca3af'); cx.strokeStyle = '#374151'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(49, -20); cx.quadraticCurveTo(60, -6, 53, 6); cx.stroke(); }
      cx.restore();
      if (S.brazo > 0.03) {                                               // el brazo que señala la fuente (abajo)
        const b = S.brazo; cx.lineCap = 'round'; cx.strokeStyle = ropa; cx.lineWidth = 19; cx.beginPath(); cx.moveTo(52, 196); cx.lineTo(52 + 24 * b, 196 - 8 * b); cx.stroke();
        elipse(80 * b + 52 * (1 - b), 190, 9.5, 9, piel); cx.strokeStyle = piel; cx.lineWidth = 6.5; cx.beginPath(); cx.moveTo(80 * b + 52 * (1 - b), 192); cx.lineTo(82 * b + 52 * (1 - b), 192 + 19 * b); cx.stroke();
      }
    }

    const CADA = [0, 30, 64];
    function vuelta(t) {
      raf = 0; if (!vivo || !visto || document.hidden) return;
      raf = requestAnimationFrame(vuelta);
      const activo = voz || esp || gesto || S.ab > 0.02, cada = quieto.matches && !activo ? 200 : Math.max(CADA[M.nivel], activo ? 0 : 30);   // quieto: 30 por segundo bastan
      if (t - M.ult < cada - 2) return;
      const dt = Math.min(0.1, (t - M.ult) / 1000), t0 = performance.now(); M.ult = t;
      avanza(t, dt); pinta(t);
      const ms = performance.now() - t0; M.sum += ms; M.n++;
      if (ms > 9) M.lentos++;
      if (t - M.t0 > 1000) {
        M.fps = Math.round(M.n * 1000 / (t - M.t0)); M.ms = +(M.sum / M.n).toFixed(2);
        if (M.lentos > M.n * 0.4 && M.nivel < 2) { M.nivel++; M.bien = 0; } else if (M.ms < 3 && M.nivel && ++M.bien > 8) { M.nivel--; M.bien = 0; }
        M.n = M.sum = M.lentos = 0; M.t0 = t;
      }
      if (gesto === 'asiente' && t - gestoT > 1500) gesto = '';
      if (voz && voz.fin && t > voz.fin) voz = null;
    }
    const sigue = () => { if (!raf && vivo && visto && !document.hidden) { M.ult = M.t0 = performance.now(); M.n = M.sum = 0; raf = requestAnimationFrame(vuelta); } };
    const ro = window.ResizeObserver ? new ResizeObserver(() => { medir(); pinta(performance.now()); }) : null; if (ro) ro.observe(cv);
    const io = window.IntersectionObserver ? new IntersectionObserver((es) => { visto = es[es.length - 1].isIntersecting; sigue(); }) : null; if (io) io.observe(cv);
    document.addEventListener('visibilitychange', sigue);
    medir(); sigue();
    return {
      rasgos(r) { if (r) R = limpia({ ...R, ...r }); return { ...R }; },
      async voz({ audio = null, url = '', texto = '' } = {}) {
        const vs = vocales(texto), ahora = performance.now(), v = voz = { audio, vs, t0: ahora, g: null, fin: audio ? 0 : ahora + vs.length / 6.5 * 1000 + 400 };
        if (audio && url) { try { const g = await analiza(url, texto); if (voz === v) v.g = g; } catch (e) { /* se queda con el texto */ } }
      },
      callar() { voz = null; },
      gesto(g) { gesto = g || ''; gestoT = performance.now(); },
      espejo(e) { esp = e; },
      medidas: () => ({ fps: M.fps, ms: M.ms, nivel: M.nivel }),
      boca: () => S.ab,
      fin() { vivo = false; if (raf) cancelAnimationFrame(raf); if (ro) ro.disconnect(); if (io) io.disconnect(); document.removeEventListener('visibilitychange', sigue); },
    };
  }

  /** El avatar escucha a Lumi: piensa, habla, duda y señala de dónde sale la respuesta. */
  function conectar(a) {
    let trasVoz = '';
    const L = {
      'lumi:piensa': () => { trasVoz = ''; a.gesto('piensa'); },
      'lumi:respuesta': (e) => { const d = e.detail || {}; if (d.quien === 'michi') { a.gesto(''); return; } a.gesto(d.sinPruebas ? 'duda' : d.fuentes && d.fuentes.length ? 'senala' : 'alegre'); trasVoz = 'fin'; setTimeout(() => { if (!hablando) a.gesto(''); }, 3500); },
      'lumi:voz': (e) => { hablando = true; a.voz(e.detail || {}); },
      'lumi:voz-fin': () => { hablando = false; a.callar(); if (trasVoz) { trasVoz = ''; a.gesto(''); } },
    };
    let hablando = false;
    Object.entries(L).forEach(([k, f]) => window.addEventListener(k, f));
    return () => Object.entries(L).forEach(([k, f]) => window.removeEventListener(k, f));
  }
  window.LumiAvatar = { analizaVoz, crear, conectar, RASGOS, NOMBRES, leer, guardar, guion, vocales };
})();
