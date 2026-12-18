# Seguridad y privacidad

- **Escudo de origen.** Compara la cabecera `Origin` con el nombre del propio servidor (también detrás del proxy de Codespaces, con `X-Forwarded-Host`). Sin CORS abierto, otra web no puede falsificarla.
- **Datos en casa.** Clases, voces y memorias solo en `aula_data/`; la clave de Groq vive en `.env`, que no se sube.
- **Lo mínimo a la nube.** Audio y capturas para transcribir y resumir. Mistral, cuya capa gratuita entrena con lo que recibe, solo atiende preguntas generales: nunca datos de clase ni nombres.
- **Emisión con PIN** nuevo en cada clase; al apagarla se borra lo emitido.
- **Protección del servidor.** Límite de tamaño de subida (100 MB por defecto), cabeceras de seguridad y registro de errores en `aula_data/errores.log`.
- **Cámara.** No graba ni guarda imágenes, y siempre avisa cuando está encendida.

```mermaid
flowchart LR
  subgraph PC["Ordenador del profesor"]
    D[("aula_data/")]
    K[".env (clave)"]
  end
  PC -- "audio y capturas" --> G["Groq"]
  PC -- "solo preguntas generales" --> MI["Mistral"]
  PC -. "nunca" .-> R["Repositorio ✗"]
```

---

[← Anterior](05-lumi.md) · [Inicio](README.md) · [Siguiente →](07-rendimiento.md)
