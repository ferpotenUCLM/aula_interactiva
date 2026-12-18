# -*- coding: utf-8 -*-
"""Spec 004 (segunda tanda): texto íntegro, memoria entre clases, temas limpios, PWA y evaluación RAG."""
import json
import shutil
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import assistant, lumi_brain

ROOT = Path(__file__).resolve().parents[1]
FIX = Path(__file__).parent / "fixtures"
SID3 = "sess_1794433346056"


@pytest.fixture()
def client(tmp_path, monkeypatch):
    logs = tmp_path / "logs"
    logs.mkdir()
    for f in FIX.glob("session_*.json"):
        shutil.copy(f, logs / f.name)
    (tmp_path / "settings.json").write_text(json.dumps({"diar_threshold": 0.95}))
    monkeypatch.setattr(assistant, "_logs_dir", lambda: logs)
    monkeypatch.setattr(lumi_brain, "_calls", lumi_brain.deque())
    app = FastAPI()
    app.include_router(assistant.router)
    assistant.install_injector(app)
    return TestClient(app)


# ── R1: texto íntegro ───────────────────────────────────────────────────────
def test_la_app_ya_no_trunca_las_intervenciones_a_80_caracteres():
    html = (ROOT / "app" / "html_template.py").read_text(encoding="utf-8")
    assert "substring(0,80)" not in html
    from app.models import SessionLogRequest
    largo = "x" * 5000
    assert SessionLogRequest(event="entry", data=largo).data == largo


def test_archivo_acepta_descripciones_largas_de_pizarra(client):
    texto = "La pizarra muestra un diagrama BPMN " + "con muchos detalles " * 150
    r = client.post("/assistant/archive", json={"session_id": "s_largo",
                    "entries": [{"who": "pizarra", "kind": "visual", "ts": "2026-12-01T10:00:00", "text": texto}]})
    assert r.status_code == 200 and r.json()["stored"] == 1
    notas = client.get("/assistant/notes/s_largo").text
    assert texto.strip()[-40:].strip() in notas


# ── Limpieza: alucinaciones fuera del índice, temas sin palabras vacías ─────
def test_alucinaciones_de_whisper_no_se_indexan(client):
    client.get("/assistant/topics")
    textos = [d["text"] for d in lumi_brain._store().recent(3000)]
    assert "Gracias." not in textos and not any(t.strip(". ") == "" for t in textos)
    assert any("inscribir" in t for t in textos)


def test_temas_sin_palabras_vacias(client):
    temas = [t["term"] for t in client.get("/assistant/topics?limit=12").json()["topics"]]
    assert temas, "debe detectar algún tema"
    for vacia in ("ahora", "estoy", "siguiente", "ejemplo", "gracias", "imagen"):
        assert vacia not in temas, temas


# ── Memoria entre clases ────────────────────────────────────────────────────
def test_recall_cuando_vimos_un_tema(client):
    j = client.get("/assistant/recall", params={"term": "inscribir voz"}).json()
    assert j["first"] == "2026-11-11"
    assert any(s["session"] == SID3 for s in j["sessions"])
    assert client.get("/assistant/recall", params={"term": "fotosíntesis"}).json()["sessions"] == []


def test_apuntes_recuerdan_lo_visto_en_clases_anteriores(client):
    ents = [{"who": "Profesora", "kind": "audio", "ts": f"2026-12-02T10:0{i}:00", "text": t} for i, t in enumerate([
        "Hoy volvemos a inscribir la voz de cada estudiante.",
        "Para inscribir la voz hay que hablar seis segundos.",
        "Después probamos los comandos de nuevo con los comandos de voz."])]
    assert client.post("/assistant/archive", json={"session_id": "clase_dic", "entries": ents}).json()["stored"] == 3
    notas = client.get("/assistant/notes/clase_dic").text
    assert "## Ya visto en clases anteriores" in notas
    assert "ya lo vimos el 11 de noviembre de 2026" in notas


# ── PWA ─────────────────────────────────────────────────────────────────────
def test_pwa_manifiesto_service_worker_e_icono(client):
    m = client.get("/manifest.webmanifest")
    assert m.status_code == 200 and m.json()["start_url"] == "/" and m.json()["display"] == "standalone"
    sw = client.get("/sw.js")
    assert sw.status_code == 200 and "javascript" in sw.headers["content-type"]
    assert "req.method !== 'GET'" in sw.text           # la API nunca se guarda en caché
    assert client.get("/aula-icon.svg").text.startswith("<svg")


def test_pagina_principal_enlaza_el_manifiesto():
    import aula_inclusiva_pro as m
    html = TestClient(m.app).get("/").text
    head = html.split("</head>")[0]
    assert '<link rel="manifest" href="/manifest.webmanifest">' in head
    assert html.count("/paquete.js?v=") == 1   # spec 045


# ── Evaluación del RAG con preguntas de oro (modo local, sin IA) ────────────
GOLDEN = [
    ("¿Qué pasó con el modo contraste?", "modo contraste"),
    ("¿Cuándo intenté inscribir mi voz otra vez?", "inscribir"),
    ("¿Se hizo una foto a la persona?", "foto"),
    ("¿Funcionaba todo correctamente?", "funcionando"),
    ("¿Qué comandos se probaron?", "comandos"),
    ("Háblame de la presentación compleja", "presentación compleja"),
    ("¿Qué pasaba al acercarme al ordenador?", "acercarme"),
    ("¿Qué describió la imagen de la persona con gafas?", "gafas"),
]


def test_rag_preguntas_de_oro_recuperan_la_fuente_correcta(client):
    aciertos, fallos = 0, []
    for q, esperado in GOLDEN:
        j = client.post("/assistant/ask", json={"question": q}).json()
        assert j["mode"] == "local"
        top = [s["text"].lower() for s in j["sources"][:3]]
        if any(esperado in t for t in top):
            aciertos += 1
        else:
            fallos.append((q, top))
    tasa = aciertos / len(GOLDEN)
    print(f"\nRAG recall@3 = {tasa:.0%} ({aciertos}/{len(GOLDEN)})")
    assert tasa >= 0.85, fallos


def test_assistant_js_sin_nombres_duplicados_en_su_ambito():
    """Sin Node en WSL: detecta el error más común al ampliar assistant.js (declarar dos veces un nombre)."""
    import re
    from collections import Counter
    js = (ROOT / "app" / "assistant_static" / "assistant.js").read_text(encoding="utf-8")
    names = re.findall(r"^  (?:async function|function|const|let) ([A-Za-z_$][\w$]*)", js, re.M)
    dup = [n for n, c in Counter(names).items() if c > 1]
    assert not dup, dup
