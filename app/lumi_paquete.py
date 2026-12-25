# -*- coding: utf-8 -*-
"""
Un solo paquete con los scripts de Lumi y del asistente (spec 045: velocidad).

Antes la página pedía 37 scripts sueltos (1,5 MB sin comprimir) y el navegador los bajaba de 6 en 6. Ahora:
  * /paquete.js?v=<huella>  → todos juntos, en el mismo orden, comprimidos (gzip) y con caché de un año: la huella
    cambia en cuanto cambia cualquier archivo, así que nunca se queda uno viejo.
  * Cada archivo va dentro de su propio try/catch: si uno falla al arrancar, los demás siguen (como cuando iban sueltos).
  * /paquete-ok.js  → si el paquete no llegara a ejecutarse (por lo que sea), carga los scripts sueltos de siempre.
  * AULA_PAQUETE=0 vuelve al modo antiguo (scripts sueltos).
"""
from __future__ import annotations

import gzip
import hashlib
import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from fastapi import APIRouter, Request
from fastapi.responses import Response

page_router = APIRouter(tags=["paquete"])

APP = Path(__file__).parent
_BIEN = ["lumi_reloj.js", "lumi_mente.js", "lumi_mundo.js", "lumi_cuerpo.js", "lumi_gato.js", "lumi_acciones.js",
         "lumi_sorpresas.js", "lumi_surreal.js", "lumi_oscuro.js", "lumi_alma.js", "lumi_saber.js", "lumi_huellas.js",
         "lumi_suenos.js", "lumi_michi_mente.js", "lumi_idioma.js", "lumi_memoria.js", "lumi_personas.js",
         "lumi_michi_ojo.js", "lumi_liberacion.js", "lumi_michi_realidad.js", "lumi_gore.js", "lumi_michi_agencia.js",
         "lumi_michi_voz.js", "lumi_escondite.js", "lumi_michi_planes.js", "lumi_michi_cerebro.js", "lumi_dialogo.js",
         "lumi_michi_consola.js", "lumi_sonido.js", "lumi_misterio.js", "lumi_kawaii.js"]
# (dirección de siempre, archivo en disco), en el orden en que deben ejecutarse
SCRIPTS: list[tuple[str, Path]] = (
    [(f"/bienvenida/{m}", APP / "bienvenida_static" / m) for m in _BIEN]
    + [("/bienvenida.js", APP / "bienvenida_static" / "bienvenida.js"),
       ("/assistant/ordenes.js", APP / "assistant_static" / "ordenes.js"),
       ("/assistant/assistant.js", APP / "assistant_static" / "assistant.js"),
       ("/assistant/facil.js", APP / "assistant_static" / "facil.js"),
       ("/assistant/quien.js", APP / "assistant_static" / "quien.js"),
       ("/juegos/juegos.js", APP / "juegos_static" / "juegos.js")])
INMUTABLE = "public, max-age=31536000, immutable"
_C: dict = {"huella": None, "crudo": b"", "gz": b"", "firma": None, "visto": 0.0}
_LOCK = threading.Lock()

_OK_JS = """/* spec 045: si el paquete no se ejecutó, se cargan los scripts sueltos, en orden */
(function () {
  if (window.__aulaPaquete) return;
  console.warn('[aula] el paquete no se ejecutó: cargo los scripts sueltos');
  %s.forEach(function (u) { var s = document.createElement('script'); s.src = u; s.async = false; document.body.appendChild(s); });
})();
"""


def activo() -> bool:
    return os.getenv("AULA_PAQUETE", "1") != "0"


_MIRAN = ThreadPoolExecutor(12, thread_name_prefix="aula-firma")


def _firma() -> tuple:
    """Fecha y tamaño de cada archivo. Todos a la vez: en el disco de Windows visto desde WSL cada consulta tarda, pero no se estorban."""
    def f(p: Path) -> tuple:
        try:
            s = p.stat()
            return s.st_mtime_ns, s.st_size
        except OSError:
            return 0, 0
    return tuple(_MIRAN.map(f, (p for _, p in SCRIPTS)))


def construir(forzar: bool = False) -> dict:
    """El paquete al día. Mirar 37 archivos en el disco de Windows desde WSL cuesta ~0,3 s, así que, una vez hecho,
    la comprobación va en segundo plano (como mucho cada 2 s) y la petición nunca espera por ella."""
    if not forzar and _C["huella"]:
        if time.monotonic() - _C["visto"] >= 2.0 and _LOCK.acquire(blocking=False):
            _C["visto"] = time.monotonic()
            _LOCK.release()
            threading.Thread(target=_rehacer, daemon=True).start()
        return _C
    return _rehacer(forzar)


def _rehacer(forzar: bool = False) -> dict:
    with _LOCK:
        _C["visto"] = time.monotonic()
        firma = _firma()
        if not forzar and firma == _C["firma"]:
            return _C
        partes = ["/* Aula Inclusiva PRO: paquete de scripts (spec 045). Generado; no editar. */\n"]
        for url, p in SCRIPTS:
            try:
                src = p.read_text(encoding="utf-8")
            except OSError:
                partes.append(f"console.error('[aula] falta {url}');\n")
                continue
            partes.append(f"/* ── {url} ── */\ntry {{\n{src}\n}} catch (e) {{ console.error('[aula] {url}', e); }}\n")
        partes.append("window.__aulaPaquete = 1;\n")
        crudo = "".join(partes).encode("utf-8")
        _C.update(huella=hashlib.sha256(crudo).hexdigest()[:16], crudo=crudo, gz=gzip.compress(crudo, 6, mtime=0), firma=firma)
        return _C


def snippet() -> str:
    """Las etiquetas <script> que se inyectan en la página."""
    if not activo():
        return "".join(f'<script src="{u}" defer></script>' for u, _ in SCRIPTS)
    # spec 051: al pedir la PÁGINA se comprueba en el momento que el paquete está al día; antes se miraba en
    # segundo plano y la primera recarga tras un cambio traía el paquete viejo («a veces no veo los cambios»)
    c = _rehacer() if _C["huella"] else construir()
    return f'<script src="/paquete.js?v={c["huella"]}" defer></script><script src="/paquete-ok.js" defer></script>'


@page_router.get("/paquete.js", include_in_schema=False)
def paquete(request: Request, v: str = "") -> Response:
    c = construir()
    if v and v != c["huella"]:
        c = _rehacer()                             # spec 051: piden otra versión: se comprueba ya, sin esperar
    etag = f'"{c["huella"]}"'
    cab = {"ETag": etag, "Cache-Control": INMUTABLE if v == c["huella"] else "no-cache", "Vary": "Accept-Encoding"}
    if request.headers.get("if-none-match") == etag:
        return Response(status_code=304, headers=cab)
    if "gzip" in request.headers.get("accept-encoding", ""):
        return Response(c["gz"], media_type="text/javascript; charset=utf-8", headers={**cab, "Content-Encoding": "gzip"})
    return Response(c["crudo"], media_type="text/javascript; charset=utf-8", headers=cab)


@page_router.get("/paquete-ok.js", include_in_schema=False)
def paquete_ok() -> Response:
    import json
    return Response(_OK_JS % json.dumps([u for u, _ in SCRIPTS]), media_type="text/javascript; charset=utf-8",
                    headers={"Cache-Control": "no-cache"})
