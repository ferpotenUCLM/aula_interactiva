# -*- coding: utf-8 -*-
"""
Respaldo sin internet (spec 014 · fase C). NUNCA sustituye al comportamiento original: solo entra cuando lo de
siempre falla (sin conexión, Groq caído o sin cuota, la voz de Edge no responde, el navegador no reconoce voz…).

  * Transcripción: faster-whisper «small» int8 en CPU (si Groq Whisper falla) + corrector de términos del curso.
  * Pizarra: RapidOCR (PP-OCR, modelo de español) lee el texto (si Groq visión falla).
  * Voz: Piper es_ES «davefx» (si la voz neural de Edge falla; después sigue la del navegador, como antes).
  * Órdenes de voz: Vosk español pequeño (si el reconocimiento del navegador da error de red).

Modelos en aula_data/modelos/. Cada pieza se carga la primera vez que hace falta y, si falta, se informa sin romper nada.
"""
from __future__ import annotations

import io
import json
import re
import threading
import time
import unicodedata
import wave
from functools import lru_cache
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field

from app.lumi_share import local_only

router = APIRouter(prefix="/offline", tags=["offline"])
page_router = APIRouter(include_in_schema=False)
STATIC = Path(__file__).with_name("offline_static")
_LOCK = threading.Lock()
_M: dict = {}
STATS: dict = {"stt": 0, "ocr": 0, "tts": 0, "cmd": 0, "last": None}


def models_dir() -> Path:
    from app.config import BASE_DIR, DATA_DIR
    for root in (DATA_DIR, BASE_DIR / "aula_data"):            # los tests usan otra carpeta de datos
        if (root / "modelos").exists():
            return root / "modelos"
    return DATA_DIR / "modelos"


def _used(kind: str) -> None:
    STATS[kind] += 1
    STATS["last"] = {"kind": kind, "ts": time.strftime("%H:%M:%S")}
    print(f"[offline] respaldo local usado: {kind}")


def _get(name: str, loader):
    """Carga perezosa y única de cada modelo; si falla, lo recuerda para no reintentar en cada ciclo."""
    if name in _M:
        return _M[name]
    with _LOCK:
        if name not in _M:
            try:
                _M[name] = loader()
            except Exception as e:                            # sin librería o sin modelo
                _M[name] = None
                _M[name + ":error"] = f"{type(e).__name__}: {e}"[:300]
    return _M[name]


# ── Transcripción: faster-whisper ───────────────────────────────────────────
def _whisper():
    def load():
        from faster_whisper import WhisperModel
        d = models_dir() / "faster-whisper-small"
        if not (d / "model.bin").exists():
            raise FileNotFoundError(d)
        return WhisperModel(str(d), device="cpu", compute_type="int8")
    return _get("whisper", load)


def _decode(audio: bytes):
    """Audio (webm/ogg/wav…) → muestras float32 mono a 16 kHz. Se hace aquí porque el decodificador de
    faster-whisper 1.2 usa una opción que PyAV 19 ya no acepta."""
    import av
    import numpy as np
    out = []
    with av.open(io.BytesIO(audio), mode="r") as box:
        res = av.AudioResampler(format="s16", layout="mono", rate=16000)
        for frame in box.decode(audio=0):
            for f in res.resample(frame):
                out.append(f.to_ndarray().reshape(-1))
        for f in res.resample(None):
            out.append(f.to_ndarray().reshape(-1))
    if not out:
        return np.zeros(0, np.float32)
    return np.concatenate(out).astype(np.float32) / 32768.0


def transcribe(audio: bytes, terms: Optional[list[str]] = None) -> str:
    m = _whisper()
    if m is None:
        raise RuntimeError("transcripción local no disponible")
    segs, _info = m.transcribe(_decode(audio), language="es", beam_size=2, vad_filter=True,
                               condition_on_previous_text=False)
    text = " ".join(s.text.strip() for s in segs).strip()
    _used("stt")
    return correct(text, terms if terms is not None else course_terms())


# ── Corrector de términos (distancia de edición + clave fonética española) ──
def _plain(t: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", t.lower()) if unicodedata.category(c) != "Mn")


def phonetic(t: str) -> str:
    """Clave fonética aproximada del español: suenan igual b/v, c/z/s, ll/y, g/j ante e-i, h muda, qu/k…"""
    t = re.sub(r"[^a-zñ ]", "", _plain(t))
    for a, b in (("ch", "X"), ("ll", "y"), ("qu", "k"), ("gue", "ge"), ("gui", "gi"), ("ge", "je"), ("gi", "ji"),
                 ("ce", "se"), ("ci", "si"), ("z", "s"), ("v", "b"), ("w", "b"), ("h", ""), ("x", "ks"),
                 ("c", "k"), ("ñ", "ny"), ("rr", "r")):
        t = t.replace(a, b)
    t = re.sub(r"(.)\1+", r"\1", t)                              # letras repetidas
    return t.replace(" ", "")


def _lev(a: str, b: str) -> int:
    if a == b:
        return 0
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def course_terms() -> list[str]:
    try:
        from app.lumi_study import _tx
        with _tx() as c:
            return [r[0] for r in c.execute("SELECT DISTINCT term FROM study_concepts WHERE status='ok'")]
    except Exception:
        return []


def _same(core: str, term: str) -> bool:
    """Igual salvo plurales («casos de uso» vale por «caso de uso»): no hay nada que corregir."""
    a, b = _plain(core).split(), _plain(term).split()
    return len(a) == len(b) and all(x == y or x in (y + "s", y + "es") for x, y in zip(a, b))


def correct(text: str, terms: list[str]) -> str:
    """Sustituye trozos que SUENAN como un término del curso pero están mal escritos («gat» → GATT,
    «ca so de uso» → caso de uso). Conservador: solo términos de ≥ 4 letras y con la clave fonética casi igual."""
    if not text or not terms:
        return text
    words = text.split()
    cands = []
    for term in terms:
        key = phonetic(term)
        if len(_plain(term).replace(" ", "")) < 4 or len(key) < 3:
            continue
        n = len(term.split())
        cands.append((term, key, n))
    out, i = [], 0
    while i < len(words):
        best = None
        for term, key, n in cands:
            for span in {n, n + 1, max(1, n - 1)}:              # la transcripción a veces parte o junta palabras
                if i + span > len(words):
                    continue
                chunk = " ".join(words[i:i + span])
                core = re.sub(r"[^\wñÑáéíóúÁÉÍÓÚüÜ ]", "", chunk)
                if _same(core, term):
                    best = best or (term, span, -1, chunk)          # ya está bien escrito
                    continue
                d = _lev(phonetic(core), key)
                tol = 0 if len(key) < 5 else 1 if len(key) < 9 else 2
                if term.isupper() and core.strip(".,;:!?").isupper() and len(core.strip(".,;:!?")) > 1:
                    tol = max(tol, 1)                      # siglas: «GAD» → GATT
                if d <= tol and (best is None or d < best[2]):
                    best = (term, span, d, chunk)
        if best and best[2] >= 0:
            term, span, _d, chunk = best
            tail = re.search(r"[.,;:!?…]+$", chunk)
            lead_upper = chunk[:1].isupper()
            rep = term if term.isupper() or not lead_upper else term[:1].upper() + term[1:]
            out.append(rep + (tail.group(0) if tail else ""))
            i += span
        else:
            out.append(words[i])
            i += 1
    return " ".join(out)


# ── Pizarra: RapidOCR ───────────────────────────────────────────────────────
def _ocr():
    def load():
        from rapidocr import RapidOCR
        return RapidOCR(params={"Rec.lang_type": "es", "Global.log_level": "error"})          # modelo PP-OCR de español
    return _get("ocr", load)


def ocr(image: bytes) -> str:
    eng = _ocr()
    if eng is None:
        raise RuntimeError("lectura local de la pizarra no disponible")
    res = eng(image)
    txts = list(getattr(res, "txts", None) or [])
    scores = list(getattr(res, "scores", None) or [1.0] * len(txts))
    boxes = getattr(res, "boxes", None)
    items = [(t, s, (boxes[i] if boxes is not None else None)) for i, (t, s) in enumerate(zip(txts, scores)) if s >= .5 and t.strip()]
    if boxes is not None:                                        # orden de lectura: de arriba abajo, de izquierda a derecha
        items.sort(key=lambda x: (round(float(min(p[1] for p in x[2])) / 25), float(min(p[0] for p in x[2]))))
    _used("ocr")
    return "\n".join(t for t, _s, _b in items).strip()


# ── Voz: Piper ──────────────────────────────────────────────────────────────
def _piper():
    def load():
        from piper import PiperVoice
        f = models_dir() / "piper" / "es_ES-davefx-medium.onnx"
        if not f.exists():
            raise FileNotFoundError(f)
        return PiperVoice.load(str(f))
    return _get("piper", load)


def tts(text: str) -> bytes:
    v = _piper()
    if v is None:
        raise RuntimeError("voz local no disponible")
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        v.synthesize_wav(text[:3000], w)
    _used("tts")
    return buf.getvalue()


# ── Órdenes de voz: Vosk ────────────────────────────────────────────────────
def _vosk():
    def load():
        import vosk
        vosk.SetLogLevel(-1)
        d = models_dir() / "vosk" / "vosk-model-small-es-0.42"
        if not d.exists():
            raise FileNotFoundError(d)
        return vosk.Model(str(d))
    return _get("vosk", load)


def stt_short(wav_bytes: bytes) -> str:
    """Frases cortas (órdenes, respuestas a Lumi) desde un WAV PCM 16 bits mono."""
    m = _vosk()
    if m is None:
        raise RuntimeError("reconocimiento local de órdenes no disponible")
    import vosk
    with wave.open(io.BytesIO(wav_bytes), "rb") as w:
        if w.getnchannels() != 1 or w.getsampwidth() != 2:
            raise ValueError("Se necesita WAV mono de 16 bits")
        rec = vosk.KaldiRecognizer(m, w.getframerate())
        while True:
            data = w.readframes(4000)
            if not data:
                break
            rec.AcceptWaveform(data)
    _used("cmd")
    return json.loads(rec.FinalResult()).get("text", "").strip()


# ── Estado y rutas ──────────────────────────────────────────────────────────
@lru_cache(maxsize=1)
def _libs() -> dict:
    import importlib.util as u
    return {k: u.find_spec(m) is not None for k, m in
            (("stt", "faster_whisper"), ("ocr", "rapidocr"), ("tts", "piper"), ("cmd", "vosk"))}


def status() -> dict:
    d = models_dir()
    files = {"stt": d / "faster-whisper-small" / "model.bin", "ocr": None,
             "tts": d / "piper" / "es_ES-davefx-medium.onnx", "cmd": d / "vosk" / "vosk-model-small-es-0.42"}
    libs = _libs()
    out = {}
    for k, f in files.items():
        out[k] = bool(libs[k] and (f is None or f.exists()))
    return {"ready": out, "used": STATS, "errors": {k: v for k, v in _M.items() if k.endswith(":error")}}


@router.get("")
def offline_status(request: Request) -> dict:
    local_only(request)
    return status()


class TTSIn(BaseModel):
    text: str = Field(min_length=1, max_length=3000)


@router.post("/tts")
async def offline_tts(body: TTSIn, request: Request) -> Response:
    local_only(request)
    from starlette.concurrency import run_in_threadpool
    try:
        wav = await run_in_threadpool(tts, body.text)
    except RuntimeError as e:
        raise HTTPException(503, str(e))
    return Response(wav, media_type="audio/wav")


@router.post("/stt")
async def offline_stt(request: Request, wav: UploadFile = File(...)) -> dict:
    local_only(request)
    from starlette.concurrency import run_in_threadpool
    data = await wav.read()
    if len(data) > 3_000_000:
        raise HTTPException(413, "Audio demasiado largo")
    try:
        return {"text": await run_in_threadpool(stt_short, data), "engine": "vosk"}
    except (RuntimeError, ValueError, wave.Error) as e:
        raise HTTPException(503, str(e))


@page_router.get("/voz-local.js")
def voz_local_js() -> FileResponse:
    return FileResponse(STATIC / "voz_local.js", media_type="text/javascript")
