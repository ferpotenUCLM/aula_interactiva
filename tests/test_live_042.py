# -*- coding: utf-8 -*-
"""Spec 042: el móvil se actualiza solo (sin huecos al reconectar, ping visible, plan B) y el PC no pierde frases."""
import asyncio
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import assistant, lumi_live

ROOT = Path(__file__).resolve().parents[1]
ASI = (ROOT / "app" / "assistant_static" / "assistant.js").read_text(encoding="utf-8")
TPL = (ROOT / "app" / "html_template.py").read_text(encoding="utf-8")
H = {"X-Live-Pin": "4321"}


@pytest.fixture()
def c(monkeypatch):
    monkeypatch.setenv("AULA_LIVE", "1")
    monkeypatch.setenv("AULA_LIVE_PIN", "4321")
    monkeypatch.setitem(lumi_live._state, "on", None)
    lumi_live._backlog.clear()
    app = FastAPI()
    app.include_router(assistant.router)
    return TestClient(app)


def _push(c, *textos):
    return c.post("/assistant/live/push", json={"entries": [{"who": "Profe", "text": t, "ts": "10:00"} for t in textos]}, headers=H)


def test_backlog_solo_lo_que_falta(c):
    _push(c, "uno", "dos", "tres")
    d = c.get("/assistant/live/backlog?pin=4321").json()
    ids = [e["id"] for e in d["events"]]
    assert len(ids) == 3 and d["last"] == ids[-1] and d["epoch"]
    falta = c.get(f"/assistant/live/backlog?pin=4321&after={ids[0]}").json()["events"]
    assert [e["text"] for e in falta] == ["dos", "tres"]


def test_reintento_del_pc_no_duplica(c):
    _push(c, "hola", "qué tal")
    _push(c, "hola", "qué tal", "nueva")                       # el PC reenvía porque no le llegó la respuesta
    assert [e["text"] for e in c.get("/assistant/live/backlog?pin=4321").json()["events"]] == ["hola", "qué tal", "nueva"]


def test_cada_emision_es_otra_clase(c, monkeypatch):
    monkeypatch.delenv("AULA_LIVE", raising=False)
    monkeypatch.delenv("AULA_LIVE_PIN", raising=False)
    monkeypatch.setitem(lumi_live._state, "on", False)
    a = c.post("/assistant/live/toggle", json={"on": True}).json()
    e1 = c.get(f"/assistant/live/backlog?pin={a['pin']}").json()["epoch"]
    c.post("/assistant/live/toggle", json={"on": False})
    b = c.post("/assistant/live/toggle", json={"on": True}).json()
    assert c.get(f"/assistant/live/backlog?pin={b['pin']}").json()["epoch"] != e1


def test_stream_repasa_lo_perdido_con_numero(monkeypatch):
    monkeypatch.setenv("AULA_LIVE", "1")
    monkeypatch.setitem(lumi_live._state, "on", None)
    monkeypatch.setattr(lumi_live, "_auth", lambda pin, request=None: None)
    lumi_live._backlog.clear()
    for t in ("a", "b", "c"):
        lumi_live.publish({"who": "", "text": t, "ts": ""})
    ids = [e["id"] for e in lumi_live._backlog]

    class Req:
        async def is_disconnected(self):
            return True

    async def leer():
        resp = await lumi_live.stream(Req(), pin="x", after=0, last_event_id=str(ids[0]))
        return [chunk async for chunk in resp.body_iterator]

    out = "".join(asyncio.run(leer()))
    assert "event: hola" in out and '"epoch"' in out
    assert f"id: {ids[1]}\n" in out and f"id: {ids[2]}\n" in out and f"id: {ids[0]}\n" not in out   # solo lo que faltaba
    assert '"text": "a"' not in out


def test_ping_visible_para_el_vigilante():
    src = (ROOT / "app" / "lumi_live.py").read_text(encoding="utf-8")
    assert 'yield "event: ping\\ndata: {}\\n\\n"' in src


def test_pagina_del_movil_se_actualiza_sola(c):
    html = c.get("/assistant/live").text
    for frag in ("'&after='+last", "es.addEventListener('ping',vivo)", "Date.now()-okT>35000",                 # sin huecos, vigilante
                 "modo='poll'", "setInterval(()=>{alDia().catch(fallo)},2000)",                                  # plan B
                 "visibilitychange", "addEventListener('online'", "navigator.wakeLock.request('screen')",
                 'id="ahora"', 'aria-hidden="true"', "⬇ ", "🟢 En directo", "🟠 Reconectando…", "nuevaClase("):
        assert frag in html, frag
    assert 'role="log" aria-live="polite"' in html                                     # el lector de pantalla lo lee una vez


def test_pc_reintenta_y_envia_enseguida():
    assert "liveMark = last; }\n          catch (e) { /* sin red: se reintenta */ }" in ASI
    assert "const fresh = sinceMark(all, liveMark); liveMark = last;" not in ASI
    assert "window.addEventListener('aula:entrada'" in ASI
    assert 'window.dispatchEvent(new Event("aula:entrada"))' in TPL
