# -*- coding: utf-8 -*-
"""
Configuración centralizada del proyecto Aula Inclusiva PRO.
"""

import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

# ---------------------------------------------------------------------------
# API Keys
# ---------------------------------------------------------------------------
GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")

# ---------------------------------------------------------------------------
# URLs de Groq
# ---------------------------------------------------------------------------
GROQ_BASE = "https://api.groq.com/openai/v1"
GROQ_TRANSCRIBE_URL = f"{GROQ_BASE}/audio/transcriptions"
GROQ_CHAT_URL = f"{GROQ_BASE}/chat/completions"

GROQ_VISION_MODEL = "qwen/qwen3.8-27b"          # multimodal

# Cadena de fallbacks para el texto de fusión. Se prueban en orden.
GROQ_TEXT_MODELS = [
    "openai/gpt-oss-120b",   # principal (reemplazo oficial del 70B retirado)
    "openai/gpt-oss-20b",    # secundario, más rápido y barato
    "qwen/qwen3.8-27b",      # alternativa en preview, más cara
    "allam-2-7b",            # último recurso (modelo pequeño)
]

# Mantenemos el nombre antiguo por compatibilidad
GROQ_TEXT_MODEL = GROQ_TEXT_MODELS[0]

# ---------------------------------------------------------------------------
# Spec 040: modelos locales con Ollama (solo en este ordenador)
# ---------------------------------------------------------------------------
# Solo se acepta una dirección local: lo que va a Ollama nunca sale del ordenador.
OLLAMA_URL = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434")
# Respaldo cuando Groq falla (medido en specs/040-modelo-local: 8/8 preguntas, ~1 GB de RAM).
LOCAL_FALLBACK_MODEL = os.getenv("LUMI_RESPALDO_LOCAL", "gemma3:1b")

# ---------------------------------------------------------------------------
# URLs de Gemini
# ---------------------------------------------------------------------------
GEMINI_TEXT_MODEL = "gemini-flash-lite-latest"  # alias estable
GEMINI_TEXT_URL = (
    "https://generativelanguage.googleapis.com/v1beta/models/"
    f"{GEMINI_TEXT_MODEL}:generateContent"
)

# ---------------------------------------------------------------------------
# Servidor
# ---------------------------------------------------------------------------
# 0.0.0.0 permite abrir la demo desde un móvil en la misma red.
# Para uso estrictamente local: AULA_HOST=127.0.0.1
HOST = os.getenv("AULA_HOST", "0.0.0.0")
PORT = int(os.getenv("AULA_PORT", "8000"))

# ---------------------------------------------------------------------------
# Persistencia
# ---------------------------------------------------------------------------
# Raíz del proyecto (…/aula_interactiva_dev), independiente del CWD.
BASE_DIR = Path(__file__).resolve().parent.parent
_data_env = os.getenv("AULA_DATA_DIR")
DATA_DIR = Path(_data_env).expanduser() if _data_env else BASE_DIR / "aula_data"
if not DATA_DIR.is_absolute():
    DATA_DIR = (BASE_DIR / DATA_DIR).resolve()
LOG_DIR = DATA_DIR / "logs"

SPEAKERS_FILE = DATA_DIR / "speakers.json"
SETTINGS_FILE = DATA_DIR / "settings.json"

# Umbral de diarización por defecto (espacio de huellas v4).
# Calibrado con muestras sintéticas: ~0.94 misma voz / ~0.62 voz distinta.
DEFAULT_THRESHOLD = 0.80

# Margen mínimo entre el mejor y el segundo candidato para atribuir un turno.
# Si dos personas se parecen demasiado, es preferible "sin identificar".
DIAR_MARGIN = 0.06

# ---------------------------------------------------------------------------
# Flavors (modos de presentación)
# ---------------------------------------------------------------------------
_ATTR = (" Cuando sepas quien habla (los fragmentos llevan el nombre del "
         "hablante), atribuye las ideas a esa persona usando su nombre.")

FLAVORS = {
    "academico": {
        "name": "Academico", "icon": "🎓",
        "description": "Formal y tecnico. Ideal para clase magistral.",
        "vision_prompt": (
            "Eres un asistente academico. Describe la imagen de forma "
            "tecnica y objetiva. Transcribe solo el texto claramente "
            "legible. Si hay diagramas, di que representan. Si algo no es "
            "determinable, responde 'no determinable'. No inventes."
        ),
        "fusion_prompt": (
            "Genera un resumen academico formal y preciso de esta sesion de "
            "clase. Distingue entre lo explicado oralmente y lo mostrado "
            "visualmente. Usa vocabulario tecnico cuando corresponda. "
            "No inventes informacion." + _ATTR
        ),
        "default_tts": False, "font_size": "16px", "accent": "#38bdf8",
    },
    "companero": {
        "name": "Companero", "icon": "😊",
        "description": "Cercano y conversacional. Como un amigo que te resume.",
        "vision_prompt": (
            "Eres un companero amable. Describe lo que hay en la imagen con "
            "calidez y claridad. Transcribe solo el texto legible. Si hay "
            "diagramas, explicanos de forma sencilla. Si algo no se ve "
            "bien, dilo con naturalidad. No inventes."
        ),
        "fusion_prompt": (
            "Resume esta clase como lo haria un companero amable y claro. "
            "Usa frases cortas, sin tecnicismos innecesarios. Distingue lo "
            "que se explico oralmente de lo que se mostro en la pizarra. "
            "No inventes informacion." + _ATTR
        ),
        "default_tts": False, "font_size": "18px", "accent": "#22c55e",
    },
    "descriptivo": {
        "name": "Descriptivo", "icon": "👁️",
        "description": "Enfoque visual detallado. Para personas con discapacidad visual.",
        "vision_prompt": (
            "Eres un asistente para personas con discapacidad visual. "
            "Describe la imagen con gran detalle espacial: posicion de "
            "elementos, colores, texto. Estructura la descripcion: primero "
            "lo general, luego detalles. Si algo no es determinable, dilo "
            "claramente. No inventes."
        ),
        "fusion_prompt": (
            "Genera una descripcion verbal muy detallada de esta sesion, "
            "como si se la contaras a alguien que no puede ver. Incluye la "
            "disposicion espacial de la informacion visual y el contenido "
            "oral. No inventes informacion." + _ATTR
        ),
        "default_tts": True, "font_size": "18px", "accent": "#f59e0b",
    },
    "visual": {
        "name": "Visual", "icon": "📖",
        "description": "Texto grande y claro. Para personas con discapacidad auditiva.",
        "vision_prompt": (
            "Describe brevemente lo visible en la imagen. Prioriza la "
            "transcripcion del texto legible. Menciona diagramas solo si "
            "son claros. Si algo no se ve, responde 'no determinable'. "
            "No inventes."
        ),
        "fusion_prompt": (
            "Resume esta clase en frases muy cortas y claras, una idea por "
            "linea. Prioriza los conceptos clave. No inventes informacion."
            + _ATTR
        ),
        "default_tts": False, "font_size": "22px", "accent": "#a78bfa",
    },
    "resumen": {
        "name": "Resumen", "icon": "⚡",
        "description": "Solo lo esencial. Maxima brevedad.",
        "vision_prompt": (
            "Di en una sola frase que se ve en la imagen. Si hay texto "
            "legible, transcribelo aparte. No inventes."
        ),
        "fusion_prompt": (
            "Resume la sesion en 3-5 puntos clave, en formato de vinetas. "
            "Cada punto en una linea. No inventes informacion." + _ATTR
        ),
        "default_tts": False, "font_size": "14px", "accent": "#64748b",
    },
}

# Reglas comunes de visión: el modelo tendía a saludar y a inventar filas.
_VISION_RULES = (
    "Responde únicamente con la descripción, sin saludos ni comentarios "
    "sobre tu capacidad. Si la imagen contiene una tabla, transcribe el "
    "contenido respetando filas y columnas; no conviertas los encabezados "
    "en datos ni añadas filas. Si algo no es determinable, escribe "
    "exactamente 'no determinable'. "
)
for _flavor in FLAVORS.values():
    _flavor["vision_prompt"] = _VISION_RULES + _flavor["vision_prompt"]


class Luego:
    """Una biblioteca pesada que se carga la primera vez que se usa, y no al arrancar (spec 061). `lumi_escudo.precalentar`
    las va trayendo en segundo plano: abrir la app ya no espera por ellas."""

    def __init__(self, nombre: str):
        self.__dict__["_nombre"] = nombre

    def __getattr__(self, k: str):
        import importlib
        return getattr(importlib.import_module(self._nombre), k)
