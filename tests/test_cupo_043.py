# -*- coding: utf-8 -*-
"""Spec 043: director de cupo (Groq ↔ otras nubes ↔ este ordenador según el contexto)."""
import asyncio
from pathlib import Path

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import ai_clients, assistant, config, lumi_cupo, lumi_nubes, lumi_offline

ROOT = Path(__file__).resolve().parents[1]
BIEN = (ROOT / "app" / "bienvenida_static" / "bienvenida.js").read_text(encoding="utf-8")
TPL = (ROOT / "app" / "html_template.py").read_text(encoding="utf-8")
GROQ = "https://api.groq.com/openai/v1"


def test_entiende_los_tiempos_de_groq():
    assert lumi_cupo.segundos("2m59.5s") == pytest.approx(179.5)
    assert lumi_cupo.segundos("1h2m") == 3720 and lumi_cupo.segundos("120ms") == pytest.approx(0.12)
    assert lumi_cupo.segundos("7") == 7 and lumi_cupo.segundos("") is None


def _cliente(respuestas, llamadas):
    def manejar(req):
        llamadas.append(str(req.url))
        return respuestas.pop(0)
    return httpx.AsyncClient(transport=ai_clients._Cupo(httpx.MockTransport(manejar)))


def test_tras_un_429_no_se_vuelve_a_llamar_hasta_que_descansa():
    llamadas = []
    resp = [httpx.Response(429, headers={"retry-after": "120"}, json={"error": {"message": "rate"}})]

    async def dos():
        async with _cliente(resp, llamadas) as c:
            r1 = await c.post(f"{GROQ}/audio/transcriptions", content=b"x")
            r2 = await c.post(f"{GROQ}/audio/transcriptions", content=b"x")
            return r1, r2
    r1, r2 = asyncio.run(dos())
    assert r1.status_code == 429 and r2.status_code == 429
    assert len(llamadas) == 1                                   # la segunda la contesta el director, sin red
    assert r2.headers["x-aula-cupo"] == "sin-llamar"
    assert 100 < lumi_cupo.descansa("groq", "stt") <= 120
    assert lumi_cupo.ahorrar("stt").startswith("Groq descansa")
    # otros modelos de Groq tienen su propio cupo
    assert lumi_cupo.descansa("groq", "chat:openai/gpt-oss-120b") == 0


def test_lee_el_cupo_restante_y_ahorra_por_debajo_del_15():
    llamadas = []
    h = {"x-ratelimit-limit-requests": "2000", "x-ratelimit-remaining-requests": "200", "x-ratelimit-reset-requests": "3h"}
    resp = [httpx.Response(200, headers=h, json={"text": "hola"})]

    async def una():
        async with _cliente(resp, llamadas) as c:
            await c.post(f"{GROQ}/audio/transcriptions", content=b"x")
    asyncio.run(una())
    assert lumi_cupo.fraccion("groq", "stt") == pytest.approx(0.1)
    assert lumi_cupo.ahorrar("stt") == "a Groq le queda el 10 %"
    assert "Groq 10 % libre" in lumi_cupo.resumen()["texto"]


def test_el_modelo_de_texto_se_cuenta_aparte():
    llamadas = []
    resp = [httpx.Response(429, headers={"retry-after": "30"})]

    async def una():
        async with _cliente(resp, llamadas) as c:
            await c.post(f"{GROQ}/chat/completions", json={"model": "openai/gpt-oss-20b", "messages": []})
    asyncio.run(una())
    assert lumi_cupo.descansa("groq", "chat:openai/gpt-oss-20b") > 0
    assert lumi_cupo.descansa("groq", "stt") == 0


@pytest.fixture()
def app_real():
    import aula_inclusiva_pro as m
    return TestClient(m.app)


def _post_audio(c):
    return c.post("/transcribe", files={"audio": ("a.webm", b"fake-webm", "audio/webm")})


def test_con_poco_cupo_el_audio_se_transcribe_aqui(app_real, monkeypatch):
    import app.routes as r
    lumi_cupo.anota("groq", "stt", 200, {"x-ratelimit-limit-requests": "100", "x-ratelimit-remaining-requests": "5"})

    async def no_groq(*a, **k):
        raise AssertionError("no debe gastar Groq")
    monkeypatch.setattr(r, "groq_transcribe", no_groq)
    monkeypatch.setattr(lumi_offline, "status", lambda: {"ready": {"stt": True, "ocr": True}})
    monkeypatch.setattr(lumi_offline, "transcribe", lambda content, terms=None: "texto local")
    d = _post_audio(app_real).json()
    assert d["text"] == "texto local" and d["engine"] == "local"
    assert lumi_cupo.resumen()["usado"]["stt"]["motor"] == "local"


def test_groq_caido_pasa_a_ovh_y_luego_aqui(app_real, monkeypatch):
    import app.routes as r

    async def caido(*a, **k):
        raise RuntimeError("429")
    monkeypatch.setattr(r, "groq_transcribe", caido)
    monkeypatch.setattr(lumi_offline, "status", lambda: {"ready": {"stt": True}})
    monkeypatch.setattr(lumi_offline, "transcribe", lambda content, terms=None: "local")
    monkeypatch.setenv("OVH_AI_ENDPOINTS_ACCESS_TOKEN", "tok")

    async def ovh(audio, filename):
        return "desde OVH"
    monkeypatch.setattr(lumi_nubes, "transcribir", ovh)
    assert _post_audio(app_real).json()["engine"] == "ovh"

    async def ovh_mal(audio, filename):
        raise lumi_nubes.SinNube("x")
    monkeypatch.setattr(lumi_nubes, "transcribir", ovh_mal)
    assert _post_audio(app_real).json()["engine"] == "local"


IMG = {"image": ("p.png", b"\x89PNG-falso", "image/png")}


def test_pizarra_con_poco_cupo_primero_ocr(app_real, monkeypatch):
    import app.routes as r
    lumi_cupo.anota("groq", f"chat:{config.GROQ_VISION_MODEL}", 429, {"retry-after": "60"})
    llamadas = []

    async def vision(*a, **k):
        llamadas.append(1)
        return "dibujo de un proceso"
    monkeypatch.setattr(r, "groq_vision", vision)
    monkeypatch.setattr(lumi_offline, "status", lambda: {"ready": {"stt": True, "ocr": True}})
    monkeypatch.setattr(lumi_offline, "ocr", lambda b: "Tema 4: modelado de procesos\nEventos de inicio, intermedios y de fin")
    d = app_real.post("/describe", files=IMG).json()
    assert "ahorrar cupo" in d["description"] and not llamadas
    monkeypatch.setattr(lumi_offline, "ocr", lambda b: "BPMN")              # poco texto: hace falta ver el dibujo
    d = app_real.post("/describe", files=IMG).json()
    assert d["description"] == "dibujo de un proceso" and llamadas


@pytest.fixture()
def api():
    a = FastAPI()
    a.include_router(assistant.router)
    return TestClient(a)


class _Fake:
    def __init__(self, code):
        self.code = code

    async def post(self, url, **kw):
        return httpx.Response(self.code, json={}, request=httpx.Request("POST", url))


def test_mistral_solo_para_cultura_general(monkeypatch):
    monkeypatch.setenv("MISTRAL_API_KEY", "m")
    monkeypatch.setenv("OVH_AI_ENDPOINTS_ACCESS_TOKEN", "")
    assert [p["id"] for p in lumi_nubes.disponibles()] == ["mistral"]
    assert lumi_nubes.disponibles(clase=True) == []                       # lo de clase, nunca a Mistral gratis
    monkeypatch.setenv("AULA_MISTRAL_CLASE", "1")
    assert [p["id"] for p in lumi_nubes.disponibles(clase=True)] == ["mistral"]


def test_chat_de_lumi_groq_caido_contesta_otra_nube(api, monkeypatch):
    monkeypatch.setattr(ai_clients, "http_client", lambda: _Fake(503))
    vistos = {}

    async def nube(mensajes, *, clase, **kw):
        vistos["clase"] = clase
        return "Canberra.", "Mistral"
    monkeypatch.setattr(lumi_nubes, "chat", nube)
    r = api.post("/assistant/chat", json={"messages": [{"role": "user", "content": "capital de Australia"}]}).json()
    assert r == {"reply": "Canberra.", "model": "Mistral", "modo": "nube"} and vistos["clase"] is False
    g = api.post("/assistant/lumi/general", json={"texto": "¿Cuál es la capital de Australia?"}).json()
    assert g["modo"] == "nube" and g["model"] == "Mistral"


def test_resumen_sin_groq_pasa_a_ovh(monkeypatch):
    from fastapi import HTTPException
    from app import lumi_fusion

    async def falla(model, prompt, n):
        raise HTTPException(503, "caído")

    async def nube(prompt, *, clase, max_tokens=900):
        assert clase is True
        return "resumen", "OVH"
    monkeypatch.setattr(lumi_nubes, "texto", nube)
    txt, m = asyncio.run(lumi_fusion._ask(["a"], "notas", 100, falla))
    assert txt == "resumen" and m.startswith("ovh:")


def test_indicador_y_etiquetas():
    assert 'fetch("/assistant/cupo"' in TPL and "setInterval(cupo, 15000)" in TPL
    assert "/^nube:/.test(modo) ? `☁️ ${modo.slice(5)}" in BIEN and "' (Groq no responde)'" in BIEN   # spec 044: sin aviso si la elegiste tú


def test_estado_solo_desde_este_equipo(api):
    d = api.get("/assistant/cupo").json()
    assert d["texto"].startswith("🧭 ") and "servicios" in d
