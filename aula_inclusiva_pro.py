# -*- coding: utf-8 -*-
"""
AULA INCLUSIVA PRO — v4.0 (Modularizado)
=========================================
Punto de entrada principal. La lógica está en el paquete app/.

Requisitos
----------
    pip install fastapi uvicorn httpx python-dotenv numpy scipy edge_tts python-multipart

Variables de entorno
--------------------
    GROQ_API_KEY       transcripcion Whisper + vision qwen
    GEMINI_API_KEY     fusion de texto (con fallback a Groq)

Ejecucion
---------
    python aula_inclusiva_pro.py
    # abre http://localhost:8000 en Chrome / Edge
"""

import os
import sys
from pathlib import Path


def _usar_venv_del_proyecto() -> None:
    """Spec 050: si se arranca con el Python de otro entorno (por ejemplo, el .venv de una copia antigua de esta
    carpeta, sin Whisper, Vosk ni el modelo de voces), se vuelve a lanzar con el .venv de ESTA carpeta. Así lo que
    se cambia aquí es lo que corre. AULA_SIN_REEXEC=1 lo desactiva."""
    if os.environ.get("AULA_SIN_REEXEC"):
        return
    raiz = Path(__file__).resolve().parent
    py = raiz / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    if not py.exists():
        return
    venv = py.parent.parent
    try:
        if Path(sys.prefix).resolve() == venv.resolve():
            return
    except OSError:
        return
    print(f"⚠️  Arrancado con el Python de otro entorno ({sys.prefix}).\n    Se vuelve a lanzar con el de esta carpeta: {venv}", flush=True)
    env = dict(os.environ, VIRTUAL_ENV=str(venv), AULA_SIN_REEXEC="1")
    env["PATH"] = str(py.parent) + os.pathsep + env.get("PATH", "")
    try:
        os.execve(str(py), [str(py), str(Path(__file__).resolve()), *sys.argv[1:]], env)
    except OSError as e:
        print(f"    No se pudo ({e}): se sigue con el entorno actual.")


if __name__ == "__main__":
    _usar_venv_del_proyecto()

import uvicorn  # noqa: E402
from contextlib import asynccontextmanager
from fastapi import FastAPI

from app.config import (
    GROQ_API_KEY,
    GEMINI_API_KEY,
    GROQ_VISION_MODEL,
    GEMINI_TEXT_MODEL,
    GROQ_TEXT_MODEL,
    HOST,
    PORT,
)
from app.diarization import DIAR_OK, store
from app.routes import router
from app.ai_clients import close_http_client
from app.assistant import router as assistant_router, install_injector

@asynccontextmanager
async def lifespan(_: FastAPI):
    """Cierra el cliente HTTP compartido al apagar la aplicacion."""
    yield
    await close_http_client()


app = FastAPI(
    title="Aula Inclusiva PRO",
    version="4.0.0",
    description=(
        "Asistente de aula accesible: transcripcion (Groq Whisper), "
        "descripcion visual (Groq qwen), fusion (Gemini) y diarizacion "
        "local por huella vocal (numpy/scipy)."
    ),
    lifespan=lifespan,
)

app.include_router(router)
app.include_router(assistant_router)    # nuevo
install_injector(app)                   # nuevo (omitir si pegas el <script> a mano)



if __name__ == "__main__":
    print("=" * 62)
    print("AULA INCLUSIVA PRO — v4.0 (Modularizado)")
    print("=" * 62)
    if not GROQ_API_KEY:
        print("⚠️  GROQ_API_KEY no configurada.")
    if not GEMINI_API_KEY:
        print("ℹ️  GEMINI_API_KEY no configurada: la fusión usará Groq.")
    print(f"Visión:    Groq {GROQ_VISION_MODEL}")
    print(f"Fusión:    Gemini {GEMINI_TEXT_MODEL} (fallback {GROQ_TEXT_MODEL})")
    print(f"Diarización: {'numpy/scipy OK' if DIAR_OK else 'NO disponible'} "
          f"({len(store.speakers)} voces inscritas)")
    # Spec 050: qué capas de respaldo hay de verdad (si falta alguna, se dice al arrancar, no en mitad de la clase)
    try:
        from app import lumi_hablantes, lumi_offline
        from app.ai_clients import GROQ_STT_MODELS
        listo = lumi_offline.status()["ready"]
        si = lambda ok: "✔" if ok else "✘"  # noqa: E731
        print(f"Entorno:   {sys.prefix}")
        print(f"Voz:       Groq {' → '.join(GROQ_STT_MODELS)} → Whisper local {si(listo['stt'])} → Vosk {si(listo['cmd'])}")
        print(f"Hablantes: CAM++ {si(lumi_hablantes.disponible())} → huella MFCC {si(DIAR_OK)}")
        if not (listo["stt"] or listo["cmd"]):
            print("⚠️  Sin respaldo local de voz: si Groq se agota, la clase se queda sin texto.\n"
                  "    Arranca con ./iniciar.sh (usa el .venv de esta carpeta).")
    except Exception as e:                       # el informe nunca impide arrancar
        print(f"(sin informe de respaldos: {type(e).__name__}: {e})")
    print(f"Abre http://localhost:{PORT} en Chrome/Edge")
    print(f"Elegir cómo entrar (web, modo fácil, 3D o panel): http://localhost:{PORT}/lanzador")
    # Puerto público (spec 008 R11): solo escucha en 127.0.0.1 y TODO lo que entra por él se trata como
    # externo (solo subtítulos). Lo usan el reenvío de la wifi del PC (netsh portproxy) y el túnel.
    import os
    import socket
    from app.lumi_share import public_port
    socks = []
    main = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    main.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    main.bind((HOST, PORT))
    socks.append(main)
    pub_port = public_port()
    try:
        pub = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        pub.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        pub.bind(("127.0.0.1", pub_port))
        socks.append(pub)
        os.environ["AULA_PUBLIC_PORT_ACTIVE"] = "1"
        print(f"Puerto público (solo subtítulos): 127.0.0.1:{pub_port}")
    except OSError as e:
        print(f"⚠️  Puerto público {pub_port} no disponible ({e}): la wifi del PC no funcionará.")
    print("=" * 62)
    uvicorn.Server(uvicorn.Config(app, host=HOST, port=PORT)).run(sockets=socks)
