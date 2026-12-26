# -*- coding: utf-8 -*-
"""Spec 063: Lumi te lee la cara si tú quieres. Todo local, apagado de fábrica, con permiso, y sin concluir nada que no se sostenga."""
import random
import re
from datetime import datetime, timedelta
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import lumi_lab as W, lumi_personas as P, lumi_semblante as S

LAB = Path(__file__).resolve().parent.parent / "app" / "lab_static"
JS = {n: (LAB / n).read_text("utf-8") for n in ("semblante.js", "acompana.js", "semblanza.js", "semblante.html")}


@pytest.fixture()
def c():
    app = FastAPI()
    app.include_router(S.router, prefix="/assistant")
    app.include_router(W.page_router)
    S.borra()
    yield TestClient(app, client=("127.0.0.1", 5000))
    S.borra()


def dia(n, h, m=0):
    return (datetime.now().replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=n) + timedelta(hours=h, minutes=m))


def minuto(cuando, tema="", **p):
    r = {"centrado": 0.6, "duda": 0.1, "cansancio": 0.1, "gusto": 0.1, "lejos": 0.1, **p}
    s = sum(r.values())
    return {"t": int(cuando.timestamp() * 1000), "seg": 60, "p": {k: v / s for k, v in r.items()}, "parp": 14, "bost": 0, "tema": tema}


def mete(c, minutos, persona="yo"):
    for i in range(0, len(minutos), 200):
        r = c.post("/assistant/semblante/minutos", json={"persona": persona, "minutos": minutos[i:i + 200]})
        assert r.status_code == 200, r.text


# ── La página y los permisos ─────────────────────────────────────────────────
def test_la_pagina_se_sirve_con_lo_suyo(c):
    r = c.get("/semblante")
    assert r.status_code == 200 and 'lang="es"' in r.text and 'class="skip"' in r.text and "data-mando" in r.text
    for s in re.findall(r'src="/lab/([^"]+)"', r.text):
        assert c.get("/lab/" + s).status_code == 200, s


def test_apagado_de_fabrica_y_con_permiso_explicito():
    a = JS["acompana.js"]
    assert "if (!yo.si) { if (sinPreguntar || !await permiso()) return false; }" in a                 # nunca enciende sin haber dicho que sí
    assert "if (ss() === '1' && lee().si) enciende({ sinPreguntar: true })" in a                         # y solo sigue en la pestaña donde lo encendiste
    assert "if (!lugar.value)" in a and "if (menor.checked && !auto.checked)" in a                       # dónde estás, y permiso de familia y centro si eres menor
    assert "diario = h('input', { type: 'checkbox', id: 'la-di' })" in a and "diario.checked = !!yo.diario" in a   # guardar es otra casilla, sin marcar
    assert "● Cámara" in a and "Apagar la cámara" in a


def test_en_un_centro_de_la_union_europea_no_interpreta_nada():
    a = JS["acompana.js"]
    assert "solo = () => yo.lugar === 'ue-centro'" in a
    i = a.index("if (solo()) { r = {")
    assert "estado: r.estado === 'noveo' ? 'noveo' : 'nose', p: {}" in a[i:i + 200] and "L.vacia(true)" in a[i:i + 260]     # ni estado, ni reparto, ni diario
    assert "if (!l.length || !yo.diario || solo()) return" in a and "|| solo() ||" in a[a.index("async function frase"):][:120]
    assert "5.1.f" in JS["semblante.html"] and "7593/2025" in JS["semblante.html"]


def test_ni_imagenes_ni_red_en_las_cuentas():
    s, a = JS["semblante.js"], JS["acompana.js"]
    for t in ("fetch(", "localStorage", "sessionStorage", "XMLHttpRequest", "document.", "sendBeacon"):
        assert t not in s, t                                                                             # el cerebro son cuentas y nada más
    for t in ("toDataURL", "toBlob", "MediaRecorder", "ImageData", "drawImage", "createImageBitmap"):
        assert t not in a and t not in s and t not in JS["semblanza.js"], t
    assert set(re.findall(r"fetch\(([^,)]+)", a)) == {"API + '/minutos'", "'/assistant/lab/animo/frase'"}   # números por minuto (si quieres) y una frase escrita


def test_explica_corrige_y_no_insiste():
    s, a = JS["semblante.js"], JS["acompana.js"]
    assert "PORQUE" in s and "PESOS" in s and "Aciertas" in a and "No es eso…" in a
    assert "nose" in s and "pesos" in JS["semblanza.js"].lower()                                         # sabe decir «no lo sé» y enseña sus pesos
    assert "25000" in a and "No, gracias" in a
    for mal in ("enfad", "triste", "deprim", "ansied", "aburrid", "nota", "suspen"):
        assert mal not in " ".join(re.findall(r"NOMBRE = \{[^}]+\}", s)).lower()                         # no pone etiquetas que una cara no puede dar


def test_una_sola_camara_y_menos_trabajo():
    ctl, esp = (LAB / "control.js").read_text("utf-8"), (LAB / "espejo.js").read_text("utf-8")
    assert "caras(f) { caras.add(f); return () => caras.delete(f); }" in ctl and "lumi:mando" in ctl and "lumi:mando" in JS["acompana.js"]
    assert "cada = 0" in esp and "performance.now() - tVuelo >= cada" in esp and "cada: 105" in JS["acompana.js"]


# ── El diario ────────────────────────────────────────────────────────────────
def test_solo_numeros_validos_y_solo_desde_este_ordenador(c):
    bueno = minuto(dia(1, 10))
    for mal in ({**bueno, "p": {"centrado": 1}}, {**bueno, "p": {k: 0.5 for k in S.ESTADOS}}, {**bueno, "seg": 900}, {**bueno, "tema": "x" * 81}):
        assert c.post("/assistant/semblante/minutos", json={"persona": "yo", "minutos": [mal]}).status_code == 422
    assert c.post("/assistant/semblante/minutos", json={"persona": "../x", "minutos": [bueno]}).status_code == 422
    fuera = TestClient(c.app, client=("192.168.1.44", 5000))
    assert fuera.get("/assistant/semblante/analisis").status_code == 403 and fuera.get("/assistant/semblante/datos.csv").status_code == 403


def test_encuentra_lo_que_hay_y_calla_si_no_hay(c):
    g = random.Random(3)
    con = [minuto(dia(d, h, m), t, centrado=ce + g.uniform(-.05, .05), duda=du) for d in range(1, 8)
           for h, ce, t, du in ((9, .75, "Redes", .08), (11, .7, "Cifrado", .34), (21, .4, "Historia", .08)) for m in range(12)]
    mete(c, con)
    j = c.get("/assistant/semblante/analisis").json()
    assert any("por la mañana" in x for x in j["dice"]) and any("«Cifrado»" in x for x in j["dice"]) and j["minutos"] == len(con)
    c.delete("/assistant/semblante")
    # lo mismo con todo al azar: no puede salir ninguna conclusión
    mete(c, [minuto(dia(d, h, m), g.choice(["Redes", "Cifrado", "Historia"]), centrado=.6 + g.uniform(-.15, .15)) for d in range(1, 8) for h in (9, 15, 21) for m in range(12)])
    assert c.get("/assistant/semblante/analisis").json()["dice"] == []
    # y con un solo día, por mucha diferencia que haya, tampoco
    c.delete("/assistant/semblante")
    mete(c, [minuto(dia(1, h, m), centrado=ce) for h, ce in ((9, .95), (21, .1)) for m in range(30)])
    j = c.get("/assistant/semblante/analisis").json()
    assert not any("Te concentras mejor" in x for x in j["dice"]) and j["falta"]


def test_falsas_alarmas_por_debajo_de_una_de_cada_diez():
    """40 personas sin ningún patrón: decir que tienen una hora mejor sería inventárselo."""
    g, falsas = random.Random(11), 0
    for _ in range(40):
        base = {d: g.uniform(.4, .7) for d in range(8)}
        filas = [{"t": int(dia(d + 1, h, m).timestamp() // 60), "seg": 60, "centrado": base[d] + g.uniform(-.2, .2), "duda": .1, "cansancio": .1, "gusto": .1, "lejos": .1, "tema": ""}
                 for d in range(8) for h in (9, 21) for m in range(12)]
        falsas += S._horas(filas)[0] is not None
    assert falsas <= 4, falsas


def test_el_grupo_solo_existe_con_cinco_personas_y_no_dice_cuantas(c):
    ya = datetime.now() - timedelta(minutes=12)
    for i in range(4):
        mete(c, [minuto(ya, centrado=.5 + i / 10)], f"p{i}")
    j = c.get("/assistant/semblante/clase").json()
    assert j["tramos"] == [] and "al menos 5" in j["aviso"] and "4" not in j["aviso"]
    mete(c, [minuto(ya)], "p4")
    r = c.get("/assistant/semblante/clase")
    assert len(r.json()["tramos"]) == 1 and not re.search(r"p\d|persona\"|\"n\"", r.text)


def test_borrar_borra_de_verdad(c, monkeypatch, tmp_path):
    mete(c, [minuto(dia(1, 10))], "ana")
    mete(c, [minuto(dia(1, 10), "=2+2")], "luis")
    assert "'=2+2" in c.get("/assistant/semblante/datos.csv?persona=luis").text                          # una hoja de cálculo no lo toma por fórmula
    assert c.delete("/assistant/semblante?persona=ana").json()["borrados"] == 1
    assert c.get("/assistant/semblante/analisis?persona=ana").json()["minutos"] == 0
    assert c.get("/assistant/semblante/analisis?persona=luis").json()["minutos"] == 1
    P._borra_semblante("luis")                                                                           # olvidar a alguien también borra su diario
    assert c.get("/assistant/semblante/analisis?persona=luis").json()["minutos"] == 0
    t = Path(P.__file__).read_text("utf-8")
    assert t.count("_borra_semblante(") == 3


def test_lo_viejo_se_borra_solo(c):
    mete(c, [minuto(dia(S.DIAS + 3, 10)), minuto(dia(1, 10))])
    assert c.get("/assistant/semblante/analisis").json()["minutos"] == 1


def test_lo_de_antes_no_se_toca():
    """La veleta sigue sin mirar caras: son dos cosas distintas y así se le explica a la gente."""
    t = (LAB.parent / "lumi_animo.py").read_text("utf-8") + (LAB / "animo.js").read_text("utf-8")
    assert "semblante" not in t and "getUserMedia" not in t
