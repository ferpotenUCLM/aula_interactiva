"""Spec 050 · Que la voz no se caiga en cadena.

- Groq limita cada modelo de voz por separado: si el primero se agota (429), se transcribe con el siguiente y se
  recuerda hasta cuándo está agotado (sin gastar una petición por trozo).
- Con todos los modelos de Groq agotados y sin respaldo local, el error llega como antes (nada se inventa).
- El oído de Lumi (bienvenida.js) no se queda sordo por un fallo de red suelto ni sin respaldo local.
"""
from __future__ import annotations

import asyncio
from pathlib import Path

import httpx
import pytest

from app import ai_clients as ai

RAIZ = Path(__file__).resolve().parents[1]


class _Cliente:
    def __init__(self, respuestas):
        self.respuestas = respuestas
        self.modelos: list[str] = []

    async def post(self, url, headers=None, files=None, data=None, timeout=None):
        self.modelos.append(data["model"])
        codigo, cuerpo, cab = self.respuestas[data["model"]]
        return httpx.Response(codigo, json=cuerpo, headers=cab, request=httpx.Request("POST", url))


@pytest.fixture
def groq(monkeypatch):
    monkeypatch.setattr(ai, "GROQ_API_KEY", "prueba")
    monkeypatch.setattr(ai, "GROQ_STT_MODELS", ["turbo", "v3"])
    monkeypatch.setattr(ai, "_stt_agotado", {})

    def con(respuestas):
        c = _Cliente(respuestas)
        monkeypatch.setattr(ai, "http_client", lambda: c)
        return c
    return con


AGOTADO = (429, {"error": {"message": "Rate limit reached ... requests per day (RPD)"}},
           {"x-ratelimit-reset-requests": "14m24s"})
BIEN = (200, {"text": " Hola clase."}, {})


def test_si_el_primero_se_agota_transcribe_el_segundo(groq):
    c = groq({"turbo": AGOTADO, "v3": BIEN})
    assert asyncio.run(ai.groq_transcribe(b"x", "a.webm")) == "Hola clase."
    assert c.modelos == ["turbo", "v3"]
    # el siguiente trozo va directo al segundo: no se gasta una petición en el agotado
    asyncio.run(ai.groq_transcribe(b"x", "a.webm"))
    assert c.modelos == ["turbo", "v3", "v3"]
    assert 800 < ai._stt_agotado["turbo"] - __import__("time").time() <= 865      # 14 min 24 s


def test_todos_agotados_el_error_de_siempre(groq):
    groq({"turbo": AGOTADO, "v3": AGOTADO})
    with pytest.raises(Exception) as e:
        asyncio.run(ai.groq_transcribe(b"x", "a.webm"))
    assert getattr(e.value, "status_code", None) == 429


def test_un_error_del_audio_no_prueba_otro_modelo(groq):
    c = groq({"turbo": (400, {"error": "audio no válido"}, {}), "v3": BIEN})
    with pytest.raises(Exception):
        asyncio.run(ai.groq_transcribe(b"x", "a.webm"))
    assert c.modelos == ["turbo"]


def test_con_palabras_tambien_en_el_segundo(groq):
    groq({"turbo": AGOTADO, "v3": (200, {"text": "hola", "words": [{"start": 0, "end": .4, "word": "hola"}]}, {})})
    palabras: list = []
    assert asyncio.run(ai.groq_transcribe(b"x", "a.webm", palabras)) == "hola"
    assert palabras == [{"start": 0.0, "end": 0.4, "text": "hola"}]


def test_espera_sin_cabeceras_15_min():
    r = httpx.Response(429, request=httpx.Request("POST", "http://x"))
    assert ai._espera_429(r) == 900.0
    r = httpx.Response(429, headers={"retry-after": "30"}, request=httpx.Request("POST", "http://x"))
    assert ai._espera_429(r) == 30.0


def test_oido_de_lumi_no_se_queda_sordo():
    """Regresión: un «network» suelto pasaba para siempre al oído local y, si este no estaba, Lumi quedaba sorda."""
    js = (RAIZ / "app" / "bienvenida_static" / "bienvenida.js").read_text(encoding="utf-8")
    assert "ear.redFallos >= 2" in js                     # un fallo de red suelto solo reintenta
    assert "volverAlNavegador(1500)" in js                # sin respaldo local, vuelve al del navegador
    assert "localUsable()" in js and "LV.oido = " in js
    assert "/^(network|service-not-allowed)$/.test(e.error) && window.AulaVozLocal) { ear.sinRed = true" not in js
    # LV es un const declarado más abajo: usarlo antes, a nivel de módulo, rompía toda la bienvenida
    assert js.index("const LV = window.LumiVida") < js.index("LV.oido = ")


# ── La cadena completa de /transcribe ──────────────────────────────────────────────────────────────────────────
import io  # noqa: E402
import wave  # noqa: E402

import numpy as np  # noqa: E402
from fastapi import HTTPException  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import lumi_offline as O  # noqa: E402


@pytest.fixture()
def client():
    import aula_inclusiva_pro as m
    return TestClient(m.app)


def _wav(seconds=1.0, sr=16000):
    t = np.arange(int(sr * seconds)) / sr
    y = (0.3 * np.sin(2 * np.pi * 220 * t) * 32767).astype(np.int16)
    b = io.BytesIO()
    with wave.open(b, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(y.tobytes())
    return b.getvalue()


def _post(client, **extra):
    return client.post("/transcribe", files={"audio": ("a.webm", b"fake-webm", "audio/webm"),
                                              "pcm": ("c.wav", _wav(), "audio/wav")}, data=extra)


def _sin_groq_ni_whisper(monkeypatch):
    from app import lumi_cupo, routes as r
    async def agotado(*a, **k):
        raise HTTPException(429, "Rate limit reached")
    def no_hay(*a, **k):
        raise RuntimeError("Whisper local no disponible")
    monkeypatch.setattr(r, "groq_transcribe", agotado)
    monkeypatch.setattr(r, "has_speech", lambda b: {"speech": True})
    monkeypatch.setattr(lumi_cupo, "ahorrar", lambda s: "")
    from app import lumi_nubes
    monkeypatch.setattr(lumi_nubes, "stt_disponible", lambda: False)
    monkeypatch.setattr(O, "transcribe", no_hay)
    monkeypatch.setattr(O, "status", lambda: {"ready": {"stt": False, "cmd": True, "ocr": False, "tts": False}})


def test_vosk_es_la_ultima_capa(client, monkeypatch):
    _sin_groq_ni_whisper(monkeypatch)
    vistos = []
    def vosk(wav):
        vistos.append(wav[:4])
        return "hoy vamos a estudiar la fotosíntesis", 0.8
    monkeypatch.setattr(O, "stt_short_conf", vosk)
    d = _post(client, diarizar="0").json()
    assert d["engine"] == "vosk" and d["text"].startswith("hoy vamos") and vistos == [b"RIFF"]


def test_sin_ninguna_capa_un_mensaje_claro(client, monkeypatch):
    _sin_groq_ni_whisper(monkeypatch)
    def no_hay(*a, **k):
        raise RuntimeError("Vosk no disponible")
    monkeypatch.setattr(O, "stt_short_conf", no_hay)
    r = _post(client)
    assert r.status_code == 429 and "iniciar.sh" in r.json()["detail"] and "Whisper ni Vosk" in r.json()["detail"]


def test_diarizar_0_no_busca_hablantes(client, monkeypatch):
    from app import lumi_hablantes, routes as r
    from app.diarization import store
    async def groq(*a, **k):
        return "Buenos días."
    monkeypatch.setattr(r, "groq_transcribe", groq)
    monkeypatch.setattr(r, "has_speech", lambda b: {"speech": True})
    monkeypatch.setattr(lumi_hablantes, "diarizar", lambda *a, **k: pytest.fail("no se pidió separar hablantes"))
    monkeypatch.setattr(store, "match", lambda *a, **k: pytest.fail("no se pidió identificar"))
    d = _post(client, diarizar="0").json()
    assert d["text"] == "Buenos días." and d["speaker"] is None and d["turnos"] == []


def test_la_pagina_no_se_queda_en_cache(client):
    assert client.get("/").headers.get("cache-control") == "no-cache"


def test_arranque_usa_el_venv_de_la_carpeta():
    src = (RAIZ / "aula_inclusiva_pro.py").read_text(encoding="utf-8")
    assert "_usar_venv_del_proyecto()" in src and "AULA_SIN_REEXEC" in src and "flush=True" in src
    assert src.index("_usar_venv_del_proyecto()\n") < src.index("import uvicorn")
    sh = (RAIZ / "iniciar.sh").read_bytes()
    assert b"\r\n" not in sh and b".venv/bin/python aula_inclusiva_pro.py" in sh


# ── Spec 051: oído doble y paquete siempre al día ───────────────────────────────────────────────────────────────
def test_oido_doble_en_la_bienvenida():
    js = (RAIZ / "app" / "bienvenida_static" / "bienvenida.js").read_text(encoding="utf-8")
    # los dos oídos a la vez (el del navegador puede fallar sin dar error)
    assert "if (SR && !ear.paused && !ear.denied && dobleOido()) earLocal();" in js
    # la misma frase por los dos oídos se atiende una vez; cada oído entra por oirDe
    assert "oirDe('navegador', t)" in js and "oirDe('local', t)" in js and "parecido(u.n, n)" in js
    # mientras Lumi habla, las órdenes pasan (antes se descartaba todo y seguía sorda)
    assert "if (voice.ocupada && !orden) return;" in js and "voice.ocupada || ear.dictando) return" not in js
    # Vosk oye «dar clases»
    assert ".replace(/\\bclases\\b/g, 'clase')" in js
    assert "doble: dobleOido()" in js


def test_la_pagina_trae_el_paquete_al_dia(tmp_path, monkeypatch):
    from app import lumi_paquete as P
    f = tmp_path / "a.js"; f.write_text("var a = 1;", encoding="utf-8")
    monkeypatch.setattr(P, "SCRIPTS", [("/a.js", f)])
    monkeypatch.setattr(P, "_C", {"huella": None, "crudo": b"", "gz": b"", "firma": None, "visto": 0.0})
    monkeypatch.setattr(P, "activo", lambda: True)
    h1 = P.snippet()
    import os, time
    f.write_text("var a = 2; // cambiado", encoding="utf-8")
    os.utime(f, (time.time() + 5, time.time() + 5))
    h2 = P.snippet()                                   # sin esperar al segundo plano: ya trae el nuevo
    assert h1 != h2 and P._C["huella"] in h2 and b"cambiado" in P._C["crudo"]
