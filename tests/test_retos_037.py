# -*- coding: utf-8 -*-
"""Spec 037: los retos 🔥 (la versión difícil de cada juego, 1 de cada 4 dobles toques, monedas ×2) y la preparación
del reloj (modelos de silueta y objetos; el reloj aún no abre nada hasta que se construyan sus juegos)."""
import re
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import lumi_juegos as LJ

ROOT = Path(__file__).resolve().parents[1]
JS = ROOT / "app" / "juegos_static"
leer = lambda p: p.read_text(encoding="utf-8")  # noqa: E731
CARG = leer(JS / "juegos.js")
MOT = leer(JS / "motor.js")
VIS = leer(JS / "vision.js")
RET = leer(JS / "retos.js")
RJ = {f: leer(JS / f) for f in ("j_retos1.js", "j_retos2.js", "j_retos3.js")}
BIE = leer(ROOT / "app" / "bienvenida_static" / "bienvenida.js")

BASES = ["rayos", "caida", "paraguas", "constelaciones", "sueno", "colinas", "pinta", "ritmo", "cocina", "riego", "escoba",
         "temporada", "letras", "peluche", "simon", "ovillo", "invasion", "mente"]


@pytest.fixture()
def c():
    app = FastAPI()
    app.include_router(LJ.page_router)
    return TestClient(app)


def test_los_retos_se_sirven_y_van_en_la_lista_blanca(c):
    for f in ("retos.js", "j_retos1.js", "j_retos2.js", "j_retos3.js"):
        assert f in LJ.JUEGOS
        r = c.get(f"/juegos/{f}")
        assert r.status_code == 200 and r.headers["cache-control"] == "no-cache", f


def test_modelos_nuevos_sin_cambiar_lo_de_antes(c, tmp_path, monkeypatch):
    assert LJ.MP["selfie_segmenter.tflite"][0] == "selfie_segmenter.tflite"
    assert LJ.MP["efficientdet_lite0.tflite"][0] == "efficientdet_lite0.tflite"
    monkeypatch.setattr(LJ, "DATA_DIR", tmp_path)
    e = c.get("/juegos/estado").json()
    # «modelos» sigue igual que en la 036; los nuevos van aparte
    assert set(e["modelos"]) == {"hand_landmarker", "pose_landmarker_lite", "face_landmarker", "gesture_recognizer"}
    assert e["reloj"] == {"selfie_segmenter": False, "efficientdet_lite0": False}
    assert c.get("/juegos/mp/selfie_segmenter.tflite").status_code == 404


def test_hay_18_retos_uno_por_juego_con_su_historia():
    ids = re.findall(r"RT\('(r_\w+)', '(\w+)'", CARG)
    assert len(ids) == 18 and sorted(b for _i, b in ids) == sorted(BASES)
    todos = "".join(RJ.values())
    for rid, _b in ids:
        m = re.search(r"LJ\.def\('" + rid + r"', \{(.{0,2500}?)crear\(J\)", todos, re.S)
        assert m, rid
        cuerpo = m.group(1)
        for k in ("control:", "reglas:", "camara:", "toque:"):
            assert k in cuerpo, (rid, k)
    # cada reto cuenta algo del mundo de Lumi (Lumi o Michi aparecen en su historia)
    for h in re.findall(r"RT\('r_\w+', '\w+', '[^']+', '[^']+', 'j_retos\d\.js', '([^']+)'\)", CARG):
        assert "Lumi" in h or "Michi" in h, h
    assert len(re.findall(r"RT\('r_\w+', '\w+', '[^']+', '[^']+', 'j_retos\d\.js', '([^']+)'\)", CARG)) == 18


def test_un_reto_sale_1_de_cada_4_y_nunca_la_primera_vez():
    assert "LJ.PROB_RETO = 0.25;" in CARG
    assert "if (reto && st.desc[id] && Math.random() < LJ.PROB_RETO)" in CARG
    # el doble toque sigue sin cancelar nada: el toque simple de la casa no cambia
    assert "preventDefault" not in CARG


def test_monedas_dobles_y_la_historia_en_las_reglas():
    assert "meta.reto ? '🔥 Reto: monedas ×2'" in MOT and "sub * (mult - 1)" in MOT
    assert "meta.historia ? h('p', { class: 'lj-historia', text: meta.historia })" in MOT
    # el contador de la sala sigue contando solo los 18 juegos
    assert "const n = LJ.JUEGOS.filter((j) => st.desc[j.id]).length;" in MOT
    # el logro «todos los juegos» no cambia
    assert "ok: (s) => LJ.JUEGOS.every((j) => s.desc[j.id])" in MOT
    # Lumi lo comenta al volver
    assert "else if (d.reto) t =" in BIE and "if (d.reloj) t =" in BIE


def test_el_reloj_se_abre_desde_michi():
    # spec 039: los juegos de la otra hora ya están hechos (antes, LJ.RELOJ_LISTO = false los bloqueaba)
    assert "LJ.RELOJ_LISTO = true;" in CARG
    assert "if (LJ.RELOJ && LJ.RELOJ_LISTO) extra(LJ.RELOJ," in MOT
    # spec 038: el reloj ya es de Michi (lumi_misterio.js); los juegos se abren desde el ordenador de Lumi
    assert "'#lumi-hola .lh-room .clock'" not in CARG
    MIS = open("app/bienvenida_static/lumi_misterio.js", encoding="utf-8").read()
    assert "#lumi-hola .lh-room .clock" in MIS and "window.LumiJuegos.abrirReloj(id" in MIS and "RELOJ_LISTO" in MIS
    for f in ("reloj.js", "r_juegos1.js", "r_juegos2.js"):
        assert f in LJ.JUEGOS


def test_vision_nueva_sigue_aislada():
    assert "V.ImageSegmenter, 'selfie_segmenter.tflite'" in VIS and "V.ObjectDetector, 'efficientdet_lite0.tflite'" in VIS
    assert "self.fetch = (u, o) => (mismoOrigen(u)" in VIS and "self.WebSocket = undefined" in VIS
    assert "nFrame % 5 === 0" in VIS            # los objetos, cada pocos fotogramas


def test_retos_sin_red_ni_groq():
    for nombre, src in [("retos.js", RET)] + list(RJ.items()):
        assert "http://" not in src and "https://" not in src, nombre
        assert "groq" not in src.lower(), nombre
        assert "localStorage.setItem" not in src, nombre      # no tocan lo guardado de Lumi ni de Michi
    # lo único que se pide: las palabras de tus clases, a tu propio servidor
    assert re.findall(r"fetch\('([^']+)'", "".join(RJ.values())) == ["/assistant/study/content"]


def test_accesibilidad_de_los_retos():
    todos = "".join(RJ.values())
    # sin destellos rápidos: el aviso que parpadea se queda fijo si el perfil pide calma
    assert todos.count("J.quieto()") >= 2
    # siempre hay forma de jugar sin cámara
    assert todos.count("toque:") == 18
    assert "R.cartas = " in RET and "R.toqueEn = " in RET
