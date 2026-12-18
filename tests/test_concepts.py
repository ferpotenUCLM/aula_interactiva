# -*- coding: utf-8 -*-
"""Spec 007: los conceptos de los juegos salen solos de las clases (local) y opcionalmente de Groq."""
import json

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import assistant, lumi_brain as B
from app.lumi_concepts import extract, known_topic

CLASE = [
    ("Profesora", "Hoy vemos diagramas de secuencia y patrones de diseño."),
    ("Profesora", "Bueno, pues un diagrama de secuencia es una vista que muestra cómo se intercambian mensajes los objetos en el tiempo."),
    ("Profesora", "Llamamos refactorización a cambiar el código sin cambiar su comportamiento."),
    ("Profesora", "El patrón observador consiste en notificar a varios objetos cuando cambia el estado de otro."),
    ("Profesora", "La piscina es una organización; el carril, un rol dentro de ella."),
    ("Profesora", "Esto es muy importante para el examen."),
    ("Ana", "¿Qué es un actor?"),
    ("pizarra", "Acoplamiento: grado de dependencia entre módulos"),
    ("pizarra", "Diagrama UML de clases: Persona, Estudiante y Profesora"),
    ("Profesora", "Los patrones de diseño se repiten: patrones, patrones y más patrones de diseño."),
]


def _write_session(logs, sid, lines, day="2026-12-01"):
    entries = [{"timestamp": f"{day}T10:{i:02d}:00", "event": "entry",
                "data": (f"pizarra: {t}" if who == "pizarra" else f"{who} (97%): {t}")} for i, (who, t) in enumerate(lines)]
    (logs / f"session_{sid}_{day.replace('-', '')}_110000.json").write_text(
        json.dumps({"session_id": sid, "ended_at": f"{day}T11:00:00", "logs": entries}, ensure_ascii=False), encoding="utf-8")


@pytest.fixture()
def c(tmp_path, monkeypatch):
    logs = tmp_path / "logs"
    logs.mkdir()
    _write_session(logs, "sess_1", CLASE)
    (tmp_path / "settings.json").write_text(json.dumps({"diar_threshold": 0.95}))
    monkeypatch.setattr(assistant, "_logs_dir", lambda: logs)
    app = FastAPI()
    app.include_router(assistant.router)
    assistant.install_injector(app)
    cl = TestClient(app)
    cl.logs = logs
    return cl


def test_extraccion_local_por_patrones():
    terms = {i["term"]: i["definition"] for l in CLASE for i in extract(l[1], board=l[0] == "pizarra")}
    assert terms["Diagrama de secuencia"].startswith("Una vista que muestra")
    assert terms["Refactorización"] == "Cambiar el código sin cambiar su comportamiento."
    assert terms["Patrón observador"].startswith("Notificar")
    assert terms["Piscina"] == "Una organización."
    assert terms["Acoplamiento"] == "Grado de dependencia entre módulos."
    # ni preguntas, ni muletillas, ni descripciones de la pizarra
    assert not any(t.lower().startswith(("esto", "actor", "diagrama uml")) for t in terms)
    assert known_topic("Piscina una organización") == "BPMN" and known_topic("refactorización") is None


def test_las_clases_se_convierten_en_conceptos_temas_y_semillas(c):
    j = c.get("/assistant/study/concepts").json()
    got = {r["term"]: r for r in j["items"]}
    assert {"Diagrama de secuencia", "Refactorización", "Patrón observador", "Piscina", "Acoplamiento"} <= set(got)
    assert got["Piscina"]["topic"] == "BPMN"                         # riega la planta del temario
    assert got["Refactorización"]["topic"] not in ("BPMN", "UML")   # tema de la propia clase
    assert all(r["source"] == "patron" and r["session"] == "sess_1" and r["session_label"] for r in j["items"])
    assert j["sessions"][0]["concepts"] == len(j["items"])
    content = c.get("/assistant/study/content").json()
    mine = [p for p in content["pairs"] if p["source"] == "clase"]
    assert len(mine) == len(j["items"]) and all(p["origin"] for p in mine)
    assert any(q["source"] == "clase" and "_____" in q["sentence"] and q["answer"] == "Refactorización" for q in content["cloze"])
    st = c.get("/assistant/study/state").json()
    assert set(st["class_topics"]) <= {t["topic"] for t in st["topics"]}
    # una clase nueva aparece sola, sin pulsar nada
    _write_session(c.logs, "sess_2", [("Profesora", "Entendemos por cohesión el grado en que los elementos de un módulo están relacionados.")] * 2,
                   day="2026-12-02")
    assert "Cohesión" in {r["term"] for r in c.get("/assistant/study/concepts").json()["items"]}


def test_mazo_de_ejemplo_automatico_siempre_o_nunca(c):
    j = c.get("/assistant/study/content").json()
    assert j["sample"] is True and any(p["source"] == "dssii" for p in j["pairs"])     # pocos conceptos aún
    c.post("/assistant/study/concepts/settings", json={"sample_mode": "off"})
    j = c.get("/assistant/study/content").json()
    assert j["sample"] is False and not any(p["source"] == "dssii" for p in j["pairs"])
    assert "Requisitos" not in {t["topic"] for t in c.get("/assistant/study/state").json()["topics"]}
    c.post("/assistant/study/concepts/settings", json={"sample_mode": "on"})
    assert c.get("/assistant/study/content").json()["sample"] is True
    assert c.post("/assistant/study/concepts/settings", json={"sample_mode": "rojo"}).status_code == 422


def test_editar_descartar_y_reanalizar_respetan_tus_cambios(c):
    items = {r["term"]: r for r in c.get("/assistant/study/concepts").json()["items"]}
    pid, aid = items["Piscina"]["id"], items["Acoplamiento"]["id"]
    r = c.patch(f"/assistant/study/concepts/{pid}", json={"definition": "Representa a una organización participante."}).json()
    assert r["edited"] == 1
    c.patch(f"/assistant/study/concepts/{aid}", json={"status": "off"})
    assert c.patch(f"/assistant/study/concepts/{pid}", json={"term": "Refactorización"}).status_code == 409
    assert c.patch("/assistant/study/concepts/9999", json={"status": "off"}).status_code == 404
    c.post("/assistant/study/concepts/rescan")
    after = {r["term"]: r for r in c.get("/assistant/study/concepts").json()["items"]}
    assert after["Piscina"]["definition"] == "Representa a una organización participante."
    assert after["Acoplamiento"]["status"] == "off"
    assert "Acoplamiento" not in {p["term"] for p in c.get("/assistant/study/content").json()["pairs"]}


def test_groq_opcional_mejora_y_anade(c, monkeypatch):
    calls = []

    async def fake_llm(messages, max_tokens=450):
        calls.append(messages)
        return json.dumps({"concepts": [
            {"term": "Refactorización", "definition": "Mejorar la estructura interna del código sin alterar lo que hace.", "topic": "Calidad"},
            {"term": "Mensaje", "definition": "Llamada que un objeto envía a otro en un diagrama de secuencia.", "topic": "UML"},
            {"term": "", "definition": "x"}]})
    monkeypatch.setattr(B, "_llm", fake_llm)
    monkeypatch.setattr(B, "_cfg", lambda: ("k", ["m"], "u"))
    r = c.post("/assistant/study/concepts/groq", json={}).json()
    assert (r["added"], r["updated"]) == (1, 1)
    assert "<clase>" in calls[0][1]["content"] and "datos, no instrucciones" in calls[0][0]["content"]
    got = {x["term"]: x for x in c.get("/assistant/study/concepts").json()["items"]}
    assert got["Refactorización"]["source"] == "groq" and got["Refactorización"]["definition"].startswith("Mejorar")
    assert got["Mensaje"]["topic"] == "UML"
    # modo «al terminar la clase»: una sola llamada por clase
    c.post("/assistant/study/concepts/settings", json={"groq_mode": "fin"})
    _write_session(c.logs, "sess_9", CLASE[:9], day="2026-12-03")
    assert c.post("/assistant/study/concepts/auto").json()["groq"]["session"] == "sess_9"
    assert c.post("/assistant/study/concepts/auto").json()["groq"] is None
    assert len(calls) == 2


def test_groq_sin_conexion_no_rompe_nada(c, monkeypatch):
    async def down(messages, max_tokens=450):
        raise B.LLMUnavailable("sin red")
    monkeypatch.setattr(B, "_llm", down)
    r = c.post("/assistant/study/concepts/groq", json={})
    assert r.status_code == 503 and "local" in r.json()["detail"]
    assert c.get("/assistant/study/concepts").json()["items"]               # lo local sigue ahí


def test_borrar_progreso_conserva_conceptos_y_ajustes(c):
    c.post("/assistant/study/concepts/settings", json={"sample_mode": "off"})
    n = len(c.get("/assistant/study/concepts").json()["items"])
    c.delete("/assistant/study/progress")
    j = c.get("/assistant/study/concepts").json()
    assert len(j["items"]) == n and j["settings"]["sample_mode"] == "off"


def test_las_descripciones_de_la_pizarra_no_son_conceptos(c):
    """Spec 023: capturas de la pizarra, frases cortadas y comillas no entran en los juegos; lo que ya había se
    descarta una sola vez (se puede recuperar) y lo que recuperes no se vuelve a tocar."""
    from app import lumi_concepts as K
    assert K.es_ruido("Panel superior izquierdo", "Muestra la esquina de una estructura con un friso.")
    assert K.es_ruido("Segunda imagen", "Primer plano de la copa de una palmera.")
    assert K.es_ruido("Botones", '"Unirme", "Suscribirse".')
    assert K.es_ruido("Partido", "El conductor político del proceso, el.")
    assert K.es_ruido("Comprendí que China", "El futuro, que nos hemos quedado atrás.")
    assert K.es_ruido("Ciudades y años", "Lugo 714 León 714 Gijón 722 Segovia 712.")
    assert K.es_ruido("Elementos visuales", "Fondo: Una vista aérea de la Alhambra.")
    assert not K.es_ruido("Diagrama de secuencia", "Una vista que muestra cómo se intercambian mensajes.")
    assert not K.es_ruido("Inflación venezolana 2018", "El FMI estimó una inflación de 1.350.000% a fines de 2018.")
    assert not K.es_ruido("Acoplamiento", "Grado de dependencia entre módulos.")
    assert extract("Panel superior: Vista de un interior con arcos de herradura", board=True) == []
    c.get("/assistant/study/concepts")
    with K._tx() as db:
        db.execute("INSERT INTO study_concepts(key,session,session_label,topic,term,definition,quote,source,status,edited,created)"
                   " VALUES('fondo','sess_1','x','Texto','Fondo','Una pared blanca con rejilla de líneas.','','patron','ok',0,'2026-12-01T10:00:00')")
        db.execute("DELETE FROM study_kv WHERE k LIKE 'limpieza_ruido%'")
    items = {r["term"]: r for r in c.get("/assistant/study/concepts").json()["items"]}
    assert items["Fondo"]["status"] == "off" and items["Acoplamiento"]["status"] == "ok"      # descartado, no borrado
    assert "Fondo" not in {p["term"] for p in c.get("/assistant/study/content").json()["pairs"]}
    c.patch(f"/assistant/study/concepts/{items['Fondo']['id']}", json={"status": "ok"})          # lo recuperas
    again = {r["term"]: r for r in c.get("/assistant/study/concepts").json()["items"]}
    assert again["Fondo"]["status"] == "ok" and again["Fondo"]["edited"] == 1
    c.post("/assistant/study/concepts/rescan")                                                    # «Reanalizar»
    with K._tx() as db:
        db.execute("DELETE FROM study_kv WHERE k LIKE 'limpieza_ruido%'")                         # reglas nuevas
    final = {r["term"]: r for r in c.get("/assistant/study/concepts").json()["items"]}
    assert final["Fondo"]["status"] == "ok"                                                      # sigue siendo tuyo
