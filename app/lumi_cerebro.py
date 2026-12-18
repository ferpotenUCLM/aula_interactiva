# -*- coding: utf-8 -*-
"""
El cerebro local integrado de Lumi (spec 040b): gemma3:1b dentro de la propia app, sin Ollama.

Para quien no tiene Ollama. Dos piezas, las dos opcionales y solo si la persona lo pide con el botón del chat:
  * El motor: llama-cpp-python (el mismo motor que usa Ollama por dentro). Se instala con pip SOLO en versión
    ya compilada (--only-binary): si no la hay para ese ordenador, se avisa y no se intenta compilar.
  * El modelo: gemma-3-1b-it-Q4_K_M.gguf (806 MB) del equipo de llama.cpp en Hugging Face (ggml-org), sin cuenta.
    Se comprueba su huella SHA-256 antes de usarlo. Gemma tiene sus propios términos de uso (se muestran antes).

Se guarda en aula_data/modelos/gemma-3-1b/. Se carga en memoria (~1 GB) solo cuando hace falta y se suelta
tras 5 minutos sin uso. Nada de lo que se le pregunta sale del ordenador.

Rutas:
  GET  /assistant/lumi/cerebro            → estado (motor, modelo, instalando, progreso, error)
  POST /assistant/lumi/cerebro/instalar   → {"acepto": true}: instala lo que falte, en segundo plano
"""
from __future__ import annotations

import asyncio
import hashlib
import importlib
import os
import sys
import threading
import time
from pathlib import Path

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter(prefix="/lumi", tags=["lumi-cerebro"])

NOMBRE = "gemma3:1b"
ARCHIVO = "gemma-3-1b-it-Q4_K_M.gguf"
URL = f"https://huggingface.co/ggml-org/gemma-3-1b-it-GGUF/resolve/main/{ARCHIVO}"
SHA256 = "8ccc5cd1f1b3602548715ae25a66ed73fd5dc68a210412eea643eb20eb75a135"
TAMANO = 806_058_240
MOTOR_PIP = "llama-cpp-python==0.3.38"
MOTOR_INDICE = "https://abetlen.github.io/llama-cpp-python/whl/cpu"      # versiones ya compiladas (CPU) del propio autor
LICENCIA = "https://ai.google.dev/gemma/terms"
OCIOSO_S = 1800                                                          # spec 045: se suelta tras 30 min sin uso

_E: dict = {"instalando": False, "fase": None, "progreso": 0.0, "error": None}
_M: dict = {"llm": None, "uso": 0.0, "timer": None, "ruta": None}
_LOCK: asyncio.Lock | None = None
_TLOCK = threading.Lock()                                                # el modelo nunca se usa desde dos hilos a la vez


class CerebroNoDisponible(Exception):
    pass


def carpeta() -> Path:
    return Path(os.getenv("AULA_DATA_DIR", "aula_data")) / "modelos" / "gemma-3-1b"


def ruta_modelo() -> Path:
    """LUMI_GEMMA_GGUF permite usar un .gguf que ya tengas (por ejemplo, el de Ollama) sin bajarlo otra vez."""
    otra = os.getenv("LUMI_GEMMA_GGUF")
    return Path(otra) if otra else carpeta() / ARCHIVO


def motor_ok() -> bool:
    """¿Está instalado el motor? Spec 045: se mira sin cargarlo (cargarlo cuesta ~2 s; se carga al usarlo)."""
    try:
        import importlib.util
        importlib.invalidate_caches()
        return importlib.util.find_spec("llama_cpp") is not None
    except Exception:
        return False


def modelo_ok() -> bool:
    p = ruta_modelo()
    return p.is_file() and p.stat().st_size > 100_000_000


def disponible() -> bool:
    return motor_ok() and modelo_ok()


def estado() -> dict:
    return {"nombre": NOMBRE, "motor": motor_ok(), "modelo": modelo_ok(), "disponible": disponible(),
            "mb": round(TAMANO / 1e6), "licencia": LICENCIA, "cargado": _M["llm"] is not None, **_E}


# ── Instalación (solo con el permiso de la persona) ─────────────────────────
async def _instalar_motor() -> None:
    _E.update(fase="motor", progreso=0.0)
    proc = await asyncio.create_subprocess_exec(
        sys.executable, "-m", "pip", "install", "--only-binary=:all:", "--extra-index-url", MOTOR_INDICE, MOTOR_PIP,
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT)
    out, _ = await proc.communicate()
    if proc.returncode != 0 or not motor_ok():
        cola = (out or b"").decode("utf-8", "replace").strip().splitlines()[-1:] or [""]
        raise CerebroNoDisponible("No hay una versión ya preparada del motor para este ordenador. " + cola[0][:160])


async def _bajar_modelo() -> None:
    _E.update(fase="modelo", progreso=0.0)
    destino = carpeta() / ARCHIVO
    destino.parent.mkdir(parents=True, exist_ok=True)
    parte = destino.with_suffix(".part")
    h, hecho = hashlib.sha256(), 0
    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=httpx.Timeout(60.0, read=120.0)) as c:
            async with c.stream("GET", URL) as r:
                if r.status_code != 200:
                    raise CerebroNoDisponible(f"No se pudo descargar el modelo ({r.status_code}).")
                with open(parte, "wb") as f:
                    async for trozo in r.aiter_bytes(1 << 20):
                        f.write(trozo)
                        h.update(trozo)
                        hecho += len(trozo)
                        _E["progreso"] = round(min(0.999, hecho / TAMANO), 3)
        if h.hexdigest() != SHA256:
            raise CerebroNoDisponible("El archivo descargado no es el esperado (la huella no coincide). Se ha borrado.")
        os.replace(parte, destino)
    finally:
        if parte.exists():
            parte.unlink()


async def _instalar() -> None:
    try:
        if not motor_ok():
            await _instalar_motor()
        if not modelo_ok():
            await _bajar_modelo()
        _E.update(fase="listo", progreso=1.0, error=None)
        try:                                                  # que el desplegable lo vea ya
            from app import lumi_ollama
            lumi_ollama._CACHE.update(t=0.0, d=None)
        except Exception:
            pass
    except CerebroNoDisponible as e:
        _E.update(error=str(e), fase=None)
    except Exception as e:                                    # sin internet, disco lleno…
        _E.update(error=f"No se pudo terminar la instalación ({type(e).__name__}).", fase=None)
    finally:
        _E["instalando"] = False


class InstalarIn(BaseModel):
    acepto: bool = False


@router.get("/cerebro")
def ver_estado() -> dict:
    return estado()


@router.post("/cerebro/instalar")
async def instalar(body: InstalarIn) -> dict:
    if not body.acepto:
        raise HTTPException(400, "Hace falta aceptar la descarga y los términos de uso de Gemma.")
    if disponible():
        return estado()
    if not _E["instalando"]:
        _E.update(instalando=True, error=None, progreso=0.0, fase="empezando")
        asyncio.get_running_loop().create_task(_instalar())
    return estado()


# ── Usarlo ───────────────────────────────────────────────────────────────────
def _soltar() -> None:
    if not _TLOCK.acquire(blocking=False):                   # está contestando: ya se soltará la próxima vez
        return
    try:
        _soltar_ya()
    finally:
        _TLOCK.release()


def _soltar_ya() -> None:
    if _M["llm"] is not None and time.monotonic() - _M["uso"] >= OCIOSO_S - 1:
        try:
            _M["llm"].close()
        except Exception:
            pass
        _M["llm"] = None


def _cargar(ruta: Path | None = None):
    ruta = ruta or ruta_modelo()
    if _M["llm"] is not None and _M["ruta"] != ruta:          # spec 044: otro cerebro → se suelta el anterior
        try:
            _M["llm"].close()
        except Exception:
            pass
        _M["llm"] = None
    if _M["llm"] is None:
        from llama_cpp import Llama
        _M["llm"] = Llama(model_path=str(ruta), n_ctx=4096, verbose=False)
        _M["ruta"] = ruta
    return _M["llm"]


def _precargar_ya(ruta: Path | None) -> None:
    with _TLOCK:
        _cargar(ruta)
        _M["uso"] = time.monotonic()


async def precargar(ruta: Path | None = None) -> None:
    """Spec 045: deja el modelo cargado antes de la primera pregunta; se suelta tras 30 min sin uso."""
    if not motor_ok():
        return
    await asyncio.to_thread(_precargar_ya, ruta)
    if _M["timer"]:
        _M["timer"].cancel()
    _M["timer"] = asyncio.get_running_loop().call_later(OCIOSO_S, _soltar)


def _generar(mensajes: list[dict], max_tokens: int, temperature: float, ruta: Path | None = None) -> str:
    with _TLOCK:
        llm = _cargar(ruta)
        r = llm.create_chat_completion(messages=mensajes, max_tokens=max_tokens, temperature=temperature)
    return ((r.get("choices") or [{}])[0].get("message") or {}).get("content") or ""


async def chat(mensajes: list[dict], max_tokens: int = 300, temperature: float = 0.4, timeout: float = 60.0,
               ruta: Path | None = None) -> str:
    """Pregunta al cerebro integrado (o, spec 044, a otro .gguf descargado del catálogo).
    Lanza CerebroNoDisponible si no está instalado o no contesta."""
    global _LOCK
    if not motor_ok() or not (ruta.is_file() if ruta else modelo_ok()):
        raise CerebroNoDisponible("el cerebro local no está instalado")
    _LOCK = _LOCK or asyncio.Lock()
    async with _LOCK:                                         # de uno en uno: es un solo modelo en la CPU
        try:
            txt = await asyncio.wait_for(asyncio.to_thread(_generar, mensajes, max_tokens, temperature, ruta), timeout)
        except Exception as e:
            raise CerebroNoDisponible(type(e).__name__) from e
        finally:
            _M["uso"] = time.monotonic()
            if _M["timer"]:
                _M["timer"].cancel()
            _M["timer"] = asyncio.get_running_loop().call_later(OCIOSO_S, _soltar)
    txt = txt.strip()
    if not txt:
        raise CerebroNoDisponible("respuesta vacía")
    return txt
