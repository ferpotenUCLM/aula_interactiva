/* Spec 057 · El sonido con forma, para quien no oye: tamaño = volumen, altura y color = tono, pinchos = ruido (una voz es
 * redonda; una palmada, una estrella). Se analiza aquí y no se graba nada. */
(() => {
  'use strict';
  /** Tono en Hz por autocorrelación (70–500 Hz); 0 si no hay. Pura. */
  function tono(x, hz) {
    const N = x.length, a = Math.floor(hz / 500), b = Math.min(N >> 1, Math.floor(hz / 70)); let e = 0; for (let i = 0; i < N >> 1; i++) e += x[i] * x[i];
    if (e < 1e-4) return 0;
    let mejor = 0, lag = 0; const r = [];
    for (let l = a; l <= b; l++) { let s = 0, f = 0; for (let i = 0; i < N >> 1; i++) { s += x[i] * x[i + l]; f += x[i + l] * x[i + l]; } r[l] = s / Math.sqrt(e * f + 1e-9); if (r[l] > mejor) { mejor = r[l]; lag = l; } }
    if (mejor < 0.55) return 0;
    for (let l = a + 1; l < lag; l++) if (r[l] > mejor * 0.92 && r[l] >= r[l - 1] && r[l] >= (r[l + 1] || 0)) { lag = l; break; }   // el primer pico, no el doble
    return hz / lag;
  }
  function rasgos(x, hz) {
    let e = 0, c = 0, pico = 0; for (let i = 0; i < x.length; i++) { e += x[i] * x[i]; pico = Math.max(pico, Math.abs(x[i])); if (i && (x[i] > 0) !== (x[i - 1] > 0)) c++; }
    const rms = Math.sqrt(e / x.length), vol = Math.max(0, Math.min(1, (20 * Math.log10(rms + 1e-6) + 55) / 45));
    return { vol, pico, ruido: Math.min(1, c / x.length * 4), tono: vol > 0.12 ? tono(x, hz) : 0 };
  }
  /** Qué se oye, en palabras. Solo tres cosas que se distinguen bien; sin adornos. */
  function nombra(r, antes) {
    if (r.vol < 0.12) return 'silencio';
    if (r.pico > 0.5 && r.vol - antes > 0.35) return 'golpe';
    return r.tono ? 'voz' : 'ruido';
  }
  const TXT = { silencio: 'Silencio', golpe: '💥 Golpe o palmada', voz: '🗣️ Voz', ruido: '🌫️ Ruido' };
  function crear(cv, { alCambio }) {
    let ctx = null, an = null, stream = null, raf = 0, ant = 0, ult = '', ultT = 0, x = null, s = { v: 0, r: 0, h: 0.5 }; const cola = [];
    const cx = cv.getContext('2d'), quieto = matchMedia('(prefers-reduced-motion: reduce)');
    function vuelta(t) {
      if (!an) return; raf = requestAnimationFrame(vuelta);
      if (t - (vuelta.t || 0) < 30) return; vuelta.t = t;
      an.getFloatTimeDomainData(x); const r = rasgos(x, ctx.sampleRate); let q = nombra(r, ant); ant = ant * 0.7 + r.vol * 0.3;
      if (q === 'golpe') ultT = t + 900; else if (ult === 'golpe' && t < ultT) q = 'golpe';
      if (q !== ult && (q === 'golpe' || t > ultT)) { ult = q; if (q !== 'golpe') ultT = t + 350; alCambio(q, TXT[q], r); }
      s.v += (r.vol - s.v) * 0.35; s.r += ((r.tono ? 0 : r.ruido) - s.r) * 0.3; if (r.tono) s.h += (Math.min(1, Math.max(0, Math.log2(r.tono / 80) / 2.2)) - s.h) * 0.25;
      cola.push({ v: s.v, h: s.h, r: s.r }); if (cola.length > 90) cola.shift();
      const dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = W * dpr; cv.height = H * dpr; }
      cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
      cola.forEach((c, i) => { const w = W * 0.7 / 90, y = H * (0.85 - c.h * 0.7), a = c.v * H * 0.18 + 1; cx.fillStyle = `hsla(${260 - c.h * 230},70%,55%,${0.2 + 0.6 * i / 90})`; cx.fillRect(i * w, y - a, w + 0.5, a * 2); });
      const X = W * 0.83, Y = H * (0.85 - s.h * 0.7), R = 10 + s.v * Math.min(W * 0.14, H * 0.3); cx.beginPath();
      for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2, d = R * (1 + (i % 2 ? 0.75 : -0.1) * s.r + (quieto.matches ? 0 : 0.03 * Math.sin(a * 3 + t / 200))); cx[i ? 'lineTo' : 'moveTo'](X + Math.cos(a) * d, Y + Math.sin(a) * d); }
      cx.closePath(); cx.fillStyle = `hsl(${260 - s.h * 230},70%,55%)`; cx.fill();
    }
    return {
      async encender() {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
        ctx = new (window.AudioContext || window.webkitAudioContext)(); an = ctx.createAnalyser(); an.fftSize = 2048; x = new Float32Array(2048);
        ctx.createMediaStreamSource(stream).connect(an); await ctx.resume(); raf = requestAnimationFrame(vuelta);
      },
      apagar() { cancelAnimationFrame(raf); if (stream) stream.getTracks().forEach((t) => t.stop()); if (ctx) ctx.close(); ctx = an = stream = null; ult = ''; cola.length = 0; cx.clearRect(0, 0, cv.width, cv.height); },
      encendido: () => !!an,
    };
  }
  window.LumiSonidoForma = { crear, tono, rasgos, nombra };
})();
