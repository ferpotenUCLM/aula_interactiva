/* Spec 060 · decir que sí o que no con la cabeza, sonreír o levantar las cejas. Son movimientos que cualquiera ve: aquí no se
 * deduce cómo te sientes. Cada gesto avisa una vez y tarda en volver a contar; no se guarda nada.
 *   const g = LumiGestos.crear((gesto) => …); g.paso({ yaw, pitch }, expresiones, ms)   → 'si' | 'no' | 'sonrie' | 'cejas' */
(() => {
  'use strict';
  const NOM = { si: 'has asentido', no: 'has negado', sonrie: 'has sonreído', cejas: 'has levantado las cejas' };
  /** Vaivén de un eje: cuenta los cambios de sentido con recorrido suficiente en poco más de un segundo. */
  function vaiven(min) {
    let ex = null, dir = 0, giros = []; return { cero() { ex = null; dir = 0; giros = []; }, paso(x, t) {
      if (ex === null) { ex = { x, t }; return 0; } const d = x - ex.x;
      if (!dir) { if (Math.abs(d) > min) { dir = Math.sign(d); giros.push({ t, a: Math.abs(d) }); ex = { x, t }; } } else if (d * dir > 0) ex = { x, t }; else if (-d * dir > min) { dir = -dir; giros.push({ t, a: Math.abs(d) }); ex = { x, t }; }
      if (giros.length && t - ex.t > 900) { dir = 0; ex = { x, t }; } giros = giros.filter((g) => t - g.t < 1900); return giros.length >= 3 ? giros.reduce((s, g) => s + g.a, 0) / giros.length : 0;
    } };
  }
  /** Una expresión mantenida, contada desde tu cara de reposo. */
  function mantenida(alto, bajo, ms) { let b = null, n = 0, desde = 0, armada = true; return (v, t) => { if (b === null) b = v; if (n < 25) { b = (b * n + v) / (n + 1); n++; return false; } const d = (v - b) / Math.max(0.4, 1 - b); if (d < 0.12) b += (v - b) * 0.01; if (d < bajo) { armada = true; desde = 0; return false; } if (d < alto) { desde = 0; return false; } if (!desde) desde = t; if (armada && t - desde > ms) { armada = false; return true; } return false; }; }
  function crear(al) {
    const p = vaiven(0.075), y = vaiven(0.11), so = mantenida(0.35, 0.15, 450), ce = mantenida(0.32, 0.14, 550); let calla = 0, ult = 0;
    return { paso(c, b, t) {
      if (t - ult > 700) { p.cero(); y.cero(); } ult = t; const ap = p.paso(c.pitch, t), ay = y.paso(c.yaw, t), s = so(((b.mouthSmileLeft || 0) + (b.mouthSmileRight || 0)) / 2, t), k = ce(b.browInnerUp || 0, t);
      if (t < calla) { p.cero(); y.cero(); return ''; } let g = ''; /* lo que se mueve justo después no cuenta */ if (ap && ap > ay * 0.9) g = 'si'; else if (ay && ay > ap * 1.1) g = 'no'; else if (s) g = 'sonrie'; else if (k) g = 'cejas';
      if (g) { calla = t + (g === 'si' || g === 'no' ? 1800 : 900); p.cero(); y.cero(); al(g); } return g;
    } };
  }
  window.LumiGestos = { crear, NOM };
})();
