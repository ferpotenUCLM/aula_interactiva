/* Spec 036 · hilo de visión (Web Worker de tipo módulo).
 * MediaPipe Tasks Vision (Apache-2.0) se ejecuta aquí, en tu ordenador, fuera del hilo que dibuja el juego (menos tirones).
 * Privacidad: en este hilo solo se puede pedir a tu propio servidor. MediaPipe trae un envío de estadísticas de uso a Google:
 * aquí se corta (fetch, XMLHttpRequest, WebSocket y EventSource hacia fuera no existen). Las imágenes no se guardan nunca.
 * Spec 037: también «segmento» (tu silueta, una máscara pequeñita) y «objetos» (qué cosas hay en tu cuarto, cada pocos fotogramas).
 * Mensajes: ← {t:'init', tareas:[mano|pose|cara|gestos|segmento|objetos]} → {t:'listo', tareas, delegado} | {t:'error', msg}
 *             (spec 060: con `fotos: true` cada imagen se mira por separado, sin suavizar con la anterior, y la silueta sale a tamaño completo)
 *           ← {t:'frame', bmp, ts}  → {t:'res', ts, ms, manos, pose, cara, gesto, mascara?, objetos?} */
const ORIGEN = self.location.origin;
const fetch0 = self.fetch.bind(self);
const mismoOrigen = (u) => { try { return new URL(typeof u === 'string' ? u : (u && u.url) || String(u), ORIGEN).origin === ORIGEN; } catch (e) { return false; } };
self.fetch = (u, o) => (mismoOrigen(u) ? fetch0(u, o) : Promise.resolve(new Response('', { status: 403 })));
if (self.XMLHttpRequest) {
  const X0 = self.XMLHttpRequest;
  self.XMLHttpRequest = class extends X0 { open(m, u, ...r) { if (!mismoOrigen(u)) throw new Error('bloqueado'); return super.open(m, u, ...r); } };
}
try { self.WebSocket = undefined; self.EventSource = undefined; } catch (e) { /* */ }

const BASE = '/juegos/mp/';
let V = null, fileset = null, Fabrica = null;   // Fabrica: el cargador WASM (MediaPipe lo borra tras crear cada tarea)
const T = {};                  // tareas creadas: mano, pose, cara, gestos
let delegado = 'GPU', ultimoTs = 0, MALLA = false, FOTOS = false;   // MALLA (spec 059): los 478 puntos y las 52 expresiones, solo si se piden

async function crear(clase, modelo, extra) {
  // en un hilo de tipo módulo el cargador solo se ejecuta una vez (el navegador guarda el import) y MediaPipe deja
  // self.ModuleFactory vacío tras cada tarea: sin esto, la 2.ª tarea falla con «ModuleFactory not set»
  const intenta = (d) => { if (Fabrica && !self.ModuleFactory) self.ModuleFactory = Fabrica; return clase.createFromOptions(fileset, Object.assign({ baseOptions: { modelAssetPath: BASE + modelo, delegate: d }, runningMode: FOTOS ? 'IMAGE' : 'VIDEO' }, extra)); };
  try { return await intenta(delegado); } catch (e) {
    if (delegado !== 'GPU') throw e;
    delegado = 'CPU';           // sin WebGL2 en el hilo: el procesador también vale (algo más lento)
    return intenta('CPU');
  }
}

async function init(tareas) {
  if (!V) {
    V = await import(BASE + 'vision_bundle.mjs');
    fileset = await V.FilesetResolver.forVisionTasks(BASE + 'wasm', true);
    try { Fabrica = (await import(BASE + 'wasm/vision_wasm_module_internal.js')).default || null; } catch (e) { Fabrica = null; }
  }
  const quiere = new Set(tareas);
  if (quiere.has('gestos')) quiere.delete('mano');            // el reconocedor de gestos ya da los 21 puntos de la mano
  for (const k of Object.keys(T)) if (!quiere.has(k)) { try { T[k].close(); } catch (e) { /* */ } delete T[k]; }
  for (const k of quiere) {
    if (T[k]) continue;
    // spec 046: umbrales algo más permisivos (con luz mala las puntuaciones bajan); el motor filtra los saltos
    if (k === 'mano') T.mano = await crear(V.HandLandmarker, 'hand_landmarker.task', { numHands: 2, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.45, minTrackingConfidence: 0.45 });
    if (k === 'gestos') T.gestos = await crear(V.GestureRecognizer, 'gesture_recognizer.task', { numHands: 2, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.45, minTrackingConfidence: 0.45 });
    if (k === 'pose') T.pose = await crear(V.PoseLandmarker, 'pose_landmarker_lite.task', { numPoses: 1, minPoseDetectionConfidence: 0.45, minPosePresenceConfidence: 0.45, minTrackingConfidence: 0.45 });
    if (k === 'cara') T.cara = await crear(V.FaceLandmarker, 'face_landmarker.task', { numFaces: 1, outputFaceBlendshapes: true, minFaceDetectionConfidence: 0.45, minFacePresenceConfidence: 0.45, minTrackingConfidence: 0.45 });
    if (k === 'segmento') T.segmento = await crear(V.ImageSegmenter, 'selfie_segmenter.tflite', { outputCategoryMask: false, outputConfidenceMasks: true });
    if (k === 'objetos') T.objetos = await crear(V.ObjectDetector, 'efficientdet_lite0.tflite', { maxResults: 6, scoreThreshold: 0.4 });
  }
  return Object.keys(T);
}

const plano = (lms, conVis) => {
  const a = new Float32Array(lms.length * (conVis ? 4 : 3));
  lms.forEach((p, i) => { const j = i * (conVis ? 4 : 3); a[j] = p.x; a[j + 1] = p.y; a[j + 2] = p.z; if (conVis) a[j + 3] = p.visibility == null ? 1 : p.visibility; });
  return a;
};
// de la cara solo salen unos pocos puntos (nariz, ojos, frente, barbilla, mejillas) y 6 expresiones
const CARA_PUNTOS = [1, 33, 263, 10, 152, 234, 454, 13, 14];
const CARA_GESTOS = ['jawOpen', 'mouthSmileLeft', 'mouthSmileRight', 'eyeBlinkLeft', 'eyeBlinkRight', 'browInnerUp'];

/* Spec 046 · la luz de casa. Con poca luz, a contraluz o con la imagen lavada, MediaPipe pierde la mano y el cuerpo.
 * Cada 8 fotogramas se mide la luz en una miniatura de 32×24 (mediana y percentiles 5 y 95 de la luminancia; la luz
 * cambia despacio y leer la miniatura obliga a esperar a la tarjeta gráfica, así que no se mide más a menudo)
 * y, si hace falta, el fotograma se realza con brillo y contraste en la tarjeta gráfica (ctx.filter) antes de pasarlo
 * a los modelos. El ajuste cambia despacio (sin parpadeos) y con buena luz no se toca nada (coste cero).
 * Las imágenes siguen sin guardarse: el lienzo se reescribe en cada fotograma. */
const LUZ = { b: 1, c: 1, med: 0.5, lo: 0, hi: 1, n: 0, ok: null, cv: null, cx: null, mini: null, mx: null };
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
function filtroOk() {
  if (LUZ.ok !== null) return LUZ.ok;
  try { const t = new OffscreenCanvas(1, 1).getContext('2d'); t.filter = 'brightness(1.5)'; LUZ.ok = t.filter === 'brightness(1.5)'; } catch (e) { LUZ.ok = false; }
  return LUZ.ok;
}
/** Mide la luz del fotograma original y decide el realce (brillo b, contraste c). */
function medirLuz(bmp) {
  if (!LUZ.mini) { LUZ.mini = new OffscreenCanvas(32, 24); LUZ.mx = LUZ.mini.getContext('2d', { willReadFrequently: true }); }
  LUZ.mx.drawImage(bmp, 0, 0, 32, 24);
  const d = LUZ.mx.getImageData(0, 0, 32, 24).data, hist = new Uint16Array(64), total = d.length >> 2;
  for (let i = 0; i < d.length; i += 4) hist[(d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 10]++;    // luminancia en 64 escalones
  const pct = (p) => { let acc = 0; const meta = total * p; for (let k = 0; k < 64; k++) { acc += hist[k]; if (acc >= meta) return (k + 0.5) / 64; } return 1; };
  const med = pct(0.5), lo = pct(0.05), hi = pct(0.95);
  LUZ.med = med; LUZ.lo = lo; LUZ.hi = hi;
  // contraluz (ventana detrás): sombras muy oscuras y fondo quemado a la vez → se levantan las sombras, sin más contraste
  // (el fondo ya está blanco: quemarlo un poco más no importa; lo que importa es verte a ti)
  const contraluz = lo < 0.15 && hi > 0.9;
  // brillo: sube la mediana hacia ~0,42 si está oscuro; la baja un poco si todo está quemado
  const bObj = contraluz ? lim(0.42 / Math.max(med, 0.03), 1.25, 1.6)
    : med < 0.33 ? lim(0.42 / Math.max(med, 0.03), 1, 2.8) : med > 0.72 && lo > 0.3 ? lim(0.62 / med, 0.78, 1) : 1;
  // contraste: estira la imagen si está apagada o lavada (poca diferencia entre lo oscuro y lo claro)
  const rango = hi - lo, cObj = !contraluz && rango < 0.38 ? lim(0.5 / Math.max(rango, 0.08), 1, 1.5) : 1;
  const k = LUZ.n++ < 3 ? 1 : 0.3;                  // al principio se ajusta de golpe; luego, poco a poco
  LUZ.b += (bObj - LUZ.b) * k; LUZ.c += (cObj - LUZ.c) * k;
}
/** El fotograma que ven los modelos: el original o una copia realzada (ImageBitmap; quien la pide la cierra). */
function realzar(bmp) {
  if (!filtroOk() || (Math.abs(LUZ.b - 1) < 0.06 && LUZ.c < 1.06)) return bmp;
  const w = bmp.width, h = bmp.height;
  if (!LUZ.cv || LUZ.cv.width !== w || LUZ.cv.height !== h) { LUZ.cv = new OffscreenCanvas(w, h); LUZ.cx = LUZ.cv.getContext('2d'); }
  LUZ.cx.filter = `brightness(${LUZ.b.toFixed(2)}) contrast(${LUZ.c.toFixed(2)})`;
  LUZ.cx.drawImage(bmp, 0, 0);
  return LUZ.cv.transferToImageBitmap();
}

// la silueta sale en pequeño (MW×MH, un byte por punto): basta para dibujarla con luz y cuesta poco pasarla
const MW = 96, MH = 72;
let nFrame = 0, objetosAnt = [], caraAnt = null, mascaraAnt = null;
function mascaraPequena(r) {
  const m = r && r.confidenceMasks && r.confidenceMasks[0]; if (!m) return null;
  const w = m.width, h = m.height, src = m.getAsFloat32Array(), out = new Uint8Array(MW * MH);
  for (let y = 0; y < MH; y++) { const sy = Math.min(h - 1, Math.floor((y + 0.5) * h / MH)) * w; for (let x = 0; x < MW; x++) out[y * MW + x] = Math.round(src[sy + Math.min(w - 1, Math.floor((x + 0.5) * w / MW))] * 255); }
  return out;
}
function mascaraEntera(r) { const m = r && r.confidenceMasks && r.confidenceMasks[0]; if (!m) return null; return { w: m.width, h: m.height, d: Uint8Array.from(m.getAsFloat32Array(), (x) => Math.round(x * 255)) }; }
function procesa(bmp, ts) {
  const out = { t: 'res', ts, manos: [], pose: null, cara: null, gesto: [] };
  nFrame++;
  ts = Math.max(ts, ultimoTs + 1); ultimoTs = ts;
  const tms = out.tms = {}; let t0 = performance.now();
  const manos = T.gestos || T.mano;
  if (manos) {
    const r = T.gestos ? T.gestos.recognizeForVideo(bmp, ts) : manos.detectForVideo(bmp, ts);
    (r.landmarks || []).forEach((lm, i) => {
      out.manos.push(plano(lm));
      if (T.gestos) { const g = r.gestures && r.gestures[i] && r.gestures[i][0]; out.gesto.push(g ? { n: g.categoryName, s: g.score } : null); }
    });
  }

  const mide = (k) => { const t = performance.now(); tms[k] = t - t0; t0 = t; };
  if (manos) mide('manos');
  if (T.pose) { const r = T.pose.detectForVideo(bmp, ts); if (r.landmarks && r.landmarks[0]) out.pose = plano(r.landmarks[0], true); mide('pose'); }
  // spec 039 · planificador: con 3 tareas o más, la cara y la silueta se turnan (un fotograma cada una) y se reutiliza
  // el último resultado en el fotograma que no les toca. El cuerpo y las manos van siempre: son lo que más se nota.
  const turnos = Object.keys(T).length >= 3, toca = (k) => !turnos || (k === 'cara' ? nFrame % 2 === 0 : nFrame % 2 === 1);
  if (T.cara) {
    if (toca('cara')) {
      const r = FOTOS ? T.cara.detect(bmp) : T.cara.detectForVideo(bmp, ts); caraAnt = null;
      if (r.faceLandmarks && r.faceLandmarks[0]) {
        const lm = r.faceLandmarks[0], b = {};
        ((r.faceBlendshapes && r.faceBlendshapes[0] && r.faceBlendshapes[0].categories) || []).forEach((c) => { if (MALLA || CARA_GESTOS.includes(c.categoryName)) b[c.categoryName] = c.score; });
        caraAnt = { p: plano(CARA_PUNTOS.map((i) => lm[i])), b };
        if (MALLA) caraAnt.m = plano(lm);
      }
      mide('cara');
    }
    if (caraAnt) { out.cara = { p: caraAnt.p.slice(), b: caraAnt.b }; if (caraAnt.m) out.cara.m = caraAnt.m.slice(); }
  }
  if (T.segmento) {
    if (toca('segmento')) {
      const r = FOTOS ? T.segmento.segment(bmp) : T.segmento.segmentForVideo(bmp, ts);
      try { mascaraAnt = mascaraPequena(r); if (FOTOS) out.silueta = mascaraEntera(r); } finally { try { r.close(); } catch (e) { /* */ } }
      mide('segmento');
    }
    if (mascaraAnt) out.mascara = { w: MW, h: MH, d: mascaraAnt.slice() };
  }
  if (T.objetos) {
    if (nFrame % 5 === 0) {         // los objetos no se mueven tan rápido: cada 5 fotogramas basta
      const r = T.objetos.detectForVideo(bmp, ts), W = bmp.width || 1, H = bmp.height || 1;
      objetosAnt = (r.detections || []).map((d) => { const c = (d.categories && d.categories[0]) || {}, b = d.boundingBox || {}; return { n: c.categoryName || '', s: c.score || 0, x: 1 - ((b.originX || 0) + (b.width || 0)) / W, y: (b.originY || 0) / H, w: (b.width || 0) / W, h: (b.height || 0) / H }; });
      mide('objetos');
    }
    out.objetos = objetosAnt;
  }
  return out;
}

self.onmessage = async (e) => {
  const m = e.data || {};
  if (m.t === 'init') {
    try {
      MALLA = !!m.malla; FOTOS = !!m.fotos; const tareas = await init(m.tareas || ['mano']), l = { t: 'listo', tareas, delegado };
      if (MALLA) l.aristas = V.FaceLandmarker.FACE_LANDMARKS_TESSELATION.map((c) => [c.start, c.end]);
      self.postMessage(l);
    }
    catch (err) { self.postMessage({ t: 'error', msg: String((err && err.message) || err) }); }
    return;
  }
  if (m.t === 'frame') {
    const t0 = performance.now();
    let out, img = m.bmp;
    try { if (nFrame % 8 === 0) medirLuz(m.bmp); img = realzar(m.bmp); } catch (err) { img = m.bmp; }   // la luz nunca rompe la visión
    try { out = procesa(img, m.ts); } catch (err) { out = { t: 'res', ts: m.ts, manos: [], pose: null, cara: null, gesto: [], fallo: String(err && err.message) }; }
    try { m.bmp.close(); } catch (err) { /* */ }
    if (img !== m.bmp) { try { img.close(); } catch (err) { /* */ } }
    out.luz = { m: +LUZ.med.toFixed(3), lo: +LUZ.lo.toFixed(3), hi: +LUZ.hi.toFixed(3), b: +LUZ.b.toFixed(2), c: +LUZ.c.toFixed(2) };
    out.ms = performance.now() - t0;
    const tr = out.manos.map((a) => a.buffer).concat(out.pose ? [out.pose.buffer] : [], out.cara ? [out.cara.p.buffer] : [], out.mascara ? [out.mascara.d.buffer] : []);
    self.postMessage(out, tr);
    return;
  }
  if (m.t === 'cerrar') { for (const k of Object.keys(T)) { try { T[k].close(); } catch (err) { /* */ } delete T[k]; } }
};
