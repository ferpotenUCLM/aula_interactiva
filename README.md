# Aula Inclusiva PRO

<p align="center"><img src="docs/img/logo.png" alt="Aula Inclusiva PRO con Lumi" width="520"></p>

<p align="center">
  <a href="https://codespaces.new/ferpotenUCLM/aula_interactiva?quickstart=1"><img src="https://github.com/codespaces/badge.svg" alt="Abrir la demo en GitHub Codespaces"></a>
</p>

<p align="center">
  🌐 <a href="https://ferpotenuclm.github.io/aula_interactiva/"><strong>Web del proyecto</strong></a> ·
  🚀 <a href="docs/PROBAR_LA_DEMO.md"><strong>Probar la demo</strong></a> ·
  📘 <a href="docs/wiki/README.md"><strong>Wiki técnica</strong></a>
</p>

Aplicación web para que **todo el alumnado pueda seguir una clase**, también quien tiene dificultades para oír,
ver, leer o concentrarse. Mientras el profesor habla, la app transcribe la clase, lee la pizarra, identifica quién
habla y lo convierte en subtítulos, resúmenes y material de estudio. La acompaña **Lumi**, un asistente con
personalidad propia que vive en su casita (con su gato Michi), conversa por voz o por escrito y ayuda a repasar.

Hecha con Python (FastAPI) en el servidor y HTML, CSS y JavaScript sin frameworks en el navegador.

<p align="center"><img src="docs/img/casita.webp" alt="La casita de Lumi y Michi en 3D: Lumi de pie en la alfombra, Michi sentado a su lado y la habitación iluminada por la tarde" width="820"></p>

## Vídeo de demostración

▶️ **[Ver el vídeo de demostración](https://www.youtube.com/watch?v=4XvK-fx8o0U)**

📘 **[Wiki técnica](docs/wiki/README.md)**: 16 páginas con diagramas que se leen aquí mismo en GitHub (arquitectura, flujo de
la clase, respaldo sin internet, módulos, seguridad, rendimiento, accesibilidad, despliegue, la casita en 3D y su jardín). Versión visual en una sola página: [`docs/wiki.html`](docs/wiki.html).

🔎 **Seis wikis a fondo**, de «desde cero» a «las tripas»: [diarización](https://ferpotenuclm.github.io/aula_interactiva/wiki-diarizacion.html) ·
[Lumi](https://ferpotenuclm.github.io/aula_interactiva/wiki-lumi.html) · [Michi](https://ferpotenuclm.github.io/aula_interactiva/wiki-michi.html) ·
[la web](https://ferpotenuclm.github.io/aula_interactiva/wiki-web.html) · [hipergráficos](https://ferpotenuclm.github.io/aula_interactiva/wiki-hipergraficos.html) ·
[jardín dinámico](https://ferpotenuclm.github.io/aula_interactiva/wiki-jardin.html).

## Qué hace

- **Clase en directo**: transcribe lo que se dice (micrófono o una pestaña, p. ej. una clase en YouTube), captura la
  pizarra cada cierto tiempo y lee su texto, e intenta identificar a cada persona por su voz.
- **Subtítulos para el alumnado**: cualquiera puede seguirlos desde su móvil con un código QR, sin instalar nada.
- **Resumen de la clase**: une lo dicho y lo escrito en la pizarra en un resumen que se puede escuchar y exportar
  (Markdown, JSON, TXT o impreso). Cinco modos: formal, cercano, para personas ciegas, para personas sordas y esencial.
- **Lumi**: asistente que habla y escucha, responde dudas de la clase y preguntas generales, tiene memoria,
  sentimientos y rutina propia. Su gato Michi tiene su propia historia, que se descubre poco a poco.
- **Cuatro puertas** (`/lanzador`): la web de siempre, el modo fácil, los hipergráficos o el panel de control. En Windows, con doble clic en
  `scripts\abrir_lumi.cmd`.
- **La casita en 3D** (`/mundo`): la misma Lumi y el mismo Michi en una habitación con luz de verdad y aspecto de cuadro. Las cosas se tocan,
  se lanzan y contestan; hay nueve recetas paso a paso, diez juegos con su historia, tormentas, cuentos y más de 40 sucesos animados. El
  [jardín](docs/wiki/16-jardin-dinamico.md) cambia con el mes de verdad, crece con lo que hacéis y recibe a diez animales del Paraguay.
  Motor propio en WebGL2, sin librerías ni nada descargado. Entre 33 y 60 imágenes por segundo en un portátil sin tarjeta gráfica.
- **Panel de control** (`/panel`): cámara, ojos, semblante, gráficos, letra y voz en un solo sitio, también hablando.
- **Que Lumi note si algo no cuadra** (`/semblante`): si quieres, y solo si quieres, lee tu cara y ofrece otra explicación o un descanso. Pregunta,
  explica en qué se basa y se deja corregir. Ninguna imagen se guarda ni sale del ordenador.
- **Laboratorio** (`/laboratorio`): tu avatar dibujado por código (16 KB) que mueve la boca con la voz de Lumi, los conceptos del
  curso como una galaxia en WebGL, gestos ante la cámara (la mano levantada cuenta como pregunta), el sonido con forma para quien
  no oye y un panel con lo que gasta la app medido en vivo.
- **Tu reflejo** (`/rostro`): escaneas tu cara con la cámara y se vuelve un avatar 3D con tu piel y tus gestos (478 puntos, WebGL sin
  librerías). Sigue el cursor con los ojos, habla con la voz de Lumi, te imita y admite gafas, audífono, implante, pelo o acuarela. Se
  guarda cifrada en el navegador. Los móviles pueden verla en directo, solo si el alumno lo activa en «Mi perfil».
- **Tu cara con las fotos del móvil**: lees un código QR, haces unas 15 fotos guiadas y el ordenador monta una cabeza de miles de puntos
  con tu piel, tus arrugas, tus dientes y tu iris (menos de un minuto, sin servicios de fuera). Las fotos se borran al acabar. Después mide
  el parecido con fotos que no había visto y te propone un juego: «¿foto o avatar?». Tu avatar vive al lado de la charla y te imita;
  si asientes, niegas o levantas las cejas, Lumi lo entiende.
- **Mil miradas**: si solo tienes la cámara del ordenador, la app toma 24 imágenes de cada postura y las funde en una con más detalle que
  cualquiera de ellas, como hacen los telescopios. Sin redes que inventen piel: todo sale de tus imágenes.
- **La veleta de la clase** (`/animo`): por lo que se escribe en las preguntas anónimas, qué temas cuestan y cuáles gustan, y qué propone
  Lumi. No usa cámara ni voz, no dice quién y no guarda nada. Acierta unas tres de cada cuatro frases, por eso las enseña siempre.
- **Sin manos**: puntero con la nariz, el dedo o los ojos (9 puntos de calibración, el error medido y aviso si cambia la luz), botones imán, teclado con
  palabras de clase (`/teclado`), lectura que ilumina el renglón y varita que explica palabras (`/lectura`).
- **Enséñale tú** (`/reflejo`): le explicas un concepto y te dice qué ha entendido, qué falta y qué no cuadra con la clase. Olvida si no
  repasas. «Mente visible» enseña qué encuentra cada fuente y por qué gana una.
- **Datos de internet con su fuente**: si algo no está en tus clases ni en tus apuntes, Lumi lo busca en Wikipedia y cita la frase
  y el enlace. Solo sale la consulta, nunca datos de clase (`AULA_RED=0` lo apaga).
- **Móviles que se ayudan**: si a un alumno se le corta la conexión, los de al lado le pasan los subtítulos (WebRTC, marcados «sin
  confirmar»), y puede buscar en la clase desde su móvil aunque se quede sin red.
- **Biblioteca de apuntes**: sube tus apuntes (`.txt`, `.md` o código) y Lumi te dice en qué archivo, sección y línea está
  cada cosa, y te avisa si no cuadra con lo que se dijo en clase. No salen de tu ordenador.
- **Estudio**: tarjetas, preguntas y huecos para rellenar generados a partir de las clases.
- **Analytics y Crónica del curso**: temas tratados, participación y la historia de todo el curso.
- **Aula participativa**: encuestas, «me he perdido» y ritmo de la clase en tiempo real.
- **Sala de juegos**: minijuegos originales que se controlan con la cámara (manos, cara y cuerpo).
- **Accesibilidad**: modo fácil, temas oscuro, claro y de alto contraste, texto grande, iconos grandes, lectura en
  voz alta, atajos de teclado, regiones ARIA y respeto a «reducir movimiento».
- **Funciona sin internet**: si falla la nube, la transcripción, la voz y las respuestas pasan a modelos locales.

## Probarlo en GitHub Codespaces (sin instalar nada)

1. Pulsa el botón **Open in GitHub Codespaces** de arriba (o **Code → Codespaces → Create codespace on main**).
2. Te pedirá el secreto `GROQ_API_KEY`: es gratis en <https://console.groq.com/keys>. Puedes dejarlo vacío, pero sin él
   no hay transcripción ni resúmenes en la nube.
3. Espera a que termine la instalación (unos minutos la primera vez): la configuración de `.devcontainer/` instala
   las dependencias y **arranca la app sola**.
4. Se abre una pestaña con la app (o pestaña *Ports* → globo del puerto **8000**). Usa Chrome o Edge.

Qué probar en 3 minutos: [docs/PROBAR_LA_DEMO.md](docs/PROBAR_LA_DEMO.md).

> El puerto 8000 del Codespace es **privado**: solo lo abre tu cuenta de GitHub. Por eso el Codespace arranca con
> `AULA_LAN_FULL=1`, que deja usar el panel completo a través del proxy de GitHub. No pongas el puerto en «Public».
>
> En el Codespace funcionan Groq, la voz de Lumi y todo el panel. El micrófono y la cámara los pide tu navegador.
> Los cerebros locales (Ollama, modelos de 1–4 GB) están pensados para un ordenador propio.

## Instalarlo en tu ordenador

Requisitos: Python 3.11 o superior, Chrome o Edge, y una clave gratuita de Groq.

**Windows (PowerShell)**

```powershell
cd aula_interactiva
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item env.ejemplo .env      # y escribe tu GROQ_API_KEY dentro de .env
python aula_inclusiva_pro.py
```

**Linux, macOS o WSL**

```bash
cd aula_interactiva
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp env.ejemplo .env             # y escribe tu GROQ_API_KEY dentro de .env
./iniciar.sh                    # usa siempre el .venv de esta carpeta
```

Abre <http://localhost:8000> en Chrome o Edge, o <http://localhost:8000/lanzador> para elegir cómo entrar. Si en Windows el servidor corre
en WSL, `scripts\abrir_lumi.cmd` lo arranca y abre el lanzador en su propia ventana (con `-Acceso` deja un icono en el escritorio). La primera vez la app crea la carpeta `aula_data/`, donde guarda las
clases, las voces inscritas y los modelos descargados (nunca se sube al repositorio).

## Configuración

Todo va en `.env` (copia de `env.ejemplo`). Solo la primera es obligatoria.

| Variable | Para qué |
|---|---|
| `GROQ_API_KEY` | Transcripción, lectura de la pizarra y respuestas. |
| `MISTRAL_API_KEY` | Opcional: respaldo para el chat general cuando se acaba el cupo de Groq. |
| `OVH_AI_ENDPOINTS_ACCESS_TOKEN` | Opcional: respaldo de texto y transcripción, también con contenido de clase. |
| `AULA_DATA_DIR` | Carpeta de datos (por defecto `aula_data`). |
| `AULA_HOST` / `AULA_PORT` | Dirección y puerto (por defecto `0.0.0.0:8000`). |
| `AULA_LAN_FULL=1` | Permite el panel completo desde otro equipo (por defecto, desde fuera solo se ven los subtítulos). |
| `AULA_PAQUETE=0`, `AULA_VOZ_CACHE=0`, `AULA_PRECALENTAR=0` | Desactivan las optimizaciones de velocidad. |
| `AULA_MAX_SUBIDA_MB` | Tamaño máximo de lo que se sube (100 MB por defecto). |

## Cómo se usa en clase

1. **Personas**: inscribe las voces (nombre y 4–6 s de muestra).
2. **Iniciar sesión**: elige micrófono, pestaña o ambos; la app transcribe en ciclos de unos segundos.
3. **Pizarra**: captura manual o automática (cada 30 s, 60 s, 2 min o al cambiar la imagen).
4. **Compartir**: enseña el QR para que el alumnado vea los subtítulos en su móvil.
5. **Fin de clase**: la app une todo en un resumen que se puede escuchar, exportar y repasar en Estudio.

## Funciones avanzadas

### Reparto del cupo de Groq
La app vigila el cupo que le queda a Groq (viene en cada respuesta). Si se agota, cada parte pasa a su respaldo:
otras nubes gratuitas si hay clave, o modelos en el propio ordenador. Con menos del 15 % libre, el audio se
transcribe en local y la pizarra se lee primero con OCR. La cabecera lo indica («🧭 Groq 62 % libre…»).

### Cerebros locales
En el chat de Lumi, el desplegable de cerebros → «🧠 Gestionar cerebros». Cinco modelos pequeños de serie
(Gemma 4 E2B, Qwen 3.5 0.8B, Granite 4.2 3B, LFM 2.5 1.2B Thinking y Qwen 3 1.7B), que se descargan con permiso y
mostrando su licencia: con Ollama, o como copia dentro de la app (motor llama.cpp, con huella SHA-256 comprobada).
También se importa cualquier modelo de <https://ollama.com/library>. Lo que se pregunta a un cerebro local no sale
del ordenador, y la respuesta aparece palabra a palabra.

Motor integrado (opcional, sin Ollama):

```bash
pip install --only-binary=:all: --extra-index-url https://abetlen.github.io/llama-cpp-python/whl/cpu llama-cpp-python==0.3.38
```

### Sin internet
Si falla la nube: transcripción con faster-whisper o Vosk, voz con Piper, lectura de la pizarra con RapidOCR y
respuestas con un cerebro local. Lo local es solo respaldo: nunca sustituye al servicio original si este funciona.

### Velocidad
- Los scripts del navegador se sirven en un único paquete comprimido y guardado en caché (`/paquete.js`); si
  fallara, se cargan sueltos como antes.
- HTML, JS, CSS y JSON van comprimidos (los subtítulos en directo y el audio, no).
- Las listas de clases, el análisis de temas y la voz de las frases ya dichas se recuerdan.
- Al arrancar, el servidor prepara en segundo plano lo que antes hacía esperar a la primera visita.

Medido en un portátil sin GPU: abrir la app pasa de 4 s a 1,4 s la primera vez y a medio segundo las siguientes; la
lista de cursos, de 1,7 s a 30 ms; la Crónica, de 9 s a 25 ms; una frase de Lumi ya dicha, de 1 s a 40 ms. Se repite
con `python scripts/bench_app.py` (usa una copia temporal de tus datos). Todas las cifras: [rendimiento](docs/wiki/07-rendimiento.md).

### Depurar la vida de Lumi
Lumi apunta cada tarea interrumpida y cada vez que se despierta, con la causa. En la consola del navegador:
`LumiVida.cajaNegra()`. Con `?lumi=debug` en la dirección aparece un panel con su estado, la hora de su casa y
botones para acelerar el tiempo o lanzar eventos.

## Privacidad y seguridad

- Las clases, voces, memorias de Lumi y cachés se guardan solo en `aula_data/`, en tu ordenador.
- A la nube solo va lo imprescindible para transcribir y resumir. Lo privado (memorias, nombres) no se envía al
  chat general. Mistral (cuya capa gratuita entrena con lo que recibe) solo se usa para preguntas generales, salvo
  que se active `AULA_MISTRAL_CLASE=1`.
- Desde otro dispositivo solo se ven los subtítulos; el panel completo, solo desde el propio equipo.
- Las órdenes que llegan desde otra web abierta en el navegador se rechazan; hay límite de tamaño de subida,
  cabeceras de protección y un registro de errores (`aula_data/errores.log`).
- La cámara no guarda nada y nunca se enciende sin un aviso visible. Leer la cara está apagado de fábrica, lo enciende cada persona para sí misma y,
  en centros educativos de la Unión Europea, no interpreta emociones porque la ley lo prohíbe ([detalles](docs/wiki/14-panel-y-semblante.md)).

## Pruebas

```bash
python -m pytest tests -q
```

572 pruebas automáticas: servidor, seguridad, accesibilidad, voz, cupo, cerebros locales, avatar, mirada, casita en 3D, jardín y la vida de Lumi.

## Estructura

```
aula_inclusiva_pro.py      punto de entrada (servidor FastAPI + uvicorn)
aula_inclusiva_demo.py     alias de compatibilidad
requirements.txt           dependencias
env.ejemplo                plantilla de configuración (.env)
app/                       servidor: rutas, IA, archivo de clases, Lumi, seguridad…
app/*_static/              páginas, scripts, estilos, imágenes y sonidos de cada parte
tests/                     pruebas automáticas (pytest)
scripts/                   utilidades: abrir Lumi en Windows, red local, emisor Bluetooth y medidas de velocidad
docs/                      web del proyecto (index.html), wiki técnica (wiki/ y wiki.html), guía de la demo
.devcontainer/             configuración de GitHub Codespaces (instala y arranca la app sola)
```

## Limitaciones conocidas

- La identificación de hablantes es aproximada (huella de voz ligera, sin redes neuronales): funciona mejor con
  voces muy distintas y buen micrófono. La sensibilidad se ajusta en el panel Personas.
- Necesita Chrome o Edge para el micrófono, la cámara y la captura de pestañas.
- Los cerebros locales necesitan de 1 a 5 GB de disco y unos 8 GB de RAM.
- La casita en 3D está pensada para un ordenador con WebGL2; en el móvil conviene la web de siempre.
- La mirada, la lectura de la cara y el avatar se han medido con personas simuladas: falta probarlos con personas de verdad.

## Créditos y licencias

- Groq, Edge TTS, faster-whisper, Vosk, Piper, RapidOCR, ONNX Runtime y llama.cpp, cada uno con su licencia.
- Los modelos locales tienen sus propias licencias (Apache 2.0, términos de Gemma, licencia LFM); la app las
  enseña antes de descargarlos.
- Los efectos de sonido y la música de la casa de Lumi son recortes de piezas de terceros incluidos con fines
  educativos en este proyecto académico; pertenecen a sus autores y no deben redistribuirse ni reutilizarse.
