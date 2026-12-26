# Lumi: un personaje con vida propia

Lumi no es un menú: es una asistente que vive en su casa con su gato **Michi**. Su comportamiento es una máquina de tareas en el navegador (`bienvenida.js`) que se ejecuta aunque nadie la mire, y que guarda su estado para que la historia continúe entre visitas.

```mermaid
stateDiagram-v2
  [*] --> Rutina
  Rutina --> Tarea: elige según la hora de la casa
  Tarea --> Rutina: la termina
  Tarea --> Reacción: toque, enfado, aburrimiento
  Reacción --> Rutina: espera a acabar (máx. 30 s por tarea)
  Rutina --> Evento: sorpresa (solo si hay calma)
  Evento --> Rutina
```

- **Rutina.** Elige tareas según la hora de su casa (desayunar, pintar, regar, dormir) y las termina antes de cambiar de actividad. Un día de la casa dura 4 minutos.
- **Reacción.** Un toque la saluda; si se aburre o se enfada, espera a acabar lo que hace.
- **Calma entre eventos.** Un «semáforo de calma» separa sorpresas, protestas y tareas para que no se pisen (al menos 25 s entre eventos y 5 s de respiro tras una protesta).
- **Memoria.** Recuerda a las personas y lo repasado; lo privado nunca se envía al chat general ni a Groq.
- **Caja negra.** Cada tarea interrumpida y cada despertar quedan anotados con su causa: `LumiVida.cajaNegra()` en la consola.

## Juegos

Los juegos de la casa (doble toque en un objeto) usan **MediaPipe en un Web Worker** para manos, cara y cuerpo, y siempre se pueden jugar también con el dedo, el ratón o el teclado. La cámara **no guarda imágenes** y nunca se enciende sin un aviso visible.

## En tres dimensiones

La misma Lumi vive también en la [casita en 3D](13-casita-3d.md): son los mismos guiones y la misma memoria, con otro cuerpo. Lo que aprende en un sitio lo sabe en el otro.

Para ir a fondo: [Lumi, diseccionada](../wiki-lumi.html) y [Michi, diseccionado](../wiki-michi.html).

---

[← Anterior](04-modulos.md) · [Inicio](README.md) · [Siguiente →](06-seguridad-y-privacidad.md)
