# -*- coding: utf-8 -*-
"""
Otras nubes gratis de respaldo (spec 043), para cuando Groq no puede. Solo se usan si pones su clave en .env:

  MISTRAL_API_KEY                 Mistral (plan gratis «Experiment»). OJO: en el plan gratis Mistral puede usar lo que
                                  le mandas para entrenar sus modelos. Por eso, por defecto, SOLO el chat general de
                                  Lumi (preguntas de cultura general, nunca lo de tus clases). AULA_MISTRAL_CLASE=1 lo
                                  permite también con el contenido de clase (resúmenes), bajo tu responsabilidad.
                                  Modelo: MISTRAL_MODEL (mistral-small-latest).
  OVH_AI_ENDPOINTS_ACCESS_TOKEN   OVHcloud AI Endpoints (Europa). Texto y Whisper. Sin clave solo deja 2 peticiones
                                  por minuto: no basta para la clase, así que sin clave no se usa.
                                  Modelos: OVH_MODEL (Meta-Llama-3_3-70B-Instruct), OVH_STT_MODEL (whisper-large-v3).

El cupo de cada una lo vigila lumi_cupo (por el cliente HTTP compartido).
"""
from __future__ import annotations

import os
import re

OVH_BASE = "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1"
MISTRAL_URL = "https://api.mistral.ai/v1/chat/completions"


class SinNube(Exception):
    pass


def _todas() -> list[dict]:
    return [
        {"id": "mistral", "nombre": "Mistral", "url": MISTRAL_URL, "clave": os.getenv("MISTRAL_API_KEY", "").strip(),
         "modelo": os.getenv("MISTRAL_MODEL", "mistral-small-latest"), "clase": os.getenv("AULA_MISTRAL_CLASE") == "1"},
        {"id": "ovh", "nombre": "OVH", "url": f"{OVH_BASE}/chat/completions", "clave": os.getenv("OVH_AI_ENDPOINTS_ACCESS_TOKEN", "").strip(),
         "modelo": os.getenv("OVH_MODEL", "Meta-Llama-3_3-70B-Instruct"), "clase": True},
    ]


def disponibles(clase: bool = False) -> list[dict]:
    """Las nubes con clave. Con `clase=True`, solo las que pueden recibir contenido de clase."""
    return [p for p in _todas() if p["clave"] and (p["clase"] or not clase)]


async def chat(mensajes: list[dict], *, clase: bool, max_tokens: int = 400, temperature: float = 0.3,
               timeout: float = 20.0, solo: str | None = None) -> tuple[str, str]:
    """(texto, nombre de la nube). SinNube si ninguna puede. `solo`: una nube concreta (spec 044, elegida en el chat)."""
    from app.ai_clients import http_client
    ultimo = None
    for p in disponibles(clase):
        if solo and p["id"] != solo:
            continue
        try:
            r = await http_client().post(p["url"], headers={"Authorization": f"Bearer {p['clave']}", "Content-Type": "application/json"},
                                         json={"model": p["modelo"], "messages": mensajes, "max_tokens": max_tokens,
                                               "temperature": temperature}, timeout=timeout)
        except Exception as e:                                 # sin red, tiempo agotado…
            ultimo = f"{p['nombre']}: {type(e).__name__}"
            continue
        if r.status_code != 200:
            ultimo = f"{p['nombre']}: {r.status_code}"
            continue
        try:
            txt = (r.json()["choices"][0]["message"].get("content") or "").strip()
        except (KeyError, IndexError, ValueError, TypeError, AttributeError):
            txt = ""
        txt = re.sub(r"<think>.*?</think>", "", txt, flags=re.S).strip()
        if txt:
            return txt, p["nombre"]
        ultimo = f"{p['nombre']}: respuesta vacía"
    raise SinNube(ultimo or "no hay otra nube configurada")


async def texto(prompt: str, *, clase: bool, max_tokens: int = 900) -> tuple[str, str]:
    return await chat([{"role": "user", "content": prompt}], clase=clase, max_tokens=max_tokens, timeout=60.0)


def nube_elegida(motor: str | None) -> str | None:
    """'nube:mistral' → 'mistral' (spec 044); cualquier otra cosa → None."""
    if motor and motor.startswith("nube:"):
        i = motor[5:]
        return i if any(p["id"] == i for p in _todas()) else None
    return None


def stt_disponible() -> bool:
    return bool(os.getenv("OVH_AI_ENDPOINTS_ACCESS_TOKEN", "").strip())


async def transcribir(audio: bytes, filename: str) -> str:
    """Whisper de OVH (solo con clave). SinNube si no puede."""
    from app.ai_clients import http_client
    tok = os.getenv("OVH_AI_ENDPOINTS_ACCESS_TOKEN", "").strip()
    if not tok:
        raise SinNube("sin clave de OVH")
    try:
        r = await http_client().post(f"{OVH_BASE}/audio/transcriptions", headers={"Authorization": f"Bearer {tok}"},
                                     files={"file": (filename, audio, "audio/webm")},
                                     data={"model": os.getenv("OVH_STT_MODEL", "whisper-large-v3"), "language": "es",
                                           "response_format": "json"}, timeout=60.0)
    except Exception as e:
        raise SinNube(f"OVH: {type(e).__name__}") from e
    if r.status_code != 200:
        raise SinNube(f"OVH: {r.status_code} {r.text[:120]}")
    try:
        return (r.json().get("text") or "").strip()
    except ValueError as e:
        raise SinNube("OVH: respuesta ilegible") from e
