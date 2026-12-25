/* Spec 058 · El panel del sótano: lo que gasta la app ahora mismo, medido (nada inventado: lo que no se puede medir, no sale). */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id), num = (x, d = 0) => Number(x).toLocaleString('es-ES', { maximumFractionDigits: d });
  let fps = 0, n = 0, t0 = performance.now(), cpuAnt = null;
  const cuenta = (t) => { n++; if (t - t0 > 1000) { fps = Math.round(n * 1000 / (t - t0)); n = 0; t0 = t; } requestAnimationFrame(cuenta); }; requestAnimationFrame(cuenta);
  function tarjetas(xs) { $('tar').replaceChildren(...xs.filter((x) => x[1] != null).map(([t, v, s]) => { const d = document.createElement('div'), a = document.createElement('div'), b = document.createElement('div'), c = document.createElement('div'); d.className = 'caja'; a.textContent = t; b.className = 'num'; b.textContent = v; c.className = 'meta'; c.textContent = s || ''; d.append(a, b, c); return d; })); }
  async function mira() {
    if (document.hidden) return; let d; try { const r = await fetch('/assistant/lab/rendimiento'); if (!r.ok) throw 0; d = await r.json(); } catch (e) { $('msg').textContent = 'El servidor no contesta ahora.'; return; }
    $('msg').textContent = ''; let cpu = null; if (cpuAnt && d.marcha_s > cpuAnt[1]) cpu = Math.max(0, (d.cpu_s - cpuAnt[0]) / (d.marcha_s - cpuAnt[1]) * 100 / (d.nucleos || 1)); cpuAnt = [d.cpu_s, d.marcha_s];
    const h = performance.memory && performance.memory.usedJSHeapSize;
    tarjetas([['Memoria del servidor', d.memoria_mb == null ? null : num(d.memoria_mb) + ' MB', 'con los modelos que estén cargados'], ['Procesador', cpu == null ? '…' : num(cpu, 1) + ' %', `de los ${d.nucleos} hilos del equipo`], ['Fluidez de esta página', fps ? fps + ' fps' : '…', 'imágenes por segundo'], ['Memoria de esta página', h ? num(h / 1048576) + ' MB' : null, 'según el navegador'],
      ['Todo el programa de Lumi', d.paquete_kb ? num(d.paquete_kb) + ' KB' : null, 'lo que baja el navegador, comprimido'], ['El avatar entero', num(d.avatar_kb, 1) + ' KB', 'dibujado por código, sin imágenes'], ['Gasto', '0 €', 'solo programas libres y planes gratuitos']]);
    $('rutas').replaceChildren(...d.rutas.map((r) => { const tr = document.createElement('tr'); [r.ruta, num(r.n), num(r.p50_ms, 1), num(r.p95_ms, 1)].forEach((v, i) => { const c = document.createElement('td'); if (i) c.className = 'n'; c.textContent = v; tr.append(c); }); return tr; }));
  }
  $('medir').onclick = async () => { $('medir').disabled = true; $('res').textContent = 'Midiendo…'; try { const d = await fetch('/assistant/lab/medir', { method: 'POST' }).then((r) => r.json()); const m = [...d.ms].sort((a, b) => a - b); $('res').textContent = m.length ? `Buscar entre ${num(d.fragmentos)} fragmentos de tus clases: ${num(m[2], 1)} ms lo normal (de ${num(m[0], 1)} a ${num(m[4], 1)}).` : 'Todavía no hay clases guardadas en las que buscar.'; } catch (e) { $('res').textContent = 'No he podido medir.'; } $('medir').disabled = false; };
  mira(); setInterval(mira, 3000);
})();
