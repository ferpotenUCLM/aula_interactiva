"""Spec 024 · Lumi reconoce personas (cara y voz) y guarda una copia de su memoria. Todo local."""
import io
import json
import time
import wave

import numpy as np
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import lumi_personas as LP


def _wav(kind: str, seed: int = 0, secs: float = 2.0, sr: int = 16000) -> bytes:
    """Dos «voces» sintéticas con timbres muy distintos (grave con armónicos / aguda con ruido)."""
    rng = np.random.default_rng(seed)
    t = np.arange(int(secs * sr)) / sr
    if kind == "grave":
        x = sum(np.sin(2 * np.pi * 110 * k * t) / k for k in range(1, 12))
    else:
        x = np.sin(2 * np.pi * 2400 * t) + 0.8 * np.sin(2 * np.pi * 3700 * t)
    x = x + 0.02 * rng.standard_normal(len(t))
    x = (x / np.max(np.abs(x)) * 0.6 * 32767).astype("<i2")
    b = io.BytesIO()
    with wave.open(b, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(x.tobytes())
    return b.getvalue()


@pytest.fixture()
def c(tmp_path, monkeypatch):
    monkeypatch.setattr(LP, "DATA_DIR", tmp_path)
    app = FastAPI()
    app.include_router(LP.router, prefix="/assistant")
    cl = TestClient(app)
    cl.dir = tmp_path
    return cl


def _envejecer(c, segundos: float) -> None:
    """Hace como si el último avistamiento de todos fuera hace `segundos`."""
    f = c.dir / "lumi_personas.json"
    d = json.loads(f.read_text(encoding="utf-8"))
    for p in d["personas"]:
        p["ultima"] -= segundos
        p["primera"] -= segundos
    f.write_text(json.dumps(d), encoding="utf-8")


def test_reconoce_una_voz_y_distingue_otra(c):
    assert c.get("/assistant/lumi/personas/estado").json()["voz"] is True
    r1 = c.post("/assistant/lumi/personas/voz", content=_wav("grave", 1)).json()["personas"][0]
    assert r1["anonimo"] and r1["nuevo"] and r1["encuentros"] == 1
    r2 = c.post("/assistant/lumi/personas/voz", content=_wav("grave", 2)).json()["personas"][0]
    assert r2["id"] == r1["id"] and not r2["nuevo"]
    assert not r2["nuevo_encuentro"] and r2["encuentros"] == 1          # menos de un minuto: el mismo encuentro
    r3 = c.post("/assistant/lumi/personas/voz", content=_wav("aguda", 3)).json()["personas"][0]
    assert r3["id"] != r1["id"] and r3["nuevo"]
    assert len(c.get("/assistant/lumi/personas").json()["personas"]) == 2


def test_cuenta_encuentros_y_pregunta_el_nombre(c):
    pid = c.post("/assistant/lumi/personas/voz", content=_wav("grave", 1)).json()["personas"][0]["id"]
    for i in range(2):
        _envejecer(c, 3600)
        p = c.post("/assistant/lumi/personas/voz", content=_wav("grave", 10 + i)).json()["personas"][0]
        assert p["id"] == pid and p["nuevo_encuentro"]
    assert p["encuentros"] == 3 and p["ausente_min"] >= 59               # el cliente pregunta el nombre a partir de 3
    n = c.post(f"/assistant/lumi/personas/{pid}/nombre", json={"nombre": "Ana<script>"}).json()
    assert n["nombre"] == "Anascript" and not n["anonimo"]
    assert c.post(f"/assistant/lumi/personas/{pid}/trato", json={"delta": -0.5}).json()["afecto"] == -0.5
    assert c.post(f"/assistant/lumi/personas/{pid}/trato", json={"delta": -0.9}).json()["afecto"] == -1.0
    assert c.post(f"/assistant/lumi/personas/{pid}/trato", json={"delta": 5}).status_code == 422
    assert c.post("/assistant/lumi/personas/nadie/nombre", json={"nombre": "X"}).status_code == 404


def test_los_anonimos_se_olvidan_solos_y_olvidame_borra(c):
    a = c.post("/assistant/lumi/personas/voz", content=_wav("grave", 1)).json()["personas"][0]["id"]
    b = c.post("/assistant/lumi/personas/voz", content=_wav("aguda", 2)).json()["personas"][0]["id"]
    c.post(f"/assistant/lumi/personas/{b}/nombre", json={"nombre": "Luis"})
    _envejecer(c, 8 * 86400)
    ids = [p["id"] for p in c.get("/assistant/lumi/personas").json()["personas"]]
    assert ids == [b]                                                    # el anónimo caduca, al que tiene nombre lo recuerda
    assert a not in ids
    assert c.delete(f"/assistant/lumi/personas/{b}").json() == {"olvidado": b}
    assert c.get("/assistant/lumi/personas").json()["personas"] == []


def test_caras_sin_modelos_y_con_modelos(c, monkeypatch):
    r = c.post("/assistant/lumi/personas/cara", content=b"\xff\xd8jpeg").json()
    assert r == {"personas": [], "disponible": False}                    # sin descargar los modelos no hace nada
    monkeypatch.setattr(LP, "cara_disponible", lambda: True)
    v1, v2 = np.zeros(128), np.zeros(128)
    v1[0], v2[1] = 1, 1
    caras = {"a": [v1.tolist()], "ab": [(v1 + 0.05).tolist(), v2.tolist()]}
    monkeypatch.setattr(LP, "_embed_caras", lambda img: caras[img.decode()])
    one = c.post("/assistant/lumi/personas/cara", content=b"a").json()["personas"]
    two = c.post("/assistant/lumi/personas/cara", content=b"ab").json()["personas"]
    assert len(one) == 1 and len(two) == 2
    assert two[0]["id"] == one[0]["id"] and two[1]["nuevo"]
    assert c.get("/assistant/lumi/personas/estado").json()["cara"] is True


def test_huellas_limitadas(c):
    for i in range(LP.MAX_HUELLAS + 4):
        c.post("/assistant/lumi/personas/voz", content=_wav("grave", 100 + i))
    p = c.get("/assistant/lumi/personas").json()["personas"][0]
    assert p["voces"] == LP.MAX_HUELLAS


def test_copia_de_memoria_y_empezar_de_cero(c):
    assert c.get("/assistant/lumi/memoria/copia").status_code == 404
    datos = {"lumi.alma": '{"x":1}', "lumi.michi": "{}", "otra.cosa": "no", "lumi.raro": 5}
    r = c.post("/assistant/lumi/memoria/copia", json={"datos": datos}).json()
    assert r["claves"] == ["lumi.alma", "lumi.michi"]                    # solo lo de Lumi y solo texto
    got = c.get("/assistant/lumi/memoria/copia").json()
    assert got["datos"] == {"lumi.alma": '{"x":1}', "lumi.michi": "{}"} and got["t"] <= time.time()
    big = {"lumi.alma": "x" * (LP.MAX_COPIA + 10)}
    assert c.post("/assistant/lumi/memoria/copia", json={"datos": big}).status_code == 413
    c.post("/assistant/lumi/personas/voz", content=_wav("grave", 1))
    r = c.delete("/assistant/lumi/memoria").json()
    assert r["borrado"] and sorted(r["ficheros"]) == ["lumi_memoria.json", "lumi_personas.json"]
    assert c.get("/assistant/lumi/memoria/copia").status_code == 404
    assert c.get("/assistant/lumi/personas").json()["personas"] == []
