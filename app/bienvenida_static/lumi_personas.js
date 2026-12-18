/* Vida de Lumi (spec 024 · fase 5) · Lumi conoce a las personas (caras y voces).
 *  · Apagado hasta que lo enciendes con 👁 (antes te explica qué hace). Mientras está encendido se ve el aviso
 *    «👁 Lumi te ve y te oye». Solo en la habitación: nunca en clase ni en el chat.
 *  · Voz: al reconocer una frase, manda los últimos ~3 s de audio al servidor local, que saca la huella (MFCC) y la
 *    compara. El audio no se guarda. Cara: un fotograma cada 6 s al servidor local (YuNet + SFace, si están los
 *    modelos). Las imágenes no se guardan: solo vectores de números.
 *  · Desconocidos: anónimos, caducan a los 7 días. Tras 3 encuentros, Lumi pregunta tu nombre y explica qué guardará;
 *    «Recuérdame» te guarda con tu nombre; «Prefiero que no» te borra.
 *  · Cada persona tiene un afecto (−1…1) que cambia cómo le tratas y cómo te trata.
 *  Todo se queda en este ordenador (aula_data/lumi_personas.json). */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.crearPersonas) return;
  const API = '/assistant/lumi/personas';
  const PREF = 'lumi.personas.on';
  const conTope = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('tiempo')), ms))]);
  if (LV.css) LV.css('lv-personas-css', `
#lumi-hola .lv-ojo{font:inherit;cursor:pointer;border-radius:999px;border:2px solid #b8bfe6;background:#fff;padding:.3rem .7rem}
#lumi-hola .lv-ojo[aria-pressed="true"]{background:#fff0f6;border-color:#d6336c}
#lumi-hola .lv-ve{position:absolute;top:.6rem;left:50%;transform:translateX(-50%);background:#d6336c;color:#fff;border-radius:999px;padding:.25rem .8rem;font-size:.85rem;z-index:26;pointer-events:none}
#lumi-hola.chatmode .lv-ve{display:none}`);

  /** WAV mono 16 bits a partir de muestras Float32 (remuestreado a 16 kHz). */
  LV.wavDe = (muestras, sr) => {
    const dst = 16000, n = Math.floor(muestras.length * dst / sr), out = new Int16Array(n);
    for (let i = 0; i < n; i++) { const v = muestras[Math.min(muestras.length - 1, Math.floor(i * sr / dst))]; out[i] = Math.max(-1, Math.min(1, v)) * 32767; }
    const buf = new ArrayBuffer(44 + n * 2), dv = new DataView(buf), w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, dst, true); dv.setUint32(28, dst * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * 2, true);
    new Int16Array(buf, 44).set(out);
    return new Blob([buf], { type: 'audio/wav' });
  };

  LV.crearPersonas = ({ root, ls, puedeMirar = () => true, alEvento = () => {}, cartaLibre = LV.cartaLibre } = {}) => {
    const P = { on: false, actual: null, estado: { cara: false, voz: false }, preguntado: new Set(), avisado: {} };
    let stream = null, video = null, canvas = null, actx = null, proc = null, anillo = null, pos = 0, sr = 48000, camT = 0, ojoBtn = null, aviso = null;

    async function api(path, opts = {}, ms = 8000) {
      const r = await conTope(fetch(API + path, opts), ms);
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    }
    P.cargarEstado = async () => { try { P.estado = (await api('/estado', {}, 4000)); } catch (e) { /* sin servidor: nada */ } return P.estado; };

    function procesar(j, via) {
      if (!j || !j.personas) return;
      const ps = j.personas;
      if (ps.length >= 2 && Date.now() - (P.avisado.varios || 0) > 10 * 60e3) { P.avisado.varios = Date.now(); alEvento('varios', ps.length); }
      ps.forEach((p) => {
        P.actual = { ...p, via, t: Date.now() };
        if (p.anonimo && p.encuentros >= 3 && !P.preguntado.has(p.id)) { P.preguntado.add(p.id); alEvento('preguntar', p, via); }
        else if (!p.anonimo && p.nuevo_encuentro && (p.ausente_min || 0) >= 20) alEvento('saludo', p, via);
        else if (p.nuevo && via === 'voz' && Date.now() - (P.avisado.nueva || 0) > 15 * 60e3) { P.avisado.nueva = Date.now(); alEvento('nueva', p, via); }
      });
    }
    P.actualReciente = (ms = 90000) => (P.actual && Date.now() - P.actual.t < ms ? P.actual : null);

    /* Micro: un anillo con los últimos 4 s de audio (para la huella de voz al reconocer una frase). */
    function montarAudio() {
      try {
        actx = new (window.AudioContext || window.webkitAudioContext)(); sr = actx.sampleRate;
        anillo = new Float32Array(Math.floor(sr * 4)); pos = 0;
        const src = actx.createMediaStreamSource(stream);
        proc = actx.createScriptProcessor(4096, 1, 1);
        proc.onaudioprocess = (e) => { const d = e.inputBuffer.getChannelData(0); for (let i = 0; i < d.length; i++) { anillo[pos] = d[i]; pos = (pos + 1) % anillo.length; } };
        const mudo = actx.createGain(); mudo.gain.value = 0;
        src.connect(proc); proc.connect(mudo); mudo.connect(actx.destination);
      } catch (e) { actx = null; }
    }
    const ultimos = (seg) => { const n = Math.min(anillo.length, Math.floor(sr * seg)), out = new Float32Array(n); for (let i = 0; i < n; i++) out[i] = anillo[(pos - n + i + anillo.length) % anillo.length]; return out; };
    /** Lumi ha oído una frase: ¿de quién es esa voz? */
    P.oido = async () => {
      if (!P.on || !anillo || !puedeMirar()) return null;
      try { const j = await api('/voz', { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: LV.wavDe(ultimos(3), sr) }); procesar(j, 'voz'); return j; } catch (e) { return null; }
    };
    /* Cámara: un fotograma cada 6 s. */
    async function mirar() {
      if (!P.on || !video || !P.estado.cara || !puedeMirar() || document.hidden) return;
      if (!video.videoWidth) return;
      canvas = canvas || document.createElement('canvas'); canvas.width = 320; canvas.height = Math.round(320 * video.videoHeight / video.videoWidth);
      canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.8)); if (!blob) return;
      try { const j = await api('/cara', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob }); procesar(j, 'cara'); } catch (e) { /* */ }
    }

    async function encender() {
      await P.cargarEstado();
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: P.estado.cara ? { width: 320, height: 240 } : false }); }
      catch (e) {
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e2) { stream = null; }
      }
      if (!stream) { P.on = false; pintar('No me has dado permiso para el micrófono ni la cámara.'); return false; }
      P.on = true;
      if (stream.getVideoTracks().length) { video = document.createElement('video'); video.muted = true; video.playsInline = true; video.srcObject = stream; video.play().catch(() => {}); camT = setInterval(mirar, 6000); }
      montarAudio();
      pintar();
      return true;
    }
    function apagar() {
      P.on = false; clearInterval(camT); camT = 0;
      if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; video = null;
      if (proc) { try { proc.disconnect(); } catch (e) { /* */ } } if (actx) { try { actx.close(); } catch (e) { /* */ } } actx = null; anillo = null;
      pintar();
    }
    P.apagar = () => { apagar(); ls.set(PREF, '0'); };
    function pintar(error) {
      if (ojoBtn) { ojoBtn.setAttribute('aria-pressed', String(P.on)); ojoBtn.textContent = P.on ? '👁 Te reconozco' : '👁 Reconocer'; ojoBtn.title = error || (P.on ? 'Lumi reconoce caras y voces (pulsa para apagar)' : 'Que Lumi reconozca caras y voces'); }
      if (!aviso) { aviso = document.createElement('div'); aviso.className = 'lv-ve'; aviso.setAttribute('role', 'status'); root.append(aviso); }
      aviso.hidden = !P.on; aviso.textContent = P.on ? (stream && stream.getVideoTracks().length ? '👁 Lumi te ve y te oye' : '👂 Lumi te oye (reconoce voces)') : '';
    }
    /** El botón 👁: la primera vez explica qué hace y pide tu permiso. */
    P.boton = () => {
      ojoBtn = document.createElement('button'); ojoBtn.type = 'button'; ojoBtn.className = 'lv-ojo';
      ojoBtn.onclick = async () => {
        if (P.on) { P.apagar(); return; }
        if (!cartaLibre) return;
        await P.cargarEstado();
        const ctl = cartaLibre(root, {
          titulo: '👁 ¿Quieres que Lumi reconozca a las personas?',
          parrafos: ['Lumi usará la cámara y el micrófono para reconocer caras y voces, y así saber quién está con él.'],
          lista: [
            'Todo se procesa en este ordenador. No se envía a internet.',
            'No se guardan fotos ni grabaciones, solo una huella numérica de cada cara o voz.',
            'A quien no conozca lo olvidará en 7 días, salvo que esa persona le diga su nombre y acepte que la recuerde.',
            P.estado.cara ? 'Cámara: lista.' : 'Cámara: aún no (faltan los modelos de reconocimiento facial). De momento, solo voces.',
            'Puedes apagarlo cuando quieras con este mismo botón, y decirle «olvídame».',
            'Si hay otras personas (por ejemplo, alumnos), pídeles permiso antes.',
          ],
          botones: [{ id: 'si', txt: 'Sí, enciéndelo', tipo: 'primario' }, { id: 'no', txt: 'Ahora no' }],
          aria: 'Permiso para reconocer caras y voces',
        });
        const t0 = Date.now(); while (!ctl.hecho && Date.now() - t0 < 120000) await new Promise((r) => setTimeout(r, 250));
        if (!ctl.hecho) ctl.cerrar();
        if (ctl.res && ctl.res.boton === 'si') { if (await encender()) ls.set(PREF, '1'); }
      };
      pintar();
      return ojoBtn;
    };
    /** Si ya lo encendiste otro día, se vuelve a encender solo (el navegador recuerda el permiso). */
    P.restaurar = async () => { if (ls.get(PREF) === '1') { const ok = await encender(); if (!ok) ls.set(PREF, '0'); } };

    P.nombrar = async (id, nombre) => { try { return await api(`/${id}/nombre`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre }) }); } catch (e) { return null; } };
    P.olvidar = async (id) => { try { await api(`/${id}`, { method: 'DELETE' }); if (P.actual && P.actual.id === id) P.actual = null; return true; } catch (e) { return false; } };
    /** Cómo le has tratado (−1…1): cambia el afecto de quien esté delante (si lo reconoce). */
    P.trato = async (delta) => {
      const a = P.actualReciente(); if (!a || !a.id) return null;
      try { const j = await api(`/${a.id}/trato`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ delta }) }); P.actual.afecto = j.afecto; return j; } catch (e) { return null; }
    };
    P.pausar = (on) => { if (!stream) return; stream.getTracks().forEach((t) => { t.enabled = !on; }); };
    P.parar = () => apagar();
    return P;
  };
})();
