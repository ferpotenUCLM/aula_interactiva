# -*- coding: utf-8 -*-
"""Spec 066: el jardín dinámico de la casita en 3D. Las estaciones son las del Paraguay, la huerta crece con el estudio y el juego, los vecinos
vienen y van, y nada de eso castiga, molesta ni sale del navegador. También la cuerda de la lámpara, las manos, la cama y la isla."""
import math
import re
import unicodedata
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parent.parent
MU = RAIZ / "app" / "mundo_static"
JS = {p.name: p.read_text("utf-8") for p in sorted(MU.glob("*.js"))}
NUEVOS = ("almanaque.js", "estaciones.js", "huerta.js", "silvestres.js", "jardin.js", "soga.js", "brazos.js", "cama.js", "bichos.js", "fauna.js", "criadero.js")


def tramo(t, a, b):
    """Lo que hay entre dos marcas del fichero."""
    i = t.index(a)
    return t[i:t.index(b, i + len(a))]


def fichas(t):
    """«clave: { … }» por líneas → {clave: texto}."""
    return dict(re.findall(r"^  (\w+): (\{.*\}),?$", t, re.M))


def campo(x, k):
    m = re.search(rf"\b{k}: (['\"])(.*?)(?<!\\)\1", x)
    return m and m.group(2)


def limpia(t):
    """Como lo hace la casita: sin tildes, sin signos y en minúsculas."""
    t = "".join(c for c in unicodedata.normalize("NFD", t.lower()) if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9ñ ]", " ", t)).strip()


def reglas(t):
    """Las expresiones /…/ con las que una función reconoce lo que se le dice."""
    return [re.compile(x) for x in re.findall(r"/((?:\^|\\b)(?:[^/\\\n]|\\.)+)/\.test\(n\)", t)]


def suave(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def anual(K, m):
    """La curva de un año (la misma cuenta que «anual» en estaciones.js)."""
    m %= 12
    i = max((j for j, k in enumerate(K) if k[0] <= m), default=-1)
    a, b = K[i], K[(i + 1) % len(K)]
    return a[1] + (b[1] - a[1]) * suave(0, 1, ((m - a[0]) % 12) / (((b[0] - a[0]) % 12) or 12))


# ── las estaciones ──
def test_las_estaciones_son_las_del_sur():
    t = JS["almanaque.js"]
    fin_ano, ot, inv, pri = (float(x) for x in re.search(r"m >= ([\d.]+) \|\| m < ([\d.]+) \? 'verano' : m < ([\d.]+) \? 'otono' : m < ([\d.]+) \?", t).groups())
    est = lambda m: "verano" if m >= fin_ano or m < ot else "otono" if m < inv else "invierno" if m < pri else "primavera"
    assert [est(m) for m in (0.5, 3.5, 6.5, 9.5, 11.9)] == ["verano", "otono", "invierno", "primavera", "verano"]     # enero, abril, julio, octubre, fin de año
    de = {k: float(v) for k, v in re.findall(r"(\w+): \{ n: '[^']+', ic: '[^']+', de: ([\d.]+)", tramo(JS["estaciones.js"], "export const ESTACION", "\n"))}
    assert de == {"verano": fin_ano, "otono": ot, "invierno": inv, "primavera": pri}                                  # una sola fecha para cada cambio, en los dos sitios
    sur = re.compile(re.search(r"const SUR = /(.*?)/;", t).group(1))
    assert sur.search("America/Asuncion") and sur.search("America/Buenos_Aires") and not sur.search("Europe/Madrid") and not sur.search("America/New_York")
    assert "modo === 'paraguay' || alSur()" in t                                                                      # y desde España también se puede vivir en la de Paraguay


def test_cada_arbol_hace_lo_suyo_en_su_mes():
    V = tramo(JS["estaciones.js"], "export const VIDA = {", "\n};")

    def curva(arbol, que):
        x = re.search(rf"^  {arbol}: .*?\b{que}: anual\((.*?)\)(?:,| \}})", V, re.M).group(1)
        K = [(float(a), float(b)) for a, b in re.findall(r"\[([\d.]+), ([\d.]+)\]", x)]
        return lambda m: anual(K, m)
    hoja, flor = curva("tajy", "hoja"), curva("tajy", "flor")
    assert flor(6.6) > 0.9 and hoja(6.6) < 0.1                       # el lapacho rosado florece en invierno y sin hojas
    assert flor(0.5) == 0 and hoja(0.5) > 0.9                        # y en verano da sombra
    assert 0.1 < hoja(4.2) < 0.95 and flor(4.2) == 0                 # en otoño las va soltando
    hoja, flor = curva("sayju", "hoja"), curva("sayju", "flor")
    assert flor(8.5) > 0.9 and hoja(8.5) < 0.1 and flor(5.9) == 0    # el amarillo, un poco después que su hermano
    hoja, flor = curva("chivato", "hoja"), curva("chivato", "flor")
    assert flor(11.6) > 0.5 and hoja(11.6) > 0.9 and flor(6.5) == 0  # el chivato, en verano y con hojas
    assert curva("mango", "fruto")(0.8) > 0.9                        # los mangos, en enero


# ── la huerta y las flores ──
def test_la_huerta():
    C = fichas(tramo(JS["huerta.js"], "export const CULTIVOS = {", "\n};"))
    assert len(C) == 11 and {"choclo", "mandioca", "kaahee", "frutilla", "yuyos"} <= set(C)
    for k, x in C.items():
        meses = [int(m) for m in re.search(r"siembra: \[([\d, ]+)\]", x).group(1).split(",")]
        assert meses == sorted(set(meses)) and 1 <= meses[0] and meses[-1] <= 12, k
        assert campo(x, "n") and campo(x, "ic") and len(campo(x, "t")) > 40, k
        assert 3 <= float(re.search(r"dias: ([\d.]+)", x).group(1)) <= 7 and int(re.search(r"da: (\d+)", x).group(1)) >= 2, k
    assert len(re.findall(r"\[[-\d.]+, [-\d.]+\]", tramo(JS["estaciones.js"], "BANCALES = [[", "]]") + "]")) == 6
    g = JS["jardin.js"]
    for k in C:                                                      # cada cultivo tiene su dibujo y su manera de decirlo
        assert re.search(rf"\b{k}\b", tramo(JS["huerta.js"], "export const FRUTO", "export const PIRI")) and re.search(rf"\['{k}', /", g), k


def test_nada_se_muere_ni_castiga():
    t = JS["jardin.js"]
    assert "b.g = Math.min(1, b.g + ritmo(b, x) * dh)" in t          # lo que ha crecido no se pierde nunca
    assert "(b.agua > 0.05 ? 1 : 0.22)" in t                         # con sed va más despacio, nada más
    todo = " ".join(re.findall(r"'((?:[^'\\]|\\.)*)'", t + JS["huerta.js"] + JS["silvestres.js"] + JS["fauna.js"])).lower()
    for feo in ("se ha muerto", "se murió", "has perdido", "por tu culpa", "castig", "fracas", "deberías haber"):
        assert feo not in todo, feo


def test_las_flores_salen_de_los_ratos():
    R = fichas(tramo(JS["silvestres.js"], "export const RATOS = {", "\n};"))
    assert set(R) == {"estudio", "mimo", "juego", "cocina", "musica", "charla", "lluvia", "perdon"}
    for k, x in R.items():
        assert campo(x, "n") and campo(x, "de") and len(campo(x, "t")) > 40, k
    g = JS["jardin.js"]
    for tabla in ("TIRON", "CADA", "FLORES_DIA"):
        assert set(re.findall(r"(\w+): [\d.]+", re.search(rf"{tabla} = \{{(.*?)\}}", g).group(1))) == set(R), tabla
    assert re.search(r"export const TOPE = 120;", JS["silvestres.js"])  # con tope: el prado no se llena hasta ahogar el ordenador


# ── los vecinos ──
def test_vecinos_del_paraguay_y_ninguno_cazador():
    V = fichas(tramo(JS["fauna.js"], "export const VECINOS = {", "\n};"))
    assert set(V) == {"mainumby", "tui", "tiri", "pitogue", "hornero", "tucan", "campana", "tapiti", "carpincho", "karumbe"}
    for k, x in V.items():
        assert all(campo(x, c) for c in ("n", "t", "i")) and all(len(campo(x, c)) > 25 for c in ("pista", "dato", "cuento")), k
    assert int(re.search(r"RITMO = \{.*?\baves: (\d+)", JS["fauna.js"]).group(1)) == 3                                 # sin saturar: tres aves como mucho, y uno de tierra
    assert "this.on = NOBJ >= 460" in JS["fauna.js"]                 # en una tarjeta muy justa, el jardín se queda sin visitas, pero funciona


def test_los_cuerpos_se_hacen_en_un_hilo_aparte():
    f, c = JS["fauna.js"], JS["criadero.js"]
    assert "new Worker(new URL('./criadero.js', import.meta.url), { type: 'module' })" in f and "onerror" in f
    assert "import { forma } from './bichos.js'" in c and "postMessage({ n, D }" in c
    for m in ("bichos.js", "sdf.js", "formas.js", "mates.js"):       # nada de la página dentro del hilo
        assert not re.search(r"\b(document|window|localStorage)\.", JS[m]), m


@pytest.mark.parametrize("frase", ["silba", "llama a los pájaros", "llena el comedero", "échales maíz a los pájaros", "dale una zanahoria al tapití", "rasca al carpincho", "¿dónde está la tortuga?", "abre el cuaderno de campo", "¿qué animales han venido?"])
def test_ordenes_a_los_vecinos(frase):
    L = [x for x in reglas(tramo(JS["fauna.js"], "\n  orden(t) {", "\n  }")) if not x.pattern.startswith("^(que es")]
    assert any(x.search(limpia(frase)) for x in L), frase


@pytest.mark.parametrize("frase", ["quiero dar clase de animales", "el silbato", "riega la huerta", "resume la clase", "qué tiempo hace", "abre mis apuntes", "pon música"])
def test_lo_que_no_es_para_los_vecinos(frase):
    L = [x for x in reglas(tramo(JS["fauna.js"], "\n  orden(t) {", "\n  }")) if not x.pattern.startswith("^(que es")]
    assert not any(x.search(limpia(frase)) for x in L), frase


def test_preguntar_no_es_ordenar():
    guarda = next(x for x in reglas(tramo(JS["fauna.js"], "\n  orden(t) {", "\n  }")) if x.pattern.startswith("^(que es"))
    for p in ("¿qué es un pájaro?", "cuéntame un cuento de un tapití", "explica la tortuga y la liebre", "¿por qué silba el viento?"):
        assert guarda.search(limpia(p)), p


# ── lo de alrededor ──
def test_todo_se_queda_en_este_navegador():
    for f in NUEVOS:
        assert not re.search(r"\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|https?://", JS[f]), f
    assert "localStorage" in JS["fauna.js"] and "guarda" in JS["jardin.js"]


def test_el_jardin_no_puede_tumbar_la_casa():
    """Si algo del jardín fallase, la casa sigue: va envuelto."""
    j = JS["jardin.js"]
    assert "catch" in tramo(j, "sin = ", "\n") if "sin = " in j else "catch" in j
    assert "V.hace = (a, c) => (a.startsWith('jar:') ? (sin(" in j


def test_la_lampara_cuelga_de_una_cuerda():
    assert "export class Colgante" in JS["soga.js"] and "import { Colgante } from './soga.js'" in JS["mundo.js"]


def test_cada_agarre_existe():
    A = set(re.findall(r"^  (\w+): \{ d: \[", tramo(JS["brazos.js"], "export const AGARRES = {", "\n};"), re.M))
    assert len(A) >= 13 and {"cuenco", "puno", "pinza", "mango", "teclas", "punta"} <= A
    for f, t in JS.items():
        for x in re.findall(r"\bagarre: '(\w+)'", t):
            assert x in A, f"{f}: {x}"


def test_si_pides_macarrones_hay_macarrones():
    t = JS["cocina.js"]
    comer = re.compile(re.search(r"\['comer', new RegExp\(`\^\$\{HAZ\}\$\{UN\} (.*?)`\)\]", t).group(1).replace("\\\\", "\\"))
    assert comer.search("macarrones") and comer.search("espaguetis") and not comer.search("sopa paraguaya")
    assert "c.pidio = id === 'comer'" in t and "if (!dicho && v < 0.42)" in t


def _isla():
    """El contorno de la isla, sacado del propio casa.js: distancia al borde desde un punto (positiva, dentro)."""
    t, hondo = JS["casa.js"], float(re.search(r"export const HONDO = ([\d.]+);", JS["mates.js"]).group(1))
    py = lambda x: re.sub(r"Math\.(abs|max|min)", r"\1", x).replace("Math.", "math.")
    R0 = eval("lambda t: " + py(re.search(r"const RIB0 = \(t\) => (.*?);\n", t).group(1)), {"math": math})
    b, h, fin = re.search(r"const b = (\(.*?), h = (max\(.*?|Math\.max\(.*?); return (mez\(.*?); \};", t).groups()
    G = {"math": math, "HONDO": hondo, "RIB0": R0, "mez": lambda a, b, t: a + (b - a) * t, "suave": suave}

    def R(t):
        a, s = R0(t), math.sin(t)
        if s <= 0:
            return a
        L = {**G, "t": t, "a": a, "s": s}
        L["b"] = eval(py(b), L)
        L["h"] = eval(py(h), L)
        return eval(py(fin), L)
    return hondo, lambda x, z: R(math.atan2(z + 2, x)) - math.hypot(x, z + 2)


def test_la_casa_cabe_entera_en_la_isla():
    hondo, borde = _isla()
    pared = [(x, z) for x in (-6.4, 0, 6.4) for z in (-3.5, 0, 3.5, 3.5 + hondo + 0.3)] + [(s * 6.4, z / 2) for s in (-1, 1) for z in range(-7, 23)]
    for x, z in pared:
        assert borde(x, z) > 1.0, (x, z, round(borde(x, z), 2))      # con un metro de pasto alrededor, como poco


def test_el_lanzador_cambia_con_la_estacion():
    for e in ("", "-verano", "-otono", "-primavera"):
        for n in ("", "-noche"):
            b = (MU / f"casita{e}{n}.webp").read_bytes()
            assert b[:4] == b"RIFF" and b[8:12] == b"WEBP" and 20_000 < len(b) < 400_000, e + n
    lz = JS["lanzador.js"]
    assert "from './almanaque.js'" in lz and "import {" not in JS["almanaque.js"]                                      # solo el calendario: la entrada no carga ni un gramo de 3D
    assert "Volver a mirar" in (MU / "lanzador.html").read_text("utf-8") and "aceleración gráfica" in lz              # y si el navegador no puede, dice por qué y qué hacer


def test_limpio():
    for f in NUEVOS:
        t = JS[f]
        assert "console.log(" not in t and "debugger" not in t and "\r" not in t and "TODO:" not in t, f
        assert t.startswith("/*"), f                                 # cada módulo empieza contando qué hace
