# Módulos del servidor

El panel y la transcripción cuelgan de la raíz; el resto de la API, de un router padre `/assistant` con 26 subgrupos, y cada página (Estudio, Analytics, Crónica, juegos…) tiene su propio router. El detalle de cada ruta está en la documentación automática de FastAPI (`/docs`) cuando la app está en marcha.

| Prefijo | Módulo | Responsabilidad |
|---|---|---|
| `/` (raíz) | `routes.py` | Panel de clase, transcripción, voces, capturas, ajustes y registro de sesión |
| `/assistant` | `assistant.py` | Router padre de toda la API y chat del asistente de clase |
| `/assistant/archive` | `lumi_archive.py` | Archivo de clases guardadas y exportación |
| `/assistant/cursos` | `lumi_cursos.py` | Cursos y qué clases pertenecen a cada uno |
| `/assistant/live` | `lumi_live.py` | Emisión de subtítulos con PIN, histórico y flujo SSE |
| `/assistant/share` | `lumi_share.py` | QR, direcciones de red local, punto de acceso y túnel |
| `/assistant/lumi` | `lumi_personas.py`, `lumi_dialogo.py`, `lumi_cerebro.py`, `lumi_ollama.py`… | Lumi: personas que conoce, memoria, diálogo y cerebros locales |
| `/assistant/aula` | `lumi_aula.py` | Aula participativa: «me he perdido», encuestas, ritmo, modelo BKT |
| `/assistant/study`, `…/concepts` | `lumi_study.py` · `lumi_concepts.py` | Tarjetas, preguntas, recordatorios y conceptos |
| `/assistant/analytics` | `lumi_analytics.py` | Temas, participación, legibilidad (INFLESZ) y conclusiones |
| `/assistant/cronica` | `lumi_cronica.py` | Historia del curso: giros de tema, mapa, definiciones, agenda |
| `/assistant/jerga` | `lumi_jerga.py` | Detector de palabras difíciles (frecuencias del español) |
| `/assistant/aprendizaje` | `lumi_learn.py` | Lo que Lumi aprende de las clases |
| `/assistant/copiloto` | `lumi_copiloto.py` | Avisos durante la clase (p. ej. «palabras técnicas sin explicar») |
| `/assistant/cupo` | `lumi_cupo.py` | Cupo restante de Groq y reparto entre tareas |
| `/assistant/offline` | `lumi_offline.py` | Modelos sin internet: estado y descargas |
| `/assistant/ble` | `lumi_ble.py` | Emisión de subtítulos por Bluetooth (opcional) |

**Piezas transversales:** `lumi_escudo.py` (seguridad), `lumi_paquete.py` (paquete de scripts), `ai_clients.py` y `lumi_nubes.py` (clientes de IA), `config.py` (configuración por variables de entorno).

---

[← Anterior](03-respaldo-y-cupo.md) · [Inicio](README.md) · [Siguiente →](05-lumi.md)
