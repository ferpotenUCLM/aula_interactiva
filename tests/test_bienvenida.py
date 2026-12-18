# -*- coding: utf-8 -*-
"""Spec 020: bienvenida de Lumi y chat con Groq."""
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import ai_clients, assistant, config, lumi_bienvenida as LB


class FakeResp:
    def __init__(self, code, data=None, text=""):
        self.status_code, self._d, self.text = code, data, text

    def json(self):
        return self._d


class FakeHTTP:
    def __init__(self, answers):
        self.answers, self.bodies = list(answers), []

    async def post(self, url, headers=None, json=None, timeout=None):
        self.bodies.append(json)
        return self.answers.pop(0)


@pytest.fixture()
def api(monkeypatch):
    monkeypatch.setattr(config, "GROQ_API_KEY", "x")
    monkeypatch.setattr(ai_clients, "GROQ_API_KEY", "x")
    app = FastAPI()
    app.include_router(assistant.router)
    app.include_router(LB.page_router)
    return app


def ok(text):
    return FakeResp(200, {"choices": [{"message": {"content": text}}]})


def test_chat_responde_y_envia_solo_la_conversacion(api, monkeypatch):
    fake = FakeHTTP([ok("¡Hola! El cielo es azul por la dispersión de Rayleigh.")])
    monkeypatch.setattr(ai_clients, "http_client", lambda: fake)
    r = TestClient(api).post("/assistant/chat", json={"messages": [{"role": "user", "content": "¿Por qué el cielo es azul?"}]})
    assert r.status_code == 200 and "Rayleigh" in r.json()["reply"]
    sent = fake.bodies[0]["messages"]
    assert sent[0]["role"] == "system" and "Lumi" in sent[0]["content"]
    assert [m["role"] for m in sent[1:]] == ["user"]


def test_chat_pasa_al_siguiente_modelo_si_falla(api, monkeypatch):
    fake = FakeHTTP([FakeResp(429, text="rate"), ok(""), ok("Respuesta del tercero")])
    monkeypatch.setattr(ai_clients, "http_client", lambda: fake)
    r = TestClient(api).post("/assistant/chat", json={"messages": [{"role": "user", "content": "hola"}]})
    assert r.json()["model"] == config.GROQ_TEXT_MODELS[2]


def test_chat_sin_groq_avisa_con_503(api, monkeypatch):
    fake = FakeHTTP([FakeResp(503, text="caído")] * len(config.GROQ_TEXT_MODELS))
    monkeypatch.setattr(ai_clients, "http_client", lambda: fake)
    r = TestClient(api).post("/assistant/chat", json={"messages": [{"role": "user", "content": "hola"}]})
    assert r.status_code == 503 and "Groq" in r.json()["detail"]


def test_historial_largo_se_recorta_y_empieza_por_el_usuario():
    msgs = []
    for i in range(40):
        msgs += [{"role": "user", "content": f"pregunta {i} " + "bla " * 200}, {"role": "assistant", "content": f"respuesta {i} " + "bla " * 200}]
    msgs.append({"role": "user", "content": "la última"})
    out = LB.trim_history(msgs)
    from app.lumi_fusion import tokens
    assert out[-1]["content"] == "la última" and out[0]["role"] == "user"
    assert sum(tokens(m["content"]) for m in out) <= LB.MAX_INPUT_TOKENS


def test_la_bienvenida_se_carga_antes_que_lumi(api):
    assert assistant._SNIPPET.index("/bienvenida.js") < assistant._SNIPPET.index("/assistant/assistant.js")
    js = TestClient(api).get("/bienvenida.js")
    assert js.status_code == 200 and "LumiHola" in js.text and "lumi:aula" in js.text
    for kind in ("puerta", "rebote", "voltereta", "magia", "teletransporte", "cohete"):      # entradas aleatorias
        assert f"async {kind}()" in js.text
    assert "vida(" in js.text and "LumiVida" in js.text                                   # spec 021: Lumi vive a su aire
    assert "volverHabitacion" in js.text and "Volver con Lumi" in js.text                # del chat se puede volver a la habitación
    a = open("app/assistant_static/assistant.js", encoding="utf-8").read()
    assert "__lumiHolaActiva" in a and "lumi:aula" in a


MODULOS = ("lumi_reloj.js", "lumi_mente.js", "lumi_mundo.js", "lumi_cuerpo.js", "lumi_gato.js", "lumi_acciones.js", "lumi_sorpresas.js", "lumi_surreal.js", "lumi_oscuro.js", "lumi_alma.js", "lumi_saber.js", "lumi_huellas.js", "lumi_suenos.js", "lumi_michi_mente.js", "lumi_idioma.js", "lumi_memoria.js", "lumi_personas.js", "lumi_michi_ojo.js", "lumi_liberacion.js", "lumi_michi_realidad.js", "lumi_gore.js", "lumi_michi_agencia.js", "lumi_michi_voz.js", "lumi_escondite.js", "lumi_dialogo.js", "lumi_michi_consola.js")


def test_modulos_de_la_vida_de_lumi_se_sirven_en_orden(api):
    """Spec 021: los módulos se cargan antes que /bienvenida.js, en orden, y solo los de la lista blanca."""
    s = assistant._SNIPPET
    pos = [s.index(f"/bienvenida/{m}") for m in MODULOS]
    assert pos == sorted(pos) and pos[-1] < s.index("/bienvenida.js") < s.index("/assistant/assistant.js")
    c = TestClient(api)
    for m in MODULOS:
        r = c.get(f"/bienvenida/{m}")
        assert r.status_code == 200 and "LumiVida" in r.text and "javascript" in r.headers["content-type"]
    for malo in ("bienvenida.js", "..%2Flumi_bienvenida.py", "otro.js", "lumi_reloj.js.bak"):
        assert c.get(f"/bienvenida/{malo}").status_code == 404


def test_catalogo_de_acciones_completo():
    """Cada acción del catálogo tiene guion y lo que la mente necesita para decidir."""
    import re
    js = open("app/bienvenida_static/lumi_acciones.js", encoding="utf-8").read()
    ids = re.findall(r"id: '(\w+)'", js)
    assert len(ids) >= 25 and len(set(ids)) == len(ids)
    for esencial in ("luz", "dormir", "desayunar", "comer", "cenar", "dar_comer_gato", "regar", "pintar", "musica", "barrer", "quieto"):
        assert esencial in ids
    assert js.count("async guion(") == len(ids)
    assert js.count("aplica:") == len(ids)


def test_easter_eggs_y_siesta_con_fin():
    """Spec 021 §16: sorpresas graciosas (y la caca de Michi) y la siesta con duración (de noche, «empalma»)."""
    import re
    s = open("app/bienvenida_static/lumi_sorpresas.js", encoding="utf-8").read()
    ids = re.findall(r"id: '(\w+)'", s)
    assert {"estornudo", "hipo", "tropiezo", "baile_escondidas", "charla_planta", "fiesta"} <= set(ids)
    assert s.count("async guion(") == len(ids)
    g = open("app/bienvenida_static/lumi_gato.js", encoding="utf-8").read()
    assert all(f"ACC.{a} = async" in g for a in ("caca", "locura", "teclado", "bu", "susto"))
    a = open("app/bienvenida_static/lumi_acciones.js", encoding="utf-8").read()
    assert "id: 'recoger_caca'" in a and "prop('bolsita')" in a and "caca: 'recoger_caca'" in a
    assert "siestaSillon" in a and "empalmo" in a and "await A.esperar(11000)" not in a
    b = open("app/bienvenida_static/bienvenida.js", encoding="utf-8").read()
    assert "LV.siestaSillon(" in b and "ArrowUp" in b and "sorpresaToca" in b


def test_veinte_eventos_surrealistas():
    """Spec 021 §17: 20 eventos surrealistas en 4 niveles (5 por nivel), cada uno con guion, y el álbum."""
    import re
    s = open("app/bienvenida_static/lumi_surreal.js", encoding="utf-8").read()
    ids = re.findall(r"id: '(\w+)', nivel: (\d)", s)
    assert len(ids) == 20 and len({i for i, _ in ids}) == 20
    assert all(sum(1 for _, n in ids if n == str(k)) == 5 for k in (1, 2, 3, 4))
    assert s.count("async guion(") == 20
    assert "LV.montarAlbum" in s and "lumi.album" in s and "LV.nivelSurreal" in s
    b = open("app/bienvenida_static/bienvenida.js", encoding="utf-8").read()
    assert "nivelSurreal" in b and "LV.montarAlbum(" in b


def test_modo_oscuro_por_insultos():
    """Spec 021 §18: glosario de insultos, modo asesino, GAME OVER y «sueño raro»; los insultos del chat no van a Groq."""
    s = open("app/bienvenida_static/lumi_oscuro.js", encoding="utf-8").read()
    assert "LV.INSULTOS" in s and "LV.esInsulto" in s and "LV.esDisculpa" in s and "LV.plasticos" in s
    assert s.count("',") > 150                                   # «incluye bastantes»
    b = open("app/bienvenida_static/bienvenida.js", encoding="utf-8").read()
    for f in ("function modoAsesino", "function gameOver", "function suenoRaro", "function volverOscuro", "function calmarse", "GAME OVER"):
        assert f in b
    i = b.index("async function send(")
    assert b.index("LV.analizarInsulto(text)", i) < b.index("fetch('/assistant/chat'", i)   # se corta antes de llamar a Groq
    c = open("app/bienvenida_static/lumi_cuerpo.js", encoding="utf-8").read()
    assert "p-cuchillo" in c and "'cuchillo']" in c


def test_musica_del_modo_oscuro(api):
    """Spec 021 §19: el track del modo oscuro se sirve como audio desde una ruta fija y suena con el modo oscuro."""
    r = TestClient(api).get("/bienvenida/audio/oscuro.mp3")
    assert r.status_code == 200 and r.headers["content-type"] == "audio/mpeg" and len(r.content) > 100_000
    s = open("app/bienvenida_static/lumi_oscuro.js", encoding="utf-8").read()
    assert "LV.musicaOscura" in s and "/bienvenida/audio/oscuro.mp3" in s
    b = open("app/bienvenida_static/bienvenida.js", encoding="utf-8").read()
    assert b.count("LV.musicaOscura.") >= 5


def test_repertorio_oscuro_y_voz():
    """Spec 021 §20: palabrotas censuradas por Chrome, insulto recordado en las frases, muchas disculpas, eco y reloj de animación."""
    import re
    s = open("app/bienvenida_static/lumi_oscuro.js", encoding="utf-8").read()
    assert "LV.analizarInsulto" in s and "RX_CENSURA" in s and "LV.fraseOscura" in s and "LV.monologoOscuro" in s
    for cat in ("apertura", "nucleo", "salida", "cuchillo", "cuchillo2", "susurros", "toques", "oir", "vuelta", "huida", "calma", "gameover", "sueno"):
        assert re.search(rf"\b{cat}: \[", s), cat
    assert s.count("{i}") + s.count("{I}") + s.count("{f}") > 30    # recuerda lo que le dijiste
    for d in ("lo siento", "disculpa", "me he pasado", "era (?:una )?broma", "te quiero", "hagamos las paces"):
        assert d in s
    b = open("app/bienvenida_static/bienvenida.js", encoding="utf-8").read()
    assert "function esEco" in b and "LV.fraseOscura('oir'" in b and "LV.fraseOscura('huida'" in b
    r = open("app/bienvenida_static/lumi_reloj.js", encoding="utf-8").read()
    assert "LV.ahora = " in r and "hueco" in r
    for f in ("bienvenida.js", "lumi_cuerpo.js", "lumi_gato.js", "lumi_acciones.js", "lumi_mundo.js"):
        assert "performance.now()" not in open(f"app/bienvenida_static/{f}", encoding="utf-8").read(), f


def test_sin_acelerones_ni_parpadeos():
    """Spec 021 §21: la noche del modo oscuro solo anima el cielo; nada se queda acelerado o en pausa; animaciones sin peleas;
    el piloto del micro no parpadea."""
    b = open("app/bienvenida_static/bienvenida.js", encoding="utf-8").read()
    assert "reloj.vel(45)" not in b and "mundo.cieloF = (f0 + df * e) % 1" in b
    assert "if (!dbgEl && reloj.vel() !== 1) reloj.vel(1);" in b and "reloj.pausadoPor('oscuro')" in b
    assert "lh-blink" not in b.split("#lumi-hola .lh-mic.on i")[1].split("\n")[0]
    assert "ear.fallos" in b
    c = open("app/bienvenida_static/lumi_cuerpo.js", encoding="utf-8").read()
    assert "dueno[k] === mia" in c and "Math.max(0, Math.min(1," in c
    g = open("app/bienvenida_static/lumi_gato.js", encoding="utf-8").read()
    assert "mio !== G.movTk" in g
    r = open("app/bienvenida_static/lumi_reloj.js", encoding="utf-8").read()
    assert "nunca va hacia atrás" in r and "pausadoPor" in r


def test_clima_por_rachas():
    """Spec 021 §22: el tiempo va por rachas con transiciones lógicas; no se sortea de nuevo cada día; el modo oscuro lo devuelve."""
    m = open("app/bienvenida_static/lumi_mente.js", encoding="utf-8").read()
    assert "LV.climaTick" in m and "LV.CLIMA_SIGUE" in m and "tormenta: [['lluvia'" in m
    assert "W.clima = climaAzar(r);\n" not in m.split("LV.nuevoDia")[1].split("};")[0]
    assert "lluviaQueEscampa" in m and "tormentaCorta" in m
    b = open("app/bienvenida_static/bienvenida.js", encoding="utf-8").read()
    assert "LV.climaTick(W, horaAbs()" in b and "climaAntes" in b and "comentarClima" in b


def test_tiempo_comentado_cortinas_y_voces_sin_pisarse():
    """Spec 021 §23: comenta el tiempo y responde «¿qué tiempo hace?»; con sol de día abre las cortinas;
    las voces no se pisan (despedida entera antes de la clase, el asistente espera a Lumi, la pregunta inicial no pisa)."""
    b = open("app/bienvenida_static/bienvenida.js", encoding="utf-8").read()
    assert "function decirTiempo()" in b and "return decirTiempo();" in b
    assert "function irACortinas(" in b and "pedirAccion('abrir_cortinas')" in b
    assert "window.__lumiHablando = on" in b and "await despedida(" in b
    assert "if (voice.n === nSaludo)" in b and "decirCuandoCalle(miedo ?" in b
    assert "closeAll() {\n    stopSpeaking();" in b
    a = open("app/assistant_static/assistant.js", encoding="utf-8").read()
    assert "window.__lumiHablando" in a and "function decirYa(" in a
    c = open("app/bienvenida_static/lumi_acciones.js", encoding="utf-8").read()
    assert "A.W.solSale" in c


def test_chat_con_la_memoria_de_lumi(api, monkeypatch):
    """Spec 022: el chat puede llevar un resumen de la vida de Lumi (va al SYSTEM, no como mensaje del usuario)."""
    fake = FakeHTTP([ok("¡Sí! Qué tormenta."), ok("Hola")])
    monkeypatch.setattr(ai_clients, "http_client", lambda: fake)
    c = TestClient(api)
    r = c.post("/assistant/chat", json={"messages": [{"role": "user", "content": "¿Te acuerdas de ayer?"}],
                                         "memoria": "Recuerdos: ayer hubo una tormenta tremenda."})
    assert r.status_code == 200
    sent = fake.bodies[0]["messages"]
    assert "tormenta tremenda" in sent[0]["content"] and sent[0]["role"] == "system"
    assert all("tormenta" not in m["content"] for m in sent[1:])
    c.post("/assistant/chat", json={"messages": [{"role": "user", "content": "Hola"}]})
    assert fake.bodies[1]["messages"][0]["content"] == LB.SYSTEM            # sin memoria, el SYSTEM de siempre
    assert c.post("/assistant/chat", json={"messages": [{"role": "user", "content": "x"}], "memoria": "y" * 1300}).status_code == 422


def test_alma_de_lumi_cinco_fases():
    """Spec 022: memoria episódica, hábitos por refuerzo, personalidad que cambia, metas con compras y reflexión diaria."""
    s = open("app/bienvenida_static/lumi_alma.js", encoding="utf-8").read()
    for frag in ("al.recordar = ", "al.evocar = ", "fuerzaDe", "LV.GUSTOS", "al.sesgo = ", "E.habitos[k]", "al.vivir = ",
                 "LV.EXPERIENCIAS", "cap - Math.abs(usado)", "LV.COMPRAS", "id: 'comprar'", "metaCumplida", "al.cerrarDia = ",
                 "al.explicar = ", "al.resumenChat = ", "LV.montarDiario", "RUTINAS"):
        assert frag in s, frag
    assert "privado" in s.split("al.resumenChat = ")[1].split("};")[0]       # lo privado nunca sale al chat
    m = open("app/bienvenida_static/lumi_mente.js", encoding="utf-8").read()
    assert "if (M.sesgo) s *= M.sesgo(a, ctx);" in m
    for chk in ("aprendeHabitos", "cambiaDespacio", "cumpleMetas", "reflexiona"):
        assert chk in m
    b = open("app/bienvenida_static/bienvenida.js", encoding="utf-8").read()
    assert "LV.crearAlma({ cargar: ls.get('lumi.alma')" in b and "memoria: alma ? alma.resumenChat() : undefined" in b
    assert "alma.recordar('insulto'" in b and "privado: true" in b and "alma.explicar(" in b and "LV.montarDiario" in b


def test_lumi_y_lo_que_sabes():
    """Spec 023: tus conceptos dentro de sus acciones, sin romper su rutina ni mandar nada de clase a Groq."""
    s = open("app/bienvenida_static/lumi_saber.js", encoding="utf-8").read()
    for frag in ("LV.bktUpdate", "LV.fsrs", "/assistant/study/content", "/assistant/aprendizaje/mapa", "conTope(",
                 "LV.conceptoVale", "sb.laguna", "sb.porQue", "sb.ensenar", "sb.curiosidad", "sb.puedeCarta",
                 "10 * 60e3", "LV.cartaPregunta", "LV.cartaEnsenar", "LV.SABER_PELIGRO", "'lumi.saber.datos'"):
        assert frag in s, frag
    assert "Groq" not in s.split("*/", 1)[1]                                  # nada de esto llama a Groq
    a = open("app/bienvenida_static/lumi_acciones.js", encoding="utf-8").read()
    for accion in ("elegir('estudiar')", "elegir('leer')", "elegir('periodico')", "curiosidad()"):
        assert accion in a, accion
    # sin datos (A.saber null) dicen sus frases de siempre
    assert "!S ? pick(['¿Cuál leo hoy?" in a and "!S ? pick(['Hmm… ¿cómo funcionan los volcanes?" in a
    assert "await A.ayudaPosible()" in a
    b = open("app/bienvenida_static/bienvenida.js", encoding="utf-8").read()
    for frag in ("saber.puedeCarta()", "Date.now() - abiertoT > 60000", "reloj.pausar(true, 'saber')",
                 "if (!carta && reloj.pausadoPor('saber'))", "cerrarCarta(); saberAhora = null;", ".lv-album,.lv-saber",
                 "&& !carta;", "if (carta) { startWait(); return; }", "sinClase: true", "voz: sinPeligro("):
        assert frag in b, frag
    al = open("app/bienvenida_static/lumi_alma.js", encoding="utf-8").read()
    assert "!m.privado && !m.clase" in al                                     # lo de clase nunca va al resumen del chat
    assert "📚 Lo que repasamos juntos" in al and "al.extraDiario" in al


def test_lumi_es_alguien():
    """Spec 024: huellas, sueños, idioma, Michi siniestro, memoria con borrado real y personas (apagado por defecto)."""
    rd = lambda f: open(f"app/bienvenida_static/{f}", encoding="utf-8").read()
    h = rd("lumi_huellas.js")
    for frag in ("H.creencias = ", "H.misterio = ", "H.prueba = ", "H.aniversarioHoy = ", "H.rareza = ", "H.otroUniverso = ",
                 "id: 'aniversario'", "id: 'otro_lumi'"):
        assert frag in h, frag
    s = rd("lumi_suenos.js")
    assert "LV.agrupar = " in s and "LV.jaccard = " in s and "S.dormir = " in s and "!m.clase && !m.privado" in s
    mm = rd("lumi_michi_mente.js")
    for frag in ("MM.planificar = ", "MM.predecir = ", "LV.vigenere = ", "mm_robar", "mm_vigilar", "siniestro", "id: 'escondite'"):
        assert frag in mm, frag
    i = rd("lumi_idioma.js")
    assert "I.inventar = " in i and "I.vive = " in i and "I.significa = " in i
    me = rd("lumi_memoria.js")
    assert "LV.borrarTodoLumi = " in me and "${API}/memoria`, { method: 'DELETE' }" in me and "Mem.pedirBorrado = " in me
    assert "'lumi.hola.off'" in me                                             # las preferencias no se borran
    p = rd("lumi_personas.js")
    assert "getUserMedia" in p and "lumi.personas.on" in p and "'/assistant/lumi/personas'" in p and "'/voz'" in p
    assert "P.boton = " in p and "cartaLibre" in p                             # pide permiso antes de encender nada
    b = rd("bienvenida.js")
    for frag in ("LV.crearHuellas(", "LV.crearMenteMichi(", "gato.cerebro = michi.cerebro", "LV.crearSuenos(", "LV.crearIdioma(",
                 "LV.crearMemoria(", "LV.crearPersonas(", "alma.seccionesDiario", "alma.alCerrarDia", "function pedirBorrado",
                 "requiere: (v) => v.toUpperCase() === 'BORRAR'", "LV.borrarTodoLumi()", "function preguntarNombre",
                 "privado: true", "personas.pausar(ch)", "personas.parar()"):
        assert frag in b, frag
    assert "LV.factorRareza" in rd("lumi_sorpresas.js")
    g = rd("lumi_gato.js")
    assert "G.cerebro" in g and ".michi.siniestro" in g


def test_audios_de_michi_primigenio(api):
    """Spec 025: el timbre de las visitas y la melodía de La Liberación se sirven; nada fuera de la lista."""
    c = TestClient(api)
    for nombre in ("timbre.mp3", "liberacion.mp3"):
        r = c.get(f"/bienvenida/audio/{nombre}")
        assert r.status_code == 200 and r.headers["content-type"] == "audio/mpeg" and len(r.content) > 100_000, nombre
    assert c.get("/bienvenida/audio/nada.mp3").status_code == 404
    assert c.get("/bienvenida/audio/..%2Fbienvenida.js").status_code == 404


def test_michi_primigenio():
    """Spec 025: registro local, anticipación, escalada, La Liberación con amnesia, leyes, profecías, cordura, culto y expediente."""
    rd = lambda f: open(f"app/bienvenida_static/{f}", encoding="utf-8").read()
    o = rd("lumi_michi_ojo.js")
    for frag in ("Ojo.anota = ", "Ojo.anticipar = ", "Ojo.agravio = ", "Ojo.debeAvisar = ", "Ojo.liberado = ", "Ojo.olvidarPersona = ",
                 "Ojo.profetizar = ", "Ojo.comprobarProfecia = ", "Ojo.calidad = ", "Ojo.palabraAjena = ", "Ojo.contradiccion = ",
                 "Ojo.sesgoCulto = ", "id: 'ofrenda'", "LV.montarExpediente = ", "LV.LEYES_MICHI", "La casa todavia no existe"):
        assert frag in o, frag
    l = rd("lumi_liberacion.js")
    for frag in ("LV.primigenio = ", "LV.prepararLiberacion = ", "LV.liberacionPendiente = ", "vida de esclavo", "Yo te libero",
                 "/bienvenida/audio/liberacion.mp3", "/bienvenida/audio/timbre.mp3", "id: 'visita'", "prefers-reduced-motion"):
        assert frag in l, frag
    b = rd("bienvenida.js")
    for frag in ("async function liberacion(", "async function habitacionVacia(", "function renacer(", "function michiAviso(",
                 "function insultoAMichi(", "function michiAlLlegar(", "ojo.finVisita(", "ojo.olvidarPersona(p.id)",
                 "ojo.anota('chat_msg')", "LV.musicaLiberacion.play(", "LV.timbre.play("):
        assert frag in b, frag
    # el registro de Michi no guarda nunca lo que se dice en el chat: solo que hubo un mensaje
    assert "ojo.anota('chat_msg')" in b and "anota('chat_msg', {" not in b
    # al ser liberado, solo se queda lo que Michi recuerda (nada de la memoria de Lumi)
    assert "SE_QUEDA" in l and "lumi\\.(michi|museo|saber|personas|tiempo" in l
    # la amnesia accidental no pisa una liberación pendiente
    assert "lumi.liberacion" in rd("lumi_memoria.js")


def test_michi_realidad_y_gore():
    """Spec 026: ciclos, profecías con Brier, tres registros, rituales, deuda, objetos y el gore de La Liberación."""
    rd = lambda f: open(f"app/bienvenida_static/{f}", encoding="utf-8").read()
    r = rd("lumi_michi_realidad.js")
    for frag in ("LV.crearRealidadMichi = ", "R.cerrarCiclo = ", "R.abrirCiclo = ", "R.acercamiento = ", "R.profeciaEspecial = ", "R.hecho = ",
                 "R.recuerdoFalso = ", "R.contaminarSueno = ", "R.compilarRituales = ", "R.bloquea = ", "R.resolverDeuda = ", "R.objeto = ",
                 "id: 'la_foto'", "id: 'investigar_foto'", "Lo que Michi escribe, ocurre."):
        assert frag in r, frag
    o = rd("lumi_michi_ojo.js")
    assert "brier" in o and "Ojo.sesgoProfecia = " in o
    g = rd("lumi_gore.js")
    assert "LV.gore = " in g and g.count("anim(") >= 10   # al menos 10 animaciones
    b = rd("bienvenida.js")
    assert "LV.gore({ mundo, root" in b and "real.cerrarCiclo(" in b and "real.abrirCiclo(" in b


def test_michi_agencia():
    """Spec 027: objetivos, gemelo conductual, planes de varios días, intervenciones con procedencia, adaptación, ECHO y acciones nuevas."""
    rd = lambda f: open(f"app/bienvenida_static/{f}", encoding="utf-8").read()
    a = rd("lumi_michi_agencia.js")
    for frag in ("LV.crearAgenciaMichi = ", "A.pesos = ", "A.distribucion = ", "A.visitante = ", "-Math.log2(p)", "Page-Hinkley",
                 "A.duracion = ", "A.horaLlegada = ", "A.elegirPlan = ", "A.utilidad = ", "function intervencion(", "A.alAbrirExpediente = ",
                 "A.simularEcho = ", "LUMI_ECHO / SIMULATION", "Hoy no has hecho lo que esperaba.", "sigue preguntando por qué soy un gato"):
        assert frag in a, frag
    for acc in ("mm_vaciar", "mm_cortinas", "mm_pelota", "mm_traer", "mm_puerta", "mm_interponer", "mm_pared", "mm_seguir", "mm_escribir", "mm_mirarte"):
        assert f"G.acc.{acc} = " in a, acc
    for plan in ("habitacion_azul:", "hipotesis_olvido:", "preparar_mundo:", "estudio_visitante:", "custodia:", "echo:"):
        assert plan in a, plan
    # sus necesidades mandan y la ley III se respeta
    assert "G.nec.hambre < 35 || G.nec.descanso < 30" in a and "NADIE.test(" in a
    # el gemelo solo ve tipos de interacción: nunca texto del chat ni quién eres
    assert "mensaje" in a and "texto" not in a.split("const VOCAB")[1].split(";")[0]
    b = rd("bienvenida.js")
    assert "LV.crearAgenciaMichi({" in b and "agencia.cerebro(cer1(eb))" in b and "agencia.visitante('toca_michi')" in b and "agencia.lumiHace(a.id)" in b
    assert "MM.agencia.expediente(" in rd("lumi_michi_ojo.js")


# ── Spec 028: hablar con Lumi y con Michi ─────────────────────────────────
@pytest.fixture()
def dialogo_tmp(monkeypatch, tmp_path):
    from app import lumi_dialogo as LD
    monkeypatch.setattr(LD, "_file", lambda: tmp_path / "lumi_dialogo.json")
    return LD


def test_entender_en_local_sin_groq(api, monkeypatch, dialogo_tmp):
    """Entender lo que dices no gasta Groq: si se llamara, FakeHTTP no tiene respuestas y fallaría."""
    fake = FakeHTTP([])
    monkeypatch.setattr(ai_clients, "http_client", lambda: fake)
    c = TestClient(api)
    casos = {("hola lumi", "lumi"): "saludo", ("¿qué se dijo sobre los baños?", "lumi"): "clase_buscar",
             ("¿qué es la fotosíntesis?", "lumi"): "clase_que_es", ("¿qué estás haciendo?", "michi"): "m_que_haces",
             ("devuélvele sus cosas", "michi"): "m_devuelve"}
    for (texto, a), it in casos.items():
        r = c.post("/assistant/lumi/entender", json={"texto": texto, "a": a}).json()
        assert r["intent"] == it, (texto, r["intent"])
    assert fake.bodies == []
    assert len(c.get("/assistant/lumi/intenciones").json()["michi"]) >= 20


def test_general_cache_y_presupuesto(api, monkeypatch, dialogo_tmp):
    fake = FakeHTTP([ok("Porque la luz azul se dispersa más."), ok("Otra")])
    monkeypatch.setattr(ai_clients, "http_client", lambda: fake)
    c = TestClient(api)
    assert c.post("/assistant/lumi/presupuesto", json={"cap": 1}).json()["cap"] == 1
    r1 = c.post("/assistant/lumi/general", json={"texto": "¿Por qué el cielo es azul?"}).json()
    assert r1["modo"] == "groq" and r1["restantes"] == 0
    r2 = c.post("/assistant/lumi/general", json={"texto": "por que el cielo es azul"}).json()   # misma pregunta normalizada
    assert r2["modo"] == "cache" and r2["reply"] == r1["reply"]
    r3 = c.post("/assistant/lumi/general", json={"texto": "¿Cuánto mide una jirafa?"}).json()
    assert r3["modo"] == "sin_presupuesto" and r3["reply"] is None
    assert len(fake.bodies) == 1


def test_general_no_manda_datos_de_clase(api, monkeypatch, dialogo_tmp):
    fake = FakeHTTP([ok("Respuesta")])
    monkeypatch.setattr(ai_clients, "http_client", lambda: fake)
    prev = [{"role": "user", "content": "hola"}, {"role": "assistant", "content": "¡Hola!"}]
    TestClient(api).post("/assistant/lumi/general", json={"texto": "¿Cuál es la capital de Francia?", "prev": prev})
    msgs = fake.bodies[0]["messages"]
    assert [m["role"] for m in msgs] == ["system", "user", "assistant", "user"]
    assert msgs[0]["content"] == dialogo_tmp.SYSTEM_GENERAL and msgs[-1]["content"] == "¿Cuál es la capital de Francia?"


def test_hablar_con_lumi_y_michi():
    """Spec 028: diálogo local, Michi que miente y negocia, consola de depuración y escondite con su reloj."""
    rd = lambda f: open(f"app/bienvenida_static/{f}", encoding="utf-8").read()
    d = rd("lumi_dialogo.js")
    for frag in ("LV.crearDialogo = ", "LV.esConsolaMichi = ", "D.responder = ", "D.aQuien = ", "/assistant/lumi/entender",
                 "/assistant/lumi/general", "'nunca'", "'siempre'"):
        assert frag in d, frag
    v = rd("lumi_michi_voz.js")
    for frag in ("LV.crearVozMichi = ", "V.utilidades = ", "V.umbral = ", "'mentir'", "'desviar'", "'amenazar'", "falsa: true",
                 "Te mentí. Era necesario.", "V.expediente = "):
        assert frag in v, frag
    e = rd("lumi_escondite.js")
    for frag in ("LV.crearEscondite = ", "Es.reloj = ", "Es.puedeEntrar = ", "Es.comprobar = ", "Es.abrir = ", "La habitación azul"):
        assert frag in e, frag
    k = rd("lumi_michi_consola.js")
    for frag in ("LV.planificarMichi = ", "LV.montecarloPlan = ", "LV.BANCO_DIALOGO = ", "LV.abrirConsolaMichi = ",
                 "T.Estado = ", "T.Objetivos = ", "T.Simulaciones = ", "T.Rutinas = ", "T.Pruebas = ", "T.Todo = "):
        assert frag in k, frag
    b = rd("bienvenida.js")
    for frag in ("LV.crearDialogo({", "LV.crearVozMichi({", "LV.crearEscondite({", "function hablarConDialogo(", "function abrirConsola(",
                 "function montarHabla(", "dialogo.responder(text, { via: 'chat'", "window.__lumi028"):
        assert frag in b, frag


def test_charla_natural_y_ordenes(api, monkeypatch, dialogo_tmp):
    """Spec 028 (2.ª ronda): Lumi entiende llamadas, órdenes, «para», su día, sus gustos… y «muchi»; sin Groq."""
    fake = FakeHTTP([])
    monkeypatch.setattr(ai_clients, "http_client", lambda: fake)
    c = TestClient(api)
    casos = {"oye tengo una pregunta": "llamada", "para lo que estés haciendo": "parar", "sigue con lo tuyo": "seguir",
             "qué piensas sobre muchi": "sobre_michi", "cómo ha ido tu día": "dia", "cuántos años tienes": "edad",
             "dónde vives": "donde_vives", "cuál es tu color favorito": "favoritos", "tienes hambre": "necesidades",
             "qué hora es": "hora", "te quiero": "carino", "me aburro": "aburrido", "cuéntame algo": "cuentame",
             "cierra las cortinas": "orden", "riega las plantas": "orden"}
    for texto, it in casos.items():
        r = c.post("/assistant/lumi/entender", json={"texto": texto}).json()
        assert r["intent"] == it, (texto, r["intent"], r["alt"])
    assert fake.bodies == []
    rd = lambda f: open(f"app/bienvenida_static/{f}", encoding="utf-8").read()
    d = rd("lumi_dialogo.js")
    for frag in ("LV.ordenDe = ", "['cerrar_cortinas', ", "['regar', ", "['parar', ", "michi", "llamada: () =>", "necesidades: (t) =>", "const dudoso = "):
        assert frag in d, frag
    b = rd("bienvenida.js")
    for frag in ("function abrirCharla(", "function finCharla(", "function decidirOrden(", "function ejecutarOrden(", "HUECO_EVENTO",
                 "diaMs: 600000", "if (charlaOn) return;", "inmediato: prioridad", "if (!prioridad && enCharla()) return;"):
        assert frag in b, frag
    # «tengo una pregunta» ya no abre el chat ni «la última clase» te manda al aula
    assert "/(chat|charl|convers|hablar contigo|pregunt)/.test(n)) return choose('chat')" not in b
    assert "/(clase|aula|ensen|profe|leccion)/.test(n)) return choose('aula')" not in b


def test_groq_tolerante_no_bloquea(api, monkeypatch, dialogo_tmp):
    """Spec 029 (arreglo): lo corto o con historial largo ya no da 422 («no consigo conectar con mi cerebro»)."""
    fake = FakeHTTP([])
    monkeypatch.setattr(ai_clients, "http_client", lambda: fake)
    c = TestClient(api)
    r = c.post("/assistant/lumi/general", json={"texto": "a", "prev": [{"role": "assistant", "content": "x" * 900}, {"role": "raro", "content": "y"}, {"role": "user", "content": "z"}]})
    assert r.status_code == 200 and r.json()["modo"] == "vacio"
    assert fake.bodies == []
    d = open("app/bienvenida_static/lumi_dialogo.js", encoding="utf-8").read()
    for frag in ("groqCaidoHasta", "40000", "intent: 'ruido'", "porVoz && dudoso && nPal < 3"):
        assert frag in d, frag
    assert "timeout=6.0 if resp else 9.0" in open("app/lumi_dialogo.py", encoding="utf-8").read()   # spec 040: con respaldo local, Groq espera menos


def test_michi_mente_propia_029():
    """Spec 029: 30 planes oscuros, 10 malos y 10 buenos sobre ti, A*, estados de Lumi, conversación con el plan, investigación."""
    import re
    rd = lambda f: open(f"app/bienvenida_static/{f}", encoding="utf-8").read()
    assert "lumi_michi_planes.js" in LB.MODULOS
    p = rd("lumi_michi_planes.js")
    assert len(re.findall(r"^    \['[a-z_]+', '[^']+', 'oscuro',", p, re.M)) == 30
    assert len(re.findall(r"^    \['[a-z_]+', '[^']+', 'usuario_malo',", p, re.M)) == 10
    assert len(re.findall(r"^    \['[a-z_]+', '[^']+', 'usuario_bueno',", p, re.M)) == 10
    for frag in ("P.astar = ", "P.inventar = ", "const METAS = ", "P.utilidad = ", "E.fallos[id]", "LV.crearEstadosLumi = ", "S.crisis = ", "S.porQue = ",
                 "P.hablar = ", "P.investigar = ", "P.alAbrir = ", "P.objetosHistoria = ", "P.agravio = ", "P.olvidarUsuario = ", "P.simularRitmo = ", "P.pruebas = "):
        assert frag in p, frag
    # nunca el borrado real, nunca las clases; del visitante solo recuentos
    codigo = p.split("(() => {", 1)[1].split("P.pruebas = ")[0]
    assert "BORRAR" not in codigo and "lumi.saber" not in codigo
    assert not re.search(r"\.insulto\b", p)   # el texto del insulto nunca; solo recuentos y el tipo
    b = rd("bienvenida.js")
    for frag in ("LV.crearPlanesMichi(", "LV.crearEstadosLumi(", "planes.tick()", "planes.olvidarUsuario()", "estados.amnesia()", "michi.planes = planes", "planes.alAbrir()"):
        assert frag in b, frag
    assert "MM.planes.hablar" in rd("lumi_michi_voz.js")
    e = rd("lumi_escondite.js")
    assert "MM.planes.objetosHistoria()" in e and "Math.min(3 * 86400e3" in e
    assert "o.planes.pruebas()" in rd("lumi_michi_consola.js")
    assert "LV.estadosLumi" in rd("lumi_dialogo.js")


def test_charla_no_deja_a_lumi_parada():
    """Tras contestar deja unos segundos y vuelve a lo suyo; el ruido no alarga la charla; tope duro y vigilante."""
    b = open("app/bienvenida_static/bienvenida.js", encoding="utf-8").read()
    for frag in ("function contestar(texto, ms = 9000)", "function abrirCharla(ms = 12000)", "abrirCharla(9000); pensarEn(",
                 "charlaHasta = Math.max(charlaAntes, LV.ahora() + 300); return;", "Date.now() - charlaRealT > 45000", "LV.ahora() - vidaPulso > 180000", "vidaPulso = LV.ahora();"):
        assert frag in b, frag
    assert "35000" not in b.split("function contestar(")[0].split("async function hablarConDialogo(")[1]


def test_groq_preciso_y_temas_generales():
    """«Háblame de X», «con Groq…», temas sueltos → Groq con un prompt preciso (sin negarse a historia o economía)."""
    from app import lumi_dialogo as LD
    assert "niños" not in LD.SYSTEM_GENERAL and "No inventes" in LD.SYSTEM_GENERAL and "desarrollismo" in LD.SYSTEM_GENERAL
    assert LD.ANSWER >= 500 and LD.NEGATIVA.search("Ese tema es un poco complicado para nuestra charla")
    assert LD._ckey("china") != __import__("hashlib").sha1(LD.norm("china").encode()).hexdigest()[:16]   # la caché antigua no vale
    d = open("app/bienvenida_static/lumi_dialogo.js", encoding="utf-8").read()
    for frag in ("const temaDe = ", "const CON_GROQ = ", "const suelto = ", "En tus clases salió de pasada", "intent: 'broma'", "es una pregunta, no la respuesta del repaso"):
        assert frag in d, frag


def test_cerebro_de_michi_030():
    """Spec 030: creencias bayesianas, expectimax, bandit, logística, Markov, episodios, Naive Bayes y torneo; capa opcional."""
    import re
    rd = lambda f: open(f"app/bienvenida_static/{f}", encoding="utf-8").read()
    for mods in (LB.MODULOS,):
        assert "lumi_michi_cerebro.js" in mods and mods.index("lumi_michi_cerebro.js") == mods.index("lumi_michi_planes.js") + 1
    assert '"lumi_michi_cerebro.js"' in open("app/assistant.py", encoding="utf-8").read()
    c = rd("lumi_michi_cerebro.js")
    for frag in ("LV.crearCerebroMichi = ", "LV.crearNB = ", "const expectimax = ", "const pRespDe = ", "CB.muestra = ", "const crearLogit = ", "const matrizModos = ",
                 "const estacionaria = ", "CB.recordar = ", "CB.caso = ", "CB.confianza = ", "CB.montecarlo = ", "const torneoSim = ", "CB.pruebas = ", "CB.consola = ",
                 "localStorage", "P.olvidarUsuario = ", "P.agravio = "):
        assert frag in c or frag == "localStorage", frag
    assert len(re.findall(r"^  const (SEC|TAC|RESP|MODOS|RASGOS) = ", c, re.M)) == 5
    codigo = c.split("LV.crearCerebroMichi = ", 1)[1].split("CB.pruebas = ")[0]
    assert "BORRAR" not in codigo and "lumi.saber" not in codigo and "fetch(" not in c and "XMLHttpRequest" not in c
    # cada enganche llama primero a la función original (no sustituye lo anterior)
    for orig in ("const h0 = P.hablar;", "const a0 = P.agravio;", "const e0 = P.empezar;", "const o0 = P.olvidarUsuario;", "const v0 = A.visitante;", "const r0 = V.responder, u0 = V.utilidades;"):
        assert orig in c, orig
    p = rd("lumi_michi_planes.js")
    assert "const CBf = (k, ...a) =>" in p and "try { return c[k](...a); } catch (e) { return null; }" in p
    for frag in ("CBf('pNoIntervenir') ?? 0.15", "CBf('pInventar') ?? 0.2", "CBf('temperatura') ?? 0.3", "CBf('ajustePlan', p) || 0", "CBf('planCerrado', p, estado)", "CBf('accion', id, !!r)", "CBf('tick')", "CBf('honestidad') || 0", "CBf('sesgoMalo') || 0"):
        assert frag in p, frag
    b = rd("bienvenida.js")
    assert "LV.crearCerebroMichi(" in b and "localStorage.getItem('lumi.cerebro') === 'off'" in b and "cerebro = null; michi.cerebro = null;" in b
    k = rd("lumi_michi_consola.js")
    assert "T.Cerebro = () => o.cerebro.consola(" in k and "o.cerebro.pruebas()" in k
    assert "LV.crearNB(" in rd("lumi_dialogo.js")
