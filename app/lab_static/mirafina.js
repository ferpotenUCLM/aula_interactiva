/* Spec 062 · La mirada fina. Cuentas puras: ni cámara ni página, y se prueban solas. El mismo archivo sirve de hilo aparte (new Worker), para que
 * la página no dé tirones: ahí llegan los recortes de la cara, se miden y se olvidan. Ninguna imagen se guarda ni sale del ordenador.
 *   1. iris():     el borde del iris, medido en los píxeles de la imagen completa. Cada lado del ojo lleva su propia luz, así que una ventana
 *                  a un lado no desplaza el centro; los brillos se descartan; y dice cuánto se fía de lo que ha medido.
 *   2. postura():  la cabeza, con 55 puntos que no se mueven al hablar ni al parpadear, contra una plantilla de tu propia cara.
 *   3. aprende():  regresión con la física dentro: sabe de antemano cómo gira un ojo y a qué distancia está la pantalla, y de los puntos de
 *                  calibración solo aprende lo tuyo. Por eso aguanta que muevas la cabeza y necesita pocos puntos.
 *   4. fijaciones(): entre salto y salto el ojo está quieto; ahí se promedia. Al saltar, no hay retraso.
 *   5. luz():      en qué luz se calibró cada mirada, para elegir la que toca o avisar de que ha cambiado. */
(() => {
  'use strict';
  const lim = (v, a, b) => Math.max(a, Math.min(b, v)), med = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
  const RIG = [10, 109, 338, 67, 297, 103, 332, 54, 284, 21, 251, 162, 389, 127, 356, 234, 454, 93, 323, 9, 8, 168, 6, 197, 195, 5, 4, 122, 351, 193, 417, 188, 412, 174, 399, 114, 343, 128, 357, 116, 345, 117, 346, 123, 352, 227, 447, 34, 264, 143, 372, 35, 265, 111, 340];
  const OJOS = [{ c: 468, r: [469, 470, 471, 472], a: 33, b: 133, sup: [33, 246, 161, 160, 159, 158, 157, 173, 133], inf: [33, 7, 163, 144, 145, 153, 154, 155, 133] }, { c: 473, r: [474, 475, 476, 477], a: 362, b: 263, sup: [362, 398, 384, 385, 386, 387, 388, 466, 263], inf: [362, 382, 381, 380, 374, 373, 390, 249, 263] }];
  const RHO = 10.5, CANTOS = 90, FOCO = 0.785;                        // mm del centro del ojo al iris, mm entre los rabillos, y foco de una webcam (unos 65° de ancho)

  /* ── 1 · el borde del iris ── */
  /** Resuelve A·x = b (pequeño, simétrico) por Gauss con pivote. Devuelve también la inversa si se pide. */
  function resuelve(A, B) { const n = A.length, M = A.map((r, i) => [...r, ...(Array.isArray(B[i]) ? B[i] : [B[i]])]), k = M[0].length; for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]]; const q = M[c][c] || 1e-12; for (let j = c; j < k; j++) M[c][j] /= q; for (let r = 0; r < n; r++) if (r !== c && M[r][c]) { const f = M[r][c]; for (let j = c; j < k; j++) M[r][j] -= f * M[c][j]; } } return M.map((r) => r.slice(n)); }
  const altura = (P, x) => { for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; if (x <= b[0] || i === P.length - 1) { const t = lim((x - a[0]) / ((b[0] - a[0]) || 1e-6), 0, 1); return a[1] + (b[1] - a[1]) * t; } } return P[0][1]; };
  /** ¿Sirve este ojo para saber cuánto mide tu iris? Solo si está centrado y se ve lo blanco a los dos lados. */
  const centrado = (o, m, W, i) => { const a = m[OJOS[i].a * 3] * W, b = m[OJOS[i].b * 3] * W; return o.fino && Math.abs(o.x - (a + b) / 2) < Math.abs(a - b) * 0.1 && o.cnr > 3; };
  /** A un lado del iris: el oscuro, el claro, el degradado de lo claro al alejarse y la sombra del párpado de arriba (mínimos cuadrados de cuatro incógnitas). `z`: la matriz, por filas, y el lado derecho. */
  function nivel(z) { if (z[6] < 4) return null; const x = resuelve([0, 1, 2, 3].map((a) => [0, 1, 2, 3].map((b) => (a <= b ? z[a * 5 + b] : z[b * 5 + a]) + (a === b ? [1e-6, 1e-6, 0.05 * z[6] + 1e-3, 0.05 * z[6] + 1e-3][a] : 0))), [z[4], z[9], z[14], z[19]]).map((r) => r[0]); return x[1] - x[0] > 4 ? x : null; }
  /** `im`: recorte {x, y, w, h, d}. `o`: {cx, cy, r, sup, inf, ex, ey} en píxeles de la imagen; ex, ey: centro del ojo si ya se sabe; `fijo`: ya se sabe cuánto mide el iris. */
  function iris(im, o, est = {}) {
    const { w, h, d } = im, sup = o.sup.map((p) => [p[0] - im.x, p[1] - im.y]), inf = o.inf.map((p) => [p[0] - im.x, p[1] - im.y]), xa = Math.min(sup[0][0], sup[sup.length - 1][0]), xb = Math.max(sup[0][0], sup[sup.length - 1][0]), an = xb - xa || 1, nada = { ok: false, x: o.cx, y: o.cy, r: o.r, sx: 9, sy: 9, cnr: 0 };
    let cx = o.cx - im.x, cy = o.cy - im.y, r = o.r, tau = Math.max(0.7, r * 0.1), sig = 1, cov = [1, 1], usa = 0, lados = null; const r0 = o.r, ex = o.ex === undefined ? (xa + xb) / 2 : o.ex - im.x, ey = o.ey === undefined ? cy : o.ey - im.y;
    if (r < 3 || cx < 2 || cy < 2 || cx > w - 3 || cy > h - 3) return nada;
    // los píxeles que valen: alrededor del iris y dentro de los párpados (arriba se deja más margen: pestañas y sombra)
    const X = [], Y = [], C = [[], [], []], pw = [], so = [], x0 = Math.max(0, Math.floor(cx - r * 1.75)), x1 = Math.min(w - 1, Math.ceil(cx + r * 1.75)), y0 = Math.max(0, Math.floor(cy - r * 1.3)), y1 = Math.min(h - 1, Math.ceil(cy + r * 1.3));
    for (let x = x0; x <= x1; x++) { if (x < xa + an * 0.07 || x > xb - an * 0.07) continue; const u = altura(sup, x), l = altura(inf, x); for (let y = y0; y <= y1; y++) { const m = Math.min((y - u) / (0.09 * an), (l - y) / (0.05 * an)); if (m <= 0.5 || (r > 15 && (x + y) & 1)) continue; const k = (y * w + x) * 4; X.push(x + 0.5); Y.push(y + 0.5); for (let c = 0; c < 3; c++) C[c].push(d[k + c]); pw.push(Math.min(1, m - 0.5)); so.push(Math.max(0, 1 - (y - u) / (0.22 * an))); } }
    const n = X.length; if (n < 40) return nada; let W = est.w || [0.5, 0.5, 0]; const I = new Float32Array(n), rob = new Float32Array(n).fill(1), ro = new Float32Array(n), s1 = new Float32Array(n), re = new Float32Array(n), gris = () => { for (let i = 0; i < n; i++) I[i] = C[0][i] * W[0] + C[1][i] * W[1] + C[2][i] * W[2]; }; gris();
    for (let it = 0; it < 12; it++) {
      // al mirar a un lado, el círculo se ve como una elipse
      const gx = cx - ex, gy = cy - ey, g0 = Math.hypot(gx, gy), sn = lim(g0 / (r * RHO / 5.9), 0, 0.8), nx = g0 < 1e-3 ? 1 : gx / g0, ny = g0 < 1e-3 ? 0 : gy / g0, q = 1 / (1 - sn * sn) - 1, z = [new Float64Array(20), new Float64Array(20)], F = [0, 0, 0, 0, 0];
      for (let i = 0; i < n; i++) { const dx = X[i] - cx, dy = Y[i] - cy, e = dx * nx + dy * ny; ro[i] = Math.sqrt(dx * dx + dy * dy + e * e * q) || 1e-3; const s2 = s1[i] = 1 / (1 + Math.exp(-lim((ro[i] - r) / tau, -30, 30))); if (ro[i] < r * 0.45) continue; const t = z[dx < 0 ? 0 : 1], k = rob[i] * pw[i]; F[0] = 1 - s2; F[1] = s2; F[2] = s2 * (ro[i] - r) / r; F[3] = -so[i]; F[4] = I[i]; for (let a = 0; a < 4; a++) for (let b = a; b < 5; b++) t[a * 5 + b] += k * F[a] * F[b]; }
      // cada lado lleva su oscuro y su claro, por separado: ahí se queda la luz que entra de lado
      lados = z.map(nivel); if (!lados[0] && !lados[1]) return nada; const M = new Float64Array(16), B = [0, 0, 0, 0], J = [0, 0, 0, 0]; let nr = 0; usa = 0;
      for (let i = 0; i < n; i++) { const dx = X[i] - cx, dy = Y[i] - cy, t = lados[dx < 0 ? 0 : 1]; if (!t || ro[i] < r * 0.45) continue; const s2 = s1[i], f = (ro[i] - r) / r, c = t[1] - t[0] + t[2] * f, e = I[i] - t[0] - c * s2 + t[3] * so[i], g = c * s2 * (1 - s2) / tau + t[2] * s2 / r, pr = dx * nx + dy * ny, k = rob[i] * pw[i]; J[0] = -g * (dx + pr * nx * q) / ro[i]; J[1] = -g * (dy + pr * ny * q) / ro[i]; J[2] = -g; J[3] = -c * s2 * (1 - s2) * (ro[i] - r) / (tau * tau); re[nr++] = Math.abs(e); usa += k; for (let a = 0; a < 4; a++) { B[a] += k * J[a] * e; for (let b = a; b < 4; b++) M[a * 4 + b] += k * J[a] * J[b]; } }
      sig = Math.max(1.2, 1.4826 * med(re.subarray(0, nr))); const s2 = sig * sig, pr = [1e-4, 1e-4, o.fijo ? 12 * s2 / (0.012 * r0) ** 2 : s2 / (0.12 * r0) ** 2, s2 / (0.35 * tau) ** 2], A = pr.map((v, a) => pr.map((_, b) => M[a <= b ? a * 4 + b : b * 4 + a] + (a === b ? v + 1e-6 : 0))); B[2] += pr[2] * (r0 - r);
      const p = resuelve(A, B.map((v, i) => [v, i === 0 ? 1 : 0, i === 1 ? 1 : 0])), mx = r * 0.35; cx += lim(p[0][0], -mx, mx); cy += lim(p[1][0], -mx, mx); r = lim(r + lim(p[2][0], -r * 0.1, r * 0.1), r0 * 0.7, r0 * 1.35); tau = lim(tau + lim(p[3][0], -0.4, 0.4), 0.5, r * 0.3); cov = [p[0][1], p[1][2]];
      for (let i = 0; i < n; i++) { const t = lados[X[i] < cx ? 0 : 1]; if (!t) { rob[i] = 0; continue; } const c = t[1] - t[0], e = (I[i] - t[0] - (c + t[2] * (ro[i] - r) / r) * s1[i] + t[3] * so[i]) / (4.7 * Math.max(sig, c * 0.09)); rob[i] = Math.abs(e) >= 1 ? 0 : (1 - e * e) ** 2; }
      if (it === 3 && !est.w) {                                        // qué mezcla de rojo, verde y azul separa mejor el iris de lo blanco con esta luz y este color de ojos
        const a = [0, 0, 0], b = [0, 0, 0], v = [0, 0, 0]; let na = 0, nb = 0; for (let i = 0; i < n; i++) { if (!rob[i]) continue; if (ro[i] < r * 0.85 && ro[i] > r * 0.45) { na++; for (let c = 0; c < 3; c++) a[c] += C[c][i]; } else if (ro[i] > r * 1.15) { nb++; for (let c = 0; c < 3; c++) b[c] += C[c][i]; } }
        if (na > 6 && nb > 6) { for (let i = 0; i < n; i++) { if (!rob[i] || ro[i] < r * 1.15) continue; for (let c = 0; c < 3; c++) v[c] += (C[c][i] - b[c] / nb) ** 2 / nb; } const m = [0, 1, 2].map((c) => Math.max(0, b[c] / nb - a[c] / na) / (v[c] + 60)), t = m[0] + m[1] + m[2]; if (t > 0) { W = m.map((v2) => v2 / t); gris(); } }
      }
      if (it > 4 && Math.hypot(p[0][0], p[1][0]) < 0.025) break;
    }
    const cs = lados.filter(Boolean).map((t) => t[1] - t[0]), cnr = Math.max(...cs) / sig, uno = lados[0] && lados[1] ? 1 : 1.6, sx = Math.hypot(0.05, Math.sqrt(Math.max(1e-6, cov[0])) * sig * 2) * uno, sy = Math.hypot(0.05, Math.sqrt(Math.max(1e-6, cov[1])) * sig * 2), lejos = Math.hypot(cx + im.x - o.cx, cy + im.y - o.cy) / r0;
    return { ok: cnr > 2 && lejos < 0.6 && usa > 25 && sx < r0 * 0.25, x: cx + im.x, y: cy + im.y, r, sx, sy, cnr, w: W, tau };
  }

  /* ── 2 · la cabeza ── */
  // Una cabeza es p = {R, s, t, f, cx, cy}: giro, píxeles por milímetro a la altura de la cara, posición en la imagen, y el foco y el centro de la cámara (en píxeles).
  /** Los puntos rígidos de un fotograma, en píxeles (x, y, hondo). */
  function rigidos(m, W, H) { const o = new Float32Array(RIG.length * 3); RIG.forEach((k, i) => { o[i * 3] = m[k * 3] * W; o[i * 3 + 1] = m[k * 3 + 1] * H; o[i * 3 + 2] = m[k * 3 + 2] * W; }); return o; }
  /** De la plantilla (mm) a la imagen (px), con perspectiva: lo que está más cerca se ve más grande. */
  function lleva(p, v) { const R = p.R, X = R[0][0] * v[0] + R[0][1] * v[1] + R[0][2] * v[2], Y = R[1][0] * v[0] + R[1][1] * v[1] + R[1][2] * v[2], Z = R[2][0] * v[0] + R[2][1] * v[1] + R[2][2] * v[2], w = 1 / (1 + Z * p.s / p.f); return [p.cx + w * (p.t[0] - p.cx + p.s * X), p.cy + w * (p.t[1] - p.cy + p.s * Y), p.t[2] + p.s * Z, w]; }
  /** Y al revés: de la imagen (con su hondura) a la plantilla. */
  function trae(p, q) { const Z = (q[2] - p.t[2]) / p.s, k = 1 + Z * p.s / p.f, a = ((q[0] - p.cx) * k - p.t[0] + p.cx) / p.s, b = ((q[1] - p.cy) * k - p.t[1] + p.cy) / p.s, R = p.R; return [R[0][0] * a + R[1][0] * b + R[2][0] * Z, R[0][1] * a + R[1][1] * b + R[2][1] * Z, R[0][2] * a + R[1][2] * b + R[2][2] * Z]; }
  /** El autovector mayor de una matriz simétrica de 4×4 (Jacobi): el giro que mejor casa dos nubes de puntos (Horn, 1987). */
  function mayor(M) {
    const V = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
    for (let v = 0; v < 12; v++) {
      let f = 0;
      for (let p = 0; p < 3; p++) for (let q = p + 1; q < 4; q++) {
        f += Math.abs(M[p][q]); if (Math.abs(M[p][q]) < 1e-12) continue;
        const t0 = (M[q][q] - M[p][p]) / (2 * M[p][q]), t = Math.sign(t0 || 1) / (Math.abs(t0) + Math.sqrt(t0 * t0 + 1)), c = 1 / Math.sqrt(t * t + 1), z = t * c;
        for (let k = 0; k < 4; k++) { const a = M[k][p], b = M[k][q]; M[k][p] = c * a - z * b; M[k][q] = z * a + c * b; }
        for (let k = 0; k < 4; k++) { const a = M[p][k], b = M[q][k]; M[p][k] = c * a - z * b; M[q][k] = z * a + c * b; }
        for (let k = 0; k < 4; k++) { const a = V[k][p], b = V[k][q]; V[k][p] = c * a - z * b; V[k][q] = z * a + c * b; }
      }
      if (f < 1e-9) break;
    }
    let j2 = 0; for (let i2 = 1; i2 < 4; i2++) if (M[i2][i2] > M[j2][j2]) j2 = i2; return V.map((r) => r[j2]);
  }
  /** Plantilla T → puntos Q de una imagen de W×H. Los puntos que no encajan pesan menos; la perspectiva se descuenta en la segunda vuelta. */
  function postura(T, Q0, W, H) {
    const n = T.length / 3, w = new Float32Array(n).fill(1), Q = Float32Array.from(Q0), f = FOCO * W, cx = W / 2, cy = H / 2; let R = null, s = 1, t = null, e = 0;
    for (let it = 0; it < 4; it++) {
      if (R) for (let i = 0; i < n; i++) { const Z = R[2][0] * T[i * 3] + R[2][1] * T[i * 3 + 1] + R[2][2] * T[i * 3 + 2], k = 1 + Z * s / f; Q[i * 3] = cx + (Q0[i * 3] - cx) * k; Q[i * 3 + 1] = cy + (Q0[i * 3 + 1] - cy) * k; }
      let sw = 0; const ct = [0, 0, 0], cq = [0, 0, 0]; for (let i = 0; i < n; i++) { sw += w[i]; for (let k = 0; k < 3; k++) { ct[k] += w[i] * T[i * 3 + k]; cq[k] += w[i] * Q[i * 3 + k]; } } for (let k = 0; k < 3; k++) { ct[k] /= sw; cq[k] /= sw; }
      const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; let tt = 0; for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { const x = T[i * 3 + a] - ct[a]; tt += w[i] * x * x; for (let b = 0; b < 3; b++) S[a][b] += w[i] * x * (Q[i * 3 + b] - cq[b]); }
      const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = S, [a, b, c, d] = mayor([[xx + yy + zz, yz - zy, zx - xz, xy - yx], [yz - zy, xx - yy - zz, xy + yx, zx + xz], [zx - xz, xy + yx, yy - xx - zz, yz + zy], [xy - yx, zx + xz, yz + zy, zz - xx - yy]]);
      R = [[a * a + b * b - c * c - d * d, 2 * (b * c - a * d), 2 * (b * d + a * c)], [2 * (b * c + a * d), a * a - b * b + c * c - d * d, 2 * (c * d - a * b)], [2 * (b * d - a * c), 2 * (c * d + a * b), a * a - b * b - c * c + d * d]];
      let nu = 0; for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) nu += R[y][x] * S[x][y]; s = nu / tt; t = [0, 1, 2].map((k) => cq[k] - s * (R[k][0] * ct[0] + R[k][1] * ct[1] + R[k][2] * ct[2]));
      const re = []; for (let i = 0; i < n; i++) { let z = 0; for (let k = 0; k < 2; k++) z += (Q[i * 3 + k] - t[k] - s * (R[k][0] * T[i * 3] + R[k][1] * T[i * 3 + 1] + R[k][2] * T[i * 3 + 2])) ** 2; re.push(Math.sqrt(z)); } const m = Math.max(0.15, med(re)); e = m; for (let i = 0; i < n; i++) { const u = re[i] / (4.5 * m); w[i] = u >= 1 ? 0.02 : (1 - u * u) ** 2; }
    }
    return { R, s, t, e, f, cx, cy };
  }
  const pun = (f, k) => [f.m[k * 3] * f.W, f.m[k * 3 + 1] * f.H, f.m[k * 3 + 2] * f.W];
  /** Tu plantilla: la media de tus fotogramas, cada uno devuelto a su sitio. `l`: [{m, W, H, radios}]. */
  function plantilla(l) {
    const Q = l.map((f) => rigidos(f.m, f.W, f.H)), dc = l.map((f) => Math.hypot(...pun(f, 33).map((v, i) => v - pun(f, 263)[i]))), dm = med(dc), n = RIG.length; let b = 0; dc.forEach((v, i) => { if (Math.abs(v - dm) < Math.abs(dc[b] - dm)) b = i; });
    const e0 = CANTOS / dc[b], c = [0, 1, 2].map((k) => { let s = 0; for (let i = 0; i < n; i++) s += Q[b][i * 3 + k] / n; return s; }); let T = Float32Array.from(Q[b], (v, i) => (v - c[i % 3]) * e0);
    for (let it = 0; it < 4; it++) { const A = new Float32Array(n * 3); Q.forEach((q, j) => { const p = postura(T, q, l[j].W, l[j].H); for (let i = 0; i < n; i++) { const v = trae(p, [q[i * 3], q[i * 3 + 1], q[i * 3 + 2]]); for (let k = 0; k < 3; k++) A[i * 3 + k] += v[k] / Q.length; } }); T = A; }
    const P = Q.map((q, i) => postura(T, q, l[i].W, l[i].H)), pl = { T: Array.from(T, (v) => +v.toFixed(3)), A: new Float32Array(468 * 3) }; l.forEach((f, i) => { for (let k = 0; k < 468; k++) { const v = trae(P[i], pun(f, k)); for (let q = 0; q < 3; q++) pl.A[k * 3 + q] += v[q] / l.length; } });
    return centros(pl, l, P);
  }
  /** Dónde cae el centro de cada ojo en la plantilla (unos milímetros por detrás del rabillo y del lagrimal) y cuánto mide tu iris. */
  function centros(pl, l, P) { const rs = []; pl.E = OJOS.map((o) => { const v = [0, 0, 0]; l.forEach((f, i) => { const a = trae(P[i], pun(f, o.a)), z = trae(P[i], pun(f, o.b)); for (let k = 0; k < 3; k++) v[k] += (a[k] + z[k]) / 2 / l.length; }); v[2] += 4; return v; }); l.forEach((f, i) => (f.radios || []).forEach((r) => rs.push(r / P[i].s))); pl.ri = rs.length > 5 ? med(rs) : 5.9; return pl; }

  /* ── 2 bis · la cabeza, seguida con toda la piel ── */
  // Lo que se mueve al hablar, mirar o gesticular no sirve de referencia: párpados y su contorno, cejas, labios y todo lo que hay por debajo de la nariz.
  const BAILA = new Set([...OJOS.flatMap((o) => [...o.sup, ...o.inf]), 247, 30, 29, 27, 28, 56, 190, 243, 112, 26, 22, 23, 24, 110, 25, 130, 467, 260, 259, 257, 258, 286, 414, 463, 341, 256, 252, 253, 254, 339, 255, 359, 70, 63, 105, 66, 107, 55, 65, 52, 53, 46, 300, 293, 334, 296, 336, 285, 295, 282, 283, 276]);
  /** Media de cada píxel con sus vecinos (caja de lado 2r+1), sin que el tamaño de la caja cueste más. */
  function caja(a, w, h, r) {
    const t = new Float32Array(w * h), b = new Float32Array(w * h), k = 1 / (2 * r + 1), ac = new Float32Array(w);
    for (let y = 0; y < h; y++) { const o = y * w; let s = a[o] * (r + 1); for (let i = 1; i <= r; i++) s += a[o + Math.min(w - 1, i)]; for (let x = 0; x < w; x++) { t[o + x] = s * k; s += a[o + (x + r + 1 < w ? x + r + 1 : w - 1)] - a[o + (x > r ? x - r : 0)]; } }
    for (let x = 0; x < w; x++) ac[x] = t[x] * (r + 1); for (let i = 1; i <= r; i++) { const o = Math.min(h - 1, i) * w; for (let x = 0; x < w; x++) ac[x] += t[o + x]; }
    for (let y = 0; y < h; y++) { const o = y * w, m = (y + r + 1 < h ? y + r + 1 : h - 1) * w, n = (y > r ? y - r : 0) * w; for (let x = 0; x < w; x++) { b[o + x] = ac[x] * k; ac[x] += t[m + x] - t[n + x]; } } return b;
  }
  /** La mitad de grande. */
  function mitad(z) { const w = z.w >> 1, h = z.h >> 1, o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * 2 * z.w + x * 2; o[y * w + x] = (z.d[i] + z.d[i + 1] + z.d[i + z.w] + z.d[i + z.w + 1]) / 4; } return { d: o, w, h, x: z.x, y: z.y, k: z.k * 2 }; }
  /** La piel sin su luz: quita lo que cambia despacio (una lámpara, una ventana) e iguala el contraste de cada zona. `g`: grises de la cara, que empieza en (x, y) de la imagen. */
  function piel(g, w, h, x, y) {
    let z = { d: g, w, h, x, y, k: 1 }; if (w > 440) z = mitad(z); const q = mitad(z), n = q.w * q.h, r = Math.max(2, Math.round(q.w / 34)), a = caja(caja(q.d, q.w, q.h, r), q.w, q.h, r), v = new Float32Array(n); for (let i = 0; i < n; i++) { const e = q.d[i] - a[i]; v[i] = e * e; }
    const s = caja(v, q.w, q.h, r * 2); for (let i = 0; i < n; i++) { s[i] = 1 / Math.sqrt(s[i] * 1.3 + 20); q.d[i] = (q.d[i] - a[i]) * s[i]; }
    const f = new Float32Array(z.w * z.h); for (let yy = 0; yy < z.h; yy++) { const o = yy * z.w, m = Math.min(q.h - 1, yy >> 1) * q.w; for (let xx = 0; xx < z.w; xx++) { const c = m + (xx >> 1 < q.w ? xx >> 1 : q.w - 1); f[o + xx] = (z.d[o + xx] - a[c]) * s[c]; } }
    z = { d: f, w: z.w, h: z.h, x, y, k: z.k }; z.n = [z, q, mitad(q)]; return z;
  }
  /** Los sitios que pueden servir: todos los píxeles de piel de una imagen, cada uno con su lugar en tres dimensiones. `tri`: los triángulos de la malla. */
  function sitios(im, p, pl, tri) {
    const A = pl.A, tope = A[2 * 3 + 1] - 2, { R, s, f, cx, cy } = p, U = p.t[0] - cx, Vv = p.t[1] - cy, hz = s / f, k = im.k, det = R[0][0] * R[1][1] - R[0][1] * R[1][0], visto = new Uint8Array(im.w * im.h), l = [], V = new Float32Array(468 * 2); for (let i = 0; i < 468; i++) { const q = lleva(p, [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]]); V[i * 2] = q[0]; V[i * 2 + 1] = q[1]; }
    for (let t = 0; t < tri.length; t += 3) {
      const a = tri[t], b = tri[t + 1], c = tri[t + 2]; if (Math.max(a, b, c) > 467 || BAILA.has(a) || BAILA.has(b) || BAILA.has(c) || Math.max(A[a * 3 + 1], A[b * 3 + 1], A[c * 3 + 1]) > tope) continue;
      const ax = V[a * 2], ay = V[a * 2 + 1], bx = V[b * 2] - ax, by = V[b * 2 + 1] - ay, qx = V[c * 2] - ax, qy = V[c * 2 + 1] - ay, D = bx * qy - by * qx; if (Math.abs(D) < 0.5) continue;
      const x0 = Math.max(2, Math.floor((Math.min(ax, ax + bx, ax + qx) - im.x) / k)), x1 = Math.min(im.w - 3, Math.ceil((Math.max(ax, ax + bx, ax + qx) - im.x) / k)), y0 = Math.max(2, Math.floor((Math.min(ay, ay + by, ay + qy) - im.y) / k)), y1 = Math.min(im.h - 3, Math.ceil((Math.max(ay, ay + by, ay + qy) - im.y) / k));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const j2 = y * im.w + x; if (visto[j2]) continue; const px = (x + 0.5) * k + im.x, py = (y + 0.5) * k + im.y, u = ((px - ax) * qy - (py - ay) * qx) / D, v = (bx * (py - ay) - by * (px - ax)) / D; if (u < 0 || v < 0 || u + v > 1) continue; visto[j2] = 1; l.push([j2, px, py, (1 - u - v) * A[a * 3 + 2] + u * A[b * 3 + 2] + v * A[c * 3 + 2]]); }
    }
    const n = l.length, o = { n, w: im.w, h: im.h, k, j: new Int32Array(n), I: new Float32Array(n), X: new Float32Array(n), Y: new Float32Array(n), Z: new Float32Array(n), Q: new Float32Array(n * 3), C: new Int32Array(n) };
    l.forEach(([j2, px, py, Z], i) => { let X = 0, Y = 0; for (let it = 0; it < 4; it++) { const k2 = 1 + (R[2][0] * X + R[2][1] * Y + R[2][2] * Z) * hz, a = ((px - cx) * k2 - U) / s - R[0][2] * Z, b = ((py - cy) * k2 - Vv) / s - R[1][2] * Z; X = (a * R[1][1] - b * R[0][1]) / det; Y = (b * R[0][0] - a * R[1][0]) / det; } o.j[i] = j2; o.I[i] = im.d[j2]; o.X[i] = X; o.Y[i] = Y; o.Z[i] = Z; o.C[i] = Math.floor((py - im.y) / 16) * 1000 + Math.floor((px - im.x) / 16); const q2 = [(px - cx) * hz / s, (py - cy) * hz / s, 1]; for (let q = 0; q < 3; q++) o.Q[i * 3 + q] = R[0][q] * q2[0] + R[1][q] * q2[1] + R[2][q] * q2[2]; }); return o;
  }
  /** De todos los sitios se queda con `max`: en cada zona, los de más relieve. Así vota toda la cara y no solo una peca. */
  function elige(o, max) {
    const g = new Float32Array(o.w * o.h).fill(NaN), ce = new Map(); for (let i = 0; i < o.n; i++) g[o.j[i]] = o.I[i]; for (let i = 0; i < o.n; i++) { const j2 = o.j[i], e = (g[j2 + 1] - g[j2 - 1]) ** 2 + (g[j2 + o.w] - g[j2 - o.w]) ** 2; if (e !== e) continue; if (!ce.has(o.C[i])) ce.set(o.C[i], []); ce.get(o.C[i]).push([e, i]); }
    const ids = [...ce.keys()], por = Math.max(4, Math.ceil(max / Math.max(1, ids.length) * 1.6)), l = []; ids.forEach((c, z) => ce.get(c).sort((a, b) => b[0] - a[0]).slice(0, por).forEach((q) => l.push([q[0], q[1], z]))); l.sort((a, b) => b[0] - a[0]); l.length = Math.min(l.length, max); const n = l.length, de = (a, t = 1) => { const r = new Float32Array(n * t); l.forEach((q, i) => { for (let c = 0; c < t; c++) r[i * t + c] = a[q[1] * t + c]; }); return r; };
    return { n, I: de(o.I), X: de(o.X), Y: de(o.Y), Z: de(o.Z), Q: de(o.Q, 3), W: new Float32Array(n).fill(1), d: new Float32Array(n), C: Uint16Array.from(l, (q) => q[2]), nc: ids.length, veci: ids.map((c) => [c - 1, c + 1, c - 1000, c + 1000].map((v) => ids.indexOf(v)).filter((v) => v >= 0)) };
  }
  /** La media de lo que se ve en cada sitio a lo largo de los fotogramas: el ruido se va y la piel se queda. */
  function promedia(o, L, P, q) { const s = new Float32Array(o.n), c = new Uint16Array(o.n), val = new Float32Array(o.n); P.forEach((p, k) => { if (!p.piel) return; mira(L[k].z.n[q], o, p, val, null); for (let i = 0; i < o.n; i++) if (val[i] === val[i]) { s[i] += val[i]; c[i]++; } }); for (let i = 0; i < o.n; i++) if (c[i] > 5) o.I[i] = s[i] / c[i]; return o; }
  const HIS = new Uint32Array(512);
  /** Mediana rápida, contando por cajones. */
  function mediana(a, n) { HIS.fill(0); for (let i = 0; i < n; i++) HIS[a[i] < 7.98 ? a[i] * 64 | 0 : 511]++; let c = 0, i = 0; while ((c += HIS[i]) < n / 2) i++; return (i + 0.5) / 64; }
  const giro = (w) => { const a = Math.hypot(...w); if (a < 1e-9) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; const [x, y, z] = w.map((v) => v / a), s2 = Math.sin(a), c = Math.cos(a), t = 1 - c; return [[c + x * x * t, x * y * t - z * s2, x * z * t + y * s2], [y * x * t + z * s2, c + y * y * t, y * z * t - x * s2], [z * x * t - y * s2, z * y * t + x * s2, c + z * z * t]]; };
  const mul = (A, B) => A.map((r) => [0, 1, 2].map((j2) => r[0] * B[0][j2] + r[1] * B[1][j2] + r[2] * B[2][j2]));
  // primero los rasgos gordos (para no atascarse en un parecido), al final los tres tamaños a la vez: con ruido mandan los gordos y con buena luz los finos
  const ETAPAS = [[[2], 8], [[2, 1], 4], [[2, 1, 0], 4]], SEGUIDO = [[[2, 1], 2], [[2, 1, 0], 3]];
  /** Encaja la referencia en la imagen de ahora. `p0`: la postura que dan los puntos; `ini`: por dónde empezar, si se sabe algo mejor (el fotograma anterior). Miles de píxeles votan; los que no cuadran (una mano, un pelo, un brillo) no cuentan. */
  function afina(z, ref, p0, ini = null) {
    const { f, cx, cy } = p0, R0 = p0.R, s0 = p0.s, U0 = p0.t[0] - cx, V0 = p0.t[1] - cy, M = new Float64Array(64), B = new Float64Array(8), L = new Float64Array(64), b = new Float64Array(8), re = new Float32Array(1700), sg = [1, 1, 1], co = [0, 0, 0]; let { R, s } = ini || p0, U = (ini || p0).t[0] - cx, V = (ini || p0).t[1] - cy, ga = ini && ini.ga || 1, be = ini && ini.be || 0, dud = null;
    for (const [nis, its] of ini && ini.seguido ? SEGUIDO : ETAPAS) {
      if (nis.some((q) => !ref.n[q])) break;
      for (let it = 0; it < its; it++) {
        M.fill(0); B.fill(0); let todos = 0; const [[r0, r1, r2], [r3, r4, r5], [r6, r7, r8]] = R, hz = s / f;
        for (const ni of nis) {
          const { d, w, h, k, x: ox, y: oy } = z.n[ni], { n, I: mI, X: mX, Y: mY, Z: mZ, W: mW } = ref.n[ni], cor = 1 / (3.2 * sg[ni]), k1 = 1 / k; let nr = 0, us = 0, c0 = 0, c1 = 0, c2 = 0; L.fill(0); b.fill(0);
          for (let i = 0; i < n; i++) {
            const X = mX[i], Y = mY[i], Z = mZ[i], Px = r0 * X + r1 * Y + r2 * Z, Py = r3 * X + r4 * Y + r5 * Z, Pz = r6 * X + r7 * Y + r8 * Z, q = 1 / (1 + Pz * hz), a = U + s * Px, e = V + s * Py, u = (cx + q * a - ox) * k1 - 0.5, v = (cy + q * e - oy) * k1 - 0.5; if (!(u > 1 && v > 1 && u < w - 3 && v < h - 3)) continue;
            const xi = u | 0, yi = v | 0, fx = u - xi, fy = v - yi, j2 = yi * w + xi, i0 = d[j2], i1 = d[j2 + 1], i2 = d[j2 + w], i3 = d[j2 + w + 1], I = (i0 * (1 - fx) + i1 * fx) * (1 - fy) + (i2 * (1 - fx) + i3 * fx) * fy, I0 = mI[i], er = ga * I0 + be - I, y = er * cor; re[nr++] = er < 0 ? -er : er; if (y >= 1 || y <= -1) continue;
            const gx = ((i1 - i0) * (1 - fy) + (i3 - i2) * fy) * k1, gy = ((i2 - i0) * (1 - fx) + (i3 - i1) * fx) * k1, pe = (1 - y * y) * (1 - y * y) * mW[i], qh = q * q * hz, g1 = gx * a + gy * e, qs = q * s; us++; c0 += I0 * I; c1 += I0 * I0; c2 += I * I;
            const j0 = gx * q, j1 = gy * q, j2b = qs * (gx * Px + gy * Py) - qh * Pz * g1, j3 = -gy * qs * Pz - qh * Py * g1, j4 = gx * qs * Pz + qh * Px * g1, j5 = qs * (gy * Px - gx * Py), w0 = pe * j0, w1 = pe * j1, w2 = pe * j2b, w3 = pe * j3, w4 = pe * j4, w5 = pe * j5, w6 = -pe * I0;
            b[0] += w0 * er; b[1] += w1 * er; b[2] += w2 * er; b[3] += w3 * er; b[4] += w4 * er; b[5] += w5 * er; b[6] += w6 * er; b[7] -= pe * er;
            L[0] += w0 * j0; L[1] += w0 * j1; L[2] += w0 * j2b; L[3] += w0 * j3; L[4] += w0 * j4; L[5] += w0 * j5; L[6] -= w0 * I0; L[7] -= w0; L[9] += w1 * j1; L[10] += w1 * j2b; L[11] += w1 * j3; L[12] += w1 * j4; L[13] += w1 * j5; L[14] -= w1 * I0; L[15] -= w1;
            L[18] += w2 * j2b; L[19] += w2 * j3; L[20] += w2 * j4; L[21] += w2 * j5; L[22] -= w2 * I0; L[23] -= w2; L[27] += w3 * j3; L[28] += w3 * j4; L[29] += w3 * j5; L[30] -= w3 * I0; L[31] -= w3; L[36] += w4 * j4; L[37] += w4 * j5; L[38] -= w4 * I0; L[39] -= w4; L[45] += w5 * j5; L[46] -= w5 * I0; L[47] -= w5; L[54] -= w6 * I0; L[55] -= w6; L[63] += pe;
          }
          if (us < 40) continue; todos += us; co[ni] = c0 / Math.sqrt(c1 * c2 || 1); sg[ni] = Math.max(0.05, 1.4826 * mediana(re, nr)); const v = 1 / (sg[ni] * sg[ni] * 4); for (let r = 0; r < 64; r++) M[r] += L[r] * v; for (let r = 0; r < 8; r++) B[r] += b[r] * v;
        }
        if (todos < 40) return { ...p0, piel: 0 };
        const D = mul(R, [0, 1, 2].map((r) => [0, 1, 2].map((c) => R0[c][r]))), pr = [1 / 9, 1 / 9, 2500, 250, 250, 500, 4, 4], ya = [U - U0, V - V0, Math.log(s / s0), (D[2][1] - D[1][2]) / 2, (D[0][2] - D[2][0]) / 2, (D[1][0] - D[0][1]) / 2, ga - 1, be], fin = it === its - 1;
        const x = resuelve(pr.map((v, r) => pr.map((_, c) => M[r <= c ? r * 8 + c : c * 8 + r] + (r === c ? v : 0))), pr.map((v, r) => [B[r] - v * ya[r], ...(fin ? pr.map((_, c) => (r === c ? 1 : 0)) : [])])); U += x[0][0]; V += x[1][0]; s *= Math.exp(lim(x[2][0], -0.05, 0.05)); R = mul(giro([3, 4, 5].map((q) => lim(x[q][0], -0.1, 0.1))), R); ga = lim(ga + x[6][0], 0.2, 3); be += x[7][0];
        if (fin) dud = [Math.sqrt(x[0][1]), Math.sqrt(x[1][2]), Math.sqrt(x[4][5]), Math.sqrt(x[3][4])]; else if (it > 1 && Math.abs(x[0][0]) + Math.abs(x[1][0]) + Math.abs(x[4][0]) * 40 < 0.01) it = its - 2;
      }
    }
    return dud[0] > 0.8 || dud[1] > 0.8 || co[2] < 0.35 ? { ...p0, piel: 0, co } : { R, s, t: [U + cx, V + cy, p0.t[2]], e: p0.e, f, cx, cy, piel: co[1] || co[2], co, sg, ga, be, dud };
  }
  /** Lo que se ve en cada píxel de la referencia con esta postura, y cuánto cambiaría si ese trozo de cara estuviera un milímetro más lejos. */
  function mira(im, m, p, val, jz) {
    const { d, w, h, k } = im, { R, s, f, cx, cy, ga, be } = p, U = p.t[0] - cx, V = p.t[1] - cy, hz = s / f;
    for (let i = 0; i < m.n; i++) {
      const X = m.X[i], Y = m.Y[i], Z = m.Z[i], Px = R[0][0] * X + R[0][1] * Y + R[0][2] * Z, Py = R[1][0] * X + R[1][1] * Y + R[1][2] * Z, q = 1 / (1 + (R[2][0] * X + R[2][1] * Y + R[2][2] * Z) * hz), a = U + s * Px, e = V + s * Py, u = (cx + q * a - im.x) / k - 0.5, v = (cy + q * e - im.y) / k - 0.5; if (!(u > 1 && v > 1 && u < w - 3 && v < h - 3)) { val[i] = NaN; continue; }
      const xi = u | 0, yi = v | 0, fx = u - xi, fy = v - yi, j2 = yi * w + xi, i0 = d[j2], i1 = d[j2 + 1], i2 = d[j2 + w], i3 = d[j2 + w + 1]; val[i] = ((i0 * (1 - fx) + i1 * fx) * (1 - fy) + (i2 * (1 - fx) + i3 * fx) * fy - be) / ga; if (!jz) continue;
      const gx = ((i1 - i0) * (1 - fy) + (i3 - i2) * fy) / k, gy = ((i2 - i0) * (1 - fx) + (i3 - i1) * fx) / k, qx = m.Q[i * 3], qy = m.Q[i * 3 + 1], qz = m.Q[i * 3 + 2], dx = R[0][0] * qx + R[0][1] * qy + R[0][2] * qz, dy = R[1][0] * qx + R[1][1] * qy + R[1][2] * qz, dz = R[2][0] * qx + R[2][1] * qy + R[2][2] * qz, y = q * q * hz * dz;
      jz[i] = (gx * (q * s * dx - y * a) + gy * (q * s * dy - y * e)) / ga;
    }
  }
  /** Curte la referencia con tus propios fotogramas: corrige el relieve de la cara (al mover la cabeza se ve desde varios lados), promedia el ruido y calla los píxeles que bailan. `L`: [{z, p}]. */
  function curte(si, L, vueltas = 3) {
    // de entrada solo con los rasgos gordos de una imagen; con eso ya se puede promediar, y en la media se escogen los píxeles finos
    let ref = { n: [null, null, elige(si[2], 420)] }, P = L.map((f) => afina(f.z, ref, f.p)); if (P.filter((p) => p.piel).length < 8) return { ref: null };
    ref = { n: si.map((o, q) => elige(promedia(o, L, P, q), [1000, 600, 320][q])) };
    for (let vu = 0; vu < vueltas; vu++) {
      P = L.map((f, i) => afina(f.z, ref, f.p, P[i].piel ? P[i] : null));
      for (const q of [0, 1, 2]) {
        const m = ref.n[q], n = m.n, val = new Float32Array(n), jz = new Float32Array(n), nu = new Float64Array(m.nc), de = new Float64Array(m.nc), a0 = new Float64Array(n), a1 = new Float64Array(n), a2 = new Float64Array(n), aj = new Float64Array(n); let vi = 0;
        P.forEach((p, k) => { if (!p.piel) return; vi++; mira(L[k].z.n[q], m, p, val, jz); const c2 = 1 / (2.5 * p.sg[q]) ** 2; for (let i = 0; i < n; i++) { if (val[i] !== val[i]) continue; const e = m.I[i] - val[i], w = 1 / (1 + e * e * c2), wi = w * m.W[i]; nu[m.C[i]] += wi * jz[i] * e; de[m.C[i]] += wi * jz[i] * jz[i]; a0[i] += w; a1[i] += w * val[i]; a2[i] += w * val[i] * val[i]; aj[i] += w * jz[i]; } }); if (vi < 8) return { ref };
        const sg = med(P.filter((p) => p.piel).map((p) => p.sg[q])), l0 = sg * sg * 4 / 9, l1 = l0 * 6; let dz = new Float64Array(m.nc); for (let it = 0; it < 12; it++) dz = dz.map((_, c) => { let a = nu[c], b = de[c] + l0; for (const v of m.veci[c]) { a += l1 * dz[v]; b += l1; } return a / b; });
        // un relieve inclinado o más hondo no se distingue de un giro: esa parte se queda como estaba
        const A = [0, 1, 2, 3].map(() => [0, 0, 0, 0]), B = [0, 0, 0, 0], fi = (i) => [1, m.X[i] / 50, m.Y[i] / 50, m.Z[i] / 25]; for (let i = 0; i < n; i++) { const g = fi(i), v = dz[m.C[i]]; for (let r = 0; r < 4; r++) { B[r] += g[r] * v; for (let c = 0; c < 4; c++) A[r][c] += g[r] * g[c]; } } for (let r = 0; r < 4; r++) A[r][r] += 1; const x = resuelve(A, B).map((r) => r[0]), va = new Float32Array(n);
        for (let i = 0; i < n; i++) { const g = fi(i), v = dz[m.C[i]] - g.reduce((s2, u, r) => s2 + u * x[r], 0); m.X[i] += v * m.Q[i * 3]; m.Y[i] += v * m.Q[i * 3 + 1]; m.Z[i] += v * m.Q[i * 3 + 2]; m.d[i] += v; const w = a0[i] || 1, me = a1[i] / w; va[i] = a0[i] < vi * 0.3 ? 1e3 : Math.max(0, a2[i] / w - me * me); if (a0[i] > 3) m.I[i] = me + v * aj[i] / w; }
        const mv = med(va) + 1e-4; for (let i = 0; i < n; i++) m.W[i] = lim(1.5 / (va[i] / mv + 0.5), 0.02, 2);
      }
    }
    return { ref };
  }

  /** Lleva el relieve corregido a la malla entera, para que sirva con cualquier otra luz. */
  function relieve(pl, ref) { const m = ref.n[1], A = pl.A; if (!m.d) return; for (let k = 0; k < 468; k++) { let a = 0, b = 0.6; for (let i = 0; i < m.n; i++) { const e = Math.exp(-((m.X[i] - A[k * 3]) ** 2 + (m.Y[i] - A[k * 3 + 1]) ** 2) / 98); if (e < 0.02) continue; a += e * m.d[i]; b += e; } A[k * 3 + 2] += a / b; } }

  /* ── de un fotograma a lo que se aprende ── */
  /** `rec(x, y, w, h)` → recorte de la imagen completa (ImageData) o null. Devuelve los ojos medidos y la cabeza. */
  function mide(m, W, H, rec, pl, est = {}, z = null, ref = null) {
    let p = pl ? postura(pl.T, rigidos(m, W, H), W, H) : null; if (p && z && ref) p = afina(z, ref, p); return conCabeza(m, W, H, rec, pl, p, est);
  }
  function conCabeza(m, W, H, rec, pl, p, est = {}) {
    const P = (k) => [m[k * 3] * W, m[k * 3 + 1] * H];
    const ojos = OJOS.map((o, i) => {
      const c = P(o.c), rs = o.r.map(P), r = rs.reduce((s, q) => s + Math.hypot(q[0] - c[0], q[1] - c[1]), 0) / 4, a = P(o.a), b = P(o.b), l = Math.hypot(a[0] - b[0], a[1] - b[1]), sup = o.sup.map(P), inf = o.inf.map(P), ab = Math.hypot(sup[4][0] - inf[4][0], sup[4][1] - inf[4][1]) / l, e = p ? lleva(p, pl.E[i]) : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0, 1], w = Math.ceil(l * 0.75) * 2, h = Math.ceil(l * 0.48) * 2, x = Math.round((a[0] + b[0]) / 2 - w / 2), y = Math.round((a[1] + b[1]) / 2 - h / 2);
      const im = rec && x >= 0 && y >= 0 && x + w <= W && y + h <= H ? rec(x, y, w, h, i) : null, q = im ? iris({ x, y, w, h, d: im.data || im.d || im }, { cx: c[0], cy: c[1], r: p ? p.s * e[3] * pl.ri : r, fijo: !!p, sup, inf, ex: p ? e[0] : undefined, ey: p ? e[1] : undefined }, est[i] || {}) : { ok: false };
      return { x: q.ok ? q.x : c[0], y: q.ok ? q.y : c[1], r: q.ok ? q.r : r, fino: !!q.ok, sx: q.ok ? q.sx : r * 0.09, sy: q.ok ? q.sy : r * 0.12, cnr: q.cnr || 0, w: q.w, ab, e, se: p ? p.s * e[3] : 1 };
    }); return { p, ojos, W, H };
  }
  /** Todo lo que se aprende de una tanda de calibración: plantilla, piel y medidas. `l`: [{m, W, H, rec, z}] → {pl, ref, M: [medidas]}. Con `ya`, la plantilla de antes: misma cara con otra luz. */
  function conoce(l, tri, ya = null) {
    const pre = l.map((f) => { const M = mide(f.m, f.W, f.H, f.rec, null); return { m: f.m, W: f.W, H: f.H, radios: M.ojos.filter((o, i) => centrado(o, f.m, f.W, i)).map((o) => o.r) }; }), pl = ya || plantilla(pre); let P = pre.map((f) => postura(pl.T, rigidos(f.m, f.W, f.H), f.W, f.H)), ref = null;
    const con = l.map((f, i) => i).filter((i) => l[i].z), cada = Math.max(1, con.length / 48), sub = con.filter((_, k) => !k || Math.floor(k / cada) !== Math.floor((k - 1) / cada));
    if (tri && con.length > 8) {
      const md = [[0, 2], [1, 2], [0, 1]].map(([a, b]) => med(P.map((p) => p.R[a][b]))), pe = con.map((i) => Math.hypot(P[i].R[0][2] - md[0], P[i].R[1][2] - md[1], P[i].R[0][1] - md[2])), b = con[pe.indexOf(Math.min(...pe))], c = curte(l[b].z.n.map((im) => sitios(im, P[b], pl, tri)), sub.map((i) => ({ z: l[i].z, p: P[i] })));
      if (c.ref) { const Q = P.map((p, i) => (l[i].z ? afina(l[i].z, c.ref, p) : p)); if (Q.filter((p) => p.piel).length > l.length * 0.6) { ref = c.ref; ref.nivel = med(Q.filter((p) => p.piel).map((p) => p.piel)); P = Q; if (!ya) { relieve(pl, ref); centros(pl, pre, P); } } }
    }
    return { pl, ref, M: l.map((f, i) => conCabeza(f.m, f.W, f.H, f.rec, pl, P[i])) };
  }
  /** La física: por dónde corta la pantalla la línea que sale del ojo. Cada columna es algo que puede variar de una persona o un portátil a otro. */
  function base(M, i) {
    const { p } = M, o = M.ojos[i], f = p.f, D = f / o.se, cx = (o.e[0] - p.cx) / o.se, cy = (o.e[1] - p.cy) / o.se, dx = (o.x - p.cx) / f, dy = (o.y - p.cy) / f, dd = dx * dx + dy * dy + 1, dc = dx * cx + dy * cy + D;
    const l = (dc - Math.sqrt(Math.max(0, dc * dc - dd * (cx * cx + cy * cy + D * D - RHO * RHO)))) / dd, gz = Math.max(0.5, (D - l) / RHO), tx = (l * dx - cx) / RHO / gz, ty = (l * dy - cy) / RHO / gz, z = D / 5.5, g2 = Math.min(0.7, tx * tx + ty * ty);
    return [[cx + D * tx, 1, z * (1 + tx * tx), z * p.R[0][2], z * p.R[0][1], cx, D * tx * g2, D * ty], [cy + D * ty, 1, z * (1 + ty * ty), z * p.R[1][2], z * p.R[1][0], cy, D * ty * g2, D * tx, z * (o.ab - 0.3)]];
  }
  /** Lo que se supone antes de mirar a nadie (media) y cuánto puede apartarse (margen). `v`: ventana {w, h, cx, cy, mm}: cx, cy es dónde cae la cámara, en píxeles de la página, y mm lo que mide un píxel. */
  function previo(v, esp) { const m = 1 / v.mm; return [{ w: [-m * esp, v.cx, 0, 0, 0, 0, 0, 0], t: [m * 0.35, v.w * 0.08, m * 0.7, m * 4, m * 2, m * 0.25, m * 0.4, m * 0.1] }, { w: [m, v.cy, 0, 0, 0, 0, 0, 0, 0], t: [m * 0.1, v.h * 0.16, m * 0.9, m * 4, m * 2, m * 0.25, m * 0.4, m * 0.1, m * 0.3] }]; }
  /** Mínimos cuadrados con esa suposición dentro: cuantos menos datos o peores, más manda la física. */
  function ajusta(F, y, q, pr, la) { const n = pr.w.length, A = Array.from({ length: n }, () => Array(n).fill(0)), B = Array(n).fill(0); for (let i = 0; i < F.length; i++) { const f = F[i], e = y[i] - f.reduce((s, v, k) => s + v * pr.w[k], 0); for (let a = 0; a < n; a++) { B[a] += q[i] * f[a] * e; for (let b = a; b < n; b++) A[a][b] += q[i] * f[a] * f[b]; } } for (let a = 0; a < n; a++) { for (let b = 0; b < a; b++) A[a][b] = A[b][a]; A[a][a] += la / (pr.t[a] * pr.t[a]); } const x = resuelve(A, B); return pr.w.map((v, i) => v + x[i][0]); }
  const punto = (f, w) => f.reduce((s, v, i) => s + v * w[i], 0);
  /** Cuánto baila en la pantalla (px) lo que mide un ojo: el error del borde del iris y el de la cabeza, llevados a esa distancia. */
  function duda(M, i, c, mm) { const o = M.ojos[i], du = M.p.dud ? M.p.dud[c] : 0.9, e = Math.hypot(c ? o.sy : o.sx, du) / (o.se * RHO) * (M.p.f / o.se) / mm; return 20 * 20 + e * e * (o.fino ? 1 : 2.5); }
  /** Aprende tu mirada. `mu`: [{M, p: [x, y] en píxeles, g: grupo}]; el grupo 'cab' es el de mover la cabeza mirando a un punto fijo. Quita lo que no cuadra, y elige cuánto fiarse de la física dejando fuera cada punto por turnos. */
  function aprende(mu, v) { const a = aprendeCon(mu, v, 1); if (a.cruzado < v.w * 0.16) return a; const b = aprendeCon(mu, v, -1); return b.cruzado < a.cruzado * 0.6 ? b : a; }   // hay cámaras que ya dan la imagen en espejo
  function aprendeCon(mu, v, esp) {
    const pr = previo(v, esp), nc = mu.filter((s) => s.g === 'cab').length; let k = 0; const S = mu.map((s) => ({ ...s, g: s.g === 'cab' ? 'cab' + Math.floor(5 * k++ / nc) : s.g, f: [base(s.M, 0), base(s.M, 1)] })), gs = [...new Set(S.map((s) => s.g))], cu = {}; S.forEach((s) => { cu[s.g] = (cu[s.g] || 0) + 1; });
    // seis fotogramas mirando al mismo sitio no son seis pruebas distintas; seis posturas de cabeza, casi
    const peso = S.map((s) => [0, 1].map((i) => [0, 1].map((c) => (s.g.startsWith('cab') ? 0.6 : Math.min(1, 3 / cu[s.g])) / duda(s.M, i, c, v.mm)))), ids = S.map((_, i) => i); let er = [[1, 1], [1, 1]];
    const q0 = S.map(() => 1), pw = [0, 1].map(() => [pr[0].w, pr[1].w]), abre = (s) => Math.min(s.M.ojos[0].ab, s.M.ojos[1].ab), aparte = []; gs.forEach((g) => { const l = ids.filter((i) => S[i].g === g), u = l.map((i) => [0, 1].map((c) => (punto(S[i].f[0][c], pw[0][c]) + punto(S[i].f[1][c], pw[1][c])) / 2)), c = [med(u.map((a) => a[0])), med(u.map((a) => a[1]))], ab = med(l.map((i) => abre(S[i]))); l.forEach((i, k2) => { aparte.push([i, g.startsWith('cab') ? 0 : Math.hypot(u[k2][0] - c[0], u[k2][1] - c[1])]); if (abre(S[i]) < ab * 0.72) q0[i] = 0; }); });
    const nor = Math.max(v.w * 0.03, med(aparte.map((a) => a[1]).filter(Boolean)) * 4); aparte.forEach(([i, a]) => { if (a > nor) q0[i] = 0; }); let q = [...q0];
    const da = (w, s, i, c) => punto(s.f[i][c], w[i][c]), une = (w, j2) => [0, 1].map((c) => { let a = 0, b = 0; for (const i of [0, 1]) { const z = peso[j2][i][c] / er[i][c]; a += z * da(w, S[j2], i, c); b += z; } return a / b; }), falla = (w, j2) => { const u = une(w, j2); return [u[0] - S[j2].p[0], u[1] - S[j2].p[1]]; };
    const uno = (ix, la, i, c, p) => ajusta(ix.map((n) => S[n].f[i][c]), ix.map((n) => S[n].p[c]), ix.map((n) => q[n] * peso[n][i][c]), p, la);
    // en horizontal el iris se ve entero y se sabe bien cuánto se mueve la mirada por cada milímetro; en vertical los párpados lo tapan, así que parte de ahí
    const todo = (ix, la) => { const X = [0, 1].map((i) => uno(ix, la, i, 0, pr[0])), k = X.map((w) => 1 / er[X.indexOf(w)][0]), g = Math.abs(X[0][0] * k[0] + X[1][0] * k[1]) / (k[0] + k[1]), py = { t: pr[1].t, w: [g, ...pr[1].w.slice(1)] }; return [0, 1].map((i) => [X[i], uno(ix, la, i, 1, py)]); };
    // lo que falla un grupo que no se ha visto: en un punto, el error medio; moviendo la cabeza, lo que se pasea
    const grupo = (g, d) => (g.startsWith('cab') ? med(d.map((r) => Math.hypot(...r))) : Math.hypot(med(d.map((r) => r[0])), med(d.map((r) => r[1])))), porG = {}, fuera = (la) => { let e = 0, n = 0; for (const g of gs) { const d0 = ids.filter((i) => S[i].g === g && q[i] > 0.1); if (!d0.length) continue; const w = todo(ids.filter((i) => S[i].g !== g), la); porG[g] = grupo(g, d0.map((i) => falla(w, i))); e += porG[g]; n++; } return e / (n || 1); };
    let w = null, la = 3, me = Infinity;
    for (let vu = 0; vu < 3; vu++) {
      me = Infinity; for (const l of [3, 1, 0.35]) { const e = fuera(l); if (e < me * 0.93) { me = e; la = l; } } w = todo(ids, la);
      const re = ids.map((i) => Math.hypot(...falla(w, i))), mm = Math.max(14, med(re)); q = re.map((r, i) => (r > mm * 5 ? 0 : q0[i] / (1 + (r / (2.5 * mm)) ** 2))); er = [0, 1].map((i) => [0, 1].map((c) => { const l = ids.filter((n) => q[n] > 0.1).map((n) => (da(w, S[n], i, c) - S[n].p[c]) ** 2 * duda(S[n].M, i, c, v.mm) ** -1); return lim(med(l) / 0.45, 0.4, 12); }));
    }
    w = todo(ids, la); fuera(la); const mod = { w, er, v, la, cruzado: me };
    // los puntos que no cuadran con los demás (un despiste, un reflejo): se pueden volver a mirar
    const pg = gs.filter((g) => !g.startsWith('cab')), mg = med(pg.map((g) => porG[g] || 0)); mod.flojos = pg.filter((g) => porG[g] === undefined || porG[g] > Math.max(v.w * 0.05, mg * 2.2) || ids.filter((i) => S[i].g === g && q[i] > 0.3).length < 4).sort((a, b) => (porG[b] || 1e9) - (porG[a] || 1e9)).slice(0, 3);
    // lo que la física no explica (gafas, un ojo algo caído…): una corrección suave por zonas, y solo si dejando puntos fuera mejora
    const no = gs.filter((g) => !g.startsWith('cab')).map((g) => { const l = ids.filter((i) => S[i].g === g && q[i] > 0.1); if (!l.length) return null; const d = l.map((i) => falla(w, i)), e = [med(d.map((r) => r[0])), med(d.map((r) => r[1]))]; return { p: [S[l[0]].p[0] + e[0], S[l[0]].p[1] + e[1]], d: [-e[0], -e[1]] }; }).filter(Boolean); let ze = no.reduce((s, z) => s + Math.hypot(...z.d), 0) / (no.length || 1), mk = null;
    for (const c of [3, 1, 0.3]) { let e = 0; no.forEach((z, n) => { const u = zona(no.filter((_, i) => i !== n), c, v.w * 0.3, z.p); e += Math.hypot(z.d[0] - u[0], z.d[1] - u[1]); }); e /= no.length || 1; if (e < ze * 0.88) { ze = e; mk = c; } } if (mk) mod.zo = { no, k: mk, l: v.w * 0.3 };
    return mod;
  }
  function zona(no, k, l, p) { let a = 0, b = 0, s = k; for (const z of no) { const e = (z.q === undefined ? 1 : z.q) * Math.exp(-((p[0] - z.p[0]) ** 2 + (p[1] - z.p[1]) ** 2) / (2 * l * l)); a += e * z.d[0]; b += e * z.d[1]; s += e; } return [a / s, b / s]; }
  /** Dónde miras, en píxeles de la página, y con cuánta duda. */
  function predice(mod, M) {
    const f = [base(M, 0), base(M, 1)], o = [0, 0], s = [0, 0]; let dis = 0; for (const c of [0, 1]) { let a = 0, b = 0; const u = []; for (const i of [0, 1]) { const k = 1 / (duda(M, i, c, mod.v.mm) * mod.er[i][c]), y = punto(f[i][c], mod.w[i][c]); u.push(y); a += k * y; b += k; } o[c] = a / b; s[c] = 1 / Math.sqrt(b); dis = Math.max(dis, Math.abs(u[0] - u[1])); }
    if (mod.zo) { const d = zona(mod.zo.no, mod.zo.k, mod.zo.l, o); o[0] += d[0]; o[1] += d[1]; } if (mod.uso && mod.uso.length) { const d = zona(mod.uso, 1.2, mod.v.w * 0.22, o); o[0] += d[0]; o[1] += d[1]; } return { x: o[0], y: o[1], sx: s[0], sy: s[1], dis };
  }
  /** Aprender sin molestar: cuando pulsas algo con el ratón, casi siempre lo estás mirando. Solo cuenta si ya andaba cerca. */
  function deUso(mod, visto, real, tope = 170, fe = 0.7) { const d = [real[0] - visto[0], real[1] - visto[1]]; if (Math.hypot(...d) > tope) return false; mod.uso = [...(mod.uso || []).map((z) => ({ ...z, q: z.q * 0.96 })), { p: [...visto], d, q: fe }].filter((z) => z.q > 0.12).slice(-24); return true; }
  /** Otra luz u otra silla: con tres o cuatro puntos se corrige lo aprendido (desplazamiento y tamaño, cada ojo por su lado) sin empezar de cero. El ojo que quede en sombra pesa menos. */
  function retoca(mod, mu) {
    const gs = [...new Set(mu.map((s) => s.g))], n = gs.length; if (!n) return mod; const er = [[1, 1], [1, 1]];
    const w = mod.w.map((ojo, i) => ojo.map((w0, c) => {
      const tam = (c ? mod.v.h : mod.v.w) * 0.35, l = gs.map((k) => { const m = mu.filter((s) => s.g === k), u = m.map((s) => punto(base(s.M, i)[c], w0)), e = med(u); return { p: e, t: m[0].p[c], b: med(u.map((v) => Math.abs(v - e))) }; }), mp = l.reduce((s, a) => s + a.p, 0) / n, mt = l.reduce((s, a) => s + a.t, 0) / n; let a = tam * tam * 0.5, b = a; l.forEach((z) => { a += (z.p - mp) * (z.t - mt); b += (z.p - mp) ** 2; }); const k = lim(a / b, 0.75, 1.33), o = mt - k * mp, r = med(l.map((z) => Math.abs(z.p * k + o - z.t) + z.b * 0.5));
      er[i][c] = lim(mod.er[i][c] * 0.3 + 0.7 * (r / 22) ** 2, 0.4, 40); return w0.map((v, q) => v * k + (q === 1 ? o : 0));
    }));
    return { ...mod, uso: [], zo: null, w, er };
  }
  /** Misma cara, otra luz: vuelve a aprender la piel con unos pocos fotogramas y recoloca lo aprendido. `l`: como en conoce, y cada uno con p (a dónde miraba) y g. */
  function adapta(mod, pl, l, tri) { const k = conoce(l, tri, pl); return { ref: k.ref, mod: retoca(mod, l.map((f, i) => ({ M: k.M[i], p: f.p, g: f.g }))) }; }

  /* ── 4 · quieto promedia, al saltar no espera ── */
  function fijaciones({ memoria = 26, salto = 3.2, suelo = 34 } = {}) {
    let x = null, y = 0, n = 0, fu = [], t0 = 0, sg = suelo; return { cero() { x = null; n = 0; fu = []; }, fijo: () => n, paso(q, t) {
      const s = Math.max(suelo * 0.5, Math.hypot(q.sx || 20, q.sy || 20)); if (x === null || t - t0 > 400) { x = q.x; y = q.y; n = 1; fu = []; sg = s; } t0 = t; const d = Math.hypot(q.x - x, q.y - y), lim2 = Math.max(suelo, salto * Math.sqrt(sg * sg / Math.min(n, 6) + s * s * 0.5));
      if (d > lim2) { fu.push([q.x, q.y]); const u = fu[fu.length - 1], a = fu.length > 1 ? fu[fu.length - 2] : null; if (d > lim2 * 3 || (a && Math.hypot(u[0] - a[0], u[1] - a[1]) < lim2)) { const l = a && Math.hypot(u[0] - a[0], u[1] - a[1]) < lim2 ? [a, u] : [u]; x = l.reduce((z, p) => z + p[0], 0) / l.length; y = l.reduce((z, p) => z + p[1], 0) / l.length; n = l.length; fu = []; } else if (fu.length > 3) { x = u[0]; y = u[1]; n = 1; fu = []; } } else { fu = []; n = Math.min(memoria, n + 1); x += (q.x - x) / n; y += (q.y - y) / n; sg += (s - sg) * 0.1; } return { x, y, n };
    } };
  }

  /* ── 5 · la luz ── */
  /** Cómo está iluminada la cara: claridad, de qué lado viene, contraste, ruido y distancia. `im`: miniatura de la cara {w, h, d}. */
  function luz(im, M, lejos = 0) {
    const { w, h, d } = im, H = new Uint32Array(256), sa = Math.max(1, Math.round(w / 90)); let a = 0, b = 0, r = 0, z = 0, c = 0; for (let y = 0; y < h; y += sa) for (let x = 0; x < w; x += sa) { const i = (y * w + x) * 4, v = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; H[v]++; if (x < w / 2) a += v; else b += v; r += d[i]; z += d[i + 2]; c++; }
    const corte = (q) => { let s = 0, i = 0; while ((s += H[i]) < c * q && i < 255) i++; return i; }, m = (a + b) / c; return { m: +Math.log2(m + 4).toFixed(3), lado: +((a - b) / (a + b + 1)).toFixed(3), con: +((corte(0.9) - corte(0.1)) / (m + 8)).toFixed(3), tono: +(Math.log2((r + c) / (z + c))).toFixed(3), cnr: M ? +(Math.min(M.ojos[0].cnr, M.ojos[1].cnr)).toFixed(1) : 0, z: Math.round(lejos), W: M ? M.W : 0 };
  }
  const lejania = (m, W, H) => FOCO * W * CANTOS / Math.max(1, Math.hypot((m[99] - m[789]) * W, (m[100] - m[790]) * H, (m[101] - m[791]) * W));
  /** Cuánto se parecen dos luces: 0 es igual; a partir de 1 conviene repasar la calibración. */
  const difiere = (a, b) => (!a || !b ? 9 : Math.sqrt(((a.m - b.m) / 1.1) ** 2 + ((a.lado - b.lado) / 0.22) ** 2 + ((a.con - b.con) / 0.7) ** 2 + ((a.tono - b.tono) / 0.9) ** 2 + ((a.z - b.z) / 170) ** 2) + (a.W !== b.W ? 1 : 0));
  /** Qué estorba ahora mismo y qué se puede hacer. `i`: lo que cuenta el hilo de cada imagen {finos, cnr, luz}. Devuelve [{k, n: 0 bien · 1 regular · 2 mal, t, q}]. */
  function consejos(i) {
    const l = i && i.luz; if (!l) return []; const cl = 2 ** l.m, px = l.W ? 5.9 * FOCO * l.W / Math.max(200, l.z) : 0, o = [];
    o.push({ k: 'luz', t: 'Luz en la cara', n: cl < 42 ? 2 : cl < 75 ? 1 : cl > 232 ? 1 : 0, q: cl < 42 ? 'Hay muy poca. Enciende una lámpara delante de ti o la luz de pantalla.' : cl < 75 ? 'Algo justa. Si puedes, acerca una luz por delante.' : cl > 232 ? 'Demasiada: la cara sale quemada.' : 'Bien.' });
    o.push({ k: 'lado', t: 'De dónde viene', n: Math.abs(l.lado) > 0.42 ? 2 : Math.abs(l.lado) > 0.24 ? 1 : 0, q: Math.abs(l.lado) > 0.24 ? 'Te da de lado y media cara queda en sombra. Gírate un poco hacia la ventana.' : 'De frente, bien.' });
    o.push({ k: 'lejos', t: 'Distancia', n: l.z > 850 || l.z < 280 ? 2 : l.z > 680 || l.z < 360 ? 1 : 0, q: `Unos ${Math.round(l.z / 50) * 5} cm.${l.z > 680 ? ' Acércate un poco.' : l.z < 360 ? ' Aléjate un poco.' : ' Bien.'}` });
    o.push({ k: 'iris', t: 'Tus ojos en la cámara', n: px < 5 || i.cnr < 3 ? 2 : px < 8 || i.cnr < 5.5 || !(i.finos[0] && i.finos[1]) ? 1 : 0, q: px < 8 ? 'Se ven pequeños: acércate.' : !(i.finos[0] && i.finos[1]) ? 'A uno no lo veo bien: puede ser un reflejo en las gafas o el flequillo.' : i.cnr < 5.5 ? 'El borde del iris se distingue poco: más luz ayuda.' : 'Nítidos.' }); return o;
  }

  /* ── en un hilo aparte ── */
  /** Un fotograma listo para medir: los dos ojos en color y la cara en grises. `im`: recorte {w, h, d} que empieza en (x0, y0) de la imagen de W×H. */
  function fotograma(im, x0, y0, m, W, H) {
    const { w, h, d } = im, g = new Uint8Array(w * h); for (let i = 0, k = 0; i < g.length; i++, k += 4) g[i] = (d[k] * 77 + d[k + 1] * 150 + d[k + 2] * 29) >> 8;
    const copia = (x, y, a, b) => { x -= x0; y -= y0; if (x < 0 || y < 0 || x + a > w || y + b > h) return null; const o = new Uint8ClampedArray(a * b * 4); for (let f = 0; f < b; f++) { const q = ((y + f) * w + x) * 4; o.set(d.subarray(q, q + a * 4), f * a * 4); } return { data: o }; };
    const ojos = OJOS.map((o) => { const ax = m[o.a * 3] * W, ay = m[o.a * 3 + 1] * H, bx = m[o.b * 3] * W, by = m[o.b * 3 + 1] * H, l = Math.hypot(ax - bx, ay - by), a = Math.ceil(l * 0.75) * 2, b = Math.ceil(l * 0.48) * 2; return copia(Math.round((ax + bx) / 2 - a / 2), Math.round((ay + by) / 2 - b / 2), a, b); }); return { m, W, H, rec: (x, y, a, b, i) => ojos[i], z: piel(g, w, h, x0, y0) };
  }
  const RED = { I: 1e3, X: 100, Y: 100, Z: 100, W: 100 };
  /** Lo aprendido, en números sueltos para guardarlo. Sin `todo`, la piel no va: se vuelve a aprender en el repaso de cuatro puntos. */
  const empaca = (E, todo) => ({ k: E.k, pl: { ...E.pl, A: Array.from(E.pl.A, (v) => Math.round(v * 100) / 100) }, amb: E.amb.map((a) => ({ mod: { ...a.mod, uso: [] }, luz: a.luz, ref: todo && a.ref ? { nivel: a.ref.nivel, n: a.ref.n.map((m) => ({ n: m.n, ...Object.fromEntries(Object.entries(RED).map(([c, f]) => [c, Array.from(m[c], (v) => Math.round(v * f))])) })) } : null })) });
  const desempaca = (e) => ({ k: e.k, pl: { ...e.pl, A: Float32Array.from(e.pl.A) }, amb: e.amb.map((a) => ({ ...a, ref: a.ref && { nivel: a.ref.nivel, n: a.ref.n.map((m) => ({ n: m.n, ...Object.fromEntries(Object.entries(RED).map(([c, f]) => [c, Float32Array.from(m[c], (v) => v / f)])) })) } })) });
  /** Las cabezas en vivo: se parte del fotograma anterior, y si no encaja, de los puntos. */
  function cabeza(f, pl, ref, ant) { const p0 = postura(pl.T, rigidos(f.m, f.W, f.H), f.W, f.H); if (!ref) return p0; const cerca = ant && ant.piel && Math.hypot(ant.t[0] - p0.t[0], ant.t[1] - p0.t[1]) < p0.s * 14, a = afina(f.z, ref, p0, cerca ? { ...ant, seguido: true } : null); if (!cerca || a.piel > (ref.nivel || 0.8) * 0.85) return a; const b = afina(f.z, ref, p0); return b.piel > a.piel ? b : a; }
  const media = (l) => { const o = {}; Object.keys(l[0]).forEach((k) => { o[k] = med(l.map((q) => q[k])); }); return o; };
  function taller(yo) {
    let tri = null, E = null, lote = [], ant = null, lz = null, x2 = null, tl = 0, lu = null, otra = 0, rep = null;
    const pixeles = (e) => { if (e.px) return { w: e.w, h: e.h, d: e.px }; const { width: w, height: h } = e.bmp; if (!lz || lz.width !== w || lz.height !== h) { lz = new OffscreenCanvas(w, h); x2 = lz.getContext('2d', { willReadFrequently: true }); } x2.drawImage(e.bmp, 0, 0); e.bmp.close(); return { w, h, d: x2.getImageData(0, 0, w, h).data }; };
    /** Si ya conozco esta luz, uso lo que aprendí con ella. */
    const ambiente = () => { const l = E.amb.map((a) => difiere(a.luz, lu)), b = l.indexOf(Math.min(...l)); if (b !== E.k && l[b] < l[E.k] * 0.6) { if (++otra > 2) { E.k = b; ant = null; otra = 0; } } else otra = 0; return +l[E.k].toFixed(2); };
    const HACE = {
      ini(e) { tri = e.tri; return { ok: true }; }, empieza() { lote = []; rep = null; return { ok: true }; }, olvida() { E = null; ant = null; rep = null; return { ok: true }; },
      ve(e) {
        const im = pixeles(e), f = fotograma(im, e.x, e.y, e.m, e.W, e.H), a = E && E.amb[E.k]; let M, q = null, dif = null;
        if (a) { const p = cabeza(f, E.pl, a.ref, ant); ant = p; M = conCabeza(f.m, f.W, f.H, f.rec, E.pl, p); if (M.ojos[0].fino || M.ojos[1].fino) { q = predice(a.mod, M); if (a.ref && !p.piel) { q.sx *= 2.5; q.sy *= 2.5; } } } else M = mide(f.m, f.W, f.H, f.rec, null);
        if (performance.now() - tl > 400 || e.guarda) { tl = performance.now(); const n = luz(im, M, lejania(f.m, f.W, f.H)); lu = lu && !e.guarda ? Object.fromEntries(Object.keys(n).map((k) => [k, lu[k] * 0.6 + n[k] * 0.4])) : n; lu.W = e.W; if (a) dif = ambiente(); }
        if (e.guarda) lote.push(rep ? { M, ...e.guarda, luz: lu } : { ...f, ...e.guarda, luz: lu }); return { q, dif, n: lote.length, inf: { finos: M.ojos.map((o) => o.fino), cnr: Math.min(M.ojos[0].cnr, M.ojos[1].cnr), piel: M.p ? M.p.piel || 0 : null, luz: lu, amb: E ? E.k : -1 } };
      },
      aprende(e) { if (lote.length < 25) return { ok: false }; const t = performance.now(), k = conoce(lote, tri), mod = aprende(lote.map((f, i) => ({ M: k.M[i], p: f.p, g: f.g })), e.v); E = { k: 0, pl: k.pl, amb: [{ ref: k.ref, mod, luz: media(lote.map((f) => f.luz)) }] }; rep = lote.map((f, i) => ({ M: k.M[i], p: f.p, g: f.g, luz: f.luz })); lote = []; ant = null; lu = null; return { ok: true, cruzado: mod.cruzado, flojos: mod.flojos, piel: !!k.ref, ms: performance.now() - t }; },
      /** Segunda vuelta a los puntos flojos: sus medidas nuevas sustituyen a las de antes. */
      rehaz(e) { if (!E || !rep) return { ok: false }; const gs = new Set(lote.map((f) => f.g)), l = [...rep.filter((f) => !gs.has(f.g)), ...lote], mod = aprende(l, e.v); lote = []; rep = null; ant = null; if (mod.cruzado < E.amb[E.k].mod.cruzado * 1.05) E.amb[E.k].mod = mod; return { ok: true, cruzado: mod.cruzado, flojos: mod.flojos }; },
      adapta() { if (!E || lote.length < 9) return { ok: false }; const base2 = E.amb[E.k], a = adapta(base2.mod, E.pl, lote, tri), n = { ref: a.ref, mod: a.mod, luz: media(lote.map((f) => f.luz)) }, igual = E.amb.findIndex((q) => !q.ref || difiere(q.luz, n.luz) < 0.5); if (igual >= 0) E.amb[igual] = n; else { E.amb.push(n); if (E.amb.length > 4) E.amb.shift(); } E.k = E.amb.indexOf(n); lote = []; ant = null; lu = null; return { ok: true, piel: !!a.ref, luces: E.amb.length }; },
      uso(e) { return { ok: !!E && deUso(E.amb[E.k].mod, e.visto, e.real, e.tope || 170, e.fe || 0.7) }; }, saca(e) { return { E: E && empaca(E, e.todo) }; }, pon(e) { E = desempaca(e.E); ant = null; lu = null; return { ok: true, piel: E.amb.some((a) => a.ref) }; }
    };
    yo.onmessage = (ev) => { const e = ev.data; let o; try { o = HACE[e.t](e); } catch (x) { o = { error: String(x && x.message || x) }; } yo.postMessage({ ...o, id: e.id }); };
  }
  /** Lado de la página: manda el recorte de la cara al hilo y espera la respuesta. Si aún está ocupado, ese fotograma se salta. */
  function hilo() {
    const w = new Worker('/lab/mirafina.js'), cola = new Map(); let n = 0, ocupado = false; w.onmessage = (e) => { const r = cola.get(e.data.id); cola.delete(e.data.id); if (r) r(e.data); }; w.onerror = () => { cola.forEach((r) => r({ error: 'hilo' })); cola.clear(); };
    const pide = (o, tr = []) => new Promise((r) => { cola.set(++n, r); w.postMessage({ ...o, id: n }, tr); });
    return {
      pide, cierra() { w.terminate(); cola.forEach((r) => r({ error: 'cerrado' })); cola.clear(); }, async ve(m, foto, guarda = null) {
        if (ocupado || !foto || !foto.width) return null; ocupado = true;
        try {
          const W = foto.width, H = foto.height; let a = 1, b = 0, c = 1, e = 0; for (let i = 0; i < 468; i++) { a = Math.min(a, m[i * 3]); b = Math.max(b, m[i * 3]); c = Math.min(c, m[i * 3 + 1]); e = Math.max(e, m[i * 3 + 1]); } const an = (b - a) * W, x = Math.max(0, Math.round(a * W - an * 0.08)), y = Math.max(0, Math.round(c * H - an * 0.08)), aw = Math.min(W - x, Math.ceil(an * 0.58) * 2), ah = Math.min(H - y, Math.ceil(((e - c) * H * 0.8 + an * 0.08) / 2) * 2); if (aw < 60 || ah < 60) return null;
          const o = { t: 've', m: Float32Array.from(m), W, H, x, y, guarda }; if (window.OffscreenCanvas && window.createImageBitmap) { o.bmp = await createImageBitmap(foto, x, y, aw, ah); return await pide(o, [o.bmp]); } const q = foto.getContext('2d').getImageData(x, y, aw, ah); o.px = q.data; o.w = aw; o.h = ah; return await pide(o, [q.data.buffer]);
        } catch (x) { return null; } finally { ocupado = false; }
      },
    };
  }
  const YO = typeof window === 'undefined' ? self : window;
  YO.LumiMiraFina = { RIG, OJOS, iris, centrado, postura, piel, sitios, elige, afina, curte, rigidos, plantilla, mide, conCabeza, conoce, base, aprende, predice, deUso, retoca, adapta, fijaciones, luz, difiere, consejos, lleva, trae, fotograma, empaca, desempaca, cabeza, taller, hilo };
  if (typeof window === 'undefined') taller(self);
})();
