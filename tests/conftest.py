# -*- coding: utf-8 -*-
"""Aísla los tests: datos en una carpeta temporal (nunca toca tu aula_data) y sin claves reales."""
import os
import tempfile

os.environ["AULA_DATA_DIR"] = tempfile.mkdtemp(prefix="aula_test_")
os.environ["GROQ_API_KEY"] = "test-key-no-real"
os.environ.pop("AULA_LIVE", None)
os.environ["OLLAMA_URL"] = "http://127.0.0.1:9"     # spec 040: en las pruebas no se toca el Ollama de verdad
os.environ["MISTRAL_API_KEY"] = ""                  # spec 043: ni otras nubes de verdad…
os.environ["OVH_AI_ENDPOINTS_ACCESS_TOKEN"] = ""
os.environ["AULA_CUPO_PERSISTIR"] = "0"             # …ni el cupo guardado de tu Groq

import pytest  # noqa: E402


@pytest.fixture(autouse=True)
def _sin_ollama(monkeypatch):
    """Spec 040: por defecto, Ollama «cerrado». Las pruebas de test_ollama_040.py lo simulan abierto."""
    from app import lumi_ollama

    async def apagado(forzar=False):
        return {"activo": False, "modelos": [], "respaldo": None}
    monkeypatch.setattr(lumi_ollama, "modelos", apagado)


@pytest.fixture(autouse=True)
def _cupo_limpio():
    """Spec 043: cada prueba empieza con Groq «sin descansar»."""
    from app import lumi_cupo
    lumi_cupo.reiniciar()
    yield
    lumi_cupo.reiniciar()
