/* Spec 060 · tu avatar te acompaña en la charla: vive en su propia columna, fuera del panel, y te imita mientras charlas.
 * La cámara se enciende al abrir la charla con el avatar puesto, siempre con el aviso rojo, y se apaga al salir, al cambiar de pestaña o
 * con su botón (y entonces recuerda que la quieres apagada). Una sola cámara sirve para imitar, para el contacto visual y para los gestos.
 *   const c = LumiCompania.monta(root, { mia, crea, habla, calla, ocupada, si, propone, sonrisa }); c.activa(true); c.fin() */
(() => {
  'use strict';
  const h = (t, a = {}, ...x) => { const e = document.createElement(t); Object.entries(a).forEach(([k, v]) => { if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e[k] = v; else if (v !== null) e.setAttribute(k, v); }); e.append(...x); return e; };
  const trae = (s, g) => (window[g] ? Promise.resolve() : new Promise((ok, mal) => { const x = document.createElement('script'); x.src = '/lab/' + s; x.onload = ok; x.onerror = mal; document.head.append(x); }));
  const lee = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v === '1'; } catch (e) { return d; } }, pon = (k, v) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch (e) { /* */ } };
  const CSS = `#lumi-hola .lc-avatar{display:none}#lumi-hola.chatmode.conavatar{--av:clamp(14rem,25vw,25rem);--iz:max(0px,calc((100vw - 980px - var(--av)) / 2))}
#lumi-hola.chatmode.conavatar .lh-chat{left:calc(var(--iz) + var(--av));right:auto;margin:0;width:min(980px,calc(100vw - var(--av)))}
#lumi-hola.chatmode.conavatar .lc-avatar{position:absolute;left:var(--iz);top:0;bottom:0;width:var(--av);display:flex;flex-direction:column;justify-content:center;gap:.7rem;padding:1rem .8rem;box-sizing:border-box;text-align:center;font-size:.95rem;color:#1d2340}
#lumi-hola .lc-avatar canvas{display:block;width:100%;height:min(calc(var(--av)*1.15),62vh)}#lumi-hola .lc-avatar .lc-av{display:grid;gap:.45rem}
#lumi-hola .lc-avatar button,#lumi-hola .lc-avatar a.b{font:inherit;cursor:pointer;background:#fff;border:2px solid #b8bfe6;border-radius:999px;padding:.35rem .8rem;min-height:2.6rem;color:#1d2340;box-sizing:border-box;text-decoration:none;display:flex;align-items:center;justify-content:center}
#lumi-hola .lc-avatar button[aria-pressed=true]{background:#3b4cca;border-color:#3b4cca;color:#fff}
#lumi-hola .lc-cam{display:block;border-radius:.6rem;padding:.3rem .5rem;min-height:1.4em}#lumi-hola .lc-cam.on{background:#b42318;color:#fff;font-weight:600}
#lumi-hola .lc-gesto{background:#fff7d6;border:2px solid #ffd76a;border-radius:.9rem;padding:.5rem;display:grid;gap:.4rem}#lumi-hola .lc-gesto[hidden]{display:none}
@media (max-width:899px){#lumi-hola.chatmode.conavatar{--av:0px;--iz:0px}#lumi-hola.chatmode.conavatar .lh-chat{top:9.5rem;width:100vw}#lumi-hola.chatmode.conavatar .lc-avatar{left:0;right:auto;width:100vw;bottom:auto;height:9.5rem;flex-direction:row;align-items:center;justify-content:center;padding:.4rem;gap:.6rem;font-size:.85rem}#lumi-hola .lc-avatar canvas{width:8rem;height:8.6rem;flex:none}#lumi-hola .lc-avatar .lc-av{display:flex;flex-wrap:wrap;gap:.3rem;align-content:center;max-height:9rem;overflow:auto}#lumi-hola .lc-avatar button,#lumi-hola .lc-avatar a.b{min-height:2.4rem;padding:.2rem .6rem}#lumi-hola .lc-cam,#lumi-hola .lc-gesto{flex-basis:100%}}`;

  function monta(root, o) {
    if (!document.getElementById('lc-css')) document.head.append(h('style', { id: 'lc-css', text: CSS }));
    let imita = lee('lumi.avatar.imita', true), gestos = lee('lumi.avatar.gestos', true), contacto = false, cam = null, ancho = 0, activo = false, K = null, G = null, b0 = { n: 0 }, tG = 0;
    const cv = h('canvas', { role: 'img', 'aria-label': 'Tu avatar' }), av = h('small', { class: 'lc-cam', role: 'status' }), caja2 = h('div', { class: 'lc-gesto', role: 'status', hidden: '' });
    const bI = h('button', { type: 'button', text: '📷 Me imita', onclick: () => { imita = !imita; pon('lumi.avatar.imita', imita); pinta(); ajusta(); } });
    const bG = h('button', { type: 'button', text: '🙂 Responder con gestos', title: 'Asiente o niega con la cabeza para contestar a Lumi', onclick: () => { gestos = !gestos; pon('lumi.avatar.gestos', gestos); pinta(); ajusta(); } });
    const bC = h('button', { type: 'button', text: '👁️ Contacto visual', title: 'Mira a tu avatar y Lumi te escucha', onclick: () => { contacto = !contacto; K = null; pinta(); ajusta(); } });
    const caja = h('aside', { class: 'lc-avatar', 'aria-label': 'Tu avatar' }, cv, h('div', { class: 'lc-av' }, av, caja2, bI, bG, bC, h('a', { class: 'b', href: o.mia ? '/rostro' : '/avatar', target: '_blank', rel: 'noopener', text: o.mia ? 'Cambiar mi avatar' : 'Cambiar el dibujo' }), ...(o.mia ? [] : [h('a', { class: 'b', href: '/rostro', target: '_blank', rel: 'noopener', text: '✨ Usar mi cara' })])));
    root.append(caja); root.classList.add('conavatar'); const a = o.crea(cv);
    const di = (t, on) => { av.textContent = t; av.classList.toggle('on', !!on); }, pinta = () => { bI.setAttribute('aria-pressed', String(imita)); bG.setAttribute('aria-pressed', String(gestos)); bC.setAttribute('aria-pressed', String(contacto)); }; pinta();
    const apaga = (m) => { const c = cam; cam = null; if (c) c.apagar(m); a.espejo(null); ocultaG(); if (!c && m) di(m); };
    const ocultaG = () => { clearTimeout(tG); caja2.hidden = true; caja2.replaceChildren(); };
    /** Lo que hace cada gesto. El sí y el no se pueden parar: hay un segundo y medio para arrepentirse. */
    function gesto(g) {
      if (!gestos || !activo) return; if (g === 'sonrie') { o.sonrisa(); return; } if (o.ocupada()) return; const tipo = o.espera();
      if ((g === 'si' || g === 'no') && tipo === 'sino') { ocultaG(); const t = g === 'si' ? 'Sí' : 'No', x = h('button', { type: 'button', text: 'Parar', onclick: ocultaG }); caja2.append(h('span', { text: `${g === 'si' ? 'Has asentido' : 'Has negado'}: respondo «${t}».` }), x); caja2.hidden = false; tG = setTimeout(() => { ocultaG(); o.envia(t.toLowerCase()); }, 1500); return; }
      if ((g === 'no' || g === 'cejas') && tipo === 'dicho') { ocultaG(); caja2.append(h('span', { text: '¿Te lo cuento de otra forma?' }), ...[['Más fácil', 'Explícamelo más fácil'], ['Con un ejemplo', 'Ponme un ejemplo']].map(([t, q]) => h('button', { type: 'button', text: t, onclick: () => { ocultaG(); o.envia(q); } }))); caja2.hidden = false; tG = setTimeout(ocultaG, 9000); }
    }
    async function ajusta() {
      const quiere = activo && !document.hidden && (imita || contacto || gestos), an = contacto ? 1280 : 640; if (!quiere) { apaga(cam ? 'Cámara apagada.' : ''); if (activo) di('Cámara apagada.'); return; }
      if (!imita) a.espejo(null); if (cam && ancho === an) return; if (cam) apaga('');
      try { await trae('espejo.js', 'LumiEspejo'); await trae('rostro.js', 'LumiRostro'); await trae('gestos.js', 'LumiGestos'); if (contacto) { await trae('rastreo.js', 'LumiRastreo'); await trae('contacto.js', 'LumiContacto'); } } catch (e) { di('No he podido cargar la cámara.'); return; }
      if (cam || !activo) return; ancho = an; b0 = o.mia ? { n: 0 } : window.LumiEspejo.base(); G = window.LumiGestos.crear(gesto);
      const c = cam = window.LumiEspejo.crear({ tareas: ['cara'], malla: true, ancho: an, alEstado: (on, t, prepara) => { if (cam !== c && cam) return; di(on ? '● Cámara encendida' : t, on); if (!on && !prepara && cam === c) { cam = null; a.espejo(null); } }, alResultado: ve });
      if (!await c.encender() && cam === c) cam = null;
    }
    function ve(r) {
      const c = cam, v = c && c.video(); if (!v) return; const m = r.cara && r.cara.m, t = performance.now(); if (contacto) { if (!K) K = window.LumiContacto.crear({ mira: o.habla, aparta: o.calla, aviso: (x) => di('● Cámara encendida · ' + x, true) }); K.paso(r, v.videoWidth, v.videoHeight, t); } if (!m) { a.espejo(null); return; }
      if (imita) a.espejo(o.mia ? window.LumiRostro.imita(r.cara, v.videoWidth, v.videoHeight, b0, a.cara) : window.LumiEspejo.cara(r.cara, b0)); if (gestos) G.paso(window.LumiRostro.canoniza(m, v.videoWidth, v.videoHeight), r.cara.b, t);
    }
    const vuelve = () => { if (!document.hidden && activo) ajusta(); }; document.addEventListener('visibilitychange', vuelve);
    return { a, cv, activa(x) { if (x === activo) return; activo = x; if (!x) contacto = false; pinta(); ajusta(); }, estado: () => ({ activo, imita, gestos, contacto, on: !!(cam && cam.encendida()) }), _gesto: gesto, fin() { activo = false; document.removeEventListener('visibilitychange', vuelve); apaga(''); a.fin(); caja.remove(); root.classList.remove('conavatar'); } };
  }
  window.LumiCompania = { monta };
})();
