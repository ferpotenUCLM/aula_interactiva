# -*- coding: utf-8 -*-
import io

import numpy as np
import pytest
from scipy.io import wavfile

from app.lumi_vad import clean_transcript, has_speech, is_whisper_hallucination

SR = 16000


def wav(y, sr=SR):
    b = io.BytesIO()
    wavfile.write(b, sr, (np.clip(y, -1, 1) * 32767).astype(np.int16))
    return b.getvalue()


def habla(sr=SR, amp=0.3):
    rng = np.random.default_rng(1)
    t = np.arange(int(sr * 0.4)) / sr
    burst = amp * (np.sin(2 * np.pi * 150 * t) + 0.5 * np.sin(2 * np.pi * 450 * t)) * np.hanning(t.size)
    pause = rng.normal(0, 0.002, int(sr * 0.3))
    return np.concatenate([pause, burst, pause, burst, pause, burst, pause])


def test_silencio_ruido_estacionario_y_voz():
    rng = np.random.default_rng(0)
    assert has_speech(wav(np.zeros(SR * 3)))["reason"] == "silence"
    assert has_speech(wav(rng.normal(0, 0.01, SR * 3)))["reason"] == "steady_noise"
    r = has_speech(wav(habla()))
    assert r["speech"] and r["reason"] == "ok"


def test_habla_baja_y_a_48k_no_se_descarta():
    """Conservador: una voz floja (≈ -34 dB de pico) o a 48 kHz (lo que da el navegador) pasa."""
    assert has_speech(wav(habla(amp=0.04)))["speech"]
    assert has_speech(wav(habla(sr=48000), sr=48000))["speech"]


def test_ante_la_duda_no_descarta_y_audio_muy_corto():
    assert has_speech(b"no soy un wav")["speech"] is True
    assert has_speech(wav(np.zeros(100)))["reason"] == "too_short"


@pytest.mark.parametrize("t", ["Gracias.", "...", "", "¡Gracias por ver el vídeo!", "Subtítulos realizados por la comunidad de Amara.org",
                               "sí sí sí sí sí sí", "Música"])
def test_alucinaciones(t):
    assert is_whisper_hallucination(t) and clean_transcript(t) == ""


@pytest.mark.parametrize("t", ["Hoy vemos BPMN", "Gracias a todos por venir a la clase de hoy", "No no, eso es otra cosa distinta"])
def test_texto_real_se_conserva(t):
    assert not is_whisper_hallucination(t) and clean_transcript(t) == t
