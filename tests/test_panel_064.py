# -*- coding: utf-8 -*-
"""Spec 064: el Panel de control. Reúne lo que ya había; se abre encima de la clase y se maneja también con la voz."""
import re
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import lumi_lab as W

APP = Path(__file__).resolve().parent.parent / "app"
PAN = (APP / "lab_static/panel.js").read_text("utf-8")
FAC = (APP / "assistant_static/facil.js").read_text("utf-8")
ORD = (APP / "assistant_static/ordenes.js").read_text("utf-8")


@pytest.fixture(scope="module")
def c():
    app = FastAPI()
    app.include_router(W.page_router)
    return TestClient(app)


def test_pagina_propia_y_descarga_perezosa(c):
    r = c.get("/panel")
    assert r.status_code == 200 and "/lab/panel.js" in r.text and "noscript" in r.text
    assert c.get("/lab/panel.js").status_code == 200
    paquete = (APP / "assistant.py").read_text("utf-8")
    assert "panel.js" not in paquete                                   # la clase no pesa más: solo se baja si lo abres


def test_se_llega_desde_los_cuatro_sitios():
    assert "p.id = 'btnPanel'" in FAC and "p.onclick = () => panel()" in FAC                     # modo normal: el botón de arriba
    assert 'data-p="panel"' in FAC and "if (b.dataset.p === 'panel') panel();" in FAC            # modo fácil: el pie
    assert 'class="ae-panel" data-c="panel" aria-keyshortcuts="3"' in FAC                         # al elegir modo: la tercera puerta
    assert "else if (k === '3') { e.preventDefault(); panel(); }" in FAC
    assert "{ id: 'panel', g: 'Ir a'" in ORD and "'panel de control'" in ORD                      # y por voz
    assert FAC.count("panel de control|^(las |mis )?(opciones|ajustes)$|cuadro de mandos") == 2   # también en el fácil y al elegir


def test_no_corta_la_clase_ni_se_confunde_con_ella():
    # va por encima, sin navegar; lo de debajo se queda quieto y vuelve a estar como estaba
    assert "e.inert = true" in PAN and "quietos.forEach((e) => { e.inert = false; })" in PAN
    assert "location.href" not in PAN
    assert "target: SOLA ? null : '_blank'" in PAN                                                # las puertas, en otra pestaña
    i = ORD.index("LP.abierto()")
    assert "opt.sesionActiva && !/^(oye |hola )?lumi\\b/.test(t)" in ORD[i:i + 160]                # grabando, hace falta decir «Lumi»
    assert ORD.index("LP.abierto()") < ORD.index("window.AulaFacil; if (F && (F.activo()")


def test_voz_di_lo_que_pone():
    assert "function oir(texto)" in PAN and "label.k" in PAN[PAN.index("function oir(texto)"):]
    assert "ya estaba puesto" in PAN and "ya estaba quitado" in PAN                               # «quita…» no enciende lo que estaba apagado
    assert "Cámara apagada." in PAN[PAN.index("function oir(texto)"):]


def test_la_camara_solo_si_la_eliges_y_siempre_se_ve():
    assert "● Cámara encendida" in PAN and "cam.hidden = !(m || a)" in PAN
    assert "getUserMedia" not in PAN and "toDataURL" not in PAN
    assert set(re.findall(r"fetch\(([^,)]+)", PAN)) == {"'/assistant/lab/rendimiento'"}


def test_todas_las_puertas_existen():
    """Cada página que enseña el panel está servida por la app."""
    codigo = "".join(p.read_text("utf-8") for p in APP.glob("*.py"))
    for u in set(re.findall(r"\['(/[a-z?=1]*)', '", PAN)):
        u = u.split("?")[0]
        assert u == "/" or f'"{u}"' in codigo, u


def test_en_casa_de_michi_tambien_hay_historia():
    assert "cuadro de palancas" in PAN and "Michi" in PAN


def test_lo_de_antes_sigue():
    for x in ('class="ae-op ae-facil" data-c="facil" aria-keyshortcuts="1"', 'class="ae-op ae-normal" data-c="normal" aria-keyshortcuts="2"', "b.id = 'btnFacil'", 'data-p="ayuda"', 'data-p="voz"', 'data-p="salir"'):
        assert x in FAC, x
    for x in ("analytics", "estudio", "biblioteca", "laboratorio", "sinmanos", "animo", "facil"):
        assert f"{{ id: '{x}'" in ORD, x
