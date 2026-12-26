# Limitaciones conocidas y siguientes pasos

| Tema | Situación | Siguiente paso |
|---|---|---|
| Identificación de voces | Aproximada: funciona mejor con voces distintas y buen micrófono | Huellas con un modelo neuronal ligero |
| Navegador | Micrófono, cámara y captura de pestañas necesitan Chrome o Edge | — |
| Cerebros locales | Piden de 1 a 5 GB de disco y unos 8 GB de RAM; sin GPU responden más despacio que la nube | Modelos más pequeños según el equipo |
| Resumen en el panel | Se ven marcas de formato sin interpretar (`**negrita**`) | Mostrar el Markdown ya formateado |
| Avatar con fotos | Medido con una cara sintética, no con personas. El pelo suelto, las gafas y la barba se reconstruyen peor | Probarlo con caras reales y varios móviles |
| Mil miradas | Medido con una cámara simulada y una cara sintética. Una cámara muy mala o con poca luz dará menos | Probarlo con varias cámaras y personas |
| Escaneo con el móvil | Las fotos van sin cifrar por la red local (no salen a internet) | Hacerlo en casa, no en una wifi pública |
| Señalar con los ojos | Medido con una persona simulada, no con personas | Probarlo con varias personas, gafas y cámaras |
| Lectura de la cara | 89 de 90 casos simulados. Una cara no dice lo que alguien siente: puede equivocarse | Probarlo con personas que quieran y corregir los pesos |
| Casita en 3D | Necesita un ordenador con WebGL2. Medida en un solo portátil; con el ahorro de batería de Windows baja a unas 33 imágenes por segundo | Medirla en otros equipos |
| Ánimo de la clase | Acierta 37 de 50 frases inventadas que no había visto; con una clase real puede ser menos | Medirlo con preguntas de una clase de verdad |
| Validación real | Falta probarla en clases reales y con usuarios con discapacidad | Prueba con SUS y UEQ (plan en el portafolio) |

---

Groq, Edge TTS, faster‑whisper, Vosk, Piper, RapidOCR, ONNX Runtime, llama.cpp y MediaPipe tienen sus propias licencias.

---

[← Anterior](10-despliegue.md) · [Inicio](README.md) · [Siguiente →](12-avatar-y-laboratorio.md)
