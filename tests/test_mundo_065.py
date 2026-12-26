# -*- coding: utf-8 -*-
"""Spec 065: la casita en 3D y el lanzador. La web de siempre no cambia; esto es otra puerta, con motor propio y sin nada de fuera."""
import json
import re
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import lumi_lab, lumi_mundo as W

RAIZ = Path(__file__).resolve().parent.parent
APP = RAIZ / "app"
MU = APP / "mundo_static"
JS = {p.name: p.read_text("utf-8") for p in sorted(MU.glob("*.js"))}
PAG = {p.name: p.read_text("utf-8") for p in sorted(MU.glob("*.html"))}


@pytest.fixture(scope="module")
def c():
    app = FastAPI()
    app.include_router(W.page_router)
    app.include_router(lumi_lab.page_router)
    return TestClient(app)


def importa(t):
    """[(fichero, [nombres])…] de un módulo."""
    return [(f, [x.strip().split(" as ")[0] for x in n.split(",") if x.strip()]) for n, f in re.findall(r"import \{([^}]*)\} from '\./([\w.]+)'", t)]


def exporta(t):
    s = set(re.findall(r"export (?:async )?(?:const|let|function|class)\s*\*?\s*([A-Za-z_$][\w$]*)", t))
    for m in re.findall(r"^export (?:const|let) (.*)$", t, re.M):          # varios en la misma línea: export const a = …, b = …
        s |= set(re.findall(r", ([A-Za-z_$][\w$]*) = ", m))
    for m in re.findall(r"export \{([^}]*)\}", t):
        s |= {x.strip().split(" as ")[-1] for x in m.split(",")}
    return s


# ── servir ──
def test_paginas_y_lista_cerrada(c):
    for ruta in ("/mundo", "/lanzador"):
        r = c.get(ruta)
        assert r.status_code == 200 and "text/html" in r.headers["content-type"] and 'lang="es"' in r.text
    for f in W.ESTATICOS:
        r = c.get("/mundo/" + f)
        assert r.status_code == 200 and len(r.content) > 40, f
    for mala in ("inventado.js", "mundo.html", "..%2flumi_mundo.py", "..%2f..%2f.env"):
        assert c.get("/mundo/" + mala).status_code == 404


def test_la_lista_es_justo_lo_que_hay():
    assert {p.name for p in MU.iterdir() if p.is_file()} - set(PAG) == W.ESTATICOS
    for f, t in JS.items():
        for de, _ in importa(t) + [(x, []) for x in re.findall(r"import \* as \w+ from '\./([\w.]+)'", t)]:
            assert de in W.ESTATICOS, f"{f} importa {de}"


def test_cada_modulo_exporta_lo_que_le_piden():
    ex = {f: exporta(t) for f, t in JS.items()}
    for f, t in JS.items():
        for de, nombres in importa(t):
            faltan = [n for n in nombres if n not in ex[de]]
            assert not faltan, f"{f} pide a {de}: {faltan}"


def test_nada_de_fuera():
    """Ni librerías, ni tipografías, ni imágenes de otros sitios: funciona sin conexión."""
    for f, t in {**JS, **PAG, "mundo.css": (MU / "mundo.css").read_text("utf-8")}.items():
        urls = [u for u in re.findall(r"https?://[^\s'\"`)<]+", t) if "www.w3.org" not in u]
        assert not urls, (f, urls[:3])
        assert "@import" not in t and "eval(" not in t, f
    assert not (RAIZ / "package.json").exists()


def test_la_web_de_siempre_no_carga_nada_de_esto():
    pro = (RAIZ / "aula_inclusiva_pro.py").read_text("utf-8")
    ayu = (APP / "assistant.py").read_text("utf-8")
    for t in (pro, ayu, *(p.read_text("utf-8") for p in (APP / "bienvenida_static").glob("*.js"))):
        assert "/mundo/" not in t and "mundo_static" not in t.replace("lumi_mundo", "")
    assert "/lanzador" in pro                                              # solo se dice dónde está


# ── el lanzador ──
def test_lanzador_cuatro_puertas_e_icono(c):
    t = PAG["lanzador.html"] + JS["lanzador.js"]
    for puerta in ("/?facil=1", "/mundo", "/panel"):
        assert puerta in t
    assert "prefers-reduced-motion" in t and "webgl2" in t
    m = json.loads((MU / "casita.webmanifest").read_text("utf-8"))
    assert m["start_url"] == "/lanzador" and m["display"] == "standalone" and len(m["shortcuts"]) == 4
    for i in m["icons"]:
        assert c.get(i["src"]).headers["content-type"].startswith(i["type"])
    for tam in (192, 512):
        b = (MU / f"casita-{tam}.png").read_bytes()
        assert b[:8] == b"\x89PNG\r\n\x1a\n" and int.from_bytes(b[16:20], "big") == int.from_bytes(b[20:24], "big") == tam
    assert c.get("/panel").status_code == 200


def test_acceso_directo_de_windows():
    ps, cmd = (RAIZ / "scripts/abrir_lumi.ps1").read_bytes(), (RAIZ / "scripts/abrir_lumi.cmd").read_bytes()
    assert ps.isascii() and cmd.isascii()                                  # PowerShell 5 lee mal los acentos sin marca
    assert cmd.count(b"\n") == cmd.count(b"\r\n") > 0
    assert b"iniciar.sh" in ps and b"--app=" in ps and b"Stop-Process" not in ps
    assert (RAIZ / "scripts/lumi.ico").read_bytes()[:4] == b"\x00\x00\x01\x00"


# ── la misma vida que en la web ──
def test_la_casa_usa_el_cerebro_de_la_web():
    v = JS["vida.js"]
    for x in ("crearMundo", "crearCuerpo", "crearGato", "enCasita"):
        assert x in v
    assert "/bienvenida/lumi_${g}.js" in v and "guion('/bienvenida.js')" in v   # los mismos guiones, no una copia
    s = JS["sucesos.js"]
    sorpresas = set(re.findall(r"^    \{ id: '(\w+)'|^      id: '(\w+)'", (APP / "bienvenida_static/lumi_sorpresas.js").read_text("utf-8"), re.M))
    ids = {a or b for a, b in sorpresas}
    assert len(ids) >= 5
    solo_poses = {"baile_escondidas", "charla_planta", "hipo"}                     # se hacen con poses y sitios que ya existen
    for i in ids - solo_poses:
        assert re.search(rf"\b{i}\b", s), i                                # las demás sorpresas tienen su escena aquí


def test_actividades_nuevas_con_escena():
    esc = "".join(JS[f] for f in ("andanzas.js", "empatia.js", "cuentos.js", "cocina.js"))
    ids = re.findall(r"da\(\{ id: '(\w+)', nombre: '([^']+)'", JS["andanzas.js"] + JS["empatia.js"])
    assert len(ids) >= 13 and len({i for i, _ in ids}) == len(ids)
    for i, _ in ids:
        assert re.search(rf"^  {i}: \{{", esc, re.M), i


def test_nueve_recetas_paso_a_paso():
    t = JS["cocina.js"]
    b = t[t.index("export const RECETAS"):]
    b = b[: b.index("\n};")]
    recetas = re.findall(r"^  (\w+): \{ n: '([^']+)'", b, re.M)
    assert len(recetas) == 9 and {'vori', 'sopa', 'chipa', 'mbeju', 'cocido'} <= {k for k, _ in recetas}
    verbos = set(re.findall(r"^  (\w+): \{", t[t.index("VERBOS = {"):], re.M))
    pasos = re.findall(r"\['(\w+)'(?:, |\])", "".join(re.findall(r"pasos: \[(.*?)\]\s*\}", b, re.S)))
    assert len(pasos) > 50 and not [p for p in set(pasos) if p not in verbos and not re.search(rf"\b{p}\b", t[t.index('VERBOS = {'):])]


def test_diez_juegos_cada_uno_con_su_historia():
    juegos = {}
    for f in ("fogon.js", "partidas.js", "recreo.js", "cielo.js"):
        for m in re.finditer(r"^  (\w+): \{\s*i: '[^']+', n: '([^']+)', d: '([^']+)', h: '((?:[^'\\]|\\.)+)'", JS[f], re.M):
            juegos[m[1]] = m
            clase = re.search(r"\bde: (\w+)", JS[f][m.end():])[1]
            assert len(m[4]) > 120, m[1]                                   # la historia, no una frase suelta
            assert re.search(rf"^(?:export )?class {clase} extends Partida", JS[f], re.M), clase
    assert len(juegos) == 10 and len({m[2] for m in juegos.values()}) == 10


def test_los_cuentos_del_teatrillo():
    t = JS["cuentos.js"]
    b = t[t.index("export const CUENTOS"):t.index("export const MICHI_C")]
    cuentos = re.findall(r"^  \[(.*)\],$", b, re.M)
    assert len(cuentos) == 3
    for x in cuentos:
        frases = re.findall(r"'((?:[^'\\]|\\.)+)'", x)
        assert len(frases) == 6 and "Fin." in frases[-1]
    assert len(re.findall(r"^  \(l, t, u\) => \{", t, re.M)) == 3
    assert [int(x) for x in re.findall(r"^  cuento(\d): \['suceso', 16,", t, re.M)] == [0, 1, 2]


# ── la cámara, solo si la enciendes, y sin que salga nada ──
def test_la_empatia_no_manda_ni_guarda_nada():
    t = JS["empatia.js"]
    for x in ("fetch(", "sendBeacon", "XMLHttpRequest", "WebSocket", "localStorage", "getUserMedia", "guarda.pon"):
        assert x not in t, x
    assert "addEventListener('lumi:acompana'" in t                         # no la enciende: escucha a quien ya la tiene encendida
    a = (APP / "lab_static/acompana.js").read_text("utf-8")
    cara = re.search(r"r\.cara = m \? \{([^}]*)\}", a)[1]
    assert set(re.findall(r"(\w+):", cara)) == {"x", "y", "s"}             # tres números: dónde está la cabeza y cómo de cerca
    envia = a[a.index("function envia("):][:700]
    assert "cara" not in envia


def test_menos_movimiento_y_media_velocidad():
    m = JS["mundo.js"]
    assert "prefers-reduced-motion" in m and "g.fps === 30 ? 30 : 60" in m
    assert "as = q ? null : mu.asoma" in m                                 # la ventana se apaga con «menos movimiento»
    assert "Menos movimiento" in JS["interfaz.js"] and "g.ventana" in JS["interfaz.js"]


def test_pintura_en_vez_de_sangre_solo_aqui():
    assert "sangre" not in " ".join(re.findall(r"'([^'\\]*)'", JS["libera.js"] + JS["pintura.js"])).lower()


def test_limpio():
    assert JS["motor.js"].count("this.foco = ") == 1                       # el desenfoque lo pone quien coge un objeto (manos.js): el motor no puede pisarlo
    for f, t in JS.items():
        assert "console.log(" not in t and "debugger" not in t and "TODO" not in t and "\r" not in t, f
        assert not re.search(r"\bvoid [A-Za-z_]\w*;", t), f
