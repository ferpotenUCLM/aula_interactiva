# Despliegue

## En el ordenador del aula

Requisitos: Python 3.11+, Chrome o Edge y una clave gratuita de Groq.

```bash
pip install -r requirements.txt
cp env.ejemplo .env        # y pon tu GROQ_API_KEY
python aula_inclusiva_pro.py
```

Abre <http://localhost:8000>. Los móviles se conectan con el QR y el PIN que da «📲 Compartir».

## En GitHub Codespaces

1. Crea el secreto `GROQ_API_KEY` en tu cuenta (Settings → Codespaces → Secrets).
2. Arranca con `AULA_LAN_FULL=1 python aula_inclusiva_pro.py`.
3. Deja el puerto 8000 en **privado**.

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
