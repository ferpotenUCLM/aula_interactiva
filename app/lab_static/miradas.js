/* Spec 061 · mil miradas: tu cara con la cámara de este ordenador. En cada postura no se hace una foto, sino una ráfaga de unas
 * 24 imágenes; el servidor de este equipo (app/lumi_miradas.py) las funde en una sola, con más detalle que cualquiera de ellas.
 * Te guía con voz y sonidos (de perfil no se ve la pantalla) y la propia pantalla te alumbra. Nada se guarda en el disco.
 *   LumiMiradas.captura({ pasos, manda(paso, Blob), aviso(on), F? }) → { hechas: [pasos], motivo } */
(() => {
  'use strict';
  const R = window.LumiRostro, VISTAS = 24, MINIMO = 10, esp = (ms) => new Promise((r) => setTimeout(r, ms));
  const lee = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v === '1'; } catch (e) { return d; } }, pon = (k, v) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch (e) { /* */ } };
  const m2 = (b, k) => ((b[k + 'Left'] || 0) + (b[k + 'Right'] || 0)) / 2, recto = (c) => (Math.abs(c.yaw) > 0.2 ? 'Mira de frente' : '');
  const lado = (a, z) => (c, b, q) => { const y = q.s ? c.yaw * q.s : Math.abs(c.yaw); return y < -0.12 ? 'Hacia el otro lado' : y < a ? 'Gira un poco más' : y > z ? 'Un poco menos' : ''; };
  // cada paso: lo que se lee y se oye, la cabecita de muestra [giro, cabeceo, gesto] y qué falta para que valga.
  // `q.f` empieza en 1 y baja con los segundos: quien no pueda abrir más la boca o subir más las cejas llega igual
  const P = {
    frente: ['Mira a la cámara con la cara tranquila', 'Boca cerrada y ojos abiertos.', [0, 0], (c, b) => (Math.abs(c.yaw) > 0.16 ? 'Mira de frente' : (b.jawOpen || 0) > 0.12 ? 'Cierra la boca' : '')],
    tres1: ['Gira un poco la cabeza hacia tu izquierda', 'Que se te sigan viendo los dos ojos.', [0.5, 0], lado(0.26, 0.72)],
    perfil1: ['Sigue girando, casi de perfil', 'Aunque no veas la pantalla: yo te aviso.', [1.05, 0], lado(0.72, 1.5)],
    tres2: ['Ahora un poco hacia tu derecha', 'Que se te sigan viendo los dos ojos.', [-0.5, 0], lado(0.26, 0.72)],
    perfil2: ['Sigue girando, casi de perfil', 'Aunque no veas la pantalla: yo te aviso.', [-1.05, 0], lado(0.72, 1.5)],
    arriba: ['De frente, levanta un poco la barbilla', '', [0, 0.4], (c) => recto(c) || (c.pitch < 0.1 ? 'Un poco más arriba' : c.pitch > 0.6 ? 'Un poco menos' : '')],
    abajo: ['De frente, baja un poco la barbilla', 'Mira a la cámara con los ojos.', [0, -0.4], (c) => recto(c) || (c.pitch > -0.1 ? 'Un poco más abajo' : c.pitch < -0.6 ? 'Un poco menos' : '')],
    sonrisa: ['Sonríe con la boca cerrada', 'De las que arrugan los ojos.', [0, 0, 'sonrisa'], (c, b, q) => recto(c) || (m2(b, 'mouthSmile') < 0.42 * q.f ? 'Sonríe más' : (b.jawOpen || 0) > 0.2 ? 'Sin abrir la boca' : '')],
    dientes: ['Enseña los dientes', 'Dientes juntos y labios bien separados.', [0, 0, 'dientes'], (c, b, q) => recto(c) || (q.sep < 0.03 * q.f ? 'Separa más los labios' : (b.jawOpen || 0) > 0.4 ? 'Junta los dientes' : '')],
    abre: ['Abre bien la boca', 'Como en el dentista.', [0, 0, 'abre'], (c, b, q) => recto(c) || ((b.jawOpen || 0) < 0.4 * q.f && q.sep < 0.2 * q.f ? 'Ábrela más' : '')],
    beso: ['Pon morritos', 'Como diciendo «uuu».', [0, 0, 'beso'], (c, b, q) => recto(c) || ((b.mouthPucker || 0) < 0.5 * q.f ? 'Más morritos' : '')],
    cejas: ['Sube las cejas', 'Cara de sorpresa, sin abrir la boca.', [0, 0, 'cejas'], (c, b, q) => recto(c) || ((b.browInnerUp || 0) < 0.42 * q.f ? 'Súbelas más' : '')],
    cierra: ['Cierra los ojos hasta que suene', 'Sin apretar.', [0, 0, 'cierra'], (c, b, q) => recto(c) || (Math.min(b.eyeBlinkLeft || 0, b.eyeBlinkRight || 0) < 0.45 * Math.max(0.6, q.f) ? 'Cierra los ojos' : '')],
    prueba1: ['Abre los ojos. Una como a ti te guste', 'No se usa para el avatar: es para comprobar si se te parece.', [0.12, 0, 'sonrisa'], (c) => (Math.abs(c.yaw) > 0.5 ? 'Casi de frente' : '')],
    prueba2: ['Y la última, algo girada', 'También es solo para comprobarlo.', [-0.3, 0.1], (c) => (Math.abs(c.yaw) > 0.7 ? 'Menos girada' : Math.abs(c.yaw) < 0.1 ? 'Gira un poquito' : '')],
  };
  const ORDEN = ['frente', 'tres1', 'perfil1', 'tres2', 'perfil2', 'arriba', 'abajo', 'sonrisa', 'dientes', 'abre', 'beso', 'cejas', 'cierra', 'prueba1', 'prueba2'];

  /* ── sonido y voz ── */
  let ctx = null; const tono = (f, v = 0.1, d = 0.2) => { try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(ctx.destination); o.start(); o.stop(t + d + 0.02); } catch (e) { /* */ } };
  const voz = (() => {
    const m = new Map(); let au = null, n = 0; const trae = (t) => { if (!m.has(t)) m.set(t, fetch('/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: t, voice: 'es-ES-ElviraNeural', rate: '+0%' }) }).then((r) => (r.ok ? r.blob() : null)).then((b) => (b ? URL.createObjectURL(b) : null)).catch(() => null)); return m.get(t); };
    const calla = () => { n++; if (au) au.pause(); au = null; try { speechSynthesis.cancel(); } catch (e) { /* */ } };
    return { calla, trae, async di(t) { calla(); const yo = n, u = await Promise.race([trae(t), esp(900).then(() => null)]); if (yo !== n) return; if (u) { au = new Audio(u); if (await au.play().then(() => 1, () => 0)) return; } if (yo === n) try { const s = new SpeechSynthesisUtterance(t); s.lang = 'es-ES'; speechSynthesis.speak(s); } catch (e) { /* sin voz: queda el texto */ } }, fin() { calla(); for (const p of m.values()) p.then((u) => u && URL.revokeObjectURL(u)); m.clear(); } };
  })();

  /* ── la cabecita que enseña la postura ── */
  function cabecita([y, p, g]) {
    const x = Math.sin(y) * 30, v = -Math.sin(p) * 26, e = Math.max(0.25, Math.cos(y)), ojo = (d) => { const X = 60 + x + d * 15 * e; return g === 'cierra' ? `<path d="M${X - 6} ${58 + v}q6 5 12 0" fill="none"/>` : `<circle cx="${X}" cy="${57 + v}" r="3.6" fill="currentColor"/>`; }, ce = g === 'cejas' ? 40 : 46, bx = 60 + x * 1.05, by = 84 + v;
    const boca = { sonrisa: `<path d="M${bx - 14 * e} ${by - 3}q${14 * e} 13 ${28 * e} 0" fill="none"/>`, dientes: `<path d="M${bx - 14 * e} ${by - 4}h${28 * e}q-${2 * e} 13-${14 * e} 13t-${14 * e}-13z" fill="#fff"/>`, abre: `<ellipse cx="${bx}" cy="${by + 3}" rx="${9 * e}" ry="12" fill="#7a2b36"/>`, beso: `<circle cx="${bx}" cy="${by}" r="4.5" fill="#c4596b"/>` }[g] || `<path d="M${bx - 10 * e} ${by}h${20 * e}" fill="none"/>`;
    return `<svg viewBox="0 0 120 120" aria-hidden="true" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="60" cy="60" rx="40" ry="48" fill="#f2c9a5"/><path d="M${60 - Math.sin(y) * 34} 60q${y > 0 ? -9 : 9} 2 0 14" fill="none" opacity="${Math.min(1, Math.abs(y))}"/>${ojo(-1)}${ojo(1)}<path d="M${60 + x - 21 * e} ${ce + v}h${12 * e}M${60 + x + 9 * e} ${ce + v}h${12 * e}M${60 + x} ${62 + v}q${5 + x * 0.25} 9-1 11" fill="none"/>${boca}</svg>`;
  }

  const CSS = `#mir{position:fixed;inset:0;z-index:60;display:grid;justify-items:center;align-content:start;gap:.5rem;padding:.6rem 1rem 1rem;overflow:auto;background:#0c101c;color:#fff;transition:background .9s,color .9s}#mir.luz{background:#fffaf2;color:#1b1a22}#mir .cv{position:relative;width:min(44vh,82vw,30rem);aspect-ratio:1;margin:1.6rem 0 .8rem}#mir .cv canvas{width:100%;height:100%;border-radius:50%;display:block}#mir .cv svg{position:absolute;inset:-7%;width:114%;height:114%;overflow:visible}#mir .cv svg path{fill:#8b8aa055;transition:fill .15s,transform .25s;transform-box:fill-box;transform-origin:center}#mir .cv svg path.on{fill:#f0a020;transform:scale(1.5)}#mir h2{margin:.7rem 0 0;font-size:clamp(1.3rem,3.4vw,1.9rem);text-align:center}#mir .hint{min-height:1.6em;margin:0;font-size:1.1rem;text-align:center}#mir .fila{display:flex;gap:1rem;align-items:center;justify-content:center;flex-wrap:wrap}#mir .mu{width:5.5rem;height:5.5rem;color:#3a2a22}#mir ol{display:flex;gap:.3rem;list-style:none;padding:0;margin:.2rem 0;flex-wrap:wrap;justify-content:center}#mir li{width:.8rem;height:.8rem;border-radius:50%;background:#8b8aa055}#mir li.ya{background:#2e9d63}#mir li.va{outline:2px solid currentColor;outline-offset:2px}#mir label{display:flex;gap:.4rem;align-items:center;min-height:2.75rem}#mir .cam{font-size:.95rem;font-weight:600}@media (prefers-reduced-motion:reduce){#mir,#mir .cv svg path{transition:none}}`;
  const h = (t, p = {}, ...c) => { const e = document.createElement(t); for (const [k, v] of Object.entries(p)) { if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e[k] = v; else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v); } e.append(...c.filter(Boolean)); return e; };

  /** [largo][{"n": bytes}][puntos][imágenes], como lo espera POST …/rafaga */
  function paquete(fs, js) { const c = new TextEncoder().encode(JSON.stringify({ n: js.map((j) => j.size) })), l = new Uint8Array(4); new DataView(l.buffer).setUint32(0, c.length, true); return new Blob([l, c, ...fs.map((f) => f.m), ...js]); }

  async function captura({ pasos, manda, aviso, F = null }) {
    let vivo = true, salta = false, ahora = null, motivo = '', acabando = false; const q = { s: 0, sep: 0, y0: F ? F.yaw : null, p0: F ? F.pitch : 0 }, hechas = [], L = ORDEN.filter((k) => pasos.includes(k)), foco = document.activeElement;
    const est = h('style', { text: CSS }), cv = h('canvas', { width: 480, height: 480, 'aria-hidden': 'true' }), x = cv.getContext('2d'), corona = h('div', { class: 'cv' }, cv), tit = h('h2', { id: 'mirt' }), sub = h('p', { class: 'hint' }), hint = h('p', { class: 'hint', role: 'status' }), mu = h('div', { class: 'mu' }), ol = h('ol', { 'aria-hidden': 'true' }), cam0 = h('span', { class: 'cam', text: '● Preparando la cámara' });
    // una estrella por cada mirada
    corona.insertAdjacentHTML('beforeend', `<svg viewBox="-57 -57 114 114" aria-hidden="true">${Array.from({ length: VISTAS }, (_, i) => { const a = i / VISTAS * Math.PI * 2 - Math.PI / 2; return `<path d="M${(Math.cos(a) * 53.5).toFixed(2)} ${(Math.sin(a) * 53.5 - 2.4).toFixed(2)}l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7z"/>`; }).join('')}</svg>`); const ani = corona.lastElementChild; L.forEach(() => ol.append(h('li')));
    const marca = (k, t, d, f) => { const i = h('input', { type: 'checkbox' }); i.checked = lee(k, d); i.onchange = () => { pon(k, i.checked); f(i.checked); }; f(i.checked); return h('label', {}, i, t); }; let conVoz = true;
    const caja = h('div', { id: 'mir', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'mirt' }, cam0, corona, tit, h('div', { class: 'fila' }, mu, h('div', {}, sub, hint)), ol, h('div', { class: 'fila' }, h('button', { type: 'button', text: 'Saltar este paso', onclick: () => { salta = true; } }), h('button', { type: 'button', text: 'Dejarlo', onclick: () => corta('Escaneo cancelado.') })));
    caja.append(h('div', { class: 'fila' }, marca('lumi.miradas.luz', '💡 La pantalla te alumbra', true, (v) => caja.classList.toggle('luz', v)), marca('lumi.miradas.voz', '🔊 Guiarme con la voz', true, (v) => { conVoz = v; if (!v) voz.calla(); })), est);
    const corta = (t) => { if (!vivo) return; vivo = false; motivo = t; };
    const tecla = (e) => { if (e.key === 'Escape') { e.preventDefault(); corta('Escaneo cancelado.'); } else if (e.key === 'Tab') { const f = [...caja.querySelectorAll('button,input')], i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } } };
    const cam = window.LumiEspejo.crear({ tareas: ['cara'], malla: true, foto: true, ancho: 1920, alEstado: (on, t, prep) => { aviso(on); cam0.textContent = on ? '● Cámara encendida: las imágenes no salen de este ordenador' : t; if (!on && !prep && !acabando) corta(t); }, alResultado: (r) => { if (ahora) ahora(r); } }); let cen = 0.5;
    /** Lo que ve la cámara, como en un espejo y con la cara centrada. */
    function ve() { const f = cam.video(); if (f && f.videoWidth) { const W = f.videoWidth, H = f.videoHeight, l = Math.min(W, H), cx = Math.max(l / 2, Math.min(W - l / 2, cen * W)); x.save(); x.translate(480, 0); x.scale(-1, 1); x.drawImage(f, cx - l / 2, (H - l) / 2, l, l, 0, 0, 480, 480); x.restore(); } if (vivo) requestAnimationFrame(ve); }
    /** Un paso: espera a que la postura valga y junta sus imágenes. */
    const paso = (k) => new Promise((acaba) => {
      const [, , , vale] = P[k], fs = [], js = []; let bien = 0, ya = 0, t0 = 0, u = null, dicho = '', td = performance.now(), n0 = -1; const ini = td, di = (t) => { if (t !== dicho) { dicho = t; hint.textContent = t; td = performance.now(); } else if (t && conVoz && performance.now() - td > 5000) { td = performance.now(); voz.di(t); } };
      const luces = (n) => { if (n === n0) return; n0 = n; [...ani.children].forEach((e, i) => e.setAttribute('class', i < n ? 'on' : '')); if (n && n % 6 === 0) tono(420 + n * 18, 0.035, 0.1); }; luces(0);
      const fin = (v) => { ahora = null; clearInterval(rel); acaba(v); }, rel = setInterval(() => { if (!vivo || salta) fin(null); else if (ya >= MINIMO && performance.now() - t0 > 6500) cierra(); }, 120), cierra = async () => { ahora = null; clearInterval(rel); const b = (await Promise.all(js)), o = b.map((j, i) => (j ? i : -1)).filter((i) => i >= 0); acaba(o.length ? paquete(o.map((i) => fs[i]), o.map((i) => b[i])) : null); };
      ahora = (r) => {
        if (!r.cara || !r.cara.m) { bien = 0; return di(/^perfil/.test(k) ? 'Un poco menos girada' : 'No te veo la cara'); }
        const f = cam.foto(), W = f.width, H = f.height, m = r.cara.m, b = r.cara.b, c = R.canoniza(m, W, H), g = { yaw: c.yaw - (q.y0 || 0), pitch: c.pitch - q.p0 }, tam = c.s / Math.min(W, H); cen += (m[3] - cen) * 0.1; q.sep = Math.hypot((m[39] - m[42]) * W, (m[40] - m[43]) * H) / c.s; let mx = 0, mn = 1, my = 0; for (let i = 0; i < 478; i++) { mx = Math.max(mx, m[i * 3]); mn = Math.min(mn, m[i * 3]); my = Math.max(my, m[i * 3 + 1]); }
        q.f = 1 - Math.max(0, Math.min(1, (performance.now() - ini - 6000) / 6000)); let t = tam < 0.3 ? 'Acércate un poco a la cámara' : tam > 0.74 ? 'Aléjate un poco' : mn < 0.03 || mx > 0.97 || my > 0.985 ? 'Céntrate: que se te vea la cara entera' : r.luz && r.luz.m < 0.06 ? 'Hay muy poca luz: enciende una lámpara delante de ti' : vale(g, b, q); if (!t && k !== 'cierra' && Math.min(b.eyeBlinkLeft || 0, b.eyeBlinkRight || 0) > 0.55 && !/^perfil|abajo/.test(k)) t = 'Abre los ojos';
        const quieta = u && Math.hypot(c.yaw - u.yaw, c.pitch - u.pitch) < 0.05; u = c; if (t) { bien = Math.max(0, bien - 1); return di(t); } if (!quieta) return di(''); if (++bien < 4) return di('Así, un momento'); if (!ya) t0 = performance.now(); di('Así. No hace falta que te quedes de piedra');
        fs.push({ m: m.slice(), yaw: c.yaw, pitch: c.pitch }); js.push(new Promise((r2) => f.toBlob(r2, 'image/jpeg', 0.95))); luces(++ya);
        if (k === 'frente' && ya === VISTAS) { const md = (z) => fs.map((e) => e[z]).sort((a, d) => a - d)[VISTAS >> 1]; q.y0 = md('yaw'); q.p0 = md('pitch'); } if (/^tres|^perfil/.test(k)) q.s = Math.sign(g.yaw) || 1; if (ya >= VISTAS) cierra();
      };
    });
    const resto = [...document.body.children]; document.body.append(caja); resto.forEach((e) => { e.inert = true; }); document.addEventListener('keydown', tecla, true); caja.querySelectorAll('button')[1].focus(); tit.textContent = 'Preparando…'; let cola = Promise.resolve(), pend = 0; const usados = new Set();
    try {
      voz.trae(P[L[0]][0]); if (!await cam.encender()) { vivo = false; motivo = motivo || 'No he podido encender la cámara.'; } else ve();
      for (let i = 0; i < L.length && vivo; i++) {
        const k = L[i], [t, s, c] = P[k]; if (F && /^(tres|perfil)/.test(k)) q.s = k.endsWith('1') ? 1 : -1; else if (k === 'tres1') q.s = 0; else if (k === 'tres2') q.s = -q.s0 || 0; salta = false; tit.textContent = t; sub.textContent = s; hint.textContent = ''; mu.innerHTML = cabecita(c); [...ol.children].forEach((e, j) => { e.className = j < i ? 'ya' : j === i ? 'va' : ''; }); tono(520, 0.07); if (L[i + 1]) voz.trae(P[L[i + 1]][0]); if (conVoz) voz.di(t);
        const b = await paso(k); if (!b) continue; tono(880, 0.12); let n = k; if (/^(tres|perfil)/.test(k)) { if (!q.s0) q.s0 = q.s; n = k.slice(0, -1) + (q.s > 0 ? 1 : 2); if (usados.has(n)) n = k; } usados.add(n); hechas.push(n);
        while (pend > 2 && vivo) await esp(100); pend++; cola = cola.then(() => (vivo ? manda(n, b) : null)).catch((e) => corta(e.message)).finally(() => { pend--; });
      }
      acabando = vivo; cam.apagar('Cámara apagada.'); if (vivo && hechas.length) { tit.textContent = 'Ya está: puedes relajarte'; sub.textContent = hint.textContent = ''; if (conVoz) { voz.di('Ya está. Puedes relajarte.'); await esp(1300); } } await cola;
    } finally { vivo = false; acabando = true; cam.apagar(); document.removeEventListener('keydown', tecla, true); resto.forEach((e) => { e.inert = false; }); caja.remove(); setTimeout(voz.fin, 1500); if (foco && foco.focus) foco.focus(); }
    return { hechas, motivo };
  }
  window.LumiMiradas = { captura, ORDEN, PASOS: P, paquete };
})();
