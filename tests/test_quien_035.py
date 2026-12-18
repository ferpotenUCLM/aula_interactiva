# -*- coding: utf-8 -*-
"""Spec 035: ¿quién eres? Reconocer al entrar, presentarse con una frase y ajustes por persona. Todo local."""
import io
import json
import wave
from pathlib import Path

import numpy as np
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import assistant
from app import lumi_personas as LP

ROOT = Path(__file__).resolve().parents[1]
QUI = (ROOT / "app" / "assistant_static" / "quien.js").read_text(encoding="utf-8")
ORD = (ROOT / "app" / "assistant_static" / "ordenes.js").read_text(encoding="utf-8")
FAC = (ROOT / "app" / "assistant_static" / "facil.js").read_text(encoding="utf-8")
BIE = (ROOT / "app" / "bienvenida_static" / "bienvenida.js").read_text(encoding="utf-8")
ASI = (ROOT / "app" / "assistant_static" / "assistant.js").read_text(encoding="utf-8")

# «caras» de mentira: la imagen es solo una etiqueta y el vector sale de ella (el modelo real no hace falta)
CARAS = {b"ana": [1.0, 0.0, 0.0, 0.1], b"ana2": [0.98, 0.05, 0.0, 0.12], b"luis": [0.0, 1.0, 0.0, 0.1],
         b"gemela": [0.97, 0.08, 0.02, 0.1], b"nadie": []}


def _wav(secs=2.0, sr=16000):
    t = np.arange(int(secs * sr)) / sr
    x = sum(np.sin(2 * np.pi * 110 * k * t) / k for k in range(1, 12))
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
    monkeypatch.setattr(LP, "cara_disponible", lambda: True)
    monkeypatch.setattr(LP, "_embed_caras", lambda img: [CARAS[img]] if CARAS.get(img) else [])
    app = FastAPI()
    app.include_router(LP.router, prefix="/assistant")
    cl = TestClient(app)
    cl.dir = tmp_path
    return cl


def _foto(c, nombre, img, **q):
    return c.post("/assistant/lumi/personas/presentar/cara", params={"nombre": nombre, **q}, content=img).json()


def test_presentarse_y_luego_reconocer_por_la_cara(c):
    r = _foto(c, "Ana", b"ana")
    assert r["ok"] and r["nuevo"] and r["persona"]["nombre"] == "Ana"
    assert _foto(c, "ana", b"ana2")["ok"]                              # mismo nombre (sin importar mayúsculas): otra muestra
    est = c.get("/assistant/lumi/personas/quien/estado").json()
    assert est["conocidas"] == 1 and est["con_cara"] == 1
    q = c.post("/assistant/lumi/personas/identificar/cara", content=b"ana2").json()
    assert q["persona"]["nombre"] == "Ana" and q["seguro"] and q["via"] == "cara"
    # no se guardan imágenes, solo vectores
    datos = json.loads((c.dir / "lumi_personas.json").read_text(encoding="utf-8"))
    assert len(datos["personas"][0]["caras"]) == 2 and all(isinstance(x, float) for x in datos["personas"][0]["caras"][0])


def test_desconocido_no_crea_a_nadie(c):
    _foto(c, "Ana", b"ana")
    q = c.post("/assistant/lumi/personas/identificar/cara", content=b"luis").json()
    assert q["persona"] is None
    assert c.post("/assistant/lumi/personas/identificar/cara", content=b"nadie").json()["motivo"] == "sin cara"
    assert len(c.get("/assistant/lumi/personas").json()["personas"]) == 1     # identificar nunca crea anónimos


def test_si_te_pareces_a_otra_persona_pregunta(c):
    _foto(c, "Ana", b"ana")
    r = _foto(c, "Marta", b"gemela")
    assert not r["ok"] and r["conflicto"]["nombre"] == "Ana"
    r2 = _foto(c, "Marta", b"gemela", confirmar="true")                 # «soy Marta»: se guarda aparte
    assert r2["ok"] and r2["persona"]["nombre"] == "Marta"
    nombres = sorted(p["nombre"] for p in c.get("/assistant/lumi/personas").json()["personas"])
    assert nombres == ["Ana", "Marta"]


def test_adopta_a_la_persona_anonima_de_la_habitacion(c):
    c.post("/assistant/lumi/personas/cara", content=b"luis")             # 👁 de la habitación: anónimo
    r = _foto(c, "Luis", b"luis")
    assert r["ok"] and not r["nuevo"]
    ps = c.get("/assistant/lumi/personas").json()["personas"]
    assert len(ps) == 1 and ps[0]["nombre"] == "Luis" and not ps[0]["anonimo"]


def test_voz_nunca_es_segura(c):
    r = c.post("/assistant/lumi/personas/presentar/voz", params={"nombre": "Ana"}, content=_wav()).json()
    assert r["ok"]
    q = c.post("/assistant/lumi/personas/identificar/voz", content=_wav()).json()
    assert q["persona"]["nombre"] == "Ana" and q["seguro"] is False     # por la voz siempre se pregunta «¿eres Ana?»


def test_ajustes_por_persona_filtrados(c):
    pid = _foto(c, "Ana", b"ana")["persona"]["id"]
    r = c.post(f"/assistant/lumi/personas/{pid}/ajustes",
               json={"ajustes": {"tema": "light", "modo": "facil", "perfil": "vision", "fuente": 22, "estilo": "companero",
                                 "tema_raro": "x", "fuente2": 99, "perfil_malo": "<script>"}}).json()
    assert r["ajustes"] == {"tema": "light", "modo": "facil", "perfil": "vision", "fuente": 22, "estilo": "companero"}
    c.post(f"/assistant/lumi/personas/{pid}/ajustes", json={"ajustes": {"tema": "contrast", "fuente": 999, "modo": "turbo"}})
    a = c.get(f"/assistant/lumi/personas/{pid}/ajustes").json()["ajustes"]
    assert a["tema"] == "contrast" and a["fuente"] == 22 and a["modo"] == "facil"
    q = c.post("/assistant/lumi/personas/identificar/cara", content=b"ana").json()
    assert q["persona"]["ajustes"]["perfil"] == "vision"                 # al reconocerte llegan tus ajustes


def test_olvidame_lo_borra_todo(c):
    pid = _foto(c, "Ana", b"ana")["persona"]["id"]
    c.post(f"/assistant/lumi/personas/{pid}/ajustes", json={"ajustes": {"tema": "light"}})
    assert c.delete(f"/assistant/lumi/personas/{pid}").status_code == 200
    assert c.post("/assistant/lumi/personas/identificar/cara", content=b"ana").json()["persona"] is None


def test_nombre_invalido(c):
    assert c.post("/assistant/lumi/personas/presentar/cara", params={"nombre": "<>!!"}, content=b"ana").status_code == 400


def test_se_sirve_y_se_carga_al_final():
    app = FastAPI()
    app.include_router(assistant.router)
    r = TestClient(app).get("/assistant/quien.js")
    assert r.status_code == 200 and "javascript" in r.headers["content-type"]
    s = assistant._SNIPPET
    assert s.index("/assistant/facil.js") < s.index("/assistant/quien.js")


def test_camara_solo_con_permiso_aviso_y_siempre_se_apaga():
    assert "if (ls.get(KE) !== '1' || actual()) return;" in QUI           # sin tu «sí», no se enciende al entrar
    assert "if (await permiso('camera') === 'denied') return;" in QUI
    assert "aviso('👁 Mirando quién eres…" in QUI
    assert "setTimeout(() => { tope = true; if (cam) cam.parar(); aviso(''); }, 8000)" in QUI
    assert "if (!(video.videoWidth > 0)) { parar(); return null; }" in QUI
    assert "ss.set(SH, '1')" in QUI                                      # una vez por visita, no en cada recarga


def test_frases_y_conexiones():
    for f in ("soy", "me llamo", "mi nombre es", "puedes llamarme", "llamame"):
        assert f in QUI
    assert "NO_NOMBRE" in QUI and "'de del la el" in QUI
    assert "if (ctx.sesionActiva && ctx.origen === 'voz' && !q.conLumi && q.acc !== 'entrar') return null;" in QUI
    assert "const Q = window.AulaQuien; if (Q) { const rq = Q.oir(raw" in ORD
    assert "window.AulaQuien.oir(t, { origen: 'habitacion' })" in BIE and "window.AulaQuien.oir(text, { origen: 'texto' })" in BIE
    assert "window.addEventListener('aula:quien'" in BIE and "alEventoPersona('saludo', p, e.detail.via)" in BIE
    assert "{ id: 'presentarme', label: '🙂 Presentarme (que me reconozcas)' }" in ASI
    assert "function preferir(modo)" in FAC and "aula:modo-usado" in FAC
    assert "e.target.closest('#aula-quien, #lumi-juegos')" in FAC         # los atajos del modo fácil no se comen tu nombre (ni el juego)


def test_no_usa_servicios_externos():
    assert "groq" not in QUI.lower() and "http://" not in QUI and "https://" not in QUI
