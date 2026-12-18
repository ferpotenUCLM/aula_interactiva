# -*- coding: utf-8 -*-
"""Spec 036: la sala de juegos de Lumi. Juegos locales con cámara (MediaPipe en tu ordenador), toque y teclado;
monedas para la hucha de Lumi, tienda de la casa y preguntas de tarjetas para seguir jugando."""
import re
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import assistant
from app import lumi_juegos as LJ

ROOT = Path(__file__).resolve().parents[1]
JS = ROOT / "app" / "juegos_static"
leer = lambda p: p.read_text(encoding="utf-8")  # noqa: E731
CARG = leer(JS / "juegos.js")
MOT = leer(JS / "motor.js")
VIS = leer(JS / "vision.js")
TIE = leer(JS / "j_tienda.js")
JUE = {f: leer(JS / f) for f in ("j_cielo.js", "j_casa.js", "j_estante.js", "j_michi.js")}
BIE = leer(ROOT / "app" / "bienvenida_static" / "bienvenida.js")
ALM = leer(ROOT / "app" / "bienvenida_static" / "lumi_alma.js")
ORD = leer(ROOT / "app" / "assistant_static" / "ordenes.js")
ASI = leer(ROOT / "app" / "assistant_static" / "assistant.js")
FAC = leer(ROOT / "app" / "assistant_static" / "facil.js")

IDS = ["rayos", "caida", "paraguas", "constelaciones", "sueno", "colinas", "pinta", "ritmo", "cocina", "riego", "escoba",
       "temporada", "letras", "peluche", "simon", "ovillo", "invasion", "mente"]


@pytest.fixture()
def c():
    app = FastAPI()
    app.include_router(LJ.page_router)
    return TestClient(app)


def test_se_sirven_los_scripts_y_nada_mas(c):
    for n in LJ.JUEGOS:
        r = c.get(f"/juegos/{n}")
        assert r.status_code == 200 and "javascript" in r.headers["content-type"], n
        assert r.headers["cache-control"] == "no-cache"
    for malo in ("config.py", "..%2Flumi_juegos.py", "otro.js", "juegos.json"):
        assert c.get(f"/juegos/{malo}").status_code == 404, malo


def test_mediapipe_solo_lista_blanca(c, tmp_path, monkeypatch):
    for malo in ("../../config.py", "lib/LICENSE", "wasm/../vision_bundle.mjs", "nada.task"):
        assert c.get(f"/juegos/mp/{malo}").status_code == 404, malo
    # sin MediaPipe instalado: el estado lo dice y los archivos dan 404 (los juegos siguen con toque y teclado)
    monkeypatch.setattr(LJ, "DATA_DIR", tmp_path)
    e = c.get("/juegos/estado").json()
    assert e["mediapipe"] is False and set(e["modelos"]) == {"hand_landmarker", "pose_landmarker_lite", "face_landmarker", "gesture_recognizer"}
    assert c.get("/juegos/mp/hand_landmarker.task").status_code == 404
    # con los archivos: se sirven con su tipo, caché larga y mismo origen
    d = tmp_path / "modelos" / "mediapipe"
    for k, (rel, _t) in LJ.MP.items():
        (d / rel).parent.mkdir(parents=True, exist_ok=True)
        (d / rel).write_bytes(b"x")
    assert c.get("/juegos/estado").json()["mediapipe"] is True
    r = c.get("/juegos/mp/wasm/vision_wasm_module_internal.wasm")
    assert r.status_code == 200 and r.headers["content-type"] == "application/wasm"
    assert "max-age" in r.headers["cache-control"] and r.headers["cross-origin-resource-policy"] == "same-origin"


def test_se_carga_al_final_y_el_router_esta_montado():
    s = assistant._SNIPPET
    assert s.index("/assistant/quien.js") < s.index("/juegos/juegos.js")
    src = leer(ROOT / "app" / "assistant.py")
    assert "from app.lumi_juegos import page_router as _juegos_page" in src and "app.include_router(_juegos_page)" in src
    assert "LJ.cargar = " in CARG and "pide('/juegos/motor.js')" in CARG    # lo pesado solo se pide al jugar


def test_la_camara_no_sale_del_ordenador():
    # el hilo de visión corta cualquier conexión que no sea a este mismo servidor (MediaPipe trae telemetría)
    for api in ("self.fetch", "XMLHttpRequest", "WebSocket", "EventSource"):
        assert api in VIS, api
    assert "location.origin" in VIS
    assert "forVisionTasks(BASE + 'wasm', true)" in VIS and "/juegos/mp/" in VIS
    for f, s in {**JUE, "juegos.js": CARG, "motor.js": MOT, "vision.js": VIS, "j_tienda.js": TIE}.items():
        sin_ns = s.replace("http://www.w3.org/2000/svg", "")
        assert "http://" not in sin_ns and "https://" not in sin_ns, f
        assert "groq" not in s.lower(), f
    # nunca se graba: ni MediaRecorder, ni se guardan imágenes
    todo = MOT + VIS + CARG
    assert "MediaRecorder" not in todo and "toDataURL" not in todo and "toBlob" not in todo


def test_aviso_visible_y_la_camara_se_apaga():
    assert "text: '●' }), h('span', { text: 'Cámara activa' })" in MOT
    assert "getUserMedia" in MOT and ".stop()" in MOT
    assert "requestVideoFrameCallback" in MOT                               # un fotograma cada vez: latencia baja
    assert "class Euro" in MOT                                              # filtro One-Euro: sin temblores ni retraso


def test_estan_los_18_juegos():
    ids_carga = re.findall(r"\{ id: '([a-z]+)', n: '", CARG)
    assert ids_carga[:18] == IDS or set(IDS) <= set(ids_carga)
    defs = set()
    for s in JUE.values():
        defs |= set(re.findall(r"LJ\.def\('([a-z]+)'", s))
    assert defs == set(IDS)
    # todos explican sus reglas, con cámara y sin cámara
    for s in JUE.values():
        n = len(re.findall(r"LJ\.def\('", s))
        assert len(re.findall(r"\breglas: \[", s)) == n and len(re.findall(r"\bcamara: '", s)) == n and len(re.findall(r"\btoque: '", s)) == n


def test_seguir_jugando_con_preguntas_limitadas():
    assert "LIM_PARTIDA = 2" in MOT and "LIM_DIA = 6" in MOT
    assert "M.conts < LIM_PARTIDA && st.contHoy < LIM_DIA" in MOT
    assert "LV.crearSaber" in MOT and "guardar: () => {}" in MOT          # preguntas de tus clases, sin tocar lo que Lumi sabe
    assert "const BANCO" in MOT                                             # si no tienes clases, preguntas generales


def test_monedas_a_la_hucha_de_lumi():
    assert "al.gastar = (n) =>" in ALM and "Math.min(99999, E.monedas + n)" in ALM
    assert "LJ.hucha" in CARG and "'lumi.alma'" in CARG
    assert "LJ.hucha.dar(" in MOT and "LJ.hucha.gastar(it.p)" in TIE
    assert "Math.random" not in TIE                                         # nada de premios al azar
    assert "lumi:juego-fin" in BIE and "Gracias por las" in BIE


def test_temporadas_de_la_tienda():
    tem = re.findall(r"t: \['(\d\d)-(\d\d)', '(\d\d)-(\d\d)'\]", CARG)
    assert len(tem) >= 7
    for m1, d1, m2, d2 in tem:
        assert 1 <= int(m1) <= 12 and 1 <= int(m2) <= 12 and 1 <= int(d1) <= 31 and 1 <= int(d2) <= 31
    assert "a <= b ? (x >= a && x <= b) : (x >= a || x <= b)" in CARG      # Navidad cruza el año


def test_la_habitacion_sigue_igual_y_se_integra():
    # el toque simple no cambia: el doble toque se mira aparte y nunca cancela el toque
    m = re.search(r"doc\.addEventListener\('pointerdown', \(ev\) => \{(.*?)\n  \}, true\);", CARG, re.S)
    assert m, "falta el oyente del doble toque"
    assert "preventDefault" not in m.group(1) and "stopPropagation" not in m.group(1)
    assert "if (window.__lumiJugando && !prioridad) return;" in BIE
    assert "window.LumiJuegos.oir(t, { origen: 'habitacion' })" in BIE and "window.LumiJuegos.oir(text, { origen: 'texto' })" in BIE
    assert BIE.index("window.LumiJuegos.oir(t,") < BIE.index("window.AulaQuien.oir(t,")
    assert "window.LumiHola.estado = () =>" in BIE
    assert "const JG = window.LumiJuegos; if (JG) { const rj = JG.oir(raw" in ORD
    assert "{ id: 'juegos', label: '🎮 Juegos de Lumi' }" in ASI
    assert FAC.count("e.target.closest('#aula-quien, #lumi-juegos')") == 4


def test_en_clase_solo_si_dices_lumi():
    assert "if (ctx.sesionActiva && ctx.origen !== 'texto' && ctx.origen !== 'lumi' && !q.conLumi) return null;" in CARG
    assert "const OTRO = " in CARG                                          # «jugar al fútbol» no abre juegos


def test_accesible_y_sin_destellos():
    assert "sordera" in MOT and "reduce" in MOT                             # sin sonido si no oyes; menos movimiento si lo pides
    assert "role: 'dialog'" in MOT or "role', 'dialog'" in MOT or 'role="dialog"' in MOT
    assert "aria-live" in MOT
