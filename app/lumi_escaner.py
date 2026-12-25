# -*- coding: utf-8 -*-
"""
El espejo sale a buscarte: escanear tu cara con las fotos del móvil (spec 060).

  1. El ordenador abre un escaneo y enseña un QR con una clave de un solo uso. Caduca a los 25 minutos.
  2. El móvil que la lee primero manda unas 15 fotos guiadas, hechas con su cámara de siempre.
  3. El ordenador mira cada foto (cara, postura, nitidez y que seas tú) y le dice al móvil si vale o hay que repetirla.
  4. Con todas, un proceso aparte (`python -m app.lumi_cara3d`) monta la cara. Las fotos se borran en ese momento.

Con la cámara del ordenador (spec 061, «mil miradas») el móvil no hace falta: de cada postura llega una ráfaga de unas 24 imágenes y
otro proceso (`python -m app.lumi_miradas`) las funde en una sola foto, mejor que cualquiera de ellas. Desde ahí todo sigue igual.

Nada toca el disco: las fotos viven en memoria y se van al acabar, al cerrar o al caducar. Por la red local van sin cifrar, así
que la página recomienda hacerlo en casa.

  Solo este equipo:  POST/GET/DELETE /assistant/lab/escaner · GET …/foto/{paso} · POST …/veredicto · POST …/monta · GET …/cara
                     POST …/rafaga (la cámara de este ordenador)
  Con la clave:      POST …/hola · POST …/sube · GET …/pasos
"""
from __future__ import annotations

import base64
import hmac
import io
import json
import math
import os
import queue
import secrets
import struct
import subprocess
import sys
import threading
import time
from pathlib import Path
from typing import Literal, Optional

from fastapi import APIRouter, Header, HTTPException, Query, Request
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app import lumi_share as S

router = APIRouter(prefix="/lab/escaner", tags=["escaner"])

DURA, MAX_FOTO, MAX_LADO, TOPE_S = 25 * 60, 12_000_000, 4200, 240
MAX_RAFAGA, VISTAS, TOPE_FUNDE_S = 45_000_000, 40, 45
FALLOS, VENTANA = 8, 600
PASOS = ("frente", "tres1", "tres2", "perfil1", "perfil2", "arriba", "abajo", "sonrisa", "dientes", "abre", "beso", "cejas", "cierra", "prueba1", "prueba2")
HACEN_FALTA = ("frente", "tres1", "tres2")
RAIZ = Path(__file__).resolve().parents[1]
NC = {"Cache-Control": "no-store"}

_CERROJO = threading.RLock()
_S: dict = {"e": None}                             # un solo escaneo a la vez
_mal: dict[str, list[float]] = {}


def _para(e: dict) -> None:
    for p in (e.get("proc"), e.get("funde")):
        if p and p.poll() is None:
            p.kill()
    if e.get("cola"):
        e["cola"].put(None)
    if e.get("reloj"):
        e["reloj"].cancel()


def cierra(e: Optional[dict] = None) -> None:
    """Borra el escaneo (o solo ese, si ya hay otro) con sus fotos."""
    with _CERROJO:
        a = _S["e"]
        if a and (e is None or a is e):
            _S["e"] = None
            a["fotos"].clear()
            a["mm"].clear()
            a["cara"] = None
            _para(a)


def _vivo() -> dict:
    with _CERROJO:
        e = _S["e"]
        if e and time.monotonic() > e["fin"]:
            cierra(e)
            e = None
        if not e:
            raise HTTPException(410, "El escaneo ha terminado. Ábrelo otra vez en el ordenador.", headers=NC)          # un 410 se guarda en caché si no se dice lo contrario
        return e


# ── lo que hace el ordenador ─────────────────────────────────────────────────
@router.post("")
def abrir(request: Request, camara: bool = False) -> dict:
    S.local_only(request)
    cierra()
    e = {"t": secrets.token_urlsafe(12), "movil": None, "fin": time.monotonic() + DURA, "fotos": {}, "dicho": {}, "motor": {"estado": "", "p": 0.0, "texto": ""},
         "cara": None, "proc": None, "reloj": None, "cola": queue.Queue() if camara else None, "funde": None, "mm": {}, "pend": []}
    e["reloj"] = threading.Timer(DURA + 1, cierra, (e,))
    e["reloj"].daemon = True
    e["reloj"].start()
    with _CERROJO:
        _S["e"] = e
    if camara:                                     # sin móvil: la clave no se enseña, así que nadie más puede entrar
        threading.Thread(target=_fusor, args=(e,), daemon=True).start()
        return {"dirs": [], "sin_red": False, "nat": False, "pasos": PASOS, "hacen_falta": HACEN_FALTA, "quedan_s": DURA}
    dirs = []
    for a in S.addresses():
        u = f"http://{a['ip']}:{S.hotspot_port() if a['kind'] == 'hotspot' else S._port()}/escaner#{e['t']}"          # tras «#»: la clave no viaja en la dirección
        dirs.append({"tipo": a["kind"], "url": u, "qr": S.qr_svg(u)})
    return {"dirs": dirs, "sin_red": not dirs, "nat": S.in_wsl() and not dirs, "pasos": PASOS, "hacen_falta": HACEN_FALTA, "quedan_s": DURA}


@router.get("")
def estado(request: Request) -> dict:
    S.local_only(request)
    e = _vivo()
    return {"movil": bool(e["movil"]), "fotos": {k: f["v"] for k, f in e["fotos"].items()}, "dicho": e["dicho"], "motor": e["motor"], "lista": bool(e["cara"]), "fundiendo": list(e["pend"]), "miradas": e["mm"],
            "quedan_s": max(0, round(e["fin"] - time.monotonic()))}


@router.delete("")
def cerrar(request: Request) -> dict:
    S.local_only(request)
    cierra()
    return {"ok": True}


@router.get("/foto/{paso}")
def foto(paso: str, request: Request) -> Response:
    S.local_only(request)
    f = _vivo()["fotos"].get(paso)
    if not f:
        raise HTTPException(404, "Esa foto no ha llegado")
    return Response(f["d"], media_type="image/jpeg", headers=NC)


class VeredictoIn(BaseModel):
    paso: Literal[PASOS]                           # type: ignore[valid-type]
    v: int
    nota: Literal["bien", "duda", "mal"]
    texto: str = Field("", max_length=160)


@router.post("/veredicto")
def veredicto(body: VeredictoIn, request: Request) -> dict:
    S.local_only(request)
    e = _vivo()
    f = e["fotos"].get(body.paso)
    if f and f["v"] == body.v:                     # si mientras tanto ha llegado otra, este juicio ya no cuenta
        e["dicho"][body.paso] = {"nota": body.nota, "texto": body.texto, "v": body.v}
    return {"ok": True}


class PuntosIn(BaseModel):
    m: list[float] = Field(min_length=1434, max_length=1434)
    b: dict[str, float] = Field(default_factory=dict, max_length=60)
    sil: str = Field("", max_length=1_500_000)     # PNG en base64


class MontaIn(BaseModel):
    aristas: list[tuple[int, int]] = Field(min_length=300, max_length=6000)
    puntos: dict[str, PuntosIn] = Field(max_length=len(PASOS))
    espejo: bool = False                           # el móvil guarda las selfis dadas la vuelta


@router.post("/monta")
def monta(body: MontaIn, request: Request) -> dict:
    S.local_only(request)
    e = _vivo()
    usa = [k for k in PASOS if k in body.puntos and k in e["fotos"] and not k.startswith("prueba")]
    falta = [k for k in HACEN_FALTA if k not in usa]
    if falta:
        raise HTTPException(422, "Faltan fotos: " + ", ".join(falta))
    if not all(math.isfinite(x) and -2 < x < 3 for k in usa for x in body.puntos[k].m) or not all(0 <= i < 478 for a in body.aristas for i in a):
        raise HTTPException(422, "Los puntos de la cara no son válidos")
    with _CERROJO:
        if e["motor"]["estado"] == "montando":
            raise HTTPException(409, "Ya la estoy montando")
        e["motor"] = {"estado": "montando", "p": 0.0, "texto": "Preparando"}
    cab, trozos = {"aristas": body.aristas, "espejo": body.espejo, "fotos": []}, []
    for k in usa:
        p, d = body.puntos[k], e["fotos"][k]["d"]
        try:
            s = base64.b64decode(p.sil.split(",", 1)[-1], validate=True) if p.sil else b""
        except ValueError:
            s = b""
        cab["fotos"].append({"k": k, "m": p.m, "b": p.b, "n": len(d), "s": len(s)})
        trozos += [d, s]
    threading.Thread(target=_monta, args=(e, json.dumps(cab).encode() + b"\n" + b"".join(trozos)), daemon=True).start()
    return {"ok": True, "fotos": len(usa)}


def _monta(e: dict, entrada: bytes) -> None:
    """La cara se monta en otro proceso: si gasta mucha memoria o falla, la clase no se entera."""
    env = {**os.environ, "OPENBLAS_NUM_THREADS": "4", "OMP_NUM_THREADS": "4", "MKL_NUM_THREADS": "4", "PYTHONIOENCODING": "utf-8"}
    extra = {"creationflags": 0x4000 | 0x08000000} if sys.platform == "win32" else {}           # prioridad baja y sin ventana
    m, cara, fallo = e["motor"], None, "No he podido montar la cara con estas fotos."
    try:
        p = subprocess.Popen([sys.executable, "-m", "app.lumi_cara3d"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, cwd=RAIZ, env=env, **extra)
        e["proc"] = p
        tope = threading.Timer(TOPE_S, p.kill)
        tope.daemon = True
        tope.start()
        try:
            threading.Thread(target=_escribe, args=(p, entrada), daemon=True).start()
            for ln in iter(p.stdout.readline, b""):
                q = json.loads(ln)
                if "p" in q:
                    m.update(p=q["p"], texto=q["t"])
                elif "error" in q:
                    fallo = q["error"]
                elif "n" in q:
                    cara = p.stdout.read(q["n"])
                    m["info"] = q["info"]
                    break
            p.wait(10)
        finally:
            tope.cancel()
            if p.poll() is None:
                p.kill()
    except (OSError, ValueError, subprocess.SubprocessError):
        pass
    with _CERROJO:
        if _S["e"] is not e:
            return
        if cara and cara[:4] == b"LR02":
            e["cara"] = cara
            e["fotos"].clear()                     # ya no hacen falta: se borran aquí mismo
            if e["cola"]:
                m["info"]["miradas"] = sum(x.get("usadas", 0) for x in e["mm"].values())
                e["cola"].put(None)
            m.update(estado="lista", p=1.0, texto="Lista")
        else:
            m.update(estado="error", texto=fallo)


def _escribe(p: subprocess.Popen, entrada: bytes) -> None:
    try:
        p.stdin.write(entrada)
        p.stdin.close()
    except OSError:
        pass


@router.get("/cara")
def cara(request: Request) -> Response:
    S.local_only(request)
    e = _vivo()
    if not e["cara"]:
        raise HTTPException(404, "Todavía no está")
    return Response(e["cara"], media_type="application/octet-stream", headers=NC)


# ── mil miradas: la cámara de este ordenador (spec 061) ──────────────────────
@router.post("/rafaga")
async def rafaga(request: Request, paso: str = Query(max_length=12)) -> dict:
    """Una ráfaga de la misma postura: [largo de la cabecera][{"n": bytes de cada JPEG}][478 puntos de cada una, float32][los JPEG]."""
    S.local_only(request)
    e = _vivo()
    if not e["cola"]:
        raise HTTPException(409, "Este escaneo es con el móvil")
    if paso not in PASOS:
        raise HTTPException(422, "Ese paso no existe")
    if e["motor"]["estado"] in ("montando", "lista"):
        raise HTTPException(409, "Ya no hacen falta más fotos")
    d = bytearray()
    async for c in request.stream():
        d += c
        if len(d) > MAX_RAFAGA:
            raise HTTPException(413, "La ráfaga pesa demasiado")
    d = bytes(d)
    try:
        h = struct.unpack_from("<I", d)[0]
        n = [int(x) for x in json.loads(d[4:4 + h])["n"]] if h < 4000 else []
        a = 4 + h + len(n) * 1434 * 4
        ok = 1 <= len(n) <= VISTAS and min(n) > 0 and a + sum(n) == len(d) and all(math.isfinite(x) and -2 < x < 3 for x in struct.unpack_from(f"<{len(n) * 1434}f", d, 4 + h))
    except (struct.error, ValueError, KeyError, TypeError, UnicodeDecodeError):
        ok = False
    if not ok:
        raise HTTPException(422, "Esa ráfaga no se entiende")
    _mide(d[a:a + n[0]])
    with _CERROJO:
        if _S["e"] is not e:
            raise HTTPException(410, "El escaneo ha terminado.")
        e["pend"].append(paso)
    e["cola"].put((paso, n, d[4 + h:]))
    return {"ok": True, "vistas": len(n)}


def _fusor(e: dict) -> None:
    """Un solo proceso por escaneo va fundiendo las ráfagas según llegan. Si falla con una, vale su imagen del medio."""
    extra = {"creationflags": 0x4000 | 0x08000000} if sys.platform == "win32" else {}
    env = {**os.environ, "OPENBLAS_NUM_THREADS": "2", "OMP_NUM_THREADS": "2", "MKL_NUM_THREADS": "2"}
    while (q := e["cola"].get()) is not None:
        paso, n, d = q
        foto, info, tope = b"", {}, None
        try:
            p = e["funde"]
            if not p or p.poll() is not None:
                p = e["funde"] = subprocess.Popen([sys.executable, "-m", "app.lumi_miradas"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, cwd=RAIZ, env=env, **extra)
            tope = threading.Timer(TOPE_FUNDE_S, p.kill)
            tope.daemon = True
            tope.start()
            p.stdin.write(json.dumps({"n": n}).encode() + b"\n" + d)
            p.stdin.flush()
            r = json.loads(p.stdout.readline() or b"{}")
            foto, info = p.stdout.read(r.get("n") or 0), r.get("info") or {}
        except (OSError, ValueError, subprocess.SubprocessError):
            pass
        finally:
            if tope:
                tope.cancel()
        if not foto:
            i, a = len(n) // 2, len(n) * 1434 * 4
            foto, info = d[a + sum(n[:i]):a + sum(n[:i + 1])], {"vistas": len(n), "usadas": 1}
        with _CERROJO:
            if _S["e"] is not e:
                break
            e["fotos"][paso] = {"d": foto, "v": e["fotos"].get(paso, {}).get("v", 0) + 1}
            e["mm"][paso] = info
            e["dicho"].pop(paso, None)
            e["pend"].remove(paso)
    if e["funde"] and e["funde"].poll() is None:
        e["funde"].kill()


# ── lo que hace el móvil ─────────────────────────────────────────────────────
def _igual(a: Optional[str], b: Optional[str]) -> bool:
    return bool(a and b) and hmac.compare_digest(a.encode(), b.encode())


def _freno(request: Request, falla: bool) -> None:
    q, ahora = S.client_key(request), time.monotonic()
    g = [t for t in _mal.get(q, []) if ahora - t < VENTANA]
    if falla:
        g.append(ahora)
    if g:
        _mal[q] = g
    else:
        _mal.pop(q, None)
    if len(g) >= FALLOS:
        raise HTTPException(429, "Demasiados intentos. Espera unos minutos.")


def _movil(request: Request, clave: Optional[str]) -> dict:
    _freno(request, False)
    e = _vivo()
    if not _igual(clave, e["movil"]):
        _freno(request, True)
        raise HTTPException(403, "Este móvil no está en el escaneo. Lee otra vez el código.")
    return e


class HolaIn(BaseModel):
    t: str = Field(max_length=40)
    movil: str = Field("", max_length=40)


@router.post("/hola")
def hola(body: HolaIn, request: Request) -> dict:
    _freno(request, False)
    e = _vivo()
    if not _igual(body.t, e["t"]):
        _freno(request, True)
        raise HTTPException(403, "Ese código no es el de ahora. Léelo otra vez en el ordenador.")
    with _CERROJO:
        if not e["movil"]:
            e["movil"] = secrets.token_urlsafe(18)
        elif not _igual(body.movil, e["movil"]):
            raise HTTPException(409, "Ese código ya lo ha usado otro móvil. Abre uno nuevo en el ordenador.")
    return {"movil": e["movil"], "pasos": PASOS, "hacen_falta": HACEN_FALTA}


def _mide(d: bytes) -> None:
    from PIL import Image
    try:
        with Image.open(io.BytesIO(d), formats=("JPEG",)) as im:
            w, h = im.size
    except Exception:
        raise HTTPException(415, "Eso no es una foto JPEG")
    if max(w, h) > MAX_LADO or min(w, h) < 400:
        raise HTTPException(422, "El tamaño de la foto no vale")


@router.post("/sube")
async def sube(request: Request, paso: str = Query(max_length=12), x_escaner: Optional[str] = Header(None, max_length=40)) -> dict:
    e = _movil(request, x_escaner)
    if paso not in PASOS:
        raise HTTPException(422, "Ese paso no existe")
    if e["motor"]["estado"] in ("montando", "lista"):
        raise HTTPException(409, "Ya no hacen falta más fotos")
    d = bytearray()
    async for c in request.stream():
        d += c
        if len(d) > MAX_FOTO:
            raise HTTPException(413, "La foto pesa demasiado")
    d = bytes(d)
    _mide(d)
    with _CERROJO:
        if _S["e"] is not e:
            raise HTTPException(410, "El escaneo ha terminado. Ábrelo otra vez en el ordenador.")
        e["fotos"][paso] = {"d": d, "v": e["fotos"].get(paso, {}).get("v", 0) + 1}
        e["dicho"].pop(paso, None)
    return {"ok": True}


@router.get("/pasos")
def pasos(request: Request, x_escaner: Optional[str] = Header(None, max_length=40)) -> dict:
    e = _movil(request, x_escaner)
    return {"pasos": {k: e["dicho"].get(k, {"nota": "mirando", "texto": ""}) for k in {**e["fotos"], **e["dicho"]}}, "motor": e["motor"]["estado"]}
