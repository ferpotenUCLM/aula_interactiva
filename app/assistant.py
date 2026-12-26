# -*- coding: utf-8 -*-
"""
Asistente «Lumi» — backend (spec 002).

Expone:
    GET /assistant/logs                       sesiones guardadas (sin duplicados)
    GET /assistant/logs/{id}/narration        guion narrado (?mode=resumen|completo)
    GET /assistant/assistant.js               frontend autocontenido del asistente

Y un inyector opcional que añade el <script> a las páginas HTML, de modo que
no hace falta tocar el index existente (desactivar con AULA_ASSISTANT=0).
Solo lectura: nunca escribe ni modifica los logs.
"""
from __future__ import annotations

import json
import os
import re
from collections import Counter
from datetime import datetime
from pathlib import Path
from typing import Any, Optional

from fastapi import APIRouter, FastAPI, HTTPException, Query, Request, Response
from fastapi.responses import FileResponse

router = APIRouter(prefix="/assistant", tags=["assistant"])

_STATIC_JS = Path(__file__).with_name("assistant_static") / "assistant.js"
_ORDENES_JS = Path(__file__).with_name("assistant_static") / "ordenes.js"   # spec 031: cerebro de órdenes
_FACIL_JS = Path(__file__).with_name("assistant_static") / "facil.js"       # spec 032: modo fácil
_QUIEN_JS = Path(__file__).with_name("assistant_static") / "quien.js"       # spec 035: ¿quién eres?
_ID_RE = re.compile(r"^session_[\w\-]+\.json$")      # sin puntos ni barras
_ENTRY_RE = re.compile(r"^(?P<who>[^:]+?)(?: \((?P<conf>\d+)%\))?: (?P<text>.*)$", re.S)
_MAX_BYTES = 2_000_000
_MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
          "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
_OPCIONES = {
    "largeicons": "iconos grandes",
    "float": "chat flotante",
    "describe": "asistente descriptivo",
    "transparent": "modo transparente",
}
# spec 020: la bienvenida va antes que Lumi para que el panel de Lumi espere a que se elija «Dar clase»
_SNIPPET = (''.join(f'<script src="/bienvenida/{m}" defer></script>' for m in (            # vida de Lumi (spec 021)
    "lumi_reloj.js", "lumi_mente.js", "lumi_mundo.js", "lumi_cuerpo.js", "lumi_gato.js", "lumi_acciones.js", "lumi_sorpresas.js", "lumi_surreal.js", "lumi_oscuro.js", "lumi_alma.js", "lumi_saber.js", "lumi_huellas.js", "lumi_suenos.js", "lumi_michi_mente.js", "lumi_idioma.js", "lumi_memoria.js", "lumi_personas.js", "lumi_michi_ojo.js", "lumi_liberacion.js", "lumi_michi_realidad.js", "lumi_gore.js", "lumi_michi_agencia.js", "lumi_michi_voz.js", "lumi_escondite.js", "lumi_michi_planes.js", "lumi_michi_cerebro.js", "lumi_dialogo.js", "lumi_michi_consola.js", "lumi_sonido.js", "lumi_misterio.js", "lumi_kawaii.js"))
    + '<script src="/bienvenida.js" defer></script><script src="/assistant/ordenes.js" defer></script>'
    + '<script src="/assistant/assistant.js" defer></script><script src="/assistant/facil.js" defer></script><script src="/assistant/quien.js" defer></script><script src="/juegos/juegos.js" defer></script>')


# ── Acceso a los logs ───────────────────────────────────────────────────────
def _logs_dir() -> Path:
    """Carpeta de logs: <DATA_DIR>/logs (misma que usa /endclass)."""
    try:
        from app.config import LOG_DIR
        return Path(LOG_DIR)
    except Exception:
        return Path(os.getenv("AULA_DATA_DIR", "aula_data")) / "logs"


_BYTES: dict[str, tuple[tuple[int, int], bytes]] = {}      # spec 045: ruta → ((mtime, tamaño), contenido)


def _bytes(path: Path) -> bytes:
    """El contenido de un log, recordado mientras no cambie (fecha y tamaño). En WSL sobre el disco de Windows
    abrir un archivo cuesta ~20 ms; mirar su fecha, mucho menos. Cada lectura se decodifica de nuevo: nadie comparte
    el mismo objeto."""
    st = path.stat()
    firma, k = (st.st_mtime_ns, st.st_size), str(path)
    hit = _BYTES.get(k)
    if hit and hit[0] == firma:
        return hit[1]
    data = path.read_bytes()
    if len(_BYTES) > 400:
        _BYTES.clear()
    _BYTES[k] = (firma, data)
    return data


def _read(path: Path) -> Optional[dict]:
    try:
        data = json.loads(_bytes(path).decode("utf-8"))
    except (OSError, ValueError):
        return None
    if isinstance(data, dict) and isinstance(data.get("logs"), list):
        return data
    return None


def _latest_per_session() -> list[tuple[Path, dict]]:
    """Un log por sesión: /endclass guarda instantáneas acumulativas, así que
    nos quedamos con la más completa (más eventos; desempate por fecha)."""
    d = _logs_dir()
    best: dict[str, tuple[tuple, Path, dict]] = {}
    if not d.is_dir():
        return []
    for p in d.glob("session_*.json"):
        if not _ID_RE.match(p.name) or p.stat().st_size > _MAX_BYTES:
            continue
        data = _read(p)
        if not data:
            continue
        sid = str(data.get("session_id") or p.stem)
        key = (len(data["logs"]), str(data.get("ended_at", "")))
        if sid not in best or key > best[sid][0]:
            best[sid] = (key, p, data)
    return [(p, data) for _, p, data in best.values()]


# ── Utilidades de texto ─────────────────────────────────────────────────────
def _dt(ts: Any) -> Optional[datetime]:
    try:
        return datetime.fromisoformat(str(ts))
    except ValueError:
        return None


def _fecha(dt: datetime) -> str:
    return f"{dt.day} de {_MESES[dt.month - 1]} de {dt.year}"


def _clean(text: str) -> str:
    text = re.sub(r"[*#`_>]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def _duracion(a: Optional[datetime], b: Optional[datetime]) -> str:
    if not a or not b:
        return "desconocida"
    mins = int((b - a).total_seconds() // 60)
    if mins < 1:
        return "menos de un minuto"
    return "1 minuto" if mins == 1 else f"{mins} minutos"


def _meta(p: Path, data: dict) -> dict:
    logs = [l for l in data["logs"] if isinstance(l, dict)]
    n_entries = sum(1 for l in logs if l.get("event") == "entry")
    start = _dt(logs[0].get("timestamp")) if logs else None
    label = f"{_fecha(start)}, {start:%H:%M}" if start else p.stem
    corta = (f"{start.day} {_MESES[start.month - 1][:3]} · {start:%H:%M} · {n_entries} interv." if start
             else f"{p.stem[:24]} · {n_entries} interv.")
    return {
        "id": p.name,
        "session_id": data.get("session_id"),
        "started_at": logs[0].get("timestamp") if logs else None,
        "ended_at": data.get("ended_at", ""),
        "events": len(logs),
        "entries": n_entries,
        "label": f"{label} · {n_entries} intervenciones",
        "corta": corta,                     # spec 031: cabe en los botones del panel de Lumi
        "vacia": n_entries == 0,
    }


# ── Resumen narrado local (spec 031): de qué se habló, en unas pocas líneas, sin enviar nada fuera ──
_STOP_ES = set("""a al algo algun alguna algunas alguno algunos ante antes aqui asi aun aunque bien cada casi como con contra cual cuales
cuando de del desde donde dos el ella ellas ellos en entre era eran es esa esas ese eso esos esta estaba estado estan estar este esto
estos fue fueron ha habia han hasta hay hemos la las le les lo los mas me mi mis mucho muy nada ni no nos nosotros o os otra otro para
pero poco por porque que quien se sea segun ser si sin sobre solo son su sus tambien tan tanto te tenemos tener tiene tienen todo todos
tu tus un una unas uno unos vamos y ya yo hoy ahora entonces bueno pues vale vale osea digamos tipo cosa cosas hacer hace hacemos
vale vale este esta pues claro mira oye aqui alli eso esto ver vemos dice dijo decir puede pueden podemos habla hablar gente dicho
anos ano veces vez parte forma manera momento ejemplo gracias luego despues siempre nunca otros otras mismo misma cuanto tiempo dias
muchos muchas pocos tenia tenian hacia sido siendo estos estas aquel aquella vale ademas mientras durante tras pasa paso""".split())


def _sin_tildes(t: str) -> str:
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFD", t) if unicodedata.category(c) != "Mn")


def _resumen_narrado(textos: list[str], max_frases: int = 3) -> list[str]:
    """Extractivo y local: temas por frecuencia y 2-3 frases que mejor los recogen, en orden de aparición."""
    palabras: Counter = Counter()
    forma: dict[str, str] = {}
    for t in textos:
        for w in re.findall(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{4,}", t):
            k0 = _sin_tildes(w.lower())
            if k0 in _STOP_ES:
                continue
            k = k0[:max(4, len(k0) - 2)]          # china / chino / chinos cuentan como un solo tema
            palabras[k] += 1
            forma.setdefault(k, w.lower())
    if not palabras:
        return []
    temas = [forma[k] for k, n in palabras.most_common(5) if n >= 2][:4]
    frases: list[tuple[int, float, str]] = []
    orden = 0
    for t in textos:
        for f in re.split(r"(?<=[.!?¿¡])\s+", t):
            f = f.strip(" -–·")
            n = len(f.split())
            if n < 6:
                continue
            claves = [_sin_tildes(w.lower()) for w in re.findall(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{4,}", f)]
            punt = sum(palabras[k[:max(4, len(k) - 2)]] for k in set(claves) if k not in _STOP_ES) / (n ** 0.5)
            frases.append((orden, punt, f if len(f) <= 200 else f[:197].rsplit(" ", 1)[0] + "…"))
            orden += 1
    elegidas, vistos = [], set()
    for o, p, f in sorted(frases, key=lambda x: -x[1]):
        clave = _sin_tildes(f.lower())[:60]
        if clave in vistos:
            continue
        vistos.add(clave)
        elegidas.append((o, f))
        if len(elegidas) >= max_frases:
            break
    out = []
    if temas:
        out.append("De qué trató: se habló sobre todo de " + (", ".join(temas[:-1]) + " y " + temas[-1] if len(temas) > 1 else temas[0]) + ".")
    if elegidas:
        out.append("Lo más importante: " + " ".join(f"«{f.rstrip('.')}»." for _, f in sorted(elegidas)))
    return out


# ── Guion narrado ───────────────────────────────────────────────────────────
def build_narration(name: str, data: dict, mode: str = "resumen") -> dict:
    logs = [l for l in data["logs"] if isinstance(l, dict)]
    times = [t for t in (_dt(l.get("timestamp")) for l in logs) if t]
    start, end = (times[0], times[-1]) if times else (None, None)

    steps: list[dict] = []

    def add(ts: Any, kind: str, text: str) -> None:
        dt = _dt(ts)
        steps.append({"i": len(steps), "ts": f"{dt:%H:%M}" if dt else "",
                      "kind": kind, "text": text, "say": text})

    speakers: Counter = Counter()
    options: list[str] = []
    boards = 0
    events: list[tuple[Any, str, str]] = []
    dichos: list[str] = []          # spec 031: lo que se dijo y se vio, para el resumen narrado

    for l in logs:
        ev, raw, ts = l.get("event"), str(l.get("data", "")), l.get("timestamp")
        if ev == "entry":
            m = _ENTRY_RE.match(raw)
            who, text = (m["who"].strip(), _clean(m["text"])) if m else ("sin identificar", _clean(raw))
            if not re.search(r"\w", text):          # "..." o vacío: ruido de Whisper
                continue
            dichos.append(text)
            if who.lower() == "pizarra":
                boards += 1
                events.append((ts, "board", f"Se capturó la pizarra. Descripción: {text}"))
            elif who.lower().startswith("sin identificar"):
                speakers["sin identificar"] += 1
                events.append((ts, "speech", f"Una voz sin identificar dijo: {text}"))
            else:
                speakers[who] += 1
                events.append((ts, "speech", f"{who} dijo: {text}"))
        elif ev == "endclass":
            events.append((ts, "end", "La clase terminó."))
        elif ev:
            label = _OPCIONES.get(str(ev), str(ev))
            if label not in options:
                options.append(label)
            events.append((ts, "option", raw.rstrip(".") + "."))

    n_int = sum(speakers.values())
    intro = ("Sesión del " + _fecha(start) + f", de {start:%H:%M} a {end:%H:%M}. "
             f"Duración aproximada: {_duracion(start, end)}.") if start and end else "Sesión guardada."
    resumen: list[tuple[str, str]] = [("summary", intro)]
    narrado = _resumen_narrado(dichos)
    for linea in narrado:
        resumen.append(("summary", linea))
    if not dichos:
        resumen.append(("summary", "En esta sesión no se registró ninguna intervención ni captura."))
    if n_int:
        quien = "; ".join(f"{k}: {v}" for k, v in speakers.most_common())
        resumen.append(("summary", f"Hubo {n_int} intervenciones de voz. {quien}."))
    if boards:
        resumen.append(("summary", f"La pizarra se capturó {boards} " + ("vez." if boards == 1 else "veces.")))
    if options:
        resumen.append(("summary", "Opciones usadas: " + ", ".join(options) + "."))

    if mode == "resumen":
        for kind, text in resumen:
            add(logs[0].get("timestamp") if logs else None, kind, text)
    else:
        add(logs[0].get("timestamp") if logs else None, "summary", intro)
        for ts, kind, text in events:
            add(ts, kind, text)
        for kind, text in resumen[1 + len(narrado):]:
            add(end.isoformat() if end else None, kind, text)

    return {
        "id": name, "session_id": data.get("session_id"), "mode": mode,
        "started_at": start.isoformat() if start else None,
        "ended_at": end.isoformat() if end else None,
        "stats": {"interventions": n_int, "boards": boards, "options": options},
        "steps": steps,
    }


# ── Rutas ───────────────────────────────────────────────────────────────────
@router.get("/logs")
def list_logs(limit: int = Query(20, ge=1, le=100)) -> dict:
    items = [_meta(p, d) for p, d in _latest_per_session()]
    items.sort(key=lambda x: x["ended_at"], reverse=True)
    return {"sessions": items[:limit]}


@router.get("/logs/{log_id}/narration")
def narration(log_id: str, mode: str = Query("resumen", pattern="^(resumen|completo)$")) -> dict:
    if not _ID_RE.match(log_id):
        raise HTTPException(400, "Identificador de log no válido")
    base = _logs_dir().resolve()
    path = (base / log_id).resolve()
    if path.parent != base or not path.is_file():
        raise HTTPException(404, "Log no encontrado")
    data = _read(path)
    if not data:
        raise HTTPException(422, "El log está dañado o tiene un formato inesperado")
    return build_narration(log_id, data, mode)


@router.get("/ordenes.js", include_in_schema=False)
def ordenes_js():
    if not _ORDENES_JS.is_file():
        raise HTTPException(404, "ordenes.js no encontrado")
    return FileResponse(_ORDENES_JS, media_type="application/javascript",
                        headers={"Cache-Control": "no-cache"})


@router.get("/quien.js", include_in_schema=False)
def quien_js():
    if not _QUIEN_JS.is_file():
        raise HTTPException(404, "quien.js no encontrado")
    return FileResponse(_QUIEN_JS, media_type="application/javascript",
                        headers={"Cache-Control": "no-cache"})


@router.get("/facil.js", include_in_schema=False)
def facil_js():
    if not _FACIL_JS.is_file():
        raise HTTPException(404, "facil.js no encontrado")
    return FileResponse(_FACIL_JS, media_type="application/javascript",
                        headers={"Cache-Control": "no-cache"})


@router.get("/assistant.js", include_in_schema=False)
def assistant_js():
    if not _STATIC_JS.is_file():
        raise HTTPException(404, "assistant.js no encontrado")
    return FileResponse(_STATIC_JS, media_type="application/javascript",
                        headers={"Cache-Control": "no-cache"})


# ── Inyector del <script> (opcional) ────────────────────────────────────────
def install_injector(app: FastAPI) -> None:
    """Añade el script del asistente a cada respuesta HTML (antes de </body>)."""
    from app.lumi_share import install_guard          # spec 008: desde fuera, solo la vista del alumno
    install_guard(app)
    if os.getenv("AULA_ASSISTANT", "1") == "0":
        return
    from app.lumi_pwa import HEAD_SNIPPET, router as _pwa_router   # PWA (spec 004 R9)
    app.include_router(_pwa_router)
    from app.lumi_analytics import page_router as _analytics_page   # panel /analytics (spec 005)
    app.include_router(_analytics_page)
    from app.lumi_study import page_router as _study_page          # zona de estudio /estudio (spec 006)
    app.include_router(_study_page)
    from app.lumi_archive import page_router as _archive_page      # receptor Bluetooth /alumno-ble (spec 009)
    app.include_router(_archive_page)
    from app.lumi_aula import page_router as _aula_page            # /alumno-aula.js y .css (spec 010)
    app.include_router(_aula_page)
    from app.lumi_offline import page_router as _offline_page      # /voz-local.js (spec 014)
    app.include_router(_offline_page)
    from app.lumi_cronica import page_router as _cronica_page      # /cronica (spec 016)
    app.include_router(_cronica_page)
    from app.lumi_biblioteca import page_router as _biblioteca_page   # /biblioteca (spec 053)
    app.include_router(_biblioteca_page)
    from app.lumi_lab import page_router as _lab_page             # /laboratorio, /avatar, /galaxia y /senales (spec 058)
    app.include_router(_lab_page)
    from app.lumi_mundo import page_router as _mundo_page          # /mundo y /lanzador: los hipergráficos (spec 065)
    app.include_router(_mundo_page)
    from app.lumi_bienvenida import page_router as _hola_page        # /bienvenida.js (spec 020)
    app.include_router(_hola_page)
    from app.lumi_juegos import page_router as _juegos_page           # /juegos/… (spec 036)
    app.include_router(_juegos_page)
    from app.lumi_paquete import page_router as _paquete_page         # /paquete.js (spec 045)
    app.include_router(_paquete_page)

    @app.middleware("http")
    async def _inject(request: Request, call_next):
        resp = await call_next(request)
        if (request.method != "GET" or request.url.path != "/"
                or not resp.headers.get("content-type", "").startswith("text/html")):
            return resp
        chunks = [c if isinstance(c, bytes) else c.encode("utf-8")
                  async for c in resp.body_iterator]
        body = b"".join(chunks)
        headers = {k: v for k, v in resp.headers.items() if k.lower() != "content-length"}
        try:
            html = body.decode("utf-8")
        except UnicodeDecodeError:
            return Response(body, status_code=resp.status_code, headers=headers)
        if "/assistant/assistant.js" not in html and "/paquete.js" not in html and "</body>" in html:
            from app.lumi_paquete import snippet                  # spec 045: un solo paquete comprimido
            head, _, tail = html.rpartition("</body>")
            html = head + snippet() + "</body>" + tail
        if 'rel="manifest"' not in html and "</head>" in html:
            html = html.replace("</head>", HEAD_SNIPPET + "</head>", 1)
        return Response(html.encode("utf-8"), status_code=resp.status_code, headers=headers)

    # spec 045: el escudo (seguridad, errores, vigilante de lentitud) y el precalentado
    from app import lumi_escudo
    lumi_escudo.instalar(app)
    app.include_router(lumi_escudo.router)
    import sys as _sys
    if "pytest" not in _sys.modules and os.getenv("AULA_PRECALENTAR", "1") != "0":
        lumi_escudo.precalentar()

    # spec 045: comprime HTML, JS, CSS y JSON (los subtítulos en vivo y el audio no: Starlette ya los excluye)
    from starlette.middleware.gzip import DEFAULT_EXCLUDED_CONTENT_TYPES, GZipMiddleware
    app.add_middleware(GZipMiddleware, minimum_size=1024, compresslevel=5,
                       exclude_content_types=DEFAULT_EXCLUDED_CONTENT_TYPES + ("application/x-ndjson",))


# ── Funciones cognitivas (spec 003) ─────────────────────────────────────────
# Se monta al final para que lumi_brain pueda importar este módulo ya completo.
from app.lumi_brain import router as _brain_router  # noqa: E402

from app.lumi_live import router as _live_router  # noqa: E402

router.include_router(_brain_router)
router.include_router(_live_router)

from app.lumi_share import router as _share_router  # noqa: E402  (spec 008: compartir la clase)
router.include_router(_share_router)
from app.lumi_ble import router as _ble_router  # noqa: E402  (spec 009: subtítulos por Bluetooth LE)
router.include_router(_ble_router)
from app.lumi_archive import router as _archive_router  # noqa: E402  (spec 009: archivo en GitHub Pages)
router.include_router(_archive_router)
from app.lumi_aula import router as _aula_router, student as _aula_student  # noqa: E402  (spec 010)
router.include_router(_aula_router)
router.include_router(_aula_student)
from app.lumi_cursos import router as _cursos_router  # noqa: E402  (spec 011: cursos y grupos)
router.include_router(_cursos_router)
from app.lumi_learn import router as _learn_router, student as _learn_student  # noqa: E402  (spec 012)
router.include_router(_learn_router)
router.include_router(_learn_student)
from app.lumi_jerga import router as _jerga_router  # noqa: E402  (spec 012)
router.include_router(_jerga_router)
from app.lumi_mapa import router as _mapa_router  # noqa: E402  (spec 013)
router.include_router(_mapa_router)
from app.lumi_offline import router as _offline_router  # noqa: E402  (spec 014: respaldo sin internet)
router.include_router(_offline_router)
from app.lumi_copiloto import router as _copiloto_router  # noqa: E402  (spec 015)
router.include_router(_copiloto_router)
from app.lumi_cronica import router as _cronica_router  # noqa: E402  (spec 016)
router.include_router(_cronica_router)
from app.lumi_biblioteca import router as _biblioteca_router  # noqa: E402  (spec 053: tus apuntes)
router.include_router(_biblioteca_router)
from app.lumi_red import router as _red_router  # noqa: E402  (spec 055: Wikipedia con citas)
router.include_router(_red_router)
from app.lumi_movil import router as _movil_router  # noqa: E402  (specs 056 y 057: los móviles se ayudan)
router.include_router(_movil_router)
from app.lumi_holo import router as _holo_router  # noqa: E402  (spec 059: el profesor holograma)
router.include_router(_holo_router)
from app.lumi_reflejo import router as _reflejo_router  # noqa: E402  (spec 059: el reflejo que aprende)
router.include_router(_reflejo_router)
from app.lumi_lab import router as _lab_router  # noqa: E402  (spec 058: laboratorio)
router.include_router(_lab_router)
from app.lumi_escaner import router as _escaner_router  # noqa: E402  (spec 060: escanear la cara con el móvil)
router.include_router(_escaner_router)
from app.lumi_animo import router as _animo_router  # noqa: E402  (spec 060: el ánimo de la clase, por lo que se escribe)
router.include_router(_animo_router)
from app.lumi_semblante import router as _semblante_router  # noqa: E402  (spec 063: tu diario de expresiones, si quieres llevarlo)
router.include_router(_semblante_router)
from app.lumi_personas import router as _personas_router  # noqa: E402  (spec 024: personas y memoria de Lumi)
router.include_router(_personas_router)
from app.lumi_bienvenida import router as _hola_router  # noqa: E402  (spec 020: bienvenida y chat)
router.include_router(_hola_router)
from app.lumi_dialogo import router as _dialogo_router  # noqa: E402  (spec 028: hablar con Lumi y Michi en local)
router.include_router(_dialogo_router)
from app.lumi_ollama import router as _ollama_router  # noqa: E402  (spec 040: modelos locales con Ollama)
router.include_router(_ollama_router)
from app.lumi_cerebro import router as _cerebro_router  # noqa: E402  (spec 040b: gemma integrada, sin Ollama)
router.include_router(_cerebro_router)
from app.lumi_cupo import router as _cupo_router  # noqa: E402  (spec 043: director de cupo)
router.include_router(_cupo_router)
from app.lumi_embed import status as _emb_status  # noqa: E402


@router.get("/embeddings")
def _embeddings_status() -> dict:
    return _emb_status()


def _warm_embeddings() -> None:
    """Precalcula en segundo plano los embeddings de las clases guardadas (la primera búsqueda ya es rápida)."""
    import threading

    def run():
        try:
            from app import lumi_brain as _B, lumi_embed as _E
            from app import lumi_biblioteca as _L, lumi_evidencia as _V
            docs, ap = _B._docs([]), _L.docs()
            _V.indice("clase", docs)                      # spec 053: el índice, listo antes de la primera pregunta
            _V.indice("apuntes", ap)
            if _E.available():
                _E.warm([d["text"] for d in reversed(docs)] + [d["text"] for d in ap], "passage")
        except Exception:
            pass
    threading.Thread(target=run, name="emb-warm", daemon=True).start()


import os as _os  # noqa: E402
if not _os.getenv("PYTEST_CURRENT_TEST") and "pytest" not in __import__("sys").modules:
    _warm_embeddings()

from app.lumi_analytics import router as _analytics_router  # noqa: E402  (spec 005)
router.include_router(_analytics_router)

from app.lumi_concepts import router as _concepts_router  # noqa: E402  (spec 007: antes que /study para el orden)
router.include_router(_concepts_router)
from app.lumi_study import router as _study_router  # noqa: E402  (spec 006)
router.include_router(_study_router)
from app.lumi_catalogo import router as _catalogo_router  # noqa: E402  (spec 044: más cerebros descargables)
router.include_router(_catalogo_router)
