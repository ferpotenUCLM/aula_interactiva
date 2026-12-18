# -*- coding: utf-8 -*-
"""Spec 034: el tema Contraste ya no acelera la habitación de Lumi ni hace parpadear las animaciones infinitas."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / "app" / "html_template.py").read_text(encoding="utf-8")


def _reglas_contraste():
    return re.findall(r'body\[data-theme="contrast"\][^{]*\{[^}]*\}', HTML)


def test_contraste_para_las_animaciones_infinitas_en_vez_de_acelerarlas():
    con_duracion = [r for r in _reglas_contraste() if "animation-duration" in r]
    assert con_duracion, "el tema Contraste debe seguir quitando animaciones"
    # una duración diminuta sin «una sola vuelta» repite las animaciones infinitas cada milisegundo
    for r in con_duracion:
        assert "animation-iteration-count:1!important" in r, r


def test_la_habitacion_de_lumi_no_entra_en_la_regla():
    r = next(r for r in _reglas_contraste() if "animation-duration" in r)
    assert ":not(#lumi-hola, #lumi-hola *)" in r
    # la habitación sigue teniendo su propio ajuste de movimiento reducido
    mundo = (ROOT / "app" / "bienvenida_static" / "lumi_mundo.js").read_text(encoding="utf-8")
    assert "@media (prefers-reduced-motion:reduce){.lh-room *{animation:none!important" in mundo


def test_la_palabra_accesible_ya_no_cambia_el_tema():
    assert '/\\b(contraste|alto contraste)\\b/.test(t)) setTheme("contrast")' in HTML
    assert "accesible)\\b/.test(t)) setTheme" not in HTML
