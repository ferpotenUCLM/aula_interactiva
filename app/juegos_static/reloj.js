/* Spec 039 · «la otra hora»: lo común de los 6 juegos del reloj.
 *  · La pantalla: una capa WebGL2 (niebla que se mueve, luces que brillan, tu silueta real con su halo, viñeta y grano de
 *    película). Sin WebGL2 (o con movimiento reducido) se dibuja una versión sencilla en 2D: los juegos funcionan igual.
 *  · La percepción, encima de lo que ya da el motor (manos, cuerpo, cara, silueta, objetos):
 *      presencia (dónde estás y cuánto te mueves, por la diferencia entre siluetas: un «flujo» barato), silueta en un punto
 *      o a lo largo de un láser, tu silueta de hace N segundos, trazos dibujados con la mano (reconocedor de plantillas),
 *      DTW para comparar movimientos de distinta duración y el banco de visión (tecla L: FPS, latencias, confianza…).
 *  · Capítulos: cada juego avanza por los suyos en una misma partida; al pasar uno se marca ✔ (J.capitulo).
 * Nada de esto guarda imágenes: la silueta es una máscara de 96×72 que vive unos segundos en memoria y se tira. */
(function () {
  'use strict';
  const LJ = window.LumiJuegos;
  if (!LJ || !LJ.motor || !LJ.R || LJ.RX) return;
  const R = LJ.R, Cam = LJ.motor._Cam, E = LJ.motor._E, J = LJ.motor._J;
  const PI = Math.PI, clamp = R.clamp;
  const RX = (LJ.RX = { clamp, PI });
  const quieto = () => J.quieto();

  /* ════════ la vista: la imagen de la cámara cubre toda la pantalla (en espejo) ════════ */
  RX.vista = (W, H) => {
    const a = R.aspecto(); let w = W, h = W / a;
    if (h < H) { h = H; w = H * a; }
    return { x: (W - w) / 2, y: (H - h) / 2, w, h };
  };
  /** cámara (0..1, ya en espejo) → pantalla */
  RX.aPant = (u, v, W, H) => { const c = RX.vista(W, H); return { x: c.x + u * c.w, y: c.y + v * c.h }; };
  /** pantalla → cámara (0..1, en espejo) */
  RX.aCam = (x, y, W, H) => { const c = RX.vista(W, H); return { u: (x - c.x) / c.w, v: (y - c.y) / c.h }; };

  /* ════════ la silueta (máscara de 96×72, un byte por punto, sin espejo tal como sale del hilo de visión) ════════ */
  const fresca = () => { const r = Cam.res; return r && R.conCamara() && performance.now() - Cam.tRes < 600 ? r : null; };
  RX.mascara = () => { const r = fresca(); return r && r.mascara ? r.mascara : null; };
  const leeM = (m, u, v) => {
    if (!m || u < 0 || u > 1 || v < 0 || v > 1) return 0;
    const x = Math.min(m.w - 1, Math.floor((1 - u) * m.w)), y = Math.min(m.h - 1, Math.floor(v * m.h));
    return m.d[y * m.w + x] / 255;
  };
  RX.silEn = (u, v, m) => leeM(m || RX.mascara(), u, v);
  /** ¿Tu silueta tapa este punto de la pantalla? 0..1 */
  RX.silPant = (x, y, W, H, m) => { const p = RX.aCam(x, y, W, H); return leeM(m || RX.mascara(), p.u, p.v); };
  /** Fracción de un segmento de pantalla que pisa tu silueta (para los láseres). */
  RX.silLinea = (x1, y1, x2, y2, W, H, n = 28, m) => {
    m = m || RX.mascara(); if (!m) return 0;
    let k = 0; for (let i = 0; i <= n; i++) { const t = i / n; if (RX.silPant(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, W, H, m) > 0.55) k++; }
    return k / (n + 1);
  };

  // historia de siluetas (para «tu sombra de hace 2 s») y movimiento (diferencia entre siluetas seguidas)
  const HIST = []; let nAnt = -1, prevD = null;
  const mov = { e: 0, area: 0, u: 0.5, v: 0.5, vu: 0, vv: 0, ok: false, t: 0 };
  function actualizaMascara() {
    const r = fresca(); if (!r || !r.mascara || Cam.nRes === nAnt) return;
    nAnt = Cam.nRes;
    const m = r.mascara, d = m.d, n = d.length; let s = 0, sx = 0, sy = 0, dif = 0;
    for (let i = 0; i < n; i++) {
      const c = d[i]; if (prevD) dif += Math.abs(c - prevD[i]);
      if (c > 128) { s++; sx += i % m.w; sy += (i / m.w) | 0; }
    }
    const ahora = performance.now(), dt = clamp((ahora - mov.t) / 1000, 0.016, 0.3);
    const area = s / n, u = s ? 1 - (sx / s + 0.5) / m.w : 0.5, v = s ? (sy / s + 0.5) / m.h : 0.5;
    const e = prevD ? clamp(dif / n / 255 * 9, 0, 1) : 0;
    mov.vu = mov.ok ? (u - mov.u) / dt : 0; mov.vv = mov.ok ? (v - mov.v) / dt : 0;
    mov.e += (e - mov.e) * 0.45; mov.area = area; mov.u = u; mov.v = v; mov.ok = s > n * 0.01; mov.t = ahora;
    prevD = d.slice();
    HIST.push({ t: ahora, d: prevD, u, v }); while (HIST.length && ahora - HIST[0].t > 4000) HIST.shift();
  }
  /** La silueta de hace `seg` segundos (o null). */
  RX.mascaraHace = (seg) => {
    const t = performance.now() - seg * 1000; let best = null;
    for (const h of HIST) { if (h.t <= t) best = h; else break; }
    return best ? { w: 96, h: 72, d: best.d, u: best.u, v: best.v } : null;
  };

  /** Dónde estás y cuánto te mueves, con lo que haya: silueta, cuerpo o el dedo/ratón.
   *  → {x, y (0..1 de la pantalla), e (movimiento 0..1), area, ok, fuente} */
  let ptrAnt = null, ptrE = 0;
  let presC = null;
  RX.presencia = (W, H) => {                       // una vez por fotograma (paso y pinta ven lo mismo)
    if (presC && presC.t === J.t && presC.W === W) return presC.v;
    const v = presencia(W, H); presC = { t: J.t, W, v }; return v;
  };
  function presencia(W, H) {
    actualizaMascara();
    if (R.conCamara() && mov.ok && performance.now() - mov.t < 700) {
      const p = RX.aPant(mov.u, mov.v, W, H);
      return { x: p.x / W, y: p.y / H, e: mov.e, area: mov.area, ok: true, fuente: 'silueta', vx: mov.vu, vy: mov.vv };
    }
    const b = R.cuerpo();
    if (b) {
      const c = b.cad || b.hom, p = RX.aPant(c.x, c.y, W, H), v = Math.hypot(b.vel.i.x, b.vel.i.y) + Math.hypot(b.vel.d.x, b.vel.d.y);
      return { x: p.x / W, y: p.y / H, e: clamp(v / 6, 0, 1), area: 0.2, ok: true, fuente: 'cuerpo', vx: 0, vy: 0 };
    }
    // sin cámara: el dedo o el ratón (y moverlo deprisa = moverte)
    const q = E.ptr, ahora = performance.now();
    if (ptrAnt) { const dt = Math.max(0.016, (ahora - ptrAnt.t) / 1000), v = Math.hypot(q.x - ptrAnt.x, q.y - ptrAnt.y) / dt; ptrE += (clamp(v / 1.2, 0, 1) - ptrE) * 0.3; }
    const vx = ptrAnt ? (q.x - ptrAnt.x) / Math.max(0.016, (ahora - ptrAnt.t) / 1000) : 0;
    ptrAnt = { x: q.x, y: q.y, t: ahora };
    let kx = 0; if (E.teclas.has('ArrowLeft')) kx -= 1; if (E.teclas.has('ArrowRight')) kx += 1;
    if (kx || E.teclas.has('ArrowUp') || E.teclas.has('ArrowDown')) ptrE = Math.max(ptrE, 0.6);
    return { x: q.x, y: q.y, e: ptrE, area: 0, ok: true, fuente: 'toque', vx, vy: 0 };
  };
  RX.reset = () => { HIST.length = 0; nAnt = -1; prevD = null; Object.assign(mov, { e: 0, ok: false, t: 0 }); ptrAnt = null; ptrE = 0; banco.perdidas = 0; banco.antHay = null; trazoReset(); };

  /* ════════ la capa WebGL2 ════════ */
  const hex = (c) => { c = String(c || '#000').replace('#', ''); if (c.length === 3) c = c.split('').map((x) => x + x).join(''); const n = parseInt(c.slice(0, 6), 16) || 0; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const VS = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
  const FS = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uT, uMaskOn, uGrano, uNiebla, uSil; uniform vec3 uC1, uC2, uCs;
uniform sampler2D uMask; uniform vec4 uVista; uniform vec4 uLuz[8]; uniform vec3 uLuzC[8]; uniform int uNL;
out vec4 o;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++){ s += a * n(p); p *= 2.03; a *= .5; } return s; }
void main(){
  vec2 uv = gl_FragCoord.xy / uRes; uv.y = 1. - uv.y;
  vec3 col = mix(uC1, uC2, uv.y);
  float f = fbm(vec2(uv.x * 3. + uT * .03, uv.y * 2. - uT * .02) + fbm(uv * 2. + uT * .05));
  col += uC2 * f * uNiebla;
  if (uMaskOn > .5) {
    vec2 m = (uv - uVista.xy) / uVista.zw;
    if (m.x >= 0. && m.x <= 1. && m.y >= 0. && m.y <= 1.) {
      m.x = 1. - m.x;
      float s = texture(uMask, m).r, gl = 0.;
      for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) gl += texture(uMask, m + vec2(float(i), float(j)) * vec2(.018, .024)).r;
      gl /= 25.;
      float borde = clamp(gl * 1.7 - s * .95, 0., 1.);
      col = mix(col, uCs * .18, s * .6 * uSil);
      col += uCs * borde * 1.4 * uSil + uCs * gl * .22 * uSil * (.65 + .35 * sin(uT * 2. + uv.y * 24.));
    }
  }
  for (int i = 0; i < 8; i++) { if (i >= uNL) break; vec4 L = uLuz[i]; vec2 d = (uv - L.xy) * vec2(uRes.x / uRes.y, 1.);
    float k = L.w * L.z * L.z / (dot(d, d) + L.z * L.z * .3); col += uLuzC[i] * k * .4; }
  float v = length((uv - .5) * vec2(1.1, 1.)); col *= 1. - smoothstep(.42, .95, v) * .78;
  col += (h(uv * uRes + fract(uT * 7.) * 91.) - .5) * uGrano;
  o = vec4(col, 1.);
}`;
  let G = null;           // {cv, gl, prog, u, tex}
  RX.webgl = () => {
    if (G !== null) return !!G;
    G = false;
    try {
      const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: true });
      if (!gl) return false;
      const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
      const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const u = {}; ['uRes', 'uT', 'uMaskOn', 'uGrano', 'uNiebla', 'uSil', 'uC1', 'uC2', 'uCs', 'uMask', 'uVista', 'uLuz', 'uLuzC', 'uNL'].forEach((k) => { u[k] = gl.getUniformLocation(prog, k); });
      const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 96, 72, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(96 * 72));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(u.uMask, 0);
      cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); G = false; });
      G = { cv, gl, prog, u, tex, ms: 0 };
    } catch (e) { console.warn('[reloj] sin WebGL2, versión sencilla:', e && e.message); G = false; }
    return !!G;
  };
  const LUZ = new Float32Array(32), LUZC = new Float32Array(24);
  /** Pinta el fondo de la otra hora en g (todo el lienzo).
   *  o: {c1, c2 (degradado), cs (color de tu silueta), niebla 0..1, sil 0..1 (0 = sin silueta), mascara (otra máscara),
   *      luces: [{x, y (0..1), r (radio 0..1), a (fuerza), c (color)}], grano} */
  RX.atmosfera = (g, Jx, o = {}) => {
    const W = Jx.W, H = Jx.H, m = o.mascara !== undefined ? o.mascara : (o.sil ? RX.mascara() : null);
    const luces = (o.luces || []).slice(0, 8), t = Jx.t + (o.t0 || 0);
    if (!quieto() && RX.webgl()) {
      const t0 = performance.now(), { cv, gl, u } = G;
      const esc = W * H > 1.2e6 ? 0.4 : 0.5, w = Math.max(64, Math.round(W * esc)), h = Math.max(48, Math.round(H * esc));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(u.uRes, w, h); gl.uniform1f(u.uT, t);
      gl.uniform3fv(u.uC1, hex(o.c1 || '#05030f')); gl.uniform3fv(u.uC2, hex(o.c2 || '#24124a')); gl.uniform3fv(u.uCs, hex(o.cs || '#b197fc'));
      gl.uniform1f(u.uNiebla, o.niebla == null ? 0.5 : o.niebla); gl.uniform1f(u.uSil, o.sil || 0); gl.uniform1f(u.uGrano, o.grano == null ? 0.07 : o.grano);
      if (m) { gl.bindTexture(gl.TEXTURE_2D, G.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 96, 72, gl.RED, gl.UNSIGNED_BYTE, m.d); }
      gl.uniform1f(u.uMaskOn, m ? 1 : 0);
      const v = RX.vista(W, H); gl.uniform4f(u.uVista, v.x / W, v.y / H, v.w / W, v.h / H);
      LUZ.fill(0); LUZC.fill(0);
      luces.forEach((L, i) => { LUZ.set([L.x, L.y, L.r || 0.08, L.a == null ? 1 : L.a], i * 4); LUZC.set(hex(L.c || '#ffd43b'), i * 3); });
      gl.uniform4fv(u.uLuz, LUZ); gl.uniform3fv(u.uLuzC, LUZC); gl.uniform1i(u.uNL, luces.length);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      g.drawImage(cv, 0, 0, W, H);
      G.ms += (performance.now() - t0 - G.ms) * 0.1;
      return;
    }
    // versión sencilla (2D)
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, o.c1 || '#05030f'); gr.addColorStop(1, o.c2 || '#24124a');
    g.fillStyle = gr; g.fillRect(-40, -40, W + 80, H + 80);
    if (m) RX.pintaSilueta(g, m, W, H, o.cs || '#b197fc', 0.55 * (o.sil || 0));
    luces.forEach((L) => RX.luz(g, L.x * W, L.y * H, (L.r || 0.08) * H * 2.2, L.c || '#ffd43b', 0.5 * (L.a == null ? 1 : L.a)));
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7);
    vg.addColorStop(0, '#0000'); vg.addColorStop(1, '#000c'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  };

  /** Una máscara dibujada en 2D (blanda, con su color), por ejemplo tu sombra de hace 2 segundos. */
  const sc = document.createElement('canvas'); sc.width = 96; sc.height = 72;
  const scx = sc.getContext('2d'), img = scx.createImageData(96, 72);
  RX.pintaSilueta = (g, m, W, H, col = '#b197fc', alpha = 0.8, o = {}) => {
    if (!m) return;
    const [r, gg, b] = hex(col).map((x) => Math.round(x * 255)), d = img.data;
    for (let i = 0; i < 96 * 72; i++) { const j = i * 4; d[j] = r; d[j + 1] = gg; d[j + 2] = b; d[j + 3] = m.d[i]; }
    scx.putImageData(img, 0, 0);
    const v = RX.vista(W, H), dx = (o.dx || 0) * W, dy = (o.dy || 0) * H;
    g.save(); g.globalAlpha = alpha; g.imageSmoothingEnabled = true;
    if (!quieto() && o.halo !== false) { g.shadowColor = col; g.shadowBlur = 24; }
    g.translate(v.x + v.w + dx, v.y + dy); g.scale(-1, 1); g.drawImage(sc, 0, 0, v.w, v.h);
    g.restore();
  };
  /** Luz que brilla (aditiva). */
  RX.luz = (g, x, y, r, col = '#ffd43b', a = 0.6) => {
    if (!(r > 0)) return;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, col + '00');
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = clamp(a, 0, 1); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, PI * 2); g.fill(); g.restore();
  };
  /** El Ojo de Michi (apertura 0..1; mira hacia (mx, my) en −1..1). */
  RX.ojo = (g, x, y, r, ab, mx = 0, my = 0, rojo = '#ff2d2d') => {
    ab = clamp(ab, 0, 1);
    g.save(); g.translate(x, y);
    RX.luz(g, 0, 0, r * 2.4, rojo, 0.12 + ab * 0.35);
    g.fillStyle = '#0b0614'; g.strokeStyle = '#ffd43b'; g.lineWidth = Math.max(2, r * 0.07);
    g.beginPath(); g.moveTo(-r * 1.4, 0); g.quadraticCurveTo(0, -r * 1.25 * ab - 1, r * 1.4, 0); g.quadraticCurveTo(0, r * 1.25 * ab + 1, -r * 1.4, 0); g.closePath(); g.fill(); g.stroke();
    if (ab > 0.08) {
      g.save(); g.clip();
      g.fillStyle = rojo; g.beginPath(); g.arc(mx * r * 0.5, my * r * 0.3, r * 0.62, 0, PI * 2); g.fill();
      g.fillStyle = '#000'; g.beginPath(); g.ellipse(mx * r * 0.5, my * r * 0.3, r * 0.12, r * 0.52, 0, 0, PI * 2); g.fill();
      g.fillStyle = '#fff9'; g.beginPath(); g.arc(mx * r * 0.5 + r * 0.22, my * r * 0.3 - r * 0.22, r * 0.1, 0, PI * 2); g.fill();
      g.restore();
    }
    g.restore();
  };

  /* ════════ trazos con la mano: reconocedor de plantillas (al estilo «$1», sin girar: la orientación cuenta) ════════ */
  const NP = 32;
  const longitud = (P) => { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y); return L; };
  function remuestrea(P, n = NP) {
    P = P.map((p) => ({ x: p.x, y: p.y })); const I = longitud(P) / (n - 1); if (!(I > 0)) return null;
    let D = 0; const out = [P[0]];
    for (let i = 1; i < P.length; i++) {
      const d = Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y);
      if (D + d >= I && d > 0) { const t = (I - D) / d, q = { x: P[i - 1].x + t * (P[i].x - P[i - 1].x), y: P[i - 1].y + t * (P[i].y - P[i - 1].y) }; out.push(q); P.splice(i, 0, q); D = 0; }
      else D += d;
    }
    while (out.length < n) out.push(P[P.length - 1]);
    return out.slice(0, n);
  }
  function normaliza(P) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; P.forEach((p) => { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); });
    const s = Math.max(x1 - x0, y1 - y0) || 1, cx = P.reduce((a, p) => a + p.x, 0) / P.length, cy = P.reduce((a, p) => a + p.y, 0) / P.length;
    return P.map((p) => ({ x: (p.x - cx) / s, y: (p.y - cy) / s }));
  }
  const prepara = (P) => { const r = remuestrea(P); return r ? normaliza(r) : null; };
  const poli = (pts, n = 64) => { const out = []; for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < n / (pts.length - 1); k++) { const t = k / (n / (pts.length - 1)); out.push({ x: pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, y: pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t }); } const l = pts[pts.length - 1]; out.push({ x: l[0], y: l[1] }); return out; };
  const circ = (dir) => { const o = []; for (let i = 0; i <= 64; i++) { const a = -PI / 2 + dir * i / 64 * PI * 2; o.push({ x: Math.cos(a), y: Math.sin(a) }); } return o; };
  RX.FORMAS = {
    circulo: { n: 'Círculo', e: '◯', p: [circ(1), circ(-1)] },
    triangulo: { n: 'Triángulo', e: '△', p: [poli([[0, -1], [0.9, 0.7], [-0.9, 0.7], [0, -1]]), poli([[0, -1], [-0.9, 0.7], [0.9, 0.7], [0, -1]])] },
    rayo: { n: 'Rayo', e: '⚡', p: [poli([[-1, -0.6], [0, 0.6], [0.2, -0.6], [1, 0.6]]), poli([[1, 0.6], [0.2, -0.6], [0, 0.6], [-1, -0.6]])] },
    uve: { n: 'Uve', e: '✓', p: [poli([[-0.8, -0.8], [0, 0.8], [0.8, -0.8]]), poli([[0.8, -0.8], [0, 0.8], [-0.8, -0.8]])] },
    cuadrado: { n: 'Cuadrado', e: '□', p: [poli([[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]]), poli([[-1, -1], [-1, 1], [1, 1], [1, -1], [-1, -1]])] },
    linea: { n: 'Raya', e: '—', p: [poli([[-1, 0], [1, 0]]), poli([[1, 0], [-1, 0]])] },
    ola: { n: 'Ola', e: '〰', p: [(() => { const o = []; for (let i = 0; i <= 64; i++) o.push({ x: -1 + i / 32, y: Math.sin(i / 64 * PI * 4) * 0.35 }); return o; })()] },
  };
  for (const k in RX.FORMAS) { const f = RX.FORMAS[k]; f.p.push(...f.p.map((P) => P.slice().reverse())); f.t = f.p.map(prepara); }
  /** Qué forma has dibujado: {id, s (0..1), segunda} o null si es muy corto. */
  RX.reconoce = (pts, ids) => {
    if (!pts || pts.length < 6) return null;
    const P = prepara(pts); if (!P) return null;
    const res = [];
    (ids || Object.keys(RX.FORMAS)).forEach((id) => {
      let mejor = 1e9;
      RX.FORMAS[id].t.forEach((T) => { if (!T) return; let d = 0; for (let i = 0; i < NP; i++) d += Math.hypot(P[i].x - T[i].x, P[i].y - T[i].y); mejor = Math.min(mejor, d / NP); });
      res.push({ id, d: mejor });
    });
    res.sort((a, b) => a.d - b.d);
    const s = clamp(1 - res[0].d / 0.42, 0, 1);
    return { id: res[0].id, s, segunda: res[1] ? res[1].id : null, margen: res[1] ? res[1].d - res[0].d : 1 };
  };
  RX._prueba = { remuestrea, normaliza, prepara };

  // el trazo en vivo: con la cámara, mientras pellizcas (o señalas con el índice); sin cámara, mientras arrastras
  const TR = { pts: [], activo: false, sueltoT: 0, ultimo: null };
  function trazoReset() { TR.pts = []; TR.activo = false; TR.sueltoT = 0; TR.ultimo = null; }
  /** Llama cada fotograma. → {pts (en curso), hecho: [puntos] cuando acabas un trazo, o null} (x,y de pantalla 0..1) */
  RX.trazo = (dt, o = {}) => {
    const cam = E.fuente === 'camara', m = cam ? (o.mano != null ? E.manos[o.mano] : E.manos[0]) : null;
    const dibuja = cam ? !!(m && (m.pinza || m.g === 'senala')) : E.ptr.down || E.teclas.has(' ');
    const x = cam ? (m ? m.x : null) : E.x, y = cam ? (m ? m.y : null) : E.y;
    let hecho = null;
    if (dibuja && x != null) {
      TR.sueltoT = 0; TR.activo = true;
      const l = TR.pts[TR.pts.length - 1];
      if (!l || Math.hypot(l.x - x, l.y - y) > 0.004) TR.pts.push({ x, y });
      if (TR.pts.length > 400) TR.pts.shift();
    } else if (TR.activo) {
      TR.sueltoT += dt;
      if (TR.sueltoT > (cam ? 0.18 : 0)) { hecho = TR.pts; TR.ultimo = TR.pts; TR.pts = []; TR.activo = false; }   // con la cámara, un hueco cortito no corta el trazo
    }
    return { pts: TR.pts, hecho };
  };
  RX.pintaTrazo = (g, pts, W, H, col = '#ffd43b') => {
    if (!pts || pts.length < 2) return;
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    [[16, col + '44'], [6, col]].forEach(([lw, c]) => { g.lineWidth = lw; g.strokeStyle = c; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x * W, p.y * H) : g.moveTo(p.x * W, p.y * H))); g.stroke(); });
    g.restore();
  };
  /** Dibuja una forma (para enseñarla) centrada en x,y con tamaño s. */
  RX.pintaForma = (g, id, x, y, s, col = '#e5dbff', lw = 4) => {
    const T = RX.FORMAS[id] && RX.FORMAS[id].p[0]; if (!T) return;
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
    T.forEach((p, i) => (i ? g.lineTo(x + p.x * s / 2, y + p.y * s / 2) : g.moveTo(x + p.x * s / 2, y + p.y * s / 2))); g.stroke(); g.restore();
  };

  /* ════════ tiempo: DTW (compara dos movimientos aunque uno vaya más lento) ════════ */
  /** A, B: listas de vectores. → distancia media por paso del mejor alineamiento (banda de Sakoe-Chiba). */
  RX.dtw = (A, B, dist = R.distRasgos, banda = 0.35) => {
    const n = A.length, m = B.length; if (!n || !m) return Infinity;
    const w = Math.max(Math.abs(n - m), Math.ceil(Math.max(n, m) * banda)), INF = 1e18;
    let prev = new Float64Array(m + 1).fill(INF), cur = new Float64Array(m + 1); prev[0] = 0;
    const len0 = new Int32Array(m + 1); let lenP = new Int32Array(m + 1);
    for (let i = 1; i <= n; i++) {
      cur.fill(INF); const lo = Math.max(1, i - w), hi = Math.min(m, i + w);
      for (let j = lo; j <= hi; j++) {
        const d = dist(A[i - 1], B[j - 1]);
        let best = prev[j - 1], L = lenP[j - 1];
        if (prev[j] < best) { best = prev[j]; L = lenP[j]; }
        if (cur[j - 1] < best) { best = cur[j - 1]; L = len0[j - 1]; }
        cur[j] = d + best; len0[j] = L + 1;
      }
      [prev, cur] = [cur, prev]; lenP = Int32Array.from(len0);
    }
    return prev[m] / Math.max(1, lenP[m]);
  };

  /* ════════ capítulos ════════ */
  const ROMANOS = ['I', 'II', 'III', 'IV', 'V'];
  /** cap = RX.capitulos(J, ['Presencia', …], (i) => {…empieza el capítulo i…}) ; cap.pasa() al cumplirlo. */
  RX.capitulos = (Jx, nombres, alEmpezar) => {
    const c = {
      i: 0, n: nombres.length, nombres, t: 0, fin: false,
      empieza(i) { c.i = i; c.t = 0; c.espera = false; Jx.banner(`Capítulo ${ROMANOS[i] || i + 1}`, nombres[i]); Jx.anuncia(`Capítulo ${i + 1}: ${nombres[i]}`); Jx.sfx('nivel'); if (alEmpezar) alEmpezar(i); },
      pasa() {
        if (c.fin || c.espera) return;
        c.espera = true;
        Jx.capitulo = Math.max(Jx.capitulo || 0, c.i + 1);
        Jx.puntosMas(150 * (c.i + 1), Jx.W / 2, Jx.H * 0.45, `✔ ${nombres[c.i]}`, '#b2f2bb'); Jx.confeti(Jx.W / 2, Jx.H * 0.35, 40);
        if (c.i + 1 >= c.n) { c.fin = true; Jx.banner('⏰ ¡La otra hora es tuya!', 'Has acabado todos los capítulos'); Jx.anuncia('Has acabado todos los capítulos'); Jx.sfx('record'); setTimeout(() => { if (LJ.motor._M.pantalla === 'juego' && c.vivo()) LJ.motor._fin(); }, 2600); return; }
        setTimeout(() => { if (!c.fin && c.vivo()) c.empieza(c.i + 1); }, 1200);
      },
      vivo: () => !!(LJ.motor._M.inst && LJ.motor._M.inst._cap === c),
      paso(dt) { if (!c.ok) { c.ok = true; c.empieza(0); } c.t += dt; },
    };
    Jx.capitulo = 0;
    return c;
  };
  /** Narra una frase: bocadillo en pantalla (sirve de subtítulo) y lector de pantalla. */
  RX.narra = (Jx, t) => { Jx.toast(t); Jx.anuncia(t); };
  /** La pantalla de reglas de la otra hora (dorada y violeta) con el Ojo de Michi dormido. */
  RX.fondoReglas = (icono) => (g, Jx) => {
    RX.atmosfera(g, Jx, { c1: '#05030f', c2: '#2b1660', cs: '#b197fc', niebla: 0.6, sil: 0, luces: [{ x: 0.5, y: 0.2, r: 0.12, a: 0.8, c: '#ffd43b' }, { x: 0.15, y: 0.85, r: 0.1, a: 0.5, c: '#b197fc' }, { x: 0.85, y: 0.8, r: 0.1, a: 0.5, c: '#66d9e8' }] });
    RX.ojo(g, Jx.W / 2, Jx.H * 0.12, Math.min(Jx.W, Jx.H) * 0.05, 0.12 + 0.1 * Math.sin(Jx.t * 0.8 + performance.now() / 900));
  };

  /* ════════ banco de visión (tecla L): lo que la cámara está haciendo, medido ════════ */
  const banco = { on: false, fps: 60, perdidas: 0, antHay: null, nar: [], tUlt: 0 };
  RX.bancoAlterna = () => { banco.on = !banco.on; J.anuncia(banco.on ? 'Banco de visión encendido' : 'Banco de visión apagado'); };
  RX.banco = (g, Jx, dt) => {
    banco.fps += ((dt > 0 ? 1 / dt : 60) - banco.fps) * 0.05;
    if (banco.antHay !== null && banco.antHay && !E.hay && E.fuente === 'camara') banco.perdidas++;
    banco.antHay = E.hay;
    const r = Cam.res;
    if (r && r.pose && Cam.nRes !== banco.nUlt) { banco.nUlt = Cam.nRes; banco.nar.push({ x: r.pose[0], y: r.pose[1] }); if (banco.nar.length > 30) banco.nar.shift(); }
    if (!banco.on) { R.txt(g, 'L · banco de visión', 12, Jx.H - 18, 13, '#ffffff66', 'left', 600); return; }
    let jit = 0; for (let i = 1; i < banco.nar.length; i++) jit += Math.hypot(banco.nar[i].x - banco.nar[i - 1].x, banco.nar[i].y - banco.nar[i - 1].y); jit = banco.nar.length > 1 ? jit / (banco.nar.length - 1) * 1000 : 0;
    const conf = r && r.pose ? (() => { let s = 0; for (let i = 0; i < 33; i++) s += r.pose[i * 4 + 3]; return s / 33; })() : null;
    const v = Cam.video, tms = (r && r.tms) || {};
    const L = [
      `🎞️ ${banco.fps.toFixed(0)} FPS juego${G ? ` · capa GL ${G.ms.toFixed(1)} ms` : ' · 2D'}`,
      `📷 ${v && v.videoWidth ? v.videoWidth + '×' + v.videoHeight : 'sin cámara'} · ${Cam.delegado === 'GPU' ? 'tarjeta gráfica' : Cam.delegado ? 'procesador' : '—'}`,
      `⏱️ latencia ${Math.round(Cam.lat || 0)} ms · visión ${(Cam.ms || 0).toFixed(1)} ms/fotograma`,
      'por tarea: ' + (Object.keys(tms).map((k) => `${k} ${tms[k].toFixed(1)}`).join(' · ') || '—'),
      `🎯 confianza del cuerpo ${conf == null ? '—' : Math.round(conf * 100) + ' %'} · temblor ${jit.toFixed(1)}‰`,
      `🧍 silueta ${Math.round(mov.area * 100)} % · movimiento ${Math.round(mov.e * 100)} % · pérdidas ${banco.perdidas}`,
      `🧩 tareas: ${(Cam.tareas || []).join(', ') || '—'}`,
    ];
    g.save(); g.fillStyle = '#000b'; g.fillRect(8, 62, 390, L.length * 19 + 12); g.restore();
    L.forEach((s, i) => R.txt(g, s, 16, 76 + i * 19, 13, '#d0bfff', 'left', 600));
  };

  /* ════════ pruebas: LumiJuegos.RX.pruebas() ════════ */
  RX.pruebas = () => {
    const fallos = [];
    // cada plantilla se reconoce a sí misma (también dibujada más grande, movida y con algo de temblor)
    Object.keys(RX.FORMAS).forEach((id) => {
      const P = RX.FORMAS[id].p[0].map((p, i) => ({ x: 0.5 + p.x * 0.2 + Math.sin(i * 1.7) * 0.004, y: 0.4 + p.y * 0.2 + Math.cos(i * 1.3) * 0.004 }));
      const r = RX.reconoce(P); if (!r || r.id !== id) fallos.push(`la forma ${id} se reconoce como ${r && r.id}`);
    });
    // DTW: un movimiento y su versión lenta se parecen más que dos movimientos distintos
    const A = [], B = [], C = []; for (let i = 0; i < 20; i++) A.push([Math.sin(i / 3), Math.cos(i / 3)]); for (let i = 0; i < 34; i++) B.push([Math.sin(i / 5.1), Math.cos(i / 5.1)]); for (let i = 0; i < 20; i++) C.push([Math.cos(i), -Math.sin(i * 2)]);
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (!(RX.dtw(A, B, d) < RX.dtw(A, C, d))) fallos.push('DTW no distingue un movimiento lento de otro distinto');
    if (RX.dtw(A, A, d) > 1e-9) fallos.push('DTW de un movimiento consigo mismo no es 0');
    // la vista cubre la pantalla y las conversiones van y vuelven
    const p = RX.aPant(0.3, 0.6, 800, 600), q = RX.aCam(p.x, p.y, 800, 600);
    if (Math.abs(q.u - 0.3) > 1e-6 || Math.abs(q.v - 0.6) > 1e-6) fallos.push('aPant/aCam no van y vuelven');
    // la silueta: una máscara llena da 1 en el centro
    const M = { w: 96, h: 72, d: new Uint8Array(96 * 72).fill(255) };
    if (RX.silPant(400, 300, 800, 600, M) < 0.99 || RX.silLinea(0, 300, 800, 300, 800, 600, 20, M) < 0.99) fallos.push('la silueta llena no se detecta');
    return { formas: Object.keys(RX.FORMAS).length, webgl2: RX.webgl(), fallos };
  };
})();
