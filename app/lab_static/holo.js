/* Spec 059 · el holograma del profesor. Emisor (página del espejo) y receptor (móvil del alumno). */
(() => {
  'use strict';
  const K = ['abre', 'sonrisa', 'beso', 'cejas', 'ojoI', 'ojoD', 'yaw', 'pitch', 'roll', 'gx', 'gy'], CADA = 66;
  /** El profesor: 15 posturas por segundo, enviadas de tres en tres. */
  async function emite(r, e, alEstado) {
    const u8 = await window.LumiRostro.empaqueta({ ...e, estilo: { ...r.capas(), fondo: 'nada' } }, 0.72, 512), q = await fetch('/assistant/live/holo/cara', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: u8 }); if (!q.ok) { alEstado(false, q.status === 404 ? 'Primero enciende «En vivo» en el aula.' : 'No he podido enviarlo.'); return null; }
    let cola = [], bytes = 0, t0 = performance.now(), on = true; const kb = (await q.json()).kb; alEstado(true, `Los móviles ven tu holograma. La cara ha pesado ${String(kb).replace('.', ',')} KB y no vuelve a viajar.`);
    const iv = setInterval(async () => { cola.push(r.pose().map((v) => Math.round(v * 100))); if (cola.length < 3) return; const p = cola; cola = []; bytes += p.map((x) => x.join()).join('|').length + 7; try { const x = await fetch('/assistant/live/holo/pose', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ p }) }); if (x.status === 409 && on) para('El holograma se ha apagado.'); } catch (z) { /* un corte suelto no lo apaga */ } }, CADA);
    const para = (m = 'Holograma apagado. Tu cara ya no está en el servidor.') => { if (!on) return; on = false; clearInterval(iv); fetch('/assistant/live/holo', { method: 'DELETE', keepalive: true }).catch(() => {}); alEstado(false, m); }; addEventListener('pagehide', () => para()); return { para, kbs: () => bytes / 1024 / ((performance.now() - t0) / 1000) };
  }
  let ver = null; const calla = () => { if (!ver) return; const v = ver; ver = null; v.es.close(); clearInterval(v.iv); if (v.r) v.r.fin(); v.caja.remove(); const ma = document.querySelector('main'); if (ma) ma.style.paddingRight = ''; };
  /** El alumno: solo si lo ha activado en «Mi perfil». «Ocultar» lo vuelve a apagar. */
  async function mira(pin) {
    if (ver) return; const en = encodeURIComponent(pin), q = await fetch('/assistant/live/holo/cara?pin=' + en, { cache: 'no-store' }); if (!q.ok || ver) return; const e = await window.LumiRostro.desempaqueta(new Uint8Array(await q.arrayBuffer())); if (ver) return;
    const caja = document.createElement('section'), cv = document.createElement('canvas'), b = document.createElement('button'); caja.id = 'holo'; caja.setAttribute('aria-label', 'Holograma del profesor'); caja.style.cssText = 'position:fixed;right:.6rem;top:5rem;width:8.5rem;z-index:17;text-align:center;background:#0c1326;border-radius:.8rem;overflow:hidden'; cv.style.cssText = 'width:100%;height:9.5rem;display:block'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'La cara del profesor, moviéndose'); b.type = 'button'; b.textContent = 'Ocultar'; b.style.cssText = 'width:100%;color:#fff;border-radius:0;border-color:#55607e'; b.onclick = () => { if (window.AulaVivo && window.AulaVivo.holo) window.AulaVivo.holo.pon(false); else calla(); }; caja.append(cv, b); if (innerWidth < 760) { caja.style.width = '6rem'; cv.style.height = '6.6rem'; } document.body.append(caja); const ma = document.querySelector('main'); if (ma && innerWidth < 1000) ma.style.paddingRight = innerWidth < 760 ? '7rem' : '10rem';   // los subtítulos mandan: se apartan, nunca quedan debajo
   
    const r = window.LumiRostro.crear(cv, e, { cursor: false }), cola = [], es = new EventSource('/assistant/live/holo/flujo?pin=' + en); es.onmessage = (m) => { m.data.split('|').forEach((f) => { const n = f.split(','), o = {}; K.forEach((k, i) => { o[k] = (+n[i] || 0) / 100; }); cola.push(o); }); while (cola.length > 9) cola.shift(); }; es.addEventListener('fin', calla); ver = { caja, es, r, iv: setInterval(() => { const o = cola.shift(); if (o) r.fija(o); }, CADA) };
  }
  window.LumiHolo = { emite, mira, calla, K };
})();
