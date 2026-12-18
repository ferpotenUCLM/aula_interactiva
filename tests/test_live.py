# -*- coding: utf-8 -*-
import asyncio

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import assistant, lumi_live


@pytest.fixture()
def c(monkeypatch):
    monkeypatch.setenv("AULA_LIVE", "1")
    monkeypatch.setenv("AULA_LIVE_PIN", "4321")
    monkeypatch.setitem(lumi_live._state, "on", None)
    lumi_live._backlog.clear()
    app = FastAPI()
    app.include_router(assistant.router)
    return TestClient(app)


def test_desactivado_por_defecto(monkeypatch):
    monkeypatch.delenv("AULA_LIVE", raising=False)
    monkeypatch.setitem(lumi_live._state, "on", None)
    app = FastAPI()
    app.include_router(assistant.router)
    cl = TestClient(app)
    assert cl.get("/assistant/live").status_code == 200            # la página espera a que empiece
    assert cl.get("/assistant/live/backlog?pin=1234").status_code == 404
    assert cl.get("/assistant/live/info").json() == {"enabled": False, "pin": None}


def test_pin_obligatorio_y_flujo(c):
    info = c.get("/assistant/live/info").json()
    assert info["enabled"] and info["pin"] == "4321" and isinstance(info["urls"], list)
    assert all(u.endswith("/assistant/live?pin=4321") for u in info["urls"])
    body = {"entries": [{"who": "Profe", "text": "Hola a todos", "ts": "10:00"}, {"text": "  "}]}
    assert c.post("/assistant/live/push", json=body).status_code == 401
    assert c.post("/assistant/live/push", json=body, headers={"X-Live-Pin": "0000"}).status_code == 401
    assert c.post("/assistant/live/push", json=body, headers={"X-Live-Pin": "4321"}).status_code == 200
    assert c.get("/assistant/live/backlog?pin=1").status_code == 401
    ev = c.get("/assistant/live/backlog?pin=4321").json()["events"]
    assert len(ev) == 1 and ev[0]["text"] == "Hola a todos" and ev[0]["id"] >= 1


def test_pagina_accesible_y_limite_de_push(c):
    html = c.get("/assistant/live").text
    assert "EventSource" in html and 'aria-live="polite"' in html and 'lang="es"' in html
    big = {"entries": [{"text": "x"}] * 51}
    assert c.post("/assistant/live/push", json=big, headers={"X-Live-Pin": "4321"}).status_code == 422


def test_info_solo_desde_este_equipo(c, monkeypatch):
    monkeypatch.setattr(lumi_live, "_LOCAL", {"127.0.0.1"})
    assert c.get("/assistant/live/info").status_code == 403


def test_publicar_llega_a_los_suscriptores():
    q = asyncio.Queue(maxsize=2)
    lumi_live._subs.add(q)
    try:
        for i in range(3):
            lumi_live.publish({"who": "", "text": str(i), "ts": ""})     # el 3.º no cabe: se descarta sin romper
        assert q.qsize() == 2
    finally:
        lumi_live._subs.discard(q)


@pytest.fixture()
def off(monkeypatch):
    """Sin AULA_LIVE ni PIN fijo: todo se decide desde la interfaz."""
    monkeypatch.delenv("AULA_LIVE", raising=False)
    monkeypatch.delenv("AULA_LIVE_PIN", raising=False)
    monkeypatch.setitem(lumi_live._state, "on", None)
    lumi_live._backlog.clear()
    app = FastAPI()
    app.include_router(assistant.router)
    return TestClient(app)


def test_activar_y_desactivar_desde_la_interfaz(off):
    assert off.get("/assistant/live/info").json()["enabled"] is False
    on = off.post("/assistant/live/toggle", json={"on": True}).json()
    assert on["enabled"] and len(on["pin"]) == 4 and on["local_url"].endswith(f"pin={on['pin']}")
    pin = on["pin"]
    assert off.post("/assistant/live/push", json={"entries": [{"who": "Profe", "text": "Hoy: BPMN"}]},
                    headers={"X-Live-Pin": pin}).status_code == 200
    assert off.get(f"/assistant/live/backlog?pin={pin}").json()["events"][0]["text"] == "Hoy: BPMN"
    # Apagar: se borra lo emitido y nada queda accesible
    assert off.post("/assistant/live/toggle", json={"on": False}).json() == {"enabled": False, "pin": None}
    assert off.get(f"/assistant/live/backlog?pin={pin}").status_code == 404
    assert off.post("/assistant/live/push", json={"entries": [{"text": "x"}]}, headers={"X-Live-Pin": pin}).status_code == 404
    # Volver a encender: backlog vacío (y PIN nuevo salvo casualidad 1/10000)
    again = off.post("/assistant/live/toggle", json={"on": True}).json()
    assert off.get(f"/assistant/live/backlog?pin={again['pin']}").json()["events"] == []


def test_toggle_solo_desde_este_equipo(off, monkeypatch):
    monkeypatch.setattr(lumi_live, "_LOCAL", {"127.0.0.1"})
    assert off.post("/assistant/live/toggle", json={"on": True}).status_code == 403
    assert lumi_live._enabled() is False


def test_al_apagar_los_moviles_reciben_fin():
    q = asyncio.Queue(maxsize=5)
    lumi_live._state["on"] = True
    lumi_live._subs.add(q)
    try:
        lumi_live.toggle(lumi_live.ToggleIn(on=False), type("R", (), {"client": type("C", (), {"host": "127.0.0.1"})()})())
        assert q.get_nowait()["type"] == "end"
    finally:
        lumi_live._subs.discard(q)
        lumi_live._state["on"] = None
