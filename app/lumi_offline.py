# -*- coding: utf-8 -*-
"""
Respaldo sin internet (spec 014 · fase C). NUNCA sustituye al comportamiento original: solo entra cuando lo de
siempre falla (sin conexión, Groq caído o sin cuota, la voz de Edge no responde, el navegador no reconoce voz…).

  * Transcripción: faster-whisper «small» int8 en CPU (si Groq Whisper falla) + corrector de términos del curso.
  * Pizarra: RapidOCR (PP-OCR, modelo de español) lee el texto (si Groq visión falla).
  * Voz: Piper es_ES «davefx» (si la voz neural de Edge falla; después sigue la del navegador, como antes).
  * Órdenes de voz: Vosk español pequeño (si el navegador no reconoce voz o da error de red), con el corrector
    fonético y las palabras de la casa (Lumi, Michi, kawaii).
  * Dictado para hablar con Lumi: Whisper con el vocabulario como pista (más lento que Vosk, mucho más fiel).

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

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile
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


# Palabras de la casa que los modelos genéricos escriben mal («Lumín», «caballí», «cavalli»…).
LUMI_TERMS = ["Lumi", "Michi", "kawaii"]


# Para hablar con Lumi, la pista empieza con una frase natural (Whisper la sigue mejor que una lista suelta).
_FRASE_CASA = "Hablo con Lumi y con su gata Michi. ¡Modo kawaii! "


def _pista(terms: list[str], casa: bool = False) -> Optional[str]:
    """Vocabulario como pista inicial para Whisper: lo empuja a escribir bien los términos del curso y los nombres
    de la casa («GAD» → GATT, «caballí» → kawaii). Corta a propósito: una pista larga hace que Whisper la repita.
    Con el filtro de voz (vad_filter) activo, el silencio no produce texto aunque haya pista.
    casa=True solo al hablar con Lumi: en la transcripción de una clase no se sesga hacia «Lumi» ni «Michi»."""
    ts = [t.strip() for t in dict.fromkeys(terms or []) if t and t.strip() and len(t.strip()) <= 40
          and (casa or t not in LUMI_TERMS)][:24]
    lista = (", ".join(ts)[:160 if casa else 220] + ".") if ts else ""
    return ((_FRASE_CASA if casa else "") + lista).strip() or None


def transcribe(audio: bytes, terms: Optional[list[str]] = None, beam_size: int = 2, casa: bool = False,
               palabras: Optional[list] = None) -> str:
    """Spec 049: con `palabras` (una lista), la rellena con {start, end, text} de cada palabra."""
    m = _whisper()
    if m is None:
        raise RuntimeError("transcripción local no disponible")
    terms = terms if terms is not None else course_terms()
    segs, _info = m.transcribe(_decode(audio), language="es", beam_size=beam_size, vad_filter=True,
                               condition_on_previous_text=False, initial_prompt=_pista(terms, casa),
                               word_timestamps=palabras is not None)
    segs = list(segs)
    if palabras is not None:
        for s in segs:
            for w in (s.words or []):
                palabras.append({"start": float(w.start), "end": float(w.end), "text": w.word.strip()})
    text = " ".join(s.text.strip() for s in segs).strip()
    _used("stt")
    return correct(text, terms)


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


def stt_short_conf(wav_bytes: bytes) -> tuple[str, float]:
    """Frases cortas (órdenes, respuestas a Lumi) desde un WAV PCM 16 bits mono → (texto, confianza media 0-1).
    Si hay una pausa a mitad de frase, Vosk cierra ese trozo (AcceptWaveform → True): se guarda cada trozo,
    porque FinalResult() solo devuelve el último y se perdía el principio de la orden."""
    m = _vosk()
    if m is None:
        raise RuntimeError("reconocimiento local de órdenes no disponible")
    import vosk
    trozos = []
    with wave.open(io.BytesIO(wav_bytes), "rb") as w:
        if w.getnchannels() != 1 or w.getsampwidth() != 2:
            raise ValueError("Se necesita WAV mono de 16 bits")
        rec = vosk.KaldiRecognizer(m, w.getframerate())
        rec.SetWords(True)
        while True:
            data = w.readframes(4000)
            if not data:
                break
            if rec.AcceptWaveform(data):
                trozos.append(json.loads(rec.Result()))
    trozos.append(json.loads(rec.FinalResult()))
    _used("cmd")
    texto = " ".join(t.get("text", "").strip() for t in trozos if t.get("text", "").strip())
    confs = [float(p.get("conf", 0)) for t in trozos for p in t.get("result", [])]
    return texto, (sum(confs) / len(confs) if confs else 0.0)


def stt_short(wav_bytes: bytes) -> str:
    return stt_short_conf(wav_bytes)[0]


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


VOSK_DUDA = 0.85   # confianza media de Vosk por debajo de la cual se repite la frase con Whisper (de 3 palabras o más:
                   # con una o dos, Vosk suele acertar y Whisper se inventa más: «chatear» → «¡Seatea!»)


def stt_local(wav_bytes: bytes, calidad: str = "rapida") -> tuple[str, str]:
    """Voz → texto sin internet. «rapida» (órdenes, escucha continua): Vosk, ~0,6 s, y el corrector fonético con
    las palabras de la casa. «alta» (dictado, charlar con Lumi): Whisper con el vocabulario como pista, ~2-3 s,
    mucho más fiel. Si el motor pedido no está, se usa el otro."""
    terms = LUMI_TERMS + course_terms()
    if calidad == "alta" and _whisper() is not None:
        return transcribe(wav_bytes, terms, beam_size=1, casa=True), "whisper"
    if _vosk() is not None:
        texto, conf = stt_short_conf(wav_bytes)
        # Vosk dudoso (palabras raras: «modo que bay»…): la misma frase con Whisper, que es más fiel (~3 s más)
        if len(texto.split()) >= 3 and conf < VOSK_DUDA and _whisper() is not None:
            return transcribe(wav_bytes, terms, beam_size=1, casa=True), "whisper"
        return correct(texto, terms), "vosk"
    if _whisper() is not None:
        return transcribe(wav_bytes, terms, beam_size=1, casa=True), "whisper"
    raise RuntimeError("reconocimiento de voz local no disponible")


@router.post("/stt")
async def offline_stt(request: Request, wav: UploadFile = File(...), calidad: str = "rapida") -> dict:
    local_only(request)
    from starlette.concurrency import run_in_threadpool
    data = await wav.read()
    if len(data) > 3_000_000:
        raise HTTPException(413, "Audio demasiado largo")
    try:
        text, engine = await run_in_threadpool(stt_local, data, "alta" if calidad == "alta" else "rapida")
        return {"text": text, "engine": engine}
    except (RuntimeError, ValueError, wave.Error) as e:
        raise HTTPException(503, str(e))


def nivel_wav(wav_bytes: bytes) -> dict:
    """Spec 052: cuánto sonido trae una grabación (para saber si el micrófono graba de verdad)."""
    import numpy as np
    with wave.open(io.BytesIO(wav_bytes), "rb") as w:
        sr, y = w.getframerate(), np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
    if not len(y):
        return {"segundos": 0.0, "pico_db": -120.0, "rms_db": -120.0, "voz": 0.0, "veredicto": "vacio",
                "explicacion": "La grabación está vacía: el navegador no entregó audio."}
    db = lambda x: round(float(20 * np.log10(max(float(x), 1e-6))), 1)  # noqa: E731
    v = max(1, sr // 50)                                                   # ventanas de 20 ms
    rms_v = np.sqrt(np.mean(y[: len(y) // v * v].reshape(-1, v) ** 2, axis=1)) if len(y) >= v else np.array([0.0])
    voz = float(np.mean(rms_v > max(0.006, float(np.percentile(rms_v, 10)) * 3)))   # suelo de ruido: el 10 % más callado
    pico, rms = float(np.max(np.abs(y))), float(np.sqrt(np.mean(y ** 2)))
    if pico < 0.002:
        ver, exp = "silencio", "Silencio total: el micrófono no está grabando (otro micrófono, silenciado o sin permiso en Windows)."
    elif float(np.max(rms_v)) < 0.006:
        ver, exp = "flojo", "Llega muy flojo: el oído de Lumi no se activa. Sube el volumen de entrada en Windows o acércate."
    elif pico > 0.99:
        ver, exp = "saturado", "Satura (demasiado fuerte): baja el volumen de entrada."
    else:
        ver, exp = "bien", "Nivel correcto."
    return {"segundos": round(len(y) / sr, 2), "pico_db": db(pico), "rms_db": db(rms), "voz": round(voz, 2),
            "veredicto": ver, "explicacion": exp}


@router.post("/grabacion")
async def grabacion(request: Request, wav: UploadFile = File(...), frase: str = Form(""), info: str = Form("{}")) -> dict:
    """Spec 052 · Prueba del micrófono: guarda la grabación en aula_data/grabaciones (solo desde este ordenador) y
    devuelve el nivel y lo que entienden Vosk y Whisper, para diagnosticar «habla y no me oye»."""
    local_only(request)
    from starlette.concurrency import run_in_threadpool
    from app.config import DATA_DIR
    data = await wav.read()
    if len(data) > 3_000_000:
        raise HTTPException(413, "Audio demasiado largo")
    try:
        nivel = await run_in_threadpool(nivel_wav, data)
    except (wave.Error, ValueError, EOFError) as e:
        raise HTTPException(400, f"No es un WAV válido: {e}")
    out: dict = {"nivel": nivel, "vosk": None, "whisper": None, "errores": {}}
    if nivel["veredicto"] != "vacio":
        try:
            out["vosk"] = (await run_in_threadpool(stt_short_conf, data))[0]
        except Exception as e:                         # cada capa por su lado: el diagnóstico nunca se rompe
            out["errores"]["vosk"] = f"{type(e).__name__}: {e}"
        try:
            out["whisper"] = await run_in_threadpool(lambda: transcribe(data, beam_size=1, casa=True))
        except Exception as e:
            out["errores"]["whisper"] = f"{type(e).__name__}: {e}"
    carpeta = DATA_DIR / "grabaciones"
    carpeta.mkdir(parents=True, exist_ok=True)
    slug = re.sub(r"[^a-z0-9]+", "_", unicodedata.normalize("NFKD", frase.lower()).encode("ascii", "ignore").decode())[:30].strip("_") or "frase"
    nombre = time.strftime("%Y%m%d_%H%M%S") + "_" + slug
    (carpeta / f"{nombre}.wav").write_bytes(data)
    try:
        extra = json.loads(info)
    except ValueError:
        extra = {"info": info[:500]}
    (carpeta / f"{nombre}.json").write_text(json.dumps({"frase": frase, **out, "navegador": extra}, ensure_ascii=False, indent=1),
                                           encoding="utf-8")
    print(f"[microfono] {nombre}: {nivel['veredicto']} pico {nivel['pico_db']} dB · vosk={out['vosk']!r} · whisper={out['whisper']!r}")
    return {**out, "archivo": f"{nombre}.wav"}


@page_router.get("/microfono")
def microfono() -> FileResponse:
    """Spec 052: página para probar el micrófono con tu voz (nivel, dispositivo, Vosk, Whisper y el del navegador)."""
    return FileResponse(STATIC / "microfono.html", media_type="text/html", headers={"Cache-Control": "no-cache"})


@page_router.get("/voz-local.js")
def voz_local_js() -> FileResponse:
    # no-cache: el navegador pregunta si ha cambiado (sin esto se quedaba con la versión vieja tras actualizar)
    return FileResponse(STATIC / "voz_local.js", media_type="text/javascript", headers={"Cache-Control": "no-cache"})
