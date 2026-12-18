# -*- coding: utf-8 -*-
"""Spec 040: modelos locales con Ollama en el chat y gemma3:1b como respaldo cuando Groq falla."""
import asyncio

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import ai_clients, assistant, config, lumi_bienvenida as LB, lumi_ollama as LO

MODELOS_DE_VERDAD = LO.modelos          # el conftest lo cambia por «Ollama cerrado» en cada prueba


class FakeResp:
    def __init__(self, code, data=None, text=""):
        self.status_code, self._d, self.text = code, data, text

    def json(self):
        return self._d


class FakeHTTP:
    """Simula a la vez Groq (api.groq.com) y Ollama (127.0.0.1:11434)."""

    def __init__(self, groq=(), ollama=(), tags=None):
        self.groq, self.ollama, self.tags = list(groq), list(ollama), tags
        self.a_groq, self.a_ollama, self.urls = [], [], []

    async def get(self, url, timeout=None):
        self.urls.append(url)
        if self.tags is None:
            raise ConnectionError("Ollama cerrado")
        return FakeResp(200, {"models": self.tags})

    async def post(self, url, headers=None, json=None, timeout=None):
        self.urls.append(url)
        if "11434" in url:
            self.a_ollama.append(json)
            return self.ollama.pop(0)
        self.a_groq.append(json)
        return self.groq.pop(0)


def groq_ok(t):
    return FakeResp(200, {"choices": [{"message": {"content": t}}]})


def ollama_ok(t):
    return FakeResp(200, {"message": {"role": "assistant", "content": t}})


TAGS = [{"name": "gemma3:1b", "size": 815_000_000, "details": {"family": "gemma3", "parameter_size": "999.89M"}},
        {"name": "qwen3:1.7b", "size": 1_360_000_000, "details": {"family": "qwen3", "parameter_size": "2.0B"}},
        {"name": "deepseek-v4.1-flash:cloud", "size": 0, "remote_host": "https://ollama.com"}]


@pytest.fixture()
def api(monkeypatch, tmp_path):
    from app import lumi_dialogo as LD
    monkeypatch.setattr(config, "GROQ_API_KEY", "x")
    monkeypatch.setattr(ai_clients, "GROQ_API_KEY", "x")
    monkeypatch.setattr(config, "OLLAMA_URL", "http://127.0.0.1:11434")
    monkeypatch.setattr(LD, "_file", lambda: tmp_path / "lumi_dialogo.json")
    monkeypatch.setattr(LO, "modelos", MODELOS_DE_VERDAD)
    LO._CACHE.update(t=0.0, d=None)
    app = FastAPI()
    app.include_router(assistant.router)
    return app


def usa(monkeypatch, fake):
    monkeypatch.setattr(ai_clients, "http_client", lambda: fake)
    LO._CACHE.update(t=0.0, d=None)
    return fake


def test_detecta_modelos_y_quita_los_cloud(api, monkeypatch):
    usa(monkeypatch, FakeHTTP(tags=TAGS))
    d = TestClient(api).get("/assistant/lumi/ollama").json()
    assert d["activo"] is True and d["respaldo"] == "gemma3:1b"
    assert [m["nombre"] for m in d["modelos"]] == ["gemma3:1b", "qwen3:1.7b"]          # el «cloud» no sale nunca


def test_ollama_cerrado_no_rompe_nada(api, monkeypatch):
    usa(monkeypatch, FakeHTTP(tags=None))
    d = TestClient(api).get("/assistant/lumi/ollama").json()
    assert d["activo"] is False and d["modelos"] == [] and d["respaldo"] is None      # sin el integrado instalado (carpeta de pruebas vacía)
    assert d["integrado"]["disponible"] is False


def test_solo_ollama_en_este_ordenador(api, monkeypatch):
    fake = usa(monkeypatch, FakeHTTP(tags=TAGS))
    monkeypatch.setattr(config, "OLLAMA_URL", "http://192.168.1.50:11434")
    assert TestClient(api).get("/assistant/lumi/ollama").json()["activo"] is False
    assert fake.urls == []                                                                  # ni lo intenta
    assert LO.url_local("http://localhost:11434") and LO.url_local("http://[::1]:11434")
    assert not LO.url_local("https://ollama.com")


def test_no_usa_modelos_que_no_tienes_ni_los_cloud(api, monkeypatch):
    usa(monkeypatch, FakeHTTP(tags=TAGS))
    for nombre in ("deepseek-v4.1-flash:cloud", "llama3:70b"):
        with pytest.raises(LO.LocalNoDisponible):
            asyncio.run(LO.chat(nombre, [{"role": "user", "content": "hola"}]))


def test_general_con_modelo_elegido_no_gasta_groq(api, monkeypatch):
    fake = usa(monkeypatch, FakeHTTP(tags=TAGS, ollama=[ollama_ok("Canberra es la capital de Australia.")]))
    r = TestClient(api).post("/assistant/lumi/general", json={"texto": "¿Capital de Australia?", "motor": "ollama:gemma3:1b"}).json()
    assert r["modo"] == "ollama" and r["model"] == "gemma3:1b" and "Canberra" in r["reply"]
    assert r["usadas"] == 0 and fake.a_groq == []
    assert fake.a_ollama[0]["model"] == "gemma3:1b" and fake.a_ollama[0]["stream"] is False
    from app import lumi_dialogo as LD
    assert fake.a_ollama[0]["messages"][0]["content"] == LD.SYSTEM_GENERAL_LOCAL          # corto: un 1B rellena inventando


def test_general_si_groq_falla_contesta_gemma(api, monkeypatch):
    caidos = [FakeResp(503, text="caído")] * len(config.GROQ_TEXT_MODELS)
    fake = usa(monkeypatch, FakeHTTP(tags=TAGS, groq=caidos, ollama=[ollama_ok("Porque el aire dispersa la luz azul.")]))
    c = TestClient(api)
    r = c.post("/assistant/lumi/general", json={"texto": "¿Por qué el cielo es azul?"}).json()
    assert r["modo"] == "respaldo" and r["model"] == "gemma3:1b"
    assert len(fake.a_groq) == len(config.GROQ_TEXT_MODELS)                                 # primero se intentó Groq
    assert r["cache"] == 0                                                                  # lo local no se guarda en la caché


def test_general_sin_ollama_queda_como_antes(api, monkeypatch):
    caidos = [FakeResp(503, text="caído")] * len(config.GROQ_TEXT_MODELS)
    usa(monkeypatch, FakeHTTP(tags=None, groq=caidos))
    r = TestClient(api).post("/assistant/lumi/general", json={"texto": "¿Por qué el cielo es azul?"}).json()
    assert r["modo"] == "error" and r["reply"] is None


def test_general_sin_cupo_usa_el_respaldo(api, monkeypatch):
    usa(monkeypatch, FakeHTTP(tags=TAGS, ollama=[ollama_ok("Mide unos 5 metros.")]))
    c = TestClient(api)
    c.post("/assistant/lumi/presupuesto", json={"cap": 0})
    r = c.post("/assistant/lumi/general", json={"texto": "¿Cuánto mide una jirafa?"}).json()
    assert r["modo"] == "respaldo" and r["reply"]


def test_chat_si_groq_falla_contesta_gemma(api, monkeypatch):
    caidos = [FakeResp(503, text="caído")] * len(config.GROQ_TEXT_MODELS)
    fake = usa(monkeypatch, FakeHTTP(tags=TAGS, groq=caidos, ollama=[ollama_ok("¡Hola! Aquí estoy.")]))
    r = TestClient(api).post("/assistant/chat", json={"messages": [{"role": "user", "content": "hola"}]})
    assert r.status_code == 200 and r.json()["modo"] == "respaldo" and r.json()["model"] == "gemma3:1b"
    assert fake.a_ollama[0]["messages"][0]["role"] == "system"


def test_chat_con_modelo_elegido(api, monkeypatch):
    fake = usa(monkeypatch, FakeHTTP(tags=TAGS, ollama=[ollama_ok("Hola desde qwen.")]))
    r = TestClient(api).post("/assistant/chat", json={"messages": [{"role": "user", "content": "hola"}], "motor": "ollama:qwen3:1.7b"}).json()
    assert r["modo"] == "ollama" and r["model"] == "qwen3:1.7b" and fake.a_groq == []
    assert fake.a_ollama[0]["think"] is False                                               # qwen3 sin «pensar en voz alta»


def test_chat_elegido_caido_vuelve_a_groq(api, monkeypatch):
    usa(monkeypatch, FakeHTTP(tags=TAGS, ollama=[FakeResp(500, text="x")], groq=[groq_ok("Hola desde Groq")]))
    r = TestClient(api).post("/assistant/chat", json={"messages": [{"role": "user", "content": "hola"}], "motor": "ollama:qwen3:1.7b"}).json()
    assert r["modo"] == "groq" and r["reply"] == "Hola desde Groq"


def test_desplegable_y_etiquetas_en_el_navegador():
    b = open("app/bienvenida_static/bienvenida.js", encoding="utf-8").read()
    for frag in ("async function cerebros()", "fetch('/assistant/lumi/ollama')", "'En tu ordenador'", "Buscando cerebros en tu ordenador",
                 "dialogo.motor(mot || 'groq')", "motor: mot, trozos", "(respaldo: Groq no responde)",
                 "disabled: dis ? '' : null"):
        assert frag in b, frag
    d = open("app/bienvenida_static/lumi_dialogo.js", encoding="utf-8").read()
    assert "D.motor = (v)" in d and "motor: E.motor || 'groq'" in d and "modelo: g.modelo" in d
