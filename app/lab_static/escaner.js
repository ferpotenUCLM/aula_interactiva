/* Spec 060 · el escaneo con el móvil, visto desde el ordenador: enseña el código, mira cada foto que llega (cara, postura,
 * nitidez y que seas tú), le contesta al móvil y, con todas, manda montar la cara.
 *   LumiEscaner.crear({ caja, di, aviso, alAcabar(bytes, tomas) }).empieza()
 * Spec 061: con `empieza({ camara: true })` no hay móvil: las fotos salen de la cámara de este ordenador, fundidas (miradas.js). */
(() => {
  'use strict';
  const R = window.LumiRostro, N = 478, API = '/assistant/lab/escaner', esp = (ms) => new Promise((r) => setTimeout(r, ms));
  const h = (t, p = {}, ...c) => { const e = document.createElement(t); for (const [k, v] of Object.entries(p)) { if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e[k] = v; else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v); } e.append(...c.filter(Boolean)); return e; };
  const lienzo = (w, alt) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(alt)); return c; };
  const pide = async (u, o) => { const r = await fetch(API + u, { cache: 'no-store', ...o }); if (!r.ok) { const j = await r.json().catch(() => ({})), e = new Error(typeof j.detail === 'string' ? j.detail : 'Algo ha fallado.'); e.n = r.status; throw e; } return r; }, manda = (u, d) => pide(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
  const NOM = { frente: 'De frente', tres1: 'Girada a la izquierda', tres2: 'Girada a la derecha', perfil1: 'Perfil izquierdo', perfil2: 'Perfil derecho', arriba: 'Barbilla arriba', abajo: 'Barbilla abajo', sonrisa: 'Sonrisa', dientes: 'Dientes', abre: 'Boca abierta', beso: 'Morritos', cejas: 'Cejas', cierra: 'Ojos cerrados', prueba1: 'Prueba 1', prueba2: 'Prueba 2' };

  /** Los ojos del ordenador: el mismo hilo de visión de siempre, pero mirando fotos sueltas. */
  function vista() {
    const w = new Worker('/juegos/vision.js', { type: 'module' }), pide1 = (m, tr) => new Promise((ok, mal) => { const t = setTimeout(() => mal(new Error('La visión no contesta.')), 45000); w.onmessage = (e) => { clearTimeout(t); ok(e.data); }; w.onerror = () => { clearTimeout(t); mal(new Error('La visión no ha arrancado.')); }; w.postMessage(m, tr || []); }); let ar = null;
    return { async prepara() { const l = await pide1({ t: 'init', tareas: ['cara', 'segmento'], malla: true, fotos: true }); if (l.t !== 'listo') throw new Error('La visión no ha arrancado.'); ar = l.aristas; }, async ve(c) { const b = await createImageBitmap(c); return pide1({ t: 'frame', bmp: b, ts: performance.now() }, [b]); }, aristas: () => ar, fin: () => w.terminate() };
  }
  /** Puntos finos: la foto se mira nueve veces, cada una un poco girada y encuadrada de otra forma, y se queda la mediana. */
  async function finos(cv, ve, K = 9) {
    const W = cv.width, H = cv.height, L = [], e = Math.min(1, 1280 / Math.max(W, H)), w = Math.round(W * e), alt = Math.round(H * e); let b = null, sil = null;
    for (let k = 0; k < K; k++) {
      const a = k ? ((k * 37 % 13) / 13 - 0.5) * 0.22 : 0, s = k ? 1 + ((k * 53 % 11) / 11 - 0.5) * 0.16 : 1, dx = k ? ((k * 29 % 7) / 7 - 0.5) * 0.06 : 0, dy = k ? ((k * 17 % 5) / 5 - 0.5) * 0.05 : 0, c = lienzo(w, alt), x = c.getContext('2d');
      x.fillStyle = '#888'; x.fillRect(0, 0, w, alt); x.translate(w / 2 + dx * w, alt / 2 + dy * alt); x.rotate(a); x.scale(s, s); x.drawImage(cv, -w / 2, -alt / 2, w, alt); const r = await ve(c); if (!r || !r.cara || !r.cara.m) { if (k > 2 && !L.length) return null; continue; }
      if (!b) { b = r.cara.b; } if (!k) sil = r.silueta; const m = r.cara.m, o = new Float32Array(N * 3), ca = Math.cos(a), sa = Math.sin(a); for (let i = 0; i < N; i++) { const px = m[i * 3] * w - w / 2 - dx * w, py = m[i * 3 + 1] * alt - alt / 2 - dy * alt; o[i * 3] = (ca * px + sa * py) / s / w + 0.5; o[i * 3 + 1] = (ca * py - sa * px) / s / alt + 0.5; o[i * 3 + 2] = m[i * 3 + 2] / s; } L.push(o);
    }
    if (L.length < 3) return null; const m = new Float32Array(N * 3), v = new Float64Array(L.length); for (let i = 0; i < N * 3; i++) { for (let j = 0; j < L.length; j++) v[j] = L[j][i]; v.sort(); const n = v.length; m[i] = n % 2 ? v[n >> 1] : (v[n / 2 - 1] + v[n / 2]) / 2; } return { m, b, sil };
  }
  async function abreFoto(blob, espejo) { const b = await createImageBitmap(blob), c = lienzo(b.width, b.height), x = c.getContext('2d'); if (espejo) { x.translate(c.width, 0); x.scale(-1, 1); } x.drawImage(b, 0, 0); b.close(); return c; }
  const png = (s) => { if (!s) return ''; const c = lienzo(s.w, s.h), x = c.getContext('2d'), d = x.createImageData(s.w, s.h); for (let i = 0; i < s.d.length; i++) { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = s.d[i]; d.data[i * 4 + 3] = 255; } x.putImageData(d, 0, 0); return c.toDataURL('image/png'); };
  /** La cabeza recortada, para comparar caras. */
  const cabeza = (cv, m, t = 480) => { const c = R.canoniza(m, cv.width, cv.height), l = c.s * 2.1, d = lienzo(t, t), x = d.getContext('2d'); x.fillStyle = '#888'; x.fillRect(0, 0, t, t); x.drawImage(cv, c.c[0] - l / 2, -c.c[1] - l * 0.52, l, l, 0, 0, t, t); return d.toDataURL('image/jpeg', 0.92); };
  /** Luz y nitidez, siempre con la cara al mismo tamaño para que los números signifiquen lo mismo en cualquier móvil. */
  function calidad(cv, m) {
    const c = R.canoniza(m, cv.width, cv.height), T = 320, d = lienzo(T, T), x = d.getContext('2d', { willReadFrequently: true }), l = c.s * 0.8; x.drawImage(cv, c.c[0] - l / 2, -c.c[1] - l / 2, l, l, 0, 0, T, T); const p = x.getImageData(0, 0, T, T).data, g = new Float32Array(T * T); let me = 0; for (let i = 0; i < g.length; i++) { g[i] = p[i * 4] * 0.3 + p[i * 4 + 1] * 0.59 + p[i * 4 + 2] * 0.11; me += g[i] / g.length; }
    let lap = 0, gr = 0, va = 0; for (const v of g) va += (v - me) ** 2; for (let y = 1; y < T - 1; y++) for (let k = y * T + 1; k < y * T + T - 1; k++) { lap += (4 * g[k] - g[k - 1] - g[k + 1] - g[k - T] - g[k + T]) ** 2; gr += (g[k + 1] - g[k - 1]) ** 2 + (g[k + T] - g[k - T]) ** 2; } return { luz: me, nitida: gr ? lap / gr : 0, borde: va ? gr / va : 0 };
  }
  const BORROSA = 0.1, PLANA = 0.015;
  /** ¿Vale esta foto para este paso? → [nota, texto] */
  function juzga(k, f, F, T) {
    if (!f.m) return ['mal', k.startsWith('perfil') ? 'No encuentro la cara: gira un poco menos.' : 'No encuentro la cara. Que se vea entera y con luz.'];
    const c = R.canoniza(f.m, f.W, f.H), b = f.b || {}, g = (q) => b[q] || 0, m = (q) => (g(q + 'Left') + g(q + 'Right')) / 2, b1 = (F && F.b) || {}, yaw = c.yaw - (F ? F.c.yaw : 0), pit = c.pitch - (F ? F.c.pitch : 0), a = Math.abs(yaw), sep = Math.hypot((f.m[39] - f.m[42]) * f.W, (f.m[40] - f.m[43]) * f.H) / c.s; f.c = c; f.yaw = yaw;
    let fuera = 0; for (let i = 0; i < N; i++) if (f.m[i * 3] < 0 || f.m[i * 3] > 1 || f.m[i * 3 + 1] < 0 || f.m[i * 3 + 1] > 1) fuera++; if (fuera > 4) return ['mal', 'La cara sale cortada: aléjate un poco.']; if (c.s / Math.min(f.W, f.H) < 0.2 || c.s < 260) return ['mal', 'La cara sale pequeña: acércate.'];
    if (f.q.luz < 38) return ['mal', 'Está muy oscura. Ponte frente a una ventana.'];
    if (k === 'frente') { if (Math.abs(c.yaw) > 0.24 || Math.abs(c.pitch) > 0.55) return ['mal', 'Esta tiene que ser de frente.']; if (g('jawOpen') > 0.14) return ['mal', 'Con la boca cerrada, por favor.']; if (m('eyeBlink') > 0.55) return ['mal', 'Se te han cerrado los ojos.']; }
    if (/^tres/.test(k)) { if (a < 0.16) return ['mal', 'Gira un poco más la cabeza.']; if (a > 0.95) return ['mal', 'Demasiado girada: tienen que verse los dos ojos.']; }
    if (/^perfil/.test(k)) { if (a < 0.4) return ['mal', 'Gira bastante más: casi de perfil.']; } if (/[12]$/.test(k) && !k.startsWith('prueba')) { const o = T[k.slice(0, -1) + (k.endsWith('1') ? 2 : 1)]; if (o && o.m && Math.sign(o.yaw) === Math.sign(yaw)) return ['mal', 'Sale hacia el mismo lado que la otra. Gira hacia el lado contrario.']; }
    if (k === 'arriba' && pit < 0.05) return ['mal', 'Levanta un poco más la barbilla.']; if (k === 'abajo' && pit > -0.05) return ['mal', 'Baja un poco más la barbilla.'];
    if (f.q.nitida < BORROSA || f.q.borde < PLANA) return ['duda', 'Parece un poco movida. Si puedes, repítela.'];
    const gesto = { sonrisa: m('mouthSmile') - ((b1.mouthSmileLeft || 0) + (b1.mouthSmileRight || 0)) / 2 > 0.22, dientes: sep > 0.025, abre: sep > 0.09, beso: g('mouthPucker') > 0.4, cejas: g('browInnerUp') - (b1.browInnerUp || 0) > 0.1, cierra: m('eyeBlink') > 0.35 }[k]; if (gesto === false) return ['duda', 'Casi no noto el gesto. Exagéralo si la repites.'];
    return ['bien', ''];
  }

  function crear({ caja, di, aviso, alAcabar }) {
    let vivo = false, V = null, T = {}, mirada = '', cola = Promise.resolve(), conf = null, E = null, montando = false, webcam = false, grabando = false, corte = '', sinHacer = []; const nodo = {};
    const cierra = (t) => { vivo = false; if (V) V.fin(); V = null; T = {}; mirada = ''; caja.hidden = true; caja.replaceChildren(); fetch(API, { method: 'DELETE', keepalive: true }).catch(() => {}); if (t) di(t); };
    addEventListener('pagehide', () => { if (vivo) fetch(API, { method: 'DELETE', keepalive: true }).catch(() => {}); });
    /** Un vistazo por la cámara del ordenador: las fotos tienen que ser de quien está aquí sentado. */
    async function tuya() {
      let f = null; const cam = window.LumiEspejo.crear({ tareas: ['cara'], malla: true, foto: true, ancho: 1280, alEstado: (on, t) => { aviso(on); if (vivo) di(on ? 'Mira un momento a la cámara del ordenador: así sé que las fotos son tuyas.' : t); }, alResultado: (r) => { if (!f && r.cara && r.cara.m) { const v = cam.foto(), c = R.canoniza(r.cara.m, v.width, v.height); if (Math.abs(c.yaw) < 0.35) f = cabeza(v, r.cara.m); } } });
      if (!await cam.encender()) return ''; for (let i = 0; i < 150 && !f && vivo; i++) await esp(100); cam.apagar('Cámara apagada.'); return f || '';
    }
    function pinta() {
      const n = Object.values(T).filter((f) => f.nota && f.nota[0] !== 'mal').length, foco = document.activeElement === nodo.monta; nodo.lista.replaceChildren(...conf.pasos.map((k) => { const f = T[k], e = f && (f.nota ? f.nota[0] : 'mirando'); return h('li', { 'data-e': e || '' }, h('span', { text: { bien: '✅', duda: '👍', mal: '🔁', mirando: '⏳' }[e || (E && E.fundiendo && E.fundiendo.includes(k) ? 'mirando' : '')] || '⬜', 'aria-hidden': 'true' }), ` ${NOM[k]}`, f && f.nota && f.nota[1] ? h('small', { text: ' ' + f.nota[1] }) : null); }));
      const falta = conf.hacen_falta.filter((k) => !T[k] || !T[k].nota || T[k].nota[0] === 'mal'), mira = Object.values(T).some((f) => !f.nota); const malas = conf.pasos.filter((k) => sinHacer.includes(k) || (T[k] && T[k].nota && T[k].nota[0] === 'mal')); nodo.rep.hidden = !webcam || grabando || montando || (mira && !corte) || !malas.length; nodo.rep.textContent = corte ? `Seguir por donde iba (${malas.length === 1 ? 'falta 1' : 'faltan ' + malas.length})` : malas.length === 1 ? 'Repetir esa postura' : `Repetir esas ${malas.length} posturas`; nodo.rep.onclick = () => graba(malas); nodo.monta.disabled = !!falta.length || mira || montando || grabando; nodo.que.textContent = (corte && !grabando ? corte + ' ' : '') + (falta.length ? `Han llegado ${n}. Para poder montar tu cara hacen falta, al menos: ${falta.map((k) => NOM[k].toLowerCase()).join(', ')}.` : n < 13 ? `Tengo ${n} de 15. Ya se puede montar, pero cada foto que falta se nota: sin perfiles no hay orejas ni nuca, y sin gestos me los invento.` : `Tengo ${n} de 15. ¡Listo!`); if (foco && !nodo.monta.disabled) nodo.monta.focus();
    }
    async function mira(k, v) {
      const f = { v, nota: null }; T[k] = f; pinta(); const bien = () => vivo && T[k] === f; try {
        f.blob = await (await pide('/foto/' + k)).blob(); const c = await abreFoto(f.blob); if (!bien()) return; f.W = c.width; f.H = c.height; const p = await finos(c, V.ve); if (!bien()) return; if (p) { Object.assign(f, p); f.q = calidad(c, p.m); } let j = juzga(k, f, k === 'frente' ? null : T.frente && T.frente.c ? T.frente : null, T);
        if (f.m) f.cab = cabeza(c, f.m); if (j[0] !== 'mal' && !/^(perfil|arriba|abajo|cierra)/.test(k)) { const o = k === 'frente' ? mirada : T.frente && T.frente.cab; if (o) { const s = await (await fetch('/assistant/lab/misma-cara', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ foto: f.cab, camara: o }) })).json(); if (!s.igual) j = ['mal', s.motivo && /En la foto|Faltan/.test(s.motivo) ? s.motivo : k === 'frente' ? 'Esta cara no parece la de quien está ante el ordenador.' : 'Esta cara no parece la misma que la de frente.']; } }
        c.width = c.height = 1; if (!bien()) return; f.nota = j;
      } catch (e) { if (!bien()) return; f.nota = ['mal', 'No he podido mirar esta foto. Repítela.']; }
      await manda('/veredicto', { paso: k, v, nota: f.nota[0], texto: f.nota[1] }).catch(() => {}); if (vivo) { pinta(); di(`${NOM[k]}: ${f.nota[0] === 'mal' ? f.nota[1] : f.nota[0] === 'duda' ? 'vale. ' + f.nota[1] : 'perfecta.'}`); }
    }
    async function vigila() {
      while (vivo) {
        try { E = await (await pide('')).json(); if (!vivo) return; if (!webcam) { nodo.con.hidden = !E.movil; nodo.qr.hidden = E.movil; } if (!montando) for (const [k, v] of Object.entries(E.fotos)) if (!T[k] || T[k].v !== v) { const t = T[k] = { v, nota: null }; cola = cola.then(() => (vivo && T[k] === t ? mira(k, v) : null)); pinta(); } if (montando) { nodo.pr.value = E.motor.p; nodo.prt.textContent = E.motor.texto; if (E.motor.estado === 'lista') return acaba(); if (E.motor.estado === 'error') { montando = false; nodo.mon.hidden = true; di(E.motor.texto + ' Puedes repetir alguna foto y volver a probar.'); pinta(); } } else if (webcam) { const f = Object.values(T); pinta(); if (!grabando && !corte && !E.fundiendo.length && f.length && Object.keys(E.fotos).every((k) => T[k] && T[k].nota) && f.every((t) => t.nota[0] !== 'mal') && !nodo.monta.disabled) monta(); } } catch (e) { if (e.n === 410) return cierra(e.message); }
        await esp(montando ? 700 : 1500);
      }
    }
    /** Muchos móviles guardan las selfis como en un espejo: el lunar cambia de lado. Se nota porque giras «al revés». */
    const alReves = () => { let s = 0, n = 0; for (const [k, q] of [['tres1', 1], ['tres2', -1], ['perfil1', 1], ['perfil2', -1]]) if (T[k] && T[k].m && T[k].nota[0] !== 'mal') { s += Math.sign(T[k].yaw) * q; n++; } return n >= 2 && s < 0; };
    const pregunta = () => new Promise((r) => { const c = h('div', { class: 'caja' }, h('p', { text: 'Has girado al revés de lo que te pedía el móvil. O te has liado con la izquierda y la derecha, o tu móvil guarda las selfis como en un espejo. ¿En cuál se ve bien tu cara, como te ven los demás? Fíjate en un lunar o en la raya del pelo.' }), h('div', { class: 'row' }, ...[false, true].map((e) => h('button', { type: 'button', onclick: () => { c.remove(); r(e); } }, h('img', { src: T.frente.cab, alt: e ? 'Tu foto dada la vuelta' : 'Tu foto tal como llegó', style: `width:9rem;display:block;border-radius:.6rem;${e ? 'transform:scaleX(-1)' : ''}` }), e ? 'En esta' : 'En esta otra')))); nodo.monta.after(c); c.querySelector('button').focus(); });
    async function monta() {
      if (montando) return; montando = true; pinta(); try {
        const espejo = !webcam && alReves() && await pregunta(), us = conf.pasos.filter((k) => T[k] && T[k].m && T[k].nota[0] !== 'mal'); nodo.mon.hidden = false; nodo.pr.removeAttribute('value'); nodo.prt.textContent = espejo ? 'Dando la vuelta a las fotos' : 'Mandando los puntos';
        if (espejo) for (const k of us) { const c = await abreFoto(T[k].blob, true), p = await finos(c, V.ve); if (p) { Object.assign(T[k], p, { c: R.canoniza(p.m, c.width, c.height), espejo: true }); } else T[k].nota = ['mal', '']; c.width = c.height = 1; }
        const puntos = {}; for (const k of us) if (T[k].nota[0] !== 'mal' && !k.startsWith('prueba')) puntos[k] = { m: Array.from(T[k].m, (x) => +x.toFixed(6)), b: T[k].b, sil: png(T[k].sil) }; await manda('/monta', { aristas: Array.from(V.aristas()), puntos, espejo });
      } catch (e) { montando = false; nodo.mon.hidden = true; di(e.message); if (vivo) pinta(); }
    }
    /** Con la cámara de aquí: guía las posturas que se le digan y manda cada ráfaga a fundir. */
    async function graba(pasos) {
      grabando = true; pinta(); let r = { motivo: 'No he podido empezar.', hechas: [] }; try { r = await window.LumiMiradas.captura({ pasos, aviso, F: T.frente && T.frente.nota && T.frente.nota[0] !== 'mal' ? T.frente.c : null, manda: (k, b) => pide('/rafaga?paso=' + k, { method: 'POST', body: b }) }); } catch (e) { console.error(e); } grabando = false;
      corte = r.hechas.length ? r.motivo : ''; sinHacer = corte ? pasos.filter((k) => !r.hechas.includes(k)) : [];          // se cortó a medias: no se monta sin preguntar
      if (!vivo) return; if (/cancelado/.test(r.motivo) || (!r.hechas.length && !Object.keys(T).length)) return cierra(/cancelado/.test(r.motivo) ? 'Escaneo cancelado. Las imágenes se han borrado.' : r.motivo); di(r.motivo || 'Ya está. Estoy juntando las miradas: puedes seguir a lo tuyo, sin cerrar esta página.'); pinta(); caja.tabIndex = -1; caja.focus(); caja.scrollIntoView({ block: 'nearest' });
    }
    async function acaba() { try { const u = new Uint8Array(await (await pide('/cara')).arrayBuffer()), t = T, x = E.motor.info; montando = false; T = {}; cierra(''); await alAcabar(u, t, x, abreFoto); } catch (e) { montando = false; cierra('La cara se ha montado, pero no he podido traerla.'); console.error(e); } }
    return {
      abierto: () => vivo, cierra,
      async empieza({ camara = false } = {}) {
        if (vivo) return; vivo = true; T = {}; E = null; montando = grabando = false; corte = ''; sinHacer = []; webcam = camara; mirada = camara ? 'yo' : await tuya(); if (!vivo) return; if (!mirada) { vivo = false; di('No te he visto en la cámara del ordenador. La necesito un momento para saber que las fotos son tuyas.'); return; }
        try { di('Preparando el escaneo…'); V = vista(); await V.prepara(); conf = await (await manda(camara ? '?camara=true' : '', {})).json(); if (camara) mirada = ''; } catch (e) { cierra(e.message); return; }
        if (conf.sin_red) { cierra(conf.nat ? 'El móvil no puede llegar a este ordenador: Windows tiene la red de la app encerrada (WSL en modo NAT). En «Compartir clase» te explico cómo abrirla.' : 'Este ordenador no está en ninguna wifi: conéctalo a la misma que el móvil.'); return; }
        const qs = conf.dirs.map((d, i) => { const q = h('div', { class: 'qr' }); q.innerHTML = d.qr; q.firstElementChild.setAttribute('role', 'img'); q.firstElementChild.setAttribute('aria-label', 'Código QR para abrir el escaneo en el móvil'); return h('details', i ? {} : { open: true }, h('summary', { text: d.tipo === 'hotspot' ? 'Con la wifi que crea este ordenador' : i ? 'Otra red de este ordenador' : 'En la misma wifi que este ordenador' }), q, h('p', { class: 'meta' }, 'O escribe en el móvil: ', h('code', { text: d.url }))); });
        nodo.qr = h('div', {}, h('p', { text: 'Apunta con la cámara del móvil a este código y sigue los pasos. Vale para un solo móvil y caduca en 25 minutos.' }), ...qs); nodo.con = h('p', { hidden: true, text: '📱 Móvil conectado. Ve haciendo las fotos: yo las miro según llegan.' }); nodo.lista = h('ol', { class: 'fotos', 'aria-label': 'Fotos que han llegado' }); nodo.rep = h('button', { type: 'button', hidden: true }); nodo.que = h('p', {}); nodo.monta = h('button', { type: 'button', class: 'pri', text: 'Montar mi cara', onclick: monta, disabled: true });
        nodo.pr = h('progress', { max: 1, 'aria-label': 'Montando tu cara', style: 'width:100%' }); nodo.prt = h('p', { class: 'meta', 'aria-live': 'polite' }); nodo.mon = h('div', { hidden: true }, nodo.pr, nodo.prt, h('p', { class: 'meta', text: 'Tarda alrededor de un minuto. Al terminar, las fotos se borran.' }));
        caja.replaceChildren(h('h2', { text: camara ? 'Mil miradas' : 'El espejo sale a buscarte' }), ...(camara ? [] : [nodo.qr, nodo.con]), nodo.lista, nodo.que, h('div', { class: 'row' }, nodo.rep, nodo.monta, h('button', { type: 'button', text: 'Dejarlo y borrar las fotos', onclick: () => cierra('Escaneo cancelado. Las fotos se han borrado.') })), nodo.mon); caja.hidden = false; pinta(); if (camara) { vigila(); return graba(conf.pasos); } di('Lee el código con el móvil.'); caja.scrollIntoView({ block: 'nearest' }); vigila();
      },
    };
  }
  window.LumiEscaner = { crear, finos, vista, juzga, calidad, abreFoto };
})();
