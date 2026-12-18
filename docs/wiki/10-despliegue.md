# Despliegue

## En el ordenador del aula

Requisitos: Python 3.11+, Chrome o Edge y una clave gratuita de Groq.

```bash
pip install -r requirements.txt
cp env.ejemplo .env        # y pon tu GROQ_API_KEY
./iniciar.sh               # o: python aula_inclusiva_pro.py
```

`iniciar.sh` arranca siempre con el `.venv` de la carpeta. Y aunque se arranque con el Python de otro entorno
(por ejemplo el de una copia antigua), el servidor se relanza solo con el de su carpeta y, al arrancar, dice qué
respaldos tiene: `Voz: Groq … → Whisper local ✔ → Vosk ✔` y `Hablantes: CAM++ ✔ → huella MFCC ✔`.

Abre <http://localhost:8000>. Los móviles se conectan con el QR y el PIN que da «📲 Compartir».

## En GitHub Codespaces

[![Abrir en GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/ferpotenUCLM/aula_interactiva?quickstart=1)

La configuración de `.devcontainer/devcontainer.json`:

- usa una imagen de Python 3.12 y pide el secreto `GROQ_API_KEY` al crear el Codespace;
- instala `requirements.txt` (`postCreateCommand`) y **arranca la app sola** (`postAttachCommand`);
- fija `AULA_LAN_FULL=1` y abre el navegador en el puerto 8000, que queda **privado** (solo tu cuenta).

Guía rápida para quien la prueba: [PROBAR_LA_DEMO.md](../PROBAR_LA_DEMO.md).

## Variables de entorno

| Variable | Uso |
|---|---|
| `GROQ_API_KEY` | Obligatoria: transcripción, visión y texto |
| `MISTRAL_API_KEY` · `OVH_AI_ENDPOINTS_ACCESS_TOKEN` | Opcionales: respaldos en la nube |
| `AULA_DATA_DIR` | Carpeta de datos (por defecto `aula_data`) |
| `AULA_HOST` · `AULA_PORT` | Dirección y puerto (por defecto `0.0.0.0:8000`) |
| `AULA_LAN_FULL=1` | Panel completo desde otro equipo (por defecto solo subtítulos) |
| `AULA_PAQUETE=0` · `AULA_VOZ_CACHE=0` · `AULA_PRECALENTAR=0` | Desactivan las optimizaciones de velocidad |
| `AULA_MAX_SUBIDA_MB` | Tamaño máximo de subida (100 MB) |

---

[← Anterior](09-pruebas.md) · [Inicio](README.md) · [Siguiente →](11-limitaciones.md)
