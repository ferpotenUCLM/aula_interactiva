# -*- coding: utf-8 -*-
"""Una sesión reutilizada días después no debe contarse como una clase de semanas (Analytics y Crónica)."""
from app import lumi_analytics as A


def _d(ts, text="La latencia es el tiempo que tarda un paquete en llegar a su destino", who="Profesora"):
    return {"session": "sess_1", "ts": ts, "who": who, "kind": "audio", "text": text}


def test_hueco_de_horas_parte_la_sesion():
    docs = [_d("2026-11-11T22:47:05"), _d("2026-11-11T22:51:00"),
            _d("2026-12-10T07:13:00"), _d("2026-12-10T07:30:00"), _d("2026-12-10T07:47:05")]
    parts = A.split_sittings(docs)
    assert list(parts) == ["sess_1", "sess_1~2"] and len(parts["sess_1~2"]) == 3
    r = A.analyze(docs)
    mins = [s["minutes"] for s in r["sessions"]]
    assert mins == [3.9, 34.1] and r["summary"]["minutes"] == 38
    assert all(len(s["timeline"]) <= 35 for s in r["sessions"])        # nada de «minuto 40853»


def test_pausa_corta_no_parte_la_sesion():
    docs = [_d("2026-12-10T09:00:00"), _d("2026-12-10T10:30:00"), _d("2026-12-10T11:00:00")]
    assert list(A.split_sittings(docs)) == ["sess_1"]
