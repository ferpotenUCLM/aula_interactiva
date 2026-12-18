# Respaldo sin internet y reparto del cupo

La regla del proyecto: **lo local nunca sustituye al servicio original si este funciona.** Cada tarea tiene una cadena de opciones que se prueba en orden; la cabecera de la app dice cuánto cupo de Groq queda («🧭 Groq 62 % libre»).

| Tarea | Primera opción | Si falla o no hay cupo | Sin internet |
|---|---|---|---|
| Transcribir | Groq whisper‑large‑v3‑turbo | Groq whisper‑large‑v3 (cupo propio) → OVH AI Endpoints (opcional) | faster‑whisper → Vosk |
| Leer la pizarra | Groq qwen3.8‑27b | OCR primero si el cupo baja del 15 % | RapidOCR (ONNX) |
| Resumir | gpt‑oss‑120b | gpt‑oss‑20b → qwen3.8‑27b → allam‑2‑7b | cerebro local (Ollama / llama.cpp) |
| Chat general | Groq | Mistral (solo preguntas generales) | gemma3:1b u otro cerebro local |
| Voz de Lumi | Edge TTS | caché de frases ya dichas | Piper |

```mermaid
flowchart LR
  T["Tarea"] --> G{"¿Groq responde<br/>y queda cupo?"}
  G -- sí --> N["Nube"]
  G -- no --> R{"¿Otra nube gratuita<br/>apta para el dato?"}
  R -- sí --> N2["Respaldo en la nube"]
  R -- no --> L["Modelo local"]
```

## Cerebros locales

- **Cinco modelos pequeños de serie** (Gemma 4 E2B, Qwen 3.5 0.8B, Granite 4.2 3B, LFM 2.5 1.2B Thinking, Qwen 3 1.7B). Se descargan solo con permiso, enseñando su licencia, y se comprueba su huella SHA‑256.
- **Descargas seguras:** reanudables, de una en una y comprobando antes el espacio libre en disco. La dirección de Ollama solo puede ser local: lo que se le pregunta no sale del ordenador.
- **Búsqueda semántica:** embeddings con multilingual‑e5‑small en ONNX Runtime, para relacionar conceptos entre clases sin llamar a ningún servicio.

---

[← Anterior](02-clase-en-directo.md) · [Inicio](README.md) · [Siguiente →](04-modulos.md)
