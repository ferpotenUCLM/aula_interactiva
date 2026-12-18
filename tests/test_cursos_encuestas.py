# -*- coding: utf-8 -*-
"""Spec 011 — «Lo que me perdí», encuestas y nube de palabras, cursos y grupos."""
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import assistant, lumi_analytics, lumi_archive, lumi_aula, lumi_cursos, lumi_live, lumi_share, lumi_study

LAN = ("192.168.1.50", 40000)
A, B, C = "alumnoAAAA1", "alumnoBBBB2", "alumnoCCCC3"
CONTENT = {"pairs": [
    {"term": "Actor", "definition": "Rol externo que interactúa con el sistema. Puede ser una persona u otro sistema.", "topic": "Req", "source": "clase", "id": 1},
    {"term": "Caso de uso", "definition": "Descripción de cómo un actor usa el sistema.", "topic": "Req", "source": "clase", "id": 2},
    {"term": "Latencia", "definition": "Tiempo que tarda un dato en llegar.", "topic": "Redes", "source": "clase", "id": 3},
    {"term": "Requisito", "definition": "Condición que el sistema debe cumplir.", "topic": "Req", "source": "mazo"},
], "cloze": [], "topics": ["Redes", "Req"], "class_concepts": 3}
DOCS = {"s1": [{"session": "s1", "ts": "2026-12-01T10:00:00", "who": "Profe", "kind": "audio", "text": "Hoy requisitos y actores."}],
        "s2": [{"session": "s2", "ts": "2026-12-02T10:00:00", "who": "Profe", "kind": "audio", "text": "Hoy redes y latencia."}]}


@pytest.fixture()
def env(tmp_path, monkeypatch):
    logs = tmp_path / "logs"
    logs.mkdir()
    monkeypatch.setattr(assistant, "_logs_dir", lambda: logs)
    monkeypatch.setenv("AULA_LIVE", "1")
    monkeypatch.setenv("AULA_LIVE_PIN", "4321")
    monkeypatch.setitem(lumi_live._state, "on", None)
    monkeypatch.setattr(lumi_study, "content", lambda topic=None: CONTENT)
    monkeypatch.setattr(lumi_archive, "_sessions", lambda: DOCS)
    lumi_live._fails.clear()
    lumi_aula._HIST.clear()
    lumi_aula._S.update(quiz=None, exam=None, lost={}, questions=[], qseq=0, asked={}, marks=[], last_alert=0.0, poll=None, missed={})
    with lumi_study._tx() as c:                       # conceptos de dos clases distintas
        for i, (term, ses) in enumerate((("Actor", "s1"), ("Caso de uso", "s1"), ("Latencia", "s2")), 1):
            c.execute("INSERT INTO study_concepts(id,key,session,session_label,topic,term,definition,source,created) "
                      "VALUES(?,?,?,?,?,?,?,?,?)", (i, f"k{i}", ses, ses.upper(), "T", term, "def", "test", "2026-12-01"))
    app = FastAPI()
    app.include_router(assistant.router)
    lumi_share.install_guard(app)
    return TestClient(app), TestClient(app, client=LAN)


def vote(lan, sid, value):
    return lan.post("/assistant/live/poll/vote", json={"pin": "4321", "sid": sid, "value": value})


def test_encuesta_si_no_anonima(env):
    loc, lan = env
    assert vote(lan, A, 0).status_code == 409                       # no hay encuesta
    loc.post("/assistant/aula/poll/start", json={"kind": "yn", "question": "¿Lo habéis entendido?"})
    assert vote(lan, A, 0).status_code == 200
    assert vote(lan, B, 1).status_code == 200
    assert vote(lan, B, 0).status_code == 200                       # cambia de opinión
    assert vote(lan, C, 7).status_code == 422
    me = lan.get("/assistant/live/aula", params={"pin": "4321", "sid": B}).json()["poll"]
    assert me["mine"] == 0 and "counts" not in me                   # mientras está abierta no ve el recuento
    st = loc.get("/assistant/aula/state").json()["poll"]
    assert st["counts"] == [2, 0] and st["n"] == 2 and "votes" not in st
    loc.post("/assistant/aula/poll/act", json={"action": "close"})
    assert vote(lan, C, 0).status_code == 409
    assert lan.get("/assistant/live/aula", params={"pin": "4321", "sid": B}).json()["poll"]["counts"] == [2, 0]
    assert lan.post("/assistant/aula/poll/start", json={"kind": "yn", "question": "x"}).status_code == 403


def test_escala_y_nube_de_palabras(env):
    loc, lan = env
    loc.post("/assistant/aula/poll/start", json={"kind": "scale", "question": "¿Cómo vas?"})
    vote(lan, A, 4)
    vote(lan, B, 2)
    assert loc.get("/assistant/aula/state").json()["poll"]["mean"] == 4.0
    loc.post("/assistant/aula/poll/start", json={"kind": "words", "question": "Una palabra"})
    assert vote(lan, A, "Requisitos, actores").status_code == 200
    assert vote(lan, B, "requisitos").status_code == 200
    assert vote(lan, C, "mierda").status_code == 422
    ws = loc.get("/assistant/aula/state").json()["poll"]["words"]
    assert ws[0] == {"w": "Requisitos", "n": 2} and len(ws) == 2
    loc.post("/assistant/aula/poll/act", json={"action": "hide", "word": "actores"})
    assert [w["w"] for w in loc.get("/assistant/aula/state").json()["poll"]["words"]] == ["Requisitos"]
    r = loc.post("/assistant/aula/poll/start", json={"kind": "choice", "question": "¿Cuál?", "options": ["solo una"]})
    assert r.status_code == 422


def test_lo_que_me_perdi(env, monkeypatch):
    loc, lan = env
    monkeypatch.setattr(lumi_aula, "MISSED_AFTER", 0)
    lumi_live.publish({"who": "Profe", "text": "El actor es quien usa el sistema desde fuera.", "ts": "10:00"})
    lumi_live.publish({"who": "Profe", "text": "Y cada caso de uso describe un objetivo.", "ts": "10:01"})
    assert lan.get("/assistant/live/missed", params={"pin": "4321", "sid": A}).json() == {"moments": []}
    lan.post("/assistant/live/signal", json={"pin": "4321", "sid": A, "lost": True})
    lan.post("/assistant/live/signal", json={"pin": "4321", "sid": A, "lost": True})      # el doble toque no duplica
    st = lan.get("/assistant/live/aula", params={"pin": "4321", "sid": A}).json()
    assert st["missed"] == 1
    ms = lan.get("/assistant/live/missed", params={"pin": "4321", "sid": A}).json()["moments"]
    m = ms[0]
    assert len(m["lines"]) == 2 and {c["term"] for c in m["concepts"]} == {"Actor", "Caso de uso"}
    actor = next(c for c in m["concepts"] if c["term"] == "Actor")
    assert actor["easy"] == "Rol externo que interactúa con el sistema."           # lectura fácil: primera frase
    q = m["quiz"][0]
    assert 0 <= q["answer"] < len(q["options"]) >= 2
    assert lan.get("/assistant/live/missed", params={"pin": "4321", "sid": B}).json() == {"moments": []}   # es solo suyo
    lumi_live.publish({"type": "end", "who": "", "text": "fin", "ts": ""})        # se acaba la emisión: se olvida
    assert not lumi_aula._HIST and not lumi_aula._S["missed"]


def test_cursos_filtran_todo(env, monkeypatch):
    loc, lan = env
    assert lan.get("/assistant/cursos").status_code == 403
    a = loc.post("/assistant/cursos", json={"name": "1º A"}).json()["id"]
    b = loc.post("/assistant/cursos", json={"name": "2º B"}).json()["id"]
    assert loc.post("/assistant/cursos", json={"name": "1º a"}).status_code == 409
    loc.post("/assistant/cursos/assign", json={"session": "s1", "course": a})
    loc.post("/assistant/cursos/assign", json={"session": "s2", "course": b})
    ov = loc.get("/assistant/cursos").json()
    assert ov["active"] is None and {k["name"]: k["classes"] for k in ov["courses"]} == {"1º A": 1, "2º B": 1}
    # sin curso activo: todo
    assert {c["id"] for c in lumi_archive.list_classes()} == {"s1", "s2"}
    assert {q["concept"] for q in lumi_aula.generate(None, {"short": 4}, seed=1)} >= {"Actor", "Latencia"}
    q0 = loc.post("/assistant/aula/sets", json={"kind": "quiz", "title": "General", "questions": [{"type": "tf", "prompt": "x", "answer": True}]}).json()
    # curso 1º A activo
    loc.post("/assistant/cursos/active", json={"id": a})
    assert [c["id"] for c in lumi_archive.list_classes()] == ["s1"]
    assert [c["id"] for c in lumi_archive.list_classes(all_courses=True)] != ["s1"]
    concepts = {q["concept"] for q in lumi_aula.generate(None, {"short": 4}, seed=1)}
    assert "Latencia" not in concepts and "Actor" in concepts                     # el mazo sigue de relleno
    qa = loc.post("/assistant/aula/sets", json={"kind": "quiz", "title": "Del 1º A", "questions": [{"type": "tf", "prompt": "x", "answer": True}]}).json()
    assert qa["course_id"] == a and q0["course_id"] is None
    loc.post("/assistant/cursos/active", json={"id": b})
    titles = {s["title"] for s in loc.get("/assistant/aula/sets").json()["sets"]}
    assert titles == {"General"}                                                  # lo de 1º A no se ve en 2º B
    # la clase que se graba ahora pasa al curso activo, solo si no tenía
    assert loc.post("/assistant/cursos/tag", json={"session": "s3"}).json()["tagged"]
    assert not loc.post("/assistant/cursos/tag", json={"session": "s1"}).json()["tagged"]
    assert lumi_cursos.allowed_sessions() == {"s2", "s3"}
    # analíticas: solo las sesiones del curso
    class _St:
        def recent(self, n):
            return [d for ds in DOCS.values() for d in ds]
    env_store = _St()
    monkeypatch.setattr(lumi_analytics.B, "_store", lambda: env_store)
    monkeypatch.setattr(lumi_analytics.B, "_sync_logs", lambda st: None)
    assert {d["session"] for d in lumi_analytics._docs()} == {"s2"}
    # borrar un curso no borra sus clases ni sus quizzes
    loc.delete(f"/assistant/cursos/{a}")
    assert loc.get("/assistant/cursos").json()["active"]["id"] == b
    loc.post("/assistant/cursos/active", json={"id": None})
    assert {s["title"] for s in loc.get("/assistant/aula/sets").json()["sets"]} == {"General", "Del 1º A"}
