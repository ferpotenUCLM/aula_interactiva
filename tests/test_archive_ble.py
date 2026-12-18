# -*- coding: utf-8 -*-
"""Spec 009 — Archivo de clase (GitHub Pages) y subtítulos por Bluetooth LE."""
import importlib.util
import json
import os
import stat
import time
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import assistant, lumi_archive, lumi_ble, lumi_live, lumi_share, lumi_study

ROOT = Path(__file__).resolve().parent.parent
LAN = ("192.168.1.50", 40000)


def _emisor():
    spec = importlib.util.spec_from_file_location("emisor_ble", ROOT / "scripts" / "ble" / "emisor_ble.py")
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)                     # sin winrt: solo se importa al emitir
    return m


DOCS = {
    "sess_a": [
        {"session": "sess_a", "ts": "2026-11-10T10:00:00", "who": "Prof. García", "kind": "audio",
         "text": "Hoy vemos el protocolo Bluetooth de baja energía. El protocolo define servicios y características."},
        {"session": "sess_a", "ts": "2026-11-10T10:03:00", "who": "Lucía Pérez", "kind": "audio",
         "text": "Profe García, ¿cada característica del protocolo tiene un identificador? Mi correo es lucia@example.com."},
        {"session": "sess_a", "ts": "2026-11-10T10:06:00", "who": "Prof. García", "kind": "audio",
         "text": "Sí Lucía, cada característica del protocolo tiene un identificador único. Entrad con el PIN 4321."},
        {"session": "sess_a", "ts": "2026-11-10T10:08:00", "who": "pizarra", "kind": "visual",
         "text": "GATT: servicios → características. Ver http://192.168.1.245:8000"},
    ],
    "sess_b": [
        {"session": "sess_b", "ts": "2026-11-12T09:00:00", "who": "sin identificar", "kind": "audio",
         "text": "Repaso de diagramas de casos de uso para los requisitos del sistema de la biblioteca."},
    ],
}
CONCEPTS = [{"term": "GATT", "definition": "Perfil de atributos genéricos de Bluetooth LE.", "topic": "Redes",
             "session": "sess_a", "session_label": "10 nov 10:00"}]
CONTENT = {"pairs": [{"term": "GATT", "definition": "Perfil de atributos genéricos.", "topic": "Redes", "source": "clase", "origin": "10 nov 10:00"},
                     {"term": "Mi tarjeta", "definition": "Algo personal de mi mazo.", "topic": "Mío", "source": "mazo"}],
           "cloze": [{"sentence": "Cada _____ tiene un identificador, dijo García.", "answer": "característica", "topic": "Redes",
                      "source": "clase", "session": "sess_a"},
                     {"sentence": "Frase de otra clase _____", "answer": "otra", "topic": "X", "source": "clase", "session": "sess_zz"}],
           "sample": False}


@pytest.fixture()
def app(monkeypatch, tmp_path):
    monkeypatch.setenv("AULA_ARCHIVE_DIR", str(tmp_path / "web"))
    monkeypatch.setattr(lumi_archive, "data_dir", lambda: tmp_path)
    monkeypatch.setattr(lumi_archive, "_sessions", lambda: DOCS)
    monkeypatch.setattr(lumi_archive, "_concepts", lambda: CONCEPTS)
    monkeypatch.setattr(lumi_study, "content", lambda topic=None: CONTENT)
    monkeypatch.setenv("AULA_LIVE", "1")
    monkeypatch.setenv("AULA_LIVE_PIN", "4321")
    monkeypatch.delenv("AULA_LAN_FULL", raising=False)
    a = FastAPI()
    a.include_router(assistant.router)
    a.include_router(lumi_archive.page_router)
    lumi_share.install_guard(a)
    return a


# ── Protocolo Bluetooth ──────────────────────────────────────────────────────
def test_trocear_y_rearmar_mensajes_largos_con_acentos():
    E = _emisor()
    msgs = [{"w": "Persona 1", "t": "¿Qué es la característica número " + str(i) + "? " + "ñ" * (i * 37), "i": i} for i in range(1, 6)]
    chunks = []
    for i, m in enumerate(msgs, 1):
        parts = E.frame(m, i, 20)
        assert all(len(p) <= 20 for p in parts) and parts[-1][0] & 0x80 and not any(p[0] & 0x80 for p in parts[:-1])
        chunks += parts
    assert E.unframe(chunks) == msgs
    assert E.unframe(E.frame({"e": 1}, 200, 185)) == [{"e": 1}]          # el número de mensaje da la vuelta a 128
    assert E.slim({"type": "end"}) == {"e": 1}
    assert E.slim({"who": "A", "text": "hola", "id": 3, "ts": "x"}) == {"w": "A", "t": "hola", "i": 3}


def test_el_emisor_no_corre_fuera_de_windows(capsys):
    E = _emisor()
    if os.name == "nt":
        pytest.skip("en Windows sí corre")
    import sys
    old = sys.argv
    sys.argv = ["emisor_ble.py"]
    try:
        assert E.main() == 1
    finally:
        sys.argv = old
    assert json.loads(capsys.readouterr().out.split("ESTADO ", 1)[1])["state"] == "error"


def test_ble_arranca_el_emisor_y_lee_su_estado(app, monkeypatch, tmp_path):
    fake = tmp_path / "python.exe"
    fake.write_text("#!/bin/sh\necho 'ruido de arranque'\necho 'ESTADO {\"state\": \"on\", \"clients\": 2, \"connected\": 3}'\nexec sleep 30\n")
    fake.chmod(fake.stat().st_mode | stat.S_IEXEC)
    monkeypatch.setenv("AULA_BLE_PYTHON", str(fake))
    c = TestClient(app)
    try:
        assert c.post("/assistant/ble/toggle", json={"on": True}).json()["state"] in ("starting", "on")
        for _ in range(40):
            st = c.get("/assistant/ble/state").json()
            if st["state"] == "on":
                break
            time.sleep(.1)
        assert st["state"] == "on" and st["clients"] == 2 and st["connected"] == 3 and st["installed"]
    finally:
        assert c.post("/assistant/ble/toggle", json={"on": False}).json()["state"] == "off"
    assert lumi_ble.parse_line('ESTADO {"state":"error","code":"radio_off","error":"x"}')["code"] == "radio_off"
    assert lumi_ble.parse_line("otra cosa") is None


def test_ble_y_archivo_solo_desde_este_equipo(app):
    lan = TestClient(app, client=LAN)
    for path in ("/assistant/ble/state", "/assistant/archive/info", "/assistant/archive/site/index.html"):
        assert lan.get(path).status_code == 403, path
    assert lan.post("/assistant/ble/toggle", json={"on": True}).status_code == 403
    assert lan.post("/assistant/archive/publish", json={"repo": "https://github.com/a/b"}).status_code == 403
    r = lan.get("/alumno-ble")                     # el receptor sí es público (por el túnel es https)
    assert r.status_code == 200 and "7a1d0001-7c3b-4b8e-9a51-1c2e3f4a5b6c" in r.text and "/assistant/live" in r.text


# ── Archivo de clase ─────────────────────────────────────────────────────────
def test_anonimizador_cambia_nombres_y_borra_datos_personales():
    an = lumi_archive.Anonymizer(["Prof. García", "Lucía Pérez"])
    assert an.who("Prof. García") == "Persona 1" and an.who("lucía pérez") == "Persona 2" and an.who("sin identificar") == "Sin identificar"
    t = an.text("Profe García y Lucía: escribid a lucia@example.com, llamad al +34 600 123 456, PIN 4321, http://192.168.1.2:8000/x")
    for bad in ("García", "Lucía", "example.com", "600 123", "4321", "192.168"):
        assert bad not in t, (bad, t)
    assert "Persona 1" in t and "Persona 2" in t and "[correo]" in t and "[teléfono]" in t
    assert lumi_archive.Anonymizer(["Ana"], on=False).text("Ana dijo PIN 1234") == "Ana dijo PIN ····"


def test_resumen_extractivo_local():
    texts = ["El protocolo GATT organiza servicios. Cada servicio agrupa características del protocolo GATT.",
             "Hoy hace sol y nada más que decir sobre el tiempo de hoy aquí.",
             "Una característica del protocolo GATT tiene un identificador y un valor."]
    s = lumi_archive.summarize(texts, n=2)
    assert 1 <= len(s) <= 2 and all("GATT" in x for x in s)
    assert lumi_archive.summarize([]) == []


def test_generar_archivo_anonimo_y_vista_previa(app, tmp_path):
    c = TestClient(app)
    info = c.get("/assistant/archive/info").json()
    assert [x["id"] for x in info["classes"]] == ["sess_b", "sess_a"] and info["built"] is None
    r = c.post("/assistant/archive/build", json={"sessions": ["sess_a"], "anonymize": True, "transcript": True, "title": "DSSII · García"}).json()
    assert r["classes"] == 1 and r["concepts"] == 1
    web = tmp_path / "web"
    for f in ("index.html", "archivo.js", "juegos.js", "plantas.js", "estudio.css", "ble.html", "sw.js", "datos.js",
              "manifest.webmanifest", "aula-icon.svg", ".nojekyll"):
        assert (web / f).exists(), f
    txt = (web / "datos.js").read_text(encoding="utf-8")
    for bad in ("García", "Lucía", "Pérez", "lucia@", "4321", "192.168", "Mi tarjeta", "sess_zz", "otra clase"):
        assert bad not in txt, bad
    data = json.loads(txt[len("window.ARCHIVO = "):].rstrip(";\n"))
    cl = data["classes"][0]
    assert data["anonymized"] and cl["transcript"] and cl["concepts"][0]["term"] == "GATT" and cl["summary"]
    assert {s["name"] for s in cl["speakers"]} == {"Persona 1", "Persona 2"}
    assert [p["term"] for p in data["games"]["pairs"]] == ["GATT"]           # nunca el mazo personal
    assert "Persona 1" in data["games"]["cloze"][0]["sentence"]
    sw = (web / "sw.js").read_text(encoding="utf-8")
    assert "ble.html" in sw and "datos.js" in sw
    assert c.get("/assistant/archive/site/index.html").status_code == 200
    assert c.get("/assistant/archive/site/../../etc/passwd").status_code == 404
    info = c.get("/assistant/archive/info").json()
    assert info["built"] and info["config"]["title"] == "DSSII · García"
    # sin transcripción por defecto
    c.post("/assistant/archive/build", json={"sessions": None, "anonymize": True})
    data = json.loads((web / "datos.js").read_text(encoding="utf-8")[len("window.ARCHIVO = "):].rstrip(";\n"))
    assert len(data["classes"]) == 2 and all(x["transcript"] is None for x in data["classes"])


def test_publicar_valida_el_repositorio(app):
    c = TestClient(app)
    assert c.post("/assistant/archive/publish", json={"repo": "https://gitlab.com/a/b"}).status_code == 422
    assert c.post("/assistant/archive/publish", json={"repo": "https://github.com/a/b; rm -rf /"}).status_code == 422
    assert lumi_archive.pages_url("https://github.com/Fer/archivo-clase.git") == "https://fer.github.io/archivo-clase/"
    assert lumi_archive.pages_url("https://github.com/fer/fer.github.io") == "https://fer.github.io/"
    assert lumi_archive.pages_url("https://example.com/x") is None
