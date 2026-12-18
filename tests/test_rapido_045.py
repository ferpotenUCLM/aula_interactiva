# -*- coding: utf-8 -*-
"""Spec 045: velocidad (paquete, cachés, voz guardada, respuesta por trozos) y escudo (seguridad y robustez)."""
import asyncio
import gzip
import json

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from app import assistant, lumi_analytics, lumi_escudo, lumi_ollama, lumi_paquete, routes


@pytest.fixture()
def cliente():
    import aula_inclusiva_pro as A
    return TestClient(A.app, base_url="http://127.0.0.1")


def test_el_paquete_lleva_los_mismos_scripts_en_el_mismo_orden():
    viejo = [x.split('"')[0] for x in assistant._SNIPPET.split('<script src="')[1:]]
    assert [u for u, _ in lumi_paquete.SCRIPTS] == viejo
    c = lumi_paquete.construir(forzar=True)
    txt = c["crudo"].decode("utf-8")
    pos = [txt.index(f"/* ── {u} ── */") for u, _ in lumi_paquete.SCRIPTS]
    assert pos == sorted(pos) and txt.rstrip().endswith("window.__aulaPaquete = 1;")
    assert txt.count("try {") >= len(lumi_paquete.SCRIPTS) and gzip.decompress(c["gz"]) == c["crudo"]


def test_la_pagina_pide_un_paquete_comprimido_con_cache(cliente):
    html = cliente.get("/").text
    assert "/paquete.js?v=" in html and "/paquete-ok.js" in html and "/assistant/assistant.js" not in html
    v = html.split("/paquete.js?v=")[1].split('"')[0]
    r = cliente.get(f"/paquete.js?v={v}", headers={"Accept-Encoding": "gzip"})
    assert r.status_code == 200 and r.headers["content-encoding"] == "gzip"
    assert "immutable" in r.headers["cache-control"] and "__aulaPaquete" in r.text
    assert cliente.get("/paquete.js", headers={"If-None-Match": r.headers["etag"]}).status_code == 304
    ok = cliente.get("/paquete-ok.js").text
    assert "__aulaPaquete" in ok and "/bienvenida/lumi_reloj.js" in ok


def test_sin_paquete_vuelven_los_scripts_sueltos(monkeypatch):
    monkeypatch.setenv("AULA_PAQUETE", "0")
    s = lumi_paquete.snippet()
    assert "/paquete.js" not in s and s.count("<script") == len(lumi_paquete.SCRIPTS)


def test_html_y_json_van_comprimidos(cliente):
    r = cliente.get("/", headers={"Accept-Encoding": "gzip"})
    assert r.headers.get("content-encoding") == "gzip"


def test_otra_web_no_puede_mandar_ordenes(cliente):
    r = cliente.post("/assistant/lumi/catalogo/importar", json={"nombre": "phi4-mini"},
                     headers={"Origin": "https://malvada.example"})
    assert r.status_code == 403 and "otra web" in r.json()["detail"]
    r = cliente.post("/assistant/lumi/catalogo/importar", json={"nombre": "x"}, headers={"Sec-Fetch-Site": "cross-site"})
    assert r.status_code == 403
    # la propia app (mismo origen) sí
    r = cliente.post("/assistant/lumi/catalogo/quitar", json={"id": "no-esta"}, headers={"Origin": "http://127.0.0.1"})
    assert r.status_code == 404


def test_lo_que_se_sube_tiene_limite(cliente, monkeypatch):
    monkeypatch.setenv("AULA_MAX_SUBIDA_MB", "1")
    r = cliente.post("/tts", content=b"x" * 2_000_000, headers={"Content-Type": "application/json"})
    assert r.status_code == 413


def test_cabeceras_de_proteccion(cliente):
    h = cliente.get("/").headers
    assert h["x-content-type-options"] == "nosniff" and h["x-frame-options"] == "SAMEORIGIN"


def test_un_error_inesperado_no_cuelga_y_queda_apuntado(tmp_path, monkeypatch):
    monkeypatch.setenv("AULA_DATA_DIR", str(tmp_path))
    a = FastAPI()
    lumi_escudo.instalar(a)

    @a.get("/roto")
    def roto():
        raise ZeroDivisionError("uy")

    @a.get("/normal")
    def normal():
        raise HTTPException(404, "no")
    c = TestClient(a, raise_server_exceptions=False)
    r = c.get("/roto")
    assert r.status_code == 500 and "errores.log" in r.json()["detail"]
    assert "ZeroDivisionError" in (tmp_path / "errores.log").read_text(encoding="utf-8")
    assert c.get("/normal").status_code == 404                # los errores normales siguen igual


def test_el_vigilante_apunta_lo_lento(monkeypatch):
    a = FastAPI()
    lumi_escudo.instalar(a)
    a.include_router(lumi_escudo.router)
    monkeypatch.setattr(lumi_escudo, "LENTA_S", -1)

    @a.get("/algo")
    def algo():
        return {}
    c = TestClient(a, base_url="http://127.0.0.1")
    c.get("/algo")
    assert any(x["ruta"] == "/algo" for x in c.get("/assistant/lentas").json()["lentas"])


def test_analisis_recordado_devuelve_copias():
    docs = [{"ts": "2026-01-01T10:00:00", "who": "Profe", "text": "La fotosíntesis convierte la luz en energía", "session": "s1"}] * 3
    a1 = lumi_analytics.analyze(docs)
    a1["topics"] = "estropeado"
    a2 = lumi_analytics.analyze(docs)
    assert a2["topics"] != "estropeado"


def test_la_voz_ya_dicha_se_sirve_guardada(tmp_path, monkeypatch, cliente):
    monkeypatch.setenv("AULA_DATA_DIR", str(tmp_path))
    req = routes.TTSRequest(text="Hola, soy Lumi")
    clave = routes._voz_clave(req)
    routes._voz_guardar(clave, b"ID3audio-falso")
    r = cliente.post("/tts", json={"text": "Hola, soy Lumi"})
    assert r.status_code == 200 and r.headers["x-aula-engine"] == "cache" and r.content == b"ID3audio-falso"
    assert "Hola" not in "".join(p.name for p in (tmp_path / "cache_voz").iterdir())   # el nombre no revela el texto
    assert routes._voz_clave(routes.TTSRequest(text="x" * 1000)) is None                 # lo largo no se guarda


def test_chat_por_trozos_con_modelo_local(monkeypatch, cliente):
    async def trozos(modelo, mensajes, **k):
        for t in ("Hola ", "desde ", "tu ordenador"):
            yield t
    monkeypatch.setattr(lumi_ollama, "chat_trozos", trozos)
    r = cliente.post("/assistant/chat", json={"messages": [{"role": "user", "content": "hola"}],
                                              "motor": "ollama:qwen3:1.7b", "trozos": True})
    assert r.status_code == 200 and "ndjson" in r.headers["content-type"]
    lineas = [json.loads(x) for x in r.text.splitlines() if x.strip()]
    assert "".join(x.get("t", "") for x in lineas) == "Hola desde tu ordenador"
    assert lineas[-1] == {"fin": True, "model": "qwen3:1.7b", "modo": "ollama"}


def test_si_el_local_falla_antes_de_empezar_sigue_lo_de_siempre(monkeypatch, cliente):
    async def roto(modelo, mensajes, **k):
        raise lumi_ollama.LocalNoDisponible("apagado")
        yield ""
    monkeypatch.setattr(lumi_ollama, "chat_trozos", roto)
    from app import lumi_nubes

    async def nube(*a, **k):
        return "Respuesta de respaldo", "Mistral"
    monkeypatch.setattr(lumi_nubes, "chat", nube)
    r = cliente.post("/assistant/chat", json={"messages": [{"role": "user", "content": "hola"}],
                                              "motor": "ollama:qwen3:1.7b", "trozos": True})
    assert "ndjson" not in r.headers.get("content-type", "")   # sin trozos: la vía de siempre (Groq, nubes…)


def test_quitar_lo_que_piensa_en_los_trozos(monkeypatch):
    class Resp:
        status_code = 200

        async def aiter_lines(self):
            for t in ("<think>", "pienso", "</think>", "Roma", " es la capital."):
                yield json.dumps({"message": {"content": t}})
            yield json.dumps({"done": True})

    class Ctx:
        async def __aenter__(self):
            return Resp()

        async def __aexit__(self, *a):
            return False

    class Cli:
        def stream(self, *a, **k):
            return Ctx()

    async def si(nombre):
        return True
    monkeypatch.setattr(lumi_ollama, "_client", lambda: Cli())
    monkeypatch.setattr(lumi_ollama, "instalado", si)

    async def junta():
        return "".join([t async for t in lumi_ollama.chat_trozos("qwen3:1.7b", [{"role": "user", "content": "x"}])])
    assert asyncio.run(junta()) == "Roma es la capital."


def test_el_chat_pinta_por_trozos_y_precarga():
    from pathlib import Path
    b = (Path(__file__).resolve().parents[1] / "app" / "bienvenida_static" / "bienvenida.js").read_text(encoding="utf-8")
    for s in ("leerTrozos", "trozos: /^ollama:/.test(mot)", "precargarMotor(mot)", "/assistant/lumi/precargar"):
        assert s in b, s


def test_detras_del_proxy_de_codespaces_la_app_sigue_mandando(cliente):
    cs = "x-8000.app.github.dev"
    r = cliente.post("/assistant/lumi/catalogo/quitar", json={"id": "no-esta"},
                     headers={"Origin": f"https://{cs}", "X-Forwarded-Host": cs})
    assert r.status_code == 404                                   # pasa el escudo (404: no existe ese modelo)
    r = cliente.post("/assistant/lumi/catalogo/quitar", json={"id": "no-esta"},
                     headers={"Origin": "https://malvada.example", "X-Forwarded-Host": cs})
    assert r.status_code == 403                                   # otra web sigue bloqueada
