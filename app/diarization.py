# -*- coding: utf-8 -*-
"""
Diarización: MFCC + similitud coseno (numpy/scipy, sin modelos externos).
"""

import io
import json
import uuid
from datetime import datetime
from importlib.util import find_spec
from pathlib import Path
from typing import Optional

from fastapi import HTTPException

from .config import (
    DATA_DIR,
    SPEAKERS_FILE,
    SETTINGS_FILE,
    DEFAULT_THRESHOLD,
    DIAR_MARGIN,
    Luego,
)

# ---------------------------------------------------------------------------
# Diarizacion: MFCC + similitud coseno (numpy/scipy, sin modelos externos)
# ---------------------------------------------------------------------------
DIAR_OK = False
_np = None
try:
    import numpy as _np
    DIAR_OK = find_spec("scipy") is not None
    _fft, _wavfile, _sig = Luego("scipy.fftpack"), Luego("scipy.io.wavfile"), Luego("scipy.signal")          # spec 061: 7 s menos al arrancar
except Exception:  # pragma: no cover - se informa en /health
    pass

SR_TARGET = 16000
N_MFCC = 13
N_MELS = 40
FFT_N = 512
FRAME_LEN = int(0.025 * SR_TARGET)   # 25 ms
HOP = int(0.010 * SR_TARGET)         # 10 ms

# Version del extractor de huellas. Si cambia la extraccion, las huellas
# guardadas dejan de ser comparables: se marcan como obsoletas y hay que
# reinscribir la voz. Nunca se comparan huellas de versiones distintas.
FEAT_VERSION = "v4_media_centrada"

SPEAKER_COLORS = [
    "#0ea5e9", "#22c55e", "#f59e0b", "#ef4444",
    "#a78bfa", "#ec4899", "#14b8a6", "#f97316",
]
SPEAKER_ICONS = ["🧑‍🏫", "🧑‍🎓", "👩", "👨", "🧑", "👱", "🧔", "👵"]


def _voiceprint_from_wav(wav_bytes: bytes) -> Optional[list[float]]:
    """Huella vocal v4: media de MFCC c1..c12, centrada y L2-normalizada.

    Se descarta c0 porque es la energia global del marco y domina el producto
    escalar (cualquier voz acababa pareciendose a cualquier otra). Centrar el
    vector elimina la componente comun de canal/microfono.
    """
    if not DIAR_OK:
        return None
    try:
        sr, y = _wavfile.read(io.BytesIO(wav_bytes))
    except Exception:
        return None
    y = _np.asarray(y)
    if y.ndim > 1:
        y = y.mean(axis=1)
    if y.size < SR_TARGET // 2:          # menos de ~0.5 s de audio util
        return None
    if _np.issubdtype(y.dtype, _np.integer):
        y = y.astype(_np.float32) / float(_np.iinfo(y.dtype).max)
    else:
        y = y.astype(_np.float32)
    if sr != SR_TARGET:
        g = _np.gcd(int(sr), SR_TARGET)
        y = _sig.resample_poly(y, SR_TARGET // g, int(sr) // g).astype(_np.float32)
    # quitar silencios extremos ( RMS por ventana )
    win = SR_TARGET // 10
    n_win = len(y) // win
    if n_win >= 2:
        rms = _np.sqrt((_np.abs(y[: n_win * win]).reshape(n_win, win) ** 2).mean(1))
        keep = rms > max(1e-4, rms.mean() * 0.15)
        if keep.any():
            y = _np.concatenate(
                [y[i * win:(i + 1) * win] for i in _np.where(keep)[0]]
            )
    if len(y) < FRAME_LEN:
        return None
    y = _np.append(y[0], y[1:] - 0.97 * y[:-1])          # pre-enfasis
    n_frames = 1 + (len(y) - FRAME_LEN) // HOP
    if n_frames < 3:
        return None
    idx = (_np.arange(FRAME_LEN)[None, :]
           + HOP * _np.arange(n_frames)[:, None])
    frames = y[idx] * _np.hamming(FRAME_LEN)
    power = _np.abs(_np.fft.rfft(frames, n=FFT_N)) ** 2

    def hz2mel(f):
        return 2595.0 * _np.log10(1.0 + f / 700.0)

    def mel2hz(m):
        return 700.0 * (10.0 ** (m / 2595.0) - 1.0)

    fmax = min(7600.0, SR_TARGET / 2 - 100)
    pts = mel2hz(_np.linspace(hz2mel(20.0), hz2mel(fmax), N_MELS + 2))
    bins = _np.floor((FFT_N + 1) * pts / SR_TARGET).astype(int)
    fb = _np.zeros((N_MELS, FFT_N // 2 + 1), dtype=_np.float32)
    for m in range(1, N_MELS + 1):
        a, b, c = bins[m - 1], bins[m], bins[m + 1]
        if c <= a:
            continue
        lo = _np.arange(a, b)
        hi = _np.arange(b, c)
        fb[m - 1, lo] = (lo - a) / max(b - a, 1)
        fb[m - 1, hi] = (c - hi) / max(c - b, 1)
    mel_e = power @ fb.T
    mfcc = _fft.dct(_np.log(mel_e + 1e-10), type=2, axis=1, norm="ortho")[:, :N_MFCC]
    # c1..c12 (sin c0), media temporal, centrado por dimension y L2.
    feat = mfcc.mean(0)[1:]
    feat = feat - feat.mean()
    norm = float(_np.linalg.norm(feat))
    if norm < 1e-6:
        return None
    return (feat / norm).tolist()


def _cosine(a: list[float], b: list[float]) -> float:
    return float(_np.dot(_np.asarray(a), _np.asarray(b)))


class SpeakerStore:
    """Persistencia simple de voces inscritas y ajustes en disco."""

    def __init__(self) -> None:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        self.speakers: dict[str, dict] = {}
        self.settings: dict = {"diar_threshold": DEFAULT_THRESHOLD}
        self._load()

    def _load(self) -> None:
        try:
            self.speakers = json.loads(SPEAKERS_FILE.read_text("utf-8"))
        except Exception:
            self.speakers = {}
        try:
            self.settings.update(json.loads(SETTINGS_FILE.read_text("utf-8")))
        except Exception:
            pass
        # Migracion: al cambiar el extractor, el umbral guardado ya no esta
        # calibrado para el nuevo espacio de caracteristicas.
        if self.settings.get("feat_version") != FEAT_VERSION:
            self.settings["feat_version"] = FEAT_VERSION
            self.settings["diar_threshold"] = DEFAULT_THRESHOLD
            self._save_settings()

    def _save(self) -> None:
        SPEAKERS_FILE.write_text(
            json.dumps(self.speakers, ensure_ascii=False), "utf-8")

    def _save_settings(self) -> None:
        SETTINGS_FILE.write_text(
            json.dumps(self.settings, ensure_ascii=False), "utf-8")

    def enroll(self, name: str, wav_bytes: bytes) -> dict:
        vp = _voiceprint_from_wav(wav_bytes)
        if vp is None:
            raise HTTPException(
                422,
                "No se pudo extraer la huella vocal. Habla al menos 3-4 s "
                "cerca del microfono (y verifica que numpy/scipy esten "
                "instalados).",
            )
        sid = uuid.uuid4().hex[:8]
        n = len(self.speakers)
        self.speakers[sid] = {
            "id": sid,
            "name": name.strip(),
            "voiceprint": vp,
            "feat_version": FEAT_VERSION,
            "created": datetime.now().isoformat(timespec="seconds"),
            "color": SPEAKER_COLORS[n % len(SPEAKER_COLORS)],
            "icon": SPEAKER_ICONS[n % len(SPEAKER_ICONS)],
        }
        try:                                      # spec 049: huella neuronal (CAM++); si falla, queda la de siempre
            from app import lumi_hablantes
            if lumi_hablantes.disponible():
                e = lumi_hablantes.huella_wav(wav_bytes)
                if e:
                    self.speakers[sid]["neural"] = e
                    self.speakers[sid]["neural_version"] = lumi_hablantes.VERSION
        except Exception:
            pass
        self._save()
        return self.public(sid)

    def neural_prints(self) -> list[tuple[dict, list[float]]]:
        """Spec 049: [(persona pública, huella neuronal)] de quien la tiene."""
        from app import lumi_hablantes
        return [(self.public(sid), s["neural"]) for sid, s in self.speakers.items()
                if s.get("neural") and s.get("neural_version") == lumi_hablantes.VERSION]

    def sin_neural(self) -> bool:
        """¿Hay alguien inscrito solo con la huella antigua? (para él se usa también el método de siempre)"""
        from app import lumi_hablantes
        return any(s.get("feat_version") == FEAT_VERSION and s.get("neural_version") != lumi_hablantes.VERSION
                   for s in self.speakers.values())

    def public(self, sid: str) -> dict:
        s = self.speakers[sid]
        out = {k: s[k] for k in ("id", "name", "color", "icon", "created")}
        # Huella de una version anterior: no es comparable con las nuevas.
        out["stale"] = s.get("feat_version") != FEAT_VERSION
        return out

    def list_public(self) -> list[dict]:
        return [self.public(s) for s in self.speakers]

    def delete(self, sid: str) -> bool:
        if sid in self.speakers:
            del self.speakers[sid]
            self._save()
            return True
        return False

    def match(self, wav_bytes: bytes) -> Optional[dict]:
        """Devuelve {id, name, color, icon, confidence} o None."""
        # Solo se comparan huellas de la version actual de la extraccion.
        current = {sid: s for sid, s in self.speakers.items()
                   if s.get("feat_version") == FEAT_VERSION}
        if not current:
            return None
        vp = _voiceprint_from_wav(wav_bytes)
        if vp is None:
            return None
        best_id, best_sim, second_sim = None, -1.0, -1.0
        for sid, spk in current.items():
            sim = _cosine(vp, spk["voiceprint"])
            if sim > best_sim:
                best_id, best_sim, second_sim = sid, sim, best_sim
            elif sim > second_sim:
                second_sim = sim
        thr = float(self.settings.get("diar_threshold", DEFAULT_THRESHOLD))
        if best_sim < thr:
            return None
        # Regla de margen: si el segundo candidato esta casi igual de cerca,
        # no hay evidencia suficiente para atribuir el turno a nadie.
        if second_sim >= 0.0 and (best_sim - second_sim) < DIAR_MARGIN:
            return None
        out = self.public(best_id)
        out["confidence"] = round(best_sim, 3)
        return out

    def set_threshold(self, value: float) -> None:
        self.settings["diar_threshold"] = min(0.99, max(0.5, float(value)))
        self._save_settings()


# Instancia global del store
store = SpeakerStore()
