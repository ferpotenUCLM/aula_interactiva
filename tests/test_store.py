# -*- coding: utf-8 -*-
from datetime import date

import pytest

from app.lumi_store import Store, get_store, sm2


@pytest.fixture()
def st(tmp_path):
    return Store(tmp_path / "x" / "lumi.db")


def E(text, who="Fernando", ts="2026-11-11T21:30:00", kind="audio"):
    return {"ts": ts, "who": who, "text": text, "kind": kind}


def test_sm2_calendario_clasico():
    ef, reps, iv = sm2(2.5, 0, 0, 5)
    assert (reps, iv) == (1, 1) and ef > 2.5
    ef, reps, iv = sm2(ef, reps, iv, 5)
    assert (reps, iv) == (2, 6)
    ef, reps, iv = sm2(ef, reps, iv, 4)
    assert reps == 3 and iv > 6
    assert sm2(2.5, 5, 30, 1) == (2.5, 0, 1)             # fallo: vuelve a empezar
    assert sm2(1.3, 1, 1, 3)[0] >= 1.3                   # el factor nunca baja de 1,3


def test_fts_y_dedupe_archivo_sustituye_al_log_truncado(st):
    st.add_entries("s1", [E("Voy a probar hacer una foto a la persona que está usando este dispositivo para t")], "log")
    full = "Voy a probar hacer una foto a la persona que está usando este dispositivo para testear la visión"
    assert st.add_entries("s1", [E(full)], "archive") == 1
    rows = st.entries_of("s1")
    assert [r["src"] for r in rows] == ["archive"] and rows[0]["text"] == full
    assert st.add_entries("s1", [E(full[:60])], "log") == 0        # el log truncado ya no vuelve
    assert st.add_entries("s1", [E(full)], "archive") == 0         # idempotente
    if st.fts:
        assert st.fts_search(["dispositivo"])[0]["text"] == full
        assert st.fts_search(["visi"])                              # prefijo
        assert st.fts_search(["vision"])                            # sin tilde


def test_borrar_archivo_solo_borra_archivo(st):
    st.add_entries("s1", [E("texto del log")], "log")
    st.add_entries("s1", [E("texto archivado completo")], "archive")
    assert st.has_archive() and st.delete_archive() == 1 and not st.has_archive()
    assert [r["src"] for r in st.entries_of("s1")] == ["log"]
    if st.fts:
        assert st.fts_search(["archivado"]) == []


def test_tarjetas_y_exportacion(st):
    d0 = date(2026, 12, 9)
    assert st.add_cards("sesion A", [{"q": "¿Qué es BPMN?", "a": "Una notación\ncon  pasos"}, {"q": "¿Qué es BPMN?", "a": "dup"}], d0) == 1
    stats = st.card_stats(d0)
    assert (stats["total"], stats["due"], stats["algorithm"]) == (1, 1, "FSRS-4.5")
    c = st.due_cards(5, d0)[0]
    r = st.review(c["id"], 4, d0)                        # «bien» en una tarjeta nueva: estabilidad inicial w2 ≈ 3,7 días
    assert r["due"] == "2026-12-13" and r["interval"] == 4 and r["stability"] > 3
    assert st.card_stats(d0)["due"] == 0 and st.card_stats(date(2026, 12, 13))["due"] == 1
    r2 = st.review(c["id"], 4, date(2026, 12, 13))       # repasada a tiempo: el intervalo crece
    assert r2["interval"] > r["interval"] * 2
    r3 = st.review(c["id"], 1, date(2027, 1, 30))         # olvidada: la estabilidad baja y vuelve pronto
    assert r3["stability"] < r2["stability"] and r3["interval"] <= 5 and r3["lapses"] == 1
    tsv = st.export_cards_tsv().splitlines()
    assert tsv[0] == "#separator:tab" and tsv[2] == "¿Qué es BPMN?\tUna notación con pasos\tsesion A"
    assert st.review(999, 3) is None


def test_get_store_reutiliza_la_instancia(tmp_path):
    p = tmp_path / "a" / "lumi.db"
    assert get_store(p) is get_store(p)
