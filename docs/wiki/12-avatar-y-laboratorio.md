# Laboratorio, avatar y «mil miradas»

> En la casita de Lumi hay un espejo que guarda reflejos. El tuyo despierta cuando te mira bien: te sigue con los ojos, habla con la voz de Lumi y aprende tus gestos. Michi dice que hay alguien detrás del cristal.

El laboratorio (`/laboratorio`) reúne lo más experimental de la app. Todo corre en el ordenador, sin servicios de fuera ni bibliotecas de terceros en la página, salvo MediaPipe, que ya usaba la sala de juegos.

| Página | Qué es | Módulos |
|---|---|---|
| `/laboratorio` | Avatar dibujado, galaxia de conceptos en WebGL, señales con la mano, sonido con forma y consumo medido en vivo | `lumi_lab.py` |
| `/rostro` | Tu cara escaneada y convertida en un avatar 3D | `lumi_escaner.py`, `lumi_cara3d.py`, `lumi_miradas.py` |
| `/lectura`, `/teclado` | Leer y escribir sin manos: nariz, dedo u ojos | `lab_static/rastreo.js`, `mirada.js` |
| `/reflejo` | «Enséñale tú»: explicas un concepto y te dice qué ha entendido | `lumi_reflejo.py` |
| `/animo` | La veleta de la clase: qué temas cuestan y cuáles gustan, solo por lo escrito | `lumi_animo.py` |
| `/biblioteca` | Tus apuntes con la cita exacta y avisos de lo que no cuadra con la clase | `lumi_biblioteca.py` |

## Tres maneras de escanear tu cara

| | Escaneo rápido | Mil miradas | Con fotos del móvil |
|---|---|---|---|
| Con qué | La cámara del ordenador | La cámara del ordenador | 15 fotos guiadas del móvil |
| Cuánto tarda | Medio minuto | Dos minutos de posturas y uno de montaje | Según las fotos, y menos de un minuto de montaje |
| Puntos de la malla | 478 | Unos 7000 | Unos 7000 |
| Para qué | Probarlo ya | Lo más fiel que da esa cámara | Lo más fiel de todo |

Solo se puede escanear la cara de quien está delante (se compara con la cámara). Para menores está el avatar dibujado. Las fotos viven en memoria y se borran al acabar; la cara se guarda cifrada en el navegador.

## Mil miradas

Una cámara web da pocas líneas, ruido y un enfoque blando. Pero da **muchas imágenes por segundo**, y entre una y otra la cabeza nunca está exactamente en el mismo sitio. Esos movimientos diminutos enseñan detalles que caen entre los píxeles. El método aprovecha eso con ideas conocidas de la astronomía y la fotografía, encadenadas:

```mermaid
flowchart LR
  A["24 imágenes por postura"] --> B["Se descartan las movidas, giradas o tapadas"]
  B --> C["Se alinean: 478 puntos y flujo óptico"]
  C --> D["Lluvia de píxeles sobre una rejilla de hasta el doble (drizzle)"]
  D --> E["Cada zona pesa según lo que coincide con las demás"]
  E --> F["Se deshace el desenfoque medido en la propia foto (Richardson–Lucy)"]
  F --> G["Una foto por postura"]
  G --> H["Montaje de la cara 3D"]
```

No hay red neuronal que invente poros: **todo el detalle sale de tus imágenes**. Si una ráfaga falla, se usa su mejor imagen y sigue.

La página te guía con voz y sonidos (de perfil no se ve la pantalla), la propia pantalla te alumbra y hay una estrella por cada mirada. Quien no pueda abrir mucho la boca o subir las cejas llega igual: la exigencia baja a los pocos segundos. Si cambias de pestaña, la cámara se apaga y puedes seguir por donde ibas.

### Medido, con una cara sintética

Se simuló una cámara de 720p con luz de casa (ruido, desenfoque y compresión) sobre una cara cuya forma y color exactos se conocen.

| Medida | Una imagen | 24 fundidas |
|---|---:|---:|
| Parecido con la verdad, de frente (PSNR) | 34,8 dB | **36,6 dB** |
| Detalle más fino, correlación con la verdad | 0,63 | **0,82** |
| Detalle fino de perfil | 0,54 | **0,77** |
| Error de la malla completa (mediana) | 0,48 mm | **0,43 mm** |

Con una sola foto, la mediana del error de la malla es de 2,9 mm. Con buena luz la mejora es menor (35,7 → 37,1 dB). **Falta medirlo con personas y cámaras de verdad**: una cara real se mueve, brilla y tiene pelo.

## Sin manos

El puntero se mueve con la nariz, el dedo o los ojos. Los ojos se calibran con nueve puntos y la app enseña el error que ha medido. Cómo acierta más que antes, en [Panel, mirada fina y semblante](14-panel-y-semblante.md); lo demás, en [accesibilidad](08-accesibilidad.md).

## La veleta y «Enséñale tú»

- **La veleta** clasifica preguntas anónimas escritas (nunca caras ni voces). Acierta 37 de 50 frases inventadas que no había visto, y por eso enseña siempre las frases.
- **«Enséñale tú»** compara lo que explicas con lo que se dijo en clase y responde de tres formas: dicho, «¿es esto?» o falta. De 46 explicaciones inventadas, una respuesta firme fue mala y 11 quedaron en duda para que decida la persona.

---

[← Anterior](11-limitaciones.md) · [Inicio](README.md) · [Siguiente →](13-casita-3d.md)
