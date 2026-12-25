/* Spec 059 · contacto visual con el avatar. La primera vez aprende cómo son tus ojos cuando lo miras (1,5 s); después: mirarlo un momento
 * = te escucha; girar la cara fuera de la pantalla = se calla. Leer la respuesta no cuenta como apartar la vista. */
(() => {
  'use strict';
  function crear({ mira, aparta, aviso }) {
    let ref = [], media = null, desde = 0, fuera = 0, armado = true, callado = false, ini = 0, dicho = ''; const di = (t) => { if (t !== dicho) { dicho = t; aviso(t); } };
    return { paso(r, W, H, t = performance.now()) {
      if (!r.cara || !r.cara.m) { if (!fuera) fuera = t; desde = 0; if (t - fuera > 1500 && !callado && media) { callado = true; aparta(); di('no te veo'); } return; }
      const pose = window.LumiRostro.canoniza(r.cara.m, W, H), f = window.LumiRastreo.rasgos(r.cara.m, W, H, pose), b = r.cara.b, cerr = Math.min(b.eyeBlinkLeft || 0, b.eyeBlinkRight || 0) > 0.5;
      if (!media) { if (!ini) { ini = t; di('mira a tu avatar un momento…'); } if (t - ini > 900 && !cerr) ref.push(f); if (t - ini > 2600 && ref.length >= 8) { media = f.map((_, i) => ref.map((x) => x[i]).sort((a, c) => a - c)[ref.length >> 1]); armado = false; di('listo: aparta la vista y vuelve a mirarlo para hablar'); } return; }
      if (cerr) return; const giro = Math.hypot(f[4] - media[4], f[5] - media[5]), ojo = Math.hypot((f[0] - media[0]) / 0.07, (f[1] - media[1]) / 0.06, (f[4] - media[4]) / 0.16, (f[5] - media[5]) / 0.16);   // girar la cabeza y mover los ojos se compensan solo en parte: por eso cuentan las dos cosas
      if (giro > 0.5) { if (!fuera) fuera = t; if (t - fuera > 700 && !callado) { callado = true; aparta(); di('en silencio'); } } else { fuera = 0; callado = false; }
      if (ojo < 1) { if (!desde) desde = t; if (armado && t - desde > 700) { armado = false; mira(); di('te escucho'); } } else { desde = 0; if (ojo > 1.35) { if (!armado) di('mírame para hablar'); armado = true; } }
    } };
  }
  window.LumiContacto = { crear };
})();
