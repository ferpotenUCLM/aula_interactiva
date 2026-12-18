# -*- coding: utf-8 -*-
"""Spec 010 — Aula participativa: Aula Quiz, exámenes, termómetro de dudas, preguntas anónimas y perfil."""
import json
import time

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import assistant, lumi_archive, lumi_aula, lumi_live, lumi_share, lumi_study

LAN = ("192.168.1.50", 40000)
SID_A, SID_B, SID_C = "alumnoAAAA1", "alumnoBBBB2", "alumnoCCCC3"
CONTENT = {"pairs": [
    {"term": "GATT", "definition": "Perfil de atributos genéricos de Bluetooth.", "topic": "Redes", "source": "clase"},
    {"term": "Caso de uso", "definition": "Descripción de cómo un actor usa el sistema.", "topic": "Requisitos", "source": "clase"},
    {"term": "Actor", "definition": "Rol externo que interactúa con el sistema.", "topic": "Requisitos", "source": "clase"},
    {"term": "Requisito", "definition": "Condición que el sistema debe cumplir.", "topic": "Requisitos", "source": "mazo"},
    {"term": "Latencia", "definition": "Tiempo que tarda un dato en llegar a su destino.", "topic": "Redes", "source": "ejemplo"},
], "cloze": [{"sentence": "El _____ es un rol externo que usa el sistema.", "answer": "Actor", "topic": "Requisitos", "source": "clase"}],
    "topics": ["Redes", "Requisitos"], "class_concepts": 3}


@pytest.fixture()
def env(tmp_path, monkeypatch):
    logs = tmp_path / "logs"
    logs.mkdir()
    monkeypatch.setattr(assistant, "_logs_dir", lambda: logs)
    monkeypatch.setenv("AULA_LIVE", "1")
    monkeypatch.setenv("AULA_LIVE_PIN", "4321")
    monkeypatch.setitem(lumi_live._state, "on", None)
    monkeypatch.setattr(lumi_study, "content", lambda topic=None: CONTENT)
    lumi_live._fails.clear()
    lumi_aula._S.update(quiz=None, exam=None, lost={}, questions=[], qseq=0, asked={}, marks=[], last_alert=0.0)
    lumi_aula._S.pop("pending_mark", None)
    app = FastAPI()
    app.include_router(assistant.router)
    app.include_router(lumi_aula.page_router)
    lumi_share.install_guard(app)
    return TestClient(app), TestClient(app, client=LAN)


def test_generar_preguntas_de_las_clases(env):
    qs = lumi_aula.generate(None, {"mcq": 3, "tf": 1, "cloze": 1, "short": 1, "explain": 1}, seed=3)
    tipos = [q["type"] for q in qs]
    assert {"mcq", "tf", "cloze", "short", "explain"} <= set(tipos)
    for q in qs:
        if q["type"] == "mcq":
            assert len(set(q["options"])) == len(q["options"]) >= 2 and 0 <= q["answer"] < len(q["options"])
    # primero los conceptos de clase
    assert qs[0]["concept"] in {"GATT", "Caso de uso", "Actor"}


def test_corregir_texto_tolera_tildes_y_erratas():
    assert lumi_aula.text_ok("  CASO de úso ", "Caso de uso")
    assert lumi_aula.text_ok("latensia", "Latencia")
    assert not lumi_aula.text_ok("router", "Latencia")
    assert lumi_aula.grade({"type": "explain", "answer": "x"}, "algo") is None


def test_rutas_del_alumno_publicas_y_del_profesor_privadas(env):
    _, lan = env
    assert lan.get("/assistant/aula/state").status_code == 403
    assert lan.get("/alumno-aula.js").status_code == 200
    assert lan.get("/assistant/live/aula", params={"pin": "0000", "sid": SID_A}).status_code == 401
    assert lan.get("/assistant/live/aula", params={"pin": "4321", "sid": SID_A}).status_code == 200
    for p in ("/assistant/live/aula", "/assistant/live/exam", "/alumno-aula.css"):
        assert p in lumi_share.PUBLIC_PATHS
    for p in ("/assistant/live/signal", "/assistant/live/ask", "/assistant/live/exam/submit", "/assistant/live/aula/join"):
        assert p in lumi_share.PUBLIC_POST
    # con el filtro de spec 008 puesto: el alumno puede enviar, pero no crear quizzes
    assert lan.post("/assistant/live/signal", json={"pin": "4321", "sid": SID_A, "lost": True}).status_code == 200
    assert lan.post("/assistant/aula/quiz/start", json={"questions": []}).status_code == 403
    assert lan.get("/assistant/live/signal").status_code == 403
    page = lan.get("/assistant/live", params={"pin": "4321"}).text
    assert "/alumno-aula.js" in page and "AulaAlumno.event" in page


def test_quiz_completo_con_tiempo_extra_y_repaso(env):
    loc, lan = env
    qs = [{"type": "mcq", "prompt": "¿Qué es GATT?", "options": ["Perfil BLE", "Un cable"], "answer": 0, "concept": "GATT", "topic": "Redes"},
          {"type": "tf", "prompt": "Un actor es interno", "answer": False, "concept": "Actor", "topic": "Requisitos"},
          {"type": "short", "prompt": "no vale en el quiz", "answer": "x"}]
    r = loc.post("/assistant/aula/quiz/start", json={"title": "Prueba", "questions": qs, "time": 10})
    assert r.status_code == 200 and r.json()["total"] == 2 and r.json()["phase"] == "lobby"
    for sid, nick, f in ((SID_A, "Ana", 1), (SID_B, "Ana", 2), (SID_C, "mierda", 1)):
        j = lan.post("/assistant/live/aula/join", json={"pin": "4321", "sid": sid, "nick": nick, "factor": f}).json()
        assert j["ok"]
    nicks = loc.get("/assistant/aula/state").json()["quiz"]["nicks"]
    assert "Ana" in nicks and "Ana 2" in nicks and not any("mierda" in n for n in nicks)
    loc.post("/assistant/aula/quiz/act", json={"action": "next"})
    st = lan.get("/assistant/live/aula", params={"pin": "4321", "sid": SID_A}).json()["quiz"]
    assert st["phase"] == "question" and "right" not in st and "answer" not in json.dumps(st["question"])
    # A acierta rápido; B (doble tiempo) acierta tarde para su reloj pero dentro de SU plazo
    z = lumi_aula._S["quiz"]
    lan.post("/assistant/live/aula/answer", json={"pin": "4321", "sid": SID_A, "q": "q1", "choice": 0})
    z["t0"] -= 15                                          # pasan 15 s: fuera del tiempo normal, dentro del doble
    assert lan.post("/assistant/live/aula/answer", json={"pin": "4321", "sid": SID_B, "q": "q1", "choice": 0}).status_code == 200
    assert lan.post("/assistant/live/aula/answer", json={"pin": "4321", "sid": SID_C, "q": "q1", "choice": 1}).status_code == 409
    a, b = z["answers"]["q1"][SID_A], z["answers"]["q1"][SID_B]
    assert a["ok"] and b["ok"] and b["points"] >= 500 and a["points"] > b["points"]
    v = loc.post("/assistant/aula/quiz/act", json={"action": "reveal"}).json()
    assert v["right"] == 0 and v["dist"] == [2, 0]
    loc.post("/assistant/aula/quiz/act", json={"action": "next"})
    for sid in (SID_A, SID_B, SID_C):                       # todos fallan el verdadero/falso
        lan.post("/assistant/live/aula/answer", json={"pin": "4321", "sid": sid, "q": "q2", "choice": 0})
    assert loc.get("/assistant/aula/state").json()["quiz"]["phase"] == "reveal"   # todos respondieron
    fin = loc.post("/assistant/aula/quiz/act", json={"action": "next"}).json()
    assert fin["phase"] == "podium" and fin["podium"][0]["nick"] == "Ana"
    assert [w["concept"] for w in fin["summary"]["weak"]] == ["Actor"] and fin["summary"]["reminders"] == 1
    with lumi_study._tx() as c:
        notes = [r[0] for r in c.execute("SELECT note FROM study_reminders")]
    assert any("Actor" in n for n in notes)
    me = lan.get("/assistant/live/aula", params={"pin": "4321", "sid": SID_B}).json()["quiz"]
    assert me["podium"] and me["me"]["rank"] == 2


def test_eventos_de_control_no_son_subtitulos(env):
    loc, _ = env
    lumi_live._backlog.clear()
    loc.post("/assistant/aula/quiz/start", json={"questions": [{"type": "tf", "prompt": "x", "answer": True}]})
    assert not lumi_live._backlog                           # el aviso no queda en el historial
    import importlib.util
    from pathlib import Path
    src = (Path(lumi_aula.__file__).parent.parent / "scripts" / "ble" / "emisor_ble.py").read_text(encoding="utf-8")
    assert 'ev.get("type") != "end"' in src                 # el emisor Bluetooth los ignora


def test_dudas_anonimas_termometro_y_marca(env):
    loc, lan = env
    for sid in (SID_A, SID_B):
        assert lan.post("/assistant/live/signal", json={"pin": "4321", "sid": sid, "lost": True}).status_code == 200
    st = loc.get("/assistant/aula/state").json()
    assert st["lost"] == 2 and st["mark"]["lost"] == 2
    assert loc.get("/assistant/aula/state").json()["mark"] is None          # la marca se entrega una vez
    lan.post("/assistant/live/signal", json={"pin": "4321", "sid": SID_A, "lost": False})
    assert loc.get("/assistant/aula/state").json()["lost"] == 1
    lumi_aula._S["lost"][SID_B] -= lumi_aula.LOST_TTL + 5                    # caduca
    assert loc.get("/assistant/aula/state").json()["lost"] == 0


def test_preguntas_anonimas(env):
    loc, lan = env
    r = lan.post("/assistant/live/ask", json={"pin": "4321", "sid": SID_A, "text": "¿Me lo repites? escribidme a ana@x.com"})
    assert r.status_code == 200
    assert lan.post("/assistant/live/ask", json={"pin": "4321", "sid": SID_A, "text": "otra"}).status_code == 429
    st = loc.get("/assistant/aula/state").json()
    q = st["questions"][0]
    assert "[correo]" in q["text"] and "sid" not in q
    loc.post(f"/assistant/aula/questions/{q['id']}", json={"status": "projected"})
    me = lan.get("/assistant/live/aula", params={"pin": "4321", "sid": SID_B}).json()
    assert me["projected"].startswith("¿Me lo repites") and me["my_questions"] == []
    mine = lan.get("/assistant/live/aula", params={"pin": "4321", "sid": SID_A}).json()["my_questions"]
    assert len(mine) == 1


def _exam(loc, mode, archive=False):
    qs = [{"type": "mcq", "prompt": "¿GATT?", "options": ["Perfil", "Cable"], "answer": 0, "hint": "Bluetooth"},
          {"type": "tf", "prompt": "Actor es interno", "answer": False},
          {"type": "short", "prompt": "Rol externo", "answer": "Actor", "accept": ["usuario"]},
          {"type": "explain", "prompt": "Explica requisito", "answer": "Condición a cumplir"}]
    r = loc.post("/assistant/aula/sets", json={"kind": "exam", "title": "Tema 1", "questions": qs, "mode": mode, "minutes": 10, "archive": archive})
    assert r.status_code == 200, r.text
    return r.json()["id"]


def test_examen_practica_y_evaluacion(env):
    loc, lan = env
    pid = _exam(loc, "practica")
    assert lan.get("/assistant/live/exam", params={"pin": "4321"}).status_code == 404
    loc.post("/assistant/aula/exam/open", json={"set_id": pid})
    ex = lan.get("/assistant/live/exam", params={"pin": "4321"}).json()
    assert "answer" not in json.dumps(ex["questions"]) and ex["questions"][0]["hint"] == "Bluetooth"
    chk = lan.post("/assistant/live/exam/check", json={"pin": "4321", "sid": SID_A, "q": "q3", "answer": "USUARIO"}).json()
    assert chk["ok"] is True
    eid = _exam(loc, "evaluacion")
    loc.post("/assistant/aula/exam/open", json={"set_id": eid})
    ex = lan.get("/assistant/live/exam", params={"pin": "4321"}).json()
    assert "hint" not in json.dumps(ex["questions"])
    assert lan.post("/assistant/live/exam/check", json={"pin": "4321", "sid": SID_A, "q": "q1", "answer": 0}).status_code == 403
    body = {"pin": "4321", "sid": SID_A, "answers": {"q1": 0, "q2": True, "q3": "actor", "q4": "algo"}, "factor": 2}
    assert lan.post("/assistant/live/exam/submit", json=body).status_code == 422             # falta el nombre
    r = lan.post("/assistant/live/exam/submit", json={**body, "name": "Ana"}).json()
    assert r["points"] == 2 and r["total"] == 4 and r["pending"] == 1
    assert lan.post("/assistant/live/exam/submit", json={**body, "name": "Ana"}).status_code == 409
    res = loc.get(f"/assistant/aula/sets/{eid}/results").json()
    sub = res["submissions"][0]
    assert sub["name"] == "Ana" and sub["factor"] == 2 and sub["pending"] == 1
    loc.post(f"/assistant/aula/submissions/{sub['id']}/grade", json={"q": "q4", "ok": True})
    assert loc.get(f"/assistant/aula/sets/{eid}/results").json()["submissions"][0]["points"] == 3
    assert lan.get(f"/assistant/aula/sets/{eid}/results").status_code == 403
    html = loc.get(f"/assistant/aula/sets/{eid}/print", params={"big": 1, "easy": 1}).text
    assert "17pt" in html and "Lee despacio" in html and "SOLUCIONES" not in html
    assert "✔ Actor" in loc.get(f"/assistant/aula/sets/{eid}/print", params={"key": 1}).text


def test_examen_en_el_archivo(env, tmp_path):
    loc, _ = env
    _exam(loc, "practica", archive=True)
    _exam(loc, "practica", archive=False)
    an = lumi_archive.Anonymizer([], False)
    ex = lumi_archive._exams(an)
    assert len(ex) == 1 and ex[0]["questions"][2]["accept"] == ["usuario"]
    assert "perfil.js" in lumi_archive.FILES_STATIC and "examenes.js" in lumi_archive.FILES_STATIC
