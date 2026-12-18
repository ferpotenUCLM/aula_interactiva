# Rendimiento: de 4 s a 1,4 s al abrir

Medido en un portátil sin tarjeta gráfica (Core Ultra 5 125U, 16 GB).

| Medida | Antes | Ahora |
|---|---:|---:|
| Abrir la app (primera vez) | 4 s | **1,4 s** |
| Página servida por el servidor | 0,34 s | **14 ms** |
| Lista de cursos | 1,7 s | **0,1 s** |
| Zona de estudio | 2 s | **0,26 s** |
| Frase de Lumi ya dicha | 1 s | **40 ms** |

```mermaid
xychart-beta
  title "Tiempo en segundos (antes vs. ahora)"
  x-axis ["Abrir app", "Página", "Cursos", "Estudio", "Frase Lumi"]
  y-axis "s" 0 --> 4.5
  bar [4, 0.34, 1.7, 2, 1]
  bar [1.4, 0.014, 0.1, 0.26, 0.04]
```

## Qué se hizo

- Los 40 scripts se sirven en un **paquete único** comprimido con GZip (de 1,7 MB a 465 KB).
- **Cachés** para listas de clases, análisis de temas, filtro de alucinaciones y voz ya generada (`aula_data/cache_voz`).
- El chat con un cerebro local llega **por trozos** (ndjson): la primera palabra aparece en unos 1,7 s.
- Al arrancar, el servidor **precalienta** en segundo plano lo que antes hacía esperar a la primera visita.

Cada optimización se puede desactivar con una variable de entorno (ver [Despliegue](10-despliegue.md)).

## Las capas de voz, medidas (spec 050)

Audio de 6,2 s, mediana de 3 vueltas tras cargar el modelo, en la CPU:

| Capa | Tiempo | × tiempo real |
|---|---:|---:|
| Whisper local (faster-whisper small, int8) | 2,3 s | 0,38 |
| Vosk (último respaldo) | 385 ms | 0,06 |
| Huella CAM++ del audio | 138 ms | 0,02 |
| Diarización completa | 157 ms | 0,03 |

Se repite con `.venv/bin/python scripts/bench_voz.py audio.wav` (`--groq` mide también la nube, gastando una
petición por modelo). Todas las capas van muy por debajo del tiempo real.

---

[← Anterior](06-seguridad-y-privacidad.md) · [Inicio](README.md) · [Siguiente →](08-accesibilidad.md)
