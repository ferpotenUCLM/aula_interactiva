/* Respaldo de voz sin internet (spec 014). Solo se usa cuando el reconocimiento de voz del navegador falla
   (sin conexión: error «network»), el navegador no lo tiene (Firefox…) o la voz del sistema no tiene español.
   Graba en este ordenador, corta por silencios y pide el texto al servidor local: Vosk para órdenes (rápido) o
   Whisper, una red neuronal pequeña y gratuita, para dictar (más fiel). Nada sale del ordenador. */
(() => {
  'use strict';
  let ready = null;
  async function status() {
    if (!ready) ready = fetch('/assistant/offline').then((r) => (r.ok ? r.json() : { ready: {} })).catch(() => ({ ready: {} }));
    return (await ready).ready || {};
  }
  function wav16(chunks, rate) {
    const n = chunks.reduce((a, c) => a + c.length, 0);
    const ab = new ArrayBuffer(44 + n * 2); const v = new DataView(ab);
    const w = (o, s) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
    v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, n * 2, true);
    let o = 44; for (const c of chunks) for (let i = 0; i < c.length; i++, o += 2) { const s = Math.max(-1, Math.min(1, c[i])); v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7FFF, true); }
    return new Blob([ab], { type: 'audio/wav' });
  }
  /* calidad «rapida» (Vosk, ~0,6 s: órdenes) o «alta» (Whisper con el vocabulario de la clase, ~2-3 s: dictado) */
  async function recognize(blob, calidad = 'rapida') {
    const fd = new FormData(); fd.append('wav', blob, 'orden.wav');
    const r = await fetch('/assistant/offline/stt?calidad=' + (calidad === 'alta' ? 'alta' : 'rapida'), { method: 'POST', body: fd });
    if (!r.ok) throw new Error('stt ' + r.status);
    return (await r.json()).text || '';
  }
  /* A 16 kHz (lo que esperan Vosk y Whisper), promediando para no meter ruido de aliasing. */
  function a16k(x, rate) {
    if (rate === 16000) return x;
    const k = rate / 16000, n = Math.floor(x.length / k), out = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = Math.floor(i * k), b = Math.min(x.length, Math.max(a + 1, Math.floor((i + 1) * k))); let s = 0; for (let j = a; j < b; j++) s += x[j]; out[i] = s / (b - a); }
    return out;
  }
  /* Escucha continua: llama a onText(frase) cada vez que detecta una frase seguida de silencio. Devuelve stop().
     El contexto de audio va a la frecuencia del micrófono (Firefox no deja mezclar frecuencias) y se baja a 16 kHz aquí. */
  /* Spec 052: el micrófono elegido en /microfono (si ya no existe o falla, el predeterminado). */
  async function abrirMicro() {
    const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    let id = ''; try { id = localStorage.getItem('lumiMicro') || ''; } catch (e) { /* */ }
    if (id) { try { return await navigator.mediaDevices.getUserMedia({ audio: { ...audio, deviceId: { exact: id } } }); } catch (e) { if (/NotAllowed/.test(e.name)) throw e; } }
    return navigator.mediaDevices.getUserMedia({ audio });
  }
  /* Lo que de verdad llega al oído local (LumiVida.oido() lo enseña): si pico se queda en ~0, el micrófono no graba. */
  const diag = { micro: '', pico: 0, picoT: 0, frases: 0, ultimo: '' };
  async function continuous(onText, opts = {}) {
    const stream = await abrirMicro();
    try { diag.micro = stream.getAudioTracks()[0].label; } catch (e) { /* */ }
    let ctx;
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { stream.getTracks().forEach((t) => t.stop()); throw e; }
    if (ctx.state === 'suspended') { try { await ctx.resume(); } catch (e) { /* se reanuda con el primer toque */ } }
    const src = ctx.createMediaStreamSource(stream);
    const proc = ctx.createScriptProcessor(4096, 1, 1);
    const rate = 16000, nativa = ctx.sampleRate; let buf = [], talking = false, quiet = 0, floor = 0.01, stopped = false;
    const maxLen = (opts.maxSeconds || 6) * rate, calidad = opts.calidad || 'rapida';
    proc.onaudioprocess = (e) => {
      if (stopped) return;
      const x = a16k(new Float32Array(e.inputBuffer.getChannelData(0)), nativa);
      let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i];
      const rms = Math.sqrt(s / x.length);
      if (rms > diag.pico || performance.now() - diag.picoT > 10000) { diag.pico = rms; diag.picoT = performance.now(); }
      if (!talking) floor = floor * 0.95 + rms * 0.05;
      const loud = rms > Math.max(0.006, floor * 2.5);        // spec 052: antes 0,015 (−36 dB): un micro flojo nunca llegaba
      if (loud) { talking = true; quiet = 0; }
      if (talking) { buf.push(x); if (!loud) quiet += x.length; }
      const len = buf.reduce((a, c) => a + c.length, 0);
      if (talking && (quiet > rate * 0.7 || len > maxLen)) {
        const chunks = buf; buf = []; talking = false; quiet = 0;
        if (len > rate * 0.4) { diag.frases += 1; recognize(wav16(chunks, rate), calidad).then((t) => { diag.ultimo = t; if (t && !stopped) onText(t); }).catch(() => {}); }
      }
    };
    src.connect(proc); proc.connect(ctx.destination);
    return () => { stopped = true; try { proc.disconnect(); src.disconnect(); ctx.close(); } catch (e) { /* nada */ } stream.getTracks().forEach((t) => t.stop()); };
  }
  /* Una sola frase (para responder a Lumi): resuelve con el texto o '' si no se oye nada en maxMs. */
  function once(maxMs = 7000, calidad = 'rapida') {
    return new Promise(async (res) => {
      // con calidad alta, el reconocimiento tarda unos segundos más: se le da ese margen además de la escucha
      let stop = null, fin = false; const acaba = (txt) => { if (fin) return; fin = true; clearTimeout(t); if (stop) stop(); res(txt); };
      const t = setTimeout(() => acaba(''), maxMs + (calidad === 'alta' ? 6000 : 2000));
      try { stop = await continuous((txt) => acaba(txt), { maxSeconds: 6, calidad }); if (fin) stop(); }
      catch (e) { acaba(''); }
    });
  }
  /* Voz de respaldo (Piper) cuando el navegador no tiene voz en español. */
  async function speak(text) {
    const r = await fetch('/assistant/offline/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: String(text).slice(0, 3000) }) });
    if (!r.ok) throw new Error('tts ' + r.status);
    const url = URL.createObjectURL(await r.blob()); const a = new Audio(url);
    await new Promise((ok) => { a.onended = a.onerror = () => { URL.revokeObjectURL(url); ok(); }; a.play().catch(ok); });
  }
  const diagnostico = () => ({ micro: diag.micro, picoDb: diag.pico > 0 ? Math.round(20 * Math.log10(diag.pico)) : -120, frasesEnviadas: diag.frases, ultimoTexto: diag.ultimo });
  window.AulaVozLocal = { status, continuous, once, speak, diagnostico };
})();
