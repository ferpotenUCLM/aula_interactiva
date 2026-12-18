"""Spec 036 · la sala de juegos de Lumi.

· /juegos/{nombre}      — los scripts de los juegos (solo los nombres de JUEGOS, nada más del disco)
· /juegos/mp/{ruta}     — MediaPipe Tasks Vision (Apache-2.0) y sus modelos, guardados en aula_data/modelos/mediapipe.
                          Se sirven desde tu ordenador: la cámara nunca sale de él y la latencia es la mínima.
"""
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from app.config import DATA_DIR

page_router = APIRouter()
STATIC = Path(__file__).parent / "juegos_static"

# el cargador (siempre, pequeño) y lo que se pide solo al jugar
JUEGOS = ("juegos.js", "motor.js", "vision.js", "j_cielo.js", "j_casa.js", "j_estante.js", "j_michi.js", "j_tienda.js",
          # spec 037: retos (1 de cada 4 dobles toques) y la pantalla del reloj (triple toque, WebGL2)
          "retos.js", "j_retos1.js", "j_retos2.js", "j_retos3.js",
          # spec 039: los juegos de «la otra hora» (WebGL2 + visión), solo se piden al entrar en ella
          "reloj.js", "r_juegos1.js", "r_juegos2.js")

# MediaPipe: solo estos archivos (ruta pública → ruta en disco, tipo, caché)
MP = {
    "vision_bundle.mjs": ("lib/vision_bundle.mjs", "text/javascript; charset=utf-8"),
    "wasm/vision_wasm_module_internal.js": ("lib/wasm/vision_wasm_module_internal.js", "text/javascript; charset=utf-8"),
    "wasm/vision_wasm_module_internal.wasm": ("lib/wasm/vision_wasm_module_internal.wasm", "application/wasm"),
    "wasm/vision_wasm_internal.js": ("lib/wasm/vision_wasm_internal.js", "text/javascript; charset=utf-8"),
    "wasm/vision_wasm_internal.wasm": ("lib/wasm/vision_wasm_internal.wasm", "application/wasm"),
    "hand_landmarker.task": ("hand_landmarker.task", "application/octet-stream"),
    "pose_landmarker_lite.task": ("pose_landmarker_lite.task", "application/octet-stream"),
    "face_landmarker.task": ("face_landmarker.task", "application/octet-stream"),
    "gesture_recognizer.task": ("gesture_recognizer.task", "application/octet-stream"),
    # spec 037 (juegos del reloj): tu silueta y las cosas de tu cuarto
    "selfie_segmenter.tflite": ("selfie_segmenter.tflite", "application/octet-stream"),
    "efficientdet_lite0.tflite": ("efficientdet_lite0.tflite", "application/octet-stream"),
}


def _mp_dir() -> Path:
    return DATA_DIR / "modelos" / "mediapipe"


def mediapipe_disponible() -> bool:
    d = _mp_dir()
    return all((d / MP[k][0]).is_file() for k in ("vision_bundle.mjs", "wasm/vision_wasm_module_internal.wasm", "hand_landmarker.task"))


@page_router.get("/juegos/estado", include_in_schema=False)
async def juegos_estado():
    d = _mp_dir()
    return {"mediapipe": mediapipe_disponible(),
            "modelos": {k.split(".")[0]: (d / v[0]).is_file() for k, v in MP.items() if k.endswith(".task")},
            "reloj": {k.split(".")[0]: (d / v[0]).is_file() for k, v in MP.items() if k.endswith(".tflite")}}


@page_router.get("/juegos/mp/{ruta:path}", include_in_schema=False)
async def juegos_mediapipe(ruta: str):
    if ruta not in MP:
        raise HTTPException(404, "No existe.")
    rel, tipo = MP[ruta]
    f = _mp_dir() / rel
    if not f.is_file():
        raise HTTPException(404, "MediaPipe no está instalado.")
    # el hilo de visión carga como módulo: mismo origen y caché larga (los archivos no cambian)
    return FileResponse(f, media_type=tipo, headers={"Cache-Control": "max-age=604800", "Cross-Origin-Resource-Policy": "same-origin"})


@page_router.get("/juegos/{nombre}", include_in_schema=False)
async def juegos_script(nombre: str):
    f = STATIC / nombre
    if nombre not in JUEGOS or not f.is_file():
        raise HTTPException(404, "No existe.")
    return FileResponse(f, media_type="text/javascript; charset=utf-8", headers={"Cache-Control": "no-cache"})
