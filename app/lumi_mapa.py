# -*- coding: utf-8 -*-
"""
Mapa del curso (spec 013 R4), 100 % local.

Nodos: los conceptos de clase (study_concepts) del curso activo. Aristas:
  * coaparición: los dos se nombran en la misma clase con menos de 3 minutos de diferencia (peso = veces);
  * significado: definiciones parecidas según los embeddings locales (si el modelo está instalado).
PageRank dice qué conceptos son centrales (los que sostienen a otros); Louvain agrupa en temas;
los conceptos sin ninguna arista son «sueltos»: nunca se relacionaron con nada.
"""
from __future__ import annotations

import re
from collections import defaultdict
from datetime import datetime

import numpy as np
from fastapi import APIRouter, Request

from app import lumi_ml as M
from app.lumi_share import local_only

router = APIRouter(prefix="/aprendizaje", tags=["aprendizaje"])

WINDOW = 180          # segundos
SEM_MIN = 0.88        # coseno mínimo; además solo el 10 % de parejas más parecidas (e5 comprime las similitudes)


def _concepts() -> list[dict]:
    from app.lumi_cursos import allowed_sessions
    from app.lumi_study import _tx
    allow = allowed_sessions()
    with _tx() as c:
        rows = [dict(r) for r in c.execute("SELECT term, definition, session, topic FROM study_concepts WHERE status='ok' ORDER BY id")]
    seen, out = set(), []
    for r in rows:
        k = M._norm(r["term"]).strip()
        if not k or k in seen or (allow is not None and r["session"] not in allow):
            continue
        seen.add(k)
        out.append({**r, "key": k})
    return out


def _ts(s: str):
    try:
        return datetime.fromisoformat(str(s)[:19])
    except Exception:
        return None


def build() -> dict:
    nodes = _concepts()
    n = len(nodes)
    edges: dict = defaultdict(float)
    kinds: dict = defaultdict(set)
    if n >= 2:
        from app.lumi_concepts import _docs_by_session
        from app.lumi_cursos import allowed_sessions
        allow = allowed_sessions()
        pats = [re.compile(r"\b" + re.escape(nd["key"]) + r"(?:es|s)?\b") for nd in nodes]
        for ses, docs in _docs_by_session().items():
            if allow is not None and ses not in allow:
                continue
            hits = []                                         # (instante, concepto)
            for d in docs:
                t = _ts(d.get("ts"))
                if not t:
                    continue
                txt = M._norm(d.get("text", ""))
                for i, p in enumerate(pats):
                    if p.search(txt):
                        hits.append((t, i))
            hits.sort()
            for a in range(len(hits)):
                for b in range(a + 1, len(hits)):
                    if (hits[b][0] - hits[a][0]).total_seconds() > WINDOW:
                        break
                    i, j = sorted((hits[a][1], hits[b][1]))
                    if i != j:
                        edges[(i, j)] += 1
                        kinds[(i, j)].add("clase")
        from app import lumi_embed as E
        if E.available():
            m = E.embed([f"{nd['term']}: {nd['definition']}" for nd in nodes], "query")
            sim = m @ m.T
            cut = max(SEM_MIN, float(np.percentile(sim[np.triu_indices(n, 1)], 90)))
            for i in range(n):
                for j in range(i + 1, n):
                    if sim[i, j] >= cut:
                        edges[(i, j)] += 2 * float(sim[i, j] - cut) / max(1e-6, 1 - cut) + 0.5
                        kinds[(i, j)].add("significado")
    adj = [dict() for _ in range(n)]
    for (i, j), w in edges.items():
        adj[i][j] = w
        adj[j][i] = w
    pr = M.pagerank(adj) if n else []
    comm = M.louvain(n, dict(edges)) if n else []
    degree = [len(a) for a in adj]
    top = max(pr) if pr else 1
    out_nodes = [{"id": i, "term": nd["term"], "topic": nd["topic"], "definition": nd["definition"], "group": comm[i] if degree[i] else -1,
                  "centrality": round(pr[i] / top, 3) if top else 0, "degree": degree[i]} for i, nd in enumerate(nodes)]
    groups = defaultdict(list)
    for nd in out_nodes:
        if nd["group"] >= 0:
            groups[nd["group"]].append(nd)
    gl = []
    for g, members in sorted(groups.items()):
        members.sort(key=lambda x: -x["centrality"])
        gl.append({"id": g, "label": members[0]["term"], "concepts": [x["term"] for x in members]})
    return {"nodes": out_nodes, "edges": [{"a": i, "b": j, "w": round(w, 2), "kinds": sorted(kinds[(i, j)])} for (i, j), w in edges.items()],
            "groups": gl, "loose": [x["term"] for x in out_nodes if x["group"] < 0],
            "central": [x["term"] for x in sorted(out_nodes, key=lambda x: -x["centrality"]) if x["degree"]][:5],
            "semantic": _sem_ok()}


@router.get("/mapa")
def mapa(request: Request) -> dict:
    local_only(request)
    return build()


def _sem_ok() -> bool:
    from app import lumi_embed as E
    return E.available()
