# -*- coding: utf-8 -*-
"""
Lumi Analytics (spec 005) — análisis de tus clases, 100 % local (SQLite + Python, sin IA ni servicios externos).

    GET /assistant/analytics/data      JSON con todos los indicadores (?sessions=N limita a las N últimas)
    GET /assistant/analytics/export    CSV por sesión
    GET /analytics                     panel accesible (SVG + tablas), montado por assistant.install_injector

Qué calcula
    · Resumen: clases, minutos, intervenciones, palabras, vocabulario, capturas de pizarra.
    · Temas: los que más se repiten y en cuántas clases; su evolución clase a clase (mapa de calor).
    · Palabras clave por clase (TF-IDF): lo que distingue a cada clase de las demás.
    · Expresiones frecuentes (bigramas): «inscribir voz», «modo contraste»…
    · Quién habla: palabras por persona y clase (identificadas / sin identificar).
    · Ritmo: palabras por minuto (referencia para subtítulos legibles: 140-160) y actividad minuto a minuto.
    · Legibilidad (índice INFLESZ de Szigriszt-Pazos, en español) por clase.
    · Preguntas formuladas y calidad de los datos (ruido de Whisper, voces sin identificar).
    · Conclusiones automáticas en lenguaje claro.
"""
from __future__ import annotations

import csv
import io
import math
import re
from collections import Counter, defaultdict
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Query
from fastapi.responses import HTMLResponse, PlainTextResponse

from app import lumi_brain as B
from app.lumi_vad import is_whisper_hallucination

router = APIRouter(prefix="/analytics", tags=["lumi-analytics"])
page_router = APIRouter(include_in_schema=False)

_WORD = re.compile(r"[a-záéíóúüñ]+", re.I)
_UNID = {"", "sin identificar"}
_Q_START = re.compile(r"^(que|qué|como|cómo|cuando|cuándo|donde|dónde|por que|por qué|quien|quién|cual|cuál|cuanto|cuánto)\b", re.I)


# ── utilidades de texto ─────────────────────────────────────────────────────
def _stem(n: str) -> str:
    return n[:-1] if len(n) > 4 and n.endswith("s") else n


_EXTRA_STOP = set("""cero cuatro cinco seis siete ocho nueve diez once doce veinte cien mil primero primera segundo
segunda tercero usar usamos usaremos entra entran bienvenidos bienvenidas medio mitad hacer dibuja dibujar repasad
repasamos seguimos empezamos vamos toca tocan idea queda claro diferencia exacto depende""".split())


def _content_words(text: str, with_pos: bool = False) -> list:
    """(forma normalizada, forma original[, posición]) de las palabras con contenido (≥4 letras, sin vacías)."""
    out = []
    for i, w in enumerate(_WORD.findall(text)):
        if len(w) < 4:
            continue
        n = B._norm(w)
        if n in B._TOPIC_STOP or n in _EXTRA_STOP:
            continue
        out.append((_stem(n), w, i) if with_pos else (_stem(n), w))
    return out


_VOW = "aeiouáéíóúü"
_STRONG = set("aeoáéíóú")          # vocales que rompen diptongo entre sí (hiato) y las tildadas débiles


def syllables(word: str) -> int:
    """Sílabas aproximadas en español: grupos vocálicos, separando hiatos (dos fuertes seguidas)."""
    w = word.lower()
    n, prev = 0, ""
    for ch in w:
        if ch in _VOW:
            if not prev or prev not in _VOW:
                n += 1
            elif prev in _STRONG and ch in _STRONG:
                n += 1                      # hiato: le-er, re-a-li-zar, dí-a
        prev = ch
    return max(1, n)


def inflesz(texts: list[str]) -> Optional[dict]:
    """Índice de perspicuidad de Szigriszt-Pazos (escala INFLESZ)."""
    words, sents, syl = 0, 0, 0
    for t in texts:
        ws = _WORD.findall(t)
        if not ws:
            continue
        words += len(ws)
        syl += sum(syllables(w) for w in ws)
        sents += max(1, len([s for s in re.split(r"[.!?¿¡;:]+", t) if _WORD.search(s)]))
    if words < 20:
        return None
    p = 206.835 - 62.3 * (syl / words) - (words / sents)
    p = round(max(0.0, min(100.0, p)), 1)
    label = ("muy difícil" if p < 40 else "algo difícil" if p < 55 else "normal" if p < 65
             else "bastante fácil" if p < 80 else "muy fácil")
    return {"score": p, "label": label, "words_per_sentence": round(words / sents, 1),
            "syllables_per_word": round(syl / words, 2)}


def _is_question(t: str) -> bool:
    t = t.strip()
    return "?" in t or "¿" in t or bool(_Q_START.match(t))


def _dt(ts: str) -> Optional[datetime]:
    try:
        return datetime.fromisoformat(ts[:19])
    except (ValueError, TypeError):
        return None


_MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]


def _label(start: Optional[datetime], sid: str) -> str:
    return f"{start.day} {_MESES[start.month - 1]} {start:%H:%M}" if start else sid[:16]


# ── análisis ────────────────────────────────────────────────────────────────
GAP_HOURS = 3       # un hueco mayor dentro de la misma sesión = otra clase (el navegador reutilizaba el identificador)


def split_sittings(docs: list[dict], gap_hours: float = GAP_HOURS) -> dict:
    """Agrupa por sesión y parte cada una donde hay más de `gap_hours` sin actividad: «sess_x», «sess_x~2», …"""
    raw: dict = defaultdict(list)
    for d in docs:
        raw[d["session"]].append(d)
    out: dict = {}
    for sid, ds in raw.items():
        ds = sorted(ds, key=lambda x: x["ts"])
        k, prev = 1, None
        for d in ds:
            t = _dt(d["ts"])
            if t and prev and (t - prev).total_seconds() > gap_hours * 3600:
                k += 1
            if t:
                prev = t
            out.setdefault(sid if k == 1 else f"{sid}~{k}", []).append(d)
    return out


_MEMO: dict = {}                                            # spec 045: huella de los documentos → resultado


def analyze(docs: list[dict], max_sessions: int = 0) -> dict:
    """Analiza las clases. El resultado se recuerda mientras los documentos sean los mismos (se devuelve una copia)."""
    import copy
    try:
        k = (max_sessions, len(docs), hash(tuple((d.get("ts"), d.get("who"), d.get("text"), d.get("session")) for d in docs)))
    except TypeError:
        k = None
    if k is not None and k in _MEMO:
        return copy.deepcopy(_MEMO[k])
    r = _analyze(docs, max_sessions)
    if k is not None:
        if len(_MEMO) > 8:
            _MEMO.clear()
        _MEMO[k] = copy.deepcopy(r)
    return r


def _analyze(docs: list[dict], max_sessions: int = 0) -> dict:
    by_s = split_sittings(docs)
    sessions = sorted(by_s.items(), key=lambda kv: min(x["ts"] for x in kv[1]))
    if max_sessions:
        sessions = sessions[-max_sessions:]

    S = []                                   # filas por sesión
    topic_s: dict = defaultdict(Counter)     # tema -> {sesión: n}
    surface: dict = defaultdict(Counter)
    tf_s: dict = {}
    bigrams: Counter = Counter()
    big_surface: dict = defaultdict(Counter)
    speakers_total: Counter = Counter()
    all_vocab: set = set()
    totals = Counter()

    for sid, ds in sessions:
        ds = sorted(ds, key=lambda x: x["ts"])
        times = [t for t in (_dt(d["ts"]) for d in ds) if t]
        start, end = (min(times), max(times)) if times else (None, None)
        speech, boards, noise = [], 0, 0
        for d in ds:
            if d["who"] == "pizarra" or d.get("kind") == "visual":
                boards += 1
            elif is_whisper_hallucination(d["text"]) or not re.search(r"\w", d["text"]):
                noise += 1
            else:
                speech.append(d)
        words = 0
        spk: Counter = Counter()
        tf: Counter = Counter()
        minute: Counter = Counter()
        questions = 0
        vocab: set = set()
        for d in speech:
            ws = _WORD.findall(d["text"])
            words += len(ws)
            who = "Sin identificar" if d["who"].strip().lower() in _UNID else d["who"].strip()
            spk[who] += len(ws)
            questions += _is_question(d["text"])
            t = _dt(d["ts"])
            if t and start:
                minute[int((t - start).total_seconds() // 60)] += len(ws)
            cw = _content_words(d["text"])
            for n, w in cw:
                tf[n] += 1
                surface[n][w] += 1
                vocab.add(n)
            cwp = _content_words(d["text"], with_pos=True)
            for (a, wa, ia), (b, wb, ib) in zip(cwp, cwp[1:]):
                if ib - ia <= 2:                        # juntas (o con un artículo/preposición en medio)
                    bigrams[f"{a} {b}"] += 1
                    big_surface[f"{a} {b}"][f"{wa} {wb}".lower() if not (wa.isupper() or wb.isupper()) else f"{wa} {wb}"] += 1
            vocab.update(B._norm(w) for w in ws)
        for d in ds:                                   # los temas también miran la pizarra
            if d["who"] == "pizarra":
                for n, w in _content_words(B.limpia_pizarra(d["text"])):
                    if B.es_descripcion(n):            # «texto en color blanco»: cómo se ve, no de qué va
                        continue
                    surface[n][w] += 1
                    topic_s[n][sid] += 1
        for n, c in tf.items():
            topic_s[n][sid] += c
        tf_s[sid] = tf
        all_vocab |= vocab
        speakers_total.update(spk)
        dur = max(1.0, (end - start).total_seconds() / 60) if start and end else None
        span = max(minute) + 1 if minute else 0
        S.append({
            "id": sid, "label": _label(start, sid), "start": start.isoformat() if start else None,
            "minutes": round(dur, 1) if dur else None, "interventions": len(speech), "words": words,
            "wpm": round(words / dur) if dur and words else None, "boards": boards, "noise": noise,
            "questions": questions, "vocabulary": len(vocab),
            "lexical_diversity": round(len(vocab) / words, 2) if words else None,
            "unidentified_ratio": round(spk.get("Sin identificar", 0) / words, 2) if words else None,
            "speakers": dict(spk.most_common()),
            "readability": inflesz([d["text"] for d in speech]),
            "timeline": [minute.get(i, 0) for i in range(span)],
        })
        totals.update({"interventions": len(speech), "words": words, "boards": boards,
                       "noise": noise, "questions": questions})
        totals["minutes"] += dur or 0

    nS = len(S)
    def name(n: str) -> str:
        """Forma más usada; ante empate, la que no es solo mayúscula inicial (evita «Hoy» por inicio de frase)."""
        if not surface[n]:
            return n
        best = max(surface[n].items(), key=lambda kv: (kv[1], kv[0].isupper(), kv[0].islower()))[0]
        return best
    people = {_stem(B._norm(w)) for who in speakers_total for w in _WORD.findall(who.lower())} - {"identificar"}
    for n in people:                                   # los nombres de las personas no son «temas»
        topic_s.pop(n, None)
        for tf in tf_s.values():
            tf.pop(n, None)

    # temas: frecuencia total y nº de clases en que aparecen
    topics = []
    for n, per in topic_s.items():
        tot = sum(per.values())
        if tot >= 2:
            topics.append({"term": name(n), "key": n, "count": tot, "sessions": len(per)})
    topics.sort(key=lambda t: (-t["count"], -t["sessions"], t["term"]))
    topics = topics[:15]

    # mapa de calor: 10 temas principales × clases
    heat = {"terms": [t["term"] for t in topics[:10]], "sessions": [s["label"] for s in S],
            "values": [[topic_s[t["key"]].get(s["id"], 0) for s in S] for t in topics[:10]]}

    # TF-IDF por clase
    df = Counter(n for tf in tf_s.values() for n in tf)
    for s in S:
        tf = tf_s[s["id"]]
        tot = sum(tf.values()) or 1
        sc = {n: (c / tot) * (math.log((1 + nS) / (1 + df[n])) + 1) for n, c in tf.items() if c >= 1}
        s["keywords"] = [{"term": name(n), "score": round(v * 100, 1)}
                         for n, v in sorted(sc.items(), key=lambda kv: (-kv[1], kv[0]))[:6]]

    phrases = [{"phrase": big_surface[k].most_common(1)[0][0], "count": c}
               for k, c in bigrams.most_common(30) if c >= 2 and len(set(k.split())) == 2][:10]

    speech_words = totals["words"]
    wpm_all = round(speech_words / totals["minutes"]) if totals["minutes"] and speech_words else None
    summary = {
        "sessions": nS, "minutes": round(totals["minutes"]), "interventions": totals["interventions"],
        "words": speech_words, "vocabulary": len(all_vocab), "boards": totals["boards"],
        "questions": totals["questions"], "noise": totals["noise"], "wpm": wpm_all,
        "speakers": dict(speakers_total.most_common()),
    }
    return {"generated_at": datetime.now().isoformat(timespec="seconds"), "summary": summary,
            "sessions": S, "topics": topics, "heatmap": heat, "phrases": phrases,
            "insights": insights(summary, S, topics, phrases)}


def insights(sm: dict, S: list[dict], topics: list[dict], phrases: list[dict]) -> list[dict]:
    """Conclusiones en lenguaje claro (nivel: info | tip | warn)."""
    out = []
    if not S:
        return [{"level": "info", "text": "Aún no hay clases guardadas. Pulsa «Fin de clase» al terminar una sesión para analizarla."}]
    if topics:
        t = topics[0]
        out.append({"level": "info", "text": f"Tu tema estrella es «{t['term']}»: aparece {t['count']} veces en {t['sessions']} de {len(S)} clases."})
        rec = [x for x in topics if x["sessions"] >= 2 and x is not t][:3]
        if rec:
            out.append({"level": "info", "text": "Temas que vuelven clase tras clase: " + ", ".join(f"«{x['term']}»" for x in rec) + "."})
    if phrases:
        out.append({"level": "info", "text": f"La expresión que más repites es «{phrases[0]['phrase']}» ({phrases[0]['count']} veces)."})
    w = [s for s in S if s["wpm"]]
    if w:
        fast = max(w, key=lambda s: s["wpm"])
        if fast["wpm"] > 160:
            out.append({"level": "warn", "text": f"En la clase del {fast['label']} hablaste a {fast['wpm']} palabras por minuto: por encima de 160 los subtítulos cuestan de seguir. Haz pausas."})
        elif sm["wpm"] and sm["wpm"] < 90:
            out.append({"level": "info", "text": f"Se registran {sm['wpm']} palabras por minuto de clase: hay muchas pausas o silencios (o fragmentos sin transcribir). Para subtítulos, el máximo cómodo es 140-160."})
        elif sm["wpm"]:
            out.append({"level": "tip", "text": f"Tu ritmo medio es de {sm['wpm']} palabras por minuto: cómodo para leer subtítulos (referencia: 140-160)."})
    r = [s for s in S if s["readability"]]
    if r:
        hard = min(r, key=lambda s: s["readability"]["score"])
        if hard["readability"]["score"] < 55:
            out.append({"level": "tip", "text": f"La clase del {hard['label']} fue {hard['readability']['label']} de leer (INFLESZ {hard['readability']['score']}). Frases más cortas ayudan a dislexia y a quien lee subtítulos."})
        else:
            out.append({"level": "info", "text": f"Tus explicaciones son de lectura {hard['readability']['label']} o más fácil (INFLESZ ≥ {hard['readability']['score']})."})
    u = [s for s in S if s["unidentified_ratio"] is not None]
    if u:
        worst = max(u, key=lambda s: s["unidentified_ratio"])
        if worst["unidentified_ratio"] >= 0.5:
            out.append({"level": "warn", "text": f"En la clase del {worst['label']}, el {round(worst['unidentified_ratio'] * 100)} % de lo dicho quedó «sin identificar». Vuelve a inscribir las voces o baja la sensibilidad."})
    if sm["noise"]:
        out.append({"level": "tip", "text": f"Se descartaron {sm['noise']} {'fragmento' if sm['noise'] == 1 else 'fragmentos'} de ruido o inventados por Whisper («Gracias.», «...»). El filtro de silencio ya evita la mayoría."})
    if sm["questions"]:
        out.append({"level": "info", "text": f"Se formularon {sm['questions']} preguntas en total: buena señal de participación."})
    if sm["boards"] == 0:
        out.append({"level": "tip", "text": "No hay capturas de pizarra: actívalas cuando expliques algo visual, así quedan descritas para quien no ve bien."})
    return out


# ── Datos de ejemplo (no se guardan: solo para ver el panel lleno) ─────────
_DEMO = [
    ("2026-10-07T10:00:00", [
        ("Profesora", "Bienvenidos a Diseño de Sistemas Software. Hoy empezamos con los requisitos del sistema."),
        ("Profesora", "Un requisito funcional dice qué hace el sistema; uno no funcional, cómo de bien lo hace."),
        ("Lucía", "¿La accesibilidad es un requisito no funcional?"),
        ("Profesora", "Sí. La accesibilidad es un requisito no funcional y en esta asignatura es obligatoria."),
        ("sin identificar", "¿Hay que usar plantillas para los requisitos?"),
        ("Profesora", "Usaremos la notación EARS para escribir requisitos claros y comprobables."),
        ("pizarra", "Tabla: requisitos funcionales frente a requisitos no funcionales, con ejemplos de accesibilidad."),
    ]),
    ("2026-10-14T10:00:00", [
        ("Profesora", "Hoy vemos BPMN, la notación para modelar procesos de negocio."),
        ("Profesora", "Un proceso BPMN empieza con un evento de inicio y termina con un evento de fin."),
        ("Profesora", "Las compuertas exclusivas eligen un camino; las compuertas paralelas abren varios a la vez."),
        ("Marcos", "¿Cómo se cierra una compuerta paralela en BPMN?"),
        ("Profesora", "Con otra compuerta paralela que espera a que lleguen todos los caminos."),
        ("pizarra", "Diagrama BPMN de un pedido: inicio, recibir pedido, compuerta exclusiva hay stock, enviar, fin."),
        ("Profesora", "Para el jueves modelad en BPMN el préstamo de un libro en la biblioteca."),
    ]),
    ("2026-10-21T10:00:00", [
        ("Profesora", "Seguimos con BPMN: carriles y piscinas para separar responsabilidades."),
        ("Lucía", "¿Los mensajes entre piscinas van con línea discontinua?"),
        ("Profesora", "Exacto, los flujos de mensaje entre piscinas son discontinuos en BPMN."),
        ("sin identificar", "No me queda claro la diferencia entre carril y piscina."),
        ("Profesora", "La piscina es una organización; el carril, un rol dentro de esa organización."),
        ("pizarra", "Diagrama BPMN con dos piscinas: cliente y biblioteca, flujos de mensaje discontinuos."),
    ]),
    ("2026-10-28T10:00:00", [
        ("Profesora", "Hoy empezamos UML con los diagramas de casos de uso."),
        ("Profesora", "Un actor es quien interactúa con el sistema; el caso de uso, lo que consigue."),
        ("Marcos", "¿Include y extend son lo mismo en UML?"),
        ("Profesora", "No. Include es obligatorio y extend es opcional, depende de una condición."),
        ("Profesora", "La implementación de mecanismos de extensibilidad condiciona significativamente la mantenibilidad arquitectónica del sistema."),
        ("pizarra", "Diagrama UML de casos de uso: estudiante, profesora, consultar notas, subir práctica."),
    ]),
    ("2026-11-04T10:00:00", [
        ("Profesora", "Diagramas de clases en UML: clases, atributos, métodos y relaciones."),
        ("Profesora", "La herencia en UML se dibuja con una flecha de punta triangular hueca."),
        ("Lucía", "¿Y la composición con un rombo relleno?"),
        ("Profesora", "Sí, la composición usa el rombo relleno y la agregación el rombo hueco."),
        ("sin identificar", "¿Entra la herencia múltiple en el examen?"),
        ("Profesora", "Entra la herencia simple. Repasad también los requisitos de accesibilidad del proyecto."),
        ("pizarra", "Diagrama UML de clases: Persona, Estudiante y Profesora con herencia; Asignatura compuesta de Temas."),
    ]),
    ("2026-11-11T10:00:00", [
        ("Profesora", "Última sesión del bloque: accesibilidad y pautas WCAG en el diseño de interfaces."),
        ("Profesora", "Las pautas WCAG se organizan en cuatro principios: perceptible, operable, comprensible y robusto."),
        ("Marcos", "¿El contraste mínimo del texto es cuatro y medio a uno?"),
        ("Profesora", "Sí, para texto normal el contraste mínimo es cuatro y medio a uno."),
        ("Lucía", "¿Los subtítulos en directo cuentan como accesibilidad?"),
        ("Profesora", "Claro, los subtítulos ayudan a personas sordas y a quien no puede usar audio."),
        ("sin identificar", "¿Se puede usar Lumi en el proyecto como ejemplo de accesibilidad?"),
        ("Profesora", "Buena idea: Lumi es un ejemplo de requisitos de accesibilidad bien aplicados."),
        ("pizarra", "Esquema WCAG: perceptible, operable, comprensible, robusto, con ejemplos de contraste y subtítulos."),
    ]),
]


def demo_docs() -> list[dict]:
    """Seis clases simuladas de DSSII (requisitos, BPMN, UML, accesibilidad). No se guardan en la base."""
    from datetime import timedelta
    out = []
    for i, (start, lines) in enumerate(_DEMO):
        t0 = datetime.fromisoformat(start)
        sec = 0.0
        for j, (who, text) in enumerate(lines):
            ts = (t0 + timedelta(seconds=round(sec))).isoformat(timespec="seconds")
            # ritmo realista: ~135 ppm hablando, pausas entre intervenciones y algo más en la pizarra
            sec += len(text.split()) / (135 + (j * 17) % 40) * 60 + (75 if who == "pizarra" else 35 + (j * 23) % 50)
            out.append({"session": f"demo_{i + 1}", "ts": ts, "who": who, "kind": "visual" if who == "pizarra" else "audio",
                        "text": text, "src": "demo"})
    return out


def _docs() -> list[dict]:
    st = B._store()
    B._sync_logs(st)
    docs = st.recent(5000)
    from app.lumi_cursos import allowed_sessions        # spec 011: solo el curso activo
    allowed = allowed_sessions()
    return docs if allowed is None else [d for d in docs if d.get("session") in allowed]


@router.get("/data")
def data(sessions: int = Query(0, ge=0, le=200), demo: int = Query(0, ge=0, le=1)) -> dict:
    a = analyze(demo_docs() if demo else _docs(), sessions)
    a["demo"] = bool(demo)
    from app.lumi_cursos import active
    a["course"] = None if demo else active()
    return a


@router.get("/export")
def export() -> PlainTextResponse:
    a = analyze(_docs())
    buf = io.StringIO()
    w = csv.writer(buf, delimiter=";")
    w.writerow(["clase", "inicio", "minutos", "intervenciones", "palabras", "ppm", "vocabulario", "diversidad_lexica",
                "preguntas", "pizarra", "ruido", "sin_identificar_%", "inflesz", "legibilidad", "palabras_clave"])
    for s in a["sessions"]:
        r = s["readability"] or {}
        w.writerow([s["label"], s["start"], s["minutes"], s["interventions"], s["words"], s["wpm"], s["vocabulary"],
                    s["lexical_diversity"], s["questions"], s["boards"], s["noise"],
                    round((s["unidentified_ratio"] or 0) * 100), r.get("score"), r.get("label"),
                    ", ".join(k["term"] for k in s["keywords"])])
    return PlainTextResponse("﻿" + buf.getvalue(), media_type="text/csv; charset=utf-8",
                             headers={"Content-Disposition": 'attachment; filename="aula_analytics.csv"'})


@page_router.get("/analytics", response_class=HTMLResponse)
def analytics_page() -> str:
    from app.lumi_analytics_page import PAGE
    return PAGE
