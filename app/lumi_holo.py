# -*- coding: utf-8 -*-
"""
Profesor holograma (spec 059): los móviles reciben tu cara una sola vez y después solo once números por postura.
La cara vive en memoria, nunca en el disco: se borra al apagarlo, al terminar la emisión o si la página del profesor calla 30 s.

  POST   /assistant/live/holo/cara   (este equipo)   la malla con su textura      DELETE /assistant/live/holo  → fuera
  POST   /assistant/live/holo/pose   (este equipo)   unas pocas posturas
  GET    /assistant/live/holo/estado · /cara · /flujo   (móviles, con el PIN de la emisión)
"""
from __future__ import annotations

import asyncio
import time
from typing import Optional

from fastapi import APIRouter, HTTPException, Query, Request, Response
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, conlist

from app import lumi_live as L
from app.lumi_share import local_only

router = APIRouter(prefix="/live/holo", tags=["lumi-live"])
MAX_CARA, CALLADO, N = 1_500_000, 30.0, 11
_H: dict = {"cara": None, "v": 0, "poses": [], "seq": 0, "t": 0.0}


def _fuera() -> None:
    if _H["cara"] is not None:
        _H.update(cara=None, poses=[], t=0.0)
        L.notify({"type": "holo", "on": False})


def _vivo() -> bool:
    if _H["cara"] is not None and (not L._enabled() or time.monotonic() - _H["t"] > CALLADO):
        _fuera()
    return _H["cara"] is not None


@router.post("/cara")
async def cara(request: Request) -> dict:
    local_only(request)
    L._need()
    if int(request.headers.get("content-length") or 0) > MAX_CARA:
        raise HTTPException(413, "La cara pesa demasiado")
    b = await request.body()
    if len(b) > MAX_CARA or b[:4] != b"LR01":
        raise HTTPException(400, "Eso no es una cara escaneada")
    _H.update(cara=b, v=_H["v"] + 1, poses=[], t=time.monotonic())
    L.notify({"type": "holo", "on": True})
    return {"ok": True, "kb": round(len(b) / 1024, 1)}


class PoseIn(BaseModel):
    p: conlist(conlist(int, min_length=N, max_length=N), min_length=1, max_length=6) = Field(...)


@router.post("/pose")
async def pose(body: PoseIn, request: Request) -> dict:
    local_only(request)
    if not _vivo():
        raise HTTPException(409, "El holograma está apagado")
    _H.update(poses=[[max(-200, min(200, x)) for x in q] for q in body.p], seq=_H["seq"] + 1, t=time.monotonic())
    return {"ok": True}


@router.delete("")
async def apaga(request: Request) -> dict:
    local_only(request)
    _fuera()
    return {"ok": True}


@router.get("/estado")
async def estado(request: Request, pin: Optional[str] = Query(None, max_length=8)) -> dict:
    L._auth(pin, request)
    return {"on": _vivo(), "v": _H["v"]}


@router.get("/cara")
async def baja(request: Request, pin: Optional[str] = Query(None, max_length=8)) -> Response:
    L._auth(pin, request)
    if not _vivo():
        raise HTTPException(404, "No hay holograma")
    return Response(_H["cara"], media_type="application/octet-stream", headers={"Cache-Control": "no-store"})


@router.get("/flujo")
async def flujo(request: Request, pin: Optional[str] = Query(None, max_length=8)):
    L._auth(pin, request)

    async def gen():
        visto, tick = -1, 0.0
        while _vivo() and not await request.is_disconnected():
            if _H["seq"] != visto and _H["poses"]:           # solo lo último: un móvil lento se salta posturas, no se atrasa
                visto = _H["seq"]
                yield "data:" + "|".join(",".join(map(str, q)) for q in _H["poses"]) + "\n\n"
                tick = time.monotonic()
            elif time.monotonic() - tick > 10:
                tick = time.monotonic()
                yield ": sigo aquí\n\n"
            await asyncio.sleep(0.05)
        yield "event: fin\ndata: 1\n\n"
    return StreamingResponse(gen(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
