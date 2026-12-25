# -*- coding: utf-8 -*-
"""
El ánimo de la clase, por temas (spec 060). Solo lee lo que alguien ESCRIBE a propósito: las preguntas anónimas del aula y la frase que
tú pruebes. Nunca mira caras, voces ni quién lo dijo: deducir emociones de la cara o la voz en un aula está prohibido en Europa
(Reglamento de IA, art. 5.1.f), y además se equivoca. Todo ocurre en este ordenador y no se guarda en ningún sitio.

  GET  /assistant/lab/animo         cada tema de la clase de ahora: quién se perdió (cuántos, nunca quién), qué gustó y qué hacer
  POST /assistant/lab/animo/frase   una frase → qué ha entendido y por qué (la frase de ejemplo a la que se parece)
"""
from __future__ import annotations

import re
import threading
import unicodedata
from collections import Counter
from datetime import datetime, timedelta

import numpy as np
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.lumi_share import local_only

router = APIRouter(prefix="/lab/animo", tags=["lab"], dependencies=[Depends(local_only)])
CLASES = ("perdido", "cuesta", "gusta", "claro", "neutro")
NOMBRE = {"perdido": "Se han perdido", "cuesta": "Se hace cuesta arriba", "gusta": "Ha gustado", "claro": "Ha quedado claro", "neutro": "Preguntas sin más"}
POCAS = 3                 # con menos voces que estas no se saca ninguna conclusión: se dice que son pocas
DUDA, LETRAS, FRENO = 0.06, 0.2, 0.1      # ventaja mínima para opinar; peso de las letras frente al significado; freno para no aprenderse las frases de memoria
RARA = 4.4                # frecuencia (escala Zipf) por debajo de la cual una palabra puede ser un tema: «herencia» sí, «ejemplo» no
_SMS = {"q": "que", "xq": "porque", "pq": "porque", "tb": "tambien", "m": "me", "d": "de", "n": "en", "porfa": "por favor", "x": "por", "k": "que", "tp": "tampoco", "bn": "bien"}


def plano(t: str) -> str:
    """Sin tildes, sin signos y sin letras repetidas («graciaaas»): así se comparan las palabras."""
    t = "".join(c for c in unicodedata.normalize("NFD", t.lower()) if unicodedata.category(c) != "Mn")
    t = re.sub(r"([a-z])\1{2,}", r"\1", re.sub(r"[^a-z0-9ñ ]+", " ", t))
    return " ".join(_SMS.get(w, w) for w in t.split())


# ── El lector: aprende de las frases de lumi_animo_frases.py ─────────────────
_M: dict = {}
_LOCK = threading.Lock()


def _trozos(t: str) -> set:
    """Las palabras, las parejas de palabras («no entiendo») y los trocitos de 3 y 4 letras; más si lleva interrogación."""
    p = f" {plano(t)}{' ? ' if '?' in t else ' '}"
    w = p.split()
    return {p[i:i + n] for n in (3, 4) for i in range(len(p) - n + 1)} | {"_" + a for a in w} | {f"_{a}_{b}" for a, b in zip(w, w[1:])}


def _letras(ts: list[str]) -> np.ndarray:
    v, idf = _M["voc"], _M["idf"]
    m = np.zeros((len(ts), len(v)), np.float32)
    for i, t in enumerate(ts):
        m[i, [v[f] for f in _trozos(t) if f in v]] = 1
    m *= idf
    return m / np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9)


def _entrena() -> dict:
    """Regresión con núcleo (ridge) sobre el parecido entre frases: 350 ejemplos, milésimas de segundo."""
    from app import lumi_embed as E
    from app.lumi_animo_frases import FRASES
    with _LOCK:
        if "A" in _M:
            return _M
        x = [(t, c) for c in CLASES for t in FRASES[c].strip().split("\n")]
        ts, y = [t for t, _ in x], np.array([CLASES.index(c) for _, c in x])
        tr = [_trozos(t) for t in ts]
        _M["voc"] = {f: i for i, f in enumerate(sorted(set().union(*tr)))}
        _M["idf"] = np.log((1 + len(ts)) / (1 + np.bincount([_M["voc"][f] for s in tr for f in s], minlength=len(_M["voc"])))).astype(np.float32) + 1
        _M["T"], _M["V"] = _letras(ts), E.embed(ts, "query")
        k = LETRAS * _M["T"] @ _M["T"].T + _M["V"] @ _M["V"].T
        r, g = k.mean(0), k.mean()
        _M.update(ts=ts, y=y, r=r, g=g, A=np.linalg.solve(k - r[None] - r[:, None] + g + FRENO * np.eye(len(ts)), np.eye(len(CLASES))[y] - 1 / len(CLASES)))
        return _M


def lee(texto: str) -> dict:
    """{'clase', 'por', 'seguro'}. Si dos clases andan cerca, no opina: neutro."""
    t = " ".join(texto.split())[:300]
    if not plano(t):
        return {"clase": "neutro", "por": "", "seguro": False}
    from app import lumi_embed as E
    if not E.available():                                                       # solo con las letras acierta la mitad: mejor no opinar
        return {"clase": "neutro", "por": "falta el modelo de significado", "seguro": False}
    m = _entrena()
    k = LETRAS * _letras([t])[0] @ m["T"].T + m["V"] @ E.embed([t], "query", cache=False)[0]      # tu frase no se guarda, ni siquiera como números
    s = (k - k.mean() - m["r"] + m["g"]) @ m["A"]
    a, b = np.argsort(-s)[:2]
    if s[a] - s[b] < DUDA:
        return {"clase": "neutro", "por": f"dudo entre «{NOMBRE[CLASES[a]].lower()}» y «{NOMBRE[CLASES[b]].lower()}», así que no opino", "seguro": False}
    i = int(np.where(m["y"] == a, k, -9).argmax())
    return {"clase": CLASES[a], "por": f"se parece a «{m['ts'][i]}»", "seguro": True}


# ── De qué tema hablaba ──────────────────────────────────────────────────────
def _temas(dicho: list) -> list[tuple[str, re.Pattern]]:
    """Tus conceptos y los que se están definiendo en esta clase («La latencia es…»). Los nombres largos, primero."""
    from app.lumi_concepts import extract
    from app.lumi_mapa import _concepts
    ns = [c["term"] for c in _concepts()] + [c["term"] for c in extract("\n".join(s for _, s in dicho))]
    v = {plano(n): n for n in reversed(ns) if len(plano(n)) >= 3}                # si está dos veces, manda el tuyo
    return [(v[p], re.compile(rf"\b{re.escape(p)}(?:es|s)?\b")) for p in sorted(v, key=len, reverse=True)]


def _hora(s: str):
    """El aula manda la hora suelta («10:32:05») y las preguntas, la fecha entera."""
    s = str(s).strip()[:19]
    try:
        return datetime.fromisoformat(s if "T" in s or " " in s else f"{datetime.now():%Y-%m-%d}T{s.zfill(8) if s.count(':') == 2 else s.zfill(5)}")
    except ValueError:
        return None


def _dicho() -> list[tuple]:
    """Lo que se ha dicho en la clase de ahora mismo: (hora o None, texto)."""
    from app import lumi_live as L
    return [(_hora(e.get("ts", "")), e["text"]) for e in list(L._backlog) if not e.get("type") and e.get("text")]


def tema_de(texto: str, ts: str, temas: list, dicho: list) -> tuple[str, str]:
    """El concepto que nombra la pregunta o, si no nombra ninguno, el último del que se habló en los tres minutos de antes."""
    p = plano(texto)
    for n, r in temas:
        if r.search(p):
            return n, "lo nombra"
    from app.lumi_jerga import zipf
    from app.lumi_ml import _stop
    dichas = {w for _, s in dicho for w in plano(s).split()}
    raras = [(zipf(w), w) for w in re.findall(r"[^\W\d_]{5,}", texto.lower()) if plano(w) in dichas and plano(w) not in _stop()]
    if raras and min(raras)[0] < RARA:                                           # la palabra menos corriente que se ha dicho en clase y que repite quien pregunta
        return min(raras)[1].capitalize(), "la usa"
    h = _hora(ts)
    if h:
        for t, s in reversed(dicho):
            if t and timedelta(0) <= h - t <= timedelta(minutes=3):
                q = plano(s)
                for n, r in temas:
                    if r.search(q):
                        return n, "se hablaba de eso"
    return "", ""


def _propuesta(n: Counter) -> dict:
    """Qué haría Lumi. Se propone; no se hace nada solo."""
    mal, bien = n["perdido"] + n["cuesta"], n["gusta"] + n["claro"]
    if n["perdido"] >= 2 and n["perdido"] >= bien:
        return {"que": "facil", "texto": "Explicarlo otra vez, más fácil y con un ejemplo."}
    if n["cuesta"] >= 2 and n["cuesta"] >= bien:
        return {"que": "pausa", "texto": "Partirlo en trozos más pequeños, o parar cinco minutos."}
    if n["gusta"] >= 2 and n["gusta"] > mal:
        return {"que": "mas", "texto": "Tirar del hilo: aquí hay ganas de saber más."}
    if n["claro"] >= 2 and n["claro"] > mal:
        return {"que": "sigue", "texto": "Seguir adelante: esto ya está."}
    return {"que": "repaso", "texto": "Un repaso corto antes de seguir."} if mal > bien and mal >= 2 else {}


@router.get("")
def animo() -> dict:
    from app import lumi_aula as A
    with A._LOCK:
        qs = [q for q in A._S["questions"] if q["status"] != "hidden" and q["sid"] != "camara"]
        marcas = [dict(m) for m in A._S["marks"][-20:]]
    dicho, g, voces = _dicho(), {}, {}
    temas = _temas(dicho)
    for q in qs:
        r = q.get("animo") or q.setdefault("animo", lee(q["text"]))        # se lee una vez y vive lo que viva la pregunta: en memoria
        t, de = tema_de(q["text"], q["ts"], temas, dicho)
        if de == "se hablaba de eso" and r["clase"] == "neutro":
            t = ""                                                         # «¿cuándo es el examen?» no es del tema que sonaba
        z = g.setdefault(t, {"n": Counter(), "ej": {}, "sos": 0})
        voces.setdefault(t, set()).add(q["sid"])                       # solo para no contar tres veces a la misma persona; no sale de aquí
        z["n"][r["clase"]] += 1
        z["ej"].setdefault(r["clase"], []).append(q["text"])
    for m in marcas:                                                   # quien pulsa «me he perdido» también lo está diciendo a propósito
        t, _ = tema_de("", m["ts"], temas, dicho)
        z = g.setdefault(t, {"n": Counter(), "ej": {}, "sos": 0})
        z["sos"] = max(z["sos"], m["lost"])
    out = []
    for t, z in g.items():
        v, n = max(len(voces.get(t, ())), z["sos"]), z["n"] + Counter(perdido=z["sos"])
        p = plano(t)
        out.append({"dicho": [s for _, s in dicho if p and p in plano(s)][-2:], "tema": t or "Sin tema claro", "suelto": not t, "voces": v, "pocas": v < POCAS, "boton": z["sos"],
                    "cuenta": {c: n[c] for c in CLASES}, "propuesta": {} if v < POCAS or not t else _propuesta(n),
                    "frases": {c: xs[-3:] for c, xs in z["ej"].items() if c != "neutro"}})
    out.sort(key=lambda z: (z["suelto"], -(z["cuenta"]["perdido"] + z["cuenta"]["cuesta"]), -z["voces"]))
    from app import lumi_embed as E
    return {"temas": out, "preguntas": len(qs), "nombres": NOMBRE, "minimo": POCAS, "modelo": E.available()}


class FraseIn(BaseModel):
    texto: str = Field(min_length=1, max_length=300)


@router.post("/frase")
def frase(body: FraseIn) -> dict:
    r = lee(body.texto)
    return {**r, "nombre": NOMBRE[r["clase"]], "tema": tema_de(body.texto, "", _temas(_dicho()), [])[0]}
