# Jardín dinámico

> Cuando la primera lección partió la isla del suelo, el tiempo se quedó abajo: por eso el lapacho llevaba siempre la misma flor. Un colibrí que iba de isla en isla trajo en el pico una semilla de calendario. La plantaron al lado del lapacho y, desde ese día, la isla gira con las estaciones de abajo.

![Dos cotorritas posadas en los brazos del espantapájaros, con un nido de barro sobre el sombrero](../img/jardin-portada.webp)

El jardín de la [casita en 3D](13-casita-3d.md) ya no es una postal. Cambia con el mes de verdad, crece con lo que hacéis juntos y recibe visitas de animales del Paraguay. No se muere nada y nadie riñe: si falta agua, la planta espera.

> La versión larga, con el año en una gráfica, las fichas de cada cultivo y de cada vecino y todas las fuentes: [Jardín dinámico](https://ferpotenuclm.github.io/aula_interactiva/wiki-jardin.html).

## Tres relojes a la vez

```mermaid
flowchart LR
  A["El año<br/>(la fecha del ordenador)"] --> J(("El jardín"))
  R["Vuestros ratos<br/>(estudiar, cocinar, jugar,<br/>música, mimos, charla)"] --> J
  V["Quien pasa<br/>(aves y animales<br/>de isla en isla)"] --> J
  J --> E["Hojas, flores,<br/>frutos y luz"]
  J --> H["Seis bancales<br/>y flores silvestres"]
  J --> C["Cuaderno<br/>de campo"]
```

## Las estaciones

| | |
|---|---|
| ![La isla en enero, con el chivato en flor y mangos](../img/jardin-mes-01.webp) | ![La isla en mayo, con el suelo lleno de hojas](../img/jardin-mes-05.webp) |
| **Enero.** Verano: chivato en flor y mangos maduros. | **Mayo.** Otoño: los árboles se pelan poco a poco. |
| ![La isla en julio, con el lapacho rosado en flor](../img/jardin-mes-07.webp) | ![La isla en septiembre, con los dos lapachos en flor](../img/jardin-mes-09.webp) |
| **Julio.** Invierno: el lapacho rosado florece sin hojas. | **Septiembre.** Primavera: rosa y amarillo a la vez. |

La casita mira la zona horaria del ordenador. Si es del sur, el mes va tal cual; si es del norte, le suma seis. Así, en diciembre es verano en la isla para quien la abre en Asunción e invierno para quien la abre en España. También se puede dejar en la estación del Paraguay, fijar una, ver pasar el año entero en 52 segundos o volver a **«Siempre en flor»**, que es la isla de antes.

Cada árbol lleva su propio calendario de hojas, flores y vainas, con los meses de fuentes paraguayas. No se rehace la malla: cada hoja tiene un número al azar fijo que se compara con «cuánta hoja hay hoy», así que la que cae en abril es siempre la misma y el árbol se pela sin parpadear.

## Qué lo hace crecer

```
crece por hora = 1 / (24 · días) · agua · época · (0,7 + 0,6 · ánimo) · (1 − 0,4 · yuyos)
```

| Pieza | Vale |
|---|---|
| días | Lo que tarda esa planta en la casita: de 3 (lechuga) a 7 (mandioca) |
| agua | 1 con la tierra mojada; 0,22 si está seca. Nunca 0 |
| época | 1 en sus meses de siembra; 0,45 fuera de ellos |
| ánimo | De 0 a 1: una media lenta de cómo está Lumi |
| yuyos | De 0 a 1: las hierbas que le quitan sitio |

A eso se suman los **estirones** de cada rato juntos, con un tope al día. Medido ejecutando las reglas del jardín, un tomate tarda:

| Qué se hace | De semilla a cosecha |
|---|---:|
| 10 preguntas, dos partidas, dos recetas y charla al día | 1,8 días |
| 5 preguntas, una partida y dos caricias al día | 2,8 días |
| Solo agua y sin yuyos | 4,9 días |
| Sembrado fuera de su época | 15,7 días |
| Sin regarlo ni una vez | 27 días |

Al volver después de unos días se corren esas horas de una en una, hasta 21 días. Lumi riega de vez en cuando por su cuenta, sube la hierba y salen dientes de león.

## La huerta

![Un bancal de tomates al 8, 25, 50, 75 y 100 %](../img/jardin-tomates.webp)

Seis bancales y once cultivos: choclo, tomate, andai, poroto, zanahoria, lechuga, frutilla, mandioca, sandía, ka’a he’ẽ y yuyos para el tereré. Los meses de siembra son los de una guía de huertas del Alto Paraguay. Lo que se cosecha va al canasto y **se usa al cocinar**: el tomate, en los macarrones; el choclo, en la sopa paraguaya; el ka’a he’ẽ, en el cocido.

| | |
|---|---|
| ![Lumi riega un bancal con la regadera](../img/jardin-riego.webp) | ![Michi mira a un cardenal desde el asiento de la ventana](../img/jardin-michi.webp) |
| Lumi da la ronda: solo a los bancales con sed y rodeándolos. | Michi, en lo suyo: observar. |

## Flores con memoria

Cada flor silvestre nace de un rato juntos. Se toca y dice de qué fue y qué día.

| Flor | De qué | Flor | De qué |
|---|---|---|---|
| Santalucía | Cinco preguntas contestadas | Campanilla | Un rato de arpa, o dos de escuchar |
| Margarita | Seis frases de charla | Verbena | Dos caricias |
| Margarita amarilla | Una partida | Azucenita de lluvia | Un rato de lluvia, o dos de respirar juntos |
| Capuchina | Una receta | Mburukuja | Una disculpa |

Si alguien le dice cosas feas a Lumi asoman zarzas. No estropean nada: cada disculpa se lleva la mitad, y si nadie dice nada se secan solas en unos diez días.

## Los vecinos

| | | |
|---|---|---|
| ![Un picaflor ante una flor](../img/jardin-mainumby.webp) | ![Dos cotorritas](../img/jardin-tui.webp) | ![Un cardenal](../img/jardin-tiri.webp) |
| **Mainumby**, el picaflor | **Tu’i karanda’y**, la cotorrita | **Guyra tiri**, el cardenal |
| ![Un benteveo](../img/jardin-pitogue.webp) | ![Un hornero en su nido](../img/jardin-hornero.webp) | ![Un tucán en la rama](../img/jardin-tucan.webp) |
| **Pitogue**, el benteveo | **Ogaraity**, el hornero | **Tukã guasu**, el tucán |
| ![Un pájaro campana](../img/jardin-campana.webp) | ![Un tapití en su madriguera](../img/jardin-tapiti.webp) | ![Un carpincho en el estanque](../img/jardin-carpincho.webp) |
| **Guyra campana**, ave nacional | **El tapití**, conejo silvestre | **Kapi’yva**, el carpincho |

Y **Karumbe**, la tortuga, que tarda nueve días en recorrer la cerca. Ninguno viene a cazar. Como mucho hay tres aves y un animal a la vez, y pasa un rato entre visita y visita.

Algunos se quedan: el hornero levanta su nido en seis días sobre el sombrero del espantapájaros, y el tapití, si coge confianza, hace su madriguera entre las raíces del lapacho. Hasta entonces, alguna zanahoria se lleva.

Cada cuerpo se fabrica en otro hilo (`Worker`) mientras la casa sigue dibujando:

```mermaid
sequenceDiagram
  participant C as Casa (dibuja sin parar)
  participant H as Criadero (otro hilo)
  C->>H: «un tucán»
  Note over H: Funde volúmenes,<br/>pone huesos y plumas<br/>(20 a 100 ms)
  C->>C: sigue dibujando
  H-->>C: las mallas, sin copiarlas
  C->>C: el tucán llega volando
```

## Qué se le puede decir

- «riega la huerta», «quita los yuyos», «siembra tomate», «cosecha», «coge un mango»
- «pon primavera», «estación real», «estación del Paraguay», «siempre en flor», «el año entero»
- «silba», «llena el comedero», «dale una zanahoria al tapití», «rasca al carpincho», «¿dónde está la tortuga?»
- «abre el jardín dinámico», «abre el cuaderno de campo»

Todo tiene también su botón y se llega con el teclado.

## Lo que cuesta

En el mismo portátil sin tarjeta gráfica aparte (Core Ultra 5 125U, 16 GB), enchufado, a 1280×720 y en calidad media:

| Mirando | Imágenes por segundo |
|---|---:|
| La casa · el jardín · la ventana · la cocina | 60 |
| La huerta, en primavera y con visita | 60 |

A plena carga, una imagen completa cuesta lo mismo que antes del jardín dentro de la casa (17,5 ms frente a 17,6) y algo más fuera (19,7 ms frente a 18,0). Lo que no se ve no se mueve, de lejos se dibuja con menos detalle, los cambios se reparten en trocitos y los cuerpos se fabrican aparte.

## Qué se guarda

Todo en el navegador (`localStorage`), nada en el servidor. De cada flor, su clase, su sitio y el día; **nunca lo que se dijo, lo que se estudió ni quién**. Del ánimo, un solo número, siempre el último.

## Archivos

| Archivo | De qué se ocupa |
|---|---|
| `almanaque.js` | En qué mes y en qué estación estamos. Lo comparten la casita y el lanzador |
| `estaciones.js` | Qué hace cada árbol, la hierba y la luz en cada momento del año |
| `jardin.js` | Las reglas: cuánto crece todo, de qué se entera el jardín, la hoja de papel y las órdenes |
| `huerta.js` | Los once cultivos, los bancales, el señor Pirí y el canasto |
| `silvestres.js` | Las ocho flores de los ratos, las zarzas y los dientes de león |
| `fauna.js` | Quién viene, cuándo, a qué y dónde se posa |
| `bichos.js` | Los cuerpos: huesos, plumas y pelo |
| `criadero.js` | El hilo aparte que fabrica esos cuerpos |

Las reglas las vigilan 32 pruebas (`tests/test_jardin_066.py`): estaciones del sur, cada árbol en su mes, nada que muera ni castigue, flores sin palabras, y que un fallo del jardín no tumbe la casa.

---

[← Anterior](15-la-web.md) · [Inicio](README.md)
