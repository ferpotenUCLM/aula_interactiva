# -*- coding: utf-8 -*-
"""
El escudo de la app (spec 045): seguridad, robustez y un vigilante de lentitud.

  * Órdenes solo desde la propia app: un POST/PUT/PATCH/DELETE que llega desde OTRA web abierta en el navegador
    (cabecera Origin de otro sitio o Sec-Fetch-Site: cross-site) se rechaza. Así una página cualquiera no puede, por
    ejemplo, empezar una descarga de 4 GB ni borrar datos mandando peticiones a localhost.
  * Límite de tamaño de lo que se sube (AULA_MAX_SUBIDA_MB, 100 por defecto), antes de leerlo en memoria.
  * Cabeceras de protección: nosniff, sin Referer hacia fuera y la app no se puede incrustar en otra web.
  * Un error inesperado nunca deja la página colgada: respuesta clara y se apunta en aula_data/errores.log.
  * Vigilante: cada petición de más de 0,3 s se apunta (GET /assistant/lentas, solo desde este equipo).
  * Precalentado: al arrancar el servidor se preparan en segundo plano el paquete de scripts y las listas de clases.
"""
from __future__ import annotations

import importlib
import logging
import os
import threading
import time
import traceback
from collections import deque
from pathlib import Path
from urllib.parse import urlparse

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

router = APIRouter(tags=["escudo"])
log = logging.getLogger("aula.escudo")

LENTA_S = 0.3
_LENTAS: deque = deque(maxlen=100)
_SIN_CUERPO = ("GET", "HEAD", "OPTIONS")
# canales largos a propósito: no cuentan como lentos
_LARGOS = ("/assistant/live/stream", "/assistant/chat", "/tts", "/transcribe", "/describe", "/assistant/lumi/precargar")
CABECERAS = {"X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin", "X-Frame-Options": "SAMEORIGIN"}


def max_subida() -> int:
    try:
        return int(float(os.getenv("AULA_MAX_SUBIDA_MB", "100")) * 1_000_000)
    except ValueError:
        return 100_000_000


def otro_sitio(request: Request) -> bool:
    """True si la petición la manda una web distinta de la app (no el profesor, no el móvil del alumno)."""
    if request.headers.get("sec-fetch-site") == "cross-site":
        return True
    origen = request.headers.get("origin")
    if not origen or origen == "null":
        return origen == "null"                     # «null»: un archivo local o un iframe aislado
    # el servidor se llama como diga Host o, detrás de un proxy (GitHub Codespaces), X-Forwarded-Host. Una web ajena no
    # puede poner X-Forwarded-Host: es una cabecera propia y el navegador pediría permiso (CORS) que aquí no se da.
    nombres = {h.strip().lower() for h in (request.headers.get("host", ""), *request.headers.get("x-forwarded-host", "").split(",")) if h.strip()}
    try:
        return urlparse(origen).netloc.lower() not in nombres
    except ValueError:
        return True


def _errores() -> Path:
    return Path(os.getenv("AULA_DATA_DIR", "aula_data")) / "errores.log"


def apuntar_error(request: Request, exc: BaseException) -> None:
    try:
        p = _errores()
        p.parent.mkdir(parents=True, exist_ok=True)
        if p.exists() and p.stat().st_size > 2_000_000:          # nunca crece sin fin
            p.replace(p.with_suffix(".log.1"))
        with p.open("a", encoding="utf-8") as f:
            f.write(f"\n[{time.strftime('%Y-%m-%d %H:%M:%S')}] {request.method} {request.url.path}\n")
            f.write("".join(traceback.format_exception(type(exc), exc, exc.__traceback__))[-6000:])
    except OSError:
        pass


def instalar(app) -> None:
    @app.middleware("http")
    async def _escudo(request: Request, call_next):
        t0 = time.perf_counter()
        if request.method not in _SIN_CUERPO:
            if otro_sitio(request):
                return JSONResponse({"detail": "Petición bloqueada: viene de otra web."}, status_code=403)
            try:
                largo = int(request.headers.get("content-length") or 0)
            except ValueError:
                largo = 0
            if largo > max_subida():
                return JSONResponse({"detail": f"Demasiado grande (máximo {max_subida() // 1_000_000} MB)."}, status_code=413)
        try:
            resp = await call_next(request)
        except Exception as exc:                                  # nada deja la página colgada
            apuntar_error(request, exc)
            log.exception("error en %s", request.url.path)
            return JSONResponse({"detail": "Algo ha fallado en el servidor. Está apuntado en aula_data/errores.log."},
                                status_code=500)
        for k, v in CABECERAS.items():
            resp.headers.setdefault(k, v)
        dt = time.perf_counter() - t0
        try:                                                      # spec 058: tiempos por ruta para el laboratorio
            from app.lumi_lab import anotar
            ruta = request.scope.get("route")
            if ruta is not None:
                anotar(getattr(ruta, "path", ""), dt)
        except Exception:
            pass
        if dt > LENTA_S and not request.url.path.startswith(_LARGOS):
            _LENTAS.append({"ruta": request.url.path, "metodo": request.method, "s": round(dt, 3),
                            "cuando": time.strftime("%H:%M:%S")})
            log.warning("lenta: %s %s %.2fs", request.method, request.url.path, dt)
        return resp


@router.get("/assistant/lentas", include_in_schema=False)
def lentas(request: Request) -> dict:
    from app.lumi_share import local_only
    local_only(request)
    return {"umbral_s": LENTA_S, "lentas": list(_LENTAS)[::-1]}


def precalentar() -> None:
    """En segundo plano, unos segundos después de arrancar: que la primera visita no pague la preparación."""
    def trabajo():
        time.sleep(3)
        for m in ("edge_tts", "scipy.signal", "scipy.fftpack", "scipy.io.wavfile", "scipy.sparse"):       # lo que ya no se carga al arrancar
            try:
                importlib.import_module(m)
            except ImportError as e:
                log.info("precalentado %s: %s", m, type(e).__name__)
        for nombre, f in (("paquete", lambda: __import__("app.lumi_paquete", fromlist=["x"]).construir()),
                          ("clases", lambda: __import__("app.lumi_archive", fromlist=["x"]).list_classes(all_courses=True)),
                          ("estudio", lambda: __import__("app.lumi_study", fromlist=["x"]).content()),
                          ("crónica", lambda: __import__("app.lumi_cronica", fromlist=["x"]).timeline())):
            try:
                f()
            except Exception as e:                                # precalentar nunca rompe nada
                log.info("precalentado %s: %s", nombre, type(e).__name__)
    threading.Thread(target=trabajo, name="aula-precalentado", daemon=True).start()
