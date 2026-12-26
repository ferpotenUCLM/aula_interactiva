# -*- coding: utf-8 -*-
"""
El sótano de la casita (spec 058): páginas del laboratorio y lo que gasta la app, medido de verdad.

  /laboratorio  panel de rendimiento y puertas a lo demás      /avatar    el espejo: tu avatar
  /galaxia      los conceptos del curso como un cielo          /senales   gestos ante la cámara y sonido con forma
  GET  /assistant/lab/rendimiento   memoria, procesador, tiempos por ruta y tamaños (solo este equipo)
  POST /assistant/lab/medir         una búsqueda real en tus clases, cronometrada
"""
from __future__ import annotations

import base64
import os
import sys
import time
from collections import deque
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from app.lumi_share import local_only

router = APIRouter(prefix="/lab", tags=["lab"])
page_router = APIRouter(include_in_schema=False)

STATIC = Path(__file__).resolve().parent / "lab_static"
PAGINAS = {"laboratorio", "avatar", "galaxia", "senales", "rostro", "mirada", "lectura", "teclado", "reflejo", "escaner", "animo", "semblante", "panel"}
ESTATICOS = {"lab.css", "lab.js", "avatar.js", "espejo.js", "galaxia.js", "senales.js", "sonido.js",
              "rostro.js", "boveda.js", "escaneo.js", "espejito.js", "rastreo.js", "control.js", "mirada.js", "lectura.js", "teclado.js",
              "reflejo.js", "holo.js", "contacto.js", "compania.js", "gestos.js", "escaner.js", "miradas.js", "escaner-movil.js", "fotoavatar.js", "animo.js", "mirafina.js", "semblante.js", "acompana.js", "semblanza.js", "panel.js"}
_T0 = time.time()
_RUTAS: dict[str, deque] = {}
_FLUJOS = ("/assistant/live/stream", "/assistant/live/holo", "/juegos/mp", "/bienvenida/audio")


def anotar(ruta: str, s: float) -> None:
    """La llama el escudo en cada petición: solo la ruta y el tiempo, nunca el contenido."""
    if ruta.startswith(_FLUJOS):
        return
    if ruta not in _RUTAS and len(_RUTAS) >= 200:
        return
    _RUTAS.setdefault(ruta, deque(maxlen=100)).append(s)


def _memoria_mb() -> Optional[float]:
    try:
        for ln in Path("/proc/self/status").read_text().splitlines():
            if ln.startswith("VmRSS"):
                return round(int(ln.split()[1]) / 1024, 1)
    except OSError:
        pass
    if sys.platform == "win32":
        try:
            import ctypes
            from ctypes import wintypes

            class PMC(ctypes.Structure):
                _fields_ = [("cb", wintypes.DWORD), ("PageFaultCount", wintypes.DWORD)] + [(n, ctypes.c_size_t) for n in (
                    "PeakWorkingSetSize", "WorkingSetSize", "a", "b", "c", "d", "PagefileUsage", "PeakPagefileUsage")]
            p = PMC()
            p.cb = ctypes.sizeof(p)
            k = ctypes.windll.kernel32
            k.GetCurrentProcess.restype = wintypes.HANDLE
            if ctypes.windll.psapi.GetProcessMemoryInfo(wintypes.HANDLE(k.GetCurrentProcess()), ctypes.byref(p), p.cb):
                return round(p.WorkingSetSize / 1048576, 1)
        except Exception:
            return None
    return None


def _pct(xs: list[float], p: float) -> float:
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(p * len(xs)))]


@router.get("/rendimiento")
def rendimiento(request: Request) -> dict:
    local_only(request)
    from app import lumi_embed as E, lumi_evidencia as V, lumi_paquete as P, lumi_red as R
    rutas = [{"ruta": r, "n": len(x), "p50_ms": round(_pct(x, .5) * 1000, 1), "p95_ms": round(_pct(x, .95) * 1000, 1)}
             for r, x in ((r, list(d)) for r, d in list(_RUTAS.items())) if x]
    rutas.sort(key=lambda r: -r["n"])
    ix = V._INDICES.get("clase")
    c = P._C
    return {"memoria_mb": _memoria_mb(), "cpu_s": round(time.process_time(), 2), "marcha_s": round(time.time() - _T0),
            "nucleos": os.cpu_count(), "rutas": rutas[:12], "fragmentos": len(ix.docs) if ix is not None else 0,
            "significado": E.available(), "red": R.activo(),
            "paquete_kb": round(len(c["gz"]) / 1024) if c.get("gz") else None,
            "avatar_kb": round((STATIC / "avatar.js").stat().st_size / 1024, 1)}


@router.post("/medir")
def medir(request: Request) -> dict:
    """Busca en tus clases una frase tuya ya guardada, 5 veces. No devuelve el texto: solo los tiempos."""
    local_only(request)
    from app import lumi_brain as B, lumi_evidencia as V
    docs = B._docs([])
    if not docs:
        return {"fragmentos": 0, "ms": []}
    ms = []
    for i in range(5):
        q = " ".join(docs[(i + 1) * len(docs) // 6]["text"].split()[:6])
        t = time.perf_counter()
        V.buscar(q, docs, B._store().fts_search(B._tok(q), 20), 6)
        ms.append(round((time.perf_counter() - t) * 1000, 1))
    return {"fragmentos": len(docs), "ms": ms}


class CarasIn(BaseModel):
    foto: str = Field(max_length=1_500_000)
    camara: str = Field(max_length=1_500_000)


@router.post("/misma-cara")
def misma_cara(body: CarasIn, request: Request) -> dict:
    """Spec 059: ¿la persona de la foto es la que está ante la cámara? Las dos imágenes se comparan y se olvidan."""
    local_only(request)
    from app import lumi_personas as P
    if not P.cara_disponible():
        return {"igual": False, "motivo": "Faltan los modelos para comparar caras: escanéate con la cámara."}
    vs = []
    for d, donde in ((body.foto, "En la foto"), (body.camara, "En la cámara")):
        try:
            caras = P._embed_caras(base64.b64decode(d.split(",", 1)[-1], validate=True))
        except (ValueError, HTTPException):
            raise HTTPException(400, "No es una imagen")
        if len(caras) != 1:
            return {"igual": False, "motivo": f"{donde} tiene que haber una sola cara, y veo {len(caras) or 'ninguna'}."}
        vs.append(caras[0])
    ok = P._coseno(*vs) >= P.CARA_UMBRAL
    return {"igual": ok, "motivo": "" if ok else "La cara de la foto no parece la tuya. Aquí solo se puede crear tu propio avatar."}


class ParecidoIn(BaseModel):
    pares: list[CarasIn] = Field(min_length=1, max_length=4)       # foto que NO se usó para hacer el avatar · el avatar en la misma postura


@router.post("/parecido")
def parecido(body: ParecidoIn, request: Request) -> dict:
    """Spec 060: ¿un programa que reconoce caras cree que el avatar eres tú? Se compara con lo que se parecen dos fotos tuyas."""
    local_only(request)
    from app import lumi_personas as P
    if not P.cara_disponible():
        return {"hay": False}

    def huella(d: str):
        try:
            v = P._embed_caras(base64.b64decode(d.split(",", 1)[-1], validate=True))
        except (ValueError, HTTPException):
            return None
        return v[0] if len(v) == 1 else None
    fs, av = [huella(p.foto) for p in body.pares], [huella(p.camara) for p in body.pares]
    c = [P._coseno(f, a) for f, a in zip(fs, av) if f and a]
    entre = [P._coseno(a, b) for i, a in enumerate(fs) for b in fs[i + 1:] if a and b]
    return {"hay": bool(c), "avatar": [round(float(x), 3) for x in c], "fotos": [round(float(x), 3) for x in entre], "minimo": P.CARA_UMBRAL}


@page_router.get("/laboratorio")
@page_router.get("/avatar")
@page_router.get("/galaxia")
@page_router.get("/senales")
@page_router.get("/rostro")
@page_router.get("/mirada")
@page_router.get("/lectura")
@page_router.get("/teclado")
@page_router.get("/reflejo")
@page_router.get("/escaner")
@page_router.get("/animo")
@page_router.get("/semblante")
@page_router.get("/panel")
def pagina(request: Request):
    return FileResponse(STATIC / (request.url.path.strip("/") + ".html"), media_type="text/html", headers={"Cache-Control": "no-cache"})


@page_router.get("/lab/{nombre}")
def estatico(nombre: str):
    if nombre not in ESTATICOS:
        raise HTTPException(404, "No existe")
    return FileResponse(STATIC / nombre, media_type="text/css" if nombre.endswith(".css") else "application/javascript",
                        headers={"Cache-Control": "no-cache"})
