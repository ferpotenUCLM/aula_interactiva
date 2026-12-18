# -*- coding: utf-8 -*-
"""
Detector de jerga en directo (spec 012 R7), 100 % local.

Mira lo que el profesor ha dicho en los últimos minutos y señala las palabras poco comunes en español
(frecuencia Zipf < 3 según wordfreq, que trae las frecuencias dentro del paquete: sin internet) que no ha
explicado. «Explicada» = aparece con una definición («X es…», «X significa…», «o sea», «es decir», «llamamos X»…).
«Vista» = ya es un concepto de una clase anterior. Los textos no salen del ordenador.
"""
from __future__ import annotations

import re
from functools import lru_cache
from typing import Optional

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from app import lumi_ml as M
from app.lumi_share import local_only

router = APIRouter(prefix="/jerga", tags=["jerga"])

RARE = 3.0          # Zipf: 3 = una vez por millón de palabras; «casa» ≈ 5,5, «latencia» ≈ 2,5
_W = re.compile(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+(?:-[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+)*")
_DEF_AFTER = r"\s*(?:,\s*)?(?:es|son|significa|significan|quiere decir|consiste|se refiere|sirve|o sea|es decir|\()"
_DEF_BEFORE = r"(?:llamamos|llama|denomina|denominamos|conoce como|conocido como|conocida como|definimos|definición de|que es)\s+(?:el |la |los |las |un |una )?"


@lru_cache(maxsize=1)
def _zipf():
    try:
        from wordfreq import zipf_frequency
        return lambda w: zipf_frequency(w, "es")
    except Exception:                       # sin wordfreq: no se marca nada (mejor callar que molestar)
        return None


def available() -> bool:
    return _zipf() is not None


@lru_cache(maxsize=20000)
def zipf(word: str) -> float:
    f = _zipf()
    return 9.0 if f is None else f(word.lower())


_FUT = ("é", "ás", "á", "emos", "éis", "án", "ía", "ías", "íamos", "ían")
_TAIL = "dsnraeoil"


def _ordinary(w: str) -> bool:
    """Falsas alarmas: verbos en futuro o condicional («probaré» → probar), plurales y femeninos de palabras
    comunes, y palabras cortadas por la transcripción («sensibilida» → sensibilidad)."""
    for e in _FUT:
        if w.endswith("r" + e) and zipf(w[:-len(e)]) >= RARE:
            return True
    for suf, base in (("es", ""), ("s", ""), ("a", "o"), ("as", "os")):
        if w.endswith(suf) and len(w) > len(suf) + 3 and zipf(w[:-len(suf)] + base) >= RARE + 0.5:
            return True
    if zipf(w) == 0:
        return any(zipf(w + c) >= RARE for c in _TAIL)
    return False


def commonness(word: str) -> float:
    """Para YAKE: cuánto de corriente es una palabra (0 si no hay datos)."""
    return zipf(word) if available() else 0.0


def _known() -> set:
    try:
        from app.lumi_study import _tx
        with _tx() as c:
            return {M._norm(r[0]) for r in c.execute("SELECT term FROM study_concepts")}
    except Exception:
        return set()


def detect(texts: list[str], known: Optional[set] = None, limit: int = 12) -> list[dict]:
    if not available():
        return []
    stop = M._stop()
    known = _known() if known is None else known
    full = " ".join(texts)
    low = M._norm(full)
    seen: dict = {}
    for w in _W.findall(full):
        if len(w) < 5:
            continue
        k = M._norm(w)
        if k in stop or k in seen:
            if k in seen:
                seen[k]["count"] += 1
            continue
        z = zipf(w)
        if z >= RARE or _ordinary(w.lower()):
            continue
        seen[k] = {"term": w, "key": k, "zipf": round(z, 2), "count": 1}
    out = []
    for k, t in seen.items():
        rk = re.escape(k)
        t["explained"] = bool(re.search(rf"\b{rk}\b{_DEF_AFTER}", low) or re.search(rf"{_DEF_BEFORE}{rk}\b", low))
        t["known"] = k in known or any(k in kn.split() for kn in known if " " in kn)
        out.append(t)
    out.sort(key=lambda t: (t["explained"] or t["known"], t["zipf"], -t["count"]))
    return out[:limit]


class JergaIn(BaseModel):
    texts: list[str] = Field(default_factory=list, max_length=200)


@router.post("")
def jerga(body: JergaIn, request: Request) -> dict:
    local_only(request)
    texts = [str(t)[:600] for t in body.texts][-200:]
    return {"available": available(), "terms": detect(texts)}
