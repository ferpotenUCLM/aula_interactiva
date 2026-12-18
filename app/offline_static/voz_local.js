/* Respaldo de voz sin internet (spec 014). Solo se usa cuando el reconocimiento de voz del navegador falla
   (sin conexión: error «network») o la voz del sistema no tiene español. Graba en este ordenador, corta por
   silencios y pide el texto al servidor local (Vosk). Nada sale del ordenador. */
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
  async function recognize(blob) {
    const fd = new FormData(); fd.append('wav', blob, 'orden.wav');
    const r = await fetch('/assistant/offline/stt', { method: 'POST', body: fd });
    if (!r.ok) throw new Error('stt ' + r.status);
    return (await r.json()).text || '';
  }
  /* Escucha continua: llama a onText(frase) cada vez que detecta una frase seguida de silencio. Devuelve stop(). */
  async function continuous(onText, opts = {}) {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
    const src = ctx.createMediaStreamSource(stream);
    const proc = ctx.createScriptProcessor(4096, 1, 1);
    const rate = ctx.sampleRate; let buf = [], talking = false, quiet = 0, floor = 0.01, stopped = false;
    const maxLen = (opts.maxSeconds || 6) * rate;
    proc.onaudioprocess = (e) => {
      if (stopped) return;
      const x = new Float32Array(e.inputBuffer.getChannelData(0));
      let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i];
      const rms = Math.sqrt(s / x.length);
      if (!talking) floor = floor * 0.95 + rms * 0.05;
      const loud = rms > Math.max(0.015, floor * 2.5);
      if (loud) { talking = true; quiet = 0; }
      if (talking) { buf.push(x); if (!loud) quiet += x.length; }
      const len = buf.reduce((a, c) => a + c.length, 0);
      if (talking && (quiet > rate * 0.7 || len > maxLen)) {
        const chunks = buf; buf = []; talking = false; quiet = 0;
        if (len > rate * 0.4) recognize(wav16(chunks, rate)).then((t) => { if (t && !stopped) onText(t); }).catch(() => {});
      }
    };
    src.connect(proc); proc.connect(ctx.destination);
    return () => { stopped = true; try { proc.disconnect(); src.disconnect(); ctx.close(); } catch (e) { /* nada */ } stream.getTracks().forEach((t) => t.stop()); };
  }
  /* Una sola frase (para responder a Lumi): resuelve con el texto o '' si no se oye nada en maxMs. */
  function once(maxMs = 7000) {
    return new Promise(async (res) => {
      let stop = null; const t = setTimeout(() => { if (stop) stop(); res(''); }, maxMs);
      try { stop = await continuous((txt) => { clearTimeout(t); stop(); res(txt); }, { maxSeconds: 6 }); }
      catch (e) { clearTimeout(t); res(''); }
    });
  }
  /* Voz de respaldo (Piper) cuando el navegador no tiene voz en español. */
  async function speak(text) {
    const r = await fetch('/assistant/offline/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: String(text).slice(0, 3000) }) });
    if (!r.ok) throw new Error('tts ' + r.status);
    const url = URL.createObjectURL(await r.blob()); const a = new Audio(url);
    await new Promise((ok) => { a.onended = a.onerror = () => { URL.revokeObjectURL(url); ok(); }; a.play().catch(ok); });
  }
  window.AulaVozLocal = { status, continuous, once, speak };
})();
