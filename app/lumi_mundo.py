# -*- coding: utf-8 -*-
"""
Los hipergráficos (spec 065): la casita de Lumi en 3D, y el lanzador para elegir entre la web de siempre y esta.

Aquí solo se sirven ficheros. El motor es propio (WebGL2, sin librerías) y corre entero en el navegador; la web de siempre no carga nada
de esto y sigue siendo la que se usa en el móvil y en clase.

  GET /lanzador          elegir cómo entrar
  GET /mundo             la casita en 3D
  GET /mundo/{fichero}   lo suyo, solo de la lista
"""
from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

STATIC = Path(__file__).resolve().parent / "mundo_static"
page_router = APIRouter(include_in_schema=False)
TIPOS = {".js": "application/javascript", ".css": "text/css", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".webp": "image/webp", ".png": "image/png"}
ESTATICOS = {"mates.js", "partida.js", "partidas.js", "recreo.js", "cielo.js", "fogon.js", "formas.js", "sdf.js", "texturas.js", "motor.js", "luces.js", "fisica.js", "casa.js", "muebles.js", "lumi.js", "michi.js", "huesos.js", "mundo.js", "inicio.js",
             "manos.js", "vida.js", "interfaz.js", "sonidos.js", "juegos.js", "utileria.js", "figuras.js", "sucesos.js", "libera.js", "pintura.js", "tiempo.js", "entradas.js", "andanzas.js", "cocina.js", "despensa.js", "taller.js", "estaciones.js", "almanaque.js", "soga.js", "brazos.js", "cama.js", "huerta.js", "silvestres.js", "bichos.js", "criadero.js", "fauna.js", "jardin.js", "empatia.js", "cuentos.js", "mundo.css", "lanzador.js", "casita.webmanifest", "casita.svg", "casita.webp", "casita-noche.webp", "casita-primavera.webp", "casita-primavera-noche.webp", "casita-verano.webp", "casita-verano-noche.webp", "casita-otono.webp", "casita-otono-noche.webp", "puertas.webp", "casita-192.png", "casita-512.png"}


def _pagina(nombre: str) -> FileResponse:
    return FileResponse(STATIC / nombre, media_type="text/html", headers={"Cache-Control": "no-cache"})


@page_router.get("/lanzador")
def lanzador() -> FileResponse:
    return _pagina("lanzador.html")


@page_router.get("/mundo")
def mundo() -> FileResponse:
    return _pagina("mundo.html")


@page_router.get("/mundo/{nombre}")
def fichero(nombre: str) -> FileResponse:
    p = STATIC / nombre
    if nombre not in ESTATICOS or not p.is_file():
        raise HTTPException(404, "No existe")
    return FileResponse(p, media_type=TIPOS[p.suffix], headers={"Cache-Control": "no-cache"})
