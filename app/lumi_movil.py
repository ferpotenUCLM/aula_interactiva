# -*- coding: utf-8 -*-
"""
Los móviles se ayudan entre ellos (specs 056 y 057).

  * Malla WebRTC: el servidor solo presenta a los móviles (pasa la oferta y la respuesta); después las frases que a uno le
    faltan se las da otro directamente. Sin servidores de terceros (ni STUN): solo funciona dentro de la misma red.
    Lo que llega de un compañero se enseña «sin confirmar» hasta que el servidor lo repite.
  * Búsqueda en la clase: con conexión contesta el buscador completo del ordenador; si se corta, el móvil busca él solo en un
    paquete de pocos KB en el que cada frase ya trae sus palabras relacionadas (las calcula e5 en el ordenador).
"""
from __future__ import annotations

import asyncio
import re
import secrets
import threading
import time
from pathlib import Path
from typing import Literal, Optional

import numpy as np
from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, Field

from app import lumi_live as L

router = APIRouter(prefix="/live", tags=["lumi-live"])

VECINOS, MAX_MALLA, POR_MIN = 3, 200, 60
_colas: dict[str, asyncio.Queue] = {}              # mid → la cola SSE de ese móvil
_gasto: dict[str, list[float]] = {}
MID = r"^[a-f0-9]{16}$"


def apuntar(mid: Optional[str], q: asyncio.Queue) -> None:
    if mid and re.match(MID, mid) and (mid in _colas or len(_colas) < MAX_MALLA):
        _colas[mid] = q


def quitar(mid: Optional[str], q: asyncio.Queue) -> None:
    if mid and _colas.get(mid) is q:
        del _colas[mid]
        _gasto.pop(mid, None)


class EntrarIn(BaseModel):
    pin: str = Field(max_length=8)
    mid: str = Field(pattern=MID)


class SenalIn(EntrarIn):
    para: str = Field(pattern=MID)
    tipo: Literal["oferta", "respuesta"]
    sdp: str = Field(min_length=20, max_length=8000)


def _cupo(mid: str) -> None:
    ahora = time.monotonic()
    g = _gasto[mid] = [t for t in _gasto.get(mid, []) if ahora - t < 60]
    if len(g) >= POR_MIN:
        raise HTTPException(429, "Demasiados avisos seguidos")
    g.append(ahora)


@router.post("/malla/entrar")
async def entrar(body: EntrarIn, request: Request) -> dict:
    L._auth(body.pin, request)
    if body.mid not in _colas:
        raise HTTPException(409, "Primero hay que estar conectado a los subtítulos")
    _cupo(body.mid)
    otros = [m for m in _colas if m != body.mid]
    secrets.SystemRandom().shuffle(otros)
    return {"vecinos": otros[:VECINOS], "epoch": L._epoch}


@router.post("/malla/senal")
async def senal(body: SenalIn, request: Request) -> dict:
    L._auth(body.pin, request)
    if body.mid not in _colas:
        raise HTTPException(409, "Primero hay que estar conectado a los subtítulos")
    _cupo(body.mid)
    q = _colas.get(body.para)
    if q is None:
        raise HTTPException(404, "Ese móvil ya no está")
    try:
        q.put_nowait({"type": "malla", "de": body.mid, "tipo": body.tipo, "sdp": body.sdp, "id": 0})
    except asyncio.QueueFull:
        raise HTTPException(429, "Ese móvil va saturado")
    return {"ok": True}


# ── búsqueda sin conexión ─────────────────────────────────────────────────────
# Medido (spec 057): llevar un vector por palabra pesaba 334 KB y no acertaba más que las palabras solas. Lo que sí ayuda es
# que el ordenador apunte en cada frase sus palabras relacionadas («latencia» → «retraso»): pesa unos pocos KB.
N_COMUNES, RELACIONADAS, POR_VEZ = 5000, 30, 40
_B: dict = {"listo": False, "error": "", "haciendo": False}
_BL = threading.Lock()
_fv: dict[str, np.ndarray] = {}                    # texto de la frase → su vector (solo las de esta emisión)


def _f() -> Path:
    from app.config import DATA_DIR
    return Path(DATA_DIR) / "movil_palabras.npz"


def _comunes() -> list[tuple[str, str]]:
    from wordfreq import top_n_list
    from app import lumi_brain as B
    vistos: dict = {}
    for w in top_n_list("es", N_COMUNES * 2):
        t = B._tok(w)
        if len(t) == 1 and len(t[0]) >= 3 and t[0].isalpha():
            vistos.setdefault(t[0], w)                       # la raíz que usa la búsqueda → la palabra tal cual (con tildes)
        if len(vistos) >= N_COMUNES:
            break
    return list(vistos.items())


def _normal(m: np.ndarray) -> np.ndarray:
    return m / (np.linalg.norm(m, axis=1, keepdims=True) + 1e-9)


def _base() -> Optional[dict]:
    """Los vectores de las palabras comunes. Se calculan una vez (unos segundos) y se guardan."""
    if _B["listo"]:
        return _B
    try:
        z = np.load(_f(), allow_pickle=False)
        _B.update(pal=[str(x) for x in z["pal"]], v=z["v"].astype(np.float32), listo=True)
        return _B
    except Exception:
        return None


def preparar() -> bool:
    with _BL:
        if _base():
            return True
        try:
            from app import lumi_embed as E
            if not E.available():
                _B["error"] = "sin modelo de significado"
                return False
            com = _comunes()
            m = np.vstack([E.embed([w for _, w in com[i:i + 256]], "query", cache=False) for i in range(0, len(com), 256)])
            f = _f()
            f.parent.mkdir(parents=True, exist_ok=True)
            tmp = f.with_name("movil_palabras.tmp.npz")
            np.savez(tmp, pal=np.array([k for k, _ in com]), v=_normal(m - m.mean(0)).astype(np.float16))
            tmp.replace(f)
            return bool(_base())
        except Exception as e:
            _B["error"] = str(e)[:120]
            return False


def _relacionadas(textos: list[str], b: dict) -> Optional[list[list[str]]]:
    """Las palabras comunes más cercanas a cada frase. Con pocas frases no hay con qué comparar, y no se inventa nada."""
    from app import lumi_embed as E
    with _BL:
        faltan = [t for t in dict.fromkeys(textos) if t not in _fv][:POR_VEZ]        # poco a poco: que la clase no lo note
        if faltan:
            m = E.embed(faltan, "passage")          # se queda en la caché: el buscador completo también los usa
            if m is None:
                return None
            _fv.update(zip(faltan, m))
        vivos = set(textos)
        for t in [t for t in _fv if t not in vivos]:
            del _fv[t]
        hay = [t for t in textos if t in _fv]
        if len(hay) < 8:
            return None
        F = np.vstack([_fv[t] for t in hay])
    S = _normal(F - F.mean(0)) @ b["v"].T
    S -= S.mean(0) * 0.5
    top = np.argpartition(-S, RELACIONADAS, axis=1)[:, :RELACIONADAS]
    de = {t: [b["pal"][j] for j in top[i]] for i, t in enumerate(hay)}
    return [de.get(t, []) for t in textos]


def paquete(frases: list[dict]) -> dict:
    """Todo lo que necesita el móvil: las frases, y de cada una sus palabras (`w`) y las relacionadas (`x`), como números."""
    from app import lumi_brain as B
    b = _base()
    rel = _relacionadas([x["text"] for x in frases], b) if b and frases else None
    pal: list[str] = []
    ids: dict[str, int] = {}
    df: dict[int, int] = {}

    def num(w: str) -> int:
        if w not in ids:
            ids[w] = len(pal)
            pal.append(w)
        return ids[w]

    fr = []
    for k, x in enumerate(frases):
        w = [num(t) for t in dict.fromkeys(B._tok(x["text"]))]
        for i in w:
            df[i] = df.get(i, 0) + 1
        fr.append({"id": x.get("id", 0), "who": x.get("who", ""), "t": x["text"], "w": w,
                   "x": [i for i in map(num, rel[k] if rel else []) if i not in w]})
    return {"pal": pal, "df": {str(k): c for k, c in df.items()}, "n": max(1, len(fr)), "frases": fr,
            "completo": bool(rel) and all(rel) or bool(_B["error"]) or 0 < len(fr) < 8}


def _frases() -> list[dict]:
    return [e for e in list(L._backlog) if e.get("text") and not e.get("type")]


@router.get("/buscador")
def buscador(request: Request, pin: Optional[str] = Query(None, max_length=8)) -> dict:
    L._auth(pin, request)
    if not _base() and not _B["haciendo"] and not _B["error"]:
        _B["haciendo"] = True
        threading.Thread(target=lambda: (preparar(), _B.update(haciendo=False)), daemon=True, name="movil-vec").start()
    return {**paquete(_frases()), "epoch": L._epoch}


class BuscarIn(EntrarIn):
    q: str = Field(min_length=2, max_length=200)


@router.post("/buscar")
def buscar(body: BuscarIn, request: Request) -> dict:
    """Con conexión contesta el buscador completo (spec 053), que acierta más. La pregunta no se guarda ni se apunta."""
    L._auth(body.pin, request)
    _cupo(body.mid)
    from app import lumi_evidencia as V
    docs = [{"key": f"vivo{e['id']}", "id": e["id"], "who": e.get("who", ""), "text": e["text"], "src": "log",
             "ts": e.get("ts") or "", "session": "vivo", "title": ""} for e in _frases()]
    r = V.buscar(body.q, docs, [], 5, "vivo") if docs else {}
    return {"frases": [{"id": h["id"], "who": h["who"], "t": h["text"]} for h in (r.get("hits") or r.get("cerca") or [])[:5]],
            "seguro": bool(r.get("hits"))}
