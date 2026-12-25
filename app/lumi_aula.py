# -*- coding: utf-8 -*-
"""
Aula participativa (spec 010): Aula Quiz, exámenes personalizados, termómetro de dudas y preguntas anónimas.
Todo pasa por el mismo canal que los subtítulos: el móvil del alumno entra con el PIN de la emisión «En vivo».

Alumno (públicas, con PIN; el móvil se identifica con un id aleatorio que guarda él mismo, sin nombre):
    GET  /assistant/live/aula            estado para este alumno: quiz en curso, examen abierto, su duda
    POST /assistant/live/aula/join       {pin, sid, nick, factor}           entrar al quiz con un apodo
    POST /assistant/live/aula/answer     {pin, sid, q, choice, factor}      responder la pregunta del quiz
    POST /assistant/live/signal          {pin, sid, lost}                   «🤔 no me he enterado» / «ya lo entiendo»
    POST /assistant/live/ask             {pin, sid, text}                   pregunta anónima
    GET  /assistant/live/exam            el examen abierto, sin soluciones
    POST /assistant/live/exam/check      {pin, sid, q, answer}              modo práctica: corrige una pregunta
    POST /assistant/live/exam/submit     {pin, sid, name, answers, factor}  entregar

Profesor (solo este equipo): /assistant/aula/...  — quiz, dudas, bancos de preguntas y exámenes, resultados.

Inclusión: el tiempo extra (perfil del alumno, ×1,5 o ×2) amplía su plazo y la bonificación por rapidez se calcula
sobre SU tiempo, así que no pierde puntos por necesitarlo. Privacidad: las dudas y preguntas son anónimas y solo
viven en memoria durante la clase; los apodos del quiz no se guardan; a Groq solo va texto de un examen cuando el
profesor pulsa «Corregir con Groq», sin nombres.
"""
from __future__ import annotations

import json
import random
import re
import secrets
import threading
import time
import unicodedata
from contextlib import contextmanager
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Optional

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import FileResponse, HTMLResponse
from pydantic import BaseModel, Field

from app import lumi_live as L
from app.lumi_share import local_only

router = APIRouter(prefix="/aula", tags=["aula"])            # profesor
student = APIRouter(prefix="/live", tags=["aula"])          # alumno (con PIN)
page_router = APIRouter(tags=["aula"])                      # estáticos del alumno

STATIC = Path(__file__).resolve().parent / "aula_static"
_LOCK = threading.RLock()

SCHEMA = """
CREATE TABLE IF NOT EXISTS aula_sets(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, data TEXT NOT NULL,
  archive INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL, updated TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS aula_runs(id INTEGER PRIMARY KEY, set_id INTEGER, title TEXT NOT NULL, ts TEXT NOT NULL,
  players INTEGER NOT NULL, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS aula_submissions(id INTEGER PRIMARY KEY, set_id INTEGER NOT NULL, sid TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '', answers TEXT NOT NULL, grades TEXT NOT NULL DEFAULT '{}', factor REAL NOT NULL DEFAULT 1,
  created TEXT NOT NULL, UNIQUE(set_id, sid));
CREATE TABLE IF NOT EXISTS aula_signals(id INTEGER PRIMARY KEY, ts TEXT NOT NULL, lost INTEGER NOT NULL, connected INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS aula_poll_log(id INTEGER PRIMARY KEY, poll TEXT NOT NULL UNIQUE, ts TEXT NOT NULL, kind TEXT NOT NULL,
  question TEXT NOT NULL, options TEXT NOT NULL, result TEXT NOT NULL, total INTEGER NOT NULL, course_id INTEGER);
"""
MIGRATIONS = ["ALTER TABLE aula_sets ADD COLUMN course_id INTEGER"]          # spec 011: cursos
_READY: set = set()


@contextmanager
def _tx():
    from app.lumi_study import _tx as study_tx
    with study_tx() as c:
        key = str(c.execute("PRAGMA database_list").fetchone()[2])
        if key not in _READY:
            c.executescript(SCHEMA)
            cols = {r[1] for r in c.execute("PRAGMA table_info(aula_sets)")}
            if "course_id" not in cols:
                for m in MIGRATIONS:
                    c.execute(m)
            _READY.add(key)
        yield c


def _now() -> str:
    return datetime.now().isoformat(timespec="seconds")


# ── Utilidades de texto ──────────────────────────────────────────────────────
def norm(t: Any) -> str:
    t = unicodedata.normalize("NFD", str(t or "").lower())
    t = "".join(ch for ch in t if unicodedata.category(ch) != "Mn")
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s]", " ", t)).strip()


def _lev(a: str, b: str) -> int:
    if a == b:
        return 0
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def text_ok(given: str, expected: str, accept: Optional[list] = None) -> bool:
    """Respuesta escrita: sin mayúsculas, tildes ni signos; tolera una errata cada 6 letras."""
    g = norm(given)
    if not g:
        return False
    for e in [expected] + list(accept or []):
        e = norm(e)
        if g == e or (len(e) >= 4 and _lev(g, e) <= max(1, len(e) // 6)):
            return True
    return False


_SCRUB = [(re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+"), "[correo]"),
          (re.compile(r"(?<!\d)(?:\+?\d[\d ]{7,}\d)(?!\d)"), "[teléfono]"),
          (re.compile(r"https?://\S+"), "[enlace]")]


def scrub(t: str) -> str:
    for rx, rep in _SCRUB:
        t = rx.sub(rep, t)
    return t.strip()


# ── Banco de preguntas a partir de las clases ────────────────────────────────
KINDS = ("mcq", "tf", "cloze", "short", "explain")


def _pool(topic: Optional[str]) -> tuple[list[dict], list[dict]]:
    from app.lumi_study import content
    c = content(topic or None)
    c = _course_scope(c)
    seen, pairs = set(), []
    for p in c.get("pairs", []):
        k = norm(p["term"])
        if p.get("source") != "lumi" and k not in seen and len(p["definition"]) >= 8:
            seen.add(k)
            pairs.append(p)
    cloze = [x for x in c.get("cloze", []) if x.get("source") in ("clase", "definicion") and "_____" in x["sentence"]]
    return pairs, cloze


def _course_scope(c: dict) -> dict:
    """Con un curso activo, los conceptos «de clase» son solo los de sus clases (tu mazo sigue de relleno)."""
    from app.lumi_cursos import allowed_sessions
    allowed = allowed_sessions()
    if allowed is None:
        return c
    try:
        from app.lumi_study import _tx as stx
        with stx() as db:
            rows = db.execute("SELECT id, session, session_label FROM study_concepts").fetchall()
    except Exception:
        rows = []
    ids = {r["id"] for r in rows if r["session"] in allowed}
    labels = {r["session_label"] for r in rows if r["session"] in allowed}
    pairs = [p for p in c.get("pairs", []) if p.get("source") != "clase" or p.get("id") in ids]
    cloze = [x for x in c.get("cloze", []) if x.get("source") not in ("clase", "definicion") or x.get("origin") in labels]
    return {**c, "pairs": pairs, "cloze": cloze}


def generate(topic: Optional[str] = None, counts: Optional[dict] = None, seed: Optional[int] = None,
             adaptive: bool = False) -> list[dict]:
    """Preguntas variadas con los conceptos de tus clases (primero los de clase, después tu mazo y el de ejemplo).
    adaptive=True (spec 012): primero lo que la clase domina menos según el modelo BKT."""
    rnd = random.Random(seed)
    counts = {k: int(v) for k, v in (counts or {"mcq": 6, "tf": 2, "cloze": 2}).items() if k in KINDS and int(v) > 0}
    pairs, cloze = _pool(topic)
    order = {"clase": 0, "mazo": 1}
    if adaptive:
        from app.lumi_learn import mastery_map, priority
        known = mastery_map()
        pairs.sort(key=lambda p: (round(priority(p["term"], known), 1), order.get(p.get("source"), 2), rnd.random()))
    else:
        pairs.sort(key=lambda p: (order.get(p.get("source"), 2), rnd.random()))
    out: list[dict] = []
    used: set = set()

    def take() -> Optional[dict]:
        for _ in range(2):                      # si se acaban, se repiten conceptos en otro tipo de pregunta
            for p in pairs:
                if norm(p["term"]) not in used:
                    used.add(norm(p["term"]))
                    return p
            used.clear()
        return None

    sem: dict = {}

    def near(p, field, n):
        """Spec 013: distractores con significado cercano (los que de verdad confunden), con algo de azar."""
        from app import lumi_embed as E
        if not E.available() or len(pairs) < n + 1:
            return None
        if "m" not in sem:
            sem["m"] = E.embed([f"{x['term']}: {x['definition']}" for x in pairs], "query")
            sem["i"] = {norm(x["term"]): i for i, x in enumerate(pairs)}
        i = sem["i"].get(norm(p["term"]))
        if i is None:
            v = E.embed([f"{p['term']}: {p.get('definition', '')}"], "query")[0]
        else:
            v = sem["m"][i]
        s = sem["m"] @ v
        order = [j for j in s.argsort()[::-1] if norm(pairs[j]["term"]) != norm(p["term"]) and s[j] < 0.97]
        vals = list(dict.fromkeys(pairs[j][field] for j in order))
        top = vals[:max(n + 2, 5)]
        return rnd.sample(top, min(n, len(top)))

    def others(p, field, n=3):
        try:
            got = near(p, field, n)
        except Exception:
            got = None
        if got:
            return got
        cand = [x[field] for x in pairs if norm(x["term"]) != norm(p["term"])]
        same = [x[field] for x in pairs if x["topic"] == p["topic"] and norm(x["term"]) != norm(p["term"])]
        pick = rnd.sample(same, min(n, len(same)))
        rest = [x for x in cand if x not in pick]
        pick += rnd.sample(rest, min(n - len(pick), len(rest)))
        return pick

    for kind, n in counts.items():
        for _ in range(n):
            if kind == "cloze" and cloze:
                x = cloze.pop(rnd.randrange(len(cloze)))
                opts = [x["answer"]] + [o for o in others({"term": x["answer"], "topic": x["topic"]}, "term") if norm(o) != norm(x["answer"])]
                q = {"type": "cloze", "prompt": x["sentence"], "answer": x["answer"], "accept": [], "topic": x["topic"],
                     "concept": x["answer"], "hint": f"Empieza por «{x['answer'][:2]}…»", "options": None}
                if len(opts) >= 2:
                    q["choices"] = rnd.sample(opts, len(opts))         # para el quiz: la misma frase con opciones
                out.append(q)
                continue
            p = take()
            if not p:
                break
            base = {"topic": p["topic"], "concept": p["term"], "hint": p["definition"][:60] + "…"}
            if kind == "mcq" or (kind == "cloze" and not cloze):
                if rnd.random() < .5:
                    opts = [p["definition"]] + others(p, "definition")
                    prompt = f"¿Qué es «{p['term']}»?"
                    right = p["definition"]
                else:
                    opts = [p["term"]] + others(p, "term")
                    prompt = f"¿Qué concepto es? {p['definition']}"
                    right = p["term"]
                if len(opts) < 2:
                    continue
                opts = rnd.sample(opts, len(opts))
                out.append({**base, "type": "mcq", "prompt": prompt, "options": opts, "answer": opts.index(right)})
            elif kind == "tf":
                wrong = others(p, "definition", 1)
                truth = not wrong or rnd.random() < .5
                out.append({**base, "type": "tf", "prompt": f"«{p['term']}»: {p['definition'] if truth else wrong[0]}",
                            "options": ["Verdadero", "Falso"], "answer": truth})
            elif kind == "short":
                out.append({**base, "type": "short", "prompt": f"Escribe el concepto: {p['definition']}", "answer": p["term"],
                            "accept": [], "hint": f"Empieza por «{p['term'][:2]}…» ({len(p['term'])} letras)"})
            elif kind == "explain":
                out.append({**base, "type": "explain", "prompt": f"Explica con tus palabras qué es «{p['term']}».",
                            "answer": p["definition"], "hint": "Piensa en para qué sirve y pon un ejemplo."})
    for i, q in enumerate(out, 1):
        q["id"] = f"q{i}"
    return out


def clean_questions(qs: list[dict]) -> list[dict]:
    """Valida lo que llega del editor del profesor."""
    out = []
    for i, q in enumerate(qs[:80], 1):
        t = q.get("type")
        prompt = str(q.get("prompt", "")).strip()[:600]
        if t not in KINDS or not prompt:
            continue
        item = {"id": f"q{i}", "type": t, "prompt": prompt, "topic": str(q.get("topic", ""))[:60],
                "concept": str(q.get("concept", ""))[:80], "hint": str(q.get("hint", ""))[:200]}
        if t == "mcq":
            opts = [str(o).strip()[:300] for o in (q.get("options") or []) if str(o).strip()][:6]
            a = q.get("answer")
            if len(opts) < 2 or not isinstance(a, int) or not 0 <= a < len(opts):
                continue
            item.update(options=opts, answer=a)
        elif t == "tf":
            item.update(options=["Verdadero", "Falso"], answer=bool(q.get("answer")))
        else:
            ans = str(q.get("answer", "")).strip()[:600]
            if not ans:
                continue
            item.update(answer=ans, accept=[str(a)[:80] for a in (q.get("accept") or [])][:6])
            if t == "cloze" and q.get("choices"):
                item["choices"] = [str(c)[:120] for c in q["choices"]][:6]
        out.append(item)
    return out


def public_q(q: dict, with_hint: bool = False) -> dict:
    p = {k: q[k] for k in ("id", "type", "prompt", "topic") if k in q}
    if q["type"] in ("mcq", "tf"):
        p["options"] = q["options"]
    if with_hint and q.get("hint"):
        p["hint"] = q["hint"]
    return p


def grade(q: dict, given: Any) -> Optional[bool]:
    """True/False si se corrige solo; None si la tiene que mirar el profesor (explica con tus palabras)."""
    t = q["type"]
    if t == "mcq":
        return isinstance(given, int) and not isinstance(given, bool) and given == q["answer"]
    if t == "tf":
        return isinstance(given, bool) and given == q["answer"]
    if t in ("cloze", "short"):
        return text_ok(str(given or ""), q["answer"], q.get("accept"))
    return None if str(given or "").strip() else False


# ── Conjuntos guardados (quiz y exámenes) ────────────────────────────────────
def _row(r) -> dict:
    d = json.loads(r["data"])
    return {"id": r["id"], "kind": r["kind"], "title": r["title"], "archive": bool(r["archive"]),
            "course_id": r["course_id"] if "course_id" in r.keys() else None,
            "created": r["created"], "updated": r["updated"], **d}


def get_set(sid: int) -> dict:
    with _tx() as c:
        r = c.execute("SELECT * FROM aula_sets WHERE id=?", (sid,)).fetchone()
    if not r:
        raise HTTPException(404, "No existe")
    return _row(r)


def save_set(kind: str, title: str, data: dict, set_id: Optional[int] = None, archive: Optional[bool] = None) -> dict:
    with _tx() as c:
        if set_id:
            if not c.execute("SELECT 1 FROM aula_sets WHERE id=?", (set_id,)).fetchone():
                raise HTTPException(404, "No existe")
            c.execute("UPDATE aula_sets SET title=?, data=?, updated=?" + (", archive=?" if archive is not None else "") + " WHERE id=?",
                      (title, json.dumps(data, ensure_ascii=False), _now(), *([int(archive)] if archive is not None else []), set_id))
        else:
            from app.lumi_cursos import active_id
            cur = c.execute("INSERT INTO aula_sets(kind,title,data,archive,created,updated,course_id) VALUES(?,?,?,?,?,?,?)",
                            (kind, title, json.dumps(data, ensure_ascii=False), int(bool(archive)), _now(), _now(), active_id()))
            set_id = cur.lastrowid
    return get_set(set_id)


def _course_sql() -> str:
    from app.lumi_cursos import active_id
    return "" if active_id() is None else " AND (course_id=? OR course_id IS NULL)"


def _course_args() -> tuple:
    from app.lumi_cursos import active_id
    cid = active_id()
    return () if cid is None else (cid,)


def archive_exams() -> list[dict]:
    """Exámenes marcados «en el Archivo»: van como práctica autocorregida (spec 009)."""
    try:
        with _tx() as c:
            rows = c.execute("SELECT * FROM aula_sets WHERE kind='exam' AND archive=1" + _course_sql() + " ORDER BY id",
                             _course_args()).fetchall()
        return [_row(r) for r in rows]
    except Exception:
        return []


# ── Estado de la clase en directo ────────────────────────────────────────────
LOST_TTL = 120          # «no me he enterado» caduca a los 2 minutos
_S: dict = {"quiz": None, "exam": None, "lost": {}, "questions": [], "qseq": 0, "asked": {}, "ver": 0, "poll": None, "missed": {},
            "marks": [], "last_alert": 0.0}


def _bump() -> None:
    """Avisa a los móviles de que algo cambió (no entra en el historial de subtítulos)."""
    _S["ver"] += 1
    L.notify({"type": "aula", "v": _S["ver"]})


def _connected() -> int:
    return len(L._subs)


def lost_count() -> int:
    now = time.monotonic()
    for k in [k for k, t in _S["lost"].items() if now - t > LOST_TTL]:
        del _S["lost"][k]
    return len(_S["lost"])


def _check_alert() -> Optional[dict]:
    """Marca un momento de confusión cuando ≥2 personas (y ≥15 % de los conectados) no se enteran."""
    n, conn = lost_count(), max(_connected(), 1)
    now = time.monotonic()
    if n >= 2 and n >= conn * .15 and now - _S["last_alert"] > 60:
        _S["last_alert"] = now
        mark = {"ts": _now(), "lost": n, "connected": conn}
        _S["marks"].append(mark)
        try:
            with _tx() as c:
                c.execute("INSERT INTO aula_signals(ts,lost,connected) VALUES(?,?,?)", (mark["ts"], n, conn))
        except Exception:
            pass
        return mark
    return None


# ── Quiz ─────────────────────────────────────────────────────────────────────
def _quiz_q(z: dict) -> Optional[dict]:
    return z["questions"][z["idx"]] if 0 <= z["idx"] < len(z["questions"]) else None


def _tick(z: dict) -> None:
    """Pasa a «resultado» cuando todos han respondido o cuando acaba el tiempo del más lento con tiempo extra."""
    if z["phase"] != "question":
        return
    q = _quiz_q(z)
    ans = z["answers"].get(q["id"], {})
    active = [s for s, p in z["players"].items() if not p.get("left")]
    el = time.monotonic() - z["t0"]
    pending = [s for s in active if s not in ans]
    limit = max([z["time"] * z["players"][s]["factor"] for s in pending] or [z["time"]])
    if (active and not pending) or el > limit + .5:
        z["phase"] = "reveal"
        _bump()


def _quiz_choices(q: dict) -> list[str]:
    if q["type"] == "cloze":
        return q.get("choices") or []
    return q["options"]


def _quiz_right(q: dict) -> int:
    if q["type"] == "mcq":
        return q["answer"]
    if q["type"] == "tf":
        return 0 if q["answer"] else 1
    return next((i for i, c in enumerate(_quiz_choices(q)) if norm(c) == norm(q["answer"])), -1)


def _board(z: dict, n: int = 0) -> list[dict]:
    rows = sorted(((p["score"], p["nick"], s) for s, p in z["players"].items()), key=lambda x: (-x[0], x[1]))
    out = [{"nick": nick, "score": sc, "rank": i + 1, "sid": s} for i, (sc, nick, s) in enumerate(rows)]
    return out[:n] if n else out


def quiz_view(z: dict, sid: Optional[str] = None) -> dict:
    """Lo que ve el profesor (sid=None) o un alumno."""
    _tick(z)
    q = _quiz_q(z)
    v: dict = {"id": z["id"], "title": z["title"], "phase": z["phase"], "idx": z["idx"], "total": z.get("target", len(z["questions"])),
               "time": z["time"], "players": len(z["players"])}
    if q and z["phase"] in ("question", "reveal"):
        ans = z["answers"].get(q["id"], {})
        v["question"] = {"id": q["id"], "prompt": q["prompt"], "choices": _quiz_choices(q), "type": q["type"]}
        v["elapsed"] = round(time.monotonic() - z["t0"], 1)
        v["answered"] = len(ans)
        if z["phase"] == "reveal":
            v["right"] = _quiz_right(q)
            dist = [0] * len(_quiz_choices(q))
            for a in ans.values():
                if 0 <= a["choice"] < len(dist):
                    dist[a["choice"]] += 1
            v["dist"] = dist
    if sid is None:
        v["board"] = _board(z, 10)
        v["nicks"] = [p["nick"] for p in z["players"].values()][-60:]
        v["extra_time"] = sum(p["factor"] > 1 for p in z["players"].values())
        if q and z["phase"] == "question":
            v["waiting_extra"] = sum(1 for s, p in z["players"].items() if p["factor"] > 1 and s not in z["answers"].get(q["id"], {}))
    else:
        me = z["players"].get(sid)
        v["joined"] = bool(me)
        if me:
            b = _board(z)
            v["me"] = {"nick": me["nick"], "score": me["score"], "streak": me["streak"],
                       "rank": next((r["rank"] for r in b if r["sid"] == sid), None), "factor": me["factor"]}
            if q:
                mine = z["answers"].get(q["id"], {}).get(sid)
                v["mine"] = None if not mine else {"choice": mine["choice"], **({"ok": mine["ok"], "points": mine["points"]}
                                                                             if z["phase"] != "question" else {})}
        if z["phase"] == "podium":
            v["podium"] = [{k: r[k] for k in ("nick", "score", "rank")} for r in _board(z, 3)]
    if z["phase"] == "podium" and sid is None:
        v["podium"] = [{k: r[k] for k in ("nick", "score", "rank")} for r in _board(z, 5)]
        v["summary"] = z.get("summary")
    return v


def quiz_answer(z: dict, sid: str, qid: str, choice: int) -> dict:
    _tick(z)
    q = _quiz_q(z)
    me = z["players"].get(sid)
    if not me:
        raise HTTPException(409, "Primero entra al quiz con tu apodo")
    if z["phase"] != "question" or not q or q["id"] != qid:
        raise HTTPException(409, "Esta pregunta ya está cerrada")
    ans = z["answers"].setdefault(q["id"], {})
    if sid in ans:
        return {"ok": True, "already": True}
    el = time.monotonic() - z["t0"]
    allowed = z["time"] * me["factor"]
    if el > allowed + 1:
        raise HTTPException(409, "Se acabó el tiempo")
    ok = choice == _quiz_right(q)
    pts = 0
    if ok:
        me["streak"] += 1
        # la rapidez se mide sobre TU tiempo: con tiempo extra no pierdes puntos
        pts = 500 + round(500 * max(0.0, 1 - el / allowed)) + min(300, 100 * (me["streak"] - 1))
    else:
        me["streak"] = 0
    me["score"] += pts
    ans[sid] = {"choice": choice, "ok": ok, "points": pts, "ms": int(el * 1000)}
    from app.lumi_learn import record
    record("quiz", sid, q, ok)                       # spec 012: modelo de aprendizaje (sin apodo)
    _tick(z)
    _bump()
    return {"ok": True}


def quiz_finish(z: dict) -> dict:
    """Resumen al terminar: qué conceptos falló la clase. Los < 50 % se convierten en recordatorios de repaso."""
    rows = []
    for q in z["questions"][: z["idx"] + 1]:
        ans = z["answers"].get(q["id"], {})
        if not ans:
            continue
        rate = sum(a["ok"] for a in ans.values()) / len(ans)
        rows.append({"q": q["prompt"][:120], "concept": q.get("concept", ""), "topic": q.get("topic", ""),
                     "rate": round(rate, 2), "n": len(ans)})
    weak = sorted([r for r in rows if r["rate"] < .5 and r["concept"]], key=lambda r: r["rate"])
    added = 0
    if weak:
        try:
            from app.lumi_study import _tx as stx
            due = (datetime.now() + timedelta(days=1)).replace(hour=9, minute=0, second=0).isoformat(timespec="minutes")
            with stx() as c:
                for r in weak[:5]:
                    c.execute("INSERT INTO study_reminders(topic,due,note,created) VALUES(?,?,?,?)",
                              ((r["topic"] or "Repaso")[:60], due,
                               f"Repasar «{r['concept']}»: en el quiz acertó el {round(r['rate'] * 100)} % de la clase"[:160], _now()))
                    added += 1
        except Exception:
            pass
    summary = {"questions": rows, "weak": weak[:5], "reminders": added,
               "avg": round(sum(r["rate"] for r in rows) / len(rows), 2) if rows else None}
    try:
        with _tx() as c:
            c.execute("INSERT INTO aula_runs(set_id,title,ts,players,data) VALUES(?,?,?,?,?)",
                      (z.get("set_id"), z["title"], _now(), len(z["players"]), json.dumps(summary, ensure_ascii=False)))
    except Exception:
        pass
    return summary


# ── Modelos ──────────────────────────────────────────────────────────────────
class PinIn(BaseModel):
    pin: str = Field(max_length=8)
    sid: str = Field(min_length=8, max_length=40, pattern=r"^[A-Za-z0-9_-]+$")


class JoinIn(PinIn):
    nick: str = Field(min_length=1, max_length=24)
    factor: float = Field(1.0, ge=1.0, le=2.0)


class AnswerIn(PinIn):
    q: str = Field(max_length=10)
    choice: int = Field(ge=0, le=10)


class SignalIn(PinIn):
    lost: bool


class AskIn(PinIn):
    text: str = Field(min_length=3, max_length=280)


class CheckIn(PinIn):
    q: str = Field(max_length=10)
    answer: Any = None


class SubmitIn(PinIn):
    name: str = Field("", max_length=60)
    answers: dict = Field(default_factory=dict)
    factor: float = Field(1.0, ge=1.0, le=2.0)


class GenIn(BaseModel):
    topic: Optional[str] = Field(None, max_length=60)
    adaptive: bool = False
    counts: dict = Field(default_factory=lambda: {"mcq": 6, "tf": 2, "cloze": 2})


class SetIn(BaseModel):
    kind: str = Field(pattern="^(quiz|exam)$")
    title: str = Field(min_length=1, max_length=120)
    questions: list[dict] = Field(max_length=80)
    mode: str = Field("practica", pattern="^(practica|evaluacion)$")
    minutes: int = Field(20, ge=1, le=240)
    time: int = Field(20, ge=5, le=120)
    archive: bool = False
    show_score: bool = True


class QuizStartIn(BaseModel):
    set_id: Optional[int] = None
    title: str = Field("Aula Quiz", max_length=120)
    questions: Optional[list[dict]] = Field(None, max_length=60)
    time: int = Field(20, ge=5, le=120)
    adaptive: bool = False                    # spec 012: elige cada pregunta según lo que la clase aún no domina
    count: Optional[int] = Field(None, ge=1, le=60)


class QuizActIn(BaseModel):
    action: str = Field(pattern="^(next|reveal|end|close|kick)$")
    nick: Optional[str] = Field(None, max_length=24)


class QStatusIn(BaseModel):
    status: str = Field(pattern="^(answered|hidden|projected|open)$")


class GradeIn(BaseModel):
    q: str = Field(max_length=10)
    ok: Optional[bool] = None


class OpenExamIn(BaseModel):
    set_id: Optional[int] = None


# ── Rutas del alumno ─────────────────────────────────────────────────────────
def _student_auth(pin: str, request: Request) -> None:
    L._auth(pin, request)


@student.get("/aula")
def student_state(request: Request, pin: str = Query(..., max_length=8),
                  sid: str = Query(..., min_length=8, max_length=40, pattern=r"^[A-Za-z0-9_-]+$")) -> dict:
    _student_auth(pin, request)
    with _LOCK:
        z = _S["quiz"]
        ex = _S["exam"]
        mine = [{"text": q["text"], "status": "answered" if q["status"] == "answered" else "open"}
                for q in _S["questions"] if q["sid"] == sid and q["status"] != "hidden"][-5:]
        projected = next((q["text"] for q in reversed(_S["questions"]) if q["status"] == "projected"), None)
        return {"v": _S["ver"], "quiz": quiz_view(z, sid) if z else None, "archive_url": _archive_url(),
                "exam": {"id": ex["id"], "title": ex["title"], "mode": ex["mode"], "minutes": ex["minutes"],
                         "submitted": ex["id"] in _submitted(sid)} if ex else None,
                "lost": sid in _S["lost"] and time.monotonic() - _S["lost"][sid] <= LOST_TTL,
                "my_questions": mine, "projected": projected,
                "poll": poll_view(_S["poll"], sid) if _S["poll"] else None, "missed": len(_ready_missed(sid))}


def _archive_url() -> Optional[str]:
    """Dirección pública del Archivo de clase (si está publicado), para el enlace «con mi perfil»."""
    try:
        from app.lumi_archive import load_cfg, pages_url
        repo = load_cfg().get("repo")
        return pages_url(repo) if repo else None
    except Exception:
        return None


def _submitted(sid: str) -> set:
    try:
        with _tx() as c:
            return {r[0] for r in c.execute("SELECT set_id FROM aula_submissions WHERE sid=?", (sid,))}
    except Exception:
        return set()


_NICK_BAD = re.compile(r"(puta|puto|mierda|polla|coño|joder|gilipollas|cabr[oó]n|maric[oó]n|subnormal)", re.I)


@student.post("/aula/join")
def join(body: JoinIn, request: Request) -> dict:
    _student_auth(body.pin, request)
    nick = re.sub(r"\s+", " ", body.nick).strip()[:16]
    if len(nick) < 2 or _NICK_BAD.search(norm(nick)):
        nick = f"Jugador {secrets.randbelow(90) + 10}"
    with _LOCK:
        z = _S["quiz"]
        if not z or z["phase"] == "podium":
            raise HTTPException(409, "No hay ningún quiz abierto")
        taken = {p["nick"].lower() for s, p in z["players"].items() if s != body.sid}
        base, k = nick, 2
        while nick.lower() in taken:
            nick, k = f"{base} {k}", k + 1
        p = z["players"].setdefault(body.sid, {"nick": nick, "score": 0, "streak": 0, "factor": body.factor})
        p.update(nick=nick, factor=body.factor)
        _bump()
        return {"ok": True, "nick": nick}


@student.post("/aula/answer")
def answer(body: AnswerIn, request: Request) -> dict:
    _student_auth(body.pin, request)
    with _LOCK:
        z = _S["quiz"]
        if not z:
            raise HTTPException(409, "No hay ningún quiz")
        return quiz_answer(z, body.sid, body.q, body.choice)


@student.post("/signal")
def signal(body: SignalIn, request: Request) -> dict:
    _student_auth(body.pin, request)
    with _LOCK:
        if body.lost:
            _S["lost"][body.sid] = time.monotonic()
            _remember_missed(body.sid)
        else:
            _S["lost"].pop(body.sid, None)
        mark = _check_alert() if body.lost else None
        if mark:
            _S["pending_mark"] = mark
        return {"ok": True, "lost": body.lost}


@student.post("/ask")
def ask(body: AskIn, request: Request) -> dict:
    _student_auth(body.pin, request)
    text = scrub(re.sub(r"\s+", " ", body.text))
    if len(text) < 3:
        raise HTTPException(422, "Escribe tu pregunta")
    now = time.monotonic()
    with _LOCK:
        if now - _S["asked"].get(body.sid, -99) < 20:
            raise HTTPException(429, "Espera unos segundos antes de enviar otra pregunta")
        if sum(1 for q in _S["questions"] if q["sid"] == body.sid) >= 15:
            raise HTTPException(429, "Ya has enviado muchas preguntas en esta clase")
        _S["asked"][body.sid] = now
        _S["qseq"] += 1
        q = {"id": _S["qseq"], "sid": body.sid, "text": text, "status": "open", "ts": _now(), "group": _S["qseq"]}
        _S["questions"].append(q)
    _group_question(q)
    return {"ok": True}


SAME_Q = 0.86        # coseno e5 para «es la misma pregunta con otras palabras»


def _group_question(q: dict) -> None:
    """Spec 013: si otra pregunta pendiente dice lo mismo, se agrupan («3 personas preguntan esto»)."""
    try:
        from app import lumi_embed as E
        if not E.available():
            return
        others = [x for x in _S["questions"] if x is not q and x["status"] in ("open", "projected")]
        if not others:
            return
        m = E.embed([q["text"]] + [x["text"] for x in others], "query")
        s = m[1:] @ m[0]
        i = int(s.argmax())
        if s[i] >= SAME_Q:
            with _LOCK:
                q["group"] = others[i].get("group", others[i]["id"])
                _bump()
    except Exception:
        pass


def _open_exam_set() -> dict:
    ex = _S["exam"]
    if not ex:
        raise HTTPException(404, "No hay ningún examen abierto")
    return get_set(ex["id"])


@student.get("/exam")
def student_exam(request: Request, pin: str = Query(..., max_length=8)) -> dict:
    _student_auth(pin, request)
    s = _open_exam_set()
    practice = s.get("mode") == "practica"
    return {"id": s["id"], "title": s["title"], "mode": s.get("mode", "practica"), "minutes": s.get("minutes", 20),
            "questions": [public_q(q, with_hint=practice) for q in s["questions"]]}


@student.post("/exam/check")
def exam_check(body: CheckIn, request: Request) -> dict:
    _student_auth(body.pin, request)
    s = _open_exam_set()
    if s.get("mode") != "practica":
        raise HTTPException(403, "En modo evaluación no hay corrección hasta entregar")
    q = next((x for x in s["questions"] if x["id"] == body.q), None)
    if not q:
        raise HTTPException(404, "No existe esa pregunta")
    ok = grade(q, body.answer)
    right = q["answer"]
    if q["type"] == "mcq":
        right = q["options"][q["answer"]]
    elif q["type"] == "tf":
        right = "Verdadero" if q["answer"] else "Falso"
    return {"ok": ok, "answer": right, "explain": q.get("hint", "") if ok is False else ""}


@student.post("/exam/submit")
def exam_submit(body: SubmitIn, request: Request) -> dict:
    _student_auth(body.pin, request)
    s = _open_exam_set()
    name = re.sub(r"\s+", " ", body.name).strip()[:60]
    if s.get("mode") == "evaluacion" and len(name) < 2:
        raise HTTPException(422, "Escribe tu nombre para entregar el examen")
    answers = {k: v for k, v in body.answers.items() if isinstance(k, str) and len(k) <= 10}
    for k, v in answers.items():
        if isinstance(v, str):
            answers[k] = v[:2000]
    with _tx() as c:
        if c.execute("SELECT 1 FROM aula_submissions WHERE set_id=? AND sid=?", (s["id"], body.sid)).fetchone():
            raise HTTPException(409, "Ya has entregado este examen")
        c.execute("INSERT INTO aula_submissions(set_id,sid,name,answers,factor,created) VALUES(?,?,?,?,?,?)",
                  (s["id"], body.sid, name or "Anónimo", json.dumps(answers, ensure_ascii=False), body.factor, _now()))
    _bump()
    sc = score(s, answers, {})
    from app.lumi_learn import record
    for q in s["questions"]:
        if sc["detail"].get(q["id"]) is not None and q["id"] in answers:
            record("examen", body.sid, q, sc["detail"][q["id"]])
    out = {"ok": True}
    if s.get("show_score", True) or s.get("mode") == "practica":
        out.update(points=sc["points"], total=sc["total"], pending=sc["pending"])
    return out


def score(s: dict, answers: dict, grades: dict) -> dict:
    pts, pending, detail = 0, 0, {}
    for q in s["questions"]:
        ok = grades.get(q["id"]) if q["id"] in grades else grade(q, answers.get(q["id"]))
        if ok is None:
            pending += 1
        elif ok:
            pts += 1
        detail[q["id"]] = ok
    return {"points": pts, "total": len(s["questions"]), "pending": pending, "detail": detail}


# ── Rutas del profesor ───────────────────────────────────────────────────────
@router.get("/state")
def state(request: Request) -> dict:
    local_only(request)
    with _LOCK:
        z = _S["quiz"]
        mark = _S.pop("pending_mark", None)
        return {"live": L._info(), "connected": _connected(), "lost": lost_count(), "lost_ttl": LOST_TTL,
                "mark": mark, "marks": _S["marks"][-20:],
                "questions": [{k: q.get(k, q["id"]) for k in ("id", "text", "status", "ts", "group")} for q in _S["questions"] if q["status"] != "hidden"],
                "quiz": quiz_view(z) if z else None,
                "exam": _S["exam"], "submissions": _count_subs(_S["exam"]["id"]) if _S["exam"] else 0,
                "poll": poll_view(_S["poll"]) if _S["poll"] else None}


def _count_subs(set_id: int) -> int:
    with _tx() as c:
        return c.execute("SELECT COUNT(*) FROM aula_submissions WHERE set_id=?", (set_id,)).fetchone()[0]


@router.post("/mano")
def mano_levantada(request: Request) -> dict:
    """Spec 057: alguien ha levantado la mano ante la cámara del aula. Cuenta como una pregunta, sin decir quién."""
    local_only(request)
    now = time.monotonic()
    with _LOCK:
        if now - _S["asked"].get("camara", -99) < 8:
            return {"ok": True, "repetida": True}
        _S["asked"]["camara"] = now
        _S["qseq"] += 1
        _S["questions"].append({"id": _S["qseq"], "sid": "camara", "text": "✋ Alguien ha levantado la mano ante la cámara",
                                "status": "open", "ts": _now(), "group": _S["qseq"]})
    return {"ok": True}


@router.post("/questions/{qid}")
def question_status(qid: int, body: QStatusIn, request: Request) -> dict:
    local_only(request)
    with _LOCK:
        for q in _S["questions"]:
            if q["status"] == "projected" and body.status == "projected":
                q["status"] = "open"
        q = next((q for q in _S["questions"] if q["id"] == qid), None)
        if not q:
            raise HTTPException(404, "No existe")
        q["status"] = body.status
        _bump()
        return {"ok": True}


@router.post("/lost/reset")
def lost_reset(request: Request) -> dict:
    local_only(request)
    with _LOCK:
        _S["lost"].clear()
        _bump()
    return {"ok": True}


@router.get("/topics")
def topics(request: Request) -> dict:
    local_only(request)
    from app.lumi_study import content
    c = content()
    return {"topics": c.get("topics", []), "concepts": c.get("class_concepts", 0), "pairs": len(c.get("pairs", []))}


@router.post("/generate")
def gen(body: GenIn, request: Request) -> dict:
    local_only(request)
    qs = generate(body.topic, body.counts, adaptive=body.adaptive)
    if not qs:
        raise HTTPException(409, "Aún no hay conceptos suficientes: graba alguna clase o añade tarjetas en la zona de estudio.")
    return {"questions": qs}


@router.get("/sets")
def list_sets(request: Request, kind: Optional[str] = Query(None, pattern="^(quiz|exam)$")) -> dict:
    local_only(request)
    with _tx() as c:
        rows = c.execute("SELECT * FROM aula_sets WHERE 1=1" + (" AND kind=?" if kind else "") + _course_sql() + " ORDER BY updated DESC",
                         ((kind,) if kind else ()) + _course_args()).fetchall()
        subs = dict(c.execute("SELECT set_id, COUNT(*) FROM aula_submissions GROUP BY set_id").fetchall())
    out = []
    for r in rows:
        s = _row(r)
        out.append({k: s.get(k) for k in ("id", "kind", "title", "archive", "mode", "minutes", "time", "updated", "course_id")}
                   | {"n": len(s["questions"]), "submissions": subs.get(r["id"], 0)})
    return {"sets": out}


@router.get("/sets/{set_id}")
def read_set(set_id: int, request: Request) -> dict:
    local_only(request)
    return get_set(set_id)


@router.post("/sets")
def create_set(body: SetIn, request: Request) -> dict:
    local_only(request)
    qs = clean_questions(body.questions)
    if not qs:
        raise HTTPException(422, "Añade al menos una pregunta completa")
    return save_set(body.kind, body.title.strip(), {"questions": qs, "mode": body.mode, "minutes": body.minutes,
                                                    "time": body.time, "show_score": body.show_score}, archive=body.archive)


@router.put("/sets/{set_id}")
def update_set(set_id: int, body: SetIn, request: Request) -> dict:
    local_only(request)
    qs = clean_questions(body.questions)
    if not qs:
        raise HTTPException(422, "Añade al menos una pregunta completa")
    return save_set(body.kind, body.title.strip(), {"questions": qs, "mode": body.mode, "minutes": body.minutes,
                                                    "time": body.time, "show_score": body.show_score}, set_id, body.archive)


@router.delete("/sets/{set_id}")
def delete_set(set_id: int, request: Request) -> dict:
    local_only(request)
    with _LOCK:
        if _S["exam"] and _S["exam"]["id"] == set_id:
            _S["exam"] = None
            _bump()
    with _tx() as c:
        c.execute("DELETE FROM aula_submissions WHERE set_id=?", (set_id,))
        c.execute("DELETE FROM aula_sets WHERE id=?", (set_id,))
    return {"ok": True}


# Quiz
@router.post("/quiz/start")
def quiz_start(body: QuizStartIn, request: Request) -> dict:
    local_only(request)
    if body.set_id:
        s = get_set(body.set_id)
        qs, title, t = s["questions"], s["title"], s.get("time", body.time)
    else:
        qs, title, t = clean_questions(body.questions or []), body.title, body.time
    # el quiz solo usa preguntas con opciones (test, verdadero/falso y frases con opciones)
    qs = [q for q in qs if q["type"] in ("mcq", "tf") or (q["type"] == "cloze" and len(q.get("choices") or []) >= 2)]
    if not qs:
        raise HTTPException(422, "El quiz necesita preguntas tipo test, verdadero/falso o frases con opciones")
    with _LOCK:
        n = min(body.count or len(qs), len(qs))
        adaptive = body.adaptive and len(qs) > 1
        _S["quiz"] = {"id": secrets.token_hex(4), "set_id": body.set_id, "title": title.strip() or "Aula Quiz",
                      "questions": [] if adaptive else qs[:n], "pool": list(qs) if adaptive else [], "target": n,
                      "adaptive": adaptive, "time": t, "idx": -1, "phase": "lobby", "players": {}, "answers": {}, "t0": 0.0}
        _bump()
        return quiz_view(_S["quiz"])


def _adaptive_pick(z: dict) -> dict:
    """Siguiente pregunta del quiz adaptativo: el concepto con menos dominio, contando también cómo va ESTE quiz
    (BKT de la clase con las respuestas de ahora). Evita repetir el mismo concepto seguido."""
    from app import lumi_ml as M
    from app.lumi_learn import mastery_map, priority
    known = mastery_map()
    live: dict = {}
    for q in z["questions"]:
        ans = z["answers"].get(q["id"], {})
        if ans:
            k = M._norm(q.get("concept", ""))
            p = live.get(k, priority(q.get("concept", ""), known))
            for a in ans.values():
                p = M.bkt_update(p, a["ok"])
            live[k] = p
    last = M._norm(z["questions"][-1].get("concept", "")) if z["questions"] else None

    def score(q):
        k = M._norm(q.get("concept", ""))
        return (k == last and len(z["pool"]) > 1, live.get(k, priority(q.get("concept", ""), known)), random.random())

    q = min(z["pool"], key=score)
    z["pool"].remove(q)
    q = {**q, "id": f"q{len(z['questions']) + 1}"}
    return q


@router.post("/quiz/act")
def quiz_act(body: QuizActIn, request: Request) -> dict:
    local_only(request)
    with _LOCK:
        z = _S["quiz"]
        if not z:
            raise HTTPException(409, "No hay quiz")
        if body.action == "close":
            _S["quiz"] = None
            _bump()
            return {"closed": True}
        if body.action == "kick" and body.nick:           # apodo inadecuado: pasa a anónimo
            for p in z["players"].values():
                if p["nick"] == body.nick:
                    p["nick"] = f"Jugador {secrets.randbelow(90) + 10}"
        elif body.action == "reveal" and z["phase"] == "question":
            z["phase"] = "reveal"
        elif body.action == "next":
            if z["idx"] + 1 >= z.get("target", len(z["questions"])) or (z.get("adaptive") and not z["pool"]):
                body.action = "end"
            else:
                if z.get("adaptive"):
                    z["questions"].append(_adaptive_pick(z))
                z["idx"] += 1
                z["phase"] = "question"
                z["t0"] = time.monotonic()
        if body.action == "end" and z["phase"] != "podium":
            z["phase"] = "podium"
            z["summary"] = quiz_finish(z)
        _bump()
        return quiz_view(z)


# Exámenes
@router.post("/exam/open")
def exam_open(body: OpenExamIn, request: Request) -> dict:
    local_only(request)
    with _LOCK:
        if body.set_id is None:
            _S["exam"] = None
        else:
            s = get_set(body.set_id)
            if s["kind"] != "exam":
                raise HTTPException(422, "Eso no es un examen")
            _S["exam"] = {"id": s["id"], "title": s["title"], "mode": s.get("mode", "practica"), "minutes": s.get("minutes", 20),
                          "opened": _now()}
        _bump()
        return {"exam": _S["exam"]}


@router.get("/sets/{set_id}/results")
def results(set_id: int, request: Request) -> dict:
    local_only(request)
    s = get_set(set_id)
    with _tx() as c:
        rows = c.execute("SELECT * FROM aula_submissions WHERE set_id=? ORDER BY created", (set_id,)).fetchall()
    subs, per_q = [], {q["id"]: [0, 0] for q in s["questions"]}
    for r in rows:
        ans, grades = json.loads(r["answers"]), json.loads(r["grades"])
        sc = score(s, ans, grades)
        for qid, ok in sc["detail"].items():
            if ok is not None:
                per_q[qid][0] += int(ok)
                per_q[qid][1] += 1
        subs.append({"id": r["id"], "name": r["name"], "created": r["created"], "factor": r["factor"], **sc, "answers": ans})
    return {"set": s, "submissions": subs,
            "per_question": {k: (round(a / b, 2) if b else None) for k, (a, b) in per_q.items()}}


@router.post("/submissions/{sub_id}/grade")
def grade_sub(sub_id: int, body: GradeIn, request: Request) -> dict:
    local_only(request)
    with _tx() as c:
        r = c.execute("SELECT grades FROM aula_submissions WHERE id=?", (sub_id,)).fetchone()
        if not r:
            raise HTTPException(404, "No existe")
        g = json.loads(r["grades"])
        if body.ok is None:
            g.pop(body.q, None)
        else:
            g[body.q] = body.ok
        c.execute("UPDATE aula_submissions SET grades=? WHERE id=?", (json.dumps(g), sub_id))
    return {"ok": True}


@router.post("/submissions/{sub_id}/groq")
async def groq_grade(sub_id: int, request: Request) -> dict:
    """Solo al pulsarlo el profesor: envía a Groq la pregunta, la respuesta modelo y la del alumno (sin nombre)."""
    local_only(request)
    from app import ai_clients
    with _tx() as c:
        r = c.execute("SELECT * FROM aula_submissions WHERE id=?", (sub_id,)).fetchone()
    if not r:
        raise HTTPException(404, "No existe")
    s = get_set(r["set_id"])
    ans, grades = json.loads(r["answers"]), json.loads(r["grades"])
    todo = [q for q in s["questions"] if q["type"] == "explain" and q["id"] not in grades and str(ans.get(q["id"], "")).strip()]
    feedback = {}
    for q in todo:
        prompt = ("Eres un profesor que corrige con justicia y amabilidad. Pregunta: " + q["prompt"] +
                  "\nRespuesta de referencia: " + q["answer"] + "\nRespuesta del alumno: " + scrub(str(ans[q["id"]]))[:1500] +
                  '\nResponde SOLO con JSON: {"ok": true|false, "feedback": "una frase en español"}. '
                  "ok=true si la idea principal es correcta aunque use otras palabras.")
        try:
            txt = await ai_clients.groq_text(prompt)
        except Exception as e:
            raise HTTPException(503, f"Groq no está disponible: {e}") from e
        m = re.search(r"\{.*\}", txt, re.S)
        try:
            d = json.loads(m.group(0)) if m else {}
        except ValueError:
            d = {}
        if isinstance(d.get("ok"), bool):
            grades[q["id"]] = d["ok"]
            feedback[q["id"]] = str(d.get("feedback", ""))[:240]
    with _tx() as c:
        c.execute("UPDATE aula_submissions SET grades=? WHERE id=?", (json.dumps(grades), sub_id))
    return {"graded": len(feedback), "feedback": feedback}


@router.get("/sets/{set_id}/print", response_class=HTMLResponse)
def print_set(set_id: int, request: Request, big: int = 0, key: int = 0, easy: int = 0) -> str:
    """Versión imprimible (Imprimir → Guardar como PDF). big=letra grande, easy=lectura fácil, key=con soluciones."""
    local_only(request)
    s = get_set(set_id)
    e = lambda t: (str(t).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))
    fs = "17pt" if big else "12pt"
    items = []
    for i, q in enumerate(s["questions"], 1):
        body = ""
        if q["type"] in ("mcq", "tf"):
            body = "".join(f'<li>☐ {e(o)}</li>' for o in q["options"])
            body = f'<ol type="A" class="opts">{body}</ol>'
        elif q["type"] in ("cloze", "short"):
            body = '<div class="line"></div>'
        else:
            body = '<div class="line"></div>' * (4 if not easy else 6)
        sol = ""
        if key:
            a = q["answer"]
            a = q["options"][a] if q["type"] == "mcq" else ("Verdadero" if a else "Falso") if q["type"] == "tf" else a
            sol = f'<p class="key">✔ {e(a)}</p>'
        items.append(f'<section class="q"><h3>{i}. {e(q["prompt"])}</h3>{body}{sol}</section>')
    return f"""<!doctype html><html lang="es"><head><meta charset="utf-8"><title>{e(s['title'])}</title>
<style>
@page{{margin:18mm}}body{{font-family:{'Verdana,' if easy or big else ''}system-ui,sans-serif;font-size:{fs};line-height:{1.9 if easy else 1.5};
color:#000;max-width:46em;margin:0 auto;padding:1em}}
header{{border-bottom:2px solid #000;margin-bottom:1em}}h1{{font-size:1.4em;margin:.2em 0}}.meta{{display:flex;gap:2em;flex-wrap:wrap}}
.q{{break-inside:avoid;margin:0 0 {'2.2em' if easy else '1.2em'}}}h3{{font-size:1em;margin:0 0 .4em}}
.opts{{list-style:none;padding-left:.5em}}.opts li{{margin:.25em 0}}.line{{border-bottom:1px solid #555;height:{'2.4em' if easy else '1.8em'}}}
.key{{color:#05603a;font-weight:bold}}.tip{{font-size:.85em;border:1px solid #999;padding:.5em;border-radius:6px}}
@media screen{{body{{background:#f4f4f4}}.sheet{{background:#fff;padding:2em;box-shadow:0 2px 12px #0002}}.no-print{{margin:1em 0}}}}
@media print{{.no-print{{display:none}}}}
</style></head><body><div class="no-print"><button onclick="print()">🖨 Imprimir o guardar como PDF</button></div><div class="sheet">
<header><h1>{e(s['title'])}{' — SOLUCIONES' if key else ''}</h1>
<div class="meta"><span>Nombre: ____________________________</span><span>Fecha: ___________</span>
<span>Tiempo: {s.get('minutes', 20)} min</span></div></header>
{'<p class="tip">Lee despacio. Una pregunta cada vez. Puedes pedir que te lean el enunciado.</p>' if easy else ''}
{''.join(items)}</div></body></html>"""


# ── Estáticos ────────────────────────────────────────────────────────────────
_TYPES = {".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8"}


@router.get("/static/{name}")
def teacher_static(name: str, request: Request):
    local_only(request)
    if name not in ("profesor.js", "profesor.css"):
        raise HTTPException(404, "No existe")
    return FileResponse(STATIC / name, media_type=_TYPES[Path(name).suffix], headers={"Cache-Control": "no-cache"})


@page_router.get("/alumno-aula.js")
def student_js():
    return FileResponse(STATIC / "alumno.js", media_type=_TYPES[".js"], headers={"Cache-Control": "no-cache"})


@page_router.get("/alumno-malla.js")
def student_mesh_js():
    return FileResponse(STATIC / "malla.js", media_type="application/javascript", headers={"Cache-Control": "no-cache"})


@page_router.get("/alumno-aula.css")
def student_css():
    return FileResponse(STATIC / "alumno.css", media_type=_TYPES[".css"], headers={"Cache-Control": "no-cache"})


# ══ Spec 011 ═════════════════════════════════════════════════════════════════
# ── Encuestas rápidas y nube de palabras ─────────────────────────────────────
from collections import Counter, deque  # noqa: E402

POLL_PRESET = {"yn": ["Sí", "No"], "scale": ["1", "2", "3", "4", "5"]}


class PollIn(BaseModel):
    kind: str = Field(pattern="^(yn|scale|choice|words)$")
    question: str = Field(min_length=1, max_length=200)
    options: list[str] = Field(default_factory=list, max_length=6)


class PollActIn(BaseModel):
    action: str = Field(pattern="^(close|open|clear|hide|end)$")
    word: Optional[str] = Field(None, max_length=40)


class VoteIn(PinIn):
    value: Any = None


def _poll_counts(p: dict) -> dict:
    votes = list(p["votes"].values())
    if p["kind"] == "words":
        c: Counter = Counter()
        shown: dict = {}
        for v in votes:
            for w in v:
                k = norm(w)
                if k and k not in p["hidden"]:
                    c[k] += 1
                    shown.setdefault(k, w)
        return {"words": [{"w": shown[k], "n": n} for k, n in c.most_common(40)]}
    counts = [0] * len(p["options"])
    for v in votes:
        if 0 <= v < len(counts):
            counts[v] += 1
    out = {"counts": counts}
    if p["kind"] == "scale" and votes:
        out["mean"] = round(sum(v + 1 for v in votes) / len(votes), 1)
    return out


def _log_poll(p: dict) -> None:
    """Spec 016: guarda el resultado de cada encuesta al cerrarla (para ver cómo evoluciona la comprensión). Sin votos, nada."""
    if not p or not p["votes"] or p["kind"] == "words":
        return
    try:
        from app.lumi_cursos import active_id
        with _tx() as c:
            c.execute("INSERT INTO aula_poll_log(poll,ts,kind,question,options,result,total,course_id) VALUES(?,?,?,?,?,?,?,?) "
                      "ON CONFLICT(poll) DO UPDATE SET ts=excluded.ts, result=excluded.result, total=excluded.total",
                      (str(p["id"]), _now(), p["kind"], p["question"], json.dumps(p["options"], ensure_ascii=False),
                       json.dumps(_poll_counts(p), ensure_ascii=False), len(p["votes"]), active_id()))
    except Exception:
        pass


def poll_view(p: dict, sid: Optional[str] = None) -> dict:
    v = {"id": p["id"], "kind": p["kind"], "question": p["question"], "options": p["options"], "open": p["open"],
         "n": len(p["votes"])}
    if sid is None or not p["open"]:                 # los móviles ven el resultado cuando el profesor cierra
        v.update(_poll_counts(p))
    if sid is not None:
        v["mine"] = p["votes"].get(sid)
    return v


def _clean_words(value: Any) -> list[str]:
    raw = str(value or "")
    words = [w for w in re.split(r"[,;\n]+", raw) if w.strip()][:3]
    out = []
    for w in words:
        w = re.sub(r"\s+", " ", re.sub(r"[^\w\sáéíóúüñÁÉÍÓÚÜÑ-]", "", w)).strip()[:30]
        if len(w) >= 2 and not _NICK_BAD.search(norm(w)):
            out.append(w)
    return out


@student.post("/poll/vote")
def vote(body: VoteIn, request: Request) -> dict:
    _student_auth(body.pin, request)
    with _LOCK:
        p = _S["poll"]
        if not p or not p["open"]:
            raise HTTPException(409, "La encuesta está cerrada")
        if p["kind"] == "words":
            ws = _clean_words(body.value)
            if not ws:
                raise HTTPException(422, "Escribe una palabra (sin palabrotas)")
            p["votes"][body.sid] = ws
        else:
            v = body.value
            if not isinstance(v, int) or isinstance(v, bool) or not 0 <= v < len(p["options"]):
                raise HTTPException(422, "Elige una opción")
            p["votes"][body.sid] = v
        _bump()
        return {"ok": True}


@router.post("/poll/start")
def poll_start(body: PollIn, request: Request) -> dict:
    local_only(request)
    opts = POLL_PRESET.get(body.kind) or [o.strip()[:80] for o in body.options if o.strip()]
    if body.kind == "choice" and len(opts) < 2:
        raise HTTPException(422, "Pon al menos dos opciones")
    with _LOCK:
        _S["poll"] = {"id": secrets.token_hex(4), "kind": body.kind, "question": body.question.strip(),
                      "options": [] if body.kind == "words" else opts, "open": True, "votes": {}, "hidden": set()}
        _bump()
        return poll_view(_S["poll"])


@router.post("/poll/act")
def poll_act(body: PollActIn, request: Request) -> dict:
    local_only(request)
    with _LOCK:
        p = _S["poll"]
        if not p:
            raise HTTPException(409, "No hay encuesta")
        if body.action in ("end", "close"):
            _log_poll(p)
        if body.action == "end":
            _S["poll"] = None
            _bump()
            return {"closed": True}
        if body.action == "close":
            p["open"] = False
        elif body.action == "open":
            p["open"] = True
        elif body.action == "clear":
            p["votes"].clear()
            p["hidden"].clear()
            p["open"] = True
        elif body.action == "hide" and body.word:
            p["hidden"].add(norm(body.word))
        _bump()
        return poll_view(p)


# ── «Lo que me perdí» ────────────────────────────────────────────────────────
MISSED_AFTER = 40            # segundos que esperamos tras el aviso para tener también lo que vino después
_HIST: deque = deque(maxlen=3000)


def _on_publish(ev: dict) -> None:
    if ev.get("type") == "end":                     # termina la emisión: se olvida todo
        _HIST.clear()
        _S["missed"].clear()
        return
    if not ev.get("type") and ev.get("text"):
        _HIST.append({"t": time.time(), "who": ev.get("who", ""), "text": ev["text"]})


if _on_publish not in L._hooks:
    L._hooks.append(_on_publish)


def _remember_missed(sid: str) -> None:
    m = _S["missed"].setdefault(sid, [])
    now = time.time()
    if not m or now - m[-1] > 60:
        m.append(now)
        del m[:-10]


def _ready_missed(sid: str) -> list[float]:
    now = time.time()
    return [t for t in _S["missed"].get(sid, []) if now - t >= MISSED_AFTER]


def easy(definition: str) -> str:
    """Lectura fácil: la primera frase y como mucho 22 palabras."""
    first = re.split(r"(?<=[.;:])\s", definition.strip(), maxsplit=1)[0]
    w = first.split()
    return " ".join(w[:22]).rstrip(".,;:") + ("…" if len(w) > 22 else ".")


def missed_moment(t: float, pairs: list[dict], rnd: random.Random) -> dict:
    lines = [h for h in _HIST if t - 75 <= h["t"] <= t + MISSED_AFTER][-14:]
    text = " " + norm(" ".join(h["text"] for h in lines)) + " "
    found, seen = [], set()
    for p in sorted(pairs, key=lambda p: -len(p["term"])):
        k = norm(p["term"])
        if len(k) >= 3 and k not in seen and f" {k} " in text:
            seen.add(k)
            found.append(p)
        if len(found) >= 3:
            break
    concepts, quiz = [], []
    for p in found:
        concepts.append({"term": p["term"], "easy": easy(p["definition"]), "definition": p["definition"]})
        wrong = [x["definition"] for x in pairs if norm(x["term"]) != norm(p["term"])]
        opts = [p["definition"]] + rnd.sample(wrong, min(2, len(wrong)))
        if len(opts) >= 2:
            opts = rnd.sample(opts, len(opts))
            quiz.append({"prompt": f"¿Qué es «{p['term']}»?", "options": opts, "answer": opts.index(p["definition"]), "concept": p["term"]})
    return {"ts": datetime.fromtimestamp(t).strftime("%H:%M"), "t": int(t),
            "lines": [{"who": h["who"], "text": h["text"]} for h in lines], "concepts": concepts, "quiz": quiz}


@student.get("/missed")
def missed(request: Request, pin: str = Query(..., max_length=8),
           sid: str = Query(..., min_length=8, max_length=40, pattern=r"^[A-Za-z0-9_-]+$")) -> dict:
    _student_auth(pin, request)
    ts = _ready_missed(sid)
    if not ts:
        return {"moments": []}
    try:
        from app.lumi_study import content
        pairs = [p for p in _course_scope(content()).get("pairs", []) if p.get("source") != "lumi"]
    except Exception:
        pairs = []
    rnd = random.Random(sid)
    return {"moments": [missed_moment(t, pairs, rnd) for t in ts]}
