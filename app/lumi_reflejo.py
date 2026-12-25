# -*- coding: utf-8 -*-
"""
El reflejo que aprende (spec 059). Tu avatar no sabe nada: se lo enseñas tú, y lo que le enseñas se le olvida como a ti.
Todo es extractivo y local: nunca inventa, solo enseña frases que se dijeron en clase o que están en tus apuntes.

  POST /assistant/lab/ensenar    explicas un concepto → qué ha entendido, qué falta y qué no cuadra con la clase
  GET  /assistant/lab/memoria    lo que sabe y cuánto le queda (y cuánta niebla tiene)      DELETE → borrarlo
  POST /assistant/lab/mente      una pregunta → qué encuentra cada fuente, cuánto tarda y por qué gana una
  GET  /assistant/lab/texto      una clase para leerla           POST /assistant/lab/explica   una palabra o un párrafo
  GET  /assistant/lab/predecir   palabras para el teclado de nariz, con el vocabulario de tus clases
"""
from __future__ import annotations

import json
import os
import re
import threading
import time
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from app.lumi_share import local_only

router = APIRouter(prefix="/lab", tags=["lab"], dependencies=[Depends(local_only)])
_LOCK = threading.Lock()
DIA = 86400.0
PARECIDO, QUIZA = 0.885, 0.85      # coseno de e5: por encima, dices lo mismo; en medio no es de fiar y se te pregunta a ti
VIDA_INICIAL = 1.5        # días hasta que solo queda la mitad, la primera vez que lo explicas del todo
_DEF = re.compile(r"\b(es|son|significa|consiste|sirve|permite|se usa|se llama|define|quiere decir|representa|indica|debe|tiene)\b", re.I)


def _B():
    from app import lumi_brain
    return lumi_brain


def _f() -> Path:
    from app.config import DATA_DIR
    return Path(DATA_DIR) / "reflejo.json"


def _leer() -> dict:
    try:
        d = json.loads(_f().read_text(encoding="utf-8"))
        return d if isinstance(d.get("sabe"), dict) else {"sabe": {}}
    except (OSError, ValueError, AttributeError):
        return {"sabe": {}}


def _guardar(d: dict) -> None:
    f = _f()
    f.parent.mkdir(parents=True, exist_ok=True)
    t = f.with_suffix(".tmp")
    t.write_text(json.dumps(d, ensure_ascii=False), encoding="utf-8")
    os.replace(t, f)


# ── La memoria: medio olvido cada `vida` días; repasar bien la alarga ────────
def queda(x: dict, ahora: Optional[float] = None) -> float:
    dt = max(0.0, (time.time() if ahora is None else ahora) - x["t"]) / DIA
    return x["cub"] * 2 ** (-dt / max(0.05, x["vida"]))


def repasa(antes: Optional[dict], cub: float, ahora: Optional[float] = None) -> dict:
    """Curva del olvido: explicarlo bien cuando ya estaba a punto de borrarse es lo que más lo fija (efecto del espaciado)."""
    ahora = time.time() if ahora is None else ahora
    if not antes:
        return {"t": ahora, "vida": round(VIDA_INICIAL * (0.4 + 0.6 * cub), 3), "cub": cub, "veces": 1}
    q = queda(antes, ahora) / max(0.05, antes["cub"])
    vida = antes["vida"] * (1 + 2.2 * (1 - q) * cub) if cub >= 0.5 else antes["vida"] * 0.7
    return {"t": ahora, "vida": round(min(365.0, max(0.3, vida)), 3), "cub": round(max(cub, 0.6 * antes["cub"]), 3), "veces": antes["veces"] + 1}


# ── Lo que se dijo de un concepto ────────────────────────────────────────────
def ideas(concepto: str, k: int = 6) -> list[dict]:
    """Las frases de clase, y de tus apuntes, que mejor explican el concepto, sin repetirse."""
    B = _B()
    from app import lumi_biblioteca as L, lumi_embed as E
    from app.lumi_evidencia import buscar
    toks = set(B._tok(concepto))
    if not toks:
        return []
    ds = B._docs([])
    hits = list(buscar(f"qué es {concepto}", ds, B._store().fts_search(B._tok(concepto), 30), 20)["hits"]) if ds else []
    vistos = {id(d) for d in hits}
    hits += [d for d in ds if id(d) not in vistos and toks <= set(B._tok(d["text"]))][:40]
    ap = L.buscar(concepto, 6)
    cand = []
    for d, de in [(d, "clase") for d in hits] + [(d, "apuntes") for d in ap["hits"]]:
        txt = d["ref"]["texto"] if de == "apuntes" else d["text"]
        fs = L._frases(txt) or [txt]
        for s in fs:
            w = set(B._tok(s))
            if len(toks & w) < 0.6 * len(toks) or len(w - toks) < 2 or s.strip().endswith("?"):
                continue
            p = len(toks & w) / len(toks) + (0.5 if _DEF.search(s) else 0) + min(len(w), 14) / 28
            cand.append({"texto": s[:300], "de": de, "ts": d.get("ts", "") if de == "clase" else "", "who": d.get("who", ""),
                         "donde": L.donde(d["ref"]) if de == "apuntes" else "", "p": p, "w": w})
    cand.sort(key=lambda x: -x["p"])
    out: list[dict] = []
    m = E.embed([c["texto"] for c in cand[:30]], "passage") if cand and E.available() else None
    elegidos: list[int] = []
    for i, c in enumerate(cand[:30]):
        if any(len(c["w"] & cand[j]["w"]) / max(1, min(len(c["w"]), len(cand[j]["w"]))) > 0.7
               or (m is not None and float(m[i] @ m[j]) > 0.955) for j in elegidos):
            continue
        elegidos.append(i)
        out.append(c)
        if len(out) >= k:
            break
    return out


def _raiz(w: str) -> str:
    return w[:5]


def _medidas(t: str) -> dict[str, set[float]]:
    """«de dos a cuatro semanas» → {'seman': {2, 4}}: cada número, con lo que cuenta."""
    from app import lumi_biblioteca as L
    ws, out, pend = re.findall(r"[a-z0-9]+", _B()._norm(t)), defaultdict(set), set()
    for w in ws:
        n = float(w) if w.isdigit() else L._NUM.get(w) if w not in ("un", "una", "uno") else None
        if n is not None:
            pend.add(float(n))
        elif w not in ("a", "o", "y", "de", "entre") and pend:
            out[_raiz(w)] |= pend
            pend = set()
    return out


def _choca(concepto: str, tu: str, idea: str, cos: float) -> Optional[str]:
    from app import lumi_biblioteca as L
    k = L.choque(tu, idea)
    if k:
        return k
    k = L.choque(f"{concepto} {tu}", idea)
    if k and k != "negacion":
        return k
    na, nb = L.numeros(tu), L.numeros(idea)
    if cos >= 0.9 and na - nb and nb - na:
        return "numero"
    a, b = _medidas(tu), _medidas(idea)
    if any(not a[u] & b[u] for u in a.keys() & b.keys()):
        return "numero"
    hay = lambda t: {w for w in ("mas", "menos") if re.search(rf"\b{w}\b", _B()._norm(t))}
    ma, mb = hay(tu), hay(idea)
    return "contrario" if cos >= 0.9 and len(ma) == len(mb) == 1 and ma != mb else None


def compara(concepto: str, explicacion: str, ids: list[dict]) -> dict:
    """Idea por idea: ¿lo has dicho, con esas u otras palabras? ¿Lo contrario?"""
    B = _B()
    from app import lumi_biblioteca as L, lumi_embed as E
    base = {_raiz(w) for w in B._tok(concepto)}
    fs = [s for s in re.split(r"(?<=[.!?;])\s+|\n+", explicacion.strip()) if len(s.split()) >= 2] or [explicacion.strip()]
    wf = [{_raiz(w) for w in B._tok(s)} - base for s in fs]
    todo = set().union(*wf) if wf else set()
    m = E.embed([i["texto"] for i in ids] + fs, "query") if ids and E.available() else None
    usadas: set[int] = set()
    dichas, casi, faltan, chocan = [], [], [], []
    for n, i in enumerate(ids):
        wi = {_raiz(w) for w in i["w"]} - base
        pal = len(wi & todo) / max(1, len(wi))
        cos = [float(m[n] @ m[len(ids) + j]) for j in range(len(fs))] if m is not None else [0.0] * len(fs)
        ov = [len(wi & w) / max(1, min(len(wi), len(w) or 1)) for w in wf]
        j = max(range(len(fs)), key=lambda x: ov[x] + 4 * max(0, cos[x] - 0.84))
        limpio = {k: v for k, v in i.items() if k not in ("p", "w")}
        # «lleva un rombo relleno» habla del concepto aunque no lo nombre
        k = next((c for x in range(len(fs)) if (c := _choca(concepto, fs[x], i["texto"], cos[x]))), None)
        if k:
            j = next(x for x in range(len(fs)) if _choca(concepto, fs[x], i["texto"], cos[x]))
        if k:
            chocan.append({**limpio, "tu": fs[j], "tipo": k})
            usadas.add(j)
        elif cos[j] >= PARECIDO or len(wi & todo) >= 2 and (pal >= 0.4 or ov[j] >= 0.5):
            dichas.append({**limpio, "tu": fs[j]})
            usadas.add(j)
        elif cos[j] >= QUIZA:
            casi.append({**limpio, "tu": fs[j], "pregunta": _pregunta(concepto, i["texto"], base, todo)})
            usadas.add(j)
        else:
            faltan.append({**limpio, "pregunta": _pregunta(concepto, i["texto"], base, todo)})
    sueltas = [s for j, s in enumerate(fs) if j not in usadas and wf[j]]
    return {"dichas": dichas, "casi": casi, "faltan": faltan, "chocan": chocan, "sueltas": sueltas}


def _pregunta(concepto: str, frase: str, base: set, dicho: set) -> str:
    """Pregunta por lo que falta sin dar la respuesta entera: señala las palabras menos corrientes de esa idea."""
    from app.lumi_jerga import available, zipf
    B = _B()
    ps = [p for p in re.findall(r"[\wáéíóúüñÁÉÍÓÚÜÑ]{4,}", frase) if B._tok(p) and _raiz(B._tok(p)[0]) not in base | dicho]
    ps = list(dict.fromkeys(p.lower() for p in ps))
    if available():
        ps.sort(key=lambda p: zipf(p))
    ps = ps[:2]
    if not ps:
        return f"¿Me cuentas algo más de «{concepto}»?"
    return f"¿Y qué tiene que ver «{concepto}» con " + " y ".join(f"«{p}»" for p in ps) + "?"


class EnsenarIn(BaseModel):
    concepto: str = Field(min_length=2, max_length=80)
    explicacion: str = Field(min_length=2, max_length=4000)
    fin: bool = False
    si: list[str] = Field(default_factory=list, max_length=12)      # las «casi» que tú has dado por dichas


@router.post("/ensenar")
def ensenar(body: EnsenarIn) -> dict:
    con = " ".join(body.concepto.split())
    ids = ideas(con)
    r = compara(con, body.explicacion, ids)
    dadas = [x for x in r["casi"] if x["texto"] in body.si]
    r["dichas"] += dadas
    r["casi"] = [x for x in r["casi"] if x not in dadas]
    n = len(ids)
    cub = round(len(r["dichas"]) / n, 2) if n else None
    out = {"concepto": con, "ideas": n, "cubierto": cub, **r, "guardado": False}
    if body.fin and n and cub:
        with _LOCK:
            d = _leer()
            k = _B()._norm(con)
            antes = d["sabe"].get(k)
            d["sabe"][k] = {**repasa(antes, cub), "nombre": con}
            _guardar(d)
        out["guardado"] = True
        out["vida"] = d["sabe"][k]["vida"]
    return out


@router.get("/memoria")
def memoria() -> dict:
    d = _leer()
    xs = sorted(({"concepto": x["nombre"], "queda": round(queda(x), 3), "vida": x["vida"], "veces": x["veces"],
                  "dias": round((time.time() - x["t"]) / DIA, 2)} for x in d["sabe"].values()), key=lambda x: x["queda"])
    try:
        from app.lumi_mapa import _concepts
        sabe = set(d["sabe"])
        nuevos = [c["term"] for c in _concepts() if _B()._norm(c["term"]) not in sabe][:24]
    except Exception:
        nuevos = []
    niebla = round(1 - sum(x["queda"] for x in xs) / len(xs), 3) if xs else 0.0
    return {"sabe": xs, "nuevos": nuevos, "niebla": min(0.9, niebla)}


@router.delete("/memoria")
def olvida(concepto: Optional[str] = Query(None, max_length=80)) -> dict:
    with _LOCK:
        d = _leer()
        if concepto:
            d["sabe"].pop(_B()._norm(concepto), None)
        else:
            d = {"sabe": {}}
        _guardar(d)
    return {"ok": True}


# ── Mente visible: las mismas búsquedas que usa Lumi, cronometradas ──────────
class MenteIn(BaseModel):
    q: str = Field(min_length=2, max_length=300)


@router.post("/mente")
def mente(body: MenteIn) -> dict:
    B = _B()
    from app import lumi_biblioteca as L, lumi_red as R
    from app.lumi_evidencia import UMBRAL, UMBRAL_PALABRAS, buscar, clave_pregunta
    from app.lumi_embed import available
    q, out = " ".join(body.q.split()), []

    def corre(k: str, nombre: str, f) -> None:
        t = time.perf_counter()
        r = f()
        out.append({"fuente": k, "nombre": nombre, "ms": round((time.perf_counter() - t) * 1000, 1), **r})

    def fila(ev: dict, n: int, frase) -> dict:
        d = (ev["hits"] or ev["cerca"] or [None])[0]
        return {"mirados": n, "puntos": ev["puntos"], "nivel": ev["nivel"], "faltan": ev["faltan"][:6], "frase": frase(d) if d else ""}

    def clase() -> dict:
        ds = B._docs([])
        return fila(buscar(q, ds, B._store().fts_search(B._tok(q), 20), 6) if ds else {"hits": [], "cerca": [], "puntos": 0.0, "nivel": "ninguna", "faltan": []},
                    len(ds), lambda d: d["text"][:240])

    def apuntes() -> dict:
        return fila(L.buscar(q), len(L.docs()), lambda d: L.cita(d, q)["frase"][:240] + " — " + L.donde(d["ref"]))

    def recuerdos() -> dict:
        qs, xs = set(B._tok(q)), _leer()["sabe"].values()
        m = [x for x in xs if set(B._tok(x["nombre"])) & qs]
        return {"mirados": len(xs), "puntos": round(max((queda(x) for x in m), default=0.0), 3), "nivel": "relacionada" if m else "ninguna", "faltan": [],
                "frase": "Me enseñaste: " + ", ".join(x["nombre"] for x in m) if m else ""}

    def red() -> dict:
        p = R.privada(q)
        if not R.activo() or p:
            return {"mirados": 0, "puntos": 0.0, "nivel": "cerrada", "faltan": [], "frase": f"No sale de aquí: {p}" if p else "Internet está apagado."}
        return {"mirados": 0, "puntos": 0.0, "nivel": "espera", "faltan": [], "frase": "Solo se pregunta fuera si ni la clase ni tus apuntes lo saben."}
    corre("clase", "Tus clases", clase)
    corre("apuntes", "Tus apuntes", apuntes)
    corre("memoria", "Lo que me enseñaste", recuerdos)
    corre("red", "Internet (Wikipedia)", red)
    o = {x["fuente"]: x for x in out}
    if o["clase"]["nivel"] == "respaldada":
        gana, porque = "clase", "Lo dicho en clase responde a la pregunta, y la clase va siempre primero." + (
            " Tus apuntes también lo cuentan: los cito al lado." if o["apuntes"]["nivel"] == "respaldada" else "")
    elif o["apuntes"]["nivel"] == "respaldada":
        gana, porque = "apuntes", "En clase no se dijo con claridad, pero en tus apuntes sí está."
    elif o["red"]["nivel"] == "espera":
        gana, porque = "red", "Ni la clase ni tus apuntes llegan al mínimo. Es una pregunta general: se puede mirar fuera, con cita."
    else:
        gana, porque = "", "Nadie llega al mínimo. Prefiero decir «no lo sé» que inventármelo."
    return {"q": q, "claves": clave_pregunta(q), "minimo": UMBRAL if available() else UMBRAL_PALABRAS, "fuentes": out, "gana": gana, "porque": porque}


# ── Leer y preguntar por lo que lees ─────────────────────────────────────────
@router.get("/texto")
def texto(session: Optional[str] = Query(None, max_length=120)) -> dict:
    from app.lumi_cursos import allowed_sessions
    ok = allowed_sessions()
    por = defaultdict(list)
    for d in _B()._docs([]):
        if ok is None or d["session"] in ok:
            por[d["session"]].append(d)
    ses = sorted(por, key=lambda s: max(x["ts"] for x in por[s]), reverse=True)
    s = session if session in por else (ses[0] if ses else None)
    fr = sorted(por.get(s, []), key=lambda x: x["ts"]) if s else []
    return {"sesiones": [{"id": x, "n": len(por[x]), "cuando": min(y["ts"] for y in por[x])[:16]} for x in ses[:40]], "sesion": s,
            "frases": [{"who": x["who"], "ts": x["ts"][11:16], "text": x["text"]} for x in fr[:1500]]}


class ExplicaIn(BaseModel):
    texto: str = Field(min_length=2, max_length=2000)


@router.post("/explica")
def explica(body: ExplicaIn) -> dict:
    """De una palabra rodeada con la varita o de un párrafo atascado: definiciones tuyas y frases de clase. Nada inventado."""
    B = _B()
    from app import lumi_jerga as J
    t = " ".join(body.texto.split())
    n = f" {re.sub(r'[^a-z0-9ñ ]', ' ', B._norm(t))} "
    ter = []
    try:
        from app.lumi_mapa import _concepts
        ter = [{"termino": c["term"], "definicion": c["definition"], "de": "tus conceptos"} for c in _concepts() if re.search(rf"\b{re.escape(c['key'])}(?:es|s)?\b", n)]
    except Exception:
        pass
    corto = len(t.split()) <= 6
    ya = {B._norm(x["termino"]) for x in ter}
    raros = [t] if corto and not ter else [x["term"] for x in J.detect([t], known=set())] if not corto else []
    for w in raros:
        if B._norm(w) in ya or len(ter) >= 5:
            continue
        ids = [i for i in ideas(w, 3) if B._norm(i["texto"]).strip(" .") not in B._norm(t)]
        if ids:
            ter.append({"termino": w, "definicion": ids[0]["texto"], "de": ids[0]["donde"] or f"clase, {ids[0]['ts'][11:16]}"})
    return {"terminos": ter[:5], "corto": corto}


# ── Teclado de nariz ─────────────────────────────────────────────────────────
_VOC: dict = {"n": -1}


def _voc() -> dict:
    ds = _B()._docs([])
    if _VOC["n"] != len(ds):
        uni, bi = Counter(), defaultdict(Counter)
        for d in ds:
            ws = re.findall(r"[a-záéíóúüñ]+", d["text"].lower())
            uni.update(ws)
            for a, b in zip(ws, ws[1:]):
                bi[a][b] += 1
        try:
            from wordfreq import top_n_list
            gen = [w for w in top_n_list("es", 20000) if re.fullmatch(r"[a-záéíóúüñ]+", w)]
        except Exception:
            gen = []
        _VOC.update(n=len(ds), uni=uni, bi=bi, gen=gen)
    return _VOC


def _existe(w: str) -> bool:
    try:
        from wordfreq import zipf_frequency
        return zipf_frequency(w, "es") >= 1.5
    except Exception:
        return False


@router.get("/predecir")
def predecir(q: str = Query("", max_length=30), ant: str = Query("", max_length=30)) -> dict:
    v, B = _voc(), _B()
    p, ant = B._norm(q.strip()), ant.strip().lower()
    out: list[str] = []

    def mete(ws) -> None:
        for w in ws:
            if len(out) >= 6:
                return
            if w not in out and B._norm(w).startswith(p) and (len(w) > 1 or w in "aeoyu") and B._norm(w) != p:
                out.append(w)
    if ant in v["bi"]:
        mete([w for w, _ in v["bi"][ant].most_common(200)])
    if p:
        # dicha una sola vez también vale si es una palabra de verdad: así no se cuelan errores de transcripción
        mete([w for w, n in v["uni"].most_common(8000) if len(w) > 3 and B._norm(w).startswith(p) and (n >= 2 or _existe(w))])
        mete(v["gen"])
    else:
        mete(["el", "la", "qué", "es", "no", "un"])
    return {"palabras": out}
