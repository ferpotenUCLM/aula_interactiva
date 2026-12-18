# -*- coding: utf-8 -*-
"""
El gestor de minicerebros de Lumi (spec 044), dentro del chat.

Trae cinco de serie (gemma4 e2b, qwen3.5 0.8b, granite4.2 3b, lfm2.5-thinking 1.2b y qwen3 1.7b) y deja IMPORTAR
cualquier otro modelo de Ollama: uno que ya tengas instalado o uno nuevo escribiendo su nombre de ollama.com
(se comprueba en el registro público de Ollama antes de añadirlo). La lista propia se guarda en aula_data/cerebros.json.
Quitar uno de la lista no borra nada del disco.

Cada uno se baja SOLO cuando la persona lo pide (ventana con tamaño, licencia y botón) y de una de dos formas:
  * con Ollama, si está abierto en este ordenador (Ollama comprueba cada trozo), o
  * sin Ollama: el archivo .gguf del registro público de Ollama, comprobando su huella SHA-256, y se ejecuta con el
    motor integrado de la app (llama.cpp, el mismo de spec 040b). Solo para los modelos que ese motor sabe cargar.

En el mundo de Lumi, cada cerebro es un libro de la Biblioteca de los Sueños que Michi trae en la boca.

Rutas:
  GET  /assistant/lumi/catalogo            → [{id, titulo, apodo, mb, ollama, integrado, instalando, progreso, error…}]
  POST /assistant/lumi/catalogo/instalar   → {"id": "...", "acepto": true}
  POST /assistant/lumi/catalogo/importar   → {"nombre": "phi4-mini"}: lo añade a tu lista (no descarga nada)
  POST /assistant/lumi/catalogo/quitar     → {"id": "..."}: lo quita de tu lista (solo los importados)
"""
from __future__ import annotations

import asyncio
import hashlib
import json
import os
import re
import threading
from pathlib import Path

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter(prefix="/lumi", tags=["lumi-catalogo"])

APACHE = "https://www.apache.org/licenses/LICENSE-2.0"

# integrable: el motor integrado (llama-cpp-python 0.3.38) sabe cargarlo; comprobado a mano el 2026-12-15.
# gguf: (huella, tamaño[, url]) del archivo para la app. Sin url, el del registro de Ollama. LFM lleva el oficial de
# Liquid en Hugging Face, porque el de Ollama no lo carga este motor.
CATALOGO: list[dict] = [
    {"id": "gemma4:e2b-it-qat", "titulo": "Gemma 4 E2B", "apodo": "el libro de los ojos", "mb": 4337,
     "que": "Rápido y listo; además sabe mirar fotos y oír audio (con Ollama).", "licencia": APACHE, "lic": "Apache 2.0",
     "gguf": ("sha256:3646b4c147cd235a44d91df1546d3b7d8e29b547dbe4e1f80856419aa455e6fd", 3349514112), "integrable": True},
    {"id": "qwen3.5:0.8b", "titulo": "Qwen 3.5 0.8B", "apodo": "la chispa", "mb": 1322,
     "que": "Muy ligero y veloz; para preguntas cortas.", "licencia": APACHE, "lic": "Apache 2.0",
     "gguf": ("sha256:889ea3b9143cdc32146c7d530ce5f3d452ec18069086f6f4167ce9ae72a9691f", 811843520), "integrable": True},
    {"id": "granite4.2:3b", "titulo": "Granite 4.2 3B", "apodo": "la roca que razona", "mb": 2244,
     "que": "Buen razonador (mates, lógica); mejor en inglés que en español.", "licencia": APACHE, "lic": "Apache 2.0",
     "gguf": ("sha256:20e436143017578687f7f848225cc6c6038126c84149192229c7dff6e4e0f427", 2244012160), "integrable": True},
    {"id": "lfm2.5-thinking:1.2b", "titulo": "LFM 2.5 1.2B Thinking", "apodo": "el que piensa despacito", "mb": 731,
     "que": "Pequeño pero piensa antes de contestar: el mejor razonador de menos de 1 GB. Algo más lento.",
     "licencia": "https://www.liquid.ai/lfm-license", "lic": "LFM Open License (gratis salvo empresas de más de 10 M$)",
     "gguf": ("sha256:4a1e1824f71091f368137b6966094461019f6af3a5aadd96033bee59fc9eaeea", 730899072,
              "https://huggingface.co/LiquidAI/LFM2.5-1.2B-Thinking-GGUF/resolve/main/LFM2.5-1.2B-Thinking-Q4_K_M.gguf"), "integrable": True},
    {"id": "qwen3:1.7b", "titulo": "Qwen 3 1.7B", "apodo": "el libro de bolsillo", "mb": 1360,
     "que": "Equilibrado y fiable para preguntas generales en español.", "licencia": APACHE, "lic": "Apache 2.0",
     "gguf": ("sha256:3d0b790534fe4b79525fc3692950408dca41171676ed7e21db57af5c65ef6ab6", 1359279776), "integrable": True},
]
_ILOCK = threading.Lock()
NOMBRE_OK = re.compile(r"^(?:[a-z0-9][a-z0-9._-]{0,40}/)?[a-z0-9][a-z0-9._-]{0,60}(?::[a-z0-9][a-z0-9._-]{0,60})?$")


def _fichero() -> Path:
    return Path(os.getenv("AULA_DATA_DIR", "aula_data")) / "cerebros.json"


def importados() -> list[dict]:
    try:
        d = json.loads(_fichero().read_text(encoding="utf-8"))
        return [m for m in d if isinstance(m, dict) and NOMBRE_OK.match(str(m.get("id", "")))]
    except (OSError, ValueError):
        return []


def _guardar(lista: list[dict]) -> None:
    p = _fichero()
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(lista, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, p)


def todos() -> list[dict]:
    """Los de serie y luego los que importaste."""
    de_serie = {m["id"] for m in CATALOGO}
    return CATALOGO + [m for m in importados() if m["id"] not in de_serie]


def _por_id(i: str) -> dict | None:
    return next((m for m in todos() if m["id"] == i), None)
_E: dict[str, dict] = {}                                   # id → {instalando, progreso, error, via}


def _est(i: str) -> dict:
    return _E.setdefault(i, {"instalando": False, "progreso": 0.0, "error": None, "via": None})


def carpeta(i: str) -> Path:
    return Path(os.getenv("AULA_DATA_DIR", "aula_data")) / "modelos" / i.replace(":", "_").replace("/", "_")


def ruta_gguf(i: str) -> Path:
    return carpeta(i) / "modelo.gguf"


def integrado_ok(i: str) -> bool:
    m = _por_id(i)
    p = ruta_gguf(i)
    return bool(m and m.get("gguf")) and p.is_file() and p.stat().st_size == m["gguf"][1]


def _en(i: str, en_ollama: set[str]) -> bool:
    return i in en_ollama or f"{i}:latest" in en_ollama or (i.endswith(":latest") and i[:-7] in en_ollama)


def estado(en_ollama: set[str] | None = None) -> list[dict]:
    en_ollama = en_ollama or set()
    de_serie = {m["id"] for m in CATALOGO}
    return [{k: m.get(k) for k in ("id", "titulo", "apodo", "mb", "que", "licencia", "lic", "integrable")}
            | {"ollama": _en(m["id"], en_ollama), "integrado": integrado_ok(m["id"]), "importado": m["id"] not in de_serie,
               **_est(m["id"])} for m in todos()]


def sueltos(en_ollama: set[str]) -> list[str]:
    """Modelos de tu Ollama que aún no están en la lista del gestor (para importarlos con un clic)."""
    ya = {m["id"] for m in todos()}
    return sorted(n for n in en_ollama if n not in ya and not (n.endswith(":latest") and n[:-7] in ya))


# ── Descargas ────────────────────────────────────────────────────────────────
async def _con_ollama(i: str) -> None:
    """Ollama descarga y comprueba; aquí solo se lee el progreso (líneas JSON)."""
    from app import lumi_ollama
    base, _ = lumi_ollama._cfg()
    hechos: dict[str, tuple[int, int]] = {}
    async with httpx.AsyncClient(timeout=httpx.Timeout(30.0, read=300.0)) as c:
        async with c.stream("POST", f"{base}/api/pull", json={"model": i, "stream": True}) as r:
            if r.status_code != 200:
                raise RuntimeError(f"Ollama respondió {r.status_code}")
            async for linea in r.aiter_lines():
                if not linea.strip():
                    continue
                try:
                    d = json.loads(linea)
                except ValueError:
                    continue
                if d.get("error"):
                    raise RuntimeError(str(d["error"])[:160])
                if d.get("digest") and d.get("total"):
                    hechos[d["digest"]] = (int(d.get("completed") or 0), int(d["total"]))
                    tot = sum(t for _, t in hechos.values())
                    _est(i)["progreso"] = round(min(0.999, sum(c for c, _ in hechos.values()) / max(tot, 1)), 3)
                if d.get("status") == "success":
                    return
    raise RuntimeError("Ollama cortó la descarga")


async def _sin_ollama(i: str) -> None:
    """El .gguf del registro público de Ollama, con su huella comprobada, para el motor integrado."""
    from app import lumi_cerebro
    if not lumi_cerebro.motor_ok():
        await lumi_cerebro._instalar_motor()
    m = _por_id(i)
    if not m or not m.get("gguf"):
        raise RuntimeError("Este cerebro solo puede descargarse con Ollama.")
    digest, tam = m["gguf"][0], m["gguf"][1]
    url = m["gguf"][2] if len(m["gguf"]) > 2 else f"{_repo(i)}/blobs/{digest}"
    destino = ruta_gguf(i)
    destino.parent.mkdir(parents=True, exist_ok=True)
    parte = destino.with_suffix(".part")
    h, hecho = hashlib.sha256(), 0
    if parte.exists() and 0 < parte.stat().st_size < tam:     # spec 045: se retoma donde se cortó
        with open(parte, "rb") as f:
            for trozo in iter(lambda: f.read(1 << 22), b""):
                h.update(trozo)
                hecho += len(trozo)
    else:
        parte.unlink(missing_ok=True)
    bien = False
    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=httpx.Timeout(60.0, read=120.0)) as c:
            async with c.stream("GET", url, headers={"Range": f"bytes={hecho}-"} if hecho else {}) as r:
                if hecho and r.status_code == 200:               # el servidor no sabe retomar: desde cero
                    h, hecho = hashlib.sha256(), 0
                    parte.unlink(missing_ok=True)
                elif r.status_code not in (200, 206):
                    raise RuntimeError(f"No se pudo descargar ({r.status_code}).")
                with open(parte, "ab") as f:
                    async for trozo in r.aiter_bytes(1 << 20):
                        f.write(trozo)
                        h.update(trozo)
                        hecho += len(trozo)
                        _est(i)["progreso"] = round(min(0.999, hecho / tam), 3)
        if "sha256:" + h.hexdigest() != digest:
            parte.unlink(missing_ok=True)
            raise RuntimeError("El archivo descargado no es el esperado (la huella no coincide). Se ha borrado.")
        os.replace(parte, destino)
        bien = True
    finally:
        if not bien and parte.exists() and parte.stat().st_size >= tam:   # entero pero malo: fuera
            parte.unlink()


async def _instalar(i: str, via: str) -> None:
    e = _est(i)
    try:
        await (_con_ollama(i) if via == "ollama" else _sin_ollama(i))
        e.update(progreso=1.0, error=None)
    except Exception as x:                                   # sin internet, disco lleno, Ollama cerrado…
        e.update(error=str(x)[:200] or type(x).__name__)
    finally:
        e["instalando"] = False
        try:
            from app import lumi_ollama
            lumi_ollama._CACHE.update(t=0.0, d=None)           # que el desplegable lo vea ya
        except Exception:
            pass


def hay_sitio(bytes_: float) -> bool:
    """Spec 045: ¿cabe en el disco (con 1 GB de margen)? Si no se puede saber, se deja intentar."""
    import shutil
    try:
        d = Path(os.getenv("AULA_DATA_DIR", "aula_data")).resolve()
        while not d.exists() and d != d.parent:
            d = d.parent
        return shutil.disk_usage(d).free > bytes_ + 1_000_000_000
    except OSError:
        return True


def _repo(i: str) -> str:
    nombre = i.split(":")[0]
    return f"https://registry.ollama.ai/v2/{nombre if '/' in nombre else 'library/' + nombre}"


async def _manifiesto(i: str) -> dict | None:
    """Lo que dice el registro público de Ollama de ese modelo (None si no existe)."""
    etiqueta = i.split(":")[1] if ":" in i else "latest"
    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=15.0) as c:
            r = await c.get(f"{_repo(i)}/manifests/{etiqueta}",
                            headers={"Accept": "application/vnd.docker.distribution.manifest.v2+json"})
        return r.json() if r.status_code == 200 else None
    except (httpx.HTTPError, ValueError):
        return None


class InstalarIn(BaseModel):
    id: str
    acepto: bool = False
    via: str | None = None                                  # "app": dentro de la app aunque haya Ollama


class ImportarIn(BaseModel):
    nombre: str


class QuitarIn(BaseModel):
    id: str


@router.get("/catalogo")
async def ver() -> dict:
    from app import lumi_ollama
    ol = await lumi_ollama.modelos(forzar=True)
    en = {m["nombre"] for m in ol["modelos"]}
    return {"modelos": estado(en), "ollama": ol["activo"], "sueltos": sueltos(en)}


@router.post("/catalogo/importar")
async def importar(body: ImportarIn) -> dict:
    """Añade un modelo de Ollama a tu lista. Uno nuevo se comprueba antes en el registro público de Ollama."""
    from app import lumi_ollama
    i = body.nombre.strip().lower().removeprefix("ollama run ").removeprefix("ollama pull ").strip()
    i = re.sub(r"^https?://(www\.)?ollama\.com/(library/)?", "", i).strip("/")
    if not NOMBRE_OK.match(i) or i.endswith(":cloud") or "-cloud" in i.split(":")[-1]:
        raise HTTPException(400, "Escribe el nombre como en ollama.com, por ejemplo «phi4-mini» o «qwen3:4b» (los «cloud» no).")
    if _por_id(i):
        raise HTTPException(409, "Ya está en tu lista.")
    ol = await lumi_ollama.modelos(forzar=True)
    en = {m["nombre"] for m in ol["modelos"]}
    man = await _manifiesto(i)
    if not man and not _en(i, en):
        raise HTTPException(404, f"No encuentro «{i}» en Ollama. Mira el nombre exacto en ollama.com/library.")
    capas = (man or {}).get("layers") or []
    modelo = next((c for c in capas if str(c.get("mediaType", "")).endswith(".model")), None)
    mb = round(sum(int(c.get("size") or 0) for c in capas) / 1e6) if capas else \
        round(next((m["gb"] for m in ol["modelos"] if m["nombre"] in (i, f"{i}:latest")), 0) * 1000)
    base = i.split(":")[0].split("/")[-1]
    nuevo = {"id": i, "titulo": i, "apodo": "un libro que trajiste tú", "mb": mb,
             "que": "Un modelo que has importado de Ollama.", "lic": "la de su página en ollama.com",
             "licencia": f"https://ollama.com/{'library/' if '/' not in i.split(':')[0] else ''}{i.split(':')[0]}",
             "gguf": [modelo["digest"], int(modelo["size"])] if modelo else None, "integrable": False, "base": base}
    with _ILOCK:
        lista = importados()
        lista.append(nuevo)
        _guardar(lista)
    lumi_ollama._CACHE.update(t=0.0, d=None)
    return {"ok": True, "modelo": estado(en)[-1] if estado(en)[-1]["id"] == i else nuevo}


@router.post("/catalogo/quitar")
async def quitar(body: QuitarIn) -> dict:
    """Lo quita de tu lista (no borra nada del disco). Los cinco de serie no se quitan."""
    from app import lumi_ollama
    if any(m["id"] == body.id for m in CATALOGO):
        raise HTTPException(400, "Los cerebros de serie no se quitan.")
    with _ILOCK:
        lista = importados()
        nueva = [m for m in lista if m["id"] != body.id]
        if len(nueva) == len(lista):
            raise HTTPException(404, "No está en tu lista.")
        _guardar(nueva)
    lumi_ollama._CACHE.update(t=0.0, d=None)
    return {"ok": True}


@router.post("/catalogo/instalar")
async def instalar(body: InstalarIn) -> dict:
    from app import lumi_ollama
    m = _por_id(body.id)
    if not m:
        raise HTTPException(404, "Ese cerebro no está en la lista.")
    if not body.acepto:
        raise HTTPException(400, "Hace falta aceptar la descarga y la licencia.")
    ol = await lumi_ollama.modelos(forzar=True)
    via = "integrado" if body.via == "app" or not ol["activo"] else "ollama"
    if via == "integrado" and not (m.get("integrable") and m.get("gguf")):
        raise HTTPException(409, f"{m['titulo']} solo funciona con Ollama. Abre Ollama y vuelve a intentarlo.")
    if via == "integrado" and integrado_ok(body.id):
        return {"id": body.id, **_est(body.id)}
    e = _est(body.id)
    otra = next((k for k, v in _E.items() if v["instalando"] and k != body.id), None)
    if otra:                                                   # spec 045: de una en una
        raise HTTPException(409, f"Espera a que termine la descarga de {otra}.")
    if not e["instalando"] and not hay_sitio(m["mb"] * 1_000_000 * (1.2 if via == "ollama" else 1.05)):
        raise HTTPException(507, f"No hay sitio en el disco para {m['titulo']} ({m['mb'] / 1000:.1f} GB).")
    if not e["instalando"]:
        e.update(instalando=True, progreso=0.0, error=None, via=via)
        asyncio.get_running_loop().create_task(_instalar(body.id, via))
    return {"id": body.id, **e}
