# -*- coding: utf-8 -*-
import shutil
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.responses import HTMLResponse
from fastapi.testclient import TestClient

from app import assistant

FIX = Path(__file__).parent / "fixtures"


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


def test_lista_sin_duplicados_y_con_la_instantanea_mas_completa(client):
    s = client.get("/assistant/logs").json()["sessions"]
    assert len(s) == 2                                   # 3 ficheros, 2 sesiones
    por_sesion = {x["session_id"]: x for x in s}
    assert por_sesion["sess_1794428924559"]["id"].endswith("213625.json")
    assert s[0]["ended_at"] >= s[1]["ended_at"]          # más reciente primero


def test_resumen(client):
    r = client.get("/assistant/logs/session_sess_1794433346056_20261111_230009.json/narration").json()
    texto = " ".join(x["say"] for x in r["steps"])
    assert "11 de noviembre de 2026" in texto
    assert "Fernando" in texto and "sin identificar" in texto
    assert "chat flotante" in texto
    assert r["stats"]["boards"] == 3


def test_completo_omite_ruido_y_cierra_con_fin_de_clase(client):
    r = client.get("/assistant/logs/session_sess_1794433346056_20261111_230009.json/narration",
                   params={"mode": "completo"}).json()
    dichos = [x["say"] for x in r["steps"]]
    assert not any(d.endswith("dijo: ...") for d in dichos)
    assert any("La clase terminó" in d for d in dichos)
    assert [x["i"] for x in r["steps"]] == list(range(len(r["steps"])))


@pytest.mark.parametrize("bad", ["..%2F..%2Fetc%2Fpasswd", "x.json", "session_a.txt", "session_..%2Fb.json"])
def test_ids_invalidos_se_rechazan(client, bad):
    assert client.get(f"/assistant/logs/{bad}/narration").status_code in (400, 404)


def test_log_inexistente_404_y_modo_invalido_422(client):
    assert client.get("/assistant/logs/session_nope.json/narration").status_code == 404
    ok = "session_sess_1794433346056_20261111_230009.json"
    assert client.get(f"/assistant/logs/{ok}/narration", params={"mode": "x"}).status_code == 422


def test_inyector_anade_script_una_sola_vez():
    app = FastAPI()
    app.include_router(assistant.router)
    assistant.install_injector(app)

    @app.get("/", response_class=HTMLResponse)
    def index():
        return "<html><body><h1>hola</h1></body></html>"

    c = TestClient(app)
    html = c.get("/").text
    assert html.count("/paquete.js?v=") == 1 and html.endswith("</body></html>")   # spec 045: un solo paquete
    assert c.get("/assistant/logs").headers["content-type"].startswith("application/json")
