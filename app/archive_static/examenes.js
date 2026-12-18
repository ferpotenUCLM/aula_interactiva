/* Exámenes de repaso del Archivo (spec 010): autocorregidos en el móvil, sin servidor y sin nota para nadie.
   Respeta el perfil (lectura en voz alta, lectura fácil = una pregunta cada vez). */
(() => {
  'use strict';
  const EX = (window.ARCHIVO && window.ARCHIVO.exams) || [];
  const P = window.AulaPerfil || {};
  const $ = (s, r = document) => r.querySelector(s);
  const sec = $('#sec-examenes'), nav = $('#nav-examenes');
  if (!sec || !EX.length) return;
  nav.hidden = false;
  const h = (tag, attrs = {}, ...kids) => { const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === 'text') n.textContent = v; else if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v); }
    kids.flat().forEach((k) => k != null && n.append(k.nodeType ? k : document.createTextNode(String(k)))); return n; };
  const norm = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const lev = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c.push(Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1]))); p = c; } return p[b.length]; };
  const textOk = (g, q) => { g = norm(g); if (!g) return false; return [q.answer, ...(q.accept || [])].some((e) => { e = norm(e); return g === e || (e.length >= 4 && lev(g, e) <= Math.max(1, Math.floor(e.length / 6))); }); };
  const speak = (t, force) => { if ((!P.speak && !force) || !('speechSynthesis' in window)) return; const u = new SpeechSynthesisUtterance(t); u.lang = 'es-ES'; speechSynthesis.speak(u); };
  const right = (q) => (q.type === 'mcq' ? q.options[q.answer] : q.type === 'tf' ? (q.answer ? 'Verdadero' : 'Falso') : q.answer);
  const grade = (q, a) => (q.type === 'mcq' ? a === q.answer : q.type === 'tf' ? a === q.answer : q.type === 'explain' ? null : textOk(a, q));

  function list() {
    const box = $('#examenes'); box.innerHTML = '';
    EX.forEach((ex) => {
      const best = (() => { try { return JSON.parse(localStorage.getItem('archivo.exam.' + ex.id)); } catch (e) { return null; } })();
      const b = h('button', { type: 'button', class: 'btn' }, best ? 'Repetir' : 'Empezar');
      b.onclick = () => run(ex);
      box.append(h('div', { class: 'ar-card' }, h('h3', { text: '📝 ' + ex.title }),
        h('p', { class: 'muted small', text: `${ex.questions.length} preguntas` + (best ? ` · tu mejor resultado: ${best.p}/${best.t}` : '') }), b));
    });
  }
  function run(ex) {
    const box = $('#examenes'); box.innerHTML = '';
    const ans = {}; let idx = 0;
    const one = !!P.easy;
    const back = h('button', { type: 'button', class: 'btn small' }, '← Volver'); back.onclick = list;
    box.append(h('div', { class: 'row' }, back, h('h3', { text: ex.title, style: 'margin:0' })),
      h('p', { class: 'muted small', text: 'Repaso: corrige cada pregunta cuando quieras. Las respuestas no salen de tu móvil.' }));
    const area = h('div'); box.append(area);
    const paint = () => {
      area.innerHTML = '';
      const qs = one ? [ex.questions[idx]] : ex.questions;
      qs.forEach((q) => area.append(card(q, ex.questions.indexOf(q))));
      const row = h('div', { class: 'row', style: 'margin-top:1rem' });
      if (one) { const pv = h('button', { type: 'button', class: 'btn small', disabled: idx === 0 }, '← Anterior'); pv.onclick = () => { idx--; paint(); };
        const nx = h('button', { type: 'button', class: 'btn small', disabled: idx >= ex.questions.length - 1 }, 'Siguiente →'); nx.onclick = () => { idx++; paint(); };
        row.append(pv, h('span', { class: 'muted small', text: `${idx + 1} / ${ex.questions.length}` }), nx); }
      const fin = h('button', { type: 'button', class: 'btn' }, '✔ Ver mi resultado'); fin.onclick = finish; row.append(fin);
      area.append(row);
    };
    function card(q, i) {
      const c = h('div', { class: 'ar-card' }); const id = 'xq-' + ex.id + '-' + q.id;
      c.append(h('h4', { id, text: `${i + 1}. ${q.prompt}` }));
      if (q.type === 'mcq' || q.type === 'tf') {
        const g = h('div', { role: 'radiogroup', 'aria-labelledby': id });
        q.options.forEach((o, k) => { const v = q.type === 'tf' ? k === 0 : k; const r = h('input', { type: 'radio', name: id });
          r.checked = ans[q.id] === v; r.onchange = () => { ans[q.id] = v; }; g.append(h('label', { style: 'display:flex;gap:.5rem;margin:.3rem 0' }, r, o)); });
        c.append(g);
      } else {
        const inp = h(q.type === 'explain' ? 'textarea' : 'input', { type: 'text', 'aria-labelledby': id, style: 'width:100%;font:inherit;padding:.5rem', rows: '4' });
        inp.value = ans[q.id] || ''; inp.oninput = () => { ans[q.id] = inp.value; }; c.append(inp);
      }
      const fb = h('p', { role: 'status', style: 'font-weight:700' });
      const say = h('button', { type: 'button', class: 'btn small', 'aria-label': 'Leer en voz alta' }, '🔊'); say.onclick = () => speak(q.prompt + (q.options ? '. ' + q.options.join('. ') : ''), true);
      const chk = h('button', { type: 'button', class: 'btn small' }, 'Comprobar');
      chk.onclick = () => { const ok = grade(q, ans[q.id]);
        fb.textContent = ok === null ? `Compara con la respuesta modelo: ${q.answer}` : ok ? '✔ ¡Bien!' : `✘ La respuesta es: ${right(q)}`; speak(fb.textContent); };
      const row = h('div', { class: 'row' }, say, chk);
      if (q.hint) { const hb = h('button', { type: 'button', class: 'btn small' }, '💡 Pista'); hb.onclick = () => { fb.textContent = '💡 ' + q.hint; }; row.append(hb); }
      c.append(row, fb); return c;
    }
    function finish() {
      let p = 0, t = 0;
      ex.questions.forEach((q) => { const ok = grade(q, ans[q.id]); if (ok !== null) { t++; if (ok) p++; } });
      try { const old = JSON.parse(localStorage.getItem('archivo.exam.' + ex.id) || 'null'); if (!old || p >= old.p) localStorage.setItem('archivo.exam.' + ex.id, JSON.stringify({ p, t })); } catch (e) { /* nada */ }
      area.innerHTML = '';
      const msg = `Has acertado ${p} de ${t}` + (ex.questions.length > t ? ' (las de explicar con tus palabras no se cuentan)' : '');
      const again = h('button', { type: 'button', class: 'btn' }, 'Repetir'); again.onclick = () => run(ex);
      const back2 = h('button', { type: 'button', class: 'btn' }, 'Volver'); back2.onclick = list;
      area.append(h('p', { style: 'font-size:1.4em;font-weight:800', role: 'status', text: (p / Math.max(1, t) >= .7 ? '🌟 ' : '🌱 ') + msg }), h('div', { class: 'row' }, again, back2));
      speak(msg); if (window.Estudio && t && p / t >= .7) window.Estudio.toast('🌟', '¡Buen repaso!', msg);
    }
    paint();
  }
  list();
})();
