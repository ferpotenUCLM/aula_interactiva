# -*- coding: utf-8 -*-
"""
Rutas API de Aula Inclusiva PRO.
"""

import asyncio
import json
import os
import re
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import HTMLResponse, Response, StreamingResponse
from starlette.concurrency import run_in_threadpool

from .config import (
    GROQ_API_KEY,
    GEMINI_API_KEY,
    GROQ_VISION_MODEL,
    GEMINI_TEXT_MODEL,
    FLAVORS,
    DEFAULT_THRESHOLD,
    LOG_DIR,
    Luego,
)
from .diarization import DIAR_OK, FEAT_VERSION, store
from .models import FusionRequest, SessionLogRequest, SettingsRequest, TTSRequest
from .ai_clients import groq_transcribe, groq_vision, gemini_text
from .html_template import HTML
from .lumi_vad import clean_transcript, has_speech

router = APIRouter()
edge_tts = Luego("edge_tts")

# Limite de subida por archivo (audio/imagen). Evita agotar la memoria.
MAX_UPLOAD_BYTES = 25 * 1024 * 1024


async def _read_upload(upload: UploadFile, label: str) -> bytes:
    """Lee un UploadFile con limite de tamano y mensajes claros."""
    data = await upload.read()
    if not data:
        raise HTTPException(400, f"{label} vacío.")
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, f"{label} demasiado grande (máximo 25 MB).")
    return data


@router.get("/health")
async def health() -> dict:
    return {
        "status": "ok",
        "version": "4.0.0",
        "groq_key": bool(GROQ_API_KEY),
        "gemini_key": bool(GEMINI_API_KEY),
        "vision_model": GROQ_VISION_MODEL,
        "fusion_model": GEMINI_TEXT_MODEL,
        "diarization": {
            "available": DIAR_OK,
            "speakers_enrolled": len(store.speakers),
            "threshold": store.settings.get("diar_threshold", DEFAULT_THRESHOLD),
            "feat_version": FEAT_VERSION,
            "stale_speakers": sum(1 for s in store.list_public() if s["stale"]),
        },
        "flavors": list(FLAVORS.keys()),
    }


@router.get("/flavors")
async def list_flavors() -> dict:
    return {"flavors": [
        {"id": fid, "name": f["name"], "icon": f["icon"],
         "description": f["description"], "default_tts": f["default_tts"],
         "accent": f["accent"], "font_size": f["font_size"]}
        for fid, f in FLAVORS.items()
    ]}


# --- Personas (diarizacion) ------------------------------------------------
@router.get("/speakers")
async def list_speakers() -> dict:
    return {
        "diarization_available": DIAR_OK,
        "threshold": store.settings.get("diar_threshold", DEFAULT_THRESHOLD),
        "feat_version": FEAT_VERSION,
        "stale_speakers": sum(1 for s in store.list_public() if s["stale"]),
        "speakers": store.list_public(),
    }


# spec 045: la voz de las frases ya dichas se guarda (solo el audio; el nombre del archivo es una huella, no el texto)
_VOZ_MAX_TXT = 400                      # frases cortas: son las que se repiten
_VOZ_MAX_MB = 200


def _voz_dir():
    from pathlib import Path
    return Path(os.getenv("AULA_DATA_DIR", "aula_data")) / "cache_voz"


def _voz_clave(req: TTSRequest) -> str | None:
    if os.getenv("AULA_VOZ_CACHE", "1") == "0" or len(req.text) > _VOZ_MAX_TXT:
        return None
    import hashlib
    return hashlib.sha256(f"{req.voice}|{req.rate}|{req.text}".encode("utf-8")).hexdigest()[:40]


def _voz_guardar(clave: str, audio: bytes) -> None:
    """Escribe el audio (de forma atómica) y, si la carpeta pasa de 200 MB, borra los más antiguos."""
    try:
        d = _voz_dir()
        d.mkdir(parents=True, exist_ok=True)
        tmp = d / f"{clave}.tmp"
        tmp.write_bytes(audio)
        os.replace(tmp, d / f"{clave}.mp3")
        archivos = sorted(d.glob("*.mp3"), key=lambda f: f.stat().st_mtime)
        total = sum(f.stat().st_size for f in archivos)
        while archivos and total > _VOZ_MAX_MB * 1_000_000:
            f = archivos.pop(0)
            total -= f.stat().st_size
            f.unlink(missing_ok=True)
    except OSError:
        pass                            # la caché nunca rompe la voz


@router.post("/tts")
async def tts(req: TTSRequest):
    if not req.text.strip():
        raise HTTPException(400, "Texto vacío.")
    clave = _voz_clave(req)
    if clave:
        f = _voz_dir() / f"{clave}.mp3"
        try:
            audio = await run_in_threadpool(f.read_bytes)
            if audio:
                return Response(audio, media_type="audio/mpeg", headers={"X-Aula-Engine": "cache"})
        except OSError:
            pass
    try:
        communicate = edge_tts.Communicate(req.text, req.voice, rate=req.rate)
    except ValueError as exc:
        raise HTTPException(400, f"Voz o velocidad no válidas: {exc}") from exc
    # Spec 014: se pide el primer trozo antes de responder. Si la voz de Edge (en internet) falla, respaldo
    # local con Piper; si tampoco está, el navegador usa su propia voz como siempre.
    stream = communicate.stream()
    try:
        first = None
        async for chunk in stream:
            if chunk["type"] == "audio":
                first = chunk["data"]
                break
        if first is None:
            raise RuntimeError("sin audio")
    except Exception as exc:
        from app import lumi_offline
        try:
            wav = await run_in_threadpool(lumi_offline.tts, req.text)
        except Exception:
            raise HTTPException(503, f"Voz no disponible: {exc}") from exc
        return Response(wav, media_type="audio/wav", headers={"X-Aula-Engine": "local"})

    async def rest():
        trozos = [first]
        yield first
        async for chunk in stream:
            if chunk["type"] == "audio":
                trozos.append(chunk["data"])
                yield chunk["data"]
        if clave:                       # solo si llegó entero
            await run_in_threadpool(_voz_guardar, clave, b"".join(trozos))
    return StreamingResponse(rest(), media_type="audio/mpeg")


@router.get("/favicon.ico", include_in_schema=False)
async def favicon() -> Response:
    return Response(status_code=204)


@router.post("/speakers/enroll", status_code=201)
async def enroll_speaker(name: str = Form(...),
                         wav: UploadFile = File(...)) -> dict:
    if not DIAR_OK:
        raise HTTPException(503, "Diarizacion no disponible: instala numpy y "
                                  "scipy (pip install numpy scipy).")
    if not name.strip():
        raise HTTPException(400, "El nombre no puede estar vacio.")
    wav_bytes = await _read_upload(wav, "Muestra de audio")
    if len(wav_bytes) < 1000:
        raise HTTPException(400, "Muestra de audio demasiado corta.")
    # El calculo MFCC es CPU-bound: fuera del event loop.
    return await run_in_threadpool(store.enroll, name, wav_bytes)


@router.delete("/speakers/{speaker_id}")
async def delete_speaker(speaker_id: str) -> dict:
    if not store.delete(speaker_id):
        raise HTTPException(404, "Persona no encontrada.")
    return {"deleted": speaker_id}


@router.get("/settings")
async def get_settings() -> dict:
    return {"diar_threshold": store.settings.get("diar_threshold",
                                                 DEFAULT_THRESHOLD)}


@router.post("/settings")
async def update_settings(req: SettingsRequest) -> dict:
    if req.diar_threshold is not None:
        store.set_threshold(req.diar_threshold)
    return await get_settings()


# --- Transcripcion + diarizacion --------------------------------------------
# Filtro de silencio y de "alucinaciones" de Whisper (Lumi). AULA_VAD=0 lo desactiva.
VAD_ON = os.getenv("AULA_VAD", "1") != "0"


def _con_palabras(fn, *a, palabras=None):
    """Llama al transcriptor pidiendo tiempos por palabra si los admite; si no (otra versión, un doble de pruebas),
    como siempre. Solo se traga el TypeError de ese parámetro."""
    if palabras is None:
        return fn(*a)
    try:
        return fn(*a, palabras=palabras)
    except TypeError as e:
        if "palabras" not in str(e):
            raise
        return fn(*a)


def _diarizar(wav_bytes: bytes, sesion: str) -> Optional[dict]:
    """Spec 049: quién habla en el trozo (huella neuronal). None si no se puede: entonces, lo de siempre."""
    from app import lumi_hablantes
    try:
        return lumi_hablantes.diarizar(wav_bytes, sesion, store.neural_prints())
    except Exception as e:
        print(f"[hablantes] sin separar este trozo: {type(e).__name__}: {e}")
        return None


def _turnos(diar: Optional[dict], text: str, palabras: list, wav_bytes: bytes, engine: str,
            sesion: str = "actual") -> list[dict]:
    """El texto repartido entre quienes hablaron. Las personas inscritas solo con la huella antigua (MFCC) se
    reconocen también, tramo a tramo, con el método de siempre."""
    from app import lumi_hablantes
    turnos = lumi_hablantes.separar(diar, text, palabras)
    if not turnos:
        return []
    if store.speakers and store.sin_neural():
        for t in turnos:
            if t["speaker"].get("anonymous") and t["end"] - t["start"] >= 2.0:
                w = lumi_hablantes.wav_tramo(wav_bytes, t["start"], t["end"])
                m = lumi_hablantes.votar(sesion, t["speaker"]["id"], store.match(w) if w else None)
                if m:
                    t["speaker"] = m
    if engine == "local" and len(turnos) > 1:         # el corrector de términos, frase a frase
        from app import lumi_offline
        try:
            terms = lumi_offline.course_terms()
            for t in turnos:
                t["text"] = lumi_offline.correct(t["text"], terms)
        except Exception:
            pass
    return turnos


@router.post("/transcribe")
async def transcribe(audio: UploadFile = File(...),
                     pcm: Optional[UploadFile] = File(None),
                     sesion: str = Form("actual"),
                     diarizar: str = Form("1")) -> dict:
    content = await _read_upload(audio, "Audio")
    diariza = diarizar != "0"            # spec 050: el WAV llega siempre; quién habla, solo si se pide
    wav_bytes = await pcm.read() if pcm is not None else b""
    stamp = datetime.now().isoformat(timespec="seconds")
    skipped = None
    # Si el tramo es silencio o ruido constante, ni se llama a Whisper (ahorra cuota
    # y evita los "Gracias." inventados). Es conservador: ante la duda, transcribe.
    if VAD_ON and wav_bytes:
        vad = await run_in_threadpool(has_speech, wav_bytes)
        if not vad["speech"]:
            print(f"[vad] ciclo omitido: {vad['reason']} "
                  f"(pico {vad.get('peak_db')} dB, dinámica {vad.get('dyn_db')} dB)")
            return {"text": "", "speaker": None, "timestamp": stamp,
                    "skipped": vad["reason"]}
    # Spec 049: con audio y el modelo de voces, se averigua quién habla mientras se transcribe (a la vez)
    from app import lumi_hablantes
    separa = diariza and bool(wav_bytes) and DIAR_OK and lumi_hablantes.disponible()
    palabras: list = [] if separa else None
    tarea = asyncio.ensure_future(run_in_threadpool(_diarizar, wav_bytes, (sesion or "actual")[:80])) if separa else None
    try:
        text, engine = await _transcribir(content, audio.filename or "audio.webm", palabras, wav_bytes)
    except BaseException:
        if tarea:
            tarea.cancel()
        raise
    if VAD_ON:
        cleaned = clean_transcript(text)
        if text and not cleaned:
            print(f"[vad] texto descartado (típico de Whisper ante silencio): {text!r}")
            skipped = "hallucination"
        text = cleaned
    speaker, turnos = None, []
    if tarea is not None:
        diar = None
        try:
            diar = await tarea
        except Exception:
            pass
        if text and diar:
            try:
                turnos = await run_in_threadpool(_turnos, diar, text, palabras or [], wav_bytes, engine,
                                                 (sesion or "actual")[:80])
            except Exception as e:
                print(f"[hablantes] reparto fallido: {type(e).__name__}: {e}")
                turnos = []
        if turnos:
            speaker = turnos[0]["speaker"] if len(turnos) == 1 else None
    if diariza and text and not turnos and wav_bytes and DIAR_OK and store.speakers:
        # Lo de siempre: un hablante por trozo, solo entre los inscritos. El calculo MFCC es CPU-bound: fuera del event loop.
        speaker = await run_in_threadpool(store.match, wav_bytes)
    return {
        "text": text,
        "speaker": speaker,
        "timestamp": stamp,
        "skipped": skipped,
        "engine": engine,
        "turnos": turnos if len(turnos) > 1 else [],     # spec 049: varias voces en el trozo, cada una con su texto
    }


async def _transcribir(content: bytes, filename: str, palabras: Optional[list] = None,
                       wav: bytes = b"") -> tuple[str, str]:
    """Spec 043: ¿quién transcribe este trozo? Si a Groq le queda poco (o descansa) y este ordenador puede, aquí
    (ahorra cupo para lo que solo Groq hace bien). Si no: Groq (sus modelos de voz, uno tras otro) → OVH (con clave)
    → este ordenador con Whisper (spec 014) → este ordenador con Vosk (spec 050: menos fino, pero nunca se queda
    la clase sin texto si hay WAV)."""
    from app import lumi_cupo, lumi_nubes, lumi_offline
    motivo = lumi_cupo.ahorrar("stt")
    local_ok = lumi_offline.status()["ready"].get("stt")
    if motivo and local_ok:
        try:
            if palabras is not None:
                palabras.clear()
            t = await run_in_threadpool(_con_palabras, lumi_offline.transcribe, content, palabras=palabras)
            lumi_cupo.uso("stt", "local", motivo)
            return t, "local"
        except Exception:
            pass                                           # si falla aquí, se intenta igualmente en la nube
    try:
        if palabras is not None:
            palabras.clear()
        t = await _con_palabras(groq_transcribe, content, filename, palabras=palabras)
        lumi_cupo.uso("stt", "groq")
        return t, "groq"
    except Exception as exc:
        motivo = motivo or lumi_cupo.ahorrar("stt") or "Groq no responde"
        if lumi_nubes.stt_disponible():
            try:
                if palabras is not None:
                    palabras.clear()                       # OVH no da tiempos: el reparto usa el de respaldo
                t = await lumi_nubes.transcribir(content, filename)
                lumi_cupo.uso("stt", "ovh", motivo)
                return t, "ovh"
            except lumi_nubes.SinNube:
                pass
        # Spec 014: sin internet o con Groq caído, respaldo local (faster-whisper). Si no está, el error de siempre.
        try:
            if palabras is not None:
                palabras.clear()
            t = await run_in_threadpool(_con_palabras, lumi_offline.transcribe, content, palabras=palabras)
            lumi_cupo.uso("stt", "local", motivo)
            return t, "local"
        except Exception as e_local:
            print(f"[voz] Whisper local no disponible: {type(e_local).__name__}: {e_local}")
        if wav and lumi_offline.status()["ready"].get("cmd"):
            try:
                if palabras is not None:
                    palabras.clear()
                t, conf = await run_in_threadpool(lumi_offline.stt_short_conf, wav)
                lumi_cupo.uso("stt", "local", motivo)
                print(f"[voz] transcrito con Vosk (confianza {conf:.2f}): Groq y Whisper no estaban")
                return t, "vosk"
            except Exception as e_vosk:
                print(f"[voz] Vosk tampoco: {type(e_vosk).__name__}: {e_vosk}")
        if getattr(exc, "status_code", None) == 429:
            raise HTTPException(429, "Sin transcripción: Groq ha agotado su cupo de voz y este ordenador no tiene "
                                     "Whisper ni Vosk. Arranca el servidor con el .venv del proyecto "
                                     "(./iniciar.sh) para tener el respaldo local.") from exc
        raise exc


@router.post("/describe")
async def describe(image: UploadFile = File(...),
                   flavor: str = Form("academico"),
                   source: str = Form("pizarra")) -> dict:
    content = await _read_upload(image, "Imagen")
    f = FLAVORS.get(flavor, FLAVORS["academico"])
    screen = source == "pantalla"               # spec 017: captura de un vídeo o clase online, no una foto de la pizarra
    prompt = f["vision_prompt"]
    if screen:
        prompt = ("La imagen es una captura de pantalla de un vídeo, una clase online o unas diapositivas. "
                  "Ignora la interfaz del navegador o del reproductor (botones, barras, miniaturas, comentarios) "
                  "y céntrate en el contenido educativo: texto de las diapositivas, código, fórmulas, esquemas o lo que muestre el ponente.\n\n"
                  + prompt)
    engine = "groq"
    # Spec 043: si a Groq le queda poco, primero se lee la imagen aquí con OCR. Si hay texto de sobra (diapositiva,
    # apuntes en la pizarra) basta con eso; Groq se guarda para dibujos y esquemas, donde el OCR no llega.
    from app import lumi_cupo, lumi_offline
    motivo = lumi_cupo.ahorrar("vision")
    if motivo and lumi_offline.status()["ready"].get("ocr"):
        try:
            txt = await run_in_threadpool(lumi_offline.ocr, content)
        except Exception:
            txt = ""
        if len((txt or "").strip()) >= 60:
            where = "la pantalla" if screen else "la pizarra"
            lumi_cupo.uso("vision", "ocr", motivo)
            return {"description": f"Texto de {where} (leído en tu ordenador para ahorrar cupo): " + " · ".join(txt.splitlines()),
                    "engine": "local", "timestamp": datetime.now().isoformat(timespec="seconds")}
    try:
        desc = await groq_vision(content,
                                 image.content_type or "image/jpeg",
                                 prompt)
        lumi_cupo.uso("vision", "groq")
    except Exception as exc:
        # Spec 014: sin internet, se lee al menos el TEXTO de la pizarra con OCR local (no describe dibujos).
        from app import lumi_offline
        try:
            txt = await run_in_threadpool(lumi_offline.ocr, content)
        except Exception:
            raise exc
        where = "la pantalla" if screen else "la pizarra"
        if txt:
            desc = f"Texto de {where} (leído sin internet): " + " · ".join(txt.splitlines())
        else:
            desc = f"Sin conexión: no se ha podido describir la imagen y no se ve texto legible en {where}."
        engine = "local"
        lumi_cupo.uso("vision", "ocr", motivo or lumi_cupo.ahorrar("vision") or "Groq no responde")
    return {"description": desc, "engine": engine,
            "timestamp": datetime.now().isoformat(timespec="seconds")}


@router.post("/fuse")
async def fuse(req: FusionRequest) -> dict:
    if not req.items:
        raise HTTPException(400, "Nada que fusionar.")
    f = FLAVORS.get(req.flavor, FLAVORS["academico"])
    lines = []
    n_audio = n_visual = 0
    for it in req.items:
        if it.kind == "audio":
            n_audio += 1
            who = it.speaker or "hablante sin identificar"
            label = f"Audio {n_audio} · {who}"
        else:
            n_visual += 1
            label = f"Visual {n_visual} · {'pantalla' if it.src == 'screen' else 'pizarra'}"
        if it.ts:
            label += f" · {it.ts}"
        lines.append(f"[{label}] {it.text}")
    prompt = f["fusion_prompt"] + "\n\n" + "\n".join(lines)
    # Spec 018: Gemini (si hay clave) admite textos largos; si no está o falla, Groq con presupuesto de tokens
    # (compacta, selecciona o resume por partes para no pasar nunca del límite por minuto).
    from app import lumi_fusion
    from app.ai_clients import gemini_only
    summary, method, engine = await gemini_only(prompt), "directo", "gemini"
    parts: list = []
    if summary is None:
        items = [it.model_dump() for it in req.items]
        try:
            r = await lumi_fusion.fuse(f["fusion_prompt"], items)
            summary, method, engine = r["summary"], r["method"], "groq"
            parts = r.get("parts") or []
        except HTTPException as exc:
            if exc.status_code in (401, 403) or "Falta GROQ_API_KEY" in str(exc.detail):
                raise
            summary, method, engine = lumi_fusion.local_summary(items), "local", "local"   # respaldo: Groq no respondió
    # Limpiar la respuesta antes de devolverla
    summary = clean_llm_text(summary)
    for p in parts:
        p["notes"] = clean_llm_text(p["notes"])
    return {"summary": summary, "method": method, "engine": engine, "parts": parts,
            "timestamp": datetime.now().isoformat(timespec="seconds")}


def clean_llm_text(text: str) -> str:
    """Filtra headers y caracteres extraños típicos de LLMs."""
    if not text:
        return text
    # Eliminar líneas que son solo # (headers vacíos de Markdown)
    lines = text.split('\n')
    cleaned = []
    for line in lines:
        stripped = line.strip()
        # Saltar líneas que son solo caracteres # repetidos
        if re.fullmatch(r'#+', stripped):
            continue
        # Saltar líneas que son solo - repetidos (separadores Markdown)
        if re.fullmatch(r'-{3,}', stripped):
            continue
        # Saltar líneas que son solo * repetidos (separadores Markdown)
        if re.fullmatch(r'\*{3,}', stripped):
            continue
        # Eliminar headers Markdown (###, ##, #) al inicio
        line = re.sub(r'^#{1,6}\s+', '', line)
        cleaned.append(line)
    result = '\n'.join(cleaned)
    # Eliminar líneas vacías múltiples
    result = re.sub(r'\n{3,}', '\n\n', result)
    return result.strip()


# --- Sesión log storage ---
# Limites para evitar crecimiento ilimitado en memoria.
_SESSION_LOGS: dict = {}
MAX_SESSIONS = 50
MAX_ENTRIES_PER_SESSION = 500


@router.post("/session/log")
async def add_session_log(req: SessionLogRequest) -> dict:
    """Guardar un evento del log de sesión."""
    session_id = req.session_id
    if session_id not in _SESSION_LOGS:
        if len(_SESSION_LOGS) >= MAX_SESSIONS:
            # dict conserva el orden de inserción: expulsar la más antigua.
            _SESSION_LOGS.pop(next(iter(_SESSION_LOGS)))
        _SESSION_LOGS[session_id] = []
    entries = _SESSION_LOGS[session_id]
    entries.append({
        "timestamp": datetime.now().isoformat(timespec="seconds"),
        "event": req.event,
        "data": req.data,
    })
    if len(entries) > MAX_ENTRIES_PER_SESSION:
        del entries[:len(entries) - MAX_ENTRIES_PER_SESSION]
    return {"status": "ok"}


@router.get("/session/log")
async def get_session_log(session_id: str = "default") -> dict:
    """Obtener el log de la sesión."""
    logs = _SESSION_LOGS.get(session_id, [])
    return {"session_id": session_id, "logs": logs}


@router.post("/endclass")
async def end_class(session_id: str = Form("default")) -> dict:
    """Finalizar clase: guardar log y preparar cierre."""
    # Sanear el id: llega del cliente y se usa en el nombre del archivo.
    safe_id = re.sub(r"[^A-Za-z0-9_.-]", "_", session_id).strip("._") or "default"
    safe_id = safe_id[:80]
    logs = _SESSION_LOGS.get(safe_id, _SESSION_LOGS.get(session_id, []))
    # Guardar log en disco (independiente del directorio de trabajo).
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    log_file = LOG_DIR / f"session_{safe_id}_{timestamp}.json"
    log_file.write_text(json.dumps({
        "session_id": session_id,
        "ended_at": datetime.now().isoformat(timespec="seconds"),
        "logs": logs,
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    return {"status": "ok", "log_file": str(log_file), "entries": len(logs)}


@router.get("/", response_class=HTMLResponse, include_in_schema=False)
async def index() -> HTMLResponse:
    # spec 050: el navegador pregunta siempre por la página (los cambios se ven al recargar, sin cachés viejas)
    return HTMLResponse(HTML, headers={"Cache-Control": "no-cache"})
