# -*- coding: utf-8 -*-
"""Spec 006: zona de estudio — economía de hojas, jardín, cabaña, pomodoro, recordatorios y logros."""
import json
import shutil
from datetime import datetime, timedelta
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import assistant, lumi_study as S

FIX = Path(__file__).parent / "fixtures"


@pytest.fixture()
def c(tmp_path, monkeypatch):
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


def play(c, game, oks, topic="BPMN"):
    return c.post("/assistant/study/result", json={"game": game, "seconds": 60,
                  "answers": [{"topic": topic, "ok": o} for o in oks]}).json()


def test_estado_inicial_cabana_basica_y_semillas(c):
    st = c.get("/assistant/study/state").json()
    assert st["wallet"] == 0 and st["streak"] == 0
    eq = {i["id"] for i in st["shop"] if i["equipped"]}
    assert eq == {"wall_cream", "roof_red"}
    topics = {t["topic"]: t for t in st["topics"]}
    assert set(S.BUILTIN) <= set(topics) and topics["BPMN"]["name"] == "semilla" and topics["BPMN"]["species"] == "lavanda"
    assert len(st["games"]) == 5 and len(st["achievements"]) == len(S.ACHIEVEMENTS)


def test_contenido_mazo_clases_y_filtro(c):
    j = c.get("/assistant/study/content").json()
    assert len([p for p in j["pairs"] if p["source"] == "dssii"]) == 30
    assert any(x["source"] == "clase" for x in j["cloze"]), "debe aprovechar frases de tus clases"
    cl = next(x for x in j["cloze"] if x["source"] == "clase")
    assert "_____" in cl["sentence"] and cl["answer"] and cl["answer"] not in cl["sentence"]
    uml = c.get("/assistant/study/content", params={"topic": "UML"}).json()
    assert uml["pairs"] and all(p["topic"] == "UML" for p in uml["pairs"])


def test_partida_da_hojas_experiencia_y_crece_la_planta(c):
    r = play(c, "memoria", [True] * 6)
    assert r["perfect"] and r["hojas"] == 3 * 6 + 5 + 2          # aciertos + perfecta + primera del día
    assert r["grown"] and r["grown"][0]["name"] == "brote" and r["grown"][0]["species"] == "lavanda"
    assert {a["id"] for a in r["achievements"]} == {"primer_juego", "perfecto"}
    r2 = play(c, "rayo", [True, False, False])
    assert r2["hojas"] == 3 and not r2["perfect"] and r2["achievements"] == []
    t = next(t for t in c.get("/assistant/study/state").json()["topics"] if t["topic"] == "BPMN")
    assert t["xp"] == 30 + 5 + 2 and t["correct"] == 7 and t["total"] == 9 and t["accuracy"] == 0.78


def test_etapas_de_la_planta():
    assert S.stage_of(0)["name"] == "semilla" and S.stage_of(9)["progress"] == 0.9
    assert S.stage_of(80)["name"] == "en flor" and S.stage_of(10_000)["next_at"] is None


def test_tienda_comprar_equipar_y_saldo(c):
    assert c.post("/assistant/study/shop/buy", json={"item": "cat"}).status_code == 402
    assert c.post("/assistant/study/shop/buy", json={"item": "nada"}).status_code == 404
    play(c, "memoria", [True] * 10)                                 # 30 + 5 + 2 = 37 hojas
    r = c.post("/assistant/study/shop/buy", json={"item": "wall_sage"})
    assert r.status_code == 200 and r.json()["wallet"] == 7
    assert c.post("/assistant/study/shop/buy", json={"item": "wall_sage"}).status_code == 409
    st = c.get("/assistant/study/state").json()
    eq = {i["id"] for i in st["shop"] if i["equipped"]}
    assert "wall_sage" in eq and "wall_cream" not in eq             # un objeto por hueco
    assert c.post("/assistant/study/shop/equip", json={"item": "wall_cream"}).status_code == 200
    assert c.post("/assistant/study/shop/equip", json={"item": "wall_cream", "on": False}).status_code == 400
    assert c.post("/assistant/study/shop/equip", json={"item": "sofa"}).status_code == 403
    # gastar no encoge el jardín
    assert next(t for t in st["topics"] if t["topic"] == "BPMN")["xp"] == 50


def test_pomodoro_riego_y_racha(c):
    r = c.post("/assistant/study/pomodoro", json={"topic": "UML", "minutes": 25}).json()
    assert r["hojas"] == 8
    for _ in range(3):
        r = c.post("/assistant/study/pomodoro", json={"topic": "UML", "minutes": 25}).json()
    assert any(a["id"] == "pomodoro4" for a in r["achievements"])
    w1, w2 = c.post("/assistant/study/water").json(), c.post("/assistant/study/water").json()
    assert w1["hojas"] == 3 and w2["already"] and w2["hojas"] == 0
    st = c.get("/assistant/study/state").json()
    assert st["streak"] == 1 and st["today"]["pomodoros"] == 4 and st["today"]["done"] == 3 and st["watered_today"]
    assert st["week"][-1]["hojas"] == 32 + 3


def test_recordatorios_y_sugerencias(c):
    due = (datetime.now() + timedelta(hours=2)).isoformat(timespec="minutes")
    rid = c.post("/assistant/study/reminders", json={"topic": "UML", "due": due, "note": "herencia"}).json()["id"]
    assert c.post("/assistant/study/reminders", json={"topic": "UML", "due": "mañana"}).status_code == 422
    assert [r["id"] for r in c.get("/assistant/study/reminders").json()["items"]] == [rid]
    c.post(f"/assistant/study/reminders/{rid}/done")
    assert c.get("/assistant/study/reminders").json()["items"] == []
    play(c, "rayo", [False, False, True, False, False, False], topic="UML")
    sug = c.get("/assistant/study/state").json()["suggestions"]
    assert any(s["topic"] == "UML" and s["kind"] == "dificil" for s in sug)


def test_mazo_personal_entra_en_los_juegos(c):
    i = c.post("/assistant/study/deck", json={"topic": "Mi mazo", "term": "Kanban", "definition": "Tablero para visualizar el flujo de trabajo."}).json()["id"]
    j = c.get("/assistant/study/content", params={"topic": "Mi mazo"}).json()
    assert j["pairs"][0]["term"] == "Kanban" and j["cloze"][0]["answer"] == "Kanban"
    st = c.get("/assistant/study/state").json()
    mine = [t for t in st["topics"] if t["topic"] == "Mi mazo"]
    assert len(mine) == 1 and mine[0]["stage"] == 0      # el tema propio ya tiene su semilla
    c.delete(f"/assistant/study/deck/{i}")
    assert c.get("/assistant/study/content", params={"topic": "Mi mazo"}).json()["pairs"] == []


def test_pagina_y_estaticos_sin_recursos_externos(c):
    r = c.get("/estudio")
    assert r.status_code == 200 and "Zona de estudio" in r.text
    for name in ("estudio.css", "estudio.js", "juegos.js", "plantas.js"):
        assert f"/estudio/static/{name}" in r.text
        s = c.get(f"/estudio/static/{name}")
        assert s.status_code == 200 and len(s.text) > 1000
        assert "http://" not in s.text and "https://" not in s.text and "@import" not in s.text
    assert "https://" not in r.text and "http://" not in r.text
    assert c.get("/estudio/static/..%2Fapp.py").status_code == 404
    js = c.get("/estudio/static/juegos.js").text
    for g in ("memoria", "oca", "sopa", "rayo", "completa"):
        assert f"async function {g}(" in js
    # el aula enlaza la zona de estudio
    assert "lnkEstudio" in c.get("/assistant/assistant.js").text


def test_validaciones_y_borrado(c):
    assert c.post("/assistant/study/result", json={"game": "trampa", "answers": []}).status_code == 422
    big = [{"topic": "x", "ok": True}] * 61
    assert c.post("/assistant/study/result", json={"game": "rayo", "answers": big}).status_code == 422
    play(c, "oca", [True] * 5)
    assert c.delete("/assistant/study/progress").json()["ok"]
    st = c.get("/assistant/study/state").json()
    assert st["wallet"] == 0 and {i["id"] for i in st["shop"] if i["equipped"]} == {"wall_cream", "roof_red"}
