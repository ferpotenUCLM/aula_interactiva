"""Benchmark de las capas de voz (spec 050): cuánto tarda cada respaldo con el mismo audio.

Uso (con el .venv de esta carpeta):
    .venv/bin/python scripts/bench_voz.py ruta/al/audio.wav [--groq] [--veces 3]

- El WAV debe ser mono de 16 bits (cualquier frecuencia).
- Sin --groq no se llama a la nube (no gasta cupo). Con --groq, una petición por modelo y vuelta.
- Mide: Whisper local (calidad de clase y rápida), Vosk, huella CAM++ y diarización completa.
"""
from __future__ import annotations

import argparse
import asyncio
import statistics
import sys
import time
import wave
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ))


def _medir(fn, veces: int) -> tuple[float, object]:
    fn()                                            # la primera carga el modelo: no cuenta
    ts, out = [], None
    for _ in range(veces):
        t0 = time.perf_counter()
        out = fn()
        ts.append(time.perf_counter() - t0)
    return statistics.median(ts), out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("wav")
    ap.add_argument("--groq", action="store_true")
    ap.add_argument("--veces", type=int, default=3)
    a = ap.parse_args()
    datos = Path(a.wav).read_bytes()
    with wave.open(a.wav, "rb") as w:
        dur = w.getnframes() / w.getframerate()
    from app import lumi_hablantes, lumi_offline
    print(f"Audio: {dur:.1f} s · Python {sys.version.split()[0]} · {sys.prefix}")
    filas = []
    listo = lumi_offline.status()["ready"]
    if listo["stt"]:
        filas.append(("Whisper local (clase, haz 2)", *_medir(lambda: lumi_offline.transcribe(datos), a.veces)))
        filas.append(("Whisper local (rápido, haz 1)", *_medir(lambda: lumi_offline.transcribe(datos, beam_size=1), a.veces)))
    if listo["cmd"]:
        filas.append(("Vosk", *_medir(lambda: lumi_offline.stt_short_conf(datos)[0], a.veces)))
    if lumi_hablantes.disponible():
        filas.append(("Huella CAM++ del audio", *_medir(lambda: len(lumi_hablantes.huella_wav(datos) or []), a.veces)))
        filas.append(("Diarización completa", *_medir(
            lambda: (lumi_hablantes.diarizar(datos, "bench", []) or {}).get("hablantes"), a.veces)))
    if a.groq:
        from app import ai_clients as ai
        for m in list(ai.GROQ_STT_MODELS):
            ai.GROQ_STT_MODELS = [m]                 # un modelo cada vez, sin saltar al siguiente
            try:
                filas.append((f"Groq {m}", *_medir(lambda: asyncio.run(ai.groq_transcribe(datos, "a.wav")), 1)))
            except Exception as e:
                filas.append((f"Groq {m}", float("nan"), f"error: {e}"[:60]))
    print(f"\n| Capa | Tiempo | × tiempo real | Resultado |\n|---|---:|---:|---|")
    for nombre, t, out in filas:
        print(f"| {nombre} | {t * 1000:.0f} ms | {t / dur:.2f} | {str(out)[:60]} |")


if __name__ == "__main__":
    main()
