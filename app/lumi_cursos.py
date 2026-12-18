# -*- coding: utf-8 -*-
"""
Cursos y grupos (spec 011 R10–R13): separar asignaturas o grupos (1ºA, 2ºB…).

Cada clase grabada (sesión) pertenece como mucho a un curso. Con un curso ACTIVO, todo se limita a sus clases:
el Archivo, las analíticas, las preguntas que se generan para quiz y exámenes, y la lista de quizzes y exámenes.
«Todas las clases» (ningún curso activo) deja todo como antes. La clase que se está grabando se asigna sola al curso
activo (lo pide la pantalla del profesor), y las clases antiguas se asignan a mano desde «📚 Cursos».
"""
from __future__ import annotations

from contextlib import contextmanager
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app.lumi_share import local_only

router = APIRouter(prefix="/cursos", tags=["cursos"])

SCHEMA = """
CREATE TABLE IF NOT EXISTS aula_courses(id INTEGER PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL DEFAULT '', created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS aula_course_sessions(session TEXT PRIMARY KEY, course INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS aula_cfg(key TEXT PRIMARY KEY, value TEXT);
"""
_READY: set = set()
COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4", "#ec4899", "#84cc16"]


@contextmanager
def _tx():
    from app.lumi_study import _tx as study_tx
    with study_tx() as c:
        key = str(c.execute("PRAGMA database_list").fetchone()[2])
        if key not in _READY:
            c.executescript(SCHEMA)
            _READY.add(key)
        yield c


def active_id() -> Optional[int]:
    try:
        with _tx() as c:
            r = c.execute("SELECT value FROM aula_cfg WHERE key='course'").fetchone()
            if not r or not r[0]:
                return None
            cid = int(r[0])
            return cid if c.execute("SELECT 1 FROM aula_courses WHERE id=?", (cid,)).fetchone() else None
    except Exception:
        return None


def active() -> Optional[dict]:
    cid = active_id()
    if cid is None:
        return None
    with _tx() as c:
        r = c.execute("SELECT id, name, color FROM aula_courses WHERE id=?", (cid,)).fetchone()
    return dict(r) if r else None


def sessions_of(course: int) -> set[str]:
    with _tx() as c:
        return {r[0] for r in c.execute("SELECT session FROM aula_course_sessions WHERE course=?", (course,))}


def allowed_sessions() -> Optional[set[str]]:
    """None = sin filtro (todas las clases); un conjunto = solo las clases del curso activo."""
    cid = active_id()
    return None if cid is None else sessions_of(cid)


def keep(session: str) -> bool:
    a = allowed_sessions()
    return a is None or session in a


def course_of_sessions() -> dict[str, int]:
    try:
        with _tx() as c:
            return {r[0]: r[1] for r in c.execute("SELECT session, course FROM aula_course_sessions")}
    except Exception:
        return {}


# ── Rutas (solo este equipo) ─────────────────────────────────────────────────
class CourseIn(BaseModel):
    name: str = Field(min_length=1, max_length=40)


class ActiveIn(BaseModel):
    id: Optional[int] = None


class AssignIn(BaseModel):
    session: str = Field(min_length=1, max_length=120)
    course: Optional[int] = None


class TagIn(BaseModel):
    session: str = Field(min_length=1, max_length=120)


def _exists(c, cid: int) -> None:
    if not c.execute("SELECT 1 FROM aula_courses WHERE id=?", (cid,)).fetchone():
        raise HTTPException(404, "No existe ese curso")


@router.get("")
def overview(request: Request) -> dict:
    local_only(request)
    from app.lumi_archive import list_classes
    _ensure_sets()
    owner = course_of_sessions()
    with _tx() as c:
        courses = [dict(r) for r in c.execute("SELECT id, name, color FROM aula_courses ORDER BY name COLLATE NOCASE")]
        try:
            sets = dict(c.execute("SELECT course_id, COUNT(*) FROM aula_sets WHERE course_id IS NOT NULL GROUP BY course_id").fetchall())
        except Exception:
            sets = {}
    classes = list_classes(all_courses=True)
    for k in courses:
        k["classes"] = sum(1 for x in classes if owner.get(x["id"]) == k["id"])
        k["sets"] = sets.get(k["id"], 0)
    return {"active": active(), "courses": courses,
            "classes": [{"id": x["id"], "label": x["label"], "entries": x["entries"], "course": owner.get(x["id"])} for x in classes]}


@router.post("")
def create(body: CourseIn, request: Request) -> dict:
    local_only(request)
    name = " ".join(body.name.split())
    with _tx() as c:
        if c.execute("SELECT 1 FROM aula_courses WHERE name=? COLLATE NOCASE", (name,)).fetchone():
            raise HTTPException(409, "Ya hay un curso con ese nombre")
        n = c.execute("SELECT COUNT(*) FROM aula_courses").fetchone()[0]
        cur = c.execute("INSERT INTO aula_courses(name, color, created) VALUES(?,?,?)",
                        (name, COLORS[n % len(COLORS)], datetime.now().isoformat(timespec="seconds")))
        return {"id": cur.lastrowid, "name": name}


@router.put("/{cid}")
def rename(cid: int, body: CourseIn, request: Request) -> dict:
    local_only(request)
    with _tx() as c:
        _exists(c, cid)
        c.execute("UPDATE aula_courses SET name=? WHERE id=?", (" ".join(body.name.split()), cid))
    return {"ok": True}


@router.delete("/{cid}")
def delete(cid: int, request: Request) -> dict:
    """Borra el curso, no sus clases: las clases y los exámenes vuelven a «sin curso»."""
    local_only(request)
    _ensure_sets()
    with _tx() as c:
        _exists(c, cid)
        c.execute("DELETE FROM aula_course_sessions WHERE course=?", (cid,))
        try:
            c.execute("UPDATE aula_sets SET course_id=NULL WHERE course_id=?", (cid,))
        except Exception:
            pass
        c.execute("DELETE FROM aula_courses WHERE id=?", (cid,))
        c.execute("DELETE FROM aula_cfg WHERE key='course' AND value=?", (str(cid),))
    return {"ok": True}


@router.post("/active")
def set_active(body: ActiveIn, request: Request) -> dict:
    local_only(request)
    with _tx() as c:
        if body.id is not None:
            _exists(c, body.id)
        c.execute("INSERT INTO aula_cfg(key, value) VALUES('course', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                  (None if body.id is None else str(body.id),))
    _bust_caches()
    return {"active": active()}


@router.post("/assign")
def assign(body: AssignIn, request: Request) -> dict:
    local_only(request)
    with _tx() as c:
        if body.course is None:
            c.execute("DELETE FROM aula_course_sessions WHERE session=?", (body.session,))
        else:
            _exists(c, body.course)
            c.execute("INSERT INTO aula_course_sessions(session, course) VALUES(?,?) "
                      "ON CONFLICT(session) DO UPDATE SET course=excluded.course", (body.session, body.course))
    _bust_caches()
    return {"ok": True}


@router.post("/tag")
def tag(body: TagIn, request: Request) -> dict:
    """La clase que se está grabando pasa al curso activo (solo si aún no tiene curso)."""
    local_only(request)
    cid = active_id()
    if cid is None:
        return {"tagged": False}
    with _tx() as c:
        cur = c.execute("INSERT OR IGNORE INTO aula_course_sessions(session, course) VALUES(?,?)", (body.session, cid))
    return {"tagged": bool(cur.rowcount)}


def _ensure_sets() -> None:
    """La tabla de quizzes y exámenes (y su columna de curso) la crea lumi_aula."""
    from app import lumi_aula
    with lumi_aula._tx():
        pass


def _bust_caches() -> None:
    """Las analíticas y el Archivo guardan cálculos: al cambiar de curso se rehacen."""
    try:
        from app import lumi_concepts
        lumi_concepts._CACHE["sig"] = None
    except Exception:
        pass
