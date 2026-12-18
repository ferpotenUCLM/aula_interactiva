# -*- coding: utf-8 -*-
"""Spec 017 — Sesión desde una pestaña o la pantalla (vídeo de YouTube, clase online): audio de la pestaña y capturas."""
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app import lumi_offline as O


@pytest.fixture()
def client():
    import aula_inclusiva_pro as m
    return TestClient(m.app)


IMG = {"image": ("p.jpg", b"\xff\xd8fake", "image/jpeg")}


def test_captura_de_pantalla_usa_su_propia_indicacion(client, monkeypatch):
    from app import routes as r
    seen = []

    async def vision(img, mime, prompt):
        seen.append(prompt)
        return "Diapositiva sobre casos de uso."
    monkeypatch.setattr(r, "groq_vision", vision)
    d = client.post("/describe", files=IMG, data={"source": "pantalla"}).json()
    assert d["description"] == "Diapositiva sobre casos de uso." and d["engine"] == "groq"
    assert seen[0].startswith("La imagen es una captura de pantalla") and "Ignora la interfaz" in seen[0]
    client.post("/describe", files=IMG)                                   # sin «source»: exactamente como antes
    assert not seen[1].startswith("La imagen es una captura de pantalla")


def test_captura_de_pantalla_sin_internet(client, monkeypatch):
    from app import routes as r

    async def caido(*a, **k):
        raise HTTPException(503, "sin conexión")
    monkeypatch.setattr(r, "groq_vision", caido)
    monkeypatch.setattr(O, "ocr", lambda img: "Tema 3\nRedes")
    d = client.post("/describe", files=IMG, data={"source": "pantalla"}).json()
    assert d["engine"] == "local" and d["description"] == "Texto de la pantalla (leído sin internet): Tema 3 · Redes"


def test_la_pagina_ofrece_escuchar_una_pestana(client):
    html = client.get("/").text
    for needle in ('id="selSource"', 'value="screen"', 'value="both"', 'id="btnScreen"', 'id="selFrameEvery"',
                   'value="change"', "getDisplayMedia", "function audioSource", "function watchScreen", "Compartir también el audio"):
        assert needle in html, needle
