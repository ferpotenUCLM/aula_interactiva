# -*- coding: utf-8 -*-
"""
Alias de compatibilidad para arrancar la demo.

El punto de entrada oficial es `aula_inclusiva_pro.py`. Este archivo existe
solo para que el comando histórico `python3 aula_inclusiva_demo.py` siga
funcionando.

Uso correcto:
    source .venv/bin/activate
    python3 aula_inclusiva_demo.py
"""

import uvicorn

from aula_inclusiva_pro import app
from app.config import GROQ_API_KEY, HOST, PORT


if __name__ == "__main__":
    print("=" * 62)
    print("AULA INCLUSIVA — demo (alias de aula_inclusiva_pro.py)")
    print("=" * 62)
    if not GROQ_API_KEY:
        print("⚠️  GROQ_API_KEY no configurada.")
    print(f"Abre http://localhost:{PORT} en Chrome/Edge")
    print("=" * 62)
    uvicorn.run(app, host=HOST, port=PORT)
