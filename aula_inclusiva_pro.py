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

import uvicorn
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
    print(f"Abre http://localhost:{PORT} en Chrome/Edge")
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
