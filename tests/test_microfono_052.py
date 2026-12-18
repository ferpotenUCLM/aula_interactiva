# -*- coding: utf-8 -*-
"""Spec 052 · Prueba del micrófono: saber si de verdad se graba (nivel), qué entienden Vosk y Whisper, y guardar la
grabación para revisarla. Solo desde este ordenador."""
import io
import json
import wave
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import lumi_offline as O

RAIZ = Path(__file__).resolve().parents[1]


def _wav(amp=0.3, seconds=1.5, sr=16000):
    t = np.arange(int(sr * seconds)) / sr
    y = (amp * np.sin(2 * np.pi * 220 * t) * (t > 0.4) * 32767).astype(np.int16)
    b = io.BytesIO()
    with wave.open(b, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(y.tobytes())
    return b.getvalue()


@pytest.fixture()
def client():
    import aula_inclusiva_pro as m
    return TestClient(m.app)


def test_nivel_distingue_silencio_flojo_y_bien():
    assert O.nivel_wav(_wav(0.0))["veredicto"] == "silencio"
    assert O.nivel_wav(_wav(0.004))["veredicto"] == "flojo"
    n = O.nivel_wav(_wav(0.3))
    assert n["veredicto"] == "bien" and -12 < n["pico_db"] < -9 and 0.5 < n["voz"] < 0.8 and n["segundos"] == 1.5


def test_grabacion_se_guarda_y_dice_que_entiende(client, monkeypatch, tmp_path):
    import app.config as C
    monkeypatch.setattr(C, "DATA_DIR", tmp_path)
    monkeypatch.setattr(O, "stt_short_conf", lambda wav: ("dar clases", 0.9))
    monkeypatch.setattr(O, "transcribe", lambda *a, **k: "Dar clase.")
    r = client.post("/assistant/offline/grabacion", files={"wav": ("p.wav", _wav(), "audio/wav")},
                    data={"frase": "dar clase", "info": json.dumps({"micro": "Micrófono (Realtek)"})})
    d = r.json()
    assert r.status_code == 200 and d["vosk"] == "dar clases" and d["whisper"] == "Dar clase." and d["nivel"]["veredicto"] == "bien"
    guardados = sorted(p.name for p in (tmp_path / "grabaciones").iterdir())
    assert len(guardados) == 2 and guardados[0].endswith("_dar_clase.json") and guardados[1] == d["archivo"]
    meta = json.loads((tmp_path / "grabaciones" / guardados[0]).read_text(encoding="utf-8"))
    assert meta["navegador"]["micro"] == "Micrófono (Realtek)" and meta["vosk"] == "dar clases"


def test_si_una_capa_falla_el_diagnostico_sigue(client, monkeypatch, tmp_path):
    import app.config as C
    monkeypatch.setattr(C, "DATA_DIR", tmp_path)
    def roto(*a, **k):
        raise RuntimeError("sin modelo")
    monkeypatch.setattr(O, "stt_short_conf", roto)
    monkeypatch.setattr(O, "transcribe", lambda *a, **k: "hola")
    d = client.post("/assistant/offline/grabacion", files={"wav": ("p.wav", _wav(), "audio/wav")}).json()
    assert d["vosk"] is None and "sin modelo" in d["errores"]["vosk"] and d["whisper"] == "hola"


def test_grabacion_solo_desde_este_ordenador(client):
    r = client.post("/assistant/offline/grabacion", files={"wav": ("p.wav", _wav(), "audio/wav")}, headers={"cf-ray": "x"})
    assert r.status_code == 403


def test_pagina_y_oido_con_el_micro_elegido(client):
    r = client.get("/microfono")
    assert r.status_code == 200 and "Prueba del micrófono" in r.text and "/assistant/offline/grabacion" in r.text
    assert r.headers.get("cache-control") == "no-cache"
    js = (RAIZ / "app" / "offline_static" / "voz_local.js").read_text(encoding="utf-8")
    assert "localStorage.getItem('lumiMicro')" in js and "Math.max(0.006, floor * 2.5)" in js and "diagnostico" in js
