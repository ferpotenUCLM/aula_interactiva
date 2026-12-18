# -*- coding: utf-8 -*-
"""Spec 040b: el cerebro local integrado (gemma3:1b con llama.cpp, sin Ollama), instalado solo con permiso."""
import asyncio
import hashlib

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import ai_clients, assistant, config, lumi_cerebro as CB, lumi_ollama as LO

MODELOS_DE_VERDAD = LO.modelos


@pytest.fixture()
def api(monkeypatch, tmp_path):
    from app import lumi_dialogo as LD
    monkeypatch.setenv("AULA_DATA_DIR", str(tmp_path))
    monkeypatch.delenv("LUMI_GEMMA_GGUF", raising=False)
    monkeypatch.setattr(config, "GROQ_API_KEY", "x")
    monkeypatch.setattr(config, "OLLAMA_URL", "http://127.0.0.1:9")          # sin Ollama
    monkeypatch.setattr(LD, "_file", lambda: tmp_path / "lumi_dialogo.json")
    monkeypatch.setattr(LO, "modelos", MODELOS_DE_VERDAD)
    LO._CACHE.update(t=0.0, d=None)
    CB._E.update(instalando=False, fase=None, progreso=0.0, error=None)
    app = FastAPI()
    app.include_router(assistant.router)
    return app


def test_sin_instalar_se_ofrece_pero_no_se_baja_solo(api, monkeypatch):
    llamado = []
    monkeypatch.setattr(CB, "_instalar", lambda: llamado.append(1))
    c = TestClient(api)
    e = c.get("/assistant/lumi/cerebro").json()
    assert e["modelo"] is False and e["disponible"] is False and e["mb"] == 806 and "gemma/terms" in e["licencia"]
    assert c.post("/assistant/lumi/cerebro/instalar", json={}).status_code == 400            # sin aceptar, nada
    assert c.post("/assistant/lumi/cerebro/instalar", json={"acepto": False}).status_code == 400
    assert llamado == []
    assert c.get("/assistant/lumi/ollama").json()["integrado"]["disponible"] is False


def test_solo_motor_ya_compilado_y_fuente_fija():
    src = open("app/lumi_cerebro.py", encoding="utf-8").read()
    assert '"--only-binary=:all:"' in src                                                    # nunca compila en el ordenador de nadie
    assert CB.URL.startswith("https://huggingface.co/ggml-org/gemma-3-1b-it-GGUF/resolve/main/")
    assert len(CB.SHA256) == 64 and CB.TAMANO == 806_058_240


class FalsoStream:
    def __init__(self, datos, code=200):
        self.datos, self.status_code = datos, code

    async def __aenter__(self):
        return self

    async def __aexit__(self, *a):
        return False

    async def aiter_bytes(self, n):
        for i in range(0, len(self.datos), 4):
            yield self.datos[i:i + 4]


class FalsoCliente:
    def __init__(self, datos, code=200, **kw):
        self.datos, self.code = datos, code

    async def __aenter__(self):
        return self

    async def __aexit__(self, *a):
        return False

    def stream(self, metodo, url):
        assert url == CB.URL
        return FalsoStream(self.datos, self.code)


def test_huella_mala_se_borra(api, monkeypatch, tmp_path):
    monkeypatch.setattr(CB.httpx, "AsyncClient", lambda **kw: FalsoCliente(b"esto no es gemma"))
    with pytest.raises(CB.CerebroNoDisponible):
        asyncio.run(CB._bajar_modelo())
    assert not any(CB.carpeta().glob("*"))                                                    # ni el .part ni el modelo


def test_huella_buena_se_guarda(api, monkeypatch):
    datos = b"gguf de mentira" * 10
    monkeypatch.setattr(CB, "SHA256", hashlib.sha256(datos).hexdigest())
    monkeypatch.setattr(CB.httpx, "AsyncClient", lambda **kw: FalsoCliente(datos))
    asyncio.run(CB._bajar_modelo())
    assert (CB.carpeta() / CB.ARCHIVO).read_bytes() == datos


def test_instalacion_falla_sin_romper(api, monkeypatch):
    async def sin_motor():
        raise CB.CerebroNoDisponible("No hay una versión ya preparada del motor para este ordenador.")
    monkeypatch.setattr(CB, "motor_ok", lambda: False)
    monkeypatch.setattr(CB, "_instalar_motor", sin_motor)
    CB._E["instalando"] = True
    asyncio.run(CB._instalar())
    assert CB._E["instalando"] is False and "ya preparada" in CB._E["error"]


def test_integrado_es_el_respaldo_sin_ollama(api, monkeypatch):
    monkeypatch.setattr(CB, "disponible", lambda: True)
    monkeypatch.setattr(CB, "estado", lambda: {"disponible": True, "motor": True, "modelo": True, "instalando": False,
                                                "fase": None, "progreso": 1.0, "error": None, "mb": 806, "licencia": CB.LICENCIA})
    preguntas = []

    async def falso_chat(mensajes, max_tokens=300, temperature=0.4, timeout=60.0):
        preguntas.append(mensajes)
        return "Canberra."
    monkeypatch.setattr(CB, "chat", falso_chat)

    class Caido:
        async def post(self, *a, **k):
            raise ConnectionError("sin internet")

        async def get(self, *a, **k):
            raise ConnectionError("sin Ollama")
    monkeypatch.setattr(ai_clients, "http_client", lambda: Caido())
    c = TestClient(api)
    d = c.get("/assistant/lumi/ollama").json()
    assert d["respaldo"] == "integrado" and d["integrado"]["disponible"] is True
    r = c.post("/assistant/lumi/general", json={"texto": "¿Capital de Australia?"}).json()
    assert r["modo"] == "respaldo" and r["model"] == "integrado" and r["reply"] == "Canberra."
    r2 = c.post("/assistant/lumi/general", json={"texto": "¿Capital de Francia?", "motor": "ollama:integrado"}).json()
    assert r2["modo"] == "ollama" and r2["model"] == "integrado"
    r3 = c.post("/assistant/chat", json={"messages": [{"role": "user", "content": "hola"}]}).json()
    assert r3["modo"] == "respaldo" and r3["model"] == "integrado"


def test_desplegable_ofrece_instalar_con_permiso():
    b = open("app/bienvenida_static/bienvenida.js", encoding="utf-8").read()
    for frag in ("function pedirInstalarCerebro()", "'/assistant/lumi/cerebro/instalar'", "acepto: true", "términos de uso",
                 "if (groqSel.value === 'instalar')", "sondearCerebro", "gemma3:1b integrado", "Un cerebro de bolsillo para Lumi"):
        assert frag in b, frag
    # la descarga solo se pide desde el botón de la ventana
    i = b.index("function pedirInstalarCerebro()")
    assert b.index("'/assistant/lumi/cerebro/instalar'") > b.index("ok.onclick", i)
