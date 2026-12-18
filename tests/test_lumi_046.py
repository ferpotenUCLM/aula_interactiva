# -*- coding: utf-8 -*-
"""Spec 046: Lumi termina lo que está haciendo antes de enfadarse o echarse la siesta, y su caja negra apunta
qué le cortó una tarea o la despertó (para depurar sin adivinar)."""
from pathlib import Path

B = (Path(__file__).resolve().parents[1] / "app" / "bienvenida_static" / "bienvenida.js").read_text(encoding="utf-8")


def _cuerpo(nombre: str) -> str:
    i = B.index(f"function {nombre}(")
    return B[i:i + 1500]


def test_el_enfado_y_la_siesta_esperan_a_que_acabe_la_tarea():
    assert "function acabaPrimero(fn)" in B
    sulk, joke = _cuerpo("sulk"), _cuerpo("jokeAndSleep")
    # la comprobación va ANTES de interrumpir (standFront)
    assert sulk.index("acabaPrimero(sulk)") < sulk.index("standFront()")
    assert joke.index("acabaPrimero(jokeAndSleep)") < joke.index("standFront()")
    # el tope cuenta por tarea y cada espera nueva empieza de cero
    assert "fn.por !== actual" in B and "Date.now() + 30000" in B
    assert "sulk.hasta = jokeAndSleep.hasta = 0" in _cuerpo("startWait")


def test_se_mantienen_las_excepciones_de_antes():
    sulk = _cuerpo("sulk")
    assert "if (carta) { startWait(); return; }" in sulk                      # spec 023
    assert "actual && actual.sinPensar" in sulk                               # spec 038
    assert "enEvento() || voice.ocupada" in sulk


def test_caja_negra_apunta_cortes_y_despertares():
    for s in ("LV.cajaNegra = ()", "localStorage.setItem('lumi.caja'", "anotar('tarea cortada'",
              "anotar('se despierta', quien())", "anotar('vigilante'", "anotar('se aburre'", "🗃️ caja negra"):
        assert s in B, s
    assert "caja.length > 80" in B                                            # nunca crece sin fin
    assert _cuerpo("standFront").index("marcarCorte()") < _cuerpo("standFront").index("run++")
