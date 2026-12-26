/* Spec 059 · Nariz, dedo y ojos convertidos en puntero. Cuentas puras: no tocan la cámara ni la página, y se prueban solas.
 *   nariz: el giro de la cabeza respecto a tu postura de reposo      dedo: la punta del índice; juntar pulgar e índice es pulsar
 *   ojos:  regresión con nueve puntos de calibración sobre la posición del iris dentro del ojo y la postura de la cabeza
 *   ojos + nariz: la mirada salta a la zona y la nariz afina */
(() => {
  'use strict';
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  /** Filtro «One Euro»: quieto no tiembla y rápido no se retrasa. */
  function euro(min = 1.2, beta = 0.02) { let x = null, d = 0, t0 = 0; const al = (f, dt) => { const r = 2 * Math.PI * f * dt; return r / (r + 1); }; return { paso(v, t) { if (x === null) { x = v; t0 = t; return v; } const dt = Math.max(0.001, (t - t0) / 1000); t0 = t; const dv = (v - x) / dt; d += al(1, dt) * (dv - d); x += al(min + beta * Math.abs(d), dt) * (v - x); return x; }, cero() { x = null; d = 0; } }; }
  /** Posición del iris dentro de cada ojo (sin unidades) y postura de la cabeza. */
  function rasgos(m, W, H, pose) {
    const P = (i) => [m[i * 3] * W, m[i * 3 + 1] * H], ojo = (c, a, b, ar, ab) => { const A = P(a), B = P(b), C = P(c), ex = [B[0] - A[0], B[1] - A[1]], l = Math.hypot(...ex) || 1, u = [ex[0] / l, ex[1] / l], q = [C[0] - (A[0] + B[0]) / 2, C[1] - (A[1] + B[1]) / 2], U = P(ar), D = P(ab), ap = Math.hypot(U[0] - D[0], U[1] - D[1]) / l; return [(q[0] * u[0] + q[1] * u[1]) / l, (-q[0] * u[1] + q[1] * u[0]) / l, ap]; };
    const i = ojo(468, 33, 133, 159, 145), d = ojo(473, 362, 263, 386, 374), n = P(1);
    return [(i[0] + d[0]) / 2, (i[1] + d[1]) / 2, i[0] - d[0], (i[2] + d[2]) / 2, pose.yaw, pose.pitch, pose.roll, n[0] / W - 0.5, n[1] / H - 0.5, pose.s / W];
  }
  const amplia = (f) => [...f, f[0] * f[0], f[1] * f[1], f[0] * f[1], f[0] * f[4], f[1] * f[5]];
  /** Resuelve A·x = B por Gauss con pivote. */
  function resuelve(A, B) { const n = A.length, M = A.map((r, i) => [...r, ...B[i]]); for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]]; const q = M[c][c] || 1e-9; for (let k = c; k < M[c].length; k++) M[c][k] /= q; for (let r = 0; r < n; r++) if (r !== c && M[r][c]) { const f = M[r][c]; for (let k = c; k < M[r].length; k++) M[r][k] -= f * M[c][k]; } } return M.map((r) => r.slice(n)); }
  /** Aprende rasgos → pantalla (0…1). La fuerza de la regularización se elige dejando fuera cada punto por turnos. */
  function aprende(muestras) {
    const X0 = muestras.map((s) => amplia(s.f)), n = X0[0].length, mu = Array(n).fill(0), sd = Array(n).fill(0); X0.forEach((r) => r.forEach((v, i) => { mu[i] += v / X0.length; })); X0.forEach((r) => r.forEach((v, i) => { sd[i] += (v - mu[i]) ** 2 / X0.length; })); for (let i = 0; i < n; i++) sd[i] = Math.sqrt(sd[i]) || 1;
    const Z = X0.map((r) => [1, ...r.map((v, i) => (v - mu[i]) / sd[i])]), ajusta = (ix, la) => { const k = n + 1, A = Array.from({ length: k }, () => Array(k).fill(0)), B = Array.from({ length: k }, () => [0, 0]); ix.forEach((i) => { const z = Z[i]; for (let a = 0; a < k; a++) { for (let b = 0; b < k; b++) A[a][b] += z[a] * z[b]; B[a][0] += z[a] * muestras[i].p[0]; B[a][1] += z[a] * muestras[i].p[1]; } }); for (let a = 1; a < k; a++) A[a][a] += la * ix.length; return resuelve(A, B); }, da = (w, z) => [0, 1].map((c) => z.reduce((s, v, i) => s + v * w[i][c], 0));
    const cl = muestras.map((s) => s.p.join()), un = [...new Set(cl)], todos = muestras.map((_, i) => i); let mejor = 0.01, me = Infinity; for (const la of [0.0003, 0.003, 0.02, 0.1, 0.4]) { let e = 0; for (const u of un) { const w = ajusta(todos.filter((i) => cl[i] !== u), la); todos.filter((i) => cl[i] === u).forEach((i) => { const q = da(w, Z[i]); e += Math.hypot(q[0] - muestras[i].p[0], q[1] - muestras[i].p[1]); }); } if (e < me) { me = e; mejor = la; } }
    return { mu, sd, w: ajusta(todos, mejor), la: mejor, cruzado: me / muestras.length };
  }
  const predice = (mod, f) => { const z = [1, ...amplia(f).map((v, i) => (v - mod.mu[i]) / mod.sd[i])]; return [0, 1].map((c) => z.reduce((s, v, i) => s + v * mod.w[i][c], 0)); };
  /** Un gesto cuenta una vez: tiene que subir, aguantar un momento y volver a bajar antes de contar otra vez. */
  function gesto(sube, baja, ms) { let desde = 0, hecho = false; return (v, t) => { if (v < baja) { desde = 0; hecho = false; return false; } if (v < sube || hecho) return false; if (!desde) desde = t; if (t - desde >= ms) { hecho = true; return true; } return false; }; }
  /** Botones imán: el más cercano atrae; el que ya tienes cogido cuesta un poco más soltarlo. */
  function iman(x, y, cajas, radio, actual) { let m = -1, md = radio; cajas.forEach((c, i) => { const dx = Math.max(c.l - x, 0, x - c.r), dy = Math.max(c.t - y, 0, y - c.b), d = Math.hypot(dx, dy) - (i === actual ? radio * 0.4 : 0) + Math.hypot(x - (c.l + c.r) / 2, y - (c.t + c.b) / 2) * 0.02; if (d < md) { md = d; m = i; } }); return m; }

  /** Qué renglón estás leyendo: junta la altura de la mirada (con su error) con cómo se lee: se avanza renglón a renglón y al acabar uno los ojos vuelven a la izquierda. */
  function lector(n, alto, sigma, centros) {
    let p = Array(n).fill(1 / n), xm = null, vuelta = 0; return { paso(x, y, t, seguro = false) { if (xm !== null && x < xm - 0.28) { vuelta = t; xm = x; } else xm = xm === null ? x : Math.max(xm * 0.995, x); const salto = t - vuelta < 400 ? 0.55 : 0.05, q = Array(n).fill(0); for (let i = 0; i < n; i++) { q[i] += p[i] * (0.94 - salto); if (i + 1 < n) q[i + 1] += p[i] * salto; else q[i] += p[i] * salto; if (i) q[i - 1] += p[i] * 0.02; } const sg = seguro ? alto * 0.5 : sigma; let s = 0; for (let i = 0; i < n; i++) { q[i] = (q[i] + 0.04 / n) * Math.exp(-(((centros ? centros[i] : (i + 0.5) * alto) - y) ** 2) / (2 * sg * sg)) + 1e-12; s += q[i]; } p = q.map((v) => v / s); if (salto > 0.3) vuelta = 0; let m = 0; p.forEach((v, i) => { if (v > p[m]) m = i; }); return m; }, prob: () => p };
  }
  /** Trazo de la varita: 'circulo' (vuelve cerca de donde empezó), 'linea' o ''. */
  function trazo(ps) { if (ps.length < 5) return { t: '' }; const xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]), c = { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) }, dg = Math.hypot(c.r - c.l, c.b - c.t), fin = Math.hypot(ps[0][0] - ps[ps.length - 1][0], ps[0][1] - ps[ps.length - 1][1]); let l = 0; for (let i = 1; i < ps.length; i++) l += Math.hypot(ps[i][0] - ps[i - 1][0], ps[i][1] - ps[i - 1][1]); if (dg < 18) return { t: '' }; if (fin < dg * 0.45 && l > dg * 1.8) return { t: 'circulo', c }; if (fin > dg * 0.85 && l < fin * 1.35) return { t: 'linea', a: ps[0], b: ps[ps.length - 1], c }; return { t: '' }; }

  /** El puntero. modo: nariz | dedo | ojos | fusion. paso(res, W, H) → {x, y, pulsa, coge, ve} en 0…1. */
  function puntero(modo, op = {}) {
    let b = { n: 0, yaw: 0, pitch: 0 }, bc = 0, nc = 0; const fx = euro(modo === 'ojos' ? 0.5 : 1.1, modo === 'ojos' ? 0.6 : 1.5), fy = euro(modo === 'ojos' ? 0.5 : 1.1, modo === 'ojos' ? 0.6 : 1.5), gx = euro(0.7, 0.8), gy = euro(0.7, 0.8), gBoca = gesto(0.42, 0.22, 120), gCejas = gesto(0.35, 0.18, 120); let ancla = null, base = null, coge = false, u = { x: 0.5, y: 0.5 }; const G = () => op.ganancia || 1;
    return {
      centra() { b = { n: 0, yaw: 0, pitch: 0 }; ancla = null; nc = 0; bc = 0; fx.cero(); fy.cero(); }, modelo: () => op.modelo, pon(m) { op.modelo = m; },
      paso(r, W, H, t) {
        if (modo === 'dedo') {
          const h = r.manos && r.manos[0], q = h && (h.lm || h.p || h); if (!q || q.length < 63) { coge = false; return { ...u, ve: false, coge: false, pulsa: '' }; } const D = (a, c) => Math.hypot((q[a * 3] - q[c * 3]) * W, (q[a * 3 + 1] - q[c * 3 + 1]) * H), pin = D(4, 8) / (D(0, 9) || 1), antes = coge; coge = coge ? pin < 0.42 : pin < 0.26; const mx = (q[12] + q[24]) / 2, my = (q[13] + q[25]) / 2; /* entre pulgar e índice: al pellizcar no se mueve */
          u = { x: lim(fx.paso(lim((1 - mx - 0.2) / 0.6, 0, 1), t), 0, 1), y: lim(fy.paso(lim((my - 0.15) / 0.6, 0, 1), t), 0, 1) }; return { ...u, ve: true, coge, empieza: coge && !antes, suelta: antes && !coge, pulsa: '' };
        }
        if (!r.cara || !r.cara.m) return { ...u, ve: false, pulsa: '' }; const pose = window.LumiRostro.canoniza(r.cara.m, W, H), g = r.cara.b, ab = Math.min(g.eyeBlinkLeft || 0, g.eyeBlinkRight || 0) < 0.5;
        if (b.n < 12) { b.yaw = (b.yaw * b.n + pose.yaw) / (b.n + 1); b.pitch = (b.pitch * b.n + pose.pitch) / (b.n + 1); b.n++; } if (nc < 20) { bc = (bc * nc + (g.browInnerUp || 0)) / (nc + 1); nc++; } else if ((g.browInnerUp || 0) - bc < 0.15) bc += ((g.browInnerUp || 0) - bc) * 0.01;
        const nx = 0.5 - (pose.yaw - b.yaw) * 1.35 * G(), ny = 0.5 - (pose.pitch - b.pitch) * 1.9 * G(); let x = nx, y = ny; const f = rasgos(r.cara.m, W, H, pose);
        if (modo === 'nariz' && Math.abs(nx - 0.5) < 0.03 && Math.abs(ny - 0.5) < 0.03) { b.yaw += (pose.yaw - b.yaw) * 0.01; b.pitch += (pose.pitch - b.pitch) * 0.01; }
        if (modo !== 'nariz' && r.fina === null) return { ...u, ve: true, f, ab, pulsa: '' };   // la mirada fina (spec 062) está midiendo: el puntero espera donde estaba
        const fi = modo !== 'nariz' && r.fina; if (fi && modo === 'ojos') { const bo = gBoca(g.jawOpen || 0, t), ce = gCejas((g.browInnerUp || 0) - bc, t); u = { x: lim(fi.x, 0, 1), y: lim(fi.y, 0, 1) }; return { ...u, ve: true, f, ab, pulsa: bo ? 'boca' : ce ? 'cejas' : '', pose, fina: true }; }
        if (modo !== 'nariz' && (fi || op.modelo) && ab) { const m = fi ? [fi.x, fi.y] : predice(op.modelo, f), sx = fi ? fi.x : gx.paso(lim(m[0], -0.1, 1.1), t), sy = fi ? fi.y : gy.paso(lim(m[1], -0.1, 1.1), t); if (modo === 'ojos') { x = sx; y = sy; } else { if (!ancla || Math.hypot(sx - u.x, sy - u.y) > (fi ? fi.salto : 0.24)) { ancla = [sx, sy]; base = [nx, ny]; fx.cero(); fy.cero(); } x = ancla[0] + (nx - base[0]) * 0.5; y = ancla[1] + (ny - base[1]) * 0.5; } } else if (modo !== 'nariz' && (fi || op.modelo)) { return { ...u, ve: true, f, pulsa: '' }; }
        u = { x: lim(fx.paso(x, t), 0, 1), y: lim(fy.paso(y, t), 0, 1) }; const bo = gBoca(g.jawOpen || 0, t), ce = gCejas((g.browInnerUp || 0) - bc, t); return { ...u, ve: true, f, ab, pulsa: bo ? 'boca' : ce ? 'cejas' : '', pose };
      } };
  }
  window.LumiRastreo = { euro, rasgos, aprende, predice, gesto, iman, lector, trazo, puntero };
})();
