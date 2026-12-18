# -*- coding: utf-8 -*-
"""
Director de cupo (spec 043): reparte el trabajo entre Groq, otras nubes gratis y este ordenador según el contexto.

  * Todas las llamadas a Groq (y a Mistral/OVH) pasan por el cliente HTTP compartido (`ai_clients.http_client`),
    cuyo transporte apunta aquí lo que dice cada respuesta: cuántas peticiones quedan (cabeceras x-ratelimit-*),
    cuándo se renuevan y, si contesta 429, cuánto hay que esperar (retry-after).
  * Mientras un servicio «descansa», el transporte contesta 429 al instante SIN llamar: cada parte de la app pasa a
    su respaldo en el acto, en vez de gastar tiempo (y peticiones) fallando cada 10 s.
  * `ahorrar(servicio)`: si Groq descansa o le queda menos del 15 % (AULA_CUPO_AHORRO), lo que este ordenador hace
    bien se hace aquí (transcribir con faster-whisper; la pizarra, primero con OCR).
  * Cada servicio lleva su propia cuenta: Groq limita por modelo (stt = whisper; chat:<modelo> para texto/visión).
  * Los descansos largos (> 5 min, p. ej. el cupo del día) se guardan en aula_data/cupo.json para no olvidarlos al
    reiniciar. AULA_CUPO_PERSISTIR=0 lo desactiva.

GET /assistant/cupo (solo desde este equipo): el estado, para el indicador «🧭» de la app.
"""
from __future__ import annotations

import json
import os
import re
import threading
import time
from typing import Optional

from fastapi import APIRouter, Request

router = APIRouter(prefix="/cupo", tags=["lumi-cupo"])

HOSTS = {"api.groq.com": "groq", "api.mistral.ai": "mistral", "oai.endpoints.kepler.ai.cloud.ovh.net": "ovh"}
NOMBRES = {"groq": "Groq", "mistral": "Mistral", "ovh": "OVH", "local": "tu ordenador", "ocr": "tu ordenador (OCR)"}
_L = threading.Lock()
_E: dict = {}                      # "groq|stt" → {hasta, lim, rest, reset, frac_t, n429, t}
_USO: dict = {}                    # servicio → {motor, motivo, t}: lo último que se usó (para el indicador)
_cargado = False


def _ahorro() -> float:
    try:
        return float(os.getenv("AULA_CUPO_AHORRO", "0.15"))
    except ValueError:
        return 0.15


def _archivo():
    from app.config import DATA_DIR
    return DATA_DIR / "cupo.json"


def _persistir() -> bool:
    return os.getenv("AULA_CUPO_PERSISTIR", "1") != "0"


def _cargar() -> None:
    global _cargado
    if _cargado:
        return
    _cargado = True
    if not _persistir():
        return
    try:
        d = json.loads(_archivo().read_text(encoding="utf-8"))
        ahora = time.time()
        for k, v in (d or {}).items():
            if isinstance(v, dict) and float(v.get("hasta", 0)) > ahora:
                _E.setdefault(k, {})["hasta"] = float(v["hasta"])
    except Exception:
        pass


def _guardar() -> None:
    if not _persistir():
        return
    try:
        largos = {k: {"hasta": v["hasta"]} for k, v in _E.items() if v.get("hasta", 0) - time.time() > 300}
        f = _archivo()
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(json.dumps(largos), encoding="utf-8")
    except Exception:
        pass


def segundos(v: Optional[str]) -> Optional[float]:
    """«2m59.56s», «1h2m», «120ms», «7» → segundos (None si no se entiende)."""
    if not v:
        return None
    v = str(v).strip()
    try:
        return float(v)
    except ValueError:
        pass
    tot = sum(float(n) * {"ms": 0.001, "h": 3600, "m": 60, "s": 1}[u] for n, u in re.findall(r"([\d.]+)(ms|h|m|s)", v))
    return tot or None


_MODELO = re.compile(rb'"model"\s*:\s*"([^"]{1,120})"')


def clave(request) -> Optional[tuple[str, str]]:
    """(proveedor, servicio) de una petición httpx, o None si no es de una nube que se vigila."""
    prov = HOSTS.get(request.url.host)
    if not prov:
        return None
    if "/audio/" in request.url.path:
        return prov, "stt"
    modelo = ""
    try:
        m = _MODELO.search(request.content or b"")
        modelo = m.group(1).decode("utf-8", "replace") if m else ""
    except Exception:                                      # cuerpo en streaming: sin modelo
        pass
    return prov, f"chat:{modelo}" if modelo else "chat"


def anota(prov: str, servicio: str, status: int, headers) -> None:
    """Lo que ha contestado la nube: cupo restante y, si es 429, hasta cuándo no se le vuelve a llamar."""
    _cargar()
    ahora = time.time()
    g = (lambda k: headers.get(k)) if headers is not None else (lambda k: None)
    with _L:
        e = _E.setdefault(f"{prov}|{servicio}", {})
        e["t"] = ahora
        lr, rr = g("x-ratelimit-limit-requests"), g("x-ratelimit-remaining-requests")
        try:
            if lr is not None and rr is not None and float(lr) > 0:
                e["lim"], e["rest"] = int(float(lr)), int(float(rr))
                e["reset"] = ahora + (segundos(g("x-ratelimit-reset-requests")) or 86400)
        except ValueError:
            pass
        lt, rt = g("x-ratelimit-limit-tokens"), g("x-ratelimit-remaining-tokens")
        try:
            if lt is not None and rt is not None and float(lt) > 0:
                e["frac_t"] = float(rt) / float(lt)
        except ValueError:
            pass
        if status == 429:
            espera = (segundos(g("retry-after")) or segundos(g("x-ratelimit-reset-requests"))
                      or segundos(g("x-ratelimit-reset-tokens")) or 60.0)
            e["hasta"] = ahora + min(max(espera, 5.0), 24 * 3600.0)
            e["n429"] = e.get("n429", 0) + 1
            if espera > 300:
                _guardar()
        elif status < 400:
            if e.get("hasta", 0) <= ahora:
                e.pop("hasta", None)
            e["n429"] = 0


def descansa(prov: str, servicio: str) -> float:
    """Segundos que le quedan de descanso (0 = se le puede llamar)."""
    _cargar()
    with _L:
        e = _E.get(f"{prov}|{servicio}") or {}
        h = e.get("hasta", 0) - time.time()
    return h if h > 0 else 0.0


def fraccion(prov: str, servicio: str) -> Optional[float]:
    """Lo que le queda del cupo de peticiones (0..1), o None si no se sabe o ya se ha renovado."""
    with _L:
        e = _E.get(f"{prov}|{servicio}") or {}
        if "lim" not in e or e.get("reset", 0) < time.time():
            return None
        return max(0.0, min(1.0, e["rest"] / e["lim"]))


def _clave_servicio(servicio: str) -> str:
    if servicio == "vision":
        from app.config import GROQ_VISION_MODEL
        return f"chat:{GROQ_VISION_MODEL}"
    return servicio


def fmt(seg: float) -> str:
    seg = int(seg)
    return f"{seg} s" if seg < 90 else f"{round(seg / 60)} min" if seg < 5400 else f"{round(seg / 3600)} h"


def ahorrar(servicio: str) -> str:
    """'' si Groq puede con ello; si no, el motivo («Groq descansa 3 min», «a Groq le queda el 9 %»)."""
    cl = _clave_servicio(servicio)
    d = descansa("groq", cl)
    if d:
        return f"Groq descansa {fmt(d)}"
    f = fraccion("groq", cl)
    if f is not None and f < _ahorro():
        return f"a Groq le queda el {round(f * 100)} %"
    return ""


def uso(servicio: str, motor: str, motivo: str = "") -> None:
    """Qué se ha usado de verdad (para el indicador)."""
    with _L:
        _USO[servicio] = {"motor": motor, "motivo": motivo, "t": time.time()}


def _texto() -> dict:
    from app.config import GROQ_TEXT_MODELS
    fr = [fraccion("groq", f"chat:{m}") for m in GROQ_TEXT_MODELS]
    fr = [x for x in fr if x is not None]
    des = [descansa("groq", f"chat:{m}") for m in GROQ_TEXT_MODELS]
    return {"fraccion": max(fr) if fr else None, "descansa": min(des) if des else 0.0}


def resumen() -> dict:
    from app import lumi_nubes
    _cargar()
    serv = {"stt": {"fraccion": fraccion("groq", "stt"), "descansa": descansa("groq", "stt")},
            "vision": {"fraccion": fraccion("groq", _clave_servicio("vision")), "descansa": descansa("groq", _clave_servicio("vision"))},
            "texto": _texto()}
    with _L:
        usado = {k: dict(v) for k, v in _USO.items() if time.time() - v["t"] < 600}
    # el resumen corto del indicador: cuánto le queda a Groq y dónde se hace ahora el audio
    fs = [s["fraccion"] for s in serv.values() if s["fraccion"] is not None]
    trozos = []
    if serv["stt"]["descansa"] or serv["texto"]["descansa"]:
        trozos.append(f"Groq descansa {fmt(max(serv['stt']['descansa'], serv['texto']['descansa']))}")
    elif fs:
        trozos.append(f"Groq {round(min(fs) * 100)} % libre")
    else:
        trozos.append("Groq listo")
    a = usado.get("stt")
    if a and a["motor"] != "groq":
        trozos.append(f"audio en {NOMBRES.get(a['motor'], a['motor'])}")
    p = usado.get("vision")
    if p and p["motor"] != "groq":
        trozos.append(f"pizarra en {NOMBRES.get(p['motor'], p['motor'])}")
    return {"servicios": serv, "usado": usado, "nubes": [x["nombre"] for x in lumi_nubes.disponibles()],
            "ahorro": _ahorro(), "texto": "🧭 " + " · ".join(trozos)}


def reiniciar() -> None:
    """Para las pruebas."""
    global _cargado
    with _L:
        _E.clear()
        _USO.clear()
    _cargado = True


@router.get("")
def estado(request: Request) -> dict:
    from app.lumi_share import local_only
    local_only(request)
    return resumen()
