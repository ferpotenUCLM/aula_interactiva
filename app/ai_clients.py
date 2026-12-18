# -*- coding: utf-8 -*-
"""
Clientes de IA: Groq (transcripción, visión, texto) y Gemini (texto).
"""

import base64
import os
import re
import time

import httpx
from fastapi import HTTPException

from .config import (
    GROQ_API_KEY,
    GEMINI_API_KEY,
    GROQ_TRANSCRIBE_URL,
    GROQ_CHAT_URL,
    GROQ_VISION_MODEL,
    GROQ_TEXT_MODELS,
    GEMINI_TEXT_URL,
)

# ---------------------------------------------------------------------------
# Cliente HTTP compartido
# ---------------------------------------------------------------------------
# Reutiliza conexiones (keep-alive + TLS) en vez de abrir una nueva por
# peticion. El timeout se ajusta por llamada con `timeout=...`.
_http_client: httpx.AsyncClient | None = None


class _Cupo(httpx.AsyncBaseTransport):
    """Spec 043: apunta el cupo que dice cada respuesta de Groq (y Mistral/OVH) y, mientras un servicio descansa,
    contesta 429 al instante sin llamar: así cada parte de la app pasa a su respaldo en el acto."""

    def __init__(self, interior: httpx.AsyncBaseTransport):
        self._t = interior

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        from app import lumi_cupo
        k = lumi_cupo.clave(request)
        if k:
            d = lumi_cupo.descansa(*k)
            if d:
                return httpx.Response(429, headers={"retry-after": str(int(d) + 1), "x-aula-cupo": "sin-llamar"},
                                      json={"error": {"message": f"Cupo de {k[0]} agotado: descansa {int(d)} s más (no se ha llamado)."}},
                                      request=request)
        resp = await self._t.handle_async_request(request)
        if k:
            lumi_cupo.anota(k[0], k[1], resp.status_code, resp.headers)
        return resp

    async def aclose(self) -> None:
        await self._t.aclose()


def http_client() -> httpx.AsyncClient:
    global _http_client
    if _http_client is None or _http_client.is_closed:
        _http_client = httpx.AsyncClient(
            timeout=httpx.Timeout(60.0),
            transport=_Cupo(httpx.AsyncHTTPTransport(limits=httpx.Limits(max_connections=20,
                                                                         max_keepalive_connections=10))),
        )
    return _http_client


async def close_http_client() -> None:
    """Cierra el cliente compartido al apagar la aplicacion."""
    global _http_client
    if _http_client is not None and not _http_client.is_closed:
        await _http_client.aclose()
    _http_client = None


def _check_groq() -> None:
    if not GROQ_API_KEY:
        raise HTTPException(500, "Falta GROQ_API_KEY en el entorno.")


def _check_gemini() -> None:
    if not GEMINI_API_KEY:
        raise HTTPException(500, "Falta GEMINI_API_KEY en el entorno.")


# Groq limita cada modelo de voz por separado (peticiones al día). Si el primero se agota, se pasa al siguiente,
# y se recuerda hasta cuándo está agotado para no gastar una petición en cada trozo de la clase.
GROQ_STT_MODELS = [m.strip() for m in os.getenv("GROQ_STT_MODELS", "whisper-large-v3-turbo,whisper-large-v3").split(",")
                   if m.strip()] or ["whisper-large-v3-turbo"]
_stt_agotado: dict[str, float] = {}


def _espera_429(r: httpx.Response) -> float:
    """Segundos hasta que el modelo vuelve a aceptar peticiones (cabeceras de Groq); 15 min si no lo dice."""
    for h in ("retry-after", "x-ratelimit-reset-requests"):
        v = r.headers.get(h)
        if not v:
            continue
        try:
            return max(5.0, float(v))
        except ValueError:
            pass
        t = sum(float(n) * {"h": 3600, "m": 60, "s": 1}[u] for n, u in re.findall(r"([\d.]+)([hms])", v))
        if t > 0:
            return max(5.0, t)
    return 900.0


def stt_modelos_libres() -> list[str]:
    ahora = time.time()
    libres = [m for m in GROQ_STT_MODELS if _stt_agotado.get(m, 0) <= ahora]
    return libres or GROQ_STT_MODELS[:1]          # todos agotados: se prueba el primero (puede haberse renovado)


async def groq_transcribe(audio: bytes, filename: str, palabras: list | None = None) -> str:
    """Texto del audio. Spec 049: con `palabras` (una lista), la rellena con {start, end, text} de cada palabra
    (o de cada frase, si Groq no da palabras) para repartir el texto entre hablantes. Si un modelo de voz está
    agotado (429) o Groq falla (5xx), prueba el siguiente de GROQ_STT_MODELS antes de rendirse."""
    _check_groq()
    headers = {"Authorization": f"Bearer {GROQ_API_KEY}"}
    files = {"file": (filename, audio, "audio/webm")}
    error = None
    for modelo in stt_modelos_libres():
        data = {"model": modelo, "language": "es", "response_format": "json"}
        if palabras is not None:
            data.update({"response_format": "verbose_json", "timestamp_granularities[]": ["word", "segment"]})
        r = await http_client().post(GROQ_TRANSCRIBE_URL, headers=headers,
                                     files=files, data=data, timeout=60.0)
        if r.status_code == 200:
            _stt_agotado.pop(modelo, None)
            break
        error = HTTPException(r.status_code, f"Groq transcribe: {r.text[:200]}")
        if r.status_code == 429:
            _stt_agotado[modelo] = time.time() + _espera_429(r)
            print(f"[groq] {modelo} agotado: se prueba el siguiente modelo de voz")
            continue
        if r.status_code >= 500:
            continue
        raise error
    else:
        raise error or HTTPException(502, "Groq transcribe: sin modelos de voz")
    j = r.json()
    if palabras is not None:
        try:
            src = j.get("words") or j.get("segments") or []
            palabras.extend({"start": float(w["start"]), "end": float(w["end"]),
                             "text": str(w.get("word", w.get("text", ""))).strip()} for w in src)
        except Exception:
            palabras.clear()                       # sin tiempos fiables: el reparto usará el de respaldo
    return j.get("text", "").strip()


async def groq_vision(image: bytes, mime: str, prompt: str) -> str:
    _check_groq()
    b64 = base64.b64encode(image).decode()
    body = {
        "model": GROQ_VISION_MODEL,
        "messages": [{
            "role": "user",
            "content": [
                {"type": "text", "text": prompt},
                {"type": "image_url",
                 "image_url": {"url": f"data:{mime};base64,{b64}"}},
            ],
        }],
        "temperature": 0.2,
        "max_completion_tokens": 800,
    }
    headers = {"Authorization": f"Bearer {GROQ_API_KEY}",
               "Content-Type": "application/json"}
    r = await http_client().post(GROQ_CHAT_URL, headers=headers, json=body,
                                 timeout=90.0)
    if r.status_code != 200:
        raise HTTPException(r.status_code, f"Groq vision: {r.text[:200]}")
    try:
        return r.json()["choices"][0]["message"]["content"].strip()
    except (KeyError, IndexError):
        return "no determinable"


async def groq_text(prompt: str) -> str:
    _check_groq()
    body_base = {
        "messages": [{"role": "user", "content": prompt}],
        "temperature": 0.3,
        "max_completion_tokens": 900,
    }
    headers = {"Authorization": f"Bearer {GROQ_API_KEY}",
               "Content-Type": "application/json"}

    last_error = None
    for model in GROQ_TEXT_MODELS:
        body = {**body_base, "model": model}
        r = await http_client().post(GROQ_CHAT_URL, headers=headers,
                                     json=body, timeout=60.0)

        if r.status_code == 200:
            try:
                return r.json()["choices"][0]["message"]["content"].strip()
            except (KeyError, IndexError):
                last_error = f"{model}: respuesta sin contenido"
                continue  # prueba el siguiente modelo

        # 404 = modelo no existe (retirado, mal escrito, sin acceso)
        # 400 = a veces Groq lo usa para "modelo no disponible"
        # 429 = límite de velocidad: también merece la pena probar otro modelo
        # 5xx = fallo temporal del proveedor: probamos el siguiente modelo
        if r.status_code in (400, 404, 429, 500, 502, 503):
            last_error = f"{model}: {r.status_code} {r.text[:150]}"
            continue

        # Cualquier otro error (401 clave inválida, 500 del servidor…) no se
        # arregla probando otro modelo: lo propagamos tal cual.
        raise HTTPException(r.status_code, f"Groq texto ({model}): {r.text[:200]}")

    # Spec 043: Groq no puede → otra nube que pueda recibir contenido de clase (OVH, si tiene clave)
    from app import lumi_nubes, lumi_cupo
    try:
        txt, quien = await lumi_nubes.texto(prompt, clase=True)
        lumi_cupo.uso("texto", quien.lower(), "Groq no responde")
        return txt
    except lumi_nubes.SinNube:
        pass
    # Si hemos agotado toda la cadena sin éxito
    raise HTTPException(502, f"Ningún modelo de texto de Groq respondió. Último error: {last_error}")


async def gemini_only(prompt: str) -> str | None:
    """Gemini sin pasar a Groq si falla (None): la fusión decide entonces cómo encajar el texto en el cupo de Groq."""
    if not GEMINI_API_KEY:
        return None
    try:
        r = await http_client().post(f"{GEMINI_TEXT_URL}?key={GEMINI_API_KEY}",
                                     json={"contents": [{"parts": [{"text": prompt}]}]}, timeout=90.0)
        if r.status_code != 200:
            return None
        return r.json()["candidates"][0]["content"]["parts"][0]["text"].strip() or None
    except (httpx.HTTPError, KeyError, IndexError, ValueError):
        return None


async def gemini_text(prompt: str) -> str:
    """Fusion con Gemini; si el modelo/API falla, fallback a Groq texto."""
    if not GEMINI_API_KEY:
        return await groq_text(prompt)
    body = {"contents": [{"parts": [{"text": prompt}]}]}
    url = f"{GEMINI_TEXT_URL}?key={GEMINI_API_KEY}"
    try:
        r = await http_client().post(url, json=body, timeout=60.0)
    except httpx.HTTPError:
        return await groq_text(prompt)
    # 404 = modelo retirado; 429 = cuota; 400/403 = peticion rechazada.
    # En todos esos casos Groq es un plan B razonable.
    if r.status_code in (400, 403, 404, 429, 500, 502, 503):
        return await groq_text(prompt)
    if r.status_code != 200:
        raise HTTPException(r.status_code, f"Gemini fuse: {r.text[:200]}")
    try:
        return r.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
    except (KeyError, IndexError):
        return ""
