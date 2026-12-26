# Accesibilidad desde el diseño

| | Qué ofrece la app |
|---|---|
| 👁️ **Ver** | Temas oscuro, claro y de alto contraste; texto e iconos grandes; resumen «para personas ciegas» que describe la pizarra; todo se puede escuchar. |
| 🦻 **Oír** | Subtítulos en directo en el móvil con quién habla; resumen «para personas sordas» en texto grande y claro. |
| 🧠 **Entender** | Modo fácil paso a paso, resumen esencial, detector de jerga y botón «no me he enterado». |
| 🖐️ **Manejar** | Atajos de teclado, órdenes de voz, foco visible, regiones ARIA, enlace para saltar al contenido y respeto a «reducir movimiento». |

## Sin manos, sin ver la pantalla y sin prisa

- **Puntero sin manos** (varita «🪄 Sin manos»): con la nariz, el dedo o los ojos. Se elige quedándose quieto sobre un botón. Los ojos se calibran con nueve puntos y la app enseña el error medido: entre 1 y 2 cm con una persona simulada y luz normal; por eso los botones se agrandan y atraen al puntero. Avisa si cambia la luz. Cómo se consigue: [Mirada fina](14-panel-y-semblante.md#mirada-fina-señalar-con-los-ojos).
- **Teclado con palabras de clase** (`/teclado`): propone las palabras que se usan en tus clases para escribir menos letras.
- **Lectura** (`/lectura`): ilumina el renglón que miras y una varita explica las palabras difíciles.
- **Escaneo de la cara guiado con voz y sonidos**, que se adapta a quien tiene poca movilidad en la cara.
- **Panel de control** (`/panel`): cámara, ojos, letra, voz y dibujo en un solo sitio. Se maneja también diciendo lo que pone en cada botón.
- **La casita en 3D** tiene un botón y una tecla para todo lo que se hace con el ratón, y «Menos movimiento» quita los paseos de cámara.
- El ratón y el teclado sirven siempre: ninguna función exige cámara.

Pautas seguidas: **WCAG 2.1 AA** (contraste, teclado, objetivos de 44 px, `aria-live` en los subtítulos) y los **7 principios del Diseño Universal**. El color nunca va solo: siempre acompaña un texto o un icono.

---

[← Anterior](07-rendimiento.md) · [Inicio](README.md) · [Siguiente →](09-pruebas.md)
