/* Spec 057 · Señales: la mano levantada ante la cámara cuenta como una pregunta, y los pulgares son un termómetro rápido. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  /** Decide si un gesto se ha mantenido el tiempo justo y no lo repite hasta que bajas la mano. Pura. */
  function sostiene(ms = 1000, suelta = 700) {
    let g = null, t0 = 0, hecho = false, visto = -1e9;
    return (gesto, t) => {
      if (gesto) { visto = t; if (gesto !== g) { g = gesto; t0 = t; hecho = false; } } else if (t - visto > suelta) { g = null; hecho = false; }
      if (g && gesto === g && !hecho && t - t0 >= ms) { hecho = true; return g; }
      return null;
    };
  }
  window.LumiSenales = { sostiene };
  if (!$('camara')) return;
  const N = { mano: 0, si: 0, no: 0 }, manos = [sostiene(), sostiene()];
  const pinta = () => { $('nmano').textContent = N.mano; $('nsi').textContent = N.si; $('nno').textContent = N.no; };
  async function anota(g) {
    if (g === 'Open_Palm') {
      let r = null; try { r = await fetch('/assistant/aula/mano', { method: 'POST' }).then((x) => (x.ok ? x.json() : null)); } catch (e) { /* */ }
      if (r && r.repetida) return;                              // la misma mano, seguramente
      N.mano++; $('msg').textContent = r ? '✋ Mano levantada. Está en las preguntas del Aula.' : '✋ Mano levantada (no he podido apuntarla en el Aula).';
    } else if (g === 'Thumb_Up') { N.si++; $('msg').textContent = '👍 Alguien lo entiende.'; } else { N.no++; $('msg').textContent = '👎 Alguien no lo entiende.'; }
    pinta();
  }
  const cam = window.LumiEspejo.crear({ tareas: ['gestos'],
    alResultado: (m) => { const t = performance.now(), gs = (m.gesto || []).map((g) => (g && g.s > 0.6 && ['Open_Palm', 'Thumb_Up', 'Thumb_Down'].includes(g.n) ? g.n : null)); manos.forEach((f, i) => { const r = f(gs[i] || null, t); if (r) anota(r); }); $('ve').textContent = m.manos.length ? `Veo ${m.manos.length === 1 ? 'una mano' : m.manos.length + ' manos'}` : 'No veo ninguna mano'; },
    alEstado: (on, txt) => { $('camara').setAttribute('aria-pressed', on); $('camara').textContent = on ? 'Apagar la cámara' : '📷 Encender la cámara'; $('avisoc').hidden = !on; $('msg').textContent = txt; if (!on) $('ve').textContent = ''; } });
  $('camara').onclick = () => (cam.encendida() ? cam.apagar() : cam.encender());
  $('cero').onclick = () => { N.mano = N.si = N.no = 0; pinta(); $('msg').textContent = 'Contadores a cero.'; };
  const son = window.LumiSonidoForma.crear($('forma'), { alCambio: (q, txt) => { $('oye').textContent = txt; } });
  const mic = (on, txt) => { $('micro').setAttribute('aria-pressed', on); $('micro').textContent = on ? 'Apagar el micrófono' : '🎤 Encender el micrófono'; $('avisom').hidden = !on; $('msgs').textContent = txt; if (!on) $('oye').textContent = ''; };
  $('micro').onclick = async () => {
    if (son.encendido()) { son.apagar(); mic(false, 'Micrófono apagado.'); return; }
    try { await son.encender(); mic(true, 'Escuchando. No se graba nada.'); } catch (e) { son.apagar(); mic(false, 'No puedo usar el micrófono.'); }
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden && son.encendido()) { son.apagar(); mic(false, 'Micrófono apagado: has cambiado de pestaña.'); } });
  try { new BroadcastChannel('aula-voz').onmessage = (e) => { const d = e.data || {}; $('quien').textContent = d.who ? `Habla: ${d.who}` : ''; $('dice').textContent = d.text || ''; }; } catch (e) { /* */ }
})();
