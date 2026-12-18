# -*- coding: utf-8 -*-
"""Spec 008 — compartir la clase: guardia de acceso, QR, límite de PIN y túnel."""
import os
import stat
import sys
import time

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import assistant, lumi_live, lumi_pwa, lumi_share

TUNNEL = {"cf-connecting-ip": "203.0.113.7", "cf-ray": "abc"}


def _app():
    app = FastAPI()
    app.include_router(assistant.router)
    app.include_router(lumi_pwa.router)

    @app.get("/")
    def home():
        return {"profesor": True}

    lumi_share.install_guard(app)
    return app


@pytest.fixture()
def app(monkeypatch):
    monkeypatch.setenv("AULA_LIVE", "1")
    monkeypatch.setenv("AULA_LIVE_PIN", "4321")
    monkeypatch.delenv("AULA_LAN_FULL", raising=False)
    monkeypatch.setitem(lumi_live._state, "on", None)
    lumi_live._backlog.clear()
    lumi_live._fails.clear()
    return _app()


def test_profesor_ve_todo_y_el_panel(app):
    c = TestClient(app)
    assert c.get("/").json() == {"profesor": True}
    info = c.get("/assistant/share/info").json()
    assert {"port", "wsl", "addresses", "nat_blocked", "live", "tunnel"} <= set(info)
    assert info["live"]["enabled"] and info["live"]["pin"] == "4321"
    assert all(a["kind"] in ("lan", "hotspot") for a in info["addresses"])


def test_movil_de_la_red_solo_ve_subtitulos(app):
    m = TestClient(app, client=("192.168.1.50", 40000))
    r = m.get("/?pin=4321", follow_redirects=False)
    assert r.status_code == 307 and r.headers["location"] == "/assistant/live?pin=4321"
    assert m.get("/assistant/live").status_code == 200
    assert m.get("/assistant/live/backlog?pin=4321").status_code == 200
    assert m.get("/alumno.webmanifest").json()["start_url"] == "/assistant/live"
    for path in ("/assistant/live/info", "/assistant/share/info", "/assistant/logs", "/assistant/share/qr.svg?text=x"):
        assert m.get(path).status_code == 403, path
    # nadie de fuera puede inyectar subtítulos aunque sepa el PIN
    assert m.post("/assistant/live/push", json={"entries": [{"text": "falso"}]},
                  headers={"X-Live-Pin": "4321"}).status_code == 403


def test_tunel_se_trata_como_remoto_aunque_llegue_por_localhost(app, monkeypatch):
    monkeypatch.setenv("AULA_LAN_FULL", "1")                     # ni así se abre a internet
    c = TestClient(app)                                         # cloudflared conecta desde 127.0.0.1
    assert c.get("/assistant/live/info", headers=TUNNEL).status_code == 403
    assert c.post("/assistant/live/toggle", json={"on": False}, headers=TUNNEL).status_code == 403
    assert c.get("/assistant/live/backlog?pin=4321", headers=TUNNEL).status_code == 200


def test_puerto_publico_es_externo_aunque_llegue_de_localhost(app, monkeypatch):
    """La wifi del PC llega por netsh portproxy desde 127.0.0.1 al puerto público: nunca es el profesor."""
    monkeypatch.setenv("AULA_PUBLIC_PORT", "8001")
    monkeypatch.setenv("AULA_LAN_FULL", "1")
    pub = TestClient(app, base_url="http://testserver:8001")
    assert pub.get("/", follow_redirects=False).status_code == 307
    assert pub.get("/assistant/live/info").status_code == 403
    assert pub.get("/assistant/share/info").status_code == 403
    assert pub.get("/assistant/live/backlog?pin=4321").status_code == 200
    for _ in range(lumi_live._FAIL_MAX + 1):                       # todos comparten dirección: margen mayor
        assert pub.get("/assistant/live/backlog?pin=0000").status_code == 401
    prof = TestClient(app, base_url="http://testserver:8000")
    assert prof.get("/assistant/share/info").status_code == 200    # el puerto normal sigue siendo del profesor


def test_lan_full_devuelve_el_acceso_a_la_red_local(app, monkeypatch):
    monkeypatch.setenv("AULA_LAN_FULL", "1")
    m = TestClient(app, client=("192.168.1.50", 40000))
    assert m.get("/").json() == {"profesor": True}
    assert m.get("/assistant/share/info").status_code == 403    # el panel sigue siendo solo del profesor


def test_limite_de_intentos_con_pin(app):
    a = TestClient(app, client=("192.168.1.60", 1))
    for _ in range(lumi_live._FAIL_MAX):
        assert a.get("/assistant/live/backlog?pin=0000").status_code == 401
    assert a.get("/assistant/live/backlog?pin=0000").status_code == 429
    assert a.get("/assistant/live/backlog?pin=4321").status_code == 429     # bloqueado aunque acierte
    b = TestClient(app, client=("192.168.1.61", 1))                          # otro móvil no se ve afectado
    assert b.get("/assistant/live/backlog?pin=4321").status_code == 200


def test_qr_svg_local(app):
    r = TestClient(app).get("/assistant/share/qr.svg", params={"text": "WIFI:T:WPA;S:AULA;P:clave;;"})
    assert r.status_code == 200 and r.headers["content-type"].startswith("image/svg+xml")
    assert r.text.lstrip().startswith("<svg") and "<script" not in r.text


def test_clasificacion_de_direcciones():
    assert lumi_share.classify("192.168.137.1") == "hotspot"
    assert lumi_share.classify("192.168.1.245") == "lan"
    assert lumi_share.classify("10.0.0.8") == "lan"
    assert lumi_share.classify("172.22.167.41") == "virtual"
    assert lumi_share.classify("192.168.56.1") == "otro"          # VirtualBox
    assert lumi_share.classify("169.254.3.3") == "otro"


def test_tunel_sin_cloudflared(app, monkeypatch):
    monkeypatch.setattr(lumi_share, "find_cloudflared", lambda: None)
    monkeypatch.setitem(lumi_share._T, "bin", None)
    r = TestClient(app).post("/assistant/share/tunnel", json={"on": True}).json()
    assert r["state"] == "missing" and not r["installed"] and "winget" in r["install_hint"]
    lumi_share.tunnel_stop()


@pytest.mark.skipif(sys.platform.startswith("win"), reason="usa un ejecutable falso de shell")
def test_tunel_con_cloudflared_simulado(app, monkeypatch, tmp_path):
    fake = tmp_path / "cloudflared"
    fake.write_text("#!/bin/sh\necho 'INF Requesting new quick Tunnel'\n"
                    "echo '|  https://bola-de-cristal-42.trycloudflare.com  |'\nexec sleep 30\n")
    fake.chmod(fake.stat().st_mode | stat.S_IEXEC)
    monkeypatch.setenv("AULA_CLOUDFLARED", str(fake))
    monkeypatch.setitem(lumi_share._T, "bin", None)
    c = TestClient(app)
    assert c.post("/assistant/share/tunnel", json={"on": True}).json()["state"] in ("starting", "on")
    for _ in range(50):
        t = c.get("/assistant/share/info").json()["tunnel"]
        if t["state"] == "on":
            break
        time.sleep(0.1)
    assert t["state"] == "on" and t["url"] == "https://bola-de-cristal-42.trycloudflare.com"
    proc = lumi_share._T["proc"]
    assert c.post("/assistant/share/tunnel", json={"on": False}).json()["state"] == "off"
    assert proc.poll() is not None                                 # el proceso queda cerrado
