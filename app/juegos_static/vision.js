/* Spec 036 · hilo de visión (Web Worker de tipo módulo).
 * MediaPipe Tasks Vision (Apache-2.0) se ejecuta aquí, en tu ordenador, fuera del hilo que dibuja el juego (menos tirones).
 * Privacidad: en este hilo solo se puede pedir a tu propio servidor. MediaPipe trae un envío de estadísticas de uso a Google:
 * aquí se corta (fetch, XMLHttpRequest, WebSocket y EventSource hacia fuera no existen). Las imágenes no se guardan nunca.
 * Spec 037: también «segmento» (tu silueta, una máscara pequeñita) y «objetos» (qué cosas hay en tu cuarto, cada pocos fotogramas).
 * Mensajes: ← {t:'init', tareas:[mano|pose|cara|gestos|segmento|objetos]} → {t:'listo', tareas, delegado} | {t:'error', msg}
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
let delegado = 'GPU', ultimoTs = 0;

async function crear(clase, modelo, extra) {
  // en un hilo de tipo módulo el cargador solo se ejecuta una vez (el navegador guarda el import) y MediaPipe deja
  // self.ModuleFactory vacío tras cada tarea: sin esto, la 2.ª tarea falla con «ModuleFactory not set»
  const intenta = (d) => { if (Fabrica && !self.ModuleFactory) self.ModuleFactory = Fabrica; return clase.createFromOptions(fileset, Object.assign({ baseOptions: { modelAssetPath: BASE + modelo, delegate: d }, runningMode: 'VIDEO' }, extra)); };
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
    if (k === 'mano') T.mano = await crear(V.HandLandmarker, 'hand_landmarker.task', { numHands: 2, minHandDetectionConfidence: 0.55, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
    if (k === 'gestos') T.gestos = await crear(V.GestureRecognizer, 'gesture_recognizer.task', { numHands: 2, minHandDetectionConfidence: 0.55, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
    if (k === 'pose') T.pose = await crear(V.PoseLandmarker, 'pose_landmarker_lite.task', { numPoses: 1, minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    if (k === 'cara') T.cara = await crear(V.FaceLandmarker, 'face_landmarker.task', { numFaces: 1, outputFaceBlendshapes: true });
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

// la silueta sale en pequeño (MW×MH, un byte por punto): basta para dibujarla con luz y cuesta poco pasarla
const MW = 96, MH = 72;
let nFrame = 0, objetosAnt = [], caraAnt = null, mascaraAnt = null;
function mascaraPequena(r) {
  const m = r && r.confidenceMasks && r.confidenceMasks[0]; if (!m) return null;
  const w = m.width, h = m.height, src = m.getAsFloat32Array(), out = new Uint8Array(MW * MH);
  for (let y = 0; y < MH; y++) { const sy = Math.min(h - 1, Math.floor((y + 0.5) * h / MH)) * w; for (let x = 0; x < MW; x++) out[y * MW + x] = Math.round(src[sy + Math.min(w - 1, Math.floor((x + 0.5) * w / MW))] * 255); }
  return out;
}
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
      const r = T.cara.detectForVideo(bmp, ts); caraAnt = null;
      if (r.faceLandmarks && r.faceLandmarks[0]) {
        const lm = r.faceLandmarks[0], b = {};
        ((r.faceBlendshapes && r.faceBlendshapes[0] && r.faceBlendshapes[0].categories) || []).forEach((c) => { if (CARA_GESTOS.includes(c.categoryName)) b[c.categoryName] = c.score; });
        caraAnt = { p: plano(CARA_PUNTOS.map((i) => lm[i])), b };
      }
      mide('cara');
    }
    if (caraAnt) out.cara = { p: caraAnt.p.slice(), b: caraAnt.b };
  }
  if (T.segmento) {
    if (toca('segmento')) {
      const r = T.segmento.segmentForVideo(bmp, ts);
      try { mascaraAnt = mascaraPequena(r); } finally { try { r.close(); } catch (e) { /* */ } }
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
    try { const tareas = await init(m.tareas || ['mano']); self.postMessage({ t: 'listo', tareas, delegado }); }
    catch (err) { self.postMessage({ t: 'error', msg: String((err && err.message) || err) }); }
    return;
  }
  if (m.t === 'frame') {
    const t0 = performance.now();
    let out;
    try { out = procesa(m.bmp, m.ts); } catch (err) { out = { t: 'res', ts: m.ts, manos: [], pose: null, cara: null, gesto: [], fallo: String(err && err.message) }; }
    try { m.bmp.close(); } catch (err) { /* */ }
    out.ms = performance.now() - t0;
    const tr = out.manos.map((a) => a.buffer).concat(out.pose ? [out.pose.buffer] : [], out.cara ? [out.cara.p.buffer] : [], out.mascara ? [out.mascara.d.buffer] : []);
    self.postMessage(out, tr);
    return;
  }
  if (m.t === 'cerrar') { for (const k of Object.keys(T)) { try { T[k].close(); } catch (err) { /* */ } delete T[k]; } }
};
