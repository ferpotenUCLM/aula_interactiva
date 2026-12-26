# -*- coding: utf-8 -*-
"""Spec 059: tu cara escaneada, rastreadores, el reflejo que aprende y el holograma en los móviles."""
import re
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import lumi_brain as B, lumi_embed as E, lumi_holo as H, lumi_lab as W, lumi_live as L, lumi_personas as P, lumi_reflejo as F, lumi_share as S
from tests.evidencia_gold import docs

needs_model = pytest.mark.skipif(not E.available(), reason="modelo multilingual-e5-small no descargado")
APP = Path(__file__).resolve().parents[1] / "app"
LAB = APP / "lab_static"
MODELO = E.model_dir()
CARA = b"LR01" + b"\0" * 40


@pytest.fixture()
def c(monkeypatch, tmp_path):
    monkeypatch.setattr("app.config.DATA_DIR", tmp_path)
    monkeypatch.setenv("AULA_LIVE", "1")
    monkeypatch.setenv("AULA_LIVE_PIN", "4321")
    monkeypatch.setattr(L, "_fails", {})
    monkeypatch.setattr(H, "_H", {"cara": None, "v": 0, "poses": [], "seq": 0, "t": 0.0})
    D = docs()
    monkeypatch.setattr(B, "_docs", lambda e: D)
    monkeypatch.setattr(B, "_store", lambda: type("St", (), {"fts_search": lambda s, t, k: []})())
    monkeypatch.setattr("app.lumi_biblioteca.docs", lambda: [])
    monkeypatch.setattr("app.lumi_mapa._concepts", lambda: [])
    app = FastAPI()
    for r in (F.router, H.router, W.router, L.router):
        app.include_router(r, prefix="/assistant")
    app.include_router(W.page_router)
    return TestClient(app)


def fuera(c):
    return TestClient(c.app, client=("192.168.1.50", 4000))


def ensena(c, con, exp, **k):
    return c.post("/assistant/lab/ensenar", json={"concepto": con, "explicacion": exp, **k}).json()


# ── El reflejo aprende ───────────────────────────────────────────────────────
def test_lo_bien_explicado_se_aprende_y_lo_contrario_se_discute(c):
    r = ensena(c, "include", "La relación include es obligatoria y el caso incluido siempre se ejecuta.", fin=True)
    assert r["dichas"] and r["guardado"] and not r["chocan"]
    r = ensena(c, "include", "La relación include es opcional.", fin=True)
    assert r["chocan"][0]["tipo"] == "contrario" and not r["guardado"]


@pytest.mark.parametrize("con,exp", [("sprints", "Los sprints duran seis semanas."), ("composición", "Se dibuja con un rombo hueco."),
                                     ("contraste", "El contraste mínimo para texto normal es de tres a uno.")])
def test_nota_los_datos_cambiados(c, con, exp):
    assert ensena(c, con, exp)["chocan"]


def test_no_opina_de_lo_que_no_se_dijo(c):
    r = ensena(c, "fotosíntesis", "Las plantas fabrican azúcar con la luz.", fin=True)
    assert r["ideas"] == 0 and r["cubierto"] is None and not r["guardado"]


@needs_model
def test_entiende_otras_palabras_y_si_duda_pregunta(c, monkeypatch):
    monkeypatch.setattr(E, "model_dir", lambda: MODELO)
    assert ensena(c, "sobreajuste", "El modelo se aprende los datos de memoria y luego no acierta con los nuevos.")["dichas"]
    r = ensena(c, "cola", "Se atiende por orden de llegada.")
    assert r["casi"] and not r["dichas"]                                       # no presume: te lo pregunta
    r = ensena(c, "cola", "Se atiende por orden de llegada.", si=[r["casi"][0]["texto"]], fin=True)
    assert r["dichas"] and r["guardado"]
    assert not ensena(c, "DNS", "Es un cable.")["dichas"]


def test_la_pregunta_no_regala_la_respuesta(c):
    r = ensena(c, "latencia", "No me acuerdo.")
    f = r["faltan"][0]
    assert "latencia" in f["pregunta"] and f["texto"] not in f["pregunta"]


def test_la_memoria_se_nubla_y_repasar_a_tiempo_la_alarga(c):
    a = F.repasa(None, 1.0, 0.0)
    assert F.queda(a, 0.0) == pytest.approx(1) and F.queda(a, a["vida"] * F.DIA) == pytest.approx(0.5, abs=.01)
    pronto, tarde = F.repasa(a, 1.0, 60.0), F.repasa(a, 1.0, a["vida"] * F.DIA)
    assert tarde["vida"] > pronto["vida"] * 1.5                                 # efecto del espaciado
    assert F.repasa(a, 0.1, F.DIA)["vida"] < a["vida"]
    ensena(c, "latencia", "La latencia es el tiempo que tarda un paquete en ir del origen al destino.", fin=True)
    m = c.get("/assistant/lab/memoria").json()
    assert m["sabe"][0]["concepto"] == "latencia" and m["niebla"] < 0.05
    c.delete("/assistant/lab/memoria", params={"concepto": "latencia"})
    assert c.get("/assistant/lab/memoria").json()["sabe"] == []


def test_mente_visible(c):
    r = c.post("/assistant/lab/mente", json={"q": "¿Qué traduce el DNS?"}).json()
    assert r["gana"] == "clase" and [f["fuente"] for f in r["fuentes"]] == ["clase", "apuntes", "memoria", "red"]
    assert all(f["ms"] >= 0 for f in r["fuentes"]) and "dominio" in r["fuentes"][0]["frase"]


def test_leer_explicar_y_predecir(c):
    assert len(c.get("/assistant/lab/texto").json()["frases"]) >= 48
    r = c.post("/assistant/lab/explica", json={"texto": "latencia"}).json()
    assert "tiempo" in r["terminos"][0]["definicion"] and r["terminos"][0]["de"].startswith("clase")
    assert c.post("/assistant/lab/explica", json={"texto": "zurriagazo"}).json()["terminos"] == []
    p = c.get("/assistant/lab/predecir", params={"q": "sis", "ant": "el"}).json()["palabras"]
    assert "latencia" in c.get("/assistant/lab/predecir", params={"q": "lat"}).json()["palabras"]   # dicha una sola vez
    assert not F._existe("latqzencia")
    assert p[0] == "sistema" and all(w.startswith("sis") for w in p)


# ── Tu cara ──────────────────────────────────────────────────────────────────
def test_la_foto_tiene_que_ser_tuya(c, monkeypatch):
    foto = {"foto": "data:image/jpeg;base64,QQ==", "camara": "data:image/jpeg;base64,Qg=="}
    monkeypatch.setattr(P, "cara_disponible", lambda: True)
    monkeypatch.setattr(P, "_embed_caras", lambda b: [[1.0, 0.0]])
    assert c.post("/assistant/lab/misma-cara", json=foto).json()["igual"]
    monkeypatch.setattr(P, "_embed_caras", lambda b: [[1.0, 0.0] if b == b"A" else [0.0, 1.0]])
    r = c.post("/assistant/lab/misma-cara", json=foto).json()
    assert not r["igual"] and "tu propio avatar" in r["motivo"]
    monkeypatch.setattr(P, "_embed_caras", lambda b: [[1.0, 0.0], [1.0, 0.0]])
    assert not c.post("/assistant/lab/misma-cara", json=foto).json()["igual"]
    monkeypatch.setattr(P, "cara_disponible", lambda: False)
    assert not c.post("/assistant/lab/misma-cara", json=foto).json()["igual"]
    assert fuera(c).post("/assistant/lab/misma-cara", json=foto).status_code == 403


def test_la_cara_se_guarda_cifrada_y_solo_en_el_navegador():
    t = (LAB / "boveda.js").read_text(encoding="utf-8")
    assert "AES-GCM" in t and "generateKey({ name: 'AES-GCM', length: 256 }, false" in t
    # leer expresiones solo se hace en la spec 063: apagado de fábrica, con permiso y con sus propias pruebas (test_semblante_063)
    assert not re.search(r"emocion|emotion|enfad|triste[zs]a", " ".join(f.read_text(encoding="utf-8") for f in LAB.glob("*.js") if f.name not in ("semblante.js", "acompana.js", "semblanza.js")), re.I)
    assert "tengo 18 años o más" in (LAB / "rostro.html").read_text(encoding="utf-8")


def test_paginas_nuevas(c):
    for p in ("rostro", "mirada", "lectura", "teclado", "reflejo"):
        r = c.get("/" + p)
        assert r.status_code == 200 and 'lang="es"' in r.text and 'class="skip"' in r.text and "data-mando" in r.text
        for s in re.findall(r'src="/lab/([^"]+)"', r.text):
            assert c.get("/lab/" + s).status_code == 200, s


def test_los_juegos_siguen_recibiendo_solo_lo_suyo():
    t = (APP / "juegos_static" / "vision.js").read_text(encoding="utf-8")
    assert "MALLA = false" in t and "MALLA = !!m.malla" in t and "if (MALLA) caraAnt.m" in t


def test_apagar_mientras_se_prepara_la_camara_la_cancela():
    t = (LAB / "espejo.js").read_text(encoding="utf-8")
    assert t.count("mi !== vez") >= 5 and "document.hidden && (on || marcha)" in t and "s.getTracks().forEach((t) => t.stop()); return false" in t
    assert "if (!on && !prepara)" in (LAB / "espejito.js").read_text(encoding="utf-8")   # «Preparando…» no borra el modo elegido
    assert "/lab/control.js" in (APP / "assistant_static" / "ordenes.js").read_text(encoding="utf-8")


# ── El holograma ─────────────────────────────────────────────────────────────
def test_holograma_solo_lo_enciende_el_profesor_y_pide_pin(c):
    f = fuera(c)
    assert f.post("/assistant/live/holo/cara", content=CARA).status_code == 403
    assert f.get("/assistant/live/holo/cara?pin=4321").status_code == 404
    assert c.post("/assistant/live/holo/cara", content=b"hola").status_code == 400
    assert c.post("/assistant/live/holo/cara", content=CARA).status_code == 200
    assert f.get("/assistant/live/holo/cara?pin=0000").status_code == 401
    assert f.get("/assistant/live/holo/cara?pin=4321").content == CARA
    assert c.post("/assistant/live/holo/pose", json={"p": [[0] * 11]}).status_code == 200
    assert c.post("/assistant/live/holo/pose", json={"p": [[0] * 5]}).status_code == 422
    assert f.delete("/assistant/live/holo").status_code == 403
    c.delete("/assistant/live/holo")
    assert H._H["cara"] is None and not f.get("/assistant/live/holo/estado?pin=4321").json()["on"]


def test_si_el_profesor_calla_la_cara_se_borra(c):
    c.post("/assistant/live/holo/cara", content=CARA)
    H._H["t"] -= H.CALLADO + 1
    assert not c.get("/assistant/live/holo/estado?pin=4321").json()["on"] and H._H["cara"] is None


def test_en_el_movil_esta_apagado_hasta_que_el_alumno_lo_activa():
    assert "localStorage.getItem('aula.holo')==='1'" in L._PAGE and "async function holo(){if(!holoQ())return;" in L._PAGE
    assert "/lab/rostro.js\"" not in L._PAGE                                    # no se carga con la página
    assert "Ver el avatar del profesor" in (APP / "aula_static" / "alumno.js").read_text(encoding="utf-8")
    assert {"/lab/rostro.js", "/lab/holo.js", "/assistant/live/holo/flujo"} <= S.PUBLIC_PATHS
    assert not any("/pose" in p or "/ensenar" in p or p == "/rostro" for p in S.PUBLIC_PATHS | S.PUBLIC_POST)
