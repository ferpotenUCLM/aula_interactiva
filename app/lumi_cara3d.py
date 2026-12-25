# -*- coding: utf-8 -*-
"""
Tu cara en 3D a partir de varias fotos (spec 060). Solo OpenCV, NumPy y SciPy: nada sale de este ordenador.

  reconstruye(fotos, aristas) → bytes con formato LR02 (los lee rostro.js)

Cómo se hace, por orden:
  1. cámaras      con los 468 puntos de cada foto se calcula a la vez dónde estaba el móvil y cómo es tu cara (ajuste de haces)
  2. malla densa  la malla se divide dos veces (de 468 a unos 7.000 puntos) y se alisa
  3. detalle      las fotos se despliegan sobre la piel; lo que no casa entre dos fotos dice cuánto sobresale cada punto
  4. piel         las fotos se mezclan por bandas: lo fino sale siempre de la foto que mejor lo ve
  5. gestos       cada gesto es lo que se mueve cada punto y cómo cambia la piel (arrugas, brillos, párpados)
  6. ojos, dientes, luz y volumen de la cabeza, sacados también de las fotos
"""
from __future__ import annotations

import json
import os
import struct
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from typing import Callable, Optional

import cv2
import numpy as np
import scipy.sparse as sp
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.sparse.linalg import splu

N, NL = 478, 468
GESTOS = ("abre", "cierra", "sonrisa", "beso", "cejas")
QUIETAS = ("frente", "tres1", "tres2", "perfil1", "perfil2", "arriba", "abajo")
LABIO = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95]
OJO = [[33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7],
       [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249]]
PARP = [[(246, 7), (161, 163), (160, 144), (159, 145), (158, 153), (157, 154), (173, 155)],
        [(466, 249), (388, 390), (387, 373), (386, 374), (385, 380), (384, 381), (398, 382)]]
PLIEGUE = [[247, 30, 29, 27, 28, 56, 190], [467, 260, 259, 257, 258, 286, 414]]
OVALO = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172,
         58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
FIJOS = [168, 6, 197, 195, 5, 4, 33, 133, 362, 263, 127, 356, 162, 389, 21, 251, 10, 109, 338, 67, 297, 234, 454]   # casi no se mueven al gesticular


@dataclass
class Foto:
    img: np.ndarray                     # BGR
    m: np.ndarray                       # 478×3, como los da el detector (0…1)
    sil: Optional[np.ndarray] = None    # silueta 0…255, de cualquier tamaño
    b: dict = field(default_factory=dict)

    @property
    def W(self): return self.img.shape[1]

    @property
    def H(self): return self.img.shape[0]

    def px(self) -> np.ndarray:
        return np.stack([self.m[:, 0] * self.W, self.m[:, 1] * self.H], 1)


@dataclass
class Camara:
    """x hacia la derecha, y hacia arriba, z hacia quien hace la foto."""
    R: np.ndarray
    t: np.ndarray
    f: float
    c: tuple

    def y(self, X): return X @ self.R.T + self.t

    def pr(self, X):
        q = self.y(X)
        z = np.maximum(-q[..., 2], 1e-3)
        return np.stack([self.c[0] + self.f * q[..., 0] / z, self.c[1] - self.f * q[..., 1] / z], -1)

    def centro(self): return -self.R.T @ self.t


def _lu(A):
    """Las matrices de aquí son simétricas: con este orden se resuelven muchísimo antes."""
    return splu(A.tocsc(), permc_spec="MMD_AT_PLUS_A", diag_pivot_thresh=0.0, options={"SymmetricMode": True})


def _u(v): return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


def _suave(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def canoniza(f: Foto):
    p = np.stack([f.m[:, 0] * f.W, -f.m[:, 1] * f.H, -f.m[:, 2] * f.W], 1)
    a, b = p[234], p[454]
    s = np.linalg.norm(b - a)
    ex = (b - a) / s
    ey = (p[162] + p[389] - p[132] - p[361]) / 2
    ey = _u(ey - (ey @ ex) * ex)
    B = np.stack([ex, ey, np.cross(ex, ey)])           # filas
    return (p - (a + b) / 2) @ B.T / s, B, s


def normales(X, tri):
    a, b, c = X[tri[:, 0]], X[tri[:, 1]], X[tri[:, 2]]
    n = np.cross(b - a, c - a)
    o = np.stack([sum(np.bincount(tri[:, k], n[:, d], len(X)) for k in range(3)) for d in range(3)], 1)
    return _u(o * (-1 if o[:, 2].sum() < 0 else 1))


def triangulos(aristas) -> np.ndarray:
    a = np.asarray(aristas, int)
    return a[: len(a) // 3 * 3, 0].reshape(-1, 3)


def laplaciana(nv, tri) -> sp.csr_matrix:
    """Media de los vecinos menos el punto. En los bordes (labios, párpados, óvalo) solo cuentan los vecinos del borde."""
    e = np.sort(np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), 1)
    u, n = np.unique(e, axis=0, return_counts=True)
    bor = np.zeros(nv, bool)
    bor[u[n == 1].ravel()] = True
    d = np.concatenate([u, u[:, ::-1]])
    es_b = np.concatenate([n, n]) == 1
    d = d[~bor[d[:, 0]] | es_b]
    A = sp.csr_matrix((np.ones(len(d)), (d[:, 0], d[:, 1])), (nv, nv))
    g = np.asarray(A.sum(1)).ravel()
    return (sp.diags(1 / np.maximum(g, 1)) @ A - sp.diags((g > 0).astype(float))).tocsr()


# ── 1. cámaras ───────────────────────────────────────────────────────────────
def _jac(cam: Camara, X):
    q = cam.y(X)
    z = np.maximum(-q[:, 2], 1e-3)
    A = np.zeros((len(X), 2, 3))
    A[:, 0, 0], A[:, 0, 2] = cam.f / z, cam.f * q[:, 0] / z ** 2
    A[:, 1, 1], A[:, 1, 2] = -cam.f / z, -cam.f * q[:, 1] / z ** 2
    r = q - cam.t
    S = np.zeros((len(X), 3, 3))
    S[:, 0, 1], S[:, 0, 2], S[:, 1, 0], S[:, 1, 2], S[:, 2, 0], S[:, 2, 1] = -r[:, 2], r[:, 1], r[:, 2], -r[:, 0], -r[:, 1], r[:, 0]
    uv = np.stack([cam.f * q[:, 0] / z, -cam.f * q[:, 1] / z], 1)
    return uv + np.array(cam.c), A @ cam.R, np.concatenate([-A @ S, A], 2), uv


def _mueve(cam: Camara, d) -> None:
    cam.R = cv2.Rodrigues(np.asarray(d[:3], float).reshape(3, 1))[0] @ cam.R
    cam.t = cam.t + d[3:6]


def postura(cam: Camara, X, p, w, esc, vueltas=12, prior=1e-6) -> Camara:
    """Solo la cámara, con los puntos fijos."""
    for _ in range(vueltas):
        uv, _, J, _ = _jac(cam, X)
        r = (p - uv) / esc
        k = w / (1 + (r ** 2).sum(1) / 0.012 ** 2)
        J = J / esc
        H = np.einsum("nij,n,nik->jk", J, k, J) + np.eye(6) * prior * k.sum()
        _mueve(cam, np.linalg.solve(H, np.einsum("nij,n,ni->j", J, k, r)))
    return cam


def haces(fotos: dict, tri, sigma=0.008):
    """Todas las fotos a la vez: puntos, cámaras y el objetivo del móvil."""
    ks = list(fotos)
    F0 = fotos["frente"]
    v, B0, s0 = canoniza(F0)
    X0 = (v @ B0)[:NL]                                  # girados a la postura de la foto de frente
    f0 = f = 0.75 * max(F0.W, F0.H)
    cams, esc = [], []
    for k in ks:
        F = fotos[k]
        w, B, s = canoniza(F)
        # el giro entre las dos posturas, por Procrustes sobre lo que menos se mueve
        P, Q = X0[FIJOS] - X0[FIJOS].mean(0), (w @ B)[FIJOS]
        U, _, Vt = np.linalg.svd(P.T @ (Q - Q.mean(0)))
        R = (U @ np.diag([1, 1, np.linalg.det(U @ Vt)]) @ Vt).T
        esc.append(s)
        ff = f * max(F.W, F.H) / max(F0.W, F0.H)
        D = ff / s
        mid = (F.px()[234] + F.px()[454]) / 2
        cams.append(Camara(R, np.array([(mid[0] - F.W / 2) / s, -(mid[1] - F.H / 2) / s, -D]), ff, (F.W / 2, F.H / 2)))
        if k != "frente":
            postura(cams[-1], X0, F.px()[:NL], np.ones(NL), s)
    X, n, K = X0.copy(), NL, len(ks)
    L = laplaciana(NL, tri).toarray()
    reg = L.T @ L
    nt = 3 * n + 6 * K + 1
    for vuelta in range(18):
        H, g = np.zeros((nt, nt)), np.zeros(nt)
        nor = normales(X, tri)
        for k, cam in enumerate(cams):
            uv, JX, Jc, base = _jac(cam, X)
            r = (fotos[ks[k]].px()[:NL] - uv) / esc[k]
            ve = np.clip((nor * _u(cam.centro() - X)).sum(1) + 0.1, 0.02, 1)
            w = ve / sigma ** 2 / (1 + (r ** 2).sum(1) / (2.5 * sigma) ** 2)
            JX, Jc, Jf = JX / esc[k], Jc / esc[k], base[:, :, None] / esc[k]
            Jg = np.concatenate([Jc, Jf], 2)
            ix = np.arange(n)
            hx = np.einsum("nij,n,nik->njk", JX, w, JX)
            hc = np.einsum("nij,n,nik->njk", JX, w, Jg)
            c = np.r_[3 * n + 6 * k:3 * n + 6 * k + 6, nt - 1]
            for a in range(3):
                for b in range(3):
                    H[3 * ix + a, 3 * ix + b] += hx[:, a, b]
                H[np.ix_(3 * ix + a, c)] += hc[:, a]
                H[np.ix_(c, 3 * ix + a)] += hc[:, a].T
                g[3 * ix + a] += np.einsum("ni,n,ni->n", JX[:, :, a], w, r)
            H[np.ix_(c, c)] += np.einsum("nij,n,nik->jk", Jg, w, Jg)
            g[c] += np.einsum("nij,n,ni->j", Jg, w, r)
        for a, sg in enumerate((0.05, 0.05, 0.12)):     # sin alejarse mucho de lo que dice el detector, y sin arrugar la malla
            i = np.arange(n) * 3 + a
            H[i, i] += 1 / sg ** 2
            H[np.ix_(i, i)] += 0.5 / 0.004 ** 2 * reg * 0.1
            g[i] += (X0 - X)[:, a] / sg ** 2 - 0.05 / 0.004 ** 2 * (reg @ (X - X0)[:, a])
        c = 3 * n + 6 * ks.index("frente")
        H[range(c, c + 3), range(c, c + 3)] += 1e9      # la foto de frente no gira: es la referencia
        H[-1, -1] += 1 / 0.22 ** 2
        g[-1] -= np.log(f / f0) / 0.22 ** 2
        H[range(nt), range(nt)] += 1e-3
        d = np.linalg.solve(H, g)
        X = X + d[:3 * n].reshape(-1, 3)
        e = float(np.clip(np.exp(d[-1]), 0.8, 1.25))
        f *= e
        for k, cam in enumerate(cams):
            cam.f *= e
            _mueve(cam, d[3 * n + 6 * k:3 * n + 6 * k + 6])
        if np.abs(d[:3 * n]).max() < 2e-4:
            break
    # la unidad es el ancho de la cara y el origen, el punto medio entre las sienes
    s, o = np.linalg.norm(X[454] - X[234]), (X[454] + X[234]) / 2
    for cam in cams:
        cam.t = (cam.t + cam.R @ o) / s
    err = [float(np.median(np.linalg.norm(cam.pr((X - o) / s) - fotos[k].px()[:NL], axis=1) / e)) for k, cam, e in zip(ks, cams, esc)]
    return (X - o) / s, dict(zip(ks, cams)), dict(zip(ks, esc)), err


# ── 2. malla densa ───────────────────────────────────────────────────────────
def divide(nv, tri):
    e = np.sort(np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), 1)
    u, inv = np.unique(e, axis=0, return_inverse=True)
    m = nv + inv.reshape(3, -1)
    a, b, c = tri.T
    return np.concatenate([np.stack(q, 1) for q in ((a, m[0], m[2]), (m[0], b, m[1]), (m[2], m[1], c), (m[0], m[1], m[2]))]), u


def baja(v, padres, nv):
    """De los 478 puntos a todos: cada punto nuevo es la media de sus dos padres."""
    o = np.zeros((nv,) + v.shape[1:])
    o[:N] = v
    k = N
    for u in padres:
        o[k:k + len(u)] = (o[u[:, 0]] + o[u[:, 1]]) / 2
        k += len(u)
    return o


class Malla:
    def __init__(self, X, tri):
        self.tri0, self.padres, t, nv = tri, [], tri, N
        for _ in range(2):
            t, u = divide(nv, t)
            self.padres.append(u)
            nv += len(u)
        self.tri, self.nv = t, nv
        self.L = laplaciana(nv, t)
        self.LL = (self.L.T @ self.L).tocsc()
        self.usa = np.zeros(nv, bool)
        self.usa[t.ravel()] = True
        e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1)
        e, n = np.unique(e, axis=0, return_counts=True)
        self.vec = {}
        for a, b in e[n == 1]:
            self.vec.setdefault(int(a), []).append(int(b))
            self.vec.setdefault(int(b), []).append(int(a))
        self.X = self.lisa(baja(np.concatenate([X, np.zeros((N - NL, 3))]), self.padres, nv))

    def parpado(self, o):
        """Los puntos de arriba y de abajo del ojo, en orden de una comisura a la otra."""
        ini, fin = OJO[o][0], OJO[o][8]
        r = []
        for q in self.vec[ini]:
            c = [ini, q]
            while c[-1] != fin and len(c) < 200:
                c.append(next(v for v in self.vec[c[-1]] if v != c[-2]))
            r.append(c)
        return sorted(r, key=lambda c: -self.X[c, 1].mean())

    def lisa(self, lin, mu=0.35):
        w = np.full(self.nv, 0.02)
        w[:NL] = 1
        lu = _lu(mu * self.LL + sp.diags(w))
        o = np.stack([lu.solve(w * lin[:, k]) for k in range(3)], 1)
        o[~self.usa] = lin[~self.usa]
        return o

    def resuelve(self, X0, obs, suav, z0=None, ancla=None, vueltas=2):
        """Puntos que mejor explican lo visto en cada foto, sin arrugar lo que cambia respecto a X0.
        obs: [(cámara, píxeles, peso, escala)]; z0 = (dz, peso); ancla = (índices, posición, peso)."""
        X, nv = X0.copy(), self.nv
        for _ in range(vueltas):
            H, g = np.zeros((nv, 3, 3)), np.zeros((nv, 3))
            for cam, p, w, e in obs:
                uv, J, _, _ = _jac(cam, X)
                r = (p - uv) / e
                J = J / e
                k = w / (1 + (r ** 2).sum(1) / 0.02 ** 2)
                H += np.einsum("nij,n,nik->njk", J, k, J)
                g += np.einsum("nij,n,ni->nj", J, k, r)
            D = X - X0
            H[:, range(3), range(3)] += 1e-3
            g -= 1e-3 * D
            if z0 is not None:
                H[:, 2, 2] += z0[1]
                g[:, 2] += z0[1] * (z0[0] - D[:, 2])
            if ancla is not None:
                a, q, wa = ancla
                H[a[:, None], np.arange(3), np.arange(3)] += np.asarray(wa)[:, None]
                g[a] += np.asarray(wa)[:, None] * (q - X[a])
            # gradientes conjugados: cada coordenada por su lado ya es casi la solución, así que bastan unas pocas vueltas
            lu = [_lu(suav * self.LL + sp.diags(H[:, k, k])) for k in range(3)]
            A = lambda v: np.einsum("nij,nj->ni", H, v) + suav * (self.LL @ v)
            P = lambda v: np.stack([lu[k].solve(v[:, k]) for k in range(3)], 1)
            r = g - suav * (self.LL @ D)
            d, q = np.zeros_like(X), P(r)
            p, rz = q, (r * q).sum()
            r0 = rz
            for _ in range(60):
                Ap = A(p)
                a = rz / (p * Ap).sum()
                d, r = d + a * p, r - a * Ap
                q = P(r)
                rz, b = (r * q).sum(), (r * q).sum() / rz
                if rz < 1e-8 * r0:
                    break
                p = q + b * p
            X = X + d
        X[~self.usa] = X0[~self.usa]
        return X


class Mapa:
    """La piel desplegada: qué triángulo hay en cada punto de la textura."""
    def __init__(self, uv, tri, T):
        ids = np.full((T, T), -1, np.int32)
        q = np.round((uv * T - 0.5) * 16).astype(np.int32)
        for i, t in enumerate(tri):
            cv2.fillConvexPoly(ids, q[t], int(i), lineType=8, shift=4)
        self.T, self.y, self.x = T, *np.nonzero(ids >= 0)
        self.den = ids >= 0
        self.t = tri[ids[self.den]]
        a, b, c = (uv[self.t[:, k]] * T - 0.5 for k in range(3))
        p = np.stack([self.x, self.y], 1)
        d = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])
        d = np.where(np.abs(d) < 1e-9, 1e-9, d)
        u = ((p[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (p[:, 1] - a[:, 1])) / d
        v = ((b[:, 0] - a[:, 0]) * (p[:, 1] - a[:, 1]) - (p[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])) / d
        w = np.clip(np.stack([1 - u - v, u, v], 1), -0.3, 1.3)
        self.w = (w / w.sum(1, keepdims=True)).astype(np.float32)

    def pon(self, a, fondo=0.0):
        """Un valor por punto de la malla → una imagen de la piel."""
        a = np.asarray(a, np.float32)
        o = np.full((self.T, self.T) + a.shape[1:], fondo, np.float32)
        o[self.den] = np.einsum("nk,nk...->n...", self.w, a[self.t])
        return o


def _rellena(im, den):
    """Lo que falta se rellena con lo de alrededor, de grueso a fino."""
    im = im.astype(np.float32)
    capas, w = [], den.astype(np.float32)
    a = im * w[..., None]
    media = a.reshape(-1, a.shape[2]).sum(0) / max(1.0, float(w.sum()))
    while min(a.shape[:2]) > 2:
        capas.append((a, w))
        a, w = cv2.resize(a, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA), cv2.resize(w, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
    o = np.where(w[..., None] > 1e-4, a / np.maximum(w, 1e-6)[..., None], media)
    for a, w in reversed(capas):
        o = cv2.resize(o, (a.shape[1], a.shape[0]), interpolation=cv2.INTER_LINEAR)
        k = np.clip(w, 0, 1)[..., None]
        o = np.where(k > 1e-3, (a / np.maximum(w, 1e-6)[..., None]) * k + o * (1 - k), o)
    return np.where(den[..., None], im, o)


def despliega(img, mp, fx=None):
    if fx is not None:
        y, x = np.mgrid[0:mp.shape[0], 0:mp.shape[1]].astype(np.float32)
        mp = cv2.remap(mp, x + fx[..., 0], y + fx[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return cv2.remap(img, mp[..., 0] - 0.5, mp[..., 1] - 0.5, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), mp


# ── 3. detalle ───────────────────────────────────────────────────────────────
def _normal(im, den):
    g = cv2.cvtColor(np.clip(im, 0, 255).astype(np.uint8), cv2.COLOR_BGR2GRAY).astype(np.float32)
    s = im.shape[0] / 1024 * 14
    w = cv2.GaussianBlur(den.astype(np.float32), (0, 0), s) + 1e-3
    g = np.where(den, g, 0)
    mu = cv2.GaussianBlur(g, (0, 0), s) / w
    d = np.where(den, g - mu, 0)
    sd = np.sqrt(cv2.GaussianBlur(d * d, (0, 0), s) / w) + 3
    return np.clip(128 + 45 * d / sd, 0, 255).astype(np.uint8), sd


def flujo(a, b, den, tope):
    """Cuánto hay que mover cada punto de `a` para encontrarlo en `b`, y cuánto fiarse."""
    A, sa = _normal(a, den)
    B, _ = _normal(b, den)
    d = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    d.setFinestScale(1)
    d.setVariationalRefinementAlpha(40.0)
    ida, vuelta = d.calc(A, B, None), d.calc(B, A, None)
    y, x = np.mgrid[0:a.shape[0], 0:a.shape[1]].astype(np.float32)
    v2 = cv2.remap(vuelta, x + ida[..., 0], y + ida[..., 1], cv2.INTER_LINEAR)
    c = np.exp(-(((ida + v2) ** 2).sum(-1)) / 6.0)
    e = cv2.cornerMinEigenVal(A, 11, 3)                       # donde no hay nada que casar (piel lisa) no se inventa
    c = c * np.clip(e / (np.percentile(e[den], 70) + 1e-9), 0, 1) * _suave(3.2, 5.0, sa) * den
    m = np.linalg.norm(ida, axis=-1)
    c[m > tope] = 0
    # los sitios dudosos copian el movimiento de los fiables de su alrededor
    s = a.shape[0] / 1024 * 7
    w = cv2.GaussianBlur(c, (0, 0), s) + 0.02
    f = cv2.GaussianBlur(ida * c[..., None], (0, 0), s) / w[..., None]
    return f.astype(np.float32), np.clip(cv2.GaussianBlur(c, (0, 0), s / 2), 0, 1)


def _se_ve(M: Mapa, X, nor, cam: Camara):
    """Por punto de la malla: 0 si no se ve (de espaldas o tapado por la nariz) y hasta 1 si se ve de cara."""
    cara = np.clip((nor * _u(cam.centro() - X)).sum(1), 0, 1)
    P = np.einsum("nk,nkd->nd", M.w[::3], X[M.t[::3]])
    z, p = -cam.y(P)[:, 2], cam.pr(P)
    o, e = p.min(0), np.ptp(p, 0).max() / 170
    ij = ((p - o) / e).astype(int)
    G = np.full((176, 176), 1e9)
    np.minimum.at(G, (ij[:, 1], ij[:, 0]), z)
    G = -cv2.dilate((-G).astype(np.float32), np.ones((3, 3), np.uint8))
    zv, pv = -cam.y(X)[:, 2], ((cam.pr(X) - o) / e).astype(int).clip(0, 175)
    return cara * (zv < G[pv[:, 1], pv[:, 0]] + 0.05)


def _toma(im, uv):
    T = im.shape[0]
    return cv2.remap(im, (uv[:, 0] * T - 0.5).astype(np.float32)[None], (uv[:, 1] * T - 0.5).astype(np.float32)[None], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)[0]


def detalla(ma: Malla, fotos, cams, esc, uv, avisa, pool, T=1024, vueltas=3):
    M = Mapa(uv, ma.tri, T)
    X = ma.X
    p0 = cams["frente"].pr(X)
    otras = [k for k in cams if k != "frente"]
    res = {}
    for vuelta in range(vueltas):
        nor = normales(X, ma.tri)
        A, _ = despliega(fotos["frente"].img, M.pon(cams["frente"].pr(X)))
        v0 = _se_ve(M, X, nor, cams["frente"])
        obs = [(cams["frente"], p0, np.full(ma.nv, 1.5e4), esc["frente"])]

        def mira(k):
            ve = _se_ve(M, X, nor, cams[k])
            sirve = M.pon(np.minimum(v0, ve)) > 0.22
            if sirve.mean() < 0.02:
                return k, None, None
            mp = M.pon(cams[k].pr(X))
            B, _ = despliega(fotos[k].img, mp)
            fl, c = flujo(A, B, sirve, T * (0.03 if vuelta else 0.05))
            _, mp2 = despliega(fotos[k].img, mp, fl)
            p, w = _toma(mp2, uv), _toma(c, uv) * np.minimum(v0, ve)
            w[~ma.usa] = 0
            postura(cams[k], X[ma.usa], p[ma.usa], w[ma.usa] + 1e-4, esc[k], 6)      # y de paso se afina la cámara
            return k, (fl, c), (cams[k], p, w * 1.2e4, esc[k])

        for k, r, ob in pool.map(mira, otras):
            res[k] = r
            if ob is not None:
                obs.append(ob)
        X = ma.resuelve(X, obs, suav=(3e6, 1e6, 4e5)[min(vuelta, 2)])
        avisa()
    ma.X = X
    return M, res


# ── 4. piel ──────────────────────────────────────────────────────────────────
def _bandas(ts, ms, n=6):
    """Mezcla por bandas: lo grueso se funde despacio y lo fino cambia de golpe, así no hay costuras ni borrones."""
    o = [None] * (n + 1)
    tot = None
    for t, m in zip(ts, ms):
        g, w = t.astype(np.float32), m.astype(np.float32)
        for i in range(n + 1):
            if i < n:
                g2 = cv2.pyrDown(g)
                lap = g - cv2.pyrUp(g2, dstsize=(g.shape[1], g.shape[0]))
            else:
                g2, lap = g, g
            o[i] = lap * w[..., None] if o[i] is None else o[i] + lap * w[..., None]
            if tot is None or len(tot) <= i:
                tot = (tot or []) + [w.copy()]
            else:
                tot[i] = tot[i] + w
            g, w = g2, (cv2.pyrDown(w) if i < n else w)
    r = o[n] / np.maximum(tot[n], 1e-4)[..., None]
    for i in range(n - 1, -1, -1):
        r = cv2.pyrUp(r, dstsize=(o[i].shape[1], o[i].shape[0])) + o[i] / np.maximum(tot[i], 1e-4)[..., None]
    return r


def _ganancia(a, b, w):
    """Que dos fotos tengan el mismo tono: la luz cambia al girarse."""
    q = w > 0.3
    if q.sum() < 200:
        return np.ones(3, np.float32)
    return np.clip(np.median(a[q], 0) / np.maximum(np.median(b[q], 0), 1), 0.6, 1.6).astype(np.float32)


def _dentro(sil, mp):
    """1 si ese punto de la piel cae dentro de tu silueta en la foto, con un margen para no coger pared."""
    if sil is None:
        return 1.0
    r = max(3, int(max(sil.shape) / 260)) | 1
    return _suave(0.75, 0.98, cv2.remap(cv2.blur(cv2.erode(sil, np.ones((r, r), np.uint8)), (r, r)), mp[..., 0], mp[..., 1], cv2.INTER_LINEAR, borderValue=0))


def piel(ma: Malla, fotos, cams, uv, res, T, sils):
    M = Mapa(uv, ma.tri, T)
    X, nor = ma.X, normales(ma.X, ma.tri)
    v0 = _se_ve(M, X, nor, cams["frente"])
    mp0 = M.pon(cams["frente"].pr(X))
    base, _ = despliega(fotos["frente"].img, mp0)
    base = base.astype(np.float32)
    ts, ws = [base], [np.maximum(M.pon(v0), 0) ** 1.5 * 1.6 * _dentro(sils["frente"], mp0)]
    r = T // 1024
    for k in cams:
        if k in ("frente", "arriba", "abajo") or res.get(k) is None:
            continue
        ve = M.pon(_se_ve(M, X, nor, cams[k]))
        if ve.max() < 0.3:
            continue
        fl = cv2.resize(res[k][0], (T, T), interpolation=cv2.INTER_LINEAR) * r
        t, mp = despliega(fotos[k].img, M.pon(cams[k].pr(X)), fl)
        ve = ve * _dentro(sils[k], mp)
        t = t.astype(np.float32) * _ganancia(base[::4, ::4], t.astype(np.float32)[::4, ::4], np.minimum(ve, ws[0])[::4, ::4])
        ts.append(np.where((ve > 0.12)[..., None], t, base))
        ws.append(cv2.GaussianBlur(np.where(ve > 0.12, ve, 0) ** 1.5, (0, 0), 6 * r))
    m = np.argmax(np.stack(ws), 0)
    o = _bandas(ts, [(m == i).astype(np.float32) for i in range(len(ts))]) if len(ts) > 1 else base
    o = _rellena(np.clip(o, 0, 255), M.den & (np.max(ws, 0) > 0.004))
    return np.clip(o, 0, 255).astype(np.uint8), M, [float((m == i)[M.den].mean()) for i in range(len(ts))]


# ── 5. gestos ────────────────────────────────────────────────────────────────
def cierre_base(v):
    """El párpado de arriba baja hasta el de abajo (sobre los 478 puntos)."""
    d = np.zeros((N, 3))
    for o, ps in enumerate(PARP):
        for n, (u, b) in enumerate(ps):
            h = v[b] - v[u]
            d[u], d[b], d[PLIEGUE[o][n]] = h * 1.02 + [0, 0, 0.01], -h * 0.04, h * 0.4
    return d


def zona(X, k):
    """Dónde puede mandar cada gesto: así cerrar los ojos no toca la boca, ni abrir la boca, la frente."""
    y, ojo = X[:, 1], [X[c].mean(0) for c in OJO]
    if k == "cierra":
        return np.max([np.exp(-((((X[:, 0] - c[0]) / 0.2) ** 2 + ((y - c[1] - 0.01) / 0.13) ** 2) ** 2)) for c in ojo], 0)
    if k == "cejas":
        return _suave(ojo[0][1] - 0.05, ojo[0][1] + 0.07, y)
    if k == "sonrisa":
        return _suave(X[105, 1] + 0.12, X[105, 1], y)
    return _suave(X[4, 1] + 0.14, X[4, 1] - 0.03, y)


def gesto(ma: Malla, F: Foto, F0: Foto, cam0: Camara, M: Mapa, uv, tex, k: str):
    """Lo que se mueve cada punto en este gesto y la foto desplegada con ese gesto."""
    X = ma.X
    w, B, s = canoniza(F)
    cam = Camara(cam0.R.copy(), cam0.t.copy(), cam0.f * max(F.W, F.H) / max(F0.W, F0.H), (F.W / 2, F.H / 2))
    pf, p = np.array(FIJOS), F.px()
    cam.t = np.array([(p[pf, 0].mean() - F.W / 2) / s, -(p[pf, 1].mean() - F.H / 2) / s, -cam.f / s]) - np.r_[X[pf].mean(0)[:2], 0]
    postura(cam, X[pf], p[pf], np.ones(len(pf)), s, 25)
    v0 = canoniza(F0)[0]
    dz = np.zeros(N)
    dz[:NL] = (w - v0)[:NL, 2]
    lm = np.zeros(ma.nv)
    lm[:NL] = 6e3
    lm[~ma.usa] = 0
    pd = baja(np.concatenate([p[:NL], np.zeros((10, 2))]), ma.padres, ma.nv)
    ancla = None
    if k == "cierra":
        ai, aq = [], []
        for o in range(2):                                     # el párpado de arriba llega justo hasta el de abajo
            ar, ab = ma.parpado(o)
            lar = lambda c: np.r_[0, np.cumsum(np.linalg.norm(np.diff(X[c], axis=0), axis=1))]
            sa, sb = lar(ar), lar(ab)
            q = np.stack([np.interp(sa / sa[-1], sb / sb[-1], X[ab, j]) for j in range(3)], 1)
            h = np.linalg.norm(q - X[ar], axis=1)[:, None]
            ai += ar[1:-1] + ab
            aq += [(q - h * [0, 0.13, -0.12])[1:-1], X[ab]]
        ancla = (np.array(ai), np.concatenate(aq), np.full(len(ai), 3e5))
    Y = ma.resuelve(X, [(cam, pd, lm, s)], 2e4, (baja(dz[:, None], ma.padres, ma.nv)[:, 0], 150.0), ancla, 3)
    nor = normales(Y, ma.tri)
    ve = _se_ve(M, Y, nor, cam)
    sirve = M.pon(ve) > 0.2
    base = cv2.resize(tex, (M.T, M.T), interpolation=cv2.INTER_AREA).astype(np.float32)
    sil = silueta(F)
    for paso in range(3):
        mp = M.pon(cam.pr(Y))
        t, _ = despliega(F.img, mp)
        sirve = M.pon(ve) * _dentro(sil, mp) > 0.2
        fl, c = flujo(base, t, sirve, M.T * (0.06, 0.04, 0.02)[paso])
        t, mp2 = despliega(F.img, mp, fl)
        if paso == 2:
            break
        cw = _toma(c, uv) * ve * (5e3, 1.2e4)[paso]
        cw[~ma.usa] = 0
        Y = ma.resuelve(X, [(cam, pd, lm * (0.3, 0.1)[paso], s), (cam, _toma(mp2, uv), cw, s)], (1e4, 4e3)[paso], (baja(dz[:, None], ma.padres, ma.nv)[:, 0], 150.0), ancla, 2)
    if k in ("sonrisa", "beso", "cejas") and juntos(F):              # labios juntos en la foto, labios juntos en el avatar
        c = np.zeros((N, 3))
        for a, b in PAREJAS:
            c[[a, b]] = (Y[a] + Y[b]) / 2 - Y[[a, b]]
        Y = Y + baja(c, ma.padres, ma.nv)
    D = Y - X
    # fuera el temblor de lo que no participa en el gesto
    l = np.linalg.norm(D, axis=1)
    mx = np.percentile(l[ma.usa], 99)
    par = gaussian_filter(M.pon(_suave(0.05, 0.22, l / mx)), 6)
    zo = zona(X, k)
    pv = _toma(par.astype(np.float32), uv) * zo
    if ancla is not None:
        pv[ancla[0]] = 1
        pv = np.maximum(pv, _toma(np.clip(cv2.GaussianBlur(M.pon(np.isin(np.arange(ma.nv), ancla[0]).astype(float)), (0, 0), 9) * 4, 0, 1), uv))
    D *= pv[:, None]
    # la piel: cuánto cambia cada zona respecto a tu cara tranquila
    t = t.astype(np.float32)
    r = (cv2.GaussianBlur(t, (0, 0), 1.2) + 6) / (cv2.GaussianBlur(base, (0, 0), 1.2) + 6)
    zm = M.pon(zo)
    quieto = cv2.erode((sirve & (zm < 0.3) & (M.pon(ve) > 0.5)).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    if quieto.sum() < 2000:
        quieto = sirve & (M.pon(l / mx) < 0.2)
    r /= np.median(r[quieto], 0) if quieto.sum() > 500 else 1    # la misma luz en las dos fotos
    pz = cv2.GaussianBlur((sirve * zm * _suave(0.05, 0.25, cv2.GaussianBlur(M.pon(l / mx), (0, 0), 12))).astype(np.float32), (0, 0), 8) * sirve
    pz = cv2.GaussianBlur(pz * _suave(0.22, 0.5, M.pon(ve)), (0, 0), 4)
    # en los párpados el cambio es grande de verdad; en el resto, un cambio enorme es que algo no casa
    pa = np.zeros(ma.nv)
    pa[[i for ps in PARP for u, _ in ps for i in (u,)] + PLIEGUE[0] + PLIEGUE[1]] = 1
    pa = cv2.GaussianBlur(M.pon(pa), (0, 0), 8)[..., None] * (3.0 if k == "cierra" else 0)
    pa = np.clip(pa, 0, 1)
    g = cv2.GaussianBlur(np.clip(r, 0.8, 1.22), (0, 0), 14)
    k2 = _suave(0.22, 0.36, np.abs(r / g - 1).max(-1))[..., None] * (1 - pa)      # una arruga no cambia tanto: eso es una mancha que no casa
    k2 = np.clip(cv2.GaussianBlur(cv2.dilate(k2.astype(np.float32), np.ones((9, 9), np.uint8)), (0, 0), 4), 0, 1)[..., None]
    r = r * (1 - k2) + g * k2
    r = 1 + (np.clip(r, 0.62 - 0.32 * pa, 1.5 + 0.5 * pa) - 1) * np.clip(pz, 0, 1)[..., None]
    return D, np.clip(r * 127.5, 0, 255).astype(np.uint8), cam, Y


# ── 6. ojos, dientes, luz ────────────────────────────────────────────────────
def _plano(cam, cx, cy, z, hw, hh, w, h):
    """Un rectángulo de la cara (a una profundidad fija) visto en la foto."""
    x, y = np.meshgrid((np.arange(w) + 0.5) / w * 2 - 1, 1 - (np.arange(h) + 0.5) / h * 2)
    P = np.stack([cx + x * hw, cy + y * hh, np.full_like(x, z)], -1)
    return cam.pr(P.reshape(-1, 3)).reshape(h, w, 2).astype(np.float32), P


def ojos(ma: Malla, F: Foto, cam: Camara):
    """El iris de verdad (completando lo que tapan los párpados) y el blanco del ojo con sus sombras."""
    A, B, ic, rs, bl, ir = 160, (256, 160), [], [], [], []
    tex = np.zeros((B[1], B[0] * 2 + A * 2, 3), np.uint8)
    X, px = ma.X, F.px()
    for o in range(2):
        lz = X[OJO[o]]
        c, hw = lz.mean(0), np.ptp(lz[:, 0]) * 0.62
        hh = hw * B[1] / B[0]
        mp, P = _plano(cam, c[0], c[1], c[2], hw, hh, *B)
        im = cv2.remap(F.img, mp[..., 0] - 0.5, mp[..., 1] - 0.5, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        g = cv2.GaussianBlur(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32), (0, 0), 1.2)
        esc = B[0] / (2 * hw)                                         # puntos de la imagen por unidad
        pp = cam.f / -cam.y(c[None])[0, 2]                            # píxeles de foto por unidad
        i0 = 468 + 5 * o
        q = px[i0:i0 + 5]
        # el detector llama 468 al iris del lado del ojo 33; si no cae dentro de este ojo, es el otro
        if np.linalg.norm(q[0] - cam.pr(c[None])[0]) > pp * hw * 1.3:
            q = px[473 - 5 * o:478 - 5 * o]
        r0 = np.linalg.norm(q[1:] - q[0], axis=1).mean() / pp * esc
        cen = cam.pr(c[None])[0]
        x0, y0 = B[0] / 2 + (q[0, 0] - cen[0]) / pp * esc, B[1] / 2 + (q[0, 1] - cen[1]) / pp * esc
        poli = np.stack([(lz[:, 0] - c[0]) * esc + B[0] / 2, B[1] / 2 - (lz[:, 1] - c[1]) * esc], 1)
        den = np.zeros(B[::-1], np.uint8)
        cv2.fillPoly(den, [np.round(poli * 16).astype(np.int32)], 1, shift=4)
        dentro = cv2.erode(den, np.ones((5, 5), np.uint8))
        # el borde del iris es donde más sube la luz al salir
        an = np.linspace(0, 2 * np.pi, 72, endpoint=False)
        mejor = (-1e9, x0, y0, r0)
        for r in np.linspace(0.8, 1.25, 16) * r0:
            for dx in np.linspace(-0.2, 0.2, 7) * r0:
                for dy in np.linspace(-0.2, 0.2, 7) * r0:
                    f = lambda k: map_coordinates(g, [y0 + dy + np.sin(an) * r * k, x0 + dx + np.cos(an) * r * k], order=1, mode="nearest")
                    v = map_coordinates(dentro.astype(np.float32), [y0 + dy + np.sin(an) * r * 1.1, x0 + dx + np.cos(an) * r * 1.1], order=0)
                    if v.sum() < 12:
                        continue
                    n = ((f(1.1) - f(0.88)) * v).sum() / v.sum() - 40 * (dx * dx + dy * dy) / r0 ** 2 - 25 * (r / r0 - 1) ** 2
                    if n > mejor[0]:
                        mejor = (n, x0 + dx, y0 + dy, r)
        _, xi, yi, ri = mejor
        # el iris, desenrollado: ángulo × radio
        rr = np.linspace(0, 1, 56)
        a2 = np.linspace(0, 2 * np.pi, 180, endpoint=False)
        YY, XX = yi + np.outer(rr, np.sin(a2)) * ri, xi + np.outer(rr, np.cos(a2)) * ri
        po = np.stack([map_coordinates(im[..., k].astype(np.float32), [YY, XX], order=1, mode="nearest") for k in range(3)], -1)
        ok = map_coordinates(dentro.astype(np.float32), [YY, XX], order=0) > 0.5
        lu = po.mean(-1)
        med = np.array([np.median(lu[i][ok[i]]) if ok[i].any() else np.nan for i in range(56)])
        med = np.where(np.isnan(med), np.nanmedian(med) if np.isfinite(med).any() else 60, med)
        ok &= lu < med[:, None] * 1.5 + 18                                                  # fuera los brillos de la ventana
        fila = np.stack([np.where(ok.any(1)[:, None], np.nanmedian(np.where(ok[..., None], po, np.nan), 1) if ok.any() else 60, 60)]).squeeze(0) if ok.any() else np.full((56, 3), 60.0)
        rel = np.where(ok[..., None], po, np.roll(po, 90, 1) * 0 + fila[:, None])
        k = cv2.GaussianBlur(ok.astype(np.float32), (0, 0), 2)[..., None]
        k = np.where(ok[..., None], np.clip(k * 1.6 - 0.6, 0, 1), 0)
        rel = rel * k + fila[:, None] * (1 - k)
        d = (np.arange(A) + 0.5) / A * 2 - 1
        dx, dy = np.meshgrid(d, d)
        R, th = np.hypot(dx, dy), np.arctan2(dy, dx) % (2 * np.pi)
        pol = np.concatenate([rel, rel[:, :2]], 1)
        iris = np.stack([map_coordinates(pol[..., c2], [np.clip(R, 0, 1) * 55, th / (2 * np.pi) * 180], order=1, mode="nearest") for c2 in range(3)], -1)
        # el blanco del ojo, sin iris
        yy, xx = np.mgrid[0:B[1], 0:B[0]]
        q2 = ((np.hypot(xx - xi, yy - yi) < ri * 1.14) & (cv2.dilate(den, np.ones((9, 9), np.uint8)) > 0)).astype(np.uint8)
        fuera = cv2.dilate(den, np.ones((3, 3), np.uint8)) == 0
        limpio = im.copy()
        limpio[fuera] = 0
        lim = cv2.inpaint(im, q2 | (cv2.dilate(q2, np.ones((3, 3), np.uint8)) & den), 7, cv2.INPAINT_TELEA)
        # el relleno no puede oscurecerse por los párpados: se acerca al blanco de los lados
        bq = (den > 0) & (q2 == 0) & (g > np.percentile(g[den > 0], 55))
        sat = np.ptp(im.astype(np.float32), axis=-1) / np.maximum(im.max(-1), 1)
        bq &= sat < max(0.22, np.percentile(sat[bq], 40) if bq.any() else 0.22)
        blanco = np.median(im[bq], 0) if bq.sum() > 20 else np.array([200, 205, 210.])
        k = cv2.GaussianBlur((q2 & den).astype(np.float32), (0, 0), 4)[..., None]
        som = 1 - 0.28 * _suave(0.25, -0.75, (yy - (B[1] / 2 - hh * esc * 0.45)) / (hh * esc))[..., None]
        lim = lim * (1 - 0.8 * k) + (blanco * som) * 0.8 * k
        tex[:, B[0] * o:B[0] * (o + 1)] = np.clip(lim, 0, 255)
        tex[:A, B[0] * 2 + A * o:B[0] * 2 + A * (o + 1)] = np.clip(iris, 0, 255)
        ic.append([float(c[0] + (xi - B[0] / 2) / esc), float(c[1] - (yi - B[1] / 2) / esc)])
        rs.append(float(ri / esc))
        bl.append(blanco)
        q3 = (R > 0.45) & (R < 0.85)
        ir.append(iris[q3].mean(0))
        tex_caja = [hw, hh]
        ic[-1] += [float(c[0]), float(c[1]), float(tex_caja[0]), float(tex_caja[1])]
    return tex, {"r": rs, "ic": ic, "iris": (np.mean(ir, 0)[::-1] / 255).round(3).tolist(), "blanco": (np.mean(bl, 0)[::-1] / 255).round(3).tolist()}


def parpados(X, F: Foto, cam: Camara):
    """El detector pone los párpados «más o menos»: aquí se llevan al borde de verdad, donde el ojo deja de ser ojo y empieza la piel."""
    X, W, H = X.copy(), 288, 180
    for o in range(2):
        lz = X[OJO[o]]
        c, hw = lz.mean(0), np.ptp(lz[:, 0]) * 0.72
        hh = hw * H / W
        mp, _ = _plano(cam, c[0], c[1], c[2], hw, hh, W, H)
        im = cv2.cvtColor(cv2.remap(F.img, mp[..., 0] - 0.5, mp[..., 1] - 0.5, cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE), cv2.COLOR_BGR2LAB).astype(np.float32)
        esc = W / (2 * hw)
        q = np.stack([(lz[:, 0] - c[0]) * esc + W / 2, H / 2 - (lz[:, 1] - c[1]) * esc], 1)
        den = np.zeros((H, W), np.uint8)
        cv2.fillPoly(den, [np.round(q).astype(np.int32)], 1)
        alto = np.ptp(q[:, 1])
        an = lambda r: cv2.dilate(den, np.ones((int(r) | 1, int(r) | 1), np.uint8))
        anillo = (an(alto * 1.9) > 0) & (an(alto * 0.9) == 0)
        if anillo.sum() < 300 or alto < 8:
            continue
        P = im[anillo]
        mu = np.median(P, 0)
        P = P[np.linalg.norm(P - mu, axis=1) < np.percentile(np.linalg.norm(P - mu, axis=1), 80)]
        ic = np.linalg.inv(np.cov(P.T) + np.eye(3) * 12)
        d = np.sqrt(np.einsum("...i,ij,...j->...", im - mu, ic, im - mu)).clip(0, 7).astype(np.float32)
        d = cv2.GaussianBlur(d, (0, 0), 1.5)
        ts, de = np.linspace(-0.3, 0.6, 46) * alto, np.zeros(16)
        for i in range(16):
            if i in (0, 8):
                continue
            sg = -1 if i < 8 else 1                                 # los de arriba suben y los de abajo bajan
            f = map_coordinates(d, [q[i, 1] + sg * ts, np.full(46, q[i, 0])], order=1, mode="nearest")
            g = -np.gradient(f) * np.exp(-(ts / (0.42 * alto)) ** 2)
            j = int(np.argmax(g))
            if g[j] > 0.12 and f[max(0, j - 4):j + 1].max() > 2.2:
                de[i] = ts[j]
        s = np.array([-1.0] * 9 + [1.0] * 7)
        for r in (slice(1, 8), slice(9, 16)):
            v = np.r_[0, de[r], 0]
            v = np.array([np.median(v[max(0, j - 1):j + 2]) for j in range(9)])
            de[r] = np.convolve(np.pad(v, 1), [0.25, 0.5, 0.25], "valid")[1:-1] + 0.05 * alto    # un pelín por fuera: en la piel no puede quedar ojo
        X[OJO[o], 1] += -s * de / esc
        if o < 2:                                                  # el pliegue acompaña a medias
            for j, (u, _) in enumerate(PARP[o]):
                X[PLIEGUE[o][j], 1] += 0.6 * de[OJO[o].index(u)] / esc
    return X


PAREJAS = ((191, 95), (80, 88), (81, 178), (82, 87), (13, 14), (312, 317), (311, 402), (310, 318), (415, 324))      # labio de arriba, labio de abajo


def juntos(F: Foto) -> bool:
    """¿Están cerrados los labios en esta foto? Lo dicen los píxeles, no los puntos: entre ellos no se ven ni dientes ni hueco."""
    p = np.round(F.px()[LABIO] * 16).astype(np.int32)
    d = np.zeros(F.img.shape[:2], np.uint8)
    cv2.fillPoly(d, [p], 1, shift=4)
    x, y, w, h = cv2.boundingRect(d)
    if d.sum() < 40:
        return True
    q = (slice(max(0, y - h), y + 2 * h), slice(x, x + w))
    hsv, m = cv2.cvtColor(F.img[q], cv2.COLOR_BGR2HSV).astype(np.float32), d[q] > 0
    lab = cv2.dilate(d[q], np.ones((max(3, h // 2 * 2 + 1),) * 2, np.uint8)) > m
    V, s = np.median(hsv[..., 2][lab]), np.median(hsv[..., 1][lab])
    return bool(((hsv[..., 2][m] < 0.45 * V) | ((hsv[..., 1][m] < 0.55 * s) & (hsv[..., 2][m] > 0.8 * V))).mean() < 0.3)


def sella(X, F: Foto):
    """Si en la foto de frente tienes la boca cerrada, en reposo los labios se tocan de verdad: sin rendija."""
    if F.b.get("jawOpen", 0) > 0.08 or F.b.get("mouthClose", 0) < 0 or np.linalg.norm(X[13] - X[14]) > 0.05:
        return X
    X = X.copy()
    for a, b in PAREJAS:
        X[a] = X[b] = (X[a] + X[b]) / 2
    return X


def dientes(ma: Malla, F: Foto, cam: Camara, Y):
    """Tus dientes: los de arriba van con la cabeza y los de abajo, con la mandíbula."""
    X, W, H = ma.X, 384, 224
    b0 = X[LABIO].mean(0)
    hw = abs(X[308, 0] - X[78, 0]) / 2 * 1.25
    hh = hw * H / W
    z = Y[LABIO, 2].mean() - 0.03
    mp, _ = _plano(cam, b0[0], b0[1], z, hw, hh, W, H)
    im = cv2.remap(F.img, mp[..., 0] - 0.5, mp[..., 1] - 0.5, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    lz = F.px()[LABIO]
    e = np.array([[W / 2, H / 2]]) + (lz - cam.pr(np.array([[b0[0], b0[1], z]]))) / (cam.f / -cam.y(np.array([[b0[0], b0[1], z]]))[0, 2]) * (W / (2 * hw))
    den = np.zeros((H, W), np.uint8)
    cv2.fillPoly(den, [np.round(e * 16).astype(np.int32)], 1, shift=4)
    if den.sum() < 0.03 * W * H:
        return None
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV).astype(np.float32)
    V, S = hsv[..., 2] / 255, hsv[..., 1] / 255
    ref = np.percentile(V[(den > 0) & (S < 0.36)], 85) if ((den > 0) & (S < 0.36)).sum() > 200 else 0.0
    es = (_suave(0.4, 0.62, V / max(ref, 0.2)) * _suave(0.42, 0.3, S)) * cv2.erode(den, np.ones((3, 3), np.uint8))
    if es.sum() < 0.12 * den.sum() or ref < 0.35:
        return None
    ys = np.nonzero((es[:, W // 2 - 60:W // 2 + 60] > 0.4).sum(1) > 12)[0]
    if len(ys) < 6:
        return None
    a, b = ys[0], ys[-1]
    fila = np.array([V[y, W // 2 - 70:W // 2 + 70][den[y, W // 2 - 70:W // 2 + 70] > 0].mean() if den[y, W // 2 - 70:W // 2 + 70].any() else 1 for y in range(H)])
    fila = gaussian_filter(fila, 1.5)
    q = np.arange(H)
    corte = int(np.argmin(np.where((q > a + 0.35 * (b - a)) & (q < b - 0.1 * (b - a)), fila + 0.25 * ((q - (a + 0.62 * (b - a))) / max(1, b - a)) ** 2, 9)))
    o = np.zeros((H, W * 2, 4), np.uint8)
    for i, m in enumerate((q[:, None] < corte, q[:, None] >= corte)):
        al = cv2.GaussianBlur((es * m).astype(np.float32), (0, 0), 1.0)
        # lo que tapa el labio se continúa, para que no aparezca un hueco si la boca se abre algo más
        w = (es * m > 0.5)
        col = _rellena(im.astype(np.float32), w if w.any() else den > 0)
        o[:, W * i:W * (i + 1), :3] = np.clip(col, 0, 255)
        ext = np.zeros((H, W), np.float32)
        for x in range(W):
            y = np.nonzero(w[:, x])[0]
            if len(y) > 3:
                n = int(0.10 * H)
                r = slice(max(0, y[0] - n), y[0] + 2) if i == 0 else slice(y[-1] - 1, min(H, y[-1] + n))
                ext[r, x] = 1
        o[:, W * i:W * (i + 1), 3] = np.clip(np.maximum(al * 1.15, cv2.GaussianBlur(ext, (0, 0), 1.5)), 0, 1) * 255
    # la mandíbula en esa foto ya estaba algo bajada: ese es el punto de partida de los de abajo
    baj = float(X[14, 1] - Y[14, 1])
    return o, {"hw": float(hw), "hh": float(hh), "baja": baj, "corte": float(1 - 2 * corte / H)}


def luz(tex, M: Mapa, nor):
    """De dónde te venía la luz (9 números). Al girarte, la sombra cambia como debe y no va pegada a la piel."""
    g = cv2.cvtColor(cv2.resize(tex, (M.T, M.T), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
    n = _u(M.pon(nor))[M.den][::37]
    y = g[M.den][::37]
    x, w_, z = n.T
    A = np.stack([np.ones_like(x), x, w_, z, x * w_, x * z, w_ * z, x * x - w_ * w_, 3 * z * z - 1], 1)
    w = np.ones(len(y))
    c = np.zeros(9)
    for _ in range(12):                                        # la piel lisa manda: cejas, labios y lunares se salen y dejan de contar
        c = np.linalg.solve((A * w[:, None]).T @ A + np.diag([1e-3] + [len(y) * 4e-3] * 3 + [len(y) * 2e-2] * 5), (A * w[:, None]).T @ y)
        r = y - A @ c
        w = 1 / (1 + (r / (1.4826 * np.median(np.abs(r)) + 1e-4)) ** 2)
    return [round(float(v), 4) for v in c / max(c[0], 1e-3)]


# ── 7. volumen de la cabeza ──────────────────────────────────────────────────
def _guiado(I, p, r, eps):
    k = (2 * r + 1, 2 * r + 1)
    m = lambda x: cv2.blur(x, k)
    mI, mP = m(I), m(p)
    a = (m(I * p) - mI * mP) / (m(I * I) - mI * mI + eps)
    return np.clip(m(a) * I + m(mP - a * mI), 0, 1)


def silueta(F: Foto):
    """La silueta del detector, ajustada a los bordes de verdad (pelo, orejas, hombros)."""
    if F.sil is None:
        return None
    e = 1100 / max(F.W, F.H)
    im = cv2.resize(F.img, None, fx=e, fy=e, interpolation=cv2.INTER_AREA)
    s = cv2.resize(F.sil, (im.shape[1], im.shape[0]), interpolation=cv2.INTER_LINEAR).astype(np.float32) / 255
    seguro, fuera = cv2.erode((s > 0.9).astype(np.uint8), np.ones((15, 15), np.uint8)), cv2.dilate((s > 0.1).astype(np.uint8), np.ones((21, 21), np.uint8)) == 0
    m = np.where(seguro > 0, cv2.GC_FGD, np.where(fuera, cv2.GC_BGD, np.where(s > 0.5, cv2.GC_PR_FGD, cv2.GC_PR_BGD))).astype(np.uint8)
    q = 0.5
    try:                                                       # recorte por color a media resolución: tarda poco y sigue el pelo
        mi = cv2.resize(m, None, fx=q, fy=q, interpolation=cv2.INTER_NEAREST)
        cv2.grabCut(cv2.resize(im, None, fx=q, fy=q, interpolation=cv2.INTER_AREA), mi, None, np.zeros((1, 65)), np.zeros((1, 65)), 2, cv2.GC_INIT_WITH_MASK)
        g = cv2.resize(((mi == 1) | (mi == 3)).astype(np.float32), (im.shape[1], im.shape[0]), interpolation=cv2.INTER_LINEAR)
        if abs(g.mean() - s.mean()) < 0.06:                    # si el color engaña (camiseta como el fondo), manda el detector
            s = 0.5 * s + 0.5 * g
    except cv2.error:
        pass
    a = _guiado(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255, s, 7, 1.5e-3)
    return cv2.resize(_suave(0.3, 0.8, a).astype(np.float32), (F.W, F.H), interpolation=cv2.INTER_LINEAR)


def casco(ma: Malla, fotos, cams, sils):
    """El volumen: desde el centro de la cabeza, cada rayo llega hasta donde todas las siluetas dicen que sigue habiendo cabeza."""
    ks = [k for k in cams if sils.get(k) is not None]
    if len([k for k in ks if k.startswith(("tres", "perfil"))]) < 2:
        return None
    X = ma.X[ma.usa]
    C = np.array([0, X[:, 1].max() * 0.35, -0.42])
    nt, nf = 96, 41
    th, fi = np.linspace(-np.pi, np.pi, nt, endpoint=False), np.radians(np.linspace(-45, 90, nf))
    T, P = np.meshgrid(th, fi)
    d = np.stack([np.cos(P) * np.sin(T), np.sin(P), np.cos(P) * np.cos(T)], -1)
    rs = np.linspace(0.15, 1.45, 196)
    den = np.ones((nf, nt, len(rs)), bool)
    pts = C + d[:, :, None] * rs[:, None]
    for k in ks:
        F, p = fotos[k], cams[k].pr(pts.reshape(-1, 3))
        s = cv2.resize(sils[k], None, fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA)
        x, y = (p[:, 0] / F.W * s.shape[1]).astype(int), (p[:, 1] / F.H * s.shape[0]).astype(int)
        fuera = (x < 0) | (y < 0) | (x >= s.shape[1]) | (y >= s.shape[0])
        den &= (fuera | (s[y.clip(0, s.shape[0] - 1), x.clip(0, s.shape[1] - 1)] > 0.5)).reshape(den.shape)
    r = rs[np.minimum(np.argmin(np.concatenate([den, np.zeros(den.shape[:2] + (1,), bool)], 2), 2), len(rs) - 1)]
    # por delante, justo detrás de tu cara
    q = X - C
    ra = np.linalg.norm(q, axis=1)
    i = ((np.arctan2(q[:, 0], q[:, 2]) + np.pi) / (2 * np.pi) * nt).round().astype(int) % nt
    j = ((np.degrees(np.arcsin(q[:, 1] / ra)) + 45) / 135 * (nf - 1)).round().astype(int)
    cara = np.full((nf, nt), 9.0)
    b = (j >= 0) & (j < nf)
    np.minimum.at(cara, (j[b], i[b]), ra[b] - 0.05)
    cara = np.minimum(cara, cv2.erode(cara.astype(np.float32), np.ones((3, 3), np.uint8)) + 0.03)
    r = np.minimum(r, 1.25)
    r = np.minimum(gaussian_filter(r, (1.6, 1.8), mode=("nearest", "wrap")), cara)
    r = np.minimum(gaussian_filter(r, (0.9, 0.9), mode=("nearest", "wrap")), cara)
    r = r * (1 - 0.45 * _suave(-12, -42, np.degrees(P)) * (cara > 8))              # por debajo de la oreja hay cuello, no cabeza
    r = gaussian_filter(r, (0.7, 0.7), mode=("nearest", "wrap"))
    G = C + d * r[..., None] * 0.985
    G = np.concatenate([G, G[:, :1]], 1)
    U, V = np.meshgrid(np.linspace(0, 1, nt + 1), np.linspace(1, 0, nf))
    idx = np.arange(nf * (nt + 1)).reshape(nf, nt + 1)
    a, b, c, e = idx[:-1, :-1].ravel(), idx[:-1, 1:].ravel(), idx[1:, :-1].ravel(), idx[1:, 1:].ravel()
    tri = np.concatenate([np.stack([a, b, c], 1), np.stack([b, e, c], 1)])
    # su piel: cada trozo, de la foto que lo ve de cara
    Tx, Ty = 1024, 512
    v, u = np.meshgrid(1 - (np.arange(Ty) + 0.5) / Ty, (np.arange(Tx) + 0.5) / Tx, indexing="ij")
    ge = lambda A: np.stack([map_coordinates(np.concatenate([A, A[:, :1]], 1)[..., k] if A.shape[1] == nt else A[..., k], [v * (nf - 1), u * nt], order=1) for k in range(3)], -1)
    P3 = ge(G / 1.0)
    n = np.cross(np.gradient(P3, axis=1), -np.gradient(P3, axis=0))
    n = _u(np.stack([gaussian_filter(n[..., k], 4) for k in range(3)], -1))
    n *= np.where((n * (P3 - C)).sum(-1, keepdims=True) < 0, -1, 1)
    ts, ws, base = [], [], None
    for k in sorted(ks, key=lambda k: ("frente", "tres1", "tres2", "perfil1", "perfil2", "arriba", "abajo").index(k)):
        if k in ("abajo",):
            continue
        cam, F = cams[k], fotos[k]
        p = cam.pr(P3.reshape(-1, 3)).reshape(Ty, Tx, 2).astype(np.float32)
        im = cv2.remap(F.img, p[..., 0], p[..., 1], cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
        s = cv2.remap(cv2.erode(sils[k], np.ones((5, 5), np.uint8)), p[..., 0], p[..., 1], cv2.INTER_LINEAR, borderValue=0)
        w = np.clip((n * _u(cam.centro() - P3)).sum(-1) - 0.12, 0, 1) ** 1.3 * _suave(0.6, 0.95, s) * (1.4 if k == "frente" else 1)
        if base is not None:
            q2 = np.minimum(w, np.max(ws, 0))
            im = im * _ganancia(base[::3, ::3], im[::3, ::3], (q2 * 2)[::3, ::3])
        ts.append(im)
        ws.append(w)
        m = np.argmax(np.stack(ws), 0)
        base = np.choose(m[..., None], ts) if len(ts) > 1 else im
    W = np.stack(ws)
    m, hay = np.argmax(W, 0), W.max(0) > 0.02
    # la mezcla da la vuelta a la cabeza: se ensancha para que no haya raya por detrás
    pad = 64
    bw = lambda A: np.concatenate([A[:, -pad:], A, A[:, :pad]], 1)
    ts = [_rellena(np.where(hay[..., None], np.where((W[i] > 0.02)[..., None], t, base), 0), hay) for i, t in enumerate(ts)]
    o = _bandas([bw(t) for t in ts], [bw((m == i).astype(np.float32)) for i in range(len(ts))], 5)[:, pad:-pad]
    o = _rellena(np.clip(o, 0, 255), hay)
    g = np.concatenate([G.reshape(-1, 3), np.stack([U, V], -1).reshape(-1, 2), np.ones((G.shape[0] * G.shape[1], 1))], 1)
    return {"g": g, "t": tri, "tex": np.clip(o, 0, 255).astype(np.uint8), "G": G, "C": C, "r": r, "th": th, "fi": fi}


def _mandibula(im, a, c, q, an):
    """La mandíbula de la foto, por su borde de verdad: desde el óvalo hacia fuera, donde más cambia la luz."""
    L = cv2.GaussianBlur(cv2.cvtColor(np.clip(im, 0, 255).astype(np.uint8), cv2.COLOR_BGR2GRAY), (0, 0), an / 250).astype(np.float32)
    n = 8
    t = np.arange(len(q) * n) / n
    p = np.stack([np.interp(t, np.arange(len(q) + 1), np.r_[q[:, k], q[0, k]]) for k in (0, 1)], 1)
    d = np.roll(p, -n, 0) - np.roll(p, n, 0)
    nn = np.stack([d[:, 1], -d[:, 0]], 1) / (np.linalg.norm(d, axis=1, keepdims=True) + 1e-6)
    if ((p - p.mean(0)) * nn).sum() < 0:
        nn = -nn
    r = np.arange(0, 0.1, 0.004)
    z = p[:, None] + nn[:, None] * (r * an)[None, :, None]
    v = cv2.remap(L, z[..., 0].astype(np.float32), z[..., 1].astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    g = np.abs(np.gradient(v, axis=1)) * np.exp(-(r / 0.08) ** 2)
    z2 = p[:, None] + nn[:, None] * ((r + 0.02) * an)[None, :, None]
    g *= cv2.remap(a.astype(np.float32), z2[..., 0].astype(np.float32), z2[..., 1].astype(np.float32), cv2.INTER_LINEAR, borderValue=0) > 0.9      # donde acaba el cuello empieza la pared: ese borde no es la mandíbula
    k = (g > 0.7 * g.max(1, keepdims=True)).argmax(1)
    e = np.where(g.max(1) > 1.2, r[k], 0.012)
    m = 2 * n + 1
    e = np.median(np.stack([np.roll(e, s) for s in range(-m, m + 1)]), 0)                      # un lunar o una barba no mandan: manda el conjunto
    e = np.stack([np.roll(e, s) for s in range(-n, n + 1)]).mean(0) + 0.003
    o = np.zeros_like(c)
    cv2.fillPoly(o, [np.round(p + nn * (e * an)[:, None]).astype(np.int32)], 1)
    return cv2.GaussianBlur(np.maximum(o, c).astype(np.float32), (0, 0), max(0.8, an / 350))


def cabeza(ma: Malla, F: Foto, cam: Camara, al, cas, Tx):
    """Pelo, orejas, cuello y hombros tal como salen en la foto de frente, con su relieve."""
    X = ma.X
    ov = X[OVALO]
    cz = cam.pr(np.zeros((1, 3)))[0]
    s = cam.f / -cam.y(np.zeros((1, 3)))[0, 2]
    lado = 2.7 * s
    x0, y0 = cz[0] - lado / 2, cz[1] - lado * 0.44
    M = np.array([[lado / Tx, 0, x0], [0, lado / Tx, y0]], np.float32)
    im = cv2.warpAffine(F.img, M, (Tx, Tx), flags=cv2.INTER_AREA | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
    if al is None:
        yy, xx = np.mgrid[0:F.H, 0:F.W]
        al = (np.hypot((xx - cz[0]) / s, (yy - cz[1]) / s + 0.05) < 0.78).astype(np.float32)
    a = cv2.warpAffine(al, M, (Tx, Tx), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderValue=0)
    # el color del borde es el tuyo, no el de la pared
    w = (a > 0.93).astype(np.float32)
    w = cv2.erode(w, np.ones((3, 3), np.uint8))
    b = cv2.GaussianBlur(im * w[..., None], (0, 0), Tx / 180) / (cv2.GaussianBlur(w, (0, 0), Tx / 180)[..., None] + 1e-3)
    k = _suave(0.98, 0.7, a)[..., None] * (cv2.GaussianBlur(w, (0, 0), Tx / 180)[..., None] > 0.02)
    im = im * (1 - k) + b * k
    # dos capas: la mandíbula se mueve con la cabeza y el cuello, que queda detrás, casi no se mueve
    men = float(ov[:, 1].min())
    q = (cam.pr(ov) - [x0, y0]) / lado * Tx
    c = np.zeros((Tx, Tx), np.uint8)
    cv2.fillPoly(c, [np.round(q).astype(np.int32)], 1)
    fila = (cam.pr(np.array([[0, men + 0.13, 0.0], [0, men - 0.2, 0.0]]))[:, 1] - y0) / lado * Tx
    ys = np.arange(Tx)[:, None]
    an = Tx / 2.7                                                  # puntos por ancho de cara
    fuera = cv2.distanceTransform(1 - c, cv2.DIST_L2, 5) / an      # a cuánto queda de tu cara
    baja_ = _suave(fila[0] - 0.05 * an, fila[0] + 0.05 * an, ys)
    al_a = a * (1 - baja_ * (1 - _mandibula(im, a, c, q, an)))
    im_b, al_b = im.copy(), a * _suave(fila[0], fila[0] + 0.06 * an, ys)
    # el cuello es una columna: su piel sale de debajo de la barbilla y sube, en espejo, por detrás de la mandíbula
    bar = q[np.argmax(q[:, 1])]
    yb, xb = int(bar[1] + 0.17 * an), int(np.clip(bar[0], 0, Tx - 1))
    if yb + 0.08 * an < Tx and (a[yb:yb + int(0.08 * an), xb] > 0.5).all():
        iz, de = [], []
        for y in range(yb, yb + int(0.08 * an), 4):
            f = a[y] > 0.5
            no = np.where(~f)[0]
            iz.append(max(no[no < xb], default=0))
            de.append(min(no[no > xb], default=Tx - 1))
        iz, de = float(np.median(iz)), float(np.median(de))
        ancho = lambda y: (a[y, int(max(0, iz - 0.25 * an)):int(de + 0.25 * an)] > 0.5).sum()
        sp = max(8, int(min(0.16 * an, Tx - 2 - yb)))
        sp = next((max(8, y - yb - 4) for y in range(yb, yb + sp, 4) if ancho(y) > 1.06 * (de - iz)), sp)          # antes de que empiece la ropa
        arr = np.arange(yb)
        k = (yb - arr) % (2 * sp)
        k = np.where(k < sp, k, 2 * sp - 1 - k)
        fr = _suave(0, 0.3 * an, yb - arr)[:, None, None]
        im_b[:yb] = im[yb + k] * (1 - 0.6 * fr) + im[yb:yb + sp].mean(0)[None] * 0.6 * fr
        xx = np.arange(Tx)
        col = np.clip((xx - iz) / 3, 0, 1) * np.clip((de - xx) / 3, 0, 1)
        al_b[:yb] = col[None] * _suave(bar[1] - 0.62 * an, bar[1] - 0.52 * an, arr)[:, None]
    G = 60
    u, v = np.meshgrid(np.linspace(0, 1, G), np.linspace(0, 1, G))
    px = np.stack([x0 + u * lado, y0 + v * lado], -1)
    ry = np.stack([(px[..., 0] - cam.c[0]) / cam.f, -(px[..., 1] - cam.c[1]) / cam.f, -np.ones_like(u)], -1)       # rayo por punto
    O = -cam.t
    enz = lambda z: O + ry * ((O[2] - z) / 1.0)[..., None]                                                        # el punto del rayo a esa profundidad
    P0 = enz(np.zeros_like(u))
    an = np.arctan2(ov[:, 1], ov[:, 0])
    o = np.argsort(an)
    A = np.arctan2(P0[..., 1], P0[..., 0])
    per = lambda y: np.interp(A, np.r_[an[o] - 2 * np.pi, an[o], an[o] + 2 * np.pi], np.tile(y[o], 3))
    rb, zb = per(np.hypot(ov[:, 0], ov[:, 1])), per(ov[:, 2])
    ro = np.hypot(P0[..., 0], P0[..., 1]) / rb
    z = np.where(ro < 1, zb - 0.03, zb - 0.03 - 0.5 * np.minimum(1.2, ro - 1))
    if cas is not None:                                        # con volumen de verdad, el relieve es el de tu cabeza
        zs = np.linspace(0.7, -1.1, 121)
        q = np.stack([enz(np.full_like(u, a)) for a in zs]) - cas["C"]                                            # cada rayo de la foto, a 121 profundidades
        r = np.linalg.norm(q, axis=-1)
        fi = np.degrees(np.arcsin(np.clip(q[..., 1] / r, -1, 1)))
        R = map_coordinates(np.concatenate([cas["r"], cas["r"][:, :1]], 1), [(fi + 45) / 135 * (len(cas["fi"]) - 1), (np.arctan2(q[..., 0], q[..., 2]) + np.pi) / (2 * np.pi) * len(cas["th"])], order=1, mode="nearest")
        d = np.where(fi > -44, R - r, -9)
        toca = (d > 0).any(0)
        i = np.where(toca, np.argmax(d > 0, 0), np.argmax(d, 0))                                                   # donde entra; si pasa rozando, donde más se acerca
        zc = zs[i]
        z2 = np.where(ro < 1.02, z, zc)
        k = _suave(1.0, 1.12, ro)
        z2 = z * (1 - k) + z2 * k
        z = gaussian_filter(np.where(d.max(0) > -0.25, z2, np.minimum(z, zc)), 0.8)
    P = enz(z)
    g = np.concatenate([P.reshape(-1, 3), np.stack([u, v], -1).reshape(-1, 2), np.ones((G * G, 1))], 1)          # esta capa va entera con la cabeza
    idx = np.arange(G * G).reshape(G, G)
    a1, b1, c1, d1 = idx[:-1, :-1].ravel(), idx[:-1, 1:].ravel(), idx[1:, :-1].ravel(), idx[1:, 1:].ravel()
    t = np.stack([np.stack([a1, b1, c1], 1), np.stack([b1, d1, c1], 1)], 1).reshape(-1, 3)
    Pn = enz(np.full_like(u, -0.33))
    gn = g.copy()
    gn[:, :3] = Pn.reshape(-1, 3)
    gn[:, 5] = (0.4 - 0.26 * _suave(men - 0.05, men - 0.45, Pn[..., 1])).reshape(-1)
    capa = lambda i, al: np.dstack([np.clip(i, 0, 255), al * 255]).astype(np.uint8)
    return capa(im, al_a), g, t, men, capa(im_b, al_b), gn


# ── todo junto ───────────────────────────────────────────────────────────────
def _jpg(im, q=92): return cv2.imencode(".jpg", im, [cv2.IMWRITE_JPEG_QUALITY, q])[1].tobytes()
def _webp(im, q=90): return cv2.imencode(".webp", im, [cv2.IMWRITE_WEBP_QUALITY, q])[1].tobytes()


def empaqueta(cab: dict, partes: list) -> bytes:
    cab["p"] = [[n, t, len(b)] for n, t, b in partes]
    j = json.dumps(cab, ensure_ascii=False, separators=(",", ":")).encode()
    j += b" " * (-(8 + len(j)) % 4)
    return b"LR02" + struct.pack("<I", len(j)) + j + b"".join(b for _, _, b in partes)


def reconstruye(fotos: dict[str, Foto], aristas, avisa: Optional[Callable[[float, str], None]] = None) -> tuple[bytes, dict]:
    with ThreadPoolExecutor(max_workers=min(4, os.cpu_count() or 1)) as pool:
        return _reconstruye(fotos, aristas, avisa, pool)


def _reconstruye(fotos, aristas, avisa, pool) -> tuple[bytes, dict]:
    t0, tm = time.perf_counter(), {}
    marca = {"n": 0.0}

    def di(p, t):
        tm[t] = round(time.perf_counter() - t0, 1)
        marca["n"] = p
        if avisa:
            avisa(p, t)
    if "frente" not in fotos:
        raise ValueError("Falta la foto de frente")
    tri = triangulos(aristas)
    di(0.03, "Buscando dónde estaba el móvil en cada foto")
    F0 = fotos["frente"]
    quietas = {k: fotos[k] for k in QUIETAS if k in fotos}
    Xl, cams, esc, err = haces(quietas, tri)
    di(0.12, "Dividiendo la malla")
    Xl = sella(parpados(Xl, F0, cams["frente"]), F0)
    ma = Malla(Xl, tri)
    ce = baja(cierre_base(ma.X[:N]), ma.padres, ma.nv)
    v = ma.X + 0.6 * ce                                        # con los ojos medio cerrados, los párpados tienen sitio en la piel
    t, y = np.arctan2(v[:, 0], v[:, 2] + 0.55), v[:, 1]
    us = ma.usa
    uv = np.stack([0.01 + 0.98 * (t - t[us].min()) / np.ptp(t[us]), 0.01 + 0.98 * (y[us].max() - y) / np.ptp(y[us])], 1).clip(0, 1)
    di(0.15, "Midiendo el relieve de tu cara")
    M1, res = detalla(ma, quietas, cams, esc, uv, lambda: di(min(0.4, marca["n"] + 0.08), "Midiendo el relieve de tu cara"), pool)
    # vuelve a la unidad: ancho de la cara = 1
    di(0.42, "Mezclando la piel de todas las fotos")
    T = 4096 if esc["frente"] > 1700 else 2048
    sils = dict(zip(quietas, pool.map(silueta, quietas.values())))
    tex, MT, reparto = piel(ma, quietas, cams, uv, res, T, sils)
    di(0.55, "Aprendiendo tus gestos")
    D, R, cal, din = {}, {}, {}, None
    MED = {"abre": ("jawOpen",), "cierra": ("eyeBlinkLeft", "eyeBlinkRight"), "sonrisa": ("mouthSmileLeft", "mouthSmileRight"), "beso": ("mouthPucker",), "cejas": ("browInnerUp",)}
    hechos = {k: fotos[k] for k in GESTOS + ("dientes",) if k in fotos}
    tareas = {k: pool.submit(gesto, ma, F, F0, cams["frente"], M1, uv, tex, k) for k, F in hechos.items()}
    for i, k in enumerate(hechos):
        d, r, cam, Y = tareas[k].result()
        if k == "dientes":
            din = dientes(ma, fotos[k], cam, Y)
        else:
            D[k], R[k] = d, r
            med = lambda F: float(np.mean([F.b.get(q, 0) for q in MED[k]]))
            cal[k] = [round(med(F0), 3), round(med(fotos[k]), 3)]
        di(0.55 + 0.04 * (i + 1), "Aprendiendo tus gestos")
    di(0.8, "Ojos y luz")
    otex, oj = ojos(ma, F0, cams["frente"])
    nor = normales(ma.X, ma.tri)
    sh = luz(tex, M1, nor)
    di(0.85, "Dando volumen a la cabeza")
    cas = casco(ma, quietas, cams, sils)
    di(0.94, "Pelo, orejas y hombros")
    ctex, g, gt, men, ntex, gn = cabeza(ma, F0, cams["frente"], sils["frente"], cas, 1536 if esc["frente"] > 900 else 1024)
    di(0.97, "Guardando")
    X = ma.X
    bor = baja(np.where(np.isin(np.arange(N), OVALO), 0.0, 1.0)[:, None], ma.padres, ma.nv)[:, 0]
    pf = np.concatenate(ma.padres)
    i16 = lambda a: np.clip(np.round(np.asarray(a) * 12000), -32767, 32767).astype("<i2").tobytes()
    u16 = lambda a: np.clip(np.round(np.asarray(a) * 65535), 0, 65535).astype("<u2").tobytes()
    t16 = lambda a: np.asarray(a).astype("<u2").tobytes()
    partes = [("v0", "s", i16(X)), ("uv", "u", u16(uv)), ("tri", "t", t16(ma.tri)), ("tri0", "t", t16(tri)), ("padres", "t", t16(pf)), ("bor", "u", u16(bor))]
    partes += [("exp." + k, "s", i16(d)) for k, d in D.items()] + [("g", "s", i16(g)), ("gt", "t", t16(gt)), ("ng", "s", i16(gn))]
    if cas is not None:
        partes += [("cg", "s", i16(cas["g"])), ("ct", "t", t16(cas["t"])), ("casco", "i", _jpg(cas["tex"]))]
    partes += [("tex", "i", _jpg(tex, 93)), ("ctex", "i", _webp(ctex)), ("ntex", "i", _webp(cv2.resize(ntex, (1024, 1024), interpolation=cv2.INTER_AREA))), ("otex", "i", _jpg(otex, 95))]
    partes += [("rat." + k, "i", _jpg(r, 90)) for k, r in R.items()]
    if din is not None:
        partes.append(("dientes", "i", _webp(din[0], 92)))
    med = np.median(tex[MT.den][::97], 0)[::-1] / 255
    di(1.0, "Listo")
    info = {"puntos": int(us.sum()), "triangulos": len(ma.tri), "fotos": len(fotos), "textura": T, "error_puntos": [round(e, 4) for e in err],
            "reparto": [round(x, 2) for x in reparto], "segundos": round(time.perf_counter() - t0, 1), "volumen": cas is not None, "dientes": din is not None}
    cab = {"version": 2, "piel": med.round(3).tolist(), "ojos": oj, "propios": list(D), "estilo": {}, "men": men, "nv": ma.nv, "sh": sh, "cal": cal,
           "dientes": din[1] if din else None, "dist": round(float(cams["frente"].centro()[2]), 3), "info": info, "gc": int(np.sqrt(len(g)))}
    b = empaqueta(cab, partes)
    return b, {**info, "_": {"ma": ma, "cams": cams, "tm": tm, "uv": uv, "cas": cas, "D": D, "esc": esc}}


# ── proceso aparte: entra por stdin y sale por stdout, sin tocar el disco ────
def _hijo() -> None:
    import sys
    sal, ent = sys.stdout.buffer, sys.stdin.buffer
    sys.stdout = sys.stderr

    def di(x: dict, b: bytes = b"") -> None:
        sal.write(json.dumps(x, ensure_ascii=False).encode() + b"\n" + b)
        sal.flush()
    try:
        if hasattr(os, "nice"):
            os.nice(10)
        cab = json.loads(ent.readline())
        fotos = {}
        for f in cab["fotos"]:
            im = cv2.imdecode(np.frombuffer(ent.read(f["n"]), np.uint8), cv2.IMREAD_COLOR)
            s = cv2.imdecode(np.frombuffer(ent.read(f["s"]), np.uint8), cv2.IMREAD_GRAYSCALE) if f["s"] else None
            if im is None:
                raise ValueError("Una de las fotos no se puede leer")
            if cab.get("espejo"):                              # los puntos y la silueta ya vienen dados la vuelta
                im = im[:, ::-1].copy()
            fotos[f["k"]] = Foto(im, np.array(f["m"], float).reshape(-1, 3), s, f["b"])
        b, info = reconstruye(fotos, cab["aristas"], lambda p, t: di({"p": round(p, 3), "t": t}))
        info.pop("_", None)
        di({"n": len(b), "info": info}, b)
    except ValueError as e:
        di({"error": str(e) if str(e)[:1].isupper() else "Estas fotos no encajan entre sí: repítelas con la misma luz."})
    except Exception as e:                                     # noqa: BLE001 — el ordenador tiene que saber que ha fallado
        di({"error": "No he podido montar la cara con estas fotos.", "tipo": type(e).__name__})


if __name__ == "__main__":
    _hijo()
