# Clase en directo: ciclos de 10 segundos

La sesión graba el micrófono (o la pestaña, o ambos) en ciclos de 10 s. Cada ciclo se transcribe, se atribuye a una voz inscrita y se añade a la línea de tiempo; al mismo tiempo se emite a los móviles. La pizarra se captura aparte, a mano o automáticamente.

```mermaid
flowchart LR
  A["MediaRecorder<br/>10 s de audio + WAV"] --> B["POST /transcribe<br/>Whisper (Groq)"]
  B --> C{"¿Quién habla?<br/>CAM++ · MFCC de respaldo"}
  C --> D["Línea de tiempo"]
  D --> E["Móviles<br/>SSE con PIN"]
  F["Captura de pizarra<br/>a mano o cada 60 s"] --> G["Visión / OCR"] --> D
  D --> H["Fusión al terminar<br/>resumen en 5 modos"]
```

Cada fragmento de audio viaja con una copia en WAV para calcular la huella de voz. Si Lumi está hablando durante un ciclo, ese ciclo se descarta para que su voz no se mezcle con la clase.

## Cómo se identifica a quien habla

En dos capas:

1. **Huella neuronal sin inscripción** (`lumi_hablantes.py`): detector de voz por energía, huellas **CAM++** (ONNX, 512 dimensiones) cada 0,75 s, agrupación jerárquica por coseno y memoria de sesión entre fragmentos. Las marcas de tiempo por palabra de Whisper reparten el texto entre turnos. Nadie tiene que presentarse antes. Detalle completo en la [wiki de diarización](../wiki-diarizacion.html).
2. **Respaldo MFCC** (`diarization.py`), si el modelo no está o falla: el servidor calcula coeficientes **MFCC** con numpy y scipy, los resume en una huella por persona (6 s de voz al inscribirla) y compara cada fragmento por **similitud coseno**.

- Solo atribuye el fragmento si la mejor coincidencia supera el umbral (**0,80** por defecto, ajustable en el panel)…
- …y le saca al menos **0,06** a la segunda. Si dos voces se parecen, prefiere decir «sin identificar» antes que equivocarse.

## Resumen que nunca supera el límite de Groq

El plan gratuito limita los tokens por minuto. Antes de pedir el resumen, `lumi_fusion.py`:

1. Compacta en local sin perder información (frases repetidas, fragmentos seguidos de la misma persona, capturas casi iguales).
2. Si aún no cabe, selecciona las frases más representativas con **TextRank**.
3. Solo en último caso resume por partes.

Los cinco modos de resumen son: **formal, cercano, para personas ciegas, para personas sordas y esencial**.

---

[← Anterior](01-arquitectura.md) · [Inicio](README.md) · [Siguiente →](03-respaldo-y-cupo.md)
