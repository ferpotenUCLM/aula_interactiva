# -*- coding: utf-8 -*-
"""Spec 018: la fusión nunca pasa del límite de tokens por minuto de Groq."""
import asyncio
import random

import pytest
from fastapi import HTTPException

from app import lumi_fusion as F

MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"]
TEMAS = ["la latencia es el tiempo que tarda un paquete en llegar", "TCP retransmite los paquetes perdidos",
         "UDP no garantiza la entrega pero es más rápido", "el examen parcial será el 14 de marzo",
         "una dirección IP identifica a cada equipo de la red", "el router decide por dónde va cada paquete",
         "DNS traduce nombres de dominio a direcciones IP", "la práctica 3 se entrega por el campus virtual"]


class FakeGroq:
    """Imita a Groq: cuenta (entrada + respuesta pedida) por modelo y minuto y responde 413 si se pasa."""

    def __init__(self, limit=8000, real_limit=None):
        self.limit, self.real = limit, real_limit or limit
        self.now = 0.0
        self.log = []                                        # (instante, modelo, tokens)
        self.calls = []

    def clock(self):
        return self.now

    async def sleep(self, s):
        self.now += s

    async def call(self, model, prompt, max_tokens):
        need = F.tokens(prompt) + max_tokens
        used = sum(t for (ts, m, t) in self.log if m == model and self.now - ts < 60)
        if need > self.real:
            raise HTTPException(413, f'Groq texto ({model}): {{"error":{{"message":"Request too large for model `{model}` '
                                     f'on tokens per minute (TPM): Limit {self.real}, Requested {need}"}}}}')
        if used + need > self.real:
            raise HTTPException(429, f"Groq texto ({model}): Rate limit reached on tokens per minute (TPM): Limit {self.real}")
        self.log.append((self.now, model, need))
        self.calls.append((model, prompt))
        return "RESUMEN " + str(len(self.calls))


def clase(minutos, overlap=True, seed=1):
    """Ciclos de 10 s con solape de frases (como el audio de una pestaña) y alguna captura de pantalla."""
    rnd = random.Random(seed)
    items, prev = [], ""
    for i in range(minutos * 6):
        frase = f"{rnd.choice(TEMAS).capitalize()}, como vimos en el ejemplo {i}. Hoy repasamos el apartado {i % 9}."
        items.append({"kind": "audio", "text": (prev + " " + frase).strip() if overlap else frase,
                      "speaker": "Profesora", "ts": f"{10 + i // 360}:{i // 6 % 60:02d}:{i % 6}0"})
        prev = frase.split(". ")[0] + "."
        if i % 30 == 0:
            items.append({"kind": "visual", "src": "screen", "ts": f"{10 + i // 360}:{i // 6 % 60:02d}:00",
                          "text": f"**Diapositiva {i // 30 + 1}**\n- Tema: redes\n- {rnd.choice(TEMAS)}"})
    return items


def run(coro):
    return asyncio.run(coro)


@pytest.fixture(autouse=True)
def limpio():
    F._LIMITS.clear()
    F._USED.clear()
    yield
    F._LIMITS.clear()
    F._USED.clear()


def test_clase_corta_va_en_una_sola_peticion_sin_tocarla():
    g = FakeGroq()
    items = clase(2, overlap=False)
    r = run(F.fuse("Resume.", items, MODELS, g.call, sleep=g.sleep, clock=g.clock))
    assert r["requests"] == 1 and len(g.calls) == 1 and r["method"] in ("directo", "compactado")
    for it in items:                                          # todo el contenido llega
        assert it["text"].split(".")[0].replace("**", "") in g.calls[0][1] or it["kind"] == "visual"


def test_compactar_quita_solapes_y_diapositivas_repetidas_sin_perder_frases():
    items = clase(5)
    items.insert(2, {**items[1], "text": items[1]["text"] + "\n- (resaltado)"})   # la misma diapositiva, recapturada
    lines = F.compact(items)
    txt = "\n".join(lines)
    assert F.tokens(txt) < F.tokens("\n".join(i["text"] for i in items)) * 0.75
    for i in range(30):
        assert f"ejemplo {i}." in txt                          # ninguna frase nueva se pierde
    assert txt.count("[Visual") == 1 and "(resaltado)" in txt   # diapositiva repetida → solo la última
    assert 2 <= txt.count("[Audio") <= 4                        # misma persona seguida → bloques con rango de horas
    assert "10:00:10–" in txt and "· pantalla" in txt and "**" not in txt


def test_clase_larga_nunca_pasa_del_limite_y_reparte_modelos():
    g = FakeGroq()
    r = run(F.fuse("Resume la clase de forma académica.", clase(300), MODELS, g.call, sleep=g.sleep, clock=g.clock))
    assert r["summary"].startswith("RESUMEN")
    assert r["method"].startswith("por partes") and r["input_tokens"] > 3 * 8000
    for model in MODELS:                                       # en ninguna ventana de 60 s se supera el cupo
        for ts, m, _ in g.log:
            if m == model:
                assert sum(t for (u, mm, t) in g.log if mm == model and ts <= u < ts + 60) <= 8000
    assert len({m for _, m, _ in g.log}) >= 2                   # se aprovecha el cupo de varios modelos
    assert "Notas de la clase, por partes" in g.calls[-1][1]


def test_le_falta_poco_selecciona_lo_mas_representativo():
    g = FakeGroq()
    items = clase(45, overlap=False, seed=3)
    n = F.tokens("\n".join(F.compact(items)))
    room = F.budget(MODELS[0]) - F.tokens("Resume.")
    assert room < n <= room * F.EXTRACT_MAX, (room, n)
    r = run(F.fuse("Resume.", items, MODELS, g.call, sleep=g.sleep, clock=g.clock))
    assert r["method"] == "extractivo" and len(g.calls) == 1
    assert F.tokens(g.calls[0][1]) <= room + F.tokens("Resume.") + 5
    assert "Diapositiva" in g.calls[0][1]                      # lo mostrado en pantalla se prioriza


def test_aprende_un_limite_menor_y_replanifica():
    g = FakeGroq(real_limit=6000)                              # Groq tiene un límite más bajo del que suponíamos
    r = run(F.fuse("Resume.", clase(40, overlap=False, seed=3), MODELS, g.call, sleep=g.sleep, clock=g.clock))
    assert r["summary"].startswith("RESUMEN")
    assert F._LIMITS[MODELS[0]] == 6000
    assert all(t <= 6000 for _, _, t in g.log)


def test_aprende_limite_del_mensaje_real():
    msg = ('Groq texto (openai/gpt-oss-120b): {"error":{"message":"Request too large for model `openai/gpt-oss-120b` '
           'in organization `org_x` service tier `on_demand` on tokens per minute (TPM): Limit 8000, Requested 14769')
    assert F.learn_limit("openai/gpt-oss-120b", msg) == 8000


def test_respaldo_local_si_groq_no_responde(monkeypatch):
    from fastapi.testclient import TestClient
    from app import ai_clients, lumi_fusion
    from fastapi import FastAPI
    from app.routes import router

    async def no_gemini(prompt):
        return None

    async def caido(model, prompt, max_tokens):
        raise HTTPException(503, "Groq caído")

    monkeypatch.setattr(ai_clients, "gemini_only", no_gemini)
    monkeypatch.setattr(lumi_fusion, "groq_call", caido)
    api = FastAPI()
    api.include_router(router)
    c = TestClient(api)
    r = c.post("/fuse", json={"items": clase(3, overlap=False), "flavor": "academico"})
    assert r.status_code == 200
    d = r.json()
    assert d["engine"] == "local" and "Groq no ha respondido" in d["summary"]


def test_por_partes_devuelve_todas_y_el_final_las_recibe_todas():
    g = FakeGroq()
    r = run(F.fuse("Resume.", clase(120), MODELS, g.call, sleep=g.sleep, clock=g.clock))
    n = len(r["parts"])
    assert n >= 2 and r["method"] == f"por partes ({n})"
    assert [p["n"] for p in r["parts"]] == list(range(1, n + 1))
    assert all(p["notes"].startswith("RESUMEN") and "–" in p["span"] for p in r["parts"])
    final = g.calls[-1][1]
    for k in range(1, n + 1):                                  # cada parte llega al resumen final
        assert f"[Parte {k} de {n}" in final
    assert "TODAS las partes" in final


def test_respuesta_vacia_pasa_al_siguiente_modelo():
    g = FakeGroq()
    original = g.call

    async def a_veces_vacia(model, prompt, max_tokens):
        if model == MODELS[0]:
            raise HTTPException(502, f"Groq texto ({model}): respuesta vacía (length)")
        return await original(model, prompt, max_tokens)

    r = run(F.fuse("Resume.", clase(2, overlap=False), MODELS, a_veces_vacia, sleep=g.sleep, clock=g.clock))
    assert r["summary"].startswith("RESUMEN") and g.calls


def test_los_gpt_oss_razonan_poco():
    assert F._body("openai/gpt-oss-120b", "x", 10)["reasoning_effort"] == "low"
    assert "reasoning_effort" not in F._body("qwen/qwen3.8-27b", "x", 10)
