# Pruebas y calidad

572 pruebas con **pytest** en 56 ficheros: servidor, seguridad, accesibilidad, voz, cupo, cerebros locales, rendimiento, laboratorio, avatar, mirada, semblante, panel, casita en 3D, jardín y la vida de Lumi (con simulaciones de varios días que comparan el comportamiento con y sin el paquete de scripts).

```bash
python -m pytest tests -q
```

- En el equipo de desarrollo pasan **572 de 572** (una más se deja aparte porque carga dos modelos de voz a la vez).
- En una copia recién descargada del repositorio, sin datos ni clave, pasan **555** y **17 se saltan solas**, porque necesitan modelos que no están en el repositorio. Ninguna falla.

La casita en 3D se probó además dentro del navegador, con ayudas que juegan solas, cocinan cada receta hasta el final y comparan imágenes punto a punto. El jardín, mirando sus doce meses, sus once cultivos y sus diez vecinos, y ejecutando sus reglas para saber cuánto tarda cada planta. La lectura de la cara y la de los ojos, con personas simuladas.

Además del código, se midió el comportamiento real con **Playwright** (tiempos de carga y 8 minutos de la casa de Lumi sin intervención, con su caja negra).

---

[← Anterior](08-accesibilidad.md) · [Inicio](README.md) · [Siguiente →](10-despliegue.md)
