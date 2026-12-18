# Ejemplo de uso — Aula en vivo (subtítulos en el móvil)

Caso: una profesora explica BPMN. Un estudiante con hipoacusia sigue la clase en su móvil, con letra grande y contraste alto. Todo funciona en tu equipo, sin servicios de pago.

## 1. Arrancar la app (sin variables especiales)

```powershell
wsl -e bash -lc "cd '/mnt/c/Users/FERNANDO POTENCIANO/Documents/DSSII/aula_interactiva' && .venv/bin/python aula_inclusiva_pro.py"
```

Abre http://localhost:8000 en Chrome. Ya no hace falta `AULA_LIVE=1`: la emisión empieza apagada y se controla desde la interfaz.

## 2. Activar la emisión desde la interfaz

Tienes dos formas:

- **Botón «📡 En vivo»** en la barra de modos, junto a «Fin de clase».
- **Lumi → Más… → Aula en vivo → Sí, activar.** También vale por voz o por texto: «activa el aula en vivo».

Arriba a la derecha aparece una barra con:

- el **PIN** de 4 cifras, que es nuevo en cada emisión;
- el **enlace** para los móviles de la red;
- cuántos móviles están **conectados**;
- los botones **Copiar enlace**, **Ver como móvil** y **Detener**.

El botón pasa a «📡 En vivo · PIN» y queda con `aria-pressed="true"`, así que los lectores de pantalla saben que está activo.

## 3. Conectar el móvil

En el móvil, abre el enlace de la barra (por ejemplo `http://<IP>:8000/assistant/live?pin=1234`). En la pantalla del móvil:

- **A− / A+** cambian el tamaño de letra.
- **Contraste** pone fondo negro y letra blanca.
- Los subtítulos se leen con lector de pantalla (`role="log"`, `aria-live="polite"`).
- Si la emisión aún no ha empezado, muestra «Esperando a que empiece la emisión…» y se conecta sola en cuanto la actives.

> **WSL2:** la IP que muestra la barra es la de la máquina virtual de WSL (172.x.x.x), y un móvil no llega a ella. Para usarlo con móviles reales, elige una de estas opciones:
> - Añade en `C:\Users\<tú>\.wslconfig` las líneas `[wsl2]` y `networkingMode=mirrored`, y reinicia WSL (`wsl --shutdown`).
> - O crea un reenvío de puerto como administrador:
>   `netsh interface portproxy add v4tov4 listenport=8000 listenaddress=0.0.0.0 connectport=8000 connectaddress=<IP de WSL>`
>
> Después usa la IP de Windows en la Wi-Fi (`ipconfig`).

## 4. Dar la clase

Pulsa **Iniciar sesión** y habla. Cada frase transcrita (y cada captura de la pizarra) llega al móvil en unos 3 segundos, con quién la dijo.

**Sin micrófono**, puedes simular la clase con el guion de ejemplo:

```powershell
wsl -e bash -lc "cd '/mnt/c/Users/FERNANDO POTENCIANO/Documents/DSSII/aula_interactiva' && .venv/bin/python docs/ejemplo_aula_en_vivo.py --pausa 2"
```

El guion activa la emisión si estaba apagada, muestra el enlace y el PIN, y envía 8 frases de una clase de BPMN: profesora, una pregunta de un estudiante y una captura de la pizarra. Añade `--apagar` para cerrar la emisión al terminar.

## 5. Terminar

Pulsa **Detener** en la barra o vuelve a pulsar «📡 En vivo». Entonces:

- Los móviles ven «Emisión terminada» y ya no reciben nada.
- Lo emitido se **borra del servidor**: quien abra el enlace después no ve nada.
- El PIN deja de valer. La próxima emisión tendrá otro.

## Privacidad (para el aula real)

- Solo tu equipo puede activar o desactivar la emisión y ver el PIN. Desde otra IP, `toggle` e `info` responden 403.
- Sin el PIN no se ve nada, y sale «PIN incorrecto».
- La emisión se apaga sola al reiniciar la app, salvo que arranques con `AULA_LIVE=1`.
- Lo que ya llegó a un móvil sigue en su pantalla hasta que cierre la página. Avisa al grupo antes de emitir, porque son transcripciones de voces de personas.

## Qué está comprobado

- Pruebas automáticas (`pytest tests -q`): activar y desactivar, PIN, borrado al apagar, aviso de fin a los móviles y acceso solo local.
- Prueba manual en el navegador integrado de Claude:
  1. Botón y barra.
  2. Vista de móvil (375×812) recibiendo las 8 frases del guion.
  3. Una frase de la propia app llegando sola.
  4. Recargar la página sin cortar la emisión.
  5. «Detener», con el móvil mostrando «Emisión terminada».
- **Sin probar:** un móvil real por Wi-Fi, por la red de WSL2.
