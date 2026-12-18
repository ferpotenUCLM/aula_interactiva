/* Vida de Lumi (spec 021) · reloj del juego y bucle único de animación.
 * Un día dura 4 minutos (1 hora del juego = 10 s). El reloj se pausa con la pestaña oculta y, solo en depuración,
 * se puede acelerar. LV.frame(fn) registra una función por fotograma: hay UN solo requestAnimationFrame para todo. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.crearReloj) return;

  const subs = new Set();
  let rafOn = false, ultimo = 0, hueco = 0;
  /** Reloj de las animaciones: como performance.now(), pero se para mientras el navegador no dibuja (pestaña oculta,
   *  ventana minimizada…). Así, al volver, nada termina de golpe ni «corre» para ponerse al día. */
  const tic = () => {                                           // cualquiera que pregunte la hora descuenta el parón
    const real = performance.now();
    if (ultimo && real - ultimo > 250) hueco += real - ultimo - 250;  // parón: cuenta como mucho 250 ms (ni teletransporte ni congelado)
    ultimo = real;
    return real - hueco;                                         // nunca va hacia atrás
  };
  LV.ahora = tic;
  function loop() {
    const now = tic();
    subs.forEach((f) => { let r; try { r = f(now); } catch (e) { console.error('[Lumi]', e); r = false; } if (r === false) subs.delete(f); });
    if (subs.size) requestAnimationFrame(loop); else rafOn = false;
  }
  /** Registra fn(now) por fotograma; si devuelve false se da de baja. Devuelve la función para darla de baja. */
  LV.frame = (fn) => { subs.add(fn); if (!rafOn) { rafOn = true; requestAnimationFrame(loop); } return () => subs.delete(fn); };

  /** Inyecta CSS una sola vez por id. */
  LV.css = (id, text) => {
    if (document.getElementById(id)) return;
    const st = document.createElement('style'); st.id = id; st.textContent = text; document.head.append(st);
  };

  LV.FRANJAS = [[0, 'madrugada'], [6, 'amanecer'], [8, 'desayuno'], [10, 'mañana'], [13, 'comida'], [15, 'tarde'], [19, 'atardecer'], [21, 'noche']];
  LV.franjaDe = (h) => { let f = 'madrugada'; for (const [h0, n] of LV.FRANJAS) if (h >= h0) f = n; return f; };
  /** Luz del día 0 (noche cerrada) … 1 (pleno día) para una fracción del día (0 = medianoche, 0.5 = mediodía). */
  LV.luzDia = (f) => Math.max(0, Math.min(1, 0.5 - 0.5 * Math.cos(2 * Math.PI * f) * 1.25));
  LV.esNoche = (hora) => LV.luzDia(hora / 24) < 0.3;
  LV.hhmm = (hora) => { const m = Math.floor(hora * 60) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };

  LV.crearReloj = ({ diaMs = 240000, inicio = 0.30 } = {}) => {
    let t = inicio * diaMs, last = performance.now(), vel = 1, pausa = false;
    const motivos = new Set();                                   // pestaña oculta, chat abierto…
    const R = {
      diaMs,
      /** Avanza con el tiempo real; devuelve las horas del juego transcurridas. */
      avanzar() {
        const now = performance.now();
        const dt = Math.max(0, Math.min(1000, now - last)) * (pausa ? 0 : vel);
        last = now; t += dt;
        return (dt / diaMs) * 24;
      },
      frac: () => (t / diaMs) % 1,
      hora: () => ((t / diaMs) % 1) * 24,
      dia: () => Math.floor(t / diaMs),
      franja: () => LV.franjaDe(R.hora()),
      luz: () => LV.luzDia(R.frac()),
      noche: () => LV.luzDia(R.frac()) < 0.3,
      hhmm: () => LV.hhmm(R.hora()),
      vel: (v) => (v == null ? vel : (vel = v)),
      pausar: (p, motivo = 'manual') => { if (p) motivos.add(motivo); else motivos.delete(motivo); pausa = motivos.size > 0; last = performance.now(); },
      pausado: () => pausa,
      pausadoPor: (m) => motivos.has(m),
      saltar: (horas) => { t += (horas / 24) * diaMs; },
    };
    document.addEventListener('visibilitychange', () => R.pausar(document.hidden, 'oculta'));
    return R;
  };
})();
