# -*- coding: utf-8 -*-
"""
Zona de estudio (spec 006): juegos, recompensas (jardín y cabaña), pomodoro, recordatorios y logros.
Todo local: SQLite (aula_data/lumi.db) y nada de servicios externos.

    GET  /assistant/study/state            progreso completo (hojas, racha, jardín, cabaña, logros, recordatorios…)
    GET  /assistant/study/content          material de juego: parejas término-definición y frases para completar
    GET|POST /assistant/study/deck         mazo personal ·  DELETE /assistant/study/deck/{id}
    POST /assistant/study/result           resultado de una partida → hojas + experiencia por tema
    POST /assistant/study/pomodoro         pomodoro completado
    POST /assistant/study/water            regar el jardín (una vez al día)
    POST /assistant/study/shop/buy|equip   cabaña
    GET|POST /assistant/study/reminders    recordatorios ·  POST /assistant/study/reminders/{id}/done
    DELETE /assistant/study/progress       borrar todo el progreso (privacidad)
    GET  /estudio                          la interfaz (app/study_static/)

Economía: las hojas 🍃 se ganan jugando (3 por acierto, +5 partida perfecta, +2 primera del día),
con pomodoros (+8) y regando (+3). Se gastan en la cabaña. Las plantas crecen con la EXPERIENCIA de su
tema (5 por acierto, 1 por intento fallido, 5 por pomodoro): gastar hojas nunca encoge el jardín.
"""
from __future__ import annotations

import random
import re
import sqlite3
from contextlib import contextmanager
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse, HTMLResponse
from pydantic import BaseModel, Field

router = APIRouter(prefix="/study", tags=["lumi-study"])
page_router = APIRouter(include_in_schema=False)
STATIC = Path(__file__).with_name("study_static")

SCHEMA = """
CREATE TABLE IF NOT EXISTS study_ledger(id INTEGER PRIMARY KEY, ts TEXT NOT NULL, kind TEXT NOT NULL,
  topic TEXT NOT NULL DEFAULT '', amount INTEGER NOT NULL, detail TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS study_topics(topic TEXT PRIMARY KEY, xp INTEGER NOT NULL DEFAULT 0,
  correct INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL DEFAULT 0, last TEXT);
CREATE TABLE IF NOT EXISTS study_deck(id INTEGER PRIMARY KEY, topic TEXT NOT NULL, term TEXT NOT NULL,
  definition TEXT NOT NULL, created TEXT NOT NULL, UNIQUE(topic, term));
CREATE TABLE IF NOT EXISTS study_owned(item TEXT PRIMARY KEY, equipped INTEGER NOT NULL DEFAULT 0, bought TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS study_reminders(id INTEGER PRIMARY KEY, topic TEXT NOT NULL, due TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '', done INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS study_pomodoro(id INTEGER PRIMARY KEY, ts TEXT NOT NULL, topic TEXT NOT NULL, minutes INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS study_games(id INTEGER PRIMARY KEY, ts TEXT NOT NULL, game TEXT NOT NULL,
  correct INTEGER NOT NULL, total INTEGER NOT NULL, hojas INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS study_days(day TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS study_kv(k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS study_concepts(id INTEGER PRIMARY KEY, key TEXT NOT NULL UNIQUE, session TEXT NOT NULL,
  session_label TEXT NOT NULL DEFAULT '', topic TEXT NOT NULL, term TEXT NOT NULL, definition TEXT NOT NULL,
  quote TEXT NOT NULL DEFAULT '', source TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ok',
  edited INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL);
"""

GAMES = {"memoria": "Memoria de conceptos", "oca": "La Oca del Saber", "sopa": "Sopa de letras",
         "rayo": "Rayo: verdadero o falso", "completa": "Completa la frase"}

# ── Mazo inicial de DSSII (para jugar desde el primer minuto) ───────────────
BUILTIN: dict[str, list[tuple[str, str]]] = {
    "Requisitos": [
        ("Requisito funcional", "Describe lo que el sistema debe hacer: una función o servicio concreto."),
        ("Requisito no funcional", "Describe cómo de bien lo hace: rendimiento, seguridad, accesibilidad…"),
        ("EARS", "Plantilla para redactar requisitos claros con WHEN, WHILE, IF y WHERE."),
        ("Stakeholder", "Persona o grupo interesado en el sistema o afectado por él."),
        ("Trazabilidad", "Poder seguir cada requisito hasta su diseño, código y pruebas."),
        ("Criterio de aceptación", "Condición comprobable que indica que un requisito está cumplido."),
    ],
    "BPMN": [
        ("Evento de inicio", "Círculo de borde fino que marca dónde empieza un proceso."),
        ("Tarea", "Rectángulo redondeado: un trabajo concreto dentro del proceso."),
        ("Compuerta exclusiva", "Rombo con X: el flujo sigue por un solo camino."),
        ("Compuerta paralela", "Rombo con +: abre o sincroniza varios caminos a la vez."),
        ("Piscina", "Representa a un participante u organización del proceso."),
        ("Carril", "Subdivisión de una piscina que agrupa las tareas de un rol."),
    ],
    "UML": [
        ("Caso de uso", "Objetivo que un actor consigue al interactuar con el sistema."),
        ("Actor", "Rol externo (persona u otro sistema) que interactúa con el sistema."),
        ("Herencia", "Relación «es un»: flecha con punta triangular hueca."),
        ("Composición", "Parte que no existe sin el todo: rombo relleno."),
        ("Agregación", "Parte que puede existir sin el todo: rombo hueco."),
        ("Include", "Caso de uso que siempre se ejecuta dentro de otro."),
    ],
    "Accesibilidad": [
        ("WCAG", "Pautas del W3C para que el contenido web sea accesible."),
        ("Perceptible", "Principio WCAG: la información se puede percibir por algún sentido."),
        ("Operable", "Principio WCAG: todo se puede usar, también solo con teclado."),
        ("Contraste 4,5:1", "Contraste mínimo del texto normal con su fondo (nivel AA)."),
        ("Texto alternativo", "Descripción de una imagen para quien no puede verla."),
        ("Lector de pantalla", "Programa que lee en voz alta o en braille lo que hay en pantalla."),
    ],
    "Diseño de interfaces": [
        ("Usabilidad", "Facilidad con la que las personas usan un producto para lograr su objetivo."),
        ("Affordance", "Pista visual de cómo se usa un elemento, como un botón que parece pulsable."),
        ("Ley de Fitts", "Cuanto más grande y cercano es un objetivo, más rápido se alcanza."),
        ("Carga cognitiva", "Esfuerzo mental que exige una interfaz; conviene reducirlo."),
        ("Prototipo", "Versión temprana de la interfaz para probar ideas con usuarios."),
        ("Feedback", "Respuesta del sistema que confirma que una acción ha tenido efecto."),
    ],
}

SPECIES = ["girasol", "lavanda", "bonsai", "rosa", "tulipan", "cactus", "helecho", "margarita"]
_FIXED_SPECIES = {"Requisitos": "girasol", "BPMN": "lavanda", "UML": "bonsai", "Accesibilidad": "rosa",
                  "Diseño de interfaces": "tulipan", "Mis clases": "helecho", "Mi mazo": "margarita"}
STAGES = [(0, "semilla"), (10, "brote"), (35, "plantita"), (80, "en flor"), (150, "frondosa"), (300, "legendaria")]

SHOP = {   # id: (nombre, precio, hueco)
    "wall_cream": ("Pared crema", 0, "wall"), "wall_sage": ("Pared verde salvia", 30, "wall"),
    "wall_lilac": ("Pared lila", 30, "wall"), "wall_wood": ("Pared de madera", 50, "wall"),
    "roof_red": ("Tejado teja", 0, "roof"), "roof_blue": ("Tejado azul noche", 40, "roof"),
    "roof_moss": ("Tejado de musgo", 60, "roof"),
    "curtains": ("Cortinas de lino", 25, "curtains"),
    "rug_round": ("Alfombra redonda", 25, "rug"), "rug_stripes": ("Alfombra de rayas", 35, "rug"),
    "lamp_floor": ("Lámpara de pie", 30, "lamp"), "lamp_fairy": ("Guirnalda de luces", 55, "lamp"),
    "shelf_books": ("Estantería con libros", 45, "shelf"),
    "armchair": ("Butaca de lectura", 50, "seat"), "sofa": ("Sofá mullido", 70, "seat"),
    "painting_sunset": ("Cuadro de atardecer", 35, "art"), "painting_map": ("Mapa antiguo", 40, "art"),
    "plant_pot": ("Maceta con monstera", 20, "indoor_plant"),
    "fireplace": ("Chimenea", 120, "fireplace"),
    "cat": ("Gato dormilón", 90, "pet"), "dog": ("Perrete", 90, "pet"),
    "fence": ("Valla de madera", 40, "fence"), "mailbox": ("Buzón", 30, "mailbox"),
}
_DEFAULT_ITEMS = ("wall_cream", "roof_red")

ACHIEVEMENTS = [  # id, icono, nombre, descripción
    ("primer_juego", "🎲", "Primera partida", "Juega tu primera partida."),
    ("polivalente", "🧩", "Polivalente", "Prueba los 5 juegos."),
    ("jugador", "🏅", "Constancia", "Juega 10 partidas."),
    ("perfecto", "⭐", "Sin fallos", "Termina una partida sin errores (mínimo 5 preguntas)."),
    ("racha3", "🔥", "Racha de 3 días", "Estudia 3 días seguidos."),
    ("racha7", "🌋", "Racha de 7 días", "Estudia 7 días seguidos."),
    ("primera_flor", "🌸", "Primera flor", "Haz florecer la planta de un tema."),
    ("jardinero", "🪴", "Jardín variado", "Haz brotar 5 temas distintos."),
    ("pomodoro4", "🍅", "Día productivo", "Completa 4 pomodoros en un día."),
    ("decorador", "🛋️", "Hogar, dulce hogar", "Compra 5 objetos para la cabaña."),
    ("ahorrador", "🏦", "Hormiguita", "Junta 200 hojas a la vez."),
]


# ── Almacén ─────────────────────────────────────────────────────────────────
def _db_path() -> Path:
    from app import assistant
    return assistant._logs_dir().parent / "lumi.db"


_READY: set[str] = set()


@contextmanager
def _tx():
    p = _db_path()
    p.parent.mkdir(parents=True, exist_ok=True)
    c = sqlite3.connect(p, timeout=5)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA busy_timeout=3000")
    try:
        if str(p) not in _READY:                       # el esquema se crea una vez por proceso y base de datos
            c.executescript(SCHEMA)
            _READY.add(str(p))
        if not c.execute("SELECT 1 FROM study_owned LIMIT 1").fetchone():
            for it in _DEFAULT_ITEMS:                  # cabaña básica (también tras borrar el progreso)
                c.execute("INSERT OR IGNORE INTO study_owned(item,equipped,bought) VALUES(?,1,?)", (it, _today()))
        yield c
        c.commit()
    except Exception:
        c.rollback()
        raise
    finally:
        c.close()


def _today() -> str:
    return date.today().isoformat()


def _now() -> str:
    return datetime.now().isoformat(timespec="seconds")


def _wallet(c) -> int:
    return int(c.execute("SELECT COALESCE(SUM(amount),0) FROM study_ledger").fetchone()[0])


def _earn(c, kind: str, amount: int, topic: str = "", detail: str = "") -> None:
    if amount:
        c.execute("INSERT INTO study_ledger(ts,kind,topic,amount,detail) VALUES(?,?,?,?,?)",
                  (_now(), kind, topic, amount, detail))


def _xp(c, topic: str, xp: int, correct: int = 0, total: int = 0) -> None:
    c.execute("INSERT INTO study_topics(topic,xp,correct,total,last) VALUES(?,?,?,?,?) "
              "ON CONFLICT(topic) DO UPDATE SET xp=xp+excluded.xp, correct=correct+excluded.correct, "
              "total=total+excluded.total, last=excluded.last", (topic, xp, correct, total, _now()))


def _mark_day(c) -> None:
    c.execute("INSERT OR IGNORE INTO study_days(day) VALUES(?)", (_today(),))


def _kv(c, k: str, default: str = "") -> str:
    r = c.execute("SELECT v FROM study_kv WHERE k=?", (k,)).fetchone()
    return r[0] if r else default


def _set_kv(c, k: str, v: str) -> None:
    c.execute("INSERT OR REPLACE INTO study_kv(k,v) VALUES(?,?)", (k, v))


def stage_of(xp: int) -> dict:
    idx = max(i for i, (t, _) in enumerate(STAGES) if xp >= t)
    nxt = STAGES[idx + 1][0] if idx + 1 < len(STAGES) else None
    lo = STAGES[idx][0]
    return {"stage": idx, "name": STAGES[idx][1], "next_at": nxt,
            "progress": 1.0 if nxt is None else round((xp - lo) / (nxt - lo), 2)}


def species_of(topic: str) -> str:
    return _FIXED_SPECIES.get(topic) or SPECIES[sum(map(ord, topic)) % len(SPECIES)]


def _streak(c) -> int:
    days = {r[0] for r in c.execute("SELECT day FROM study_days")}
    d = date.today()
    if d.isoformat() not in days:
        d -= timedelta(days=1)                         # la racha sigue viva hasta que acabe hoy
    n = 0
    while d.isoformat() in days:
        n += 1
        d -= timedelta(days=1)
    return n


# ── Contenido de juego ──────────────────────────────────────────────────────
def _class_content(concepts: Optional[list[dict]] = None) -> tuple[list[dict], list[dict]]:
    """Frases de tus clases con un término clave oculto, y tarjetas de Lumi como parejas."""
    from app import lumi_brain as B
    from app.lumi_vad import is_whisper_hallucination
    pairs, cloze = [], []
    try:
        from app.lumi_concepts import all_docs
        docs = all_docs()[-3000:]                      # mismas clases ya leídas (caché compartida)
        st = B._store()
        with st._tx() as c:
            cards = [dict(r) for r in c.execute("SELECT deck,q,a FROM cards ORDER BY id DESC LIMIT 60")]
    except Exception:
        return pairs, cloze
    for cd in cards:
        if len(cd["q"]) <= 70 and len(cd["a"]) <= 160:
            pairs.append({"term": cd["q"], "definition": cd["a"], "topic": cd["deck"] or "Mis tarjetas", "source": "lumi"})
    vocab = {}
    for topic, items in BUILTIN.items():
        for term, _ in items:
            for w in re.findall(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{4,}", term):
                vocab[B._norm(w)] = topic
    for cp in concepts or []:                          # los conceptos de clase mandan sobre el mazo de ejemplo
        for w in re.findall(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{4,}", cp["term"]):
            vocab[B._norm(w)] = cp["topic"]
    try:
        from app.lumi_analytics import analyze
        for t in analyze(docs)["topics"][:12]:
            vocab.setdefault(B._norm(t["term"]), "Mis clases")
    except Exception:
        pass
    seen = set()
    for d in docs:
        t = re.sub(r"\s+", " ", d["text"]).strip()
        if d["who"] == "pizarra" or is_whisper_hallucination(t) or not (6 <= len(t.split()) <= 32) or t in seen:
            continue
        words = re.findall(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{4,}", t)
        hits = [w for w in words if B._norm(w) in vocab]
        if not hits:
            continue
        ans = max(hits, key=len)
        seen.add(t)
        cloze.append({"sentence": re.sub(rf"\b{re.escape(ans)}\b", "_____", t, count=1), "answer": ans,
                      "topic": vocab[B._norm(ans)], "source": "clase", "session": d["session"]})
    return pairs, cloze[:80]


def content(topic: Optional[str] = None) -> dict:
    from app import lumi_concepts as K
    K.sync()                                           # las clases nuevas se convierten en conceptos al momento
    with _tx() as c:
        concepts = K.active(c)
        sample = K.sample_active(c, len(concepts))
        deck = [dict(r) for r in c.execute("SELECT * FROM study_deck ORDER BY id")]
    # 1) lo que sale de tus clases, 2) tu mazo, 3) el mazo de ejemplo (solo si toca)
    pairs = [{"term": r["term"], "definition": r["definition"], "topic": r["topic"], "source": "clase",
              "origin": r["session_label"], "via": r["source"], "id": r["id"]} for r in concepts]
    pairs += [{"term": r["term"], "definition": r["definition"], "topic": r["topic"], "source": "mazo", "id": r["id"]} for r in deck]
    if sample:
        pairs += [{"term": t, "definition": d, "topic": tp, "source": "dssii"} for tp, items in BUILTIN.items() for t, d in items]
    cp, cloze = _class_content(concepts)
    pairs += cp
    # la frase literal de la clase donde se explicó cada concepto, con el concepto oculto
    for r in concepts:
        q = r["quote"]
        if q and re.search(re.escape(r["term"]), q, re.I) and q not in {x["sentence"] for x in cloze}:
            cloze.append({"sentence": re.sub(re.escape(r["term"]), "_____", q, count=1, flags=re.I), "answer": r["term"],
                          "topic": r["topic"], "source": "clase", "origin": r["session_label"]})
    # frases de las definiciones con el término oculto (siempre hay material)
    for p in pairs:
        if p["source"] != "lumi":
            cloze.append({"sentence": f"_____: {p['definition']}", "answer": p["term"], "topic": p["topic"],
                          "source": "mazo" if p["source"] != "clase" else "definicion", "origin": p.get("origin", "")})
    topics = sorted({p["topic"] for p in pairs} | {c["topic"] for c in cloze})
    if topic:
        pairs = [p for p in pairs if p["topic"] == topic]
        cloze = [c for c in cloze if c["topic"] == topic]
    return {"topics": topics, "pairs": pairs, "cloze": cloze, "sample": sample, "class_concepts": len(concepts),
            "terms": sorted({p["term"] for p in pairs} | {c["answer"] for c in cloze})}


# ── Modelos ────────────────────────────────────────────────────────────────
class Answer(BaseModel):
    topic: str = Field(max_length=60)
    ok: bool


class ResultIn(BaseModel):
    game: str = Field(pattern="^(memoria|oca|sopa|rayo|completa)$")
    answers: list[Answer] = Field(max_length=60)
    seconds: int = Field(0, ge=0, le=7200)


class DeckIn(BaseModel):
    topic: str = Field(min_length=1, max_length=60)
    term: str = Field(min_length=1, max_length=70)
    definition: str = Field(min_length=3, max_length=200)


class PomodoroIn(BaseModel):
    topic: str = Field("", max_length=60)
    minutes: int = Field(25, ge=1, le=90)


class ItemIn(BaseModel):
    item: str = Field(max_length=40)
    on: bool = True


class ReminderIn(BaseModel):
    topic: str = Field(min_length=1, max_length=60)
    due: str = Field(max_length=25)
    note: str = Field("", max_length=160)


# ── Rutas ──────────────────────────────────────────────────────────────────
@router.get("/content")
def get_content(topic: Optional[str] = Query(None, max_length=60)) -> dict:
    return content(topic)


@router.get("/deck")
def get_deck() -> dict:
    with _tx() as c:
        return {"items": [dict(r) for r in c.execute("SELECT * FROM study_deck ORDER BY topic, term")]}


@router.post("/deck")
def add_deck(body: DeckIn) -> dict:
    with _tx() as c:
        cur = c.execute("INSERT OR REPLACE INTO study_deck(topic,term,definition,created) VALUES(?,?,?,?)",
                        (body.topic.strip(), body.term.strip(), body.definition.strip(), _now()))
        return {"id": cur.lastrowid}


@router.delete("/deck/{item_id}")
def del_deck(item_id: int) -> dict:
    with _tx() as c:
        return {"deleted": c.execute("DELETE FROM study_deck WHERE id=?", (item_id,)).rowcount}


@router.post("/result")
def result(body: ResultIn) -> dict:
    ok = sum(a.ok for a in body.answers)
    total = len(body.answers)
    with _tx() as c:
        before = _achieved(c)
        first_today = not c.execute("SELECT 1 FROM study_games WHERE ts>=?", (_today(),)).fetchone()
        perfect = total >= 5 and ok == total
        hojas = 3 * ok + (5 if perfect else 0) + (2 if first_today and total else 0)
        by_topic: dict = {}
        for a in body.answers:
            t = by_topic.setdefault(a.topic, [0, 0])
            t[0] += a.ok
            t[1] += 1
        grown = []
        for topic, (k, n) in by_topic.items():
            old = c.execute("SELECT xp FROM study_topics WHERE topic=?", (topic,)).fetchone()
            old_xp = old[0] if old else 0
            gain = 5 * k + (n - k)
            _xp(c, topic, gain, k, n)
            if stage_of(old_xp + gain)["stage"] > stage_of(old_xp)["stage"]:
                grown.append({"topic": topic, **stage_of(old_xp + gain), "species": species_of(topic)})
        _earn(c, "juego", hojas, "", f"{body.game}: {ok}/{total}")
        c.execute("INSERT INTO study_games(ts,game,correct,total,hojas) VALUES(?,?,?,?,?)",
                  (_now(), body.game, ok, total, hojas))
        if perfect:
            _set_kv(c, "perfect", "1")
        if total:
            _mark_day(c)
        new = [a for a in _achieved(c) if a not in before]
        return {"hojas": hojas, "perfect": perfect, "wallet": _wallet(c), "grown": grown,
                "achievements": [_ach_info(a) for a in new]}


@router.post("/pomodoro")
def pomodoro(body: PomodoroIn) -> dict:
    with _tx() as c:
        before = _achieved(c)
        topic = body.topic.strip()
        c.execute("INSERT INTO study_pomodoro(ts,topic,minutes) VALUES(?,?,?)", (_now(), topic, body.minutes))
        hojas = max(1, round(8 * body.minutes / 25))
        _earn(c, "pomodoro", hojas, topic, f"{body.minutes} min")
        if topic:
            _xp(c, topic, 5)
        _mark_day(c)
        return {"hojas": hojas, "wallet": _wallet(c), "achievements": [_ach_info(a) for a in _achieved(c) if a not in before]}


@router.post("/water")
def water() -> dict:
    with _tx() as c:
        if _kv(c, "last_water") == _today():
            return {"hojas": 0, "already": True, "wallet": _wallet(c)}
        _set_kv(c, "last_water", _today())
        _earn(c, "riego", 3, "", "regar el jardín")
        return {"hojas": 3, "already": False, "wallet": _wallet(c)}


@router.post("/shop/buy")
def buy(body: ItemIn) -> dict:
    if body.item not in SHOP:
        raise HTTPException(404, "Ese objeto no existe")
    name, price, slot = SHOP[body.item]
    with _tx() as c:
        if c.execute("SELECT 1 FROM study_owned WHERE item=?", (body.item,)).fetchone():
            raise HTTPException(409, "Ya lo tienes")
        if _wallet(c) < price:
            raise HTTPException(402, f"Te faltan {price - _wallet(c)} hojas")
        before = _achieved(c)
        _earn(c, "compra", -price, "", name)
        c.execute("UPDATE study_owned SET equipped=0 WHERE item IN (%s)" % ",".join("?" * len(_slot_items(slot))),
                  _slot_items(slot))
        c.execute("INSERT INTO study_owned(item,equipped,bought) VALUES(?,1,?)", (body.item, _today()))
        return {"wallet": _wallet(c), "achievements": [_ach_info(a) for a in _achieved(c) if a not in before]}


def _slot_items(slot: str) -> list[str]:
    return [k for k, v in SHOP.items() if v[2] == slot]


@router.post("/shop/equip")
def equip(body: ItemIn) -> dict:
    if body.item not in SHOP:
        raise HTTPException(404, "Ese objeto no existe")
    slot = SHOP[body.item][2]
    with _tx() as c:
        if not c.execute("SELECT 1 FROM study_owned WHERE item=?", (body.item,)).fetchone():
            raise HTTPException(403, "Primero tienes que comprarlo")
        if slot in ("wall", "roof") and not body.on:
            raise HTTPException(400, "La cabaña necesita pared y tejado")
        if body.on:
            c.execute("UPDATE study_owned SET equipped=0 WHERE item IN (%s)" % ",".join("?" * len(_slot_items(slot))),
                      _slot_items(slot))
        c.execute("UPDATE study_owned SET equipped=? WHERE item=?", (1 if body.on else 0, body.item))
        return {"ok": True}


@router.get("/reminders")
def list_reminders() -> dict:
    with _tx() as c:
        return {"items": [dict(r) for r in c.execute("SELECT * FROM study_reminders WHERE done=0 ORDER BY due")]}


@router.post("/reminders")
def add_reminder(body: ReminderIn) -> dict:
    try:
        due = datetime.fromisoformat(body.due).isoformat(timespec="minutes")
    except ValueError:
        raise HTTPException(422, "Fecha no válida")
    with _tx() as c:
        cur = c.execute("INSERT INTO study_reminders(topic,due,note,created) VALUES(?,?,?,?)",
                        (body.topic.strip(), due, body.note.strip(), _now()))
        return {"id": cur.lastrowid}


@router.post("/reminders/{rid}/done")
def done_reminder(rid: int) -> dict:
    with _tx() as c:
        return {"updated": c.execute("UPDATE study_reminders SET done=1 WHERE id=?", (rid,)).rowcount}


@router.delete("/progress")
def wipe() -> dict:
    with _tx() as c:
        for t in ("study_ledger", "study_topics", "study_owned", "study_reminders", "study_pomodoro",
                  "study_games", "study_days"):
            c.execute(f"DELETE FROM {t}")
        # se conservan los ajustes y el registro de clases analizadas: los conceptos son contenido, no progreso
        c.execute("DELETE FROM study_kv WHERE k NOT IN ('sample_mode','groq_mode') "
                  "AND k NOT LIKE 'mined:%' AND k NOT LIKE 'groq:%'")
    with _tx():
        pass                                           # vuelve a crear la cabaña básica
    return {"ok": True}


# ── Logros y estado ─────────────────────────────────────────────────────────
def _achieved(c) -> list[str]:
    games = c.execute("SELECT COUNT(*), COUNT(DISTINCT game) FROM study_games WHERE total>0").fetchone()
    stages = [stage_of(r[0])["stage"] for r in c.execute("SELECT xp FROM study_topics")]
    streak = _streak(c)
    pomo_today = c.execute("SELECT COUNT(*) FROM study_pomodoro WHERE ts>=?", (_today(),)).fetchone()[0]
    bought = c.execute("SELECT COUNT(*) FROM study_owned WHERE item NOT IN (?,?)", _DEFAULT_ITEMS).fetchone()[0]
    got = {
        "primer_juego": games[0] >= 1, "polivalente": games[1] >= len(GAMES), "jugador": games[0] >= 10,
        "perfecto": _kv(c, "perfect") == "1", "racha3": streak >= 3, "racha7": streak >= 7,
        "primera_flor": any(s >= 3 for s in stages), "jardinero": sum(s >= 1 for s in stages) >= 5,
        "pomodoro4": pomo_today >= 4, "decorador": bought >= 5, "ahorrador": _wallet(c) >= 200,
    }
    return [a[0] for a in ACHIEVEMENTS if got[a[0]]]


def _ach_info(aid: str) -> dict:
    a = next(x for x in ACHIEVEMENTS if x[0] == aid)
    return {"id": a[0], "icon": a[1], "name": a[2], "desc": a[3]}


def _due_cards() -> int:
    try:
        from app import lumi_brain as B
        return B._store().card_stats()["due"]
    except Exception:
        return 0


def suggestions(topics: list[dict], due_cards: int) -> list[dict]:
    """Temas que conviene repasar: poca precisión o mucho tiempo sin practicarlos."""
    out = []
    now = datetime.now()
    for t in topics:
        if t["total"] >= 5 and t["accuracy"] is not None and t["accuracy"] < 0.6:
            out.append({"topic": t["topic"], "kind": "dificil",
                        "text": f"«{t['topic']}» se te resiste: aciertas el {round(t['accuracy'] * 100)} %. Un repaso corto ayuda."})
        elif t["last"]:
            days = (now - datetime.fromisoformat(t["last"])).days
            if days >= 5:
                out.append({"topic": t["topic"], "kind": "olvido",
                            "text": f"Hace {days} días que no repasas «{t['topic']}». La planta tiene sed 💧."})
    if due_cards:
        out.append({"topic": "", "kind": "tarjetas", "text": f"Tienes {due_cards} tarjetas de Lumi para repasar hoy."})
    return out


@router.get("/state")
def state() -> dict:
    from app import lumi_concepts as K
    K.sync()
    with _tx() as c:
        rows = [dict(r) for r in c.execute("SELECT * FROM study_topics ORDER BY xp DESC")]
        known = {r["topic"] for r in rows}
        classes = [r[0] for r in c.execute("SELECT topic FROM study_concepts WHERE status='ok' GROUP BY topic ORDER BY MIN(id)")]
        mine = [r[0] for r in c.execute("SELECT DISTINCT topic FROM study_deck")]
        sample = K.sample_active(c)
        # semillas: temas de tus clases, de tu mazo y (si está activo) del mazo de ejemplo
        for tp in [*classes, *mine, *(BUILTIN if sample else [])]:
            if tp not in known:
                known.add(tp)
                rows.append({"topic": tp, "xp": 0, "correct": 0, "total": 0, "last": None})
        topics = [{**r, "accuracy": round(r["correct"] / r["total"], 2) if r["total"] else None,
                   "species": species_of(r["topic"]), **stage_of(r["xp"])} for r in rows]
        owned = {r["item"]: bool(r["equipped"]) for r in c.execute("SELECT item, equipped FROM study_owned")}
        today = _today()
        games_today = c.execute("SELECT COUNT(*) FROM study_games WHERE ts>=? AND total>0", (today,)).fetchone()[0]
        pomo = c.execute("SELECT COUNT(*), COALESCE(SUM(minutes),0) FROM study_pomodoro WHERE ts>=?", (today,)).fetchone()
        earned = c.execute("SELECT COALESCE(SUM(amount),0) FROM study_ledger WHERE amount>0").fetchone()[0]
        week = []
        for i in range(6, -1, -1):
            d = (date.today() - timedelta(days=i)).isoformat()
            nxt = (date.today() - timedelta(days=i - 1)).isoformat()
            h = c.execute("SELECT COALESCE(SUM(amount),0) FROM study_ledger WHERE amount>0 AND ts>=? AND ts<?", (d, nxt)).fetchone()[0]
            week.append({"day": d, "hojas": h})
        reminders = [dict(r) for r in c.execute("SELECT * FROM study_reminders WHERE done=0 ORDER BY due")]
        got = set(_achieved(c))
        history = [dict(r) for r in c.execute("SELECT ts,kind,topic,amount,detail FROM study_ledger ORDER BY id DESC LIMIT 12")]
        best = {r["game"]: {"plays": r["n"], "best": r["best"]} for r in c.execute(
            "SELECT game, COUNT(*) n, MAX(correct) best FROM study_games GROUP BY game")}
        return {
            "wallet": _wallet(c), "earned": earned, "streak": _streak(c),
            "watered_today": _kv(c, "last_water") == today,
            "today": {"games": games_today, "pomodoros": pomo[0], "minutes": pomo[1], "goal": 3,
                      "done": min(3, games_today + pomo[0])},
            "week": week, "topics": topics, "games": [{"id": k, "name": v, **best.get(k, {"plays": 0, "best": 0})} for k, v in GAMES.items()],
            "shop": [{"id": k, "name": v[0], "price": v[1], "slot": v[2], "owned": k in owned, "equipped": owned.get(k, False)}
                     for k, v in SHOP.items()],
            "achievements": [{"id": a[0], "icon": a[1], "name": a[2], "desc": a[3], "got": a[0] in got} for a in ACHIEVEMENTS],
            "reminders": reminders, "suggestions": suggestions(topics, _due_cards()), "history": history,
            "stages": [{"at": t, "name": n} for t, n in STAGES],
            "class_topics": classes, "sample_active": sample,
        }


# ── Interfaz ────────────────────────────────────────────────────────────────
@page_router.get("/estudio", response_class=HTMLResponse)
def study_page():
    return FileResponse(STATIC / "estudio.html", media_type="text/html; charset=utf-8", headers={"Cache-Control": "no-cache"})


@page_router.get("/estudio/static/{name}")
def study_static(name: str):
    if not re.fullmatch(r"[\w\-]+\.(js|css|svg)", name) or not (STATIC / name).is_file():
        raise HTTPException(404, "No encontrado")
    mt = {"js": "application/javascript", "css": "text/css", "svg": "image/svg+xml"}[name.rsplit(".", 1)[1]]
    return FileResponse(STATIC / name, media_type=mt, headers={"Cache-Control": "no-cache"})
