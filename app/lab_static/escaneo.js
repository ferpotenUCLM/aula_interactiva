/* Spec 059 · el escaneo guiado. Mira de frente, gira a los lados y haz unos gestos: cada paso se da por hecho solo cuando
 * la cámara lo ve bien. Con una foto también vale, pero antes se comprueba que la persona de la foto es quien está delante. */
(() => {
  'use strict';
  const R = window.LumiRostro, esp = (ms) => new Promise((r) => setTimeout(r, ms));
  const PASOS = [
    { k: 'frente', t: 'Mira de frente, con la cara tranquila', vale: (c, b) => Math.abs(c.yaw) < 0.13 && (b.jawOpen || 0) < 0.12 && (b.eyeBlinkLeft || 0) < 0.45, n: 12 },
    { k: 'lado1', t: 'Gira despacio la cabeza hacia un lado', vale: (c) => Math.abs(c.yaw) > 0.36 && Math.abs(c.yaw) < 0.85, n: 4 },
    { k: 'lado2', t: 'Ahora hacia el otro lado', vale: (c, b, q) => Math.abs(c.yaw) > 0.36 && Math.abs(c.yaw) < 0.85 && Math.sign(c.yaw) !== q.signo, n: 4 },
    { k: 'sonrisa', t: 'De frente otra vez: sonríe', vale: (c, b) => Math.abs(c.yaw) < 0.2 && ((b.mouthSmileLeft || 0) + (b.mouthSmileRight || 0)) / 2 > 0.45, n: 5, v: (b) => ((b.mouthSmileLeft || 0) + (b.mouthSmileRight || 0)) / 2 },
    { k: 'abre', t: 'Abre bien la boca', vale: (c, b) => Math.abs(c.yaw) < 0.2 && (b.jawOpen || 0) > 0.4, n: 5, v: (b) => b.jawOpen },
    { k: 'beso', t: 'Pon morritos, como diciendo «uuu»', vale: (c, b) => Math.abs(c.yaw) < 0.2 && (b.mouthPucker || 0) > 0.55 && (b.jawOpen || 0) < 0.35, n: 5, v: (b) => b.mouthPucker },
    { k: 'cejas', t: 'Sube las cejas, como con una sorpresa', vale: (c, b) => Math.abs(c.yaw) < 0.2 && (b.browInnerUp || 0) > 0.45, n: 5, v: (b) => b.browInnerUp },
    { k: 'cierra', t: 'Cierra los ojos hasta que suene', vale: (c, b) => Math.abs(c.yaw) < 0.25 && Math.min(b.eyeBlinkLeft || 0, b.eyeBlinkRight || 0) > 0.5, n: 5, v: (b) => Math.min(b.eyeBlinkLeft || 0, b.eyeBlinkRight || 0) },
  ];
  const clona = (cv) => { const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); return c; };
  let ctx = null; function suena(ok) { try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = ok ? 880 : 520; g.gain.setValueAtTime(0.0001, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25); o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.27); } catch (e) { /* */ } }
  const media = (fs) => { const m = new Float32Array(R.N * 3); fs.forEach((f) => { for (let i = 0; i < m.length; i++) m[i] += f[i] / fs.length; }); return m; };

  function crear({ alPaso, alEstado, alVer }) {
    let paso = -1, q = { signo: 0 }, junta = [], tomas = {}, mejor = null, saltar = null, fin = null, parado = 0;
    const cam = window.LumiEspejo.crear({ tareas: ['cara', 'segmento'], malla: true, foto: true, ancho: 1280, alEstado: (on, t) => { alEstado(on, t); if (!on && fin && paso >= 0 && !/Preparando/.test(t)) { fin(null); fin = null; } }, alResultado: (r) => { if (alVer) alVer(r, cam.foto()); if (paso >= 0) mira(r); } });
    function mira(r) {
      const P = PASOS[paso]; if (!P) return; const f = cam.foto(); if (!r.cara || !r.cara.m) { alPaso(paso, PASOS, 0, 'No veo tu cara'); junta = []; return; }
      const W = f.width, H = f.height, c = R.canoniza(r.cara.m, W, H), b = r.cara.b, cerca = c.s / Math.min(W, H); if (paso < 3 && cerca < 0.2) { alPaso(paso, PASOS, 0, 'Acércate un poco'); return; } if (r.luz && r.luz.m < 0.12) { alPaso(paso, PASOS, 0, 'Hay poca luz'); return; }
      const c0 = { ...c, yaw: c.yaw - (paso ? q.yaw0 || 0 : 0) }; if (!P.vale(c0, b, q)) { if (junta.length && ++parado > 6) { junta = []; mejor = null; parado = 0; } alPaso(paso, PASOS, junta.length / P.n, ''); return; } parado = 0;
      // la foto es la del momento más quieto o la del gesto más marcado
      const nota = P.v ? P.v(b) : junta.length ? -Math.abs(c.yaw - junta[junta.length - 1].yaw) : -1; if (!mejor || nota > mejor.nota) mejor = { nota, img: paso < 3 ? clona(f) : null, m: r.cara.m.slice(), W, H, mascara: r.mascara ? { ...r.mascara, d: r.mascara.d.slice() } : null, yaw: c.yaw };
      junta.push({ m: r.cara.m.slice(), yaw: c.yaw }); alPaso(paso, PASOS, junta.length / P.n, ''); if (junta.length >= P.n) hecho();
    }
    function hecho() {
      const P = PASOS[paso]; if (mejor) { if (paso === 0) q.yaw0 = mejor.yaw; if (P.k === 'lado1') q.signo = Math.sign(mejor.yaw - (q.yaw0 || 0)); if (paso >= 3) mejor.m = media(junta.slice(-3).map((x) => x.m)); tomas[P.k] = mejor; } suena(true); sigue();
    }
    function sigue() { junta = []; mejor = null; parado = 0; paso++; if (paso < PASOS.length) alPaso(paso, PASOS, 0, ''); else { paso = -1; const f = fin; fin = null; if (f) f(tomas); } }
    return {
      cam, PASOS,
      async escanea() { tomas = {}; q = { signo: 0 }; paso = -1; if (!await cam.encender()) return null; suena(false); const p = new Promise((r) => { fin = r; }); sigue(); const t = await p; const ar = cam.aristas(); cam.apagar('Cámara apagada.'); if (!t || !t.frente) return null; const lados = [t.lado1, t.lado2].filter(Boolean); await esp(30); return R.construye({ frente: t.frente, lados, gestos: { sonrisa: t.sonrisa, abre: t.abre, beso: t.beso, cejas: t.cejas, cierra: t.cierra }, tri: R.triangulos(ar) }); },
      saltar() { if (paso > 0) { mejor = null; junta = []; sigue(); } },
      /** Una foto: primero se mira a la cámara para comprobar que eres tú. */
      async deFoto(archivo) {
        const bmp = await createImageBitmap(archivo), e = Math.min(1, 1280 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.round(bmp.width * e); c.height = Math.round(bmp.height * e); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
        let vista = null; const antes = alVer; alVer = (r, f) => { if (antes) antes(r, f); if (r.cara && r.cara.m && !vista) vista = clona(f); }; const cierra = (m) => { alVer = antes; cam.apagar(m); return { error: m }; };
        if (!await cam.encender()) { alVer = antes; return { error: 'Para usar una foto necesito la cámara un momento: así compruebo que eres tú.' }; } alEstado(true, 'Mira a la cámara un momento…'); for (let i = 0; i < 80 && !vista; i++) await esp(100); if (!vista) return cierra('No te he visto en la cámara.');
        const u = (cv) => { const k = Math.min(1, 640 / cv.width), d = document.createElement('canvas'); d.width = cv.width * k; d.height = cv.height * k; d.getContext('2d').drawImage(cv, 0, 0, d.width, d.height); return d.toDataURL('image/jpeg', 0.9); }; let v = null; try { v = await fetch('/assistant/lab/misma-cara', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ foto: u(c), camara: u(vista) }) }).then((r) => r.json()); } catch (x) { /* */ }
        if (!v || !v.igual) return cierra(v && v.motivo ? v.motivo : 'No he podido comprobar que seas tú.');
        const ar = cam.aristas(); cam.apagar('Eres tú. Cámara apagada.'); alVer = antes; const p = await puntosDe(c); if (!p) return { error: 'En esa foto no encuentro bien la cara: mejor de frente y con luz.' }; if (Math.abs(R.canoniza(p.m, c.width, c.height).yaw) > 0.35) return { error: 'En esa foto sales de lado: necesito una de frente.' };
        return { rostro: R.construye({ frente: { img: c, W: c.width, H: c.height, m: p.m, mascara: p.mascara }, tri: R.triangulos(ar) }) };
      },
    };
  }
  /** Los puntos de una foto quieta: el mismo hilo de visión, con la misma imagen varias veces. */
  async function puntosDe(cv) { const w = new Worker('/juegos/vision.js', { type: 'module' }), pide = (m, tr) => new Promise((r) => { w.onmessage = (e) => r(e.data); w.onerror = () => r(null); w.postMessage(m, tr || []); setTimeout(() => r(null), 30000); }); try { const l = await pide({ t: 'init', tareas: ['cara', 'segmento'], malla: true }); if (!l || l.t !== 'listo') return null; let u = null; for (let i = 0; i < 6; i++) { const b = await createImageBitmap(cv), r = await pide({ t: 'frame', bmp: b, ts: performance.now() }, [b]); if (r && r.cara && r.cara.m) u = { m: r.cara.m, b: r.cara.b, mascara: r.mascara, aristas: l.aristas }; } return u; } finally { w.terminate(); } }
  window.LumiEscaneo = { crear, puntosDe, PASOS };
})();
