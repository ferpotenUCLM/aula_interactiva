# -*- coding: utf-8 -*-
"""
Compartir la clase (spec 008) — tres formas gratuitas de llevar los subtítulos a los móviles:

  1. Red del centro: QR con la dirección de este PC en la wifi.
  2. Wifi propio del PC: la «Zona con cobertura inalámbrica móvil» de Windows; QR para unirse a esa wifi
     y QR para abrir los subtítulos (el PC queda en 192.168.137.1).
  3. Internet: túnel rápido de Cloudflare (gratis, sin cuenta): https://….trycloudflare.com

Rutas (todas SOLO desde este equipo):
    GET  /assistant/share/info        direcciones, diagnóstico WSL, estado del túnel
    GET  /assistant/share/qr.svg      QR en SVG generado aquí (segno), sin servicios externos
    POST /assistant/share/tunnel      {"on": true|false} abre o cierra el túnel

Seguridad: desde fuera de este equipo (otra máquina de la red o el túnel) SOLO se sirve la vista del
alumno (/assistant/live y lo que necesita). El resto de la app —registros, voces, analíticas, estudio—
responde 403. AULA_LAN_FULL=1 devuelve el acceso completo a la red local (nunca a internet).
"""
from __future__ import annotations

import atexit
import glob
import io
import ipaddress
import os
import re
import shutil
import subprocess
import threading
from collections import deque
from typing import Optional

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import HTMLResponse, RedirectResponse, Response
from pydantic import BaseModel

router = APIRouter(prefix="/share", tags=["share"])

LOCAL = {"127.0.0.1", "::1", "localhost", "testclient"}
TUNNEL_HEADERS = ("cf-connecting-ip", "cf-ray", "cdn-loop")
# Lo único que ve quien llega desde fuera: la pantalla de subtítulos y lo que necesita para funcionar.
PUBLIC_PATHS = {"/assistant/live", "/assistant/live/backlog", "/assistant/live/stream",
                "/alumno.webmanifest", "/alumno-sw.js", "/aula-icon.svg", "/favicon.ico",
                "/alumno-ble", "/alumno-aula.js", "/alumno-aula.css",
                # spec 010: participación del alumno (todas piden el PIN de la emisión)
                "/assistant/live/aula", "/assistant/live/exam", "/assistant/live/missed",
                "/alumno-malla.js", "/assistant/live/buscador",            # specs 056 y 057 (el buscador pide el PIN)
                # spec 059: el holograma del profesor, si lo enciende (todo menos el programa pide el PIN)
                "/lab/rostro.js", "/lab/holo.js", "/assistant/live/holo/estado", "/assistant/live/holo/cara", "/assistant/live/holo/flujo",
                # spec 060: las fotos del escaneo desde el móvil (piden la clave de un solo uso del QR)
                "/escaner", "/lab/escaner-movil.js", "/assistant/lab/escaner/pasos"}
# spec 010: lo que el alumno ENVÍA (quiz, dudas, preguntas, exámenes). Todas piden el PIN de la emisión.
PUBLIC_POST = {"/assistant/live/aula/join", "/assistant/live/aula/answer", "/assistant/live/signal",
               "/assistant/live/ask", "/assistant/live/exam/check", "/assistant/live/exam/submit",
               "/assistant/live/poll/vote", "/assistant/live/learn",                       # spec 011: encuestas
               "/assistant/live/malla/entrar", "/assistant/live/malla/senal", "/assistant/live/buscar",
               "/assistant/lab/escaner/hola", "/assistant/lab/escaner/sube"}               # spec 060: el móvil que escanea (con la clave del QR)
HOTSPOT_PREFIX = "192.168.137."          # dirección fija de la zona con cobertura de Windows


# ── Quién llama ───────────────────────────────────────────────────────────────
def public_port() -> int:
    """Puerto público: escucha solo en 127.0.0.1 y todo lo que entra por él es externo (spec 008 R11)."""
    try:
        from app.config import PORT
        base = int(PORT)
    except Exception:
        base = 8000
    return int(os.getenv("AULA_PUBLIC_PORT", str(base + 1)))


def hotspot_port() -> int:
    """Puerto de la wifi propia del PC. Con WSL en modo mirrored, Windows no puede reenviar el 8000
    (lo reserva WSL), así que la zona con cobertura usa otro puerto (netsh portproxy -> puerto público)."""
    return int(os.getenv("AULA_HOTSPOT_PORT", "8080" if in_wsl() else str(_port())))


def via_public_port(request: Request) -> bool:
    """Llegó por el puerto público (reenvío de la wifi del PC o túnel), aunque la IP sea 127.0.0.1."""
    server = (getattr(request, "scope", None) or {}).get("server") or (None, None)
    return server[1] == public_port()


def via_tunnel(request: Request) -> bool:
    """Cloudflare añade estas cabeceras en su borde; quien llega por el túnel no puede quitarlas."""
    headers = getattr(request, "headers", None) or {}
    return any(h in headers for h in TUNNEL_HEADERS) or via_public_port(request)


def is_remote(request: Request) -> bool:
    host = request.client.host if request.client else ""
    return via_tunnel(request) or host not in LOCAL


def client_key(request: Request) -> str:
    """Quién intenta el PIN. Por el reenvío de la wifi del PC todos llegan como 127.0.0.1: se agrupan."""
    cf = request.headers.get("cf-connecting-ip")
    if cf:
        return cf
    if via_public_port(request):
        return "wifi-pc"
    return request.client.host if request.client else "?"


def local_only(request: Request) -> None:
    if is_remote(request):
        raise HTTPException(403, "Solo desde este equipo")


_DENY = """<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Aula Inclusiva</title><body style="font:1.1rem/1.6 system-ui;max-width:32rem;margin:3rem auto;padding:0 1rem">
<h1>🔒 Solo el profesor</h1><p>Desde este dispositivo solo están disponibles los subtítulos en directo.</p>
<p><a href="/assistant/live">Abrir los subtítulos</a></p></body></html>"""


def install_guard(app) -> None:
    """Desde fuera de este equipo solo se sirve la vista del alumno (spec 008 R5)."""
    @app.middleware("http")
    async def _guard(request: Request, call_next):
        if is_remote(request):
            lan_full = os.getenv("AULA_LAN_FULL", "0") == "1" and not via_tunnel(request)
            if not lan_full:
                path = request.url.path.rstrip("/") or "/"
                if path in ("/", "/alumno"):                     # el QR puede apuntar a la raíz
                    q = request.url.query
                    return RedirectResponse("/assistant/live" + (f"?{q}" if q else ""), status_code=307)
                ok = (path in PUBLIC_PATHS and request.method in ("GET", "HEAD")) or                      (path in PUBLIC_POST and request.method == "POST")
                if not ok:
                    return HTMLResponse(_DENY, status_code=403)
        return await call_next(request)


# ── Red ───────────────────────────────────────────────────────────────────────
def in_wsl() -> bool:
    try:
        with open("/proc/version", encoding="utf-8") as f:
            return "microsoft" in f.read().lower()
    except OSError:
        return False


def _all_ipv4() -> list[tuple[str, str]]:
    """(ip, interfaz) de este equipo. Sin enviar nada a la red."""
    out: list[tuple[str, str]] = []
    if shutil.which("ip"):
        try:
            txt = subprocess.run(["ip", "-4", "-o", "addr", "show"], capture_output=True,
                                 text=True, timeout=3).stdout
            for line in txt.splitlines():
                m = re.search(r"^\d+:\s+(\S+)\s+inet\s+([\d.]+)/", line)
                if m and m.group(1) != "lo":                  # lo: direcciones internas (p. ej. DNS de WSL)
                    out.append((m.group(2), m.group(1)))
        except (OSError, subprocess.SubprocessError):
            pass
    from app.lumi_live import _lan_ips
    seen = {ip for ip, _ in out}
    first = _lan_ips()
    for ip in first:
        if ip not in seen:
            out.append((ip, ""))
    # la IP con la que sale a la red va primero
    order = {ip: i for i, ip in enumerate(first)}
    out = [o for o in out if not o[0].startswith("127.")]
    out.sort(key=lambda o: order.get(o[0], 99))
    return out


def classify(ip: str) -> str:
    try:
        a = ipaddress.ip_address(ip)
    except ValueError:
        return "otro"
    if ip.startswith(HOTSPOT_PREFIX):
        return "hotspot"
    if a.is_loopback or a.is_link_local or ip.startswith("192.168.56."):   # 192.168.56.x: VirtualBox
        return "otro"
    if a in ipaddress.ip_network("172.16.0.0/12"):                         # redes virtuales (WSL, Hyper-V, Docker)
        return "virtual"
    return "lan" if a.is_private else "otro"


def addresses() -> list[dict]:
    res = []
    for ip, iface in _all_ipv4():
        kind = classify(ip)
        if kind in ("lan", "hotspot"):
            res.append({"ip": ip, "kind": kind, "iface": iface})
    return res


# ── QR ────────────────────────────────────────────────────────────────────────
def qr_svg(text: str, dark: str = "#0b1020") -> str:
    try:
        import segno
    except ImportError as e:                                   # pragma: no cover
        raise HTTPException(503, "Falta la librería «segno» (pip install segno)") from e
    buf = io.BytesIO()
    segno.make(text, error="m", micro=False).save(buf, kind="svg", scale=8, border=2, dark=dark,
                                                light="#ffffff", xmldecl=False, svgclass=None,
                                                lineclass=None)
    return buf.getvalue().decode("utf-8")


# ── Túnel de Cloudflare (gratuito, sin cuenta) ────────────────────────────────
_URL_RE = re.compile(r"https://[a-z0-9-]+\.trycloudflare\.com")
_T: dict = {"proc": None, "url": None, "state": "off", "error": None, "bin": None}
_T_LOG: deque = deque(maxlen=40)
_T_LOCK = threading.Lock()


def find_cloudflared() -> Optional[str]:
    env = os.getenv("AULA_CLOUDFLARED")
    if env and os.path.exists(env):
        return env
    for name in ("cloudflared", "cloudflared.exe"):
        p = shutil.which(name)
        if p:
            return p
    pats = [r"C:\Program Files (x86)\cloudflared\cloudflared.exe", r"C:\Program Files\cloudflared\cloudflared.exe",
            "/mnt/c/Program Files (x86)/cloudflared/cloudflared.exe", "/mnt/c/Program Files/cloudflared/cloudflared.exe",
            "/mnt/c/Users/*/AppData/Local/Microsoft/WinGet/Links/cloudflared.exe",
            "/mnt/c/Users/*/AppData/Local/Microsoft/WinGet/Packages/Cloudflare.cloudflared*/cloudflared*.exe"]
    for pat in pats:
        hits = glob.glob(pat)
        if hits:
            return hits[0]
    return None


def _port() -> int:
    from app.lumi_live import _port as p
    return p()


def _reader(proc: subprocess.Popen) -> None:
    for line in proc.stdout:                                   # type: ignore[union-attr]
        line = line.strip()
        if not line:
            continue
        _T_LOG.append(line[-300:])
        m = _URL_RE.search(line)
        if m and _T["proc"] is proc and not _T["url"]:
            _T["url"] = m.group(0)
            _T["state"] = "on"
    if _T["proc"] is proc:                                     # el proceso terminó solo
        _T.update(proc=None, url=None, state="error" if _T["state"] != "off" else "off",
                  error="El túnel se ha cerrado. " + (_T_LOG[-1] if _T_LOG else ""))


def tunnel_start() -> dict:
    with _T_LOCK:
        if _T["proc"] and _T["proc"].poll() is None:
            return tunnel_state()
        exe = find_cloudflared()
        if not exe:
            _T.update(state="missing", error=None, url=None)
            return tunnel_state()
        _T_LOG.clear()
        try:
            # Por el puerto público si está activo: así el túnel es «externo» aunque faltaran las cabeceras Cf-*
            port = public_port() if os.getenv("AULA_PUBLIC_PORT_ACTIVE") == "1" else _port()
            proc = subprocess.Popen([exe, "tunnel", "--no-autoupdate", "--url", f"http://localhost:{port}"],
                                    stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
                                    text=True, bufsize=1, encoding="utf-8", errors="replace")
        except OSError as e:
            _T.update(state="error", error=f"No se pudo arrancar cloudflared: {e}", url=None)
            return tunnel_state()
        _T.update(proc=proc, url=None, state="starting", error=None, bin=exe)
        threading.Thread(target=_reader, args=(proc,), daemon=True).start()
        return tunnel_state()


def tunnel_stop() -> dict:
    with _T_LOCK:
        proc = _T["proc"]
        _T.update(proc=None, url=None, state="off", error=None)
        if proc and proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=4)
            except subprocess.TimeoutExpired:
                proc.kill()
        return tunnel_state()


atexit.register(tunnel_stop)


def tunnel_state() -> dict:
    exe = _T["bin"] or find_cloudflared()
    return {"state": _T["state"], "url": _T["url"], "error": _T["error"], "installed": bool(exe),
            "install_hint": "winget install --id Cloudflare.cloudflared"}


# ── Rutas ─────────────────────────────────────────────────────────────────────
@router.get("/info")
def info(request: Request) -> dict:
    local_only(request)
    from app.lumi_live import _info as live_info
    addrs = addresses()
    wsl = in_wsl()
    return {"port": _port(), "hotspot_port": hotspot_port(), "wsl": wsl, "addresses": addrs,
            # WSL2 en modo NAT: los móviles no llegan al servidor (hace falta el modo «mirrored»)
            "nat_blocked": wsl and not addrs,
            "hotspot_on": any(a["kind"] == "hotspot" for a in addrs),
            "live": live_info(), "tunnel": tunnel_state()}


@router.get("/qr.svg")
def qr(request: Request, text: str = Query(..., min_length=1, max_length=600)) -> Response:
    local_only(request)
    return Response(qr_svg(text), media_type="image/svg+xml", headers={"Cache-Control": "no-store"})


class TunnelIn(BaseModel):
    on: bool


@router.post("/tunnel")
def tunnel(body: TunnelIn, request: Request) -> dict:
    local_only(request)
    return tunnel_start() if body.on else tunnel_stop()
