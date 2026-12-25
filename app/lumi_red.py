# -*- coding: utf-8 -*-
"""
Buscar fuera con pruebas (spec 055): RAG sobre Wikipedia, gratis y sin clave.

  POST /assistant/red/preguntar {texto}           → la respuesta si ya se leyó antes, o {nivel:"buscar", consulta}
  POST /assistant/red/preguntar {texto, paginas}  → {nivel, frases:[{texto, titulo, url}], cache, ms}

  * Quien consulta Wikipedia es el navegador (su API pública admite peticiones anónimas con origin=*); este servidor no sale
    a internet: decide qué se puede buscar, juzga si lo leído responde y lo guarda.

  * Solo sale la búsqueda (las palabras de tu pregunta). Nunca lo de clase, ni los apuntes, ni la memoria de Lumi.
    Si la pregunta nombra a alguien que Lumi conoce, o lleva un correo o un teléfono, no sale nada.
  * No redacta ningún modelo: la respuesta son frases literales del artículo, con su enlace. Si ninguna responde, lo dice.
  * Lo leído se guarda 30 días en aula_data/red_cache.json: la misma pregunta (y otras del mismo artículo) valen sin internet.
  * AULA_RED=0 lo apaga.
"""
from __future__ import annotations

import json
import os
import re
import threading
import time
from pathlib import Path
from typing import Optional
from urllib.parse import quote

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from app.lumi_share import local_only

router = APIRouter(prefix="/red", tags=["red"])

DIAS, MAX_PAGINAS, MAX_PREGUNTAS = 30, 300, 400
_LOCK = threading.Lock()
_VACIAS = set("""que cual cuales quien quienes como cuando donde cuanto cuantos cuanta cuantas por porque para es son era eran fue fueron
ser esta estan hay tiene tienen significa quiere decir explica explicame define definicion habla hablame cuentame dime sabes
sobre acerca del de la el los las un una unos unas en a al y o se me lo su sus con mas algo oye lumi hace hacen sirve funciona
funcionan consiste llama llaman trata puedes""".split())


def activo() -> bool:
    return os.getenv("AULA_RED", "1") != "0"


def _fichero() -> Path:
    from app.config import DATA_DIR
    return Path(DATA_DIR) / "red_cache.json"


def _leer() -> dict:
    try:
        d = json.loads(_fichero().read_text("utf-8"))
        assert isinstance(d["paginas"], dict) and isinstance(d["preguntas"], dict)
    except Exception:
        d = {"paginas": {}, "preguntas": {}}
    lim = time.time() - DIAS * 86400
    return {k: {a: b for a, b in d[k].items() if b.get("t", 0) >= lim} for k in ("paginas", "preguntas")}


def _guardar(d: dict) -> None:
    for k, n in (("paginas", MAX_PAGINAS), ("preguntas", MAX_PREGUNTAS)):
        if len(d[k]) > n:
            d[k] = dict(sorted(d[k].items(), key=lambda x: x[1]["t"])[-n:])
    p = _fichero()
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(d, ensure_ascii=False), "utf-8")
    tmp.replace(p)


def _n(t: str) -> str:
    from app.lumi_dialogo import norm
    return norm(t)


def palabras(q: str) -> list[str]:
    return [w for w in _n(q).split() if w not in _VACIAS and len(w) > 1]


def _consulta(q: str, ws: list[str]) -> str:
    """Lo único que sale del ordenador. Con sus tildes, y sin el verbo («¿quién pintó el Guernica?» → «guernica»)."""
    orig = [w for w in re.findall(r"\w+", q.lower()) if _n(w) in ws]
    return " ".join([w for w in orig if not re.fullmatch(r"\w{4,}ó", w)] or orig or ws)


def _conocidos() -> set[str]:
    """Nombres de las personas que Lumi conoce: esos no salen nunca del ordenador."""
    try:
        from app import lumi_personas as P
        d = P._cargar()
        ps = d.get("personas") or []
        ps = ps.values() if isinstance(ps, dict) else ps
        return {w for p in ps for w in _n(p.get("nombre") or "").split() if len(w) > 2}
    except Exception:
        return set()


def privada(q: str) -> Optional[str]:
    if re.search(r"\S+@\S+\.\w+|(?:\d[\s.-]?){9,}", q):
        return "lleva un correo o un teléfono"
    if re.search(r"\b(mi|mis|nuestr[oa]s?)\b", _n(q)):
        return "habla de algo tuyo"
    if set(_n(q).split()) & _conocidos():
        return "nombra a alguien que conozco"
    return None


def _frases(t: str) -> list[str]:
    t = re.sub(r"[\u200b\u200e\u200f]|\[\d+\]", "", t or "")
    out = []
    for linea in t.split("\n"):
        # no se corta tras una inicial o una abreviatura («Joseph B. Kruskal», «s. XIX»)
        for s in re.split(r"(?<=[^\sA-ZÁÉÍÓÚ.][^\s.][.!?])\s+(?=[«\"¿¡A-ZÁÉÍÓÚÑ0-9])", linea):
            s = re.sub(r"\s+", " ", s).strip()
            if 25 <= len(s) <= 600 and not s.startswith("="):
                out.append(s)
    return out


def _limpia(ps: list) -> list[dict]:
    """Lo que trae el navegador. El enlace lo pone el servidor a partir del título: siempre es de Wikipedia."""
    return [{"titulo": p.titulo, "texto": p.texto[:6000], "url": "https://es.wikipedia.org/wiki/" + quote(p.titulo.replace(" ", "_"))}
            for p in ps if p.texto.strip()]


def _raiz(w: str) -> str:
    return w if len(w) < 5 else w[:max(5, len(w) - 2)]


def juzgar(q: str, paginas: list[dict], k: int = 2) -> dict:
    """Las frases que de verdad responden. Las palabras de la pregunta tienen que estar en el título o en la frase."""
    claves = palabras(q)
    if not claves or not paginas:
        return {"nivel": "ninguna", "frases": []}
    # («¿cuándo nació?», sin decir quién, no se puede buscar: lo mira más abajo)
    rs = {_raiz(w) for w in claves}
    verbos = {_raiz(_n(v)): _n(v)[:-1] for v in re.findall(r"\b\w{4,}ó\b", q.lower())}      # «pintó» → «pintado», «pintor»
    define = bool(re.match(r"^(y )?(que (es|son|era|eran|significa)|quien(es)? (es|son|fue|era|fueron)|hablame|explica|define|cuentame|dime que)", _n(q)))
    if not define and len(claves) < 2:
        return {"nivel": "ninguna", "frases": []}
    cand = []
    for i, p in enumerate(paginas):
        tit = {_raiz(w) for w in _n(re.sub(r"\(.*?\)", "", p["titulo"])).split() if w not in _VACIAS}
        for j, s in enumerate(_frases(p["texto"])[:14]):
            enteras = _n(s).split()
            ws = {_raiz(w) for w in enteras} | {r for r, v in verbos.items() if any(w.startswith(v) for w in enteras)}
            cub = len(rs & (ws | tit)) / len(rs)
            exacto = len(rs & tit) / max(1, len(rs | tit))
            propia = len((rs - tit) & ws) / max(1, len(rs - tit)) if rs - tit else 1.0
            # «recursividad» lleva al artículo «Recursión», que empieza diciendo «recursión, recursividad o…»
            alias = define and j == 0 and len(tit) == 1 and rs <= ws and {t[:5] for t in tit} == {r[:5] for r in rs}
            exacto = 1.0 if alias else exacto
            cand.append({"p": cub + 0.8 * exacto + 0.5 * propia - 0.06 * i - (0.05 if define else 0.01) * j, "cub": cub, "i": i, "j": j,
                         "exacto": exacto, "dentro": bool(tit) and tit <= rs, "alias": alias, "propia": propia, "texto": s, "titulo": p["titulo"], "url": p["url"]})
    if not cand:
        return {"nivel": "ninguna", "frases": []}
    if not define:
        try:                                       # el significado desempata: «¿cuándo…?» prefiere la frase con la fecha
            from app import lumi_embed as E
            top = sorted(cand, key=lambda c: -c["p"])[:24]
            r = E.rank(q, [c["texto"] for c in top], len(top)) if E.available() else None
            for idx, s in r or []:
                top[idx]["p"] += (s - 0.8) * 4
            cand = top
        except Exception:
            pass
        if re.match(r"^(y )?(cuando|en que (ano|siglo|fecha))\b", _n(q)):
            for c in cand:
                c["p"] += 0.5 if re.search(r"\b\d{3,4}\b|\bsiglo\b", c["texto"]) else -0.3
        if re.match(r"^(y )?cuant", _n(q)):
            for c in cand:
                c["p"] += 0.4 if re.search(r"\d|\b(dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|cien|mil)\b", c["texto"]) else -0.4
    cand.sort(key=lambda c: -c["p"])
    if not define:                                 # «Pena capital en Mongolia» no responde a «la capital de Mongolia»
        cand = [c for c in cand if c["dentro"] and c["propia"] >= 0.99 and c["cub"] >= 0.99] or cand
    elif re.match(r"^(y )?que ", _n(q)):            # «Relaciones de recursividad» no es la recursividad: manda la primera palabra
        cand = [c for c in cand if c["dentro"] or c["alias"] or _raiz(_n(c["titulo"]).split()[0]) in rs] or cand[:0]
        if not cand:
            return {"nivel": "relacionada", "frases": [], "cerca": [{"titulo": paginas[0]["titulo"], "url": paginas[0]["url"]}]}
    m = cand[0]
    # para «¿qué es X?» el artículo tiene que ser X; para lo demás, todas las palabras tienen que aparecer
    ok = (m["exacto"] >= 0.5 and m["cub"] >= 0.99) if define else (m["dentro"] and m["cub"] >= 0.99 and m["propia"] >= 0.99)
    if not ok:
        return {"nivel": "relacionada", "frases": [], "cerca": [{"titulo": m["titulo"], "url": m["url"]}]}
    if define:
        sel = [m] + [c for c in cand if c["i"] == m["i"] and c["j"] == m["j"] + 1][: k - 1]
        if len(m["texto"]) > 260:
            sel = [m]
    else:
        sel = [m]
    return {"nivel": "respaldada", "frases": [{x: c[x] for x in ("texto", "titulo", "url")} for c in sel]}


class PaginaIn(BaseModel):
    titulo: str = Field(min_length=1, max_length=200)
    texto: str = Field(max_length=20000)


class PreguntaIn(BaseModel):
    texto: str = Field(..., min_length=2, max_length=300)
    paginas: Optional[list[PaginaIn]] = Field(None, max_length=6)
    sin_red: bool = False


@router.post("/preguntar")
def preguntar(body: PreguntaIn, request: Request) -> dict:
    local_only(request)
    t0 = time.perf_counter()

    def fin(d: dict, **extra) -> dict:
        return {"nivel": "ninguna", "frases": [], "cache": False, **d, **extra, "ms": round((time.perf_counter() - t0) * 1000)}

    if not activo():
        return fin({}, motivo="apagado")
    q = re.sub(r"\s+", " ", body.texto).strip()
    ws = palabras(q)
    if not ws:
        return fin({}, motivo="vacia")
    motivo = privada(q)
    if motivo:
        return fin({}, motivo="privada", detalle=motivo)
    clave = _n(q)
    with _LOCK:
        d = _leer()
    if clave in d["preguntas"]:
        ps = [d["paginas"][t] for t in d["preguntas"][clave]["titulos"] if t in d["paginas"]]
        if ps:
            return fin(juzgar(q, ps), cache=True)
    if body.sin_red:                               # sin internet: lo que ya se leyó otras veces
        rs = {_raiz(w) for w in ws}
        ps = [p for p in d["paginas"].values() if rs & {_raiz(w) for w in _n(p["titulo"]).split()}][:6]
        return fin(juzgar(q, ps), cache=True, sin_red=True)
    if body.paginas is None:
        return fin({"nivel": "buscar"}, consulta=_consulta(q, ws))
    ps = _limpia(body.paginas)
    with _LOCK:
        d = _leer()
        ahora = time.time()
        for p in ps:
            d["paginas"][p["titulo"]] = {**p, "t": ahora}
        d["preguntas"][clave] = {"titulos": [p["titulo"] for p in ps], "t": ahora}
        _guardar(d)
    return fin(juzgar(q, ps))


@router.get("/estado")
def estado(request: Request) -> dict:
    local_only(request)
    d = _leer()
    f = _fichero()
    return {"activo": activo(), "paginas": len(d["paginas"]), "preguntas": len(d["preguntas"]), "kb": round(f.stat().st_size / 1024) if f.is_file() else 0}


@router.delete("/cache")
def borrar(request: Request) -> dict:
    local_only(request)
    with _LOCK:
        _fichero().unlink(missing_ok=True)
    return {"ok": True}
