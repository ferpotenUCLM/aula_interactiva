# -*- coding: utf-8 -*-
"""
Evidencia honesta y rápida (spec 053 · fase A). 100 % local.

1. Indice: las palabras y los n-gramas de cada fragmento se calculan UNA vez y se guardan en matrices dispersas. Antes se
   recalculaba todo en cada pregunta (≈1 s con 3000 fragmentos). Da el mismo orden que lumi_brain._rank y _rank_ngram, que se
   quedan como referencia y como respaldo. Al llegar fragmentos nuevos solo se analizan esos.
2. juzgar(): que un fragmento comparta una palabra con la pregunta no quiere decir que la responda («la capital del proyecto
   es el tiempo» no contesta «¿cuál es la capital de Mongolia?»). Cada candidato se puntúa con:
     · cobertura: qué parte de lo que importa de la pregunta (pesado por rareza) está en el fragmento;
     · significado: coseno de e5 entre la pregunta y el fragmento;
     · nombre propio que no sale en ningún sitio («Mongolia»): resta.
   Niveles: «respaldada» · «relacionada» (se parece, pero no lo prueba) · «ninguna».
   Los umbrales salen de tests/evidencia_gold.py: se ajustan con media lista y se comprueban con la otra media.
"""
from __future__ import annotations

import copy
import math
import re
import threading
from collections import Counter
from typing import Optional

import numpy as np

from app.config import Luego

sparse = Luego("scipy.sparse")

MAX_DOCS = 12000            # antes solo se miraban los 3000 fragmentos más recientes
UMBRAL = 0.80               # con e5: cobertura + PESO_SEM·(coseno − 0,80) a partir de aquí hay respuesta
PESO_SEM = 9.0
UMBRAL_PALABRAS = 0.55      # sin e5: solo cobertura (más prudente)
CASTIGO_NOMBRE = 0.30
# Palabras que forman la pregunta pero no dicen de qué va (además de las vacías de lumi_brain)
_PREGUNTA = set("""sirve sirven hace hacen funciona funcionan significa significan consiste usa usan utiliza utilizan existe existen
hay tiene tienen cuanto cuanta cuantos cuantas explica explicame define hablame diferencia diferencias entre llama llaman paso pasaba
pasa hizo dijeron decia fue eran esta estan dia dias vez veces cosa cosas algo vimos visto clase clases profe apuntes sobre acerca
puede pueden quien quienes donde cuando ser sido hacia tipo tipos""".split())


class Indice:
    """Palabras y n-gramas de una lista de fragmentos, listos para buscar.
    poner() devuelve una foto fija: si otra petición (o el precalentado) pone otros fragmentos mientras tanto, la tuya no cambia."""

    def __init__(self):
        self._lock = threading.RLock()
        self._voc: dict[str, int] = {}
        self._gvoc: dict[str, int] = {}
        self._cache: dict[str, tuple] = {}
        self._firma = None
        self.docs: list[dict] = []
        self.analizados = 0                      # cuántos fragmentos se han analizado en total (para las pruebas)

    @staticmethod
    def _clave(d: dict) -> str:
        return (d.get("who") or "") + " " + d["text"]

    def _analiza(self, texto: str) -> tuple:
        from app import lumi_brain as B
        w, g = Counter(B._tok(texto)), B._grams(texto)
        iw = np.fromiter((self._voc.setdefault(x, len(self._voc)) for x in w), np.int32, len(w))
        ig = np.fromiter((self._gvoc.setdefault(x, len(self._gvoc)) for x in g), np.int32, len(g))
        self.analizados += 1
        return (iw, np.fromiter(w.values(), np.float32, len(w)), sum(w.values()),
                ig, 1 + np.log(np.fromiter(g.values(), np.float32, len(g))) if g else np.zeros(0, np.float32))

    def poner(self, docs: list[dict]) -> "Indice":
        with self._lock:
            claves = [self._clave(d) for d in docs]
            firma = (len(claves), hash(tuple(claves)))
            self.docs = docs
            if firma == self._firma:
                return copy.copy(self)
            filas = []
            for k in claves:
                f = self._cache.get(k)
                if f is None:
                    f = self._cache[k] = self._analiza(k)
                filas.append(f)
            if len(self._cache) > 2 * len(claves) + 2000:          # lo borrado no se queda en memoria para siempre
                vivos = set(claves)
                self._cache = {k: v for k, v in self._cache.items() if k in vivos}
            n = len(filas)

            def matriz(i, j, ancho):
                largo = np.fromiter((len(f[i]) for f in filas), np.int64, n)
                ptr = np.concatenate([[0], np.cumsum(largo)])
                idx = np.concatenate([f[i] for f in filas]) if n else np.zeros(0, np.int32)
                val = np.concatenate([f[j] for f in filas]) if n else np.zeros(0, np.float32)
                return sparse.csr_matrix((val.astype(np.float64), idx, ptr), shape=(n, max(1, ancho)))
            W, G = matriz(0, 1, len(self._voc)), matriz(3, 4, len(self._gvoc))
            self._W, self._G = W.tocsc(), G.tocsc()
            self._largo = np.fromiter((f[2] for f in filas), np.float64, n)
            self._df = np.diff(self._W.indptr)
            self._gidf = np.log(1 + n / (1 + np.diff(self._G.indptr)))
            cuad = G.copy()
            cuad.data = (cuad.data * self._gidf[cuad.indices]) ** 2
            self._norma = np.sqrt(np.asarray(cuad.sum(axis=1)).ravel())
            self._norma[self._norma == 0] = 1.0
            self._lista = list(self._voc)              # la palabra número j (el vocabulario puede seguir creciendo después)
            self._firma = firma
            return copy.copy(self)

    def _id(self, w: str) -> Optional[int]:
        j = self._voc.get(w)
        return j if j is not None and j < len(self._lista) else None

    def _col(self, M, j: int):
        a, b = M.indptr[j], M.indptr[j + 1]
        return M.indices[a:b], M.data[a:b]

    def _mejores(self, s: np.ndarray, minimo: float, k: int, estricto: bool) -> list[int]:
        ok = np.flatnonzero(s > minimo if estricto else s >= minimo)
        return [int(i) for i in ok[np.argsort(-s[ok], kind="stable")][:k]]

    def palabras(self, q: str, k: int = 20) -> list[dict]:
        """BM25, igual que lumi_brain._rank."""
        from app import lumi_brain as B
        n = len(self.docs)
        ids = [j for j in map(self._id, sorted(set(B._tok(q)))) if j is not None]
        if not n or not ids:
            return []
        avg = self._largo.sum() / n or 1.0
        s = np.zeros(n)
        for j in ids:
            fil, tf = self._col(self._W, j)
            idf = math.log(1 + (n - self._df[j] + 0.5) / (self._df[j] + 0.5))
            s[fil] += idf * tf * 2.2 / (tf + 1.2 * (0.25 + 0.75 * self._largo[fil] / avg))
        return [self.docs[i] for i in self._mejores(s, 0, k, True)]

    def ngramas(self, q: str, k: int = 20) -> list[dict]:
        """Coseno TF-IDF de n-gramas, igual que lumi_brain._rank_ngram."""
        from app import lumi_brain as B
        n, qg = len(self.docs), B._grams(q)
        if not n or not qg:
            return []
        s, qn = np.zeros(n), 0.0
        for g, f in qg.items():
            j = self._gvoc.get(g)
            idf = self._gidf[j] if j is not None and j < len(self._gidf) else math.log(1 + n)
            v = (1 + math.log(f)) * idf
            qn += v * v
            if j is not None and j < len(self._gidf):
                fil, tf = self._col(self._G, j)
                s[fil] += v * tf * idf
        s /= (math.sqrt(qn) or 1.0) * self._norma
        return [self.docs[i] for i in self._mejores(s, B._NGRAM_MIN, k, False)]

    def variantes(self, w: str) -> dict[str, float]:
        """Palabras del índice que son «la misma» que w: igual, o la misma raíz («foto» ~ «fotografía»)."""
        j0 = self._id(w)
        esta = j0 is not None and self._df[j0] > 0
        out = {w: 1.0} if esta else {}
        if len(w) >= 4 and not w.isdigit():
            # si la palabra existe tal cual, solo cuentan las que la continúan («cuesta» no es «cuestión»)
            corte = w if esta or len(w) <= 6 else w[:math.ceil(len(w) * 0.75)]
            out.update({v: 0.8 for j, v in enumerate(self._lista) if v.startswith(corte) and v != w
                        and self._df[j] and len(v) - len(corte) <= 6})
        return out

    def rareza(self, w: str) -> float:
        n = len(self.docs)
        j = self._id(w)
        df = int(self._df[j]) if j is not None else 0
        return math.log(1 + (n - df + 0.5) / (df + 0.5))


_INDICES: dict[str, Indice] = {}


def indice(nombre: str, docs: list[dict]) -> Indice:
    return _INDICES.setdefault(nombre, Indice()).poner(docs)


def _nombres_propios(q: str) -> set[str]:
    """Palabras en mayúscula que no abren la frase: «Mongolia», «Kruskal»."""
    from app import lumi_brain as B
    out: set = set()
    for frase in re.split(r"[.!?¿¡:]+", q):
        for w in re.findall(r"\w+", frase)[1:]:
            if w[0].isupper():
                out.update(B._tok(w))
    return out


def clave_pregunta(q: str) -> list[str]:
    from app import lumi_brain as B
    toks = list(dict.fromkeys(B._tok(q)))
    return [t for t in toks if t not in _PREGUNTA] or toks


_VENTANA = 40


def _ventanas(d: dict) -> list[set[str]]:
    """Las palabras de cada tramo de ~40 palabras. En un fragmento largo, que dos palabras de la pregunta salgan a un minuto
    de distancia es casualidad. Quien habla y la sección de los apuntes valen para todos los tramos."""
    from app import lumi_brain as B
    fijo = set(B._tok((d.get("who") or "") + " " + ((d.get("ref") or {}).get("seccion") or "")))
    ws = d["text"].split()
    paso = _VENTANA // 2
    return [fijo | set(B._tok(" ".join(ws[i:i + _VENTANA]))) for i in range(0, max(1, len(ws) - paso), paso)]


_ENUMERA = re.compile(r"\b(y|e|o|entre|diferencias?)\b|,", re.I)


def juzgar(q: str, cands: list[dict], ix: Indice) -> dict:
    """{'nivel', 'hits': los que responden, 'cerca': los que solo se parecen, 'puntos': la mejor puntuación, 'faltan'}"""
    if not cands:
        return {"nivel": "ninguna", "hits": [], "cerca": [], "puntos": 0.0, "faltan": []}
    toks = clave_pregunta(q)
    var = {t: ix.variantes(t) for t in toks}
    peso = {t: ix.rareza(max(v, key=v.get) if v else t) for t, v in var.items()}
    total = sum(peso.values()) or 1.0
    sem = _coseno(q, cands)
    ajenos = [t for t in _nombres_propios(q) if t in toks and not var.get(t)]
    filas = []
    for i, d in enumerate(cands):
        cob, tiene = -1.0, {}
        for w in _ventanas(d):
            tt = {t: max((p for v, p in var[t].items() if v in w), default=0.0) for t in toks}
            c = sum(peso[t] * tt[t] for t in toks) / total
            if c > cob:
                cob, tiene = c, tt
        s = cob if sem is None else cob + PESO_SEM * (max(0.70, float(sem[i])) - 0.80)
        filas.append((s - (CASTIGO_NOMBRE if ajenos else 0), cob, {t for t in toks if tiene[t]}, d))
    lim = UMBRAL_PALABRAS if sem is None else UMBRAL
    mejor = max(f[0] for f in filas)
    hits = [f for f in filas if f[0] >= lim]
    if not hits and len(toks) >= 2 and not ajenos and _ENUMERA.search(q):
        # «include y extend»: ninguno lo tiene todo, pero entre dos fragmentos sí
        a = [f for f in filas if f[1] >= 0.4]
        juntos = set().union(*(f[2] for f in a)) if a else set()
        if juntos == set(toks):
            hits = a
    if hits:
        # contexto: los que casi llegan también acompañan, detrás y en el orden de la búsqueda
        resto = [f for f in filas if f not in hits and f[0] >= lim - 0.25]
        nivel = "respaldada"
    else:
        resto = [f for f in filas if f[1] > 0.15 or f[0] >= lim - 0.25]
        nivel = "relacionada" if resto else "ninguna"
    vistas = set().union(*(f[2] for f in filas))
    return {"nivel": nivel, "hits": [f[3] for f in hits], "cerca": [f[3] for f in resto], "puntos": round(mejor, 3),
            "faltan": [t for t in toks if t not in vistas]}


def _coseno(q: str, cands: list[dict]) -> Optional[np.ndarray]:
    try:
        from app import lumi_embed as E
        if not E.available():
            return None
        return E.embed([d["text"] for d in cands], "passage") @ E.embed([q], "query")[0]
    except Exception:
        return None


def buscar(q: str, docs: list[dict], fts: list[dict], k: int = 6, nombre: str = "clase") -> dict:
    """Búsqueda híbrida con el índice + juicio de la evidencia."""
    from app import lumi_brain as B
    ix = indice(nombre, docs)
    cands = B._hybrid(q, docs, fts, max(k, 10), ix)
    j = juzgar(q, cands, ix)
    j["hits"], j["cerca"] = j["hits"][:k], j["cerca"][:k]
    return j
