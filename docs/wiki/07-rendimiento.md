# Rendimiento: de 4 s a 1,4 s al abrir

Medido en un portátil sin tarjeta gráfica (Core Ultra 5 125U, 16 GB).

| Medida | Antes | Ahora |
|---|---:|---:|
| Abrir la app (primera vez) | 4 s | **1,4 s** |
| Página servida por el servidor | 0,34 s | **35 ms** |
| Lista de cursos | 1,7 s | **30 ms** |
| Zona de estudio | 2 s | **23 ms** |
| Crónica del curso | 9 s | **25 ms** |
| Mapa de la crónica | 4 s | **0,5 s** |
| Cargar el programa al arrancar | 17,5 s | **6,3 s** |
| Frase de Lumi ya dicha | 1 s | **40 ms** |

La página se sirve en 35 ms y no en los 14 de la primera optimización a propósito: ahora cada visita comprueba si algún script ha cambiado, para que nunca se quede uno viejo en la caché.

```mermaid
xychart-beta
  title "Tiempo en segundos (antes vs. ahora)"
  x-axis ["Abrir app", "Página", "Cursos", "Estudio", "Crónica", "Frase Lumi"]
  y-axis "s" 0 --> 9.5
  bar [4, 0.34, 1.7, 2, 9, 1]
  bar [1.4, 0.035, 0.03, 0.023, 0.025, 0.04]
```

## Qué se hizo

- Los scripts del panel se sirven en un **paquete único** comprimido con GZip (de 1,4 MB a 447 KB).
- **Cachés** para listas de clases, análisis de temas, filtro de alucinaciones y voz ya generada (`aula_data/cache_voz`).
- El chat con un cerebro local llega **por trozos** (ndjson): la primera palabra aparece en unos 1,7 s.
- Al arrancar, el servidor **precalienta** en segundo plano lo que antes hacía esperar a la primera visita.
- Las bibliotecas pesadas (SciPy, Edge TTS) se cargan **después** de abrir la página, no antes.
- La Crónica **recuerda** las palabras clave de cada clase: solo recalcula las de la clase que ha cambiado.

Cada optimización se puede desactivar con una variable de entorno (ver [Despliegue](10-despliegue.md)).

## Todas las páginas, medidas (spec 061)

Con una copia de un curso real de 1203 fragmentos de clase. Mediana de 7 visitas, sin contar la primera:

| Medida | Primera vez | Después | Tamaño | Por la red |
|---|---:|---:|---:|---:|
| Página principal | 66 ms | 39 ms | 136 KB | 40 KB |
| Paquete de scripts | 245 ms | 12 ms | 1409 KB | 447 KB |
| Lista de cursos | 67 ms | 32 ms | 1 KB | 0,3 KB |
| Zona de estudio | 47 ms | 24 ms | 11 KB | 2 KB |
| Analytics | 44 ms | 18 ms | 10 KB | 3 KB |
| Crónica del curso | 36 ms | 24 ms | 7 KB | 1 KB |
| Mapa de la crónica | 584 ms | 526 ms | 93 KB | 11 KB |
| Buscar en las clases | 33 ms | 29 ms | 5 KB | 2 KB |
| Buscar la prueba de una frase | 76 ms | 35 ms | | |

El servidor ocupa unos 670 MB de memoria con el modelo de frases (e5) cargado. Desde encenderlo hasta la primera página pasan de 8 a 20 segundos, según si Windows tiene los archivos en memoria.

Se repite con un solo comando. Abre su propio servidor sobre una **copia temporal** de los datos y la borra al acabar:

```bash
.venv/bin/python scripts/bench_app.py
```

## La casita en 3D, medida (spec 065)

En el mismo portátil, a 1280×720, con el servidor y la vida de Lumi en marcha:

| Situación | Imágenes por segundo |
|---|---:|
| Calidad media y calidad alta | 60 |
| Batería al 16 % con el ahorro de energía de Windows | 33 |

La tarjeta tarda de 10 a 15 ms por imagen. Dos arreglos que se notaron:

- El reloj del escritorio de Lumi se repintaba cada minuto de la casa y costaba de 40 a 66 ms, un tirón visible. Ahora cuesta de 3 a 5 ms: el lienzo se prepara para leerse a menudo y solo se repinta lo que cambia.
- Se dejó de dibujar lo que no se ve: de 622 000 a 416 000 triángulos en la vista general, con la imagen idéntica punto a punto.

El resto, en [La casita en 3D](13-casita-3d.md#que-vaya-fluido).

## Las capas de voz, medidas (spec 050)

Audio de 5,9 s, mediana de 3 vueltas tras cargar el modelo, en la CPU:

| Capa | Tiempo | × tiempo real |
|---|---:|---:|
| Whisper local (faster-whisper small, int8) | 2,9 s | 0,50 |
| Vosk (último respaldo) | 1,0 s | 0,17 |
| Huella CAM++ del audio | 130 ms | 0,02 |
| Diarización completa | 240 ms | 0,04 |

Se repite con `.venv/bin/python scripts/bench_voz.py audio.wav` (`--groq` mide también la nube, gastando una
petición por modelo). Todas las capas van muy por debajo del tiempo real.

---

[← Anterior](06-seguridad-y-privacidad.md) · [Inicio](README.md) · [Siguiente →](08-accesibilidad.md)
