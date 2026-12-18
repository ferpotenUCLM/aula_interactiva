# -*- coding: utf-8 -*-
"""
Modelos locales con Ollama (spec 040).

Lumi puede usar los modelos que tengas instalados en Ollama, en este ordenador:
  * eligiéndolos en el desplegable del chat (en lugar de Groq), o
  * como RESPALDO automático cuando Groq falla (sin internet, sin cupo, error): por defecto gemma3:1b.

Reglas:
  * Solo se habla con Ollama en una dirección local (127.0.0.1 / localhost / ::1). Nada sale del ordenador.
  * Los modelos «cloud» de Ollama (se ejecutan fuera) NUNCA se ofrecen ni se usan.
  * Solo se usa un modelo que esté en la lista de instalados: nada de nombres arbitrarios.
  * Si Ollama no está abierto, no pasa nada: se informa y Lumi sigue como siempre.

Spec 040b: si no hay Ollama, el cerebro integrado de la app (lumi_cerebro.py: gemma3:1b con llama.cpp) hace lo mismo.
Se llama «integrado» (motor «ollama:integrado» en el navegador) y es el respaldo cuando Ollama no tiene gemma3:1b.

Ruta: GET /assistant/lumi/ollama  → {activo, modelos:[{nombre, gb, familia, params}], respaldo, integrado:{…}}
"""
from __future__ import annotations

import re
import time
from urllib.parse import urlparse

import httpx
from fastapi import APIRouter

router = APIRouter(prefix="/lumi", tags=["lumi-ollama"])

_LOCALES = {"127.0.0.1", "localhost", "::1"}
_CACHE: dict = {"t": 0.0, "d": None}
_TTL = 20.0                         # la lista de modelos se pregunta como mucho cada 20 s


class LocalNoDisponible(Exception):
    pass


def _cfg() -> tuple[str, str]:
    from app.config import LOCAL_FALLBACK_MODEL, OLLAMA_URL
    return OLLAMA_URL.rstrip("/"), LOCAL_FALLBACK_MODEL


def url_local(url: str) -> bool:
    try:
        return (urlparse(url).hostname or "") in _LOCALES
    except ValueError:
        return False


def es_nube(m: dict) -> bool:
    """Los modelos «cloud» de Ollama se ejecutan fuera del ordenador: nunca se usan."""
    nombre = str(m.get("name") or m.get("model") or "")
    return nombre.endswith(":cloud") or "-cloud" in nombre.split(":")[-1] or bool(m.get("remote_host") or m.get("remote_model"))


def _client() -> httpx.AsyncClient:
    try:
        from app.ai_clients import http_client
        return http_client()
    except Exception:
        return httpx.AsyncClient(timeout=30)


async def modelos(forzar: bool = False) -> dict:
    """Los modelos instalados en Ollama (sin los «cloud»). Nunca lanza: si Ollama no está, activo=False."""
    now = time.monotonic()
    if not forzar and _CACHE["d"] is not None and now - _CACHE["t"] < _TTL:
        return _CACHE["d"]
    base, respaldo = _cfg()
    d: dict = {"activo": False, "modelos": [], "respaldo": None}
    if url_local(base):
        try:
            r = await _client().get(f"{base}/api/tags", timeout=2.0)
            if r.status_code == 200:
                lista = []
                for m in (r.json().get("models") or []):
                    if es_nube(m):
                        continue
                    det = m.get("details") or {}
                    lista.append({"nombre": m.get("name") or m.get("model"), "gb": round((m.get("size") or 0) / 1e9, 2),
                                  "familia": det.get("family") or "", "params": det.get("parameter_size") or ""})
                lista.sort(key=lambda x: (x["nombre"] != respaldo, x["gb"]))
                d = {"activo": True, "modelos": lista,
                     "respaldo": respaldo if any(x["nombre"] == respaldo for x in lista) else None}
        except Exception:                             # Ollama cerrado o respuesta rara: sin modelos locales
            pass
    try:                                              # spec 040b: el cerebro integrado (sin Ollama)
        from app import lumi_cerebro
        e = lumi_cerebro.estado()
        d["integrado"] = {k: e[k] for k in ("disponible", "motor", "modelo", "instalando", "fase", "progreso", "error", "mb", "licencia")}
        if not d["respaldo"] and e["disponible"]:
            d["respaldo"] = INTEGRADO
    except Exception:
        d["integrado"] = {"disponible": False}
    try:                                              # spec 044: los cerebros descargables (con o sin Ollama)
        from app import lumi_catalogo
        d["catalogo"] = lumi_catalogo.estado({m["nombre"] for m in d["modelos"]})
        d["sueltos"] = lumi_catalogo.sueltos({m["nombre"] for m in d["modelos"]})
    except Exception:
        d["catalogo"] = []
    try:                                              # spec 044: otras nubes con clave, también elegibles en el chat
        from app import lumi_nubes
        d["nubes"] = [{"id": p["id"], "nombre": p["nombre"]} for p in lumi_nubes.disponibles()]
    except Exception:
        d["nubes"] = []
    _CACHE.update(t=now, d=d)
    return d


INTEGRADO = "integrado"
PIENSA_OFF = ("qwen3", "deepseek-r1", "qwq", "gemma4", "granite4")   # Ollama sabe apagarles el «pensar»
PIENSA_SIEMPRE = ("lfm2.5-thinking", "granite4")


def sin_pensar(txt: str) -> str:
    """Quita el «pensar en voz alta»: <think>…</think>, o todo lo de antes de un </think> suelto (la plantilla abre la
    etiqueta y el modelo solo la cierra, como Granite 4.2). Si se quedó pensando sin contestar, devuelve ''."""
    txt = re.sub(r"<think>.*?</think>", "", txt or "", flags=re.S)
    if "</think>" in txt:
        txt = txt.rsplit("</think>", 1)[1]
    return "" if txt.lstrip().startswith("<think>") else txt.strip()


async def instalado(nombre: str) -> bool:
    if nombre == INTEGRADO:
        from app import lumi_cerebro
        return lumi_cerebro.disponible()
    if nombre.startswith(INTEGRADO + ":"):
        from app import lumi_catalogo
        return lumi_catalogo.integrado_ok(nombre[len(INTEGRADO) + 1:])
    return any(m["nombre"] == nombre for m in (await modelos())["modelos"])


async def respaldo() -> str | None:
    """El modelo local de respaldo, si Ollama está abierto y lo tienes instalado."""
    return (await modelos())["respaldo"]


async def chat(modelo: str, mensajes: list[dict], max_tokens: int = 300, temperature: float = 0.4,
               timeout: float = 60.0) -> str:
    """Pregunta a un modelo de Ollama instalado (o al integrado). Lanza LocalNoDisponible si no se puede."""
    if modelo == INTEGRADO or modelo.startswith(INTEGRADO + ":"):   # spec 040b / 044: dentro de la app, sin Ollama
        from app import lumi_catalogo, lumi_cerebro
        ruta = None
        if modelo != INTEGRADO:
            if not await instalado(modelo):
                raise LocalNoDisponible(f"{modelo} no está descargado")
            ruta = lumi_catalogo.ruta_gguf(modelo[len(INTEGRADO) + 1:])
            base_id = modelo[len(INTEGRADO) + 1:]
            if base_id.startswith(PIENSA_SIEMPRE):            # en la app piensa sí o sí: más sitio para la respuesta
                max_tokens += 700
            elif base_id.startswith(("qwen3", "deepseek-r1", "qwq")) and mensajes and mensajes[-1].get("role") == "user":
                mensajes = mensajes[:-1] + [{**mensajes[-1], "content": mensajes[-1]["content"] + " /no_think"}]
        try:
            txt = await lumi_cerebro.chat(mensajes, max_tokens=max_tokens, temperature=temperature, timeout=timeout + 30,
                                          **({"ruta": ruta} if ruta else {}))
        except lumi_cerebro.CerebroNoDisponible as e:
            raise LocalNoDisponible(str(e)) from e
        txt = sin_pensar(txt)
        if not txt:                                           # se quedó pensando sin contestar
            raise LocalNoDisponible(f"{modelo}: sin respuesta")
        return txt
    base, _ = _cfg()
    if not url_local(base):
        raise LocalNoDisponible("Ollama solo se usa en este ordenador")
    if not await instalado(modelo):
        raise LocalNoDisponible(f"{modelo} no está instalado en Ollama")
    body = _cuerpo(modelo, mensajes, max_tokens, temperature, stream=False)
    try:
        r = await _client().post(f"{base}/api/chat", json=body, timeout=timeout)
    except Exception as e:                                # sin conexión, tiempo agotado…
        raise LocalNoDisponible(type(e).__name__) from e
    if r.status_code != 200:
        raise LocalNoDisponible(f"{modelo}: {r.status_code}")
    try:
        txt = (r.json().get("message") or {}).get("content") or ""
    except ValueError as e:
        raise LocalNoDisponible("respuesta rara") from e
    txt = sin_pensar(txt)
    if not txt:
        raise LocalNoDisponible(f"{modelo}: respuesta vacía")
    return txt


MANTENER = "30m"                                              # spec 045: el modelo sigue en memoria 30 min


def _cuerpo(modelo: str, mensajes: list[dict], max_tokens: int, temperature: float, stream: bool) -> dict:
    # num_ctx siempre igual (también al precargar): si cambia, Ollama vuelve a cargar el modelo entero
    body: dict = {"model": modelo, "messages": mensajes, "stream": stream, "keep_alive": MANTENER,
                  "options": {"temperature": temperature, "num_ctx": 4096, "num_predict": max_tokens}}
    if modelo.startswith(PIENSA_OFF):
        body["think"] = False                                 # sin «pensar en voz alta»
    elif modelo.startswith(PIENSA_SIEMPRE):                   # spec 044: piensa sí o sí → más sitio para la respuesta
        body["options"]["num_predict"] = max_tokens + 700
    return body


async def chat_trozos(modelo: str, mensajes: list[dict], max_tokens: int = 300, temperature: float = 0.4,
                      timeout: float = 60.0):
    """Spec 045: la respuesta de un modelo de Ollama palabra a palabra (sin lo que «piensa»).
    Lanza LocalNoDisponible si falla ANTES de la primera palabra; después, simplemente se corta."""
    import json as _json
    base, _ = _cfg()
    if modelo.startswith(INTEGRADO) or not url_local(base) or not await instalado(modelo):
        yield await chat(modelo, mensajes, max_tokens=max_tokens, temperature=temperature, timeout=timeout)
        return
    dentro, pendiente, algo = False, "", False
    try:
        async with _client().stream("POST", f"{base}/api/chat", json=_cuerpo(modelo, mensajes, max_tokens, temperature, True),
                                    timeout=httpx.Timeout(timeout, read=timeout)) as r:
            if r.status_code != 200:
                raise LocalNoDisponible(f"{modelo}: {r.status_code}")
            async for linea in r.aiter_lines():
                if not linea.strip():
                    continue
                try:
                    d = _json.loads(linea)
                except ValueError:
                    continue
                if d.get("error"):
                    raise LocalNoDisponible(str(d["error"])[:120])
                t = (d.get("message") or {}).get("content") or ""
                if t:
                    pendiente += t
                    if not algo and not dentro and pendiente.lstrip().startswith("<think>"):
                        dentro = True
                    if dentro:                                # se salta lo que piensa hasta </think>
                        if "</think>" not in pendiente:
                            continue
                        pendiente, dentro = pendiente.split("</think>", 1)[1].lstrip(), False
                    if "</think>" in pendiente:               # plantilla que abre la etiqueta y solo la cierra
                        pendiente = pendiente.rsplit("</think>", 1)[1].lstrip()
                    if pendiente and (algo or pendiente.strip()):
                        algo = True
                        yield pendiente
                        pendiente = ""
                if d.get("done"):
                    break
    except LocalNoDisponible:
        if algo:
            return
        raise
    except Exception as e:
        if algo:
            return
        raise LocalNoDisponible(type(e).__name__) from e
    if not algo:
        raise LocalNoDisponible(f"{modelo}: respuesta vacía")


async def precargar(modelo: str) -> bool:
    """Spec 045: carga el modelo en memoria antes de la primera pregunta (Ollama o el integrado). Nunca lanza."""
    try:
        if modelo == INTEGRADO or modelo.startswith(INTEGRADO + ":"):
            from app import lumi_catalogo, lumi_cerebro
            if not await instalado(modelo):
                return False
            ruta = lumi_catalogo.ruta_gguf(modelo[len(INTEGRADO) + 1:]) if modelo != INTEGRADO else None
            await lumi_cerebro.precargar(ruta)
            return True
        base, _ = _cfg()
        if not url_local(base) or not await instalado(modelo):
            return False
        r = await _client().post(f"{base}/api/generate", json={"model": modelo, "keep_alive": MANTENER,
                                                                "options": {"num_ctx": 4096}}, timeout=120.0)
        return r.status_code == 200
    except Exception:
        return False


@router.post("/precargar")
async def ver_precargar(body: dict) -> dict:
    m = motor_local(str((body or {}).get("motor") or ""))
    return {"ok": bool(m) and await precargar(m)}


def motor_local(motor: str | None) -> str | None:
    """'ollama:gemma3:1b' → 'gemma3:1b'; cualquier otra cosa → None (Groq)."""
    if motor and motor.startswith("ollama:") and len(motor) > 7:
        return motor[7:][:80]
    return None


@router.get("/ollama")
async def ver_modelos() -> dict:
    return await modelos(forzar=True)
