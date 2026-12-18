# -*- coding: utf-8 -*-
"""Spec 039: los 6 juegos de «la otra hora» (reloj.js + r_juegos1/2.js) y Matrix que no se corta."""
import re
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import lumi_juegos as LJ

ROOT = Path(__file__).resolve().parents[1]
JS = ROOT / "app" / "juegos_static"
BS = ROOT / "app" / "bienvenida_static"
leer = lambda p: p.read_text(encoding="utf-8")  # noqa: E731
RX, J1, J2 = leer(JS / "reloj.js"), leer(JS / "r_juegos1.js"), leer(JS / "r_juegos2.js")
CARG, VIS = leer(JS / "juegos.js"), leer(JS / "vision.js")
MIS, BIE = leer(BS / "lumi_misterio.js"), leer(BS / "bienvenida.js")
IDS = ["vigilia", "golpe", "gestalt", "eco", "palimpsesto", "duelo"]


def test_se_sirven_y_nada_mas():
    api = FastAPI(); api.include_router(LJ.page_router); c = TestClient(api)
    for f in ("reloj.js", "r_juegos1.js", "r_juegos2.js"):
        r = c.get(f"/juegos/{f}")
        assert r.status_code == 200 and "javascript" in r.headers["content-type"]
    assert c.get("/juegos/..%2Flumi_juegos.py").status_code == 404
    assert c.get("/juegos/r_juegos3.js").status_code == 404


def test_cada_juego_definido_con_sus_capitulos():
    todo = J1 + J2
    for id_ in IDS:
        assert f"LJ.def('{id_}', {{" in todo, id_
        m = re.search(r"RL\('%s', '[^']+', '[^']+', '(r_juegos\d\.js)'.*?\[([^\]]+)\]\)" % id_, CARG)
        assert m, id_
        fichero = J1 if m.group(1) == "r_juegos1.js" else J2
        assert f"LJ.def('{id_}'" in fichero                       # está en el archivo que dice el registro
        caps = re.findall(r"'([^']+)'", m.group(2))
        bloque = fichero.split(f"LJ.def('{id_}'")[1].split("LJ.def(")[0]
        assert "RX.capitulos(J, [" + ", ".join(f"'{c}'" for c in caps) + "]" in bloque, id_   # mismos capítulos que la ficha
        assert "toque:" in bloque and "camara:" in bloque and "reglas:" in bloque   # siempre se puede sin cámara
        assert "_cap: cap" in bloque


def test_privacidad_y_sin_red():
    for src in (RX, J1, J2):
        assert "fetch(" not in src and "XMLHttpRequest" not in src and "http" not in src
        assert "localStorage.setItem" not in src and "toDataURL" not in src and "getImageData" not in src
    # el golpe solo LEE lo que Michi robó
    assert "localStorage.getItem('lumi.michi')" in J1


def test_motor_de_la_otra_hora():
    assert "getContext('webgl2'" in RX and "versión sencilla" in RX         # WebGL2 con alternativa 2D
    assert "quieto()" in RX                                                   # movimiento reducido: sin niebla animada
    for f in ("RX.dtw", "RX.reconoce", "RX.mascaraHace", "RX.silLinea", "RX.presencia", "RX.banco", "RX.pruebas"):
        assert f + " = " in RX
    assert "toca('cara')" in VIS and "toca('segmento')" in VIS and "out.tms" in VIS   # planificador y tiempos por tarea


def test_desbloqueado_y_el_reloj_lleva_a_la_otra_hora():
    assert "LJ.RELOJ_LISTO = true;" in CARG
    assert "pide('/juegos/reloj.js')" in CARG
    assert "const OTRA_HORA = {" in MIS and "L.abrirReloj(id, { origen: 'reloj' })" in MIS
    assert "MATRIX, OTRA_HORA);" in MIS


def test_matrix_no_se_corta_y_se_retoma_sola():
    assert "protegida: true" in MIS.split("const MATRIX = {")[1][:200]
    assert "const protegida = () => !!(actual && actual.protegida);" in BIE
    assert "lanzar: (s) => { if (protegida() && s !== actual) return false;" in BIE
    assert "if (protegida() && n < 30)" in BIE                      # los avisos esperan a que acabe
    assert "pastillaAbierta('cortada')" in MIS and "if (r === 'cortada') return;" in MIS
    assert "retomarMatrix(false); }, 3000);" in MIS                 # se retoma sola cuando Lumi queda libre
    # el doble toque en Lumi no cambia (cosquillas): juegos.js no sabe nada de Matrix
    assert "matrix" not in CARG.lower() and "retomar" not in CARG
