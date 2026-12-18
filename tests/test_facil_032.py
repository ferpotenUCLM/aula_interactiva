# -*- coding: utf-8 -*-
"""Spec 032: Modo Fácil — una cosa cada vez, botones grandes, contraste AAA, voz y teclado, mezclable con los perfiles."""
import re
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import assistant

ROOT = Path(__file__).resolve().parents[1]
FAC = (ROOT / "app" / "assistant_static" / "facil.js").read_text(encoding="utf-8")
ORD = (ROOT / "app" / "assistant_static" / "ordenes.js").read_text(encoding="utf-8")
ASI = (ROOT / "app" / "assistant_static" / "assistant.js").read_text(encoding="utf-8")


def _lum(hexc):
    h = hexc.lstrip("#")
    rgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]


def _contraste(a, b):
    la, lb = sorted((_lum(a), _lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def _paleta(bloque):
    return dict(re.findall(r"--af-([a-z-]+):(#[0-9A-Fa-f]{6})", bloque))


def test_facil_se_sirve_y_carga_despues_de_lumi():
    app = FastAPI()
    app.include_router(assistant.router)
    r = TestClient(app).get("/assistant/facil.js")
    assert r.status_code == 200 and "javascript" in r.headers["content-type"]
    s = assistant._SNIPPET
    assert s.index("/assistant/ordenes.js") < s.index("/assistant/assistant.js") < s.index("/assistant/facil.js")


def test_los_pasos_del_camino_completo_existen():
    for paso in ("inicio", "empezar", "escuchando", "pausa", "terminar", "preparando", "resumen",
                 "guardar", "listo", "vacio", "problema"):
        assert re.search(r"\n    %s: \(" % paso, FAC), paso
    # usa las funciones reales de la app (no inventa otra forma de grabar)
    for f in ("startSession", "pauseSession", "resumeSession", "stopSession", "fuse", "endClass"):
        assert "fn('%s')" % f in FAC, f
    # la pregunta de fin de clase la hace el modo fácil en grande y el confirm() del navegador se restaura siempre
    assert "window.confirm = () => true" in FAC and "finally { window.confirm = c0; }" in FAC


def test_contraste_aaa_en_oscuro_y_claro():
    base = FAC[FAC.index("#aula-facil,#aula-elige{--af-bg"):]
    oscuro = _paleta(base[:base.index("\n")])
    claro_i = FAC.index("body[data-theme=light] ~ #aula-facil,")
    claro = _paleta(FAC[claro_i:FAC.index("\n", claro_i)])
    for pal in (oscuro, claro):
        assert _contraste(pal["fg"], pal["bg"]) >= 7
        assert _contraste(pal["pri-fg"], pal["pri"]) >= 7
        assert _contraste(pal["sec-fg"], pal["sec"]) >= 7
        assert _contraste(pal["rec"], pal["bg"]) >= 7          # el título rojo «Estoy escuchando»
        assert _contraste(pal["fg"], pal["suave"]) >= 7        # subtítulos y resumen
        assert _contraste(pal["foco"], pal["bg"]) >= 3         # anillo de foco visible (no es texto)


def test_accesible_para_lector_de_pantalla_y_teclado():
    assert "setAttribute('role', 'dialog')" in FAC and "setAttribute('aria-modal', 'true')" in FAC
    assert "document.body.inert = true" in FAC and "document.body.inert = false" in FAC
    assert 'aria-live="assertive"' in FAC
    assert "aria-keyshortcuts" in FAC
    assert "window.addEventListener('keydown', teclas, true)" in FAC     # las teclas de la app no se disparan por error
    assert "removeEventListener('keydown', teclas, true)" in FAC
    assert "prefers-reduced-motion" in FAC and "forced-colors" in FAC
    assert "z-index:2147483300" in FAC and "#aula-ordenes-aviso{z-index:2147483400}" in FAC


def test_se_mezcla_con_los_perfiles():
    assert "html[data-aula-profile=vision] #aula-facil,html[data-aula-profile=vision] #aula-elige{--af-f:1.3}" in FAC
    assert "perfil() === 'sordera'" in FAC                               # sin voz: todo por escrito
    assert "html[data-aula-profile=dislexia] #aula-facil" in FAC
    assert "html[data-aula-profile=cognitiva] #aula-facil" in FAC and "const corto = () => perfil() === 'cognitiva'" in FAC


def test_se_abre_por_boton_voz_lumi_y_se_recuerda():
    assert "b.id = 'btnFacil'" in FAC and "insertBefore(b, ref)" in FAC
    assert "localStorage.getItem(K) === '1'" in FAC and "get('facil')" in FAC
    assert "{ id: 'facil', g: 'Perfiles'" in ORD and "'llevame de la mano'" in ORD
    # «modo sencillo» ahora abre el modo fácil, no el perfil cognitivo
    pcog = ORD[ORD.index("id: 'pcognitiva'"):]
    assert "'modo sencillo'" not in pcog[:pcog.index("\n")]
    assert "['modo fácil', 'facil']" in ORD
    assert "{ id: 'facil', label: '🌟 Modo fácil (paso a paso)' }" in ASI
    assert "if (id === 'facil') { close(); if (window.AulaFacil) window.AulaFacil.abrir(); return; }" in ASI


def test_con_el_modo_facil_abierto_la_voz_la_entiende_el_primero():
    i = ORD.index("F.eligiendo()))) { const rf = F.oir(raw, { origen: opt.origen }); if (rf) return rf;")   # spec 048: pasa el origen
    assert i < ORD.index("// 2) durante la clase, una frase larga sin «Lumi…»")
    assert "if (t.split(' ').length > 8) return null;" in FAC        # frases largas: no son para él (spec 041: 8)


def test_no_usa_la_red_ni_cosas_de_pago():
    assert "fetch(" not in FAC and "XMLHttpRequest" not in FAC and "groq" not in FAC.lower()
