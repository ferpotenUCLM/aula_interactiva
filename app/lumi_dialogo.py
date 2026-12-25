# -*- coding: utf-8 -*-
"""
Hablar con Lumi y con Michi en local (spec 028).

Rutas (bajo /assistant/lumi):
    POST /entender      intención de la frase (e5 local + palabras) y, si es de clase, el concepto y los fragmentos
                        que mejor responden. Todo en la CPU: no llama a Groq ni a ningún servicio.
    POST /general       pregunta general (no de clase ni de su vida) a Groq con presupuesto: caché de 7 días,
                        tope diario y un mensaje mínimo (la frase y, como mucho, 2 turnos sin datos de clase).
    GET/POST /presupuesto   cuánto se ha gastado hoy y el tope.
    GET  /intenciones   los ejemplos, para que el navegador pueda clasificar sin servidor si hiciera falta.

Lo de clase nunca sale del ordenador: /entender lo lee de SQLite y /general no lo recibe.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import re
import threading
import time
import unicodedata
from datetime import date
from pathlib import Path
from typing import Literal, Optional

from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter(prefix="/lumi", tags=["lumi-dialogo"])

# ── Intenciones (ejemplos; e5 compara la frase con todos y se queda con el más parecido de cada una) ──
LUMI: dict[str, list[str]] = {
    "saludo": ["hola", "hola lumi", "buenas", "buenos días", "buenas tardes", "hey", "qué pasa lumi", "holi"],
    "como_estas": ["qué tal estás", "cómo estás", "cómo te encuentras", "cómo te sientes hoy", "estás bien", "qué tal te va", "cómo andas"],
    "que_haces": ["qué haces", "qué estás haciendo", "a qué te dedicas ahora", "en qué andas", "qué haces ahora mismo"],
    "por_que": ["por qué haces eso", "por qué", "y eso por qué", "por qué lo haces", "para qué haces eso"],
    "meta": ["cuál es tu meta", "qué quieres conseguir", "cuántas monedas tienes", "qué quieres comprarte", "para qué ahorras"],
    "recuerdos": ["te acuerdas de algo", "qué recuerdas", "cuéntame un recuerdo", "te acuerdas de ayer", "cuál es tu mejor recuerdo"],
    "dia": ["qué has hecho hoy", "cómo ha ido tu día", "qué tal el día", "qué tal tu día", "cuéntame tu día", "qué tal ha ido hoy"],
    "ayer": ["qué hiciste ayer", "qué tal ayer", "qué escribiste en tu diario", "lee tu diario", "cómo fue ayer"],
    "suenos": ["qué has soñado", "has tenido algún sueño", "cuéntame un sueño", "sueñas por la noche"],
    "creencias": ["qué crees", "en qué crees", "qué has descubierto del mundo", "tienes alguna teoría", "qué piensas del mundo"],
    "idioma": ["dime una palabra de tu idioma", "tienes un idioma", "qué palabras te has inventado", "habla en tu idioma"],
    "sobre_michi": ["qué piensas de michi", "qué piensas sobre michi", "qué opinas de tu gato", "te cae bien michi", "michi es raro", "qué hace michi", "quieres a michi", "michi es malo", "qué trama tu gato", "tu gato me da miedo"],
    "robos": ["quién se lleva tus cosas", "te han robado algo", "has perdido algo", "por qué desaparecen tus cosas", "te falta algo"],
    "clase_que_es": ["qué es la fotosíntesis", "explícame qué es un actor", "qué significa caso de uso", "define requisito",
                     "qué es eso de la clase", "me explicas qué es", "en qué consiste", "qué quiere decir", "para qué sirve"],
    "clase_resumen": ["de qué fue la clase", "qué vimos en clase", "resumen de la última clase", "qué se dijo en clase",
                      "de qué habló el profe", "cuéntame la clase de hoy"],
    "clase_buscar": ["qué dijo el profe de", "cuándo vimos", "en qué clase salió", "busca en mis clases", "qué se dijo sobre"],
    "clase_repaso": ["pregúntame algo", "vamos a repasar", "qué me toca repasar", "hazme una pregunta de clase", "quiero estudiar", "repasemos"],
    "clase_saber": ["qué sabes de mis clases", "qué has aprendido", "qué conceptos conoces", "qué has estudiado", "cuánto sabes"],
    "quien_eres": ["quién eres", "qué eres", "preséntate", "cómo te llamas", "eres una persona", "eres real"],
    "edad": ["cuántos años tienes", "qué edad tienes", "cuándo naciste", "cuándo es tu cumpleaños", "eres muy pequeño"],
    "donde_vives": ["dónde vives", "cómo es tu casa", "vives solo", "dónde está tu casa", "dónde estás ahora"],
    "favoritos": ["cuál es tu color favorito", "cuál es tu comida favorita", "qué animal te gusta más", "cuál es tu canción favorita",
                  "cuál es tu libro favorito", "qué estación del año prefieres"],
    "necesidades": ["tienes hambre", "estás cansado", "tienes sueño", "tienes frío", "necesitas algo", "has comido", "has dormido bien"],
    "hora": ["qué hora es", "es de día o de noche", "qué hora es en tu casa", "es muy tarde", "es pronto"],
    "carino": ["te quiero", "eres mi amigo", "me caes muy bien", "eres genial", "me gustas mucho", "eres muy bonito", "un abrazo"],
    "insulto": ["eres tonto", "eres feo", "te odio", "cállate", "eres un inútil", "no sirves para nada", "eres un pesado"],
    "aburrido": ["me aburro", "estoy aburrido", "no sé qué hacer", "qué hacemos", "a qué jugamos", "propón algo"],
    "cuentame": ["cuéntame algo", "háblame de algo", "dime algo interesante", "cuéntame una historia", "dime una curiosidad", "qué me cuentas"],
    "llamada": ["oye tengo una pregunta", "puedo preguntarte algo", "te quiero preguntar una cosa", "una cosa", "oye lumi", "lumi",
                "escucha", "tengo una duda", "me ayudas con una cosa", "te cuento una cosa", "oye", "estás ahí"],
    "parar": ["para lo que estés haciendo", "para", "deja lo que estás haciendo", "estate quieto", "detente un momento", "mírame",
              "ven aquí", "escúchame", "atiéndeme", "deja eso"],
    "seguir": ["sigue con lo tuyo", "ya está", "nada da igual", "puedes seguir", "vale ya está", "olvídalo", "no era nada", "sigue a lo tuyo"],
    "orden": ["cierra las cortinas", "abre las cortinas", "riega las plantas", "vete a dormir", "baila", "dale de comer a michi",
              "enciende la luz", "ponte a estudiar", "pinta un cuadro", "lee un libro", "haz la cama", "juega con michi", "barre"],
    "gustos": ["qué te gusta", "cuál es tu comida favorita", "qué te gusta hacer", "qué no te gusta", "tienes algo favorito"],
    "animo": ["estoy triste", "estoy cansado", "tengo miedo", "me siento mal", "estoy agobiado", "hoy no ha sido un buen día"],
    "gracias": ["gracias", "muchas gracias", "te lo agradezco", "eres muy amable"],
    "chiste": ["cuéntame un chiste", "dime algo gracioso", "hazme reír", "sabes algún chiste"],
    "despedida": ["adiós", "hasta luego", "me voy", "nos vemos", "hasta mañana", "chao"],
    "tiempo": ["qué tiempo hace", "está lloviendo", "hace sol", "va a llover", "qué día hace"],
    "ayuda": ["qué puedo decirte", "qué sabes hacer", "cómo funciona esto", "ayuda", "qué te puedo preguntar"],
    "general": ["por qué el cielo es azul", "cuál es la capital de francia", "quién fue cervantes", "cómo funciona un motor",
                "cuánto mide la torre eiffel", "por qué llueve", "cuántos planetas hay", "qué comen los dinosaurios",
                "cómo se hace un volcán de bicarbonato", "dame ideas para una clase de ciencias", "la tabla del 7"],
}
MICHI: dict[str, list[str]] = {
    "m_saludo": ["hola michi", "hola gato", "buenas michi", "michi estás ahí", "michi me oyes"],
    "m_controlas": ["sé que lo controlas todo", "tú lo controlas todo", "tú mandas en esta casa", "tú lo manejas todo", "eres tú el que manda"],
    "m_descubierto": ["lo he descubierto", "lo sé", "sé lo que haces", "te he pillado", "sé tu secreto", "ya sé lo que eres", "lo sé todo"],
    "m_robas": ["tú robas las cosas", "tú te llevas las cosas de lumi", "eres un ladrón", "sé que robas", "tú escondes las cosas"],
    "m_foto": ["tú mueves la foto", "la foto la pones tú", "qué es la habitación azul", "por qué mueves el cuadro", "la foto es cosa tuya"],
    "m_profecias": ["sé lo de las profecías", "tú escribes lo que va a pasar", "tus predicciones", "tú haces que se cumpla", "preparas las cosas para que pasen"],
    "m_que_haces": ["qué estás haciendo", "qué haces", "qué haces ahora", "en qué andas", "qué haces ahí"],
    "m_plan": ["qué planeas", "cuál es tu plan", "qué tramas", "qué vas a hacer", "qué estás preparando", "cuáles son tus planes"],
    "m_sabes_de_mi": ["qué sabes de mí", "me vigilas", "me observas", "me estás estudiando", "sabes cuándo vengo", "qué voy a hacer ahora"],
    "m_donde": ["dónde está", "dónde lo has escondido", "dónde está la llave", "dónde has puesto las cosas", "dónde guardas lo que robas"],
    "m_escondite": ["qué hay en tu escondite", "enséñame el escondite", "déjame ver el escondite", "quiero entrar en tu escondite", "llévame al escondite"],
    "m_quien": ["quién eres", "qué eres", "eres un gato de verdad", "de dónde vienes", "eres real", "qué eres en realidad"],
    "m_por_que": ["por qué haces esto", "por qué le haces eso a lumi", "para qué lo haces", "por qué", "qué ganas con esto"],
    "m_cuantas": ["cuántas veces", "cuántas lumis ha habido", "cuántos ciclos", "cuántas veces ha olvidado lumi", "desde cuándo estás aquí"],
    "m_deja": ["deja en paz a lumi", "no le hagas daño", "deja a lumi tranquila", "no toques a lumi", "protege a lumi", "cuida de lumi"],
    "m_devuelve": ["devuélvele sus cosas", "devuelve lo que robaste", "devuélvelo", "dale sus cosas a lumi", "devuélveme lo que es suyo"],
    "m_para": ["para ya", "detente", "deja de hacer eso", "cancela tu plan", "basta", "no sigas"],
    "m_amenaza": ["te voy a castigar", "te voy a borrar", "te echo de casa", "te voy a desenchufar", "como sigas te vas a enterar"],
    "m_halago": ["eres muy listo", "buen gato", "eres precioso", "te quiero", "qué bonito eres", "eres el mejor gato"],
    "m_negocia": ["hagamos un trato", "te propongo algo", "si me lo dices te doy algo", "qué quieres a cambio", "negociemos"],
    "m_solo_gato": ["eres solo un gato", "no eres más que un gato", "los gatos no hablan", "eres un simple gato", "no eres nada"],
    "m_lumi": ["qué piensas de lumi", "quieres a lumi", "qué es lumi para ti", "lumi es tu amigo", "por qué vigilas a lumi"],
    "m_futuro": ["qué va a pasar", "qué pasará mañana", "qué va a hacer lumi", "dime el futuro", "qué viene ahora"],
    "m_despedida": ["adiós michi", "hasta luego michi", "me voy michi", "nos vemos gato", "chao michi"],
}
CLASE = {"clase_que_es", "clase_resumen", "clase_buscar"}
STOP = set("""a al algo como con de del el ella ellos en es esa ese eso esta este esto estas estos ha han hay la las le les lo los
me mi mis muy no nos o os para pero por que qué se si sin sobre su sus te ti tu tus un una uno unos unas y ya yo oye lumi michi""".split())

_LOCK = threading.Lock()


def norm(t: str) -> str:
    t = "".join(c for c in unicodedata.normalize("NFD", (t or "").lower()) if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9ñ]+", " ", t).strip()


def _stem(w: str) -> str:
    for suf in ("aciones", "ación", "acion", "mente", "es", "s"):
        if len(w) > len(suf) + 3 and w.endswith(suf):
            return w[: -len(suf)]
    return w


def _bag(t: str) -> set[str]:
    return {_stem(w) for w in norm(t).split() if w not in STOP and len(w) > 1}


def _kw(q: str, examples: dict[str, list[str]]) -> dict[str, float]:
    """Parecido por palabras (coseno de conjuntos de raíces), por si no hay modelo e5."""
    qb, qn = _bag(q), norm(q)
    out: dict[str, float] = {}
    for it, exs in examples.items():
        best = 0.0
        for e in exs:
            eb = _bag(e)
            if norm(e) == qn:
                best = 1.0
                break
            if qb and eb:
                best = max(best, len(qb & eb) / math.sqrt(len(qb) * len(eb)))
            elif not qb and not eb and norm(e) and qn.startswith(norm(e)):
                best = max(best, 0.8)
        out[it] = best
    return out


def _sem(q: str, examples: dict[str, list[str]]) -> Optional[dict[str, float]]:
    try:
        from app import lumi_embed as E
        if not E.available():
            return None
        names, texts = [], []
        for it, exs in examples.items():
            for e in exs:
                names.append(it)
                texts.append(e)
        m = E.embed(texts, "query")
        v = E.embed([q], "query")
        if m is None or v is None:
            return None
        s = m @ v[0]
    except Exception:
        return None
    out: dict[str, float] = {}
    for it, x in zip(names, s):
        out[it] = max(out.get(it, -1.0), float(x))
    return out


# Formas de preguntar que no dependen del tema (el tema puede ser cualquier palabra de clase que e5 no conoce).
REGLAS_LUMI = [
    ("sobre_michi", re.compile(r"\b(piensas|opinas|te parece|te cae|quieres a|sabes de)\b.*\b(michi|tu gato|el gato)\b")),
    ("clase_buscar", re.compile(r"^(y )?(que se dijo|que dijo (el|la) profe|que dijeron|cuando (vimos|salio|hablamos)|en que clase|busca(me)? en)\b")),
    ("clase_que_es", re.compile(r"^(y )?(que (es|son|era|significa|quiere decir)|explica(me)?|define|definicion de|en que consiste|de que trata|para que sirve|quien (fue|era|es)) .{3,}")),
]
GENERALES = re.compile(r"\b(capital|planeta|cielo|mar|sol|luna|dinosaurio|volcan|animal|pais|rio|montana|cuerpo humano|numero|tabla del)\b")


# Lo que el reconocimiento de voz (o el teclado) suele escribir mal.
_TYPOS = [(re.compile(r"\b(muchi|mishi|michy|mitchi|michii+|michu|misi|mich)\b", re.I), "michi"),
          (re.compile(r"\b(lumy|lumii+|lumí|loomy|lumis)\b", re.I), "lumi")]


def arregla(texto: str) -> str:
    for rx, w in _TYPOS:
        texto = rx.sub(w, texto)
    return texto


def clasificar(texto: str, a: str = "lumi") -> dict:
    texto = arregla(texto)
    ex = MICHI if a == "michi" else LUMI
    if a == "lumi":
        nt = norm(texto)
        for it, rx in REGLAS_LUMI:
            if rx.search(nt) and not (it == "clase_que_es" and GENERALES.search(nt)):
                return {"intent": it, "conf": 0.8, "alt": [[it, 0.8]], "sem": False, "regla": True}
    kw = _kw(texto, ex)
    sem = _sem(texto, ex)
    if sem:
        sc = {k: 0.7 * min(1.0, max(0.0, (sem[k] - 0.78) / 0.16)) + 0.3 * kw[k] for k in ex}
    else:
        sc = kw
    orden = sorted(sc.items(), key=lambda x: -x[1])
    top, s1 = orden[0]
    s2 = orden[1][1] if len(orden) > 1 else 0.0
    conf = round(max(0.0, min(1.0, s1 * (0.75 + min(0.25, (s1 - s2) * 2)))), 3)
    return {"intent": top, "conf": conf, "alt": [[k, round(v, 3)] for k, v in orden[:3]], "sem": bool(sem)}


# ── Clase (local) ──────────────────────────────────────────────────────────
def _conceptos() -> list[dict]:
    try:
        from app import lumi_concepts as C
        try:
            C.sync()
        except Exception:
            pass
        with C._tx() as c:
            return [{"term": r["term"], "definition": r["definition"], "quote": r.get("quote") or "",
                     "session": r.get("session_label") or "", "topic": r.get("topic") or ""} for r in C.active(c)]
    except Exception:
        return []


def buscar_concepto(texto: str, conceptos: list[dict]) -> Optional[dict]:
    """El concepto nombrado en la frase (el más largo), o el más cercano en significado si e5 está seguro."""
    nq = f" {norm(texto)} "
    best = None
    for c in conceptos:
        k = norm(c["term"])
        variantes = {k, k + "s", k + "es"} if k else set()
        if any(f" {v} " in nq for v in variantes) and (best is None or len(k) > len(norm(best["term"]))):
            best = c
    if best:
        return {**best, "como": "nombre"}
    try:
        from app import lumi_embed as E
        r = E.rank(texto, [f"{c['term']}: {c['definition']}" for c in conceptos], 1) if conceptos else None
    except Exception:
        r = None
    if r and r[0][1] >= 0.86:
        return {**conceptos[r[0][0]], "como": "significado", "sim": round(r[0][1], 3)}
    return None


def _frases(t: str) -> list[str]:
    return [s.strip() for s in re.split(r"(?<=[.!?…])\s+", t or "") if len(s.strip()) > 12]


def fragmentos(texto: str, k: int = 4) -> list[dict]:
    try:
        from app import lumi_brain as B
        docs = B._docs([])
        from app.lumi_evidencia import buscar
        hits = buscar(texto, docs, B._store().fts_search(B._tok(texto), 20), k)["hits"]    # spec 053: solo lo que de verdad responde
    except Exception:
        return []
    return [{"text": d["text"][:300], "who": d.get("who") or "", "ts": str(d.get("ts", ""))[:16],
             "session": d.get("session") or ""} for d in hits]


def mejor_frase(texto: str, frags: list[dict], termino: str = "") -> Optional[str]:
    """La frase de clase que mejor responde (extractiva: no se inventa nada). Con e5, solo si de verdad habla de lo mismo."""
    qb = _bag(texto) | _bag(termino)
    cands: list[tuple[float, str]] = []
    for f in frags:
        for s in _frases(f["text"]) or [f["text"]]:
            sb = _bag(s)
            if not sb or not qb:
                continue
            comun = len(qb & sb)
            tiene = bool(termino) and norm(termino) in norm(s)
            if comun or tiene:
                cands.append((comun / len(qb) + (1.0 if tiene else 0), s))
    if not cands:
        return None
    cands.sort(key=lambda x: -x[0])
    cands = cands[:40]
    try:
        from app import lumi_embed as E
        r = E.rank(f"{termino} {texto}".strip(), [c[1] for c in cands], 1) if E.available() else None
    except Exception:
        r = None
    if r is not None:
        return cands[r[0][0]][1][:280] if r and r[0][1] >= SEM_FRASE else None
    s0, best = cands[0]
    return best[:280] if s0 >= 0.67 and len(qb) >= 1 else None


SEM_FRASE = 0.845


class EntenderIn(BaseModel):
    texto: str = Field(..., min_length=1, max_length=400)
    a: Literal["lumi", "michi"] = "lumi"


@router.post("/entender")
def entender(body: EntenderIn) -> dict:
    t0 = time.perf_counter()
    r = clasificar(body.texto, body.a)
    out = {**r, "concepto": None, "fragmentos": [], "frase": None, "resumen": None, "apuntes": None, "contraste": None}
    if body.a == "lumi":
        con = buscar_concepto(body.texto, _conceptos())
        if con and r["intent"] not in CLASE and (r["conf"] < 0.75 or r["intent"] in ("general", "por_que", "ayuda")):
            out["intent"] = "clase_que_es"                     # nombra algo de tus clases: va por ahí
        out["concepto"] = con
        if out["intent"] == "clase_resumen":
            try:
                from app import lumi_brain as B
                out["resumen"] = B._local_answer([], True)[:900]
            except Exception:
                out["resumen"] = None
        elif out["intent"] in CLASE or con:
            fr = fragmentos(body.texto if not con else f"{con['term']} {body.texto}")
            out["fragmentos"] = fr
            out["frase"] = mejor_frase(body.texto, fr, con["term"] if con else "")
        # spec 053: si no está claro qué pregunta, primero se mira si lo responde algo tuyo (clase o apuntes)
        from app.lumi_evidencia import clave_pregunta
        duda = r["conf"] < 0.42 and not r.get("regla") and not con and out["intent"] not in CLASE and len(clave_pregunta(body.texto)) >= 2
        if duda:
            fr = fragmentos(body.texto)
            frase = mejor_frase(body.texto, fr)
            if frase:
                out.update(fragmentos=fr, frase=frase, intent="clase_que_es")
        if duda or con or out["intent"] in ("clase_que_es", "clase_buscar", "general", "por_que"):
            from app import lumi_brain as B
            ap, choca = B._apuntes(body.texto)
            if ap:
                out["apuntes"] = ap[0]
                if choca:
                    from app.lumi_biblioteca import frase_contraste
                    out["contraste"] = frase_contraste(choca)
                if duda or out["intent"] in ("general", "por_que"):
                    out["intent"] = "clase_que_es"
    out["ms"] = round((time.perf_counter() - t0) * 1000)
    return out


@router.get("/intenciones")
def intenciones() -> dict:
    return {"lumi": LUMI, "michi": MICHI}


# ── Groq con presupuesto ───────────────────────────────────────────────────
SYSTEM_GENERAL = ("Eres Lumi, una mascota cercana que ayuda a estudiantes y profesorado (también universitarios). "
                  "Responde en español a la pregunta concreta que te hacen, con datos correctos y precisos: qué es, "
                  "cuándo y dónde, quién, causas y consecuencias, según el caso. Tres a cinco frases, sin listas, tablas "
                  "ni símbolos (se lee en voz alta). Puedes tratar cualquier tema de estudio: historia, economía, política, "
                  "ciencia, arte, sociedad o actualidad; no lo esquives ni cambies de tema ni digas que es complicado. "
                  "Si el término tiene una errata, entiende el correcto (por ejemplo «desarollismo» es «desarrollismo»). "
                  "Si no lo sabes con seguridad, dilo. No inventes.")
# Spec 040: un modelo local pequeño rellena inventando si se le piden 3-5 frases; corto se equivoca mucho menos (medido).
# Spec 040b: y es muy sensible a la redacción. Con «mascota cercana» contestaba «¡Sydney!» (8/12 aciertos). Con dos frases
# acertaba 11/12 pero en la segunda se inventaba detalles (el Guernica «en Asturias»). Con UNA frase: 10/12 y sin inventos
# añadidos (falla 17×23 y el río más largo). gemma3:1b, temperatura 0, 12 preguntas. Ver specs/040-modelo-local.
SYSTEM_GENERAL_LOCAL = ("Eres Lumi, una asistente que ayuda a estudiantes. Responde en español con datos correctos y "
                        "comprobados, en una sola frase completa, sin listas ni símbolos. Si no lo sabes con seguridad, dilo.")
NEGATIVA = re.compile(r"(no es (un tema )?apropiad|tema (es )?(un poco )?complicad|para mayores|cambiemos de tema|hablemos de otra cosa|"
                      r"no puedo (hablar|ayudar) (de|con) eso)", re.I)
CACHE_DIAS = 7
CAP_DEFECTO = int(os.getenv("LUMI_GROQ_DIA", "20"))
ANSWER = 520


def _file() -> Path:
    try:
        from app.assistant import _logs_dir
        return _logs_dir().parent / "lumi_dialogo.json"
    except Exception:
        return Path(os.getenv("AULA_DATA_DIR", "aula_data")) / "lumi_dialogo.json"


def _load() -> dict:
    try:
        d = json.loads(_file().read_text("utf-8"))
    except Exception:
        d = {}
    d.setdefault("cap", CAP_DEFECTO)
    d.setdefault("cache", {})
    if d.get("dia") != date.today().isoformat():
        d["dia"], d["usadas"] = date.today().isoformat(), 0
    d.setdefault("usadas", 0)
    lim = time.time() - CACHE_DIAS * 86400
    d["cache"] = {k: v for k, v in d["cache"].items() if v.get("t", 0) >= lim}
    return d


def _save(d: dict) -> None:
    p = _file()
    try:
        p.parent.mkdir(parents=True, exist_ok=True)
        if len(d["cache"]) > 400:
            d["cache"] = dict(sorted(d["cache"].items(), key=lambda kv: kv[1].get("t", 0))[-400:])
        p.write_text(json.dumps(d, ensure_ascii=False), "utf-8")
    except Exception:
        pass


def _ckey(t: str) -> str:
    return hashlib.sha1(("v2|" + norm(t)).encode("utf-8")).hexdigest()[:16]   # v2: lo guardado con el prompt antiguo no vale


class Turno(BaseModel):
    role: str = "user"
    content: str = ""


class GeneralIn(BaseModel):
    """Tolerante: lo largo se recorta aquí (antes un texto corto o una respuesta larga daba 422 y Lumi decía que no conectaba)."""
    texto: str = ""
    prev: list[Turno] = Field(default_factory=list)
    motor: str = ""                                        # spec 040: "" / "groq" o "ollama:<modelo instalado>"


def _estado(d: dict) -> dict:
    return {"usadas": d["usadas"], "cap": d["cap"], "restantes": max(0, d["cap"] - d["usadas"]), "cache": len(d["cache"])}


async def _local(modelo: str, msgs: list[dict]) -> str | None:
    """Spec 040: un modelo de Ollama en este ordenador. None si no está o no contesta."""
    from app.lumi_ollama import LocalNoDisponible, chat
    try:
        txt = await chat(modelo, [{"role": "system", "content": SYSTEM_GENERAL_LOCAL}] + msgs[1:],
                         max_tokens=80, temperature=0.0, timeout=35.0)   # spec 044: la 1.ª carga de un modelo de 3-4 GB
    except LocalNoDisponible:
        return None
    return None if NEGATIVA.search(txt) else txt


@router.post("/general")
async def general(body: GeneralIn) -> dict:
    from app.lumi_ollama import motor_local, respaldo
    body.texto = (body.texto or "").strip()[:400]
    body.prev = [Turno(role=m.role if m.role in ("user", "assistant") else "user", content=(m.content or "")[:300]) for m in body.prev[-2:] if (m.content or "").strip()]
    if len(norm(body.texto)) < 3:
        with _LOCK:
            return {"reply": None, "modo": "vacio", **_estado(_load())}
    msgs = [{"role": "system", "content": SYSTEM_GENERAL}]
    msgs += [{"role": m.role, "content": m.content[:300]} for m in body.prev[-2:]]
    msgs.append({"role": "user", "content": body.texto[:400]})
    from app import lumi_nubes
    nube = lumi_nubes.nube_elegida(body.motor)
    if nube:                                               # spec 044: elegiste otra nube (solo cultura general)
        try:
            txt, quien = await lumi_nubes.chat(msgs, clase=False, max_tokens=ANSWER, timeout=15.0, solo=nube)
            if txt and not NEGATIVA.search(txt):
                with _LOCK:
                    return {"reply": txt, "modo": "nube", "model": quien, "elegida": True, **_estado(_load())}
        except lumi_nubes.SinNube:
            pass
    elegido = motor_local(body.motor)
    if elegido:                                            # spec 040: elegiste un modelo de tu ordenador (no gasta cupo de Groq)
        txt = await _local(elegido, msgs)
        if txt:
            with _LOCK:
                return {"reply": txt, "modo": "ollama", "model": elegido, **_estado(_load())}
    with _LOCK:
        d = _load()
        hit = d["cache"].get(_ckey(body.texto))
    if hit:
        return {"reply": hit["r"], "modo": "cache", **_estado(d)}
    resp = await respaldo()                                # spec 040: gemma3:1b si Groq falla (None si no hay Ollama)
    resp = resp if resp and resp != elegido else None

    async def caer(modo: str) -> dict:
        """Groq no ha podido: otra nube gratis (spec 043, solo cultura general) y si no, el modelo local de respaldo
        (no se guarda en la caché ni gasta cupo)."""
        from app import lumi_nubes
        try:
            txt, quien = await lumi_nubes.chat(msgs, clase=False, max_tokens=ANSWER, timeout=10.0)
            if txt and not NEGATIVA.search(txt):
                with _LOCK:
                    d2 = _load()
                return {"reply": txt, "modo": "nube", "model": quien, **_estado(d2)}
        except lumi_nubes.SinNube:
            pass
        txt = await _local(resp, msgs) if resp else None
        with _LOCK:
            d2 = _load()
        if txt:
            return {"reply": txt, "modo": "respaldo", "model": resp, **_estado(d2)}
        return {"reply": None, "modo": modo, **_estado(d2)}

    if d["usadas"] >= d["cap"]:
        return await caer("sin_presupuesto")
    from app.ai_clients import http_client
    from app.config import GROQ_API_KEY, GROQ_CHAT_URL, GROQ_TEXT_MODELS
    from app.lumi_fusion import _body
    if not GROQ_API_KEY:
        return await caer("error")
    with _LOCK:                                            # se cuenta al intentarlo: los errores también gastan cupo de Groq
        d = _load()
        d["usadas"] += 1
        _save(d)
    t0 = time.monotonic()
    tope = 7 if resp else 14                               # con respaldo local se deja tiempo para que conteste él
    for model in GROQ_TEXT_MODELS:
        if time.monotonic() - t0 > tope:                   # nunca deja a Lumi colgada
            break
        b = _body(model, "", ANSWER)
        b["messages"] = msgs
        b["temperature"] = 0.3
        try:
            r = await http_client().post(GROQ_CHAT_URL, headers={"Authorization": f"Bearer {GROQ_API_KEY}",
                                                                 "Content-Type": "application/json"}, json=b,
                                         timeout=6.0 if resp else 9.0)
        except Exception:
            continue
        if r.status_code != 200:
            if r.status_code in (401, 403):
                break
            continue
        try:
            txt = (r.json()["choices"][0]["message"].get("content") or "").strip()
        except (KeyError, IndexError, ValueError, TypeError):
            txt = ""
        txt = re.sub(r"<think>.*?</think>", "", txt, flags=re.S).strip()
        if txt and NEGATIVA.search(txt):                   # se ha escabullido: otro modelo
            continue
        if txt:
            with _LOCK:
                d = _load()
                d["cache"][_ckey(body.texto)] = {"r": txt, "t": time.time()}
                _save(d)
            return {"reply": txt, "modo": "groq", "model": model, **_estado(d)}
    return await caer("error")


class CapIn(BaseModel):
    cap: int = Field(..., ge=0, le=200)


@router.get("/presupuesto")
def presupuesto() -> dict:
    with _LOCK:
        return _estado(_load())


@router.post("/presupuesto")
def poner_presupuesto(body: CapIn) -> dict:
    with _LOCK:
        d = _load()
        d["cap"] = body.cap
        _save(d)
        return _estado(d)
