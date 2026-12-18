/* Spec 036 · motor de la sala de juegos de Lumi.
 * Pantalla completa accesible (diálogo, teclado, lector de pantalla), lienzo a 60 fps, cámara con MediaPipe en un hilo aparte,
 * entrada unificada (mano, cuerpo, cara, gestos… y siempre también dedo, ratón y teclado), esquinita con lo que se detecta,
 * sonido y música sintetizados, partículas, combos, niveles, vidas, preguntas para continuar, monedas para Lumi y logros. */
(function () {
  'use strict';
  const LJ = window.LumiJuegos;
  if (!LJ || LJ.motor) return;
  const doc = document;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, k) => a + (b - a) * k;
  const perfil = () => doc.documentElement.getAttribute('data-aula-profile') || '';
  const quieto = () => perfil() === 'cognitiva' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const h = (tag, at = {}, ...hijos) => {
    const e = doc.createElement(tag);
    Object.entries(at).forEach(([k, v]) => { if (v == null || v === false) return; if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); });
    hijos.flat().forEach((x) => x != null && e.append(x.nodeType ? x : doc.createTextNode(String(x)))); return e;
  };
  const conTope = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
  const fmt = (n) => Math.round(n).toLocaleString('es-ES');

  /* ════════ sonido y música (Web Audio, sin archivos) ════════ */
  const Son = {
    ctx: null, sal: null, mus: null,
    on() { return LJ.st.get().sonido && perfil() !== 'sordera'; },
    init() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      this.ctx = new AC(); this.sal = this.ctx.createGain(); this.sal.gain.value = 0.55; this.sal.connect(this.ctx.destination);
      this.mus = this.ctx.createGain(); this.mus.gain.value = 0.16; this.mus.connect(this.sal);
    },
    tono(f, d = 0.12, tipo = 'square', vol = 0.2, cuando = 0, a = 0, dest) {
      if (!this.ctx || !this.on()) return;
      const t = this.ctx.currentTime + cuando, o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = tipo; o.frequency.setValueAtTime(f, t); if (a) o.frequency.exponentialRampToValueAtTime(Math.max(30, a), t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(dest || this.sal); o.start(t); o.stop(t + d + 0.02);
    },
    ruido(d = 0.2, vol = 0.25, filtro = 1400, cuando = 0, dest) {
      if (!this.ctx || !this.on()) return;
      const t = this.ctx.currentTime + cuando, n = Math.floor(this.ctx.sampleRate * d), b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), x = b.getChannelData(0);
      for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      s.buffer = b; f.type = 'lowpass'; f.frequency.value = filtro; g.gain.value = vol; s.connect(f); f.connect(g); g.connect(dest || this.sal); s.start(t);
    },
    sfx(n, k = 0) {
      const T = (...a) => this.tono(...a);
      switch (n) {
        case 'punto': { const f = 523 * Math.pow(2, Math.min(k, 14) / 12); T(f, 0.09, 'square', 0.12); T(f * 1.5, 0.07, 'sine', 0.08, 0.04); break; }
        case 'moneda': T(988, 0.07, 'square', 0.12); T(1319, 0.16, 'square', 0.12, 0.07); break;
        case 'golpe': this.ruido(0.12, 0.3, 900); T(140, 0.12, 'sine', 0.25, 0, 60); break;
        case 'pierde': T(440, 0.18, 'sawtooth', 0.14, 0, 220); T(220, 0.3, 'sawtooth', 0.12, 0.16, 90); this.ruido(0.25, 0.2, 500); break;
        case 'nivel': [523, 659, 784, 1047].forEach((f, i) => T(f, 0.16, 'square', 0.12, i * 0.08)); T(1568, 0.35, 'sine', 0.1, 0.32); break;
        case 'combo': [784, 988, 1175, 1568].forEach((f, i) => T(f, 0.1, 'triangle', 0.13, i * 0.05)); break;
        case 'boton': T(660, 0.05, 'triangle', 0.1); break;
        case 'cuenta': T(440, 0.12, 'square', 0.12); break;
        case 'ya': T(880, 0.3, 'square', 0.14); T(1320, 0.3, 'sine', 0.08); break;
        case 'record': [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => T(f, 0.18, 'square', 0.11, i * 0.11)); break;
        case 'bien': T(784, 0.1, 'triangle', 0.15); T(1175, 0.22, 'triangle', 0.15, 0.09); break;
        case 'mal': T(196, 0.25, 'sawtooth', 0.12, 0, 150); break;
        case 'disparo': T(1200, 0.08, 'square', 0.07, 0, 500); break;
        case 'explota': this.ruido(0.35, 0.35, 700); T(90, 0.3, 'sine', 0.25, 0, 40); break;
        case 'descubre': [392, 523, 659, 784, 1047, 1319].forEach((f, i) => T(f, 0.22, 'triangle', 0.13, i * 0.07)); break;
        case 'golpe_suave': T(330, 0.06, 'sine', 0.12); break;
        default: T(600, 0.06, 'sine', 0.1);
      }
    },
  };
  // secuenciador: bajo, bombo, platillo y un arpegio pentatónico que cambia cada compás (semilla por juego)
  const Musica = {
    on: false, bpm: 110, t0: 0, paso: 0, prox: 0, id: 0, escala: [0, 2, 4, 7, 9], raiz: 220, sem: 1, perf0: 0, alPaso: null,
    rnd() { this.sem = (this.sem * 16807) % 2147483647; return this.sem / 2147483647; },
    empezar(bpm = 110, o = {}) {
      if (o.cancion && this.empezarCancion(o)) return;               // spec 038b: los juegos de baile, con canciones de verdad
      if (!bpm) return;
      this.parar(); this.bpm = bpm; this.raiz = o.raiz || 220; this.escala = o.escala || [0, 2, 4, 7, 9]; this.sem = o.semilla || 7; this.alPaso = o.alPaso || null;
      this.on = true; this.perf0 = performance.now(); this.paso = 0;
      const ctx = Son.ctx; this.t0 = ctx ? ctx.currentTime + 0.08 : 0; this.prox = this.t0;
      if (!ctx) return;
      this.id = setInterval(() => {
        const quiere = LJ.st.get().musica && Son.on();      // se mira cada vez: apagar el sonido no para el compás
        while (this.prox < ctx.currentTime + 0.14) {
          const p = this.paso % 16, dt = this.prox - ctx.currentTime;
          if (quiere) {
            if (p % 4 === 0) Son.tono(110, 0.14, 'sine', 0.5, dt, 45, Son.mus);
            if (p % 2 === 1) Son.ruido(0.04, 0.12, 6000, dt, Son.mus);
            if (p === 0 || p === 6 || p === 8 || p === 14) Son.tono(this.raiz / 2 * Math.pow(2, this.escala[(this.paso >> 4) % 3] / 12), 0.22, 'triangle', 0.35, dt, 0, Son.mus);
            if (p % 2 === 0 && this.rnd() < 0.62) { const g = this.escala[Math.floor(this.rnd() * this.escala.length)] + 12 * Math.floor(this.rnd() * 2); Son.tono(this.raiz * Math.pow(2, g / 12), 0.12, 'square', 0.12, dt, 0, Son.mus); }
          }
          if (this.alPaso) { try { this.alPaso(this.paso, this.prox - this.t0); } catch (e) { /* */ } }
          this.paso++; this.prox += 60 / this.bpm / 4;
        }
      }, 25);
    },
    parar() { this.on = false; clearInterval(this.id); this.id = 0; if (this.can) { this.can.a.__quiere = false; this.can.a.pause(); } },
    // segundos desde que empezó (con el reloj del audio si hay; si no, el del navegador)
    ahora() {
      const c = this.can;
      if (c) {                                                          // el reloj de la canción, suavizado (currentTime va a saltitos)
        let t = c.a.currentTime; const p = performance.now();
        if (t !== c.ultT || c.a.paused) { c.ultT = t; c.ultP = p; } else t += Math.min(0.25, (p - c.ultP) / 1000);
        return c.base + t - c.s.fase;
      }
      return Son.ctx && this.id ? Son.ctx.currentTime - this.t0 : (performance.now() - this.perf0) / 1000;
    },
    /* ── Spec 038b · canción de verdad (del cancionero de Lumi): su pulso manda en el juego; un cartelito dice cuál es ── */
    can: null,
    plegar(bpm) { while (bpm > 150) bpm /= 2; while (bpm < 80) bpm *= 2; return bpm; },
    ponCancion(s, base) {
      const a = new Audio(s.url); a.preload = 'auto'; a.volume = 0.5; a.__quiere = true;
      const c = { juego: M.id, s, a, base, ultT: 0, ultP: performance.now(), paso: Math.floor((base - s.fase) * this.bpm / 15) };
      a.onended = () => {                                                 // se acaba: otra canción con un pulso parecido, sin saltos de tiempo
        if (this.can !== c) return;
        const S = window.LumiVida && window.LumiVida.sonido; let n = null;
        for (let i = 0; i < 4; i++) { const x = S && S.cancionBaile(); if (x && (!n || Math.abs(this.plegar(x.bpm) - this.bpm) < Math.abs(this.plegar(n.bpm) - this.bpm))) n = x; }
        if (!n) return;
        const fin = c.base + a.duration - s.fase; this.bpm = this.plegar(n.bpm);
        this.can = this.ponCancion(n, Math.ceil(fin / (60 / this.bpm)) * (60 / this.bpm) + n.fase); if (this.on) this.tocaCancion();
      };
      this.rotulo(s.nombre);
      return c;
    },
    tocaCancion() { const a = this.can.a; a.__quiere = true; const p = a.play(); if (p && p.catch) p.catch(() => {}); },
    empezarCancion(o) {
      const S = window.LumiVida && window.LumiVida.sonido;
      if (!(this.can && this.can.juego === M.id)) {
        const s = S && S.cancionBaile && S.cancionBaile(); if (!s) return false;
        this.soltar(); this.bpm = this.plegar(s.bpm); this.can = this.ponCancion(s, 0);
      }
      clearInterval(this.id); this.on = true; this.alPaso = o.alPaso || null; this.tocaCancion();
      this.id = setInterval(() => {
        const c = this.can; if (!c) return;
        c.a.muted = !(LJ.st.get().musica && Son.on());                 // apagar la música no para el compás
        const t = this.ahora(), p = Math.floor(t * this.bpm / 15);
        while (c.paso < p) { c.paso++; if (this.alPaso && c.paso >= 0) { try { this.alPaso(c.paso, c.paso * 15 / this.bpm); } catch (e) { /* */ } } }
      }, 25);
      return true;
    },
    soltar() { this.parar(); if (this.can) { this.can.a.src = ''; this.can = null; } this.rotulo(''); },
    rotulo(t) {
      if (!raiz) return;
      let r = raiz.querySelector('.lj-suena');
      if (!r) { r = h('div', { class: 'lj-suena', 'aria-hidden': 'true' }); r.style.cssText = 'position:absolute;left:.7rem;bottom:.5rem;z-index:5;font:500 .72rem/1.2 system-ui,sans-serif;color:rgba(255,255,255,.62);text-shadow:0 0 3px #000;pointer-events:none;max-width:45vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'; raiz.append(r); }
      r.textContent = t ? '♪ ' + t : '';
    },
  };

  /* ════════ cámara y visión ════════ */
  const Cam = {
    estado: 'apagada', video: null, stream: null, worker: null, res: null, nRes: 0, tRes: 0, enVuelo: false, ms: 0, lat: 0, tareas: [], delegado: '', motivo: '',
    async encender(tareas, alEstado = () => {}) {
      const pon = (e, m = '') => { this.estado = e; this.motivo = m; alEstado(e, m); };
      if (this.estado === 'lista' && tareas.every((t) => this.tareas.includes(t) || (t === 'mano' && this.tareas.includes('gestos')))) { pon('lista'); return true; }
      pon('cargando', 'Preparando la cámara…');
      try {
        const est = await conTope(fetch('/juegos/estado').then((r) => r.json()), 4000);
        if (!est || !est.mediapipe) { pon('error', 'Los modelos de la cámara no están instalados.'); return false; }
        if (!this.stream) {
          if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { pon('error', 'Este navegador no deja usar la cámara.'); return false; }
          this.stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60, max: 60 }, facingMode: 'user' }, audio: false });
          this.ajustaCamara(60);
          this.video = h('video', { muted: true, playsinline: true, autoplay: true, 'aria-hidden': 'true' }); this.video.muted = true; this.video.srcObject = this.stream;
          await conTope(this.video.play().catch(() => {}), 3000);
        }
        if (!this.worker) {
          this.worker = new Worker('/juegos/vision.js', { type: 'module' });
          this.worker.onmessage = (e) => this.recibe(e.data);
          this.worker.onerror = () => { pon('error', 'La visión ha fallado. Puedes seguir con el dedo o el ratón.'); };
        }
        const ok = await conTope(new Promise((res) => { this._listo = res; this.worker.postMessage({ t: 'init', tareas }); }), 30000);
        if (!ok) { pon('error', 'La cámara tarda demasiado en prepararse. Puedes jugar con el dedo o el ratón.'); return false; }
        if (ok.t === 'error') { pon('error', 'No he podido preparar la visión: ' + ok.msg); return false; }
        this.tareas = ok.tareas; this.delegado = ok.delegado; this.res = null; this.enVuelo = false;
        pon('lista'); this.bomba(); return true;
      } catch (err) {
        const no = err && /Permission|NotAllowed|denied/i.test(err.name + err.message);
        pon(no ? 'denegada' : 'error', no ? 'No hay permiso para la cámara. Puedes jugar con el dedo, el ratón o el teclado.' : 'No hay cámara disponible. Puedes jugar con el dedo, el ratón o el teclado.');
        this.apagar(); return false;
      }
    },
    /* Spec 046 · la luz: la cámara en automático (exposición y balance de blancos) y, si la habitación está oscura,
     * a 30 imágenes por segundo, que deja a la cámara exponer el doble de tiempo (imagen más clara y menos ruido). */
    ajustaCamara(fps) {
      const tr = this.stream && this.stream.getVideoTracks()[0]; if (!tr || !tr.applyConstraints) return;
      let cap = {}; try { cap = tr.getCapabilities ? tr.getCapabilities() : {}; } catch (e) { /* */ }
      const adv = [];
      if ((cap.exposureMode || []).includes('continuous')) adv.push({ exposureMode: 'continuous' });
      if ((cap.whiteBalanceMode || []).includes('continuous')) adv.push({ whiteBalanceMode: 'continuous' });
      const c = { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: fps, max: fps }, facingMode: 'user' };
      if (adv.length) c.advanced = adv;
      this.fps = fps; tr.applyConstraints(c).catch(() => {});
    },
    /** Lo que dice el hilo de visión de la luz: decide el aviso y si conviene bajar a 30 fps. */
    mideLuz(l) {
      const ahora = performance.now(), L = this.luzEst || (this.luzEst = { oscuro: 0, muy: 0, contra: 0, aviso: '', tipo: '' });
      this.luz = l;
      const oscuro = l.m < 0.2, muyOscuro = l.m < 0.1, contra = l.hi > 0.93 && l.lo < 0.12;
      L.oscuro = oscuro ? L.oscuro || ahora : 0; L.muy = muyOscuro ? L.muy || ahora : 0; L.contra = contra ? L.contra || ahora : 0;
      if (oscuro && ahora - L.oscuro > 1500 && this.fps > 31) this.ajustaCamara(30);
      // el aviso solo tras 2,5 s seguidos (sin parpadeos) y se quita en cuanto mejora; el de contraluz, solo si además no te ve
      L.tipo = muyOscuro && ahora - L.muy > 2500 ? 'oscuro' : contra && ahora - L.contra > 2500 ? 'contra' : '';
      L.aviso = L.tipo === 'oscuro' ? '💡 Hay muy poca luz: enciende una lámpara o ponte de cara a una ventana'
        : L.tipo === 'contra' ? '🪟 Tienes mucha luz detrás: ponte de cara a la luz, no de espaldas' : '';
    },
    recibe(m) {
      if (m.t === 'listo' || m.t === 'error') { if (this._listo) this._listo(m); this._listo = null; return; }
      if (m.t === 'res') {
        this.enVuelo = false; this.res = m; this.nRes++; this.tRes = performance.now(); this.ms = lerp(this.ms || m.ms, m.ms, 0.1); this.lat = lerp(this.lat || 0, this.tRes - m.ts, 0.1);
        if (m.luz) { try { this.mideLuz(m.luz); } catch (e) { /* la luz nunca rompe el juego */ } }
      }
    },
    bomba() {
      const v = this.video; if (!v || this.estado !== 'lista') return;
      const sigue = () => { if (this.estado !== 'lista' || !this.video) return; if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(paso); else requestAnimationFrame(paso); };
      const paso = async () => {
        if (this.estado !== 'lista') return;
        if (!this.enVuelo && v.readyState >= 2 && v.videoWidth) {
          this.enVuelo = true;
          try {
            const bmp = await createImageBitmap(v, { resizeWidth: 480, resizeHeight: Math.round(480 * v.videoHeight / v.videoWidth), resizeQuality: 'low' });
            this.worker.postMessage({ t: 'frame', bmp, ts: performance.now() }, [bmp]);
          } catch (e) { this.enVuelo = false; }
          setTimeout(() => { if (this.enVuelo && performance.now() - this.tRes > 1500) this.enVuelo = false; }, 1600);   // por si un fotograma se pierde
        }
        sigue();
      };
      sigue();
    },
    pausar() { if (this.estado === 'lista') this.estado = 'pausada'; },
    seguir() { if (this.estado === 'pausada') { this.estado = 'lista'; this.enVuelo = false; this.bomba(); } },
    apagar() {
      if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null; if (this.video) this.video.srcObject = null; this.video = null;
      if (this.worker) { try { this.worker.postMessage({ t: 'cerrar' }); this.worker.terminate(); } catch (e) { /* */ } }
      this.worker = null; this.tareas = []; this.res = null; this.luz = null; this.luzEst = null; this.fps = 0; if (this.estado !== 'denegada') this.estado = 'apagada';
    },
  };

  /* ════════ entrada unificada ════════ */
  // filtro «One Euro»: quita el temblor sin añadir retraso cuando te mueves rápido
  class Euro {
    constructor(min = 1.4, beta = 0.9, dmin = 1) { this.min = min; this.beta = beta; this.dmin = dmin; this.x = null; this.dx = 0; }
    a(c, dt) { const r = 2 * Math.PI * c * dt; return r / (r + 1); }
    f(x, dt) {
      if (this.x == null || dt <= 0) { this.x = x; this.dx = 0; return x; }
      const dx = (x - this.x) / dt; this.dx = lerp(this.dx, dx, this.a(this.dmin, dt));
      this.x = lerp(this.x, x, this.a(this.min + this.beta * Math.abs(this.dx), dt)); return this.x;
    }
  }
  const GESTO_MP = { Closed_Fist: 'puno', Open_Palm: 'palma', Pointing_Up: 'senala', Thumb_Up: 'pulgar', Thumb_Down: 'abajo', Victory: 'victoria', ILoveYou: 'tequiero' };
  const d2 = (a, i, j) => Math.hypot(a[i * 3] - a[j * 3], a[i * 3 + 1] - a[j * 3 + 1]);
  const POSE = (p, i) => ({ x: 1 - p[i * 4], y: p[i * 4 + 1], v: p[i * 4 + 3] });

  const E = {
    fuente: 'toque', hay: false, x: 0.5, y: 0.5, px: 0.5, py: 0.5, pinza: false, abierta: true, puno: false, gesto: null, gestoT: 0,
    manos: [], munecas: [], arriba: { izq: false, der: false }, inclina: 0, cabeza: { x: 0, y: 0 }, boca: false, sonrisa: false,
    golpes: [], toque: false, ptr: { x: 0.5, y: 0.5, down: false, t: -1e9 }, teclas: new Set(), _n: -1, _slots: [], _f: {}, cal: null, _visto: 0,
    reset() { this.golpes = []; this._n = -1; this._slots = []; this._manoT = 0; this._f = {}; this.cal = null; this.manos = []; this.munecas = []; this.inclina = 0; this.gesto = null; this.hay = false; this.teclas.clear(); this.ptr.down = false; },
    calibra() { this.cal = null; },        // la próxima lectura del cuerpo o la cara será la posición de reposo
    usarPtr() { return !Cam.res || Cam.estado !== 'lista' || performance.now() - this.ptr.t < 1500; },
    f(k, v, dt, min, beta) { const f = this._f[k] || (this._f[k] = new Euro(min, beta)); return f.f(v, dt); },
    actualiza(dt) {
      const ahora = performance.now(), r = Cam.res, fresco = r && Cam.estado === 'lista' && ahora - Cam.tRes < 400;
      if (fresco && Cam.nRes !== this._n) { this._n = Cam.nRes; this.lee(r, Math.max(1 / 120, dt)); }
      this.hay = !!(fresco && (r.manos.length || r.pose || r.cara));
      if (this.hay) this._visto = ahora;
      const k = this.teclas, ptr = this.ptr, usa = this.usarPtr();
      if (usa) {
        this.fuente = 'toque';
        if (k.size) {            // cursor virtual con las flechas
          const v = 1.1 * dt;
          if (k.has('ArrowLeft')) ptr.x = clamp(ptr.x - v, 0, 1); if (k.has('ArrowRight')) ptr.x = clamp(ptr.x + v, 0, 1);
          if (k.has('ArrowUp')) ptr.y = clamp(ptr.y - v, 0, 1); if (k.has('ArrowDown')) ptr.y = clamp(ptr.y + v, 0, 1);
        }
        this.x = this.px = ptr.x; this.y = this.py = ptr.y;
        this.pinza = ptr.down || k.has(' '); this.abierta = !this.pinza; this.puno = false; this.toque = ptr.down;
        const teclaI = (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0);
        this.inclina = teclaI || (ptr.down ? clamp((ptr.x - 0.5) * 2.4, -1, 1) : 0);
        this.arriba = { der: (ptr.down && ptr.x >= 0.5) || k.has('ArrowRight') || k.has('ArrowUp'), izq: (ptr.down && ptr.x < 0.5) || k.has('ArrowLeft') || k.has('ArrowDown') };
        this.munecas = ptr.down ? [{ x: ptr.x, y: ptr.y }] : [];
        this.cabeza = ptr.down || ahora - ptr.t < 1500 ? { x: clamp((ptr.x - 0.5) * 2, -1, 1), y: clamp((ptr.y - 0.5) * 2, -1, 1) } : { x: teclaI, y: (k.has('ArrowDown') ? 1 : 0) - (k.has('ArrowUp') ? 1 : 0) };
        this.boca = k.has(' ') || ptr.down;
        this.manos = [{ x: ptr.x, y: ptr.y, px: ptr.x, py: ptr.y, pinza: this.pinza, abierta: this.abierta, puno: false, vx: 0, vy: 0 }];
      } else this.fuente = 'camara';
    },
    lee(r, dt) {
      // manos
      const nuevas = r.manos.map((a, i) => {
        const esc = d2(a, 0, 9) || 0.1, ext = [[8, 6], [12, 10], [16, 14], [20, 18]].map(([t, p]) => d2(a, 0, t) > d2(a, 0, p) * 1.12), n = ext.filter(Boolean).length;
        const pulgar = d2(a, 4, 17) > d2(a, 2, 17) * 1.25, pz = d2(a, 4, 8) / esc;
        const pal = [0, 5, 9, 17].reduce((s, j) => [s[0] + a[j * 3] / 4, s[1] + a[j * 3 + 1] / 4], [0, 0]);
        let g = null; const mp = r.gesto && r.gesto[i];
        if (mp && mp.s > 0.55 && GESTO_MP[mp.n]) g = GESTO_MP[mp.n];
        else if (n === 0 && pulgar && a[4 * 3 + 1] < a[6 * 3 + 1] - 0.04) g = 'pulgar';
        else if (n === 0) g = 'puno'; else if (n === 4) g = 'palma'; else if (ext[0] && ext[1] && !ext[2] && !ext[3]) g = 'victoria';
        else if (ext[0] && !ext[1] && !ext[2] && ext[3]) g = 'tequiero'; else if (ext[0] && !ext[1] && !ext[2] && !ext[3]) g = 'senala';
        return { x: 1 - a[8 * 3], y: a[8 * 3 + 1], px: 1 - pal[0], py: pal[1], pz, n, g };
      });
      // spec 046: un hueco corto sin mano (un fotograma oscuro, un fallo suelto del detector) no suelta lo que tenías
      const tM = performance.now();
      if (nuevas.length) this._manoT = tM;
      const hueco = !nuevas.length && this._slots.length > 0 && tM - (this._manoT || 0) < 200;
      if (!hueco) {
      // emparejar con las de antes (para suavizar y medir velocidad sin saltos)
      const viejas = this._slots, usadas = new Set(), slots = [];
      nuevas.forEach((m) => {
        let mejor = -1, md = 0.25;
        viejas.forEach((s, j) => { if (usadas.has(j)) return; const d = Math.hypot(s.rpx - m.px, s.rpy - m.py); if (d < md) { md = d; mejor = j; } });
        const s = mejor >= 0 ? (usadas.add(mejor), viejas[mejor]) : { id: Math.random().toString(36).slice(2, 7), pinza: false, golpeT: 0 };
        const key = s.id, ox = s.px, oy = s.py;
        s.rpx = m.px; s.rpy = m.py;
        s.x = this.f(key + 'x', m.x, dt, 1.6, 1.2); s.y = this.f(key + 'y', m.y, dt, 1.6, 1.2);
        s.px = this.f(key + 'px', m.px, dt, 1.4, 1); s.py = this.f(key + 'py', m.py, dt, 1.4, 1);
        s.vx = ox == null ? 0 : (s.px - ox) / dt; s.vy = oy == null ? 0 : (s.py - oy) / dt;
        // predicción corta (≈1 fotograma de cámara) para que el cursor no vaya «detrás» de la mano
        s.x = clamp(s.x + (this._f[key + 'x'].dx || 0) * 0.03, 0, 1); s.y = clamp(s.y + (this._f[key + 'y'].dx || 0) * 0.03, 0, 1);
        s.pinza = s.pinza ? m.pz < 0.55 : m.pz < 0.38; s.abierta = m.n >= 4 && !s.pinza; s.puno = m.n === 0 && !s.pinza && m.g !== 'pulgar'; s.g = m.g;
        const vel = Math.hypot(s.vx, s.vy * 0.75), ahora = performance.now();
        if (vel > 2.4 && ahora - s.golpeT > 200) { s.golpeT = ahora; this.golpes.push({ x: s.px, y: s.py, vx: s.vx, vy: s.vy, f: vel }); }
        slots.push(s);
      });
      this._slots = slots;
      if (slots.length) {
        const m = slots[0];
        this.manos = slots.map((s) => ({ x: s.x, y: s.y, px: s.px, py: s.py, pinza: s.pinza, abierta: s.abierta, puno: s.puno, vx: s.vx, vy: s.vy, g: s.g }));
        this.x = m.x; this.y = m.y; this.px = m.px; this.py = m.py; this.pinza = m.pinza; this.abierta = m.abierta; this.puno = m.puno;
        const g = slots.map((s) => s.g).find(Boolean) || null;
        if (g !== this.gesto) { this.gesto = g; this.gestoT = performance.now(); }
      } else { this.manos = []; this.gesto = null; this.pinza = false; }
      }
      // cuerpo
      if (r.pose) {
        const p = r.pose, hi = POSE(p, 11), hd = POSE(p, 12), mi = POSE(p, 15), md = POSE(p, 16), ci = POSE(p, 23), cd = POSE(p, 24);
        // en el espejo, tu hombro derecho (12) sale a la derecha de la pantalla
        const cx = (hi.x + hd.x) / 2, ang = Math.atan2(hd.y - hi.y, hd.x - hi.x);
        if (!this.cal || this.cal.cx == null) this.cal = Object.assign(this.cal || {}, { cx, ang });
        let inc = (ang - this.cal.ang) / 0.3 + (cx - this.cal.cx) * 3.2;
        inc = Math.abs(inc) < 0.08 ? 0 : inc;
        this.inclina = clamp(this.f('inc', inc, dt, 2, 0.6), -1, 1);
        this.arriba = { izq: mi.v > 0.4 && mi.y < hi.y - 0.04, der: md.v > 0.4 && md.y < hd.y - 0.04 };
        this.munecas = [mi, md].filter((m) => m.v > 0.45).map((m, i) => ({ x: this.f('mu' + i + 'x', m.x, dt, 1.6, 1.3), y: this.f('mu' + i + 'y', m.y, dt, 1.6, 1.3) }));
        this._cadera = (ci.v + cd.v) / 2;
      }
      // cara
      if (r.cara) {
        const q = r.cara.p, P = (i) => ({ x: 1 - q[i * 3], y: q[i * 3 + 1] });          // 0 nariz, 1-2 ojos, 3 frente, 4 barbilla, 5-6 mejillas
        const nar = P(0), fr = P(3), ba = P(4), m1 = P(5), m2 = P(6), anc = Math.abs(m2.x - m1.x) || 0.1;
        const yaw = (nar.x - (m1.x + m2.x) / 2) / anc * 2.6, pit = (nar.y - fr.y) / ((ba.y - fr.y) || 0.1);
        if (!this.cal || this.cal.yaw == null) this.cal = Object.assign(this.cal || {}, { yaw, pit });
        this.cabeza = { x: clamp(this.f('cx', yaw - this.cal.yaw, dt, 1.8, 0.8), -1, 1), y: clamp(this.f('cy', (pit - this.cal.pit) * 6, dt, 1.8, 0.8), -1, 1) };
        const b = r.cara.b || {};
        this.boca = (b.jawOpen || 0) > 0.42; this.sonrisa = ((b.mouthSmileLeft || 0) + (b.mouthSmileRight || 0)) / 2 > 0.5;
        if (!r.pose) this.inclina = clamp(this.cabeza.x * 1.2, -1, 1);
      }
    },
    tomaGolpes() { const g = this.golpes; this.golpes = []; return g; },
  };

  /* ════════ preguntas para continuar (de tus clases, en tu ordenador; si no hay, un banco general) ════════ */
  const BANCO = [
    ['¿Cuántas patas tiene una araña?', ['8', '6', '10'], 0], ['¿Qué planeta es conocido como el planeta rojo?', ['Marte', 'Venus', 'Júpiter'], 0],
    ['¿Cuánto es 7 × 8?', ['56', '54', '64'], 0], ['¿Qué gas necesitan las plantas para hacer la fotosíntesis?', ['Dióxido de carbono', 'Helio', 'Nitrógeno'], 0],
    ['¿Cuál es el océano más grande?', ['Pacífico', 'Atlántico', 'Índico'], 0], ['¿Cuántos lados tiene un hexágono?', ['6', '5', '8'], 0],
    ['¿Qué animal es un mamífero?', ['La ballena', 'El tiburón', 'El pulpo'], 0], ['¿A qué temperatura hierve el agua al nivel del mar?', ['100 °C', '80 °C', '120 °C'], 0],
    ['¿Cuál es la capital de Francia?', ['París', 'Roma', 'Lisboa'], 0], ['¿Qué órgano bombea la sangre?', ['El corazón', 'El hígado', 'El pulmón'], 0],
    ['¿Cuánto es la mitad de 150?', ['75', '70', '85'], 0], ['¿Qué estación viene después del invierno?', ['La primavera', 'El otoño', 'El verano'], 0],
    ['¿Quién escribió «Don Quijote de la Mancha»?', ['Miguel de Cervantes', 'Lope de Vega', 'Federico García Lorca'], 0],
    ['¿Cuál es el resultado de 12 ÷ 3?', ['4', '3', '6'], 0], ['¿Qué instrumento tiene teclas blancas y negras?', ['El piano', 'El violín', 'La flauta'], 0],
    ['¿De qué color es la clorofila?', ['Verde', 'Roja', 'Azul'], 0], ['¿Cuántos minutos tiene una hora?', ['60', '100', '30'], 0],
    ['¿Qué astro da luz y calor a la Tierra?', ['El Sol', 'La Luna', 'Marte'], 0], ['¿Cuál es el río más largo de España?', ['El Tajo', 'El Ebro', 'El Duero'], 0],
    ['¿Qué palabra es un verbo?', ['Correr', 'Mesa', 'Azul'], 0], ['¿Cuánto es 9 + 6?', ['15', '14', '16'], 0], ['¿Qué animal pone huevos?', ['La gallina', 'El perro', 'La vaca'], 0],
    ['¿Cuál es el estado del agua cuando es hielo?', ['Sólido', 'Líquido', 'Gaseoso'], 0], ['¿Cuántos continentes hay?', ['6', '4', '9'], 0],
    ['¿Qué número es par?', ['14', '7', '21'], 0], ['¿Qué parte de la planta absorbe el agua?', ['La raíz', 'La flor', 'La hoja'], 0],
    ['¿Cuál es el sinónimo de «contento»?', ['Alegre', 'Triste', 'Cansado'], 0], ['¿Cuántos días tiene un año normal?', ['365', '360', '366'], 0],
  ];
  const Preg = {
    sb: null, ultimas: [],
    async una() {
      try {
        const LV = window.LumiVida;
        if (!this.sb && LV && LV.crearSaber) {
          const cache = { get: (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { /* */ } } };
          this.sb = LV.crearSaber({ cargar: localStorage.getItem('lumi.saber'), guardar: () => {}, cache });   // copia aparte: no toca lo que Lumi sabe de ti
          await conTope(this.sb.cargar(), 4000);
        }
        const d = this.sb && this.sb.datos();
        if (d && d.length >= 4) for (let i = 0; i < 8; i++) {
          const x = d[Math.floor(Math.random() * d.length)]; if (this.ultimas.includes(x.term)) continue;
          const q = this.sb.pregunta(x);
          if (q && q.texto && q.texto.length > 12) { this.ultimas = this.ultimas.concat(x.term).slice(-12); return { texto: '¿Qué concepto es?', def: q.texto, opciones: q.opciones, ok: q.term, fuente: q.tema ? `De tus clases · ${q.tema}` : 'De tus clases' }; }
        }
      } catch (e) { /* banco general */ }
      const libres = BANCO.filter((b) => !this.ultimas.includes(b[0])), b = (libres.length ? libres : BANCO)[Math.floor(Math.random() * (libres.length || BANCO.length))];
      this.ultimas = this.ultimas.concat(b[0]).slice(-12);
      const op = b[1].slice().sort(() => Math.random() - 0.5);
      return { texto: b[0], def: '', opciones: op, ok: b[1][b[2]], fuente: 'Pregunta general' };
    },
  };
  const LIM_PARTIDA = 2, LIM_DIA = 6;

  /* ════════ logros ════════ */
  const LOGROS = [
    { id: 'primera', n: 'Primera partida', i: '🎮', ok: (s) => s.partidas >= 1 },
    { id: 'diez', n: 'Diez partidas', i: '🔟', ok: (s) => s.partidas >= 10 },
    { id: 'explorador', n: 'Descubre 5 juegos', i: '🧭', ok: (s) => Object.keys(s.desc).length >= 5 },
    { id: 'coleccion', n: 'Descubre todos los juegos', i: '🗺️', ok: (s) => LJ.JUEGOS.every((j) => s.desc[j.id]) },
    { id: 'combo10', n: 'Combo ×10', i: '🔥', ok: (s, r) => r && r.comboMax >= 10 },
    { id: 'combo30', n: 'Combo ×30', i: '☄️', ok: (s, r) => r && r.comboMax >= 30 },
    { id: 'nivel5', n: 'Llega al nivel 5', i: '🚀', ok: (s, r) => r && r.nivel >= 5 },
    { id: 'mil', n: '1.000 puntos en una partida', i: '💯', ok: (s, r) => r && r.puntos >= 1000 },
    { id: 'cincomil', n: '5.000 puntos en una partida', i: '👑', ok: (s, r) => r && r.puntos >= 5000 },
    { id: 'sabio', n: 'Acierta 5 preguntas', i: '🦉', ok: (s) => (s.aciertos || 0) >= 5 },
    { id: 'racha', n: 'Juega 3 días seguidos', i: '📆', ok: (s) => s.racha >= 3 },
    { id: 'decora', n: 'Compra 3 decoraciones', i: '🛋️', ok: (s) => Object.keys(s.decor).length >= 3 },
    { id: 'michi3', n: 'Juega a los 3 juegos de Michi', i: '🐈‍⬛', ok: (s) => ['ovillo', 'invasion', 'mente'].every((id) => s.rec[id] != null) },
    // spec 037
    { id: 'reto1', n: 'Supera tu primer reto', i: '🔥', ok: (s) => (LJ.RETOS || []).some((j) => s.rec[j.id] != null) },
    { id: 'reto6', n: 'Juega 6 retos distintos', i: '🌋', ok: (s) => (LJ.RETOS || []).filter((j) => s.rec[j.id] != null).length >= 6 },
    { id: 'otrahora', n: 'Entra en la otra hora', i: '⏰', ok: (s) => (LJ.RELOJ || []).some((j) => s.rec[j.id] != null) },
    { id: 'reloj6', n: 'Conoce los 6 juegos del reloj', i: '🕰️', ok: (s) => (LJ.RELOJ || []).every((j) => s.desc[j.id]) },
  ];
  const PREMIO_LOGRO = 10;

  /* ════════ interfaz ════════ */
  const CSS = `
#lumi-juegos{position:fixed;inset:0;z-index:2147483200;background:#0b1030;color:#fff;font:500 18px/1.35 system-ui,'Segoe UI',sans-serif;touch-action:none;user-select:none;-webkit-user-select:none;overscroll-behavior:contain}
html.lj-abierto{overflow:hidden!important}html.lj-abierto #lumi-hola{visibility:hidden}
#lumi-juegos canvas.lj-lienzo{position:absolute;inset:0;width:100%;height:100%;display:block}
#lumi-juegos .lj-hud{position:absolute;top:0;left:0;right:0;display:flex;align-items:center;gap:10px;padding:10px 12px;pointer-events:none;font-weight:800;text-shadow:0 2px 0 #0008}
#lumi-juegos .lj-hud .lj-pt{font-size:34px;letter-spacing:.5px;transition:transform .08s}#lumi-juegos .lj-hud .lj-pt.pop{transform:scale(1.18)}
#lumi-juegos .lj-hud .lj-chip{background:#0007;border:2px solid #fff3;border-radius:999px;padding:3px 12px;font-size:18px}
#lumi-juegos .lj-hud .lj-combo{color:#ffd43b}#lumi-juegos .lj-hud .lj-esp{flex:1}
#lumi-juegos .lj-hud button{pointer-events:auto}
#lumi-juegos button{font:inherit;font-weight:800;border-radius:16px;border:3px solid #fff;background:#1c2457;color:#fff;padding:10px 18px;cursor:pointer;min-height:48px;white-space:normal}
#lumi-juegos button:hover{filter:brightness(1.15)}#lumi-juegos button:focus-visible{outline:4px solid #00e5ff;outline-offset:3px}
#lumi-juegos button.pri{background:#ffd60a;color:#111;border-color:#ffd60a;font-size:24px;padding:14px 28px}
#lumi-juegos button.ico{min-width:48px;padding:6px 10px;font-size:22px;background:#0007;border-color:#fff6}
#lumi-juegos .lj-capa{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:16px;background:#0b1030e6;overflow:auto}
#lumi-juegos .lj-capa[hidden]{display:none}
#lumi-juegos .lj-panel{background:#151c48;border:3px solid #ffffff40;border-radius:26px;padding:22px 24px;max-width:920px;width:100%;box-shadow:0 20px 60px #0009;max-height:calc(100% - 8px);overflow:auto}
#lumi-juegos h2{margin:.1em 0 .3em;font-size:34px;line-height:1.15}#lumi-juegos h3{margin:.6em 0 .3em;font-size:22px}
#lumi-juegos .lj-big{font-size:64px;line-height:1}
#lumi-juegos .lj-reglas{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin:12px 0}
#lumi-juegos .lj-regla{background:#0c1236;border-radius:18px;padding:14px;display:flex;gap:12px;align-items:flex-start}
#lumi-juegos .lj-regla b{font-size:40px;line-height:1}
#lumi-juegos .lj-como{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media (max-width:640px){#lumi-juegos .lj-como{grid-template-columns:1fr}}
#lumi-juegos .lj-como>div{background:#0c1236;border-radius:16px;padding:12px}
#lumi-juegos .lj-fila{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-top:14px}
#lumi-juegos .lj-nota{opacity:.85;font-size:16px}
#lumi-juegos .lj-cinta{display:inline-block;background:linear-gradient(90deg,#ff6b6b,#ffd43b,#69db7c,#4dabf7,#b197fc);color:#111;border-radius:999px;padding:4px 14px;font-weight:900;margin-bottom:6px;animation:lj-latido 1s ease-in-out infinite}
@keyframes lj-latido{50%{transform:scale(1.06)}}
#lumi-juegos .lj-anillo{position:relative}#lumi-juegos .lj-anillo i{position:absolute;inset:-7px;border-radius:22px;border:6px solid #00e5ff;clip-path:inset(0 calc(100% - var(--p,0%)) 0 0);pointer-events:none}
#lumi-juegos .lj-opciones{display:grid;gap:12px;margin-top:12px}
#lumi-juegos .lj-opciones button{text-align:left;font-size:22px;padding:16px 18px;background:#0c1236}
#lumi-juegos .lj-opciones button.ok{background:#2b8a3e;border-color:#8ce99a}#lumi-juegos .lj-opciones button.ko{background:#a61e4d;border-color:#ffa8a8}
#lumi-juegos .lj-tabla{width:100%;border-collapse:collapse;font-size:20px}#lumi-juegos .lj-tabla td{padding:6px 4px;border-bottom:1px solid #ffffff20}#lumi-juegos .lj-tabla td:last-child{text-align:right;font-weight:800;color:#ffd43b}
#lumi-juegos .lj-rejilla{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;margin-top:10px}
#lumi-juegos .lj-carta{display:flex;flex-direction:column;align-items:center;gap:4px;text-align:center;padding:14px 8px;background:#0c1236;min-height:150px}
#lumi-juegos .lj-carta .lj-i{font-size:46px}#lumi-juegos .lj-carta.oculto{opacity:.8;border-style:dashed}
#lumi-juegos .lj-tabs{display:flex;gap:8px;flex-wrap:wrap}#lumi-juegos .lj-tabs button[aria-selected=true]{background:#ffd60a;color:#111}
#lumi-juegos .lj-cam{position:absolute;right:12px;bottom:12px;width:220px;border-radius:16px;overflow:hidden;border:3px solid #ff6b6b;background:#000;box-shadow:0 8px 30px #0008;z-index:2}
#lumi-juegos .lj-cam.grande{width:min(46vw,460px)}#lumi-juegos .lj-cam.min .lj-camv{display:none}
#lumi-juegos .lj-camv{position:relative;aspect-ratio:4/3}#lumi-juegos .lj-camv video,#lumi-juegos .lj-camv canvas{display:block;position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
#lumi-juegos .lj-camv video{transform:scaleX(-1)}
#lumi-juegos .lj-camb{display:flex;align-items:center;gap:6px;padding:4px 6px;font-size:13px;font-weight:700;background:#000c}
#lumi-juegos .lj-camb .rec{color:#ff6b6b;animation:lj-rec 1.2s steps(2) infinite}@keyframes lj-rec{50%{opacity:.25}}
#lumi-juegos .lj-camb button{min-height:30px;padding:2px 8px;font-size:13px;border-width:2px;border-radius:10px}
#lumi-juegos .lj-camd{padding:3px 8px 6px;font-size:13px;background:#000c;min-height:20px}
#lumi-juegos .lj-banner{position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);text-align:center;pointer-events:none;font-weight:900;text-shadow:0 4px 0 #0009;animation:lj-banner 1.6s ease-out forwards}
#lumi-juegos .lj-banner b{display:block;font-size:min(13vw,96px);line-height:1}#lumi-juegos .lj-banner small{font-size:26px}
@keyframes lj-banner{0%{opacity:0;transform:translate(-50%,-50%) scale(.4)}15%{opacity:1;transform:translate(-50%,-50%) scale(1.12)}25%{transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-62%) scale(1)}}
#lumi-juegos .lj-toast{position:absolute;left:50%;top:70px;transform:translateX(-50%);background:#ffd60a;color:#111;border-radius:16px;padding:10px 18px;font-weight:900;font-size:20px;box-shadow:0 8px 24px #0008;animation:lj-toast 3.2s ease forwards;pointer-events:none;z-index:3}
@keyframes lj-toast{0%{opacity:0;transform:translate(-50%,-20px)}10%,85%{opacity:1;transform:translate(-50%,0)}100%{opacity:0}}
#lumi-juegos .lj-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
#lumi-juegos .lj-novisto{position:absolute;left:12px;bottom:22px;max-width:calc(100% - 262px);background:#000c;border:2px solid #ffd43b;border-radius:14px;padding:8px 16px;font-weight:800;pointer-events:none}
@media (max-width:560px){#lumi-juegos .lj-novisto{left:50%;bottom:auto;top:128px;transform:translateX(-50%);max-width:calc(100% - 24px);text-align:center}}
#lumi-juegos .lj-historia{background:linear-gradient(135deg,#2a1d5c,#3b1f4a);border-left:6px solid #ffd43b;border-radius:14px;padding:10px 16px;margin:10px 0;font-style:italic;font-size:19px}
#lumi-juegos .lj-cinta.fuego{background:linear-gradient(90deg,#ff922b,#ff4d4d,#ffd43b)}
#lumi-juegos .lj-cinta.reloj{background:linear-gradient(90deg,#b197fc,#ffd43b,#66d9e8)}
#lumi-juegos.lj-reloj{background:#05030f}
#lumi-juegos.lj-reloj .lj-capa{background:#05030f8c}
#lumi-juegos.lj-reloj .lj-panel{background:#120c2bdd;border-color:#ffd43b66;box-shadow:0 0 60px #b197fc44,0 20px 60px #000c;backdrop-filter:blur(3px)}
#lumi-juegos.lj-reloj button.pri{background:linear-gradient(90deg,#ffd43b,#ffa94d)}
#lumi-juegos .lj-cap{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0}#lumi-juegos .lj-cap span{background:#0c1236;border:2px solid #ffffff30;border-radius:999px;padding:3px 12px;font-size:16px}#lumi-juegos .lj-cap span.ok{border-color:#ffd43b;color:#ffd43b}
#lumi-juegos .lj-carta.fuego{border-color:#ff922b}#lumi-juegos .lj-carta.reloj{border-color:#b197fc}
html[data-aula-profile=vision] #lumi-juegos{font-size:22px}html[data-aula-profile=vision] #lumi-juegos .lj-hud .lj-pt{font-size:44px}html[data-aula-profile=vision] #lumi-juegos h2{font-size:42px}
html[data-aula-profile=dislexia] #lumi-juegos{font-family:Verdana,Tahoma,sans-serif;letter-spacing:.03em}
@media (prefers-reduced-motion:reduce){#lumi-juegos *{animation-duration:.01ms!important;animation-iteration-count:1!important}}
@media (forced-colors:active){#lumi-juegos button{border:3px solid ButtonText}}`;

  let raiz = null, lienzo = null, g = null, hud = null, capa = null, vivo = null, camBox = null, camCv = null, inert0 = false, foco0 = null;
  let W = 0, H = 0, DPR = 1;
  const M = { pantalla: null, id: null, def: null, inst: null, origen: '', bucle: 0, tPrev: 0, pausa: false };

  function construye() {
    if (raiz) return;
    if (!doc.getElementById('lumi-juegos-css2')) doc.head.append(h('style', { id: 'lumi-juegos-css2', text: CSS }));
    lienzo = h('canvas', { class: 'lj-lienzo', 'aria-hidden': 'true' });
    hud = h('div', { class: 'lj-hud' });
    capa = h('div', { class: 'lj-capa' });
    vivo = h('div', { class: 'lj-sr', 'aria-live': 'polite', role: 'status' });
    raiz = h('div', { id: 'lumi-juegos', tabindex: '-1', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Sala de juegos de Lumi' }, lienzo, hud, capa, vivo);
    doc.documentElement.append(raiz);
    g = lienzo.getContext('2d', { alpha: false, desynchronized: true }) || lienzo.getContext('2d');
    const mide = () => { DPR = Math.min(2, window.devicePixelRatio || 1); W = raiz.clientWidth; H = raiz.clientHeight; lienzo.width = Math.round(W * DPR); lienzo.height = Math.round(H * DPR); g.setTransform(DPR, 0, 0, DPR, 0, 0); J.W = W; J.H = H; if (M.inst && M.inst.redimensiona) M.inst.redimensiona(W, H); };
    mide(); raiz._mide = mide; window.addEventListener('resize', mide);
    // puntero
    const pos = (e) => { const r = lienzo.getBoundingClientRect(); return { x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1) }; };
    lienzo.addEventListener('pointerdown', (e) => { Son.init(); const p = pos(e); Object.assign(E.ptr, p, { down: true, t: performance.now() }); E.golpes.push({ x: p.x, y: p.y, vx: 0, vy: 0, f: 3, toque: true }); try { lienzo.setPointerCapture(e.pointerId); } catch (x) { /* */ } });
    lienzo.addEventListener('pointermove', (e) => { const p = pos(e); if (E.ptr.down || e.pointerType === 'mouse') Object.assign(E.ptr, p, { t: performance.now() }); });
    const sube = () => { E.ptr.down = false; }; lienzo.addEventListener('pointerup', sube); lienzo.addEventListener('pointercancel', sube);
    raiz.addEventListener('keydown', teclaAbajo, true); raiz.addEventListener('keyup', (e) => E.teclas.delete(e.key === 'Spacebar' ? ' ' : e.key));
    doc.addEventListener('visibilitychange', () => { if (doc.hidden && M.pantalla === 'juego') pausar(); });
    // la esquinita de la cámara
    camCv = h('canvas', { width: 320, height: 240 });
    camBox = h('div', { class: 'lj-cam', hidden: true, role: 'group', 'aria-label': 'Lo que ve la cámara' },
      h('div', { class: 'lj-camv' }, camCv),
      h('div', { class: 'lj-camb' }, h('span', { class: 'rec', text: '●' }), h('span', { text: 'Cámara activa' }), h('span', { style: 'flex:1' }),
        h('button', { type: 'button', title: 'Hacer más grande o más pequeño', 'aria-label': 'Cambiar el tamaño de la cámara', text: '⤢', onclick: () => camBox.classList.toggle('grande') }),
        h('button', { type: 'button', title: 'Ocultar o mostrar la imagen', 'aria-label': 'Ocultar o mostrar la imagen de la cámara', text: '👁', onclick: () => camBox.classList.toggle('min') })),
      h('div', { class: 'lj-camd', 'aria-live': 'off' }));
    raiz.append(camBox);
  }
  const anuncia = (t) => { vivo.textContent = ''; setTimeout(() => { vivo.textContent = t; }, 30); };
  const toast = (t) => { const x = h('div', { class: 'lj-toast', role: 'status', text: t }); raiz.append(x); setTimeout(() => x.remove(), 3300); };
  const banner = (t, sub = '') => { const x = h('div', { class: 'lj-banner', 'aria-hidden': 'true' }, h('b', { text: t }), sub ? h('small', { text: sub }) : null); raiz.append(x); setTimeout(() => x.remove(), 1700); };

  function abreSala(origen) {
    construye();
    if (!doc.documentElement.classList.contains('lj-abierto')) {
      foco0 = doc.activeElement; inert0 = !!doc.body.inert; doc.body.inert = true;
      doc.documentElement.classList.add('lj-abierto'); window.__lumiJugando = true;
      window.dispatchEvent(new CustomEvent('lumi:juego', { detail: { abierto: true } }));
      try { speechSynthesis.cancel(); } catch (e) { /* */ }
    }
    M.origen = origen || M.origen;
  }
  function cierraSala() {
    pararBucle(); Musica.soltar(); Cam.apagar(); M.inst = null; M.pantalla = null;
    if (raiz) { window.removeEventListener('resize', raiz._mide); raiz.remove(); raiz = null; }
    doc.documentElement.classList.remove('lj-abierto'); doc.body.inert = inert0; window.__lumiJugando = false;
    window.dispatchEvent(new CustomEvent('lumi:juego', { detail: { abierto: false } }));
    try { if (LJ.pintarCasa) LJ.pintarCasa(); } catch (e) { /* */ }
    try { if (foco0 && foco0.focus) foco0.focus(); } catch (e) { /* */ }
  }
  // Tab no se escapa del diálogo
  function teclaAbajo(e) {
    const k = e.key === 'Spacebar' ? ' ' : e.key;
    if (k === 'Tab') {
      const f = [...raiz.querySelectorAll('button, [href], input, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.closest('[hidden]') && x.offsetParent !== null);
      if (!f.length) return; const i = f.indexOf(doc.activeElement);
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      return;
    }
    if (M.pantalla === 'juego') {
      if (k === 'Escape' || k === 'p' || k === 'P') { e.preventDefault(); pausar(); return; }
      if (k === 'm' || k === 'M') { e.preventDefault(); alternaSonido(); return; }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Enter', 'z', 'x', 'a', 's', 'd', 'f', 'j', 'k', '1', '2', '3', '4', '5', '6', 'g', 'h', 'l', 'ñ'].includes(k)) {
        e.preventDefault(); if (!E.teclas.has(k)) { E.teclas.add(k); if (M.inst && M.inst.tecla) M.inst.tecla(k); }
      }
      return;
    }
    if (k === 'Escape') { e.preventDefault(); const b = capa.querySelector('[data-esc]'); if (b) b.click(); return; }
    if (/^[1-9]$/.test(k)) { const b = capa.querySelector(`[data-n="${k}"]`); if (b && !b.disabled) { e.preventDefault(); b.click(); } }
  }
  const alternaSonido = () => { const s = LJ.st.get(); s.sonido = !s.sonido; LJ.st.save(); pintaHud(); anuncia(s.sonido ? 'Sonido activado' : 'Sonido apagado'); };

  /* ════════ el contexto que recibe cada juego ════════ */
  const emojis = new Map();
  const J = {
    W: 0, H: 0, t: 0, nivel: 1, dif: 1, puntos: 0, combo: 0, comboMax: 0, vidas: 3, vidasMax: 3, invul: 0, E,
    rnd: (a = 0, b = 1) => a + Math.random() * (b - a), rndi: (a, b) => Math.floor(a + Math.random() * (b - a + 1)), elige: (arr) => arr[Math.floor(Math.random() * arr.length)],
    quieto, perfil, sfx: (n, k) => Son.sfx(n, k), tono: (f, d, t, v) => Son.tono(f, d, t, v), ruido: (d, v, f) => Son.ruido(d, v, f), anuncia, banner, toast,
    vibra: (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* */ } },
    retardo: () => (E.fuente === 'camara' && Cam.estado === 'lista' ? clamp((Cam.lat || 0) / 1000, 0, 0.35) : 0),
    musica: (bpm, o) => Musica.empezar(bpm, o), tiempoMusica: () => Musica.ahora(), beat: () => 60 / Musica.bpm, cancion: () => !!Musica.can,
    pt: [], tx: [], shake: 0, flash: null,
    puntosMas(n, x, y, txt, color) { J.puntos += n; if (x != null) J.texto(x, y, txt || `+${n}`, { color: color || '#ffd43b' }); pintaHud(true); },
    acierto(base, x, y, txt) {
      J.combo++; J.comboMax = Math.max(J.comboMax, J.combo);
      const mult = Math.min(8, 1 + Math.floor(J.combo / 5)), n = Math.round(base * mult);
      J.puntos += n; Son.sfx('punto', J.combo);
      if (x != null) J.texto(x, y, txt || (mult > 1 ? `+${n} ×${mult}` : `+${n}`), { color: mult > 1 ? '#ffa94d' : '#ffd43b', tam: mult > 1 ? 30 : 26 });
      if (J.combo % 10 === 0) { Son.sfx('combo'); banner(`¡Combo ×${J.combo}!`, '🔥'); anuncia(`Combo de ${J.combo}`); J.vibra(30); }
      pintaHud(true); return n;
    },
    fallo() { if (J.combo >= 5) { Son.sfx('golpe_suave'); } J.combo = 0; pintaHud(); },
    pierde(motivo) {
      if (J.invul > 0 || M.pantalla !== 'juego') return false;
      J.vidas--; J.combo = 0; J.invul = 1.3; Son.sfx('pierde'); J.sacude(14); J.destello('#ff3b3b', 0.28); J.vibra(80);
      anuncia(J.vidas > 0 ? `${motivo || 'Ay'}. Te quedan ${J.vidas} vidas.` : `${motivo || 'Ay'}. Sin vidas.`);
      pintaHud();
      if (J.vidas <= 0) setTimeout(() => sinVidas(), 450);
      return true;
    },
    terminar() { if (M.pantalla === 'juego') setTimeout(() => finPartida(), 300); },
    sacude(px) { if (!quieto()) J.shake = Math.max(J.shake, px); },
    destello(color, a = 0.2) { const ahora = performance.now(); if (J.flash && ahora - J.flash.t0 < 340) return; J.flash = { color, a: Math.min(0.3, a), t: 0.25, t0: ahora }; },   // nunca más de 3 por segundo
    particulas(x, y, o = {}) {
      const n = Math.round((o.n || 14) * (quieto() ? 0.4 : 1));
      for (let i = 0; i < n && J.pt.length < 420; i++) {
        const a = o.ang != null ? o.ang + (Math.random() - 0.5) * (o.abre || 1) : Math.random() * Math.PI * 2, v = (o.vel || 260) * (0.35 + Math.random() * 0.8);
        J.pt.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: o.grav == null ? 500 : o.grav, v: o.vida || 0.8, v0: o.vida || 0.8, c: o.color ? (Array.isArray(o.color) ? J.elige(o.color) : o.color) : null, e: o.emoji ? (Array.isArray(o.emoji) ? J.elige(o.emoji) : o.emoji) : null, s: o.tam || 6, r: Math.random() * 6 });
      }
    },
    confeti(x, y, n = 40) { J.particulas(x, y, { n, color: ['#ff6b6b', '#ffd43b', '#69db7c', '#4dabf7', '#b197fc', '#f783ac'], vel: 520, vida: 1.4, grav: 700, tam: 7 }); },
    texto(x, y, s, o = {}) { if (J.tx.length < 40) J.tx.push({ x, y, s, c: o.color || '#fff', tam: o.tam || 26, v: o.vida || 0.9, v0: o.vida || 0.9 }); },
    emoji(ch, x, y, tam, rot = 0, alpha = 1) {
      const t = Math.max(8, Math.round(tam / 4) * 4), k = ch + '|' + t;
      let c = emojis.get(k);
      if (!c) {
        c = doc.createElement('canvas'); const s = Math.ceil(t * 1.35); c.width = c.height = s;
        const x2 = c.getContext('2d'); x2.font = `${t}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.fillText(ch, s / 2, s / 2 + t * 0.06);
        if (emojis.size > 600) emojis.clear(); emojis.set(k, c);
      }
      const s = c.width * (tam / t);
      if (rot || alpha !== 1) { g.save(); g.globalAlpha = alpha; g.translate(x, y); g.rotate(rot); g.drawImage(c, -s / 2, -s / 2, s, s); g.restore(); }
      else g.drawImage(c, x - s / 2, y - s / 2, s, s);
    },
    fondo(c1, c2) { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, c1); gr.addColorStop(1, c2); g.fillStyle = gr; g.fillRect(-40, -40, W + 80, H + 80); },
    // Lumi y Michi dibujados (los mismos colores que en su casa)
    lumi(x, y, r, o = {}) {
      g.save(); g.translate(x, y); if (o.rot) g.rotate(o.rot);
      g.fillStyle = o.color || '#4b6bfb'; g.beginPath(); g.ellipse(0, r * 0.55, r * 0.8, r * 0.6, 0, 0, Math.PI * 2); g.fill();          // cuerpo
      g.fillStyle = '#ffd2a6'; g.beginPath(); g.arc(0, -r * 0.15, r * 0.72, 0, Math.PI * 2); g.fill();                                       // cara
      g.fillStyle = o.color || '#4b6bfb'; g.beginPath(); g.arc(0, -r * 0.3, r * 0.76, Math.PI * 1.05, Math.PI * 1.95); g.fill();               // pelo
      g.fillStyle = '#2f3b6b';
      if (o.dormido) { g.lineWidth = r * 0.08; g.strokeStyle = '#2f3b6b'; [-1, 1].forEach((s) => { g.beginPath(); g.arc(s * r * 0.26, -r * 0.1, r * 0.13, 0.1, Math.PI - 0.1); g.stroke(); }); }
      else [-1, 1].forEach((s) => { g.beginPath(); g.ellipse(s * r * 0.26, -r * 0.12, r * 0.1, r * (o.parpadea ? 0.02 : 0.15), 0, 0, Math.PI * 2); g.fill(); });
      g.fillStyle = '#ff8fab88'; [-1, 1].forEach((s) => { g.beginPath(); g.arc(s * r * 0.45, r * 0.12, r * 0.12, 0, Math.PI * 2); g.fill(); });
      g.strokeStyle = '#2f3b6b'; g.lineWidth = r * 0.07; g.beginPath(); g.arc(0, r * 0.08, r * (o.boca === 'o' ? 0.1 : 0.2), o.boca === 'o' ? 0 : 0.2, o.boca === 'o' ? Math.PI * 2 : Math.PI - 0.2); g.stroke();
      if (o.gorro) { g.fillStyle = '#4dabf7'; g.beginPath(); g.moveTo(-r * 0.7, -r * 0.55); g.quadraticCurveTo(0, -r * 1.9, r * 0.9, -r * 1.1); g.lineTo(r * 0.7, -r * 0.55); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(r * 0.95, -r * 1.1, r * 0.16, 0, Math.PI * 2); g.fill(); }
      g.restore();
    },
    michi(x, y, r, o = {}) {
      g.save(); g.translate(x, y); if (o.esc) g.scale(o.esc, o.esc); if (o.mira < 0) g.scale(-1, 1);
      const c = o.malo ? '#3b1f0e' : '#f29b38';
      g.fillStyle = c; g.beginPath(); g.ellipse(0, r * 0.35, r * 0.85, r * 0.6, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(r * 0.55, -r * 0.2, r * 0.55, 0, Math.PI * 2); g.fill();
      [[0.2, -0.55], [0.85, -0.6]].forEach(([a, b]) => { g.beginPath(); g.moveTo(r * a, r * b); g.lineTo(r * (a + 0.12), r * (b - 0.4)); g.lineTo(r * (a + 0.32), r * (b + 0.05)); g.fill(); });
      g.strokeStyle = c; g.lineWidth = r * 0.18; g.lineCap = 'round'; g.beginPath(); g.moveTo(-r * 0.8, r * 0.3); g.quadraticCurveTo(-r * 1.4, -r * 0.2, -r * 1.1, -r * 0.7); g.stroke();
      g.fillStyle = o.malo ? '#ff2d2d' : '#2b2d42'; [0.38, 0.78].forEach((a) => { g.beginPath(); g.ellipse(r * a, -r * 0.25, r * 0.09, r * (o.malo ? 0.05 : 0.13), 0, 0, Math.PI * 2); g.fill(); });
      g.restore();
    },
    estrellasPor: null,
  };

  /* ════════ HUD ════════ */
  let hudPop = 0;
  function pintaHud(pop) {
    if (!hud) return;
    if (M.pantalla !== 'juego' && M.pantalla !== 'pausa') { hud.hidden = true; return; }
    hud.hidden = false;
    const s = LJ.st.get(), mult = Math.min(8, 1 + Math.floor(J.combo / 5));
    if (!hud.firstChild) {
      hud.append(h('span', { class: 'lj-pt', 'aria-label': 'Puntos' }), h('span', { class: 'lj-chip lj-combo' }), h('span', { class: 'lj-chip lj-vidas', 'aria-label': 'Vidas' }),
        h('span', { class: 'lj-chip lj-niv' }), h('span', { class: 'lj-esp' }),
        h('button', { type: 'button', class: 'ico lj-son', 'aria-label': 'Sonido', onclick: alternaSonido }),
        h('button', { type: 'button', class: 'ico', 'aria-label': 'Pausa', text: '⏸', onclick: () => pausar() }));
    }
    hud.querySelector('.lj-pt').textContent = fmt(J.puntos);
    const cb = hud.querySelector('.lj-combo'); cb.textContent = J.combo >= 3 ? `🔥 ${J.combo}${mult > 1 ? '  ×' + mult : ''}` : ''; cb.hidden = J.combo < 3;
    hud.querySelector('.lj-vidas').textContent = '❤️'.repeat(Math.max(0, J.vidas)) + '🤍'.repeat(Math.max(0, J.vidasMax - J.vidas));
    hud.querySelector('.lj-niv').textContent = `Nivel ${J.nivel}`;
    hud.querySelector('.lj-son').textContent = s.sonido ? '🔊' : '🔇';
    if (pop) { const p = hud.querySelector('.lj-pt'); p.classList.add('pop'); clearTimeout(hudPop); hudPop = setTimeout(() => p.classList.remove('pop'), 90); }
  }

  /* ════════ bucle ════════ */
  const umbral = (n) => (M.def.nivelCada || 300) * (n - 1) * n / 2;
  function bucle(t) {
    M.bucle = requestAnimationFrame(bucle);
    const dt = clamp((t - (M.tPrev || t)) / 1000, 0, 0.05); M.tPrev = t;
    const enJuego = M.pantalla === 'juego' && M.inst;
    if (raiz && raiz._mide && (raiz.clientWidth !== J.W || raiz.clientHeight !== J.H || Math.min(2, window.devicePixelRatio || 1) !== DPR || lienzo.width !== Math.round(J.W * DPR) || lienzo.height !== Math.round(J.H * DPR))) raiz._mide();
    if (enJuego) {
      E.actualiza(dt);
      J.t += dt; J.invul = Math.max(0, J.invul - dt);
      try { M.inst.paso(dt, E); } catch (err) { console.error('[juego]', err); }
      while (J.puntos >= umbral(J.nivel + 1)) {
        J.nivel++; J.dif = 1 + (J.nivel - 1) * (perfil() === 'cognitiva' ? 0.1 : 0.16);
        Son.sfx('nivel'); banner(`¡Nivel ${J.nivel}!`, J.nivel % 3 === 0 ? 'Más rápido 💨' : '⭐'); anuncia(`Nivel ${J.nivel}`); J.confeti(W / 2, H * 0.4, 30); pintaHud();
        if (M.inst.alNivel) M.inst.alNivel(J.nivel);
      }
      E.golpes.length = 0;
    } else if (M.pantalla === 'reglas' && M.def) E.actualiza(dt);
    pinta(dt, enJuego);
    pintaCam();
    if (M.pantalla === 'reglas') manoParaEmpezar(dt);
  }
  function pinta(dt, enJuego) {
    g.save();
    if (J.shake > 0.3) { g.translate((Math.random() - 0.5) * J.shake, (Math.random() - 0.5) * J.shake); J.shake *= Math.pow(0.0015, dt); } else J.shake = 0;
    if (M.inst) { try { M.inst.pinta(g, J); } catch (err) { console.error('[juego]', err); } }
    else if (M.def && M.def.fondo) { try { M.def.fondo(g, J, dt); } catch (err) { J.fondo('#05030f', '#1b1240'); } }
    else J.fondo('#0b1030', '#1b2463');
    // partículas
    for (let i = J.pt.length - 1; i >= 0; i--) {
      const p = J.pt[i]; if (enJuego || M.pantalla === 'fin') { p.v -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += dt * 4; }
      if (p.v <= 0) { J.pt.splice(i, 1); continue; }
      const a = clamp(p.v / p.v0, 0, 1);
      if (p.e) J.emoji(p.e, p.x, p.y, p.s * 3, p.r * 0.3, a); else { g.globalAlpha = a; g.fillStyle = p.c || '#fff'; g.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s * 0.7); g.globalAlpha = 1; }
    }
    for (let i = J.tx.length - 1; i >= 0; i--) {
      const x = J.tx[i]; if (enJuego) { x.v -= dt; x.y -= 60 * dt; } if (x.v <= 0) { J.tx.splice(i, 1); continue; }
      const a = clamp(x.v / x.v0 * 1.6, 0, 1), s = x.tam * (1 + Math.max(0, x.v - x.v0 + 0.15) * 2);
      g.globalAlpha = a; g.font = `900 ${s}px system-ui,sans-serif`; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = '#000a'; g.strokeText(x.s, x.x, x.y); g.fillStyle = x.c; g.fillText(x.s, x.x, x.y); g.globalAlpha = 1;
    }
    // cursor de tu mano / dedo
    if (enJuego && M.def.cursor !== false) {
      const cx = E.x * W, cy = E.y * H;
      g.lineWidth = 4; g.strokeStyle = E.pinza ? '#ffd43b' : '#00e5ffcc'; g.beginPath(); g.arc(cx, cy, E.pinza ? 12 : 18, 0, Math.PI * 2); g.stroke();
      if (E.fuente === 'camara') { g.fillStyle = '#00e5ff'; g.beginPath(); g.arc(cx, cy, 4, 0, Math.PI * 2); g.fill(); }
    }
    if (J.flash) { J.flash.t -= dt; if (J.flash.t <= 0) J.flash = null; else { g.globalAlpha = J.flash.a * (J.flash.t / 0.25); g.fillStyle = J.flash.color; g.fillRect(0, 0, W, H); g.globalAlpha = 1; } }
    if (J.invul > 0 && enJuego && Math.floor(J.invul * 8) % 2 === 0) { g.strokeStyle = '#ff6b6b'; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6); }
    g.restore();
    // aviso «no te veo»
    const nv = raiz.querySelector('.lj-novisto'), conCam = enJuego && E.fuente === 'camara' && Cam.estado === 'lista', falta = conCam && !E.hay && performance.now() - E._visto > 900;
    // spec 046: si la culpa es de la luz, se dice qué hacer (enciende una lámpara, ponte de cara a la luz)
    const LZ = conCam && Cam.luzEst, luz = LZ && (LZ.tipo === 'oscuro' || (LZ.tipo === 'contra' && falta)) ? LZ.aviso : '';
    const aviso = luz || (falta ? (M.def.control.includes('pose') ? '👀 No te veo: ponte de pie o aléjate un poco de la cámara' : M.def.control.includes('cara') ? '👀 Mira a la cámara' : '👀 No veo tu mano: ponla delante de la cámara') : '');
    if (aviso && !nv) raiz.append(h('div', { class: 'lj-novisto', role: 'status', text: aviso }));
    else if (aviso && nv.textContent !== aviso) nv.textContent = aviso;
    if (!aviso && nv) nv.remove();
  }
  function empezarBucle() { if (!M.bucle) { M.tPrev = 0; M.bucle = requestAnimationFrame(bucle); } }
  function pararBucle() { cancelAnimationFrame(M.bucle); M.bucle = 0; }

  /* ════════ esquinita de la cámara: tu imagen, el esqueleto y lo que se detecta ════════ */
  const HUESOS_MANO = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
  const HUESOS_POSE = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [24, 26], [25, 27], [26, 28], [0, 11], [0, 12]];
  let camT = 0;
  function pintaCam() {
    if (!camBox) return;
    const activa = Cam.video && (Cam.estado === 'lista' || Cam.estado === 'pausada');
    camBox.hidden = !activa; if (!activa) return;
    const vv = camBox.querySelector('video');
    if (vv !== Cam.video) { if (vv) vv.remove(); camBox.querySelector('.lj-camv').prepend(Cam.video); }
    const now = performance.now(); if (now - camT < 33) return; camT = now;
    const c = camCv.getContext('2d'), w = camCv.width, hh = camCv.height, r = Cam.res;
    c.clearRect(0, 0, w, hh);
    if (!r) return;
    const X = (x) => (1 - x) * w, Y = (y) => y * hh, txt = [];
    c.lineWidth = 3; c.lineCap = 'round';
    r.manos.forEach((a, i) => {
      c.strokeStyle = i ? '#ffd43b' : '#00e5ff'; c.beginPath();
      HUESOS_MANO.forEach(([p, q]) => { c.moveTo(X(a[p * 3]), Y(a[p * 3 + 1])); c.lineTo(X(a[q * 3]), Y(a[q * 3 + 1])); }); c.stroke();
      c.fillStyle = '#fff'; for (let j = 0; j < 21; j++) { c.beginPath(); c.arc(X(a[j * 3]), Y(a[j * 3 + 1]), j === 8 ? 5 : 2.5, 0, Math.PI * 2); c.fill(); }
    });
    if (r.pose) {
      const p = r.pose; c.strokeStyle = '#69db7c'; c.beginPath();
      HUESOS_POSE.forEach(([a, b]) => { if (p[a * 4 + 3] > 0.4 && p[b * 4 + 3] > 0.4) { c.moveTo(X(p[a * 4]), Y(p[a * 4 + 1])); c.lineTo(X(p[b * 4]), Y(p[b * 4 + 1])); } }); c.stroke();
    }
    if (r.cara) { const q = r.cara.p; c.fillStyle = '#f783ac'; for (let j = 0; j < q.length / 3; j++) { c.beginPath(); c.arc(X(q[j * 3]), Y(q[j * 3 + 1]), 3, 0, Math.PI * 2); c.fill(); } }
    if (r.manos.length) txt.push(`✋ ${r.manos.length} mano${r.manos.length > 1 ? 's' : ''}`);
    if (E.fuente === 'camara') { if (E.pinza) txt.push('🤏 pellizco'); else if (E.puno) txt.push('✊ puño'); else if (E.abierta && r.manos.length) txt.push('🖐 abierta'); }
    if (E.gesto && M.id === 'simon') txt.push('gesto: ' + E.gesto);
    if (r.pose) txt.push('🧍 cuerpo' + (Math.abs(E.inclina) > 0.15 ? (E.inclina > 0 ? ' →' : ' ←') : '') + (E.arriba.der ? ' · 🙋 dcha' : '') + (E.arriba.izq ? ' · 🙋 izda' : ''));
    if (r.cara) txt.push('🙂 cara' + (E.boca ? ' · 😮' : ''));
    const d = camBox.querySelector('.lj-camd');
    d.textContent = (txt.join(' · ') || 'Buscando…') + ` · ${Math.round(Cam.lat)} ms` + (Cam.delegado === 'CPU' ? ' · procesador' : '')
      + (Cam.luz && (Math.abs(Cam.luz.b - 1) > 0.06 || Cam.luz.c > 1.06) ? ' · 💡 luz realzada' : '');
  }

  /* ════════ pantallas ════════ */
  const pon = (nombre, panel, foco) => {
    M.pantalla = nombre; capa.hidden = !panel; capa.replaceChildren(); if (panel) capa.append(panel);
    pintaHud(); setTimeout(() => { const f = foco || capa.querySelector('button.pri') || capa.querySelector('button'); if (f) f.focus(); }, 30);
  };
  const usaCamara = () => LJ.st.get().cam && M.def && M.def.control && M.def.control.length;
  let manoT = 0;
  function manoParaEmpezar(dt) {
    const b = capa.querySelector('.lj-empieza'); if (!b) return;
    const arriba = E.fuente === 'camara' && E.hay && ((E.manos.length && E.py < 0.42) || E.arriba.der || E.arriba.izq);
    manoT = arriba ? manoT + dt : Math.max(0, manoT - dt * 2);
    b.style.setProperty('--p', `${Math.round(clamp(manoT / 1, 0, 1) * 100)}%`);
    if (manoT >= 1) { manoT = 0; b.click(); }
  }

  function reglas(id, o = {}) {
    const def = LJ.defs[id], meta = LJ.porId(id), st = LJ.st.get();
    M.id = id; M.def = def; M.inst = null; J.pt.length = 0; J.tx.length = 0; E.reset();
    let nuevo = false;
    if (!st.desc[id]) { st.desc[id] = Date.now(); LJ.st.save(); nuevo = true; }
    const camEst = h('p', { class: 'lj-nota', role: 'status' });
    const quiereCam = h('input', { type: 'checkbox', id: 'lj-usacam' }); quiereCam.checked = !!st.cam;
    const empezar = h('button', { type: 'button', class: 'pri lj-empieza lj-anillo', 'data-n': '1', onclick: () => cuentaAtras() }, '▶ ¡A jugar!', h('i'));
    const vidaBtn = h('button', { type: 'button', 'data-n': '2', onclick: () => vidaExtraAntes(vidaBtn) }, '❤️ +1 vida (responde una pregunta)');
    if (st.contHoy >= LIM_DIA || M.vidaPedida) vidaBtn.disabled = true;
    const rec = st.rec[id];
    raiz.classList.toggle('lj-reloj', !!meta.reloj);
    const capHechos = (st.cap && st.cap[id]) || 0;
    const panel = h('div', { class: 'lj-panel' },
      nuevo && o.descubre ? h('div', { class: 'lj-cinta', text: meta.reto ? '🔥 ¡Has descubierto un reto!' : meta.reloj ? '⏰ ¡Has encontrado un juego de la otra hora!' : '🔓 ¡Has descubierto un juego secreto!' }) : null,
      meta.reto ? h('div', { class: 'lj-cinta fuego', text: `🔥 RETO · la versión difícil de «${(LJ.porId(meta.base) || {}).n || ''}» · monedas ×2` }) : null,
      meta.reloj ? h('div', { class: 'lj-cinta reloj', text: '⏰ LA OTRA HORA · monedas ×3' }) : null,
      meta.historia ? h('p', { class: 'lj-historia', text: meta.historia }) : null,
      meta.caps ? h('div', { class: 'lj-cap', 'aria-label': 'Capítulos' }, meta.caps.map((c, i) => h('span', { class: i < capHechos ? 'ok' : '', text: `${i < capHechos ? '✔' : i + 1} · ${c}` }))) : null,
      h('div', { class: 'lj-fila', style: 'margin-top:0' }, h('span', { class: 'lj-big', 'aria-hidden': 'true', text: meta.i }), h('div', {}, h('h2', { text: meta.n }), h('div', { class: 'lj-nota', text: rec ? `🏆 Tu récord: ${fmt(rec)} puntos` : 'Aún no tienes récord: ¡a por él!' }))),
      h('div', { class: 'lj-reglas' }, def.reglas.map((r) => h('div', { class: 'lj-regla' }, h('b', { 'aria-hidden': 'true', text: r[0] }), h('span', { text: r[1] })))),
      h('div', { class: 'lj-como' },
        h('div', {}, h('h3', { text: '📷 Con la cámara' }), h('p', { text: def.camara }), h('label', { style: 'display:flex;gap:10px;align-items:center;cursor:pointer' }, quiereCam, 'Usar la cámara')),
        h('div', {}, h('h3', { text: '👆 Sin cámara' }), h('p', { text: def.toque }))),
      camEst,
      h('div', { class: 'lj-fila' }, empezar, vidaBtn,
        h('button', { type: 'button', 'data-n': '3', onclick: () => leeReglas(meta, def) }, '🔊 Escuchar las reglas'),
        h('button', { type: 'button', 'data-esc': '1', onclick: () => salirA() }, '🚪 Salir')),
      h('p', { class: 'lj-nota', text: 'La cámara solo mira para que puedas jugar con el cuerpo: todo se queda en tu ordenador y no se graba nada. Verás lo que detecta en la esquinita.' }));
    pon('reglas', panel, empezar);
    if (nuevo && o.descubre) { Son.init(); Son.sfx('descubre'); J.confeti(W / 2, H * 0.25, 60); anuncia(`¡Has descubierto ${meta.n}!`); }
    pintaHud(); empezarBucle();
    const prepara = () => {
      if (!quiereCam.checked) { Cam.apagar(); camEst.textContent = '👆 Jugarás con el dedo, el ratón o el teclado.'; return; }
      Cam.encender(def.control, (e, m) => {
        camEst.textContent = e === 'cargando' ? '⏳ ' + m : e === 'lista' ? `✅ Cámara lista (${Cam.delegado === 'GPU' ? 'tarjeta gráfica' : 'procesador'}). Levanta la mano ✋ 1 segundo para empezar, o pulsa el botón.` : '👆 ' + m;
      });
    };
    quiereCam.addEventListener('change', () => { st.cam = quiereCam.checked; LJ.st.save(); prepara(); });
    prepara();
  }
  function leeReglas(meta, def) {
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(`${meta.n}. ${def.reglas.map((r) => r[1]).join('. ')}. Con la cámara: ${def.camara}. Sin cámara: ${def.toque}`); u.lang = 'es-ES'; speechSynthesis.speak(u); } catch (e) { /* */ }
  }
  async function vidaExtraAntes(btn) {
    btn.disabled = true; M.vidaPedida = true;
    const ok = await pregunta('Responde bien y empiezas con una vida más ❤️');
    M.vidaExtra = ok;
    reglas(M.id, {});
  }
  function cuentaAtras() {
    Son.init(); try { speechSynthesis.cancel(); } catch (e) { /* */ }
    const def = M.def;
    J.t = 0; J.nivel = 1; J.dif = 1; J.puntos = 0; J.combo = 0; J.comboMax = 0; J.vidasMax = (def.vidas || 3) + (M.vidaExtra ? 1 : 0); J.vidas = J.vidasMax; J.invul = 0; J.pt.length = 0; J.tx.length = 0;
    M.vidaExtra = false; M.vidaPedida = false; M.conts = 0;
    E.reset(); E.calibra();
    M.inst = def.crear(J); if (M.inst.redimensiona) M.inst.redimensiona(W, H);
    pon('cuenta', null); hud.hidden = true;
    const n = [3, 2, 1]; let i = 0;
    const paso = () => {
      if (M.pantalla !== 'cuenta') return;
      if (i < 3) { banner(String(n[i]), i === 0 ? (E.fuente === 'camara' ? 'Quédate quieto un momento…' : '') : ''); Son.sfx('cuenta'); i++; setTimeout(paso, 700); return; }
      E.calibra(); banner('¡YA!'); Son.sfx('ya'); M.pantalla = 'juego'; pintaHud(); musicaDelJuego(); anuncia(`Empieza ${LJ.porId(M.id).n}`); raiz.focus({ preventScroll: true });
    };
    paso();
  }
  function musicaDelJuego() { const m = M.def.musica || {}; if (m.cancion || m.bpm !== 0) J.musica(m.bpm === 0 ? 0 : (m.bpm || 112), { cancion: !!m.cancion, raiz: m.raiz || 220, escala: m.escala, semilla: (M.id.length * 7919) % 997 + 3, alPaso: M.inst && M.inst.alPaso ? (p, t) => M.inst.alPaso(p, t) : null }); }
  function pausar() {
    if (M.pantalla !== 'juego') return;
    M.pantalla = 'pausa'; Musica.parar(); Cam.pausar();
    const panel = h('div', { class: 'lj-panel', style: 'max-width:520px;text-align:center' },
      h('h2', { text: '⏸ Pausa' }),
      h('div', { class: 'lj-fila', style: 'justify-content:center' },
        h('button', { type: 'button', class: 'pri', 'data-n': '1', 'data-esc': '1', onclick: () => seguir() }, '▶ Seguir'),
        h('button', { type: 'button', 'data-n': '2', onclick: () => { Musica.parar(); finPartida(); } }, '🏁 Terminar y cobrar'),
        h('button', { type: 'button', 'data-n': '3', onclick: () => salirA() }, '🚪 Salir sin cobrar')));
    pon('pausa', panel); anuncia('Pausa');
  }
  function seguir() {
    Cam.seguir(); pon('cuenta', null);
    let i = 0; const paso = () => { if (M.pantalla !== 'cuenta') return; if (i < 2) { banner(String(2 - i)); Son.sfx('cuenta'); i++; setTimeout(paso, 550); return; } M.pantalla = 'juego'; pintaHud(); musicaDelJuego(); };
    paso();
  }

  // pregunta de tarjetas: resuelve true si aciertas
  function pregunta(titulo) {
    return new Promise(async (resolver) => {
      const st = LJ.st.get(); st.contHoy++; LJ.st.save();
      const q = await Preg.una();
      const ant = M.pantalla; M.pantalla = 'pregunta';
      const opts = q.opciones.map((op, i) => h('button', { type: 'button', 'data-n': String(i + 1), onclick: () => elige(i) }, `${i + 1} · ${op}`));
      const sal = h('p', { class: 'lj-nota', role: 'status', 'aria-live': 'assertive' });
      const panel = h('div', { class: 'lj-panel', style: 'max-width:760px' },
        h('div', { class: 'lj-nota', text: `❓ ${titulo} · ${q.fuente}` }),
        h('h2', { text: q.texto }), q.def ? h('p', { style: 'font-size:24px;background:#0c1236;border-radius:14px;padding:12px', text: `«${q.def}»` }) : null,
        h('div', { class: 'lj-opciones' }, opts), sal,
        h('p', { class: 'lj-nota', text: `Te quedan ${Math.max(0, LIM_DIA - st.contHoy)} preguntas de este tipo hoy.` }));
      pon('pregunta', panel);
      let hecho = false;
      function elige(i) {
        if (hecho) return; hecho = true;
        const bien = q.opciones[i] === q.ok;
        opts.forEach((b, j) => { b.disabled = true; if (q.opciones[j] === q.ok) b.classList.add('ok'); else if (j === i) b.classList.add('ko'); });
        if (bien) { Son.sfx('bien'); J.confeti(W / 2, H / 2, 50); sal.textContent = '✅ ¡Correcto! Muy bien.'; st.aciertos = (st.aciertos || 0) + 1; LJ.st.save(); }
        else { Son.sfx('mal'); sal.textContent = `La respuesta era «${q.ok}». ¡La próxima seguro que sí!`; }
        anuncia(sal.textContent);
        setTimeout(() => { M.pantalla = ant; resolver(bien); }, bien ? 1200 : 2600);
      }
      M._elige = elige; M._q = q;
    });
  }
  async function sinVidas() {
    if (M.pantalla !== 'juego') return;
    Musica.parar();
    const st = LJ.st.get(), puede = M.conts < LIM_PARTIDA && st.contHoy < LIM_DIA;
    if (!puede) return finPartida();
    M.pantalla = 'continuar?';
    const panel = h('div', { class: 'lj-panel', style: 'max-width:620px;text-align:center' },
      h('div', { class: 'lj-big', text: '💔' }), h('h2', { text: '¡Te has quedado sin vidas!' }),
      h('p', { text: `Llevas ${fmt(J.puntos)} puntos. Responde bien a una pregunta y sigues con una vida.` }),
      h('div', { class: 'lj-fila', style: 'justify-content:center' },
        h('button', { type: 'button', class: 'pri', 'data-n': '1', onclick: async () => {
          M.conts++; const ok = await pregunta('Para seguir jugando');
          if (ok) { J.vidas = 1; J.invul = 2.5; if (M.inst.alContinuar) M.inst.alContinuar(); pintaHud(); anuncia('¡Sigues con una vida!'); seguir(); } else finPartida();
        } }, '❓ Responder y seguir'),
        h('button', { type: 'button', 'data-n': '2', 'data-esc': '1', onclick: () => finPartida() }, '🏁 Terminar')),
      h('p', { class: 'lj-nota', text: (LIM_PARTIDA - M.conts) === 1 ? 'Es tu última oportunidad de seguir en esta partida.' : `Puedes seguir ${LIM_PARTIDA - M.conts} veces más en esta partida.` }));
    pon('continuar?', panel);
  }

  function finPartida() {
    if (!M.def || M.pantalla === 'fin') return;
    const conCancion = !!Musica.can; Musica.soltar(); Cam.pausar();
    // spec 038b: bailando se descubren canciones nuevas para la radio (como mucho 2 al día)
    if (conCancion) { const S = window.LumiVida && window.LumiVida.sonido, n = S && S.trasBaile && S.trasBaile(); if (n) setTimeout(() => anuncia(`🎵 ¡Canción nueva para la radio de Lumi: ${n}!`), 1200); }
    const id = M.id, st = LJ.st.get(), meta = LJ.porId(id), def = M.def, p = Math.round(J.puntos);
    const recAnt = st.rec[id], record = p > 0 && (recAnt == null || p > recAnt);
    if (record) st.rec[id] = p; else if (recAnt == null) st.rec[id] = p;
    const cada = def.monedaCada || 100, est = def.estrellas || [cada * 5, cada * 15, cada * 35];
    const estrellas = est.filter((x) => p >= x).length; st.est[id] = Math.max(st.est[id] || 0, estrellas);
    st.partidas++;
    // racha de días
    const hoy = st.dia, ayer = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; })();
    const primeraHoy = !st.jugadoHoy;
    if (primeraHoy) { st.racha = st.ultDia === ayer ? (st.racha || 0) + 1 : 1; st.ultDia = hoy; st.jugadoHoy = true; }
    // monedas: una cantidad fija y a la vista
    const lineas = [];
    const porPuntos = Math.min(60, Math.floor(p / cada)); lineas.push([`${fmt(p)} puntos (1 🪙 cada ${cada})`, porPuntos]);
    if (J.nivel > 1) lineas.push([`Llegaste al nivel ${J.nivel}`, (J.nivel - 1) * 2]);
    if (record) lineas.push(['¡Nuevo récord!', 5]);
    if (primeraHoy) lineas.push([`Primera partida del día · racha de ${st.racha} día${st.racha > 1 ? 's' : ''}`, 3 + Math.min(7, st.racha - 1)]);
    const mult = meta.mult || 1;
    if (mult > 1) { const sub = lineas.reduce((s, l) => s + l[1], 0); lineas.push([meta.reto ? '🔥 Reto: monedas ×2' : '⏰ La otra hora: monedas ×3', sub * (mult - 1)]); }
    if (meta.caps && J.capitulo) { st.cap = st.cap || {}; st.cap[id] = Math.max(st.cap[id] || 0, J.capitulo); }
    const res = { puntos: p, nivel: J.nivel, comboMax: J.comboMax };
    const nuevos = LOGROS.filter((l) => !st.logros[l.id] && l.ok(st, res));
    nuevos.forEach((l) => { st.logros[l.id] = Date.now(); lineas.push([`🏅 Logro: ${l.n}`, PREMIO_LOGRO]); });
    const total = lineas.reduce((s, l) => s + l[1], 0);
    LJ.st.save();
    LJ.hucha.dar(total, 'juego');
    window.dispatchEvent(new CustomEvent('lumi:juego-fin', { detail: { id, nombre: meta.n, puntos: p, monedas: total, record, reto: !!meta.reto, reloj: !!meta.reloj } }));
    const filas = lineas.map(([t, n]) => h('tr', {}, h('td', { text: t }), h('td', { text: `+${n} 🪙` })));
    const totalEl = h('span', { text: '0' });
    const panel = h('div', { class: 'lj-panel', style: 'max-width:640px;text-align:center' },
      h('div', { class: 'lj-big', text: '⭐'.repeat(estrellas) + '☆'.repeat(3 - estrellas), 'aria-label': `${estrellas} estrellas de 3` }),
      record ? h('div', { class: 'lj-cinta', text: '🏆 ¡NUEVO RÉCORD!' }) : null,
      h('h2', { text: `${fmt(p)} puntos` }),
      h('table', { class: 'lj-tabla' }, filas, h('tr', {}, h('td', { text: 'Total para la hucha de Lumi' }), h('td', {}, '+', totalEl, ' 🪙'))),
      h('p', { text: `Lumi tiene ahora ${fmt(LJ.hucha.ver())} 🪙 para comprarse cosas o decorar la casa.` }),
      h('div', { class: 'lj-fila', style: 'justify-content:center' },
        h('button', { type: 'button', class: 'pri', 'data-n': '1', onclick: () => reglas(id, {}) }, '🔁 Otra vez'),
        h('button', { type: 'button', 'data-n': '2', onclick: () => mostrador('tienda') }, '🛍️ Tienda'),
        h('button', { type: 'button', 'data-n': '3', onclick: () => mostrador('juegos') }, '🎮 Otros juegos'),
        h('button', { type: 'button', 'data-n': '4', 'data-esc': '1', onclick: () => salirA() }, '🚪 Salir')));
    M.inst = null; pon('fin', panel); hud.hidden = true;
    // la cuenta sube poco a poco con su «tin»
    let n = 0; const sube = () => { if (!totalEl.isConnected) return; n = Math.min(total, n + Math.max(1, Math.ceil(total / 25))); totalEl.textContent = n; if (n % 2 === 0) Son.sfx('moneda'); if (n < total) setTimeout(sube, 45); };
    setTimeout(sube, 400);
    if (record) { Son.sfx('record'); for (let i = 0; i < 3; i++) setTimeout(() => J.confeti(W * (0.25 + i * 0.25), H * 0.3, 50), i * 250); }
    else if (estrellas) J.confeti(W / 2, H * 0.3, 40);
    J.particulas(W / 2, H * 0.55, { n: Math.min(40, total), emoji: '🪙', vel: 420, vida: 1.6, grav: 600, tam: 9 });
    anuncia(`${fmt(p)} puntos. ${record ? 'Nuevo récord. ' : ''}Ganas ${total} monedas para Lumi.`);
    nuevos.forEach((l, i) => setTimeout(() => toast(`🏅 ¡Logro! ${l.i} ${l.n}`), 900 + i * 1200));
  }

  function salirA() { cierraSala(); }

  /* ════════ mostrador: los juegos, la tienda y los logros ════════ */
  function mostrador(pestana = 'juegos', o = {}) {
    abreSala(o.origen); Son.init(); pararCamSiNo(); M.inst = null; M.def = null; Musica.soltar(); raiz.classList.remove('lj-reloj');
    const st = LJ.st.get();
    const tab = (id, t) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(id === pestana), onclick: () => mostrador(id) }, t);
    const cuerpo = h('div', { role: 'tabpanel' });
    const panel = h('div', { class: 'lj-panel' },
      h('div', { class: 'lj-fila', style: 'margin-top:0;justify-content:space-between' },
        h('h2', { text: '🎮 La sala de juegos de Lumi' }), h('strong', { style: 'font-size:24px', text: `🪙 ${fmt(LJ.hucha.ver())}` })),
      h('div', { class: 'lj-tabs', role: 'tablist' }, tab('juegos', '🎮 Juegos'), tab('tienda', '🛍️ Tienda'), tab('logros', '🏅 Logros'),
        h('button', { type: 'button', 'data-esc': '1', style: 'margin-left:auto', onclick: () => salirA() }, '🚪 Salir')),
      cuerpo);
    if (pestana === 'juegos') {
      const n = LJ.JUEGOS.filter((j) => st.desc[j.id]).length;
      cuerpo.append(h('p', { class: 'lj-nota', text: `Has descubierto ${n} de ${LJ.JUEGOS.length}. Los demás están escondidos en la casa: toca dos veces rápido las cosas para encontrarlos (o resuelve una pregunta para descubrirlos).` }));
      const rej = h('div', { class: 'lj-rejilla' });
      LJ.JUEGOS.forEach((j) => {
        const visto = !!st.desc[j.id], e = st.est[j.id] || 0;
        rej.append(h('button', { type: 'button', class: 'lj-carta' + (visto ? '' : ' oculto'), 'data-id': j.id,
          onclick: () => (visto ? reglas(j.id, {}) : descubreConPregunta(j)) },
        h('span', { class: 'lj-i', 'aria-hidden': 'true', text: visto ? j.i : '❓' }),
        h('span', { text: visto ? j.n : 'Juego escondido' }),
        h('small', { text: visto ? (st.rec[j.id] != null ? `${'⭐'.repeat(e)}${'☆'.repeat(3 - e)} · ${fmt(st.rec[j.id])}` : '¡Nuevo!') : `Pista: ${j.pista}` })));
      });
      cuerpo.append(rej);
      const extra = (lista, titulo, nota, clase, abre) => {
        const vistos = lista.filter((j) => st.desc[j.id]).length;
        cuerpo.append(h('h3', { text: `${titulo} · ${vistos} de ${lista.length}` }), h('p', { class: 'lj-nota', text: nota }));
        const r2 = h('div', { class: 'lj-rejilla' });
        lista.forEach((j) => {
          const visto = !!st.desc[j.id], e = st.est[j.id] || 0;
          r2.append(h('button', { type: 'button', class: `lj-carta ${clase}` + (visto ? '' : ' oculto'), 'data-id': j.id, disabled: !visto || null,
            onclick: () => abre(j) },
          h('span', { class: 'lj-i', 'aria-hidden': 'true', text: visto ? j.i : '❓' }),
          h('span', { text: visto ? j.n : (clase === 'fuego' ? 'Reto escondido' : 'Juego de la otra hora') }),
          h('small', { text: visto ? (st.rec[j.id] != null ? `${'⭐'.repeat(e)}${'☆'.repeat(3 - e)} · ${fmt(st.rec[j.id])}` : '¡Nuevo!') : `Pista: ${j.pista}` })));
        });
        cuerpo.append(r2);
      };
      if (LJ.RETOS) extra(LJ.RETOS, '🔥 Retos', 'La versión difícil de cada juego: sale 1 de cada 4 veces que tocas dos veces un juego que ya conoces. Monedas ×2.', 'fuego', (j) => reglas(j.id, {}));
      if (LJ.RELOJ && LJ.RELOJ_LISTO) extra(LJ.RELOJ, '⏰ La otra hora', 'Toca el reloj de la casa tres veces seguidas y te llevará a uno de estos juegos, al azar. Monedas ×3.', 'reloj',
        (j) => { if (LJ.defs[j.id]) reglas(j.id, {}); else LJ.abrirReloj(j.id, {}); });
    } else if (pestana === 'tienda' && LJ.tienda) LJ.tienda(cuerpo, { h, fmt, Son, toast, anuncia, J, rehacer: () => mostrador('tienda') });
    else if (pestana === 'logros') {
      const rej = h('div', { class: 'lj-rejilla' });
      LOGROS.forEach((l) => { const ok = !!st.logros[l.id]; rej.append(h('div', { class: 'lj-carta lj-panel', style: `padding:12px;${ok ? '' : 'opacity:.55'}` }, h('span', { class: 'lj-i', text: ok ? l.i : '🔒' }), h('span', { text: l.n }), h('small', { text: ok ? '¡Conseguido!' : `+${PREMIO_LOGRO} 🪙` }))); });
      cuerpo.append(h('p', { class: 'lj-nota', text: `Racha: ${st.racha || 0} día(s) · partidas: ${st.partidas} · preguntas acertadas: ${st.aciertos || 0}` }), rej);
    }
    pon('mostrador', panel, o.foco ? panel.querySelector(`[data-id="${o.foco}"]`) : panel.querySelector('[aria-selected=true]'));
    empezarBucle();
  }
  function pararCamSiNo() { if (Cam.estado !== 'apagada') Cam.apagar(); }
  async function descubreConPregunta(j) {
    const st = LJ.st.get();
    if (st.contHoy >= LIM_DIA) { toast('Hoy ya no quedan preguntas: ¡búscalo en la casa! 🔎'); return; }
    const ok = await pregunta(`Para descubrir un juego escondido (pista: ${j.pista})`);
    if (ok) { st.desc[j.id] = Date.now(); LJ.st.save(); Son.sfx('descubre'); toast(`🔓 ¡Descubierto: ${j.n}!`); }
    mostrador('juegos', { foco: j.id });
  }

  /* ════════ voz dentro de la sala ════════ */
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[¿?¡!.,;:«»"']/g, ' ').replace(/\s+/g, ' ').trim();
  function oir(raw) {
    const t = norm(raw); if (!t || !raiz) return null;
    const hecho = (msg) => ({ estado: 'hecho', msg });
    if (M.pantalla === 'pregunta' && M._q) {
      const m = t.match(/\b(uno|una|dos|tres|1|2|3)\b/), num = m ? { uno: 0, una: 0, dos: 1, tres: 2, 1: 0, 2: 1, 3: 2 }[m[1]] : -1;
      const i = num >= 0 ? num : M._q.opciones.findIndex((o) => t.includes(norm(o)));
      if (i >= 0) { M._elige(i); return hecho('Respuesta elegida.'); }
    }
    if (M.pantalla === 'juego' && /\b(pausa|para|espera|stop)\b/.test(t)) { pausar(); return hecho('⏸ Pausa.'); }
    if (M.pantalla === 'pausa' && /\b(sigue|seguir|continua|continuar|vamos|reanuda)\b/.test(t)) { seguir(); return hecho('▶ Seguimos.'); }
    if (/\b(salir|sal|cierra|cerrar|basta|terminar el juego|adios)\b/.test(t)) { salirA(); return hecho('🚪 Salgo de los juegos.'); }
    if (M.pantalla === 'fin' && /\b(otra vez|otra|repetir|de nuevo)\b/.test(t)) { reglas(M.id, {}); return hecho('🔁 ¡Otra vez!'); }
    if (M.pantalla === 'reglas' && /\b(empezar|empieza|jugar|ya|vamos)\b/.test(t)) { cuentaAtras(); return hecho('▶ ¡A jugar!'); }
    if (/\btienda\b/.test(t)) { mostrador('tienda'); return hecho('🛍️ La tienda.'); }
    if (/\blogros\b/.test(t)) { mostrador('logros'); return hecho('🏅 Tus logros.'); }
    return null;
  }

  /* ════════ entradas públicas ════════ */
  LJ.motor = {
    jugar(id, o = {}) {
      if (!LJ.defs[id]) { console.warn('[juegos] no existe', id); return mostrador('juegos', o); }
      abreSala(o.origen); Son.init(); reglas(id, o);
    },
    mostrador, oir, cerrar: () => cierraSala(),
    pruebas: () => ({ Euro, E, Cam, J, LOGROS, BANCO: BANCO.length, Preg }),
    _M: M, _J: J, _E: E, _Son: Son, _Cam: Cam, _fin: () => finPartida(), _pierde: (m) => J.pierde(m),
  };
})();
