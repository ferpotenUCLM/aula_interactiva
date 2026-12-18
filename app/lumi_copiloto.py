# -*- coding: utf-8 -*-
"""
Copiloto en directo (spec 015), 100 % local y por reglas: no usa IA externa ni envía nada fuera.

Mientras das clase, la pantalla del profesor pregunta cada ~15 s con lo que acabas de decir (últimos minutos),
tu ritmo y la jerga sin explicar. El servidor lo cruza con el termómetro de dudas, las preguntas anónimas
(agrupadas por significado), las encuestas, el dominio de cada concepto (BKT) y los conceptos de clase, y
devuelve sugerencias ordenadas por prioridad, cada una con acciones de un toque. Tú decides: nada se lanza solo.
"""
from __future__ import annotations

import re
import time
from typing import Optional

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from app import lumi_ml as M
from app.lumi_share import local_only

router = APIRouter(prefix="/copiloto", tags=["copiloto"])

QUIET_MIN = 20          # minutos sin ninguna interacción con la clase antes de sugerir una
WEAK = 0.5              # dominio BKT por debajo del cual un concepto es «flojo»
_SEEN: dict = {"poll": None, "quiz": None, "last": None, "start": None}


class CopilotIn(BaseModel):
    texts: list[str] = Field(default_factory=list, max_length=200)      # lo dicho en los últimos minutos
    wpm: Optional[int] = Field(None, ge=0, le=600)
    jerga: list[str] = Field(default_factory=list, max_length=20)        # palabras raras sin explicar
    minutes: float = Field(0, ge=0, le=1440)                             # minutos de clase grabando


def _concepts() -> list[dict]:
    from app.lumi_study import _tx
    try:
        with _tx() as c:
            rows = c.execute("SELECT term, definition, topic FROM study_concepts WHERE status='ok' ORDER BY id DESC").fetchall()
    except Exception:
        return []
    seen, out = set(), []
    for r in rows:
        k = M._norm(r["term"]).strip()
        if k and k not in seen:
            seen.add(k)
            out.append({"term": r["term"], "definition": r["definition"], "topic": r["topic"], "key": k})
    return out


def mentioned(texts: list[str], concepts: list[dict]) -> list[dict]:
    """Conceptos de clase nombrados en lo último que has dicho, del más reciente al más antiguo."""
    out, seen = [], set()
    for t in reversed(texts):
        low = M._norm(t)
        hits = []
        for c in concepts:
            if c["key"] in seen:
                continue
            found = list(re.finditer(r"\b" + re.escape(c["key"]) + r"(?:es|s)?\b", low))
            if found:
                hits.append((found[-1].start(), c))
        for _pos, c in sorted(hits, key=lambda x: -x[0]):          # dentro de la frase, lo último dicho primero
            seen.add(c["key"])
            out.append(c)
    return out


def _interactions(now: float) -> Optional[float]:
    """Minutos desde la última interacción con la clase (encuesta o quiz lanzados), vigilando el estado del aula."""
    from app import lumi_aula as A
    p, z = A._S.get("poll"), A._S.get("quiz")
    for k, x in (("poll", p), ("quiz", z)):
        xid = x["id"] if x else None
        if xid and xid != _SEEN[k]:
            _SEEN[k] = xid
            _SEEN["last"] = now
    if (p and p.get("open")) or (z and z.get("phase") not in (None, "podium")):
        _SEEN["last"] = now
    return None if _SEEN["last"] is None else (now - _SEEN["last"]) / 60


def suggest(body: CopilotIn, now: Optional[float] = None) -> list[dict]:
    from app import lumi_aula as A
    now = time.monotonic() if now is None else now
    concepts = _concepts()
    said = mentioned(body.texts, concepts)
    last = said[0] if said else None
    out: list[dict] = []

    def concept_action(c: dict, label: str = "📘 Mostrar la definición") -> dict:
        return {"do": "concept", "label": label, "term": c["term"], "definition": c["definition"]}

    def yn(question: str) -> dict:
        return {"do": "poll_yn", "label": "📊 Preguntar sí/no", "question": question[:200]}

    # 1 · Se están perdiendo
    lost, conn = A.lost_count(), max(A._connected(), 1)
    if lost >= 2 and lost >= conn * .15:
        about = last["term"] if last else (body.jerga[0] if body.jerga else None)
        acts = [yn(f"¿Habéis entendido «{about}»?" if about else "¿Me seguís?")]
        if last:
            acts.insert(0, concept_action(last))
        acts.append({"do": "ok", "label": "Lo explico de otra forma"})
        out.append({"id": f"lost:{about or ''}", "prio": 100, "icon": "🤔",
                    "title": f"{lost} de {A._connected()} no se están enterando",
                    "text": (f"Justo después de hablar de «{about}». " if about else "") +
                            ("Ibas rápido. " if body.wpm and body.wpm > 165 else "") + "¿Paras un momento?",
                    "actions": acts})

    # 2 · Varias personas preguntan lo mismo
    groups: dict = {}
    for q in A._S.get("questions", []):
        if q["status"] == "open":
            groups.setdefault(q.get("group", q["id"]), []).append(q)
    for g, qs in sorted(groups.items(), key=lambda kv: -len(kv[1])):
        if len(qs) >= 2:
            out.append({"id": f"qgroup:{g}:{len(qs)}", "prio": 80, "icon": "✋",
                        "title": f"{len(qs)} personas preguntan lo mismo", "text": f"«{qs[0]['text']}»",
                        "actions": [{"do": "project_q", "label": "📣 Proyectar y responder", "qid": qs[0]["id"], "text": qs[0]["text"],
                                     "ids": [x["id"] for x in qs]}, {"do": "dudas", "label": "Ver dudas"}]})
            break

    # 3 · Encuesta cerrada con mucha gente diciendo que no
    p = A._S.get("poll")
    if p and p["kind"] == "yn" and not p["open"]:
        votes = list(p["votes"].values())
        no = sum(1 for v in votes if v == 1)
        if len(votes) >= 3 and no / len(votes) >= .4:
            m = re.search(r"«([^»]+)»", p["question"])
            c = next((x for x in concepts if m and x["key"] == M._norm(m.group(1)).strip()), None)
            acts = [concept_action(c, "📘 Volver a la definición")] if c else []
            acts.append({"do": "ok", "label": "Pongo otro ejemplo"})
            out.append({"id": f"pollno:{p['id']}", "prio": 90, "icon": "📊",
                        "title": f"El {round(100 * no / len(votes))} % ha dicho que no",
                        "text": f"En «{p['question']}». Merece la pena repasarlo antes de seguir.", "actions": acts})

    # 4 · Hablas de un concepto que la clase domina poco
    if last:
        from app.lumi_learn import mastery_map
        m = mastery_map().get(M._norm(last["term"]))
        if m is not None and m < WEAK:
            out.append({"id": f"weak:{last['key']}", "prio": 60, "icon": "🧠",
                        "title": f"«{last['term']}» cuesta a la clase",
                        "text": f"Lo domina un {round(m * 100)} % según sus respuestas. Un ejemplo o una comprobación rápida ayudan.",
                        "actions": [concept_action(last), {"do": "quiz", "label": "🎯 Mini-quiz de 3", "topic": last["topic"]},
                                    {"do": "ok", "label": "Entendido"}]})

    # 5 · Jerga sin explicar
    if len(body.jerga) >= 2:
        known = {c["key"]: c for c in concepts}
        acts = [concept_action(known[M._norm(w)]) for w in body.jerga if M._norm(w) in known][:1]
        acts.append({"do": "ok", "label": "Ahora lo explico"})
        out.append({"id": "jerga:" + ",".join(sorted(M._norm(w) for w in body.jerga[:3])), "prio": 50, "icon": "🧩",
                    "title": "Palabras técnicas sin explicar",
                    "text": "Has dicho " + ", ".join(f"«{w}»" for w in body.jerga[:3]) + " sin definirlas.", "actions": acts})

    # 6 · Vas demasiado rápido (sin que nadie se haya perdido todavía)
    if body.wpm and body.wpm > 195 and not any(s["id"].startswith("lost:") for s in out):
        out.append({"id": "pace", "prio": 40, "icon": "⏱", "title": f"Vas a {body.wpm} palabras por minuto",
                    "text": "Por encima de 195 cuesta seguir los subtítulos. Una pausa breve ayuda.",
                    "actions": [{"do": "ok", "label": "Bajo el ritmo"}]})

    # 7 · Mucho rato sin interacción
    idle = _interactions(now)
    quiet = body.minutes if idle is None else min(idle, body.minutes)
    if body.minutes >= QUIET_MIN and quiet >= QUIET_MIN:
        topic = last["topic"] if last else None
        acts = [yn(f"¿Vamos bien con «{last['term']}»?" if last else "¿Vamos bien hasta aquí?")]
        acts.append({"do": "quiz", "label": "🎯 Mini-quiz de 3", "topic": topic})
        out.append({"id": f"quiet:{int(quiet // 10)}", "prio": 30, "icon": "💬",
                    "title": f"{int(quiet)} minutos sin participación",
                    "text": "Una pregunta rápida reactiva la atención y te dice si te siguen.", "actions": acts})

    return sorted(out, key=lambda s: -s["prio"])


@router.post("")
def copiloto(body: CopilotIn, request: Request) -> dict:
    local_only(request)
    return {"suggestions": suggest(body)}
