# -*- coding: utf-8 -*-
"""Spec 033: al entrar en «Dar clase», pantalla con dos botones gigantes (modo fácil / modo normal) y su descripción."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FAC = (ROOT / "app" / "assistant_static" / "facil.js").read_text(encoding="utf-8")
ORD = (ROOT / "app" / "assistant_static" / "ordenes.js").read_text(encoding="utf-8")
ASI = (ROOT / "app" / "assistant_static" / "assistant.js").read_text(encoding="utf-8")
BIE = (ROOT / "app" / "bienvenida_static" / "bienvenida.js").read_text(encoding="utf-8")


def test_sale_al_entrar_en_clase_por_cualquier_camino():
    # todas las salidas de la bienvenida hacia la clase lanzan «lumi:aula»; ahí aparece la elección
    assert "window.dispatchEvent(new Event('lumi:aula'))" in BIE
    i = FAC.index("window.addEventListener('lumi:aula', () => {")
    bloque = FAC[i:i + 600]
    assert "window.__aulaEligiendo = true" in bloque and "eligeModo" in bloque
    assert "if (saltarEleccion || ui || elige) return;" in bloque          # con ?facil=1 se entra directo


def test_dos_botones_gigantes_con_su_descripcion():
    assert 'id="ae-t"' in FAC and "🏫 Vamos a dar clase" in FAC
    assert 'class="ae-op ae-facil" data-c="facil" aria-keyshortcuts="1"' in FAC
    assert 'class="ae-op ae-normal" data-c="normal" aria-keyshortcuts="2"' in FAC
    assert FAC.count('class="ae-que"') == 2 and "¿Qué es el modo fácil?" in FAC and "¿Qué es el modo normal?" in FAC
    assert "facil: () => (corto()" in FAC and "normal: () => (corto()" in FAC
    assert "min-height:9.5em" in FAC and "#aula-elige .ae-n{font-size:2.1em" in FAC
    # misma paleta AAA que el modo fácil, en los temas y en los perfiles
    assert "#aula-facil,#aula-elige{--af-bg:" in FAC
    assert "html:has(body[data-theme=light]) #aula-elige{" in FAC
    assert "html[data-aula-profile=vision] #aula-elige{--af-f:1.3}" in FAC


def test_accesible_teclado_voz_y_lector():
    assert "setAttribute('aria-labelledby', 'ae-t')" in FAC and 'aria-live="polite"' in FAC
    assert "if (k === '1') { e.preventDefault(); elegido('facil'); }" in FAC
    assert "else if (k === '2') { e.preventDefault(); elegido('normal'); }" in FAC
    assert "function oirElige(texto)" in FAC and "if (elige) return oirElige(texto);" in FAC
    assert "F.eligiendo && F.eligiendo()" in ORD
    # el micrófono propio de la elección solo si ya hay permiso: nunca hace saltar la pregunta del navegador
    assert "if (p.state !== 'granted') return;" in FAC


def test_lumi_espera_y_no_tapa_el_modo_facil():
    assert "if (window.__aulaEligiendo) { window.addEventListener('aula:modo', boot, { once: true }); return; }" in ASI
    assert "(window.AulaFacil && window.AulaFacil.activo())) fab.hidden = false; else open(false);" in ASI
    assert "window.dispatchEvent(new Event('aula:modo'))" in FAC
    assert "window.__aulaEligiendo = false;" in FAC
