const { JSDOM } = require('jsdom');
const fs = require('fs');
const code = fs.readFileSync((process.env.PROJ || '.') + '/app/assistant_static/assistant.js', 'utf8');
const dom = new JSDOM(`<body>
<button id="b1" aria-pressed="false" aria-label="Iconos grandes">🔠</button>
<button id="b2">Chat flotante</button>
<button id="b3">Finalizar clase</button>
<button id="b4">Capturar pizarra</button></body>`, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://localhost:8000/' });
const w = dom.window;
const rt = w.setTimeout.bind(w); w.setTimeout = (f, ms, ...a) => rt(f, (ms || 0) / 20, ...a);   // acelera x20
w.matchMedia = () => ({ matches: false });
w.Element.prototype.getClientRects = () => [1];
w.Element.prototype.scrollIntoView = () => {};
w.HTMLFormElement.prototype.requestSubmit = function () { this.dispatchEvent(new w.Event('submit', { cancelable: true })); };
w.document.getElementById('b1').addEventListener('click', (e) => { const b = e.currentTarget; b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); });
w.localStorage.setItem('aula.assistant.profile', JSON.stringify({ cloud: null, autostart: ['iconos grandes'], repeats: 0, alerts: false }));
w.localStorage.setItem('aula.session.entries', JSON.stringify([{ kind: 'audio', speaker: { name: 'Fernando', score: 0.9 }, text: 'hola', ts: '10:00' }]));
const calls = [];
w.fetch = async (url, opt) => {
  calls.push(url);
  const j = (o, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => o });
  if (url.startsWith('/assistant/insights')) return j({ insights: [{ id: 'x', level: 'tip', text: 'Has usado iconos grandes en 2 de 2 sesiones. ¿Quieres que lo active yo al iniciar?', action: { type: 'autostart', label: 'iconos grandes' } }] });
  if (url.startsWith('/assistant/ask')) return j({ answer: 'Fernando probó el modo contraste.', sources: [{ n: 1, ts: '2026-11-11T21:30:33', who: 'Fernando', text: 'Ayuda Modo contraste' }], mode: 'llm', degraded: false });
  if (url.startsWith('/assistant/logs?')) return j({ sessions: [{ id: 's.json', label: '11 nov, 21:29 · 3 intervenciones' }] });
  return j({});
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (s) => w.document.querySelector(s);
const btns = () => [...w.document.querySelectorAll('#aula-assistant .la-actions button')].map((b) => b.textContent);
const click = (t) => { const b = [...w.document.querySelectorAll('#aula-assistant button')].find((x) => x.textContent.includes(t)); if (!b) throw new Error('sin botón ' + t + ' en ' + btns()); b.click(); };
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + m); if (!c) fails++; };
(async () => {
  w.eval(code); await sleep(400);
  const panel = $('#aula-assistant');
  ok(!panel.hidden, 'Lumi aparece al iniciar');
  ok($('[data-r=caption]').textContent.includes('He activado iconos grandes'), 'autoarranque aplica la preferencia aprendida');
  ok($('#b1').getAttribute('aria-pressed') === 'true', 'el control se activó');
  ok($('[data-r=caption]').textContent.includes('consejo'), 'el saludo menciona el consejo');
  ok(['Preguntarme algo', 'Recorrer las opciones', 'Repasar una sesión', 'Estudiar una sesión', '💡 Consejos', 'Ahora no'].every((t) => btns().includes(t)), 'menú con todas las funciones: ' + btns().join(' | '));
  const T = w.AulaAssistant.__test;
  const r1 = T.route('desactiva el chat flotante'); ok(r1.type === 'toggle' && r1.want === false && r1.it.name === 'Chat flotante', 'orden: desactiva el chat flotante');
  ok(T.route('¿qué dijo Fernando?').type === 'ask', 'pregunta libre va a ask');
  ok(T.route('dame las preguntas de repaso').kind === 'preguntas', 'estudio: preguntas');
  ok(T.route('deja de activar los iconos grandes').type === 'forget', 'olvidar preferencia');
  ok(T.DEIXIS.test(T.norm('Mirad esta fórmula en la pizarra')) && !T.DEIXIS.test(T.norm('hoy hablamos de redes')), 'detector de referencias a la pizarra');
  click('Preguntarme algo'); await sleep(50);
  ok(!$('[data-r=form]').hidden, 'aparece el campo de texto');
  const send = async (t) => { $('[data-r=q]').value = t; $('[data-r=form]').dispatchEvent(new w.Event('submit', { cancelable: true })); await sleep(80); };
  await send('activa el chat flotante'); ok($('[data-r=caption]').textContent.includes('Hecho'), 'ejecuta orden: ' + $('[data-r=caption]').textContent);
  await send('apaga finalizar clase'); ok($('[data-r=caption]').textContent.includes('no la activo yo'), 'rechaza control destructivo');
  await send('¿qué dijo Fernando del modo contraste?'); await sleep(50);
  ok(btns().includes('Sí, permitir'), 'pide consentimiento antes de usar la nube');
  click('Sí, permitir'); await sleep(120);
  ok(w.JSON.parse(w.localStorage.getItem('aula.assistant.profile')).cloud === true, 'consentimiento guardado');
  ok($('[data-r=caption]').textContent.includes('modo contraste'), 'muestra la respuesta');
  ok(!$('[data-r=sources]').hidden && $('[data-r=sources]').textContent.includes('Ayuda Modo contraste'), 'muestra las fuentes');
  ok($('[data-r=progress]').textContent.includes('IA'), 'indica que es respuesta con IA');
  await send('adiós'); await sleep(80);
  ok($('[data-r=form]').hidden && btns().includes('Estudiar una sesión'), 'vuelve al menú');
  click('Recorrer las opciones'); await sleep(400);
  ok(btns().includes('Sí, actívala'), 'recorrido: control seguro ofrece activar');
  for (let i = 0; i < 6 && !btns().includes('Salir'); i++) await sleep(50);
  let sawDanger = false;
  for (let i = 0; i < 6; i++) { if ($('[data-r=caption]').textContent.startsWith('Finalizar clase')) { sawDanger = !btns().includes('Sí, actívala'); break; } click('Siguiente'); await sleep(120); }
  ok(sawDanger, 'recorrido: «Finalizar clase» solo se explica');
  w.AulaAssistant.close(); await sleep(30);
  ok(panel.hidden && !$('#aula-assistant-fab').hidden, 'Esc/cerrar deja el botón flotante');
  ok(!w.document.querySelector('.la-spot'), 'se limpia el resaltado');
  console.log(fails ? `\n${fails} FALLOS` : '\nTODO OK'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('ERROR', e.message); process.exit(1); });
