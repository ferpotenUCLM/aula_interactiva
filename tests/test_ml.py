# -*- coding: utf-8 -*-
"""Spec 012 — Lumi más lista en local: TextRank, YAKE, BKT, Rasch, FSRS, quiz adaptativo y detector de jerga."""
import pytest

from app import lumi_jerga, lumi_learn, lumi_ml as M
from tests.test_cursos_encuestas import A, B, C, env  # noqa: F401  (fixture compartida)

CLASE = [
    "Hoy vemos el protocolo GATT de Bluetooth. El protocolo GATT organiza los datos en servicios y características.",
    "Un servicio agrupa varias características relacionadas. Cada característica del protocolo GATT tiene un valor.",
    "Por cierto, mañana hace buen tiempo y podemos salir al patio un rato después.",
    "Las características pueden notificar cambios al cliente cuando el valor cambia en el servidor GATT.",
]


def test_textrank_elige_frases_centrales():
    s = M.textrank(CLASE, 2)
    assert 1 <= len(s) <= 2 and all("GATT" in x or "caracter" in x for x in s)
    assert not any("patio" in x for x in s)
    assert M.textrank([]) == []


def test_yake_palabras_clave_y_expresiones():
    kw = [k.lower() for k in M.yake(CLASE, 6)]
    assert any("gatt" in k for k in kw[:3])
    assert "patio" not in kw[:3]
    kw2 = [k.lower() for k in M.yake(["Un caso de uso describe al actor. El caso de uso tiene pasos. Cada caso de uso tiene un actor principal."], 5)]
    assert "caso de uso" in kw2


def test_bkt_sube_con_aciertos_y_baja_con_fallos():
    assert M.bkt([True, True, True]) > .8 > M.bkt([True]) > M.bkt([])
    assert M.bkt([False, False, False]) < .3
    m = M.mastery([{"sid": s, "concept": "Actor", "correct": True, "ts": str(i)} for i, s in enumerate("abc")] +
                  [{"sid": s, "concept": "GATT", "correct": False, "ts": str(i)} for i, s in enumerate("abc")])
    assert [x["concept"] for x in m] == ["GATT", "Actor"] and m[0]["level"] == "flojo"


def test_rasch_ordena_dificultad_y_avisa():
    rs = []
    for k in range(10):                      # 10 alumnos: «facil» la aciertan todos, «dificil» casi nadie
        sid = f"s{k}"
        rs += [{"sid": sid, "item": "facil", "correct": True}, {"sid": sid, "item": "dificil", "correct": k == 0},
               {"sid": sid, "item": "media", "correct": k % 2 == 0}]
    rep = {r["item"]: r for r in M.item_report(rs)}
    assert rep["dificil"]["difficulty"] > rep["media"]["difficulty"] > rep["facil"]["difficulty"]
    assert "demasiado fácil" in rep["facil"]["flags"] and "casi nadie la acierta" in rep["dificil"]["flags"]


def test_fsrs_intervalos_crecen_y_olvido_reinicia():
    s = M.fsrs_review(None, M.GOOD, 0)
    assert M.next_interval(s["stability"]) in (3, 4, 5)
    s2 = M.fsrs_review(s, M.GOOD, 4)
    assert s2["stability"] > s["stability"] * 2
    s3 = M.fsrs_review(s2, M.AGAIN, 40)
    assert s3["stability"] < s2["stability"]
    assert abs(M.retrievability(10, 10) - .9) < 1e-9
    assert M.calibrate([]) == 1.0
    log = [{"elapsed": 10, "stability": 10, "recalled": i % 2 == 0} for i in range(60)]     # recuerda solo el 50 %
    assert M.calibrate(log) < 1.0                                                             # memoria más débil que la media
    assert M.from_sm2(2.5, 6)["stability"] == 6


def test_respuestas_del_quiz_alimentan_el_dominio_y_el_quiz_adaptativo(env):
    loc, lan = env
    loc.delete("/assistant/aprendizaje")
    qs = [{"type": "tf", "prompt": f"¿{c} es correcto?", "answer": True, "concept": c} for c in ("Actor", "Actor", "Latencia", "Latencia")]
    r = loc.post("/assistant/aula/quiz/start", json={"questions": qs, "time": 10, "adaptive": True, "count": 3})
    assert r.status_code == 200 and r.json()["total"] == 3
    for sid in (A, B, C):
        lan.post("/assistant/live/aula/join", json={"pin": "4321", "sid": sid, "nick": sid[:6], "factor": 1})
    seen = []
    for i in range(3):
        v = loc.post("/assistant/aula/quiz/act", json={"action": "next"}).json()
        q = lumi_learn_quiz_current()
        seen.append(q["concept"])
        ok = q["concept"] == "Actor"                  # la clase domina «Actor» y falla «Latencia»
        for sid in (A, B, C):
            lan.post("/assistant/live/aula/answer", json={"pin": "4321", "sid": sid, "q": q["id"], "choice": 0 if ok else 1})
        loc.post("/assistant/aula/quiz/act", json={"action": "reveal"})
    assert loc.post("/assistant/aula/quiz/act", json={"action": "next"}).json()["phase"] == "podium"
    assert seen[0] != seen[1]                        # no repite el mismo concepto seguido
    ov = loc.get("/assistant/aprendizaje").json()
    assert ov["responses"] == 9 and ov["students"] == 3
    dom = {c["concept"]: c for c in ov["concepts"]}
    assert dom["Latencia"]["mastery"] < dom["Actor"]["mastery"]
    known = lumi_learn.mastery_map()
    assert lumi_learn.priority("Latencia", known) < lumi_learn.priority("Actor", known)
    # «Lo que me perdí» también cuenta, y solo con PIN
    assert lan.post("/assistant/live/learn", json={"pin": "0000", "sid": A, "concept": "Actor", "correct": True}).status_code in (401, 403)
    assert lan.post("/assistant/live/learn", json={"pin": "4321", "sid": A, "concept": "Actor", "correct": True}).status_code == 200
    assert loc.get("/assistant/aprendizaje").json()["responses"] == 10
    assert lan.get("/assistant/aprendizaje").status_code == 403
    assert loc.delete("/assistant/aprendizaje").json()["deleted"] == 10


def lumi_learn_quiz_current():
    from app import lumi_aula
    z = lumi_aula._S["quiz"]
    return z["questions"][z["idx"]]


@pytest.mark.skipif(not lumi_jerga.available(), reason="wordfreq no instalado")
def test_jerga_detecta_palabras_raras_no_explicadas():
    texts = ["Hoy hablamos de la latencia y del polimorfismo en la casa.",
             "La serialización es convertir un objeto en bytes para guardarlo."]
    t = {x["key"]: x for x in lumi_jerga.detect(texts, known={"polimorfismo"})}
    assert "casa" not in t and "hablamos" not in t
    assert t["latencia"]["explained"] is False and t["latencia"]["known"] is False
    assert t["serializacion"]["explained"] is True
    assert t["polimorfismo"]["known"] is True
