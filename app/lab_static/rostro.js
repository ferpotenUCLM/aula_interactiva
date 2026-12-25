/* Spec 059 · Tu cara, viva. Una malla 3D de 478 puntos con la piel de tus propias fotos, dibujada en WebGL sin librerías.
 *   const e = LumiRostro.construye({ frente, lados, gestos, tri })   del escaneo a la cara
 *   const r = LumiRostro.crear(canvas, e, { capas })                 mismas órdenes que LumiAvatar (voz, gesto, espejo…)
 *   r.mira(x, y) · r.ventana(x, y, d) · r.niebla(0…1) · r.capas({…}) · r.pose() → 14 números para el holograma
 * Tus expresiones son tuyas: cada una es la diferencia entre tu cara en reposo y tu cara haciendo ese gesto. Las que no se
 * escanean se calculan con una anatomía básica. La boca y los ojos son huecos de la malla: dentro van dientes, lengua e iris
 * calculados, por eso la mirada puede moverse a donde quiera.
 * Spec 060: las caras escaneadas con el móvil (formato LR02, las hace lumi_cara3d.py) traen unos 7.000 puntos, la piel que cambia con cada
 * gesto (arrugas y párpados), tu iris, tus dientes, de dónde venía la luz y el volumen de la cabeza. Todo eso se dibuja aquí mismo. */
(() => {
  'use strict';
  const N = 478, GESTOS = ['abre', 'cierra', 'sonrisa', 'beso', 'cejas'];
  const LABIO = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];
  const OJO = [[33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7], [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249]];
  const PARP = [[[246, 7], [161, 163], [160, 144], [159, 145], [158, 153], [157, 154], [173, 155]], [[466, 249], [388, 390], [387, 373], [386, 374], [385, 380], [384, 381], [398, 382]]];
  const PLIEGUE = [[247, 30, 29, 27, 28, 56, 190], [467, 260, 259, 257, 258, 286, 414]], IRIS = [468, 473];
  const OVALO = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
  const lim = (v, a, b) => Math.max(a, Math.min(b, v)), suave = (a, b, x) => { const t = lim((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const res = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], pun = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const uni = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, med = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

  /** Los triángulos salen de las aristas de MediaPipe: vienen de tres en tres. */
  const triangulos = (aristas) => { const t = []; for (let i = 0; i + 2 < aristas.length; i += 3) t.push(aristas[i][0], aristas[i + 1][0], aristas[i + 2][0]); return Uint16Array.from(t); };
  /** De la imagen a la cabeza: quita posición, giro y tamaño. Devuelve los puntos y la postura que tenías. */
  function canoniza(m, W, H) {
    const P = (i) => [m[i * 3] * W, -m[i * 3 + 1] * H, -m[i * 3 + 2] * W], a = P(234), b = P(454), s = Math.hypot(...res(b, a)) || 1;
    const ex = uni(res(b, a)); let ey = res(med(P(162), P(389)), med(P(132), P(361))); const k = pun(ey, ex); ey = uni([ey[0] - k * ex[0], ey[1] - k * ex[1], ey[2] - k * ex[2]]); const ez = cruz(ex, ey), c = med(a, b), v = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { const p = res(P(i), c); v[i * 3] = pun(p, ex) / s; v[i * 3 + 1] = pun(p, ey) / s; v[i * 3 + 2] = pun(p, ez) / s; }
    return { v, ex, ey, ez, c, s, yaw: Math.atan2(ez[0], ez[2]), pitch: Math.asin(lim(ez[1], -1, 1)), roll: Math.atan2(ex[1], ex[0]) };
  }
  const centro = (v, ix) => { const c = [0, 0, 0]; ix.forEach((i) => { for (let k = 0; k < 3; k++) c[k] += v[i * 3 + k] / ix.length; }); return c; };

  /** Expresiones de repuesto, calculadas sobre tu propia cara, para las que no se hayan escaneado. */
  function gestosBase(v) {
    const g = {}; GESTOS.forEach((k) => { g[k] = new Float32Array(N * 3); });
    const boca = centro(v, LABIO), men = v[152 * 3 + 1], arriba = new Set(LABIO.slice(0, 11)), abajo = new Set(LABIO.slice(11)), izq = [v[61 * 3], v[61 * 3 + 1]], der = [v[291 * 3], v[291 * 3 + 1]], an = der[0] - izq[0];
    for (let i = 0; i < N; i++) {
      const x = v[i * 3], y = v[i * 3 + 1], j = i * 3, lado = 1 - suave(0.2, 0.48, Math.abs(x));
      let w = arriba.has(i) ? 0 : suave(0, 0.07, boca[1] - y) * lado;
      if (abajo.has(i)) w = Math.sin(lim((x - izq[0]) / an, 0, 1) * Math.PI) ** 0.5;
      g.abre[j + 1] = -0.17 * w; g.abre[j + 2] = -0.05 * w * suave(boca[1], men, y);
      for (const [c, s] of [[izq, -1], [der, 1]]) { const d = Math.exp(-((x - c[0]) ** 2 + (y - c[1] - 0.03) ** 2) / 0.016); g.sonrisa[j] += s * 0.05 * d; g.sonrisa[j + 1] += 0.045 * d; g.sonrisa[j + 2] -= 0.02 * d; }
      const dm = Math.exp(-(((x - boca[0]) / 0.2) ** 2 + ((y - boca[1]) / 0.12) ** 2)); g.beso[j] = -(x - boca[0]) * 0.42 * dm; g.beso[j + 2] = 0.05 * dm;
    }
    const cej = [[105, 66, 107, 63, 70, 52, 65, 53, 46, 55], [334, 296, 336, 293, 300, 282, 295, 283, 276, 285]];
    for (const c of cej) { const q = centro(v, c); for (let i = 0; i < N; i++) { const d = ((v[i * 3] - q[0]) / 0.16) ** 2 + ((v[i * 3 + 1] - q[1] - 0.03) / 0.07) ** 2; g.cejas[i * 3 + 1] += 0.05 * Math.exp(-d); } }
    PARP.forEach((ps, o) => ps.forEach(([u, d], n) => { for (let k = 0; k < 3; k++) { const h = v[d * 3 + k] - v[u * 3 + k]; g.cierra[u * 3 + k] = h * 1.02 + (k === 2 ? 0.01 : 0); g.cierra[d * 3 + k] = -h * 0.04; g.cierra[PLIEGUE[o][n] * 3 + k] = h * 0.4; } }));
    return g;
  }
  /** Lo escaneado se limpia: fuera el temblor de los puntos que no participan en el gesto. */
  function limpiaGesto(d, base) {
    let mx = 1e-6; for (let i = 0; i < N; i++) mx = Math.max(mx, Math.hypot(d[i * 3], d[i * 3 + 1], d[i * 3 + 2])); const o = new Float32Array(N * 3);
    for (let i = 0; i < 468; i++) { const l = Math.hypot(d[i * 3], d[i * 3 + 1], d[i * 3 + 2]), b = Math.hypot(base[i * 3], base[i * 3 + 1], base[i * 3 + 2]); const w = suave(0.12, 0.4, l / mx) * (b > 0.002 ? 1 : 0.35); for (let k = 0; k < 3; k++) o[i * 3 + k] = d[i * 3 + k] * w; }
    return o;
  }

  /* ── WebGL, lo mínimo ── */
  function prog(gl, vs, fs) { const p = gl.createProgram(); [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([t, s]) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const o = { p, a: {}, u: {} }; let n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); while (n--) { const i = gl.getActiveAttrib(p, n); o.a[i.name] = gl.getAttribLocation(p, i.name); } n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); while (n--) { const i = gl.getActiveUniform(p, n), k = i.name.replace('[0]', ''); o.u[k] = gl.getUniformLocation(p, i.name); } return o; }
  function textura(gl, img, fina) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); if (fina && window.WebGL2RenderingContext && gl instanceof WebGL2RenderingContext) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const x = gl.getExtension('EXT_texture_filter_anisotropic'); if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 4); } return t; }
  const buf = (gl, d, uso) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, uso || gl.STATIC_DRAW); return b; };
  const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };
  function normales(v, tri, out) { const M = v.length; out = out || new Float32Array(M); out.fill(0); for (let t = 0; t < tri.length; t += 3) { const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3, ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2], x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx; for (const i of [a, b, c]) { out[i] += x; out[i + 1] += y; out[i + 2] += z; } } let s = 0; for (let i = 2; i < M; i += 3) s += out[i]; s = s < 0 ? -1 : 1; for (let i = 0; i < M; i += 3) { const l = s * (Math.hypot(out[i], out[i + 1], out[i + 2]) || 1); out[i] /= l; out[i + 1] /= l; out[i + 2] /= l; } return out; }

  /** La piel desplegada: junta la foto de frente y las de los lados; en cada punto manda la que lo ve más de cara. */
  function hornea(v0, uv, tri, vistas, T = 1024) {
    const cv = lienzo(T, T), gl = cv.getContext('webgl', { preserveDrawingBuffer: true, alpha: false, antialias: false }); if (!gl) throw new Error('sin WebGL');
    vistas = [vistas[0], vistas[1] || vistas[0], vistas[2] || vistas[0]];
    const pes = new Float32Array(N * 3), pos = vistas.map((s) => { const p = new Float32Array(N * 2); for (let i = 0; i < N; i++) { p[i * 2] = s.m[i * 3]; p[i * 2 + 1] = s.m[i * 3 + 1]; } return p; });
    vistas.forEach((s, k) => { const n = normales(Float32Array.from(s.m, (x, i) => (i % 3 === 0 ? x * s.W : i % 3 === 1 ? -x * s.H : -x * s.W)), tri); for (let i = 0; i < N; i++) pes[i * 3 + k] = k && s === vistas[0] ? 0 : Math.max(0.0001, Math.max(0, n[i * 3 + 2]) ** 5 * (k ? 0.75 : 1)); });
    // que las tres fotos tengan el mismo tono (la luz cambia al girarse)
    const color = (s) => { const c = lienzo(160, 160 * s.H / s.W), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(s.img, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height).data; return (i) => { const q = (lim(Math.round(s.m[i * 3 + 1] * c.height), 0, c.height - 1) * c.width + lim(Math.round(s.m[i * 3] * c.width), 0, c.width - 1)) * 4; return [d[q], d[q + 1], d[q + 2]]; }; };
    const cs = vistas.map(color), gan = vistas.map((s, k) => { if (!k) return [1, 1, 1]; const a = [1, 1, 1], b = [1, 1, 1]; for (let i = 0; i < 468; i++) { const w = Math.min(pes[i * 3], pes[i * 3 + k]); if (w < 0.02) continue; const p = cs[0](i), q = cs[k](i); for (let c = 0; c < 3; c++) { a[c] += p[c] * w; b[c] += q[c] * w; } } return a.map((x, c) => lim(x / b[c], 0.6, 1.6)); });
    const pr = prog(gl, 'attribute vec2 uv,p0,p1,p2;attribute vec3 w;varying vec2 a,b,c;varying vec3 k;void main(){a=p0;b=p1;c=p2;k=w;gl_Position=vec4(uv*2.-1.,0.,1.);}', 'precision mediump float;uniform sampler2D s0,s1,s2;uniform vec3 g[3];varying vec2 a,b,c;varying vec3 k;void main(){vec3 w=k/(k.x+k.y+k.z);gl_FragColor=vec4(texture2D(s0,a).rgb*g[0]*w.x+texture2D(s1,b).rgb*g[1]*w.y+texture2D(s2,c).rgb*g[2]*w.z,1.);}');
    gl.useProgram(pr.p); const at = (n, d, k) => { gl.bindBuffer(gl.ARRAY_BUFFER, buf(gl, d)); gl.enableVertexAttribArray(pr.a[n]); gl.vertexAttribPointer(pr.a[n], k, gl.FLOAT, false, 0, 0); };
    at('uv', uv, 2); pos.forEach((p, k) => at('p' + k, p, 2)); at('w', pes, 3); vistas.forEach((s, k) => { const c = lienzo(Math.min(1280, s.W), Math.min(1280, s.W) * s.H / s.W); c.getContext('2d').drawImage(s.img, 0, 0, c.width, c.height); gl.activeTexture(gl.TEXTURE0 + k); textura(gl, c); gl.uniform1i(pr.u['s' + k], k); }); gl.uniform3fv(pr.u.g, gan.flat());
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tri, gl.STATIC_DRAW); const m = [0, 0, 0]; for (let i = 0; i < 40; i++) cs[0](50 + i * 3).forEach((x, c) => { m[c] += x / 40 / 255; }); gl.clearColor(m[0], m[1], m[2], 1); gl.viewport(0, 0, T, T); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawElements(gl.TRIANGLES, tri.length, gl.UNSIGNED_SHORT, 0);
    const out = lienzo(T, T), ox = out.getContext('2d'); ox.translate(0, T); ox.scale(1, -1); ox.drawImage(cv, 0, 0); const e = gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext();   // la fila de arriba de la imagen es v = 0
    return { cv: out, piel: m };
  }
  /** Filtro guiado: la silueta de 96×72 se ajusta a los bordes reales de la foto (pelo, orejas, hombros). */
  function recorta(gris, mas, w, h, r = 6, eps = 0.0012) {
    const caja = (a) => { const t = new Float32Array(w * h), o = new Float32Array(w * h); for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x < w; x++) { if (x + r < w) s += a[y * w + x + r]; if (x - r - 1 >= 0) s -= a[y * w + x - r - 1]; if (x >= 0) t[y * w + x] = s / (Math.min(w - 1, x + r) - Math.max(0, x - r) + 1); } } for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y < h; y++) { if (y + r < h) s += t[(y + r) * w + x]; if (y - r - 1 >= 0) s -= t[(y - r - 1) * w + x]; if (y >= 0) o[y * w + x] = s / (Math.min(h - 1, y + r) - Math.max(0, y - r) + 1); } } return o; };
    const mul = (a, b) => a.map((x, i) => x * b[i]), mI = caja(gris), mP = caja(mas), cI = caja(mul(gris, gris)), cP = caja(mul(gris, mas)), A = new Float32Array(w * h), B = new Float32Array(w * h); for (let i = 0; i < w * h; i++) { A[i] = (cP[i] - mI[i] * mP[i]) / (cI[i] - mI[i] * mI[i] + eps); B[i] = mP[i] - A[i] * mI[i]; }
    const a = caja(A), b = caja(B); return gris.map((g, i) => lim(a[i] * g + b[i], 0, 1));
  }
  /** Pelo, orejas, cuello y hombros: la foto de frente sobre un relieve que se aleja por detrás de la cara. */
  function cabeza(f, C) {
    const T = 640, lado = 2.7 * C.s, cx = C.c[0], cy = -C.c[1], x0 = cx - lado / 2, y0 = cy - lado * 0.44, cv = lienzo(T, T), x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(f.img, x0, y0, lado, lado, 0, 0, T, T);
    const Q = 224, mini = lienzo(Q, Q), mx = mini.getContext('2d', { willReadFrequently: true }); mx.drawImage(cv, 0, 0, Q, Q); const d = mx.getImageData(0, 0, Q, Q).data, gris = new Float32Array(Q * Q), mas = new Float32Array(Q * Q);
    const K = f.mascara; for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const o = j * Q + i, u = (x0 + (i + 0.5) / Q * lado) / f.W, v = (y0 + (j + 0.5) / Q * lado) / f.H; gris[o] = (d[o * 4] * 0.3 + d[o * 4 + 1] * 0.59 + d[o * 4 + 2] * 0.11) / 255; if (u < 0 || v < 0 || u > 1 || v > 1) continue; if (!K) { mas[o] = Math.hypot((u - cx / f.W) * f.W / C.s, ((v - cy / f.H) * f.H / C.s) + 0.05) < 0.78 ? 1 : 0; continue; } const a = lim(u * K.w - 0.5, 0, K.w - 1.001), b = lim(v * K.h - 0.5, 0, K.h - 1.001), ia = a | 0, ib = b | 0, fa = a - ia, fb = b - ib, D = K.d, q = ib * K.w + ia; mas[o] = ((D[q] * (1 - fa) + D[q + 1] * fa) * (1 - fb) + (D[q + K.w] * (1 - fa) + D[q + K.w + 1] * fa) * fb) / 255; }
    const m = recorta(gris, mas, Q, Q), am = mx.createImageData(Q, Q); for (let i = 0; i < Q * Q; i++) { am.data[i * 4 + 3] = 255 * suave(0.55, 0.95, m[i]); } mx.putImageData(am, 0, 0); x.globalCompositeOperation = 'destination-in'; x.imageSmoothingQuality = 'high'; x.drawImage(mini, 0, 0, T, T); x.globalCompositeOperation = 'source-over';
    // relieve: a cada ángulo, el fondo del óvalo de tu cara; hacia fuera se va curvando hacia atrás
    const G = 44, ov = OVALO.map((i) => [f.m[i * 3] * f.W - cx, -(f.m[i * 3 + 1] * f.H - cy), -f.m[i * 3 + 2] * f.W - C.c[2]].map((q) => q / C.s)), an = ov.map((p) => [Math.atan2(p[1], p[0]), Math.hypot(p[0], p[1]), p[2]]).sort((a, b) => a[0] - b[0]);
    const borde = (a) => { let i = an.findIndex((q) => q[0] >= a); if (i < 0) i = 0; const p = an[(i + an.length - 1) % an.length], q = an[i]; let da = q[0] - p[0], db = a - p[0]; if (da <= 0) da += 2 * Math.PI; if (db < 0) db += 2 * Math.PI; const t = lim(db / da, 0, 1); return [p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]; };
    const men = Math.min(...ov.map((p) => p[1])), g = new Float32Array(G * G * 6); for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const u = i / (G - 1), v = j / (G - 1), X = (x0 + u * lado - cx) / C.s, Y = -(y0 + v * lado - cy) / C.s, [rb, zb] = borde(Math.atan2(Y, X)), ro = Math.hypot(X, Y) / rb; let z = ro < 1 ? zb - 0.03 : zb - 0.03 - 0.5 * Math.min(1.2, ro - 1); const cu = suave(men + 0.02, men - 0.12, Y); z = z * (1 - cu) + (ov[18][2] - 0.2) * cu; const o = (j * G + i) * 6; g[o] = X; g[o + 1] = Y; g[o + 2] = z; g[o + 3] = u; g[o + 4] = v; g[o + 5] = 1 - 0.86 * suave(men - 0.05, men - 0.45, Y); }
    const t = []; for (let j = 0; j < G - 1; j++) for (let i = 0; i < G - 1; i++) { const a = j * G + i; t.push(a, a + 1, a + G, a + 1, a + G + 1, a + G); } return { cv, g, t: Uint16Array.from(t), men };
  }
  /** Color del iris y de lo blanco del ojo, de tu foto. */
  function colorOjos(f) {
    const x = lienzo(f.W, f.H).getContext('2d', { willReadFrequently: true }); x.drawImage(f.img, 0, 0, f.W, f.H); const ac = [0, 0, 0, 0], bl = [0, 0, 0, 0];
    IRIS.forEach((c, o) => { const px = f.m[c * 3] * f.W, py = f.m[c * 3 + 1] * f.H, r = Math.hypot((f.m[(c + 1) * 3] - f.m[c * 3]) * f.W, (f.m[(c + 1) * 3 + 1] - f.m[c * 3 + 1]) * f.H); for (let a = 0; a < 40; a++) { const an = a / 40 * 6.283, y = Math.sin(an) * 0.62 * r; if (y < -r * 0.3) continue; const d = x.getImageData(lim(px + Math.cos(an) * 0.68 * r, 0, f.W - 1), lim(py + y, 0, f.H - 1), 1, 1).data; if (d[0] + d[1] + d[2] > 560) continue; for (let k = 0; k < 3; k++) ac[k] += d[k]; ac[3]++; } for (const s of [-1.5, 1.5]) { const d = x.getImageData(lim(px + s * r, 0, f.W - 1), lim(py, 0, f.H - 1), 1, 1).data; for (let k = 0; k < 3; k++) bl[k] += d[k]; bl[3]++; } });
    const iris = ac[3] ? ac.slice(0, 3).map((q) => lim(q / ac[3] / 255 * 1.15, 0.06, 0.9)) : [0.3, 0.2, 0.12], b = bl.slice(0, 3).map((q) => q / bl[3] / 255), g = (b[0] + b[1] + b[2]) / 3; return { iris, blanco: b.map((q) => lim(0.5 * q / (g || 1) * 0.8 + 0.42, 0.6, 0.92)) };
  }

  /** Del escaneo a la cara. frente/lados: {img, W, H, m (478×3), mascara?}; gestos: { sonrisa: m, … }. */
  function construye({ frente, lados = [], gestos = {}, tri, estilo = {} }) {
    // en reposo, la cara queda como en tu foto de frente: todo se guarda girado a esa postura
    const C = canoniza(frente.m, frente.W, frente.H), alaFoto = (q) => { const o = new Float32Array(q.length); for (let i = 0; i < q.length; i += 3) for (let k = 0; k < 3; k++) o[i + k] = q[i] * C.ex[k] + q[i + 1] * C.ey[k] + q[i + 2] * C.ez[k]; return o; }, v0 = alaFoto(C.v), base = gestosBase(v0), exp = {}, propios = [];
    GESTOS.forEach((k) => { const g = gestos[k]; if (!g) { exp[k] = base[k]; return; } const w = alaFoto(canoniza(g.m, g.W, g.H).v), d = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) d[i] = w[i] - v0[i]; exp[k] = limpiaGesto(d, base[k]); if (k === 'cierra') PARP.flat().forEach(([u]) => { for (let q = 0; q < 3; q++) exp[k][u * 3 + q] = base[k][u * 3 + q]; }); propios.push(k); });
    const uv = new Float32Array(N * 2); let a = 9, b = -9, c = 9, d = -9; for (let i = 0; i < N; i++) { const t = Math.atan2(v0[i * 3], v0[i * 3 + 2] + 0.55), y = v0[i * 3 + 1]; uv[i * 2] = t; uv[i * 2 + 1] = y; a = Math.min(a, t); b = Math.max(b, t); c = Math.min(c, y); d = Math.max(d, y); } for (let i = 0; i < N; i++) { uv[i * 2] = 0.01 + 0.98 * (uv[i * 2] - a) / (b - a); uv[i * 2 + 1] = 0.01 + 0.98 * (d - uv[i * 2 + 1]) / (d - c); }
    const h = hornea(v0, uv, tri, [frente, ...lados]), k = cabeza(frente, C), o = colorOjos(frente);
    return { version: 1, v0, uv, tri, exp, piel: h.piel, tex: h.cv, cab: { tex: k.cv, g: k.g, t: k.t, men: k.men }, ojos: { ...o, r: IRIS.map((i) => { const q = [1, 2, 3, 4].map((n) => Math.hypot(v0[(i + n) * 3] - v0[i * 3], v0[(i + n) * 3 + 1] - v0[i * 3 + 1])); return lim(q.reduce((x, y) => x + y) / 4, 0.03, 0.06); }) }, propios, estilo };
  }

  /* ── guardar en un solo bloque (para la caja fuerte y el holograma) ── */
  const aBlob = (cv, t, q) => new Promise((r) => { cv.toBlob(r, t, q); });
  const junta = (a, b) => { if (!b) return a; const c = lienzo(a.width, a.height), x = c.getContext('2d'); x.drawImage(b, 0, 0, c.width, c.height); x.drawImage(a, 0, 0); return c; };
  /** Una cara densa en su versión ligera (478 puntos), para el holograma de los móviles. */
  function ligera(e) {
    const G = e.gc, K = 30, ix = Array.from({ length: K }, (_, i) => Math.round(i * (G - 1) / (K - 1))), g = new Float32Array(K * K * 6), t = []; ix.forEach((j, a) => ix.forEach((i, b) => { for (let c = 0; c < 6; c++) g[(a * K + b) * 6 + c] = e.cab.g[(j * G + i) * 6 + c]; })); for (let j = 0; j < K - 1; j++) for (let i = 0; i < K - 1; i++) { const a = j * K + i; t.push(a, a + 1, a + K, a + 1, a + K + 1, a + K); }
    return { ...e, nv: 0, v0: e.v0.slice(0, N * 3), uv: e.uv.slice(0, N * 2), tri: e.tri0, exp: Object.fromEntries(GESTOS.map((k) => [k, e.exp[k].slice(0, N * 3)])), cab: { ...e.cab, tex: junta(e.cab.tex, e.cuello && e.cuello.tex), g, t: Uint16Array.from(t) } };
  }
  async function empaqueta(e, q = 0.9, T = 0) {
    if (e.nv) e = ligera(e);
    const chico = (cv) => { if (!T || cv.width <= T) return cv; const c = lienzo(T, T * cv.height / cv.width), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, c.width, c.height); return c; };
    const bs = [], cab = { version: 1, piel: e.piel, ojos: e.ojos, propios: e.propios, estilo: e.estilo, men: e.cab.men, p: [] }, mete = (n, t, d) => { cab.p.push([n, t, d.byteLength]); bs.push(d); };
    const i16 = (f) => Int16Array.from(f, (x) => lim(Math.round(x * 12000), -32767, 32767)); mete('v0', 's', i16(e.v0)); mete('uv', 'u', Uint16Array.from(e.uv, (x) => lim(x * 65535, 0, 65535))); mete('tri', 't', e.tri); GESTOS.forEach((k) => mete('exp.' + k, 's', i16(e.exp[k]))); mete('g', 's', i16(e.cab.g)); mete('gt', 't', e.cab.t);
    mete('tex', 'i', await (await aBlob(chico(e.tex), 'image/jpeg', q)).arrayBuffer()); mete('ctex', 'i', await (await aBlob(chico(e.cab.tex), 'image/webp', q)).arrayBuffer());
    const j = new TextEncoder().encode(JSON.stringify(cab)), out = new Uint8Array(8 + j.length + bs.reduce((s, b) => s + b.byteLength, 0)); out.set([76, 82, 48, 49]); new DataView(out.buffer).setUint32(4, j.length, true); out.set(j, 8); let o = 8 + j.length; bs.forEach((b) => { out.set(new Uint8Array(b.buffer || b, b.byteOffset || 0, b.byteLength), o); o += b.byteLength; }); return out;
  }
  async function desempaqueta(u8) {
    if (u8[0] !== 76 || u8[1] !== 82) throw new Error('no es un rostro'); const n = new DataView(u8.buffer, u8.byteOffset).getUint32(4, true), c = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + n))), d = {}; let o = 8 + n;
    for (const [k, t, l] of c.p) { const b = u8.slice(o, o + l); o += l; d[k] = t === 's' ? Float32Array.from(new Int16Array(b.buffer), (x) => x / 12000) : t === 'u' ? Float32Array.from(new Uint16Array(b.buffer), (x) => x / 65535) : t === 't' ? new Uint16Array(b.buffer) : await imagen(new Blob([b])); }
    if (c.version === 2) return densa(c, d);
    return { version: 1, v0: d.v0, uv: d.uv, tri: d.tri, exp: Object.fromEntries(GESTOS.map((k) => [k, d['exp.' + k]])), piel: c.piel, tex: d.tex, cab: { tex: d.ctex, g: d.g, t: d.gt, men: c.men }, ojos: c.ojos, propios: c.propios, estilo: c.estilo };
  }
  /** LR02: completa lo que no se haya escaneado (gestos calculados) y prepara lo que hace falta para dibujar. */
  function densa(c, d) {
    const nv = c.nv, P = d.padres, exp = {}, baja = (v) => { const o = new Float32Array(nv * 3); o.set(v); for (let i = N, k = 0; i < nv; i++, k += 2) for (let q = 0; q < 3; q++) o[i * 3 + q] = (o[P[k] * 3 + q] + o[P[k + 1] * 3 + q]) / 2; return o; }; let base = null;
    GESTOS.forEach((k) => { exp[k] = d['exp.' + k]; if (!exp[k]) { base = base || gestosBase(d.v0.slice(0, N * 3)); exp[k] = baja(base[k]); } });
    return { version: 2, nv, v0: d.v0, uv: d.uv, tri: d.tri, tri0: d.tri0, padres: P, bor: d.bor, exp, piel: c.piel, tex: d.tex, cab: { tex: d.ctex, g: d.g, t: d.gt, men: c.men }, gc: c.gc, cuello: d.ntex ? { tex: d.ntex, g: d.ng } : null, casco: d.casco ? { tex: d.casco, g: d.cg, t: d.ct } : null, otex: d.otex, rat: Object.fromEntries(GESTOS.map((k) => [k, d['rat.' + k] || null])), dtex: d.dientes || null, din: c.dientes, sh: c.sh, cal: c.cal, dist: c.dist, ojos: c.ojos, propios: c.propios, estilo: c.estilo, info: c.info };
  }
  const imagen = (blob) => new Promise((ok, mal) => { const u = URL.createObjectURL(blob), i = new Image(); i.onload = () => { const c = lienzo(i.naturalWidth, i.naturalHeight); c.getContext('2d').drawImage(i, 0, 0); URL.revokeObjectURL(u); ok(c); }; i.onerror = mal; i.src = u; });

  /* ── complementos en 3D, a la medida de tu cara ── */
  function complementos(e, c) {
    const P = [], v = e.v0, ojo = OJO.map((o) => centro(v, o)), tri3 = (a, b, d, col) => { const n = uni(cruz(res(b, a), res(d, a))); [a, b, d].forEach((p) => P.push(...p, ...n, ...col)); }, cuad = (a, b, d, f, col) => { tri3(a, b, d, col); tri3(a, d, f, col); };
    const tubo = (pts, r, col, cerrado) => { const K = 6, an = pts.map((p, i) => { const q = pts[cerrado ? (i + 1) % pts.length : Math.min(pts.length - 1, i + 1)], o = pts[cerrado ? (i + pts.length - 1) % pts.length : Math.max(0, i - 1)], t = uni(res(q, o)), u = uni(cruz(t, Math.abs(t[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0])), w = cruz(t, u); return Array.from({ length: K }, (_, k) => { const a = k / K * 6.2832; return [0, 1, 2].map((d) => p[d] + r * (Math.cos(a) * u[d] + Math.sin(a) * w[d])); }); }); for (let i = 0; i < (cerrado ? an.length : an.length - 1); i++) { const A = an[i], B = an[(i + 1) % an.length]; for (let k = 0; k < K; k++) cuad(A[k], B[k], B[(k + 1) % K], A[(k + 1) % K], col); } };
    const bola = (p, r, col) => { const S = 8, q = (a, b) => [p[0] + r * Math.sin(a) * Math.cos(b), p[1] + r * Math.cos(a), p[2] + r * Math.sin(a) * Math.sin(b)]; for (let i = 0; i < S; i++) for (let j = 0; j < S * 2; j++) cuad(q(i / S * 3.1416, j / S * 3.1416), q(i / S * 3.1416, (j + 1) / S * 3.1416), q((i + 1) / S * 3.1416, (j + 1) / S * 3.1416), q((i + 1) / S * 3.1416, j / S * 3.1416), col); };
    const lx = v[234 * 3], rx = v[454 * 3], yo = v[234 * 3 + 1], z = -0.12, neg = [0.09, 0.1, 0.13];
    if (c.gafas === 'redondas' || c.gafas === 'cuadradas') { const cua = c.gafas === 'cuadradas', col = cua ? neg : [0.55, 0.36, 0.12], zz = Math.max(ojo[0][2], ojo[1][2]) + 0.1; ojo.forEach((o) => tubo(Array.from({ length: 28 }, (_, i) => { const a = i / 28 * 6.2832, k = cua ? 0.45 : 1, f = (t) => Math.sign(t) * Math.abs(t) ** k; return [o[0] + 0.155 * f(Math.cos(a)), o[1] - 0.01 + (cua ? 0.105 : 0.135) * f(Math.sin(a)), zz - Math.abs(Math.cos(a)) * 0.02]; }), 0.011, col, true)); tubo([[ojo[0][0] + 0.152, ojo[0][1] + 0.02, zz], [(ojo[0][0] + ojo[1][0]) / 2, ojo[0][1] + 0.045, zz + 0.03], [ojo[1][0] - 0.152, ojo[1][1] + 0.02, zz]], 0.01, col); tubo([[ojo[0][0] - 0.155, ojo[0][1], zz - 0.02], [lx - 0.03, ojo[0][1] + 0.01, z - 0.05]], 0.01, col); tubo([[ojo[1][0] + 0.155, ojo[1][1], zz - 0.02], [rx + 0.03, ojo[1][1] + 0.01, z - 0.05]], 0.01, col); }
    if (c.oido === 'audifono') for (const [x, s] of [[lx, -1], [rx, 1]]) { tubo([[x + s * 0.05, yo + 0.1, z], [x + s * 0.075, yo + 0.06, z - 0.02], [x + s * 0.08, yo - 0.03, z - 0.02], [x + s * 0.06, yo - 0.08, z]], 0.024, [0.15, 0.38, 0.92]); tubo([[x + s * 0.05, yo + 0.1, z], [x + s * 0.03, yo + 0.06, z + 0.05], [x + s * 0.01, yo - 0.02, z + 0.07]], 0.008, [0.75, 0.85, 1]); }
    if (c.oido === 'implante') { bola([rx + 0.07, yo + 0.3, z], 0.055, [0.25, 0.28, 0.34]); tubo([[rx + 0.07, yo + 0.26, z], [rx + 0.1, yo + 0.16, z], [rx + 0.07, yo + 0.05, z]], 0.012, [0.25, 0.28, 0.34]); }
    if (c.oido === 'pendientes') for (const [x, s] of [[lx, -1], [rx, 1]]) bola([x + s * 0.03, yo - 0.19, z + 0.05], 0.028, [0.95, 0.75, 0.2]);
    if (c.gorro === 'mago') { const y = v[10 * 3 + 1] + 0.1, K = 26, ani = (r, h, dz) => Array.from({ length: K }, (_, i) => [Math.cos(i / K * 6.2832) * r, y + h, -0.25 + Math.sin(i / K * 6.2832) * r + dz]), A = ani(0.78, -0.02, 0), B = ani(0.47, 0.03, 0), C = ani(0.24, 0.45, -0.05), D = ani(0.02, 0.9, -0.16); for (const [p, q, col] of [[A, B, [0.2, 0.16, 0.5]], [B, C, [0.27, 0.22, 0.66]], [C, D, [0.27, 0.22, 0.66]]]) for (let i = 0; i < K; i++) cuad(p[i], p[(i + 1) % K], q[(i + 1) % K], q[i], col); tubo(ani(0.475, 0.05, 0), 0.03, [0.95, 0.78, 0.25], true); }
    if (c.gorro === 'flores') for (let i = 0; i < 11; i++) { const a = 0.35 + i / 10 * 2.44, p = [Math.cos(a) * 0.52, v[10 * 3 + 1] - 0.13 + Math.sin(a) * 0.24, -0.02 - Math.abs(Math.cos(a)) * 0.2], col = [[0.93, 0.35, 0.5], [1, 0.8, 0.3], [0.6, 0.5, 0.95]][i % 3]; for (let k = 0; k < 5; k++) bola([p[0] + Math.cos(k * 1.2566) * 0.035, p[1] + Math.sin(k * 1.2566) * 0.035, p[2]], 0.026, col); bola([p[0], p[1], p[2] + 0.015], 0.02, [1, 0.95, 0.6]); }
    return Float32Array.from(P);
  }

  /* ── dibujo ── */
  const COMUN = `uniform mat3 R;uniform vec3 ojo;uniform vec2 esc;uniform float cen;const vec3 PIV=vec3(0.,-.35,-.45);
vec3 gira(vec3 p,float w){vec3 q=R*(p-PIV)+PIV;return mix(p,q,w)+cen*(R*PIV-PIV);}
vec4 pro(vec3 p){float f=ojo.z/(ojo.z-p.z);vec2 s=ojo.xy+(p.xy-ojo.xy)*f;return vec4((s+vec2(0.,-.02))*esc/f*1.,-p.z*.2/f,1./f);}`;
  const FCOM = `precision highp float;uniform float est,niebla,t;uniform vec2 tam;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float ru(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){return ru(p)*.55+ru(p*2.1+7.)*.3+ru(p*4.3+3.)*.15;}
vec4 fin(vec3 c,float a,float nz){vec2 q=gl_FragCoord.xy/tam.y;
if(est>.5&&est<1.5){float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.35);c=mix(c,floor(c*7.+fb(q*18.)*.7+.15)/7.,.7);c=mix(c,vec3(.98,.96,.9),.16+.22*fb(q*40.));}
if(est>1.5){float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(.02,.16,.3),vec3(.45,.95,1.),l*1.25)+vec3(.1,.5,.7)*pow(1.-nz,2.);float s=.78+.22*sin(gl_FragCoord.y*1.7-t*4.);c*=s;a*=.86+.08*sin(t*13.+q.y*30.);}
if(niebla>.01){float n=fb(q*5.+vec2(t*.05,t*.03)),k=smoothstep(1.02-niebla*.95,1.32-niebla*.95,n+.25);c=mix(c,vec3(.72,.76,.84)*(.85+.3*fb(q*9.-t*.07)),k*.92);}
return vec4(c*a,a);}`;
  const VCARA = COMUN + 'attribute vec3 p,n;attribute vec2 uv;attribute float b;varying vec2 u;varying vec3 nn;varying float bo;void main(){u=uv;nn=R*n;bo=b;gl_Position=pro(gira(p,1.));}';
  const FCARA = FCOM + 'uniform sampler2D s;uniform vec4 luz;varying vec2 u;varying vec3 nn;varying float bo;void main(){vec3 n=normalize(nn);vec3 c=texture2D(s,u).rgb;float d=max(dot(n,normalize(luz.xyz)),0.);c*=mix(1.,.62+.62*d,luz.w);c+=luz.w*.12*pow(max(dot(n,normalize(luz.xyz+vec3(0,0,1))),0.),24.);float a=smoothstep(0.,.55,bo);gl_FragColor=fin(c,a,max(n.z,0.));}';
  const VCAB = COMUN + 'attribute vec3 p;attribute vec3 q;varying vec2 u;varying float y;varying vec2 xy;void main(){u=q.xy;y=p.y;xy=p.xy;gl_Position=pro(gira(p,q.z));}';
  const FCAB = FCOM + `uniform sampler2D s;uniform vec4 luz,pelo,ropa;uniform vec3 piel;uniform float men;varying vec2 u;varying float y;varying vec2 xy;void main(){vec4 k=texture2D(s,u);if(k.a<.01)discard;vec3 c=k.rgb;float l=dot(c,vec3(.3,.59,.11)),lp=dot(piel,vec3(.3,.59,.11));
vec3 cr=c/(l+.04)-piel/(lp+.04);float no=smoothstep(.12,.34,length(cr)*.45+abs(l-lp)*1.1);float ar=smoothstep(men+.12,men+.3,y)*smoothstep(.36,.5,length(xy*vec2(1.,.86)-vec2(0.,-.02)));
c=mix(c,mix(vec3(l),pelo.rgb,.82)*(.35+l*1.9),pelo.a*no*ar);float ab=smoothstep(men-.1,men-.24,y);c=mix(c,ropa.rgb*(.35+l*1.3),ropa.a*no*ab);c*=mix(1.,.93+.1*luz.x*xy.x,luz.w);gl_FragColor=fin(c,k.a,.75);}`;
  // la luz de tu foto, en nueve números: cuánta llega según hacia dónde mira cada trozo de piel
  const SH = 'uniform float sh[9];float lz(vec3 n){return max(.12,sh[0]+sh[1]*n.x+sh[2]*n.y+sh[3]*n.z+sh[4]*n.x*n.y+sh[5]*n.x*n.z+sh[6]*n.y*n.z+sh[7]*(n.x*n.x-n.y*n.y)+sh[8]*(3.*n.z*n.z-1.));}float gz(vec3 n,float w){return clamp(lz(normalize(mix(n,R*n,w)))/lz(n),.8,1.22);}vec3 en(vec3 p){return normalize((p-vec3(0.,.05,-.42))*vec3(3.3,1.8,2.8));}';
  const VCARA2 = COMUN + SH + 'attribute vec3 p,n;attribute vec2 uv;attribute float b;varying vec2 u;varying vec3 nn;varying float bo,li;void main(){u=uv;nn=R*n;bo=b;li=mix(gz(en(p),1.),gz(normalize(n),1.),smoothstep(0.,1.,b));gl_Position=pro(gira(p,1.));}';
  const FCARA2 = FCOM + `uniform sampler2D s,r0,r1,r2,r3,r4;uniform vec4 luz,w;uniform vec3 ci;varying vec2 u;varying vec3 nn;varying float bo,li;vec3 ar(sampler2D q,float k){return 1.+(texture2D(q,u).rgb*2.-1.)*k;}
void main(){vec3 n=normalize(nn);vec3 c=texture2D(s,u,-.6).rgb*li;c*=ar(r0,w.x)*ar(r1,w.y)*ar(r2,w.z)*ar(r3,w.w)*ar(r4,u.x<ci.z?ci.x:ci.y);float d=max(dot(n,normalize(luz.xyz)),0.);c*=mix(1.,.62+.62*d,luz.w);c+=luz.w*.12*pow(max(dot(n,normalize(luz.xyz+vec3(0,0,1))),0.),24.);float a=smoothstep(0.,.5,bo);gl_FragColor=fin(c,a,max(n.z,0.));}`;
  const VCAB2 = COMUN + SH + 'uniform float vol;attribute vec3 p,n;attribute vec3 q;varying vec2 u;varying float y,li,fa;varying vec2 xy;void main(){u=q.xy;y=p.y;xy=p.xy;vec3 g=R*n;li=gz(en(p),q.z);fa=vol*q.z<.5?1.:1.-smoothstep(1.3,2.1,g.z/max(n.z,.1));gl_Position=pro(gira(p,q.z));}';
  const FCAB2 = FCAB.replace('varying float y;', 'varying float y,li,fa;').replace('gl_FragColor=fin(c,k.a,.75)', 'gl_FragColor=fin(c*li,k.a*fa,.75)');
  const VOJO2 = COMUN + 'attribute vec3 p;attribute float e;varying vec2 h;void main(){h=p.xy;gl_Position=pro(gira(p,1.));}';
  const FOJO2 = FCOM + `uniform sampler2D s;uniform vec4 bx,c;uniform vec3 iris;uniform float o,tin;varying vec2 h;void main(){vec2 q=(h-bx.xy)/bx.zw;vec2 a=clamp(vec2(q.x,-q.y)*.5+.5,.006,.994);vec3 k=texture2D(s,vec2((a.x+o)*256./832.,a.y)).rgb;
vec2 d=(h-c.xy)/c.z;float r=length(d);vec2 b=clamp(vec2(d.x,-d.y)*.5+.5,.01,.99);vec3 ir=texture2D(s,vec2((512.+(b.x+o)*160.)/832.,b.y)).rgb;float l=dot(ir,vec3(.3,.59,.11));ir=mix(ir,iris*(.45+l*2.),tin*smoothstep(.36,.46,r));
ir*=mix(1.,.72,smoothstep(.1,1.,c.w+d.y*.35));k*=1.-.14*(1.-smoothstep(1.,1.35,r));k=mix(k,ir,1.-smoothstep(.93,1.03,r));vec2 z=d-vec2(-.3,.34);k+=.8*(1.-smoothstep(.07,.15,length(z)));k+=.12*(1.-smoothstep(.04,.13,length(z-vec2(.6,-.7))));gl_FragColor=fin(k,1.,.8);}`;
  const FBOCA2 = FCOM + `uniform sampler2D s;uniform vec4 c,dt;uniform float man;varying vec2 h;varying float ed;void main(){vec2 q=(h-c.xy)/c.z;vec3 k=mix(vec3(.2,.05,.055),vec3(.05,.012,.016),smoothstep(-.6,.5,1.-ed));float le=length((q-vec2(0.,-man/c.z+.02))*vec2(1.05,1.9));k=mix(k,vec3(.6,.27,.27)*(.72+.35*(1.-le)),(1.-smoothstep(.42,.66,le))*.92);
vec2 b=(h-c.xy)/dt.xy;vec2 g=vec2(b.x,b.y+(man-dt.z)/dt.y);float so=mix(.5,1.,c.w);if(abs(g.x)<1.&&abs(g.y)<1.){vec4 t=texture2D(s,vec2((g.x*.5+.5+1.)*.5,.5-g.y*.5));k=mix(k,t.rgb*so*.9*(1.-.3*g.x*g.x),t.a);}if(abs(b.x)<1.&&abs(b.y)<1.){vec4 t=texture2D(s,vec2((b.x*.5+.5)*.5,.5-b.y*.5));k=mix(k,t.rgb*so*(1.-.3*b.x*b.x),t.a);}k*=1.-.3*ed*ed;gl_FragColor=fin(k,1.,.8);}`;
  const VHUE = COMUN + 'attribute vec3 p;attribute float e;varying vec2 h;varying float ed;void main(){h=p.xy;ed=e;gl_Position=pro(gira(p,1.));}';
  const FOJO = FCOM + `uniform vec4 c;uniform vec3 iris,blanco;varying vec2 h;varying float ed;void main(){vec2 d=(h-c.xy)/c.z;float r=length(d),a=atan(d.y,d.x);vec3 k=blanco*(1.-.5*ed*ed*ed);k*=mix(1.,.72,smoothstep(.0,1.,c.w+(h.y-c.y)/c.z*.35));
float fi=.8+.35*ru(vec2(a*7.,r*2.5))+.2*ru(vec2(a*19.,r*3.));vec3 ir=iris*fi*(1.35-.45*r)*(.85-.35*d.y);ir*=1.-.75*smoothstep(.78,1.,r);k=mix(k,ir,1.-smoothstep(.93,1.04,r));k=mix(k,vec3(.015),1.-smoothstep(.36,.44,r));
vec2 b=(h-c.xy)/c.z-vec2(-.32,.36);k+=.95*(1.-smoothstep(.1,.2,length(b)));k+=.22*(1.-smoothstep(.05,.16,length(b-vec2(.62,-.7))));gl_FragColor=fin(k,1.,.8);}`;
  const FBOCA = FCOM + `uniform vec4 c;uniform float man;varying vec2 h;varying float ed;void main(){vec2 q=(h-c.xy)/c.z;vec3 k=mix(vec3(.24,.05,.06),vec3(.07,.01,.02),smoothstep(-.6,.5,1.-ed));
float le=length((q-vec2(0.,-man*1.0+.06))*vec2(1.,1.9));k=mix(k,vec3(.66,.27,.28)*(.8+.3*(1.-le)),1.-smoothstep(.45,.62,le));
float cu=q.x*q.x*.16,x=q.x*7.2,sep=smoothstep(.0,.1,abs(fract(x)-.5)-.0)*.25+.75;float ar=q.y+cu,al=step(-.26,ar)*step(abs(q.x),.78);k=mix(k,vec3(.93,.9,.84)*(1.-.45*abs(q.x))*mix(.82,1.,sep),al*c.w*smoothstep(-.27,-.22,ar-.02*abs(sin(x*3.14))));
float lo=q.y+man*1.35-cu*.8;k=mix(k,vec3(.86,.83,.77)*(1.-.5*abs(q.x)),step(lo,.12)*step(abs(q.x),.66)*.9*step(.12,man));k*=1.-.35*ed*ed;gl_FragColor=fin(k,1.,.8);}`;
  const VCOM = COMUN + 'attribute vec3 p,n,c;varying vec3 nn,k;void main(){nn=R*n;k=c;gl_Position=pro(gira(p,1.));}';
  const FCOMP = FCOM + 'uniform vec4 luz;varying vec3 nn,k;void main(){vec3 n=normalize(nn);if(n.z<0.)n=-n;float d=max(dot(n,normalize(luz.xyz)),0.);gl_FragColor=fin(k*(.5+.65*d)+.3*pow(d,30.),1.,n.z);}';
  const VFON = 'uniform vec3 ojo;uniform vec2 esc;attribute vec3 p;attribute vec4 c;varying vec4 k;void main(){float f=ojo.z/(ojo.z-p.z);vec2 s=ojo.xy+(p.xy-ojo.xy)*f;gl_Position=vec4(s*esc,.9,1.);gl_PointSize=c.a*9.*f+1.;k=c;}';

  const VIS = { a: [1, 0.15, 0], e: [0.5, 0.55, 0], i: [0.22, 0.8, 0], o: [0.62, 0, 0.75], u: [0.25, 0, 1], M: [0, 0, 0.1], F: [0.08, 0.1, 0], c: [0.24, 0.2, 0] };
  /** El texto como una fila de formas de boca con lo que dura cada una: las vocales pesan; m, b y p cierran los labios. */
  function visemas(t) { return (String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/qu|gu(?=[ei])/g, 'k').match(/[a-z]/g) || []).filter((c) => c !== 'h').map((c) => ('aeiou'.includes(c) ? [c, 1] : 'mbpv'.includes(c) ? ['M', 0.55] : c === 'f' ? ['F', 0.5] : ['c', 0.35])); }
  function reparto(pcm, hz, texto, paso = 0.02) {
    const n = Math.max(1, Math.floor(hz * paso)), L = Math.floor(pcm.length / n), e = new Float32Array(L), v = []; let mx = 1e-6, tot = 0; for (let i = 0; i < L; i++) { let s = 0; for (let j = i * n; j < (i + 1) * n; j += 4) s += pcm[j] * pcm[j]; e[i] = Math.sqrt(s / (n / 4)); mx = Math.max(mx, e[i]); } for (let i = 0; i < L; i++) { e[i] = Math.max(0, e[i] / mx - 0.05) / 0.95; tot += e[i] > 0.03 ? 0.25 + e[i] : 0; }
    const vs = visemas(texto), su = vs.reduce((s, x) => s + x[1], 0) || 1; let ac = 0, k = 0, fin = vs.length ? vs[0][1] : 1; for (let i = 0; i < L; i++) { ac += e[i] > 0.03 ? 0.25 + e[i] : 0; const o = ac / (tot || 1) * su; while (k < vs.length - 1 && o > fin) { k++; fin += vs[k][1]; } v.push(vs.length ? vs[k][0] : 'a'); } return { e, v, paso };
  }

  const soloP = (g) => { const o = new Float32Array(g.length / 2); for (let i = 0, j = 0; i < g.length; i += 6, j += 3) { o[j] = g[i]; o[j + 1] = g[i + 1]; o[j + 2] = g[i + 2]; } return o; };
  const CAPAS = { gafas: 'nada', oido: 'nada', gorro: 'nada', pelo: '', ropa: '', luz: 0.25, estilo: 'real', fondo: 'nada' };
  const hex = (h) => (/^#[0-9a-f]{6}$/i.test(h || '') ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) : null);
  function crear(cv, e, o = {}) {
    const D = !!e.nv, opc = { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' }, gl = (D && cv.getContext('webgl2', opc)) || cv.getContext('webgl', opc); if (!gl) throw new Error('sin WebGL');
    const L3 = e.v0.length, quieto = matchMedia('(prefers-reduced-motion: reduce)'), v = new Float32Array(L3), nor = new Float32Array(L3), bor = e.bor || new Float32Array(N).fill(1); if (!e.bor) OVALO.forEach((i) => { bor[i] = 0; });
    const PR = { cara: D ? prog(gl, VCARA2, FCARA2) : prog(gl, VCARA, FCARA), cab: D ? prog(gl, VCAB2, FCAB2) : prog(gl, VCAB, FCAB), ojo: D ? prog(gl, VOJO2, FOJO2) : prog(gl, VHUE, FOJO), boca: D && e.dtex ? prog(gl, VHUE, FBOCA2) : prog(gl, VHUE, FBOCA), com: prog(gl, VCOM, FCOMP), fon: prog(gl, VFON, 'precision mediump float;varying vec4 k;void main(){gl_FragColor=vec4(k.rgb*k.a,k.a);}') };
    const B = { p: buf(gl, v, gl.DYNAMIC_DRAW), n: buf(gl, nor, gl.DYNAMIC_DRAW), uv: buf(gl, e.uv), b: buf(gl, bor), g: buf(gl, e.cab.g), h: gl.createBuffer(), com: gl.createBuffer(), fon: gl.createBuffer() }, ind = (d) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d, gl.STATIC_DRAW); return b; }, I = { cara: ind(e.tri), cab: ind(e.cab.t) }, tex = textura(gl, e.tex, D), ctex = textura(gl, e.cab.tex, D);
    const gris = () => { const c = lienzo(1, 1), x = c.getContext('2d'); x.fillStyle = 'rgb(128,128,128)'; x.fillRect(0, 0, 1, 1); return c; }, X2 = D ? { rat: ['abre', 'sonrisa', 'beso', 'cejas', 'cierra'].map((k) => textura(gl, e.rat[k] || gris(), !!e.rat[k])), hay: ['abre', 'sonrisa', 'beso', 'cejas', 'cierra'].map((k) => (e.rat[k] ? 1 : 0)), ojos: textura(gl, e.otex), din: e.dtex ? textura(gl, e.dtex) : null, gn: buf(gl, normales(soloP(e.cab.g), e.cab.t)), medio: e.uv[168 * 2], man: Math.max(0.02, -e.exp.abre[14 * 3 + 1]) } : null;
    if (D && e.cuello) Object.assign(X2, { ng: buf(gl, e.cuello.g), nn: buf(gl, normales(soloP(e.cuello.g), e.cab.t)), nt: textura(gl, e.cuello.tex, true) });
    if (D && e.casco) { const p = soloP(e.casco.g), n = normales(p, e.casco.t); let s = 0; for (let i = 0; i < p.length; i += 3) s += n[i] * p[i] + n[i + 1] * (p[i + 1] - 0.1) + n[i + 2] * (p[i + 2] + 0.42); if (s < 0) for (let i = 0; i < n.length; i++) n[i] = -n[i]; Object.assign(X2, { cg: buf(gl, e.casco.g), cn: buf(gl, n), ci: ind(e.casco.t), ct: textura(gl, e.casco.tex, true) }); }
    const sh2 = D ? e.sh.map((x, i) => (i ? x * (o.luzg ?? 1) : x)) : null;
    const C0 = OJO.map((q) => centro(e.v0, q)), boca0 = centro(e.v0, LABIO), anBoca = Math.abs(e.v0[308 * 3] - e.v0[78 * 3]) / 2 || 0.15; let cap = { ...CAPAS, ...(D ? { luz: 0 } : {}), ...(e.estilo || {}), ...(o.capas || {}) }, nCom = 0, nFon = 0;
    const monta = () => { const d = complementos(e, cap); nCom = d.length / 9; gl.bindBuffer(gl.ARRAY_BUFFER, B.com); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); }; monta();
    { const f = [], li = (a, b, al) => f.push(...a, 0.45, 0.6, 1, al, ...b, 0.45, 0.6, 1, al); for (let i = 0; i <= 8; i++) { const q = -1.6 + i * 0.4; for (const s of [-1.6, 1.6]) { li([q, s, 0.4], [q, s, -3], 0.22); li([s, q, 0.4], [s, q, -3], 0.22); } li([q, -1.6, -3], [q, 1.6, -3], 0.3); li([-1.6, q, -3], [1.6, q, -3], 0.3); const z = 0.4 - i * 0.425; for (const s of [-1.6, 1.6]) { li([-1.6, s, z], [1.6, s, z], 0.16); li([s, -1.6, z], [s, 1.6, z], 0.16); } } nFon = f.length / 7; gl.bindBuffer(gl.ARRAY_BUFFER, B.fon); gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(f), gl.STATIC_DRAW); }
    const S = { abre: 0, sonrisa: 0, beso: 0, cejas: 0, ojoI: 0, ojoD: 0, yaw: 0, pitch: 0, roll: 0, gx: 0, gy: 0, ex: 0, ey: 0, nie: 0 }, M = { fps: 0, ms: 0, n: 0, sum: 0, t0: 0, ult: 0, nivel: 0, lentos: 0 };
    let W = 1, H = 1, vivo = true, visto = true, raf = 0, voz = null, gesto = '', gT = 0, esp = null, cur = null, curT = -1e9, sac = [0, 0], sacT = 0, prox = 1200, par = -1, ven = null, nie = 0, fija = null; const rd = D ? new Float32Array(L3) : null; let rdV = 0;
    const medir = () => { const r = cv.getBoundingClientRect(), d = Math.min(M.nivel ? 1 : 2, devicePixelRatio || 1); W = Math.max(2, Math.round(r.width * d)); H = Math.max(2, Math.round(r.height * d)); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } };
    const vozEn = (t) => { if (!voz) return null; if (voz.r && voz.audio) { if (voz.audio.ended || (voz.audio.paused && voz.audio.currentTime > 0)) return null; const i = Math.floor((voz.audio.currentTime + 0.04) / voz.r.paso), en = voz.r.e[i] || 0, f = VIS[voz.r.v[i]] || VIS.c; return en < 0.03 ? null : [f[0] * Math.min(1, 0.35 + en * 1.3), f[1], f[2]]; } const s = (t - voz.t0) / 1000 * 11; let ac = 0; for (const [c, d] of voz.vs) { ac += d; if (s < ac) return VIS[c]; } return null; };
    function avanza(t, dt) {
      const k = (q) => 1 - Math.exp(-dt * q), q = quieto.matches, ob = { abre: 0, sonrisa: 0.05, beso: 0, cejas: 0, ojoI: 0, ojoD: 0, yaw: 0, pitch: 0, roll: 0, gx: 0, gy: 0 }, gs = (t - gT) / 1000;
      if (fija) { Object.assign(ob, fija); } else {
        if (t > sacT) { sacT = t + 500 + Math.random() * 1500; sac = q ? [0, 0] : [(Math.random() - 0.5) * 0.14, (Math.random() - 0.5) * 0.1]; }   // los ojos nunca están quietos del todo
        if (cur && t - curT < 6000) { ob.gx = cur[0]; ob.gy = cur[1]; ob.yaw = cur[0] * 0.3; ob.pitch = cur[1] * 0.2; } ob.gx += sac[0]; ob.gy += sac[1];
        if (gesto === 'piensa') { ob.gx = 0.6; ob.gy = 0.65; ob.roll = 0.07; ob.cejas = 0.4; } if (gesto === 'duda') { ob.cejas = 0.9; ob.roll = -0.12; ob.beso = 0.35; } if (gesto === 'alegre') { ob.sonrisa = 0.75; ob.cejas = 0.2; } if (gesto === 'senala') { ob.gx = 0.35; ob.gy = -0.7; ob.pitch = -0.12; ob.yaw = 0.1; ob.sonrisa = 0.35; } if (gesto === 'asiente' && !q) ob.pitch += Math.sin(gs * 8) * 0.16 * Math.max(0, 1 - gs / 1.4); if (gesto === 'triste') { ob.sonrisa = 0; ob.gy = -0.4; ob.pitch = -0.08; }
        if (!q) { ob.yaw += Math.sin(t / 2300) * 0.025; ob.roll += Math.sin(t / 3100) * 0.012; ob.pitch += Math.sin(t / 1700) * 0.01; }
        const b = vozEn(t); if (b) { ob.abre = b[0] * 0.62; ob.sonrisa = Math.max(ob.sonrisa * 0.5, b[1] * 0.45); ob.beso = b[2] * 0.85; if (!q) { ob.pitch += Math.sin(t / 190) * 0.022; ob.cejas += Math.max(0, Math.sin(t / 700)) * 0.25; } }
        if (t > prox) { par = t; prox = t + 2000 + Math.random() * 4000; } if (par >= 0) { const p = (t - par) / 170; if (p > 1) par = -1; else ob.ojoI = ob.ojoD = 1 - Math.abs(p * 2 - 1) ** 1.6; }
        if (esp) { Object.assign(ob, { abre: Math.max(b ? ob.abre : 0, esp.abre), sonrisa: esp.sonrisa, beso: b ? ob.beso : esp.beso, cejas: esp.cejas, ojoI: esp.ojoI, ojoD: esp.ojoD, yaw: esp.yaw, pitch: esp.pitch, roll: esp.roll, gx: esp.gx, gy: esp.gy }); }
      }
      for (const [n, r] of [['abre', 26], ['sonrisa', 9], ['beso', 20], ['cejas', 9], ['ojoI', 60], ['ojoD', 60], ['yaw', 7], ['pitch', 8], ['roll', 7], ['gx', 22], ['gy', 22]]) S[n] += (ob[n] - S[n]) * k(r);
      if (rd) { const s = esp && esp.res, q = k(16), hb = !!(voz && vozEn(t)); let m = 0; if (s || rdV > 1e-5) { for (let i = 0; i < N * 3; i++) { const ob2 = s ? s[i] * (hb && e.v0[i - i % 3 + 1] < boca0[1] + 0.09 ? 0 : 1) : 0; rd[i] += (ob2 - rd[i]) * q; m = Math.max(m, Math.abs(rd[i])); } rdV = m; } }
      const a = ven || [0, 0]; S.ex += (a[0] - S.ex) * k(10); S.ey += (a[1] - S.ey) * k(10); S.nie += (nie - S.nie) * k(2);
    }
    function deforma() {
      const X = e.exp, sG = (S.gy < 0 ? -S.gy : 0) * 0.28;   // al mirar abajo, el párpado acompaña
      for (let i = 0; i < L3; i += 3) { const ci = Math.min(1, (e.v0[i] < 0 ? S.ojoI : S.ojoD) + sG); for (let c = 0; c < 3; c++) { const j = i + c; v[j] = e.v0[j] + S.abre * X.abre[j] + S.sonrisa * X.sonrisa[j] + S.beso * X.beso[j] + S.cejas * X.cejas[j] + ci * X.cierra[j]; } }
      if (rd && rdV > 1e-4) { const P = e.padres; for (let i = N * 3, k = 0; i < L3; i += 3, k += 2) { const a = P[k] * 3, b = P[k + 1] * 3; rd[i] = (rd[a] + rd[b]) / 2; rd[i + 1] = (rd[a + 1] + rd[b + 1]) / 2; rd[i + 2] = (rd[a + 2] + rd[b + 2]) / 2; } for (let i = 0; i < L3; i++) v[i] += rd[i]; }
      normales(v, e.tri, nor);
    }
    const usa = (p) => { gl.useProgram(p.p); for (let i = 0; i < 8; i++) gl.disableVertexAttribArray(i); const cy = Math.cos(S.yaw), sy = Math.sin(S.yaw), cp = Math.cos(S.pitch), sp = Math.sin(S.pitch), cr = Math.cos(S.roll), sr = Math.sin(S.roll); /* Ry·Rx·Rz por columnas */ if (p.u.R) gl.uniformMatrix3fv(p.u.R, false, [cy * cr - sy * sp * sr, cp * sr, -sy * cr - cy * sp * sr, -cy * sr - sy * sp * cr, cp * cr, sy * sr - cy * sp * cr, sy * cp, sp, cy * cp]); gl.uniform3f(p.u.ojo, S.ex, S.ey, o.dist || 4.2); if (p.u.cen) gl.uniform1f(p.u.cen, o.centra ? 1 : 0); if (p.u.sh) gl.uniform1fv(p.u.sh, sh2); const z = (o.zoom || 1) * (cap.gorro === 'mago' ? 0.8 : 1.08) * Math.min(1, W / H * 1.05); gl.uniform2f(p.u.esc, z * H / W, z); if (p.u.est) gl.uniform1f(p.u.est, { real: 0, acuarela: 1, holograma: 2 }[cap.estilo] || 0); if (p.u.niebla) gl.uniform1f(p.u.niebla, S.nie); if (p.u.t) gl.uniform1f(p.u.t, quieto.matches ? 0 : performance.now() / 1000 % 1000); if (p.u.tam) gl.uniform2f(p.u.tam, W, H); if (p.u.luz) gl.uniform4f(p.u.luz, 0.55, 0.5, 0.8, cap.luz); };
    const at = (p, n, b, k, st = 0, of = 0) => { if (p.a[n] === undefined) return; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(p.a[n]); gl.vertexAttribPointer(p.a[n], k, gl.FLOAT, false, st * 4, of * 4); };
    function hueco(p, lazo, agr) { const c = centro(v, lazo), f = [...c, 0]; for (let i = 0; i <= lazo.length; i++) { const j = lazo[i % lazo.length] * 3; f.push(c[0] + (v[j] - c[0]) * agr, c[1] + (v[j + 1] - c[1]) * agr, v[j + 2] - 0.012, 1); } gl.bindBuffer(gl.ARRAY_BUFFER, B.h); gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(f), gl.DYNAMIC_DRAW); at(p, 'p', B.h, 3, 4); at(p, 'e', B.h, 1, 4, 3); gl.drawArrays(gl.TRIANGLE_FAN, 0, lazo.length + 2); }
    function pinta() {
      medir(); deforma(); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST); let p;
      if (cap.fondo === 'ventana') { p = PR.fon; usa(p); at(p, 'p', B.fon, 3, 7); at(p, 'c', B.fon, 4, 7, 3); gl.drawArrays(gl.LINES, 0, nFon); }
      const color = (p) => { const pe = hex(cap.pelo), ro = hex(cap.ropa); gl.uniform4f(p.u.pelo, ...(pe || [0, 0, 0]), pe ? 1 : 0); gl.uniform4f(p.u.ropa, ...(ro || [0, 0, 0]), ro ? 1 : 0); gl.uniform3fv(p.u.piel, e.piel); gl.uniform1f(p.u.men, e.cab.men); };
      if (D && e.cuello) { p = PR.cab; usa(p); gl.uniform1f(p.u.vol, 0); at(p, 'p', X2.ng, 3, 6); at(p, 'q', X2.ng, 3, 6, 3); at(p, 'n', X2.nn, 3); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, X2.nt); gl.uniform1i(p.u.s, 0); color(p); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, I.cab); gl.drawElements(gl.TRIANGLES, e.cab.t.length, gl.UNSIGNED_SHORT, 0); }
      if (D && e.casco) { p = PR.cab; usa(p); gl.enable(gl.DEPTH_TEST); gl.uniform1f(p.u.vol, 0); at(p, 'p', X2.cg, 3, 6); at(p, 'q', X2.cg, 3, 6, 3); at(p, 'n', X2.cn, 3); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, X2.ct); gl.uniform1i(p.u.s, 0); color(p); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, X2.ci); gl.drawElements(gl.TRIANGLES, e.casco.t.length, gl.UNSIGNED_SHORT, 0); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); }
      p = PR.cab; usa(p); if (D) { at(p, 'n', X2.gn, 3); gl.uniform1f(p.u.vol, e.casco ? 1 : 0); } at(p, 'p', B.g, 3, 6); at(p, 'q', B.g, 3, 6, 3); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, ctex); gl.uniform1i(p.u.s, 0); color(p); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, I.cab); gl.drawElements(gl.TRIANGLES, e.cab.t.length, gl.UNSIGNED_SHORT, 0);
      p = PR.boca; usa(p); gl.uniform4f(p.u.c, boca0[0], boca0[1], anBoca, suave(0.04, 0.3, S.abre + S.sonrisa * 0.6 + S.beso * 0.2)); if (D && e.dtex) { gl.bindTexture(gl.TEXTURE_2D, X2.din); gl.uniform1i(p.u.s, 0); gl.uniform4f(p.u.dt, e.din.hw, e.din.hh, e.din.baja, 0); gl.uniform1f(p.u.man, S.abre * X2.man); } else gl.uniform1f(p.u.man, S.abre * 0.17 / anBoca); hueco(p, LABIO, 1.06);
      p = PR.ojo; usa(p); if (D) { gl.bindTexture(gl.TEXTURE_2D, X2.ojos); gl.uniform1i(p.u.s, 0); const ti = hex(cap.ojos); gl.uniform1f(p.u.tin, ti ? 1 : 0); gl.uniform3fv(p.u.iris, ti || e.ojos.iris); OJO.forEach((q, i) => { const [x, y, cx, cy, hw, hh] = e.ojos.ic[i]; gl.uniform4f(p.u.bx, cx, cy, hw, hh); gl.uniform1f(p.u.o, i); gl.uniform4f(p.u.c, x + S.gx * 0.045, y + S.gy * 0.028, e.ojos.r[i], 0.15 + 0.3 * (i ? S.ojoD : S.ojoI)); hueco(p, q, 1.05); }); } else OJO.forEach((q, i) => { const r = e.ojos.r[i], c = C0[i]; gl.uniform4f(p.u.c, c[0] + S.gx * 0.045, c[1] + 0.004 + S.gy * 0.028, r, 0.3 + 0.3 * (i ? S.ojoD : S.ojoI)); gl.uniform3fv(p.u.iris, hex(cap.ojos) || e.ojos.iris); gl.uniform3fv(p.u.blanco, e.ojos.blanco); hueco(p, q, 1.08); });
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); p = PR.cara; usa(p); gl.bindBuffer(gl.ARRAY_BUFFER, B.p); gl.bufferSubData(gl.ARRAY_BUFFER, 0, v); gl.bindBuffer(gl.ARRAY_BUFFER, B.n); gl.bufferSubData(gl.ARRAY_BUFFER, 0, nor); at(p, 'p', B.p, 3); at(p, 'n', B.n, 3); at(p, 'uv', B.uv, 2); at(p, 'b', B.b, 1); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(p.u.s, 0); if (D) { X2.rat.forEach((t, i) => { gl.activeTexture(gl.TEXTURE1 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(p.u['r' + i], i + 1); }); gl.activeTexture(gl.TEXTURE0); const h = X2.hay; gl.uniform4f(p.u.w, S.abre * h[0], S.sonrisa * h[1], S.beso * h[2], S.cejas * h[3]); gl.uniform3f(p.u.ci, S.ojoI * h[4], S.ojoD * h[4], X2.medio); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, I.cara); gl.drawElements(gl.TRIANGLES, e.tri.length, gl.UNSIGNED_SHORT, 0);
      if (nCom) { p = PR.com; usa(p); at(p, 'p', B.com, 3, 9); at(p, 'n', B.com, 3, 9, 3); at(p, 'c', B.com, 3, 9, 6); gl.drawArrays(gl.TRIANGLES, 0, nCom); }
    }
    function vuelta(t) {
      raf = 0; if (!vivo || !visto || document.hidden) return; raf = requestAnimationFrame(vuelta); const cada = quieto.matches && !voz && !esp && !fija ? 180 : M.nivel === 2 ? 32 : 0; if (t - M.ult < cada - 2) return;
      const dt = Math.min(0.1, (t - M.ult) / 1000), a = performance.now(); M.ult = t; avanza(t, dt); pinta(); const ms = performance.now() - a; M.sum += ms; M.n++; if (ms > 10 || dt > 0.045) M.lentos++;
      if (t - M.t0 > 1000) { M.fps = Math.round(M.n * 1000 / (t - M.t0)); M.ms = +(M.sum / M.n).toFixed(2); if (M.n > 8 && M.lentos > M.n * 0.5 && M.nivel < 2) M.nivel++; M.n = M.sum = M.lentos = 0; M.t0 = t; } if (gesto === 'asiente' && t - gT > 1500) gesto = ''; if (voz && voz.fin && t > voz.fin) voz = null;
    }
    const sigue = () => { if (!raf && vivo && visto && !document.hidden) { M.ult = M.t0 = performance.now(); M.n = 0; raf = requestAnimationFrame(vuelta); } }, raton = (ev) => { const r = cv.getBoundingClientRect(); cur = [lim((ev.clientX - r.left - r.width / 2) / (innerWidth * 0.45), -1, 1), lim(-(ev.clientY - r.top - r.height * 0.45) / (innerHeight * 0.45), -1, 1)]; curT = performance.now(); };
    if (o.cursor !== false) addEventListener('pointermove', raton, { passive: true }); document.addEventListener('visibilitychange', sigue); const io = window.IntersectionObserver ? new IntersectionObserver((x) => { visto = x[x.length - 1].isIntersecting; sigue(); }) : null; if (io) io.observe(cv); sigue();
    return {
      cara: e, async voz({ audio = null, url = '', texto = '' } = {}) { const vs = visemas(texto), a = performance.now(), q = voz = { audio, vs, t0: a, r: null, fin: audio ? 0 : a + vs.reduce((s, x) => s + x[1], 0) / 11 * 1000 + 300 }; if (audio && url && window.LumiAvatar) { try { const s = await window.LumiAvatar.analizaVoz(url); if (s && voz === q) q.r = reparto(s.pcm, s.hz, texto); } catch (x) { /* se queda con el texto */ } } },
      callar() { voz = null; }, gesto(g) { gesto = g || ''; gT = performance.now(); }, espejo(x) { esp = x; }, mira(x, y) { cur = [lim(x, -1, 1), lim(y, -1, 1)]; curT = performance.now(); }, ventana(x) { ven = x; }, niebla(x) { nie = lim(x || 0, 0, 1); },
      capas(c) { if (c) { cap = { ...cap, ...c }; monta(); } return { ...cap }; }, fija(x) { fija = x; }, pose: () => ['abre', 'sonrisa', 'beso', 'cejas', 'ojoI', 'ojoD', 'yaw', 'pitch', 'roll', 'gx', 'gy'].map((k) => S[k]), boca: () => S.abre, medidas: () => ({ fps: M.fps, ms: M.ms, nivel: M.nivel }), pinta: (t = performance.now(), dt = 0.5) => { avanza(t, dt); pinta(); },
      fin() { vivo = false; cancelAnimationFrame(raf); removeEventListener('pointermove', raton); document.removeEventListener('visibilitychange', sigue); if (io) io.disconnect(); const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); },
    };
  }
  /** Cara densa: cada gesto se mide contra tu propia foto de ese gesto, y lo que sobra (media sonrisa, una ceja) va punto a punto, como en un espejo. */
  function propia(c, g, m, b0, e, r) {
    if (!e._par) { const v = e.v0, P = e._par = new Uint16Array(N), w = e._pes = new Float32Array(N), o = OJO.map((q) => centro(v, q)); for (let i = 0; i < N; i++) { let d0 = 1e9; for (let j = 0; j < N; j++) { const d = (v[i * 3] + v[j * 3]) ** 2 + (v[i * 3 + 1] - v[j * 3 + 1]) ** 2 + (v[i * 3 + 2] - v[j * 3 + 2]) ** 2; if (d < d0) { d0 = d; P[i] = j; } } w[i] = Math.min(...o.map((q) => suave(0.1, 0.2, Math.hypot(v[i * 3] - q[0], v[i * 3 + 1] - q[1])))) * (IRIS.flat().includes(i) ? 0 : 1); } }
    const L = { abre: g('jawOpen'), sonrisa: m('mouthSmile'), beso: g('mouthPucker'), cejas: g('browInnerUp'), I: g('eyeBlinkLeft'), D: g('eyeBlinkRight') }, D0 = b0.dn || 0;
    if (D0 < 24 && L.abre < 0.12 && L.I < 0.5 && (L.sonrisa < 0.4 || b0.dv > 90)) { if (!b0.v) { b0.v = new Float32Array(N * 3); b0.L = {}; } for (let i = 0; i < N * 3; i++) b0.v[i] += (c.v[i] - b0.v[i]) / (D0 + 1); for (const k in L) b0.L[k] = ((b0.L[k] || 0) * D0 + L[k]) / (D0 + 1); b0.dn = D0 + 1; } b0.dv = (b0.dv || 0) + 1;
    if (!b0.dn) return r; const q = (k, x, min) => { const a = e.cal[k] || [0, 0.6]; return lim((L[x || k] - b0.L[x || k]) / Math.max(min, a[1] - a[0]), 0, 1.1); };
    r.abre = q('abre', '', 0.15); r.sonrisa = q('sonrisa', '', 0.25); r.beso = q('beso', '', 0.3); r.cejas = q('cejas', '', 0.2); r.ojoI = lim(q('cierra', 'I', 0.3) * 1.15 - 0.08, 0, 1); r.ojoD = lim(q('cierra', 'D', 0.3) * 1.15 - 0.08, 0, 1);
    const f = Math.max(0, 1 - Math.abs(r.yaw) / 0.45) * Math.max(0, 1 - Math.abs(r.pitch) / 0.4), R = b0.r || (b0.r = new Float32Array(N * 3)), X = e.exp; r.res = R;
    for (let i = 0; i < N; i++) { const j = e._par[i] * 3, w = e._pes[i] * f, s = i * 3; for (let k = 0; k < 3; k++) { let d = (c.v[j + k] - b0.v[j + k]) * (k ? 1 : -1) - (r.abre * X.abre[s + k] + r.sonrisa * X.sonrisa[s + k] + r.beso * X.beso[s + k] + r.cejas * X.cejas[s + k]); d = Math.sign(d) * Math.max(0, Math.abs(d) - 0.006); R[s + k] = lim(d, -0.06, 0.06) * w * (k === 2 ? 0.3 : 1); } }
    return r;
  }
  const FIJOS = [168, 6, 197, 195, 5, 4, 33, 133, 362, 263, 127, 356, 162, 389, 21, 251, 10, 109, 338, 67, 297, 234, 454];   // casi no se mueven al gesticular
  const giro = (y, p, r) => { const cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(p), sp = Math.sin(p), cr = Math.cos(r), sr = Math.sin(r); return [cy * cr - sy * sp * sr, -cy * sr - sy * sp * cr, sy * cp, cp * sr, cp * cr, sp, -sy * cr - cy * sp * sr, sy * sr - cy * sp * cr, cy * cp]; };
  /** La postura exacta de la cabeza en una foto: se gira tu propia malla hasta que sus puntos caen encima de los de la foto. */
  function postura(e, m, W, H) {
    const c = canoniza(m, W, H), d = e.dist || 4.2, v = e.v0, q = [c.yaw * 0.8, 0, c.roll, m[168 * 3] * W, m[168 * 3 + 1] * H, c.s], n = FIJOS.length * 2, esc = [1, 1, 1, c.s, c.s, c.s];
    const res1 = (q) => { const R = giro(q[0], q[1], q[2]), o = new Float64Array(n); FIJOS.forEach((i, k) => { const x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2], w = q[5] * d / (d - (R[6] * x + R[7] * y + R[8] * z)); o[k * 2] = (q[3] + w * (R[0] * x + R[1] * y + R[2] * z) - m[i * 3] * W) / c.s; o[k * 2 + 1] = (q[4] - w * (R[3] * x + R[4] * y + R[5] * z) - m[i * 3 + 1] * H) / c.s; }); return o; };
    let la = 1e-3, r = res1(q), er = r.reduce((a, x) => a + x * x, 0); for (let it = 0; it < 40; it++) {
      const J = q.map((x, k) => { const p = q.slice(), h = 1e-4 * esc[k]; p[k] += h; const s = res1(p); return s.map((y, i) => (y - r[i]) / 1e-4); }), A = q.map((_, a) => [...q.map((__, b) => J[a].reduce((s, x, i) => s + x * J[b][i], 0) * (a === b ? 1 + la : 1)), -J[a].reduce((s, x, i) => s + x * r[i], 0)]);
      for (let a = 0; a < 6; a++) { let p = a; for (let b = a + 1; b < 6; b++) if (Math.abs(A[b][a]) > Math.abs(A[p][a])) p = b; [A[a], A[p]] = [A[p], A[a]]; for (let b = 0; b < 6; b++) if (b !== a) { const f = A[b][a] / A[a][a]; for (let k = a; k < 7; k++) A[b][k] -= f * A[a][k]; } }
      const p = q.map((x, k) => x + A[k][6] / A[k][k] * esc[k]), s = res1(p), es = s.reduce((a, x) => a + x * x, 0); if (es < er) { const fin = er - es < 1e-9; q.splice(0, 6, ...p); r = s; er = es; la = Math.max(1e-7, la / 5); if (fin) break; } else { la *= 8; if (la > 1e4) break; }
    } return { yaw: q[0], pitch: q[1], roll: q[2], x: q[3], y: q[4], s: q[5], error: Math.sqrt(er / n) };
  }
  /** Lo que ve la cámara → lo que hace la cara (como en un espejo). `b0`: tu postura de reposo; `e`: tu cara, si es densa. */
  function imita(cara, W, H, b0, e) {
    const c = canoniza(cara.m, W, H), b = cara.b || {}, g = (k) => b[k] || 0, m = (k) => (g(k + 'Left') + g(k + 'Right')) / 2; c.cj = g('browInnerUp'); c.gx = (g('eyeLookInLeft') + g('eyeLookOutRight')) - (g('eyeLookOutLeft') + g('eyeLookInRight')); c.gy = m('eyeLookUp') - m('eyeLookDown');
    if (b0.n < 20) { for (const k of ['yaw', 'pitch', 'roll', 'cj', 'gx', 'gy']) b0[k] = ((b0[k] || 0) * b0.n + c[k]) / (b0.n + 1); b0.n++; }
    const r = { yaw: lim(-(c.yaw - b0.yaw), -0.6, 0.6), pitch: lim(c.pitch - b0.pitch, -0.45, 0.45), roll: lim(-(c.roll - b0.roll), -0.5, 0.5), abre: lim(g('jawOpen') * 1.35, 0, 1), sonrisa: lim(m('mouthSmile') * 1.1, 0, 1), beso: lim(g('mouthPucker') * 1.1, 0, 1), cejas: lim((c.cj - b0.cj) / Math.max(0.25, 1 - b0.cj) * 1.2, 0, 1), ojoI: lim(g('eyeBlinkLeft') * 1.35 - 0.1, 0, 1), ojoD: lim(g('eyeBlinkRight') * 1.35 - 0.1, 0, 1), gx: lim((c.gx - b0.gx) * 0.8, -1, 1), gy: lim((c.gy - b0.gy) * 1.4, -1, 1) }; return e && e.nv ? propia(c, g, m, b0, e, r) : r;
  }
  window.LumiRostro = { N, GESTOS, OJO, LABIO, IRIS, CAPAS, triangulos, canoniza, gestosBase, construye, empaqueta, desempaqueta, crear, imita, postura, visemas, reparto, recorta };
})();
