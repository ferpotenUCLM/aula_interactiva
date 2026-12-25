# -*- coding: utf-8 -*-
"""Spec 060: el escaneo con las fotos del móvil, el avatar junto a la charla y el ánimo de la clase por lo que se escribe."""
import base64
import io
import json
import re
import time
from collections import Counter
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image

from app import lumi_animo as N, lumi_aula as A, lumi_embed as E, lumi_escaner as X, lumi_lab as W, lumi_live as L, lumi_personas as P, lumi_share as S
from tests.animo_gold import EXAMEN

needs_model = pytest.mark.skipif(not E.available(), reason="modelo multilingual-e5-small no descargado")
APP = Path(__file__).resolve().parents[1] / "app"
LAB = APP / "lab_static"
R = "/assistant/lab/escaner"


@pytest.fixture()
def c(monkeypatch, tmp_path):
    monkeypatch.setattr("app.config.DATA_DIR", tmp_path)
    monkeypatch.setattr(X, "_mal", {})
    monkeypatch.setattr(S, "addresses", lambda: [{"ip": "192.168.1.10", "kind": "wifi"}])
    for k, v in {"questions": [], "marks": []}.items():
        monkeypatch.setitem(A._S, k, v)
    monkeypatch.setattr(L, "_backlog", [])
    app = FastAPI()
    for r in (X.router, W.router, N.router):
        app.include_router(r, prefix="/assistant")
    app.include_router(W.page_router)
    yield TestClient(app)
    X.cierra()


def movil(c, ip="192.168.1.50"):
    return TestClient(c.app, client=(ip, 4000))


def jpg(w=900, h=1200):
    b = io.BytesIO()
    Image.new("RGB", (w, h), (120, 100, 90)).save(b, "JPEG")
    return b.getvalue()


def abre(c):
    d = c.post(R).json()
    t = d["dirs"][0]["url"].split("#")[1]
    m = movil(c)
    k = m.post(R + "/hola", json={"t": t}).json()["movil"]
    return m, t, {"X-Escaner": k}


# ── Escanear con el móvil ────────────────────────────────────────────────────
def test_la_clave_es_de_un_solo_movil(c):
    m, t, k = abre(c)
    assert t not in c.get(R).text and movil(c, "192.168.1.51").post(R + "/hola", json={"t": t}).status_code == 409
    assert m.post(R + "/hola", json={"t": t, "movil": k["X-Escaner"]}).status_code == 200                    # el mismo móvil puede volver a entrar
    assert m.post(R + "/hola", json={"t": "otra"}).status_code == 403 and m.get(R + "/pasos").status_code == 403


def test_adivinar_la_clave_se_corta(c):
    abre(c)
    z = movil(c, "192.168.1.66")
    r = [z.post(R + "/hola", json={"t": f"x{i}"}).status_code for i in range(X.FALLOS + 1)]
    assert r[0] == 403 and r[-1] == 429


def test_desde_fuera_no_se_ve_ninguna_foto(c):
    m, _, k = abre(c)
    assert m.post(R + "/sube?paso=frente", content=jpg(), headers=k).status_code == 200
    for v, u in (("post", ""), ("get", ""), ("delete", ""), ("get", "/foto/frente"), ("get", "/cara")):
        assert getattr(m, v)(R + u, headers=k).status_code == 403, u
    assert c.get(R + "/foto/frente").headers["cache-control"] == "no-store"


def test_solo_entran_fotos_de_un_tamano_sensato(c, monkeypatch):
    m, _, k = abre(c)
    sube = lambda d, p="frente": m.post(f"{R}/sube?paso={p}", content=d, headers=k).status_code
    assert sube(b"hola") == 415 and sube(jpg(100, 100)) == 422 and sube(jpg(), "otro") == 422
    monkeypatch.setattr(X, "MAX_FOTO", 1000)
    assert sube(jpg()) == 413 and c.get(R).json()["fotos"] == {}


def test_un_juicio_viejo_no_cuenta_para_una_foto_nueva(c):
    m, _, k = abre(c)
    for _ in range(2):
        m.post(R + "/sube?paso=frente", content=jpg(), headers=k)
    c.post(R + "/veredicto", json={"paso": "frente", "v": 1, "nota": "mal", "texto": "Borrosa"})
    assert m.get(R + "/pasos", headers=k).json()["pasos"]["frente"]["nota"] == "mirando"
    c.post(R + "/veredicto", json={"paso": "frente", "v": 2, "nota": "bien"})
    assert m.get(R + "/pasos", headers=k).json()["pasos"]["frente"]["nota"] == "bien"


def test_al_cerrar_no_queda_nada_y_el_movil_se_entera(c):
    m, _, k = abre(c)
    m.post(R + "/sube?paso=frente", content=jpg(), headers=k)
    e = X._S["e"]
    c.delete(R)
    r = m.get(R + "/pasos", headers=k)
    assert e["fotos"] == {} and r.status_code == 410 and r.headers["cache-control"] == "no-store"            # sin esto, el navegador recuerda el 410


def test_caduca_sola(c):
    m, _, k = abre(c)
    X._S["e"]["fin"] = time.monotonic() - 1
    assert m.get(R + "/pasos", headers=k).status_code == 410 and X._S["e"] is None


def _montar(c, k, m):
    for p in X.HACEN_FALTA:
        assert m.post(f"{R}/sube?paso={p}", content=jpg(), headers=k).status_code == 200
    cuerpo = {"aristas": [[i % 478, (i + 1) % 478] for i in range(400)], "puntos": {p: {"m": [0.5] * 1434} for p in X.HACEN_FALTA}}
    assert c.post(R + "/monta", json={**cuerpo, "puntos": {"frente": cuerpo["puntos"]["frente"]}}).status_code == 422       # faltan lados
    assert c.post(R + "/monta", json=cuerpo).json() == {"ok": True, "fotos": 3}
    for _ in range(300):
        d = c.get(R).json()
        if d["motor"]["estado"] != "montando":
            return d
        time.sleep(0.1)
    raise AssertionError("no acaba")


def test_al_montar_la_cara_se_borran_las_fotos(c, monkeypatch, tmp_path):
    (tmp_path / "app").mkdir()
    (tmp_path / "app/lumi_cara3d.py").write_text("""import sys, json
c = json.loads(sys.stdin.buffer.readline()); r = sys.stdin.buffer.read(); assert len(r) == sum(f["n"] + f["s"] for f in c["fotos"])
print(json.dumps({"p": .5, "t": "A medias"}), flush=True); b = b"LR02" + b"x" * 90000
print(json.dumps({"n": len(b), "info": {"nv": 1}}), flush=True); sys.stdout.buffer.write(b); sys.stdout.flush()""", "utf-8")
    monkeypatch.setattr(X, "RAIZ", tmp_path)
    m, _, k = abre(c)
    d = _montar(c, k, m)
    assert d["lista"] and d["fotos"] == {} and len(c.get(R + "/cara").content) == 90004
    assert m.post(R + "/sube?paso=beso", content=jpg(), headers=k).status_code == 409
    assert [p.name for p in tmp_path.iterdir()] == ["app"]                                                    # nada en el disco


def test_unas_fotos_sin_cara_dan_un_aviso_y_no_un_fallo(c):
    m, _, k = abre(c)
    d = _montar(c, k, m)
    assert d["motor"]["estado"] == "error" and d["motor"]["texto"] and not d["lista"]


def test_la_pagina_del_movil_no_pide_nada_mas(c):
    h, js = (LAB / "escaner.html").read_text("utf-8"), (LAB / "escaner-movil.js").read_text("utf-8")
    pub = S.PUBLIC_PATHS | S.PUBLIC_POST
    assert "/escaner" in pub and all(u in pub for u in re.findall(r'(?:src|href)="(/[^"]+)"', h))
    assert "se borran al montar la cara" in h and "innerHTML" not in js and "localStorage" not in js


def test_el_juego_mide_y_no_presume(c, monkeypatch):
    monkeypatch.setattr(P, "cara_disponible", lambda: True)
    monkeypatch.setattr(P, "_embed_caras", lambda b: [] if b == b"nadie" else [[1.0, 0.0] if b == b"foto" else [0.8, 0.6]])
    d = lambda b: "data:image/jpeg;base64," + base64.b64encode(b).decode()
    j = {"pares": [{"foto": d(b"foto"), "camara": d(b"avatar")}, {"foto": d(b"foto"), "camara": d(b"nadie")}]}
    r = c.post("/assistant/lab/parecido", json=j).json()
    assert r["avatar"] == [0.8] and r["fotos"] == [1.0] and movil(c).post("/assistant/lab/parecido", json=j).status_code == 403
    assert "Contestando al azar" in (LAB / "fotoavatar.js").read_text("utf-8")


def test_la_postura_de_una_foto_se_recupera():
    from scipy.spatial.transform import Rotation

    from app import lumi_cara3d as G
    x = np.random.default_rng(1).normal(size=(40, 3)) * [0.4, 0.5, 0.2]
    real = G.Camara(Rotation.from_euler("yxz", [0.4, -0.1, 0.05]).as_matrix(), np.array([0.02, -0.03, -3.0]), 2400.0, (900, 1200))
    cam = G.Camara(np.eye(3), np.array([0.0, 0.0, -3.2]), 2400.0, (900, 1200))
    G.postura(cam, x, real.pr(x), np.ones(40), 800.0, 60)
    assert np.abs(cam.pr(x) - real.pr(x)).max() < 1


# ── El avatar junto a la charla ──────────────────────────────────────────────
def test_la_camara_de_la_charla_avisa_se_pausa_y_recuerda():
    js = (LAB / "compania.js").read_text("utf-8")
    assert "● Cámara encendida" in js and "visibilitychange" in js and "document.hidden" in js
    assert "'lumi.avatar.imita'" in js and "fetch(" not in js and "toDataURL" not in js
    assert "Parar" in js and "1500" in js                                                                     # un sí con la cabeza se puede deshacer


def test_los_gestos_no_hablan_de_sentimientos():
    t = "".join((LAB / f).read_text("utf-8").lower() for f in ("gestos.js", "compania.js"))
    assert not re.search(r"trist|content[oa]\b|enfad|aburrid|emoci", t)


# ── La veleta: el ánimo de la clase ──────────────────────────────────────────
def pregunta(*ts, hace=0):
    h = (datetime.now() - timedelta(seconds=hace)).isoformat(timespec="seconds")
    for t in ts:
        i = len(A._S["questions"]) + 1
        A._S["questions"].append({"id": i, "sid": f"persona-secreta-{i}", "text": t, "status": "open", "ts": h, "group": i})


@needs_model
def test_examen_de_frases_nuevas():
    mal = [(t, c, r) for t, c in EXAMEN if (r := N.lee(t)["clase"]) != c]
    assert len(EXAMEN) - len(mal) >= 36, mal
    assert Counter(c for _, c, _ in mal)["neutro"] <= 1                                                       # una pregunta normal no se toma por una queja
    dice = int(re.search(r"acertó (\d+)", (LAB / "animo.html").read_text("utf-8")).group(1))
    assert dice <= len(EXAMEN) - len(mal)                                                                     # la página no dice más de lo que se mide


@needs_model
def test_junta_por_temas_y_propone(c):
    L._backlog.append({"id": 1, "who": "Profe", "text": "La latencia es el tiempo que tarda un paquete en ir del origen al destino.", "ts": f"{datetime.now():%H:%M:%S}"})
    pregunta("No entiendo la latencia", "no pillo qué mide la latencia", "me he perdido con la latencia", "¿Cuándo es el examen?")
    r = c.get("/assistant/lab/animo")
    d = {z["tema"]: z for z in r.json()["temas"]}
    assert d["Latencia"]["cuenta"]["perdido"] == 3 and d["Latencia"]["propuesta"]["que"] == "facil" and "tarda un paquete" in d["Latencia"]["dicho"][0]
    assert d["Sin tema claro"]["voces"] == 1 and "secreta" not in r.text and movil(c).get("/assistant/lab/animo").status_code == 403


@needs_model
def test_con_pocas_voces_no_concluye(c):
    pregunta("No entiendo nada", "voy muy perdido")
    A._S["questions"][1]["sid"] = A._S["questions"][0]["sid"]
    z = c.get("/assistant/lab/animo").json()["temas"][0]
    assert z["voces"] == 1 and z["pocas"] and z["propuesta"] == {}


def test_la_hora_del_aula_viene_sin_fecha():
    h = datetime.now()
    T = [("Latencia", re.compile(r"\blatencia\b"))]
    D = [(N._hora(f"{h:%H:%M:%S}"), "Hablamos de la latencia")]
    assert D[0][0] == h.replace(microsecond=0) and N._hora("9:05") and N._hora("nada") is None
    assert N.tema_de("no me entero", h.isoformat(), T, D) == ("Latencia", "se hablaba de eso")
    assert N.tema_de("no me entero", (h + timedelta(minutes=10)).isoformat(), T, D) == ("", "")


def test_sin_modelo_no_opina(monkeypatch):
    monkeypatch.setattr(E, "available", lambda: False)
    assert N.lee("No entiendo nada") == {"clase": "neutro", "por": "falta el modelo de significado", "seguro": False}


@needs_model
def test_lo_que_se_escribe_no_se_guarda(monkeypatch):
    N._entrena()
    v, real = [], E.embed
    monkeypatch.setattr(E, "embed", lambda t, k="query", **o: v.append(o) or real(t, k, **o))
    N.lee("No entiendo lo de ayer")
    assert v == [{"cache": False}]


def test_el_animo_nunca_mira_caras():
    t = (APP / "lumi_animo.py").read_text("utf-8") + (LAB / "animo.js").read_text("utf-8")
    assert not re.search(r"getUserMedia|LumiEspejo|vision\.js|lumi_personas|lumi_hablantes|localStorage|_tx\(|open\(", t)
    assert json.dumps(N.NOMBRE) and set(N.NOMBRE) == set(N.CLASES)
