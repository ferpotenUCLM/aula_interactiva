# -*- coding: utf-8 -*-
"""Spec 013 — fase B: embeddings locales (búsqueda semántica, dudas agrupadas, distractores, mapa del curso)."""
import pytest

from app import lumi_aula, lumi_brain, lumi_embed as E, lumi_ml as M
from tests.test_cursos_encuestas import A, B, C, env  # noqa: F401

needs_model = pytest.mark.skipif(not E.available(), reason="modelo multilingual-e5-small no descargado")


def test_louvain_separa_dos_comunidades():
    edges = {(0, 1): 3, (1, 2): 3, (0, 2): 3, (3, 4): 3, (4, 5): 3, (3, 5): 3, (2, 3): 0.2}
    c = M.louvain(6, edges)
    assert c[0] == c[1] == c[2] and c[3] == c[4] == c[5] and c[0] != c[3]
    assert M.louvain(3, {}) == M.louvain(3, {})          # sin aristas no falla


def test_sin_modelo_todo_sigue_funcionando(monkeypatch):
    monkeypatch.setattr(E, "available", lambda: False)
    assert E.embed(["hola"]) is None and E.rank("x", ["y"]) is None and E.groups(["a"]) is None
    assert lumi_brain._rank_sem("actor", [{"text": "El actor usa el sistema"}]) == []


@needs_model
def test_embeddings_normalizados_y_con_cache():
    m = E.embed(["¿Qué es un actor?", "¿Qué es un actor?"])
    assert m.shape == (2, 384) and abs(float(m[0] @ m[0]) - 1) < 1e-3
    assert E.similarity("No entiendo la latencia", "¿Me explicas otra vez lo de la latencia?") > \
        E.similarity("No entiendo la latencia", "¿Cuándo es el examen?")


@needs_model
def test_busqueda_semantica_encuentra_sin_palabras_comunes():
    docs = [{"text": t, "session": "s", "ts": "2026-12-01T10:00:0" + str(i), "who": "Profe"} for i, t in enumerate(
        ["Hoy hace sol", "El actor es quien interactúa con el sistema", "La latencia mide el retardo"])]
    got = lumi_brain._rank_sem("lo de quién usa el sistema", docs)
    assert got and got[0]["text"].startswith("El actor")


@needs_model
def test_preguntas_anonimas_parecidas_se_agrupan(env):
    loc, lan = env
    ask = lambda sid, t: lan.post("/assistant/live/ask", json={"pin": "4321", "sid": sid, "text": t})
    assert ask(A, "No entiendo qué es la latencia").status_code == 200
    assert ask(B, "¿Me explicas otra vez lo de la latencia?").status_code == 200
    assert ask(C, "¿Cuándo es el examen final?").status_code == 200
    qs = loc.get("/assistant/aula/state").json()["questions"]
    g = {q["text"][:12]: q["group"] for q in qs}
    assert g["No entiendo "] == g["¿Me explicas"] != g["¿Cuándo es e"]


@needs_model
def test_distractores_cercanos_en_significado(env):
    qs = lumi_aula.generate(counts={"mcq": 4}, seed=3)
    assert qs and all(len(q["options"]) >= 3 for q in qs)


def test_mapa_del_curso(env):
    loc, lan = env
    m = loc.get("/assistant/aprendizaje/mapa").json()
    assert {n["term"] for n in m["nodes"]} == {"Actor", "Caso de uso", "Latencia"}
    assert set(m) >= {"edges", "groups", "loose", "central", "semantic"}
    assert lan.get("/assistant/aprendizaje/mapa").status_code == 403
