# -*- coding: utf-8 -*-
"""
Detector de voz (VAD) y filtro de «alucinaciones» de Whisper — sin modelos, sin coste.

Whisper inventa texto («Gracias.», «Subtítulos…») cuando le das silencio o ruido. Dos defensas:
  1. has_speech(wav): descarta el audio ANTES de transcribir (ahorra cuota de Groq y evita el falso texto).
  2. is_whisper_hallucination(texto): descarta el texto típico DESPUÉS, por si el audio sí tenía algo.

Es CONSERVADOR a propósito: solo descarta lo que es claramente silencio o ruido de fondo constante.
Ante la duda (WAV ilegible, sin numpy/scipy) NO descarta. Desactivable con AULA_VAD=0.
Los umbrales están ajustados con audio sintético, no con tu micrófono: cada descarte se imprime en
consola con su motivo y sus decibelios para que puedas verificarlo y, si hace falta, ajustarlo.
"""
from __future__ import annotations

import io
import functools
import re
import unicodedata
from collections import Counter
from importlib.util import find_spec

try:                                    # la app degrada con elegancia sin numpy/scipy
    import numpy as np
    from app.config import Luego
    wavfile = Luego("scipy.io.wavfile")
    VAD_OK = find_spec("scipy") is not None
except Exception:                       # pragma: no cover
    VAD_OK = False

_FRAME_MS = 30


def _load(wav: bytes):
    sr, y = wavfile.read(io.BytesIO(wav))
    y = np.asarray(y)
    if y.ndim > 1:
        y = y.mean(axis=1)
    if np.issubdtype(y.dtype, np.integer):
        y = y.astype(np.float32) / float(np.iinfo(y.dtype).max)
    else:
        y = y.astype(np.float32)
    return int(sr), y


def has_speech(wav: bytes, *, silence_db: float = -50.0, noise_dyn_db: float = 5.0, noise_peak_db: float = -35.0,
               min_ratio: float = 0.05, min_voiced_ms: int = 150) -> dict:
    """Devuelve {speech, reason, ratio, dyn_db, peak_db}. Energía por tramos de 30 ms con suelo de ruido adaptativo."""
    if not VAD_OK:
        return {"speech": True, "reason": "no_numpy"}
    try:
        sr, y = _load(wav)
    except Exception:
        return {"speech": True, "reason": "no_wav"}          # ante la duda, transcribir
    n = int(sr * _FRAME_MS / 1000)
    if n <= 0 or len(y) < n * 3:
        return {"speech": False, "reason": "too_short"}
    frames = y[: len(y) // n * n].reshape(-1, n)
    db = 20 * np.log10(np.sqrt((frames ** 2).mean(axis=1) + 1e-12))
    floor, peak = float(np.percentile(db, 10)), float(np.percentile(db, 95))
    dyn = peak - floor
    ratio = float((db > max(floor + 8.0, silence_db)).mean())
    voiced_ms = ratio * len(db) * _FRAME_MS
    info = {"ratio": round(ratio, 3), "dyn_db": round(dyn, 1), "peak_db": round(peak, 1)}
    if peak < silence_db:
        return {"speech": False, "reason": "silence", **info}
    if dyn < noise_dyn_db and peak < noise_peak_db:         # ruido de fondo constante y flojo (ventilador, ruido de mic)
        return {"speech": False, "reason": "steady_noise", **info}
    if ratio < min_ratio or voiced_ms < min_voiced_ms:
        return {"speech": False, "reason": "too_little_voice", **info}
    return {"speech": True, "reason": "ok", **info}


_KNOWN = {
    "gracias", "gracias por ver el video", "gracias por ver", "gracias por vernos", "suscribete",
    "subtitulos realizados por la comunidad de amaraorg", "subtitulos por la comunidad de amaraorg",
    "subtitulado por la comunidad de amaraorg", "musica", "aplausos", "hasta la proxima", "adios",
}


def _plain(t: str) -> str:
    t = "".join(c for c in unicodedata.normalize("NFD", t.lower()) if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", "", t)).strip()


def is_whisper_hallucination(text: str) -> bool:
    """True si el texto es el típico invento de Whisper ante silencio/ruido."""
    return _es_invento(text or "")


@functools.lru_cache(maxsize=20000)                     # spec 045: los mismos textos se miran miles de veces
def _es_invento(text: str) -> bool:
    p = _plain(text)
    if not p or p in _KNOWN:
        return True
    words = p.split()
    if len(words) >= 4 and Counter(words).most_common(1)[0][1] >= max(4, int(len(words) * 0.7)):
        return True                                           # «sí sí sí sí sí»
    return False


def clean_transcript(text: str) -> str:
    """Devuelve '' si es una alucinación; si no, el texto tal cual."""
    return "" if is_whisper_hallucination(text) else text
