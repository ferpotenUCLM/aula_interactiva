# -*- coding: utf-8 -*-
"""
Crónica del curso (spec 016): la «arqueología» de las clases, 100 % local y gratis.

Las clases guardadas son los restos; lo que reconstruimos:
  1. Línea temporal: temas de cada clase, conceptos que aparecen, desaparecen o vuelven, y «giros» del curso
     (divergencia de Jensen-Shannon entre la distribución de temas de una clase y la de las anteriores).
  2. Mapa temporal: qué conceptos se relacionan, desde cuándo, y los fragmentos que lo respaldan.
  3. Definiciones que cambian: el mismo concepto explicado de forma distinta en dos clases.
  4. «¿Cuándo dijimos…?»: búsqueda con evidencias (solo fragmentos originales, nunca texto inventado).
  5. Agenda: fechas y avisos dichos en clase (exámenes, entregas…) con la frase original.
  6. Comprensión de la clase: dominio de cada concepto semana a semana y encuestas sí/no repetidas.
Nada sale del ordenador: no usa Groq ni ninguna API.
"""
from __future__ import annotations

import contextvars
import json
import functools
import re
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Query, Request
from fastapi.responses import FileResponse

from app import lumi_ml as M
from app.lumi_share import local_only

router = APIRouter(prefix="/cronica", tags=["cronica"])
page_router = APIRouter(include_in_schema=False)
STATIC = Path(__file__).resolve().parent / "cronica_static"

GAP = 2              # clases seguidas sin mencionar algo para que «desaparezca» o «vuelva»
WINDOW = 180         # segundos para que dos conceptos cuenten como relacionados en una clase
DEF_SIM = 0.86       # e5, comparando solo lo que viene tras «X es…»: por debajo, la definición «cambia»
DEF_JAC = 0.2        # sin modelo: solapamiento de palabras de contenido por debajo de esto
_MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
_MES_C = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
_DIAS = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"]


# ── Curso de ejemplo (?demo=1): para enseñar la crónica sin datos reales; no toca la base de datos ──
_DEMO = contextvars.ContextVar("cronica_demo", default=False)


def _ds(sid: str, day: int, lines: list[str]) -> list[dict]:
    return [{"session": sid, "ts": f"2026-10-{day:02d}T10:{2 * i:02d}:00", "who": "Profe", "kind": "audio", "text": t} for i, t in enumerate(lines)]


DEMO_SESSIONS = {
    "d1": _ds("d1", 5, ["Hoy empezamos la asignatura con los requisitos del sistema.", "Un requisito es una condición que el sistema debe cumplir.",
                        "Un actor es un rol externo que interactúa con el sistema.", "Cada caso de uso describe lo que hace un actor con el sistema.",
                        "Los requisitos funcionales dicen qué hace el sistema."]),
    "d2": _ds("d2", 7, ["Seguimos con el caso de uso y sus actores.", "El examen parcial será el 30 de octubre.",
                        "Un caso de uso tiene un flujo principal y flujos alternativos.", "El actor principal inicia el caso de uso.",
                        "Los requisitos no funcionales hablan de rendimiento y seguridad."]),
    "d3": _ds("d3", 12, ["Repasamos el caso de uso de iniciar sesión.", "La entrega de la práctica 1 es el jueves que viene.",
                         "Cada actor tiene objetivos dentro del caso de uso.", "Un requisito mal escrito genera ambigüedad."]),
    "d4": _ds("d4", 14, ["Cambiamos de bloque: redes de computadores.", "La latencia es el tiempo que tarda un dato en llegar.",
                         "Medimos la latencia con ping.", "El ancho de banda es la cantidad de datos por segundo.", "Una red con mucha latencia va lenta."]),
    "d5": _ds("d5", 19, ["Más sobre latencia y ancho de banda.", "Ojo: el examen parcial se retrasa al 6 de noviembre.",
                         "La latencia alta molesta en videollamadas.", "El protocolo TCP retransmite los paquetes perdidos.",
                         "TCP y la latencia se llevan mal en redes móviles."]),
    "d6": _ds("d6", 21, ["Hoy protocolos: TCP frente a UDP.", "UDP no retransmite, por eso tiene menos latencia.",
                         "El ancho de banda y la latencia en 5G.", "Cerramos el bloque de redes."]),
    "d7": _ds("d7", 26, ["Volvemos a requisitos para el proyecto.", "El actor es la persona que escribe las pruebas automáticas del equipo de calidad.",
                         "Cada caso de uso necesita al menos un actor.", "La tutoría de proyecto será el día 29.",
                         "Revisad los requisitos del proyecto antes de la tutoría."]),
}
DEMO_CONCEPTS = [("Requisito", "Condición que el sistema debe cumplir.", "Requisitos"),
                 ("Actor", "Rol externo que interactúa con el sistema.", "Requisitos"),
                 ("Caso de uso", "Descripción de lo que hace un actor con el sistema.", "Requisitos"),
                 ("Latencia", "Tiempo que tarda un dato en llegar.", "Redes"),
                 ("Ancho de banda", "Cantidad de datos por segundo.", "Redes"),
                 ("TCP", "Protocolo fiable que retransmite paquetes.", "Redes"),
                 ("UDP", "Protocolo sin retransmisión.", "Redes")]


def _demo_comprehension() -> dict:
    def pts(vals):
        return [{"day": f"2026-10-{d:02d}", "mastery": m, "accuracy": a, "answers": n} for d, m, a, n in vals]
    return {"concepts": [
        {"concept": "Latencia", "points": pts([(14, .38, .4, 15), (19, .52, .6, 14), (21, .71, .8, 15)]), "trend": .33},
        {"concept": "Caso de uso", "points": pts([(7, .45, .5, 16), (12, .66, .75, 16), (26, .83, .9, 15)]), "trend": .38},
        {"concept": "Actor", "points": pts([(7, .7, .75, 16), (26, .55, .5, 15)]), "trend": -.15}],
        "polls": [{"about": "Latencia", "points": [{"ts": "2026-10-14T10:20:00", "question": "¿Habéis entendido «Latencia»?", "about": "Latencia", "yes": 40, "total": 15},
                                                   {"ts": "2026-10-19T10:15:00", "question": "¿Habéis entendido «Latencia»?", "about": "Latencia", "yes": 73, "total": 15}]}]}


# ── Datos ────────────────────────────────────────────────────────────────────
def _dt(s: str) -> Optional[datetime]:
    try:
        return datetime.fromisoformat(str(s)[:19])
    except Exception:
        return None


def _label(d: Optional[datetime], sid: str) -> str:
    return f"{d.day} {_MES_C[d.month - 1]} {d.year}" if d else sid


def sessions() -> list[dict]:
    """Clases del curso activo en orden cronológico, solo con lo hablado (sin alucinaciones de Whisper)."""
    from app.lumi_archive import _sessions
    from app.lumi_cursos import allowed_sessions
    from app.lumi_vad import is_whisper_hallucination
    demo = _DEMO.get()
    allow = None if demo else allowed_sessions()
    from app.lumi_analytics import split_sittings
    out = []
    for sid, ds in (DEMO_SESSIONS if demo else _sessions()).items():
        if allow is not None and sid not in allow:
            continue
        docs = [d for d in sorted(ds, key=lambda d: d["ts"]) if d.get("text", "").strip()
                and (d.get("who") == "pizarra" or not is_whisper_hallucination(d["text"]))]
        # una sesión con huecos de horas son varias clases (el navegador reutilizaba el identificador)
        for part_id, pdocs in split_sittings([{**d, "session": sid} for d in docs]).items():
            st = _dt(pdocs[0]["ts"])
            out.append({"id": part_id, "start": st, "label": _label(st, part_id), "docs": pdocs})
    return sorted(out, key=lambda s: (s["start"] or datetime.max, s["id"]))


def _concepts() -> list[dict]:
    from app.lumi_study import _tx
    if _DEMO.get():
        return [{"term": t, "definition": d, "topic": tp, "key": M._norm(t)} for t, d, tp in DEMO_CONCEPTS]
    try:
        with _tx() as c:
            rows = [dict(r) for r in c.execute("SELECT term, definition, topic FROM study_concepts WHERE status='ok' ORDER BY id")]
    except Exception:
        return []
    seen, out = set(), []
    for r in rows:
        k = M._norm(r["term"]).strip()
        if len(k) >= 3 and k not in seen:
            seen.add(k)
            out.append({**r, "key": k})
    return out


def _pat(key: str) -> re.Pattern:
    return re.compile(r"\b" + re.escape(key) + r"(?:es|s)?\b")


@functools.lru_cache(maxsize=400)
def _claves(textos: tuple) -> tuple:
    """Las palabras clave de una clase. Se recuerdan: solo se calculan otra vez las de la clase que haya cambiado (spec 061)."""
    return tuple(M.yake(textos, 8))


# ── 1 · Línea temporal ───────────────────────────────────────────────────────
def _tracked(ses: list[dict], concepts: list[dict]) -> list[dict]:
    """Términos que seguimos: los conceptos de clase y las palabras clave (YAKE) que salen en ≥ 2 clases."""
    terms = {c["key"]: {"term": c["term"], "key": c["key"], "concept": True} for c in concepts}
    seen: Counter = Counter()
    shown: dict = {}
    for s in ses:
        for t in _claves(tuple(d["text"] for d in s["docs"] if d.get("who") != "pizarra")):
            k = M._norm(t).strip()
            if len(k) >= 4:
                seen[k] += 1
                shown.setdefault(k, t)
    for k, n in seen.items():
        if (n >= 2 or not concepts) and k not in terms and not any(k in t or t in k for t in terms):
            terms[k] = {"term": shown[k], "key": k, "concept": False}
    return list(terms.values())


@functools.lru_cache(maxsize=400)
def _cuenta(low: str, claves: tuple) -> tuple:
    return tuple((k, n) for k in claves if (n := len(_pat(k).findall(low))))


def _counts(ses: list[dict], terms: list[dict]) -> list[Counter]:
    claves = tuple(t["key"] for t in terms)
    return [Counter(dict(_cuenta(M._norm(" ".join(d["text"] for d in s["docs"])), claves))) for s in ses]


def timeline() -> dict:
    ses = sessions()
    concepts = _concepts()
    terms = _tracked(ses, concepts)
    name = {t["key"]: t["term"] for t in terms}
    counts = _counts(ses, terms)
    cps = M.change_points(counts)
    present = [set(c) for c in counts]
    events: list[list[dict]] = [[] for _ in ses]
    for t in terms:
        k = t["key"]
        idx = [i for i, p in enumerate(present) if k in p]
        if not idx:
            continue
        events[idx[0]].append({"kind": "aparece", "term": t["term"], "concept": t["concept"]})
        for a, b in zip(idx, idx[1:]):
            if b - a > GAP:
                events[a + 1].append({"kind": "desaparece", "term": t["term"], "concept": t["concept"]})
                events[b].append({"kind": "vuelve", "term": t["term"], "concept": t["concept"], "after": b - a - 1})
        if len(ses) - 1 - idx[-1] >= GAP and len(idx) >= 2:
            events[idx[-1] + 1].append({"kind": "desaparece", "term": t["term"], "concept": t["concept"]})
    out = []
    for i, s in enumerate(ses):
        c = counts[i]
        tot = sum(c.values()) or 1
        item = {"id": s["id"], "label": s["label"], "start": s["start"].isoformat() if s["start"] else "",
                "fragments": len(s["docs"]), "topics": [{"term": name[k], "n": n} for k, n in c.most_common(6)],
                "events": sorted(events[i], key=lambda e: ("aparece", "vuelve", "desaparece").index(e["kind"])),
                **cps[i]}
        if i and item["js"] is not None:
            prev: Counter = Counter()
            for p in counts[max(0, i - 3):i]:
                pt = sum(p.values()) or 1
                for k, v in p.items():
                    prev[k] += v / pt / min(3, i)
            diff = {k: c.get(k, 0) / tot - prev.get(k, 0) for k in set(c) | set(prev)}
            item["in"] = [name[k] for k, v in sorted(diff.items(), key=lambda kv: -kv[1]) if v > .08][:3]
            item["out"] = [name[k] for k, v in sorted(diff.items(), key=lambda kv: kv[1]) if v < -.08][:3]
        out.append(item)
    return {"sessions": out, "terms": len(terms), "shifts": sum(1 for x in out if x.get("shift"))}


# ── 2 · Mapa temporal con evidencias ─────────────────────────────────────────
def _quote(t: str, n: int = 220) -> str:
    t = " ".join(str(t).split())
    return t if len(t) <= n else t[:n].rsplit(" ", 1)[0] + "…"


def temporal_map() -> dict:
    ses = sessions()
    concepts = _concepts()
    pats = [_pat(c["key"]) for c in concepts]
    first: dict = {}
    last: dict = {}
    n_ses: Counter = Counter()
    edges: dict = {}
    for si, s in enumerate(ses):
        hits = []
        for d in s["docs"]:
            t = _dt(d["ts"])
            low = M._norm(d["text"])
            for ci, p in enumerate(pats):
                if p.search(low):
                    hits.append((t, ci, d))
        for ci in {h[1] for h in hits}:
            first.setdefault(ci, si)
            last[ci] = si
            n_ses[ci] += 1
        hits.sort(key=lambda h: (h[0] or datetime.min))
        for a in range(len(hits)):
            for b in range(a, len(hits)):
                ta, tb = hits[a][0], hits[b][0]
                if b > a and (not ta or not tb or (tb - ta).total_seconds() > WINDOW):
                    break
                i, j = sorted((hits[a][1], hits[b][1]))
                if i == j:
                    continue
                e = edges.setdefault((i, j), {"a": i, "b": j, "w": 0, "first": si, "last": si, "sessions": set(), "evidence": []})
                e["w"] += 1
                e["last"] = si
                e["sessions"].add(si)
                da, db = hits[a][2], hits[b][2]
                if len(e["evidence"]) < 3 and not any(x["session"] == si for x in e["evidence"]):
                    txt = _quote(da["text"]) if da is db else _quote(da["text"], 140) + " … " + _quote(db["text"], 140)
                    e["evidence"].append({"session": si, "label": s["label"], "ts": str(da["ts"])[11:16], "text": txt})
    nodes = [{"id": i, "term": c["term"], "topic": c["topic"], "first": first.get(i), "last": last.get(i), "sessions": n_ses[i]}
             for i, c in enumerate(concepts)]
    el = []
    for e in edges.values():
        e["sessions"] = len(e["sessions"])
        el.append(e)
    return {"sessions": [{"id": s["id"], "label": s["label"]} for s in ses], "nodes": nodes,
            "edges": sorted(el, key=lambda e: -e["w"]), "definitions": definition_changes(ses, concepts)}


_DEF = r"(?:,\s*)?(?:es|son|significa|se define como|consiste en|quiere decir|se refiere a|sirve para)\b"


def _definitional(text: str, key: str) -> Optional[str]:
    """Si la frase define el concepto, devuelve lo que lo define (sin el término: e5 se deja llevar por la palabra compartida)."""
    low = M._norm(text)                       # misma longitud que el original (solo quita tildes)
    if key not in low:                        # la inmensa mayoría: ni se prueban las expresiones
        return None
    m = re.search(r"\b" + re.escape(key) + r"(?:es|s)?\b\s*" + _DEF + r"\s*", low) or \
        re.search(r"\b(?:llamamos|se llama|denominamos|se denomina|entendemos por)\s+(?:un |una |el |la )?" + re.escape(key) + r"\b[\s,]*(?:a |al )?", low)
    if not m:
        return None
    rest = text[m.end():].strip(" ,.:")
    return rest if len(rest) >= 8 else None


def _jaccard(a: str, b: str) -> float:
    stop = M._stop()
    wa = {w for w in re.findall(r"\w{4,}", M._norm(a)) if w not in stop}
    wb = {w for w in re.findall(r"\w{4,}", M._norm(b)) if w not in stop}
    return len(wa & wb) / len(wa | wb) if wa and wb else 0.0


def definition_changes(ses: Optional[list[dict]] = None, concepts: Optional[list[dict]] = None) -> list[dict]:
    """Para cada concepto, la primera frase que lo define en cada clase; compara clases consecutivas que lo definen."""
    ses = sessions() if ses is None else ses
    concepts = _concepts() if concepts is None else concepts
    found = []
    for c in concepts:
        per = []
        for s in ses:
            for d in s["docs"]:
                core = d.get("who") != "pizarra" and _definitional(d["text"], c["key"])
                if core:
                    per.append({"label": s["label"], "ts": str(d["ts"])[11:16], "text": _quote(d["text"], 260), "core": core})
                    break
        for a, b in zip(per, per[1:]):
            found.append((c, a, b))
    if not found:
        return []
    sims: list[Optional[float]] = [None] * len(found)
    method = "palabras"
    try:
        from app import lumi_embed as E
        if E.available():
            m = E.embed([x for _c, a, b in found for x in (a["core"], b["core"])], "query")
            sims = [float(m[2 * i] @ m[2 * i + 1]) for i in range(len(found))]
            method = "significado"
    except Exception:
        pass
    out = []
    for i, (c, a, b) in enumerate(found):
        s = sims[i] if sims[i] is not None else _jaccard(a["core"], b["core"])
        if s < (DEF_SIM if method == "significado" else DEF_JAC):
            strip = lambda x: {k: v for k, v in x.items() if k != "core"}  # noqa: E731
            out.append({"term": c["term"], "a": strip(a), "b": strip(b), "similarity": round(s, 3), "method": method})
    return out


# ── 3 · «¿Cuándo dijimos…?» ───────────────────────────────────────────────────
_ASK = set("""cuando cuándo hablamos hablo habló hable hablé dijimos dije dijo dijiste mencionamos mencione mencioné menciono mencionó
explicamos explique expliqué explico explicó vimos salio salió primera primer vez veces ultima última ultimo último que qué quien quién
como cómo sobre de del la el los las lo un una por se antes despues después decidimos finalmente fue era clase clases tema
precedio precedió paso pasó ocurrio ocurrió dimos hemos han ha hicimos""".split())


def parse_query(q: str) -> tuple[str, list[str]]:
    low = M._norm(q)
    mode = "primera" if re.search(r"\bprimer[ao]?\b|\bempez", low) else "ultima" if re.search(r"\bultim[ao]\b", low) else \
        "antes" if re.search(r"\bantes\b|\bprecedi", low) else "todo"
    toks = [t for t in re.findall(r"\w+", low) if t not in {M._norm(w) for w in _ASK} and len(t) >= 3]
    return mode, toks


def search(q: str, limit: int = 30) -> dict:
    mode, toks = parse_query(q)
    ses = sessions()
    flat = [(si, d) for si, s in enumerate(ses) for d in s["docs"]]
    hits: dict = {}
    if toks:
        pats = [re.compile(r"\b" + re.escape(t[:max(4, len(t) - 2)]) + r"\w*") for t in toks]
        for n, (si, d) in enumerate(flat):
            low = M._norm(d["text"])
            if all(p.search(low) for p in pats):
                hits[n] = "palabras"
    try:
        from app import lumi_embed as E
        if not hits and E.available() and flat and q.strip():          # por significado solo si no sale literal
            r = E.rank(" ".join(toks) or q, [d["text"] for _si, d in flat], 20) or []
            best = r[0][1] if r else 0
            for n, s in r:
                if s >= 0.84 and s >= best - 0.04:
                    hits.setdefault(n, "significado")
    except Exception:
        pass
    order = sorted(hits, key=lambda n: (flat[n][0], flat[n][1]["ts"]))
    ev = [{"session": flat[n][0], "label": ses[flat[n][0]]["label"], "ts": str(flat[n][1]["ts"])[11:16],
           "who": flat[n][1].get("who", ""), "text": _quote(flat[n][1]["text"], 300), "match": hits[n]} for n in order]
    per = Counter(e["session"] for e in ev)
    topic = " ".join(toks) or q
    out = {"query": q, "mode": mode, "terms": toks, "count": len(ev),
           "sessions": [{"label": ses[i]["label"], "n": per[i]} for i in sorted(per)], "evidence": ev[:limit]}
    if not ev:
        out["answer"] = f"No encuentro nada sobre «{topic}» en las clases guardadas."
        return out
    a, z = ev[0], ev[-1]
    out["first"], out["last"] = a, z
    if mode == "ultima":
        out["answer"] = f"La última vez que salió «{topic}» fue el {z['label']} ({z['ts']})."
        out["evidence"] = list(reversed(ev))[:limit]
    elif mode == "antes":
        si = a["session"]
        before = []
        if si > 0:
            before = [t["term"] for t in timeline()["sessions"][si - 1]["topics"]][:5]
        ctx = [e for e in ses[si]["docs"] if str(e["ts"]) < f"{ses[si]['start'].date()}T{a['ts']}"][-3:] if ses[si]["start"] else []
        out["before"] = {"previous_class": ses[si - 1]["label"] if si else None, "topics": before,
                         "context": [{"ts": str(d["ts"])[11:16], "text": _quote(d["text"], 200)} for d in ctx]}
        out["answer"] = (f"Antes de que apareciera «{topic}» ({a['label']}), " +
                         (f"en la clase anterior ({ses[si - 1]['label']}) se habló de {', '.join(before)}." if before else "no hay clases anteriores guardadas."))
    else:
        out["answer"] = (f"Se habló por primera vez de «{topic}» el {a['label']} ({a['ts']}). "
                         f"Aparece en {len(per)} clase{'s' if len(per) != 1 else ''}, {len(ev)} vez{'es' if len(ev) != 1 else ''} en total"
                         + (f"; la última, el {z['label']}." if len(per) > 1 else "."))
    return out


# ── 4 · Agenda: fechas y avisos dichos en clase ──────────────────────────────
_KINDS = [("examen", r"\bexamen(?:es)?\b|\bparcial(?:es)?\b|\bfinal\b(?= de la asignatura| de la materia)"),
          ("entrega", r"\bentrega(?:r|s|d)?\b|\bplazo\b|\bfecha limite\b"),
          ("práctica", r"\bpracticas?\b|\blaboratorio\b"),
          ("tutoría", r"\btutorias?\b"),
          ("trabajo", r"\btrabajos?\b|\bproyectos?\b"),
          ("clase", r"\bno hay clase\b|\bno habra clase\b|\bclase de recuperacion\b|\bfestivo\b|\bsuspend\w+ la clase\b")]
_CHANGE = re.compile(r"\bse (?:mueve|pasa|retrasa|adelanta|amplia|aplaza|cambia|traslada|pospone)\b|\bpasa al\b|\bcambia(?:mos)? (?:la fecha|al)\b|"
                     r"\b(?:ampliamos|aplazamos|retrasamos|adelantamos|posponemos|movemos)\b|\buna semana mas\b|\ben vez del?\b")
_NUM = {"una": 1, "un": 1, "dos": 2, "tres": 3, "cuatro": 4}
_WDAY = r"(lunes|martes|miercoles|jueves|viernes|sabado|domingo)"


def _resolve(low: str, ref: date) -> tuple[Optional[date], Optional[str], bool]:
    """(fecha, texto que la expresa, aproximada) a partir de expresiones en español relativas al día de la clase."""
    m = re.search(r"\b(\d{1,2}) de (" + "|".join(_MESES) + r")\b", low)
    if m:
        d, mo = int(m[1]), _MESES.index(m[2]) + 1
        y = ref.year + (1 if mo < ref.month - 2 else 0)
        try:
            return date(y, mo, d), m[0], False
        except ValueError:
            pass
    m = re.search(r"\b(\d{1,2})/(\d{1,2})(?:/(\d{2,4}))?\b", low)
    if m:
        d, mo = int(m[1]), int(m[2])
        y = int(m[3]) + (2000 if m[3] and len(m[3]) == 2 else 0) if m[3] else ref.year + (1 if mo < ref.month - 2 else 0)
        try:
            return date(y, mo, d), m[0], False
        except ValueError:
            pass
    m = re.search(r"\b(?:el )?(?:" + _WDAY + r" )?(?:dia )(\d{1,2})\b", low) or re.search(r"\bel " + _WDAY + r" (\d{1,2})\b", low)
    if m:
        d = int(m.groups()[-1])
        y, mo = ref.year, ref.month
        if d < ref.day:
            mo += 1
            if mo > 12:
                y, mo = y + 1, 1
        try:
            return date(y, mo, d), m[0], False
        except ValueError:
            pass
    if re.search(r"\bpasado manana\b", low):
        return ref + timedelta(days=2), "pasado mañana", False
    if re.search(r"(?<!la )(?<!por la )\bmanana\b", low):
        return ref + timedelta(days=1), "mañana", False
    m = re.search(r"\b(?:el |este |el proximo |el que viene )?" + _WDAY + r"(?: que viene| proximo)?\b", low)
    if m:
        wd = _DIAS.index(m[1])
        delta = (wd - ref.weekday()) % 7 or 7          # siempre el siguiente: «el jueves» dicho un jueves = la semana que viene
        return ref + timedelta(days=delta), m[0].strip(), False
    m = re.search(r"\bdentro de (\d+|una|un|dos|tres|cuatro) semanas?\b", low)
    if m:
        n = int(m[1]) if m[1].isdigit() else _NUM[m[1]]
        return ref + timedelta(weeks=n), m[0], True
    if re.search(r"\bla semana que viene\b|\bla proxima semana\b", low):
        return ref + timedelta(days=7 - ref.weekday()), "la semana que viene", True
    return None, None, False


def _sentences(text: str) -> list[str]:
    return [s.strip() for s in re.split(r"(?<=[.!?¿¡;])\s+", text) if len(s.strip()) > 8]


def agenda(today: Optional[date] = None) -> dict:
    today = today or date.today()
    items = []
    for s in sessions():
        ref = s["start"].date() if s["start"] else today
        for d in s["docs"]:
            if d.get("who") == "pizarra":
                continue
            for sent in _sentences(d["text"]):
                low = M._norm(sent)
                kind = next((k for k, p in _KINDS if re.search(p, low)), None)
                if not kind:
                    continue
                when, expr, approx = _resolve(low, ref)
                change = bool(_CHANGE.search(low))
                if not when and not change:
                    continue
                items.append({"kind": kind, "date": when.isoformat() if when else None, "when": expr, "approx": approx,
                              "change": change, "quote": _quote(sent, 260), "label": s["label"], "said": ref.isoformat(),
                              "ts": str(d["ts"])[11:16]})
    # misma cosa y misma fecha → una sola entrada (la última mención, con cuántas veces se dijo)
    merged: dict = {}
    for it in items:
        k = (it["kind"], it["date"]) if it["date"] else (it["kind"], it["quote"])
        if k in merged:
            it["times"] = merged[k].get("times", 1) + 1
        merged[k] = it
    out = list(merged.values())
    by_kind = defaultdict(list)
    for it in sorted(out, key=lambda x: (x["said"], x["ts"])):
        by_kind[it["kind"]].append(it)
    for kind, lst in by_kind.items():
        for a, b in zip(lst, lst[1:]):
            if b["change"] and a["date"] and b["date"] != a["date"] and b["said"] > a["said"]:
                b["replaces"] = {"date": a["date"], "label": a["label"]}
                a["superseded"] = True
    for it in out:
        it["upcoming"] = bool(it["date"] and it["date"] >= today.isoformat() and not it.get("superseded"))
    return {"items": sorted(out, key=lambda x: (x["date"] is None, x["date"] or "", x["said"])), "today": today.isoformat()}


# ── 5 · Comprensión de la clase a lo largo del tiempo ────────────────────────
def comprehension() -> dict:
    if _DEMO.get():
        return _demo_comprehension()
    from app.lumi_learn import responses
    from app.lumi_cursos import active_id
    from app.lumi_study import _tx
    rs = sorted(responses(), key=lambda r: r["ts"])
    by = defaultdict(list)
    for r in rs:
        if r.get("concept"):
            by[r["concept"]].append(r)
    series = []
    for concept, lst in by.items():
        days = sorted({r["ts"][:10] for r in lst})
        pts = []
        for d in days:
            upto = [r for r in lst if r["ts"][:10] <= d]
            today = [r for r in lst if r["ts"][:10] == d]
            m = M.mastery(upto)
            pts.append({"day": d, "mastery": m[0]["mastery"] if m else None, "accuracy": round(sum(r["correct"] for r in today) / len(today), 2),
                        "answers": len(today)})
        trend = round(pts[-1]["mastery"] - pts[0]["mastery"], 2) if len(pts) > 1 else None
        series.append({"concept": concept, "points": pts, "trend": trend})
    cid = active_id()
    polls = []
    try:
        with _tx() as c:
            rows = c.execute("SELECT * FROM aula_poll_log" + ("" if cid is None else " WHERE course_id=?") + " ORDER BY ts",
                             (() if cid is None else (cid,))).fetchall()
        for r in rows:
            res = json.loads(r["result"])
            if r["kind"] == "yn" and res.get("counts") and sum(res["counts"]):
                m = re.search(r"«([^»]+)»", r["question"])
                polls.append({"ts": r["ts"], "question": r["question"], "about": m[1] if m else r["question"],
                              "yes": round(100 * res["counts"][0] / sum(res["counts"])), "total": r["total"]})
            elif r["kind"] == "scale" and res.get("mean") is not None:
                polls.append({"ts": r["ts"], "question": r["question"], "about": r["question"], "mean": res["mean"], "total": r["total"]})
    except Exception:
        pass
    groups = defaultdict(list)
    for p in polls:
        groups[M._norm(p["about"]).strip()].append(p)
    return {"concepts": sorted(series, key=lambda s: (s["trend"] is None, s["trend"] or 0)),
            "polls": [{"about": v[0]["about"], "points": v} for v in groups.values()]}


# ── 6 · Evaluación con un conjunto anotado (para la memoria del proyecto) ────
def evaluate(gold: dict) -> dict:
    """gold = {"shifts": [índices de clase con giro], "queries": [{"q", "relevant": [textos]}]}.
    Usa las clases cargadas en ese momento (p. ej., un curso sintético) y devuelve precisión, exhaustividad y MRR."""
    tl = timeline()["sessions"]
    found = {i for i, s in enumerate(tl) if s.get("shift")}
    res = {"shifts": M.prf(found, set(gold.get("shifts", [])))}
    rows = []
    for g in gold.get("queries", []):
        r = search(g["q"], limit=1000)
        ranked = [e["text"] for e in r["evidence"]]
        rel = {_quote(t, 300) for t in g["relevant"]}
        rows.append({"q": g["q"], "recall@5": M.recall_at_k(ranked, rel, 5), "mrr": M.mrr(ranked, rel),
                     **M.prf(set(ranked), rel)})
    if rows:
        res["search"] = {k: round(sum(r[k] for r in rows) / len(rows), 3) for k in ("recall@5", "mrr", "precision", "recall", "f1")}
        res["queries"] = rows
    return res


# ── Rutas ────────────────────────────────────────────────────────────────────
def _run(request: Request, demo: int, fn, *a):
    local_only(request)
    tok = _DEMO.set(bool(demo))
    try:
        return fn(*a)
    finally:
        _DEMO.reset(tok)


@router.get("/linea")
def r_timeline(request: Request, demo: int = Query(0, ge=0, le=1)) -> dict:
    return _run(request, demo, timeline)


@router.get("/mapa")
def r_map(request: Request, demo: int = Query(0, ge=0, le=1)) -> dict:
    return _run(request, demo, temporal_map)


@router.get("/buscar")
def r_search(request: Request, q: str = Query(..., min_length=1, max_length=200), demo: int = Query(0, ge=0, le=1)) -> dict:
    return _run(request, demo, search, q)


@router.get("/agenda")
def r_agenda(request: Request, demo: int = Query(0, ge=0, le=1)) -> dict:
    return _run(request, demo, agenda, date(2026, 10, 20) if demo else None)


@router.get("/comprension")
def r_comp(request: Request, demo: int = Query(0, ge=0, le=1)) -> dict:
    return _run(request, demo, comprehension)


@page_router.get("/cronica")
def page():
    return FileResponse(STATIC / "cronica.html", media_type="text/html", headers={"Cache-Control": "no-cache"})


@page_router.get("/cronica.js")
def page_js():
    return FileResponse(STATIC / "cronica.js", media_type="application/javascript", headers={"Cache-Control": "no-cache"})
