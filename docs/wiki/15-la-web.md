# La web por dentro

La app tiene dos mitades. El servidor (Python) está contado en las páginas anteriores. Esta trata de la otra: lo que se ve y se toca en el navegador. Son **93 guiones propios**, unas 28.000 líneas, sin librerías para la interfaz y sin paso de compilación.

> La versión larga, con imágenes y cuatro niveles de lectura: [La web, diseccionada](https://ferpotenuclm.github.io/aula_interactiva/wiki-web.html).

## El mapa del sitio

```mermaid
flowchart TD
  L["/lanzador"] --> W["/ · la clase<br/>y la habitación de Lumi"]
  L --> F["/?facil=1<br/>modo fácil"]
  L --> M["/mundo<br/>casita en 3D"]
  L --> P["/panel<br/>panel de control"]
  W --> E["/estudio · /cronica<br/>/biblioteca · /analytics"]
  W --> S["/laboratorio<br/>avatar, mirada, semblante, galaxia…"]
  A["Alumnos: QR + PIN"] --> V["/assistant/live<br/>subtítulos, quiz, dudas"]
  A --> B["/alumno-ble<br/>Bluetooth, sin wifi"]
```

Cada página es un HTML completo con su ruta. Si una falla, las demás siguen.

## El viaje de una frase

```mermaid
sequenceDiagram
  participant N as Navegador del profesor
  participant S as Servidor (mismo PC)
  participant M as Móvil del alumno
  N->>N: graba 10 s (micro, pestaña o ambos)
  N->>S: audio comprimido + copia WAV
  S-->>N: texto y quién habla
  N->>N: lo añade a la línea de tiempo
  N->>S: cada 3 s, los fragmentos nuevos
  S-->>M: evento con su número de orden
  Note over M: si se corta, pide «desde el 41»
```

Si Lumi estaba hablando durante esos 10 segundos, el trozo se descarta: su voz no es parte de la clase.

## El móvil no se recarga nunca

1. **Eventos del servidor** (SSE), con un latido cada 15 s.
2. Si la conexión falla dos veces en un minuto, **pregunta cada 2 s**.
3. Si se cae la wifi del profesor, las frases llegan **por los compañeros** (WebRTC, hasta 3), marcadas «sin confirmar».
4. Sin wifi en el centro, **Bluetooth**.

## Qué piezas hay

| Carpeta | Guiones | Qué hace |
|---|---:|---|
| `app/html_template.py` | — | La pantalla de clase: marcado, estilos y su guion |
| `app/bienvenida_static` | 32 | La vida de Lumi y de Michi |
| `app/juegos_static` | 15 | 18 juegos, 18 retos y 6 juegos de la otra hora |
| `app/assistant_static` | 4 | Asistente, 71 órdenes de voz, modo fácil y «¿quién eres?» |
| `app/lab_static` | 30 | Todo lo que usa la cámara, el avatar y el panel |
| `app/aula_static` | 3 | Aula Quiz, exámenes, dudas y malla entre móviles |
| `app/study_static` | 3 | Zona de estudio |
| `app/mundo_static` | 49 | La casita en 3D ([Hipergráficos, diseccionados](https://ferpotenuclm.github.io/aula_interactiva/wiki-hipergraficos.html)) |

## Qué se guarda en el navegador

| Cajón | Qué hay |
|---|---|
| `localStorage` | Tema, letra, modo, la clase en curso y los recuerdos de Lumi (`aula.*`, `lumi.*`) |
| IndexedDB | Tu cara escaneada, cifrada con una llave que ni la página puede copiar |
| Cache Storage | La copia de la página que se abre sin red (PWA) |
| `sessionStorage` | Quién usa la app ahora; se borra al cerrar la pestaña |

## Añadir algo sin romper lo que hay

Una función nueva es un fichero nuevo que se engancha. Una orden de voz, por ejemplo, es una entrada en el catálogo de `ordenes.js`:

```js
{ id: 'foto', g: 'Capturas', label: 'Capturar la pizarra',
  f: ['haz una foto', 'captura la pizarra', 'saca una foto'],
  hacer: () => pulsa('btnFrame') }
```

Con eso ya funciona en la voz, en el botón de Lumi y en la ayuda.

## Lo que falta

- Entre un trozo de audio y el siguiente hay un hueco: lo que tarda en escribirse, más 2 s. Lo que se diga justo ahí se pierde. La mejora pendiente es grabar con solape.
- En Firefox no se puede capturar el sonido de una pestaña.

---

[← Anterior](14-panel-y-semblante.md) · [Inicio](README.md) · [Siguiente →](16-jardin-dinamico.md)
