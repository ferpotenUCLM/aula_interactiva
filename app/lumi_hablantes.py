# -*- coding: utf-8 -*-
"""
Spec 049 · Quién habla en la clase, sin conocer a nadie antes (diarización).

En cada trozo que graba la pestaña Aula (10 s) se averigua cuántas voces hay, cuándo habla cada una y si ya se
oyeron antes en esta clase («Hablante 1», «Hablante 2»…). Las personas inscritas (🎙️ Inscribir voz) mantienen su
nombre y mandan sobre las anónimas.

  * Huella de voz neuronal: CAM++ (WeSpeaker, entrenada con VoxCeleb, Apache-2.0, 29 MB, ONNX). Corre en este
    ordenador con onnxruntime: ~15 ms por ventana de 1,5 s. Fichero: aula_data/modelos/voz/wespeaker_en_voxceleb_CAM++.onnx
  * Características: banco de filtros mel de 80 bandas al estilo Kaldi (25 ms / 10 ms), con la media restada.
  * Voz: energía por tramos de 30 ms con suelo de ruido adaptativo; ventanas de 1,5 s cada 0,75 s sobre la voz.
  * Dentro del trozo, agrupación aglomerativa (coseno, enlace medio). Un grupo de una sola ventana no basta para
    partir el trozo: se une al más parecido (así una tos o un ruido no inventan un hablante).
  * Entre trozos, memoria de la sesión: cada grupo se compara con las voces ya oídas; si no se parece a ninguna y es
    lo bastante largo, es alguien nuevo.
  * El texto se reparte por palabras (o por frases, si el transcriptor no da palabras) según quién hablaba en ese
    instante; los fragmentos de una sola palabra se unen al vecino.

Si falta el modelo o algo falla, devuelve None y la transcripción sigue como siempre (un trozo, un hablante).
Privacidad: no se guarda audio; las voces anónimas viven solo en memoria, por sesión de clase.
"""
from __future__ import annotations

import io
import threading
import time
from collections import OrderedDict
from pathlib import Path
from typing import Optional

import numpy as np

SR = 16000
NOMBRE_MODELO = "wespeaker_en_voxceleb_CAM++.onnx"
VERSION = "campp_v1"            # si cambia el modelo o las características, las huellas inscritas se rehacen
VENTANA_S, PASO_S = 1.5, 0.75
# Umbrales de coseno entre huellas CAM++ (calibrados con voces distintas y la misma voz en frases distintas)
UMBRAL_GRUPO = 0.48       # dentro del trozo: dos ventanas son la misma voz
UMBRAL_SESION = 0.62      # un grupo es una voz ya oída en la clase (más bajo, dos voces parecidas se funden)
UMBRAL_INSCRITA = 0.60    # un grupo es una persona inscrita
MIN_VENTANAS_NUEVA = 2    # para abrir un hablante nuevo hacen falta ≥ 2 ventanas (~2,25 s de voz)
COLORES = ["#0ea5e9", "#22c55e", "#f59e0b", "#ef4444", "#a78bfa", "#ec4899", "#14b8a6", "#f97316"]
ICONOS = ["🗣️", "💬", "🎙️", "🙋", "🧑‍🎓", "👥", "🔊", "🎤"]

_lock = threading.Lock()
_M: dict = {}


def ruta_modelo() -> Path:
    from app.lumi_offline import models_dir
    return models_dir() / "voz" / NOMBRE_MODELO


def disponible() -> bool:
    try:
        import onnxruntime  # noqa: F401
    except Exception:
        return False
    return ruta_modelo().is_file()


def _sesion_onnx():
    """La red, cargada una vez. Pocos hilos: así no le quita CPU a la transcripción ni al servidor."""
    if "s" in _M:
        return _M["s"]
    with _lock:
        if "s" not in _M:
            try:
                import onnxruntime as ort
                o = ort.SessionOptions(); o.intra_op_num_threads = 2; o.inter_op_num_threads = 1
                _M["s"] = ort.InferenceSession(str(ruta_modelo()), o, providers=["CPUExecutionProvider"])
            except Exception as e:                     # sin modelo o modelo dañado: se informa, no se rompe nada
                _M["s"] = None; _M["error"] = f"{type(e).__name__}: {e}"[:200]
    return _M["s"]


# ── Audio ───────────────────────────────────────────────────────────────────
def leer_wav(wav_bytes: bytes) -> Optional[np.ndarray]:
    """WAV PCM (cualquier frecuencia, mono o estéreo) → float32 mono a 16 kHz en [-1, 1]."""
    try:
        from scipy.io import wavfile
        from scipy import signal
        sr, y = wavfile.read(io.BytesIO(wav_bytes))
    except Exception:
        return None
    y = np.asarray(y)
    if y.ndim > 1:
        y = y.mean(axis=1)
    if np.issubdtype(y.dtype, np.integer):
        y = y.astype(np.float32) / float(np.iinfo(y.dtype).max)
    else:
        y = y.astype(np.float32)
    if sr != SR:
        g = int(np.gcd(int(sr), SR))
        y = signal.resample_poly(y, SR // g, int(sr) // g).astype(np.float32)
    return y


_MEL: dict = {}


def _banco_mel(n_fft: int = 512, n_mel: int = 80, lo: float = 20.0, hi: float = 8000.0) -> np.ndarray:
    k = (n_fft, n_mel)
    if k not in _MEL:
        mel = lambda f: 1127.0 * np.log(1.0 + np.asarray(f) / 700.0)
        pts = np.linspace(mel(lo), mel(hi), n_mel + 2)
        fm = mel(np.arange(n_fft // 2) * SR / n_fft)
        B = np.zeros((n_mel, n_fft // 2 + 1), np.float32)
        for m in range(n_mel):
            l, c, r = pts[m], pts[m + 1], pts[m + 2]
            sube = (fm - l) / (c - l); baja = (r - fm) / (r - c)
            B[m, : n_fft // 2] = np.clip(np.minimum(sube, baja), 0, None)
        _MEL[k] = B
    return _MEL[k]


def fbank(y: np.ndarray) -> np.ndarray:
    """Banco de filtros mel de 80 bandas como Kaldi (ventana Povey, preénfasis 0,97, sin dither), media restada."""
    x = y.astype(np.float64) * 32768.0                     # el modelo espera muestras en escala de 16 bits
    L, H, N = 400, 160, 512
    if x.size < L:
        return np.zeros((0, 80), np.float32)
    n = 1 + (x.size - L) // H
    idx = np.arange(L)[None, :] + H * np.arange(n)[:, None]
    fr = x[idx]
    fr = fr - fr.mean(axis=1, keepdims=True)
    fr[:, 1:] = fr[:, 1:] - 0.97 * fr[:, :-1]; fr[:, 0] *= 1 - 0.97
    fr = fr * (0.5 - 0.5 * np.cos(2 * np.pi * np.arange(L) / (L - 1))) ** 0.85
    pot = np.abs(np.fft.rfft(fr, N)) ** 2
    f = np.log(np.maximum(pot @ _banco_mel().T, np.finfo(np.float32).eps))
    return (f - f.mean(axis=0, keepdims=True)).astype(np.float32)


def huella(y: np.ndarray) -> Optional[np.ndarray]:
    """Huella de voz (512 números, longitud 1) de un trozo de audio de 16 kHz; None si no se puede."""
    s = _sesion_onnx()
    if s is None or y.size < int(0.5 * SR):
        return None
    f = fbank(y)
    if f.shape[0] < 30:
        return None
    e = s.run(None, {s.get_inputs()[0].name: f[None]})[0][0].astype(np.float32)
    nrm = float(np.linalg.norm(e))
    return e / nrm if nrm > 0 else None


def huella_wav(wav_bytes: bytes) -> Optional[list[float]]:
    """Para inscribir a alguien: la huella de toda la muestra (solo los tramos con voz)."""
    y = leer_wav(wav_bytes)
    if y is None:
        return None
    tramos = voz(y)
    if tramos:
        y = np.concatenate([y[int(a * SR): int(b * SR)] for a, b in tramos])
    e = huella(y)
    return None if e is None else [round(float(v), 6) for v in e]


def voz(y: np.ndarray, paso_s: float = 0.03) -> list[tuple[float, float]]:
    """Tramos con voz (inicio, fin) en segundos: energía por tramos de 30 ms con suelo de ruido adaptativo."""
    h = int(paso_s * SR)
    n = y.size // h
    if n < 3:
        return []
    e = 10 * np.log10(np.mean(y[: n * h].reshape(n, h) ** 2, axis=1) + 1e-10)
    suelo, pico = float(np.percentile(e, 15)), float(np.percentile(e, 98))
    if pico < -50 or pico - suelo < 6:                     # silencio o ruido constante
        return []
    umbral = max(suelo + 0.35 * (pico - suelo), pico - 35)
    activo = e > umbral
    tramos, i = [], 0
    while i < n:
        if not activo[i]:
            i += 1; continue
        j = i
        while j < n and (activo[j] or (j + 10 < n and activo[j:j + 10].any())):   # huecos < 0,3 s no cortan
            j += 1
        if (j - i) * paso_s >= 0.3:
            tramos.append((i * paso_s, j * paso_s))
        i = j
    return tramos


# ── Agrupar ventanas ───────────────────────────────────────────────────────
def _agrupar(E: np.ndarray, umbral: float) -> list[list[int]]:
    """Aglomerativo con enlace medio sobre el coseno: une los dos grupos más parecidos mientras pasen el umbral."""
    grupos = [[i] for i in range(len(E))]
    S = E @ E.T
    while len(grupos) > 1:
        mejor, par = -2.0, None
        for a in range(len(grupos)):
            for b in range(a + 1, len(grupos)):
                s = float(S[np.ix_(grupos[a], grupos[b])].mean())
                if s > mejor:
                    mejor, par = s, (a, b)
        if mejor < umbral:
            break
        a, b = par
        grupos[a] += grupos[b]; del grupos[b]
    # un grupo de una sola ventana (una tos, un golpe, dos palabras) no es otro hablante: al más parecido
    if len(grupos) > 1:
        sueltos = [g for g in grupos if len(g) < MIN_VENTANAS_NUEVA]
        grandes = [g for g in grupos if len(g) >= MIN_VENTANAS_NUEVA]
        if grandes:
            for g in sueltos:
                c = E[g].mean(axis=0)
                k = int(np.argmax([float(c @ E[h].mean(axis=0)) for h in grandes]))
                grandes[k] += g
            grupos = grandes
    return grupos


def _unit(v: np.ndarray) -> np.ndarray:
    n = float(np.linalg.norm(v))
    return v / n if n > 0 else v


# ── Memoria de la sesión de clase ──────────────────────────────────────────
class _Sesion:
    def __init__(self) -> None:
        self.hablantes: list[dict] = []       # {id, n, c (centroide), peso, name, color, icon}
        self.votos: dict = {}                 # id anónimo → {"n": tramos mirados, id inscrito: coincidencias}
        self.t = time.time()


_SES: "OrderedDict[str, _Sesion]" = OrderedDict()


def _sesion(clave: str) -> _Sesion:
    with _lock:
        s = _SES.pop(clave, None) or _Sesion()
        _SES[clave] = s
        while len(_SES) > 8:                  # solo las últimas clases, en memoria
            _SES.popitem(last=False)
        s.t = time.time()
        return s


def olvidar_sesion(clave: str) -> None:
    with _lock:
        _SES.pop(clave, None)


def votar(sesion: str, anon_id: str, inscrito: Optional[dict]) -> Optional[dict]:
    """Personas inscritas solo con la huella antigua (MFCC, poco fiable): una voz anónima toma su nombre solo si el
    método antiguo coincide al menos 2 veces y en la mayoría de sus tramos. Un acierto suelto no basta."""
    ses = _sesion(sesion or "actual")
    with _lock:
        v = ses.votos.setdefault(anon_id, {"n": 0, "p": {}})
        v["n"] += 1
        if inscrito:
            k = inscrito["id"]
            c = v["p"].setdefault(k, {"k": 0, "p": inscrito}); c["k"] += 1; c["p"] = inscrito
        if not v["p"]:
            return None
        mejor = max(v["p"].values(), key=lambda c: c["k"])
        return mejor["p"] if mejor["k"] >= 2 and mejor["k"] / v["n"] >= 0.6 else None


def _publico(h: dict, conf: float) -> dict:
    return {"id": h["id"], "name": h["name"], "color": h["color"], "icon": h["icon"],
            "confidence": round(max(0.0, min(1.0, conf)), 3), "anonymous": True}


def _quien(ses: _Sesion, c: np.ndarray, n_vent: int, inscritas: list[tuple[dict, np.ndarray]]) -> Optional[dict]:
    """El grupo con centroide c: ¿persona inscrita, voz ya oída o alguien nuevo?"""
    if inscritas:
        sims = [float(c @ e) for _, e in inscritas]
        k = int(np.argmax(sims))
        if sims[k] >= UMBRAL_INSCRITA:
            p = dict(inscritas[k][0]); p["confidence"] = round(sims[k], 3)
            return p
    mejor, sim = None, -1.0
    for h in ses.hablantes:
        s = float(c @ h["c"])
        if s > sim:
            mejor, sim = h, s
    if mejor is not None and (sim >= UMBRAL_SESION or (n_vent < MIN_VENTANAS_NUEVA and sim >= UMBRAL_SESION - 0.15)):
        w = min(mejor["peso"], 40)            # se va afinando, pero sigue pudiendo cambiar (afonía, micro…)
        mejor["c"] = _unit(mejor["c"] * w + c * n_vent); mejor["peso"] += n_vent
        return _publico(mejor, sim)
    if n_vent < MIN_VENTANAS_NUEVA and ses.hablantes:
        return _publico(mejor, sim) if mejor is not None else None
    n = len(ses.hablantes) + 1
    h = {"id": f"anon{n}", "n": n, "c": c, "peso": n_vent, "name": f"Hablante {n}",
         "color": COLORES[(n - 1) % len(COLORES)], "icon": ICONOS[(n - 1) % len(ICONOS)]}
    ses.hablantes.append(h)
    return _publico(h, 1.0)


def diarizar(wav_bytes: bytes, sesion: str = "actual", inscritas: Optional[list[tuple[dict, list[float]]]] = None) -> Optional[dict]:
    """Quién habla en este trozo. → {"turnos": [(ini, fin, hablante)], "hablantes": n} o None si no se puede."""
    if not disponible():
        return None
    y = leer_wav(wav_bytes)
    if y is None or y.size < SR:
        return None
    tramos = voz(y)
    if not tramos:
        return None
    vent: list[tuple[float, float]] = []
    for a, b in tramos:
        if b - a < VENTANA_S:
            if b - a >= 0.6:
                vent.append((a, b))
            continue
        t = a
        while t + VENTANA_S <= b + 1e-6:
            vent.append((t, t + VENTANA_S)); t += PASO_S
        if b - (t - PASO_S + VENTANA_S) > 0.4:            # el final del tramo, que no se pierda
            vent.append((b - VENTANA_S, b))
    E, ok = [], []
    for a, b in vent:
        e = huella(y[int(a * SR): int(b * SR)])
        if e is not None:
            E.append(e); ok.append((a, b))
    if not E:
        return None
    E = np.stack(E)
    grupos = _agrupar(E, UMBRAL_GRUPO)
    ins = [(p, _unit(np.asarray(e, np.float32))) for p, e in (inscritas or []) if e]
    ses = _sesion(sesion or "actual")
    etiqueta = {}
    for g in sorted(grupos, key=len, reverse=True):         # primero el que más habla
        p = _quien(ses, _unit(E[g].mean(axis=0)), len(g), ins)
        for i in g:
            etiqueta[i] = p
    # turnos: ventanas seguidas del mismo hablante; el cambio, a mitad del solape entre ventanas
    turnos: list[list] = []
    for i, (a, b) in enumerate(ok):
        p = etiqueta.get(i)
        if p is None:
            continue
        if turnos and turnos[-1][2]["id"] == p["id"] and a <= turnos[-1][1] + 0.5:
            turnos[-1][1] = b
        else:
            if turnos and a < turnos[-1][1]:
                mid = (a + turnos[-1][1]) / 2; turnos[-1][1] = mid; a = mid
            turnos.append([a, b, p])
    return {"turnos": [(round(a, 2), round(b, 2), p) for a, b, p in turnos], "hablantes": len({t[2]["id"] for t in turnos})}


# ── Repartir el texto entre los turnos ─────────────────────────────────────
def _hablante_en(t: float, turnos: list) -> dict:
    for a, b, p in turnos:
        if a <= t <= b:
            return p
    return min(turnos, key=lambda x: min(abs(t - x[0]), abs(t - x[1])))[2]      # en un hueco: el más cercano


def repartir(piezas: list[dict], turnos: list) -> list[dict]:
    """piezas: [{start, end, text}] (palabras o frases del transcriptor) → [{speaker, text, start, end}].
    Cada pieza va a quien hablaba en su punto medio; las seguidas del mismo hablante se juntan; un turno de una
    sola palabra entre dos del mismo hablante se une a ellos (no se trocea la frase por un error de un instante)."""
    if not piezas or not turnos:
        return []
    out: list[dict] = []
    for w in piezas:
        txt = str(w.get("text", "")).strip()
        if not txt:
            continue
        p = _hablante_en((float(w.get("start", 0)) + float(w.get("end", 0))) / 2, turnos)
        if out and out[-1]["speaker"]["id"] == p["id"]:
            out[-1]["text"] += " " + txt; out[-1]["end"] = float(w.get("end", 0))
        else:
            out.append({"speaker": p, "text": txt, "start": float(w.get("start", 0)), "end": float(w.get("end", 0))})
    i = 1
    while i < len(out) - 1:
        if len(out[i]["text"].split()) == 1 and out[i - 1]["speaker"]["id"] == out[i + 1]["speaker"]["id"]:
            out[i - 1]["text"] += " " + out[i]["text"] + " " + out[i + 1]["text"]; out[i - 1]["end"] = out[i + 1]["end"]
            del out[i:i + 2]
        else:
            i += 1
    for t in out:
        t["text"] = " ".join(t["text"].split()); t["start"] = round(t["start"], 2); t["end"] = round(t["end"], 2)
    return out


def estado() -> dict:
    return {"disponible": disponible(), "modelo": NOMBRE_MODELO if ruta_modelo().is_file() else None,
            "error": _M.get("error"), "sesiones": len(_SES)}


def piezas_uniformes(texto: str, turnos: list) -> list[dict]:
    """Respaldo sin tiempos por palabra (otra nube, o el transcriptor no los dio): las palabras se reparten por igual
    a lo largo del tiempo con voz, en orden. Menos preciso, pero mejor que un solo hablante para todo."""
    pal = texto.split()
    if not pal or not turnos:
        return []
    dur = [max(0.0, b - a) for a, b, _ in turnos]
    total = sum(dur) or 1.0
    out = []
    for i, w in enumerate(pal):
        x, t = (i + 0.5) / len(pal) * total, turnos[-1][1]
        for (a, b, _), d in zip(turnos, dur):
            if x <= d or (a, b) == tuple(turnos[-1][:2]):
                t = a + min(x, d); break
            x -= d
        out.append({"start": t, "end": t, "text": w})
    return out


def wav_tramo(wav_bytes: bytes, a: float, b: float) -> Optional[bytes]:
    """El tramo [a, b] s del WAV, como WAV de 16 kHz (para comparar con las huellas antiguas)."""
    y = leer_wav(wav_bytes)
    if y is None:
        return None
    seg = y[int(a * SR): int(b * SR)]
    if seg.size < SR:
        return None
    import wave
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(seg, -1, 1) * 32767).astype("<i2").tobytes())
    return buf.getvalue()


def separar(diar: Optional[dict], texto: str, palabras: Optional[list]) -> list[dict]:
    """Une lo que dijo (texto y tiempos) con quién lo dijo (turnos) → [{speaker, text, start, end}]."""
    if not diar or not texto or not diar.get("turnos"):
        return []
    turnos = diar["turnos"]
    if diar.get("hablantes", 0) <= 1:
        return [{"speaker": turnos[0][2], "text": texto, "start": turnos[0][0], "end": turnos[-1][1]}]
    piezas = [p for p in (palabras or []) if p.get("text")]
    if not piezas:
        piezas = piezas_uniformes(texto, turnos)
    return repartir(piezas, turnos)
