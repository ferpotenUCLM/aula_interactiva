# -*- coding: utf-8 -*-
"""Spec 024 · Lumi conoce a las personas (caras y voces) y su memoria sobrevive a un borrado accidental.

Todo es local: nada sale del ordenador.
- Voz: huella MFCC (la misma de la diarización, sin modelos externos).
- Cara: OpenCV YuNet (detección) + SFace (reconocimiento), solo si están los modelos en aula_data/modelos/.
- No se guardan imágenes ni audio, solo vectores. Los desconocidos son anónimos y caducan a los 7 días.
- DELETE /lumi/memoria borra personas, caras, voces y la copia de seguridad (el «empezar de cero» de Lumi).
"""
from __future__ import annotations

import json
import re
import threading
import time
import uuid
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app.config import DATA_DIR, DEFAULT_THRESHOLD

router = APIRouter(prefix="/lumi", tags=["lumi"])

ANONIMO_DIAS = 7
ENCUENTRO_S = 60                  # dos avistamientos cuentan como encuentros distintos si los separa ≥ 1 min
MAX_HUELLAS = 8
CARA_UMBRAL = 0.363               # coseno recomendado por OpenCV para SFace
VOZ_UMBRAL = max(0.9, DEFAULT_THRESHOLD)
MAX_COPIA = 600_000
YUNET = "face_detection_yunet_2023mar.onnx"
SFACE = "face_recognition_sface_2021dec.onnx"
_lock = threading.Lock()


def _f_personas() -> Path:
    return DATA_DIR / "lumi_personas.json"


def _f_copia() -> Path:
    return DATA_DIR / "lumi_memoria.json"


def _modelos() -> Path:
    return DATA_DIR / "modelos"


def _cargar() -> dict:
    try:
        d = json.loads(_f_personas().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        d = {}
    d.setdefault("personas", [])
    limite = time.time() - ANONIMO_DIAS * 86400
    d["personas"] = [p for p in d["personas"] if not (p.get("anonimo") and p.get("ultima", 0) < limite)]
    return d


def _guardar(d: dict) -> None:
    f = _f_personas()
    f.parent.mkdir(parents=True, exist_ok=True)
    tmp = f.with_suffix(".tmp")
    tmp.write_text(json.dumps(d, ensure_ascii=False), encoding="utf-8")
    tmp.replace(f)


def _publica(p: dict, **extra) -> dict:
    return {"id": p["id"], "nombre": p.get("nombre"), "anonimo": bool(p.get("anonimo")), "encuentros": p.get("encuentros", 0),
            "afecto": round(p.get("afecto", 0.0), 3), "primera": p.get("primera"), "ultima": p.get("ultima"),
            "caras": len(p.get("caras", [])), "voces": len(p.get("voces", [])), **extra}


def _coseno(a, b) -> float:
    import numpy as np
    a, b = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
    na, nb = float(np.linalg.norm(a)), float(np.linalg.norm(b))
    return float(a @ b / (na * nb)) if na and nb else 0.0


def _reconocer(d: dict, vec: list[float], campo: str, umbral: float) -> dict:
    """Busca a la persona más parecida; si no llega al umbral, crea una anónima. Cuenta el encuentro."""
    ahora = time.time()
    mejor, sim = None, -1.0
    for p in d["personas"]:
        for h in p.get(campo, []):
            s = _coseno(vec, h)
            if s > sim:
                mejor, sim = p, s
    nuevo = mejor is None or sim < umbral
    if nuevo:
        mejor = {"id": uuid.uuid4().hex[:10], "nombre": None, "anonimo": True, "caras": [], "voces": [], "encuentros": 0,
                 "afecto": 0.0, "primera": ahora, "ultima": 0}
        d["personas"].append(mejor)
    hs = mejor.setdefault(campo, [])
    hs.append([round(float(x), 5) for x in vec])
    if len(hs) > MAX_HUELLAS:
        del hs[0]
    previa = mejor.get("ultima", 0)
    nuevo_encuentro = ahora - previa >= ENCUENTRO_S
    if nuevo_encuentro:
        mejor["encuentros"] = mejor.get("encuentros", 0) + 1
    mejor["ultima"] = ahora
    return _publica(mejor, nuevo=nuevo, nuevo_encuentro=nuevo_encuentro, conf=round(max(sim, 0.0), 3),
                    ausente_min=round((ahora - previa) / 60, 1) if previa else None)


# ── caras (OpenCV YuNet + SFace) ────────────────────────────────────────────
_cv = {"det": None, "rec": None}


def cara_disponible() -> bool:
    return (_modelos() / YUNET).is_file() and (_modelos() / SFACE).is_file()


def _embed_caras(img_bytes: bytes) -> list[list[float]]:
    """Vectores SFace (128) de cada cara de la imagen. Se puede sustituir en las pruebas."""
    import cv2
    import numpy as np
    img = cv2.imdecode(np.frombuffer(img_bytes, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(400, "No es una imagen.")
    h, w = img.shape[:2]
    if _cv["det"] is None:
        _cv["det"] = cv2.FaceDetectorYN.create(str(_modelos() / YUNET), "", (w, h), 0.8, 0.3, 20)
        _cv["rec"] = cv2.FaceRecognizerSF.create(str(_modelos() / SFACE), "")
    det, rec = _cv["det"], _cv["rec"]
    det.setInputSize((w, h))
    _, caras = det.detect(img)
    out = []
    for f in (caras if caras is not None else [])[:4]:
        feat = rec.feature(rec.alignCrop(img, f))
        out.append(feat.flatten().tolist())
    return out


# ── rutas: personas ─────────────────────────────────────────────────────────
class NombreIn(BaseModel):
    nombre: str = Field(..., min_length=1, max_length=30)


class TratoIn(BaseModel):
    delta: float = Field(..., ge=-1, le=1)


class CopiaIn(BaseModel):
    datos: dict


@router.get("/personas/estado")
def estado() -> dict:
    from app.diarization import DIAR_OK
    return {"cara": cara_disponible(), "voz": bool(DIAR_OK), "anonimo_dias": ANONIMO_DIAS}


@router.get("/personas")
def listar() -> dict:
    with _lock:
        d = _cargar()
        _guardar(d)
        return {"personas": [_publica(p) for p in d["personas"]], **estado()}


@router.post("/personas/voz")
async def voz(request: Request) -> dict:
    from app.diarization import _voiceprint_from_wav
    wav = await request.body()
    if not wav or len(wav) > 3_000_000:
        raise HTTPException(400, "Audio vacío o demasiado largo.")
    vp = _voiceprint_from_wav(wav)
    if not vp:
        return {"personas": [], "motivo": "sin voz"}
    with _lock:
        d = _cargar()
        p = _reconocer(d, vp, "voces", VOZ_UMBRAL)
        _guardar(d)
    return {"personas": [p]}


@router.post("/personas/cara")
async def cara(request: Request) -> dict:
    if not cara_disponible():
        return {"personas": [], "disponible": False}
    img = await request.body()
    if not img or len(img) > 2_000_000:
        raise HTTPException(400, "Imagen vacía o demasiado grande.")
    vecs = _embed_caras(img)
    with _lock:
        d = _cargar()
        out = [_reconocer(d, v, "caras", CARA_UMBRAL) for v in vecs]
        _guardar(d)
    return {"personas": out, "disponible": True}


def _buscar(d: dict, pid: str) -> dict:
    for p in d["personas"]:
        if p["id"] == pid:
            return p
    raise HTTPException(404, "No conozco a esa persona.")


@router.post("/personas/{pid}/nombre")
def nombrar(pid: str, body: NombreIn) -> dict:
    nombre = re.sub(r"[^\wáéíóúüñÁÉÍÓÚÜÑ' -]", "", body.nombre).strip()[:30]
    if not nombre:
        raise HTTPException(400, "Ese nombre no vale.")
    with _lock:
        d = _cargar()
        p = _buscar(d, pid)
        p["nombre"], p["anonimo"] = nombre, False
        _guardar(d)
        return _publica(p)


@router.post("/personas/{pid}/trato")
def trato(pid: str, body: TratoIn) -> dict:
    with _lock:
        d = _cargar()
        p = _buscar(d, pid)
        p["afecto"] = max(-1.0, min(1.0, p.get("afecto", 0.0) + body.delta))
        _guardar(d)
        return _publica(p)


@router.delete("/personas/{pid}")
def olvidar(pid: str) -> dict:
    with _lock:
        d = _cargar()
        _buscar(d, pid)
        d["personas"] = [p for p in d["personas"] if p["id"] != pid]
        _guardar(d)
    _borra_semblante(pid)
    return {"olvidado": pid}


def _borra_semblante(pid: str | None = None) -> None:
    """Spec 063: olvidar a alguien también borra su diario de expresiones."""
    try:
        from app.lumi_semblante import borra
        borra(pid)
    except Exception:            # sin base de datos no hay diario que borrar
        pass


# ── rutas: memoria (copia de seguridad y empezar de cero) ──────────────────
@router.post("/memoria/copia")
def guardar_copia(body: CopiaIn) -> dict:
    datos = {k: v for k, v in body.datos.items() if isinstance(k, str) and k.startswith("lumi.") and isinstance(v, str)}
    txt = json.dumps({"t": time.time(), "datos": datos}, ensure_ascii=False)
    if len(txt) > MAX_COPIA:
        raise HTTPException(413, "La copia es demasiado grande.")
    f = _f_copia()
    f.parent.mkdir(parents=True, exist_ok=True)
    with _lock:
        tmp = f.with_suffix(".tmp")
        tmp.write_text(txt, encoding="utf-8")
        tmp.replace(f)
    return {"guardado": True, "claves": sorted(datos)}


@router.get("/memoria/copia")
def leer_copia() -> dict:
    try:
        return json.loads(_f_copia().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        raise HTTPException(404, "No hay copia.")


@router.delete("/memoria")
def borrar_memoria() -> dict:
    """Empezar de cero: personas (caras y voces) y la copia de seguridad de Lumi. Tus clases no se tocan."""
    borrados = []
    with _lock:
        for f in (_f_personas(), _f_copia()):
            try:
                f.unlink()
                borrados.append(f.name)
            except FileNotFoundError:
                pass
    _borra_semblante()
    return {"borrado": True, "ficheros": borrados}


# ── spec 035: quién eres al entrar, presentarse con una frase y ajustes por persona ─────────────
# Solo se identifica entre personas CON NOMBRE (nunca se crean anónimas aquí). La voz (MFCC) es menos fiable:
# nunca se da por «segura» y el navegador siempre pregunta «¿eres X?». Las fotos y el audio no se guardan.
CARA_SEGURA = 0.5                 # por encima, la cara se da por segura sin preguntar
AJUSTES = {
    "tema": {"dark", "light", "contrast"},
    "modo": {"facil", "normal"},
    "perfil": {"ninguno", "vision", "dislexia", "sordera", "cognitiva"},
}


def _norm_nombre(n: str) -> str:
    import unicodedata
    n = unicodedata.normalize("NFD", n or "")
    return " ".join("".join(c for c in n if unicodedata.category(c) != "Mn").lower().split())


def _limpia_nombre(n: str) -> str:
    n = re.sub(r"[^\wáéíóúüñÁÉÍÓÚÜÑ' -]", "", n or "").strip()[:30]
    if not n or not re.search(r"[A-Za-záéíóúüñÁÉÍÓÚÜÑ]", n):
        raise HTTPException(400, "Ese nombre no vale.")
    return n


def _mejor(d: dict, vec: list[float], campo: str, con_nombre: bool = True):
    mejor, sim = None, -1.0
    for p in d["personas"]:
        if con_nombre and (p.get("anonimo") or not p.get("nombre")):
            continue
        for h in p.get(campo, []):
            s = _coseno(vec, h)
            if s > sim:
                mejor, sim = p, s
    return mejor, sim


def _vectores(via: str, cuerpo: bytes) -> list[list[float]]:
    if via == "cara":
        if not cara_disponible():
            raise HTTPException(503, "El reconocimiento de caras no está disponible.")
        if not cuerpo or len(cuerpo) > 2_000_000:
            raise HTTPException(400, "Imagen vacía o demasiado grande.")
        return _embed_caras(cuerpo)
    if via == "voz":
        if not cuerpo or len(cuerpo) > 3_000_000:
            raise HTTPException(400, "Audio vacío o demasiado largo.")
        from app.diarization import _voiceprint_from_wav
        vp = _voiceprint_from_wav(cuerpo)
        return [vp] if vp else []
    raise HTTPException(404, "Solo «cara» o «voz».")


def _anota(p: dict, campo: str, vec: list[float]) -> None:
    hs = p.setdefault(campo, [])
    hs.append([round(float(x), 5) for x in vec])
    if len(hs) > MAX_HUELLAS:
        del hs[0]


def _encuentro(p: dict) -> None:
    ahora = time.time()
    if ahora - p.get("ultima", 0) >= ENCUENTRO_S:
        p["encuentros"] = p.get("encuentros", 0) + 1
    p["ultima"] = ahora


@router.get("/personas/quien/estado")
def quien_estado() -> dict:
    with _lock:
        d = _cargar()
    nombradas = [p for p in d["personas"] if p.get("nombre") and not p.get("anonimo")]
    return {**estado(), "conocidas": len(nombradas),
            "con_cara": sum(1 for p in nombradas if p.get("caras")),
            "con_voz": sum(1 for p in nombradas if p.get("voces"))}


@router.post("/personas/identificar/{via}")
async def identificar(via: str, request: Request) -> dict:
    """¿Quién es? Solo entre personas con nombre. Sin coincidencia: persona None (no se crea nadie)."""
    vecs = _vectores(via, await request.body())
    if not vecs:
        return {"persona": None, "motivo": "sin " + via, "via": via}
    campo, umbral = ("caras", CARA_UMBRAL) if via == "cara" else ("voces", VOZ_UMBRAL)
    with _lock:
        d = _cargar()
        mejor, sim = None, -1.0
        for v in vecs:
            p, s = _mejor(d, v, campo)
            if s > sim:
                mejor, sim = p, s
        if mejor is None or sim < umbral:
            return {"persona": None, "sim": round(max(sim, 0.0), 3), "via": via, "caras": len(vecs) if via == "cara" else None}
        _encuentro(mejor)
        _guardar(d)
        return {"persona": _publica(mejor, ajustes=mejor.get("ajustes", {})), "sim": round(sim, 3), "via": via,
                "seguro": via == "cara" and sim >= CARA_SEGURA}


@router.post("/personas/presentar/{via}")
async def presentar(via: str, request: Request, nombre: str, confirmar: bool = False) -> dict:
    """«Soy Ana»: guarda una huella de cara o de voz con ese nombre. Si la cara es de OTRA persona con nombre, pregunta."""
    nombre = _limpia_nombre(nombre)
    vecs = _vectores(via, await request.body())
    if not vecs:
        return {"ok": False, "motivo": "sin " + via}
    if via == "cara" and len(vecs) > 1:
        return {"ok": False, "motivo": "varias caras"}
    v = vecs[0]
    campo, umbral = ("caras", CARA_UMBRAL) if via == "cara" else ("voces", VOZ_UMBRAL)
    clave = _norm_nombre(nombre)
    with _lock:
        d = _cargar()
        p = next((x for x in d["personas"] if x.get("nombre") and not x.get("anonimo") and _norm_nombre(x["nombre"]) == clave), None)
        if via == "cara" and not confirmar:
            otra, sim = _mejor(d, v, campo)
            if otra is not None and sim >= umbral and (p is None or otra["id"] != p["id"]):
                return {"ok": False, "conflicto": {"id": otra["id"], "nombre": otra["nombre"]}, "sim": round(sim, 3)}
        nuevo = False
        if p is None:                                    # ¿ya la conocía sin nombre (👁 de la habitación)? se queda con ella
            anon, sim = _mejor(d, v, campo, con_nombre=False)
            if anon is not None and anon.get("anonimo") and sim >= umbral:
                p = anon
            else:
                p = {"id": uuid.uuid4().hex[:10], "caras": [], "voces": [], "encuentros": 0, "afecto": 0.0,
                     "primera": time.time(), "ultima": 0}
                d["personas"].append(p)
                nuevo = True
            p["nombre"], p["anonimo"] = nombre, False
        _anota(p, campo, v)
        _encuentro(p)
        _guardar(d)
        return {"ok": True, "nuevo": nuevo, "persona": _publica(p, ajustes=p.get("ajustes", {}))}


class AjustesIn(BaseModel):
    ajustes: dict


def _filtra_ajustes(a: dict) -> dict:
    out = {}
    for k, ok in AJUSTES.items():
        if a.get(k) in ok:
            out[k] = a[k]
    f = a.get("fuente")
    if isinstance(f, (int, float)) and 12 <= f <= 32:
        out["fuente"] = int(f)
    e = a.get("estilo")
    if isinstance(e, str) and re.fullmatch(r"[a-z_]{2,20}", e):
        out["estilo"] = e
    return out


@router.get("/personas/{pid}/ajustes")
def leer_ajustes(pid: str) -> dict:
    with _lock:
        d = _cargar()
        return {"ajustes": _buscar(d, pid).get("ajustes", {})}


@router.post("/personas/{pid}/ajustes")
def guardar_ajustes(pid: str, body: AjustesIn) -> dict:
    with _lock:
        d = _cargar()
        p = _buscar(d, pid)
        if p.get("anonimo") or not p.get("nombre"):
            raise HTTPException(400, "Solo se guardan ajustes de personas con nombre.")
        p["ajustes"] = {**p.get("ajustes", {}), **_filtra_ajustes(body.ajustes)}
        _guardar(d)
        return {"ajustes": p["ajustes"]}
