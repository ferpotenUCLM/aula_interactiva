# -*- coding: utf-8 -*-
"""Spec 005: panel de analytics local."""
import json
import shutil
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import assistant, lumi_analytics as A, lumi_brain

FIX = Path(__file__).parent / "fixtures"


@pytest.fixture()
def client(tmp_path, monkeypatch):
    logs = tmp_path / "logs"
    logs.mkdir()
    for f in FIX.glob("session_*.json"):
        shutil.copy(f, logs / f.name)
    (tmp_path / "settings.json").write_text(json.dumps({"diar_threshold": 0.95}))
    monkeypatch.setattr(assistant, "_logs_dir", lambda: logs)
    app = FastAPI()
    app.include_router(assistant.router)
    assistant.install_injector(app)
    return TestClient(app)


def _d(session, ts, who, text, kind="audio"):
    return {"session": session, "ts": ts, "who": who, "kind": kind, "text": text, "src": "archive"}


@pytest.mark.parametrize("w,n", [("casa", 2), ("leer", 2), ("realizar", 4), ("día", 2), ("murciélago", 4),
                                 ("BPMN", 1), ("compuerta", 3), ("proceso", 3)])
def test_silabas_en_espanol(w, n):
    assert A.syllables(w) == n


def test_inflesz_distingue_facil_de_dificil():
    facil = ["El gato come. La casa es azul. Hoy hace sol. Me gusta leer. Vamos al parque."] * 3
    dificil = ["La implementación de metodologías organizacionales interdepartamentales condiciona "
               "significativamente la productividad institucional, especialmente considerando "
               "transformaciones tecnológicas contemporáneas extraordinariamente complejas."] * 2
    a, b = A.inflesz(facil), A.inflesz(dificil)
    assert a["score"] > 75 and a["label"] in ("bastante fácil", "muy fácil")
    assert b["score"] < 40 and b["label"] == "muy difícil"
    assert A.inflesz(["pocas palabras"]) is None


def test_analisis_temas_tfidf_hablantes_y_ritmo():
    docs = [
        _d("s1", "2026-12-01T10:00:00", "Profesora", "Hoy vemos BPMN y las compuertas exclusivas de BPMN."),
        _d("s1", "2026-12-01T10:01:00", "Profesora", "Las compuertas paralelas en BPMN abren caminos."),
        _d("s1", "2026-12-01T10:02:00", "Ana", "¿Cómo se cierra una compuerta paralela?"),
        _d("s1", "2026-12-01T10:02:30", "sin identificar", "Gracias."),
        _d("s1", "2026-12-01T10:03:00", "pizarra", "Diagrama BPMN con compuertas", "visual"),
        _d("s2", "2026-12-08T10:00:00", "Profesora", "Hoy toca UML: diagramas de clases y herencia."),
        _d("s2", "2026-12-08T10:02:00", "sin identificar", "La herencia en UML usa una flecha con triángulo."),
        _d("s2", "2026-12-08T10:04:00", "Profesora", "Repasamos BPMN un momento antes de seguir con UML."),
    ]
    a = A.analyze(docs)
    sm = a["summary"]
    assert sm["sessions"] == 2 and sm["boards"] == 1 and sm["noise"] == 1 and sm["questions"] == 1
    assert a["topics"][0]["term"] == "BPMN" and a["topics"][0]["sessions"] == 2
    terms = {t["term"].lower() for t in a["topics"]}
    assert "profesora" not in terms and "ana" not in terms          # personas ≠ temas
    s1, s2 = a["sessions"]
    assert s1["label"].startswith("1 dic") and s2["label"].startswith("8 dic")
    assert {k["term"].lower() for k in s2["keywords"][:3]} & {"uml", "herencia"}   # lo propio de la clase 2
    assert "bpmn" not in [k["term"].lower() for k in s2["keywords"][:2]]           # común a ambas: baja
    assert s1["speakers"]["Profesora"] > s1["speakers"]["Ana"] > 0
    assert s2["unidentified_ratio"] > 0 and s1["wpm"] > 0 and len(s1["timeline"]) == 3
    assert a["heatmap"]["values"][0] == [4, 1]
    assert any(p["phrase"].lower().startswith("compuertas") or "bpmn" in p["phrase"].lower() for p in a["phrases"]) or a["phrases"] == []
    levels = {i["level"] for i in a["insights"]}
    assert "info" in levels and any("BPMN" in i["text"] for i in a["insights"])


def test_sin_datos():
    a = A.analyze([])
    assert a["summary"]["sessions"] == 0 and "Fin de clase" in a["insights"][0]["text"]


def test_endpoints_datos_csv_y_pagina(client):
    j = client.get("/assistant/analytics/data").json()
    assert j["summary"]["sessions"] == 2 and j["topics"] and j["sessions"][0]["keywords"]
    assert client.get("/assistant/analytics/data?sessions=1").json()["summary"]["sessions"] == 1
    csv = client.get("/assistant/analytics/export")
    assert csv.status_code == 200 and "attachment" in csv.headers["content-disposition"]
    assert csv.text.lstrip("﻿").startswith("clase;inicio;minutos") and csv.text.count("\n") == 3
    page = client.get("/analytics")
    assert page.status_code == 200 and 'lang="es"' in page.text
    assert page.text.count("Ver tabla de datos") >= 1 and "role: 'img'" in page.text
    assert "http://" not in page.text.replace("http://www.w3.org/2000/svg", "")   # sin recursos externos


def test_alucinaciones_cuentan_como_ruido_no_como_temas(client):
    j = client.get("/assistant/analytics/data").json()
    assert "gracias" not in {t["term"].lower() for t in j["topics"]}
