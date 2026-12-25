# -*- coding: utf-8 -*-
"""Spec 061: «mil miradas», una foto buena a partir de muchas imágenes malas de la cámara del ordenador."""
import io
import json
import re
import struct
import time
from pathlib import Path

import cv2
import numpy as np
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image

from app import lumi_escaner as X, lumi_miradas as Q, lumi_share as S
from app.lumi_cara3d import OVALO

LAB = Path(__file__).resolve().parents[1] / "app/lab_static"
R = "/assistant/lab/escaner"
W, H = 480, 360


@pytest.fixture()
def c(monkeypatch):
    monkeypatch.setattr(X, "_mal", {})
    monkeypatch.setattr(S, "addresses", lambda: [{"ip": "192.168.1.10", "kind": "wifi"}])
    app = FastAPI()
    app.include_router(X.router, prefix="/assistant")
    yield TestClient(app)
    X.cierra()


def cara():
    """478 puntos con forma de cara: un óvalo con las mejillas, la frente y la barbilla donde tocan."""
    g = np.random.default_rng(3)
    a, r = g.uniform(0, 6.283, 478), np.sqrt(g.uniform(0, .9, 478))
    p = np.stack([W / 2 + 88 * r * np.cos(a), H / 2 + 112 * r * np.sin(a), 30 * (r - 1)], 1)
    for i, k in enumerate(OVALO):
        t = i / len(OVALO) * 6.283 - 1.571
        p[k] = [W / 2 + 92 * np.cos(t), H / 2 + 118 * np.sin(t), 0]
    for k, x, y in ((234, -92, 0), (454, 92, 0), (162, -84, -60), (389, 84, -60), (132, -84, 60), (361, 84, 60)):
        p[k] = [W / 2 + x, H / 2 + y, 0]
    return p


def rafaga(n=20, z=4):
    """La verdad, a lo grande, y lo que vería de ella una cámara: temblorosa, borrosa, con grano y comprimida."""
    g = np.random.default_rng(1)
    v = np.full((H * z, W * z, 3), (150, 175, 205), np.uint8)
    cv2.ellipse(v, (W * z // 2, H * z // 2), (95 * z, 121 * z), 0, 0, 360, (120, 150, 200), -1)
    for _ in range(260):
        x, y, t = g.integers(140 * z, 340 * z), g.integers(60 * z, 300 * z), int(g.integers(8, 30))
        cv2.circle(v, (int(x), int(y)), t, tuple(int(q) for q in g.integers(60, 230, 3)), -1, cv2.LINE_AA)
    p, ims, ms, afin = cara(), [], [], []
    for i in range(n):
        a, (dx, dy) = g.normal(0, .006), g.normal(0, .8, 2)
        M = cv2.getRotationMatrix2D((W * z / 2, H * z / 2), np.degrees(a), 1)
        M[:, 2] += [dx * z, dy * z]
        im = cv2.GaussianBlur(cv2.warpAffine(v, M, (W * z, H * z), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), (0, 0), .6 * z)
        im = np.clip(cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA) + g.normal(0, 14, (H, W, 3)), 0, 255).astype(np.uint8)
        ims.append(cv2.imdecode(cv2.imencode(".jpg", im, [1, 88])[1], 1))
        m = np.concatenate([(np.c_[p[:, :2] * z, np.ones(478)] @ M.T) / z + g.normal(0, .35, (478, 2)), p[:, 2:]], 1)
        ms.append(m / [W, H, W])
        afin.append(M)
    return v, ims, ms, afin


def test_muchas_miradas_ven_mas_que_la_mejor():
    v, ims, ms, afin = rafaga()
    f = Q.funde(ims, ms)
    e, b = f.escala, f.mejor
    assert e == 2 and f.foto.shape == (H * 2, W * 2, 3) and f.usadas >= 15
    verdad = cv2.resize(cv2.warpAffine(v, afin[b], (W * 4, H * 4), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), (W * 2, H * 2), interpolation=cv2.INTER_AREA)
    q = np.s_[H - 180:H + 180, W - 150:W + 150]
    err = lambda a: float(np.sqrt(np.mean((a[q].astype(float) - verdad[q]) ** 2)))
    una = err(cv2.resize(ims[b], (W * 2, H * 2), interpolation=cv2.INTER_CUBIC))
    assert err(f.foto) < 0.85 * una                                                              # bastante menos error que la mejor de las imágenes sueltas


def test_un_parpadeo_no_deja_rastro():
    _, ims, ms, _ = rafaga(12)
    limpia = Q.funde(ims, ms)
    malas = [i for i in range(12) if i != limpia.mejor][:2]
    for i in malas:
        ims[i] = cv2.ellipse(ims[i].copy(), (W // 2, H // 2 - 30), (30, 14), 0, 0, 360, (20, 20, 20), -1)
    f = Q.funde(ims, ms)
    ojo = lambda a: a.foto[(H // 2 - 36) * 2:(H // 2 - 24) * 2, (W // 2 - 18) * 2:(W // 2 + 18) * 2].astype(float).mean()
    assert f.mejor not in malas and abs(ojo(f) - ojo(limpia)) < 6


def test_con_una_sola_imagen_no_inventa():
    _, ims, ms, _ = rafaga(1)
    f = Q.funde(ims, ms)
    assert f.usadas == 1 and np.array_equal(f.foto, cv2.resize(ims[0], None, fx=f.escala, fy=f.escala, interpolation=cv2.INTER_CUBIC))


# ── La ráfaga y su proceso ───────────────────────────────────────────────────
def jpg(w=640, h=480, t=120):
    b = io.BytesIO()
    Image.new("RGB", (w, h), (t, 100, 90)).save(b, "JPEG")
    return b.getvalue()


def paquete(js, m=None):
    h = json.dumps({"n": [len(j) for j in js]}).encode()
    m = np.full((len(js), 1434), .5, "<f4") if m is None else m
    return struct.pack("<I", len(h)) + h + m.tobytes() + b"".join(js)


def espera(c, k, s=20):
    for _ in range(s * 10):
        d = c.get(R).json()
        if k in d["fotos"] and not d["fundiendo"]:
            return d
        time.sleep(.1)
    raise AssertionError("no llega")


def test_solo_entra_la_camara_de_este_ordenador(c):
    a = c.post(R + "?camara=true").json()
    assert a["dirs"] == [] and X._S["e"]["t"] not in json.dumps(a) + c.get(R).text                 # sin clave a la vista no entra ningún móvil
    fuera = TestClient(c.app, client=("192.168.1.50", 4000))
    assert fuera.post(R + "/rafaga?paso=frente", content=paquete([jpg()])).status_code == 403
    c.post(R)
    assert c.post(R + "/rafaga?paso=frente", content=paquete([jpg()])).status_code == 409          # el escaneo con el móvil no usa ráfagas


def test_una_rafaga_rara_no_entra(c, monkeypatch):
    c.post(R + "?camara=true")
    va = lambda d, p="frente": c.post(f"{R}/rafaga?paso={p}", content=d).status_code
    nan = np.full((1, 1434), np.nan, "<f4")
    assert va(b"") == va(b"hola") == va(b"\xff\xff\xff\xff" + b"x" * 50) == va(paquete([jpg()])[:-5]) == va(paquete([jpg()], nan)) == va(paquete([jpg()] * 41)) == 422
    assert va(paquete([b"nada"])) == 415 and va(paquete([jpg()]), "otro") == 422
    monkeypatch.setattr(X, "MAX_RAFAGA", 1000)
    assert va(paquete([jpg()])) == 413 and c.get(R).json()["fotos"] == {}


def test_la_rafaga_se_funde_en_otro_proceso_y_al_cerrar_no_queda_nada(c):
    _, ims, ms, _ = rafaga(8)
    ims = [cv2.imencode(".jpg", cv2.resize(i, (640, 480)))[1].tobytes() for i in ims]
    c.post(R + "?camara=true")
    assert c.post(R + "/rafaga?paso=frente", content=paquete(ims, np.array(ms, "<f4").reshape(8, -1))).json() == {"ok": True, "vistas": 8}
    e, d = X._S["e"], espera(c, "frente", 40)
    foto = Image.open(io.BytesIO(c.get(R + "/foto/frente").content))
    assert foto.size == (1280, 960) and d["miradas"]["frente"]["usadas"] >= 4
    c.delete(R)
    e["funde"].wait(5)
    assert e["fotos"] == e["mm"] == {} and e["funde"].returncode is not None and c.get(R).status_code == 410


def test_si_no_se_puede_fundir_vale_una_imagen_suelta(c, monkeypatch, tmp_path):
    (tmp_path / "app").mkdir()
    (tmp_path / "app/lumi_miradas.py").write_text("raise SystemExit(3)", "utf-8")
    monkeypatch.setattr(X, "RAIZ", tmp_path)
    c.post(R + "?camara=true")
    js = [jpg(t=t) for t in (60, 120, 200)]
    c.post(R + "/rafaga?paso=beso", content=paquete(js))
    d = espera(c, "beso")
    assert c.get(R + "/foto/beso").content == js[1] and d["miradas"]["beso"]["usadas"] == 1


def test_la_guia_avisa_se_puede_dejar_y_no_manda_nada_fuera():
    js, h = (LAB / "miradas.js").read_text("utf-8"), (LAB / "rostro.html").read_text("utf-8")
    assert set(re.findall(r"fetch\(([^,]+)", js)) == {"'/tts'"} and "toDataURL" not in js            # por la red solo va el texto de las indicaciones
    assert "● Cámara encendida" in js and "Escape" in js and "aria-modal" in js and "prefers-reduced-motion" in js
    assert re.findall(r"localStorage\.setItem\((\w+)", js) == ["k"] and set(re.findall(r"marca\('([^']+)'", js)) == {"lumi.miradas.luz", "lumi.miradas.voz"}
    assert "miradas.js" not in h and 'id="mil"' in h and 'id="scan"' in h                             # se carga solo si se usa, y el escaneo rápido sigue ahí
    pasos = set(re.findall(r"^    (\w+): \['", js, re.M))
    assert pasos == set(X.PASOS)


def test_si_se_corta_a_medias_no_se_monta_sin_preguntar():
    """Cambiar de pestaña apaga la cámara: lo hecho se guarda y se puede seguir por donde iba."""
    js = (Path(__file__).resolve().parents[1] / "app" / "lab_static" / "escaner.js").read_text(encoding="utf-8")
    assert "!grabando && !corte && !E.fundiendo.length" in js and "Seguir por donde iba" in js
