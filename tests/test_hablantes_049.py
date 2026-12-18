# -*- coding: utf-8 -*-
"""Spec 049: separar hablantes sin inscripción en la transcripción del Aula, sin romper lo de antes."""
import io

import numpy as np
import pytest
from fastapi.testclient import TestClient
from scipy.io import wavfile
from scipy import signal

from app import lumi_hablantes as H


def _wav(y, sr=16000):
    b = io.BytesIO()
    wavfile.write(b, sr, (np.clip(y, -1, 1) * 32767).astype(np.int16))
    return b.getvalue()


@pytest.fixture()
def client():
    import aula_inclusiva_pro as m
    return TestClient(m.app)


P = {"id": "anon1", "name": "Hablante 1", "color": "#000", "icon": "🗣️", "confidence": 1.0, "anonymous": True}
Q = {"id": "anon2", "name": "Hablante 2", "color": "#111", "icon": "💬", "confidence": 0.9, "anonymous": True}


# ── Reparto del texto (lógica pura) ─────────────────────────────────────────
def test_repartir_por_palabras_y_une_lo_seguido():
    turnos = [(0.0, 3.0, P), (3.0, 6.0, Q)]
    pal = [{"start": 0.2, "end": 0.5, "text": "Hola"}, {"start": 0.6, "end": 1.0, "text": "clase."},
           {"start": 3.5, "end": 3.9, "text": "Buenos"}, {"start": 4.0, "end": 4.4, "text": "días."}]
    out = H.repartir(pal, turnos)
    assert [(t["speaker"]["id"], t["text"]) for t in out] == [("anon1", "Hola clase."), ("anon2", "Buenos días.")]


def test_una_palabra_suelta_no_trocea_la_frase():
    turnos = [(0.0, 2.0, P), (2.0, 2.4, Q), (2.4, 5.0, P)]
    pal = [{"start": 0.5, "end": 0.9, "text": "uno"}, {"start": 2.1, "end": 2.3, "text": "dos"},
           {"start": 3.0, "end": 3.4, "text": "tres"}]
    out = H.repartir(pal, turnos)
    assert len(out) == 1 and out[0]["text"] == "uno dos tres"


def test_sin_tiempos_reparte_por_duracion_en_orden():
    diar = {"turnos": [(0.0, 4.0, P), (4.0, 8.0, Q)], "hablantes": 2}
    out = H.separar(diar, "a b c d e f g h", [])
    assert [t["speaker"]["id"] for t in out] == ["anon1", "anon2"]
    assert out[0]["text"] == "a b c d" and out[1]["text"] == "e f g h"


def test_un_solo_hablante_conserva_el_texto_entero():
    out = H.separar({"turnos": [(0.0, 2.0, P), (2.5, 5.0, P)], "hablantes": 1}, "Texto íntegro, sin tocar.", [])
    assert len(out) == 1 and out[0]["text"] == "Texto íntegro, sin tocar."


def test_sin_diarizacion_no_hay_turnos():
    assert H.separar(None, "hola", []) == [] and H.separar({"turnos": []}, "hola", []) == []


def test_voz_ignora_silencio_y_ruido_constante():
    assert H.voz(np.zeros(32000, np.float32)) == []
    assert H.voz((0.01 * np.random.default_rng(0).standard_normal(32000)).astype(np.float32)) == []


# ── Con el modelo de verdad (si está descargado) ────────────────────────────
def _voces():
    if not H.disponible():
        pytest.skip("sin el modelo de huellas de voz (aula_data/modelos/voz)")
    from app import lumi_offline as O
    if not O.status()["ready"].get("tts"):
        pytest.skip("sin Piper para fabricar voces")
    a = O._decode(O.tts("Buenos días a todos, hoy vamos a repasar la fotosíntesis y sus fases principales."))
    b = O._decode(O.tts("Profe, no lo he entendido bien, ¿lo puedes repetir otra vez más despacio?"))
    # otra «persona»: la misma frase con el tracto vocal y el tono muy cambiados (remuestreo)
    b = signal.resample_poly(b, 3, 4).astype(np.float32)
    return a, b


def test_dos_voces_en_un_trozo_se_separan_y_se_recuerdan():
    a, b = _voces()
    sil = np.zeros(4000, np.float32)
    H.olvidar_sesion("t049")
    r = H.diarizar(_wav(np.concatenate([a[:16000 * 5], sil, b[:16000 * 4]])), "t049")
    assert r and r["hablantes"] == 2
    primero = r["turnos"][0][2]["id"]
    # siguiente trozo: solo la primera voz → el mismo hablante de antes, no uno nuevo
    r2 = H.diarizar(_wav(a[16000 * 1:16000 * 6]), "t049")
    assert r2 and r2["hablantes"] == 1 and r2["turnos"][0][2]["id"] == primero
    H.olvidar_sesion("t049")


def test_transcribe_devuelve_turnos_con_texto_de_cada_uno(client, monkeypatch):
    a, b = _voces()
    import app.routes as r
    sil = np.zeros(4000, np.float32)
    y = np.concatenate([a[:16000 * 5], sil, b[:16000 * 4]])
    corte = 5.25

    async def groq(audio, filename, palabras=None):
        if palabras is not None:
            palabras += [{"start": 1.0, "end": 1.5, "text": "Buenos"}, {"start": 1.6, "end": 2.0, "text": "días."},
                         {"start": corte + 1.0, "end": corte + 1.4, "text": "No"},
                         {"start": corte + 1.5, "end": corte + 2.0, "text": "entiendo."}]
        return "Buenos días. No entiendo."
    monkeypatch.setattr(r, "groq_transcribe", groq)
    j = client.post("/transcribe", data={"sesion": "t049b"},
                    files={"audio": ("a.webm", b"x", "audio/webm"), "pcm": ("c.wav", _wav(y), "audio/wav")}).json()
    assert j["text"] == "Buenos días. No entiendo."                    # el texto completo, como siempre
    assert [t["text"] for t in j["turnos"]] == ["Buenos días.", "No entiendo."]
    assert j["turnos"][0]["speaker"]["name"] != j["turnos"][1]["speaker"]["name"]
    assert j["speaker"] is None                                         # varias voces: el hablante va en cada turno
    H.olvidar_sesion("t049b")


def test_transcribe_con_un_doble_sin_palabras_sigue_funcionando(client, monkeypatch):
    a, _ = _voces()
    import app.routes as r

    async def groq(*a_, **k):                                           # no sabe de tiempos por palabra
        return "Una sola voz."
    monkeypatch.setattr(r, "groq_transcribe", groq)
    j = client.post("/transcribe", data={"sesion": "t049c"},
                    files={"audio": ("a.webm", b"x", "audio/webm"), "pcm": ("c.wav", _wav(a[:16000 * 5]), "audio/wav")}).json()
    assert j["text"] == "Una sola voz." and j["turnos"] == []
    assert j["speaker"] and j["speaker"]["name"].startswith("Hablante")
    H.olvidar_sesion("t049c")


def test_si_la_diarizacion_falla_queda_lo_de_siempre(client, monkeypatch):
    import app.routes as r
    t = np.arange(16000 * 2) / 16000
    voz = 0.3 * np.sin(2 * np.pi * 150 * t) * (np.sin(2 * np.pi * 2 * t) > 0)

    async def groq(*a, **k):
        return "Hoy vemos BPMN"

    def roto(*a, **k):
        raise RuntimeError("modelo dañado")
    monkeypatch.setattr(r, "groq_transcribe", groq)
    monkeypatch.setattr(H, "diarizar", roto)
    monkeypatch.setattr(H, "disponible", lambda: True)
    j = client.post("/transcribe", files={"audio": ("a.webm", b"x", "audio/webm"),
                                          "pcm": ("c.wav", _wav(voz), "audio/wav")}).json()
    assert j["text"] == "Hoy vemos BPMN" and j["turnos"] == [] and j["skipped"] is None


def test_con_palabras_no_rompe_transcriptores_sin_ese_parametro():
    import app.routes as r
    assert r._con_palabras(lambda content, terms=None: "ok", b"x", palabras=[]) == "ok"
    with pytest.raises(TypeError):
        r._con_palabras(lambda content: (_ for _ in ()).throw(TypeError("otra cosa")), b"x", palabras=[])


def test_un_acierto_suelto_de_la_huella_antigua_no_pone_nombre():
    H.olvidar_sesion("t049v")
    ana = {"id": "x1", "name": "Ana"}
    assert H.votar("t049v", "anon1", ana) is None                       # una sola coincidencia: no basta
    assert H.votar("t049v", "anon1", None) is None
    assert H.votar("t049v", "anon1", None) is None
    assert H.votar("t049v", "anon1", ana) is None                       # 2 de 4: no es mayoría
    assert H.votar("t049v", "anon1", ana)["name"] == "Ana"              # 3 de 5
    assert H.votar("t049v", "anon2", None) is None
    H.olvidar_sesion("t049v")
