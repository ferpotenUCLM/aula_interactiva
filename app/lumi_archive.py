# -*- coding: utf-8 -*-
"""
Archivo de clase en GitHub Pages (spec 009) — una web estática para repasar después, gratis.

«Generar» crea aula_data/archivo_web/ con:
    index.html  · por clase: temas, resumen (extractivo, local), conceptos, pizarra y, si se pide, la transcripción
                · los 5 juegos de la zona de estudio, sin servidor (las hojas se guardan en el móvil)
    ble.html    · el receptor de subtítulos por Bluetooth (Web Bluetooth necesita https: GitHub Pages lo da)
    sw.js       · todo queda guardado en el móvil: se abre aunque no haya internet (clave para el Bluetooth)
«Publicar» lo sube a la rama gh-pages de tu repositorio de GitHub (un único commit, sin historial: lo que
quitas del archivo desaparece de la rama).

Privacidad: un repositorio gratuito es PÚBLICO. Por defecto los nombres se cambian por «Persona 1, 2…»,
se borran correos, teléfonos, enlaces y PIN, y la transcripción completa no se incluye. Nada se envía a
Groq ni a ningún otro servicio: el resumen se calcula aquí.

Rutas (SOLO desde este equipo):
    GET  /assistant/archive/info            clases disponibles, ajustes, estado de la publicación
    POST /assistant/archive/build           {"sessions": [...]|null, "anonymize", "transcript", "title"}
    POST /assistant/archive/publish         {"repo": "https://github.com/usuario/repo"}
    GET  /assistant/archive/site/{ruta}     vista previa de lo generado
    GET  /alumno-ble                        el receptor Bluetooth (público: útil por el túnel https)
"""
from __future__ import annotations

import glob
import hashlib
import json
import math
import os
import re
import shutil
import subprocess
import threading
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse
from pydantic import BaseModel, Field

from app.lumi_brain import _norm, es_descripcion, limpia_pizarra
from app.lumi_share import in_wsl, local_only

router = APIRouter(prefix="/archive", tags=["archive"])
page_router = APIRouter(tags=["archive"])

HERE = Path(__file__).resolve().parent
STATIC = HERE / "archive_static"
STUDY = HERE / "study_static"
_MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
_UNID = {"sin identificar", "desconocido", "unknown", ""}
_TITLES = {"prof", "profe", "profesor", "profesora", "dr", "dra", "don", "doña", "sr", "sra"}
REPO_RE = re.compile(r"^https://github\.com/([A-Za-z0-9-]{1,39})/([A-Za-z0-9._-]{1,100}?)(?:\.git)?/?$")


def data_dir() -> Path:
    try:
        from app import assistant
        return Path(assistant._logs_dir()).parent
    except Exception:
        return HERE.parent / "aula_data"


def out_dir() -> Path:
    return Path(os.getenv("AULA_ARCHIVE_DIR") or (data_dir() / "archivo_web"))


def _cfg_path() -> Path:
    return data_dir() / "archivo.json"


def load_cfg() -> dict:
    try:
        return {"title": "Archivo de clase", "anonymize": True, "transcript": False, "repo": "",
                **json.loads(_cfg_path().read_text(encoding="utf-8"))}
    except (OSError, ValueError):
        return {"title": "Archivo de clase", "anonymize": True, "transcript": False, "repo": ""}


def save_cfg(cfg: dict) -> None:
    p = _cfg_path()
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")


# ── Privacidad ────────────────────────────────────────────────────────────────
_SCRUB = [
    (re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+"), "[correo]"),
    (re.compile(r"https?://\S+|\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\S*"), "[enlace]"),
    (re.compile(r"(?<!\d)(?:\+?\d[\d ]{7,}\d)(?!\d)"), "[teléfono]"),
    (re.compile(r"\bPIN\s*:?\s*\d{4}\b", re.I), "PIN ····"),
]


class Anonymizer:
    """Cambia cada nombre (completo o por partes: «Prof. García», «García») por «Persona N»."""

    def __init__(self, names: list[str], on: bool = True):
        self.on = on
        self.map: dict[str, str] = {}
        self.alias: dict[str, str] = {}
        pats = {}
        for i, n in enumerate(names, 1):
            label = f"Persona {i}"
            self.map[n] = label
            pats[n] = label
            for part in re.findall(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{3,}", n):
                if part.lower().strip(".") not in _TITLES:
                    pats.setdefault(part, label)
        keys = sorted(pats, key=len, reverse=True)
        self.alias = pats
        self.rx = re.compile(r"(?<![\wÁÉÍÓÚÜÑáéíóúüñ])(" + "|".join(re.escape(k) for k in keys) + r")(?![\wÁÉÍÓÚÜÑáéíóúüñ])",
                             re.I) if keys else None
        self._low = {k.lower(): v for k, v in pats.items()}

    def who(self, name: str) -> str:
        n = (name or "").strip()
        if n.lower() in _UNID:
            return "Sin identificar"
        if not self.on:
            return n
        return self.map.get(n) or self._low.get(n.lower(), "Persona")

    def text(self, t: str) -> str:
        t = str(t or "")
        for rx, rep in _SCRUB:
            t = rx.sub(rep, t)
        if self.on and self.rx:
            t = self.rx.sub(lambda m: self._low.get(m.group(1).lower(), "Persona"), t)
        return t


# ── Resumen extractivo (local, sin IA en la nube) ────────────────────────────
_SENT = re.compile(r"(?<=[.!?…])\s+")


def summarize(texts: list[str], n: int = 5) -> list[str]:
    """Resumen extractivo con TextRank (spec 012): las frases más centrales del grafo de la clase, en su orden.
    Si el grafo no da para nada (clase muy corta), se usa el método de frecuencias de antes."""
    from app.lumi_ml import textrank
    try:
        out = textrank(texts, n)
    except Exception:
        out = []
    return out or _summarize_freq(texts, n)


def _summarize_freq(texts: list[str], n: int = 5) -> list[str]:
    """Las frases que más concentran las palabras importantes de la clase, en su orden original."""
    from app.lumi_analytics import _content_words
    sents = []
    for t in texts:
        for s in _SENT.split(re.sub(r"\s+", " ", t).strip()):
            if 6 <= len(s.split()) <= 40:
                sents.append(s)
    if not sents:
        return []
    tf: Counter = Counter()
    per = []
    for s in sents:
        ws = {k for k, _ in _content_words(s)}
        per.append(ws)
        tf.update(ws)
    scored = []
    for i, (s, ws) in enumerate(zip(sents, per)):
        if not ws:
            continue
        score = sum(tf[w] for w in ws if tf[w] > 1) / math.sqrt(len(s.split()))
        scored.append((score, i))
    pick, used = [], set()
    for score, i in sorted(scored, reverse=True):
        key = frozenset(per[i])
        if score <= 0 or key in used or any(len(per[i] & per[j]) >= max(3, len(per[i]) * .7) for j in pick):
            continue
        pick.append(i)
        used.add(key)
        if len(pick) >= n:
            break
    if not pick:                                   # clase corta: las primeras frases con contenido
        pick = [i for i, ws in enumerate(per) if ws][:min(n, 3)]
    return [sents[i] for i in sorted(pick)]


def topics_of(texts: list[str], n: int = 6) -> list[str]:
    """Palabras clave con YAKE (spec 012), que también encuentra expresiones de varias palabras («caso de uso»).
    Se completa con las más frecuentes si YAKE devuelve pocas."""
    from app.lumi_ml import yake
    try:
        out = yake(texts, n)
    except Exception:
        out = []
    if len(out) < n:
        low = {o.lower() for o in out}
        out += [w for w in _topics_freq(texts, n) if w.lower() not in low and not any(w.lower() in o for o in low)][:n - len(out)]
    return out


def _topics_freq(texts: list[str], n: int = 6) -> list[str]:
    from app.lumi_analytics import _content_words
    tf: Counter = Counter()
    surf: dict = defaultdict(Counter)
    for t in texts:
        for k, w in _content_words(t):
            tf[k] += 1
            surf[k][w] += 1
    out = []
    for k, c in tf.most_common():
        if c < 2 or len(out) >= n:
            break
        w = surf[k].most_common(1)[0][0]
        out.append(w[:1].upper() + w[1:])
    return out


def _label(start: Optional[datetime], sid: str) -> str:
    if not start:
        return sid
    return f"{start.day} {_MESES[start.month - 1]} {start.year} · {start:%H:%M}"


# ── Datos de las clases ──────────────────────────────────────────────────────
def _sessions() -> dict[str, list[dict]]:
    from app.lumi_concepts import _docs_by_session
    return {k: sorted(v, key=lambda d: d["ts"]) for k, v in _docs_by_session().items() if v}


def _start(ds: list[dict]) -> Optional[datetime]:
    try:
        return datetime.fromisoformat(min(d["ts"] for d in ds)[:19])
    except (ValueError, KeyError):
        return None


_LC: dict = {}                                              # spec 045: (clases, curso) → lista ya hecha


def list_classes(all_courses: bool = False) -> list[dict]:
    import copy
    from app.lumi_concepts import _docs_by_session
    from app.lumi_cursos import allowed_sessions
    allowed = None if all_courses else allowed_sessions()          # spec 011: solo las clases del curso activo
    by = _docs_by_session()
    k = (id(by), sum(len(v) for v in by.values()), None if allowed is None else frozenset(allowed))
    if _LC.get("k") == k:
        return copy.deepcopy(_LC["v"])
    v = _list_classes(allowed)
    _LC.update(k=k, v=copy.deepcopy(v))
    return v


def _list_classes(allowed) -> list[dict]:
    from app.lumi_vad import is_whisper_hallucination
    out = []
    for sid, ds in _sessions().items():
        if allowed is not None and sid not in allowed:
            continue
        st = _start(ds)
        speech = [d for d in ds if d["who"] != "pizarra" and not is_whisper_hallucination(d["text"])]
        out.append({"id": sid, "label": _label(st, sid), "start": st.isoformat() if st else "",
                    "entries": len(speech), "boards": sum(d["who"] == "pizarra" for d in ds),
                    "speakers": sorted({d["who"] for d in speech if d["who"].strip().lower() not in _UNID})})
    return sorted(out, key=lambda c: c["start"], reverse=True)


def _concepts() -> list[dict]:
    try:
        from app.lumi_study import _tx
        with _tx() as c:
            return [dict(r) for r in c.execute(
                "SELECT term, definition, topic, session, session_label FROM study_concepts WHERE status='ok' ORDER BY id")]
    except Exception:
        return []


def build_data(sessions: Optional[list[str]] = None, anonymize: bool = True, transcript: bool = False,
               title: str = "Archivo de clase") -> dict:
    from app.lumi_vad import is_whisper_hallucination
    by = _sessions()
    if not sessions:
        from app.lumi_cursos import allowed_sessions
        allowed = allowed_sessions()
        sessions = [s for s in by if allowed is None or s in allowed]
    ids = [s for s in sessions if s in by]
    ids.sort(key=lambda s: by[s][0]["ts"], reverse=True)
    # nombres: quien más habla es «Persona 1»
    words: Counter = Counter()
    for s in ids:
        for d in by[s]:
            if d["who"] != "pizarra" and d["who"].strip().lower() not in _UNID:
                words[d["who"].strip()] += len(d["text"].split())
    an = Anonymizer([n for n, _ in words.most_common()], on=anonymize)
    concepts = _concepts()
    labels = {}
    classes = []
    for n, sid in enumerate(ids, 1):
        ds = by[sid]
        st = _start(ds)
        end = max((d["ts"] for d in ds), default="")
        try:
            minutes = max(1.0, (datetime.fromisoformat(end[:19]) - st).total_seconds() / 60) if st else None
        except ValueError:
            minutes = None
        speech = [d for d in ds if d["who"] != "pizarra" and not is_whisper_hallucination(d["text"])
                  and re.search(r"\w", d["text"])]
        board = [an.text(d["text"]) for d in ds if d["who"] == "pizarra"][:12]
        spk: Counter = Counter()
        for d in speech:
            spk[an.who(d["who"])] += len(d["text"].split())
        tot = sum(spk.values()) or 1
        texts = [d["text"] for d in speech]
        cc = [k for k in concepts if k["session"] == sid]
        for k in cc:
            labels[k["session_label"]] = sid
        classes.append({
            "id": f"c{len(ids) - n + 1}", "label": _label(st, sid), "minutes": round(minutes, 1) if minutes else None,
            "interventions": len(speech),
            "topics": [an.text(t) for t in topics_of(texts + [limpia_pizarra(d["text"]) for d in ds if d["who"] == "pizarra"], 10)
                       if not es_descripcion(_norm(t)) and t.lower() not in an._low and t.lower() not in {n.lower() for n in words}][:6],
            "summary": [an.text(s) for s in summarize(texts)],
            "concepts": [{"term": an.text(k["term"]), "definition": an.text(k["definition"]), "topic": k["topic"]} for k in cc],
            "board": board,
            "speakers": [{"name": w, "share": round(c / tot, 2)} for w, c in spk.most_common()],
            "transcript": [{"who": an.who(d["who"]), "text": an.text(d["text"])} for d in speech] if transcript else None,
        })
    games = _games(set(ids), set(labels), an)
    now = datetime.now()
    return {"v": 1, "title": an.text(title)[:80] or "Archivo de clase", "generated": now.isoformat(timespec="seconds"),
            "generated_label": f"{now.day} {_MESES[now.month - 1]} {now.year}", "anonymized": anonymize,
            "classes": classes, "games": games, "exams": _exams(an)}


def _exams(an: "Anonymizer") -> list[dict]:
    """Exámenes marcados «en el Archivo» (spec 010): práctica autocorregida en el móvil, con soluciones."""
    from app.lumi_aula import archive_exams
    keep = ("id", "type", "prompt", "options", "answer", "accept", "hint")
    out = []
    for s in archive_exams():
        qs = []
        for q in s["questions"]:
            d = {k: q[k] for k in keep if k in q}
            d["prompt"] = an.text(d["prompt"])
            if q.get("hint"):
                d["hint"] = an.text(q["hint"])
            qs.append(d)
        out.append({"id": s["id"], "title": an.text(s["title"]), "questions": qs})
    return out


def _games(ids: set, labels: set, an: Anonymizer) -> dict:
    """El contenido de los juegos de la zona de estudio, solo de estas clases (nunca tu mazo personal)."""
    try:
        from app.lumi_study import content
        c = content()
    except Exception:
        c = {"pairs": [], "cloze": [], "sample": False}
    keep = lambda x: (x.get("session") in ids if x.get("session") else (not x.get("origin") or x.get("origin") in labels))
    pairs = [{"term": an.text(p["term"]), "definition": an.text(p["definition"]), "topic": p["topic"], "source": p["source"]}
             for p in c.get("pairs", []) if p.get("source") in ("clase", "dssii") and keep(p)]
    cloze = [{"sentence": an.text(x["sentence"]), "answer": an.text(x["answer"]), "topic": x["topic"], "source": x.get("source", "")}
             for x in c.get("cloze", []) if x.get("source") in ("clase", "definicion") and keep(x)
             and (x.get("source") != "definicion" or any(an.text(x["answer"]) == p["term"] for p in pairs))]
    topics = sorted({p["topic"] for p in pairs} | {x["topic"] for x in cloze})
    return {"topics": topics, "pairs": pairs, "cloze": cloze[:120], "sample": False,
            "class_concepts": sum(p["source"] == "clase" for p in pairs),
            "terms": sorted({p["term"] for p in pairs} | {x["answer"] for x in cloze})}


# ── Generar la web ────────────────────────────────────────────────────────────
FILES_STATIC = ["index.html", "archivo.js", "archivo.css", "ble.html", "perfil.js", "examenes.js"]
FILES_STUDY = ["estudio.css", "plantas.js", "juegos.js"]


def _icon() -> str:
    try:
        from app.lumi_pwa import _ICON
        return _ICON
    except Exception:
        return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#2f6b4f"/>'
                '<text x="32" y="44" font-size="34" text-anchor="middle">🌱</text></svg>')


def write_site(data: dict, dest: Optional[Path] = None) -> dict:
    dest = dest or out_dir()
    tmp = dest.with_name(dest.name + ".tmp")
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir(parents=True)
    for f in FILES_STATIC:
        shutil.copyfile(STATIC / f, tmp / f)
    for f in FILES_STUDY:
        shutil.copyfile(STUDY / f, tmp / f)
    (tmp / "datos.js").write_text("window.ARCHIVO = " + json.dumps(data, ensure_ascii=False).replace("</", "<\\/") + ";\n",
                                  encoding="utf-8")
    (tmp / "aula-icon.svg").write_text(_icon(), encoding="utf-8")
    (tmp / "manifest.webmanifest").write_text(json.dumps({
        "name": data["title"], "short_name": "Archivo", "lang": "es", "start_url": "./index.html", "scope": "./",
        "display": "standalone", "background_color": "#f6f1e7", "theme_color": "#2f6b4f",
        "icons": [{"src": "aula-icon.svg", "sizes": "any", "type": "image/svg+xml", "purpose": "any"}]}, ensure_ascii=False),
        encoding="utf-8")
    files = sorted(p.name for p in tmp.iterdir())
    ver = hashlib.sha1(b"".join((tmp / f).read_bytes() for f in files)).hexdigest()[:10]
    (tmp / "sw.js").write_text(_SW.replace("__VER__", ver).replace("__FILES__", json.dumps(["./"] + files)), encoding="utf-8")
    (tmp / ".nojekyll").write_text("", encoding="utf-8")
    (tmp / "README.md").write_text(f"# {data['title']}\n\nArchivo de clase generado con Aula Inclusiva el {data['generated_label']}. "
                                   "Funciona sin conexión una vez abierto.\n", encoding="utf-8")
    git = dest / ".git"
    keep_git = tmp / ".git"
    if git.exists():                               # conserva el enlace al repositorio entre generaciones
        shutil.move(str(git), str(keep_git))
    shutil.rmtree(dest, ignore_errors=True)
    tmp.rename(dest)
    size = sum(p.stat().st_size for p in dest.rglob("*") if p.is_file() and ".git" not in p.parts)
    return {"dir": str(dest), "files": len(files) + 3, "bytes": size, "version": ver,
            "classes": len(data["classes"]), "concepts": sum(len(c["concepts"]) for c in data["classes"]),
            "games_pairs": len(data["games"]["pairs"]), "generated": data["generated"]}


_SW = """/* Archivo de clase: todo queda en el móvil para abrirlo sin conexión (también el receptor Bluetooth) */
const CACHE = 'archivo-__VER__', FILES = __FILES__;
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./index.html'))));
});
"""


# ── Publicar en GitHub Pages ─────────────────────────────────────────────────
_P: dict = {"state": "idle", "error": None, "url": None, "at": None, "log": []}
_P_LOCK = threading.Lock()


def pages_url(repo: str) -> Optional[str]:
    m = REPO_RE.match(repo.strip())
    if not m:
        return None
    owner, name = m.group(1), m.group(2)
    return f"https://{owner.lower()}.github.io/" if name.lower() == f"{owner.lower()}.github.io" else f"https://{owner.lower()}.github.io/{name}/"


def _git_cmd() -> list[str]:
    git = shutil.which("git")
    if not git:
        raise RuntimeError("No encuentro git. Instálalo (gratis) y vuelve a intentarlo.")
    cmd = [git, "-c", "user.name=Aula Inclusiva", "-c", "user.email=archivo@aula-inclusiva.local", "-c", "core.autocrlf=false"]
    if in_wsl():                                   # usa el inicio de sesión de GitHub de Windows (Git Credential Manager)
        gcm = (glob.glob("/mnt/c/Program Files/Git/*/bin/git-credential-manager.exe")
               + glob.glob("/mnt/c/Program Files/Git/mingw64/libexec/git-core/git-credential-manager*.exe"))
        if gcm:
            cmd += ["-c", "credential.helper=", "-c", "credential.helper=" + gcm[0].replace(" ", "\\ ")]
    return cmd


def _publish(repo: str) -> None:
    dest = out_dir()
    log = []

    def run(*args, timeout=180):
        r = subprocess.run(_git_cmd() + list(args), cwd=dest, capture_output=True, text=True, timeout=timeout,
                           env={**os.environ, "GIT_TERMINAL_PROMPT": "0"})
        log.append(f"$ git {' '.join(args[:2])} → {r.returncode}")
        if r.returncode != 0:
            raise RuntimeError((r.stderr or r.stdout).strip()[-400:] or f"git {args[0]} falló")
        return r.stdout

    try:
        if not (dest / "index.html").exists():
            raise RuntimeError("Primero genera el archivo.")
        shutil.rmtree(dest / ".git", ignore_errors=True)      # un único commit: nada del pasado queda en la rama
        run("init", "-q", "-b", "gh-pages")
        run("add", "-A")
        run("commit", "-q", "-m", f"Archivo de clase · {datetime.now():%Y-%m-%d %H:%M}")
        run("push", "--force", repo.strip(), "gh-pages:gh-pages", timeout=300)
        _P.update(state="done", error=None, url=pages_url(repo), at=datetime.now().isoformat(timespec="seconds"), log=log)
    except subprocess.TimeoutExpired:
        _P.update(state="error", error="GitHub no respondió a tiempo (¿falta iniciar sesión en la ventana de GitHub?).", log=log)
    except Exception as e:
        msg = str(e)
        if "Authentication" in msg or "could not read Username" in msg or "403" in msg:
            msg = "GitHub no aceptó el inicio de sesión. Vuelve a pulsar «Publicar» e inicia sesión en la ventana que se abre. " + msg[-160:]
        elif "not found" in msg.lower():
            msg = "No existe ese repositorio o no tienes permiso. Créalo vacío en github.com/new. " + msg[-160:]
        _P.update(state="error", error=msg, log=log)


def publish(repo: str) -> dict:
    if not REPO_RE.match(repo.strip()):
        raise HTTPException(422, "Escribe la dirección del repositorio: https://github.com/usuario/nombre")
    with _P_LOCK:
        if _P["state"] == "running":
            return publish_state()
        _P.update(state="running", error=None, log=[])
    threading.Thread(target=_publish, args=(repo,), daemon=True).start()
    return publish_state()


def publish_state() -> dict:
    return {k: _P[k] for k in ("state", "error", "url", "at")}


# ── Rutas ────────────────────────────────────────────────────────────────────
class BuildIn(BaseModel):
    sessions: Optional[list[str]] = Field(None, max_length=500)
    anonymize: bool = True
    transcript: bool = False
    title: str = Field("Archivo de clase", max_length=80)


class PublishIn(BaseModel):
    repo: str = Field(max_length=200)


def _built() -> Optional[dict]:
    p = out_dir() / "datos.js"
    if not p.exists():
        return None
    st = p.stat()
    return {"at": datetime.fromtimestamp(st.st_mtime).isoformat(timespec="seconds"), "dir": str(out_dir())}


@router.get("/info")
def info(request: Request) -> dict:
    local_only(request)
    cfg = load_cfg()
    return {"classes": list_classes(), "config": cfg, "built": _built(), "publish": publish_state(),
            "pages_url": pages_url(cfg.get("repo", "")) if cfg.get("repo") else None, "git": bool(shutil.which("git"))}


@router.post("/build")
def build(body: BuildIn, request: Request) -> dict:
    local_only(request)
    cfg = {**load_cfg(), "anonymize": body.anonymize, "transcript": body.transcript, "title": body.title.strip() or "Archivo de clase"}
    save_cfg(cfg)
    data = build_data(body.sessions, body.anonymize, body.transcript, cfg["title"])
    return write_site(data)


@router.post("/publish")
def do_publish(body: PublishIn, request: Request) -> dict:
    local_only(request)
    cfg = load_cfg()
    cfg["repo"] = body.repo.strip()
    save_cfg(cfg)
    return publish(body.repo)


@router.get("/site/{path:path}")
def site(path: str, request: Request):
    local_only(request)
    root = out_dir().resolve()
    p = (root / (path or "index.html")).resolve()
    if root not in p.parents and p != root or ".git" in p.parts or not p.is_file():
        raise HTTPException(404, "No existe")
    return FileResponse(p)


@page_router.get("/alumno-ble", response_class=HTMLResponse)
def alumno_ble() -> str:
    """Receptor Bluetooth servido por la app (con el túnel es https y funciona sin GitHub)."""
    return (STATIC / "ble.html").read_text(encoding="utf-8").replace('href="index.html"', 'href="/assistant/live"') \
        .replace("← Archivo de clase", "← Subtítulos por wifi")
