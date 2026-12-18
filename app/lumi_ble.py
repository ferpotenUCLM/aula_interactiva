# -*- coding: utf-8 -*-
"""
Subtítulos por Bluetooth LE (spec 009) — para cuando no hay ninguna red.

El servidor (en WSL o en Windows) arranca el emisor scripts/ble/emisor_ble.py con el Python de WINDOWS,
que es quien tiene acceso a la radio. El emisor lee los subtítulos de /assistant/live/stream y los
publica como servicio GATT; el móvil se conecta desde ble.html (Web Bluetooth, en el «Archivo de clase»
de GitHub Pages, que funciona sin conexión) o con nRF Connect, y tiene que escribir el PIN de la clase.

Rutas (SOLO desde este equipo):
    GET  /assistant/ble/state     {"state": off|starting|on|error|missing, "clients", "error", "receiver"}
    POST /assistant/ble/toggle    {"on": true|false}
"""
from __future__ import annotations

import atexit
import json
import os
import subprocess
import threading
from collections import deque
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Request
from pydantic import BaseModel

from app.lumi_share import in_wsl, local_only

router = APIRouter(prefix="/ble", tags=["ble"])

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = ROOT / "scripts" / "ble" / "emisor_ble.py"
VENV_PY = ROOT / "scripts" / "ble" / ".venv-win" / "Scripts" / "python.exe"

_B: dict = {"proc": None, "state": "off", "error": None, "code": None, "clients": 0, "connected": 0}
_LOG: deque = deque(maxlen=30)
_LOCK = threading.Lock()


def win_python() -> Optional[str]:
    env = os.getenv("AULA_BLE_PYTHON")
    if env and os.path.exists(env):
        return env
    return str(VENV_PY) if VENV_PY.exists() else None


def win_path(p: Path) -> str:
    """El Python de Windows necesita rutas de Windows aunque lo lance WSL."""
    if not in_wsl():
        return str(p)
    try:
        return subprocess.run(["wslpath", "-w", str(p)], capture_output=True, text=True, timeout=5).stdout.strip() or str(p)
    except (OSError, subprocess.SubprocessError):
        return str(p)


def parse_line(line: str) -> Optional[dict]:
    if not line.startswith("ESTADO "):
        return None
    try:
        return json.loads(line[7:])
    except ValueError:
        return None


def _reader(proc: subprocess.Popen) -> None:
    for line in proc.stdout:                                   # type: ignore[union-attr]
        line = line.strip()
        if not line:
            continue
        _LOG.append(line[-300:])
        st = parse_line(line)
        if st and _B["proc"] is proc:
            _B.update(state=st.get("state", _B["state"]), error=st.get("error"), code=st.get("code"),
                      clients=st.get("clients", _B["clients"]), connected=st.get("connected", _B["connected"]))
    if _B["proc"] is proc:                                     # terminó solo (emisión apagada, error…)
        _B.update(proc=None, clients=0, connected=0,
                  state="error" if _B["state"] == "error" else "off")


def _port() -> int:
    from app.lumi_live import _port as p
    return p()


def start() -> dict:
    with _LOCK:
        if _B["proc"] and _B["proc"].poll() is None:
            return state()
        py = win_python()
        if not py:
            _B.update(state="missing", error=None, code=None)
            return state()
        _LOG.clear()
        try:
            proc = subprocess.Popen([py, win_path(SCRIPT), "--server", f"http://localhost:{_port()}"],
                                    stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.PIPE,
                                    text=True, bufsize=1, encoding="utf-8", errors="replace",
                                    env={**os.environ, "PYTHONIOENCODING": "utf-8", "PYTHONUTF8": "1", "AULA_BLE_PARENT": "1",
                                         "WSLENV": os.environ.get("WSLENV", "") + ":AULA_BLE_PARENT:PYTHONUTF8:PYTHONIOENCODING"})
        except OSError as e:
            _B.update(state="error", error=f"No se pudo arrancar el emisor: {e}", code=None)
            return state()
        _B.update(proc=proc, state="starting", error=None, code=None, clients=0, connected=0)
        threading.Thread(target=_reader, args=(proc,), daemon=True).start()
        return state()


def stop() -> dict:
    with _LOCK:
        proc = _B["proc"]
        _B.update(proc=None, state="off", error=None, code=None, clients=0, connected=0)
        if proc and proc.poll() is None:
            try:
                proc.stdin.close()                             # el emisor sale al cerrarse su entrada
            except Exception:
                pass
            try:
                proc.wait(timeout=4)
            except subprocess.TimeoutExpired:
                proc.terminate()
                try:
                    proc.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    proc.kill()
        return state()


atexit.register(stop)


def state() -> dict:
    return {"state": _B["state"], "error": _B["error"], "code": _B["code"], "clients": _B["clients"],
            "connected": _B["connected"], "installed": bool(win_python()),
            "install_cmd": r"powershell -ExecutionPolicy Bypass -File scripts\ble\instalar_ble.ps1",
            "log": list(_LOG)[-3:]}


class ToggleIn(BaseModel):
    on: bool


@router.get("/state")
def get_state(request: Request) -> dict:
    local_only(request)
    return state()


@router.post("/toggle")
def toggle(body: ToggleIn, request: Request) -> dict:
    local_only(request)
    return start() if body.on else stop()
