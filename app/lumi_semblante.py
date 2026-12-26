# -*- coding: utf-8 -*-
"""
El diario del semblante (spec 063): medias por minuto, solo números, y solo si la persona ha pedido guardarlas.

La cara se lee en el navegador (lab_static/semblante.js); aquí no llega nunca una imagen, ni un punto de la cara. Lo que llega es
«en este minuto, 70 % concentración y 20 % duda». Se guarda en la base de datos de este ordenador y se borra solo a los 120 días.

  POST   /assistant/semblante/minutos    minutos nuevos de una persona
  GET    /assistant/semblante/analisis   tus horas, tus temas y lo que se puede decir de ellos sin inventar
  GET    /assistant/semblante/clase      el pulso de varias personas: sin nombres, y solo si son cinco o más
  GET    /assistant/semblante/datos.csv  todo lo tuyo, para llevártelo
  DELETE /assistant/semblante            borrar lo tuyo

Una cara no dice lo que siente alguien: son pistas. Por eso cada conclusión pide días de sobra y una diferencia que no se explique por azar.
"""
from __future__ import annotations

import csv
import io
import random
from collections import defaultdict
from contextlib import contextmanager
from datetime import datetime
from time import time
from typing import Optional

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field, field_validator

from app.lumi_share import local_only

router = APIRouter(prefix="/semblante", tags=["semblante"], dependencies=[Depends(local_only)])
ESTADOS = ("centrado", "duda", "cansancio", "gusto", "lejos")
QUIEN = r"^[A-Za-z0-9_-]{1,40}$"
GRUPO = 5                    # con menos personas no se enseña nada de grupo: se podría adivinar quién es quién
DIAS = 120                   # lo más viejo se borra solo
FALTAN = 4                   # días distintos (o ratos) que hacen falta para comparar algo
FRANJAS = {"por la mañana": range(6, 13), "por la tarde": range(13, 20), "por la noche": (20, 21, 22, 23, 0, 1, 2, 3, 4, 5)}

SCHEMA = """
CREATE TABLE IF NOT EXISTS semblante_minutos(persona TEXT NOT NULL, t INTEGER NOT NULL, seg INTEGER NOT NULL,
  centrado REAL NOT NULL, duda REAL NOT NULL, cansancio REAL NOT NULL, gusto REAL NOT NULL, lejos REAL NOT NULL,
  parp INTEGER NOT NULL DEFAULT 0, bost INTEGER NOT NULL DEFAULT 0, tema TEXT NOT NULL DEFAULT '', PRIMARY KEY(persona, t));
"""
_LISTAS: set = set()


@contextmanager
def _tx():
    from app.lumi_study import _tx as study_tx
    with study_tx() as c:
        k = str(c.execute("PRAGMA database_list").fetchone()[2])
        if k not in _LISTAS:
            c.executescript(SCHEMA)
            _LISTAS.add(k)
        yield c


class Minuto(BaseModel):
    t: int = Field(ge=1_600_000_000_000, le=4_102_444_800_000)      # milisegundos, como los da el navegador
    seg: int = Field(ge=5, le=75)
    p: dict[str, float]
    parp: int = Field(0, ge=0, le=300)
    bost: int = Field(0, ge=0, le=30)
    tema: str = Field("", max_length=80)

    @field_validator("p")
    @classmethod
    def _reparto(cls, v: dict) -> dict:
        if set(v) != set(ESTADOS) or not all(0 <= x <= 1 for x in v.values()) or not 0.9 <= sum(v.values()) <= 1.1:
            raise ValueError("cada minuto reparte el 100 % entre los cinco estados")
        return v


class MinutosIn(BaseModel):
    persona: str = Field("yo", pattern=QUIEN)
    minutos: list[Minuto] = Field(min_length=1, max_length=240)


@router.post("/minutos")
def guarda(body: MinutosIn) -> dict:
    with _tx() as c:
        c.executemany("INSERT OR REPLACE INTO semblante_minutos(persona,t,seg,centrado,duda,cansancio,gusto,lejos,parp,bost,tema) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                      [(body.persona, m.t // 60000, m.seg, *(round(m.p[e], 3) for e in ESTADOS), m.parp, m.bost, " ".join(m.tema.split())) for m in body.minutos])
        c.execute("DELETE FROM semblante_minutos WHERE t < ?", (int(time() / 60) - DIAS * 1440,))
    return {"guardados": len(body.minutos)}


def borra(persona: Optional[str] = None) -> int:
    """Borra lo de una persona, o lo de todas si no se dice cuál."""
    with _tx() as c:
        return c.execute("DELETE FROM semblante_minutos" + (" WHERE persona=?" if persona else ""), ((persona,) if persona else ())).rowcount


@router.delete("")
def borrar(persona: str = Query("yo", pattern=QUIEN)) -> dict:
    return {"borrados": borra(persona)}


def _filas(persona: str) -> list[dict]:
    with _tx() as c:
        return [dict(r) for r in c.execute("SELECT * FROM semblante_minutos WHERE persona=? ORDER BY t", (persona,))]


# ── Qué se puede decir ───────────────────────────────────────────────────────
def _media(filas: list[dict], e: str) -> float:
    s = sum(f["seg"] for f in filas)
    return sum(f[e] * f["seg"] for f in filas) / s if s else 0.0


def _resumen(filas: list[dict]) -> dict:
    return {"min": round(sum(f["seg"] for f in filas) / 60), "p": {e: round(_media(filas, e), 3) for e in ESTADOS}}


def _azar(a: list[float], b: list[float], n: int = 2000) -> float:
    """¿Con qué frecuencia el puro azar daría una diferencia así? (barajando quién es de cada grupo)"""
    g, junto = random.Random(7), a + b
    d = abs(sum(a) / len(a) - sum(b) / len(b))
    k = 0
    for _ in range(n):
        g.shuffle(junto)
        x, y = junto[:len(a)], junto[len(a):]
        k += abs(sum(x) / len(x) - sum(y) / len(y)) >= d - 1e-12
    return (k + 1) / (n + 1)


def _pct(x: float) -> str:
    return f"{round(x * 100)} %"


def _horas(filas: list[dict]) -> tuple[Optional[str], str]:
    """La mejor franja del día para concentrarse. Se compara día a día: los minutos de un mismo rato no son pruebas distintas."""
    por = {n: defaultdict(list) for n in FRANJAS}
    for f in filas:
        d = datetime.fromtimestamp(f["t"] * 60)
        for n, hs in FRANJAS.items():
            if d.hour in hs:
                por[n][d.date()].append(f)
    medias = {n: [_media(fs, "centrado") for fs in ds.values() if sum(f["seg"] for f in fs) >= 600] for n, ds in por.items()}
    hay = {n: v for n, v in medias.items() if len(v) >= FALTAN}
    if len(hay) < 2:
        return None, f"Para comparar tus horas hacen falta {FALTAN} días en dos franjas distintas, con diez minutos cada día."
    mejor = max(hay, key=lambda n: sum(hay[n]) / len(hay[n]))
    otros = [x for n, v in hay.items() if n != mejor for x in v]
    a, b = sum(hay[mejor]) / len(hay[mejor]), sum(otros) / len(otros)
    if a - b < 0.08 or _azar(hay[mejor], otros) > 0.05:
        return None, "Entre unas horas y otras no veo una diferencia clara."
    return f"Te concentras mejor {mejor}: {_pct(a)} frente a {_pct(b)} el resto del día.", ""


def _ratos(filas: list[dict]) -> list[list[dict]]:
    r: list[list[dict]] = []
    for f in filas:
        if r and f["t"] - r[-1][-1]["t"] <= 15:
            r[-1].append(f)
        else:
            r.append([f])
    return r


def _aguante(filas: list[dict]) -> tuple[Optional[str], str]:
    """A partir de qué minuto baja la concentración, si pasa casi siempre."""
    ratos = [r for r in _ratos(filas) if r[-1]["t"] - r[0]["t"] >= 30]
    if len(ratos) < FALTAN:
        return None, f"Para saber cuánto aguantas seguido hacen falta {FALTAN} ratos de media hora."
    for corte in range(20, 70, 10):
        pares = [(_media([f for f in r if f["t"] - r[0]["t"] < corte], "centrado"), _media([f for f in r if f["t"] - r[0]["t"] >= corte], "centrado"))
                 for r in ratos if r[-1]["t"] - r[0]["t"] >= corte + 5]
        if len(pares) < FALTAN:
            break
        baja = sum(a - b >= 0.08 for a, b in pares)
        if baja >= len(pares) * 0.8 and sum(a - b for a, b in pares) / len(pares) >= 0.12:
            return f"A partir del minuto {corte} la concentración te baja (en {baja} de {len(pares)} ratos). Prueba a parar un poco antes.", ""
    return None, "En tus ratos largos no veo un minuto a partir del cual te cueste más."


def _temas(filas: list[dict]) -> tuple[list[dict], Optional[str]]:
    por = defaultdict(list)
    for f in filas:
        if f["tema"]:
            por[f["tema"]].append(f)
    l = [{"tema": t, **_resumen(fs)} for t, fs in por.items() if sum(f["seg"] for f in fs) >= 300]
    l.sort(key=lambda x: -x["p"]["duda"])
    if len(l) < 3 or l[0]["min"] < 8:
        return l[:12], None
    resto = _media([f for f in filas if f["tema"] and f["tema"] != l[0]["tema"]], "duda")
    if l[0]["p"]["duda"] - resto < 0.12:
        return l[:12], None
    return l[:12], f"Con «{l[0]['tema']}» se te nota más duda: {_pct(l[0]['p']['duda'])} frente a {_pct(resto)} en lo demás. Puede ser buen tema para repasar."


def _repasos(filas: list[dict], repasos: list[tuple[int, bool]]) -> Optional[str]:
    """Tarjetas recordadas con cansancio y sin él (el minuto de cada repaso se busca en el diario)."""
    por = {f["t"]: f for f in filas}
    con, sin = [], []
    for t, bien in repasos:
        f = por.get(t) or por.get(t - 1) or por.get(t + 1)
        if f:
            (con if f["cansancio"] >= 0.4 else sin).append(bien)
    if len(con) < 10 or len(sin) < 10:
        return None
    a, b = sum(con) / len(con), sum(sin) / len(sin)
    if b - a < 0.15 or _azar([float(x) for x in con], [float(x) for x in sin]) > 0.05:
        return None
    return f"Con cansancio recuerdas {sum(con)} de {len(con)} tarjetas; sin él, {sum(sin)} de {len(sin)}. Descansar antes de repasar te sale a cuenta."


def analiza(filas: list[dict], repasos: Optional[list[tuple[int, bool]]] = None) -> dict:
    """Todo lo que se enseña a partir del diario. `filas` van por orden de tiempo."""
    horas, dias = defaultdict(list), defaultdict(list)
    for f in filas:
        d = datetime.fromtimestamp(f["t"] * 60)
        horas[d.hour].append(f)
        dias[d.date().isoformat()].append(f)
    (h, h0), (a, a0), (temas, tm) = _horas(filas), _aguante(filas), _temas(filas)
    return {"minutos": round(sum(f["seg"] for f in filas) / 60), "dias": [{"dia": d, **_resumen(fs)} for d, fs in sorted(dias.items())[-14:]],
            "horas": [{"h": k, **_resumen(fs)} for k, fs in sorted(horas.items()) if sum(f["seg"] for f in fs) >= 300],
            "temas": temas, "dice": [x for x in (h, a, tm, _repasos(filas, repasos or [])) if x], "falta": [x for x in (h0, a0) if x], "guarda_dias": DIAS}


@router.get("/analisis")
def analisis(persona: str = Query("yo", pattern=QUIEN)) -> dict:
    filas = _filas(persona)
    repasos: list[tuple[int, bool]] = []
    if filas:
        with _tx() as c:
            if c.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='card_reviews'").fetchone():
                for r in c.execute("SELECT ts, recalled FROM card_reviews WHERE recalled IS NOT NULL ORDER BY id DESC LIMIT 2000"):
                    try:
                        repasos.append((int(datetime.fromisoformat(r["ts"]).timestamp() // 60), bool(r["recalled"])))
                    except ValueError:
                        continue
    return analiza(filas, repasos)


@router.get("/clase")
def clase(minutos: int = Query(60, ge=5, le=240)) -> dict:
    """Cada persona pesa lo mismo, no se dice cuántas son y, si en un tramo hay menos de cinco, ese tramo no existe."""
    t0 = int(time() / 60) - minutos
    with _tx() as c:
        filas = [dict(r) for r in c.execute("SELECT * FROM semblante_minutos WHERE t >= ?", (t0,))]
    por: dict = defaultdict(lambda: defaultdict(list))
    for f in filas:
        por[f["t"] // 5][f["persona"]].append(f)
    tramos = [{"t": k * 5 * 60000, "p": {e: round(sum(_media(fs, e) for fs in v.values()) / len(v), 2) for e in ESTADOS}}
              for k, v in sorted(por.items()) if len(v) >= GRUPO]
    return {"tramos": tramos, "grupo": GRUPO, "aviso": "" if tramos else f"Hacen falta al menos {GRUPO} personas a la vez que hayan querido guardar su diario. Con menos no se enseña nada, para que no se pueda saber de quién es."}


@router.get("/datos.csv")
def datos(persona: str = Query("yo", pattern=QUIEN)) -> Response:
    b = io.StringIO()
    w = csv.writer(b)
    w.writerow(["fecha", "segundos", *ESTADOS, "parpadeos", "bostezos", "tema"])
    for f in _filas(persona):
        tema = f["tema"]
        w.writerow([datetime.fromtimestamp(f["t"] * 60).isoformat(timespec="minutes"), f["seg"], *(f[e] for e in ESTADOS), f["parp"], f["bost"],
                    "'" + tema if tema[:1] in "=+-@" else tema])          # que una hoja de cálculo no lo tome por una fórmula
    return Response(b.getvalue(), media_type="text/csv; charset=utf-8", headers={"Content-Disposition": 'attachment; filename="mi_semblante.csv"'})
