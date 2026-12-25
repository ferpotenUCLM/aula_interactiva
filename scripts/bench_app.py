"""Benchmark de la app entera: arranque, páginas, listas, búsqueda y memoria.

Uso (con el .venv de esta carpeta):
    .venv/bin/python scripts/bench_app.py [--datos aula_data] [--puerto 8055] [--veces 7]

Levanta un servidor propio en otro puerto, con una COPIA temporal de los datos (se borra al acabar), así que no toca las clases
guardadas ni molesta a la app si está abierta. No llama a la nube. Con `--datos nada` mide una instalación recién hecha.
"""
from __future__ import annotations

import argparse
import gzip
import json
import os
import shutil
import sqlite3
import statistics
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
RUTAS = [("Página principal", "/"), ("Paquete de scripts", "/paquete.js"), ("Lista de cursos", "/assistant/cursos"), ("Zona de estudio", "/assistant/study/state"),
         ("Analytics", "/assistant/analytics/data"), ("Crónica del curso", "/assistant/cronica/linea"), ("Mapa de la crónica", "/assistant/cronica/mapa"), ("Buscar en las clases", "/assistant/cronica/buscar?q=red"),
         ("Página del laboratorio", "/laboratorio"), ("Página de tu cara", "/rostro")]


def _copia(origen: Path, d: Path) -> None:
    """La base de datos se copia con la función de SQLite: vale aunque la app la esté usando."""
    if (origen / "lumi.db").exists():
        a, b = sqlite3.connect(f"file:{origen / 'lumi.db'}?mode=ro", uri=True), sqlite3.connect(d / "lumi.db")
        a.backup(b)
        a.close()
        b.close()
    for f in origen.glob("*.json"):
        shutil.copy2(f, d)
    if (origen / "modelos").is_dir():
        (d / "modelos").symlink_to((origen / "modelos").resolve())


def _pide(u: str, datos: bytes | None = None) -> tuple[float, bytes]:
    q = urllib.request.Request(u, data=datos, headers={"Accept-Encoding": "gzip", "Content-Type": "application/json"})
    t = time.perf_counter()
    with urllib.request.urlopen(q, timeout=60) as r:
        b = r.read()
    return time.perf_counter() - t, b


def _abre(b: bytes) -> bytes:
    return gzip.decompress(b) if b[:2] == b"\x1f\x8b" else b


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--datos", default="aula_data")
    ap.add_argument("--puerto", type=int, default=8055)
    ap.add_argument("--veces", type=int, default=7)
    ap.add_argument("--espera", type=float, default=20, help="segundos entre el arranque y la primera visita")
    a = ap.parse_args()
    d, u = Path(tempfile.mkdtemp(prefix="bench_aula_")), f"http://127.0.0.1:{a.puerto}"
    if a.datos != "nada":
        _copia(RAIZ / a.datos, d)
    env = {**os.environ, "AULA_DATA_DIR": str(d), "AULA_HOST": "127.0.0.1", "AULA_PORT": str(a.puerto), "GROQ_API_KEY": "sin-clave", "MISTRAL_API_KEY": ""}
    t0, filas = time.perf_counter(), []
    p = subprocess.Popen([sys.executable, "aula_inclusiva_pro.py"], cwd=RAIZ, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        while True:
            try:
                _pide(u + "/")
                break
            except OSError:
                if p.poll() is not None or time.perf_counter() - t0 > 90:
                    raise SystemExit("El servidor no arranca")
                time.sleep(0.05)
        arranque = time.perf_counter() - t0
        while time.perf_counter() - t0 < arranque + a.espera:      # lo que tarda en precalentarse; nadie abre la Crónica en el primer segundo
            time.sleep(0.2)
        for nombre, ruta in RUTAS:
            t1, b = _pide(u + ruta)
            ts = [_pide(u + ruta)[0] for _ in range(a.veces)]
            filas.append((nombre, t1 * 1000, statistics.median(ts) * 1000, len(_abre(b)) / 1024, len(b) / 1024))
        medir = json.loads(_abre(_pide(u + "/assistant/lab/medir", b"{}")[1]))
        r = json.loads(_abre(_pide(u + "/assistant/lab/rendimiento")[1]))
    finally:
        p.terminate()
        p.wait(10)
        m = d / "modelos"
        if m.is_symlink():
            m.unlink()
        shutil.rmtree(d, ignore_errors=True)
    print(f"Arranque hasta la primera página: {arranque:.1f} s · memoria del servidor: {r['memoria_mb']} MB · fragmentos de clase: {medir['fragmentos']}\n")
    print("| Medida | Primera vez | Después (mediana) | Tamaño | Por la red |\n|---|---:|---:|---:|---:|")
    for n, t1, t, kb, red in filas:
        print(f"| {n} | {t1:.0f} ms | {t:.0f} ms | {kb:.0f} KB | {red:.0f} KB |")
    if medir["ms"]:
        print(f"| Buscar la prueba de una frase | {medir['ms'][0]:.0f} ms | {statistics.median(medir['ms']):.0f} ms | | |")


if __name__ == "__main__":
    main()
