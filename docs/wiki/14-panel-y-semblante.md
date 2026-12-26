# Panel de control, mirada fina y semblante

> Detrás del reloj de la casita hay un cuadro de palancas. Michi ya las ha tocado todas.

![El panel de control](../img/panel.webp)

## Todo en un sitio

El panel (`/panel`) junta lo que antes estaba repartido. Se abre desde el lanzador, desde la pantalla donde cada persona elige quién es y cómo entrar (tecla 3), desde la barra de arriba, en el modo fácil y **por voz** («panel de control»). Si se abre durante una clase, aparece encima sin cortar la grabación.

| Sección | Qué se maneja |
|---|---|
| Ojos y manos | Señalar con los ojos, la nariz o el dedo; calibrar; ver si la luz y la distancia son buenas |
| Que Lumi te lea la cara | Encender, apagar, permisos y diario |
| Gráficos | Calidad del 3D, toque de pintura y movimiento |
| Aspecto y voz | Colores, letra, perfiles y voz |
| Todas las puertas | Cada página de la aplicación, con un buscador |
| Este ordenador | Lo que gasta la app ahora mismo, medido |

Los ajustes se guardan para cada persona, y dentro del panel basta con decir en alto lo que pone en un botón.

## Mirada fina: señalar con los ojos

Una cámara normal no es un aparato de seguimiento ocular. El iris ocupa una docena de píxeles, y basta mover la cabeza o encender una lámpara para que la cuenta se tuerza. La mirada fina (`mirafina.js`) trata cada problema por separado:

```mermaid
flowchart LR
  A["Borde del iris<br/>en la imagen completa,<br/>con la luz de cada lado"] --> B["Postura de la cabeza:<br/>55 puntos que no se mueven<br/>al hablar ni al parpadear"]
  B --> C["Calibración con física dentro:<br/>ya sabe cómo gira un ojo,<br/>solo aprende lo tuyo"]
  C --> D["Fijaciones: promedia<br/>cuando el ojo está quieto,<br/>no se retrasa al saltar"]
  D --> E["Punto en la pantalla"]
  F["Vigilante de la luz"] -. "avisa si ha cambiado<br/>o elige la calibración que toca" .-> C
```

- **Otra luz, otro sitio.** Recuerda en qué luz se calibró. Si cambia, avisa y basta un repaso de unos segundos, sin olvidar la anterior.
- **De noche.** Propone encender una lámpara delante o usa la propia pantalla como luz.
- **Lo que no llega, se dice.** Enseña el error medido con puntos que no ha usado para aprender, y ofrece «Ojos + nariz»: miras la zona y afinas con la nariz.

Medido con una **persona simulada** (una cara sintética ante una cámara simulada de ordenador), error en píxeles de pantalla:

| Situación | Antes | Ahora |
|---|---:|---:|
| Siete escenas con luz de casa, de fácil a difícil | 68–249 | **27–65** |
| Con la cabeza girada respecto a la calibración | 1623 | **56** |
| Casi a oscuras, tras el repaso | 708–944 | **168–201** |

En la práctica es entre 1 y 2 cm con luz normal y entre 4 y 6 a oscuras. **Falta medirlo con personas y cámaras de verdad.** En la página `/mirada` se calibra jugando: hay que seguir a Michi con los ojos.

## Semblante: que Lumi note si algo no cuadra

Si la persona quiere, Lumi le mira la cara y responde: si lleva un rato con el ceño fruncido, ofrece otra explicación; si se le cierran los ojos, un descanso; si está a gusto, no molesta.

**Está apagado de fábrica.** Lo enciende cada persona, para sí misma, después de leer qué hace. Mientras está encendido se ve siempre, y se apaga al cambiar de pestaña.

```mermaid
flowchart LR
  C["Cámara"] --> G["Gestos y postura<br/>(números)"]
  G --> T["Lo que necesita tiempo:<br/>parpadeos, bostezos, quietud"]
  T --> M["Hipótesis: suma pistas a favor<br/>y en contra, y dice cuánto se fía"]
  X["Lo que pasa en la app:<br/>fallos, tema, lo que escribes"] --> M
  M --> O["Ofrece algo… o se calla"]
  O --> P["Tú la corriges y aprende"]
  P --> M
  C -. "la imagen se olvida al instante" .-> N["✗ no se guarda<br/>✗ no sale del ordenador"]
```

Una cara no es un termómetro. El ceño fruncido acompaña a la duda y también a la concentración, así que Lumi **pregunta** en vez de afirmar, explica en qué se basa y se la puede corregir. Trabaja con cinco estados (concentración, algo no te cuadra, cansancio, a gusto, la cabeza en otra cosa) y con dos salidas honradas: «no lo tengo claro» y «no te veo bien». No hay red neuronal que ponga etiquetas: son pistas con un peso que se puede leer en la página `/semblante`.

Con gestos simulados acierta 89 de 90 casos de examen. Es una comprobación de que las cuentas funcionan, **no una medida con personas**.

### Qué se guarda

- **Nada, salvo que se pida.** Quien quiera un diario guarda cinco números por minuto, solo en este ordenador. Se borra solo a los 120 días, se puede exportar (CSV) y borrar entero.
- **El diario no inventa.** Para decir «te concentras mejor por la mañana» necesita varios días y una diferencia que no se explique por azar.
- **De un grupo, solo si son cinco o más**, sin nombres y con el mismo peso para cada persona. El profesor nunca ve la cara ni el estado de nadie.

### Qué dice la ley

- **Paraguay.** La [Ley 7593/2025 de protección de datos personales](https://www.bacn.gov.py/leyes-paraguayas/12924/ley-n-75932025-de-proteccion-de-datos-personales-en-la-republica-del-paraguay) pide un permiso claro y más cuidado con los menores. Por eso la cámara se pregunta siempre antes, se puede decir que no en cualquier momento y, con menos de 18 años, hace falta que la familia y el centro lo sepan y estén de acuerdo.
- **Unión Europea.** El [artículo 5.1.f del Reglamento de IA](https://ai-act-service-desk.ec.europa.eu/es/ai-act/article-5) prohíbe deducir emociones en centros educativos, salvo por motivos médicos o de seguridad. Si se elige «centro educativo de la Unión Europea», la app **no interpreta nada**: solo enseña parpadeo, distancia y postura.

Esto es información, no asesoramiento legal: antes de usarlo en un centro conviene consultarlo con quien lleve la protección de datos.

---

[← Anterior](13-casita-3d.md) · [Inicio](README.md) · [Siguiente →](15-la-web.md)
