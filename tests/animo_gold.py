# -*- coding: utf-8 -*-
"""Spec 060: examen del lector de ánimo. Se escribió con el lector ya terminado y buscando palabras que no están en sus frases de
entrenamiento (lumi_animo_frases.py). Si algún día se cambia algo mirando estos fallos, deja de ser un examen: hay que escribir otro.
Son frases inventadas por quien hizo el lector; con una clase de verdad puede salir peor."""
P, C, I, V, N = "perdido", "cuesta", "gusta", "claro", "neutro"
EXAMEN = [
    ("¿Eh? No he pescado ni una", P), ("me suena todo a griego antiguo", P), ("espera, ¿de qué estamos hablando?", P), ("ese salto no lo he visto venir, ¿qué has hecho ahí?", P), ("yo me bajé del tren en lo de las relaciones", P),
    ("¿podrías resumirlo en palabras normales?", P), ("no sé distinguir una cosa de la otra", P), ("mi cerebro ha hecho cortocircuito", P), ("leo el ejercicio y no sé qué me piden", P), ("frena un poco, que no me da tiempo a pensar", P),
    ("no levanto cabeza con esta asignatura", C), ("me tiemblan las manos antes de cada control", C), ("vaya rollazo, sinceramente", C), ("llevo tres noches sin dormir por la entrega", C), ("cada vez me apetece menos venir", C),
    ("esto es para volverse loco", C), ("tengo mil cosas y ninguna acabada", C), ("me siento muy presionado", C), ("me dan ganas de tirar el ordenador por la ventana", C), ("no aguanto otra clase de teoría", C),
    ("esto debería durar el doble", I), ("me he enamorado de la criptografía", I), ("ojalá tener esta asignatura todos los días", I), ("ha sido espectacular", I), ("quiero ver el código completo, tiene una pinta buenísima", I),
    ("¿hay algún curso gratis para seguir con esto en verano?", I), ("no me imaginaba que por debajo pasara todo eso, increíble", I), ("me he reído un montón con el simulacro", I), ("le he contado a mi madre lo de hoy de lo que me ha gustado", I), ("este profe es un crack", I),
    ("vale, era el paréntesis", V), ("ya está, tenía mal la coma", V), ("anda, pues tenía razón mi compañero, ya lo veo", V), ("queda clarísimo con la tabla de la derecha", V), ("ningún problema, adelante", V),
    ("lo he hecho y me da lo mismo que a ti", V), ("ahora sí que sí", V), ("he pillado la idea general y los detalles", V), ("no me quedan preguntas", V), ("con el segundo ejemplo se me ha encendido la bombilla", V),
    ("¿Cuánto tarda en caducar una sesión?", N), ("¿Es gratis la licencia?", N), ("¿Qué día se publican las notas?", N), ("¿Un virus y un gusano son lo mismo?", N), ("El cable azul va al segundo puerto", N),
    ("¿Dónde está el enchufe?", N), ("¿Puedo ir a por agua?", N), ("¿Cómo se llama el fichero de configuración?", N), ("¿La práctica cuatro es individual?", N), ("¿Se pierde la clave si cambio de ordenador?", N),
]
