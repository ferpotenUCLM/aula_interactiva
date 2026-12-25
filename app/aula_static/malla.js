/* Móvil del alumno (specs 056 y 057): los móviles se ayudan entre ellos y buscan sin conexión.
 * · Malla: cada móvil habla directamente con hasta 3 compañeros (WebRTC, sin servidores de fuera). Si a uno se le corta la
 *   conexión con el profesor, le llegan las frases por los demás, marcadas «sin confirmar».
 * · Buscador: baja una vez un paquete pequeño y busca por significado aquí mismo, aunque se caiga la wifi. */
(() => {
  'use strict';
  const hex = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');
  const mid = hex(8), MAXC = 6, MAXF = 300, pares = new Map(), frases = new Map(), espera = new Map();
  let ep = '', pin = '', tEntrar = 0;
  const V = () => window.AulaVivo || {}, puede = 'RTCPeerConnection' in window;
  const post = (ruta, d) => fetch('/assistant/live/malla/' + ruta, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin, mid, ...d }) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const abiertos = () => [...pares.values()].filter((p) => p.dc && p.dc.readyState === 'open');
  function cierra(id, pc) { const p = pares.get(id); if (!p || (pc && p.pc !== pc)) return; pares.delete(id); try { p.pc.close(); } catch (e) { /* */ } pinta(); }
  function nuevoPar(id) {
    const pc = new RTCPeerConnection({ iceServers: [] }), p = { pc, dc: null }; pares.set(id, p);
    pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) cierra(id, pc); };
    setTimeout(() => { if (!p.dc || p.dc.readyState !== 'open') cierra(id, pc); }, 15000);
    return p;
  }
  /** Espera a tener las direcciones (solo las de esta red) para mandarlo todo de una vez. */
  const lista = (pc) => new Promise((res) => { if (pc.iceGatheringState === 'complete') return res(); const f = () => { if (pc.iceGatheringState === 'complete') res(); }; pc.addEventListener('icegatheringstatechange', f); setTimeout(res, 2500); });
  function canal(id, p, dc) {
    p.dc = dc; dc.onopen = () => { dc.send(JSON.stringify({ t: 'hola', ep, last: Math.max(0, ...frases.keys()) })); pinta(); };
    dc.onclose = () => cierra(id, p.pc);
    dc.onmessage = (e) => { let m; if (typeof e.data !== 'string' || e.data.length > 20000) return; try { m = JSON.parse(e.data); } catch (x) { return; } recibe(id, p, m); };
  }
  /** Lo que manda otro móvil no es de fiar: se comprueba la forma y el tamaño, y nunca cuenta como frase del profesor. */
  function frase(e) { return e && Number.isInteger(e.id) && e.id > 0 && typeof e.text === 'string' && e.text.trim() && e.text.length <= 800 ? { id: e.id, who: String(e.who || '').slice(0, 60), text: e.text } : null; }
  function recibe(id, p, m) {
    if (!m || m.ep !== ep) return;
    if (m.t === 'hola') { const d = [...frases.values()].filter((e) => e.id > (Number(m.last) || 0)).slice(-60); d.forEach((e) => p.dc.send(JSON.stringify({ t: 'e', ep, e }))); return; }
    if (m.t !== 'e') return; const ahora = Date.now(); p.n = ahora - (p.nt || 0) > 10000 ? (p.nt = ahora, 1) : (p.n || 0) + 1; if (p.n > 120) return cierra(id, p.pc);
    const e = frase(m.e); if (!e || frases.has(e.id) || espera.has(e.id) || espera.size >= MAXF) return;
    espera.set(e.id, e); setTimeout(() => ensena(e), 1500);     // primero se espera al profesor: casi siempre llega por él
  }
  function ensena(e) { if (!espera.has(e.id)) return; if (!V().sordo || !V().sordo()) { setTimeout(() => espera.delete(e.id), 30000); return; } V().prov(e); }
  const tras = () => { if (V().sordo && V().sordo()) [...espera.values()].sort((a, b) => a.id - b.id).forEach((e) => V().prov(e)); };
  setInterval(tras, 2000);

  const M = window.AulaMalla = {
    mid,
    /** Una frase confirmada por el servidor: se guarda y se ofrece a los compañeros. */
    nuevo(e, epoca) { if (epoca && epoca !== ep) { ep = epoca; frases.clear(); espera.clear(); } const f = frase(e); if (!f) return; espera.delete(f.id); frases.set(f.id, f); if (frases.size > MAXF) frases.delete(frases.keys().next().value); const t = JSON.stringify({ t: 'e', ep, e: f }); abiertos().forEach((p) => { if (p.dc.bufferedAmount < 1e5) p.dc.send(t); }); caduco = true; },
    async entrar(elPin) {
      pin = elPin; if (!puede || Date.now() - tEntrar < 10000 || abiertos().length >= 3) return; tEntrar = Date.now();
      const r = await post('entrar', {}); if (!r) return; if (r.epoch && r.epoch !== ep) { ep = r.epoch; frases.clear(); espera.clear(); }
      for (const id of r.vecinos) { if (pares.has(id)) continue; try { const p = nuevoPar(id); canal(id, p, p.pc.createDataChannel('aula')); await p.pc.setLocalDescription(await p.pc.createOffer()); await lista(p.pc); await post('senal', { para: id, tipo: 'oferta', sdp: p.pc.localDescription.sdp }); } catch (e) { cierra(id); } }
    },
    async senal(m) {
      if (!puede) return;
      try {
        if (m.tipo === 'oferta') { if (pares.size >= MAXC || (pares.has(m.de) && mid < m.de)) return; if (pares.has(m.de)) cierra(m.de); const p = nuevoPar(m.de); p.pc.ondatachannel = (e) => canal(m.de, p, e.channel); await p.pc.setRemoteDescription({ type: 'offer', sdp: m.sdp }); await p.pc.setLocalDescription(await p.pc.createAnswer()); await lista(p.pc); await post('senal', { para: m.de, tipo: 'respuesta', sdp: p.pc.localDescription.sdp }); }
        else { const p = pares.get(m.de); if (p && p.pc.signalingState === 'have-local-offer') await p.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }); }
      } catch (e) { cierra(m.de); }
    },
    companeros: () => abiertos().length,
  };

  /* ── buscar sin conexión ── */
  const norm = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  /** Prepara el paquete. Pura, para poder probarla fuera del navegador. */
  const prepara = (p) => ({ ...p, ix: new Map(p.pal.map((w, i) => [w, i])) });
  const VACIAS = new Set('que cual cuales quien quienes como cuando donde cuanto cuantos por para porque del las los una uno unos unas son era eran fue hay con sin sobre entre esta este esto eso esa ese muy mas menos dice dijo dicho explica significa sirve hace tiene tienen'.split(' '));
  function palabras(q, P) { return [...new Set(norm(q).split(/[^a-z0-9ñ]+/).filter((w) => w.length > 2 && !VACIAS.has(w)))].map((w) => { if (P.ix.has(w)) return P.ix.get(w); for (const f of [w.replace(/es$/, ''), w.replace(/s$/, '')]) if (P.ix.has(f)) return P.ix.get(f); if (w.length >= 5) { const r = w.slice(0, Math.max(5, w.length - 2)); for (const [x, i] of P.ix) if (x.startsWith(r) && Math.abs(x.length - w.length) <= 3) return i; } return -1; }).filter((i) => i >= 0); }
  function busca(P, q, k = 5) {
    const ws = palabras(q, P); if (!ws.length) return []; const idf = (i) => Math.log(1 + P.n / ((P.df[i] || 0) + 0.5)), tot = ws.reduce((s, w) => s + idf(w), 0);
    return P.frases.map((f) => { let s = 0, igual = 0; for (const w of ws) { if (f.w.includes(w)) { s += idf(w); igual++; } else if (f.x.includes(w)) s += 0.6 * idf(w); } return { f, p: s / tot - f.w.length * 0.0004, igual }; }).filter((r) => r.p >= 0.3).sort((a, b) => b.p - a.p).slice(0, k);
  }
  /** Una frase que llegó después de bajar el paquete: se añade aquí mismo, solo con sus palabras. */
  function suma(P, e) { if (P.frases.some((f) => f.id === e.id)) return; const w = [...new Set(norm(e.text).split(/[^a-z0-9ñ]+/).filter((x) => x.length > 2 && !VACIAS.has(x)))].map((x) => { const h = palabras(x, P)[0]; if (h !== undefined) return h; P.pal.push(x); P.ix.set(x, P.pal.length - 1); return P.pal.length - 1; }); w.forEach((i) => { P.df[i] = (P.df[i] || 0) + 1; }); P.n++; P.frases.push({ id: e.id, who: e.who, t: e.text, w, x: [] }); }
  M.suma = suma; M.prepara = prepara; M.busca = busca;
  let P = null, caduco = false, t = 0;
  async function baja() { const r = await fetch('/assistant/live/buscador?pin=' + encodeURIComponent(V().pin ? V().pin() : pin), { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); const txt = await r.text(); P = prepara(JSON.parse(txt)); P.kb = Math.round(txt.length / 1024); caduco = false; }
  const el = (tag, o = {}, ...h) => { const n = document.createElement(tag); Object.entries(o).forEach(([k, v]) => { if (k === 'text') n.textContent = v; else if (k === 'on') n.onclick = v; else n.setAttribute(k, v); }); n.append(...h); return n; };
  let red = null; function pinta() { if (red) { const c = abiertos().length; red.hidden = !c; red.textContent = `🤝 ${c}`; red.title = red.ariaLabel = `Conectado directamente con ${c} ${c === 1 ? 'compañero' : 'compañeros'}`; } }
  document.addEventListener('DOMContentLoaded', () => {
    const cab = document.querySelector('header'); if (!cab) return;
    red = el('span', { role: 'img', hidden: '' }); const est = el('p', { role: 'status' }), inp = el('input', { type: 'search', 'aria-label': 'Buscar en la clase', placeholder: '¿Qué se dijo de…?', style: 'font:inherit;flex:1 1 10rem;min-width:0;padding:.4rem .7rem;border:2px solid var(--ac);border-radius:.6rem;background:transparent;color:var(--fg)' }), res = el('ul', { style: 'list-style:none;padding:0;margin:0' });
    const form = el('form', { style: 'display:flex;gap:.5rem;flex-wrap:wrap' }, inp, el('button', { type: 'submit', text: 'Buscar' })), panel = el('section', { hidden: '', 'aria-label': 'Buscar en la clase', style: 'max-width:44rem;margin:0 auto;padding:1rem;border-bottom:2px solid var(--ac)' }, form, est, res);
    const btn = el('button', { type: 'button', text: '🔎', 'aria-label': 'Buscar en la clase', 'aria-expanded': 'false', on: async () => { panel.hidden = !panel.hidden; btn.setAttribute('aria-expanded', String(!panel.hidden)); if (panel.hidden) return; inp.focus(); await pon(); } });
    cab.append(btn, red); cab.after(panel);
    setInterval(() => { if (frases.size && (!P || caduco || !P.completo) && !document.hidden && V().sordo && !V().sordo()) baja().catch(() => {}); }, 120000 + Math.random() * 60000);   // por si luego se corta
    setTimeout(() => { if (frases.size && !P) baja().catch(() => {}); }, 8000 + Math.random() * 8000);
    const pinPide = () => (V().pin ? V().pin() : pin);
    const pon = async () => { if (P && !caduco && P.completo) return; est.textContent = P ? est.textContent : 'Bajando el buscador…'; try { await baja(); est.textContent = `Listo (${P.kb} KB): si se corta la conexión, sigo buscando en tu móvil.`; if (!P.completo && !t) t = setTimeout(() => { t = 0; if (!panel.hidden) pon(); }, 15000); } catch (e) { est.textContent = P ? 'Sin conexión: busco en lo último que bajé.' : 'Ahora no puedo bajar el buscador.'; } };
    const pon2 = (fs, txt) => { res.replaceChildren(...fs.map((f) => el('li', { style: 'margin:.5rem 0' }, el('small', { text: f.who, class: 'who' }), document.createTextNode(f.t)))); est.textContent = txt; };
    form.onsubmit = async (e) => {                              // primero el buscador del ordenador (acierta más); si no contesta, el del móvil
      e.preventDefault(); const q = inp.value.trim(); if (q.length < 2) return; est.textContent = 'Buscando…'; const n = (x) => `${x} ${x === 1 ? 'frase' : 'frases'}`;
      try {
        const r = await fetch('/assistant/live/buscar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: pinPide(), mid, q }), signal: AbortSignal.timeout ? AbortSignal.timeout(4000) : undefined }); if (!r.ok) throw new Error(r.status); const d = await r.json();
        if (!d.seguro && P) { frases.forEach((f) => suma(P, f)); const c = busca(P, q, 3); if (c.length) d.frases = c.map((x) => x.f); }   // el móvil también conoce palabras relacionadas
        pon2(d.frases, !d.frases.length ? 'En lo que llevamos de clase no encuentro nada de eso.' : d.seguro ? n(d.frases.length) + ' de la clase.' : 'No encuentro justo eso. Lo más parecido:'); if (caduco) baja().catch(() => {}); return;
      } catch (x) { /* sin conexión: sigue el móvil */ }
      if (!P) { est.textContent = 'Sin conexión, y todavía no había bajado el buscador.'; return; }
      frases.forEach((f) => suma(P, f)); const r = busca(P, q); pon2(r.map((x) => x.f), !r.length ? 'Buscando solo en tu móvil, no aparece.' : r[0].p >= 0.6 ? n(r.length) + ', buscando solo en tu móvil.' : 'Buscando solo en tu móvil, lo más parecido:');
    };
  });
})();
