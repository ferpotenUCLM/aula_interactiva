# -*- coding: utf-8 -*-
"""Contra la app real: inyección de Lumi solo en «/», y /transcribe con VAD."""
import io
import numpy as np
import pytest
from scipy.io import wavfile
from fastapi.testclient import TestClient


def _wav(y, sr=16000):
    b = io.BytesIO()
    wavfile.write(b, sr, (np.clip(y, -1, 1) * 32767).astype(np.int16))
    return b.getvalue()


@pytest.fixture()
def client():
    import aula_inclusiva_pro as m
    return TestClient(m.app)


def test_lumi_solo_en_la_pagina_principal(client):
    assert client.get("/").text.count("/paquete.js?v=") == 1   # spec 045
    assert "/assistant/assistant.js" not in client.get("/docs").text


def _post(client, y, name="a.webm"):
    return client.post("/transcribe", files={"audio": (name, b"fake-webm", "audio/webm"),
                                              "pcm": ("c.wav", _wav(y), "audio/wav")})


def test_transcribe_omite_silencio_sin_llamar_a_whisper(client, monkeypatch):
    import app.routes as r
    async def boom(*a, **k):
        raise AssertionError("Whisper no debe llamarse")
    monkeypatch.setattr(r, "groq_transcribe", boom)
    res = _post(client, np.zeros(48000))
    assert res.status_code == 200
    assert res.json()["text"] == "" and res.json()["skipped"] == "silence"


def test_transcribe_descarta_alucinacion_y_conserva_texto_real(client, monkeypatch):
    import app.routes as r
    t = np.arange(16000 * 2) / 16000
    voz = 0.3 * np.sin(2 * np.pi * 150 * t) * (np.sin(2 * np.pi * 2 * t) > 0)

    async def gracias(*a, **k):
        return "Gracias."
    monkeypatch.setattr(r, "groq_transcribe", gracias)
    j = _post(client, voz).json()
    assert j["text"] == "" and j["skipped"] == "hallucination"

    async def real(*a, **k):
        return "Hoy vemos BPMN"
    monkeypatch.setattr(r, "groq_transcribe", real)
    j = _post(client, voz).json()
    assert j["text"] == "Hoy vemos BPMN" and j["skipped"] is None
