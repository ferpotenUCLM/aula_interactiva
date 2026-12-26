# -*- coding: utf-8 -*-
"""Spec 062: la mirada fina. Las cuentas se prueban en el navegador con una persona simulada; aquí se vigila lo que no debe romperse."""
import re
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import lumi_lab

LAB = Path(__file__).resolve().parents[1] / "app/lab_static"
FINA = (LAB / "mirafina.js").read_text(encoding="utf-8")
MANDO = (LAB / "control.js").read_text(encoding="utf-8")


@pytest.fixture(scope="module")
def c():
    app = FastAPI()
    app.include_router(lumi_lab.page_router)
    return TestClient(app)


def test_se_sirve_y_solo_se_pide_al_usar_los_ojos(c):
    r = c.get("/lab/mirafina.js")
    assert r.status_code == 200 and "javascript" in r.headers["content-type"]
    assert "mirafina.js" not in (LAB / "mirada.html").read_text(encoding="utf-8")
    assert re.search(r"if \(ojos && window\.Worker\) await carga\('mirafina\.js'", MANDO)


def test_las_cuentas_no_guardan_ni_envian_nada():
    for prohibido in ("getUserMedia", "localStorage", "sessionStorage", "indexedDB", "fetch(", "XMLHttpRequest", "WebSocket", "toDataURL", "toBlob", "http://", "https://"):
        assert prohibido not in FINA, prohibido


def test_recordar_la_mirada_es_voluntario_y_sin_imagenes():
    # lo que se queda en el ordenador se pide sin la piel (`todo: false`) y solo desde la casilla o si ya estaba marcada
    assert "pide({ t: 'saca', todo: false })" in MANDO
    assert re.search(r"localStorage\.setItem\(YO", MANDO)
    assert "id: 'lm-yo'" in MANDO and "Olvidado: no queda nada tuyo guardado." in MANDO
    assert re.search(r"ref: todo && a\.ref \?", FINA)
    assert "if (fina && guardada()) recuerda(true)" in MANDO


def test_el_error_se_mide_con_puntos_que_no_se_aprendieron():
    lista = lambda n: [tuple(map(float, p)) for p in re.findall(r"\[([\d.]+), ([\d.]+)\]", re.search(n + r" = (\[\[.*?\]\])", MANDO).group(1))]
    aprende, prueba, repaso = lista("PUNTOS"), lista("PRUEBA"), lista("REPASO")
    assert len(aprende) == 9 and len(prueba) == 4 and not set(aprende) & set(prueba)
    assert len(repaso) == 4 and set(repaso) <= set(aprende)


def test_el_rastreador_de_antes_sigue_y_se_queda_el_que_menos_falla():
    assert "const mod = R.aprende(m)" in MANDO and "e.viejo < e.nuevo * 0.9" in MANDO
    assert "function aprende(muestras)" in (LAB / "rastreo.js").read_text(encoding="utf-8")


def test_si_se_corta_dice_por_que_y_no_pierde_lo_que_sabia():
    assert "La cámara se ha apagado a mitad" in MANDO
    assert re.search(r"if \(!out && fino && antes && antes\.fina\) \{ await fino\.pide\(\{ t: 'pon', E: antes\.fina \}\); hechoFino = true; \}", MANDO)


def test_la_luz_de_pantalla_no_destella_ni_tapa():
    css = re.search(r"#lm-faro\{([^}]*)\}", MANDO).group(1)
    assert "pointer-events:none" in css
    assert float(re.search(r"transition:opacity ([\d.]+)s", css).group(1)) >= 1      # se enciende y se apaga despacio
    assert "if (luzP) faro(false)" in MANDO                                          # al apagar la cámara, también se va


def test_la_pagina_no_promete_de_mas():
    t = (LAB / "mirada.html").read_text(encoding="utf-8")
    assert "persona simulada" in t and "con la tuya puede cambiar" in t and "nunca una imagen" in t


def test_si_tapas_la_ventana_la_camara_se_apaga_y_al_volver_se_sigue():
    assert "document.hidden && (on || marcha)" in (LAB / "espejo.js").read_text(encoding="utf-8")
    assert "Seguimos por donde íbamos" in MANDO and "if (T.fuera || (!cam && !await vuelve(T))) return false" in MANDO
    assert "● Cámara encendida · Dejarlo" in MANDO                                   # también se avisa mientras se calibra
