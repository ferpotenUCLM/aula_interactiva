# -*- coding: utf-8 -*-
"""Spec 047: los eventos de la casa no se pisan. Un solo semáforo de calma para todo lo que pasa «solo»
(enfado, chiste y siesta, sorpresas, Michi, crisis) y un respiro al acabar una tarea; lo que pide el usuario no espera."""
from pathlib import Path

B = (Path(__file__).resolve().parents[1] / "app" / "bienvenida_static" / "bienvenida.js").read_text(encoding="utf-8")


def _cuerpo(nombre: str, n: int = 1600) -> str:
    i = B.index(f"function {nombre}(")
    return B[i:i + n]


def test_hay_un_semaforo_de_calma_y_un_respiro():
    assert "const HUECO_CALMA = 25000, RESPIRO = 5000;" in B
    assert "const enCalma = () => LV.ahora() - calmaT > HUECO_CALMA;" in B
    assert "function esperaCalma(fn)" in B


def test_enfado_y_siesta_esperan_la_calma_despues_de_acabar_la_tarea():
    for nombre in ("sulk", "jokeAndSleep"):
        c = _cuerpo(nombre)
        # orden: primero termina la tarea (046), luego la calma (047), y solo entonces interrumpe
        assert c.index(f"acabaPrimero({nombre})") < c.index(f"esperaCalma({nombre})") < c.index("standFront()")
    assert "phase = 'mood'; marcarCalma();" in B and "phase = 'joke'; marcarCalma();" in B


def test_las_sorpresas_cuentan_el_hueco_desde_que_acaban_y_respetan_la_calma():
    assert "HUECO_EVENTO && enCalma() && LV.ahora() >= respiroHasta && LV.sorpresaToca" in B
    assert "eventoT = LV.ahora(); marcarCalma();                    // spec 047: el hueco cuenta desde que ACABA" in B


def test_respiro_al_acabar_la_tarea_pero_lo_pedido_no_espera():
    assert "if (sulk.por || jokeAndSleep.por) respiroHasta = LV.ahora() + RESPIRO;" in B
    assert "if (LV.ahora() < respiroHasta && !M.cola.length) { await C.esperar(300, ok); continue; }" in B


def test_michi_y_las_crisis_pasan_por_el_mismo_semaforo():
    assert B.count("HUECO_EVENTO && enCalma(), marcarEvento: () => { eventoT = LV.ahora(); marcarCalma(); },") == 2
    assert "LV.ahora() - eventoT > 20000 && enCalma()) agencia.tick();" in B
    assert "eventoT = LV.ahora(); marcarCalma();   // spec 047" in B


def test_la_tormenta_ya_no_corta_tareas():
    assert "if (actual && M.pedir) M.pedir('luz'); else pedirAccion('luz');" in B
