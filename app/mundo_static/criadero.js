/* Spec 066 · El criadero: fabrica los cuerpos de los animales en un hilo aparte, para que la casa no dé ni un tirón cuando llega una visita.
 * Le piden { n, k, de }: el número del encargo, qué animal y desde qué hueco van sus huesos. Devuelve las mallas ya listas para la tarjeta gráfica. */
import { forma } from './bichos.js';

onmessage = (e) => { const { n, k, de } = e.data; try { const D = forma(k, de).map((d) => ({ ...d, v: d.v.slice() })); postMessage({ n, D }, D.flatMap((d) => [d.v.buffer, d.i.buffer, d.gi.buffer, d.so.buffer])); } catch (x) { postMessage({ n, mal: String(x && x.message) }); } };
