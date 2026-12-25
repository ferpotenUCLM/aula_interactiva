# -*- coding: utf-8 -*-
"""
La biblioteca de la casita (spec 053 · fase B) y «tus apuntes dicen una cosa y en clase se dijo otra» (spec 054).

Lumi ordena en su estantería los apuntes que le das; Michi, de vez en cuando, esconde una página.

    GET    /assistant/biblioteca                 documentos
    POST   /assistant/biblioteca                 subir uno (multipart «archivo»): .txt, .md o código, hasta 2 MB
    GET    /assistant/biblioteca/{id}            sus secciones y fragmentos
    DELETE /assistant/biblioteca/{id}
    GET    /assistant/biblioteca/buscar?q=       lo que responde, con archivo, sección y líneas
    GET    /assistant/biblioteca/contrastes      frases de tus apuntes que no cuadran con lo dicho en clase
    POST   /assistant/biblioteca/contrastes/{clave}/descartar
    GET    /assistant/biblioteca/perdida         la página que ha escondido Michi hoy
    GET    /biblioteca                           la página

Tus apuntes no salen de este ordenador: se guardan en aula_data/lumi.db y ninguna función de aquí llama a Groq ni a otra nube.
Subir otra vez el mismo archivo no lo duplica; si ha cambiado, sube de versión y solo se rehace lo que cambió.
Los contrastes son avisos, no sentencias: se enseñan las dos citas y decides tú.
"""
from __future__ import annotations

import hashlib
import random
import re
from contextlib import contextmanager
from datetime import date, datetime
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse

from app.lumi_share import local_only

router = APIRouter(prefix="/biblioteca", tags=["biblioteca"], dependencies=[Depends(local_only)])
page_router = APIRouter(include_in_schema=False)
STATIC = Path(__file__).parent / "biblioteca_static"

MAX_BYTES = 2_000_000
TROZO = 900                                             # caracteres por fragmento, como mucho (salvo un párrafo más largo)
TEXTO = {".txt", ".text", ".md", ".markdown", ".rst"}
CODIGO = {".py", ".js", ".ts", ".java", ".c", ".h", ".cpp", ".hpp", ".cs", ".go", ".rs", ".php", ".rb", ".kt", ".sql", ".sh",
          ".html", ".css", ".json", ".yaml", ".yml", ".toml", ".r", ".m", ".tex"}
SECRETO = re.compile(r"(^\.env|^id_(rsa|ed25519|ecdsa)|\.(pem|key|pfx|p12)$|credentials)", re.I)

SCHEMA = """
CREATE TABLE IF NOT EXISTS bib_docs(id INTEGER PRIMARY KEY, nombre TEXT NOT NULL UNIQUE COLLATE NOCASE, tipo TEXT NOT NULL,
  hash TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, lineas INTEGER NOT NULL, actualizado TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS bib_frags(id INTEGER PRIMARY KEY, doc INTEGER NOT NULL, seccion TEXT NOT NULL DEFAULT '',
  desde INTEGER NOT NULL, hasta INTEGER NOT NULL, texto TEXT NOT NULL, hash TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ix_bib_frags ON bib_frags(doc);
CREATE TABLE IF NOT EXISTS bib_descartes(clave TEXT PRIMARY KEY);
"""
_LISTAS: set = set()


@contextmanager
def _tx():
    from app.lumi_study import _tx as study_tx
    with study_tx() as c:
        k = str(c.execute("PRAGMA database_list").fetchone()[2])
        if k not in _LISTAS:
            c.executescript(SCHEMA)
            _LISTAS.add(k)
        yield c


def _h(t: str) -> str:
    return hashlib.sha256(t.encode("utf-8")).hexdigest()[:24]


# ── Partir un documento respetando su estructura ────────────────────────────
_DEF_CODIGO = re.compile(r"^\s{0,4}(?:export\s+|public\s+|private\s+|static\s+|async\s+)*(?:def|class|function|func|fn|interface|struct)\s+(\w+)"
                         r"|^(?:export\s+)?(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?\(", re.I)
_NUMERADO = re.compile(r"^(?:tema|cap[ií]tulo|unidad)\s+\w+|^\d+(?:\.\d+)*[.)]?\s+\S", re.I)


def _titulos(lineas: list[str], tipo: str) -> dict[int, tuple[int, str]]:
    """línea (desde 0) → (nivel, título)."""
    out: dict[int, tuple[int, str]] = {}
    if tipo == "codigo":
        for i, l in enumerate(lineas):
            m = _DEF_CODIGO.match(l)
            if m:
                out[i] = (1, m[1] or m[2])
        return out
    valla = False
    for i, l in enumerate(lineas):
        s = l.strip()
        if s.startswith(("```", "~~~")):
            valla = not valla
            continue
        if valla or not s:
            continue
        m = re.match(r"^(#{1,6})\s+(.+?)\s*#*$", s)
        if m and tipo == "markdown":
            out[i] = (len(m[1]), m[2])
            continue
        sig = lineas[i + 1].strip() if i + 1 < len(lineas) else ""
        antes = i == 0 or not lineas[i - 1].strip()
        if antes and len(s) <= 90 and re.fullmatch(r"={3,}|-{3,}", sig):
            out[i] = (1 if sig[0] == "=" else 2, s)
        elif tipo == "texto" and antes and len(s) <= 80 and not re.search(r"[.,;:?!]$", s) and \
                ((s.isupper() and len(s) > 3) or (_NUMERADO.match(s) and not sig)):
            out[i] = (1 + (re.match(r"^[\d.]*", s)[0].strip(".").count(".")), s)
    return out


def partir(texto: str, tipo: str) -> list[dict]:
    """Fragmentos con su sección («Consistencia › AC-3») y sus líneas (desde 1). Nunca mezcla dos secciones."""
    lineas = texto.splitlines()
    tit = _titulos(lineas, tipo)
    out: list[dict] = []
    ruta: list[tuple[int, str]] = []
    buf: list[tuple[int, str]] = []

    def cierra():
        while buf and not buf[0][1].strip():
            buf.pop(0)
        while buf and not buf[-1][1].strip():
            buf.pop()
        if buf and re.search(r"\w", " ".join(x for _, x in buf)):
            t = "\n".join(x for _, x in buf).strip("\n")
            sec = " › ".join(x for _, x in ruta)
            out.append({"seccion": sec, "desde": buf[0][0] + 1, "hasta": buf[-1][0] + 1, "texto": t, "hash": _h(sec + "\n" + t)})
        buf.clear()

    valla = False
    for i, l in enumerate(lineas):
        if i in tit:
            cierra()
            nivel, nombre = tit[i]
            while ruta and ruta[-1][0] >= nivel:
                ruta.pop()
            ruta.append((nivel, re.sub(r"[*_`]", "", nombre)[:80]))
            if tipo != "codigo":
                continue                                        # el título ya va en la sección
        elif tipo != "codigo" and re.fullmatch(r"\s*(={3,}|-{3,})\s*", l) and i - 1 in tit:
            continue
        if l.strip().startswith(("```", "~~~")):
            valla = not valla
        largo = sum(len(x) + 1 for _, x in buf)
        # se corta entre párrafos (en código, entre líneas); un bloque entre ``` no se parte
        if largo + len(l) > TROZO and not valla and (not l.strip() or tipo == "codigo" or largo > 2 * TROZO):
            cierra()
        buf.append((i, l))
    cierra()
    return out


# ── Guardar ─────────────────────────────────────────────────────────────────
def _lee(nombre: str, datos: bytes) -> tuple[str, str]:
    ext = Path(nombre).suffix.lower()
    if SECRETO.search(nombre):
        raise HTTPException(422, "Ese archivo parece tener claves o contraseñas. No lo guardo.")
    if ext in (".pdf", ".docx", ".doc", ".odt", ".pptx"):
        raise HTTPException(422, f"Todavía no sé leer {ext}. Guárdalo como .txt o .md y súbelo otra vez.")
    if ext not in TEXTO | CODIGO:
        raise HTTPException(422, "Solo puedo leer texto (.txt, .md) y código.")
    if len(datos) > MAX_BYTES:
        raise HTTPException(413, "El archivo pesa más de 2 MB. Divídelo en partes.")
    if b"\0" in datos[:4000]:
        raise HTTPException(422, "No parece un archivo de texto.")
    try:
        t = datos.decode("utf-8-sig")
    except UnicodeDecodeError:
        t = datos.decode("cp1252", errors="replace")
    if not re.search(r"\w", t):
        raise HTTPException(422, "El archivo está vacío.")
    return t.replace("\r\n", "\n").replace("\r", "\n"), \
        "markdown" if ext in (".md", ".markdown") else "codigo" if ext in CODIGO else "texto"


def guardar(nombre: str, datos: bytes) -> dict:
    nombre = re.sub(r"[\x00-\x1f<>]", "", re.split(r"[\\/]", nombre or "")[-1]).strip()[:120]
    texto, tipo = _lee(nombre, datos)
    h, ahora = _h(texto), datetime.now().isoformat(timespec="seconds")
    fr = partir(texto, tipo)
    with _tx() as c:
        igual = c.execute("SELECT id, nombre FROM bib_docs WHERE hash=?", (h,)).fetchone()
        if igual:
            return {"id": igual["id"], "nombre": igual["nombre"], "estado": "repetido", "nuevos": 0, "iguales": len(fr)}
        doc = c.execute("SELECT id, version FROM bib_docs WHERE nombre=?", (nombre,)).fetchone()
        n = len(texto.splitlines())
        if doc:
            did = doc["id"]
            c.execute("UPDATE bib_docs SET hash=?, version=version+1, lineas=?, tipo=?, actualizado=? WHERE id=?", (h, n, tipo, ahora, did))
        else:
            did = c.execute("INSERT INTO bib_docs(nombre, tipo, hash, lineas, actualizado) VALUES(?,?,?,?,?)",
                            (nombre, tipo, h, n, ahora)).lastrowid
        viejos: dict[str, list[int]] = {}
        for r in c.execute("SELECT id, hash FROM bib_frags WHERE doc=?", (did,)):
            viejos.setdefault(r["hash"], []).append(r["id"])
        iguales = 0
        for f in fr:
            if viejos.get(f["hash"]):                           # no ha cambiado: solo puede haberse movido de línea
                iguales += 1
                c.execute("UPDATE bib_frags SET desde=?, hasta=? WHERE id=?", (f["desde"], f["hasta"], viejos[f["hash"]].pop()))
            else:
                c.execute("INSERT INTO bib_frags(doc, seccion, desde, hasta, texto, hash) VALUES(?,?,?,?,?,?)",
                          (did, f["seccion"], f["desde"], f["hasta"], f["texto"], f["hash"]))
        c.executemany("DELETE FROM bib_frags WHERE id=?", [(i,) for ids in viejos.values() for i in ids])
    return {"id": did, "nombre": nombre, "estado": "actualizado" if doc else "nuevo", "version": doc["version"] + 1 if doc else 1,
            "nuevos": len(fr) - iguales, "iguales": iguales}


# ── Buscar ──────────────────────────────────────────────────────────────────
def donde(f: dict) -> str:
    lin = f"línea {f['desde']}" if f["desde"] == f["hasta"] else f"líneas {f['desde']}–{f['hasta']}"
    return f["nombre"] + (f" › {f['seccion']}" if f["seccion"] else "") + f", {lin}"


def docs() -> list[dict]:
    """Los fragmentos con la misma forma que los de clase, para la misma búsqueda. La sección forma parte del texto buscable."""
    try:
        with _tx() as c:
            rows = [dict(r) for r in c.execute(
                "SELECT f.id, f.doc, f.seccion, f.desde, f.hasta, f.texto, d.nombre, d.version, d.actualizado FROM bib_frags f "
                "JOIN bib_docs d ON d.id=f.doc ORDER BY d.id, f.desde")]
    except Exception:
        return []
    return [{"session": f"apuntes:{r['doc']}", "ts": str(r["id"]), "who": "", "kind": "apuntes", "src": "apuntes",
             "text": (r["seccion"] + ". " if r["seccion"] else "") + r["texto"], "ref": r} for r in rows]


def buscar(q: str, k: int = 4) -> dict:
    ds = docs()
    if not ds:
        return {"nivel": "ninguna", "hits": [], "cerca": [], "puntos": 0.0, "faltan": []}
    from app.lumi_evidencia import buscar as bus
    return bus(q, ds, [], k, "apuntes")


def cita(d: dict, q: str = "") -> dict:
    """Para enseñar: dónde está y la frase que mejor encaja (extractiva: es texto tuyo, tal cual)."""
    from app import lumi_brain as B
    r, frase = d["ref"], ""
    if q:
        qb = set(B._tok(q))
        fs = _frases(r["texto"])
        if fs:
            frase = max(fs, key=lambda s: (len(qb & set(B._tok(s))), -abs(len(s) - 120)))
    return {"doc": r["doc"], "nombre": r["nombre"], "seccion": r["seccion"], "desde": r["desde"], "hasta": r["hasta"],
            "version": r["version"], "donde": donde(r), "texto": r["texto"][:900], "frase": (frase or r["texto"])[:280]}


# ── 054 · Tus apuntes frente a lo dicho en clase ────────────────────────────
def _frases(t: str) -> list[str]:
    t = re.sub(r"```.*?```", " ", t, flags=re.S)
    t = re.sub(r"(?m)^\s*(?:[-*+]|\d+[.)])\s+", "\n", t)
    t = re.sub(r"[*_`]", "", t)
    out = []
    for bloque in re.split(r"\n\s*\n|\n(?=\n)", re.sub(r"(?m)^\s*$", "\n", t)):
        for s in re.split(r"(?<=[.!?…;])\s+|\n(?=[A-ZÁÉÍÓÚÑ¿¡])", bloque):
            s = " ".join(s.split())
            if 12 < len(s) <= 400:
                out.append(s)
    return out


_NUM = {w: n for n, w in enumerate("cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis "
                                   "diecisiete dieciocho diecinueve veinte".split())}
_NUM.update({"treinta": 30, "cuarenta": 40, "cincuenta": 50, "sesenta": 60, "setenta": 70, "ochenta": 80, "noventa": 90, "cien": 100, "mil": 1000})
_CONTRARIOS = [("obligatori", "opcional"), ("siempre", "nunca"), ("maxim", "minim"), ("mayor", "menor"), ("aument", "disminuy"),
               ("sincron", "asincron"), ("rellen", "huec"), ("public", "privad"), ("primero", "ultimo"), ("verdader", "fals"),
               ("posible", "imposible"), ("ascendente", "descendente"), ("permite", "impide"), ("rapid", "lent"), ("alta", "baja"), ("alto", "bajo")]
_NEG = re.compile(r"\b(no|nunca|tampoco|jamas)\b")


def numeros(t: str) -> set[float]:
    """Las cantidades de una frase, en cifra o en letra («cuatro y medio» = 4,5). El 1 se ignora: casi siempre es «un/una»."""
    from app.lumi_brain import _norm
    low = _norm(t)
    out = {float(x.replace(",", ".")) for x in re.findall(r"(?<![\w.,])\d+(?:[.,]\d+)?(?![\w])", low)}
    for m in re.finditer(r"\b(" + "|".join(_NUM) + r")\b(\s+y\s+medi[oa]\b)?", low):
        out.add(_NUM[m[1]] + (0.5 if m[2] else 0))
    return {x for x in out if x not in (0.0, 1.0)}


def _polo(low: str) -> dict[int, int]:
    ws = low.split()
    out = {}
    for i, (a, b) in enumerate(_CONTRARIOS):
        ta, tb = any(w.startswith(a) for w in ws), any(w.startswith(b) for w in ws)
        if ta != tb:
            out[i] = 0 if ta else 1
    return out


def choque(a: str, b: str) -> Optional[str]:
    """¿Dos frases sobre lo mismo dicen cosas distintas? «numero», «contrario», «negacion» o None. Prudente a propósito."""
    from app import lumi_brain as B
    na, nb = (re.sub(r"[^\w\s]", " ", B._norm(x)) for x in (a, b))
    senal = {p for par in _CONTRARIOS for p in par}
    limpia = lambda t: {w for w in B._tok(t) if w not in _NUM and w not in ("nunca", "tampoco", "medio") and not w.isdigit()
                        and not any(w.startswith(s) for s in senal)}
    wa, wb = limpia(a), limpia(b)
    if not wa or not wb:
        return None
    # tienen que hablar del mismo sujeto: «China tiene…» y «Jingdezhen tiene…» no se contradicen
    sujeto = lambda t, w: next((x for x in B._tok(t) if x in w), "")
    if sujeto(a, wa) not in wb or sujeto(b, wb) not in wa:
        return None
    comun = len(wa & wb) / min(len(wa), len(wb))
    if len(wa & wb) < 1 or (len(wa & wb) == 1 and min(len(wa), len(wb)) > 2):
        return None
    xa, xb = numeros(a), numeros(b)
    if comun >= 0.6 and xa and xb and not xa & xb:
        return "numero"
    pa, pb = _polo(na), _polo(nb)
    neg = bool(_NEG.search(na)) != bool(_NEG.search(nb))
    if comun >= 0.6 and any(pa[i] != pb[i] for i in pa.keys() & pb.keys()):
        return None if neg else "contrario"                    # «no es opcional» y «es obligatorio» dicen lo mismo
    if comun >= 0.75 and neg and len(wa & wb) >= 2:
        return "negacion"
    return None


TIPO = {"numero": "La cifra no coincide", "contrario": "Dicen lo contrario", "negacion": "Uno lo afirma y otro lo niega",
        "definicion": "Lo explican de forma distinta"}
_MEMO: dict = {}


def _par(tipo: str, d: dict, frase: str, x: dict) -> dict:
    return {"clave": _h(frase + "|" + x["text"])[:16], "tipo": tipo, "aviso": TIPO[tipo],
            "apuntes": {"donde": donde(d["ref"]), "doc": d["ref"]["doc"], "texto": frase},
            "clase": {"fecha": str(x["ts"])[:16].replace("T", " "), "quien": x["who"] or "Alguien", "texto": x["text"]}}


def contrastes(limite: int = 40) -> list[dict]:
    """Pares (apuntes, clase) que no cuadran. Se recalcula solo si cambian los apuntes o las clases."""
    from app import lumi_brain as B, lumi_cronica as C
    from app.lumi_evidencia import indice
    ap = docs()
    if not ap:
        return []
    from app.lumi_cursos import allowed_sessions
    allow = allowed_sessions()
    clase = [d for d in B._docs([]) if d["who"] != "pizarra" and (allow is None or d["session"] in allow)]
    clase = [{**d, "text": s, "todo": d["text"]} for d in clase for s in (_frases(d["text"]) or [d["text"]])]
    firma = (hash(tuple(d["text"] for d in ap)), hash(tuple(d["text"] for d in clase)))
    if _MEMO.get("firma") == firma:
        out = _MEMO["out"]
    else:
        out, vistos = [], set()
        ix = indice("contrastes", clase)

        def pon(tipo, d, frase, x):
            o = _par(tipo, d, frase, x)
            if o["clave"] not in vistos:
                vistos.add(o["clave"])
                out.append(o)
        try:
            terminos = [k["key"] for k in C._concepts()]
        except Exception:
            terminos = []
        definen: dict[str, tuple] = {}
        for x in clase:
            for t in terminos:
                if t not in definen and t in B._norm(x["text"]):
                    c = C._definitional(x["text"], t)
                    if c:
                        definen[t] = (x, c)
        dudas = []
        for d in ap:
            if Path(d["ref"]["nombre"]).suffix.lower() in CODIGO:
                continue
            for s in _frases(d["ref"]["texto"]):
                ns = B._norm(s)
                for x in ix.palabras(s, 6):                     # solo contra lo que habla de lo mismo
                    t = choque(s, x["text"])
                    if t:
                        pon(t, d, s, x)
                for t, (x, cx) in definen.items():
                    if t in ns:
                        c = C._definitional(s, t)
                        if c:
                            dudas.append((d, s, c, x, cx))
        if dudas:                                               # definiciones: igual que «definiciones que cambian» (spec 016)
            m = None
            try:
                from app import lumi_embed as E
                m = E.embed([y for q in dudas for y in (q[2], q[4])], "query") if E.available() else None
            except Exception:
                pass
            for i, (d, s, c, x, cx) in enumerate(dudas):
                p = float(m[2 * i] @ m[2 * i + 1]) if m is not None else C._jaccard(c, cx)
                if p < (C.DEF_SIM if m is not None else C.DEF_JAC):
                    pon("definicion", d, s, x)
        orden = list(TIPO)
        out.sort(key=lambda o: orden.index(o["tipo"]))
        _MEMO.update(firma=firma, out=out)
    with _tx() as c:
        fuera = {r[0] for r in c.execute("SELECT clave FROM bib_descartes")}
    return [o for o in out if o["clave"] not in fuera][:limite]


def contraste_de(q: str, citados: list[dict]) -> Optional[dict]:
    """¿Lo que se va a citar de tus apuntes choca con algo dicho en clase? Solo mira esas frases: rápido también en plena clase."""
    from app import lumi_brain as B
    from app.lumi_cursos import allowed_sessions
    from app.lumi_evidencia import clave_pregunta, indice
    toks, allow = set(clave_pregunta(q)), allowed_sessions()
    if not toks or not citados:
        return None
    ix = indice("clase", B._docs([]))
    for d in citados:
        if Path(d["ref"]["nombre"]).suffix.lower() in CODIGO:
            continue
        for s in _frases(d["ref"]["texto"]):
            if len(toks & set(B._tok(s))) / len(toks) < 0.6:
                continue
            for x in ix.palabras(s, 8):
                if x["who"] == "pizarra" or (allow is not None and x["session"] not in allow):
                    continue
                for t in _frases(x["text"]) or [x["text"]]:
                    tipo = choque(s, t)
                    if tipo:
                        o = _par(tipo, d, s, {**x, "text": t})
                        with _tx() as c:
                            if not c.execute("SELECT 1 FROM bib_descartes WHERE clave=?", (o["clave"],)).fetchone():
                                return o
    return None


def frase_contraste(o: dict) -> str:
    return (f"Ojo, no cuadra: en tus apuntes ({o['apuntes']['donde']}) pone «{o['apuntes']['texto']}» y en clase "
            f"({o['clase']['fecha'][:10]}, {o['clase']['quien']}) se dijo «{o['clase']['texto']}». Compruébalo tú: yo no sé cuál es la buena.")


# ── Rutas ───────────────────────────────────────────────────────────────────
@router.get("")
def lista() -> dict:
    with _tx() as c:
        rows = [dict(r) for r in c.execute(
            "SELECT d.id, d.nombre, d.tipo, d.version, d.lineas, d.actualizado, COUNT(f.id) AS fragmentos FROM bib_docs d "
            "LEFT JOIN bib_frags f ON f.doc=d.id GROUP BY d.id ORDER BY d.nombre COLLATE NOCASE")]
    return {"documentos": rows, "formatos": sorted(TEXTO | CODIGO)}


@router.post("")
async def subir(archivo: UploadFile = File(...)) -> dict:
    from fastapi.concurrency import run_in_threadpool
    datos = await archivo.read(MAX_BYTES + 1)
    return await run_in_threadpool(guardar, archivo.filename or "", datos)


@router.get("/buscar")
def r_buscar(q: str = Query(..., min_length=2, max_length=300)) -> dict:
    j = buscar(q)
    return {"nivel": j["nivel"], "resultados": [cita(d, q) for d in j["hits"]], "cerca": [cita(d, q) for d in j["cerca"][:3]]}


@router.get("/contrastes")
def r_contrastes() -> dict:
    return {"contrastes": contrastes()}


@router.post("/contrastes/{clave}/descartar")
def descartar(clave: str) -> dict:
    if not re.fullmatch(r"[0-9a-f]{16}", clave):
        raise HTTPException(422, "Clave no válida")
    with _tx() as c:
        c.execute("INSERT OR IGNORE INTO bib_descartes(clave) VALUES(?)", (clave,))
    return {"ok": True}


@router.get("/perdida")
def perdida() -> dict:
    """La travesura del día: un trozo de tus apuntes y tres sitios posibles. No se quita nada de la biblioteca."""
    ds = [d for d in docs() if d["ref"]["seccion"] and len(d["ref"]["texto"]) >= 40]
    sitios = sorted({(d["ref"]["nombre"], d["ref"]["seccion"]) for d in ds})
    if len(sitios) < 3:
        return {"pagina": None}
    r = random.Random(date.today().toordinal())
    d = r.choice(ds)
    bueno = (d["ref"]["nombre"], d["ref"]["seccion"])
    op = r.sample([s for s in sitios if s != bueno], 2) + [bueno]
    r.shuffle(op)
    return {"pagina": {"texto": d["ref"]["texto"][:400], "opciones": [f"{n} › {s}" for n, s in op], "buena": op.index(bueno),
                       "donde": donde(d["ref"])}}


@router.get("/{doc}")
def ver(doc: int) -> dict:
    with _tx() as c:
        d = c.execute("SELECT id, nombre, tipo, version, lineas, actualizado FROM bib_docs WHERE id=?", (doc,)).fetchone()
        if not d:
            raise HTTPException(404, "Ese documento no está en la biblioteca")
        fr = [dict(r) for r in c.execute("SELECT seccion, desde, hasta, texto FROM bib_frags WHERE doc=? ORDER BY desde", (doc,))]
    return {**dict(d), "fragmentos": fr}


@router.delete("/{doc}")
def borrar(doc: int) -> dict:
    with _tx() as c:
        c.execute("DELETE FROM bib_frags WHERE doc=?", (doc,))
        n = c.execute("DELETE FROM bib_docs WHERE id=?", (doc,)).rowcount
    if not n:
        raise HTTPException(404, "Ese documento no está en la biblioteca")
    return {"ok": True}


@page_router.get("/biblioteca")
def pagina():
    return FileResponse(STATIC / "biblioteca.html", media_type="text/html", headers={"Cache-Control": "no-cache"})


@page_router.get("/biblioteca.js")
def pagina_js():
    return FileResponse(STATIC / "biblioteca.js", media_type="application/javascript", headers={"Cache-Control": "no-cache"})
