/* Spec 065 · El lanzador: cuatro puertas a la misma casa. Aquí no se carga el motor: solo se mira si este ordenador puede con él. */
import { cualToca } from './almanaque.js';
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)], B = document.body;
const lee = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch (e) { return { ...d }; } }, pon = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacén se elige cada vez */ } };
const KG = 'lumi.graficos', KL = 'lumi.lanzador', G = { cal: 'auto', pint: 0.55, fps: 60, quieto: false }, L = lee(KL, { ultima: '', directo: false }), q = new URLSearchParams(location.search);
const h = q.has('hora') ? +q.get('hora') : new Date().getHours(), noche = h < 7 || h >= 19, quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches || !!lee(KG, G).quieto, P = $$('.puerta'), puerta = (k) => P.find((p) => p.dataset.k === k);
B.classList.toggle('noche', noche);
/* la portada sale en la estación que toca, o en la que se haya elegido en el jardín */
const est = q.has('estacion') ? q.get('estacion') : cualToca(lee('lumi.jardin', { modo: 'auto' }).modo), EST = ['primavera', 'verano', 'otono'].includes(est) ? est : 'invierno';
const isla = $('#isla'); isla.onload = () => isla.classList.add('ya'); isla.src = `/mundo/casita${EST === 'invierno' ? '' : '-' + EST}${noche ? '-noche' : ''}.webp`; if (isla.complete) isla.classList.add('ya');
if (noche) $('#cuento').textContent = 'De noche la isla da media vuelta, y por eso la casa tiene cuatro puertas. Entra por la que quieras: dejan la luz encendida.';

/* ── ¿puede este ordenador? ── */
const mira = () => {
  let g = null; try { g = document.createElement('canvas').getContext('webgl2'); } catch (e) { /* no hay */ }
  if (!g) return [0, window.WebGL2RenderingContext ? 'Ahora mismo este navegador no deja dibujar en 3D. Suele arreglarse cerrándolo del todo y volviéndolo a abrir, o encendiendo la aceleración gráfica en su configuración, en «Sistema». Mientras tanto, la web de siempre tiene todo lo demás.' : 'Este navegador no sabe dibujar en tres dimensiones. La web de siempre tiene todo lo demás.'];
  const f = g.getExtension('EXT_color_buffer_float'), i = g.getExtension('WEBGL_debug_renderer_info'), n = String(g.getParameter(i ? i.UNMASKED_RENDERER_WEBGL : g.RENDERER) || '').replace(/\((R|TM|C)\)/gi, ''), x = g.getExtension('WEBGL_lose_context'); if (x) x.loseContext();
  if (!f) return [0, 'La tarjeta gráfica no llega para la casita en 3D. La web de siempre tiene todo lo demás.'];
  if (/swiftshader|llvmpipe|softpipe|basic render|software/i.test(n)) return [1, 'Este ordenador dibuja sin tarjeta gráfica: la casita puede ir a tirones. Prueba el dibujo ligero.'];
  if (matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 620) return [1, 'La casita en 3D está pensada para un ordenador. En el móvil va mejor la web de siempre.'];
  const m = n.match(/ANGLE \([^,]+,\s*(.+?)(?:\s*\(0x|\s+Direct3D|\s+OpenGL|\s+Vulkan|,|\))/), t = (m ? m[1] : n).replace(/\s+/g, ' ').trim();
  return [2, `Este ordenador puede con la casita en 3D${t && t.length < 48 && !/webkit|mozilla/i.test(t) ? ` (${t})` : ''}. En automático, el dibujo se ajusta solo para ir fluido.`];
};
/* se mira al abrir y, si no pudo ser, cada vez que se vuelve a esta página o se pide: a veces la tarjeta gráfica solo estaba reiniciándose */
const LEMA = $('#t-hiper').textContent; let puede = 0; const comprueba = () => { let dice; [puede, dice] = mira(); $('#puede').textContent = dice; $('#otra').hidden = !!puede; puerta('hiper').classList.toggle('floja', !puede); $('#t-hiper').textContent = puede ? LEMA : 'La casita en 3D. Ahora mismo este navegador no puede dibujarla.'; }; comprueba();
$('#otra').onclick = comprueba; document.addEventListener('visibilitychange', () => { if (!document.hidden && !puede) comprueba(); });

/* ── ajustes ── */
const pinta = () => { const c = lee(KG, G).cal; for (const r of $$('#cal input')) r.checked = r.value === c; }; pinta(); addEventListener('storage', (e) => { if (e.key === KG) pinta(); });
$('#cal').addEventListener('change', (e) => pon(KG, { ...lee(KG, G), cal: e.target.value }));
const di = $('#directo'); di.checked = !!L.directo; di.onchange = () => { L.directo = di.checked; pon(KL, L); };
if (L.ultima && puerta(L.ultima)) { const e = document.createElement('em'); e.textContent = 'La última vez'; puerta(L.ultima).append(e); }

/* ── entrar ── */
let yendo = 0;
const entra = (k) => { const p = puerta(k); if (!p || yendo) return; yendo = 1; L.ultima = k; pon(KL, L); p.classList.add('esta'); B.classList.add('entra'); setTimeout(() => { location.href = p.href; }, quieto() ? 0 : 400); };
$('#puertas').addEventListener('click', (e) => { const p = e.target.closest('.puerta'); if (!p) return; L.ultima = p.dataset.k; pon(KL, L); if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return; e.preventDefault(); entra(p.dataset.k); });
addEventListener('pageshow', () => { yendo = 0; B.classList.remove('entra'); for (const p of P) p.classList.remove('esta'); });
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; if (/^[1-4]$/.test(e.key)) { e.preventDefault(); para(); entra(P[+e.key - 1].dataset.k); return; }
  const i = P.indexOf(document.activeElement), d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d && (i >= 0 || document.activeElement === B)) { e.preventDefault(); P[i < 0 ? 0 : (i + d + 4) % 4].focus(); }
});
/* de memoria: solo al abrir de nuevas; si vienes de dentro es que quieres elegir */
let tc = 0; const para = () => { clearInterval(tc); tc = 0; $('#cuenta').hidden = true; };
{ let dentro = false; try { dentro = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch (e) { /* */ } const nav = (performance.getEntriesByType('navigation')[0] || {}).type;
  if (L.directo && puerta(L.ultima) && !dentro && nav !== 'back_forward' && !q.has('elige')) { let n = 4; const dic = () => { $('#cu-t').textContent = `Entrando en «${puerta(L.ultima).querySelector('b').textContent}» en ${n}…`; }; dic(); $('#cuenta').hidden = false; $('#cu-no').onclick = para; tc = setInterval(() => { n--; if (n <= 0) { para(); entra(L.ultima); } else dic(); }, 1000); addEventListener('keydown', para, { once: true }); addEventListener('pointerdown', para, { once: true }); } }
/* como aplicación */
let ins = null; addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ins = e; $('#instala').hidden = false; }); addEventListener('appinstalled', () => { $('#instala').hidden = true; });
$('#instala').onclick = async () => { if (!ins) return; ins.prompt(); await ins.userChoice; ins = null; $('#instala').hidden = true; };

/* ── el aire: pétalos u hojas que se sueltan de los árboles, humo de la chimenea y, de noche, luciérnagas ── */
const cv = $('#aire'), x = cv.getContext('2d'), capa = $('#capa'), az = Math.random;
/* lo que cae y de qué árbol, según la época: [de día, de noche, dónde está la copa en la foto] */
const CAE = { invierno: [['#f7b3d0', '#ef8fba', '#ffd6e6', '#e878a8'], ['#c99bf0', '#a779dd', '#e3c2ff'], [0.481, 0.238, 0.042, 0.072]], primavera: [['#ffc93c', '#f7b3d0', '#ffdf7a', '#ffd6e6'], ['#dcb14c', '#c99bf0', '#f0d480'], [0.466, 0.212, 0.055, 0.075]], verano: [['#ff5a2c', '#ff8a3a', '#e23d1c', '#ffb36a'], ['#c8502c', '#e0783a', '#a83a22'], [0.604, 0.356, 0.062, 0.045]], otono: [['#f0b030', '#d98a2a', '#ffd060', '#b9702a'], ['#b98a2c', '#8f6a24', '#c9a24a'], [0.481, 0.250, 0.045, 0.068]] }[EST], ROSA = CAE[noche ? 1 : 0], COPA = CAE[2];
let W = 0, H = 0, K = 1, X0 = 0, D = 1; const enFoto = (a, b) => [X0 + a * 1600 * K, b * 900 * K];
const mide = () => { D = Math.min(devicePixelRatio || 1, 1.5); W = capa.clientWidth; H = capa.clientHeight; cv.width = W * D; cv.height = H * D; K = Math.max(W / 1600, H / 900); const m = innerWidth < 1000; X0 = (W - 1600 * K) * (m ? 0.78 : 1); };
const copa = (p) => { const a = az() * 6.283, r = Math.sqrt(az()), [u, v] = enFoto(COPA[0] + Math.cos(a) * r * COPA[2], COPA[1] + Math.sin(a) * r * COPA[3]); p.x = u; p.y = v; p.z = 0.7 + az() * 0.9; p.t = 0; p.v = 9 + az() * 13; p.g = az() * 6.28; p.w = 0.8 + az() * 1.7; p.c = ROSA[Math.floor(az() * ROSA.length)]; p.e = az() * 3; return p; };
const PE = Array.from({ length: innerWidth < 700 ? 14 : 34 }, (_, i) => ({ i })), HU = Array.from({ length: 7 }, (_, i) => ({ t: i / 7 })), LU = noche ? Array.from({ length: 16 }, () => ({ a: az() * 6.28, r: az(), f: az() * 6.28, b: az() })) : [];
const petalo = (p, s) => { x.save(); x.translate(p.x, p.y); x.rotate(p.g); x.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(p.g * 1.7))); x.fillStyle = p.c; x.globalAlpha = Math.min(1, p.t * 1.4) * 0.92; x.beginPath(); x.moveTo(0, -s); x.quadraticCurveTo(s * 0.95, -s * 0.35, 0, s); x.quadraticCurveTo(-s * 0.95, -s * 0.35, 0, -s); x.fill(); x.restore(); };
const dibuja = (dt, t) => {
  x.setTransform(D, 0, 0, D, 0, 0); x.clearRect(0, 0, W, H); const [cx, cy] = enFoto(0.579, 0.092), vi = 1 + 0.5 * Math.sin(t * 0.31) + 0.3 * Math.sin(t * 0.83);
  for (const p of HU) { p.t += dt / 7; if (p.t >= 1) p.t -= 1; const r = (5 + 30 * p.t) * K, a = Math.sin(Math.min(1, p.t * 6) * 1.57) * (1 - p.t) * (noche ? 0.2 : 0.34); x.globalAlpha = a; x.fillStyle = noche ? '#b9b7dd' : '#ffffff'; x.beginPath(); x.arc(cx - 95 * p.t * p.t * vi * K, cy - 62 * p.t * K + Math.sin(t + p.t * 9) * 2, r, 0, 6.283); x.fill(); }
  for (const p of PE) { if (p.x === undefined) { copa(p); p.t = -p.i * 0.55; } p.t += dt; if (p.t < 0) continue; if (p.t > p.e) { p.x -= (26 + 22 * p.z) * vi * dt; p.y += (p.v * p.z + Math.sin(t * p.w + p.g) * 14) * dt; p.g += p.w * dt * 1.2; } if (p.x < -20 || p.y > H + 20) copa(p); petalo(p, 5.4 * p.z * Math.max(0.75, K)); }
  for (const l of LU) { l.a += dt * (0.12 + 0.2 * l.b); const [u, v] = enFoto(0.69 + Math.cos(l.a) * 0.13 * (0.4 + l.r), 0.47 + Math.sin(l.a * 1.7 + l.f) * 0.075), b = Math.max(0, Math.sin(t * (0.7 + l.b) + l.f)) ** 2; if (b < 0.02) continue; const g = x.createRadialGradient(u, v, 0, u, v, 9 * K + 3); g.addColorStop(0, 'rgba(255,240,150,.95)'); g.addColorStop(0.25, 'rgba(255,214,90,.5)'); g.addColorStop(1, 'rgba(255,200,60,0)'); x.globalAlpha = b; x.fillStyle = g; x.fillRect(u - 14, v - 14, 28, 28); }
  x.globalAlpha = 1;
};
mide(); addEventListener('resize', mide);
if (!quieto()) {
  let u = 0, vivo = true; const da = (n) => { if (!vivo) return; requestAnimationFrame(da); if (n - u < 30) return; const dt = Math.min(0.08, (n - u) / 1000 || 0.03); u = n; dibuja(dt, n / 1000); }; requestAnimationFrame(da);
  document.addEventListener('visibilitychange', () => { const v = !document.hidden; if (v && !vivo) { vivo = true; requestAnimationFrame(da); } else vivo = v; });
  if (matchMedia('(pointer: fine)').matches) addEventListener('pointermove', (e) => { capa.style.transform = `translate(${((0.5 - e.clientX / innerWidth) * 16).toFixed(1)}px,${((0.5 - e.clientY / innerHeight) * 12).toFixed(1)}px)`; }, { passive: true });
}
