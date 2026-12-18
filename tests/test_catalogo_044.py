# -*- coding: utf-8 -*-
"""Spec 044: más cerebros descargables desde el chat (gemma4, qwen3.5, granite4.2, lfm2.5) y otras nubes elegibles."""
import asyncio
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import assistant, lumi_catalogo, lumi_nubes, lumi_ollama

ROOT = Path(__file__).resolve().parents[1]
BIEN = (ROOT / "app" / "bienvenida_static" / "bienvenida.js").read_text(encoding="utf-8")


def _app():
    a = FastAPI()
    a.include_router(assistant.router)
    return TestClient(a)


def test_el_catalogo_tiene_los_cuatro_con_huella_y_licencia():
    ids = [m["id"] for m in lumi_catalogo.CATALOGO]
    assert ids == ["gemma4:e2b-it-qat", "qwen3.5:0.8b", "granite4.2:3b", "lfm2.5-thinking:1.2b", "qwen3:1.7b"]
    for m in lumi_catalogo.CATALOGO:
        assert m["gguf"][0].startswith("sha256:") and len(m["gguf"][0]) == 71 and m["gguf"][1] > 100_000_000
        assert m["licencia"].startswith("https://") and m["apodo"]


def test_estado_marca_lo_que_ya_tienes_en_ollama():
    e = {x["id"]: x for x in lumi_catalogo.estado({"granite4.2:3b"})}
    assert e["granite4.2:3b"]["ollama"] and not e["qwen3.5:0.8b"]["ollama"]
    assert not any(x["integrado"] for x in e.values()) and not any(x["instalando"] for x in e.values())


def test_instalar_pide_permiso_y_solo_modelos_de_la_lista():
    c = _app()
    assert c.post("/assistant/lumi/catalogo/instalar", json={"id": "qwen3.5:0.8b"}).status_code == 400
    assert c.post("/assistant/lumi/catalogo/instalar", json={"id": "llama-malo:70b", "acepto": True}).status_code == 404


def test_sin_ollama_y_sin_motor_capaz_avisa_en_vez_de_descargar(monkeypatch):
    for m in lumi_catalogo.CATALOGO:
        monkeypatch.setitem(m, "integrable", False)
    r = _app().post("/assistant/lumi/catalogo/instalar", json={"id": "gemma4:e2b-it-qat", "acepto": True})
    assert r.status_code == 409 and "Ollama" in r.json()["detail"]
    assert not lumi_catalogo._est("gemma4:e2b-it-qat")["instalando"]


def test_con_ollama_descarga_con_ollama_y_lee_el_progreso(monkeypatch):
    async def abierto(forzar=False):
        return {"activo": True, "modelos": [], "respaldo": None}
    monkeypatch.setattr(lumi_ollama, "modelos", abierto)
    vista = []

    async def falso(i):
        vista.append(i)
        lumi_catalogo._est(i)["progreso"] = 0.5
    monkeypatch.setattr(lumi_catalogo, "_con_ollama", falso)
    r = _app().post("/assistant/lumi/catalogo/instalar", json={"id": "lfm2.5-thinking:1.2b", "acepto": True})
    assert r.status_code == 200 and r.json()["via"] == "ollama"
    asyncio.run(lumi_catalogo._instalar("lfm2.5-thinking:1.2b", "ollama"))
    e = lumi_catalogo._est("lfm2.5-thinking:1.2b")
    assert vista and e["progreso"] == 1.0 and not e["instalando"] and e["error"] is None


def test_un_fallo_de_descarga_queda_como_error_legible(monkeypatch):
    async def roto(i):
        raise RuntimeError("sin internet")
    monkeypatch.setattr(lumi_catalogo, "_con_ollama", roto)
    lumi_catalogo._est("qwen3.5:0.8b").update(instalando=True)
    asyncio.run(lumi_catalogo._instalar("qwen3.5:0.8b", "ollama"))
    assert lumi_catalogo._est("qwen3.5:0.8b") == {"instalando": False, "progreso": 0.0, "error": "sin internet", "via": None}
    lumi_catalogo._E.clear()


def test_un_integrado_del_catalogo_sin_descargar_no_se_usa():
    assert asyncio.run(lumi_ollama.instalado("integrado:qwen3.5:0.8b")) is False
    try:
        asyncio.run(lumi_ollama.chat("integrado:qwen3.5:0.8b", [{"role": "user", "content": "hola"}]))
        raise AssertionError("no debía contestar")
    except lumi_ollama.LocalNoDisponible:
        pass


def test_nube_elegida_solo_si_existe(monkeypatch):
    assert lumi_nubes.nube_elegida("nube:mistral") == "mistral"
    assert lumi_nubes.nube_elegida("nube:otra") is None and lumi_nubes.nube_elegida("groq") is None


def test_chat_con_nube_elegida_va_directa_a_esa_nube(monkeypatch):
    monkeypatch.setenv("MISTRAL_API_KEY", "x")
    pedidas = []

    async def falsa(msgs, *, clase, solo=None, **k):
        pedidas.append((solo, clase))
        return "París", "Mistral"
    monkeypatch.setattr(lumi_nubes, "chat", falsa)
    r = _app().post("/assistant/chat", json={"messages": [{"role": "user", "content": "capital de Francia"}], "motor": "nube:mistral"})
    assert r.status_code == 200 and r.json()["modo"] == "nube" and r.json()["model"] == "Mistral"
    assert pedidas == [("mistral", False)]


def test_el_desplegable_ofrece_descargar_y_las_nubes():
    for s in ("abrirGestor", "'gestor'", "Importar desde Ollama", "pedirBajar", "/assistant/lumi/catalogo/importar", "/assistant/lumi/catalogo/instalar",
              "Biblioteca de los Sueños", "'auto|nube:'", "sondearCatalogo"):
        assert s in BIEN, s


def _manifiesto_falso(monkeypatch, existe=True):
    async def man(i):
        if not existe:
            return None
        return {"layers": [{"mediaType": "application/vnd.ollama.image.model", "size": 2_000_000_000, "digest": "sha256:" + "a" * 64},
                           {"mediaType": "application/vnd.ollama.image.license", "size": 1000, "digest": "sha256:" + "b" * 64}]}
    monkeypatch.setattr(lumi_catalogo, "_manifiesto", man)


def test_importar_un_modelo_de_ollama_lo_anade_a_tu_lista(monkeypatch):
    _manifiesto_falso(monkeypatch)
    c = _app()
    r = c.post("/assistant/lumi/catalogo/importar", json={"nombre": "  ollama run Phi4-Mini "})
    assert r.status_code == 200, r.text
    d = c.get("/assistant/lumi/catalogo").json()
    m = [x for x in d["modelos"] if x["id"] == "phi4-mini"]
    assert m and m[0]["importado"] and m[0]["mb"] == 2000 and not m[0]["ollama"]
    assert c.post("/assistant/lumi/catalogo/importar", json={"nombre": "phi4-mini"}).status_code == 409
    assert c.post("/assistant/lumi/catalogo/quitar", json={"id": "phi4-mini"}).status_code == 200
    assert not any(x["id"] == "phi4-mini" for x in c.get("/assistant/lumi/catalogo").json()["modelos"])


def test_importar_rechaza_nombres_raros_nubes_y_lo_que_no_existe(monkeypatch):
    c = _app()
    for malo in ("../../etc", "modelo con espacios", "qwen3:cloud", "deepseek:671b-cloud", ""):
        assert c.post("/assistant/lumi/catalogo/importar", json={"nombre": malo}).status_code == 400, malo
    _manifiesto_falso(monkeypatch, existe=False)
    assert c.post("/assistant/lumi/catalogo/importar", json={"nombre": "no-existe-nada"}).status_code == 404


def test_los_de_serie_no_se_quitan_y_tu_ollama_ofrece_los_sueltos(monkeypatch):
    assert _app().post("/assistant/lumi/catalogo/quitar", json={"id": "qwen3:1.7b"}).status_code == 400

    async def abierto(forzar=False):
        return {"activo": True, "modelos": [{"nombre": "qwen3:1.7b", "gb": 1.4}, {"nombre": "llama3.2:3b", "gb": 2.0}], "respaldo": None}
    monkeypatch.setattr(lumi_ollama, "modelos", abierto)
    d = _app().get("/assistant/lumi/catalogo").json()
    assert d["ollama"] and d["sueltos"] == ["llama3.2:3b"]
    assert next(x for x in d["modelos"] if x["id"] == "qwen3:1.7b")["ollama"]
