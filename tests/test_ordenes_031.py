# -*- coding: utf-8 -*-
"""Spec 031: cerebro de órdenes, «Responder por voz», ayuda nueva, repaso narrado y perfiles que se notan."""
import shutil
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import assistant

ROOT = Path(__file__).resolve().parents[1]
FIX = Path(__file__).parent / "fixtures"
ORD = (ROOT / "app" / "assistant_static" / "ordenes.js").read_text(encoding="utf-8")
ASI = (ROOT / "app" / "assistant_static" / "assistant.js").read_text(encoding="utf-8")
HTML = (ROOT / "app" / "html_template.py").read_text(encoding="utf-8")


@pytest.fixture()
def client(tmp_path, monkeypatch):
    logs = tmp_path / "logs"
    logs.mkdir()
    for f in FIX.glob("session_*.json"):
        shutil.copy(f, logs / f.name)
    monkeypatch.setattr(assistant, "_logs_dir", lambda: logs)
    app = FastAPI()
    app.include_router(assistant.router)
    return TestClient(app)


def test_ordenes_se_sirve_y_carga_antes_que_lumi(client):
    r = client.get("/assistant/ordenes.js")
    assert r.status_code == 200 and "javascript" in r.headers["content-type"]
    s = assistant._SNIPPET
    assert s.index("/bienvenida.js") < s.index("/assistant/ordenes.js") < s.index("/assistant/assistant.js")


def test_comandos_de_voz_usan_el_cerebro_y_conservan_los_de_siempre():
    cmd = HTML[HTML.index("function command(raw)"):HTML.index("/* ---------- Atajos de teclado")]
    assert "window.AulaOrdenes" in cmd and "sesionActiva: state.session.active" in cmd
    # respaldo: la cadena antigua sigue ahí, después del intento con el cerebro
    assert cmd.index("O.procesar") < cmd.index("startSession();") and "/\\b(fusionar|fusion)\\b/" in cmd
    assert "window.AulaVoz" in HTML and "pausar:" in HTML and "reanudar:" in HTML
    for k in ('k === "r"', 'k === "v"', 'k === "t"', 'k === "m"'):
        assert k in HTML


def test_cerebro_cubre_toda_la_pestana_y_es_prudente():
    for oid in ("iniciar", "detener", "pausar", "reanudar", "grabar10", "micro", "pantalla", "ambas", "pestana", "foto", "autofoto",
                "cada30", "alcambiar", "hablantes", "inscribir", "leerauto", "silencio", "fusionar", "leer", "limpiar", "markdown",
                "json", "texto", "copiar", "imprimir", "academico", "companero", "descriptivo", "visual", "breve", "oscuro", "claro",
                "contraste", "grande", "pequena", "transparente", "flotante", "iconos", "describe", "pvision", "psordera",
                "pcognitiva", "pninguno", "analytics", "estudio", "cronica", "envivo", "compartir", "fin", "ayuda", "tutorial", "ejemplo"):
        assert f"id: '{oid}'" in ORD, oid
    assert "id: 'limpiar', g: 'Resumen', p: 1" in ORD and "id: 'fin', g: 'Ir a', p: 1" in ORD   # lo que borra pide «sí»
    assert "r.palabras > 4" in ORD            # durante la clase, frases largas sin «Lumi» no son órdenes
    assert "Math.abs(a.length - b.length) <= 3" in ORD   # «foto» no casa con «fotosíntesis»
    assert "fetch(" not in ORD and "XMLHttpRequest" not in ORD   # no envía nada a la red


def test_ayuda_nueva_con_tutorial_y_ejemplo_que_no_toca_datos():
    for frag in ("aoTab_", "'voz', '🎤 Voz'", "'probar'", "'tutorial'", "'ejemplo'", "'teclado'", "const PARTES = [", "const GUION = [",
                 "no toca tus sesiones"):
        assert frag in ORD, frag
    ej = ORD[ORD.index("function ejemplo()"):ORD.index("function finEjemplo()")]
    assert "localStorage.setItem" not in ej and "state." not in ej and "btnStart" not in ej


def test_responder_por_voz_ordenes_y_pregunta_a_lumi():
    ask = ASI[ASI.index("async function ask("):ASI.index("function stop()")]
    assert "O.procesar(oido, { origen: 'lumi' })" in ask and "chat(oido)" in ask
    lis = ASI[ASI.index("function listen()"):ASI.index("function escucha()")]
    assert "AV.pausar()" in lis and "AV.reanudar()" in lis
    assert "async function chat(inicial)" in ASI and "O.pendiente()" in ASI


def test_repaso_etiquetas_cortas_y_sin_vacias(client):
    s = client.get("/assistant/logs").json()["sessions"]
    assert all("corta" in x and "vacia" in x for x in s)
    assert all(len(x["corta"]) <= 30 and x["corta"].endswith("interv.") for x in s)
    assert "sessions.filter((s) => s.entries)" in ASI and "s.corta || s.label" in ASI
    assert "#aula-assistant .la-actions button{white-space:normal" in ASI


def test_resumen_narrado_cuenta_de_que_trato(client):
    r = client.get("/assistant/logs/session_sess_1794433346056_20261111_230009.json/narration").json()
    dichos = [x["say"] for x in r["steps"]]
    assert any(d.startswith("De qué trató:") for d in dichos) or any(d.startswith("Lo más importante:") for d in dichos)
    assert "11 de noviembre de 2026" in dichos[0]
    c = client.get("/assistant/logs/session_sess_1794433346056_20261111_230009.json/narration", params={"mode": "completo"}).json()
    assert not any(x["say"].startswith("De qué trató:") for x in c["steps"])   # el paso a paso no cambia


def test_resumen_narrado_local():
    textos = ["Hoy vemos la fotosíntesis y cómo la clorofila capta la luz del sol.",
              "La fotosíntesis ocurre en los cloroplastos de las hojas verdes de la planta.",
              "Sin clorofila la planta no puede hacer la fotosíntesis ni fabricar glucosa.", "Vale."]
    out = assistant._resumen_narrado(textos)
    assert out[0].startswith("De qué trató:") and "fotosíntesis" in out[0] and "clorofila" in out[0]
    assert out[1].startswith("Lo más importante:") and out[1].count("«") <= 3
    assert assistant._resumen_narrado([]) == []


def test_perfiles_que_se_notan_y_se_deshacen():
    css = ASI[ASI.index("const ACCESS_CSS"):ASI.index("function applyAccess")]
    assert "body{zoom:1.3" in css                                  # baja visión: toda la pantalla más grande
    assert "#aula-sordera-barra" in css and "#aula-sordera-sub" in css and "--spk" in css
    assert 'grid-template-areas:"sesion" "vivo" "resumen" "personas"' in css and "#aula-cog-pasos" in css
    assert "try { perfilVivo(kind); }" in ASI
    pv = ASI[ASI.index("function perfilVivo(kind)"):ASI.index("function perfilSordera()")]
    assert "window.speak = PV.speak0" in pv and "delete speechSynthesis.speak" in pv and "disconnect()" in pv


def test_enlaces_de_la_barra_y_selector_escuchar():
    assert "a.btn.sec{" in HTML and "a.btn.sec:visited{color:var(--txt)}" in HTML
    assert "#panelSesion select{max-width:100%;min-width:0}" in HTML
