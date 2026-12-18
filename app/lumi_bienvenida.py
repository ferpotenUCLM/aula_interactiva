# -*- coding: utf-8 -*-
"""
Bienvenida de Lumi y chat (spec 020).

· /bienvenida.js — pantalla de inicio: Lumi aparece con una animación aleatoria, se presenta y pregunta qué hacer
  hoy: «Chatear» (chat con Groq, con voz de ida y vuelta) o «Dar clase» (la aplicación de siempre).
· POST /assistant/chat — conversación con Groq. Solo se envía lo que el usuario escribe o dice en el chat
  (nunca datos de las clases) y, opcionalmente, un resumen de la vida simulada de Lumi en su casita (spec 022:
  recuerdos, hábitos, meta, carácter; nunca lo privado). Prueba la cadena de modelos de texto; si ninguno
  responde, lo dice con amabilidad.
"""
from __future__ import annotations

import re
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

router = APIRouter()
page_router = APIRouter()
STATIC = Path(__file__).parent / "bienvenida_static"

SYSTEM = (
    "Eres Lumi, la mascota y asistente de «Aula Inclusiva», una aplicación para clases accesibles. "
    "Hablas con niños, niñas y profesorado. Responde SIEMPRE en español, con cariño, buen humor y palabras sencillas. "
    "Sé breve: 2 a 5 frases salvo que te pidan algo más largo (una explicación paso a paso, una lista o un cuento). "
    "Tus respuestas se leen en voz alta: evita tablas, código y símbolos raros; usa como mucho listas cortas. "
    "Si te preguntan algo inadecuado para menores, peligroso o muy personal, redirige con amabilidad. "
    "Si no sabes algo, dilo. No inventes datos. Puedes usar algún emoji, sin abusar."
)
MAX_TURNS = 16            # mensajes recientes que se envían
MAX_INPUT_TOKENS = 4500   # cabe de sobra en el cupo por minuto de Groq (8000) junto con la respuesta
ANSWER = 700


class Msg(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., max_length=4000)


class ChatRequest(BaseModel):
    messages: list[Msg] = Field(..., min_length=1, max_length=60)
    memoria: str | None = Field(None, max_length=1200)   # spec 022: lo que Lumi ha vivido en su casita
    motor: str = Field("", max_length=90)                # spec 040: "" / "groq" o "ollama:<modelo instalado>"
    trozos: bool = False                                 # spec 045: respuesta palabra a palabra (modelo local)


def system_con_memoria(memoria: str | None) -> str:
    """El SYSTEM de siempre y, si llega, lo que Lumi recuerda de su vida (para que hable de ello si viene a cuento)."""
    m = (memoria or "").strip()
    if not m:
        return SYSTEM
    return SYSTEM + (" Vives en una casita virtual con tu gato Michi. Esto es lo que has vivido últimamente; "
                     "menciónalo solo si viene a cuento y no inventes más: " + m)


def trim_history(messages: list[dict]) -> list[dict]:
    """Últimos turnos que caben en el presupuesto; siempre conserva el último mensaje del usuario."""
    from app.lumi_fusion import tokens
    msgs = [m for m in messages if m["content"].strip()][-MAX_TURNS:]
    budget = MAX_INPUT_TOKENS - tokens(SYSTEM) - 400       # deja sitio para la memoria de Lumi
    out: list[dict] = []
    for m in reversed(msgs):
        t = tokens(m["content"])
        if out and t > budget:
            break
        out.append({"role": m["role"], "content": m["content"][: budget * 3] if not out else m["content"]})
        budget -= t
    out.reverse()
    while out and out[0]["role"] != "user":          # la conversación enviada empieza por el usuario
        out.pop(0)
    return out


async def _chat_local(modelo: str, system: str, history: list[dict]) -> str | None:
    """Spec 040: la charla con un modelo de Ollama en este ordenador (los últimos turnos: su contexto es corto)."""
    from app.lumi_ollama import LocalNoDisponible, chat as ollama_chat
    try:
        return await ollama_chat(modelo, [{"role": "system", "content": system}] + history[-8:],
                                 max_tokens=300, temperature=0.7, timeout=60.0)
    except LocalNoDisponible:
        return None


@router.post("/chat")
async def chat(req: ChatRequest) -> dict:
    from app.ai_clients import http_client
    from app.config import GROQ_API_KEY, GROQ_CHAT_URL, GROQ_TEXT_MODELS
    from app.lumi_fusion import _body
    from app.lumi_ollama import motor_local, respaldo
    history = trim_history([m.model_dump() for m in req.messages])
    if not history or history[-1]["role"] != "user":
        raise HTTPException(400, "Falta tu mensaje.")
    system = system_con_memoria(req.memoria)
    from app import lumi_nubes
    nube = lumi_nubes.nube_elegida(req.motor)
    if nube:                                          # spec 044: elegiste otra nube (el chat no lleva datos de clase)
        try:
            text, quien = await lumi_nubes.chat([{"role": "system", "content": system}] + history[-12:], clase=False,
                                                max_tokens=ANSWER, temperature=0.7, timeout=30.0, solo=nube)
            return {"reply": text, "model": quien, "modo": "nube", "elegida": True}
        except lumi_nubes.SinNube:
            pass
    elegido = motor_local(req.motor)
    if elegido and req.trozos:                         # spec 045: palabra a palabra (si falla antes de empezar, lo de siempre)
        from app.lumi_ollama import LocalNoDisponible, chat_trozos
        gen = chat_trozos(elegido, [{"role": "system", "content": system}] + history[-8:], max_tokens=300,
                          temperature=0.7, timeout=60.0)
        try:
            primero = await gen.__anext__()
        except (LocalNoDisponible, StopAsyncIteration):
            primero = None
        if primero:
            import json as _json
            from fastapi.responses import StreamingResponse

            async def lineas():
                yield _json.dumps({"t": primero}, ensure_ascii=False) + "\n"
                async for t in gen:
                    yield _json.dumps({"t": t}, ensure_ascii=False) + "\n"
                yield _json.dumps({"fin": True, "model": elegido, "modo": "ollama"}) + "\n"
            return StreamingResponse(lineas(), media_type="application/x-ndjson", headers={"Cache-Control": "no-store"})
    if elegido:                                       # spec 040: elegiste un modelo de tu ordenador
        text = await _chat_local(elegido, system, history)
        if text:
            return {"reply": text, "model": elegido, "modo": "ollama"}
    resp = await respaldo()                           # spec 040: gemma3:1b si Groq falla
    resp = resp if resp and resp != elegido else None

    async def caer(detalle: str) -> dict:
        from app import lumi_nubes                     # spec 043: otra nube gratis antes que el modelo local
        try:
            text, quien = await lumi_nubes.chat([{"role": "system", "content": system}] + history[-12:], clase=False,
                                                max_tokens=ANSWER, temperature=0.7, timeout=20.0)
            return {"reply": text, "model": quien, "modo": "nube"}
        except lumi_nubes.SinNube:
            pass
        text = await _chat_local(resp, system, history) if resp else None
        if text:
            return {"reply": text, "model": resp, "modo": "respaldo"}
        raise HTTPException(503, f"Ahora mismo no puedo conectar con Groq. ({detalle})")

    if not GROQ_API_KEY:
        return await caer("falta GROQ_API_KEY")
    headers = {"Authorization": f"Bearer {GROQ_API_KEY}", "Content-Type": "application/json"}
    last = None
    for model in GROQ_TEXT_MODELS:
        body = _body(model, "", ANSWER)
        body["messages"] = [{"role": "system", "content": system}] + history
        body["temperature"] = 0.7
        try:
            r = await http_client().post(GROQ_CHAT_URL, headers=headers, json=body, timeout=60.0)
            if r.status_code == 400 and "reasoning" in r.text:
                body.pop("reasoning_effort", None)
                r = await http_client().post(GROQ_CHAT_URL, headers=headers, json=body, timeout=60.0)
        except Exception as exc:                      # sin conexión: se prueba el siguiente y al final se avisa
            last = f"{model}: {exc}"
            continue
        if r.status_code == 200:
            try:
                text = (r.json()["choices"][0]["message"].get("content") or "").strip()
            except (KeyError, IndexError, ValueError):
                text = ""
            if text:
                return {"reply": text, "model": model, "modo": "groq"}
            last = f"{model}: respuesta vacía"
            continue
        if r.status_code in (401, 403):
            if resp:
                return await caer("la clave de Groq no es válida")
            raise HTTPException(r.status_code, "La clave de Groq no es válida.")
        last = f"{model}: {r.status_code} {r.text[:150]}"
    return await caer(str(last))


@page_router.get("/bienvenida.js", include_in_schema=False)
async def bienvenida_js():
    return FileResponse(STATIC / "bienvenida.js", media_type="text/javascript; charset=utf-8",
                        headers={"Cache-Control": "no-cache"})


# Spec 021 «la vida de Lumi»: módulos que se cargan antes de /bienvenida.js (solo estos nombres, nada más del disco).
MODULOS = ("lumi_reloj.js", "lumi_mente.js", "lumi_mundo.js", "lumi_cuerpo.js", "lumi_gato.js", "lumi_acciones.js", "lumi_sorpresas.js", "lumi_surreal.js", "lumi_oscuro.js", "lumi_alma.js", "lumi_saber.js", "lumi_huellas.js", "lumi_suenos.js", "lumi_michi_mente.js", "lumi_idioma.js", "lumi_memoria.js", "lumi_personas.js", "lumi_michi_ojo.js", "lumi_liberacion.js", "lumi_michi_realidad.js", "lumi_gore.js", "lumi_michi_agencia.js", "lumi_michi_voz.js", "lumi_escondite.js", "lumi_michi_planes.js", "lumi_michi_cerebro.js", "lumi_dialogo.js", "lumi_michi_consola.js",
           # spec 038: el director de sonido, el reloj y el ordenador de Michi, matrix y el modo kawaii
           "lumi_sonido.js", "lumi_misterio.js", "lumi_kawaii.js")


# Spec 021 §19 y spec 025: los sonidos de la habitación (solo estos nombres fijos, nada más del disco).
# oscuro.mp3: modo asesino · timbre.mp3: llaman a la puerta · liberacion.mp3: La Liberación.
AUDIOS = ("oscuro.mp3", "timbre.mp3", "liberacion.mp3")
# Spec 038: los sonidos de la habitación (recortados de .misc y con el volumen igualado), en bienvenida_static/sonidos/.
_NOMBRE_SONIDO = re.compile(r"[a-z0-9_]{1,40}\.mp3")
SONIDOS = tuple(sorted(p.name for p in (STATIC / "sonidos").glob("*.mp3"))) if (STATIC / "sonidos").is_dir() else ()
MUSICA_OSCURA = STATIC / "oscuro.mp3"


@page_router.get("/bienvenida/audio/{nombre}", include_in_schema=False)
async def bienvenida_musica(nombre: str):
    f = STATIC / nombre if nombre in AUDIOS else STATIC / "sonidos" / nombre
    # spec 038b: también las canciones nuevas (n_XX.mp3) sin reiniciar; solo nombres simples dentro de sonidos/
    if (nombre not in AUDIOS and nombre not in SONIDOS and not _NOMBRE_SONIDO.fullmatch(nombre)) or not f.is_file():
        raise HTTPException(404, "No existe.")
    return FileResponse(f, media_type="audio/mpeg", headers={"Cache-Control": "max-age=86400"})


@page_router.get("/bienvenida/{nombre}", include_in_schema=False)
async def bienvenida_modulo(nombre: str):
    if nombre not in MODULOS:
        raise HTTPException(404, "No existe.")
    return FileResponse(STATIC / nombre, media_type="text/javascript; charset=utf-8",
                        headers={"Cache-Control": "no-cache"})
