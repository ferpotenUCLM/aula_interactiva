# -*- coding: utf-8 -*-
"""Spec 014 — fase C: respaldo sin internet. Solo entra cuando falla lo original; si lo original funciona, ni se toca."""
import io
import wave

import numpy as np
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app import lumi_offline as O


@pytest.fixture()
def client():
    import aula_inclusiva_pro as m
    return TestClient(m.app)


def _wav(seconds=1.0, freq=220.0, sr=16000):
    t = np.arange(int(sr * seconds)) / sr
    y = (0.3 * np.sin(2 * np.pi * freq * t) * 32767).astype(np.int16)
    b = io.BytesIO()
    with wave.open(b, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(y.tobytes())
    return b.getvalue()


def _post(client):
    return client.post("/transcribe", files={"audio": ("a.webm", b"fake-webm", "audio/webm"),
                                              "pcm": ("c.wav", _wav(), "audio/wav")})


def test_transcripcion_original_no_usa_el_respaldo(client, monkeypatch):
    from app import routes as r
    async def groq(*a, **k):
        return "El protocolo GATT organiza servicios."
    monkeypatch.setattr(r, "groq_transcribe", groq)
    monkeypatch.setattr(r, "has_speech", lambda b: {"speech": True})
    monkeypatch.setattr(O, "transcribe", lambda *a, **k: pytest.fail("no debe usarse el respaldo"))
    d = _post(client).json()
    assert d["text"].startswith("El protocolo") and d["engine"] == "groq"


def test_transcripcion_cae_al_respaldo_local_si_groq_falla(client, monkeypatch):
    from app import routes as r
    async def caido(*a, **k):
        raise HTTPException(503, "sin conexión")
    monkeypatch.setattr(r, "groq_transcribe", caido)
    monkeypatch.setattr(r, "has_speech", lambda b: {"speech": True})
    monkeypatch.setattr(O, "transcribe", lambda audio, terms=None: "Texto transcrito en local.")
    d = _post(client).json()
    assert d["text"] == "Texto transcrito en local." and d["engine"] == "local"


def test_sin_respaldo_se_mantiene_el_error_original(client, monkeypatch):
    from app import routes as r
    async def caido(*a, **k):
        raise HTTPException(429, "sin cuota")
    def no_hay(*a, **k):
        raise RuntimeError("transcripción local no disponible")
    monkeypatch.setattr(r, "groq_transcribe", caido)
    monkeypatch.setattr(r, "has_speech", lambda b: {"speech": True})
    monkeypatch.setattr(O, "transcribe", no_hay)
    monkeypatch.setattr(O, "stt_short_conf", no_hay)       # spec 050: Vosk es la última capa; aquí tampoco está
    assert _post(client).status_code == 429


def test_pizarra_cae_a_ocr_local(client, monkeypatch):
    from app import routes as r
    async def caido(*a, **k):
        raise HTTPException(503, "sin conexión")
    monkeypatch.setattr(r, "groq_vision", caido)
    monkeypatch.setattr(O, "ocr", lambda img: "Casos de uso\nActor principal")
    d = client.post("/describe", files={"image": ("p.jpg", b"\xff\xd8fake", "image/jpeg")}).json()
    assert d["engine"] == "local" and "Casos de uso · Actor principal" in d["description"]
    async def bien(*a, **k):
        return "Una pizarra con un diagrama."
    monkeypatch.setattr(r, "groq_vision", bien)
    d = client.post("/describe", files={"image": ("p.jpg", b"\xff\xd8fake", "image/jpeg")}).json()
    assert d["engine"] == "groq" and d["description"] == "Una pizarra con un diagrama."


def test_voz_cae_a_piper_si_edge_falla(client, monkeypatch):
    from app import routes as r

    class Roto:
        def __init__(self, *a, **k): pass
        async def stream(self):
            raise OSError("sin conexión")
            yield  # noqa: unreachable — es un generador asíncrono
    monkeypatch.setattr(r.edge_tts, "Communicate", Roto)
    monkeypatch.setattr(O, "tts", lambda text: _wav(0.1))
    res = client.post("/tts", json={"text": "Hola", "voice": "es-ES-ElviraNeural", "rate": "+0%"})
    assert res.status_code == 200 and res.headers["content-type"] == "audio/wav" and res.headers["x-aula-engine"] == "local"


def test_corrector_fonetico_de_terminos_del_curso():
    terms = ["GATT", "caso de uso", "polimorfismo", "requisito"]
    assert O.correct("el protocolo gat organiza", terms) == "el protocolo GATT organiza"
    assert O.correct("Cada ca so de uso tiene un actor.", terms) == "Cada caso de uso tiene un actor."
    assert O.correct("hablamos del polimorfizmo hoy", terms) == "hablamos del polimorfismo hoy"
    assert O.correct("cada rekisito cuenta", terms) == "cada requisito cuenta"
    assert O.correct("la casa es grande", terms) == "la casa es grande"          # nada que corregir
    assert O.correct("los casos de uso del GATT", terms) == "los casos de uso del GATT"   # los plurales se respetan
    assert O.correct("el protocolo GAD.", terms) == "el protocolo GATT." and O.correct("el gas", terms) == "el gas"
    assert O.phonetic("vaca") == O.phonetic("baca") and O.phonetic("cielo") == O.phonetic("sielo")


def test_rutas_locales_solo_desde_el_ordenador(client):
    assert client.get("/assistant/offline").status_code == 200
    assert set(client.get("/assistant/offline").json()["ready"]) == {"stt", "ocr", "tts", "cmd"}


@pytest.mark.skipif(not O.status()["ready"]["cmd"], reason="modelo Vosk no descargado")
def test_vosk_reconoce_un_wav_sin_fallar():
    assert isinstance(O.stt_short(_wav(0.5)), str)


@pytest.mark.skipif(not O.status()["ready"]["tts"], reason="voz Piper no descargada")
def test_piper_genera_audio():
    wav = O.tts("Hola, soy Lumi.")
    assert wav[:4] == b"RIFF" and len(wav) > 4000


@pytest.mark.skipif(not (O.status()["ready"]["tts"] and O.status()["ready"]["stt"]), reason="modelos locales no descargados")
def test_ida_y_vuelta_piper_y_faster_whisper():
    wav = O.tts("Hoy estudiamos los casos de uso y el protocolo GATT.")
    txt = O.transcribe(wav, ["GATT", "caso de uso"])
    assert "casos de uso" in txt.lower() and "GATT" in txt
