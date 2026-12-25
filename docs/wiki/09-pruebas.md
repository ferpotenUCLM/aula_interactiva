# Pruebas y calidad

Más de 490 pruebas con **pytest** en 51 ficheros: servidor, seguridad, accesibilidad, voz, cupo, cerebros locales, rendimiento, laboratorio, avatar y la vida de Lumi (con simulaciones de varios días que comparan el comportamiento con y sin el paquete de scripts).

```bash
python -m pytest tests -q
```

- En el equipo de desarrollo pasan **493 de 493** (una más se deja aparte porque carga dos modelos de voz a la vez).
- En una copia limpia del repositorio, sin datos ni clave, algunas pruebas se saltan porque necesitan modelos descargados.

Además del código, se midió el comportamiento real con **Playwright** (tiempos de carga y 8 minutos de la casa de Lumi sin intervención, con su caja negra).

---

[← Anterior](08-accesibilidad.md) · [Inicio](README.md) · [Siguiente →](10-despliegue.md)
