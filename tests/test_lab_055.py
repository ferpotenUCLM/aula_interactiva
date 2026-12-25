# -*- coding: utf-8 -*-
"""Specs 055 a 058: respuestas de internet con cita, avatar, móviles que se ayudan, señales, galaxia y laboratorio."""
import asyncio
import json
import re
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import lumi_aula as U, lumi_embed as E, lumi_lab as W, lumi_live as L, lumi_movil as M, lumi_red as R, lumi_share as S
from tests.evidencia_gold import docs

needs_model = pytest.mark.skipif(not E.available(), reason="modelo multilingual-e5-small no descargado")
AQUI = Path(__file__).resolve().parents[1] / "app"
MID, MID2 = "a" * 16, "b" * 16


@pytest.fixture()
def c(monkeypatch, tmp_path):
    monkeypatch.setattr("app.config.DATA_DIR", tmp_path)
    monkeypatch.setenv("AULA_LIVE", "1")
    monkeypatch.setenv("AULA_LIVE_PIN", "4321")
    monkeypatch.setattr(L, "_fails", {})
    monkeypatch.setattr(M, "_colas", {})
    monkeypatch.setattr(M, "_gasto", {})
    monkeypatch.setattr(M, "_fv", {})
    monkeypatch.setattr(M, "_B", {"listo": False, "error": "sin preparar", "haciendo": False})
    app = FastAPI()
    for r in (R.router, M.router, W.router, U.router):
        app.include_router(r, prefix="/assistant")
    app.include_router(W.page_router)
    return TestClient(app)


def fuera(c):
    return TestClient(c.app, client=("192.168.1.50", 4000))


# ── 055 · internet con cita ─────────────────────────────────────────────────
PAG = {
    "Pena capital en Mongolia": "La pena capital en Mongolia fue abolida en 2012. La capital del país no guarda relación con esta medida.",
    "Mongolia": "Mongolia es un país sin salida al mar situado en Asia Oriental. Su capital es Ulán Bator, donde vive la mitad de la población.",
    "Guernica (cuadro)": "Guernica es un famoso cuadro de Pablo Picasso, pintado en París entre los meses de mayo y junio de 1937.",
    "Recursividad BCFW": "Las relaciones de recursividad Britto-Cachazo-Feng-Witten son un conjunto de relaciones en teoría cuántica de campos.",
    "Relaciones de recursividad": "Las relaciones de recursividad son un conjunto de relaciones en la teoría cuántica de campos.",
    "Recursión": "Recursión, recursividad o recurrencia es la forma en la cual se especifica un proceso basado en su propia definición.",
}


def pags(*ts):
    return [{"titulo": t, "texto": PAG[t], "url": "u"} for t in ts]


def test_la_capital_no_es_la_pena_capital():
    r = R.juzgar("¿Cuál es la capital de Mongolia?", pags("Pena capital en Mongolia", "Mongolia"))
    assert r["nivel"] == "respaldada" and r["frases"][0]["titulo"] == "Mongolia" and "Ulán Bator" in r["frases"][0]["texto"]


def test_verbo_en_pasado_y_alias():
    assert "Picasso" in R.juzgar("¿Quién pintó el Guernica?", pags("Guernica (cuadro)"))["frases"][0]["texto"]
    r = R.juzgar("¿Qué es la recursividad?", pags("Relaciones de recursividad", "Recursión"))
    assert r["frases"][0]["titulo"] == "Recursión"
    assert R.juzgar("¿Qué es la recursividad?", pags("Relaciones de recursividad"))["nivel"] == "relacionada"


@pytest.mark.parametrize("q", ["¿Quién ganó el mundial de 2050?", "¿Qué es un flurbatón?", "¿Cuándo nació?"])
def test_si_no_lo_pone_no_se_inventa(q):
    assert R.juzgar(q, pags(*PAG))["nivel"] != "respaldada"


def test_solo_sale_la_consulta_y_nunca_lo_privado(c, monkeypatch):
    monkeypatch.setattr(R, "_conocidos", lambda: {"casilda"})
    p = lambda t, **k: c.post("/assistant/red/preguntar", json={"texto": t, **k}).json()  # noqa: E731
    assert p("¿Quién pintó el Guernica?")["consulta"] == "guernica"
    assert p("¿Cuál es la capital de Mongolia?")["consulta"] == "capital mongolia"
    for t in ("¿Cuándo es el cumpleaños de mi madre?", "¿Quién es Casilda?", "¿Quién es pepe@ejemplo.es?", "¿De quién es el 600 123 456?"):
        r = p(t)
        assert r["motivo"] == "privada" and "consulta" not in r


def test_cache_sin_red_enlace_y_apagado(c, monkeypatch):
    q = "¿Cuál es la capital de Mongolia?"
    mala = [{"titulo": "Mongolia", "texto": PAG["Mongolia"], "url": "https://malo.example"}]
    r = c.post("/assistant/red/preguntar", json={"texto": q, "paginas": mala}).json()
    assert r["frases"][0]["url"] == "https://es.wikipedia.org/wiki/Mongolia"          # el enlace nunca lo pone quien pregunta
    assert c.post("/assistant/red/preguntar", json={"texto": q}).json()["cache"] is True
    assert c.post("/assistant/red/preguntar", json={"texto": "¿Qué es Mongolia?", "sin_red": True}).json()["nivel"] == "respaldada"
    assert fuera(c).post("/assistant/red/preguntar", json={"texto": q}).status_code == 403
    monkeypatch.setenv("AULA_RED", "0")
    assert c.post("/assistant/red/preguntar", json={"texto": q}).json()["motivo"] == "apagado"


# ── 056 · los móviles se ayudan ─────────────────────────────────────────────
def test_malla_presenta_y_pasa_senales_solo_a_su_destino(c):
    q1, q2 = asyncio.Queue(5), asyncio.Queue(1)
    M.apuntar(MID, q1), M.apuntar(MID2, q2), M.apuntar("no-vale", q1)
    assert set(M._colas) == {MID, MID2}
    pin = L._pin()
    assert c.post("/assistant/live/malla/entrar", json={"pin": pin, "mid": MID}).json()["vecinos"] == [MID2]
    d = {"pin": pin, "mid": MID, "para": MID2, "tipo": "oferta", "sdp": "v=0 " * 10}
    assert c.post("/assistant/live/malla/senal", json=d).status_code == 200
    assert q1.empty() and q2.get_nowait()["de"] == MID
    c.post("/assistant/live/malla/senal", json=d)
    assert c.post("/assistant/live/malla/senal", json=d).status_code == 429                       # cola llena: no bloquea a nadie
    assert c.post("/assistant/live/malla/senal", json={**d, "para": "c" * 16}).status_code == 404
    assert c.post("/assistant/live/malla/senal", json={**d, "sdp": "x" * 9000}).status_code == 422
    assert fuera(c).post("/assistant/live/malla/entrar", json={"pin": "0000000", "mid": MID}).status_code == 401
    M.quitar(MID, q2)
    assert MID in M._colas                                                                         # otra conexión no te echa
    M.quitar(MID, q1)
    assert c.post("/assistant/live/malla/entrar", json={"pin": pin, "mid": MID}).status_code == 409


def test_malla_tiene_tope(c):
    M.apuntar(MID, asyncio.Queue())
    cs = [c.post("/assistant/live/malla/entrar", json={"pin": L._pin(), "mid": MID}).status_code for _ in range(M.POR_MIN + 1)]
    assert cs[0] == 200 and cs[-1] == 429


def test_lo_que_usa_el_alumno_es_publico_y_lo_demas_no():
    assert {"/alumno-malla.js", "/assistant/live/buscador"} <= S.PUBLIC_PATHS
    assert {"/assistant/live/malla/entrar", "/assistant/live/malla/senal", "/assistant/live/buscar"} <= S.PUBLIC_POST
    # del laboratorio, un móvil solo alcanza los dos programas del holograma (spec 059) y el escaneo con la clave del QR (spec 060)
    assert {x for x in S.PUBLIC_PATHS | S.PUBLIC_POST if "/lab" in x or "/red" in x or "/mano" in x or "escaner" in x or "animo" in x} == {
        "/lab/rostro.js", "/lab/holo.js", "/escaner", "/lab/escaner-movil.js", "/assistant/lab/escaner/pasos", "/assistant/lab/escaner/hola", "/assistant/lab/escaner/sube"}


def test_lo_de_un_companero_va_marcado_y_sin_servidores_de_fuera():
    pag, js = (AQUI / "lumi_live.py").read_text("utf-8"), (AQUI / "aula_static/malla.js").read_text("utf-8")
    assert "sin confirmar" in pag and "iceServers: []" in js and "stun:" not in js and "innerHTML" not in js


# ── 057 · buscar en la clase, gestos ────────────────────────────────────────
def _emite(monkeypatch):
    monkeypatch.setattr(L, "_backlog", [{"id": i + 1, "who": d["who"], "text": d["text"], "ts": d["ts"]} for i, d in enumerate(docs())])


def test_paquete_solo_con_palabras_si_no_hay_modelo(c, monkeypatch):
    _emite(monkeypatch)
    p = c.get("/assistant/live/buscador", params={"pin": L._pin()}).json()
    f = p["frases"][0]
    assert p["n"] == len(docs()) and all(p["pal"][i] in p["pal"] for i in f["w"]) and f["x"] == [] and "vec" not in p
    assert len(json.dumps(p)) < 60_000
    assert fuera(c).get("/assistant/live/buscador", params={"pin": "0000000"}).status_code == 401


@needs_model
def test_palabras_relacionadas_y_buscador_completo(c, monkeypatch):
    import numpy as np
    _emite(monkeypatch)
    ws = ["retraso", "tomate", "guitarra", "examen", "sordo", "montaña"] + [f"cosa{i}" for i in range(40)]
    v = M._normal((lambda m: m - m.mean(0))(E.embed(ws, "query", cache=False)))
    monkeypatch.setattr(M, "_B", {"listo": True, "error": "", "haciendo": False, "pal": ws, "v": v.astype(np.float32)})
    for _ in range(3):
        p = c.get("/assistant/live/buscador", params={"pin": L._pin()}).json()
    f = next(x for x in p["frases"] if "latencia" in x["t"].lower())
    assert p["completo"] and "retraso" in {p["pal"][i] for i in f["x"]} and not set(f["x"]) & set(f["w"])
    r = c.post("/assistant/live/buscar", json={"pin": L._pin(), "mid": MID, "q": "¿Qué es la latencia?"}).json()
    assert r["seguro"] and "latencia" in r["frases"][0]["t"].lower()
    assert not c.post("/assistant/live/buscar", json={"pin": L._pin(), "mid": MID, "q": "¿Qué es Kubernetes?"}).json()["seguro"]


def test_mano_levantada_es_anonima_y_no_se_repite(c, monkeypatch):
    monkeypatch.setitem(U._S, "asked", {})
    monkeypatch.setitem(U._S, "questions", [])
    assert c.post("/assistant/aula/mano").json() == {"ok": True}
    assert c.post("/assistant/aula/mano").json()["repetida"]
    assert len(U._S["questions"]) == 1 and "Alguien" in U._S["questions"][0]["text"]
    assert fuera(c).post("/assistant/aula/mano").status_code == 403


# ── 056 y 058 · avatar, galaxia y laboratorio ───────────────────────────────
def test_paginas_del_laboratorio(c):
    for p in W.PAGINAS:
        r = c.get("/" + p)
        assert r.status_code == 200 and 'lang="es"' in r.text and 'class="skip"' in r.text
        for src in re.findall(r'(?:src|href)="/lab/([^"]+)"', r.text):
            assert src in W.ESTATICOS and c.get("/lab/" + src).status_code == 200
    assert c.get("/lab/..%2f..%2fconfig.py").status_code == 404 and c.get("/lab/otro.js").status_code == 404


def test_rendimiento_solo_en_este_equipo_y_sin_contenido(c):
    W.anotar("/assistant/ask", 0.012)
    d = c.get("/assistant/lab/rendimiento").json()
    assert d["avatar_kb"] < 100 and any(r["ruta"] == "/assistant/ask" for r in d["rutas"])
    assert fuera(c).get("/assistant/lab/rendimiento").status_code == 403
    assert fuera(c).post("/assistant/lab/medir").status_code == 403


def test_nada_de_fuera_y_la_camara_siempre_avisa():
    for f in (AQUI / "lab_static").iterdir():
        t = f.read_text("utf-8")
        assert "http://" not in t and "https://" not in t, f.name
        assert "MediaRecorder" not in t, f.name                                                # ni se graba ni se guarda
        # únicas excepciones (specs 059 y 060): comparar tu foto contigo y medir el avatar, siempre en este mismo ordenador
        assert t.count("toDataURL") == {"escaneo.js": 1, "escaner.js": 2, "fotoavatar.js": 1}.get(f.name, 0), f.name
        assert f.name not in ("escaner.js", "fotoavatar.js") or {x[:15] for x in re.findall(r"fetch\(([^,]+)", t)} <= {"API", "API + u", "'/assistant/lab"}, f.name
        assert f.name != "escaneo.js" or t.count("fetch(") == 1 and "fetch('/assistant/lab/misma-cara'" in t
    for p in ("avatar.html", "senales.html"):
        assert "● Cámara encendida" in (AQUI / "lab_static" / p).read_text("utf-8")
    av = (AQUI / "lab_static/avatar.js").read_text("utf-8")
    assert "createMediaElementSource(" not in av and "prefers-reduced-motion" in av           # el avatar no puede callar a Lumi
