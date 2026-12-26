/* Spec 056/057 · la cámara para el avatar y las señales. Usa el mismo hilo de visión que los juegos (/juegos/vision.js):
 * todo se calcula en este ordenador y ninguna imagen se guarda ni se envía. Se apaga al salir o al ocultar la página. */
(() => {
  'use strict';
  function crear({ tareas, alResultado, alEstado, malla = false, ancho = 640, foto = false, cada = 0 }) {
    let aristas = null; const copia = foto ? document.createElement('canvas') : null;
    let stream = null, video = null, w = null, on = false, vuelo = false, tVuelo = 0, vez = 0, marcha = null, corta = null;
    const apagar = (msg = 'Cámara apagada.') => {
      const estaba = on || stream || marcha; on = false; vez++; marcha = null;      // también si aún se estaba preparando
      if (corta) { corta({ t: 'error', msg: '' }); corta = null; }
      if (stream) stream.getTracks().forEach((t) => t.stop());
      if (w) { try { w.postMessage({ t: 'cerrar' }); w.terminate(); } catch (e) { /* */ } }
      stream = video = w = null; vuelo = false; if (estaba) alEstado(false, msg);
    };
    const encender = () => { if (on) return Promise.resolve(true); if (!marcha) { const p = prepara(++vez).finally(() => { if (marcha === p) marcha = null; }); marcha = p; } return marcha; };
    /** `mi`: si cambia, es que la has apagado (o has cambiado de pestaña) mientras se preparaba, y no se enciende. */
    async function prepara(mi) {
      alEstado(false, 'Preparando la cámara…', true);
      try {
        const est = await fetch('/juegos/estado').then((r) => r.json()).catch(() => null); if (mi !== vez) return false;
        if (!est || !est.mediapipe) { alEstado(false, 'Faltan los modelos de la cámara (son los mismos que usa la sala de juegos).'); return false; }
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { alEstado(false, 'Este navegador no deja usar la cámara aquí.'); return false; }
        const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: ancho }, height: { ideal: Math.round(ancho * (ancho > 640 ? 9 / 16 : 3 / 4)) }, frameRate: { ideal: 30, max: 30 }, facingMode: 'user' }, audio: false });
        if (mi !== vez) { s.getTracks().forEach((t) => t.stop()); return false; }
        stream = s; stream.getVideoTracks()[0].addEventListener('ended', () => apagar('La cámara se ha desconectado.'));
        video = document.createElement('video'); video.muted = true; video.playsInline = true; video.srcObject = stream; await video.play(); if (mi !== vez) return false;
        w = new Worker('/juegos/vision.js', { type: 'module' });
        const listo = await new Promise((res) => {
          const to = setTimeout(() => res({ t: 'error', msg: 'tarda demasiado' }), 30000); corta = (x) => { clearTimeout(to); res(x); };
          w.onerror = () => { clearTimeout(to); res({ t: 'error', msg: 'la visión no arranca' }); };
          w.onmessage = (e) => { clearTimeout(to); res(e.data); };
          w.postMessage({ t: 'init', tareas, malla });
        });
        if (mi !== vez) return false; corta = null;
        if (listo.t !== 'listo') { apagar('No he podido preparar la cámara: ' + listo.msg); return false; }
        aristas = listo.aristas || null;
        w.onmessage = (e) => { if (e.data.t === 'res') { vuelo = false; if (on) alResultado(e.data); } };
        on = true; alEstado(true, 'Cámara encendida. Las imágenes no se guardan ni salen de aquí.'); bomba(); return true;
      } catch (e) {
        if (mi !== vez) return false;
        apagar(/NotAllowed|Permission|denied/i.test(e.name + e.message) ? 'No hay permiso para la cámara.' : 'No encuentro ninguna cámara libre.'); return false;
      }
    }
    function bomba() {
      if (!on || !video) return;
      const paso = async () => {
        if (!on || !video) return;
        if (vuelo && performance.now() - tVuelo > 1500) vuelo = false;
        if (!vuelo && video.videoWidth && performance.now() - tVuelo >= cada) {   // `cada`: para acompañar un rato largo no hace falta mirar 30 veces por segundo
          vuelo = true; tVuelo = performance.now();
          if (copia) { copia.width = video.videoWidth; copia.height = video.videoHeight; copia.getContext('2d').drawImage(video, 0, 0); }   // la foto del mismo instante que los puntos
          try { const bmp = await createImageBitmap(video, { resizeWidth: ancho > 640 ? 960 : 480, resizeHeight: Math.round((ancho > 640 ? 960 : 480) * video.videoHeight / video.videoWidth), resizeQuality: 'low' }); if (w) w.postMessage({ t: 'frame', bmp, ts: performance.now() }, [bmp]); else bmp.close(); } catch (e) { vuelo = false; }
        }
        bomba();
      };
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(paso); else setTimeout(paso, 33);
    }
    window.addEventListener('pagehide', () => apagar());
    document.addEventListener('visibilitychange', () => { if (document.hidden && (on || marcha)) apagar('Cámara apagada: has cambiado de pestaña.'); });
    return { encender, apagar, encendida: () => on, aristas: () => aristas, foto: () => copia, video: () => video };
  }
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  /** Los puntos de la cara → lo que hace el avatar, como en un espejo. `base`: tu postura de reposo. */
  function cara(c, base) {
    const p = (i) => [c.p[i * 3], c.p[i * 3 + 1]], [nx, ny] = p(0), [ax, ay] = p(1), [bx, by] = p(2), [, fy] = p(3), [, by2] = p(4), [lx] = p(5), [rx] = p(6), g = c.b || {};
    const alto = (ny - fy) / ((by2 - fy) || 1e-6), lado = (nx - lx) / ((rx - lx) || 1e-6) - 0.5;
    if (base.n < 15) { base.alto = (base.alto * base.n + alto) / (base.n + 1); base.lado = (base.lado * base.n + lado) / (base.n + 1); base.n++; }
    return { giro: lim(-(lado - base.lado) * 3, -1, 1), ladeo: lim(-Math.atan2(by - ay, bx - ax), -0.6, 0.6), cabeceo: lim((alto - base.alto) * 4, -1, 1),
      boca: lim((g.jawOpen || 0) * 1.6, 0, 1), sonrisa: ((g.mouthSmileLeft || 0) + (g.mouthSmileRight || 0)) / 2, ojoI: lim((g.eyeBlinkLeft || 0) * 1.3, 0, 1), ojoD: lim((g.eyeBlinkRight || 0) * 1.3, 0, 1), cejas: lim((g.browInnerUp || 0) * 1.4, 0, 1) };
  }
  window.LumiEspejo = { crear, cara, base: () => ({ n: 0, alto: 0, lado: 0 }) };
})();
