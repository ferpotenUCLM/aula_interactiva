/* Spec 060 · la parte del móvil: una foto cada vez, con la cámara de siempre. Antes de salir se encoge y pierde los datos que
 * el móvil le mete dentro (lugar, hora, modelo). La clave va detrás de «#», así que no queda escrita en ningún registro. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id), LADO = 3000;
  const P = {
    frente: ['🙂', 'De frente, con la cara tranquila', 'Boca cerrada, ojos abiertos y mirando a la cámara.'],
    tres1: ['↖️', 'Gira un poco la cabeza hacia tu izquierda', 'Como mirando a alguien que está a tu lado. Se te tienen que ver los dos ojos.'],
    tres2: ['↗️', 'Ahora un poco hacia tu derecha', 'Lo mismo, hacia el otro lado.'],
    perfil1: ['⬅️', 'Casi de perfil, hacia tu izquierda', 'Que se vea bien la oreja. Si no ves la pantalla, usa el temporizador.'],
    perfil2: ['➡️', 'Casi de perfil, hacia tu derecha', 'Que se vea bien la otra oreja.'],
    arriba: ['⬆️', 'De frente, levanta un poco la barbilla', 'Así el espejo ve por debajo de la nariz.'],
    abajo: ['⬇️', 'De frente, baja un poco la barbilla', 'Mira a la cámara con los ojos.'],
    sonrisa: ['😊', 'Sonríe con la boca cerrada', 'Una sonrisa de verdad, de las que arrugan los ojos.'],
    dientes: ['😁', 'Enseña los dientes', 'Dientes juntos y labios bien separados.'],
    abre: ['😮', 'Abre bien la boca', 'Como en el dentista.'],
    beso: ['😗', 'Pon morritos', 'Como diciendo «uuu».'],
    cejas: ['😯', 'Sube las cejas', 'Cara de sorpresa, sin abrir la boca.'],
    cierra: ['😌', 'Cierra los ojos', 'Sin apretar. Dispara con el botón de volumen o con el temporizador.'],
    prueba1: ['📸', 'Una foto como a ti te guste', 'Casi de frente. Esta no se usa para hacer el avatar: sirve para comprobar si se te parece.'],
    prueba2: ['📸', 'Y otra más, algo girada', 'También es solo para comprobarlo.'],
  };
  const lee = (k) => { try { return sessionStorage.getItem(k) || ''; } catch (e) { return ''; } }, pon = (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { /* */ } };
  let movil = lee('esc.movil'), pasos = [], ya = {}, i = 0, ocupado = false, acabado = false, fallos = 0; const saltadas = new Set();
  const di = (t, c = '') => { $('av').textContent = t; $('av').className = c; };
  const pide = async (u, o = {}) => { const r = await fetch('/assistant/lab/escaner/' + u, { cache: 'no-store', ...o, headers: { ...(o.headers || {}), ...(movil ? { 'X-Escaner': movil } : {}) } }), j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(typeof j.detail === 'string' ? j.detail : 'El ordenador no ha contestado bien.'); e.n = r.status; throw e; } return j; };
  const est = (k) => (ya[k] ? ya[k].nota : saltadas.has(k) ? 'salta' : ''), pend = (k) => !ya[k] && !saltadas.has(k);
  function cierra(t) { acabado = true; ['paso', 'lis', 'antes'].forEach((x) => { $(x).hidden = true; }); di(t, 'mal'); }
  function pinta() {
    const hechas = pasos.filter((k) => ya[k] && ya[k].nota !== 'mal').length, k = pasos[i]; $('pr').max = pasos.length; $('pr').value = hechas; const todo = i >= pasos.length;
    $('paso').hidden = todo; $('fin').hidden = !todo || acabado; if (!todo) { const [d, t, a] = P[k]; $('num').textContent = `Foto ${i + 1} de ${pasos.length}`; $('dib').textContent = d; $('tit').textContent = t; $('ayu').textContent = a; $('salta').hidden = ['frente', 'tres1', 'tres2'].includes(k); }
    const foco = document.activeElement && document.activeElement.dataset.k; $('ol').replaceChildren(...pasos.map((q, n) => { const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('span'), e = est(q); b.type = 'button'; b.dataset.k = q; s.textContent = `${{ bien: '✅', duda: '👍', mal: '🔁', mirando: '⏳', salta: '➖' }[e] || '⬜'} ${P[q][1]}`; b.append(s); if (ya[q] && ya[q].texto) { const m = document.createElement('small'); m.textContent = ya[q].texto; s.append(m); } b.setAttribute('aria-label', `${P[q][1]}: ${{ bien: 'vale', duda: 'vale, pero se puede mejorar', mal: 'hay que repetirla', mirando: 'el ordenador la está mirando', salta: 'saltada' }[e] || 'sin hacer'}. ${ya[q] && ya[q].texto ? ya[q].texto : ''}`); b.onclick = () => { i = n; saltadas.delete(q); pinta(); scrollTo({ top: 0 }); $('foto').focus(); }; li.append(b); return li; }));
    if (foco) { const b = document.querySelector(`[data-k="${foco}"]`); if (b) b.focus(); }
  }
  /** La siguiente: primero lo que falta y, si no falta nada, lo que hay que repetir. */
  const sigue = () => { let n = pasos.findIndex((k, j) => j > i && pend(k)); if (n < 0) n = pasos.findIndex(pend); if (n < 0) n = pasos.findIndex((k) => est(k) === 'mal'); i = n < 0 ? pasos.length : n; };
  async function encoge(f) {
    const u = URL.createObjectURL(f), im = new Image(); try { await new Promise((ok, mal) => { im.onload = ok; im.onerror = mal; im.src = u; }); const e = Math.min(1, LADO / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * e); c.height = Math.round(im.naturalHeight * e); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.93)); c.width = c.height = 1; if (!b) throw 0; return b; } catch (e) { throw new Error('No he podido leer esa foto. Prueba a hacerla otra vez.'); } finally { URL.revokeObjectURL(u); }
  }
  $('foto').onchange = async (ev) => {
    const f = ev.target.files[0], k = pasos[i]; ev.target.value = ''; if (!f || ocupado || !k) return; ocupado = true; di('Enviando la foto…');
    try { const b = await encoge(f); await pide('sube?paso=' + k, { method: 'POST', body: b, headers: { 'Content-Type': 'image/jpeg' } }); ya[k] = { nota: 'mirando', texto: '' }; saltadas.delete(k); sigue(); di(i < pasos.length ? 'Enviada. Vamos con la siguiente.' : 'Enviada. El ordenador la está mirando…', 'ok'); if (navigator.vibrate) navigator.vibrate(40); } catch (e) { if (e.n === 410 || e.n === 403) cierra(e.message); else di(e.n ? e.message : 'No llego al ordenador. ¿Seguís en la misma wifi?', 'mal'); }
    ocupado = false; if (!acabado) pinta();
  };
  $('salta').onclick = () => { saltadas.add(pasos[i]); sigue(); pinta(); };
  const quien = (yo) => { $('yo').setAttribute('aria-pressed', yo); $('otro').setAttribute('aria-pressed', !yo); $('foto').setAttribute('capture', yo ? 'user' : 'environment'); $('cons').textContent = yo ? 'Con el brazo estirado y el móvil a la altura de los ojos.' : 'Mejor así: la cámara de detrás ve más. Que se ponga a un paso de ti y use el zoom ×2.'; };
  $('yo').onclick = () => quien(true); $('otro').onclick = () => quien(false); quien(true);
  async function mira() {
    if (acabado) return; try { const r = await pide('pasos'); fallos = 0; let cambia = false; for (const [k, v] of Object.entries(r.pasos)) { const a = ya[k]; if (a && a.nota === v.nota && a.texto === v.texto) continue; cambia = true; if (v.nota === 'mal' && (!a || a.nota !== 'mal')) { di(`«${P[k][1]}»: ${v.texto}`, 'mal'); if (navigator.vibrate) navigator.vibrate([60, 60, 60]); } ya[k] = v; }
      if (r.motor === 'montando' || r.motor === 'lista') { i = pasos.length; acabado = true; pinta(); $('fin').hidden = false; $('lis').hidden = $('antes').hidden = true; di('El ordenador ya tiene lo que necesita.', 'ok'); return; }
      if (cambia && !ocupado) { if (est('frente') === 'mal') i = pasos.indexOf('frente'); if (i >= pasos.length) sigue(); pinta(); } } catch (e) { if (e.n === 410 || e.n === 403) return cierra(e.n === 410 ? 'El escaneo ha terminado. Puedes cerrar esta página.' : e.message); if (++fallos === 4) di('No llego al ordenador. ¿Seguís en la misma wifi?', 'mal'); }
    setTimeout(mira, 2000);
  }
  (async () => {
    const t = location.hash.slice(1) || lee('esc.t'); if (!t) return cierra('Abre el escaneo en el ordenador y lee su código con la cámara.'); pon('esc.t', t); history.replaceState(null, '', location.pathname);
    try { const m = movil; movil = ''; const r = await pide('hola', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t, movil: m }) }); movil = r.movil; pon('esc.movil', movil); pasos = r.pasos; const q = await pide('pasos'); ya = q.pasos; i = -1; sigue(); ['antes', 'lis'].forEach((x) => { $(x).hidden = false; }); pinta(); di('Conectado con tu ordenador.', 'ok'); mira(); } catch (e) { cierra(e.n ? e.message : 'No llego al ordenador. ¿Estáis en la misma wifi?'); }
  })();
})();
