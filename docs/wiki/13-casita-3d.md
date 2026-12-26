# La casita en 3D: modo hipergráficos

> Dicen que la primera lección que escribió Lumi pesaba tanto que partió la isla del suelo… y la casa echó a volar.

![La casita en 3D: Lumi, Michi y su habitación](../img/casita.webp)

La web de siempre sigue igual. Esto es **otra puerta a la misma casa**, para quien tenga un ordenador que pueda con ella: la habitación de Lumi y Michi en tres dimensiones, con luz de verdad y aspecto de cuadro pintado. Funciona sin internet y no descarga nada de fuera.

> Cómo está hecho el motor, pieza a pieza: [Hipergráficos, diseccionados](https://ferpotenuclm.github.io/aula_interactiva/wiki-hipergraficos.html). El jardín tiene su propia página: [Jardín dinámico](16-jardin-dinamico.md).

## Cómo se entra

![El lanzador, con sus cuatro puertas](../img/lanzador.webp)

| Puerta | Dirección | Para qué |
|---|---|---|
| La web de siempre | `/` | La clase, el estudio y la habitación de Lumi |
| Modo fácil | `/?facil=1` | Botones grandes y Lumi contando cada paso |
| **Hipergráficos** | `/mundo` | La casita en 3D |
| Panel de control | `/panel` | Cámara, ojos, semblante, dibujo y datos |

El lanzador (`/lanzador`) comprueba si el ordenador puede con el 3D y recuerda la última puerta. En Windows basta un doble clic en `scripts\abrir_lumi.cmd`: arranca el servidor si hace falta y abre el lanzador en su propia ventana. Desde la web también se llega por voz («hipergráficos») o por el panel.

## Qué se puede hacer

| | |
|---|---|
| ![Lumi y Michi esperan delante del horno](../img/casita-horno.webp) | ![Lumi corta la sopa paraguaya](../img/casita-receta.webp) |
| **Cocinar.** Nueve recetas paso a paso (sopa paraguaya, chipa, vorí vorí, mbejú, cocido quemado…). Lumi se lava las manos, pica, amasa, hornea, prueba y sirve. | **Mirar de cerca.** Todo lo que toca existe y se mueve: se puede acercar la cámara a la tabla, a la olla o al horno por dentro. |
| ![El jardín en primavera, con la huerta, un tucán y un carpincho](../img/casita-jardin.webp) | ![La torre de cubos que quería ver la luna](../img/casita-juego.webp) |
| **Salir al jardín.** Las estaciones son las de verdad, la huerta crece con lo que hacéis y vienen pájaros. El estanque y su pez, la pandorga, los farolillos. Llueve, hay tormenta y sale el sol cuando toca. | **Jugar.** Diez juegos, y cada uno es un trozo de su historia: la torre que quería ver la luna, el paraguas que no quería bajar, el reloj de flores… |

- **Tocar.** Las cosas se cogen, se lanzan, ruedan y rebotan; las cortinas se corren con la mano, las cuerdas del arpa suenan y el agua hace ondas. Cada objeto tiene su ficha con su historia.
- **Pedir.** Se habla con Lumi y con Michi por voz o por escrito, igual que en la web: «toca el arpa», «haz chipa», «cuéntame un cuento», «vamos a estirar».
- **Respirar, estirar y escuchar.** Hay ejercicios cortos guiados y tres cuentos con un teatrillo de papel que sale del libro.
- **Sentirse acompañado.** Si la persona enciende la lectura de la cara (ver [Panel y semblante](14-panel-y-semblante.md)), Lumi y Michi responden con el cuerpo: devuelven la sonrisa, se les pega el bostezo o esperan si alguien se va. Y la pantalla puede hacer de ventana: si te asomas a un lado, ves la casa desde ese lado.

## Es la misma Lumi, no otra

El modo 3D no copia a Lumi: **carga los mismos guiones que la web** (sus ganas, su memoria, sus voces, sus sorpresas) y, en vez de mover el dibujo de la página, mueve cuerpos. Lo que aprende en un sitio lo sabe en el otro.

```mermaid
flowchart LR
  subgraph WEB["Lo que ya había en la web"]
    C["Ganas, memoria, diálogo,<br/>sorpresas y Michi<br/>(lumi_*.js)"]
  end
  C --> H["Habitación dibujada (web)"]
  C --> P["Puente (vida.js)"]
  P --> CU["Cuerpos: esqueletos que calculan<br/>dónde poner manos y pies"]
  P --> ES["Más de 40 sucesos con su escena"]
  P --> CO["Cocina, jardín, juegos y cuentos"]
```

Los sucesos de la web tienen aquí su propia animación: el pez que busca Albacete, la lluvia kawaii, la fiesta secreta, el marciano… También La Liberación, contada con pintura en lugar de sangre. Y hay ratos nuevos que solo pasan en la casita: el arpa que toca sola, la noche de los peces, un corazón de pétalos.

## Cómo está hecho

El motor es propio: WebGL2 y JavaScript, **sin librerías y sin un solo modelo, foto o textura descargados**. Todo sale de cuentas al entrar. Son 49 módulos, más la página y sus estilos (1,6 MB; unos 570 KB comprimidos), en `app/mundo_static/`.

```mermaid
flowchart LR
  S["Sombras del sol<br/>y de la lámpara"] --> G["Lo visible:<br/>color, relieve y movimiento"]
  G --> R["Luz que rebota<br/>en paredes y suelo"]
  R --> A["Rincones oscuros<br/>y rayos de sol"]
  A --> L["Luz, reflejos,<br/>cristales y motas"]
  L --> T["Suavizado<br/>en el tiempo"]
  T --> F["Resplandor, desenfoque<br/>y pinceladas"]
```

| Pieza | Qué hace | Archivos |
|---|---|---|
| Motor | Dibuja cada imagen en el orden de arriba y mide lo que tarda | `motor.js`, `luces.js`, `texturas.js` |
| Formas | Muebles y figuras hechos con cuentas; Lumi y Michi, con volúmenes que se funden | `formas.js`, `sdf.js`, `casa.js`, `muebles.js` |
| Cuerpos | Huesos, manos que agarran cada cosa a su manera, caminos sin chocar, pelo por capas | `huesos.js`, `brazos.js`, `lumi.js`, `michi.js` |
| Físicas | Telas, cuerdas, cosas que caen y ruedan, agua, pétalos, la soga de la lámpara y la colcha de la cama | `fisica.js`, `soga.js`, `cama.js` |
| Vida | El puente con la web, sucesos, cocina, cuentos | `vida.js`, `sucesos.js`, `cocina.js`, `andanzas.js`, `cuentos.js` |
| [Jardín](16-jardin-dinamico.md) | Estaciones, huerta, flores con memoria y vecinos | `almanaque.js`, `estaciones.js`, `jardin.js`, `huerta.js`, `silvestres.js`, `fauna.js`, `bichos.js`, `criadero.js` |
| Juegos | Lo común y los diez juegos | `juegos.js`, `partida.js`, `recreo.js`, `cielo.js`, `partidas.js`, `fogon.js` |
| Manejo | Botones, fichas, manos y sonido | `interfaz.js`, `manos.js`, `sonidos.js` |

## Que vaya fluido

El objetivo era no bajar de 30 imágenes por segundo y acercarse a 60. Medido en un portátil **sin tarjeta gráfica aparte** (Core Ultra 5 125U, 16 GB), a 1280×720:

| Situación | Imágenes por segundo |
|---|---:|
| Calidad media | **60** |
| Calidad alta | **60** |
| Con batería al 16 % y el ahorro de energía de Windows puesto (la gráfica va a la cuarta parte), en automático | **33** |

La tarjeta tarda unos 12,5 ms por imagen, y entrar en la casa, unos 4 segundos (entre 8 y 9 si el portátil va con batería). Qué lo hace posible:

- **Se mide y se adapta sola.** Mira cuánto tarda la gráfica y sube o baja la resolución de dentro; si no basta, baja un nivel de calidad. Hay cuatro: alta, media, ligera y una mínima que solo entra cuando hace falta.
- **No se dibuja lo que no se ve.** Lo que queda fuera de la vista, tras la pared o encima del techo se salta: la vista general pasa de 1 076 000 a 568 000 triángulos. Se comprobó comparando la imagen punto a punto con y sin el recorte: sale igual.
- **De lejos, menos detalle.** Cada mueble tiene una versión con menos triángulos para cuando ocupa pocos puntos en la pantalla.
- **Gasta menos con batería.** Si el portátil no está enchufado, se conforma con menos resolución.

## Para todo el mundo

- Todo lo que se hace con el ratón tiene **su botón y su tecla**, en listas que un lector de pantalla sabe leer.
- «Menos movimiento» quita los paseos de cámara, el balanceo y los saltos. Viene ya puesto si el ordenador está configurado para reducir el movimiento.
- En los ajustes se elige cuánta pintura lleva el dibujo («Toque de pintura»), la calidad y si se quieren 30 o 60 imágenes por segundo.
- Si el ordenador no puede con el 3D, lo dice y ofrece la web, donde está todo lo importante: ninguna función de clase depende de la casita.

---

[← Anterior](12-avatar-y-laboratorio.md) · [Inicio](README.md) · [Siguiente →](14-panel-y-semblante.md)
