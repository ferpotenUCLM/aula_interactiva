# -*- coding: utf-8 -*-
"""
Mil miradas (spec 061): una foto buena a partir de muchas imágenes malas de la cámara del ordenador.

  funde(imagenes, puntos) → Fundida(foto, mejor, …)          python -m app.lumi_miradas   lo mismo en otro proceso (lo usa lumi_escaner)

Una webcam ve poco, pero mira treinta veces por segundo, y una cabeza nunca está quieta del todo: tiembla unas décimas de grado. Por
eso cada imagen cae en un sitio un poco distinto de la rejilla del sensor y trae algo que las demás no tienen. Es lo que hacen los
astrónomos con una estrella que titila, y aquí se hace con tu cara. Por orden:
  1. suerte      se miden todas y mandan los instantes nítidos («lucky imaging»); la más nítida es la referencia
  2. encaje      con los puntos de la cara se coloca cada imagen y con flujo óptico se afina a décimas de píxel (repetirlo contra la foto ya
                 sumada no mejoraba nada y tardaba el doble: se quitó)
  3. llovizna    cada punto de la foto grande recoge de cada imagen el píxel de verdad que cayó más cerca, sin inventar los de en medio
                 («drizzle», Fruchter y Hook, 2002)
  4. desacuerdo  lo que en una imagen no casa con el resto (un parpadeo, una sombra) no vota en esa zona
  5. enfoque     se mide cuánto emborrona tu cámara en los bordes de la propia foto y se deshace, sin pasarse de lo que había alrededor

No hay red neuronal ni nada aprendido de otras caras: lo que sale estaba en tus imágenes. Si solo hay una, devuelve esa.
"""
from __future__ import annotations

import json
import os
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from typing import Optional

import cv2
import numpy as np

from app.lumi_cara3d import NL, OVALO, Foto, canoniza

LLUVIA = 0.42              # hasta dónde llega cada píxel de verdad, en píxeles de la cámara
GR = np.array([0.114, 0.587, 0.299], np.float32)


@dataclass
class Fundida:
    foto: np.ndarray                       # BGR, `escala` veces más grande que las imágenes
    mejor: int                             # la imagen de referencia: la foto tiene su misma postura
    escala: float
    usadas: int
    info: dict = field(default_factory=dict)


def _gris(im): return cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32)


def _ancho(x, s):
    """Un desenfoque grande, hecho en pequeño: sale igual y tarda quince veces menos."""
    f = max(1, int(s / 3))
    if f == 1:
        return cv2.GaussianBlur(x, (0, 0), s)
    h, w = x.shape[:2]
    q = cv2.resize(x, (max(1, w // f), max(1, h // f)), interpolation=cv2.INTER_AREA)
    return cv2.resize(cv2.GaussianBlur(q, (0, 0), s / f), (w, h), interpolation=cv2.INTER_LINEAR)


def _cara(m, W, H, margen=0):
    """1 dentro del óvalo de la cara."""
    o = np.zeros((H, W), np.uint8)
    cv2.fillPoly(o, [np.round(m[OVALO, :2] * [W, H]).astype(np.int32)], 1)
    return cv2.erode(o, np.ones((margen * 2 + 1,) * 2, np.uint8)) if margen else o


def nitidez(g, cara):
    """Cuánto detalle fino hay en la cara, sin contar el que pone el ruido (que se mide donde la piel es lisa)."""
    d = cv2.GaussianBlur(g, (0, 0), 1.0) - cv2.GaussianBlur(g, (0, 0), 2.2)
    v = cv2.blur(d * d, (9, 9))[cara > 0]
    if v.size < 100:
        return 0.0
    return float((np.percentile(v, 92) - np.percentile(v, 25)) / max(1.0, g[cara > 0].mean()) ** 2 * 1e4)


def _afin(p, q):
    """La transformación que lleva los puntos p a q (mínimos cuadrados, sin contar los que no casan)."""
    A, w = np.concatenate([p, np.ones((len(p), 1))], 1), np.ones(len(p))
    for _ in range(4):
        M = np.linalg.lstsq(A * w[:, None], q * w[:, None], rcond=None)[0]
        e = np.linalg.norm(A @ M - q, axis=1)
        w = 1 / (1 + (e / (1.5 * np.median(e) + 1e-3)) ** 2)
    return M.T, float(np.median(e))


def _parejo(g, s=9):
    """La imagen sin luces ni sombras grandes: solo lo que sirve para encajar."""
    mu = _ancho(g, s)
    return np.clip(128 + 42 * (g - mu) / (np.sqrt(_ancho((g - mu) ** 2, s)) + 4), 0, 255).astype(np.uint8)


def _flujo(a, b, s):
    """Cuánto hay que moverse en `b` para encontrar cada punto de `a`. Una cabeza se mueve de una pieza: el movimiento es suave."""
    d = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    d.setFinestScale(1)
    d.setPatchSize(8)
    d.setPatchStride(4)
    d.setVariationalRefinementAlpha(30.0)
    f = d.calc(a, b, None)
    h, w = a.shape
    e = cv2.cornerMinEigenVal(a, 9, 3)
    m = lambda x: cv2.resize(x, (w // 2, h // 2), interpolation=cv2.INTER_AREA)
    f, e = m(f), m(e)
    c = np.clip(e / (np.percentile(e, 90) + 1e-9), 0, 1) + 0.02
    c = c / (1 + (np.linalg.norm(f - cv2.blur(f, (15, 15)), axis=-1) / 0.6) ** 2)
    k = _ancho(c, s / 2)
    f = _ancho(f * c[..., None], s / 2) / (k + 0.3 * k.mean())[..., None]      # donde no hay seguridad, no se mueve: ya encajaba con los puntos
    return f.astype(np.float32)                                      # a la mitad de tamaño


def _trozo(x, e, w, y0, y1):
    """`x` ampliada `e` veces, solo de la fila y0 a la y1."""
    return cv2.warpAffine(x, np.array([[1 / e, 0, 0.5 / e - 0.5], [0, 1 / e, (y0 + 0.5) / e - 0.5]]), (w, y1 - y0), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)


def _suma(ims, afin, flujos, pesos, luces, e, pool):
    """La llovizna. Va por franjas: así caben en memoria todas las imágenes a la vez."""
    H, W = ims[0].shape[:2]
    h, w = int(round(H * e)), int(round(W * e))
    S, P = np.zeros((h, w, 3), np.float32), np.zeros((h, w), np.float32)
    x0 = (np.arange(w, dtype=np.float32) + 0.5) / e - 0.5

    def franja(y0):
        y1 = min(h, y0 + 128)
        yb = ((np.arange(y0, y1, dtype=np.float32) + 0.5) / e - 0.5)[:, None]
        for im, M, f, p, g in zip(ims, afin, flujos, pesos, luces):
            f = _trozo(f, 2 * e, w, y0, y1) if f is not None else np.zeros((y1 - y0, w, 2), np.float32)
            x, y, (a, b, c), (d, q, r) = f[..., 0] + x0, f[..., 1] + yb, M.astype(np.float32)[0], M.astype(np.float32)[1]
            u, v = a * x + b * y + c, d * x + q * y + r
            ru, rv = np.rint(u), np.rint(v)
            k = cv2.exp(((u - ru) ** 2 + (v - rv) ** 2) * (-0.5 / LLUVIA ** 2)) * _trozo(p, e, w, y0, y1)
            k[(ru < 0) | (rv < 0) | (ru > W - 1) | (rv > H - 1)] = 0
            z = cv2.remap(im, ru, rv, cv2.INTER_NEAREST, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
            if g is not None:
                z *= _trozo(g, 8 * e, w, y0, y1)
            z *= k[..., None]
            S[y0:y1] += z
            P[y0:y1] += k
    list(pool.map(franja, range(0, h, 128)))
    return S, P


def _borroso(L, cara):
    """Cuánto emborrona la cámara (sigma, en puntos de esta foto), medido en los bordes más marcados de la cara."""
    gx, gy = cv2.Sobel(L, cv2.CV_32F, 1, 0, ksize=3) / 8, cv2.Sobel(L, cv2.CV_32F, 0, 1, ksize=3) / 8
    g = cv2.magnitude(gx, gy) * (cara > 0)
    y, x = np.nonzero(g > max(3.0, np.percentile(g[cara > 0], 97)))
    if len(y) < 200:
        return None
    i = np.random.default_rng(1).permutation(len(y))[:4000]
    y, x = y[i], x[i]
    d = np.stack([gx[y, x], gy[y, x]], 1) / g[y, x][:, None]
    t = np.arange(-7, 7.01, 0.5, np.float32)
    v = cv2.remap(L, (x[:, None] + d[:, :1] * t).astype(np.float32), (y[:, None] + d[:, 1:] * t).astype(np.float32), cv2.INTER_LINEAR)
    dv = np.gradient(v, 0.5, axis=1)
    sube = np.argmax(dv, 1)
    f = np.arange(len(sube))
    amp = v[f, np.minimum(28, sube + 8)] - v[f, np.maximum(0, sube - 8)]            # el escalón de ese borde
    s = amp / (dv.max(1) * np.sqrt(2 * np.pi) + 1e-6)
    s = s[(np.abs(sube - 14) < 3) & (amp > 12)]
    return float(np.percentile(s, 12)) if len(s) > 80 else None


def _enfoca(L, s, ruido, peso, vueltas=14):
    """Deshace un desenfoque conocido (Richardson y Lucy), frenando donde solo queda ruido y sin crear bordes que no estaban."""
    k = max(3, int(np.ceil(s * 3)) * 2 + 1)
    G = lambda x: cv2.GaussianBlur(x, (k, k), s)
    y = np.maximum(L, 1.0)
    x = y.copy()
    for _ in range(vueltas):
        r = y / np.maximum(G(x), 1.0) - 1
        d = r * y                                                    # lo que falta por explicar, en niveles de gris
        x = x * G(1 + r * (d * d / (d * d + ruido ** 2)))
    n = np.ones((5, 5), np.uint8)
    lo, hi = cv2.erode(y, n), cv2.dilate(y, n)
    m = 0.35 * (hi - lo) + 1.5
    return y + (np.clip(x, lo - m, hi + m) - y) * peso


def elige(ims, ms, gris, W, H, s):
    """Las imágenes que valen, de mejor a peor. Fuera las movidas, las giradas y las que pillan otro gesto."""
    F = [canoniza(Foto(im, m)) for im, m in zip(ims, ms)]
    med = np.median(np.stack([f[0][:NL] for f in F]), 0)
    gesto = np.array([np.sqrt(((f[0][:NL] - med) ** 2).sum(1).mean()) for f in F])
    gira = np.stack([np.r_[f[1][2, 0], f[1][2, 1], f[1][0, 1]] for f in F])
    gira = np.linalg.norm(gira - np.median(gira, 0), axis=1)
    nit = np.array([nitidez(g, _cara(m, W, H, max(2, int(s * 0.02)))) for g, m in zip(gris, ms)])
    vale = (gesto < max(0.012, 2.5 * np.median(gesto))) & (gira < max(0.06, 3 * np.median(gira))) & (nit > 0.45 * np.median(nit))
    # la que no se parece a las demás (algo delante, un parpadeo) no puede mandar, por nítida que parezca
    md = np.median(np.stack([m[:NL, :2] * [W, H] for m in ms]), 0)
    mini = np.stack([cv2.warpAffine(cv2.GaussianBlur(g, (0, 0), 2), _afin(md / 4, m[:NL, :2] * [W, H])[0], (W // 4, H // 4), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE) for g, m in zip(gris, ms)])
    den = cv2.resize(_cara(np.c_[md / [W, H], np.zeros(NL)], W, H), (W // 4, H // 4), interpolation=cv2.INTER_NEAREST) > 0
    mini = mini[:, den] / mini[:, den].mean(1, keepdims=True)
    raro = np.percentile(np.abs(mini - np.median(mini, 0)), 98, axis=1)
    vale &= raro < 2 * np.median(raro) + 1e-6
    if not vale.any():
        vale[:] = True
    nota = nit / max(1e-6, nit[vale].max()) - 0.5 * gesto / max(0.012, gesto[vale].max()) - 0.5 * gira / max(0.03, gira[vale].max())
    b = int(np.argmax(np.where(vale, nota, -9)))
    return [b] + [int(i) for i in np.argsort(-nota) if vale[i] and i != b], nit


def funde(ims: list, ms: list, escala: Optional[float] = None, pool: Optional[ThreadPoolExecutor] = None) -> Fundida:
    """`ims`: imágenes BGR del mismo tamaño y de la misma postura. `ms`: los 478 puntos de cada una (0…1)."""
    hilos = min(6, os.cpu_count() or 1)
    if pool is None:
        with ThreadPoolExecutor(hilos) as pool:
            return funde(ims, ms, escala, pool)
    H0, W0 = ims[0].shape[:2]
    ms = [np.asarray(m, float).reshape(-1, 3) for m in ms]
    s = float(np.median([np.hypot(*((m[454] - m[234])[:2] * [W0, H0])) / max(0.35, abs(canoniza(Foto(im, m))[1][0, 0])) for im, m in zip(ims, ms)]))
    if escala is None:
        escala = float(np.clip(1100 / s, 1.0, 2.0))                  # con más de 1.100 puntos de oreja a oreja ya no se gana nada
    # solo la cabeza: lo demás se queda como en la mejor imagen
    c = np.concatenate([m[:NL, :2] for m in ms]) * [W0, H0]
    cx, cy = c.min(0) / 2 + c.max(0) / 2
    x0, x1 = int(max(0, cx - 0.95 * s)), int(min(W0, cx + 0.95 * s))
    y0, y1 = int(max(0, cy - 1.05 * s)), int(min(H0, cy + 1.0 * s))
    x1, y1 = x0 + (x1 - x0) // 8 * 8, y0 + (y1 - y0) // 8 * 8
    rec = [im[y0:y1, x0:x1] for im in ims]
    H, W = rec[0].shape[:2]
    mr = [np.stack([(m[:, 0] * W0 - x0) / W, (m[:, 1] * H0 - y0) / H, m[:, 2] * W0 / W], 1) for m in ms]
    gris = [_gris(im) for im in rec]
    # 1. suerte
    ix, nit = elige(rec, mr, gris, W, H, s)
    b = ix[0]
    info = {"vistas": len(ims), "suerte": round(float(nit[b] / max(1e-6, np.median(nit))), 2)}
    o0 = cv2.resize(ims[b], None, fx=escala, fy=escala, interpolation=cv2.INTER_CUBIC) if escala != 1 else ims[b].copy()
    if len(ix) < 4:                                                 # con tan pocas no hay nada que sumar
        return Fundida(o0, b, escala, 1, info)
    px = [m[:NL, :2] * [W, H] for m in mr]
    af = [(np.eye(2, 3), 0.0)] + [_afin(px[b], px[i]) for i in ix[1:]]
    afin = [a[0] for a in af]
    R, sf, gk = gris[b], max(8.0, s / 25), max(12.0, s / 12)
    dentro = _cara(mr[b], W, H)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    sel = [rec[i] for i in ix]
    base = _ancho(cv2.resize(sel[0], (W // 8, H // 8), interpolation=cv2.INTER_AREA).astype(np.float32), gk / 8) + 4
    nk = nit[ix] / nit[ix].max()
    # 2. encaje
    A, Rs = _parejo(cv2.GaussianBlur(R, (0, 0), 0.8)), cv2.GaussianBlur(R, (0, 0), 1.2)
    local = np.sqrt(np.maximum(cv2.blur(Rs * Rs, (5, 5)) - cv2.blur(Rs, (5, 5)) ** 2, 0))

    def encaja(k):
        if not k:
            return None, np.ones((H, W), np.float32), None, 0.0
        z = cv2.warpAffine(sel[k], afin[k], (W, H), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
        fp = _flujo(A, _parejo(cv2.GaussianBlur(_gris(z), (0, 0), 0.8)), sf)
        f = cv2.resize(fp, (W, H), interpolation=cv2.INTER_LINEAR)
        z = cv2.remap(z, xx + f[..., 0], yy + f[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
        gp = np.clip(base / (_ancho(cv2.resize(z, (W // 8, H // 8), interpolation=cv2.INTER_AREA), gk / 8) + 4), 0.75, 1.33)       # la misma luz en todas
        g = cv2.resize(gp, (W, H), interpolation=cv2.INTER_LINEAR)
        # 4. desacuerdo
        d = np.abs(cv2.GaussianBlur((z * g) @ GR, (0, 0), 1.2) - Rs)
        n = 1.4826 * float(np.median(d[dentro > 0])) + 0.3
        return fp, (nk[k] ** 1.5 / (1 + (cv2.blur(d, (5, 5)) / (2.2 * n + 0.22 * local)) ** 4)).astype(np.float32), gp, n
    r = list(pool.map(encaja, range(len(ix))))
    flujos, pesos, luces = ([x[j] for x in r] for j in range(3))
    rnd = float(np.median([x[3] for x in r[1:]]))
    # 3. llovizna
    S, P = _suma(sel, afin, flujos, pesos, luces, escala, pool)
    h, w = P.shape
    X0, Y0 = int(round(x0 * escala)), int(round(y0 * escala))
    fondo = o0[Y0:Y0 + h, X0:X0 + w].astype(np.float32)
    h, w = fondo.shape[:2]
    S, P = S[:h, :w], P[:h, :w]
    k = np.clip(P / 1.5, 0, 1)[..., None]
    o = S / np.maximum(P, 1e-3)[..., None] * k + fondo * (1 - k)
    # 5. enfoque: solo el brillo; el color de una webcam no da para más
    ycc = cv2.cvtColor(np.clip(o, 0, 255).astype(np.float32) / 255, cv2.COLOR_BGR2YCrCb)
    L = ycc[..., 0] * 255
    grande = cv2.resize(dentro, (w, h), interpolation=cv2.INTER_NEAREST)
    votos = float(np.median(P[grande > 0]))
    med = _borroso(L, grande)
    sg = float(np.clip((med or 0.62 * escala) * 1.45, 0.65 * escala, 1.0 * escala))      # 1,45: medido con cámaras simuladas de desenfoque conocido
    ruido = max(0.6, rnd / np.sqrt(max(1.0, votos)))
    ycc[..., 0] = np.clip(_enfoca(L, sg, ruido, cv2.GaussianBlur(np.clip((P - 1.5) / 6, 0, 1), (0, 0), 3)), 0, 255) / 255
    o = np.clip(cv2.cvtColor(ycc, cv2.COLOR_YCrCb2BGR) * 255, 0, 255)
    # el recorte vuelve a su sitio sin que se note la costura
    q = max(4, int(0.05 * s * escala))
    bx = np.minimum(np.arange(w) + 1 if X0 else np.full(w, q), np.arange(w, 0, -1) if X0 + w < o0.shape[1] else np.full(w, q))
    by = np.minimum(np.arange(h) + 1 if Y0 else np.full(h, q), np.arange(h, 0, -1) if Y0 + h < o0.shape[0] else np.full(h, q))
    k = np.clip(np.minimum(bx[None], by[:, None]) / q, 0, 1)[..., None].astype(np.float32)
    o0[Y0:Y0 + h, X0:X0 + w] = (o * k + fondo * (1 - k)).astype(np.uint8)
    info.update(borroso=round(sg / escala, 2), medido=med is not None, votos=round(votos, 1), ruido=round(ruido, 2), encaje=round(float(np.median([a[1] for a in af[1:]])), 2))
    return Fundida(o0, b, escala, len(ix), info)


# ── proceso aparte: ráfagas por stdin y fotos por stdout, sin tocar el disco ─
def _hijo() -> None:
    import sys
    sal, ent = sys.stdout.buffer, sys.stdin.buffer
    sys.stdout = sys.stderr
    if hasattr(os, "nice"):
        os.nice(5)
    cv2.setNumThreads(3)
    while ln := ent.readline():
        cab = json.loads(ln)
        n, d = cab["n"], b""
        ms = np.frombuffer(ent.read(len(n) * 1434 * 4), "<f4").reshape(len(n), 478, 3)
        js = [ent.read(k) for k in n]
        try:
            with ThreadPoolExecutor(4) as pool:
                ims = list(pool.map(lambda j: cv2.imdecode(np.frombuffer(j, np.uint8), cv2.IMREAD_COLOR), js))
            ok = [i for i, im in enumerate(ims) if im is not None and im.shape == ims[0].shape]
            f = funde([ims[i] for i in ok], [ms[i] for i in ok])
            d = cv2.imencode(".jpg", f.foto, [cv2.IMWRITE_JPEG_QUALITY, 95])[1].tobytes()
            r = {"n": len(d), "mejor": ok[f.mejor], "info": {**f.info, "usadas": f.usadas, "escala": round(f.escala, 2)}}
        except Exception as e:                                       # noqa: BLE001 — con esta ráfaga no se puede: se usará una imagen suelta
            r = {"n": 0, "error": type(e).__name__}
        sal.write(json.dumps(r).encode() + b"\n" + d)
        sal.flush()


if __name__ == "__main__":
    _hijo()
