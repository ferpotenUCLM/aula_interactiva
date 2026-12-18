# -*- coding: utf-8 -*-
"""
Modelo de aprendizaje de la clase (spec 012 R1–R6), 100 % local.

Cada respuesta de un alumno (quiz, examen, mini-test de «Lo que me perdí») se guarda SIN nombre: id aleatorio del
móvil, concepto, pregunta y acierto. Con eso:
  * dominio de cada concepto con Bayesian Knowledge Tracing (lumi_ml.bkt), media de los alumnos;
  * dificultad de cada pregunta con Rasch y avisos (demasiado fácil, casi imposible, posiblemente confusa);
  * el quiz adaptativo pide primero lo que la clase domina menos.
Con un curso activo (spec 011) se usan solo sus respuestas.
"""
from __future__ import annotations

import hashlib
from contextlib import contextmanager
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app import lumi_ml as M
from app.lumi_share import local_only

router = APIRouter(prefix="/aprendizaje", tags=["aprendizaje"])          # profesor
student = APIRouter(prefix="/live", tags=["aprendizaje"])               # alumno (con PIN)

SCHEMA = """
CREATE TABLE IF NOT EXISTS aula_responses(id INTEGER PRIMARY KEY, ts TEXT NOT NULL, source TEXT NOT NULL,
  sid TEXT NOT NULL, item TEXT NOT NULL, prompt TEXT NOT NULL DEFAULT '', concept TEXT NOT NULL DEFAULT '',
  topic TEXT NOT NULL DEFAULT '', correct INTEGER NOT NULL, course_id INTEGER);
CREATE INDEX IF NOT EXISTS aula_responses_concept ON aula_responses(concept);
"""
_READY: set = set()


@contextmanager
def _tx():
    from app.lumi_study import _tx as study_tx
    with study_tx() as c:
        key = str(c.execute("PRAGMA database_list").fetchone()[2])
        if key not in _READY:
            c.executescript(SCHEMA)
            _READY.add(key)
        yield c


def item_key(prompt: str) -> str:
    return hashlib.sha1(M._norm(" ".join(str(prompt).split())).encode()).hexdigest()[:12]


def record(source: str, sid: str, q: dict, correct: bool) -> None:
    """Guarda una respuesta. Nunca falla la clase por esto."""
    try:
        from app.lumi_cursos import active_id
        with _tx() as c:
            c.execute("INSERT INTO aula_responses(ts,source,sid,item,prompt,concept,topic,correct,course_id) VALUES(?,?,?,?,?,?,?,?,?)",
                      (datetime.now().isoformat(timespec="seconds"), source, sid, item_key(q.get("prompt", "")),
                       str(q.get("prompt", ""))[:300], str(q.get("concept", ""))[:80], str(q.get("topic", ""))[:60],
                       int(bool(correct)), active_id()))
    except Exception:
        pass


def responses() -> list[dict]:
    from app.lumi_cursos import active_id
    cid = active_id()
    with _tx() as c:
        rows = c.execute("SELECT * FROM aula_responses" + ("" if cid is None else " WHERE course_id=?") + " ORDER BY id",
                         (() if cid is None else (cid,))).fetchall()
    return [dict(r) for r in rows]


def mastery_map() -> dict[str, float]:
    """{concepto normalizado: dominio 0–1} para el quiz adaptativo."""
    try:
        return {M._norm(m["concept"]): m["mastery"] for m in M.mastery(responses())}
    except Exception:
        return {}


def priority(concept: str, known: dict[str, float]) -> float:
    """Menor = antes. Lo flojo primero, después lo que aún no se ha preguntado, lo dominado al final."""
    m = known.get(M._norm(concept))
    return 0.55 if m is None else m


# ── Rutas ────────────────────────────────────────────────────────────────────
@router.get("")
def overview(request: Request) -> dict:
    local_only(request)
    rs = responses()
    meta = {}
    for r in rs:
        meta[r["item"]] = {"prompt": r["prompt"], "concept": r["concept"]}
    concepts = M.mastery(rs)
    items = M.item_report(rs, meta)
    return {"responses": len(rs), "students": len({r["sid"] for r in rs}), "concepts": concepts,
            "items": items, "flagged": [i for i in items if i["flags"]],
            "summary": {lvl: sum(1 for c in concepts if c["level"] == lvl) for lvl in ("dominado", "en camino", "flojo")}}


@router.delete("")
def reset(request: Request) -> dict:
    """Borra el historial de respuestas (del curso activo, o todo si no hay curso activo)."""
    local_only(request)
    from app.lumi_cursos import active_id
    cid = active_id()
    with _tx() as c:
        n = c.execute("DELETE FROM aula_responses" + ("" if cid is None else " WHERE course_id=?"),
                      (() if cid is None else (cid,))).rowcount
    return {"deleted": n}


class LearnIn(BaseModel):
    pin: str = Field(max_length=8)
    sid: str = Field(min_length=8, max_length=40, pattern=r"^[A-Za-z0-9_-]+$")
    concept: str = Field(min_length=1, max_length=80)
    prompt: str = Field("", max_length=300)
    correct: bool


@student.post("/learn")
def learn(body: LearnIn, request: Request) -> dict:
    """Mini-test de «Lo que me perdí»: también cuenta para el dominio de la clase."""
    from app import lumi_live as L
    L._auth(body.pin, request)
    record("perdido", body.sid, {"prompt": body.prompt or f"¿Qué es «{body.concept}»?", "concept": body.concept}, body.correct)
    return {"ok": True}
