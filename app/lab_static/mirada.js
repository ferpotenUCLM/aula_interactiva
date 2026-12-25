/* Spec 059 · Michi caza tu mirada: la calibración es Michi corriendo; el juego, sostener la mirada en cada pez. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id), M = window.LumiMando, di = (t) => { $('msg').textContent = t; }; let quita = null;
  async function calibra() { di('Preparando la cámara…'); const r = await M.calibra({ cara: '🐱', aviso: 'Michi va a correr por la pantalla. Síguelo solo con los ojos.' }); if (r) di(`Ya sé cómo miras. Error medido: unos ${String(r.cm).replace('.', ',')} cm (${r.px} píxeles).`); else if (!M.estado().on) di('Sin cámara no puedo aprender tu mirada. Con el ratón también puedes cazar: pasa por encima de los peces.'); return r; }
  $('cal').onclick = calibra;
  $('jugar').onclick = async () => {
    if (quita) { quita(); return; } if (!M.estado().cal) await calibra(); else if (!M.estado().on) await M.modo('ojos', true);
    const mar = $('mar'), pez = $('pez'), ojo = $('ojo'); mar.hidden = false; mar.scrollIntoView({ block: 'center' }); let n = 0, t0 = performance.now(), dentro = 0, ant = 0, p = null, err = [], fin = t0 + 45000; const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const nuevo = () => { p = [0.12 + Math.random() * 0.76, 0.18 + Math.random() * 0.68, Math.random() * 6.28]; dentro = 0; };
    const paso = (x, y, t) => { const r = mar.getBoundingClientRect(), a = calma ? 0 : (t - t0) / 1400 + p[2], px = r.left + r.width * p[0] + Math.cos(a) * 26, py = r.top + r.height * p[1] + Math.sin(a) * 18, rad = Math.max(110, Math.min(200, (M.estado().cal || { px: 60 }).px * 1.5)), d = Math.hypot(x - px, y - py), dt = Math.min(200, t - (ant || t)); ant = t; dentro = d < rad ? dentro + dt : Math.max(0, dentro - dt * 0.7); if (d < rad * 1.5) err.push(d); pez.style.transform = `translate(${px - r.left}px,${py - r.top}px)`; pez.style.setProperty('--q', Math.min(100, dentro / 7)); ojo.style.transform = `translate(${x - r.left}px,${y - r.top}px)`; if (dentro > 700) { n++; nuevo(); } $('cuenta').textContent = `Peces: ${n} · quedan ${Math.max(0, Math.ceil((fin - t) / 1000))} s`; if (t > fin) quita(); };
    nuevo(); let cx = innerWidth / 2, cy = innerHeight / 2; const mv = (e) => { if (e.isTrusted) { cx = e.clientX; cy = e.clientY; } }, sinCam = !M.estado().on; if (sinCam) addEventListener('pointermove', mv); const off = M.escucha((q) => paso(q.x, q.y, q.t)), iv = sinCam ? setInterval(() => paso(cx, cy, performance.now()), 50) : 0; $('jugar').textContent = 'Parar';
    quita = () => { off(); clearInterval(iv); removeEventListener('pointermove', mv); quita = null; mar.hidden = true; $('jugar').textContent = 'Cazar peces con los ojos'; di(`Has cazado ${n} ${n === 1 ? 'pez' : 'peces'}. ${n > 7 ? 'Michi quiere ser tu socio.' : 'Michi dice que él ya ha cenado.'}`); };
  };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && quita) quita(); });
})();
