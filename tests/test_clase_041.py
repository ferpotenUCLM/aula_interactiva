"""Spec 041: «dar clase» siempre funciona, la primera espera de 40 s y el cerrojo + la voz del modo fácil."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BIEN = (ROOT / "app" / "bienvenida_static" / "bienvenida.js").read_text(encoding="utf-8")
FAC = (ROOT / "app" / "assistant_static" / "facil.js").read_text(encoding="utf-8")
TPL = (ROOT / "app" / "html_template.py").read_text(encoding="utf-8")


def _cuerpo(src: str, firma: str, n: int = 2500) -> str:
    i = src.index(firma)
    return src[i:i + n]


def test_dar_clase_es_prioritaria():
    voz = _cuerpo(BIEN, "  function onVoice(t) {", 2600)
    # se decide antes que el eco, la voz de Michi, la charla y «para»
    assert "const aClase = phase !== 'liberacion' && phase !== 'vacia' && quiereClase(n, charlaOn);" in voz
    assert "if (LV.ahora() - michiHablaT < 5000 && !aClase) return;" in voz
    assert voz.index("if (aClase) return choose('aula');") < voz.index("if (oirExtra(t, n, 'voz')) return;")
    assert voz.index("if (aClase) return choose('aula');") < voz.index("if (insultado(t)) return;")
    # su propia pregunta («…chatear o dar clase») no la manda a clase
    assert "esEco(t) && !(aClase && !/chat/.test(n))" in voz
    # ya no depende de que no haya charla
    assert "if (!charlaOn && (/^(quiero |vamos a |venga |lumi )?(dar (la )?clase" not in BIEN


def test_dar_clase_entiende_y_no_se_pasa():
    f = _cuerpo(BIEN, "  function quiereClase(n, enCharla) {", 1500)
    for frag in ("(dar|da|demos|damos|a dar) (la |una )?clase", "(vamos|vamonos|vayamos|me voy|nos vamos|ir|ve|vete|llevame|llevanos|voy)",
                 "no (quiero|vamos|voy|me apetece)", "^(quien|que|cuando|donde|como|cual|por que|cuantos?|has|hay)",
                 "split(' ').length > 7", "return !enCharla &&"):
        assert frag in f, frag
    # en el chat también
    assert "|| quiereClase(norm(t), true)) { closeAll(); return; }" in BIEN


def test_primera_espera_de_40_s():
    assert "const ESPERA_INICIAL = 40000;" in BIEN
    intro = _cuerpo(BIEN, "      await say(ASK);", 400)
    assert intro.index("await esperaInicial();") < intro.index("if (!vidaActiva) vida();")
    esp = _cuerpo(BIEN, "  async function esperaInicial() {", 900)
    assert "if (yaEsperado || vidaActiva) return;" in esp and "yaEsperado = true;" in esp   # solo la primera vez
    assert "startWait();" in esp                                                         # luego, todo como siempre
    # ni se enfada, ni chistes, ni escenas de Michi o de Matrix mientras espera
    assert _cuerpo(BIEN, "  async function sulk() {", 300).count("if (esperandoInicio()) return;") == 1
    assert _cuerpo(BIEN, "  async function jokeAndSleep() {", 300).count("if (esperandoInicio()) return;") == 1
    assert BIEN.count("hueco: () => !esperandoInicio() && ") == 2
    assert BIEN.count("libre: () => !done && !liberando && !esperandoInicio()") == 4


def test_cerrojo_del_modo_facil():
    assert "el.onclick = () => { quieto = Date.now(); if (el.disabled) return; accion(b, el); };" in FAC
    acc = _cuerpo(FAC, "  async function accion(b, el) {", 600)
    assert "if (ocupado) { avisaOcupado(); return; }" in acc and "if (Date.now() < calmaHasta) return;" in acc
    assert "finally { ocupado = false;" in acc
    assert "calmaHasta = Date.now() + CALMA; pendiente = null;" in FAC and "CALMA = 1500" in FAC
    assert FAC.count("if (e.repeat) { e.preventDefault(); e.stopPropagation(); return; }") == 2   # teclas y elección
    assert "if (repetida(t)) return { estado: 'hecho', msg: 'Repetida (ya hecha)' };" in FAC
    assert FAC.count("libre: true") == 2                     # leer y copiar se pueden repetir / parar


def test_la_app_no_arranca_dos_grabaciones():
    s = _cuerpo(TPL, "async function startSession(){", 400)
    assert "if (state.session.active || startSession.arrancando) return;" in s
    assert "finally { startSession.arrancando = false; }" in s
    assert "async function startSession0(){" in TPL


def test_voz_natural_del_modo_facil():
    assert "function elegirPorVoz(t, bs) {" in FAC and "function numeroDe(t, total) {" in FAC
    for frase in ("'la uno'", "'opción dos'", "'pulsa la segunda'", "'la de abajo'", "'en un vídeo del portátil'", "'el segundo botón'"):
        assert frase in FAC, frase                           # casos de las pruebas propias (AulaFacil.pruebas)
    assert "¿Quieres decir «" in FAC and "Di «sí» o «no»." in FAC
    assert "const n = ['facil', 'normal'][numeroDe(t, 2)];" in FAC
