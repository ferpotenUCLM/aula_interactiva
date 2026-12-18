# -*- coding: utf-8 -*-
"""
Emisor de subtítulos por Bluetooth LE (spec 009) — se ejecuta en el Python de WINDOWS, no en WSL
(WSL no tiene acceso a la radio Bluetooth). Lo arranca el servidor con el botón «📡 Bluetooth»
de «📲 Compartir», o a mano:

    scripts\\ble\\.venv-win\\Scripts\\python.exe scripts\\ble\\emisor_ble.py --server http://localhost:8000

Qué hace
--------
1. Pide al servidor local el PIN de la emisión en vivo y se suscribe a sus subtítulos (SSE).
2. Publica un servicio GATT propio. Un móvil (Chrome Android con Web Bluetooth, o nRF Connect)
   se conecta, escribe el PIN en la característica PIN y desde ese momento recibe cada subtítulo
   como notificaciones. Sin PIN correcto no recibe nada: la radio llega a cualquiera a ~10 m.

Protocolo (el receptor está en app/lumi_archive.py → ble.html)
--------------------------------------------------------------
Servicio   7a1d0001-7c3b-4b8e-9a51-1c2e3f4a5b6c
  PIN      7a1d0002-…  write          el PIN de 4 cifras en UTF-8 → responde por ESTADO
  SUBS     7a1d0003-…  notify         subtítulos troceados (ver frame())
  INFO     7a1d0004-…  read           {"v":1,"app":"aula","pin":true}
Cada notificación = 1 byte de cabecera + trozo de JSON UTF-8. Cabecera: bit 7 = último trozo,
bits 0-6 = número de mensaje (módulo 128). Mensajes: {"w":quién,"t":texto,"i":id}, {"s":"ok"|"pin"}
(respuesta al PIN), {"e":1} (fin de la emisión).

Salida: una línea «ESTADO {json}» en cada cambio, para que el servidor la muestre en la interfaz.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
import threading
import time
import urllib.request
import uuid
from collections import deque

SERVICE = uuid.UUID("7a1d0001-7c3b-4b8e-9a51-1c2e3f4a5b6c")
CH_PIN = uuid.UUID("7a1d0002-7c3b-4b8e-9a51-1c2e3f4a5b6c")
CH_SUBS = uuid.UUID("7a1d0003-7c3b-4b8e-9a51-1c2e3f4a5b6c")
CH_INFO = uuid.UUID("7a1d0004-7c3b-4b8e-9a51-1c2e3f4a5b6c")
BACKLOG = 12          # subtítulos que recibe quien se conecta a mitad de clase


# ── Protocolo (sin dependencias: lo prueban los tests desde WSL) ─────────────
def frame(msg: dict, seq: int, size: int) -> list[bytes]:
    """Trocea un mensaje JSON en notificaciones de como mucho `size` bytes (cabecera incluida)."""
    data = json.dumps(msg, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    room = max(19, size - 1)
    parts = [data[i:i + room] for i in range(0, len(data), room)] or [b""]
    out = []
    for k, p in enumerate(parts):
        head = (seq & 0x7F) | (0x80 if k == len(parts) - 1 else 0)
        out.append(bytes([head]) + p)
    return out


def unframe(chunks: list[bytes]) -> list[dict]:
    """Lo que hace el receptor (para los tests): junta trozos por número de mensaje."""
    buf: dict[int, bytearray] = {}
    out = []
    for c in chunks:
        seq, last = c[0] & 0x7F, bool(c[0] & 0x80)
        buf.setdefault(seq, bytearray()).extend(c[1:])
        if last:
            out.append(json.loads(bytes(buf.pop(seq)).decode("utf-8")))
    return out


def slim(ev: dict) -> dict:
    if ev.get("type") == "end":
        return {"e": 1}
    return {"w": str(ev.get("who", ""))[:40], "t": str(ev.get("text", ""))[:600], "i": ev.get("id", 0)}


def say(**state) -> None:
    print("ESTADO " + json.dumps(state, ensure_ascii=False), flush=True)


# ── Servidor local: PIN y subtítulos ────────────────────────────────────────
def get_json(url: str) -> dict:
    with urllib.request.urlopen(url, timeout=6) as r:
        return json.loads(r.read().decode("utf-8"))


def sse_thread(server: str, pin: str, loop: asyncio.AbstractEventLoop, q: asyncio.Queue, stop: threading.Event):
    """Lee /assistant/live/stream en un hilo (urllib bloquea) y pasa cada evento al bucle asyncio."""
    while not stop.is_set():
        try:
            req = urllib.request.Request(f"{server}/assistant/live/stream?pin={pin}", headers={"Accept": "text/event-stream"})
            with urllib.request.urlopen(req, timeout=40) as r:
                for raw in r:
                    if stop.is_set():
                        return
                    line = raw.decode("utf-8", "replace").strip()
                    if line.startswith("data:"):
                        try:
                            ev = json.loads(line[5:].strip())
                        except ValueError:
                            continue
                        loop.call_soon_threadsafe(q.put_nowait, ev)
                        if ev.get("type") == "end":
                            return
        except Exception:
            time.sleep(3)


# ── GATT con la API de Windows (pywinrt) ────────────────────────────────────
async def run(server: str) -> int:
    try:
        from winrt.windows.devices.bluetooth import BluetoothAdapter
        from winrt.windows.devices.bluetooth.genericattributeprofile import (
            GattCharacteristicProperties as P, GattLocalCharacteristicParameters, GattProtectionLevel,
            GattServiceProvider, GattServiceProviderAdvertisingParameters)
        from winrt.windows.storage.streams import DataReader, DataWriter
    except ImportError as e:
        say(state="error", error=f"Faltan los paquetes winrt en el Python de Windows ({e}). Ejecuta scripts\\ble\\instalar_ble.ps1")
        return 2

    adapter = await BluetoothAdapter.get_default_async()
    if not adapter or not adapter.is_peripheral_role_supported:
        say(state="error", error="Este PC no tiene Bluetooth o su adaptador no puede emitir (modo periférico).")
        return 3
    try:
        radio = await adapter.get_radio_async()
        if radio is not None and int(radio.state) != 1:      # RadioState.ON
            say(state="error", code="radio_off", error="El Bluetooth del PC está apagado: actívalo en Configuración › Bluetooth y vuelve a pulsar.")
            return 3
    except Exception:
        pass                                                 # sin paquete Radios: lo dirá create_async
    try:
        info = get_json(f"{server}/assistant/live/info")
    except Exception as e:
        say(state="error", error=f"No llego al servidor {server}: {e}")
        return 4
    if not info.get("enabled"):
        say(state="error", error="La emisión «En vivo» está apagada: actívala primero.")
        return 5
    pin = str(info["pin"])

    def buf(data: bytes):
        w = DataWriter()
        w.write_bytes(list(data))
        return w.detach_buffer()

    def unbuf(b) -> bytes:
        r = DataReader.from_buffer(b)
        return bytes(r.read_bytes(b.length)) if b.length else b""

    made = await GattServiceProvider.create_async(SERVICE)
    if made.error != 0:
        why = {1: "la radio Bluetooth no está disponible (¿apagada?)", 2: "recurso ocupado", 5: "no hay permiso",
               3: "el dispositivo no responde"}.get(int(made.error), f"error {made.error}")
        say(state="error", code="gatt", error=f"Windows no deja crear el servicio Bluetooth: {why}.")
        return 6
    provider = made.service_provider

    async def charac(cid, props, desc):
        p = GattLocalCharacteristicParameters()
        p.characteristic_properties = props
        p.read_protection_level = GattProtectionLevel.PLAIN
        p.write_protection_level = GattProtectionLevel.PLAIN
        p.user_description = desc
        r = await provider.service.create_characteristic_async(cid, p)
        if r.error != 0:
            raise RuntimeError(f"característica {desc}: error {r.error}")
        return r.characteristic

    ch_pin = await charac(CH_PIN, P.WRITE | P.WRITE_WITHOUT_RESPONSE, "PIN de la clase")
    ch_subs = await charac(CH_SUBS, P.NOTIFY | P.READ, "Subtitulos")
    ch_info = await charac(CH_INFO, P.READ, "Aula Inclusiva")

    loop = asyncio.get_running_loop()
    authed: set[str] = set()                    # device_id de quien ya dio el PIN bueno
    tries: dict[str, list[float]] = {}
    recent: deque = deque(maxlen=BACKLOG)
    seq = [0]
    send_lock = asyncio.Lock()

    def dev(session) -> str:
        try:
            return session.device_id.id
        except Exception:
            return "?"

    def clients():
        return [c for c in ch_subs.subscribed_clients if dev(c.session) in authed]

    async def send(msg: dict, targets) -> None:
        async with send_lock:
            seq[0] = (seq[0] + 1) & 0x7F
            for c in list(targets):
                size = max(20, min(int(getattr(c, "max_notification_size", 20) or 20), 512))
                for part in frame(msg, seq[0], size):
                    try:
                        await ch_subs.notify_value_for_subscribed_client_async(buf(part), c)
                    except Exception:
                        break

    def status():
        say(state="on", clients=len(clients()), connected=len(ch_subs.subscribed_clients))

    async def on_pin(args):
        deferral = args.get_deferral()
        try:
            req = await args.get_request_async()
            did = dev(req.session)
            now = time.monotonic()
            t = [x for x in tries.get(did, []) if now - x < 300]
            tries[did] = t
            got = unbuf(req.value).decode("utf-8", "replace").strip()
            if req.option == 1:                 # GattWriteOption.WRITE_WITH_RESPONSE
                req.respond()
            ok = len(t) < 8 and got == pin
            if ok:
                authed.add(did)
            else:
                t.append(now)
            targets = [c for c in ch_subs.subscribed_clients if dev(c.session) == did]
            await send({"s": "ok" if ok else "pin"}, targets)
            if ok:
                for m in list(recent):
                    await send(m, targets)
            status()
        finally:
            deferral.complete()

    async def on_read(args, payload: bytes):
        deferral = args.get_deferral()
        try:
            req = await args.get_request_async()
            req.respond_with_value(buf(payload))
        finally:
            deferral.complete()

    info_bytes = json.dumps({"v": 1, "app": "aula", "pin": True}).encode()
    ch_pin.add_write_requested(lambda s, a: asyncio.run_coroutine_threadsafe(on_pin(a), loop))
    ch_info.add_read_requested(lambda s, a: asyncio.run_coroutine_threadsafe(on_read(a, info_bytes), loop))
    ch_subs.add_read_requested(lambda s, a: asyncio.run_coroutine_threadsafe(on_read(a, b'{"s":"pin"}'), loop))
    ch_subs.add_subscribed_clients_changed(lambda s, a: loop.call_soon_threadsafe(status))

    adv = GattServiceProviderAdvertisingParameters()
    adv.is_connectable = True
    adv.is_discoverable = True
    provider.start_advertising_with_parameters(adv)

    q: asyncio.Queue = asyncio.Queue()
    stop = threading.Event()
    threading.Thread(target=sse_thread, args=(server, pin, loop, q, stop), daemon=True).start()

    def watch_parent():
        """El servidor nos cierra la entrada estándar al pulsar «apagar» o al terminar: salimos."""
        try:
            while sys.stdin.readline():
                pass
        except Exception:
            pass
        loop.call_soon_threadsafe(q.put_nowait, {"type": "end"})

    def watch_live():
        """Si la emisión se apaga o el servidor desaparece, dejamos de anunciar la radio."""
        misses = 0
        while not stop.is_set():
            time.sleep(10)
            try:
                misses = 0 if get_json(f"{server}/assistant/live/info").get("enabled") else misses + 3
            except Exception:
                misses += 1
            if misses >= 3:
                loop.call_soon_threadsafe(q.put_nowait, {"type": "end"})
                return

    if os.getenv("AULA_BLE_PARENT") == "1":                 # lanzado por el servidor con la entrada en tubería
        threading.Thread(target=watch_parent, daemon=True).start()
    threading.Thread(target=watch_live, daemon=True).start()
    status()
    try:
        while True:
            ev = await q.get()
            if ev.get("type") and ev.get("type") != "end":
                continue                                     # avisos de quiz/examen: no son subtítulos
            m = slim(ev)
            if "e" not in m:
                recent.append(m)
            await send(m, clients())
            if "e" in m:
                break
    finally:
        stop.set()
        try:
            provider.stop_advertising()
        except Exception:
            pass
        say(state="off")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description="Subtítulos de Aula Inclusiva por Bluetooth LE")
    ap.add_argument("--server", default="http://localhost:8000")
    a = ap.parse_args()
    if sys.platform != "win32":
        say(state="error", error="El emisor Bluetooth tiene que ejecutarse con el Python de Windows.")
        return 1
    try:
        return asyncio.run(run(a.server.rstrip("/")))
    except KeyboardInterrupt:
        say(state="off")
        return 0
    except Exception as e:                       # cualquier fallo de la radio, visible en la interfaz
        say(state="error", error=f"{type(e).__name__}: {e}")
        return 9


if __name__ == "__main__":
    sys.exit(main())
