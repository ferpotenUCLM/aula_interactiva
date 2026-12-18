# Arquitectura: cuatro capas, una sola máquina

Todo corre en el **ordenador del profesor**. El navegador captura y presenta; el servidor Python decide, guarda y protege; la nube hace el trabajo pesado de IA; y un conjunto de modelos locales entra **solo** cuando la nube no responde o se queda sin cupo.

```mermaid
flowchart TB
  subgraph NAV["Navegador · HTML, CSS y JavaScript sin frameworks"]
    P["Panel de clase"] --- C["Casa de Lumi"] --- M["Vista del alumno (móvil)"] --- E["Estudio · Analytics · Crónica · juegos"]
  end
  subgraph SRV["Servidor local · FastAPI + uvicorn (Python 3.11+)"]
    ES["Escudo"] --- TR["Transcripción · MFCC"] --- FU["Fusión · 5 modos"] --- LV["En vivo · PIN, SSE, QR"] --- LU["Lumi · voz y memoria"] --- CU["Cupo"]
  end
  NUBE["Nube gratuita (primera opción)<br/>Groq: whisper‑large‑v3, qwen3.8‑27b (visión), gpt‑oss‑120b/20b · Edge TTS"]
  LOCAL["Respaldo local (solo si la nube falla)<br/>faster‑whisper · Vosk · Piper · RapidOCR · Ollama/llama.cpp"]
  DATOS[("aula_data/<br/>clases · voces · memorias · cachés")]
  NAV -- "fetch · SSE · ndjson" --> SRV
  SRV -- "HTTPS (clave solo en el servidor)" --> NUBE
  SRV -. "si falla o sin cupo" .-> LOCAL
  SRV --> DATOS
```

Las flechas continuas son el camino normal; las discontinuas, el respaldo. **El servidor es el único que habla con la nube**: el navegador nunca ve la clave de Groq.

## Decisiones

- **Sin frameworks en el navegador.** 61 scripts en JavaScript «vanilla», agrupados al servir en un único paquete comprimido (`/paquete.js`). Si el paquete fallara, se cargan sueltos.
- **Un servidor modular.** Un router padre `/assistant` con 26 subgrupos (`APIRouter`) y 11 routers de páginas sobre una app FastAPI. Cada parte tiene su módulo y su carpeta de estáticos `app/*_static/`.
- **Datos solo en local.** Clases, voces, memorias, cachés y modelos en `aula_data/` (JSON, SQLite y ficheros). Nunca se sube al repositorio.

---

[← Anterior](README.md) · [Inicio](README.md) · [Siguiente →](02-clase-en-directo.md)
