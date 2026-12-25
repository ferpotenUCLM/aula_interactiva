/* Spec 060 · ¿se te parece? Pone el avatar en la misma postura que una foto que NO se usó para hacerlo y compara. Lo dice un
 * programa que reconoce caras y, mejor todavía, tus amigos: el juego «¿Foto o avatar?». */
(() => {
  'use strict';
  const R = window.LumiRostro, A = 400, B = 480, lim = (x) => Math.max(0, Math.min(1, x)), DE = { prueba1: 1, prueba2: 1, sonrisa: 0, tres1: 0, tres2: 0 };
  const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  /** Mismo fondo, mismo encuadre y mismo óvalo para los dos: solo se compara la cabeza. */
  function marco(pon) { const c = lienzo(A, B), x = c.getContext('2d'); pon(x); x.globalCompositeOperation = 'destination-in'; x.save(); x.translate(A / 2, B * 0.47); x.scale(1, 1.2); const g = x.createRadialGradient(0, 0, A * 0.4, 0, 0, A * 0.47); g.addColorStop(0, '#000'); g.addColorStop(1, '#0000'); x.fillStyle = g; x.fillRect(-A, -B, A * 2, B * 2); x.restore(); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#7d8798'; x.fillRect(0, 0, A, B); return c.toDataURL('image/jpeg', 0.9); }
  async function pares(e, T, abre) {
    const F = T.frente, out = []; if (!F || !F.c) return out; const cv = lienzo(2, 2); cv.style.cssText = `position:fixed;left:-3000px;top:0;width:${B * 1.5}px;height:${B * 1.5}px`; document.body.append(cv); const r = R.crear(cv, e, { cursor: false, dist: e.dist, centra: true }), L = B * 1.5, ca = e.cal || {}, m = (b, k) => ((b[k + 'Left'] || 0) + (b[k + 'Right'] || 0)) / 2;
    try {
      for (const [k, nueva] of Object.entries(DE)) {
        const f = T[k]; if (!f || !f.m || !f.nota || f.nota[0] === 'mal') continue; const c = R.postura(e, f.m, f.W, f.H), b = f.b || {}, n = (q, v) => { const a = ca[q] || [0, 0.6]; return lim((v - a[0]) / Math.max(0.2, a[1] - a[0])); }, img = await abre(f.blob, f.espejo), z = B * 0.46 / c.s;
        r.fija({ abre: n('abre', b.jawOpen || 0), sonrisa: n('sonrisa', m(b, 'mouthSmile')), beso: n('beso', b.mouthPucker || 0), cejas: n('cejas', b.browInnerUp || 0), ojoI: n('cierra', Math.min(b.eyeBlinkRight || 0, b.eyeBlinkLeft || 0)), ojoD: n('cierra', Math.min(b.eyeBlinkRight || 0, b.eyeBlinkLeft || 0)), yaw: c.yaw, pitch: c.pitch, roll: c.roll, gx: 0, gy: 0 }); r.pinta(performance.now(), 9);
        const q = B * 0.46 / (L * 1.08 / 2), av = marco((x) => { x.imageSmoothingQuality = 'high'; x.drawImage(cv, A / 2 - L * q / 2, B * 0.47 - L * q / 2, L * q, L * q); });
        const sil = f.sil && (() => { const s = lienzo(f.sil.w, f.sil.h), y = s.getContext('2d'), d = y.createImageData(f.sil.w, f.sil.h); for (let i = 0; i < f.sil.d.length; i++) d.data[i * 4 + 3] = f.sil.d[i]; y.putImageData(d, 0, 0); return s; })();
        const fo = marco((x) => { const X = A / 2 - c.x * z, Y = B * 0.47 - c.y * z; x.imageSmoothingQuality = 'high'; x.drawImage(img, X, Y, f.W * z, f.H * z); if (sil) { x.globalCompositeOperation = 'destination-in'; x.drawImage(sil, X, Y, f.W * z, f.H * z); x.globalCompositeOperation = 'source-over'; } }); img.width = img.height = 1; out.push({ k, nueva: !!nueva, foto: fo, avatar: av });
      }
    } finally { r.fin(); cv.remove(); } return out;
  }
  /** La opinión de la máquina. Solo con las fotos de prueba, que el avatar no ha visto nunca. */
  async function mide(ps) {
    const n = ps.filter((p) => p.nueva); if (!n.length) return ''; let r = null; try { r = await fetch('/assistant/lab/parecido', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pares: n.map((p) => ({ foto: p.foto, camara: p.avatar })) }) }).then((q) => (q.ok ? q.json() : null)); } catch (e) { /* */ } if (!r || !r.hay) return '';
    const med = (l) => l.reduce((a, b) => a + b, 0) / l.length, s = (x) => x.toFixed(2).replace('.', ','), a = med(r.avatar); return `Un programa que reconoce caras le da a tu avatar un ${s(a)} de parecido contigo${r.fotos.length ? `; a dos fotos tuyas entre sí, un ${s(med(r.fotos))}` : ''}. A partir de ${s(r.minimo)} cree que es la misma persona${a < r.minimo ? ', así que esta vez no lo ha reconocido: prueba con más luz y todas las fotos' : ''}.`;
  }
  const h = (t, p = {}, ...c) => { const e = document.createElement(t); for (const [k, v] of Object.entries(p)) { if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e[k] = v; else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v); } e.append(...c.filter(Boolean)); return e; };
  function juego(caja, ps) {
    let tot = 0, bien = 0, gente = 0; const ini = () => { const b = h('button', { type: 'button', class: 'pri', text: gente ? 'Que juegue otra persona' : 'Jugar', onclick: juega }); return b; };
    const portada = () => caja.replaceChildren(h('h2', { text: '¿Foto o avatar?' }), h('p', { class: 'sub', text: 'Michi jura que distingue el reflejo de la persona. Ya ha fallado cuatro veces, pero dice que era la luz. Pásale el ordenador a alguien que te conozca y a ver.' }), h('div', { class: 'row' }, ini()));
    function juega() {
      const L = ps.flatMap((p, i) => [{ i, av: false, s: p.foto }, { i, av: true, s: p.avatar }]); for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } let n = 0, ac = 0; const fallos = new Set();
      const ronda = () => { if (n === L.length) return final(); const q = L[n], di = (av) => { if (av === q.av) ac++; else fallos.add(q.s); n++; ronda(); }, im = h('img', { src: q.s, alt: 'Una cara: puede ser una foto o el avatar', width: A, height: B, style: 'max-width:100%;height:auto;border-radius:.8rem;display:block;margin:auto' }), b1 = h('button', { type: 'button', text: '📷 Es una foto', onclick: () => di(false) }); caja.replaceChildren(h('h2', { text: `¿Foto o avatar? · ${n + 1} de ${L.length}` }), im, h('div', { class: 'row', style: 'justify-content:center;margin-top:.7rem' }, b1, h('button', { type: 'button', text: '🪞 Es el avatar', onclick: () => di(true) }))); b1.focus(); };
      const final = () => { gente++; tot += L.length; bien += ac; const az = L.length / 2, b = ini(); caja.replaceChildren(h('h2', { text: '¿Foto o avatar?' }), h('p', { role: 'status', text: `Has acertado ${ac} de ${L.length}. Contestando al azar se aciertan ${az}. ${ac <= az + 1 ? 'El reflejo te ha engañado: Michi se siente mucho mejor.' : ac >= L.length - 1 ? 'No se te escapa nada. El reflejo toma nota.' : 'Has dudado más de una vez.'}` }), gente > 1 ? h('p', { text: `Entre ${gente} personas: ${bien} de ${tot} (${Math.round(bien / tot * 100)} %).` }) : '', h('div', { class: 'pares' }, ...ps.map((p) => h('figure', {}, h('img', { src: p.foto, alt: 'La foto', width: 120 }), h('img', { src: p.avatar, alt: 'El avatar', width: 120 }), h('figcaption', { class: 'meta', text: `Foto · avatar${p.nueva ? ' (no la había visto nunca)' : ''}${fallos.has(p.foto) || fallos.has(p.avatar) ? ' · aquí has picado' : ''}` })))), h('div', { class: 'row' }, b)); b.focus(); };
      ronda();
    }
    portada();
  }
  window.LumiFotoAvatar = { pares, mide, juego };
})();
