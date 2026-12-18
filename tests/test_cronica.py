# -*- coding: utf-8 -*-
"""Spec 016 — Crónica del curso: línea temporal con giros, mapa temporal, definiciones que cambian,
«¿cuándo dijimos…?», agenda y comprensión. Incluye un curso sintético anotado a mano para evaluar (sección 9)."""
from datetime import date

import pytest

from app import lumi_archive, lumi_cronica as K, lumi_ml as M, lumi_study
from tests.test_cursos_encuestas import A, B, C, env  # noqa: F401


def _s(sid, day, lines):
    return [{"session": sid, "ts": f"2026-12-{day:02d}T10:{i:02d}:00", "who": "Profe", "kind": "audio", "text": t}
            for i, t in enumerate(lines)]


# Curso sintético: 3 clases de requisitos → 3 de redes (giro en la 3) → vuelta a requisitos (giro en la 6).
COURSE = {
    "c1": _s("c1", 1, ["Hoy empezamos con requisitos.", "Un actor es un rol externo que interactúa con el sistema.",
                       "Cada caso de uso describe lo que hace un actor con el sistema.", "El actor inicia el caso de uso."]),
    "c2": _s("c2", 3, ["Seguimos con el caso de uso y sus actores.", "El examen parcial será el 15 de diciembre.",
                       "Un caso de uso tiene un flujo principal y flujos alternativos.", "Cada actor tiene objetivos."]),
    "c3": _s("c3", 8, ["Repasamos el caso de uso de iniciar sesión.", "El actor principal es el usuario.",
                       "La entrega de la práctica es el jueves que viene.", "Más casos de uso con actores secundarios."]),
    "c4": _s("c4", 10, ["Cambiamos de bloque: redes.", "La latencia es el tiempo que tarda un dato en llegar.",
                        "Medimos la latencia con ping.", "Una red con mucha latencia va lenta."]),
    "c5": _s("c5", 15, ["Más sobre latencia y ancho de banda.", "Ojo: el examen se retrasa al 22 de diciembre.",
                        "La latencia alta molesta en videollamadas.", "El ancho de banda no es la latencia."]),
    "c6": _s("c6", 17, ["Latencia en redes móviles.", "La latencia en 5G es menor.", "Ancho de banda y latencia otra vez.",
                        "Cerramos el bloque de redes y latencia."]),
    "c7": _s("c7", 22, ["Volvemos a requisitos.", "El actor es la persona que escribe las pruebas automáticas del equipo de calidad.",
                        "Cada caso de uso necesita un actor.", "Revisad el caso de uso del examen."]),
}
GOLD = {"shifts": [3, 6], "queries": [
    {"q": "¿Cuándo hablamos por primera vez de latencia?", "relevant": [d["text"] for s in ("c4", "c5", "c6") for d in COURSE[s] if "atencia" in d["text"]]},
    {"q": "ancho de banda", "relevant": [d["text"] for s in ("c5", "c6") for d in COURSE[s] if "ancho de banda" in d["text"].lower()]},
]}


@pytest.fixture()
def course(env, monkeypatch):
    monkeypatch.setattr(lumi_archive, "_sessions", lambda: COURSE)
    return env


def test_jensen_shannon_y_giros():
    assert M.js_divergence({"a": 3}, {"a": 1}) == 0 and M.js_divergence({"a": 1}, {"b": 1}) == 1
    cps = M.change_points([{"a": 5}, {"a": 4}, {"a": 6}, {"b": 5}, {"b": 4}])
    assert [c["shift"] for c in cps] == [False, False, False, True, False]
    assert M.recall_at_k(["x", "y", "z"], {"y"}, 1) == 0 and M.mrr(["x", "y"], {"y"}) == .5


def test_linea_temporal(course):
    loc, lan = course
    r = loc.get("/assistant/cronica/linea").json()
    ses = r["sessions"]
    assert [s["label"] for s in ses][:2] == ["1 dic 2026", "3 dic 2026"]
    assert [i for i, s in enumerate(ses) if s["shift"]] == [3, 6]
    assert "Latencia" in ses[3]["in"] and {"aparece"} == {e["kind"] for e in ses[3]["events"] if e["term"] == "Latencia"}
    assert any(e["kind"] == "vuelve" and e["term"] == "Actor" for e in ses[6]["events"])
    assert any(e["kind"] == "desaparece" and e["term"] == "Actor" for e in ses[3]["events"])
    assert lan.get("/assistant/cronica/linea").status_code == 403


def test_mapa_temporal_con_evidencias_y_definiciones(course):
    loc, lan = course
    r = loc.get("/assistant/cronica/mapa").json()
    terms = {n["id"]: n["term"] for n in r["nodes"]}
    e = next(e for e in r["edges"] if {terms[e["a"]], terms[e["b"]]} == {"Actor", "Caso de uso"})
    assert e["first"] == 0 and e["last"] == 6 and e["evidence"][0]["label"] == "1 dic 2026"
    lat = next(n for n in r["nodes"] if n["term"] == "Latencia")
    assert (lat["first"], lat["last"], lat["sessions"]) == (3, 5, 3)
    d = r["definitions"]
    assert [x["term"] for x in d] == ["Actor"] and d[0]["a"]["label"] == "1 dic 2026" and d[0]["b"]["label"] == "22 dic 2026"


def test_cuando_dijimos(course):
    loc, lan = course
    r = loc.get("/assistant/cronica/buscar", params={"q": "¿Cuándo hablamos por primera vez de latencia?"}).json()
    assert r["mode"] == "primera" and r["terms"] == ["latencia"]
    assert r["first"]["label"] == "10 dic 2026" and r["first"]["text"] == "La latencia es el tiempo que tarda un dato en llegar."
    assert "10 dic 2026" in r["answer"] and "3 clases" in r["answer"]
    r = loc.get("/assistant/cronica/buscar", params={"q": "¿qué se habló antes de la latencia?"}).json()
    assert r["mode"] == "antes" and r["before"]["previous_class"] == "8 dic 2026" and "Caso de uso" in r["before"]["topics"]
    r = loc.get("/assistant/cronica/buscar", params={"q": "fotosíntesis"}).json()
    assert r["count"] == 0 and "No encuentro" in r["answer"]


def test_agenda_de_fechas(course):
    a = K.agenda(today=date(2026, 12, 16))
    ex = [i for i in a["items"] if i["kind"] == "examen"]
    assert [i["date"] for i in ex] == ["2026-12-15", "2026-12-22"]
    assert ex[0].get("superseded") and ex[1]["replaces"] == {"date": "2026-12-15", "label": "3 dic 2026"} and ex[1]["upcoming"]
    ent = next(i for i in a["items"] if i["kind"] == "entrega")
    assert ent["date"] == "2026-12-10" and ent["when"] == "el jueves que viene"     # dicho el martes 8 → jueves 10
    assert K._resolve("el dia 3", date(2026, 12, 20))[0] == date(2027, 1, 3)
    assert K._resolve("dentro de dos semanas", date(2026, 12, 1)) == (date(2026, 12, 15), "dentro de dos semanas", True)
    assert K._resolve("por la manana repasamos", date(2026, 12, 1))[0] is None


def test_comprension_y_registro_de_encuestas(course):
    loc, lan = course
    loc.delete("/assistant/aprendizaje")
    with lumi_study._tx() as c:
        for day, ok in (("2026-12-01", (0, 0, 1)), ("2026-12-08", (1, 1, 1))):
            for sid, v in zip((A, B, C), ok):
                c.execute("INSERT INTO aula_responses(ts,source,sid,item,prompt,concept,topic,correct) VALUES(?,?,?,?,?,?,?,?)",
                          (day + "T10:00:00", "quiz", sid, "i1", "¿Actor?", "Actor", "T", v))
    for q, votes in (("¿Habéis entendido «Actor»?", (1, 1, 0)), ("¿Habéis entendido «Actor»? ", (0, 0, 0))):
        loc.post("/assistant/aula/poll/start", json={"kind": "yn", "question": q})
        for sid, v in zip((A, B, C), votes):
            lan.post("/assistant/live/poll/vote", json={"pin": "4321", "sid": sid, "value": v})
        loc.post("/assistant/aula/poll/act", json={"action": "close"})
        loc.post("/assistant/aula/poll/act", json={"action": "end"})
    r = loc.get("/assistant/cronica/comprension").json()
    s = r["concepts"][0]
    assert s["concept"] == "Actor" and [p["accuracy"] for p in s["points"]] == [.33, 1.0] and s["trend"] > 0
    assert [p["yes"] for p in r["polls"][0]["points"]] == [33, 100]
    loc.delete("/assistant/aprendizaje")
    with lumi_study._tx() as c:
        c.execute("DELETE FROM aula_poll_log")


def test_evaluacion_con_curso_anotado(course):
    res = K.evaluate(GOLD)
    assert res["shifts"] == {"precision": 1.0, "recall": 1.0, "f1": 1.0}
    assert res["search"]["recall@5"] >= .8 and res["search"]["mrr"] == 1.0 and res["search"]["precision"] >= .8


def test_curso_de_ejemplo_no_toca_tus_datos(env):
    loc, lan = env
    r = loc.get("/assistant/cronica/linea", params={"demo": 1}).json()
    assert len(r["sessions"]) == 7 and r["shifts"] >= 1
    a = loc.get("/assistant/cronica/agenda", params={"demo": 1}).json()
    ex = [i for i in a["items"] if i["kind"] == "examen"]
    assert ex[-1]["replaces"]["date"] == "2026-10-30" and ex[-1]["date"] == "2026-11-06"
    assert loc.get("/assistant/cronica/comprension", params={"demo": 1}).json()["concepts"]
    assert len(loc.get("/assistant/cronica/linea").json()["sessions"]) == 2          # sin demo: las clases reales
