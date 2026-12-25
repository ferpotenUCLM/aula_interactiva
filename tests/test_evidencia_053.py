# -*- coding: utf-8 -*-
"""Specs 053 y 054: evidencia honesta, índice, biblioteca de apuntes, contrastes con la clase y «Texto» en Análisis."""
import random

import pytest

from app import lumi_analytics as A, lumi_biblioteca as L, lumi_brain as B, lumi_embed as E, lumi_evidencia as V, lumi_ml as M
from app.lumi_store import Store
from tests.evidencia_gold import DOCS, NO, SI, docs
from tests.test_cursos_encuestas import env  # noqa: F401

needs_model = pytest.mark.skipif(not E.available(), reason="modelo multilingual-e5-small no descargado")
APUNTES = """# Accesibilidad

El contraste mínimo para texto normal es de tres a uno.

## Pautas

Las pautas WCAG tienen cuatro principios.

# Casos de uso

La relación include es opcional.

```python
# esto no es un título
x = 1
```

## Kruskal

El algoritmo de Kruskal construye un árbol de expansión mínima añadiendo la arista más barata.
"""


# ── «Texto» en Análisis ─────────────────────────────────────────────────────
def test_la_etiqueta_del_lector_local_no_es_un_tema():
    d = [{"session": "s", "ts": f"2026-12-01T10:0{i}:00", "who": "pizarra", "kind": "visual", "src": "log",
          "text": f"Texto de la pizarra (leído en tu ordenador para ahorrar cupo): Derivadas parciales {i}"} for i in range(5)]
    d.append({**d[0], "ts": "2026-12-01T10:07:00", "text": "El texto en color blanco de la parte superior dice derivadas"})
    t = {x["key"]: x["count"] for x in A.analyze(d)["topics"]}
    assert t["derivada"] == 6 and not {"texto", "color", "blanco", "superior", "leido", "ordenador", "cupo"} & set(t)
    assert "texto" not in {x["term"] for x in B.compute_topics(d)}


def test_si_se_habla_de_texto_si_cuenta():
    d = [{"session": "s", "ts": f"2026-12-01T10:0{i}:00", "who": "Profe", "kind": "audio", "src": "log",
          "text": "El texto argumentativo defiende una idea"} for i in range(3)]
    assert {x["key"]: x["count"] for x in A.analyze(d)["topics"]}["texto"] == 3


def test_limpia_pizarra():
    assert B.limpia_pizarra("Texto de la pantalla (leído sin internet): Hola") == "Hola"
    assert B.limpia_pizarra("Texto de Cervantes: En un lugar") == "Texto de Cervantes: En un lugar"
    assert B.limpia_pizarra("Sin conexión: no se ha podido describir la imagen y no se ve texto legible en la pizarra.") == ""


# ── 053 A ───────────────────────────────────────────────────────────────────
def test_el_indice_ordena_igual_que_la_referencia_y_es_incremental():
    r = random.Random(7)
    pal = [w for t in DOCS.values() for w in t.split()]
    ds = [{"who": r.choice(["Ana", "Profe"]), "text": " ".join(r.choices(pal, k=18)), "ts": str(i), "session": "s"} for i in range(250)]
    ix = V.Indice().poner(ds)
    for q in [q for q, _ in SI[:15]] + NO[:8]:
        assert [d["ts"] for d in ix.palabras(q)] == [d["ts"] for d in B._rank(q, ds, 20)]
        assert [d["ts"] for d in ix.ngramas(q)] == [d["ts"] for d in B._rank_ngram(q, ds, 20)]
    n = ix.analizados
    ix.poner(ds)
    assert ix.analizados == n
    ix.poner(ds[1:] + [{"who": "Ana", "text": "un zigurat babilonio", "ts": "x", "session": "s"}])
    assert ix.analizados == n + 1 and [d["ts"] for d in ix.palabras("zigurat")] == ["x"]
    assert ix.poner([]).palabras("actor") == [] and ix.ngramas("actor") == []


def test_dos_busquedas_a_la_vez_no_se_pisan_el_indice():
    a = V.indice("prueba", docs())
    b = V.indice("prueba", [])                     # lo que hacía el precalentado en segundo plano
    V.indice("prueba", [{"who": "", "text": "palabras inéditas después", "ts": "1", "session": "x"}])
    assert len(a.docs) == len(DOCS) and a.palabras("actor") and a.variantes("actor") and not b.palabras("actor")
    assert not a.palabras("inéditas") and not a.variantes("inedita")


@pytest.mark.parametrize("con_modelo", [pytest.param(True, marks=needs_model), False])
def test_examen_de_evidencia(tmp_path, monkeypatch, con_modelo):
    if not con_modelo:
        monkeypatch.setattr(E, "available", lambda: False)
    ds, st = docs(), Store(tmp_path / "g.db")
    st.add_entries("gold", ds, "log")
    de = {d["text"]: d["id_gold"] for d in ds}
    r5, bien = 0.0, 0
    bus = lambda q: V.buscar(q, ds, st.fts_search(B._tok(q), 20), 6)
    for q, rel in SI:
        j = bus(q)
        h = [de[d["text"]] for d in j["hits"]]
        r5 += M.recall_at_k(h, set(rel), 5)
        bien += j["nivel"] == "respaldada" and bool(set(h) & set(rel))
    falsas = [q for q in NO if bus(q)["nivel"] == "respaldada"]
    print(f"\ncon e5={con_modelo}: Recall@5 {r5 / len(SI):.3f} · respondidas {bien}/{len(SI)} · falsas {len(falsas)}/{len(NO)}")
    assert r5 / len(SI) >= (0.93 if con_modelo else 0.85) and len(falsas) <= 1, falsas     # antes: 39 de 60
    assert "¿Cuál es la capital de Mongolia?" not in falsas


def _clase(*frases):
    B._store().add_entries("s9", [{"ts": f"2026-12-02T10:0{i}:00", "who": "Profesora", "kind": "audio", "text": t}
                                  for i, t in enumerate(frases)], "archive")


def test_ask_dice_que_no_tiene_pruebas_y_no_llama_a_la_ia(env, monkeypatch):
    loc, _ = env
    _clase("La capital del proyecto es el tiempo que le dedicamos cada semana.")

    async def nunca(*a, **k):
        raise AssertionError("sin evidencia no se llama al modelo")
    monkeypatch.setattr(B, "_llm", nunca)
    r = loc.post("/assistant/ask", json={"question": "¿Cuál es la capital de Mongolia?", "cloud": True}).json()
    assert r["evidence"] == "relacionada" and r["answer"].startswith("No tengo pruebas") and r["mode"] == "local"


# ── 053 B ───────────────────────────────────────────────────────────────────
def _sube(c, nombre, t):
    return c.post("/assistant/biblioteca", files={"archivo": (nombre, t.encode() if isinstance(t, str) else t)})


def test_partir_respeta_secciones_y_lineas():
    fr = L.partir(APUNTES, "markdown")
    lin = APUNTES.splitlines()
    assert [f["seccion"] for f in fr] == ["Accesibilidad", "Accesibilidad › Pautas", "Casos de uso", "Casos de uso › Kruskal"]
    for f in fr:
        assert "\n".join(lin[f["desde"] - 1:f["hasta"]]) == f["texto"]
    cod = L.partir("import os\n\ndef suma(a, b):\n    return a + b\n\nclass Pila:\n    pass\n", "codigo")
    assert [f["seccion"] for f in cod] == ["", "suma", "Pila"]
    largo = L.partir("\n\n".join("Párrafo %d " % i + "palabra " * 40 for i in range(12)), "texto")
    assert len(largo) > 3 and all(len(f["texto"]) <= 2 * L.TROZO for f in largo)


def test_subir_repetir_actualizar_y_borrar(env):
    loc, lan = env
    a = _sube(loc, "apuntes.md", APUNTES).json()
    assert a["estado"] == "nuevo" and a["nuevos"] == 4
    assert _sube(loc, "copia.md", APUNTES).json()["estado"] == "repetido"
    b = _sube(loc, "apuntes.md", "Nota nueva.\n\n" + APUNTES.replace("más barata", "de menor peso")).json()
    assert b["estado"] == "actualizado" and b["version"] == 2 and b["id"] == a["id"] and (b["nuevos"], b["iguales"]) == (2, 3)
    j = loc.get("/assistant/biblioteca/buscar", params={"q": "¿Qué hace el algoritmo de Kruskal?"}).json()
    assert j["nivel"] == "respaldada" and j["resultados"][0]["seccion"] == "Casos de uso › Kruskal" and "menor peso" in j["resultados"][0]["texto"]
    assert loc.get("/assistant/biblioteca/buscar", params={"q": "¿Qué es Kubernetes?"}).json()["nivel"] != "respaldada"
    assert loc.get("/assistant/biblioteca/perdida").json()["pagina"]["buena"] in (0, 1, 2)
    assert lan.get("/assistant/biblioteca").status_code == 403 and lan.get("/biblioteca").status_code == 403
    assert loc.delete(f"/assistant/biblioteca/{a['id']}").json()["ok"] and not loc.get("/assistant/biblioteca").json()["documentos"]
    assert not L.docs() and loc.get(f"/assistant/biblioteca/{a['id']}").status_code == 404


@pytest.mark.parametrize("nombre,datos", [("a.pdf", b"%PDF"), (".env", b"CLAVE=1"), ("x.exe", b"hola"), ("vacio.txt", b"  "), ("b.txt", b"a\0b")])
def test_no_guarda_lo_que_no_debe(env, nombre, datos):
    assert _sube(env[0], nombre, datos).status_code == 422


def test_la_nube_nunca_recibe_los_apuntes(env, monkeypatch):
    loc, _ = env
    _clase("El algoritmo de Kruskal lo veremos el martes con calma en clase.")
    _sube(loc, "apuntes.md", APUNTES)
    visto = []

    async def falso(msgs, *a, **k):
        visto.append(str(msgs))
        return "Se verá el martes [1]."
    monkeypatch.setattr(B, "_llm", falso)
    r = loc.post("/assistant/ask", json={"question": "¿Qué es el algoritmo de Kruskal?", "cloud": True}).json()
    assert visto and "expansión" not in visto[0]
    assert r["mode"] == "llm" and "apuntes.md" in r["answer"] and r["sources"][-1]["src"] == "apuntes"


def test_solo_en_apuntes_y_lumi_en_su_casita(env):
    loc, _ = env
    _sube(loc, "apuntes.md", APUNTES)
    r = loc.post("/assistant/ask", json={"question": "¿Qué construye el algoritmo de Kruskal?"}).json()
    assert r["answer"].startswith("En tus clases no lo encuentro, pero en tus apuntes (apuntes.md › Casos de uso › Kruskal, línea")
    s = loc.post("/assistant/lumi/entender", json={"texto": "¿Qué es el algoritmo de Kruskal?"}).json()
    assert "Kruskal" in s["apuntes"]["frase"]


# ── 054 ─────────────────────────────────────────────────────────────────────
@pytest.mark.parametrize("a,b,tipo", [
    ("El contraste mínimo para texto normal es de tres a uno.", "El contraste mínimo del texto normal es de 4,5 a uno.", "numero"),
    ("La relación include es opcional.", "La relación include es obligatoria.", "contrario"),
    ("UDP garantiza el orden de los paquetes.", "UDP no garantiza el orden de los paquetes.", "negacion"),
    ("El contraste mínimo es cuatro y medio a uno.", "El contraste mínimo es 4,5 a 1.", None),
    ("La relación include es obligatoria.", "La relación extend es opcional.", None),
    ("La relación include no es opcional.", "La relación include es obligatoria.", None),
    ("China tiene mil millones de habitantes.", "Jingdezhen, en Jiangxi, tiene 1,6 millones de habitantes.", None),
    ("El examen tiene tres partes.", "Scrum usa sprints de dos semanas.", None),
])
def test_choque(a, b, tipo):
    assert L.choque(a, b) == tipo and L.choque(b, a) == tipo


def test_contrastes_con_las_dos_citas_y_se_pueden_descartar(env):
    loc, _ = env
    _clase("El contraste mínimo para texto normal es de cuatro y medio a uno.", "La relación include es obligatoria.",
           "Las pautas WCAG tienen cuatro principios.")
    _sube(loc, "apuntes.md", APUNTES)
    cs = loc.get("/assistant/biblioteca/contrastes").json()["contrastes"]
    assert [c["tipo"] for c in cs] == ["numero", "contrario"]
    assert cs[0]["apuntes"]["donde"] == "apuntes.md › Accesibilidad, línea 3" and "cuatro y medio" in cs[0]["clase"]["texto"]
    r = loc.post("/assistant/ask", json={"question": "¿Cuál es el contraste mínimo para texto normal?"}).json()
    assert "Ojo, no cuadra" in r["answer"]
    loc.post(f"/assistant/biblioteca/contrastes/{cs[0]['clave']}/descartar")
    assert len(loc.get("/assistant/biblioteca/contrastes").json()["contrastes"]) == 1


@needs_model
def test_si_duda_mira_primero_lo_tuyo(env):
    loc, _ = env
    _clase("El contraste mínimo para texto normal es de cuatro y medio a uno.")
    s = loc.post("/assistant/lumi/entender", json={"texto": "¿Cuál es el contraste mínimo para texto normal?"}).json()
    assert s["intent"] == "clase_que_es" and "cuatro y medio" in s["frase"]
    _sube(loc, "apuntes.md", APUNTES)
    s = loc.post("/assistant/lumi/entender", json={"texto": "¿Cuál es el contraste mínimo para texto normal?"}).json()
    assert "tres a uno" in s["apuntes"]["frase"] and "no cuadra" in s["contraste"]
    for t, i in (("¿Cómo estás?", "como_estas"), ("¿Tienes hambre?", "necesidades")):
        assert loc.post("/assistant/lumi/entender", json={"texto": t}).json()["intent"] == i
