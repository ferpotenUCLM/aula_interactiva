"""Spec 048: en el modo fácil, el micrófono de órdenes no dispara las órdenes generales,
y con la clase grabándose solo cuenta lo que empieza por «Lumi» (el micrófono oye la clase o el vídeo)."""
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1] / "app" / "assistant_static"
FACIL = (RAIZ / "facil.js").read_text(encoding="utf-8")
ORDENES = (RAIZ / "ordenes.js").read_text(encoding="utf-8")


def test_ordenes_no_pasa_a_las_generales_en_modo_facil():
    assert "const rf = F.oir(raw, { origen: opt.origen }); if (rf) return rf;" in ORDENES
    assert "if (opt.origen === 'voz' && F.activo()) return { estado: 'ignorado', msg: '' };" in ORDENES


def test_chat_de_lumi_sigue_pudiendo_dar_ordenes():
    # la regla solo vale para el micrófono de órdenes («voz»), no para lo que se le dice a Lumi
    assert "op.origen === 'voz' && clase()" in FACIL


def test_con_la_clase_grabandose_hace_falta_decir_lumi():
    assert "function oir(texto, op = {})" in FACIL
    assert "const llamada = /^(oye |hola )?lumi\\b/.test(norm(texto));" in FACIL
    assert "paso === 'escuchando' || paso === 'pausa' || paso === 'terminar'" in FACIL


def test_lo_ignorado_no_habla():
    i = FACIL.index("function notaMuda()")
    cuerpo = FACIL[i:FACIL.index("}\n", FACIL.index("avisa.t = setTimeout", i)) + 2]
    assert "decir(" not in cuerpo and "avisa(" not in cuerpo
    assert "Date.now() - notaT < 30000" in cuerpo


def test_el_aviso_de_voz_explica_lo_de_lumi():
    assert "Mientras grabo la clase, empieza por «Lumi»" in FACIL
