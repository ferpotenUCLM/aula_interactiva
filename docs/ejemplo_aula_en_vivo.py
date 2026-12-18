# -*- coding: utf-8 -*-
"""
Ejemplo de uso de «Aula en vivo» sin micrófono: simula una clase corta sobre BPMN.

Uso (con la app ya arrancada en otra terminal):
    .venv/bin/python docs/ejemplo_aula_en_vivo.py            # activa la emisión si estaba apagada
    .venv/bin/python docs/ejemplo_aula_en_vivo.py --apagar   # y la apaga al terminar
    .venv/bin/python docs/ejemplo_aula_en_vivo.py --pausa 1  # segundos entre frases (por defecto 3)

Hace lo mismo que la interfaz: POST /assistant/live/toggle para encender y POST /assistant/live/push
(con el PIN) para enviar cada frase. Solo funciona desde este equipo. No usa ningún servicio externo.
"""
import argparse
import time

import httpx

CLASE = [
    ("Profesora", "Buenos días. Hoy repasamos BPMN, la notación para dibujar procesos de negocio."),
    ("Profesora", "Un proceso empieza con un evento de inicio: un círculo de borde fino."),
    ("Profesora", "Las tareas son rectángulos con las esquinas redondeadas. Cada tarea es un trabajo concreto."),
    ("Profesora", "Las compuertas son rombos. La exclusiva, con una X, elige un solo camino."),
    ("Estudiante", "¿Y la compuerta paralela qué hace?"),
    ("Profesora", "La paralela, con un +, abre varios caminos a la vez y luego los vuelve a juntar."),
    ("pizarra", "Diagrama en la pizarra: Inicio → «Recibir pedido» → compuerta X (¿hay stock?) → «Enviar» o «Pedir al proveedor» → Fin."),
    ("Profesora", "Para el jueves: modelad en BPMN el proceso de préstamo de un libro en la biblioteca."),
]


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--url", default="http://localhost:8000")
    ap.add_argument("--pausa", type=float, default=3.0)
    ap.add_argument("--apagar", action="store_true", help="desactivar la emisión al terminar")
    a = ap.parse_args()

    with httpx.Client(base_url=a.url, timeout=10) as c:
        info = c.get("/assistant/live/info").json()
        if not info["enabled"]:
            info = c.post("/assistant/live/toggle", json={"on": True}).json()
            print("Aula en vivo ACTIVADA (como al pulsar «📡 En vivo»).")
        pin = info["pin"]
        print(f"PIN: {pin}")
        print(f"En este equipo:  {info['local_url']}")
        for u in info.get("urls", []):
            print(f"En la red local: {u}")
        print("Abre uno de esos enlaces (otra pestaña o el móvil) y mira cómo llegan las frases…\n")

        for who, text in CLASE:
            time.sleep(a.pausa)
            r = c.post("/assistant/live/push", json={"entries": [{"who": who, "text": text, "ts": time.strftime("%H:%M:%S")}]},
                       headers={"X-Live-Pin": pin})
            r.raise_for_status()
            print(f"  → [{who}] {text}   ({r.json()['subscribers']} conectados)")

        if a.apagar:
            time.sleep(a.pausa)
            c.post("/assistant/live/toggle", json={"on": False})
            print("\nAula en vivo DESACTIVADA: los móviles ven «Emisión terminada» y lo emitido se borra.")
        else:
            print("\nLa emisión sigue activa. Apágala con el botón «📡 En vivo» o con --apagar.")


if __name__ == "__main__":
    main()
