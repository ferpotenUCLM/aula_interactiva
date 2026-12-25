# -*- coding: utf-8 -*-
"""
Modelos clásicos y pequeños, 100 % locales (spec 012 · fase A). Sin descargas: son matemáticas.

  * TextRank (Mihalcea y Tarau, 2004): resumen extractivo con PageRank sobre un grafo de frases.
  * YAKE (Campos et al., 2018/2020): palabras clave de un solo texto, sin entrenamiento ni corpus.
  * BKT — Bayesian Knowledge Tracing (Corbett y Anderson, 1995): probabilidad de que se domine un concepto.
  * Rasch / TRI de un parámetro (Rasch, 1960): dificultad de cada pregunta y habilidad de cada alumno.
  * FSRS-4.5 (Ye et al., 2023): repaso espaciado con estabilidad y dificultad de la memoria (sustituye a SM-2).
"""
from __future__ import annotations

import functools
import math
import re
import unicodedata
from collections import Counter, defaultdict
from typing import Iterable, Optional


@functools.lru_cache(maxsize=30000)                     # spec 061: la Crónica pide las mismas frases decenas de miles de veces
def _norm(t: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", str(t).lower()) if unicodedata.category(c) != "Mn")


_WORD = re.compile(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]+(?:[-'][A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9]+)*")
_SENT = re.compile(r"(?<=[.!?…])\s+|\n+")


def _stop() -> set:
    try:
        from app.lumi_brain import _TOPIC_STOP
        return set(_TOPIC_STOP)
    except Exception:
        return set()


def sentences(texts: Iterable[str], lo: int = 6, hi: int = 40) -> list[str]:
    out = []
    for t in texts:
        for s in _SENT.split(re.sub(r"[ \t]+", " ", str(t)).strip()):
            s = s.strip()
            if lo <= len(s.split()) <= hi:
                out.append(s)
    return out


# ── TextRank ─────────────────────────────────────────────────────────────────
def _content(s: str, stop: set) -> set:
    return {_norm(w)[:7] for w in _WORD.findall(s) if len(w) >= 4 and _norm(w) not in stop}


def pagerank(weights: list[dict[int, float]], d: float = 0.85, iters: int = 60, tol: float = 1e-6) -> list[float]:
    """PageRank ponderado sobre una lista de adyacencia {vecino: peso}."""
    n = len(weights)
    if not n:
        return []
    out_sum = [sum(w.values()) or 1.0 for w in weights]
    incoming: list[list[tuple[int, float]]] = [[] for _ in range(n)]
    for i, w in enumerate(weights):
        for j, v in w.items():
            incoming[j].append((i, v / out_sum[i]))
    r = [1.0 / n] * n
    for _ in range(iters):
        new = [(1 - d) / n + d * sum(r[i] * v for i, v in incoming[j]) for j in range(n)]
        if sum(abs(a - b) for a, b in zip(new, r)) < tol:
            return new
        r = new
    return r


def textrank(texts: Iterable[str], n: int = 5) -> list[str]:
    """Las n frases más centrales, en su orden original y sin repetir la misma idea."""
    sents = sentences(texts)
    if not sents:
        return []
    stop = _stop()
    bags = [_content(s, stop) for s in sents]
    weights: list[dict[int, float]] = [{} for _ in sents]
    for i in range(len(sents)):
        if len(bags[i]) < 2:
            continue
        for j in range(i + 1, len(sents)):
            common = len(bags[i] & bags[j])
            if common and len(bags[j]) >= 2:
                w = common / (math.log(len(bags[i]) + 1) + math.log(len(bags[j]) + 1))
                weights[i][j] = weights[j][i] = w
    score = pagerank(weights)
    pick: list[int] = []
    for i in sorted(range(len(sents)), key=lambda k: -score[k]):
        if not bags[i]:
            continue
        if any(len(bags[i] & bags[j]) >= max(3, .6 * len(bags[i])) for j in pick):
            continue
        pick.append(i)
        if len(pick) >= n:
            break
    return [sents[i] for i in sorted(pick)]


# ── YAKE ─────────────────────────────────────────────────────────────────────
def yake(texts: Iterable[str], n: int = 8, max_ngram: int = 3, window: int = 2, common=None) -> list[str]:
    """Palabras clave por rasgos estadísticos del propio texto: mayúsculas, posición, frecuencia, contexto y
    dispersión entre frases. Menor puntuación = más importante (como en el artículo original)."""
    stop = _stop()
    sents = [s for s in (x.strip() for t in texts for x in _SENT.split(str(t))) if s]
    if not sents:
        return []
    toks_per = [_WORD.findall(s) for s in sents]
    tf: Counter = Counter()
    tf_upper: Counter = Counter()
    pos: dict = defaultdict(list)
    in_sent: dict = defaultdict(set)
    left: dict = defaultdict(set)
    right: dict = defaultdict(set)
    surface: dict = defaultdict(Counter)
    for si, toks in enumerate(toks_per):
        for ti, w in enumerate(toks):
            k = _norm(w)
            if k in stop or len(k) < 3 or k.isdigit():
                continue
            tf[k] += 1
            surface[k][w] += 1
            if (w[0].isupper() and ti > 0) or (w.isupper() and len(w) > 1):
                tf_upper[k] += 1
            pos[k].append(si)
            in_sent[k].add(si)
            for j in range(max(0, ti - window), ti):
                left[k].add(_norm(toks[j]))
            for j in range(ti + 1, min(len(toks), ti + 1 + window)):
                right[k].add(_norm(toks[j]))
    if not tf:
        return []
    vals = list(tf.values())
    mean = sum(vals) / len(vals)
    sd = math.sqrt(sum((v - mean) ** 2 for v in vals) / len(vals))
    maxtf = max(vals)
    S: dict = {}
    for k, f in tf.items():
        t_case = max(tf_upper[k], 0) / (1 + math.log(f))
        t_pos = math.log(math.log(3 + sorted(pos[k])[len(pos[k]) // 2]))
        t_freq = f / (mean + sd)
        wl, wr = len(left[k]) / f, len(right[k]) / f
        t_rel = 1 + (wl + wr) * f / maxtf
        t_diff = len(in_sent[k]) / len(sents)
        S[k] = (t_rel * t_pos) / (t_case + t_freq / t_rel + t_diff / t_rel)
    # spec 012: las palabras muy corrientes del español («volver», «diferentes») pesan menos que los términos de la materia
    pen: dict = {}
    if common is None:
        try:
            from app.lumi_jerga import commonness as common
        except Exception:
            common = None
    if common:
        for k, w in ((k, surface[k].most_common(1)[0][0]) for k in S):
            if not w.isupper():
                pen[k] = 1 + max(0.0, common(w) - 3.5) * 1.5
    # candidatos de 1 a max_ngram palabras sin palabras vacías en los bordes
    cand: Counter = Counter()
    form: dict = {}
    for toks in toks_per:
        ks = [_norm(w) for w in toks]
        for i in range(len(toks)):
            for L in range(1, max_ngram + 1):
                if i + L > len(toks):
                    break
                g = ks[i:i + L]
                if g[0] not in S or g[-1] not in S or any(x.isdigit() for x in g):
                    continue
                key = " ".join(g)
                cand[key] += 1
                form.setdefault(key, " ".join(toks[i:i + L]))
    score = {}
    for key, f in cand.items():
        ws = key.split()
        inner = [S[w] for w in ws if w in S]
        prod = math.prod(inner)
        score[key] = prod / (f * (1 + sum(inner))) * (pen.get(key, 1.0) if len(ws) == 1 else 1.0)
    out: list[str] = []
    for key in sorted(score, key=lambda k: score[k]):
        if len(key.split()) > 1 and cand[key] < 2:
            continue                                   # las frases de varias palabras tienen que repetirse
        if any(_similar(key, o) for o in out):
            continue
        out.append(key)
        if len(out) >= n:
            break
    pretty = []
    for key in out:
        w = form[key]
        if " " not in key:
            w = surface[key].most_common(1)[0][0]
        pretty.append(w if w.isupper() else w[:1].upper() + w[1:])
    return pretty


def _similar(a: str, b: str) -> bool:
    if a in b or b in a:
        return True
    sa, sb = set(a.split()), set(b.split())
    return len(sa & sb) / max(1, min(len(sa), len(sb))) >= .6 and len(sa & sb) > 0 and (len(sa) > 1 or len(sb) > 1)


# ── BKT: dominio de un concepto ──────────────────────────────────────────────
BKT_DEFAULT = {"p0": 0.3, "learn": 0.15, "slip": 0.1, "guess": 0.25}


def bkt_update(p: float, correct: bool, learn: float = .15, slip: float = .1, guess: float = .25) -> float:
    """Una respuesta: posterior bayesiano de «lo sabe» y transición de aprendizaje."""
    if correct:
        post = p * (1 - slip) / (p * (1 - slip) + (1 - p) * guess)
    else:
        post = p * slip / (p * slip + (1 - p) * (1 - guess))
    return post + (1 - post) * learn


def bkt(seq: Iterable[bool], **kw) -> float:
    prm = {**BKT_DEFAULT, **kw}
    p = prm["p0"]
    for c in seq:
        p = bkt_update(p, bool(c), prm["learn"], prm["slip"], prm["guess"])
    return p


def mastery(responses: list[dict]) -> list[dict]:
    """responses: {sid, concept, correct, ts}. Por concepto: media de la probabilidad BKT de cada alumno."""
    by: dict = defaultdict(lambda: defaultdict(list))
    topic: dict = {}
    for r in sorted(responses, key=lambda r: r.get("ts", "")):
        c = (r.get("concept") or "").strip()
        if not c:
            continue
        by[c][r["sid"]].append(bool(r["correct"]))
        if r.get("topic"):
            topic[c] = r["topic"]
    out = []
    for c, people in by.items():
        ps = [bkt(seq) for seq in people.values()]
        n = sum(len(s) for s in people.values())
        ok = sum(sum(s) for s in people.values())
        m = sum(ps) / len(ps)
        out.append({"concept": c, "topic": topic.get(c, ""), "mastery": round(m, 2), "students": len(ps),
                    "answers": n, "accuracy": round(ok / n, 2),
                    "level": "dominado" if m >= .8 else "en camino" if m >= .5 else "flojo"})
    return sorted(out, key=lambda x: x["mastery"])


# ── Rasch (TRI de un parámetro) ──────────────────────────────────────────────
def rasch(responses: list[dict], iters: int = 300, lr: float = .05, reg: float = .02) -> dict:
    """Ajuste conjunto por máxima verosimilitud (con una pequeña regularización para datos escasos).
    responses: {sid, item, correct}. Devuelve dificultad b de cada pregunta (logits; > 0 = difícil) y θ de cada alumno."""
    items = sorted({r["item"] for r in responses})
    people = sorted({r["sid"] for r in responses})
    if not items or not people:
        return {"items": {}, "people": {}}
    ii = {k: i for i, k in enumerate(items)}
    pi = {k: i for i, k in enumerate(people)}
    data = [(pi[r["sid"]], ii[r["item"]], 1.0 if r["correct"] else 0.0) for r in responses]
    th = [0.0] * len(people)
    b = [0.0] * len(items)
    for _ in range(iters):
        gth = [-reg * t for t in th]
        gb = [-reg * x for x in b]
        for p, i, y in data:
            pr = 1 / (1 + math.exp(-(th[p] - b[i])))
            gth[p] += y - pr
            gb[i] -= y - pr
        th = [t + lr * g for t, g in zip(th, gth)]
        b = [x + lr * g for x, g in zip(b, gb)]
        m = sum(b) / len(b)                       # identificación: dificultad media 0
        b = [x - m for x in b]
        th = [t - m for t in th]
    return {"items": dict(zip(items, b)), "people": dict(zip(people, th))}


def item_report(responses: list[dict], meta: Optional[dict] = None) -> list[dict]:
    """Por pregunta: % de aciertos, dificultad Rasch y avisos (demasiado fácil, imposible, posiblemente confusa)."""
    meta = meta or {}
    fit = rasch(responses)
    th = fit["people"]
    by: dict = defaultdict(list)
    for r in responses:
        by[r["item"]].append(r)
    # puntuación total de cada alumno, para la correlación punto-biserial
    total: Counter = Counter()
    count: Counter = Counter()
    for r in responses:
        total[r["sid"]] += int(bool(r["correct"]))
        count[r["sid"]] += 1
    out = []
    for item, rs in by.items():
        n = len(rs)
        p = sum(bool(r["correct"]) for r in rs) / n
        rest = [(total[r["sid"]] - int(bool(r["correct"]))) / max(1, count[r["sid"]] - 1) for r in rs]
        ys = [1.0 if r["correct"] else 0.0 for r in rs]
        pb = _corr(ys, rest)
        flags = []
        if n >= 5 and p >= .95:
            flags.append("demasiado fácil")
        if n >= 5 and p <= .1:
            flags.append("casi nadie la acierta")
        if n >= 8 and pb is not None and pb < -.1:
            flags.append("posiblemente confusa: la fallan quienes más saben")
        b = fit["items"].get(item, 0.0)
        out.append({"item": item, **meta.get(item, {}), "n": n, "p": round(p, 2), "difficulty": round(b, 2),
                    "label": "difícil" if b > .8 else "fácil" if b < -.8 else "media",
                    "discrimination": None if pb is None else round(pb, 2), "flags": flags,
                    "ability_mean": round(sum(th.get(r["sid"], 0) for r in rs) / n, 2)})
    return sorted(out, key=lambda x: -x["difficulty"])


def _corr(a: list[float], b: list[float]) -> Optional[float]:
    n = len(a)
    if n < 3:
        return None
    ma, mb = sum(a) / n, sum(b) / n
    va = sum((x - ma) ** 2 for x in a)
    vb = sum((x - mb) ** 2 for x in b)
    if va == 0 or vb == 0:
        return None
    return sum((x - ma) * (y - mb) for x, y in zip(a, b)) / math.sqrt(va * vb)


# ── FSRS-4.5 ─────────────────────────────────────────────────────────────────
FSRS_W = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461,
          2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755]
DECAY, FACTOR = -0.5, 19 / 81                 # R(t, S) = (1 + FACTOR·t/S)^DECAY  →  R(S, S) = 0,9
AGAIN, HARD, GOOD, EASY = 1, 2, 3, 4


def retrievability(elapsed_days: float, stability: float) -> float:
    return (1 + FACTOR * max(0.0, elapsed_days) / max(stability, 0.01)) ** DECAY


def next_interval(stability: float, retention: float = 0.9, maximum: int = 365) -> int:
    days = stability / FACTOR * (retention ** (1 / DECAY) - 1)
    return int(min(maximum, max(1, round(days))))


def _d0(g: int, w=FSRS_W) -> float:
    return min(10.0, max(1.0, w[4] - (g - 3) * w[5]))


def fsrs_review(state: Optional[dict], rating: int, elapsed_days: float, w=FSRS_W, scale: float = 1.0) -> dict:
    """state: {stability, difficulty} o None si la tarjeta es nueva. rating 1–4. Devuelve el nuevo estado y la
    probabilidad de recuerdo que predecía el modelo justo antes de responder (para calibrarlo con tus repasos)."""
    g = min(4, max(1, int(rating)))
    if not state or not state.get("stability"):
        s = w[g - 1] * scale
        return {"stability": s, "difficulty": _d0(g, w), "r_pred": None}
    s, d = float(state["stability"]), float(state["difficulty"])
    r = retrievability(elapsed_days, s)
    d2 = d - w[6] * (g - 3)
    d2 = w[7] * _d0(4, w) + (1 - w[7]) * d2
    d2 = min(10.0, max(1.0, d2))
    if g == AGAIN:
        s2 = w[11] * d ** (-w[12]) * ((s + 1) ** w[13] - 1) * math.exp(w[14] * (1 - r))
        s2 = min(s2, s)
    else:
        hard = w[15] if g == HARD else 1.0
        easy = w[16] if g == EASY else 1.0
        s2 = s * (math.exp(w[8]) * (11 - d) * s ** (-w[9]) * (math.exp(w[10] * (1 - r)) - 1) * hard * easy + 1)
    return {"stability": max(0.1, s2), "difficulty": d2, "r_pred": r}


def rating_from_grade(grade: int) -> int:
    """La interfaz de Lumi usaba la escala SM-2 (0–5): 1 otra vez · 3 difícil · 4 bien · 5 fácil."""
    return AGAIN if grade < 3 else HARD if grade == 3 else GOOD if grade == 4 else EASY


def from_sm2(ef: float, interval: int) -> dict:
    """Paso de una tarjeta antigua (SM-2) a FSRS sin perder lo aprendido."""
    return {"stability": max(0.5, float(interval or 0) or 0.5), "difficulty": min(10.0, max(1.0, 5 + (2.5 - ef) * 3.3))}


def calibrate(log: list[dict]) -> float:
    """Ajuste personal: un factor de escala de la estabilidad que hace que el modelo prediga TU tasa de recuerdo
    (minimiza la pérdida logarítmica). log: {elapsed, stability, recalled}. Con menos de 30 repasos, 1,0."""
    data = [(x["elapsed"], x["stability"], 1.0 if x["recalled"] else 0.0) for x in log if x.get("stability")]
    if len(data) < 30:
        return 1.0
    best, best_k = None, 1.0
    for k in [0.4 + 0.05 * i for i in range(41)]:          # 0,4 … 2,4
        loss = 0.0
        for t, s, y in data:
            r = min(.999, max(.001, retrievability(t, s * k)))
            loss -= y * math.log(r) + (1 - y) * math.log(1 - r)
        if best is None or loss < best:
            best, best_k = loss, k
    return round(best_k, 2)


# ── Louvain (Blondel et al., 2008): comunidades en un grafo ponderado ────────
def louvain(n: int, edges: dict, max_levels: int = 10) -> list[int]:
    """edges: {(i, j): peso} no dirigido (i != j). Devuelve la comunidad de cada nodo (0..k-1, por tamaño)."""
    node_comm = list(range(n))
    cur_n, cur_edges = n, {k: v for k, v in edges.items() if v > 0 and k[0] != k[1]}
    mapping = list(range(n))                       # nodo original -> nodo del nivel actual
    for _ in range(max_levels):
        adj: list[dict] = [dict() for _ in range(cur_n)]
        loops = [0.0] * cur_n
        for (i, j), w in cur_edges.items():
            if i == j:
                loops[i] += w
                continue
            adj[i][j] = adj[i].get(j, 0) + w
            adj[j][i] = adj[j].get(i, 0) + w
        k = [sum(a.values()) + 2 * loops[i] for i, a in enumerate(adj)]
        m2 = sum(k)
        if m2 == 0:
            break
        comm = list(range(cur_n))
        tot = k[:]
        moved, improved = True, False
        while moved:
            moved = False
            for i in range(cur_n):
                ci = comm[i]
                links: dict = {}
                for j, w in adj[i].items():
                    links[comm[j]] = links.get(comm[j], 0) + w
                tot[ci] -= k[i]
                best, gain = ci, links.get(ci, 0) - tot[ci] * k[i] / m2
                for c, w in links.items():
                    g = w - tot[c] * k[i] / m2
                    if g > gain + 1e-12:
                        best, gain = c, g
                tot[best] += k[i]
                if best != ci:
                    comm[i] = best
                    moved = improved = True
        if not improved:
            break
        ids = {c: x for x, c in enumerate(dict.fromkeys(comm))}
        comm = [ids[c] for c in comm]
        mapping = [comm[mapping[o]] for o in range(n)]
        agg: dict = {}
        for (i, j), w in cur_edges.items():
            a, b = sorted((comm[i], comm[j]))
            agg[(a, b)] = agg.get((a, b), 0) + w
        for i in range(cur_n):
            if loops[i]:
                agg[(comm[i], comm[i])] = agg.get((comm[i], comm[i]), 0) + loops[i]
        cur_n, cur_edges = len(ids), agg
    node_comm = mapping
    size = Counter(node_comm)
    order = {c: x for x, (c, _) in enumerate(sorted(size.items(), key=lambda kv: -kv[1]))}
    return [order[c] for c in node_comm]


# ── Crónica del curso (spec 016): giros temáticos y métricas de evaluación ───────
def js_divergence(p: dict, q: dict) -> float:
    """Divergencia de Jensen-Shannon en base 2 entre dos distribuciones (recuentos sin normalizar). 0 = iguales, 1 = disjuntas."""
    import math
    P, Q = sum(p.values()), sum(q.values())
    if not P or not Q:
        return 0.0
    js = 0.0
    for k in set(p) | set(q):
        a, b = p.get(k, 0) / P, q.get(k, 0) / Q
        m = (a + b) / 2
        if a:
            js += .5 * a * math.log2(a / m)
        if b:
            js += .5 * b * math.log2(b / m)
    return max(0.0, min(1.0, js))


def change_points(dists: list[dict], history: int = 3, min_js: float = .45, k: float = .5) -> list[dict]:
    """Compara cada clase con la mezcla de las `history` anteriores. Es un giro si la divergencia supera
    max(min_js, media + k·desviación) de todas las comparaciones: lo raro respecto al propio curso."""
    scores: list[Optional[float]] = [None]
    for i in range(1, len(dists)):
        prev: Counter = Counter()
        for d in dists[max(0, i - history):i]:
            tot = sum(d.values())
            for t, v in d.items():
                prev[t] += v / tot if tot else 0
        scores.append(js_divergence(dists[i], prev) if dists[i] and prev else None)
    vals = [s for s in scores if s is not None]
    thr = min_js
    if len(vals) >= 4:
        mean = sum(vals) / len(vals)
        std = (sum((v - mean) ** 2 for v in vals) / len(vals)) ** .5
        thr = max(min_js, mean + k * std)
    return [{"js": None if s is None else round(s, 3), "shift": s is not None and s >= thr, "threshold": round(thr, 3)} for s in scores]


def recall_at_k(ranked: list, relevant: set, k: int) -> float:
    """Recall@K normalizado: se divide entre min(K, relevantes), para que con muchos relevantes el máximo siga siendo 1."""
    return len(set(ranked[:k]) & relevant) / min(k, len(relevant)) if relevant else 0.0


def mrr(ranked: list, relevant: set) -> float:
    for i, x in enumerate(ranked, 1):
        if x in relevant:
            return 1 / i
    return 0.0


def prf(found: set, truth: set) -> dict:
    tp = len(found & truth)
    p = tp / len(found) if found else (1.0 if not truth else 0.0)
    r = tp / len(truth) if truth else 1.0
    return {"precision": round(p, 3), "recall": round(r, 3), "f1": round(2 * p * r / (p + r), 3) if p + r else 0.0}


def textrank_scores(sents: list[str]) -> list[float]:
    """Puntuación TextRank de CADA frase dada (sin filtrar ni reordenar): para recortar un texto hasta un presupuesto."""
    if not sents:
        return []
    stop = _stop()
    bags = [_content(s, stop) for s in sents]
    weights: list[dict[int, float]] = [{} for _ in sents]
    for i in range(len(sents)):
        if not bags[i]:
            continue
        for j in range(i + 1, len(sents)):
            common = len(bags[i] & bags[j])
            if common and bags[j]:
                w = common / (math.log(len(bags[i]) + 1) + math.log(len(bags[j]) + 1))
                weights[i][j] = weights[j][i] = w
    return pagerank(weights)
