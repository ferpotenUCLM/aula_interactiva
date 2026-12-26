/* Spec 066 · El almanaque de la isla: en qué mes y en qué estación estamos, según dónde esté el ordenador. Lo usan la casita y el lanzador, y por eso no carga nada más.
 * El mes va siempre «en hora del sur» (0 = 1 de enero en Paraguay; en el hemisferio norte se le suman seis), así invierno es siempre el mismo trozo del calendario. */

/** Las formas de elegir: con el cielo de quien mira, con el de Paraguay, una fija, o el jardín de siempre. */
export const MODOS = ['auto', 'paraguay', 'primavera', 'verano', 'otono', 'invierno', 'flor'];
export const estacionDe = (m) => { m = ((m % 12) + 12) % 12; return m >= 11.65 || m < 2.65 ? 'verano' : m < 5.67 ? 'otono' : m < 8.67 ? 'invierno' : 'primavera'; };
const SUR = /^(America\/(Asuncion|Argentina|Buenos_Aires|Cordoba|Rosario|Mendoza|Montevideo|Sao_Paulo|Santiago|Punta_Arenas|Coyhaique|La_Paz|Lima|Campo_Grande|Cuiaba|Bahia|Porto_Velho|Porto_Acre|Rio_Branco|Araguaina|Belem|Fortaleza|Recife|Maceio|Eirunepe|Manaus)|Brazil|Chile|Australia|Antarctica|Pacific\/(Auckland|Chatham|Fiji|Apia|Tongatapu|Noumea|Port_Moresby|Guadalcanal|Efate|Tahiti|Easter)|NZ|Africa\/(Johannesburg|Maputo|Harare|Lusaka|Luanda|Windhoek|Gaborone|Maseru|Mbabane|Blantyre|Lubumbashi)|Indian\/(Mauritius|Reunion|Antananarivo)|Atlantic\/Stanley)/;
export const zonaHoraria = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } };
export const alSur = (z = zonaHoraria()) => SUR.test(z);
/** El mes con decimales, en hora del sur. */
export const mesDe = (d = new Date(), sur = true) => (d.getMonth() + (d.getDate() - 1 + d.getHours() / 24) / new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() + (sur ? 0 : 6)) % 12;
/** La estación que toca con lo que se haya elegido en el jardín. */
export const cualToca = (modo = 'auto', d = new Date()) => (modo === 'flor' ? 'invierno' : MODOS.indexOf(modo) > 1 ? modo : estacionDe(mesDe(d, modo === 'paraguay' || alSur())));
