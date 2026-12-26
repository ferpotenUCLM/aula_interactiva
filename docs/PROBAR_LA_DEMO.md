# Probar la demo en 1 clic

Estás dentro de un **GitHub Codespace**: un ordenador en la nube con todo preparado.

1. **Espera a que termine la instalación** (la primera vez, unos minutos). Verás en la terminal `Uvicorn running on http://0.0.0.0:8000`.
2. Se abrirá sola una pestaña con la app. Si no, ve a la pestaña **Ports** (abajo) y pulsa el globo 🌐 del puerto **8000**.
3. Usa **Chrome o Edge**: el micrófono y la cámara los pide tu navegador, no el Codespace.

## Qué probar en 3 minutos

| Prueba | Cómo |
|---|---|
| La casa de Lumi | Es la portada. Toca a Lumi o a Michi; doble toque en un objeto abre un juego. |
| Clase en directo | «Dar clase» → **Iniciar sesión** y habla. Cada 10 s aparece lo dicho en la línea de tiempo. |
| Subtítulos en el móvil | «📲 Compartir» → **Empezar a emitir**. Abre el enlace con el PIN en otra pestaña con vista de móvil. |
| Resumen | **Detener** → elige un modo → **Fusionar sesión**. Prueba «para personas sordas» y «esencial». |
| Accesibilidad | Botones **Contraste**, **A+**, **Iconos grandes** y **Modo fácil**. |
| Estudio y juegos | Pestaña **Estudio**. |
| La casita en 3D | Añade `/lanzador` a la dirección y elige **Hipergráficos**. Pide «haz chipa», toca el arpa o sal al jardín. La dibuja tu ordenador, no el Codespace. |
| Panel de control | En el mismo lanzador. Ahí se encienden (o no) los ojos, la cámara y los gráficos. |

## Sobre la clave de Groq

Al crear el Codespace se te pidió `GROQ_API_KEY` (gratis en <https://console.groq.com/keys>). Si la dejaste vacía, la app funciona pero sin transcripción ni resúmenes en la nube. Para añadirla después: **Settings → Codespaces → Secrets**, y luego *Codespaces: Rebuild Container*.

> El puerto 8000 es **privado**: solo lo abre tu cuenta de GitHub. No lo cambies a «Public».
> Las clases que grabes se quedan en este Codespace y desaparecen al borrarlo.

Volver al [README](../README.md) · [Wiki técnica](wiki/README.md)
