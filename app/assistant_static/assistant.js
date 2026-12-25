/* Lumi — asistente antropomórfico de Aula Inclusiva (spec 002, v1.0)
 * Autocontenido: inyecta su propio CSS y DOM. Sin dependencias.
 * API pública: window.AulaAssistant.{open, close, tour, replay}
 * Personalización opcional (antes de cargar este script):
 *   window.AULA_ASSISTANT_OPTIONS = [{selector, label, help, safe}]
 * Atributos opcionales en los controles: data-assistant-label, data-assistant-help,
 *   data-assistant-skip (el recorrido lo ignora).
 */
(function () {
  'use strict';
  if (window.AulaAssistant) return;

  /* ── Constantes y utilidades ─────────────────────────────────────────── */
  const NAME = 'Lumi';
  const K = { optout: 'aula.assistant.optout', mute: 'aula.assistant.mute', rate: 'aula.assistant.rate' };
  const DENY = /(finaliz|terminar|fin de clase|borrar|eliminar|delete|reset|restablec|cerrar sesi|limpiar|detener|✕|×)/i;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const TTS = 'speechSynthesis' in window;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const ls = {
    get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } },
  };
  const norm = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const stripEmoji = (t) => (t || '').replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').replace(/\s+/g, ' ').trim();
  const userActive = () => (navigator.userActivation ? navigator.userActivation.hasBeenActive : true);
  const h = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => (k === 'class' ? (el.className = v) : el.setAttribute(k, v)));
    kids.forEach((c) => el.append(c));
    return el;
  };

  /* ── Estado ──────────────────────────────────────────────────────────── */
  const st = {
    token: 0,                 // invalida bucles asíncronos en curso
    muted: ls.get(K.mute) === '1',
    rate: parseFloat(ls.get(K.rate)) || 1,
    pending: null,            // resolver del choose() activo
    spot: null,
    returnFocus: null,
    pendingInput: null,       // resolver del campo de texto activo
    history: [],              // turnos recientes de la conversación
    insights: null, autoNote: '',
  };
  /* Perfiles de accesibilidad (spec 004 R10): cambian letra, ritmo, voz y cantidad de información */
  const ACCESS = {
    ninguno: { label: 'Sin perfil', re: /^$/, said: 'He quitado el perfil de accesibilidad.' },
    vision: { label: 'Baja visión', re: /(baja vision|vision reducida|veo poco|letra (mas )?grande)/, said: 'Perfil baja visión: toda la pantalla un 30 % más grande, texto blanco puro, bordes gruesos, casillas grandes y un foco amarillo muy visible.' },
    dislexia: { label: 'Dislexia', re: /dislexi/, said: 'Perfil dislexia: letra sin serifa, más espacio entre letras y líneas, y lectura fácil.' },
    sordera: { label: 'Sordera', re: /(sord|no oigo|hipoacus)/, said: 'Perfil sordera: todo lo que suena se ve. Arriba tienes una barra grande con el estado de la grabación y los avisos; abajo, subtítulos grandes de lo que se dice y de lo que la app leería en voz alta, con un destello en el borde cada vez. Cada persona tiene su color.' },
    cognitiva: { label: 'Carga cognitiva', re: /(carga cognitiva|me agobio|tdah|menos informacion|concentr)/, said: 'Perfil carga cognitiva: una sola columna, solo lo esencial a la vista, botones grandes y un indicador del paso en el que estás. Lo demás está en «Más opciones».' },
  };
  const ACCESS_CSS = `
html[data-aula-profile=vision] body{zoom:1.3;line-height:1.6;--txt:#fff;--muted:#e3e9f4;--border:#a9b8d6}
html[data-aula-profile=vision] body[data-theme=light]{--txt:#000;--muted:#1d2433;--border:#3d4759}
html[data-aula-profile=vision] body::before{display:none!important}
html[data-aula-profile=vision] button,html[data-aula-profile=vision] a.btn,html[data-aula-profile=vision] select,html[data-aula-profile=vision] input:not([type=checkbox]):not([type=range]){border-width:2px!important;border-style:solid!important;font-weight:700!important}
html[data-aula-profile=vision] button.sec,html[data-aula-profile=vision] a.btn.sec,html[data-aula-profile=vision] select{border-color:var(--txt)!important}
html[data-aula-profile=vision] .hint,html[data-aula-profile=vision] .entry .meta,html[data-aula-profile=vision] label{opacity:1!important;color:var(--txt)!important}
html[data-aula-profile=vision] section.card{border:3px solid var(--border)!important;box-shadow:none!important}
html[data-aula-profile=vision] .entry .txt,html[data-aula-profile=vision] #summary{font-size:1.22rem!important;line-height:1.75!important}
html[data-aula-profile=vision] input[type=checkbox]{width:1.6rem!important;height:1.6rem!important}
html[data-aula-profile=vision] :focus-visible{outline:5px solid #ffd43b!important;outline-offset:3px!important}
html[data-aula-profile=vision] #aula-assistant{width:min(26rem,calc(100vw / 1.3 - 2rem));max-height:calc(100vh / 1.3 - 2rem)}
html[data-aula-profile=sordera] body{padding-top:3.6rem}
html[data-aula-profile=sordera] body{padding-bottom:9rem}
html[data-aula-profile=sordera] .entry{border-left:7px solid var(--spk,var(--accent))!important}
html[data-aula-profile=sordera] .entry .who{color:var(--spk,var(--txt))!important;font-size:1rem}
html[data-aula-profile=sordera] .entry .txt{font-size:1.15rem!important;line-height:1.6}
#aula-sordera-barra{position:fixed;top:0;left:0;right:0;z-index:2147483150;display:flex;gap:1rem;align-items:center;flex-wrap:wrap;padding:.5rem 1rem;background:#05070f;color:#fff;border-bottom:4px solid #475467;font:700 1.15rem/1.3 system-ui,sans-serif}
#aula-sordera-barra[data-e=rec]{border-bottom-color:#f04438}#aula-sordera-barra[data-e=pausa]{border-bottom-color:#fdb022}
#aula-sordera-barra .sb-e{padding:.15rem .7rem;border-radius:999px;background:#344054}
#aula-sordera-barra[data-e=rec] .sb-e{background:#f04438}#aula-sordera-barra[data-e=pausa] .sb-e{background:#fdb022;color:#000}
#aula-sordera-barra .sb-msg{font-weight:600;flex:1;min-width:12rem}
#aula-sordera-barra .sb-voz{font-size:.95rem;font-weight:600;opacity:.9}
#aula-sordera-sub{position:fixed;left:50%;bottom:1rem;transform:translateX(-50%);z-index:2147483150;width:min(56rem,calc(100vw - 2rem));background:#000;color:#fff;border:3px solid #ffd43b;border-radius:14px;padding:.7rem 1.1rem;font:600 1.55rem/1.35 system-ui,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,.5)}
#aula-sordera-sub[hidden]{display:none}
#aula-sordera-sub small{display:block;font-size:.95rem;color:#ffd43b;font-weight:700}
#aula-sordera-flash{position:fixed;inset:0;z-index:2147483140;pointer-events:none;box-shadow:inset 0 0 0 10px #ffd43b;opacity:0;transition:opacity .15s}
#aula-sordera-flash.on{opacity:1}
html[data-aula-profile=cognitiva] body main{grid-template-columns:minmax(0,54rem)!important;grid-template-areas:"sesion" "vivo" "resumen" "personas"!important;justify-content:center!important}
html[data-aula-profile=cognitiva] #panelVivo,html[data-aula-profile=cognitiva] #panelResumen{position:static!important}
html[data-aula-profile=cognitiva]:not([data-aula-mas]) :is(#panelPersonas,#flavorBar,#layoutHint,[aria-label="Modos especiales"],[aria-label="Tema de color"],#btnManual,#btnJson,#btnTxt,#btnPrint,#btnClear,#lnkAnalytics,#lnkEstudio,#lnkCronica,#btnLive,#btnShare,#screenHelp,#cycleInfo,#panelSesion details,#glassTab){display:none!important}
html[data-aula-profile=cognitiva]:not([data-aula-mas]) label:has(#chkAutoFrame),html[data-aula-profile=cognitiva]:not([data-aula-mas]) label:has(#selFrameEvery),html[data-aula-profile=cognitiva]:not([data-aula-mas]) label:has(#chkDiarize),html[data-aula-profile=cognitiva]:not([data-aula-mas]) label:has(#chkAutoTTS){display:none!important}
html[data-aula-profile=cognitiva] :is(#panelSesion,#panelVivo,#panelResumen) button{font-size:1.05rem!important;min-height:3rem!important;padding:.6rem 1.15rem!important}
html[data-aula-profile=cognitiva] section.card{transition:none!important}
html[data-aula-profile=cognitiva]:not([data-aula-mas]) section.card{opacity:.45}
html[data-aula-profile=cognitiva][data-aula-paso="1"] #panelSesion,html[data-aula-profile=cognitiva][data-aula-paso="2"] #panelVivo,html[data-aula-profile=cognitiva][data-aula-paso="3"] #panelVivo,html[data-aula-profile=cognitiva][data-aula-paso="4"] #panelResumen{opacity:1!important;outline:4px solid var(--accent)!important;outline-offset:4px}
html[data-aula-profile=cognitiva][data-aula-paso="1"] #btnStart,html[data-aula-profile=cognitiva][data-aula-paso="2"] #btnStop,html[data-aula-profile=cognitiva][data-aula-paso="3"] #btnFuse,html[data-aula-profile=cognitiva][data-aula-paso="4"] #btnSpeak{outline:4px solid #ffd43b!important;outline-offset:3px}
#aula-cog-pasos{max-width:54rem;margin:1rem auto 0;display:flex;gap:1rem;align-items:center;flex-wrap:wrap;padding:.8rem 1.1rem;border-radius:16px;border:3px solid var(--accent,#38bdf8);background:var(--card,#111a2e);color:var(--txt,#fff);font-size:1.15rem}
#aula-cog-pasos .cp-n{font-weight:800;white-space:nowrap}
#aula-cog-pasos .cp-t{flex:1;min-width:14rem;font-weight:600}
#aula-cog-pasos .cp-dots{display:flex;gap:.35rem}#aula-cog-pasos .cp-dots i{width:.9rem;height:.9rem;border-radius:50%;background:var(--border,#33416b)}#aula-cog-pasos .cp-dots i.on{background:var(--accent,#38bdf8)}
#aula-cog-pasos button,#aula-perfil-chip button{font:inherit;font-size:.95rem;min-height:2.6rem;padding:.3rem .9rem;border-radius:10px;border:2px solid var(--accent,#9db0ff);background:transparent;color:inherit;cursor:pointer}
#aula-perfil-chip{position:fixed;right:1rem;bottom:1rem;z-index:2147483050;display:flex;gap:.6rem;align-items:center;background:#0b1224;color:#fff;border:2px solid #ffd43b;border-radius:14px;padding:.4rem .5rem .4rem .9rem;font:700 1rem/1.2 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.4)}
html[data-aula-profile=sordera] #aula-perfil-chip{bottom:auto;top:4.2rem}
html[data-aula-profile=dislexia] body,html[data-aula-profile=dislexia] body *:not(svg):not(path){font-family:Verdana,Tahoma,"Atkinson Hyperlegible",Arial,sans-serif!important;letter-spacing:.05em!important;word-spacing:.16em!important;line-height:1.8!important;text-align:left!important;font-style:normal!important}
html[data-aula-profile=sordera] #aula-assistant .la-caption{font-size:1.3em;font-weight:600}
html[data-aula-profile=sordera] #aula-assistant.la-talking{outline:4px solid #ffd43b}
html[data-aula-profile=cognitiva] *,html[data-aula-profile=cognitiva] *::before,html[data-aula-profile=cognitiva] *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
html[data-aula-profile=cognitiva] body{line-height:1.7}`;
  function applyAccess(kind, user) {
    if (!ACCESS[kind]) kind = 'ninguno';
    if (!document.getElementById('aula-access-style')) {
      const s = document.createElement('style'); s.id = 'aula-access-style'; s.textContent = ACCESS_CSS; document.head.append(s);
    }
    const prev = profile.access;
    profile.access = kind; saveProfile();
    if (kind === 'ninguno') document.documentElement.removeAttribute('data-aula-profile');
    else document.documentElement.setAttribute('data-aula-profile', kind);
    try { perfilVivo(kind); } catch (e) { console.warn('[perfil]', e); }
    if (!user) return;
    const set = (n, v) => { const el = panel.querySelector(`[data-r="${n}"]`); if (el && el.checked !== v) { el.checked = v; el.dispatchEvent(new Event('change')); } };
    // efectos sobre los ajustes de Lumi (se deshacen al cambiar de perfil)
    if (kind === 'dislexia' || kind === 'cognitiva') set('easy', true);
    else if (prev === 'dislexia' || prev === 'cognitiva') set('easy', false);
    if (kind === 'sordera') set('mute', true);
    else if (prev === 'sordera') set('mute', false);
    const slow = (k) => k === 'cognitiva' || k === 'dislexia';
    if (slow(kind) !== slow(prev)) {
      const rt = panel.querySelector('[data-r="rate"]');
      if (rt) { rt.value = slow(kind) ? '0.8' : '1'; rt.dispatchEvent(new Event('change')); }
    }
  }
  /* Perfiles que se notan en toda la app (spec 031). Todo lo que se añade se deshace al cambiar de perfil. */
  const PV = { obs: [], timers: [], speak0: null };
  const raiz = () => document.documentElement;          // fuera de <body>: el zoom de baja visión no los descoloca
  function perfilVivo(kind) {
    PV.obs.forEach((o) => o.disconnect()); PV.obs = []; PV.timers.forEach((t) => clearInterval(t)); PV.timers = [];
    if (PV.speak0) { window.speak = PV.speak0; PV.speak0 = null; }
    try { if (Object.prototype.hasOwnProperty.call(speechSynthesis, 'speak')) delete speechSynthesis.speak; } catch (e) { /* */ }
    ['aula-perfil-chip', 'aula-sordera-barra', 'aula-sordera-sub', 'aula-sordera-flash', 'aula-cog-pasos'].forEach((id) => { const e = document.getElementById(id); if (e) e.remove(); });
    raiz().removeAttribute('data-aula-mas'); raiz().removeAttribute('data-aula-paso');
    if (!ACCESS[kind] || kind === 'ninguno') return;
    const chip = h('div', { id: 'aula-perfil-chip', role: 'status' }, `${{ vision: '👁', dislexia: '🔤', sordera: '🦻', cognitiva: '🧩' }[kind] || ''} Perfil: ${ACCESS[kind].label}`);
    const q = h('button', { type: 'button' }, 'Quitar'); q.onclick = () => applyAccess('ninguno', true); chip.append(q);
    raiz().append(chip);
    if (kind === 'sordera') perfilSordera();
    if (kind === 'cognitiva') perfilCognitivo();
  }
  const appState = () => { try { return typeof state !== 'undefined' ? state : null; } catch (e) { return null; } };   // eslint-disable-line no-undef
  function perfilSordera() {
    const barra = h('div', { id: 'aula-sordera-barra', role: 'status', 'aria-live': 'polite' });
    barra.innerHTML = '<span class="sb-e">○ Sin grabar</span><span class="sb-msg"></span><span class="sb-voz"></span>';
    const sub = h('div', { id: 'aula-sordera-sub', 'aria-live': 'polite' }); sub.hidden = true;
    const flash = h('div', { id: 'aula-sordera-flash', 'aria-hidden': 'true' });
    raiz().append(barra, sub, flash);
    let subT = 0;
    const destello = () => { flash.classList.add('on'); setTimeout(() => flash.classList.remove('on'), 350); setTimeout(() => flash.classList.add('on'), 550); setTimeout(() => flash.classList.remove('on'), 900); };
    const subtitula = (quien, texto) => {
      const t = String(texto || '').trim(); if (!t) return;
      sub.replaceChildren(h('small', {}, quien), t.length > 260 ? t.slice(0, 257) + '…' : t); sub.hidden = false; destello();
      clearTimeout(subT); subT = setTimeout(() => { sub.hidden = true; }, Math.min(15000, 4000 + t.length * 55));
    };
    // lo que la app leería en voz alta se lee en pantalla
    if (typeof window.speak === 'function') { PV.speak0 = window.speak; window.speak = (t) => { subtitula('🔊 La app diría:', t); return Promise.resolve(); }; }
    try { speechSynthesis.speak = function (u) { subtitula('🔊 Voz:', u && u.text); setTimeout(() => { try { if (u && u.onend) u.onend(); } catch (e) { /* */ } }, 50); }; } catch (e) { /* */ }
    const tts = document.getElementById('chkAutoTTS'); if (tts && tts.checked) tts.click();
    // estado de la sesión, siempre a la vista
    let antes = '';
    const pinta = () => {
      const s = appState(); const e = s && s.session ? (s.session.active ? (s.session.paused ? 'pausa' : 'rec') : 'no') : 'no';
      if (e !== antes) { if (antes) destello(); antes = e; }
      barra.dataset.e = e;
      barra.querySelector('.sb-e').textContent = e === 'rec' ? '● GRABANDO' : e === 'pausa' ? '⏸ EN PAUSA' : '○ Sin grabar';
      const st0 = document.getElementById('status'); barra.querySelector('.sb-msg').textContent = st0 ? st0.textContent : '';
      barra.querySelector('.sb-voz').textContent = s && s.voice && s.voice.enabled ? '🎤 Órdenes de voz: activas' : '🎤 Órdenes de voz: apagadas';
    };
    pinta(); PV.timers.push(setInterval(pinta, 600));
    const stEl = document.getElementById('status');
    if (stEl) { const o = new MutationObserver(() => { pinta(); destello(); }); o.observe(stEl, { childList: true, characterData: true, subtree: true }); PV.obs.push(o); }
    // cada persona, su color; y la última frase, en subtítulo grande
    const color = (n) => { let x = 0; for (const c of String(n)) x = (x * 31 + c.charCodeAt(0)) % 360; return `hsl(${x} 85% 62%)`; };
    const ents = document.getElementById('entries');
    const marcaEntradas = (nuevas) => {
      document.querySelectorAll('#entries .entry').forEach((e) => { const w = e.querySelector('.who'); if (w && !e.style.getPropertyValue('--spk')) e.style.setProperty('--spk', color(w.textContent.replace(/[^\p{L}\s]/gu, '').trim())); });
      if (nuevas) { const u = [...document.querySelectorAll('#entries .entry')].pop(); if (u) { const w = u.querySelector('.who'); const t = u.querySelector('.txt'); subtitula(w ? w.textContent.trim() : '', t ? t.textContent : u.textContent); } }
    };
    marcaEntradas(false);
    if (ents) { const o = new MutationObserver((m) => marcaEntradas(m.some((x) => x.addedNodes.length))); o.observe(ents, { childList: true }); PV.obs.push(o); }
  }
  function perfilCognitivo() {
    const main = document.querySelector('main'); if (!main) return;
    const box = h('div', { id: 'aula-cog-pasos', role: 'status', 'aria-live': 'polite' });
    box.innerHTML = '<span class="cp-n"></span><span class="cp-dots"><i></i><i></i><i></i><i></i></span><span class="cp-t"></span>';
    const mas = h('button', { type: 'button', 'aria-pressed': 'false' }, '➕ Más opciones');
    mas.onclick = () => { const on = !raiz().hasAttribute('data-aula-mas'); if (on) raiz().setAttribute('data-aula-mas', ''); else raiz().removeAttribute('data-aula-mas'); mas.setAttribute('aria-pressed', String(on)); mas.textContent = on ? '➖ Menos opciones' : '➕ Más opciones'; };
    box.append(mas); main.parentNode.insertBefore(box, main);
    const TXT = ['', 'Pulsa «▶️ Iniciar sesión» para que la app empiece a escuchar.', 'Escuchando la clase. Cuando termine, pulsa «⏹️ Detener».',
      'La clase ha terminado. Pulsa «🧠 Fusionar sesión» para hacer el resumen.', '¡Hecho! Lee el resumen con «🔊 Leer resumen» o cópialo.'];
    let antes = 0;
    const paso = () => {
      const s = appState(); if (!s) return;
      const sum = String(s.summaryText || '').trim();
      const n = s.session && s.session.active ? 2 : sum ? 4 : (s.entries || []).length ? 3 : 1;
      if (n === antes) return; antes = n;
      raiz().setAttribute('data-aula-paso', String(n));
      box.querySelector('.cp-n').textContent = `Paso ${n} de 4`;
      box.querySelector('.cp-t').textContent = TXT[n];
      box.querySelectorAll('.cp-dots i').forEach((d, i) => d.classList.toggle('on', i < n));
    };
    paso(); PV.timers.push(setInterval(paso, 700));
  }
  const PK = 'aula.assistant.profile';     // perfil local: consentimiento, preferencias aprendidas
  const profile = Object.assign({ cloud: null, autostart: [], repeats: 0, alerts: false, archive: false, easy: false, access: 'ninguno' },
    (() => { try { return JSON.parse(ls.get(PK)) || {}; } catch (e) { return {}; } })());
  const saveProfile = () => ls.set(PK, JSON.stringify(profile));

  /* ── CSS ─────────────────────────────────────────────────────────────── */
  const CSS = `
#aula-assistant,#aula-assistant-fab,#aula-assistant-nudge{--la-bg:#fff;--la-fg:#101828;--la-muted:#475467;--la-line:#98a2b3;--la-accent:#3b4cca;--la-accent-fg:#fff;--la-face:#ffcf9f;--la-hair:#2b2d42;--la-soft:#eef1ff;font:inherit;line-height:1.45;box-sizing:border-box}
@media (prefers-color-scheme:dark){#aula-assistant,#aula-assistant-fab,#aula-assistant-nudge{--la-bg:#0f1420;--la-fg:#f2f4f7;--la-muted:#b6bdcc;--la-line:#667085;--la-accent:#9db0ff;--la-accent-fg:#0b1020;--la-hair:#cdd5ff;--la-soft:#1b2340}}
@media (prefers-contrast:more){#aula-assistant,#aula-assistant-fab,#aula-assistant-nudge{--la-bg:#000;--la-fg:#fff;--la-muted:#fff;--la-line:#fff;--la-accent:#ffd43b;--la-accent-fg:#000;--la-soft:#000}}
#aula-assistant *,#aula-assistant-fab *{box-sizing:border-box}
#aula-assistant{position:fixed;left:1rem;bottom:1rem;z-index:2147483000;width:min(23rem,calc(100vw - 2rem));max-height:calc(100vh - 2rem);overflow:auto;background:var(--la-bg);color:var(--la-fg);border:2px solid var(--la-line);border-radius:1.1rem;box-shadow:0 10px 30px rgba(16,24,40,.28);padding:.9rem}
#aula-assistant[hidden],#aula-assistant-fab[hidden]{display:none}
#aula-assistant .la-head{display:flex;align-items:center;gap:.75rem}
#aula-assistant .la-face{width:4.5rem;height:4.5rem;flex:none}
#aula-assistant .la-name{font-weight:700;font-size:1.1em;margin:0}
#aula-assistant .la-status{color:var(--la-muted);font-size:.9em;margin:0}
#aula-assistant .la-x{margin-left:auto;align-self:flex-start}
#aula-assistant .la-caption{margin:.8rem 0 .4rem;font-size:1.05em;background:var(--la-soft);border-radius:.7rem;padding:.7rem .8rem;min-height:3.2rem}
#aula-assistant .la-progress{margin:0 0 .5rem;color:var(--la-muted);font-size:.9em}
#aula-assistant .la-actions,#aula-assistant .la-controls{display:flex;flex-wrap:wrap;gap:.5rem;margin:.4rem 0}
#aula-assistant button,#aula-assistant-fab{font:inherit;min-height:2.75rem;min-width:2.75rem;padding:.45rem .9rem;border-radius:.7rem;border:2px solid var(--la-accent);background:transparent;color:var(--la-fg);cursor:pointer}
#aula-assistant button.la-primary{background:var(--la-accent);color:var(--la-accent-fg)}
#aula-assistant .la-actions button{white-space:normal;text-align:left;max-width:100%;overflow-wrap:anywhere;line-height:1.25}
#aula-assistant button:hover,#aula-assistant-fab:hover{filter:brightness(1.08)}
#aula-assistant button:focus-visible,#aula-assistant-fab:focus-visible,#aula-assistant select:focus-visible,#aula-assistant input:focus-visible{outline:4px solid #ffd43b;outline-offset:2px}
#aula-assistant-fab{position:fixed;left:1rem;bottom:1rem;z-index:2147483000;background:var(--la-bg);border-radius:2rem;display:flex;align-items:center;gap:.5rem;box-shadow:0 6px 18px rgba(16,24,40,.3)}
#aula-assistant-fab svg{width:2rem;height:2rem}
#aula-assistant .la-foot{display:flex;flex-wrap:wrap;gap:.4rem 1rem;align-items:center;margin-top:.6rem;padding-top:.6rem;border-top:1px solid var(--la-line);font-size:.9em;color:var(--la-muted)}
#aula-assistant .la-foot label{display:flex;gap:.35rem;align-items:center}
#aula-assistant select{font:inherit;color:var(--la-fg);background:var(--la-bg);border:1px solid var(--la-line);border-radius:.4rem;min-height:2.2rem}
.la-ring{fill:none;stroke:var(--la-line);stroke-width:2}.la-head{fill:var(--la-face)}.la-hair{fill:var(--la-hair)}
.la-lens{fill:#fff;stroke:var(--la-hair);stroke-width:3}.la-bridge{stroke:var(--la-hair);stroke-width:3;fill:none}.la-pupil{fill:#101828}
.la-mouth{fill:none;stroke:#7a2e0e;stroke-width:3.5;stroke-linecap:round}.la-mouth-open{fill:#7a2e0e;opacity:0;transform-box:fill-box;transform-origin:center}
.la-pupil{transform-box:fill-box;transform-origin:center;animation:la-blink 5s infinite}
.la-talking .la-mouth{opacity:0}.la-talking .la-mouth-open{opacity:1;animation:la-talk .3s ease-in-out infinite alternate}
.la-listening .la-ring{stroke:var(--la-accent);stroke-width:5;animation:la-pulse 1s ease-in-out infinite}
@keyframes la-blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}
@keyframes la-talk{from{transform:scaleY(1)}to{transform:scaleY(5)}}
@keyframes la-pulse{50%{stroke-width:2}}
@media (prefers-reduced-motion:reduce){#aula-assistant *{animation:none!important;transition:none!important}.la-talking .la-mouth-open{transform:scaleY(3)}}
.la-spot{outline:4px solid #ffd43b!important;outline-offset:3px!important;box-shadow:0 0 0 9px rgba(255,212,59,.4)!important}
@media (forced-colors:active){#aula-assistant{border-color:CanvasText}#aula-assistant button{border-color:ButtonText}.la-spot{outline-color:Highlight!important}}
#aula-assistant .la-form{display:flex;flex-wrap:wrap;gap:.5rem;margin:.4rem 0}
#aula-assistant .la-form[hidden],#aula-assistant .la-sources[hidden]{display:none}
#aula-assistant .la-form input[type=text]{flex:1 1 10rem;min-height:2.75rem;font:inherit;color:var(--la-fg);background:var(--la-bg);border:2px solid var(--la-line);border-radius:.7rem;padding:.4rem .7rem}
.la-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
#aula-assistant .la-sources{margin:.2rem 0 .5rem 1.1rem;padding:0;font-size:.88em;color:var(--la-muted)}
#aula-assistant-nudge{position:fixed;left:1rem;bottom:5.5rem;z-index:2147483000;max-width:min(22rem,calc(100vw - 2rem));background:var(--la-bg);color:var(--la-fg);border:2px solid var(--la-accent);border-radius:.9rem;padding:.7rem;box-shadow:0 8px 24px rgba(16,24,40,.3);display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;font:inherit}
#aula-assistant-nudge[hidden]{display:none}
#aula-assistant-nudge button{font:inherit;min-height:2.75rem;padding:.45rem .9rem;border-radius:.7rem;border:2px solid var(--la-accent);background:transparent;color:var(--la-fg);cursor:pointer}
#aula-assistant-nudge button[data-n=yes]{background:var(--la-accent);color:var(--la-accent-fg)}
#aula-assistant-nudge button:focus-visible{outline:4px solid #ffd43b;outline-offset:2px}
#aula-assistant details{margin-top:.6rem;border-top:1px solid var(--la-line);padding-top:.2rem}
#aula-assistant summary{min-height:2.75rem;display:flex;align-items:center;cursor:pointer;color:var(--la-muted);font-size:.95em}
#aula-assistant summary:focus-visible{outline:4px solid #ffd43b;outline-offset:2px}
@media (max-width:480px){#aula-assistant{left:.5rem;right:.5rem;bottom:.5rem;width:auto}}`;

  const FACE = (cls) => `<svg class="${cls}" viewBox="0 0 96 96" aria-hidden="true" focusable="false">
<circle class="la-ring" cx="48" cy="48" r="46"/><circle class="la-head" cx="48" cy="50" r="36"/>
<path class="la-hair" d="M14 46C14 22 34 10 50 10c20 0 32 16 32 36-10-12-24-16-34-16-14 0-26 6-34 16z"/>
<circle class="la-lens" cx="34" cy="52" r="9"/><circle class="la-lens" cx="62" cy="52" r="9"/><path class="la-bridge" d="M43 52h10"/>
<circle class="la-pupil" cx="34" cy="52" r="3"/><circle class="la-pupil" cx="62" cy="52" r="3"/>
<path class="la-mouth" d="M36 68q12 8 24 0"/><ellipse class="la-mouth-open" cx="48" cy="70" rx="7" ry="1.4"/></svg>`;

  /* ── DOM ─────────────────────────────────────────────────────────────── */
  document.head.append(h('style', { id: 'aula-assistant-css' }, CSS));
  const panel = h('section', { id: 'aula-assistant', role: 'region', 'aria-label': `Asistente ${NAME}`, hidden: '' });
  panel.innerHTML = `
<div class="la-head">${FACE('la-face')}
  <div><p class="la-name">${NAME}</p><p class="la-status" data-r="status">Lista para ayudarte</p></div>
  <button type="button" class="la-x" data-r="close" aria-label="Cerrar asistente (Esc)">✕</button></div>
<p class="la-caption" data-r="caption" aria-live="polite"></p>
<p class="la-progress" data-r="progress" hidden></p>
<ol class="la-sources" data-r="sources" aria-label="Fuentes de la respuesta" hidden></ol>
<form class="la-form" data-r="form" hidden><label class="la-sr" for="aula-assistant-q">Tu pregunta o petición para Lumi</label>
  <input id="aula-assistant-q" type="text" data-r="q" maxlength="300" autocomplete="off" placeholder="Pregunta o pide algo…">
  <button type="submit" class="la-primary">Enviar</button><button type="button" data-r="mic" aria-label="Decirlo por voz">🎤</button>
  <button type="button" data-r="back">Volver</button></form>
<div class="la-actions" data-r="actions"></div>
<div class="la-controls" data-r="controls" hidden>
  <button type="button" data-r="prev" aria-label="Paso anterior">⏮</button>
  <button type="button" data-r="pause" class="la-primary">Pausar</button>
  <button type="button" data-r="next" aria-label="Paso siguiente">⏭</button>
  <button type="button" data-r="stop">Detener</button></div>
<details><summary>Ajustes de Lumi</summary><div class="la-foot">
  <label><input type="checkbox" data-r="mute"> Solo texto (sin voz)</label>
  <label>Velocidad <select data-r="rate"><option value="0.8">Lenta</option><option value="1">Normal</option><option value="1.25">Rápida</option></select></label>
  <label><input type="checkbox" data-r="easy"> Lectura fácil (frases cortas)</label>
  <label><input type="checkbox" data-r="optout"> No abrir al iniciar</label>
  <label><input type="checkbox" data-r="cloud"> Respuestas con IA en la nube (Groq)</label>
  <label><input type="checkbox" data-r="archive"> Guardar texto completo en este equipo</label>
  <label><input type="checkbox" data-r="alerts"> Avisos inteligentes durante la clase</label></div></details>`;
  const fab = h('button', { id: 'aula-assistant-fab', type: 'button', 'aria-label': `Abrir asistente ${NAME} (Alt+A)`, hidden: '' });
  fab.innerHTML = `${FACE('')}<span>${NAME}</span>`;
  document.body.append(panel, fab);
  const r = (n) => panel.querySelector(`[data-r="${n}"]`);
  const ui = { status: r('status'), caption: r('caption'), progress: r('progress'), actions: r('actions'),
               controls: r('controls'), pause: r('pause'), face: panel, form: r('form'), q: r('q'), sources: r('sources') };
  r('mute').checked = st.muted;
  r('rate').value = String(st.rate);
  r('optout').checked = ls.get(K.optout) === '1';
  r('cloud').checked = profile.cloud === true;
  r('alerts').checked = !!profile.alerts;
  r('archive').checked = !!profile.archive;
  r('easy').checked = !!profile.easy;
  if (!SR) r('mic').hidden = true;

  /* ── Voz ─────────────────────────────────────────────────────────────── */
  const speaking = (on) => {
    window.__aulaAssistantSpeaking = on;          // la app salta el ciclo de grabación y sus órdenes de voz
    window.__aulaAssistantLastSpeech = Date.now();
    window.dispatchEvent(new CustomEvent('aula:assistant-speaking', { detail: { speaking: on } }));
    panel.classList.toggle('la-talking', on);
    ui.status.textContent = on ? 'Hablando…' : 'Lista para ayudarte';
  };
  const canSpeak = () => TTS && !st.muted && userActive();
  const cancelSpeech = () => { if (TTS) speechSynthesis.cancel(); speaking(false); };
  const setLive = () => ui.caption.setAttribute('aria-live', canSpeak() ? 'off' : 'polite');
  const pickVoice = () => {
    const es = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('es'));
    return es.find((v) => /es-es/i.test(v.lang) && /natural|google|elvira|online/i.test(v.name)) || es.find((v) => /es-es/i.test(v.lang)) || es[0];
  };
  /* Si Lumi (la bienvenida) está hablando, espera a que calle (como mucho 9 s): las dos voces nunca se pisan. */
  const lumiCalla = async () => { for (let i = 0; i < 60 && window.__lumiHablando; i++) await sleep(150); };
  function say(text, token) {
    if (window.__lumiHablando) return lumiCalla().then(() => (token == null || token === st.token ? decirYa(text, token) : undefined));
    return decirYa(text, token);
  }
  function decirYa(text, token) {
    const clean = stripEmoji(text);
    if (!canSpeak()) return sleep(Math.min(9000, 600 + clean.length * 45) / st.rate);
    const parts = clean.match(/[^.!?:;]+[.!?:;]*/g) || [clean];   // trozos cortos: evita el corte de Chrome en textos largos
    const chunks = [];
    parts.forEach((p) => { const last = chunks[chunks.length - 1]; if (last && last.length + p.length < 180) chunks[chunks.length - 1] += p; else chunks.push(p); });
    if (speechSynthesis.getVoices().length && !pickVoice() && window.AulaVozLocal && !st.noLocalVoice) {      // spec 014: sin voz española en el sistema
      speaking(true);
      return window.AulaVozLocal.speak(clean).catch(() => { st.noLocalVoice = true; }).then(() => { if (token === st.token) speaking(false); });
    }
    return new Promise((res) => {
      speechSynthesis.cancel();
      speaking(true);
      const voice = pickVoice();
      chunks.forEach((c, i) => {
        const u = new SpeechSynthesisUtterance(c.trim());
        u.lang = 'es-ES'; u.rate = st.rate; if (voice) u.voice = voice;
        const end = () => { if (i === chunks.length - 1 || token !== st.token) { if (token === st.token) speaking(false); res(); } };
        u.onend = end; u.onerror = end;
        speechSynthesis.speak(u);
      });
    });
  }
  function listen() {
    const AV = window.AulaVoz;
    if (AV && AV.activo && AV.activo()) return AV.pausar().then(() => escucha()).then((t) => { try { AV.reanudar(); } catch (e) { /* */ } return t; });
    return escucha();
  }
  function escucha() {
    return new Promise((res) => {
      cancelSpeech();
      const rec = new SR();
      rec.lang = 'es-ES'; rec.interimResults = false; rec.maxAlternatives = 1;
      let out = ''; let err = '';
      st.micError = '';
      window.__aulaAssistantListening = true; window.__aulaAssistantLastSpeech = Date.now();   // tu voz a Lumi no es clase ni órdenes para la app
      panel.classList.add('la-listening'); ui.status.textContent = 'Te escucho…';
      rec.onresult = (e) => { out = e.results[0][0].transcript; };
      const done = () => {
        window.__aulaAssistantListening = false; window.__aulaAssistantLastSpeech = Date.now();
        panel.classList.remove('la-listening'); ui.status.textContent = 'Lista para ayudarte';
        if (!out && /(aborted|not-allowed|service-not-allowed|audio-capture)/.test(err)) st.micError = err;
        // spec 014: sin internet, el reconocimiento del navegador da «network»: se escucha con el respaldo local
        if (!out && err === 'network' && window.AulaVozLocal) {
          window.AulaVozLocal.status().then((s) => {
            if (!s.cmd) return res('');
            window.__aulaAssistantListening = true; panel.classList.add('la-listening'); ui.status.textContent = 'Te escucho (sin internet)…';
            window.AulaVozLocal.once(7000).then((t) => { window.__aulaAssistantListening = false; panel.classList.remove('la-listening'); ui.status.textContent = 'Lista para ayudarte'; res(t); });
          });
          return;
        }
        res(out);
      };
      rec.onend = done; rec.onerror = (e) => { err = e.error || 'error'; done(); };
      try { rec.start(); } catch (e) { err = 'aborted'; done(); }
      setTimeout(() => { try { rec.stop(); } catch (e) { /* ya parado */ } }, 6000);
    });
  }

  /* ── Interacción básica ──────────────────────────────────────────────── */
  const caption = (t) => { setLive(); ui.caption.textContent = t; };
  const progress = (t) => { ui.progress.hidden = !t; ui.progress.textContent = t || ''; };
  function choose(list) {
    return new Promise((resolve) => {
      ui.actions.replaceChildren();
      st.pending = resolve;
      list.forEach((c, i) => {
        const b = h('button', { type: 'button', class: i === 0 && !c.ghost ? 'la-primary' : '' }, c.label);
        b.addEventListener('click', () => { st.pending = null; ui.actions.replaceChildren(); resolve(c.id); });
        ui.actions.append(b);
      });
      if (userActive() && panel.contains(document.activeElement) === false && st.userOpened) ui.actions.firstChild.focus();
    });
  }
  const MATCH = {
    stop: /(termin|para\b|parar|salir|basta|cierra|adios|detener)/, explain: /(explica|repite|repetir|como funciona|que es|para que)/,
    yes: /\b(si|vale|claro|activa|activala|dale|ok)\b/, next: /\b(no|siguiente|salta|pasa|otra|luego|adelante)\b/,
    resumen: /resumen/, glosario: /glosario/, completo: /(completo|paso a paso|detall)/, back: /(volver|atras)/,
    facil: /(modo facil|facil|guiame|de la mano)/, tour: /(recorr|opciones|tour)/, replay: /(repas|sesion|log|anterior)/, later: /(ahora no|luego|mas tarde)/,
    chat: /(pregunt|charl|hablar)/, study: /(estudi|glosario|preguntas de repaso)/, insights: /(consej|estadistic|como voy)/,
    no: /\b(no|nunca|local)\b/, puntos: /punto/, preguntas: /pregunta/, tareas: /tarea/,
    more: /\bmas\b/, cards: /(tarjeta|espaciado)/, notes: /apunte/, topics: /tema/, live: /(directo|subtitul)/,
    again: /(otra vez|no me acuerdo|fallo)/, hard: /dificil/, good: /\bbien\b/, easy: /facil/,
  };
  async function ask(q, choices, token, spoken) {
    caption(q);
    say(spoken || q, token);
    const all = SR ? choices.concat([{ id: 'voice', label: '🎤 Responder por voz', ghost: true }]) : choices;
    for (;;) {
      const id = await choose(all);
      if (token !== st.token) return null;
      if (id !== 'voice') { cancelSpeech(); return id; }
      const oido = await listen();
      const heard = norm(oido);
      const hit = ['facil', 'stop', 'explain', 'resumen', 'completo', 'back', 'study', 'insights', 'chat', 'tour', 'replay', 'later', 'puntos', 'preguntas', 'glosario', 'tareas', 'more', 'cards', 'notes', 'topics', 'live', 'again', 'hard', 'good', 'easy', 'yes', 'no', 'next']
        .find((k) => MATCH[k].test(heard) && choices.some((c) => c.id === k));
      if (token !== st.token) return null;
      if (hit) return hit;
      // spec 031: si no es una respuesta del menú, puede ser una orden de la app («pon el modo amigo») o una pregunta para Lumi
      const O = window.AulaOrdenes;
      if (oido && O) {
        let r = O.procesar(oido, { origen: 'lumi' });
        if (r.estado === 'confirmar') {
          caption(r.msg); await say(r.msg, token); if (token !== st.token) return null;
          const otra = await listen(); if (token !== st.token) return null;
          r = otra ? O.procesar(otra, { origen: 'lumi' }) : { estado: 'cancelado', msg: 'No te he oído, así que no hago nada.' };
        }
        if (r.estado !== 'nada') { caption(`${r.msg} ¿Algo más? Pulsa un botón o «Responder por voz».`); say(r.msg, token); continue; }
      }
      if (oido && heard.split(' ').length >= 2) { chat(oido); return null; }
      caption(st.micError ? 'No puedo usar el micrófono ahora. Comprueba el permiso del micrófono o usa los botones.'
                          : 'No te he entendido. Di una opción, una orden como «haz una foto», o pulsa un botón.');
    }
  }
  function stop() {
    st.token++;
    cancelSpeech();
    if (st.pending) { const p = st.pending; st.pending = null; p(null); }
    if (st.spot) { st.spot.classList.remove('la-spot'); st.spot = null; }
    ui.actions.replaceChildren(); ui.controls.hidden = true; progress('');
    panel.classList.remove('la-listening');
    if (st.pendingInput) { const p = st.pendingInput; st.pendingInput = null; p(null); }
    ui.form.hidden = true; ui.sources.hidden = true; ui.sources.replaceChildren();
  }

  /* ── Menú y saludo ───────────────────────────────────────────────────── */
  async function menu(first) {
    stop(); const token = st.token;
    if (first) {
      try { st.insights = await Promise.race([fetch('/assistant/insights' + (profile.archive ? '?archive=1' : '')).then((x) => x.json()), sleep(1500).then(() => null)]); }
      catch (e) { st.insights = null; }
      if (token !== st.token) return;
    }
    const tips = (st.insights && st.insights.insights) || [];
    const due = (st.insights && st.insights.cards && st.insights.cards.due) || 0;
    const q = (first ? `Hola, soy ${NAME}, tu asistente del aula. ${st.autoNote || ''} ` +
      `${tips.length ? 'Tengo ' + (tips.length === 1 ? 'un consejo' : tips.length + ' consejos') + ' para ti. ' : ''}` +
      `${due ? 'Tienes ' + due + (due === 1 ? ' tarjeta' : ' tarjetas') + ' de repaso pendientes. ' : ''}¿Qué quieres hacer?`
      : '¿Quieres hacer algo más?').replace(/\s+/g, ' ');
    const id = await ask(q, [
      { id: 'chat', label: 'Preguntarme algo' }, { id: 'tour', label: 'Recorrer las opciones' },
      { id: 'facil', label: '🌟 Modo fácil (paso a paso)' },
      { id: 'presentarme', label: '🙂 Presentarme (que me reconozcas)' }, { id: 'quiensoy', label: '👁 ¿Quién soy?' },
      { id: 'juegos', label: '🎮 Juegos de Lumi' },
      { id: 'replay', label: 'Repasar una sesión' }, { id: 'study', label: 'Estudiar una sesión' },
      { id: 'more', label: 'Más…' },
      ...(tips.length ? [{ id: 'insights', label: '💡 Consejos' }] : []),
      { id: 'later', label: 'Ahora no' }], token);
    if (token !== st.token) return;
    if (id === 'chat') return chat();
    if (id === 'tour') return tour();
    if (id === 'facil') { close(); if (window.AulaFacil) window.AulaFacil.abrir(); return; }
    if (id === 'presentarme') { close(); if (window.AulaQuien) window.AulaQuien.presentar(null); return; }
    if (id === 'quiensoy') { close(); if (window.AulaQuien) window.AulaQuien.quienSoy(); return; }
    if (id === 'juegos') { close(); if (window.LumiJuegos) window.LumiJuegos.mostrador('juegos', { origen: 'lumi' }); return; }
    if (id === 'replay') return replay();
    if (id === 'study') return study();
    if (id === 'more') return more();
    if (id === 'insights') return showInsights();
    close();
  }

  /* ── Recorrido por las opciones ──────────────────────────────────────── */
  const nameOf = (el) => {
    const lab = el.getAttribute('aria-labelledby');
    const byId = lab ? lab.split(/\s+/).map((i) => (document.getElementById(i) || {}).textContent || '').join(' ') : '';
    return stripEmoji(el.getAttribute('data-assistant-label') || el.getAttribute('aria-label') || byId || el.getAttribute('title') || el.textContent).slice(0, 60);
  };
  function discover() {
    const custom = window.AULA_ASSISTANT_OPTIONS;
    if (Array.isArray(custom)) {
      return custom.map((o) => ({ el: document.querySelector(o.selector), name: o.label, help: o.help || '', safe: o.safe !== false }))
        .filter((o) => o.el && o.name);
    }
    const seen = new Set(); const out = [];
    document.querySelectorAll('button,[role="switch"],[role="radio"],[role="tab"],[aria-pressed],summary').forEach((el) => {
      if (el.closest('#aula-assistant,#aula-assistant-fab') || el.disabled || el.hasAttribute('data-assistant-skip') || !el.getClientRects().length) return;
      const name = nameOf(el);
      if (name.length < 2 || seen.has(name.toLowerCase())) return;
      seen.add(name.toLowerCase());
      const title = el.getAttribute('title') || '';
      const desc = stripEmoji(el.getAttribute('data-desc') || '');
      out.push({ el, name, safe: !DENY.test(name) && !el.classList.contains('danger'),
        help: el.getAttribute('data-assistant-help') || el.getAttribute('aria-description') || (desc && desc !== name ? desc : '') || (title && stripEmoji(title) !== name ? title : '') });
    });
    return out.slice(0, 30);
  }
  const stateOf = (el) => {
    const v = el.getAttribute('aria-pressed') ?? el.getAttribute('aria-checked');
    return v === 'true' ? 'Ahora mismo está activada.' : v === 'false' ? 'Ahora mismo está desactivada.' : '';
  };
  function spot(el) {
    if (st.spot) st.spot.classList.remove('la-spot');
    st.spot = el; el.classList.add('la-spot');
    el.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
  }
  async function tour() {
    stop(); const token = st.token;
    const items = discover();
    if (!items.length) { caption('No he encontrado opciones en esta pantalla.'); await say('No he encontrado opciones en esta pantalla.', token); return menu(); }
    const intro = `Hay ${items.length} opciones. Te iré preguntando por cada una; puedes activarla, saltarla o terminar.`;
    caption(intro); await say(intro, token); if (token !== st.token) return;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      spot(it.el); progress(`Opción ${i + 1} de ${items.length}`);
      let detail = [it.help, stateOf(it.el)].filter(Boolean).join(' ');
      for (;;) {
        const q = `${it.name}. ${detail} ${it.safe ? '¿Quieres activarla ahora?' : 'Esta opción no la activo yo; úsala tú cuando la necesites.'}`.replace(/\s+/g, ' ');
        const id = await ask(q, [
          ...(it.safe ? [{ id: 'yes', label: 'Sí, actívala' }] : []),
          { id: 'next', label: i === items.length - 1 ? 'Terminar recorrido' : 'Siguiente' },
          { id: 'explain', label: 'Repetir' },
          { id: 'stop', label: 'Salir' }], token);
        if (token !== st.token || id === null) return;
        if (id === 'explain') { detail = [it.help || 'No tengo más detalles.', stateOf(it.el), adaptPace()].join(' '); continue; }
        if (id === 'yes') { it.el.click(); await sleep(400); caption(`Hecho: ${it.name}.`); await say(`Hecho: ${it.name}.`, token); if (token !== st.token) return; }
        if (id === 'stop') return menu();
        break;
      }
    }
    const fin = 'Eso es todo el recorrido.'; caption(fin); await say(fin, token);
    if (token === st.token) menu();
  }

  /* ── Repaso de sesiones guardadas ────────────────────────────────────── */
  const P = { steps: [], i: 0, paused: false };
  const showStep = (s) => {
    caption(s.ts ? `[${s.ts}] ${s.text}` : s.text);
    progress(`Paso ${s.i + 1} de ${P.steps.length}`);
  };
  async function play(token) {
    while (P.i < P.steps.length) {
      if (token !== st.token) return;
      const s = P.steps[P.i]; showStep(s);
      await say(s.say, token);
      if (token !== st.token) return;
      P.i++;
      await sleep(300 / st.rate);
    }
    if (token !== st.token) return;
    ui.controls.hidden = true; progress('');
    const fin = 'Fin del repaso.'; caption(fin); await say(fin, token);
    if (token === st.token) menu();
  }
  function restart() {                      // salto manual: invalida el bucle y arranca otro
    st.token++; cancelSpeech();
    P.i = Math.max(0, Math.min(P.i, P.steps.length - 1));
    showStep(P.steps[P.i]);
    if (!P.paused) play(st.token);
  }
  async function replay() {
    stop(); let token = st.token;
    caption('Buscando sesiones guardadas…');
    let sessions = [];
    try { sessions = (await (await fetch('/assistant/logs?limit=20')).json()).sessions || []; }
    catch (e) { caption('No he podido leer las sesiones guardadas.'); await say('No he podido leer las sesiones guardadas.', token); return menu(); }
    if (token !== st.token) return;
    const vacias = sessions.filter((s) => !s.entries).length;
    sessions = sessions.filter((s) => s.entries).slice(0, 6);
    if (!sessions.length) { const t = vacias ? 'Las sesiones guardadas no tienen ninguna intervención todavía.' : 'Todavía no hay sesiones guardadas.'; caption(t); await say(t, token); return menu(); }
    const byId = Object.fromEntries(sessions.map((s) => [s.id, s]));
    const pick = await ask(`¿Qué sesión quieres repasar?${vacias ? ` (He ocultado ${vacias === 1 ? 'una sesión vacía' : vacias + ' sesiones vacías'}.)` : ''}`,
      [...sessions.map((s) => ({ id: s.id, label: s.corta || s.label })), { id: 'back', label: 'Volver' }], token, '¿Qué sesión quieres repasar?');
    if (token !== st.token || pick === null) return;
    if (pick === 'back') return menu();
    const mode = await ask('¿Quieres un resumen narrado de unas líneas o el paso a paso de todo lo que se dijo?', [{ id: 'resumen', label: 'Resumen narrado' }, { id: 'completo', label: 'Paso a paso' }, { id: 'back', label: 'Volver' }], token);
    if (token !== st.token || mode === null) return;
    if (mode === 'back') return replay();
    let data;
    try { data = await (await fetch(`/assistant/logs/${encodeURIComponent(pick)}/narration?mode=${mode}`)).json(); }
    catch (e) { data = null; }
    if (!data || !Array.isArray(data.steps) || !data.steps.length) { caption('No he podido preparar esa sesión.'); return menu(); }
    P.steps = data.steps; P.i = 0; P.paused = false; ui.pause.textContent = 'Pausar';
    ui.controls.hidden = false; ui.actions.replaceChildren();
    token = ++st.token; play(token);
    if (userActive() && st.userOpened) ui.pause.focus();
  }
  r('pause').addEventListener('click', () => {
    P.paused = !P.paused; ui.pause.textContent = P.paused ? 'Reanudar' : 'Pausar';
    st.token++; cancelSpeech();
    if (!P.paused) play(st.token);
  });
  r('prev').addEventListener('click', () => { P.i -= 1; restart(); });
  r('next').addEventListener('click', () => { P.i += 1; restart(); });
  r('stop').addEventListener('click', () => menu());


  /* ── Computación cognitiva (spec 003) ────────────────────────────────── */
  async function api(path, body, headers) {
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(headers || {}) }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(typeof data.detail === 'string' ? data.detail : 'Petición no válida'); e.status = res.status; throw e; }
    return data;
  }
  function currentEntries() {            // sesión en curso, con el texto completo (localStorage de la app)
    try {
      const raw = JSON.parse(localStorage.getItem('aula.session.entries') || '[]');
      if (!Array.isArray(raw)) return [];
      // Formato de la app: {kind:'audio'|'visual'|'fusion', text, ts:'HH:MM:SS', speaker:{name,confidence}|null}
      return raw.slice(-150).filter((e) => e && e.kind !== 'fusion').map((e) => {
        const sp = e.speaker && typeof e.speaker === 'object' ? e.speaker.name : e.speaker;
        const who = e.kind === 'visual' ? 'pizarra' : (sp || 'sin identificar');
        return { who: String(who).slice(0, 60), text: String(e.text || '').slice(0, 4000),
                 ts: String(e.ts || '').slice(0, 40), kind: String(e.kind || '').slice(0, 20) };
      }).filter((e) => e.text.trim());
    } catch (err) { return []; }
  }
  async function ensureCloud(token) {    // consentimiento explícito antes de enviar nada fuera
    if (profile.cloud !== null) return profile.cloud;
    const a = await ask('Para responder mejor puedo usar inteligencia artificial en la nube. Enviaría fragmentos cortos de tus sesiones a Groq. ¿Lo permites?',
      [{ id: 'yes', label: 'Sí, permitir' }, { id: 'no', label: 'No, solo en local' }], token);
    if (token !== st.token || a === null) return null;
    profile.cloud = a === 'yes'; saveProfile(); r('cloud').checked = profile.cloud;
    return profile.cloud;
  }
  const STOPW = new Set(['el', 'la', 'los', 'las', 'de', 'del', 'al', 'un', 'una', 'modo', 'opcion', 'boton', 'que', 'por', 'favor']);
  function findControl(text) {
    const q = norm(text).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOPW.has(w));
    if (!q.length) return null;
    let best = null; let bs = 0;
    discover().forEach((it) => {
      const n = norm(`${it.name} ${it.help}`);
      const sc = q.filter((w) => n.includes(w.replace(/s$/, ''))).length;
      if (sc > bs) { bs = sc; best = it; }
    });
    return best;
  }
  function activate(it, want) {
    const cur = it.el.getAttribute('aria-pressed') ?? it.el.getAttribute('aria-checked');
    if (cur !== null && (cur === 'true') === want) return 'already';
    it.el.click(); return 'clicked';
  }
  function adaptPace() {                  // adaptación: si repites mucho, bajo la velocidad y te lo digo
    profile.repeats += 1; saveProfile();
    if (profile.repeats === 3 && st.rate > 0.8) {
      st.rate = 0.8; r('rate').value = '0.8'; ls.set(K.rate, '0.8');
      return 'He bajado un poco la velocidad porque has repetido varias veces; puedes cambiarla abajo.';
    }
    return '';
  }

  /* Comprensión de órdenes en lenguaje natural (local, sin IA) */
  const VERB_ON = /\b(activa|activar|activame|enciende|pon|ponme|abre|muestra)\b/;
  const VERB_OFF = /\b(desactiva|desactivar|apaga|quita|oculta|cierra)\b/;
  const VERB_FORGET = /(deja de|no actives|olvida|ya no actives)/;
  function route(text) {
    const t = norm(text);
    if (VERB_FORGET.test(t)) { const it = findControl(t.replace(VERB_FORGET, ' ')); if (it) return { type: 'forget', it }; }
    const on = VERB_ON.test(t); const off = VERB_OFF.test(t);
    if (on || off) {
      const it = findControl(t.replace(VERB_ON, ' ').replace(VERB_OFF, ' '));
      if (it) return { type: 'toggle', it, want: !off };
    }
    const rc = t.match(/cuando (?:vimos|hablamos|se hablo|se dijo|salio|tratamos|dimos)(?: (?:de|del|sobre|la|el|los|las|lo))* (.{3,60}?)\??$/);
    if (rc) return { type: 'recall', term: rc[1].trim() };
    const pf = Object.keys(ACCESS).find((k) => k !== 'ninguno' && ACCESS[k].re.test(t));
    if (/perfil/.test(t) || (pf && /(activa|pon|usa|modo|perfil)/.test(t))) return { type: 'access', kind: pf || null };
    const zs = /\b(pomodoro|jardin|cabana|juegos?|jugar|zona de estudio|oca|sopa de letras)\b/.exec(t);
    if (zs) return { type: 'estudio', tab: zs[1] === 'pomodoro' ? 'estudio' : zs[1] === 'jardin' ? 'jardin' : zs[1] === 'cabana' ? 'cabana' : 'juegos' };
    if (/(analytics|analitica|panel de datos|graficas|graficos|analisis de (mis |las )?(datos|clases))/.test(t)) return { type: 'analytics' };
    if (/(consej|estadistic|como voy|calidad|analiz)/.test(t)) return { type: 'insights' };
    if (/(tarjeta|repaso espaciado)/.test(t)) return { type: 'cards' };
    if (/apunte/.test(t)) return { type: 'notes' };
    if (/\btemas?\b/.test(t)) return { type: 'topics' };
    if (/(aula en vivo|subtitulos en directo|en directo)/.test(t)) return { type: 'live' };
    if (/(glosario|preguntas de repaso|puntos clave|tareas pendientes|estudi|examen)/.test(t)) {
      return { type: 'study', kind: /glosario/.test(t) ? 'glosario' : /tarea/.test(t) ? 'tareas' : /punto/.test(t) ? 'puntos' : 'preguntas' };
    }
    if (/(recorr|tour|que opciones|para que sirve|explicame las opciones)/.test(t)) return { type: 'tour' };
    if (/(repasa|repasar|reproduce|lee la sesion|leeme la sesion|sesiones guardadas)/.test(t)) return { type: 'replay' };
    if (/(que puedes hacer|como funcionas)/.test(t)) return { type: 'help' };
    if (/\b(adios|salir|terminar|cerrar|volver)\b/.test(t) && t.split(' ').length <= 3) return { type: 'back' };
    return { type: 'ask' };
  }

  /* Conversación */
  const showSources = (list) => {
    ui.sources.replaceChildren();
    (list || []).slice(0, 4).forEach((s) => ui.sources.append(h('li', {}, `[${s.n}] ${s.ts ? s.ts.slice(-8, -3) + ' · ' : ''}${s.who || '—'}: ${s.text.slice(0, 120)}`)));
    ui.sources.hidden = !(list && list.length);
  };
  function readInput() {
    return new Promise((resolve) => {
      st.pendingInput = resolve; ui.form.hidden = false; ui.q.value = '';
      if (userActive()) ui.q.focus();
    });
  }
  async function chat(inicial) {
    stop(); const token = st.token;
    const hint = 'Pregúntame sobre tus sesiones o dime qué hacer. Por ejemplo: «¿qué dijo Fernando de la pizarra?» o «activa el chat flotante».';
    caption(hint);
    for (;;) {
      let text;
      if (inicial) { text = String(inicial).slice(0, 300); inicial = null; caption(`Has dicho: «${text}»`); } else text = await readInput();
      if (token !== st.token) return;
      if (text === null) return menu();
      showSources([]);
      // spec 031: una orden de la app escrita o dicha aquí también vale («saca una foto», «modo compañero»)
      const O = window.AulaOrdenes;
      try { const JG = window.LumiJuegos; const rj = JG && JG.oir(text, { origen: 'lumi' }); if (rj) { caption('✔ ' + rj.msg); close(); return; } } catch (e) { /* spec 036 */ }
      try { const Q = window.AulaQuien; const rq = Q && Q.oir(text, { origen: 'lumi' }); if (rq) { caption('✔ ' + rq.msg); close(); return; } } catch (e) { /* spec 035 */ }
      if (O && (O.pendiente() || (route(text).type === 'ask' && (O.interpretar(text).score || 0) >= 0.8))) {
        const r = O.procesar(text, { origen: 'lumi' });
        if (r.estado !== 'nada') { caption(r.msg); say(r.msg, token); continue; }
      }
      const act = route(text);
      if (act.type === 'back') return menu();
      if (act.type === 'tour') { tour(); return; }
      if (act.type === 'replay') { replay(); return; }
      if (act.type === 'insights') { showInsights(); return; }
      if (act.type === 'study') { study(act.kind); return; }
      if (act.type === 'cards') { reviewCards(); return; }
      if (act.type === 'notes') { notesFlow(); return; }
      if (act.type === 'topics') { topicsFlow(); return; }
      if (act.type === 'live') { liveFlow(); return; }
      if (act.type === 'access') { accessFlow(act.kind); return; }
      if (act.type === 'analytics') { openAnalytics(); return; }
      if (act.type === 'estudio') { openEstudio(act.tab); return; }
      if (act.type === 'recall') { recallFlow(act.term); return; }
      let msg = '';
      if (act.type === 'help') {
        msg = 'Puedo recorrer las opciones, activarlas por ti, repasar sesiones, responder preguntas sobre lo que se dijo, darte consejos y preparar preguntas de estudio.';
      } else if (act.type === 'forget') {
        profile.autostart = profile.autostart.filter((l) => { const c = findControl(l); return !(c && c.el === act.it.el); });
        saveProfile(); msg = `Listo, ya no activaré ${act.it.name} al iniciar.`;
      } else if (act.type === 'toggle') {
        if (!act.it.safe) msg = `${act.it.name} no la activo yo; úsala tú cuando la necesites.`;
        else msg = activate(act.it, act.want) === 'already' ? `${act.it.name} ya estaba ${act.want ? 'activada' : 'desactivada'}.` : `Hecho: ${act.want ? 'activo' : 'desactivo'} ${act.it.name}.`;
      } else {
        ui.status.textContent = 'Pensando…';
        const cloud = await ensureCloud(token);
        if (token !== st.token) return;
        try {
          const d = await api('/assistant/ask', { question: text, cloud: cloud === true, style: profile.easy ? 'facil' : 'normal', history: st.history.slice(-6), entries: currentEntries() });
          st.history.push({ role: 'user', text: text.slice(0, 600) }, { role: 'lumi', text: d.answer.slice(0, 600) });
          msg = d.answer; showSources(d.sources);
          progress(d.mode === 'llm' ? 'Respuesta generada con IA a partir de tus sesiones' : d.degraded ? 'La IA no respondió: respuesta local' : 'Respuesta local (sin IA)');
        } catch (e) { msg = `No he podido consultar las sesiones: ${e.message}`; }
        ui.status.textContent = 'Lista para ayudarte';
      }
      caption(msg); say(msg, token);       // sin await: puedes escribir otra cosa mientras hablo
    }
  }
  ui.form.addEventListener('submit', (e) => {
    e.preventDefault(); const v = ui.q.value.trim();
    if (v && st.pendingInput) { const p = st.pendingInput; st.pendingInput = null; p(v.slice(0, 300)); ui.q.value = ''; }
  });
  r('back').addEventListener('click', () => { if (st.pendingInput) { const p = st.pendingInput; st.pendingInput = null; p(null); } });
  r('mic').addEventListener('click', async () => {
    const t = await listen();
    if (t) { ui.q.value = t; ui.form.requestSubmit(); }
    else if (st.micError) caption('No puedo usar el micrófono ahora (¿están activos los comandos de voz de la app?). Escribe tu pregunta.');
  });
  panel.addEventListener('keydown', (e) => { if (/^(INPUT|SELECT)$/.test(e.target.tagName)) e.stopPropagation(); });   // los atajos de la app no deben robar teclas

  /* Consejos y preferencias aprendidas */
  function applyAutostart(label) {
    if (!profile.autostart.includes(label)) profile.autostart.push(label);
    saveProfile();
    const it = findControl(label);
    if (it && it.safe && it.el.getAttribute('aria-pressed') === 'false') { it.el.click(); return `Hecho. Activo ${label} ahora y al iniciar.`; }
    return `Hecho. Lo intentaré al iniciar; si la opción no informa de su estado, no puedo comprobarlo y la dejaré como está.`;
  }
  function enableArchive() {
    profile.archive = true; saveProfile(); r('archive').checked = true; archSig = ''; startSync();
    return 'Hecho. Guardaré el texto completo de tus sesiones solo en este equipo. Puedes borrarlo cuando quieras desde Más, Borrar el texto guardado.';
  }
  function runAutostart() {
    const done = [];
    profile.autostart.forEach((label) => {
      const it = findControl(label);
      if (it && it.safe && it.el.getAttribute('aria-pressed') === 'false') { it.el.click(); done.push(label); }
    });
    st.autoNote = done.length ? `He activado ${done.join(' y ')}, como preferiste.` : '';
  }
  async function showInsights() {
    stop(); const token = st.token;
    let list = [];
    try { list = ((await (await fetch('/assistant/insights' + (profile.archive ? '?archive=1' : ''))).json()).insights) || []; } catch (e) { list = []; }
    if (token !== st.token) return;
    if (!list.length) { const t = 'Aún no tengo datos suficientes para darte consejos.'; caption(t); await say(t, token); return menu(); }
    for (let i = 0; i < list.length; i++) {
      const it = list[i]; progress(`Consejo ${i + 1} de ${list.length}`);
      const auto = !!it.action;
      const a = await ask(it.text, [...(auto ? [{ id: 'yes', label: 'Sí, hazlo' }] : []),
        { id: 'next', label: i === list.length - 1 ? 'Terminar' : 'Siguiente' }, { id: 'stop', label: 'Salir' }], token);
      if (token !== st.token || a === null) return;
      if (a === 'stop') return menu();
      if (a === 'yes') { const m = it.action.type === 'archive_on' ? enableArchive() : applyAutostart(it.action.label); caption(m); await say(m, token); if (token !== st.token) return; }
    }
    return menu();
  }

  /* Estudio: puntos clave, preguntas, glosario, tareas */
  function startPlayer(steps, token) {
    P.steps = steps; P.i = 0; P.paused = false; ui.pause.textContent = 'Pausar';
    ui.controls.hidden = false; ui.actions.replaceChildren();
    play(++st.token);
  }
  async function study(kind) {
    stop(); let token = st.token;
    const ok = await ensureCloud(token);
    if (token !== st.token) return;
    if (!ok) { const t = 'Esta función necesita IA en la nube. Puedes permitirla abajo, en «Respuestas con IA».'; caption(t); await say(t, token); return menu(); }
    if (!kind) {
      kind = await ask('¿Qué quieres preparar?', [{ id: 'preguntas', label: 'Preguntas de estudio' }, { id: 'puntos', label: 'Puntos clave' },
        { id: 'glosario', label: 'Glosario' }, { id: 'tareas', label: 'Tareas pendientes' }, { id: 'back', label: 'Volver' }], token);
      if (token !== st.token || kind === null) return;
      if (kind === 'back') return menu();
    }
    let sessions = [];
    try { sessions = (await (await fetch('/assistant/logs?limit=3')).json()).sessions || []; } catch (e) { sessions = []; }
    const cur = currentEntries();
    const src = await ask('¿De qué sesión?', [...(cur.length ? [{ id: '__cur', label: 'Sesión actual' }] : []),
      ...sessions.map((s) => ({ id: s.id, label: s.label })), { id: 'back', label: 'Volver' }], token);
    if (token !== st.token || src === null) return;
    if (src === 'back') return study();
    caption('Preparando…'); ui.status.textContent = 'Pensando…';
    let d;
    try { d = await api('/assistant/generate', { kind, cloud: true, ...(src === '__cur' ? { entries: cur } : { log_id: src }) }); }
    catch (e) { ui.status.textContent = 'Lista para ayudarte'; const t = `No he podido prepararlo: ${e.message}`; caption(t); await say(t, token); return menu(); }
    ui.status.textContent = 'Lista para ayudarte';
    if (token !== st.token) return;
    if (kind === 'preguntas' && d.qa && d.qa.length) {
      for (let i = 0; i < d.qa.length; i++) {
        progress(`Pregunta ${i + 1} de ${d.qa.length}`);
        const a = await ask(`Pregunta: ${d.qa[i].q}`, [{ id: 'yes', label: 'Ver respuesta' }, { id: 'next', label: 'Saltar' }, { id: 'stop', label: 'Salir' }], token);
        if (token !== st.token || a === null) return;
        if (a === 'stop') return menu();
        if (a === 'yes') {
          const b = await ask(`Respuesta: ${d.qa[i].a}`, [{ id: 'next', label: i === d.qa.length - 1 ? 'Terminar' : 'Siguiente' }, { id: 'stop', label: 'Salir' }], token);
          if (token !== st.token || b === null) return;
          if (b === 'stop') return menu();
        }
      }
      const sv = await ask('¿Guardo estas preguntas como tarjetas para repasarlas con repetición espaciada?',
        [{ id: 'yes', label: 'Sí, guardar' }, { id: 'no', label: 'No' }], token);
      if (token !== st.token || sv === null) return;
      if (sv === 'yes') {
        try {
          const c = await api('/assistant/cards', { deck: `Sesión del ${new Date().toLocaleDateString('es-ES')}`.slice(0, 80), items: d.qa });
          await tell(`Guardadas ${c.added} tarjetas.`, token);
        } catch (e) { await tell('No he podido guardarlas.', token); }
      }
      if (token === st.token) menu();
      return;
    }
    startPlayer(d.steps, token);
  }

  /* Avisos inteligentes: detecta referencias a la pizarra y ofrece capturarla */
  const DEIXIS = /(mirad|mirar|miren|como (veis|ven|ves)|en la pizarra|este (esquema|diagrama|grafico|dibujo|ejemplo|codigo)|esta (formula|ecuacion|imagen|tabla|diapositiva)|he escrito|voy a escribir|podeis ver)/;
  const nudge = h('div', { id: 'aula-assistant-nudge', role: 'status', hidden: '' });
  nudge.innerHTML = '<span data-n="t"></span><button type="button" data-n="yes">Capturar pizarra</button><button type="button" data-n="no">No, gracias</button>';
  document.body.append(nudge);
  let nudgeTimer = null; let syncTimer = null; let syncing = false;
  let lastNudge = 0; let nudgeCtl = null;
  let archSig = ''; let liveMark = ''; let nudgeMark = '';
  const live = { on: false, pin: '', urls: [] };
  const START_MARK = '__inicio__';                      // nunca coincide con una firma real (llevan «|»)

  /* Aula en vivo: interruptor en la barra de la app + aviso con PIN y dirección (spec 004 R14) */
  const liveBtn = h('button', { id: 'btnLive', type: 'button', class: 'sec small', 'aria-pressed': 'false', 'data-assistant-skip': '',
    'data-desc': 'Subtítulos en directo para los móviles de la clase' }, '📡 En vivo');
  const liveBar = h('div', { id: 'aula-live-bar', role: 'status', hidden: '' });
  liveBar.innerHTML = '<strong>📡 En vivo</strong> <span data-l="pin"></span> <span data-l="url"></span> <span data-l="subs"></span>' +
    '<button type="button" data-l="copy">Copiar enlace</button> <a data-l="open" target="_blank" rel="noopener">Ver como móvil</a> ' +
    '<button type="button" data-l="off">Detener</button>';
  const liveCss = document.createElement('style');
  liveCss.textContent = '#aula-live-bar{position:fixed;top:.5rem;right:.5rem;z-index:2147482999;max-width:min(40rem,calc(100vw - 1rem));display:flex;flex-wrap:wrap;gap:.4rem .6rem;align-items:center;' +
    'background:#101828;color:#fff;border:2px solid #ffd43b;border-radius:.8rem;padding:.5rem .8rem;font-size:.95rem;box-shadow:0 6px 20px rgba(0,0,0,.35)}' +
    '#aula-live-bar[hidden]{display:none}#aula-live-bar [data-l=pin]{font-size:1.4em;font-weight:700;letter-spacing:.15em;color:#ffd43b}' +
    '#aula-live-bar [data-l=url]{word-break:break-all;font-family:ui-monospace,monospace;font-size:.85em}' +
    '#aula-live-bar button,#aula-live-bar a{font:inherit;color:#fff;background:transparent;border:2px solid #9db0ff;border-radius:.5rem;padding:.2rem .6rem;min-height:2.2rem;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}' +
    '#aula-live-bar :focus-visible{outline:3px solid #ffd43b;outline-offset:2px}#btnLive[aria-pressed=true]{outline:3px solid #ffd43b}';
  document.head.append(liveCss);
  document.body.append(liveBar);
  (() => {                                       // junto a los demás modos; si la app no tiene la barra, solo Lumi
    const end = document.getElementById('btnEndClass');
    if (end && end.parentNode) end.parentNode.insertBefore(liveBtn, end);
    // Panel de analytics (spec 005): en otra pestaña para no cortar la grabación
    const an = h('a', { id: 'lnkAnalytics', href: '/analytics', target: '_blank', rel: 'noopener', class: 'sec small btn',
      'data-assistant-skip': '', style: 'text-decoration:none;display:inline-flex;align-items:center' }, '📊 Analytics');
    if (end && end.parentNode) end.parentNode.insertBefore(an, end);
    // Zona de estudio (spec 006): juegos, jardín, cabaña y pomodoro
    const es = h('a', { id: 'lnkEstudio', href: '/estudio', target: '_blank', rel: 'noopener', class: 'sec small btn',
      'data-assistant-skip': '', style: 'text-decoration:none;display:inline-flex;align-items:center' }, '🌱 Estudio');
    if (end && end.parentNode) end.parentNode.insertBefore(es, end);
    // Crónica del curso (spec 016): línea temporal, mapa, memoria, agenda y comprensión
    const cr = h('a', { id: 'lnkCronica', href: '/cronica', target: '_blank', rel: 'noopener', class: 'sec small btn',
      'data-assistant-skip': '', style: 'text-decoration:none;display:inline-flex;align-items:center' }, '🏺 Crónica');
    if (end && end.parentNode) end.parentNode.insertBefore(cr, end);
    // La biblioteca (spec 053/054): tus apuntes y lo que no cuadra con la clase
    const bi = h('a', { id: 'lnkBiblioteca', href: '/biblioteca', target: '_blank', rel: 'noopener', class: 'sec small btn',
      'data-assistant-skip': '', style: 'text-decoration:none;display:inline-flex;align-items:center' }, '📚 Biblioteca');
    if (end && end.parentNode) end.parentNode.insertBefore(bi, end);
    // El laboratorio (spec 058): avatar, galaxia de conceptos, señales y rendimiento
    const seg = document.querySelector('[aria-label="Herramientas de clase"]'); if (seg) seg.style.flexWrap = 'wrap';   // ya no caben en una fila
    const la = h('a', { id: 'lnkLaboratorio', href: '/laboratorio', target: '_blank', rel: 'noopener', class: 'sec small btn',
      'data-assistant-skip': '', style: 'text-decoration:none;display:inline-flex;align-items:center' }, '🧪 Laboratorio');
    if (end && end.parentNode) end.parentNode.insertBefore(la, end);
  })();
  const L = (n) => liveBar.querySelector(`[data-l="${n}"]`);
  let liveInfoTimer = null;
  function paintLive(info) {
    liveBtn.setAttribute('aria-pressed', String(live.on));
    liveBtn.textContent = live.on ? `📡 En vivo · ${live.pin}` : '📡 En vivo';
    liveBar.hidden = !live.on;
    if (!live.on) return;
    const url = live.urls[0] || (info && info.local_url) || '';
    L('pin').textContent = `PIN ${live.pin}`;
    L('url').textContent = url;
    L('open').href = (info && info.local_url) || url;
    L('subs').textContent = info && typeof info.subscribers === 'number' ? `· ${info.subscribers} conectados` : '';
  }
  async function setAulaLive(on) {
    try {
      const info = await api('/assistant/live/toggle', { on });
      live.on = !!info.enabled; live.pin = info.pin || ''; live.urls = info.urls || [];
      const all = currentEntries(); liveMark = all.length ? sig(all[all.length - 1]) : START_MARK;
      paintLive(info); startSync();
      clearInterval(liveInfoTimer);
      if (live.on) liveInfoTimer = setInterval(refreshLive, 5000);
      announceLive(live.on ? `Aula en vivo activada. PIN ${live.pin}.` : 'Aula en vivo desactivada.');
      return info;
    } catch (e) { announceLive('No he podido cambiar el aula en vivo.'); return null; }
  }
  async function refreshLive() {
    try {
      const info = await (await fetch('/assistant/live/info')).json();
      const was = live.on;
      live.on = !!info.enabled; live.pin = info.pin || ''; live.urls = info.urls || [];
      if (live.on !== was) { const all = currentEntries(); liveMark = all.length ? sig(all[all.length - 1]) : START_MARK; startSync(); }
      paintLive(info);
      clearInterval(liveInfoTimer);
      if (live.on) liveInfoTimer = setInterval(refreshLive, 5000);
    } catch (e) { /* servidor no disponible */ }
  }
  const announceLive = (t) => { const s = document.getElementById('livePolite'); if (s) { s.textContent = ''; requestAnimationFrame(() => { s.textContent = t; }); } };
  liveBtn.addEventListener('click', () => setAulaLive(!live.on));
  L('off').addEventListener('click', () => setAulaLive(false));
  // El panel «Compartir clase» (spec 008) usa este mismo interruptor para que los subtítulos se emitan
  window.__aulaLive = { set: setAulaLive, refresh: refreshLive, state: () => ({ on: live.on, pin: live.pin }) };
  L('copy').addEventListener('click', async () => {
    const t = `${L('url').textContent}  (PIN ${live.pin})`;
    try { await navigator.clipboard.writeText(t); L('copy').textContent = 'Copiado ✓'; } catch (e) { L('copy').textContent = 'No se pudo copiar'; }
    setTimeout(() => { L('copy').textContent = 'Copiar enlace'; }, 2000);
  });
  const hideNudge = () => { nudge.hidden = true; clearTimeout(nudgeTimer); };
  nudge.querySelector('[data-n="no"]').addEventListener('click', hideNudge);
  nudge.querySelector('[data-n="yes"]').addEventListener('click', () => { if (nudgeCtl) nudgeCtl.el.click(); hideNudge(); });
  const sig = (e) => `${e.ts}|${e.text.slice(0, 40)}`;
  const sinceMark = (all, mark) => {
    if (mark === START_MARK) return all;            // empezó con la sesión vacía: todo es nuevo
    if (!mark) return [];
    const idx = all.findLastIndex((e) => sig(e) === mark);
    return idx < 0 ? all.slice(-3) : all.slice(idx + 1);
  };
  const sessionId = () => {
    try { return (localStorage.getItem('aula.session.id') || 'actual').replace(/[^\w-]/g, '_').slice(0, 80) || 'actual'; }
    catch (e) { return 'actual'; }
  };
  let vozSig = '', vozCanal = null;
  async function sync() {
    if (syncing) return;
    syncing = true;
    try {
      const all = currentEntries(); if (!all.length) return;
      const last = sig(all[all.length - 1]);
      if (last !== vozSig) {                                   // spec 057: la página de señales enseña quién habla (otra pestaña de este navegador)
        vozSig = last;
        try { (vozCanal = vozCanal || new BroadcastChannel('aula-voz')).postMessage({ who: all[all.length - 1].who, text: all[all.length - 1].text }); } catch (e) { /* */ }
      }
      if (profile.archive) {                                   // texto completo, solo en este equipo
        const k = `${all.length}|${last}`;
        if (k !== archSig) {
          archSig = k;
          try { await api('/assistant/archive', { session_id: sessionId(), entries: all }); } catch (e) { archSig = ''; }
        }
      }
      if (live.on) {                                           // subtítulos para los móviles
        const fresh = sinceMark(all, liveMark);
        if (!fresh.length) liveMark = last;
        else {
          // spec 042: la marca solo avanza si el envío llega; si falla, se reintenta en la siguiente vuelta
          // (el servidor no repite lo que ya tenía, por si llegó y lo que se perdió fue la respuesta)
          try { await api('/assistant/live/push', { entries: fresh.slice(-50).map((e) => ({ who: e.who, text: e.text, ts: e.ts })) }, { 'X-Live-Pin': live.pin }); liveMark = last; }
          catch (e) { /* sin red: se reintenta */ }
        }
      }
      if (profile.alerts) {                                    // aviso: «¿capturo la pizarra?»
        const fresh = sinceMark(all, nudgeMark); nudgeMark = last;
        if (fresh.some((e) => e.kind !== 'visual' && DEIXIS.test(norm(e.text))) && Date.now() - lastNudge >= 90000) {
          const ctl = findControl('capturar pizarra');
          if (ctl) {
            lastNudge = Date.now(); nudgeCtl = ctl;
            nudge.querySelector('[data-n="t"]').textContent = 'Parece que se refieren a la pizarra. ¿La capturo?';
            nudge.hidden = false; clearTimeout(nudgeTimer); nudgeTimer = setTimeout(hideNudge, 15000);
          }
        }
      }
    } finally { syncing = false; }
  }
  // spec 042: cada frase nueva sale enseguida hacia los móviles, sin esperar al temporizador (que Chrome frena
  // mucho si la app está en otra pestaña, p. ej. mirando el vídeo que se comparte)
  let syncPronto = 0;
  window.addEventListener('aula:entrada', () => {
    if (!live.on) return;
    clearTimeout(syncPronto);
    syncPronto = setTimeout(function otra() { if (syncing) { syncPronto = setTimeout(otra, 400); return; } sync().catch(() => {}); }, 250);
  });
  function startSync() {
    clearInterval(syncTimer); syncTimer = null;
    if (!(profile.archive || profile.alerts || live.on)) return;
    const all = currentEntries(); nudgeMark = all.length ? sig(all[all.length - 1]) : START_MARK;
    syncTimer = setInterval(() => { sync().catch(() => {}); }, 3000);
    sync().catch(() => {});
  }
  r('cloud').addEventListener('change', (e) => { profile.cloud = e.target.checked; saveProfile(); });
  r('alerts').addEventListener('change', (e) => { profile.alerts = e.target.checked; saveProfile(); startSync(); if (!profile.alerts) hideNudge(); });
  r('archive').addEventListener('change', (e) => { profile.archive = e.target.checked; saveProfile(); archSig = ''; startSync(); });
  r('easy').addEventListener('change', (e) => { profile.easy = e.target.checked; saveProfile(); });

  /* Más funciones: repaso espaciado, apuntes, temas, aula en vivo y borrado del texto guardado */
  const tell = async (t, token) => { caption(t); await say(t, token); };
  async function more() {
    stop(); const token = st.token;
    const due = (st.insights && st.insights.cards && st.insights.cards.due) || 0;
    const id = await ask('¿Qué más quieres hacer?', [
      { id: 'cards', label: due ? `Repaso espaciado (${due})` : 'Repaso espaciado' },
      { id: 'notes', label: 'Apuntes de una sesión' }, { id: 'topics', label: 'Temas frecuentes' },
      { id: 'analytics', label: '📊 Analytics de mis clases' },
      { id: 'estudio', label: '🌱 Juegos, jardín y pomodoro' },
      { id: 'access', label: `Perfil de accesibilidad (${ACCESS[profile.access] ? ACCESS[profile.access].label : 'Sin perfil'})` },
      { id: 'live', label: live.on ? 'Aula en vivo (activa)' : 'Aula en vivo' },
      { id: 'wipe', label: 'Borrar el texto guardado' }, { id: 'back', label: 'Volver' }], token);
    if (token !== st.token || id === null) return;
    if (id === 'cards') return reviewCards();
    if (id === 'notes') return notesFlow();
    if (id === 'topics') return topicsFlow();
    if (id === 'access') return accessFlow();
    if (id === 'analytics') return openAnalytics();
    if (id === 'estudio') return openEstudio('hoy');
    if (id === 'live') return liveFlow();
    if (id === 'wipe') return wipeFlow();
    return menu();
  }
  async function reviewCards() {
    stop(); const token = st.token;
    let cards = [];
    try { cards = (await (await fetch('/assistant/cards/due?limit=10')).json()).cards || []; } catch (e) { cards = []; }
    if (token !== st.token) return;
    if (!cards.length) {
      await tell('No tienes tarjetas pendientes. Genera preguntas de estudio y guárdalas como tarjetas.', token);
      if (token === st.token) more();
      return;
    }
    let n = 0;
    for (let i = 0; i < cards.length; i++) {
      progress(`Tarjeta ${i + 1} de ${cards.length}`);
      const a = await ask(`Pregunta: ${cards[i].q}`, [{ id: 'yes', label: 'Ver respuesta' }, { id: 'stop', label: 'Salir' }], token);
      if (token !== st.token || a === null) return;
      if (a === 'stop') break;
      const g = await ask(`Respuesta: ${cards[i].a}. ¿Cómo te ha ido?`, [
        { id: 'again', label: 'Otra vez' }, { id: 'hard', label: 'Difícil' }, { id: 'good', label: 'Bien' }, { id: 'easy', label: 'Fácil' }], token);
      if (token !== st.token || g === null) return;
      try { await api(`/assistant/cards/${cards[i].id}/review`, { grade: { again: 1, hard: 3, good: 4, easy: 5 }[g] }); n++; }
      catch (e) { /* se reintentará otro día */ }
    }
    if (token !== st.token) return;
    await tell(`Has repasado ${n} ${n === 1 ? 'tarjeta' : 'tarjetas'}.`, token);
    if (token === st.token) menu();
  }
  async function notesFlow() {
    stop(); const token = st.token;
    let sessions = [];
    try { sessions = (await (await fetch('/assistant/logs?limit=5')).json()).sessions || []; } catch (e) { sessions = []; }
    const opts = [...(currentEntries().length ? [{ id: '__cur', label: 'Sesión actual' }] : []),
      ...sessions.filter((x) => x.session_id).map((x) => ({ id: x.session_id, label: x.label })), { id: 'back', label: 'Volver' }];
    const pick = await ask('¿De qué sesión quieres los apuntes? Se descargan como un archivo Markdown.', opts, token);
    if (token !== st.token || pick === null) return;
    if (pick === 'back') return more();
    if (pick === '__cur' && !profile.archive) {
      await tell('Para los apuntes de la sesión actual, activa en Ajustes «Guardar texto completo en este equipo».', token);
      if (token === st.token) more();
      return;
    }
    const sid = pick === '__cur' ? sessionId() : pick;
    try {
      const res = await fetch(`/assistant/notes/${encodeURIComponent(sid)}?download=1`);
      if (!res.ok) throw new Error(res.status === 404 ? 'no hay datos de esa sesión' : 'error al prepararlos');
      const url = URL.createObjectURL(await res.blob());
      const a = h('a', { href: url, download: `apuntes_${sid}.md` });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      await tell('Listo, he descargado los apuntes.', token);
    } catch (e) { await tell(`No he podido: ${e.message}.`, token); }
    if (token === st.token) menu();
  }
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const fecha = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${+m[3]} de ${MESES[+m[2] - 1]}` : iso; };
  async function openAnalytics() {
    stop(); const token = st.token;
    const w = window.open('/analytics', '_blank');          // con «noopener» devolvería siempre null
    if (w) w.opener = null;
    await tell(w === null ? 'Tu navegador ha bloqueado la ventana. Abre el enlace «📊 Analytics» de la barra.' :
      'He abierto el panel de analytics en otra pestaña: temas, palabras clave, quién habla, ritmo y legibilidad de tus clases.', token);
    if (token === st.token) menu();
  }
  async function openEstudio(tab) {
    stop(); const token = st.token;
    const w = window.open('/estudio#' + (tab || 'hoy'), '_blank');
    if (w) w.opener = null;
    await tell(w === null ? 'Tu navegador ha bloqueado la ventana. Abre el enlace «🌱 Estudio» de la barra.' :
      'He abierto la zona de estudio en otra pestaña: juegos, tu jardín, la cabaña y el pomodoro. Cada acierto hace crecer una planta.', token);
    if (token === st.token) menu();
  }
  async function recallFlow(term) {
    stop(); const token = st.token;
    let d = null;
    try { d = await (await fetch('/assistant/recall?term=' + encodeURIComponent(term))).json(); } catch (e) { d = null; }
    if (token !== st.token) return;
    const ss = (d && d.sessions) || [];
    let msg;
    if (!ss.length) msg = `No encuentro «${term}» en las sesiones guardadas.`;
    else {
      msg = `«${term}» lo vimos por primera vez el ${fecha(ss[0].first)}`;
      if (ss.length > 1) msg += `, y aparece en ${ss.length} sesiones; la última, el ${fecha(ss[ss.length - 1].first)}`;
      msg += `. Por ejemplo: ${ss[0].example}`;
    }
    await tell(msg, token);
    if (token === st.token) menu();
  }
  async function accessFlow(kind) {
    stop(); const token = st.token;
    if (!kind) {
      kind = await ask('Elige un perfil. Cambia la letra, el ritmo y la cantidad de información.',
        [...Object.keys(ACCESS).map((k) => ({ id: k, label: ACCESS[k].label + (profile.access === k ? ' ✓' : '') })), { id: 'back', label: 'Volver' }], token);
      if (token !== st.token || kind === null) return;
      if (kind === 'back') return more();
    }
    applyAccess(kind, true);
    await tell(ACCESS[kind].said, token);
    if (token === st.token) menu();
  }
  async function topicsFlow() {
    stop(); const token = st.token;
    let t = [];
    try { t = (await (await fetch('/assistant/topics?limit=8')).json()).topics || []; } catch (e) { t = []; }
    if (token !== st.token) return;
    await tell(t.length ? 'Los temas más frecuentes son: ' + t.map((x) => `${x.term}, ${x.count} veces${x.first ? ', desde el ' + fecha(x.first) : ''}`).join('; ') + '.'
                        : 'Aún no hay suficiente texto para detectar temas.', token);
    if (token === st.token) more();
  }
  async function liveFlow() {
    stop(); const token = st.token;
    if (live.on) {
      const a = await ask(`El aula en vivo está activa (PIN ${live.pin}). ¿La detengo?`, [{ id: 'yes', label: 'Sí, detener' }, { id: 'back', label: 'Dejarla' }], token);
      if (token !== st.token || a === null) return;
      if (a === 'yes') { await setAulaLive(false); await tell('Aula en vivo detenida. Los móviles ya no ven nada.', token); }
      if (token === st.token) more();
      return;
    }
    const a = await ask('Aula en vivo envía los subtítulos de la clase a los móviles de tu red, protegidos con un PIN. ¿La activo?',
      [{ id: 'yes', label: 'Sí, activar' }, { id: 'back', label: 'Volver' }], token);
    if (token !== st.token || a === null) return;
    if (a !== 'yes') return more();
    const info = await setAulaLive(true);
    if (token !== st.token) return;
    if (!info) { await tell('No he podido activarla.', token); if (token === st.token) more(); return; }
    const where = live.urls.length ? live.urls.join('  ·  ') : info.local_url;
    const b = await ask(`Aula en vivo activa. Los móviles de la misma red abren: ${where}. PIN: ${info.pin}.`, [{ id: 'back', label: 'Volver' }], token,
      `Aula en vivo activa. El PIN es ${info.pin.split('').join(' ')}. La dirección está en pantalla.`);
    if (token === st.token && b !== null) more();
  }
  async function wipeFlow() {
    stop(); const token = st.token;
    const a = await ask('Voy a borrar el texto completo guardado en este equipo. Las tarjetas y los registros de clase no se tocan. ¿Seguro?',
      [{ id: 'back', label: 'No, cancelar' }, { id: 'yes', label: 'Sí, borrar' }], token);
    if (token !== st.token || a === null) return;
    if (a === 'yes') {
      try {
        const d = await (await fetch('/assistant/archive', { method: 'DELETE' })).json();
        profile.archive = false; saveProfile(); r('archive').checked = false; archSig = ''; startSync();
        await tell(`Borradas ${d.deleted} frases, y he desactivado el guardado.`, token);
      } catch (e) { await tell('No he podido borrar.', token); }
    }
    if (token === st.token) more();
  }

  /* ── Arrastrables en todos los modos: burbuja de Lumi y barra «En vivo» ── */
  // Ratón, dedo o teclado (flechas con el foco en el elemento; Mayús = pasos largos; Inicio = volver a su sitio).
  // Un clic normal sigue funcionando: solo se arrastra si el puntero se mueve más de 6 px.
  const dragCss = document.createElement('style');
  dragCss.textContent = '#aula-assistant-fab{cursor:grab;touch-action:none}' +
    '#aula-live-bar{touch-action:none}#aula-live-bar .la-grip{cursor:grab;user-select:none;font-size:1.1em;opacity:.85;padding:0 .15rem;border-radius:.3rem}' +
    '#aula-live-bar .la-grip:focus-visible{outline:3px solid #ffd43b;outline-offset:2px}' +
    '.aula-dragging{cursor:grabbing!important;opacity:.92;transition:none!important;box-shadow:0 18px 40px rgba(0,0,0,.45)!important}';
  document.head.append(dragCss);
  function makeDraggable(el, key, { ignore = '', keyTarget = el } = {}) {
    const store = 'aula.pos.' + key;
    const place = (x, y) => {
      const r = el.getBoundingClientRect();
      const w = r.width || 60, hgt = r.height || 40;
      x = Math.min(innerWidth - w - 4, Math.max(4, x)); y = Math.min(innerHeight - hgt - 4, Math.max(4, y));
      Object.assign(el.style, { left: x + 'px', top: y + 'px', right: 'auto', bottom: 'auto' });
    };
    const save = () => { try { localStorage.setItem(store, JSON.stringify({ x: parseFloat(el.style.left), y: parseFloat(el.style.top) })); } catch (e) { /* sin almacenamiento */ } };
    const reset = () => { ['left', 'top', 'right', 'bottom'].forEach((p) => { el.style[p] = ''; }); try { localStorage.removeItem(store); } catch (e) { /* nada */ } };
    const clamp = () => { if (el.style.left && el.getClientRects().length) place(parseFloat(el.style.left), parseFloat(el.style.top)); };
    try { const p = JSON.parse(localStorage.getItem(store) || 'null'); if (p && isFinite(p.x) && isFinite(p.y)) Object.assign(el.style, { left: p.x + 'px', top: p.y + 'px', right: 'auto', bottom: 'auto' }); } catch (e) { /* posición dañada */ }
    let d = null, justDragged = false;
    // El movimiento se escucha en todo el documento: con un gesto rápido el puntero sale del elemento enseguida
    const move = (e) => {
      if (!d || e.pointerId !== d.id) return;
      if (!d.moved) {
        if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return;
        d.moved = true; el.classList.add('aula-dragging');
      }
      e.preventDefault();
      place(e.clientX - d.dx, e.clientY - d.dy);
    };
    const end = (e) => {
      if (!d || (e && e.pointerId !== d.id)) return;
      document.removeEventListener('pointermove', move, true);
      document.removeEventListener('pointerup', end, true);
      document.removeEventListener('pointercancel', end, true);
      if (d.moved) { justDragged = true; setTimeout(() => { justDragged = false; }, 0); el.classList.remove('aula-dragging'); save(); }
      d = null;
    };
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || (ignore && e.target.closest(ignore))) return;
      const r = el.getBoundingClientRect();
      d = { dx: e.clientX - r.left, dy: e.clientY - r.top, sx: e.clientX, sy: e.clientY, moved: false, id: e.pointerId };
      document.addEventListener('pointermove', move, true);
      document.addEventListener('pointerup', end, true);
      document.addEventListener('pointercancel', end, true);
    });
    el.addEventListener('click', (e) => { if (justDragged) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    keyTarget.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 64 : 16;
      const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (e.key === 'Home') { e.preventDefault(); reset(); return; }
      if (!dir || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      place(r.left + dir[0] * step, r.top + dir[1] * step); save();
    });
    if (window.ResizeObserver) new ResizeObserver(clamp).observe(el);     // al mostrarse o cambiar de tamaño
    window.addEventListener('resize', clamp);
    return { reset };
  }
  makeDraggable(fab, 'lumiFab');
  {
    const grip = h('span', { class: 'la-grip', tabindex: '0', role: 'button', 'aria-label': 'Mover la barra En vivo: flechas para moverla, Inicio para devolverla a su sitio', title: 'Arrástrame (o usa las flechas)' }, '⠿');
    liveBar.prepend(grip);
    makeDraggable(liveBar, 'liveBar', { ignore: 'button:not(.la-grip),a,[data-l=url]', keyTarget: grip });
  }
  // Si la burbuja se movió, el panel se abre desde esa esquina
  function anchorPanel() {
    ['left', 'right', 'top', 'bottom', 'maxHeight'].forEach((p) => { panel.style[p] = ''; });
    if (!fab.style.left || !fab.getClientRects().length) return;
    const r = fab.getBoundingClientRect();
    const right = r.left + r.width / 2 > innerWidth / 2, below = r.top + r.height / 2 > innerHeight / 2;
    panel.style.maxHeight = Math.max(240, below ? r.bottom - 8 : innerHeight - r.top - 8) + 'px';
    if (right) Object.assign(panel.style, { left: 'auto', right: Math.max(8, innerWidth - r.right) + 'px' });
    else panel.style.left = Math.max(8, r.left) + 'px';
    if (below) Object.assign(panel.style, { top: 'auto', bottom: Math.max(8, innerHeight - r.bottom) + 'px' });
    else Object.assign(panel.style, { bottom: 'auto', top: Math.max(8, r.top) + 'px' });
  }

  /* ── Abrir / cerrar ──────────────────────────────────────────────────── */
  function open(userInitiated) {
    st.userOpened = !!userInitiated;
    st.returnFocus = document.activeElement;
    anchorPanel();
    panel.hidden = false; fab.hidden = true;
    menu(true);
    if (userInitiated) panel.querySelector('button').focus();
  }
  function close() {
    stop(); panel.hidden = true; fab.hidden = false;
    if (st.returnFocus && document.contains(st.returnFocus) && st.userOpened) st.returnFocus.focus();
  }
  r('close').addEventListener('click', close);
  fab.addEventListener('click', () => open(true));
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  document.addEventListener('keydown', (e) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'a') { e.preventDefault(); panel.hidden ? open(true) : close(); }
  });
  r('mute').addEventListener('change', (e) => { st.muted = e.target.checked; ls.set(K.mute, st.muted ? '1' : '0'); if (st.muted) cancelSpeech(); setLive(); });
  r('rate').addEventListener('change', (e) => { st.rate = parseFloat(e.target.value) || 1; ls.set(K.rate, String(st.rate)); });
  r('optout').addEventListener('change', (e) => ls.set(K.optout, e.target.checked ? '1' : '0'));
  window.addEventListener('pagehide', () => { if (TTS) speechSynthesis.cancel(); });

  window.AulaAssistant = { open: () => open(true), close, tour, replay, chat, study, insights: showInsights, more,
    access: (k) => applyAccess(k, true), live: (on) => setAulaLive(on !== false),
    __test: { route, findControl, DEIXIS, norm, profile, currentEntries, discover, ACCESS, applyAccess } };

  /* ── PWA: la interfaz sigue abriendo sin conexión (spec 004 R9) ───────── */
  try {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  } catch (e) { /* sin PWA */ }

  /* ── Aparición al inicio ─────────────────────────────────────────────── */
  const boot = () => setTimeout(() => {
    if (window.__aulaEligiendo) { window.addEventListener('aula:modo', boot, { once: true }); return; }   // spec 033
    try { applyAccess(profile.access, false); } catch (e) { /* sin perfil */ }
    refreshLive();                                // si ya emitía (p. ej. tras recargar), sigue emitiendo
    try { runAutostart(); startSync(); } catch (e) { /* Lumi nunca debe romper la app */ }
    if (ls.get(K.optout) === '1' || (window.AulaFacil && window.AulaFacil.activo())) fab.hidden = false; else open(false);
  }, 900);
  // spec 020: si la bienvenida está en pantalla, Lumi aparece cuando se elige «Dar clase»
  const start = () => (window.__lumiHolaActiva ? window.addEventListener('lumi:aula', boot, { once: true }) : boot());
  if (document.readyState === 'complete') start(); else window.addEventListener('load', start);
})();
