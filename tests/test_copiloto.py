# -*- coding: utf-8 -*-
"""Spec 015 — Copiloto en directo: sugerencias locales por reglas, ordenadas por prioridad, con acciones de un toque."""
import time

from app import lumi_aula, lumi_copiloto as K, lumi_learn
from tests.test_cursos_encuestas import A, B, C, env  # noqa: F401


def ids(r):
    return [s["id"].split(":")[0] for s in r.json()["suggestions"]]


def test_sin_senales_no_molesta(env):
    loc, lan = env
    r = loc.post("/assistant/copiloto", json={"texts": ["Hoy hablamos de requisitos."], "wpm": 140, "minutes": 5})
    assert r.status_code == 200 and r.json()["suggestions"] == []
    assert lan.post("/assistant/copiloto", json={}).status_code == 403          # solo desde el ordenador


def test_perdidos_tras_un_concepto(env, monkeypatch):
    loc, lan = env
    monkeypatch.setattr(lumi_aula, "_connected", lambda: 5)
    now = time.monotonic()
    lumi_aula._S["lost"].update({A: now, B: now})
    r = loc.post("/assistant/copiloto", json={"texts": ["Ahora veremos la latencia de la red."], "wpm": 180, "minutes": 10})
    s = r.json()["suggestions"][0]
    assert s["id"] == "lost:Latencia" and s["prio"] == 100 and "Ibas rápido" in s["text"]
    kinds = [a["do"] for a in s["actions"]]
    assert kinds[:2] == ["concept", "poll_yn"] and s["actions"][1]["question"] == "¿Habéis entendido «Latencia»?"
    assert "pace" not in ids(r)                                                  # no se repite el aviso de ritmo


def test_preguntas_repetidas_jerga_ritmo_y_silencio(env):
    loc, lan = env
    lumi_aula._S["questions"] += [{"id": 1, "sid": A, "text": "¿Qué es un actor?", "status": "open", "ts": "", "group": 1},
                                  {"id": 2, "sid": B, "text": "No entiendo actor", "status": "open", "ts": "", "group": 1}]
    K._SEEN.update(poll=None, quiz=None, last=None)
    r = loc.post("/assistant/copiloto", json={"texts": ["El caso de uso describe al actor."], "wpm": 210,
                                              "jerga": ["polimorfismo", "Latencia"], "minutes": 25})
    got = ids(r)
    assert got == ["qgroup", "jerga", "pace", "quiet"]                          # ordenadas por prioridad
    sug = {s["id"].split(":")[0]: s for s in r.json()["suggestions"]}
    assert sug["qgroup"]["actions"][0]["ids"] == [1, 2]
    assert sug["jerga"]["actions"][0] == {"do": "concept", "label": "📘 Mostrar la definición", "term": "Latencia", "definition": "def"}
    assert sug["quiet"]["actions"][0]["question"] == "¿Vamos bien con «Actor»?"


def test_lanzar_una_encuesta_cuenta_como_interaccion(env):
    loc, lan = env
    K._SEEN.update(poll=None, quiz=None, last=None)
    loc.post("/assistant/aula/poll/start", json={"kind": "yn", "question": "¿Habéis entendido «Latencia»?"})
    r = loc.post("/assistant/copiloto", json={"texts": [], "minutes": 40})
    assert "quiet" not in ids(r)


def test_encuesta_con_muchos_no_y_concepto_flojo(env):
    loc, lan = env
    loc.post("/assistant/aula/poll/start", json={"kind": "yn", "question": "¿Habéis entendido «Latencia»?"})
    for sid, v in ((A, 1), (B, 1), (C, 0)):
        lan.post("/assistant/live/poll/vote", json={"pin": "4321", "sid": sid, "value": v})
    loc.post("/assistant/aula/poll/act", json={"action": "close"})
    loc.delete("/assistant/aprendizaje")
    for sid in (A, B, C):
        lumi_learn.record("quiz", sid, {"prompt": "¿Latencia?", "concept": "Latencia"}, False)
    r = loc.post("/assistant/copiloto", json={"texts": ["Volvemos a la latencia."], "minutes": 3})
    sug = {s["id"].split(":")[0]: s for s in r.json()["suggestions"]}
    assert sug["pollno"]["title"] == "El 67 % ha dicho que no" and sug["pollno"]["actions"][0]["term"] == "Latencia"
    assert sug["weak"]["actions"][1] == {"do": "quiz", "label": "🎯 Mini-quiz de 3", "topic": "T"}
    loc.delete("/assistant/aprendizaje")
