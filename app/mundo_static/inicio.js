/* Spec 065 · La puerta de la casita: comprueba que el ordenador puede con el dibujo, la monta mientras cuenta un trozo de su historia, y abre. */
import { Mundo, espera, graficos } from './mundo.js';
import { Interfaz } from './interfaz.js';
import { Manos } from './manos.js';
import { Sonidos } from './sonidos.js';
import { Vida } from './vida.js';
import { Juegos } from './juegos.js';
import { Jardin } from './jardin.js';

const $ = (s) => document.querySelector(s), q = new URLSearchParams(location.search), YA = q.get('ya') === '1';
const CUENTO = [
  'Dicen que la primera lección que escribió Lumi pesaba tanto que partió la isla del suelo… y la casa echó a volar.',
  'Michi llegó después. O antes. Depende de a quién le preguntes.',
  'Desde entonces flota sobre las nubes, con el jardín puesto en hora y la luz de la ventana encendida.',
  'Un colibrí trajo en el pico una semilla de calendario. Por eso aquí arriba también hay invierno, y el lapacho lo aprovecha para florecer.',
  'Cada cosa de esta casa sabe hacer algo. Tócalas.',
  'Si oyes un arpa de madrugada, no es el viento. Tampoco es Lumi.',
];
const carga = $('#carga'), barra = $('#c-barra'), paso = $('#c-paso'), cuento = $('#c-cuento');
let iC = 0; cuento.textContent = CUENTO[0]; const tC = setInterval(() => { cuento.textContent = CUENTO[++iC % CUENTO.length]; }, 4300);
const avanza = (x, t) => { barra.firstElementChild.style.transform = `scaleX(${x.toFixed(3)})`; barra.setAttribute('aria-valuenow', String(Math.round(x * 100))); if (t && t !== paso.textContent) paso.textContent = t; };
/** Si no se puede, se dice claro y se ofrece la web de siempre. */
const noPuede = (t) => { clearInterval(tC); cuento.textContent = t; paso.textContent = 'La web de siempre tiene todo lo demás y funciona en cualquier ordenador.'; barra.hidden = true; $('#c-bot').hidden = true; carga.hidden = false; carga.classList.remove('fuera'); };
const vale = () => { const c = document.createElement('canvas'), g = c.getContext('webgl2'); if (!g) return 'Este navegador no sabe dibujar en tres dimensiones (WebGL 2).'; const f = g.getExtension('EXT_color_buffer_float'), x = g.getExtension('WEBGL_lose_context'); x && x.loseContext(); return f ? '' : 'La tarjeta gráfica de este ordenador no llega para la casita.'; };

const abre = async () => {
  const mal = vale(); if (mal) { noPuede(mal); return; } const w = new Mundo($('#lienzo')); window.casita = w; w.alPerder = () => noPuede('La tarjeta gráfica se ha cansado y ha soltado el dibujo. Recarga la página para volver a entrar.'); w.alFallar = () => noPuede('Algo se ha torcido al dibujar la casita. Recarga la página para volver a intentarlo.');
  await w.monta((x, t) => avanza(x * 0.93, t)); w.son = new Sonidos(w); w.ui = new Interfaz(w, $('#ui')); w.juegos = new Juegos(w); w.vida = new Vida(w); w.manos = new Manos(w);
  try { await w.vida.despierta((x) => avanza(0.93 + 0.07 * x, 'Despertando a Lumi y a Michi…')); } catch (e) { console.error('[casita]', e); w.ui.aviso('Lumi está medio dormida: la casa funciona, pero hoy no habla.', 6); }
  try { w.jardin = new Jardin(w); } catch (e) { console.error('[jardín]', e); }
  const ajusta = () => w.ajusta(); addEventListener('storage', (e) => { if (e.key === 'lumi.graficos') ajusta(); }); addEventListener('lumi:graficos', ajusta); document.addEventListener('visibilitychange', () => { const E = w.vida.E; if (E && E.reloj) E.reloj.pausar(document.hidden, 'oculta'); });
  avanza(1, 'Todo listo.'); clearInterval(tC); $('#ui').inert = true; w.arranca(); if (YA) { entra(w, false); return; }
  const b = $('#c-bot'); b.hidden = false; $('#c-entra').onclick = () => entra(w, true); $('#c-callado').onclick = () => { w.vida.sonar(false); w.son.volumen(w.son.vol || 0.8, false); entra(w, false); }; $('#c-entra').focus();
};
/** De la tapa del cuento a la casa: el jardín, la ventana y dentro. */
const entra = async (w, sonido) => {
  if (sonido) { w.son.enciende(); w.son.suena('puerta', 0.6); } carga.classList.add('fuera'); setTimeout(() => { carga.hidden = true; }, YA ? 0 : 950); $('#ui').inert = false; w.c.focus({ preventScroll: true }); w.ui.pintaSon();
  if (!YA && !graficos().quieto) { document.body.classList.add('de-paseo'); let corta = false; const fin = () => { corta = true; }; for (const e of ['pointerdown', 'keydown', 'wheel']) addEventListener(e, fin, { once: true }); const C = w.cam; C.ir([-3.6, 3.1, -15.2], [0.6, 1.9, -4.2], 0.85, { golpe: true, fuera: true }); C.ir([-0.2, 1.9, -6.6], [0.1, 1.7, -3.6], 0.72, { f: 0.16, fuera: true }); for (let i = 0; i < 32 && !corta; i++) await espera(100); await w.funde(() => w.zona('casa', { golpe: true })); document.body.classList.remove('de-paseo'); }
  w.vida.entra(); w.avisa('entra');
};
abre().catch((e) => { console.error('[casita]', e); noPuede('No se ha podido abrir la casita: ' + (e && e.message ? e.message : e)); });
