"""Spec 038: sonidos sin caos, el reloj de Michi, su ordenador, matrix, kawaii y el dino."""
import re
from fastapi import FastAPI
from fastapi.testclient import TestClient
from app import lumi_bienvenida as LB

rd = lambda f: open(f"app/bienvenida_static/{f}", encoding="utf-8").read()
SON, MIS, KW, BIE, SUR = rd("lumi_sonido.js"), rd("lumi_misterio.js"), rd("lumi_kawaii.js"), rd("bienvenida.js"), rd("lumi_surreal.js")


def test_modulos_y_sonidos_servidos():
    api = FastAPI(); api.include_router(LB.page_router)
    for m in ("lumi_sonido.js", "lumi_misterio.js", "lumi_kawaii.js"):
        assert m in LB.MODULOS
    c = TestClient(api)
    for f in ("m_kawaii.mp3", "m_matrix.mp3", "e_trueno.mp3", "a_lluvia.mp3", "e_rugido.mp3"):
        assert f in LB.SONIDOS and c.get(f"/bienvenida/audio/{f}").status_code == 200
    assert c.get("/bienvenida/audio/..%2Fbienvenida.js").status_code == 404
    assert c.get("/bienvenida/audio/nada.mp3").status_code == 404
    # cada id del catálogo tiene su archivo
    ids = set(re.findall(r"\b([mae]_[a-z0-9]+): \['[mae]'", SON))
    assert ids and all(f"{i}.mp3" in LB.SONIDOS for i in ids)


def test_reglas_del_sonido():
    assert "MAX_EFECTOS = 3, MAX_AMBIENTE = 2" in SON
    assert "e_trueno: ['e', 0.75, 90" in SON            # el trueno siempre manda
    assert "PATO = { m: 0.35" in SON                    # cuando Lumi habla, la música baja
    assert "window.__lumiJugando" in SON and "document.hidden" in SON
    assert "fetch(" not in SON and "http" not in SON.replace("http://www.w3.org", "")


def test_reloj_y_ordenador():
    assert MIS.count("turbio: ") == 5 and "FRASES_TRES" in MIS and "PISTAS" in MIS
    assert "stopImmediatePropagation" in MIS and "preventDefault" not in MIS
    assert "descargados" in MIS and "Te quedan" in MIS
    assert "LV.oyentes" in MIS and "\\bmatrix\\b" in MIS


def test_reinicio_siempre_confirmado():
    cuerpo = BIE.split("async function reinicioTotal(op = {})", 1)[1].split("\n  }\n", 1)[0]
    assert "v.toUpperCase() === 'BORRAR'" in cuerpo and "res.boton !== 'borrar'" in cuerpo
    assert "reinicioTotal" not in rd("lumi_michi_agencia.js") + rd("lumi_michi_planes.js") + rd("lumi_michi_cerebro.js")


def test_kawaii_y_dino():
    assert "Se acabó la diversión." in KW and "m_kawaii" in KW and "lv-kw-para" in KW
    assert "function dino(A" in SUR and "dino.k = -1" not in SUR


# ── spec 038b: pastillas, cancionero y juegos de baile con canciones de verdad ──
MOT = open("app/juegos_static/motor.js", encoding="utf-8").read()


def test_pastillas_en_ventana_propia():
    assert "lv-pas-caja" in MIS and "aria-modal" in MIS
    assert "fin('azul')" in MIS and "pastillaAbierta" in MIS
    # spec 039b: nada elige solo (ni tiempo, ni tocar fuera, ni teclas) y la roja reinicia de una
    i = MIS.index("function pastillas(")
    cuerpo = MIS[i:MIS.index("\n  }\n", i)]
    assert "setTimeout" not in cuerpo and "pointerdown" not in cuerpo and "keydown" not in cuerpo
    assert ".roja').onclick = () => fin('borrar')" in cuerpo
    assert "reinicioTotal({ confirmado: 'BORRAR' })" in MIS
    assert "op.confirmado === 'BORRAR'" in BIE and "reinicioTotal: (op) => reinicioTotal(op)" in BIE   # 039b: la confirmación llega


def test_canciones_servidas_y_cancionero():
    import json
    lista = json.loads(SON.split("/*NCS*/", 1)[1].split("/*FIN*/", 1)[0])
    assert len(lista) == 50 and all(f"{c['id']}.mp3" in __import__("os").listdir("app/bienvenida_static/sonidos") for c in lista)
    assert sum(c["baile"] for c in lista) >= 30
    assert "c.nuevasHoy >= 2" in SON and "lumi.canciones" in SON and "60000 - (performance.now() - R.t0)" in SON
    api = FastAPI(); api.include_router(LB.page_router); c = TestClient(api)
    assert c.get("/bienvenida/audio/n_50.mp3").status_code == 200
    assert c.get("/bienvenida/audio/N_50.mp3").status_code == 404 and c.get("/bienvenida/audio/a.b.mp3").status_code == 404


def test_juegos_de_baile_con_cancion():
    assert "empezarCancion(o)" in MOT and "trasBaile" in MOT and "lj-suena" in MOT
    for f in ("j_casa.js", "j_retos1.js", "j_retos2.js"):
        assert "cancion: true" in open(f"app/juegos_static/{f}", encoding="utf-8").read()
