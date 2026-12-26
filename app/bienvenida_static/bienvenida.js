/* Bienvenida de Lumi (spec 020 + 021 «la vida de Lumi»). La pantalla de inicio es la casa de Lumi y Lumi vive en ella
 * a su aire: tiene necesidades (energía, hambre, diversión, compañía, saber, orden), sentimientos y personalidad, y
 * elige qué hacer según la hora de un día de 4 minutos (desayunar, estudiar, regar, pintar, bailar, jugar con Michi,
 * cenar, ponerse el pijama, dormir en su cama…). Módulos: lumi_reloj · lumi_mente · lumi_mundo · lumi_cuerpo ·
 * lumi_gato · lumi_acciones (se cargan antes que este archivo).
 * Se mantiene lo de la spec 020: entrada aleatoria y saludo con voz sincronizada; ventana emergente «💬 Chatear /
 * 🏫 Dar clase» (por clic o por voz), que se esconde cuando Lumi duerme y vuelve al oír voz; si nadie elige, a los
 * 25 s llora o se enfada y a los 55 s cuenta un chiste y se echa a dormir; un toque o «hola, Lumi» lo despierta.
 * Extras: tocar a Lumi (cosquillas), a Michi o a un objeto (Lumi va a usarlo); la mirada sigue al puntero.
 * ?hola=1 fuerza la bienvenida · ?lumi=debug panel de depuración · ?lumi=sim simulación de 3 días.
 * API: window.LumiHola.{open, chat, aula}. */
(function () {
  'use strict';
  if (window.LumiHola) return;
  const q = new URLSearchParams(location.search);
  const OFF = 'lumi.hola.off', SEEN = 'lumi.hola.vista', CHAT = 'lumi.chat.historial', READ = 'lumi.chat.leer', HANDS = 'lumi.chat.manos';
  const ls = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* */ } } };
  const ss = { get: (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { /* */ } } };
  const show = q.get('hola') === '1' || (!ss.get(SEEN) && ls.get(OFF) !== '1' && q.get('hola') !== '0');
  if (show) window.__lumiHolaActiva = true;                    // assistant.js espera a «lumi:aula» para abrir su panel
  const DEBUG = q.get('lumi') === 'debug', SIM = q.get('lumi') === 'sim';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, r) => p[0] - r[0]).map((p) => p[1]);
  const norm = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  /** Spec 038: otros módulos escuchan frases (matrix, modo kawaii, «para»…); cada oyente devuelve true si la atiende. */
  const oirExtra = (t, n, via) => ((window.LumiVida && window.LumiVida.oyentes) || []).some((o) => { try { return !!o(t, n, via); } catch (e) { console.error('[Lumi]', e); return false; } });
  const noEmoji = (t) => (t || '').replace(/[\p{Extended_Pictographic}️‍]/gu, '').replace(/\s+/g, ' ').trim();
  const NS = 'http://www.w3.org/2000/svg';
  const h = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => { if (v == null) return; if (k === 'text') el.textContent = v; else if (k.startsWith('on')) el[k] = v; else el.setAttribute(k, v); });
    kids.flat().forEach((c) => c != null && el.append(c));
    return el;
  };
  const sv = (tag, attrs) => { const el = document.createElementNS(NS, tag); Object.entries(attrs || {}).forEach(([k, v]) => (k === 'text' ? (el.textContent = v) : el.setAttribute(k, v))); return el; };


  /* ── Textos ─────────────────────────────────────────────────────────────── */
  const HELLO = [
    '¡Hola, hola! Bienvenido a mi casa. Soy Lumi, tu compañero de clase: te ayudo a entender, a recordar y a que nadie se quede atrás.',
    '¡Tachááán! Soy Lumi y esta es mi casa. Escucho la clase, la convierto en texto, hago resúmenes y hasta juegos para repasar.',
    '¡Buenas! Me llamo Lumi. Pasa, pasa, estás en tu casa. Me encanta aprender contigo.',
  ];
  const HELLO_VUELTA = ['¡Has vuelto! ¡Qué alegría! Pasa, que estaba haciendo mis cosas.', '¡Hola otra vez! Te echaba de menos. Bueno, y Michi también.'];
  const ASK = (window.LumiVida && window.LumiVida.pregunta) || '¿Qué te apetece hacer hoy? Pulsa una tarjeta o dímelo: «chatear» o «dar clase». Mientras, yo voy haciendo mis cosas.';
  const MOODS = {
    angry: ['¡Ejem, ejem! ¿Hay alguien ahí? ¡Que me aburro!', 'Grrr… ¡me estoy poniendo rojo de tanto esperar!'],
    sad: ['Snif… ¿nadie quiere jugar conmigo?', 'Buaaa… bueno, vale, espero un poquito más.'],
  };
  const JOKES = [
    '¿Qué le dice un número 1 a un número 10? Para ser como yo, tienes que ser sincero.',
    '¿Por qué el libro de matemáticas está triste? Porque tiene demasiados problemas.',
    '¿Qué le dijo un semáforo a otro? No me mires, que me estoy cambiando.',
    '¿Cuál es el colmo de un astronauta? Quedarse sin espacio en la mochila.',
    '¿Qué hace una abeja en el gimnasio? ¡Zum-ba!',
    '¿Cómo se despiden los químicos? Ácido un placer.',
    '¿Qué le dice un gato a otro gato? ¡Miau-ravilloso verte!',
  ];
  const SLEEP_DIA = 'Bueno… me voy a echar una siestecita en el sillón. Cuando quieras, toca la pantalla o di «hola, Lumi».';
  const SLEEP_NOCHE = 'Ya es tarde… me voy a la cama. Cuando quieras, toca la pantalla o di «hola, Lumi».';
  const WAKE = ['¡Uy! ¡Me había quedado frito! ¿Qué hacemos?', '¡Estoy despierto, estoy despierto! ¿Chateamos o damos clase?'];
  const WAKE_NOCHE = ['¿Eh? ¿Qué pasa? Si es de noche… Bueno, ¿chateamos o damos clase?', '¡Ah! ¡Hola! Estaba soñando con galletas. ¿Qué hacemos?'];
  const T_MOOD = 25000, T_JOKE = 55000;

  /* ── Estilos ────────────────────────────────────────────────────────────── */
  const CSS = `
#lumi-hola{position:fixed;inset:0;z-index:2147483600;overflow:hidden;font-family:"Nunito","Trebuchet MS","Segoe UI",system-ui,sans-serif;color:#1d2340;background:#f3dcb8;transition:opacity .5s,transform .5s}
#lumi-hola.salir{opacity:0;transform:scale(1.06);pointer-events:none}
#lumi-hola *{box-sizing:border-box}
#lumi-hola [hidden]{display:none!important}
#lumi-hola .lh-room{position:absolute;inset:0;width:100%;height:100%}
#lumi-hola .lh-top{position:absolute;top:clamp(.5rem,2vh,1.2rem);left:50%;transform:translateX(-50%);display:grid;justify-items:center;gap:.6rem;padding:.8rem clamp(.8rem,2.5vw,1.6rem) 1rem;background:#fff;border:4px solid #3b4cca;border-radius:1.8rem;box-shadow:0 10px 0 rgba(59,76,202,.18),0 18px 40px rgba(20,25,60,.28);width:max-content;max-width:96vw;transition:opacity .45s,transform .45s cubic-bezier(.3,1.5,.5,1);animation:lh-popup .55s cubic-bezier(.3,1.6,.5,1) both}
#lumi-hola .lh-top.gone{animation:none;opacity:0;transform:translateX(-50%) translateY(-60px) scale(.7);pointer-events:none}
#lumi-hola .lh-title{margin:0;font-size:clamp(1.1rem,2.6vw,1.6rem);font-weight:800}
@keyframes lh-popup{0%{transform:translateX(-50%) scale(.3);opacity:0}100%{transform:translateX(-50%);opacity:1}}
#lumi-hola .lh-choices{display:flex;gap:clamp(.6rem,3vw,1.6rem);flex-wrap:wrap;justify-content:center}
#lumi-hola .lh-choice{font:inherit;cursor:pointer;border:4px solid transparent;border-radius:1.4rem;padding:.7rem 1.3rem .8rem;min-width:min(13.5rem,42vw);display:grid;justify-items:center;gap:.1rem;color:#1d2340;
  box-shadow:0 8px 0 rgba(0,0,0,.12),0 14px 26px rgba(40,40,90,.2);transition:transform .15s,box-shadow .15s;animation:lh-pop .5s cubic-bezier(.3,1.6,.5,1) both}
#lumi-hola .lh-choice:nth-child(2){animation-delay:.12s}
#lumi-hola .lh-choice .e{font-size:clamp(2rem,6vh,3rem);line-height:1}
#lumi-hola .lh-choice b{font-size:clamp(1.15rem,2.6vw,1.5rem)}
#lumi-hola .lh-choice small{font-size:.88rem;color:#3d4466}
#lumi-hola .lh-choice.chat{background:linear-gradient(160deg,#fff,#ffe2f0);border-color:#ff6fae}
#lumi-hola .lh-choice.aula{background:linear-gradient(160deg,#fff,#dff3ff);border-color:#2f9be6}
#lumi-hola .lh-choice:hover{transform:translateY(-4px) rotate(-1deg)}
#lumi-hola .lh-choice:active{transform:translateY(3px)}
#lumi-hola .lh-choice:focus-visible,#lumi-hola button:focus-visible{outline:5px solid #ffcc00;outline-offset:4px}
#lumi-hola .lh-say{position:absolute;max-width:min(24rem,70vw);background:#fff;border:3px solid #3b4cca;border-radius:1.2rem;padding:.6rem .9rem;font-size:clamp(.95rem,2vw,1.2rem);line-height:1.35;box-shadow:0 6px 0 rgba(59,76,202,.15);pointer-events:none;transition:opacity .25s}
#lumi-hola .lh-say:empty{opacity:0}
#lumi-hola .lh-say::after{content:"";position:absolute;top:1.1rem;border:10px solid transparent}
#lumi-hola .lh-say.r::after{left:-20px;border-right-color:#3b4cca}
#lumi-hola .lh-say.l::after{right:-20px;border-left-color:#3b4cca}
#lumi-hola .lh-bar{position:absolute;left:0;right:0;bottom:0;display:flex;flex-wrap:wrap;gap:.4rem .8rem;align-items:center;justify-content:center;padding:.5rem;font-size:.9rem;color:#2d3352}
#lumi-hola .lh-bar>*{background:rgba(255,255,255,.88);border-radius:999px;padding:.25rem .7rem}
#lumi-hola .lh-bar button,#lumi-hola .lh-tap{font:inherit;cursor:pointer;background:#fff;border:2px solid #b8bfe6;border-radius:999px;padding:.3rem .9rem;min-height:2.3rem;color:#1d2340}
#lumi-hola .lh-bar label{display:flex;gap:.35rem;align-items:center}
#lumi-hola .lh-mic{display:inline-flex;gap:.4rem;align-items:center}
#lumi-hola .lh-mic i{width:.7rem;height:.7rem;border-radius:50%;background:#bbb;display:inline-block}
#lumi-hola .lh-mic.on i{background:#e5484d;box-shadow:0 0 0 3px rgba(229,72,77,.22)}
#lumi-hola .lh-tap{position:absolute;top:.8rem;right:.8rem;border-color:#3b4cca;font-weight:700;animation:lh-wiggle 1.4s infinite}
#lumi-hola .fx{position:absolute;pointer-events:none;font-size:1.8rem;animation:lh-float 2.6s ease-out forwards}
#lumi-hola .lh-think{position:absolute;background:#fff;border:2px solid #b8bfe6;border-radius:999px;padding:.15rem .6rem;font-size:1.35rem;pointer-events:none;transition:opacity .3s,transform .3s;opacity:0;transform:scale(.6)}
#lumi-hola .lh-think.on{opacity:1;transform:none}
#lumi-hola .lh-think::before{content:"💭 "}
#lumi-hola .lh-lumi{cursor:pointer}
#lumi-hola .lh-debug{position:absolute;left:.5rem;bottom:3.3rem;width:min(340px,92vw);max-height:68vh;overflow:auto;background:rgba(255,255,255,.95);border:2px solid #3b4cca;border-radius:.8rem;padding:.5rem .7rem;font:12px/1.4 ui-monospace,Consolas,monospace;color:#1d2340;z-index:5}
#lumi-hola .lh-debug b{font-weight:700}
#lumi-hola .lh-debug .fila{display:grid;grid-template-columns:5.5rem 1fr 2rem;gap:.3rem;align-items:center}
#lumi-hola .lh-debug .bar{height:8px;background:#e9ecef;border-radius:4px;overflow:hidden}#lumi-hola .lh-debug .bar i{display:block;height:100%;background:#4b6bfb}
#lumi-hola .lh-debug .bar i.bajo{background:#e5484d}
#lumi-hola .lh-debug button{font:inherit;cursor:pointer;margin:.1rem;padding:.1rem .4rem;border:1px solid #b8bfe6;border-radius:.4rem;background:#fff;color:#1d2340}
#lumi-hola .lh-debug button[aria-pressed=true]{background:#3b4cca;color:#fff}
#lumi-sim{position:fixed;inset:1rem;z-index:2147483601;background:#fff;color:#1d2340;border:3px solid #3b4cca;border-radius:1rem;padding:1rem 1.2rem;overflow:auto;font:13px/1.45 ui-monospace,Consolas,monospace}
#lumi-sim h2{font:700 1.2rem system-ui,sans-serif;margin:.2rem 0 .6rem}
#lumi-sim .ok{color:#2b8a3e}#lumi-sim .ko{color:#c92a2a}
@keyframes lh-pop{0%{transform:scale(.3);opacity:0}100%{transform:none;opacity:1}}
@keyframes lh-blink{50%{opacity:.3}}
@keyframes lh-wiggle{0%,100%{transform:rotate(0)}10%{transform:rotate(-4deg)}20%{transform:rotate(4deg)}30%{transform:rotate(0)}}
@keyframes lh-float{0%{transform:translateY(0) scale(.6);opacity:0}15%{opacity:1}100%{transform:translateY(-30vh) scale(1.2) rotate(25deg);opacity:0}}
@media (prefers-reduced-motion:reduce){#lumi-hola *{animation:none!important;transition:none!important}}
/* Chat */
#lumi-hola .lh-chat{display:none;position:absolute;inset:0;width:min(980px,100vw);margin:0 auto;grid-template-rows:auto 1fr auto auto;background:#fff;box-shadow:0 0 40px rgba(40,40,90,.18)}
#lumi-hola.chatmode .lh-chat{display:grid}
#lumi-hola.chatmode .lh-top,#lumi-hola.chatmode .lh-say,#lumi-hola.chatmode .lh-bar,#lumi-hola.chatmode .lh-room,#lumi-hola.chatmode .lh-think,#lumi-hola.chatmode .lh-tap,#lumi-hola.chatmode .lh-debug,#lumi-hola.chatmode .fx{display:none!important}
/* en el chat solo está el chat: la habitación de Lumi se esconde y se para hasta que vuelvas */
#lumi-hola .lh-room.disco{animation:lv-disco 1.6s linear infinite}
@keyframes lv-disco{from{filter:hue-rotate(0deg) saturate(1.4)}to{filter:hue-rotate(360deg) saturate(1.4)}}
@media (prefers-reduced-motion:reduce){#lumi-hola .lh-room.disco{animation:none}}
#lumi-hola.chatmode{background:linear-gradient(160deg,#eef1ff 0%,#fdf2ff 55%,#ffeef5 100%)}
#lumi-hola .lc-head{display:flex;align-items:center;gap:.8rem;padding:.7rem 1rem;border-bottom:2px solid #dfe3f7;flex-wrap:wrap}
#lumi-hola .lc-head .lh-mini{width:3.6rem;height:3.6rem;flex:none}
#lumi-hola .lc-head h2{margin:0;font-size:1.35rem;flex:1 1 auto}
#lumi-hola .lc-head h2 small{display:block;font-size:.85rem;font-weight:400;color:#3d4466}
#lumi-hola .lc-tools{display:flex;flex-wrap:wrap;gap:.4rem}
#lumi-hola .lc-tools button{font:inherit;font-size:.92rem;cursor:pointer;background:#fff;border:2px solid #b8bfe6;border-radius:999px;padding:.35rem .8rem;min-height:2.5rem;color:#1d2340}
#lumi-hola .lc-tools button[aria-pressed=true]{background:#3b4cca;border-color:#3b4cca;color:#fff}
#lumi-hola .lc-tools button.go{background:#2f9be6;border-color:#2f9be6;color:#fff;font-weight:700}
#lumi-hola .lc-tools button.casa{background:#fff4e0;border-color:#f59f00;font-weight:700}
#lumi-hola .lc-log{overflow-y:auto;padding:1rem;display:flex;flex-direction:column;gap:.7rem;scroll-behavior:smooth}
#lumi-hola .msg{max-width:min(44rem,86%);padding:.7rem 1rem;border-radius:1.2rem;font-size:1.08rem;line-height:1.5;white-space:pre-wrap;word-wrap:break-word;animation:lh-pop .25s ease-out both}
#lumi-hola .msg.user{align-self:flex-end;background:#3b4cca;color:#fff;border-bottom-right-radius:.3rem}
#lumi-hola .msg.lumi{align-self:flex-start;background:#fff;color:#111;border:2px solid #dfe3f7;border-bottom-left-radius:.3rem}
#lumi-hola .lc-head,#lumi-hola .lc-log,#lumi-hola .lc-sugg,#lumi-hola .lc-form,#lumi-hola .lc-status{color:#111;color-scheme:light}
#lumi-hola .lc-head h2{color:#111}
#lumi-hola .msg.michi>div{flex:1 1 auto;min-width:5.5em}
#lumi-hola .msg.michi{background:#fff1ef;color:#1a0505;border:2px solid #9b1c1c;font-style:italic;box-shadow:0 0 12px #c0202033}
#lumi-hola .msg.michi small.modo{color:#7a1010;opacity:.9}
#lumi-hola .msg small.modo{display:block;opacity:.75;font-size:.72rem;margin-top:.25rem;font-style:normal;color:#333}
#lumi-hola .msg.user small.modo{color:#fff}
#lumi-hola .lc-groq{font:inherit;font-size:.85rem;border-radius:.5rem;border:2px solid #b8bfe6;padding:.3rem .4rem;background:#fff;color:#111;color-scheme:light;min-height:2.5rem}
#lumi-hola .lc-groq option{color:#111;background:#fff}
#lumi-hola .lh-habla{position:absolute;left:50%;bottom:3.4rem;transform:translateX(-50%);display:flex;gap:.3rem;width:min(560px,92vw);z-index:5;background:#fffdf8;border:2px solid #e3cfa8;border-radius:1rem;padding:.3rem;box-shadow:0 6px 18px #0003}
#lumi-hola .lh-habla input{flex:1;border:0;font:inherit;font-size:1rem;padding:.35rem .6rem;background:transparent;outline:none;color:#111;color-scheme:light}
#lumi-hola .lh-habla button{color:#111}
#lumi-hola .lh-habla button{border:0;background:#ffe3a6;border-radius:.7rem;padding:0 .7rem;font:inherit;cursor:pointer}
#lumi-hola .msg.lumi ul{margin:.3rem 0 .3rem 1.1rem;padding:0;white-space:normal}
#lumi-hola .msg.err{background:#fff4e5;border-color:#ffb547}
#lumi-hola .msg .say{float:right;margin:-.2rem -.4rem 0 .5rem;font:inherit;font-size:.9rem;cursor:pointer;background:none;border:0;padding:.2rem;opacity:.7}
#lumi-hola .typing{align-self:flex-start;display:flex;gap:.3rem;padding:.8rem 1rem;background:#fff;border:2px solid #dfe3f7;border-radius:1.2rem}
#lumi-hola .typing i{width:.55rem;height:.55rem;border-radius:50%;background:#8b93c9;animation:lh-blink 1s infinite}
#lumi-hola .typing i:nth-child(2){animation-delay:.2s}#lumi-hola .typing i:nth-child(3){animation-delay:.4s}
#lumi-hola .lc-sugg{display:flex;flex-wrap:wrap;gap:.4rem;padding:0 1rem .5rem}
#lumi-hola .lc-sugg button{font:inherit;font-size:.92rem;cursor:pointer;background:#fff7d6;border:2px solid #ffd76a;border-radius:999px;padding:.3rem .8rem;min-height:2.4rem;color:#1d2340}
#lumi-hola .lc-form{display:flex;gap:.5rem;padding:.7rem 1rem 1rem;border-top:2px solid #dfe3f7}
#lumi-hola .lc-form textarea{flex:1;font:inherit;font-size:1.08rem;resize:none;min-height:3rem;max-height:9rem;border:2px solid #b8bfe6;border-radius:1rem;padding:.6rem .8rem;color:#1d2340;background:#fff}
#lumi-hola .lc-form button{font:inherit;cursor:pointer;border-radius:1rem;min-width:3.2rem;min-height:3rem;border:2px solid #3b4cca;background:#fff;font-size:1.25rem}
#lumi-hola .lc-form button.send{background:#3b4cca;color:#fff;font-size:1rem;font-weight:700;padding:0 1.1rem}
#lumi-hola .lc-form button.rec{background:#e5484d;border-color:#e5484d;color:#fff;animation:lh-blink 1.2s infinite}
#lumi-hola .fuentes{list-style:none;margin:.5rem 0 0;padding:0;display:flex;flex-wrap:wrap;gap:.35rem}
#lumi-hola .fuentes li{border:2px solid #b8bfe6;border-radius:999px;padding:.15rem .7rem;font-size:.85rem;background:#fff;overflow-wrap:anywhere}
#lumi-hola .fuentes li.clase{border-color:#1c7a35}#lumi-hola .fuentes li.apuntes{border-color:#1b64be}#lumi-hola .fuentes li.red{border-color:#b54708}
#lumi-hola .fuentes a{color:#1d2340}
#lumi-hola .lc-status{padding:0 1rem;min-height:1.3rem;font-size:.9rem;color:#3d4466}
@media (max-width:560px){#lumi-hola .lc-tools button span{display:none}}`;

  /* ── Voz: hablar (nunca bloquea el guion: como mucho espera ~8 s) ───────── */
  const voice = { audio: null, token: 0, blocked: false, pending: null, muted: false };
  let faces = [];
  const talking = (on) => { faces.forEach((f) => f.classList.toggle('talk', on)); if (!on) avisa('lumi:voz-fin'); };
  /** ¿Está sonando la voz de Lumi? El asistente de la clase (assistant.js) espera a que calle antes de hablar. */
  function vozOcupada(on) { voice.ocupada = on; window.__lumiHablando = on; }
  function stopSpeaking() {
    voice.token++; vozOcupada(false);
    if (voice.audio) { try { voice.audio.pause(); } catch (e) { /* */ } voice.audio = null; }
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    talking(false);
  }
  const readTime = (t) => Math.min(9000, 900 + t.length * 55);
  function browserSay(text, tk) {
    return new Promise((res) => {
      if (!('speechSynthesis' in window)) return res();
      const vs = speechSynthesis.getVoices().filter((v) => /^es/i.test(v.lang));
      const v = vs.find((x) => /es-es/i.test(x.lang) && /natural|online|elvira|google/i.test(x.name)) || vs[0];
      const parts = text.match(/[^.!?]+[.!?]*/g) || [text];
      talking(true); avisa('lumi:voz', { texto: text });
      parts.forEach((p, i) => {
        const u = new SpeechSynthesisUtterance(p.trim()); u.lang = 'es-ES'; if (v) u.voice = v; u.pitch = 1.15;
        const end = () => { if (i === parts.length - 1) { if (tk === voice.token) talking(false); res(); } };
        u.onend = end; u.onerror = end; speechSynthesis.speak(u);
      });
      setTimeout(res, readTime(text) + 4000);                  // por si el navegador nunca avisa del final
    });
  }
  /* Audio de Edge (/tts) con caché: así la frase se puede pedir por adelantado (p. ej. durante la animación de
     entrada) y suena en cuanto Lumi aterriza, en vez de llegar segundos tarde. */
  const ttsCache = new Map();
  function ttsUrl(clean) {
    if (!ttsCache.has(clean)) {
      const p = (async () => {
        const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 7000);
        try {
          const r = await fetch('/tts', { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: clean, voice: 'es-ES-ElviraNeural', rate: '+6%' }) });
          if (!r.ok) throw new Error('tts');
          return URL.createObjectURL(await r.blob());
        } finally { clearTimeout(to); }
      })();
      p.catch(() => ttsCache.delete(clean));                   // si falla, se podrá volver a pedir
      ttsCache.set(clean, p);
    }
    return ttsCache.get(clean);
  }
  const prefetch = (text) => { const c = noEmoji(text); if (c && !voice.muted) ttsUrl(c).catch(() => {}); };
  /* Habla y llama a onStart justo cuando el sonido empieza: el bocadillo, la boca y los gestos van a la vez que la voz. */
  async function speakNow(clean, tk, onStart = () => {}) {
    let url = null, started = false;
    const start = () => { if (!started && tk === voice.token) { started = true; onStart(); } };
    // si el audio tarda demasiado en llegar, el bocadillo no espera eternamente
    const late = setTimeout(start, 4000);
    try { url = await ttsUrl(clean); } catch (e) { clearTimeout(late); if (tk !== voice.token) return; start(); return browserSay(clean, tk); }
    clearTimeout(late);
    if (tk !== voice.token) return;
    const a = new Audio(url); voice.audio = a;
    const done = new Promise((res) => { a.onended = res; a.onerror = res; a.onpause = res; });
    a.onplaying = () => { start(); talking(true); avisa('lumi:voz', { audio: a, url, texto: clean }); };
    try { await a.play(); } catch (e) { start(); voice.blocked = true; voice.pending = clean; tapHint(true); return sleep(readTime(clean)); }
    start(); talking(true);
    await Promise.race([done, sleep(readTime(clean) + 6000)]);
    if (tk === voice.token) talking(false);
  }
  /* Spec 056: quien quiera (el avatar) se entera de lo que pasa, sin tocar la voz. */
  function avisa(ev, detail) { try { window.dispatchEvent(new CustomEvent(ev, { detail })); } catch (e) { /* */ } }
  function showSay(text) { sayEl.textContent = text; placeBubble(); }
  /* Lumi dice algo. Con voz: el bocadillo (y onStart) aparecen cuando empieza a sonar. Sin voz: al momento. */
  async function say(text, { voiceOn = true, wait = true, onStart = null, inmediato = false } = {}) {
    const clean = noEmoji(text);
    voice.n = (voice.n || 0) + 1;                              // cuántas frases lleva (la bienvenida sabe si ya se ha dicho otra cosa)
    if (clean && LV.normInsulto) { eco.push({ n: LV.normInsulto(clean), hasta: LV.ahora() + readTime(clean) + 3500 }); if (eco.length > 6) eco.shift(); }
    stopSpeaking();
    const tk = voice.token;
    const begin = () => { showSay(text); if (onStart) onStart(); };
    let p;
    if (voice.muted || !voiceOn || !clean) { begin(); p = sleep(readTime(clean)); }
    else { if (inmediato) showSay(text); vozOcupada(true); p = speakNow(clean, tk, begin).finally(() => { if (tk === voice.token) vozOcupada(false); }); }   // inmediato: lo lees ya, la voz llega detrás
    if (wait) await Promise.race([p, sleep(readTime(clean) + 9000)]);
  }

  /* ── Voz: escuchar ──────────────────────────────────────────────────────── */
  const ear = { rec: null, on: false, want: false, handler: null, paused: false, denied: false, sinRed: false, local: null, redFallos: 0, localNoT: 0 };
  /* El respaldo local solo se usa si de verdad responde: si ya falló hace menos de 60 s, Lumi sigue con el del navegador
     (que reintenta solo). Así un fallo pasajero del servicio de voz nunca la deja sorda. */
  const localUsable = () => !!window.AulaVozLocal && !(ear.local === 'no' && Date.now() - ear.localNoT < 60000);
  /* Spec 051 · Oído doble: el reconocimiento del navegador puede fallar EN SILENCIO (abre, no oye nada y se cierra sin
     error: otro micrófono, el servicio de Google que no contesta…). Entonces nunca saltaba el respaldo y Lumi «escuchaba»
     sin oír. Ahora, si este ordenador tiene reconocimiento local (Vosk), escuchan los dos a la vez: gana el primero que
     oye y la misma frase no se atiende dos veces. localStorage lumiOido='navegador' vuelve al modo de antes. */
  ear.oidos = { navegador: 0, local: 0 }; ear.ultimo = null;
  const dobleOido = () => localUsable() && (() => { try { return localStorage.getItem('lumiOido') !== 'navegador'; } catch (e) { return true; } })();
  const normOido = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  function parecido(a, b) {
    if (!a || !b) return false;
    if (a.includes(b) || b.includes(a)) return true;
    const A = new Set(a.split(' ')), B = b.split(' ');
    return B.filter((w) => A.has(w)).length / Math.max(A.size, B.length) >= 0.5;
  }
  function oirDe(fuente, t) {
    if (!ear.handler || !ear.want || ear.paused) return;
    const n = normOido(t);
    if (n.length < 2) return;
    const ahora = Date.now(), u = ear.ultimo;
    if (u && u.fuente !== fuente && ahora - u.t < 4000 && parecido(u.n, n)) return;   // la misma frase, por el otro oído
    ear.ultimo = { fuente, n, t: ahora }; ear.oidos[fuente] += 1;
    heard(); ear.handler(t);
  }
  /* Lo que llega del oído local. Mientras Lumi habla (y en esta pantalla habla casi siempre) solo pasan las ÓRDENES:
     una frase suelta podría ser su propia voz por los altavoces. En la charla, una palabra suelta suele ser ruido o
     música mal reconocida. */
  const ORDEN_LOCAL = /^(oye |eh |venga )?(lumi\b|oye\b|dar clases?|ir a clase|a clase|chatear|chat\b|charlar|para\b|parate|calla|callate|silencio|basta|volver|salir|adios)/;
  function oirLocal(t) {
    if (!ear.local || ear.dictando) return;
    const n = normOido(t);
    if (n.length < 3) return;
    const orden = ORDEN_LOCAL.test(n) || quiereClase(n, charlaOn);
    if (voice.ocupada && !orden) return;
    if (charlaOn && !orden && n.split(' ').length < 2 && !/^(clase|adios|hola|si|no)$/.test(n)) return;
    oirDe('local', t);
  }
  function volverAlNavegador(ms) {
    if (!SR || ear.denied) return;
    ear.sinRed = false; ear.redFallos = 0; earLocalStop();
    clearTimeout(ear.reintento);
    if (ear.want && !ear.paused) ear.reintento = setTimeout(() => earStart(ear.handler), ms);
  }
  /* Respaldo sin internet: si el navegador no reconoce voz (Firefox…) o su servicio falla (sin conexión, servicio
     bloqueado), Lumi escucha con el reconocimiento local de este ordenador (Vosk rápido para órdenes; ver voz_local.js).
     Lo que oye pasa por el mismo manejador, así que el filtro de eco (no oírse a sí misma) sigue valiendo. */
  function earLocal() {
    if (ear.local === 'no' && localUsable()) ear.local = null;        // pasó un rato: se vuelve a probar
    if (ear.local || !window.AulaVozLocal || !ear.want || ear.paused || ear.denied) return;
    ear.local = 'arrancando';
    window.AulaVozLocal.status()
      .then((s) => { if (!s.cmd && !s.stt) throw new Error('sin modelos'); return window.AulaVozLocal.continuous(oirLocal, { maxSeconds: 6 }); })
      .then((stop) => {
        if (!ear.want || ear.paused || ear.local !== 'arrancando') { stop(); if (ear.local === 'arrancando') ear.local = null; }
        else {
          ear.local = stop;
          // con conexión, el del navegador vuelve a probarse de vez en cuando: el local era solo un respaldo
          clearTimeout(ear.volverT); ear.volverT = setTimeout(() => { if (ear.sinRed && navigator.onLine !== false) volverAlNavegador(0); }, 90000);
        }
        micUI();
      })
      .catch((e) => {
        ear.local = 'no'; ear.localNoT = Date.now();
        if (e && /NotAllowed|Permission|denied/i.test(e.name + e.message)) ear.denied = true;
        else volverAlNavegador(1500);                         // sin respaldo local: el del navegador, nunca sorda
        micUI();
      });
  }
  function earLocalStop() { clearTimeout(ear.volverT); const s = ear.local; if (s !== 'no') ear.local = null; if (typeof s === 'function') { try { s(); } catch (e) { /* */ } } }
  // al volver la conexión, de nuevo el reconocimiento del navegador (el local era solo un respaldo)
  window.addEventListener('online', () => { if (!ear.sinRed || !SR) return; ear.sinRed = false; earLocalStop(); if (ear.want && !ear.paused) earStart(ear.handler); });
  function earStart(handler) {
    ear.handler = handler; ear.want = true;
    if (SR && !ear.paused && !ear.denied && dobleOido()) earLocal();   // spec 051: los dos oídos a la vez
    if ((!SR || (ear.sinRed && localUsable())) && !ear.paused && !ear.denied) { earLocal(); return micUI(); }
    if (ear.sinRed) ear.sinRed = false;                       // el respaldo local no está: el del navegador, que reintenta
    if (!SR || ear.on || ear.paused || ear.denied) return micUI();
    try {
      const rec = new SR(); ear.rec = rec;
      rec.lang = 'es-ES'; rec.continuous = true; rec.interimResults = false;
      rec.onspeechstart = () => heard();
      rec.onresult = (e) => { const t = e.results[e.results.length - 1][0].transcript; oirDe('navegador', t); };
      rec.onerror = (e) => {
        // sin conexión, o el servicio de voz del navegador falla una y otra vez: se pasa al reconocimiento local (en onend).
        // Un «network» suelto es normal en Chrome/Edge: entonces solo se reintenta, como siempre.
        if (e.error === 'network' && localUsable()) { ear.redFallos += 1; if (navigator.onLine === false || ear.redFallos >= 2) ear.sinRed = true; return; }
        if (e.error === 'service-not-allowed' && localUsable()) { ear.sinRed = true; return; }
        if (/not-allowed|service-not-allowed|audio-capture/.test(e.error)) { ear.want = false; ear.denied = true; }
      };
      rec.onend = () => {
        ear.on = false;
        ear.fallos = LV.ahora() - ear.t0 < 2500 ? (ear.fallos || 0) + 1 : 0;      // si se corta enseguida, espera más antes de reintentar
        clearTimeout(ear.reintento);
        if (ear.want && !ear.paused) ear.reintento = setTimeout(() => earStart(ear.handler), Math.min(2500, 250 * 2 ** Math.min(ear.fallos, 4)));   // vuelve a escuchar enseguida
        micUI();
      };
      rec.onresult = ((f) => (e) => { ear.fallos = 0; ear.redFallos = 0; f(e); })(rec.onresult);
      ear.t0 = LV.ahora(); rec.start(); ear.on = true;
    } catch (e) { ear.on = false; }
    micUI();
  }
  function earStop() { ear.want = false; earLocalStop(); if (ear.rec) { try { ear.rec.abort(); } catch (e) { /* */ } } ear.on = false; micUI(); }
  function earPause(p) {
    ear.paused = p; ear.pausaDictado = false;                 // una pausa de fuera manda sobre la del dictado
    if (p) { earLocalStop(); if (ear.rec) { try { ear.rec.abort(); } catch (e) { /* */ } } } else if (ear.want) earStart(ear.handler);
  }
  let micEl = null;
  function micUI() {
    if (!micEl) return;
    const local = typeof ear.local === 'function';
    const escucha = (!!SR || local) && ear.want && !ear.paused && !ear.denied;   // Chrome reinicia el reconocimiento a menudo: eso no se enseña
    const atascado = escucha && !local && (ear.fallos || 0) >= 4;              // se corta en cuanto arranca, una y otra vez
    micEl.classList.toggle('on', escucha && !atascado);
    micEl.lastChild.textContent = ear.denied ? 'Micrófono no permitido: pulsa una tarjeta.'
      : atascado ? 'No consigo oírte (el reconocimiento de voz falla). Sigo intentándolo; mientras, pulsa una tarjeta o prueba el micrófono en /microfono.'
      : !SR && !local ? (ear.local === 'arrancando' ? 'Preparando el oído de este ordenador…' : 'Sin reconocimiento de voz: pulsa una tarjeta.')
      : escucha ? (charlaOn ? '👂 Te escucho: habla normal, sin decir «Lumi».' : 'Te escucho: di «chatear», «dar clase» o háblale empezando por «Lumi» u «oye».') + (local && (!SR || ear.sinRed) ? ' (sin internet)' : '') : 'Micrófono en pausa.';
  }
  /** Dictado en este ordenador (Whisper): mientras dura, la escucha continua local se pausa (un solo micrófono, y la
   *  misma frase no se procesa dos veces). Nunca falla: sin respaldo o con error, devuelve ''. */
  async function dictadoLocal(ms) {
    if (!window.AulaVozLocal) return '';
    const pausa = !ear.paused && typeof ear.local === 'function';
    if (pausa) { earPause(true); ear.pausaDictado = true; }
    try { return await window.AulaVozLocal.once(ms, 'alta'); } catch (e) { return ''; } finally { if (pausa && ear.pausaDictado) earPause(false); }
  }
  function dictate(ms = 9000) {
    ear.dictando = true;
    return dictar(ms).finally(() => { ear.dictando = false; });
  }
  function dictar(ms) {
    return new Promise((res) => {
      // sin reconocimiento en el navegador, o ya sin conexión: dictado local con Whisper (más fiel que las órdenes)
      if (!SR || (ear.sinRed && localUsable())) return dictadoLocal(Math.min(ms, 9000)).then(res);
      let out = '', err = '';
      const rec = new SR(); rec.lang = 'es-ES'; rec.interimResults = false; rec.continuous = false;
      rec.onresult = (e) => { out = e.results[0][0].transcript; };
      rec.onerror = (e) => { err = e.error || ''; };
      rec.onend = () => {
        if (!out && /^(network|service-not-allowed)$/.test(err) && localUsable()) return dictadoLocal(7000).then(res);   // solo esta frase
        res(out);
      };
      try { rec.start(); } catch (e) { return res(''); }
      setTimeout(() => { try { rec.stop(); } catch (e) { /* */ } }, ms);
    });
  }

  /* ── La vida de Lumi: reloj, mundo, cuerpo, mente y gato ────────────────── */
  const LV = window.LumiVida || {};
  /** Diagnóstico (va aquí: LV no existe antes de esta línea): LumiVida.oido() en la consola dice cómo está escuchando Lumi ahora mismo. */
  LV.oido = () => ({ navegador: !!SR, escuchando: ear.on, quiere: ear.want, pausa: ear.paused, denegado: ear.denied,
    sinRed: ear.sinRed, local: typeof ear.local === 'function' ? 'activo' : ear.local, fallosSeguidos: ear.fallos || 0, redFallos: ear.redFallos,
    doble: dobleOido(), oidos: { ...ear.oidos }, microLocal: window.AulaVozLocal && window.AulaVozLocal.diagnostico ? window.AulaVozLocal.diagnostico() : null, ultimo: ear.ultimo && { oido: ear.ultimo.fuente, texto: ear.ultimo.n } });
  const HOME = LV.X ? LV.X.ventana : 1180;   // en la alfombra, bajo la ventana
  let root, sayEl, thinkEl, top, choices, tapBtn, dbgEl, dbgBody;
  let W, mundo, C, M, gato, reloj, alma = null, almaDh = 0;     // alma: memoria, hábitos, carácter, metas y diario (lumi_alma.js)
  let saber = null, carta = null, saberAhora = null;             // spec 023: lo que sabes (lumi_saber.js), tarjeta abierta y concepto en curso
  // spec 024 · Lumi es alguien: huellas, sueños, idioma, el cerebro de Michi, su memoria y las personas que conoce
  let huellas = null, suenos = null, idioma = null, michi = null, memoria = null, personas = null, huellasDh = 0, amnesia = null, copiaT = 0, camPausada = false, suenoDichoT = 0;
  const SIN_HUELLA = new Set(['aniversario', 'escondite', 'otro_lumi', 'fiesta', 'ofrenda']);
  // spec 025 · Michi, el primigenio
  let ojo = null, expBtn = null, liberando = false, vaciaLib = null, renacido = false, michiIntenciones = [], expT = 0;
  // spec 026 · realidad primordial
  let real = null, interT = -1e9, realT = 0, dGatoAntes = null, visibleFn = null;
  let agencia = null, planes = null, estados = null, cerebro = null;   // cerebro: spec 030 (capa opcional)   // spec 029: mente propia de Michi y estados de Lumi
  // conversación: mientras le hablas, nada la distrae (ni eventos, ni pensamientos, ni Michi); y los eventos van espaciados
  let charlaHasta = 0, charlaOn = false, charlaDespues = null, eventoT = (LV.ahora ? LV.ahora() : 0) - 30000, pensT = -1e9, ordenOk = null;   // el primer evento raro, no nada más llegar
  const rechazos = {};
  const HUECO_EVENTO = 75000, HUECO_PENSAR = 22000;
  /* Spec 047: un solo semáforo para todo lo que pasa «solo» (enfado, chiste y siesta, sorpresas, Michi, crisis).
   * Antes cada fuente tenía su reloj y no sabía de las otras: al acabar una tarea saltaba el enfado al instante,
   * y justo detrás una sorpresa, y luego el chiste… Ahora: 25 s de calma tras el FIN de cualquier evento antes del
   * siguiente, y un respiro de 5 s al acabar una tarea antes de protestar. Lo que pides tú no espera nunca. */
  const HUECO_CALMA = 25000, RESPIRO = 5000;
  let calmaT = (LV.ahora ? LV.ahora() : 0) - 30000, respiroHasta = 0;
  const enCalma = () => LV.ahora() - calmaT > HUECO_CALMA;
  const marcarCalma = () => { calmaT = LV.ahora(); };
  /** ¿Toca esperar? Si hace poco que pasó algo (o está en su respiro), vuelve a probar cuando toque. */
  function esperaCalma(fn) {
    const falta = Math.max(HUECO_CALMA - (LV.ahora() - calmaT), respiroHasta - LV.ahora());
    if (falta > 0) { timers.push(setTimeout(fn, falta + 200)); return true; }
    return false;
  }
  // Spec 041: la primera vez, tras preguntarte qué quieres hacer, Lumi se queda quieta mirándote 40 s antes de ponerse con
  // sus cosas: sin vida, sin escenas de Michi ni de Matrix y sin enfadarse. Después, todo como siempre.
  const ESPERA_INICIAL = 40000;
  let primeraEspera = 0, yaEsperado = false;
  const esperandoInicio = () => Date.now() < primeraEspera;
  const enCharla = () => LV.ahora() < charlaHasta;
  let dialogo = null, vozMichi = null, escondite = null, miradaForzada = null, hablaEl = null, charlaT = -1e9, michiHablaT = -1e9, groqSel = null;   // spec 028                                            // spec 027 · la inteligencia oculta de Michi
  /** ¿Lo estás mirando? (pestaña visible, la habitación delante y has hecho algo en el último minuto) */
  const mirandoAhora = () => (miradaForzada != null ? miradaForzada && !done : !document.hidden && !done && phase !== 'vacia' && !root.classList.contains('chatmode') && LV.ahora() - Math.max(interT, punteroT, toqueT) < 60000);
  const abiertoT = Date.now();
  const sinPeligro = (t) => !LV.sinPeligro || LV.sinPeligro(t);   // la voz no dice nada que el micro tome por una orden
  let vidaPulso = 0, charlaRealT = 0;   // charlaRealT: reloj de pared de la última respuesta (tope duro de la charla)   // la última vez que su vida dio un paso (el vigilante la despierta si se queda parada)
  let run = 0, actual = null, vidaActiva = false, done = false, phase = 'intro', timers = [], round = 0;
  let exprFija = null, mirandoFijo = false, punteroT = -1e9, punteroXY = null, mirarPantallaHasta = 0, oidoT = -1e9, cosqT = 0;
  let ultimaVoz = -1e9, durmiendo = false, sentado = null, fuera = false, dbgT = 0;
  let toqueT = -1e9, forzada = null, toques = [], konami = 0;          // easter eggs (lumi_sorpresas.js)
  let oscuro = +(ss.get('lumi.oscuro') || 0);                          // modo oscuro (lumi_oscuro.js): 1 = ya te ha avisado
  let dicho = (() => { try { return JSON.parse(ss.get('lumi.insulto') || 'null') || {}; } catch (e) { return {}; } })();   // { i, f, tipo }: lo que le dijiste
  let oidoUltimo = '', acechoTk = -1, oirT = -1e9, cieloAnim = false, climaAntes = null;
  const eco = [];                                                       // lo que acaba de decir Lumi (para no oírse a sí mismo)
  const alive = (tk) => () => tk === run && !done;
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const bounce = (t) => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; };

  function personalidad() {
    try { const p = JSON.parse(ls.get('lumi.personalidad') || 'null'); if (p && 'dormilon' in p) return p; } catch (e) { /* */ }
    const p = LV.personalidadNueva(); ls.set('lumi.personalidad', JSON.stringify(p)); return p;
  }
  const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  const contexto = () => LV.contexto({ hora: reloj.hora(), W, M, extra: { sinMirar: (LV.ahora() - Math.max(punteroT, toqueT)) / 1000, nivelSurreal: LV.nivelSurreal ? LV.nivelSurreal() : 1 } });

  /* Bocadillo y pensamiento junto a la cabeza (siguen a Lumi y a la cámara). */
  function placeBubble() {
    if (!sayEl || !C) return;
    const r = C.cabeza(), Wd = innerWidth;
    if (sayEl.textContent) {
      const right = r.right + 14 + sayEl.offsetWidth < Wd - 8;
      sayEl.classList.toggle('r', right); sayEl.classList.toggle('l', !right);
      sayEl.style.left = (right ? r.right + 14 : Math.max(8, r.left - 14 - sayEl.offsetWidth)) + 'px';
      sayEl.style.top = Math.max(8, r.top + r.height * 0.15) + 'px';
    }
    if (thinkEl.classList.contains('on')) {
      thinkEl.style.left = Math.max(8, r.left - thinkEl.offsetWidth * 0.6) + 'px';
      thinkEl.style.top = Math.max(8, r.top - thinkEl.offsetHeight - 6) + 'px';
    }
  }
  function fx(chars, n, x, y) {
    if (reduced || !root) return;
    const pt = mundo.toScreen(x, y);
    for (let i = 0; i < n; i++) {
      const s = h('span', { class: 'fx', 'aria-hidden': 'true', text: pick(chars) });
      s.style.left = (pt.x - 60 + Math.random() * 120) + 'px'; s.style.top = (pt.y - 40 + Math.random() * 80) + 'px';
      s.style.animationDelay = (Math.random() * 0.5) + 's'; root.append(s); setTimeout(() => s.remove(), 3300);
    }
  }
  function tapHint(on) { if (tapBtn) tapBtn.hidden = !on; }
  /** Lumi dice algo en un bocadillo. Voz solo si se pide y como mucho una frase cada 20 s (salvo prioridad). */
  function decir(t, { voz = false, prioridad = false } = {}) {
    if (window.__lumiJugando && !prioridad) return;               // spec 036: estás jugando
    if (!prioridad && enCharla()) return;                       // mientras habláis no suelta otras cosas
    if (!prioridad && (voice.ocupada || (sayEl.textContent && LV.ahora() - (decir.desde || 0) < Math.min(6000, readTime(sayEl.textContent))))) {
      decirCuandoCalle(t, { voz }, 9000); return;               // no pisa lo que acaba de decir: espera a callar
    }
    decir.desde = LV.ahora();
    const conVoz = voz && (prioridad || LV.ahora() - ultimaVoz > 20000);
    if (conVoz) ultimaVoz = LV.ahora();
    say(t, { voiceOn: conVoz, wait: false, inmediato: prioridad });
    clearTimeout(decir.t);
    decir.t = setTimeout(() => { if (sayEl.textContent === t) showSay(''); }, readTime(t) + (conVoz ? 4000 : 1200));
  }
  const horaAbs = () => reloj.dia() * 24 + reloj.hora();
  const ICONO_CLIMA = { sol: '☀️', nubes: '☁️', lluvia: '🌧️', tormenta: '⛈️' };
  /** Dice algo en cuanto Lumi esté callado (sin cortar otra frase ni pisar otra voz); si tarda más de `max` ms, lo deja. */
  function decirCuandoCalle(t, opts = {}, max = 12000, cond = () => true) {
    const t0 = LV.ahora(), mi = run;
    const intenta = () => {
      if (done || mi !== run || !cond()) return;
      if (voice.ocupada || sayEl.textContent) { if (LV.ahora() - t0 < max) setTimeout(intenta, 300); return; }
      decir(t, opts);
    };
    intenta();
  }
  // libre = esperando, despierto y sin una tarjeta de repaso delante (spec 023: cortinas, avisos y comentarios esperan)
  const despiertoYLibre = () => phase === 'waiting' && !durmiendo && !(actual && actual.id === 'dormir') && !carta;
  const enEvento = () => !!(actual && LV.sorpresaPorId && LV.sorpresaPorId(actual.id));
  const protegida = () => !!(actual && actual.protegida);   // spec 039: escenas que ningún evento corta (matrix)
  /** Lumi se da cuenta de que cambia el tiempo: lo comenta y, si sale el sol de día, va a abrir las cortinas. */
  function comentarClima(de, a) {
    const moja = (c) => c === 'lluvia' || c === 'tormenta', h = reloj.hora(), dia = h >= 7 && h < 20;
    const t = a === 'tormenta' ? (de === 'lluvia' ? '¡Truenos! Esto se está poniendo feo… ⛈️' : '¡Uy, se acerca una tormenta! ⛈️')
      : a === 'lluvia' ? (de === 'tormenta' ? 'Ya se aleja la tormenta… sigue lloviendo. 🌧️' : '¡Anda, empieza a llover! 🌧️')
      : a === 'nubes' ? (moja(de) ? 'Parece que escampa. 🌥️' : 'Se está nublando… ☁️')
      : a === 'sol' ? (dia ? (moja(de) ? '¡Por fin sale el sol! ☀️' : '¡Se abren las nubes, sale el sol! ☀️') : 'Se ha despejado: mira qué cielo tan limpio. 🌙') : '';
    if (alma && a === 'tormenta' && !durmiendo) { alma.recordar('tormenta', 'hubo una tormenta tremenda', { emo: -0.3 - 0.5 * (M.pers.miedoso ?? 0.4) }); alma.vivir('tormenta'); }
    if (!t || !despiertoYLibre()) return;
    pensarEn(ICONO_CLIMA[a], 1800);
    const importante = a === 'tormenta' || (a === 'lluvia' && !moja(de)) || (a === 'sol' && moja(de));
    decirCuandoCalle(t, { voz: importante }, 12000, despiertoYLibre);
    // sale el sol de día y las cortinas están cerradas: va a abrirlas (sin cortar un evento en marcha)
    if (a === 'sol' && dia && !W.cortinas) { W.solSale = true; irACortinas(); }
  }
  /** Va a abrir las cortinas en cuanto pueda: si está en un evento o hablando, espera (hasta ~1 min). */
  function irACortinas(n = 0) {
    clearTimeout(irACortinas.t);
    irACortinas.t = setTimeout(() => {
      const h = reloj.hora();
      if (done || W.cortinas || W.clima !== 'sol' || h < 7 || h >= 20) return;
      if (!despiertoYLibre() || enEvento() || voice.ocupada) { if (n < 24) irACortinas(n + 1); return; }
      M.porQue = { id: 'abrir_cortinas', texto: 'ha salido el sol y quiero que entre la luz ☀️' };
      pedirAccion('abrir_cortinas');
    }, 2500);
  }
  /** «¿Qué tiempo hace?»: mira por la ventana y te lo dice. */
  function decirTiempo() {
    const h = reloj.hora(), noche = h < 7 || h >= 21, c = W.clima;
    const t = c === 'tormenta' ? 'Hay tormenta: truenos, rayos y agua a cántaros. ⛈️ Mejor quedarse en casa.'
      : c === 'lluvia' ? 'Está lloviendo. 🌧️ Michi no piensa salir ni loco.'
      : c === 'nubes' ? (noche ? 'Es de noche y está nublado: no se ven las estrellas. ☁️' : 'Está nublado, pero no llueve. ☁️')
      : noche ? 'Noche despejada: ¡se ven las estrellas! ✨' : 'Hace un sol estupendo. ☀️' + (W.cortinas ? '' : ' ¿Abro las cortinas?');
    pensarEn(ICONO_CLIMA[c], 1600); C.face(1);
    decir(t, { voz: true, prioridad: true });
    if (c === 'sol' && !noche && !W.cortinas) { W.solSale = true; irACortinas(); }
  }
  function pensarEn(icono, ms = 1100) {
    thinkEl.textContent = icono; thinkEl.classList.add('on'); placeBubble();
    clearTimeout(pensarEn.t); pensarEn.t = setTimeout(() => thinkEl.classList.remove('on'), ms);
  }

  /* El sueño: cara, Zzz, habitación más oscura y la ventana emergente escondida. */
  function dormirVisual(on) {
    durmiendo = on; mundo.sueno(on); exprFija = on ? 'dormido' : null;
    if (on) { showSay(''); if (!done && phase !== 'intro' && phase !== 'chat') { phase = 'sleep'; popup(false); } }
  }
  function despertado() { if (phase === 'sleep') { anotar('se levanta de la cama', quien()); phase = 'waiting'; marcarCalma(); popup(true); round++; startWait(); } }

  /** «API de actor» para los guiones del catálogo; tk = turno de vida (si cambia, todo se interrumpe con LV.Stop). */
  function actor(tk, extra = {}) {
    const ok = alive(tk);
    const A = {
      W, mundo, mente: M, gato, cuerpo: C, pedido: !!extra.pedido, ok,
      // spec 023: tus conceptos dentro de sus acciones (sin datos, saber es null y dicen sus frases de siempre)
      saber: saber && saber.listo() ? saber : null,
      conConcepto: (term) => { saberAhora = { id: actual && actual.id, term }; },
      // si está sonando otra frase, espera un poco (hasta 6 s) a que acabe antes de decidir: nunca pisa audios
      async ayudaPosible() { if (!saber || !saber.listo()) return false; const t0 = Date.now(); while (voice.ocupada && Date.now() - t0 < 6000) await C.esperar(250, ok); return ayudaPosible(); },
      pideAyuda: (x) => pideAyuda(x, ok), pideExplicacion: (x) => pideExplicacion(x, ok),
      recordar: (tipo, texto, o) => { if (alma) alma.recordar(tipo, texto, o); },
      sync: () => mundo.sync(), set: (p) => { Object.assign(W, p); mundo.sync(); },
      // la casa es grande: en los trayectos largos aprieta un poco el paso
      ir: (x) => { x = Math.max(60, Math.min(LV.ANCHO - 60, x)); const d = Math.abs(x - C.L.x); return C.andar(x, ok, d > 700 ? C.velocidad * Math.min(1.45, 1 + (d - 700) / 2000) : undefined); },
      cara: (d) => C.face(d), pose: (...c) => C.pose(...c), poseAdd: (c, on) => C.poseAdd(c, on), prop: (p) => C.prop(p), libro: (c) => C.libro(c),
      esperar: (ms) => C.esperar(ms, ok),
      di: (t, o) => decir(t, o), fx, puff: (x, y, t, s) => mundo.puff(x, y, t, s),
      hora: () => reloj.hora(), noche: () => reloj.noche(), luzDia: () => reloj.luz(), x: () => C.L.x,
      evento: (e, i, nec) => M.evento(e, i, nec),
      oculta: (sel, on) => { const el = mundo.svg.querySelector(sel); if (el) el.style.opacity = on ? '0' : ''; },
      mirarA: (x, y) => C.mirarPunto(x, y), mirando: (on) => { mirandoFijo = on; if (!on) C.ojos(0, 0); },
      micro: () => C.micro(M.emocion().nombre, ok),
      dormir: (on) => { dormirVisual(on); if (!on) despertado(); },
      async hasta(cond, maxMs = 1e9, cada = 300) { const t0 = LV.ahora(); for (;;) { const r = cond(); if (r) return r; if (LV.ahora() - t0 > maxMs) return false; await C.esperar(cada, ok); } },
      async salir() { await A.ir(LV.X.puerta); await C.tween({ op: 0 }, 400, undefined, ok); fuera = true; },
      async volver() { C.L.x = LV.X.puerta; C.render(); await C.tween({ op: 1 }, 400, undefined, ok); fuera = false; await A.ir(LV.X.puerta - 130); },
      async sentar(sitio) {
        const s = { sillon: [LV.X.sillon, 1, 770, 'sillon'], escritorio: [LV.X.escritorio, -1, 788, 'escritorio'], cama: [LV.X.cama + 70, 1, 778, 'front'] }[sitio];
        await A.ir(s[0]); C.face(s[1]); mundo.capa(s[3]); C.pose('sit'); sentado = sitio;
        await C.tween({ y: s[2] }, 350, easeOut, ok);
      },
      async levantar() { await C.tween({ y: 820 }, 350, easeOut, ok); mundo.capa('front'); C.pose(); sentado = null; },
      async agacharse() { C.pose('agachar'); sentado = 'agachado'; await C.tween({ y: 866 }, 300, easeOut, ok); },
      async tumbarse() { mundo.capa('cama'); C.pose('sit'); sentado = 'cama-tumbado'; await C.tween({ x: 240, y: 885, rot: -90 }, 550, easeOut, ok); C.pose(); mundo.svg.classList.add('tapado'); },
      // easter eggs
      expr: (n) => { exprFija = n; },
      async brinco(alto = 30, ms = 150) { const y0 = C.L.y; await C.tween({ y: y0 - alto }, ms, easeOut, ok); await C.tween({ y: y0 }, ms, undefined, ok); },
      async mirarAlrededor() { await C.MICRO.alrededor(ok); },
      miradoDesde: (t0) => punteroT > t0 || toqueT > t0,
      marcarSorpresa: (id) => LV.marcarSorpresa && LV.marcarSorpresa(W, id, reloj.hora()),
      disco: (on) => { mundo.svg.classList.toggle('disco', !!on); W.radio = !!on; mundo.sync(); },
      async levantarseCama() { mundo.svg.classList.remove('tapado'); await C.tween({ x: 300, y: 820, rot: 0 }, 500, easeOut, ok); mundo.capa('front'); C.pose(); sentado = null; },
    };
    return A;
  }
  /* ── Caja negra (spec 046): qué le cortó una tarea, qué la despertó. Solo escribe cuando pasa algo.
   *    Verla: consola → LumiVida.cajaNegra()  ·  o el panel de ?lumi=debug. Local (localStorage 'lumi.caja'). ── */
  const CAJA_FUERA = /^(Error|quien|standFront|vida|anotar|marcarCorte|Array\.\w+|new Promise|Promise\.\w+|eval|\w*Timeout|<anonymous>)$/;
  function quien() {
    try {
      const nombres = String(new Error().stack || '').split('\n').slice(1)
        .map((l) => ((l.match(/at (?:async )?([\w$.<>]+) \(/) || [])[1] || '').replace(/^Object\./, '')).filter((n) => n && !CAJA_FUERA.test(n));
      return [...new Set(nombres)].slice(0, 3).join(' ← ') || 'desconocido';
    } catch (e) { return 'desconocido'; }
  }
  const caja = (() => { try { return JSON.parse(localStorage.getItem('lumi.caja') || '[]').slice(-80); } catch (e) { return []; } })();
  function anotar(tipo, detalle) {
    try {
      caja.push({ cuando: new Date().toLocaleTimeString(), hora: reloj ? reloj.hhmm() : '', tipo, detalle, fase: phase, hacia: actual ? actual.id : (durmiendo ? 'durmiendo' : null) });
      if (caja.length > 80) caja.splice(0, caja.length - 80);
      localStorage.setItem('lumi.caja', JSON.stringify(caja));
    } catch (e) { /* la caja negra nunca rompe nada */ }
  }
  let ultimoCorte = null;
  function marcarCorte() { try { if (actual || durmiendo) ultimoCorte = quien(); } catch (e) { /* */ } }
  LV.cajaNegra = () => { try { console.table(caja.slice(-30)); } catch (e) { /* */ } return caja.slice(); };
  LV.cajaNegra.borrar = () => { caja.length = 0; try { localStorage.removeItem('lumi.caja'); } catch (e) { /* */ } };

  /** Interrumpe lo que esté haciendo y deja a Lumi de pie, visible, mirando al frente. */
  function standFront() {
    marcarCorte();
    run++; mirandoFijo = false; actual = null; cerrarCarta(); saberAhora = null;
    if (durmiendo) dormirVisual(false);
    thinkEl.classList.remove('on'); C.prop(null); C.pose(); C.ojos(0, 0);
    if (sentado === 'cama-tumbado') C.L.x = 300;
    Object.assign(C.L, { rot: 0, y: 820, op: 1, s: 1 });
    sentado = null; fuera = false; mundo.capa('front'); C.face(1); C.render(); mundo.svg.classList.remove('tapado');
    ['.periodico', '.regadera', '.escoba'].forEach((s) => { const el = mundo.svg.querySelector(s); if (el) el.style.opacity = ''; });
  }

  /* Antes de actuar: a veces piensa (💭 con su necesidad más urgente) o duda un momento. */
  async function prepararse(a, ok) {
    const urg = M.urgente();
    const alivia = urg && (((a.efectos && a.efectos[urg]) || 0) + ((a.porHora && a.porHora[urg]) || 0)) > 0;
    if (alivia) { pensarEn(LV.NEC_ICONO[urg] + ' ' + a.icono); await C.esperar(1100, ok); }
    else if (Math.random() < 0.25) { pensarEn(a.icono, 900); await C.esperar(700, ok); }
    else if (Math.random() < 0.1) { C.MICRO.alrededor(ok).catch(() => {}); decir(pick(['Mmm… ¿qué hago ahora?', 'A ver, a ver…', '¡Ya sé!'])); await C.esperar(1200, ok); }
  }
  /** Bucle de vida: elige (IA de utilidad), actúa, aplica efectos, descansa un poco… hasta que lo interrumpan. */
  async function vida(pedido) {
    if (charlaOn) return;                                       // mientras habláis no se pone a hacer cosas (al acabar, sigue)
    if (vidaActiva && actual) marcarCorte();                    // spec 046: caja negra
    const tk = ++run, ok = alive(tk);
    if (pedido) M.pedir(pedido);
    vidaActiva = true;
    let cur = null;
    try {
      while (ok()) {
        vidaPulso = LV.ahora();
        // easter egg: entre acción y acción, a veces pasa algo gracioso (o el que se ha pedido: fiesta secreta, panel)
        const ctx0 = contexto();
        const sp = forzada || (!M.cola.length && phase === 'waiting' && !enCharla() && LV.ahora() - eventoT > HUECO_EVENTO && enCalma() && LV.ahora() >= respiroHasta && LV.sorpresaToca ? LV.sorpresaToca(ctx0) : null);
        if (sp) {
          forzada = null; eventoT = LV.ahora(); marcarCalma(); cur = sp; actual = sp; LV.marcarSorpresa(W, sp.id, reloj.hora());
          if (alma && !SIN_HUELLA.has(sp.id)) alma.recordar('sorpresa', `pasó algo rarísimo: ${(sp.nombre || sp.id).toLowerCase()}`, { emo: 0.6, peso: 0.4 });
          if (huellas && !SIN_HUELLA.has(sp.id)) huellas.hecho(sp.id, ctx0, { fuerte: (sp.nivel || 1) >= 2, emo: 0.6 });   // spec 024
          await sp.guion(actor(tk), ctx0);
          if (huellas && huellas.cola.length && phase === 'waiting') { const p = huellas.cola.shift(); decir(p.texto, { voz: !!p.voz }); await C.esperar(2600, ok); }
          cur = null; if (tk === run) actual = null;
          eventoT = LV.ahora(); marcarCalma();                    // spec 047: el hueco cuenta desde que ACABA
          await C.esperar(600 + Math.random() * 600, ok); continue;
        }
        if (LV.ahora() < respiroHasta && !M.cola.length) { await C.esperar(300, ok); continue; }   // spec 047: respiro (lo pedido no espera)
        const ctx = contexto(), el = M.elegir(ctx), a = el.accion;
        if (!a) { await C.esperar(1000, ok); continue; }
        if (michi) michi.observa(a.id, ctx);                    // spec 024: Michi aprende a predecirle
        if (real) real.observa(a.id, ctx);                      // spec 026: costumbres y lo que Michi dejó preparado
        if (agencia) agencia.lumiHace(a.id);                    // spec 027: ¿salió como Michi lo preparó?
        cur = a; actual = a;
        const mandado = ordenOk === a.id; if (mandado) ordenOk = null;   // se lo has pedido tú y ha dicho que sí: lo hace aunque no le toque
        if (el.motivo === 'pedido' && a.puede && !a.puede(ctx) && !a.siempreQuePida && !mandado) {
          decir(a.noPuede || pick(['Ahora mismo no me apetece mucho… 🙂', 'Mmm… luego, ¿vale? 🙂'])); await C.esperar(1600, ok); cur = null; continue;
        }
        if (el.motivo !== 'pedido' && !a.sinPensar) await prepararse(a, ok);   // sinPensar: va directo (p. ej. a por la caca de Michi)
        await a.guion(actor(tk, { pedido: el.motivo === 'pedido' }), ctx);
        if (a.aplica) a.aplica(W, contexto(), Math.random);       // con la hora de ahora (la animación lleva su tiempo)
        mundo.sync(); M.completar(a); cur = null; if (tk === run) actual = null;
        if (sulk.por || jokeAndSleep.por) respiroHasta = LV.ahora() + RESPIRO;   // spec 047: esperaba a que acabase; ahora, un respiro
        await vidaInterior(a, ok);                               // spec 024: sueños, idioma, creencias, Michi…
        if (alma && phase === 'waiting' && Math.random() < 0.08 && LV.ahora() - pensT > HUECO_PENSAR) {          // se acuerda de algo que vivisteis
          const f = alma.frase(); if (f) { pensT = LV.ahora(); pensarEn('💭', 1500); decir(f, { voz: Math.random() < 0.5 && sinPeligro(f) }); await C.esperar(2800, ok); }
        }
        if (Math.random() < 0.35) await C.micro(M.emocion().nombre, ok);
        await C.esperar(400 + Math.random() * 900, ok);
      }
    } catch (e) {
      if (!(e instanceof LV.Stop)) console.error('[Lumi]', e);
    } finally {
      if (cur) { anotar('tarea cortada', `${cur.id} ← ${ultimoCorte || 'desconocido'}`); ultimoCorte = null; }   // spec 046
      if (cur && cur.limpiar) { try { cur.limpiar(actor(-1)); } catch (e) { /* */ } }
      if (tk === run) { vidaActiva = false; actual = null; }
    }
  }
  /* ── Spec 023 · lo que sabes: tarjetas DENTRO de sus acciones (estudiar, leer un libro) ──────────────────
   * Solo despierto, sin eventos ni otra voz, no en el primer minuto y como mucho una cada 10 min (saber.puedeCarta).
   * El tiempo de la casita se para mientras le ayudas. Si no contestas, la tarjeta se va y Lumi sigue a lo suyo. */
  function ayudaPosible() {
    return !!(saber && saber.listo() && despiertoYLibre() && !enEvento() && !voice.ocupada && !done && !root.classList.contains('chatmode')
      && (saber.forzar || Date.now() - abiertoT > 60000) && saber.puedeCarta());
  }
  function cerrarCarta() {
    if (carta) { carta.cerrar(); carta = null; }
    if (reloj && reloj.pausadoPor('saber')) reloj.pausar(false, 'saber');
  }
  async function esperaCarta(ctl, ok, maxMs, quietoMs) {
    const t0 = Date.now();
    try { while (!ctl.hecho && Date.now() - t0 < maxMs && Date.now() - ctl.ultAct < quietoMs) await C.esperar(250, ok); }
    finally { if (!ctl.hecho) ctl.cerrar(); if (carta === ctl) carta = null; if (!carta && reloj.pausadoPor('saber')) reloj.pausar(false, 'saber'); }
    if (ctl.res && phase === 'waiting') startWait();           // contestar cuenta como hacerle caso
    return ctl.res;
  }
  async function pideAyuda(x, ok) {
    const q = saber.pregunta(x); if (!q) return null;
    saber.marcarCarta(); C.face(1);
    decir('Mmm… ¿me ayudas con una? 🤔', { voz: true });
    await C.esperar(900, ok);
    reloj.pausar(true, 'saber');
    carta = LV.cartaPregunta(root, q, { pista: (n) => saber.pista(x, n) });
    const res = await esperaCarta(carta, ok, 30000, 30000);
    if (!res) { decir('¡Vale! Ya lo miro yo solito. 🙂'); await C.esperar(1500, ok); return null; }
    const r = saber.responder(x.term, res);
    await C.esperar(res.ok ? 900 : 2400, ok);
    if (res.ok) {
      M.evento('alegria', 0.8, { compania: 6 }); fx(['⭐', '✨'], 4, C.L.x, 470);
      if (alma) { alma.ganar(2, 'repaso'); alma.vivir('caso', 0.3); }
      if (personas) personas.trato(0.08);
      decir(res.ayudas ? `¡Eso es, «${x.term}»! Con la pista lo he pillado. ¡Gracias! 🙌` : `¡Eso es, «${x.term}»! ¡Gracias por ayudarme! 🙌`);
    } else {
      M.evento('curioso', 0.6, { compania: 4 });
      decir(`Me lo apunto: «${x.term}»: ${x.corta}. 📝`);
    }
    if (alma) alma.recordar('repaso', `me ayudaste con «${x.term}»`, { emo: res.ok ? 0.5 : 0.2, peso: 0.4, clase: true });
    await C.esperar(2800, ok);
    if (r.base) { decir(`Creo que antes nos vendría bien repasar «${r.base.term}»: es la base. Lo miraré pronto. 🧱`); await C.esperar(3200, ok); }
    return res;
  }
  async function pideExplicacion(x, ok) {
    saber.marcarCarta(); C.face(1);
    decir('¿Me lo explicas? 🙏', { voz: true });
    await C.esperar(700, ok);
    reloj.pausar(true, 'saber');
    carta = LV.cartaEnsenar(root, x.term, { evaluar: (t) => saber.ensenar(x.term, t), suelto: !!x.suelto });
    const res = await esperaCarta(carta, ok, 180000, 45000);
    if (!res) { decir('Bueno, ya lo pensaré yo. 🙂'); await C.esperar(1500, ok); return null; }
    if (res.nivel === 'bien' || res.nivel === 'casi') {
      saber.aprendido(x.term, res.nivel); saber.responder(x.term, { ok: true, ayudas: res.nivel === 'casi' ? 1 : 0 });
      M.evento('alegria', 0.9, { compania: 8, curiosidad: 10 }); fx(['💡', '✨'], 5, C.L.x, 470);
      if (alma) { alma.ganar(2, 'enseñar'); alma.vivir('charla', 0.5); alma.recordar('ensenado', `me enseñaste qué es «${x.term}»`, { emo: 0.7, peso: 0.6, clase: true }); }
      decir(res.nivel === 'bien' ? '¡Ahora lo entiendo! Lo explicas genial. Me lo guardo en mi diario. 📓💡'
        : `¡Vale, creo que ya lo pillo! En tus apuntes también dice: «${x.corta}». 📓`);
    } else {
      saber.aprendido(x.term, 'poco'); saber.responder(x.term, { ok: false });
      M.evento('curioso', 0.6, { compania: 4 });
      decir(res.nivel === 'nolose' ? `¡No pasa nada! Lo miramos juntos: «${x.term}»: ${x.corta}. 📖` : `Mmm, en tus apuntes lo cuentan así: «${x.term}»: ${x.corta}. 📖`);
    }
    await C.esperar(4500, ok);
    return res;
  }
  /** El usuario ha tocado algo: Lumi deja lo que hace y va a usarlo. */
  function pedirAccion(id) {
    if (phase !== 'waiting' || done) return;
    if (protegida()) { decir('Ahora no… estamos dentro de la simulación. 🕶️'); return; }   // spec 039
    standFront(); vida(id);
  }

  /* Bucle por fotograma: reloj, necesidades, gato, mundo, cara, velocidad, mirada, cámara, bocadillos y panel. */
  function bucle(now) {
    if (!root || !root.isConnected) return false;
    if (!dbgEl && reloj.vel() !== 1) reloj.vel(1);             // fuera de depuración, el tiempo siempre a ×1
    if (phase !== 'oscuro' && reloj.pausadoPor('oscuro')) reloj.pausar(false, 'oscuro');
    if (!root.classList.contains('chatmode') && reloj.pausadoPor('chat')) reloj.pausar(false, 'chat');
    if (!carta && reloj.pausadoPor('saber')) reloj.pausar(false, 'saber');
    if (mundo.cieloF != null && !cieloAnim && !(actual && actual.id === 'reloj_rebelde')) mundo.cieloF = undefined;
    const dh = reloj.avanzar();
    if (dh > 0) {
      M.tick(dh, durmiendo ? LV.porId('dormir') : actual);
      gato.tick(dh); LV.mundoTick(W, dh, true);
      if (reloj.dia() !== W.dia) { LV.nuevoDia(W); W.dia = reloj.dia(); mundo.sync(); if (alma) alma.cerrarDia(); }
      if (alma && phase !== 'chat' && phase !== 'vacia' && (almaDh += dh) >= 0.05) { alma.tick(almaDh, contexto()); almaDh = 0; }
      if (huellas && phase !== 'chat' && phase !== 'vacia' && (huellasDh += dh) >= 0.05) { huellas.tick(huellasDh, { ...contexto(), horaAbs: horaAbs() }); huellasDh = 0; }
      const antes = W.clima;
      if (phase !== 'oscuro' && LV.climaTick(W, horaAbs(), Math.random, dh)) { mundo.sync(); comentarClima(antes, W.clima); }
    }
    if (charlaOn && (!enCharla() || Date.now() - charlaRealT > 45000)) finCharla();   // tope duro: 45 s reales sin contestar nada nuevo
    // vigilante: si está esperando y lleva 3 min sin que su vida dé un paso (y no duerme ni habláis), vuelve a lo suyo
    if (!done && !liberando && !charlaOn && !carta && !durmiendo && phase === 'waiting' && vidaPulso && LV.ahora() - vidaPulso > 180000) { anotar('vigilante', `3 min sin dar un paso (${actual ? actual.id : '—'})`); vidaPulso = LV.ahora(); vidaActiva = false; vida(); }
    if (real && LV.ahora() - realT > 1000 && !enCharla()) { realT = LV.ahora(); try { tickRealidad(); if (agencia && !done && phase !== 'liberacion' && phase !== 'vacia' && LV.ahora() - eventoT > 20000 && enCalma()) agencia.tick(); if (planes && !done && phase !== 'liberacion' && phase !== 'vacia') planes.tick(); } catch (e) { /* nunca rompe la escena */ } }
    mundo.tick(reloj, now);
    if (personas && personas.on) { const ch = root.classList.contains('chatmode'); if (ch !== camPausada) { camPausada = ch; personas.pausar(ch); } }   // solo en la habitación
    const emo = M.emocion();
    C.expresar(exprFija || emo.nombre);
    C.velocidad = 0.26 * (0.65 + 0.45 * M.nec.energia / 100) * ({ alegria: 1.12, orgullo: 1.1, triste: 0.82, cansado: 0.8 }[emo.nombre] || 1);
    if (!mirandoFijo && !durmiendo) {
      if (now < mirarPantallaHasta || charlaOn) C.ojos(0, 0.4);
      else if (now - punteroT < 2500 && punteroXY) C.mirarPunto(punteroXY.x, punteroXY.y);
      else if (now - punteroT < 2700) C.ojos(0, 0);
    }
    mundo.camara(C.L.x);
    placeBubble();
    if (dbgEl && now - dbgT > 400) { dbgT = now; pintarDebug(); }
    return true;
  }

  /* ── Entradas (aleatorias) ──────────────────────────────────────────────── */
  const L = () => C.L;
  const ENTRIES = {
    async puerta() { L().x = LV.X.puerta; L().op = 0; C.render(); mundo.camara(LV.X.puerta - 300, true); await C.tween({ op: 1 }, 400); await C.andar(HOME); },
    async rebote() { L().x = HOME; L().y = -500; C.render(); await C.tween({ y: 820 }, 1300, bounce); fx(['💥', '⭐'], 6, HOME, 800); },
    async voltereta() { L().x = HOME - 700; L().rot = -720; C.render(); await C.tween({ x: HOME, rot: 0 }, 1500, easeOut); },
    async magia() { L().x = HOME; L().s = 0.01; L().rot = -360; C.render(); fx(['✨', '⭐', '🌟', '💫'], 16, HOME, 600); await C.tween({ s: 1, rot: 0 }, 1200, easeOut); },
    async teletransporte() {
      L().x = HOME; L().op = 0; C.render(); fx(['⚡', '✨'], 8, HOME, 600);
      for (let i = 0; i < 6; i++) { L().op = i % 2 ? 0.2 : 0.9; L().x = HOME + (Math.random() - 0.5) * 40; C.render(); await sleep(110); }
      L().x = HOME; L().op = 1; C.render();
    },
    async cohete() { L().x = HOME; L().y = 1400; C.render(); fx(['🔥', '💨', '✨'], 10, HOME, 850); await C.tween({ y: 760 }, 1100, easeOut); await C.tween({ y: 820 }, 400, bounce); },
  };

  /* ── Guion de la bienvenida y eventos sociales ──────────────────────────── */
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }
  async function intro() {
    if (ojo && real) { const u = ojo.O.ev.filter((e) => e.tipo === 'eleccion').slice(-1)[0]; if (u) real.entreVisitas(Date.now() - u.t); }   // spec 026
    if (ojo) ojo.inicioVisita({ pid: pidAhora() });            // spec 025: Michi apunta tu visita
    if (vaciaLib) return habitacionVacia();
    if (LV.OSCURO && ls.get('lumi.sueno') === '1') {          // después del GAME OVER: se levanta de la cama con mal cuerpo
      await suenoRaro(); if (done) return;
      showChoices(); showSay(''); if (!vidaActiva) vida(); return;
    }
    if (LV.OSCURO && oscuro) { Object.assign(L(), { x: HOME, y: 820, op: 1, s: 1, rot: 0 }); C.render(); showChoices(); return volverOscuro(); }
    const kind = pick(Object.keys(ENTRIES));
    root.dataset.entrada = kind;
    let hello = ls.get('lumi.visita') === hoy() ? pick(HELLO_VUELTA) : pick(HELLO);
    if (alma) {                                                // spec 022: se acuerda de ti… y de cómo le has tratado
      const dias = alma.visita();
      if (M.pers.confiado < 0.35) hello = pick(['Ah… eres tú. Hola. 😐', 'Hola… No sé si fiarme de ti todavía. 😒', 'Mmm. Hola. Ya veremos qué tal hoy.']);
      else if (dias >= 2) hello = `¡Cuánto tiempo! ${Math.floor(dias)} días sin verte… ¡te he echado de menos! 💛`;
      else if (M.pers.sociable > 0.75 && Math.random() < 0.5) hello = '¡¡Has venido!! ¡Qué ilusión me hace verte! 🤗';
      const f = M.pers.confiado >= 0.35 && Math.random() < 0.55 ? alma.frase({ minEdad: 20 * 60e3, sinClase: true }) : '';
      if (f) hello += ' ' + f;
    }
    let volvio = renacido;
    if (amnesia) { const am = await Promise.race([amnesia, sleep(1500)]); if (am === true) { volvio = true; if (real && !renacido) real.abrirCiclo({ causa: 'amnesia' }); hello = 'Hola… Es raro: no me acuerdo de casi nada… pero siento que te conozco. 🤔'; } }   // spec 024
    if (renacido) hello = LV.LIBERACION.regreso;               // spec 025
    if (volvio) setTimeout(michiMiraAlQueVolvio, 6000); else michiAlLlegar();
    ls.set('lumi.visita', hoy());
    prefetch(hello); prefetch(ASK);                            // la voz se prepara mientras Lumi hace su entrada
    try { await ENTRIES[kind](); } catch (e) { /* */ }
    exprFija = 'alegria';
    const speaking = say(hello, { onStart: () => { C.pose('wave'); fx(['🎉', '⭐', '💛', '🎈', '✨'], 12, C.L.x, 500); } });
    const nSaludo = voice.n;
    await sleep(1600);                                         // las tarjetas salen enseguida, sin esperar a la voz
    if (done) return;
    showChoices();
    await speaking;
    C.pose(); exprFija = null;
    if (done || phase !== 'waiting') return;
    if (voice.n === nSaludo) {                                 // si ya te ha contestado a otra cosa, no te pisa con la pregunta
      await say(ASK);
      if (done || phase !== 'waiting') return;
      if (voice.n === nSaludo + 1) showSay('');
    }
    await esperaInicial();
    if (done || phase !== 'waiting') return;
    if (!vidaActiva) vida();
  }
  /** Spec 041: solo la primera vez de cada entrada. Si le hablas o le pides algo, la espera acaba antes. */
  async function esperaInicial() {
    if (yaEsperado || vidaActiva) return;
    yaEsperado = true; primeraEspera = Date.now() + ESPERA_INICIAL;
    clearTimers(); standFront(); C.face(1); root.dataset.espera = '1';
    while (!done && phase === 'waiting' && !vidaActiva && esperandoInicio()) {
      if (!charlaOn) C.face(1);                                // te mira mientras espera
      await sleep(500);
    }
    primeraEspera = 0; delete root.dataset.espera;
    if (!done && phase === 'waiting' && !charlaOn) startWait();   // los 25 s de «me ignoras» cuentan desde aquí
  }
  /* Ventana emergente de opciones: se esconde cuando Lumi duerme y vuelve en cuanto el micro oye a alguien. */
  let popTimer = 0;
  function popup(on) { if (!top) return; clearTimeout(popTimer); top.classList.toggle('gone', !on); top.setAttribute('aria-hidden', String(!on)); }
  function heard() {
    if (done) return;
    if (phase === 'sleep') {
      popup(true); clearTimeout(popTimer);
      popTimer = setTimeout(() => { if (phase === 'sleep') popup(false); }, 15000);   // si vuelve el silencio, se esconde otra vez
      return;
    }
    mirarPantallaHasta = LV.ahora() + 2500;              // despierto: mira hacia ti al oír algo
    if (phase === 'waiting' && LV.ahora() - oidoT > 12000) { oidoT = LV.ahora(); fx(['❓'], 1, C.L.x + 30, C.L.y - 380); M.evento('curioso', 0.5, { compania: 3 }); }
  }
  function showChoices() {
    top.hidden = false; phase = 'waiting';
    choices.querySelector('button').focus({ preventScroll: true });
    earStart(onVoice);
    startWait();
  }
  // las próximas frases se eligen y se preparan antes, para que la voz llegue a tiempo con la cara y el gesto
  const next = { mood: 'sad', moodLine: '', joke: '', wake: '' };
  function planNext() {
    next.mood = Math.random() < 0.5 ? 'angry' : 'sad'; next.moodLine = pick(MOODS[next.mood]);
    next.joke = '¿Te cuento un chiste? ' + pick(JOKES); next.wake = pick(WAKE);
    [next.moodLine, next.joke, SLEEP_DIA, SLEEP_NOCHE, next.wake].forEach(prefetch);
  }
  function startWait() {
    if (!next.moodLine) planNext();                            // una sola vez por ronda (tocar la pantalla no pide más audios)
    clearTimers(); sulk.hasta = jokeAndSleep.hasta = 0; sulk.por = jokeAndSleep.por = null;   // spec 046: cada espera nueva cuenta desde cero
    const k = 1 + round;
    timers.push(setTimeout(sulk, T_MOOD * k), setTimeout(jokeAndSleep, T_JOKE * k));
  }
  /** Spec 046: el enfado y la siesta de aburrimiento esperan a que acabe la tarea que tiene entre manos (como mucho 30 s):
   *  antes la dejaba a medias (los dientes, la cama…) y parecía que saltaba de una cosa a otra sin sentido. */
  function acabaPrimero(fn) {
    if (actual && actual.id && !actual.soloEvento) {
      if (fn.por !== actual) { fn.por = actual; fn.hasta = Date.now() + 30000; }   // el tope cuenta por tarea
      if (fn.hasta > Date.now()) { timers.push(setTimeout(fn, 400)); return true; }
    }
    fn.hasta = 0; fn.por = null; return false;
  }
  async function sulk() {
    if (phase !== 'waiting' || done || charlaOn) return;           // si estáis hablando, no se siente ignorado
    if (esperandoInicio()) return;                             // spec 041: la primera espera vuelve a contar al acabar
    if (carta) { startWait(); return; }                        // spec 023: con su tarjeta delante no se siente ignorado
    if (enEvento() || voice.ocupada) { timers.push(setTimeout(sulk, 12000)); return; }   // no protesta encima de otra cosa
    if (actual && actual.sinPensar) { timers.push(setTimeout(sulk, 12000)); return; }   // spec 038: ni a mitad de recoger la caca (perdía la bolsa)
    if (acabaPrimero(sulk)) return;                            // spec 046: termina lo que hace y luego protesta
    if (esperaCalma(sulk)) return;                             // spec 047: ni pegado a otro evento ni sin respirar
    phase = 'mood'; marcarCalma();
    if (alma) alma.vivir('ignorado');
    if (ojo) ojo.anota('ignorado', { pid: pidAhora() });
    if (gato && michiIntenciones.includes('entretener')) { gato.hacer('jugar'); setTimeout(() => decirCuandoCalle('Menos mal que tengo a Michi… 🐱', {}, 8000, despiertoYLibre), 9000); }
    standFront();
    const enfado = next.mood === 'angry';
    exprFija = enfado ? 'enfado' : 'llora';
    M.evento(enfado ? 'enfado' : 'triste', 0.9, { compania: -5 });
    earPause(true);
    await say(next.moodLine);
    earPause(false);
    await sleep(1500);
    if (phase !== 'mood' || done) return;
    exprFija = null; showSay(''); phase = 'waiting'; marcarCalma();   // spec 047: la calma cuenta desde que acaba
    vida();
  }
  async function jokeAndSleep() {
    if (done || charlaOn || (phase !== 'waiting' && phase !== 'mood')) return;
    if (esperandoInicio()) return;                             // spec 041
    if (carta) { startWait(); return; }
    if (enEvento() || voice.ocupada || (actual && actual.sinPensar)) { timers.push(setTimeout(jokeAndSleep, 12000)); return; }   // spec 038: no corta escenas (matrix, kawaii…) ni la caca
    if (acabaPrimero(jokeAndSleep)) return;                    // spec 046: termina lo que hace y luego el chiste y la siesta
    if (esperaCalma(jokeAndSleep)) return;                     // spec 047
    phase = 'joke'; marcarCalma();
    anotar('se aburre', 'nadie le hace caso: chiste y siesta');  // spec 046
    standFront(); exprFija = 'alegria'; earPause(true);
    await say(next.joke);
    if (phase !== 'joke' || done) return;
    fx(['😂', '🤣', '😆'], 8, C.L.x, 450);
    await sleep(1200);
    exprFija = null;
    const noche = reloj.noche() || reloj.hora() >= 20.5;
    await say(noche ? SLEEP_NOCHE : SLEEP_DIA);
    earPause(false);
    if (phase !== 'joke' || done) return;
    marcarCalma();                                             // spec 047: la siesta empieza tranquila
    if (noche) { W.desvelado = false; vida('dormir'); return; }                     // de noche: pijama, luz apagada y a la cama
    // de día: siesta en el sillón de 1,5–2,5 h del juego (15–25 s); si al despertar ya es de noche, empalma y a la cama
    const tk = ++run;
    try {
      const r = await LV.siestaSillon(actor(tk), { horas: 1.5 + Math.random() });
      if (tk === run && !done) { if (r === 'noche') W.desvelado = false; vida(r === 'noche' ? 'dormir' : undefined); }
    } catch (e) { if (!(e instanceof LV.Stop)) console.error('[Lumi]', e); }   // lo despertaron (toque, tecla o voz)
  }
  async function wake() {
    if (done) return;
    anotar('se despierta', quien());                            // spec 046
    const deNoche = reloj.noche();
    phase = 'mood'; clearTimers();
    standFront();
    popup(true); round++;
    exprFija = 'sorpresa'; fx(['❗', '✨'], 5, C.L.x, 430);
    M.evento('sorpresa', 0.8, { compania: 8 });
    if (deNoche) { W.desvelado = true; clearTimeout(wake.t); wake.t = setTimeout(() => { W.desvelado = false; }, 60000); }   // te hace compañía un rato antes de volver a la cama
    earPause(true);
    await say(deNoche ? pick(WAKE_NOCHE) : next.wake || pick(WAKE)); next.moodLine = '';
    earPause(false);
    if (done) return;
    exprFija = null; showSay(''); phase = 'waiting'; marcarCalma();   // spec 047: nada raro nada más despertar
    startWait(); vida();
  }
  /* ── Modo oscuro (lumi_oscuro.js, spec 021 §18): si insultas a Lumi… ───── */
  const TITULO = '¿Qué te apetece hacer hoy?';
  const nocheCerrada = () => { const hh = reloj.hora(); return hh >= 22 || hh < 4; };
  /** 1.er insulto → modo asesino; 2.º → GAME OVER. Devuelve true si era un insulto. */
  function insultado(t) {
    if (done || !LV.analizarInsulto || phase === 'intro' || phase === 'chat' || phase === 'liberacion' || phase === 'vacia') return false;
    const r = LV.analizarInsulto(t); if (!r) return false;
    if (/\b(michi|gato)\b/.test(norm(t))) { insultoAMichi({ i: r.insulto, f: r.frase, tipo: r.tipo }, 'voz'); return true; }   // spec 025
    if (ojo) ojo.anota('insulto', { pid: pidAhora(), palabra: r.insulto, via: 'voz' });
    if (personas) { const p = personas.actualReciente(); personas.trato(-0.5); if (michi && p) michi.trato(p.id, -0.5); }   // spec 024: se acuerda de quién fue
    const v = { i: r.insulto, f: r.frase, tipo: r.tipo };
    if (oscuro) gameOver(v); else modoAsesino(v);
    return true;
  }
  /** ¿Es Lumi oyéndose a sí mismo? (el micro sigue abierto mientras habla, para que le puedas pedir perdón a media frase) */
  function esEco(t) {
    const ws = LV.normInsulto(t).split(' ').filter(Boolean); if (!ws.length) return false;
    const now = LV.ahora();
    return eco.some((e) => { if (e.hasta < now) return false; const set = new Set(e.n.split(' ')); return ws.filter((w) => set.has(w)).length / ws.length >= 0.6; });
  }
  /** Lo que se ve: ropa de «trabajo», cara, plásticos, viñeta roja, título del menú y ojos clavados en ti. */
  function ponerOscuro() {
    root.classList.add('oscuro'); C.svg.classList.add('dexter', 'asesino'); LV.plasticos(mundo, true);
    exprFija = 'aburrido'; mirarPantallaHasta = LV.ahora() + 1e9; C.face(1);
    top.querySelector('.lh-title').textContent = LV.OSCURO.titulo;
    if (climaAntes == null) climaAntes = { c: W.clima, h: W.climaHasta };
    reloj.pausar(true, 'oscuro'); W.clima = 'lluvia'; mundo.sync();
    if (!voice.muted) LV.musicaOscura.play(0.35);            // 🎵 bajita, para que se le oiga hablar
  }
  function quitarOscuro() {
    if (!root) return;
    root.classList.remove('oscuro'); C.svg.classList.remove('dexter', 'asesino'); LV.plasticos(mundo, false);
    if (exprFija === 'aburrido') exprFija = null; mirarPantallaHasta = 0; C.prop(null); C.pose(); C.L.s = 1; C.render();
    top.querySelector('.lh-title').textContent = TITULO;
    reloj.pausar(false, 'oscuro');
    if (climaAntes) { W.clima = climaAntes.c; W.climaHasta = Math.max(climaAntes.h ?? 0, horaAbs() + 1); climaAntes = null; }
    else W.climaHasta = horaAbs() + 0.5 + Math.random();                 // venía del modo oscuro de antes: escampa pronto
    mundo.sync();
    LV.musicaOscura.stop(1800);
  }
  /** Quieto, cuchillo en mano, mirándote. De vez en cuando susurra algo. */
  async function acechar(tk) {
    const ok = alive(tk);
    popup(true); showSay(''); acechoTk = tk;
    try {
      for (;;) {
        await C.esperar(13000 + Math.random() * 10000, ok);
        if (phase !== 'oscuro') return;
        decir(LV.fraseOscura('susurros', dicho), { voz: Math.random() < 0.4 }); if (Math.random() < 0.3) mundo.flash();
      }
    } catch (e) { /* lo han interrumpido */ }
  }
  async function modoAsesino(v = {}) {
    if (done || phase === 'oscuro' || liberando) return;
    if (ojo) { const r = ojo.agravio('asesino', { pid: pidAhora(), insulto: v.i }); refrescarExp(); if (r.liberar) return liberacion(v); }   // spec 025
    oscuro = 1; ss.set('lumi.oscuro', '1');
    dicho = v; ss.set('lumi.insulto', JSON.stringify(v));
    if (alma) { alma.recordar('insulto', 'me dijiste cosas muy feas', { emo: -1, privado: true }); alma.vivir('insulto'); }
    clearTimers(); stopSpeaking(); popup(false);
    standFront(); phase = 'oscuro';
    const tk = ++run, ok = alive(tk), A = actor(tk), monologo = LV.monologoOscuro(v);
    const hablar = async (t, ms = 600) => { await say(t); if (!ok()) throw new LV.Stop(); await C.esperar(ms, ok); };
    try {
      if (gato && gato.asustar) gato.asustar(C.L.x);
      exprFija = 'aburrido'; C.face(1); mirarPantallaHasta = LV.ahora() + 1e9; showSay('');
      await C.esperar(1600, ok);                                 // silencio incómodo…
      if (!nocheCerrada()) {                                     // …y el reloj corre solo hasta que es noche cerrada
        // solo el cielo y las agujas (3,5 s): la vida de Lumi y Michi no se acelera
        const f0 = reloj.frac(), df = ((22.5 / 24 - f0) % 1 + 1) % 1, t0 = LV.ahora(), ms = 3500;
        cieloAnim = true;
        try {
          await A.hasta(() => {
            const k = Math.min(1, (LV.ahora() - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
            mundo.cieloF = (f0 + df * e) % 1; return k >= 1;
          }, 8000, 16);
          reloj.saltar(df * 24);
        } finally { mundo.cieloF = undefined; cieloAnim = false; }
      }
      mundo.flash(); fx(['💨', '💨', '💨'], 8, C.L.x, 600);
      ponerOscuro();                                             // en el destello, ya lleva puesta la ropa de «trabajo»
      await C.esperar(1200, ok);
      for (let i = 0; i < monologo.length; i++) {
        if (i === 1) await C.tween({ s: 1.12 }, 1500, easeOut, ok);   // se acerca a la pantalla
        if (i === 3) { mundo.flash(); await C.tween({ s: 1.25 }, 1500, easeOut, ok); }
        await hablar(monologo[i], i === monologo.length - 1 ? 200 : 900);
      }
      // a la cocina…
      C.L.s = 1; C.render(); mirarPantallaHasta = 0;
      await A.ir(LV.X.puerta); await C.tween({ op: 0 }, 500, undefined, ok);
      await C.esperar(1300, ok); fx(['¡clinc!'], 1, LV.X.puerta - 40, 430);
      await C.esperar(1100, ok); fx(['…'], 1, LV.X.puerta - 40, 430);
      await C.esperar(1400, ok); mundo.flash();
      // …y vuelve con el cuchillo
      C.prop('cuchillo'); await C.tween({ op: 1 }, 500, undefined, ok);
      await A.ir(HOME); C.face(1); mirarPantallaHasta = LV.ahora() + 1e9;
      await C.tween({ s: 1.2 }, 900, easeOut, ok);
      C.pose('linterna'); mundo.flash(); LV.musicaOscura.vol(0.6, 400);
      await hablar(LV.fraseOscura('cuchillo', v), 1200);
      C.pose(); await hablar(LV.fraseOscura('cuchillo2', v), 300);
      LV.musicaOscura.vol(0.45, 2000);
      if (ojo && ojo.nivel() >= 1) michiSusurra(pick(LV.LIBERACION.atento), 4500, true);   // spec 025: Michi lo ha visto
      acechar(tk);
    } catch (e) {
      if (!(e instanceof LV.Stop)) console.error('[Lumi]', e);
    }
  }
  /** Vuelves a la habitación y sigue ahí, como lo dejaste. */
  function volverOscuro() {
    clearTimers(); standFront(); phase = 'oscuro';
    const tk = ++run;
    if (!nocheCerrada()) reloj.saltar((22.5 - reloj.hora() + 24) % 24);
    ponerOscuro(); C.prop('cuchillo'); C.L.s = 1.2; C.render();
    decir(LV.fraseOscura('vuelta', dicho), { voz: true, prioridad: true });
    acechar(tk);
  }
  /** Le pides perdón: se le pasa… por esta vez. */
  async function calmarse() {
    if (phase !== 'oscuro' || done) return;
    oscuro = 0; ss.set('lumi.oscuro', '0');
    if (alma) { alma.recordar('perdon', 'me pediste perdón', { emo: 0.4, privado: true }); alma.vivir('perdon'); }
    if (ojo) { ojo.anota('perdon', { pid: pidAhora() }); ojo.alivio(0.5); if (ojo.debeAvisar()) setTimeout(michiAviso, 9000); }   // spec 025
    const tk = ++run, [c1, c2] = LV.fraseOscura('calma', dicho);
    phase = 'mood';                                            // ya no está en modo oscuro (si lo vuelves a insultar, vuelta a empezar)
    dicho = {}; ss.set('lumi.insulto', '{}');
    fx(['💨', '✨'], 8, C.L.x, 600); quitarOscuro();
    await say(c1);
    if (tk !== run || done) return;
    exprFija = 'alegria'; await say(c2);
    if (tk !== run || done) return;
    exprFija = null; showSay(''); phase = 'waiting'; popup(true); startWait(); vida();
  }
  /** Segundo insulto: pantalla roja, Lumi en rojo y GAME OVER. Luego, a dar clase. */
  function gameOver(v = {}) {
    if (done || liberando) return;
    if (ojo) { const r = ojo.agravio('gameover', { pid: pidAhora(), insulto: v.i || dicho.i }); if (r.liberar) return liberacion(v.i ? v : dicho); }   // spec 025
    const fin = LV.fraseOscura('gameover', v.i ? v : dicho);
    if (alma) alma.vivir('gameover');
    ls.set('lumi.sueno.v', JSON.stringify(dicho.i ? dicho : v));     // para el sueño de la próxima vez
    done = true; phase = 'done'; run++; clearTimers(); earStop(); stopSpeaking(); if (gato) gato.parar();
    oscuro = 0; ss.set('lumi.oscuro', '0'); ls.set('lumi.sueno', '1'); ss.set(SEEN, '1');
    reloj.pausar(false, 'oscuro');
    C.svg.classList.add('dexter', 'asesino'); C.prop('cuchillo'); C.pose('linterna');
    const NS = 'http://www.w3.org/2000/svg', spr = document.createElementNS(NS, 'svg');
    spr.setAttribute('viewBox', '-170 -440 340 470'); spr.setAttribute('class', 'spr'); spr.setAttribute('aria-hidden', 'true');
    spr.innerHTML = '<filter id="lv-rojo"><feColorMatrix type="matrix" values=".55 .8 .25 0 .08  0 .06 .02 0 0  0 .06 .02 0 0  0 0 0 1 0"/></filter>';
    const cl = C.svg.cloneNode(true); cl.removeAttribute('transform'); cl.setAttribute('filter', 'url(#lv-rojo)'); spr.append(cl);
    root.append(h('div', { class: 'lv-gameover', role: 'alert' }, spr, h('b', { text: 'GAME OVER' }), h('small', { text: fin })));
    say(fin, { wait: false });
    if (!voice.muted) LV.musicaOscura.play(0.95, 300);
    setTimeout(() => { stopSpeaking(); root.classList.remove('chatmode'); closeAll(); }, reduced ? 1500 : 5500);
  }
  /** Después del GAME OVER, la próxima vez: se levanta de la cama. «He tenido un sueño muy raro…» */
  async function suenoRaro() {
    ls.set('lumi.sueno', '0');
    const tk = ++run, ok = alive(tk), A = actor(tk);
    try {
      reloj.saltar((8 - reloj.hora() + 24) % 24);              // amanece
      W.clima = 'sol'; A.set({ pijama: true }); C.ropa(true);
      Object.assign(C.L, { x: LV.X.cama + 70, y: 820, op: 1, s: 1, rot: 0 }); C.render(); mundo.camara(LV.X.cama + 300, true);
      await A.tumbarse(); exprFija = 'dormido';
      await C.esperar(2000, ok);
      exprFija = 'sorpresa'; fx(['❗', '💦'], 4, LV.X.cama + 40, 760);
      await A.brinco(18, 120); await C.esperar(600, ok);
      await A.levantarseCama(); C.face(1); exprFija = 'miedo';
      let v = {}; try { v = JSON.parse(ls.get('lumi.sueno.v') || '{}') || {}; } catch (e) { /* */ }
      for (const t of LV.fraseOscura('sueno', v, v.i ? null : (x) => !/\{[iIf]\}/.test(x.join(' ')))) { await say(t); if (!ok()) return; await C.esperar(500, ok); }
    } catch (e) {
      if (!(e instanceof LV.Stop)) console.error('[Lumi]', e);
    } finally { if (tk === run) exprFija = null; }
  }
  /** Spec 041: ¿le estás diciendo que te vas a dar clase? Es una orden prioritaria: vale aunque Lumi esté charlando,
   * hablando o en pausa, o Michi acabe de hablar. En plena charla solo valen las frases claras («dar clase», «vamos a
   * clase»…), para que «la clase de ayer…» no te saque; fuera de la charla también «clase» o «el aula» a secas. */
  function quiereClase(n, enCharla) {
    const w = String(n || '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(oye |eh |venga |vale |pues )?(lumi )?/, '')
      .replace(/\bclases\b/g, 'clase').replace(/\baulas\b/g, 'aula');   // spec 051: Vosk oye a menudo «dar clases»
    if (!w || w.split(' ').length > 7) return false;
    if (/^(no|nunca|tampoco)\b|\bno (quiero|vamos|voy|me apetece)\b/.test(w)) return false;   // «no quiero dar clase»
    if (/^(quien|que|cuando|donde|como|cual|por que|cuantos?|has|hay)\b/.test(w)) return false;   // preguntas: «¿quién da clase hoy?»
    const clara = /\b(dar|da|demos|damos|a dar) (la |una )?clase\b|\b(empez|empiez|comenz|comienz|inici)\w* (la |una )?clase\b/.test(w)
      || /\b(vamos|vamonos|vayamos|me voy|nos vamos|ir|ve|vete|llevame|llevanos|voy) (a |al )?(dar )?(la )?(clase|aula)\b/.test(w)
      || /\bmodo (clase|aula)\b/.test(w) || /^(a|al) (la )?(clase|aula)( ya)?$/.test(w);
    if (clara) return true;
    return !enCharla && /^(quiero |vamos a |venga )?(la clase|clase|aula|el aula)$/.test(w);
  }
  function onVoice(t) {
    const n = norm(t);
    heard();
    const aClase = phase !== 'liberacion' && phase !== 'vacia' && quiereClase(n, charlaOn);   // spec 041
    if (LV.normInsulto && esEco(t) && !(aClase && !/chat/.test(n))) return;   // es su propia voz (su «…chatear o dar clase» no cuenta)
    if (LV.ahora() - michiHablaT < 5000 && !aClase) return;    // spec 028: la voz de Michi tampoco cuenta
    if (phase === 'liberacion') return;
    if (phase === 'vacia') { if (/(clase|aula|ensen|profe|leccion)/.test(n)) choose('aula'); else if (/(chat|charl|convers|hablar contigo|pregunt)/.test(n)) choose('chat'); return; }
    oidoUltimo = t;
    if (window.LumiJuegos && window.LumiJuegos.oir(t, { origen: 'habitacion' })) return;   // spec 036: «quiero jugar», «pausa»…
    if (window.AulaQuien && window.AulaQuien.oir(t, { origen: 'habitacion' })) return;   // spec 035: «soy Ana», «¿quién soy?»…
    if (aClase) return choose('aula');                          // spec 041: antes que la charla, Michi, «para»…
    if (oirExtra(t, n, 'voz')) return;                          // spec 038: «matrix», «modo kawaii», «para»…
    if (personas && personas.on) personas.oido();              // spec 024: ¿de quién es esta voz? (solo con 👁 encendido)
    if (phase === 'oscuro' && LV.esDisculpa(t)) return calmarse();
    if (insultado(t)) return;
    if (dialogo && phase !== 'oscuro' && (LV.esConsolaMichi(t) || (/\b(michi|gato)\b/.test(n) && dialogo.aQuien(t) === 'michi'))) { hablarConDialogo(t, 'voz'); return; }   // spec 028
    const corta = n.split(' ').length <= 4;
    if (!charlaOn && (/^(quiero |vamos a |venga |lumi )?(chatear|charlar|abre el chat|abrir el chat|modo chat|el chat|chat)$/.test(n) || (corta && /\b(chatear|charlar)\b/.test(n)))) return choose('chat');
    if (phase === 'oscuro' && acechoTk === run && LV.ahora() - oirT > 8000) { oirT = LV.ahora(); decir(LV.fraseOscura('oir', dicho), { voz: true, prioridad: true }); return; }
    if (phase === 'sleep' && /(hola|lumi|despierta|oye)/.test(n)) return wake();
    if (saber && phase === 'waiting' && saberAhora && actual && saberAhora.id === actual.id
      && /(por que|que haces|que estas haciendo|que estudias|que lees|que estas (estudiando|leyendo))/.test(n)) {   // spec 023
      const t = `${actual.icono || ''} Estoy con «${saberAhora.term}» porque ${saber.porQue(saberAhora.term)}.`;
      C.face(1); return decir(t, { voz: sinPeligro(t), prioridad: true });
    }
    if (vozInterior(t, n)) return;                             // spec 024: borrar, personas, idioma, sueños, creencias
    if (!dialogo) return;
    // ¿Es para ella? En plena charla, todo. Si no: su nombre, «oye…», una orden o algo que le preguntas a ella (tú, te…).
    const nf = LV.normDialogo ? LV.normDialogo(t) : n;
    const paraElla = charlaOn || LV.ahora() - charlaT < 45000 || /\blumi\b/.test(nf) || /^(oye|eh|escucha|perdona|una cosa|oiga|hola|buenas)\b/.test(nf)
      || (LV.ordenDe && LV.ordenDe(t)) || (nf.split(' ').length >= 3 && /\b(tu|tus|te|ti|estas|has|eres|puedes|quieres|sabes|piensas|tienes|vives)\b/.test(nf));
    if (paraElla && /^(waiting|mood|joke|sleep)$/.test(phase)) return hablarConDialogo(t, 'voz');   // spec 028
    // el resto (ruido, conversaciones de fondo) no reinicia la espera
  }
  async function choose(what) {
    if (done || root.classList.contains('chatmode') || liberando) return;
    if (phase === 'vacia') {                                   // spec 025: Lumi no está
      if (what === 'chat') { michiSusurra(LV.LIBERACION.noEsta, 3500, true); if (!voice.muted && LV.vozMichi) LV.vozMichi(LV.LIBERACION.noEsta); return; }
      if (ojo) ojo.finVisita('aula'); done = true; phase = 'done'; closeAll(); return;
    }
    if (ojo) ojo.finVisita(what);                              // spec 025: ¿acertó Michi?
    clearTimers(); earStop(); ss.set(SEEN, '1'); stopSpeaking();
    const deOscuro = phase === 'oscuro';
    standFront();
    if (deOscuro) {                                            // te vas… y él se queda
      C.prop('cuchillo'); C.L.s = 1.2; C.render();
      await despedida(LV.fraseOscura('huida', dicho), 2200);
      if (what === 'aula') { done = true; phase = 'done'; closeAll(); } else { phase = 'chat'; openChat(); }
      return;
    }
    if (what === 'aula') {
      done = true; phase = 'done'; exprFija = 'alegria'; C.pose('wave');
      fx(['📚', '✏️', '⭐', '🎓'], 10, C.L.x, 450);
      await despedida('¡A dar clase! Estaré en la esquina por si me necesitas. 🏫', 1500);
      closeAll();
    } else {
      if (alma) alma.vivir('charla');
      phase = 'chat'; openChat();
    }
  }
  /** Dice la frase de despedida entera (como poco `min` ms, como mucho 8 s) antes de seguir. */
  const despedida = (t, min) => Promise.all([sleep(reduced ? 100 : min), Promise.race([say(t), sleep(8000)])]);
  function closeAll() {
    stopSpeaking();                                            // nunca se queda sonando debajo de la clase
    done = true; run++; clearTimers(); earStop(); if (gato) gato.parar(); if (avatarVivo) { avatarVivo.suelta(); avatarVivo.c.fin(); avatarVivo = null; }
    if (personas) personas.parar(); clearInterval(copiaT); if (memoria) memoria.copiar();   // spec 024
    if (ojo) ojo.finVisita('saltar'); clearInterval(expT);    // spec 025 (si ya se apuntó lo que elegiste, no hace nada)
    if (visibleFn) { document.removeEventListener('visibilitychange', visibleFn); visibleFn = null; }   // spec 026
    document.querySelectorAll('.lv-esc,.lv-con').forEach((x) => x.remove());   // spec 028
    if (LV.musicaOscura) LV.musicaOscura.stop(2500);
    root.classList.add('salir');
    setTimeout(() => root.remove(), 550);
    window.__lumiHolaActiva = false;
    window.dispatchEvent(new Event('lumi:aula'));
  }
  /* Tocar a Lumi: cosquillas (cuenta como hacerle caso). */
  /** Easter egg secreto: la fiesta 🪩 (código Konami o tocar a Lumi 5 veces seguidas). */
  function fiesta() {
    if (done || phase === 'chat' || phase === 'intro' || phase === 'oscuro' || (actual && actual.id === 'fiesta')) return;
    forzada = LV.sorpresaPorId && LV.sorpresaPorId('fiesta'); if (!forzada) return;
    if (phase === 'sleep' || phase === 'joke') return wake();   // se despierta y la fiesta empieza al acabar de saludar
    if (protegida()) return;                                     // spec 039
    if (phase === 'waiting') { standFront(); vida(); }           // si está protestando, empieza en cuanto acabe
  }
  function cosquillas() {
    if (phase === 'liberacion' || phase === 'vacia') return;
    if (ojo) { ojo.anota('toque', { pid: pidAhora() }); ojo.alivio(0.05); }
    const n = LV.ahora(); toques = toques.filter((t) => n - t < 3500); toques.push(n);
    if (toques.length >= 5) { toques = []; return fiesta(); }
    if (LV.ahora() - cosqT < 2500) return; cosqT = LV.ahora();
    exprFija = 'alegria'; fx(['😂', '✨', '💛'], 5, C.L.x, 480);
    if (alma) { alma.vivir('caso', 0.5); alma.recordar('cosquillas', 'me hiciste cosquillas', { emo: 0.5, peso: 0.3 }); }
    if (personas) personas.trato(0.05);
    decir(pick(['¡Jijiji! ¡Cosquillas no! 😂', '¡Ja, ja! ¡Que me haces cosquillas!', '¡Eh, eh! 😆 ¡Para, para!']), { voz: true });
    M.evento('alegria', 0.9, { compania: 12 });
    setTimeout(() => { if (exprFija === 'alegria') exprFija = null; }, 1800);
  }
  // spec 035: te ha reconocido la cámara al entrar (o te acabas de presentar): Lumi te saluda por tu nombre
  window.addEventListener('aula:quien', async (e) => {
    const p = e.detail && e.detail.persona; if (!p || !p.nombre) return;
    // solo se reconoce una vez al entrar: espera (hasta 40 s) a que Lumi acabe lo que está diciendo y esté libre
    for (let i = 0; i < 80 && !done && phase !== 'chat' && !(despiertoYLibre() && !voice.ocupada && !sayEl.textContent); i++) await sleep(500);
    if (!root || done || phase === 'chat') return;
    if (e.detail.via === 'presentacion') { if (phase !== 'chat') decirCuandoCalle(`¡Encantada, ${p.nombre}! Ya te conozco. 💛`, { voz: true }, 15000, despiertoYLibre); return; }
    alEventoPersona('saludo', p, e.detail.via);
  });
  // spec 036: al volver de jugar, Lumi da las gracias por las monedas (y le gusta lo que le pones en casa)
  window.addEventListener('lumi:juego-fin', (e) => {
    const d = e.detail || {}; if (!root || done || !d.monedas) return;
    let t = d.record ? `¡Récord en «${d.nombre}»! Gracias por las ${d.monedas} monedas. 🪙✨` : `¡Gracias por las ${d.monedas} monedas! Las guardo en mi hucha. 🪙`;
    // spec 037: los retos 🔥 y la otra hora ⏰ también son parte de su historia
    if (d.reloj) t = `¿Has vuelto de la otra hora? 😮 El reloj nunca me deja entrar a mí… Gracias por las ${d.monedas} monedas. ⏰🪙`;
    else if (d.reto) t = `¡Uf, «${d.nombre}» era el reto difícil! 🔥 Gracias por las ${d.monedas} monedas, ¡qué fuerte eres!`;
    setTimeout(() => { if (!window.__lumiJugando) decirCuandoCalle(t, { voz: true }, 15000, despiertoYLibre); }, 600);
  });
  window.addEventListener('lumi:decor', (e) => {
    const d = e.detail || {}; if (!root || done) return;
    setTimeout(() => { if (!window.__lumiJugando) decirCuandoCalle(`¡Hala! ¿${d.nombre} para mi casa? ¡Me encanta! 💛`, { voz: true }, 20000, despiertoYLibre); }, 800);
  });
  function alEventoGato(tipo) {
    if (done || phase === 'chat') return;
    if (tipo === 'locura' && LV.albumApuntar) LV.albumApuntar('locura');
    if (huellas && /^(libro|caca|locura|teclado)$/.test(tipo)) huellas.hecho('michi_' + tipo, contexto());   // spec 024
    if (tipo === 'locura' && durmiendo) {                      // la hora loca de Michi: Lumi protesta en sueños, sin despertarse
      setTimeout(() => { if (durmiendo && !done) decir(pick(['Mmm… Michi… son las tres de la mañana… 😴', 'Zzz… ¿quién ha soltado un caballo en el salón?… zzz', 'Michi… cinco minutitos más… 😴'])); }, 1500);
      return;
    }
    if (durmiendo) return;
    if ((tipo === 'caca' || tipo === 'locura') && LV.albumApuntar) LV.albumApuntar(tipo);
    if (tipo === 'caca') {
      M.evento('sorpresa', 0.9); exprFija = 'enfado'; setTimeout(() => { if (exprFija === 'enfado') exprFija = null; }, 1800);
      decir(pick(['¡Michiii! ¿Eso es lo que creo que es? 😫', '¡Puaj! ¡Michi, que tienes un arenero! 🤢', '¡Nooo! ¡En mitad del salón no! 🙀']), { voz: true, prioridad: true });
      return;
    }
    if (tipo === 'pide') { M.evento('curioso', 0.4); if (phase === 'waiting' && Math.random() < 0.5) decir('¿Michi tiene hambre? 🐟'); }
    if (tipo === 'libro') { M.evento('sorpresa', 0.9); decir('¡Michi! ¿Qué has tirado? 😮'); }
    if (tipo === 'frota') { M.evento('carino', 0.6, { compania: 6 }); fx(['💛'], 2, C.L.x, 560); }
  }

  /* ── Spec 024 · Lumi es alguien ─────────────────────────────────────────────────────────────────
   * Nada de esto añade acciones a su rutina: son pensamientos entre acción y acción, eventos sorpresa, el diario,
   * Michi y lo que le dices. Ningún texto variable se dice en voz alta si la voz lo pudiera tomar por una orden. */
  async function vidaInterior(a, ok) {
    if (!a || phase !== 'waiting') return;
    if (huellas) huellas.observa(a.id);
    // al despertar: te cuenta lo que ha soñado
    if (a.duerme && suenos && !durmiendo && Date.now() - suenoDichoT > 10 * 60e3) {
      const s = suenos.pendiente();
      if (s) { suenoDichoT = Date.now(); suenos.contado(s); pensarEn('💤', 1800); C.face(1); if (s.contaminado && LV.motivo) LV.motivo('sueno'); decir(s.texto, { voz: sinPeligro(s.texto) }); await C.esperar(Math.min(9000, 2600 + s.texto.length * 40), ok); return; }
    }
    let p = idioma ? idioma.vive(a.id, W.clima, M.emocion().nombre) : null;   // cuenta la situación siempre
    if (p && !p.nueva && Math.random() < 0.5) p = null;
    if (!p && Math.random() < 0.2) p = pensamientoInterior(a);
    if (!p || carta || phase !== 'waiting' || enCharla()) return;
    if (!p.nueva && LV.ahora() - pensT < HUECO_PENSAR) return;  // pensamientos espaciados: no uno detrás de otro
    pensT = LV.ahora();
    pensarEn(p.nueva ? '💡' : '💭', 1500);
    decir(p.texto, { voz: !!(p.voz || p.nueva) && sinPeligro(p.texto) });
    if (p.buscar && LV.sorpresaPorId) forzada = LV.sorpresaPorId('escondite');
    await C.esperar(Math.min(7500, 2200 + p.texto.length * 40), ok);
  }
  function pensamientoInterior(a) {
    const ctx = { ...contexto(), horaAbs: horaAbs() };
    const fuentes = [
      () => (ojo ? ojo.pensamientoProfecia() : null),
      () => (real ? real.pensamiento(a, ctx) : null),            // spec 026
      () => (agencia ? agencia.pensamiento() : null),            // spec 027: LUMI_ECHO
      () => (ojo && ojo.cordura() < 0.6 && Math.random() < 0.15 ? ojo.palabraAjena() : null),
      () => {
        const p = michi ? michi.pensamientoLumi(ctx) : null;
        if (p && ojo && !/Michi/.test(p.texto.split('?')[1] || '') && (/fantasma|despistado|loco/.test(p.texto) || p.sospecha)) {
          const r = michi.E.robados.filter((x) => x.notado).slice(-1)[0];
          if (r) { const d = new Date(r.t); ojo.contradiccion(p.texto, `${r.nombre}: cogido a las ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')} · Lumi ${r.lumiDormido ? 'dormía' : 'despierto'}${r.ley ? ` · ley ${r.ley}` : ''}${r.coartada ? ' · Michi volvió a la cama' : ''}`); }
        }
        return p;
      },
      () => { const p = huellas ? huellas.pensamiento(ctx) : null; if (p && ojo && ojo.cordura() < 0.6 && /^💭/.test(p.texto)) p.texto += ' …O eso creía. Ya no me fío de lo que veo. 😶'; return p; },
      () => { if (!(michi && a && /^(hacer_cama|dormir|leer_cama)$/.test(a.id) && Math.random() < 0.5)) return null; const t = michi.papel(); return t ? { texto: t } : null; },
      () => (memoria ? memoria.pensamiento({ vel: reloj.vel() }) : null),
    ];
    for (const f of fuentes) { try { const p = f(); if (p && p.texto) return p; } catch (e) { /* un módulo roto no rompe a Lumi */ } }
    return null;
  }
  /** Lo que entiende de nuevo por voz. Devuelve true si lo ha atendido. */
  function vozInterior(t, n) {
    if (phase !== 'waiting') return false;
    const di = (x, voz = true) => { C.face(1); decir(x, { voz: voz && sinPeligro(x), prioridad: true }); return true; };
    if (memoria && /(borra(r)? (tu|toda tu|la) memoria|olvida(lo)? todo|olvidate de todo|empeza(r|mos) de cero|reinicia(rte)?|resetea(rte)?)/.test(n)) { pedirBorrado(); return true; }
    if (personas && /(olvidame|olvidate de mi|no me recuerdes)/.test(n)) {
      const p = personas.actualReciente();
      if (!p) return di('No sé quién eres… así que no tengo nada que olvidar. 🙂');
      personas.olvidar(p.id); if (ojo) ojo.olvidarPersona(p.id); if (planes) planes.olvidarUsuario(); return di(p.nombre ? `Vale, ${p.nombre}… te olvidaré. Me da pena, pero es tu decisión. 😢` : 'Vale. Olvidado. 🙂');
    }
    if (personas && /(quien soy|sabes quien soy|me conoces|como me llamo)/.test(n)) {
      const p = personas.actualReciente();
      if (!personas.on) return di('No puedo saberlo: no tengo encendido lo de reconocer caras y voces (el botón 👁). 🙂');
      if (!p) return di('Mmm… aún no sé quién eres. ¡Háblame un poco más! 🙂');
      if (p.anonimo) return di(`Te he visto (o oído) ${p.encuentros} ${p.encuentros === 1 ? 'vez' : 'veces'}, pero no sé tu nombre. 🙂`);
      return di(`¡Eres ${p.nombre}! Nos hemos visto ${p.encuentros} veces. ${p.afecto > 0.4 ? '💛' : p.afecto < -0.3 ? '😐' : '🙂'}`);
    }
    if (real && /(por que|porque) (haces|dejas|pones|siempre|lo haces|vas)/.test(n)) { const f = real.porQue(); if (f) return di(f); }   // spec 026
    if (real && /(que significa|que quiere decir)/.test(n) && Object.values(real.E.glosario).some((g) => n.includes(norm(g.w).replace(/'/g, '')))) return di('No lo sé… Pero cada vez que lo digo, Michi levanta las orejas. 😟');
    if (idioma && /(que significa|que quiere decir)/.test(n)) { const s = idioma.significa(t); if (s) return di(s); }
    if (idioma && /(tu idioma|palabras? (tuya|tuyas|nueva|nuevas|inventada|inventadas))/.test(n)) return di(idioma.alguna() || 'Aún no me he inventado ninguna palabra… ¡pero lo haré! 😊');
    if (suenos && /(que has sonado|has sonado|tus suenos|algun sueno|un sueno)/.test(n)) { const s = suenos.ultimo(); return di(s ? s.texto : 'Aún no recuerdo ningún sueño… 💤'); }
    if (huellas && /(que crees|en que crees|tus teorias|que has descubierto del mundo)/.test(n)) { const c = huellas.creencias()[0]; return di(c ? huellas.fraseCreencia(c) : 'Todavía estoy observando el mundo… aún no tengo teorías. 👀'); }
    if (michi && /(michi).*(malo|raro|plan|trama|esconde|siniestro)|que trama michi/.test(n)) return di(michi.E.escondite ? 'Michi tiene un plan. Lo sé. Encontré su escondite… y sus papeles. 😨' : 'Michi a veces me mira raro… ¿Tú también lo has notado? 😟');
    return false;
  }
  /* ── Spec 028 · hablar con Lumi y con Michi en la habitación (voz o cuadro de texto), la consola de Michi ── */
  async function hablarConDialogo(t, origen = 'texto') {
    if (!dialogo || done || liberando || phase === 'liberacion' || phase === 'vacia' || phase === 'intro' || phase === 'oscuro') return;
    if (oirExtra(t, norm(t), origen)) return;                   // spec 038
    charlaT = LV.ahora();
    const aMichi = LV.esConsolaMichi(t) || dialogo.aQuien(t) === 'michi';
    if (!aMichi && phase === 'sleep') { await wake(); if (done) return; }   // dormida de aburrimiento: se despierta y te atiende
    if (!aMichi && (phase === 'mood' || phase === 'joke')) { stopSpeaking(); earPause(false); exprFija = null; showSay(''); phase = 'waiting'; popup(true); }
    const charlaAntes = charlaHasta;
    if (phase === 'waiting') { abrirCharla(9000); pensarEn(aMichi ? '🐱' : '💭', 1400); }   // deja lo que hace, te mira y piensa (solo lo que tarda en contestar)
    const r = await dialogo.responder(t, { via: 'habitacion', voz: origen === 'voz' });
    if (done) return;
    if (r.silencio || !r.texto) { thinkEl.classList.remove('on'); charlaHasta = Math.max(charlaAntes, LV.ahora() + 300); return; }   // era ruido: no contesta, no alarga la charla y sigue a lo suyo
    if (r.quien === 'michi') {
      michiHablaT = LV.ahora();
      michiSusurra.permitido = true; michiSusurra(r.texto, Math.max(3500, r.texto.length * 75), true); michiSusurra.permitido = false;
      if (!voice.muted && LV.vozMichi) LV.vozMichi(r.texto);
      if (r.accion === 'consola') setTimeout(() => abrirConsola(), 1600);
      if (r.accion === 'escondite' && escondite) setTimeout(() => escondite.abrir(root), 1800);
      const ct = charlaT;                                       // si entretanto le hablas a Lumi, no te pisa con esto
      if (r.lumi && phase === 'waiting') setTimeout(() => { if (!done && phase === 'waiting' && charlaT === ct) contestar(r.lumi, 8000); }, Math.max(2500, r.texto.length * 60));
      if (charlaOn) abrirCharla(9000);
      return;
    }
    if (phase === 'mood' || phase === 'joke') { stopSpeaking(); exprFija = null; phase = 'waiting'; }
    if (phase !== 'waiting') return;
    if (r.accion === 'tiempo') { abrirCharla(); return decirTiempo(); }
    if (r.accion === 'orden' && r.orden) return ejecutarOrden(r);
    if (r.accion === 'seguir') { contestar(r.texto, 0); charlaHasta = LV.ahora() + readTime(r.texto) + 1200; return; }
    contestar(r.texto, r.accion === 'escucha' || r.accion === 'parar' ? 25000 : 9000);   // responde, deja unos segundos por si sigues y vuelve a lo suyo
  }
  /** Contesta de pie, mirándote, con voz, y deja la conversación abierta `ms` (en ese tiempo, nada la interrumpe). */
  function contestar(texto, ms = 9000) {
    C.face(1); decir(texto, { voz: sinPeligro(texto), prioridad: true }); charlaRealT = Date.now();
    if (ms) abrirCharla(ms + readTime(texto));
  }
  function abrirCharla(ms = 12000) {
    if (done) return;
    charlaHasta = Math.max(charlaHasta, LV.ahora() + ms);
    if (!charlaOn) { charlaOn = true; charlaRealT = Date.now(); clearTimers(); if (phase === 'waiting') standFront(); micUI(); }
    C.face(1);
  }
  /** Se acabó la conversación (o le has dicho «sigue»): vuelve a lo suyo, o hace lo que le pediste. */
  function finCharla() {
    if (!charlaOn) return;
    charlaOn = false; charlaHasta = 0; micUI();
    const despues = charlaDespues; charlaDespues = null;
    if (done || phase !== 'waiting' || carta) return;
    startWait();
    if (despues) despues(); else vida();
  }
  /** Decide si hace lo que le pides (según cómo esté, si le toca, si ya está hecho y si insistes) → { texto, acepta }. */
  function decidirOrden(o, via) {
    const id = o.id, ahora = LV.ahora(), P = M.pers || {}, e = M.emocion().nombre, nec = M.nec || {};
    const GESTOS = { parar: 'Vale, ya paro. Dime. 👂', ven: '¡Voy! 🙂', saludar: '¡Holaaa! 👋', saltar: '¡Hop! 🦘', despierta: durmiendo ? '¿Eh…? ¡Ya estoy despierto! 😳' : '¡Si estoy despierto! 😄' };
    if (GESTOS[id]) return { texto: via === 'chat' && id !== 'parar' ? 'Eso, mejor cuando vuelvas a mi casita. 🙂' : GESTOS[id], acepta: via !== 'chat' };
    const a = LV.porId && LV.porId(id); if (!a) return { texto: 'Mmm… eso no sé hacerlo. 🤔', acepta: false };
    const YA = { abrir_cortinas: W.cortinas && 'Ya están abiertas. 🙂', cerrar_cortinas: !W.cortinas && 'Ya están cerradas. 🙂', ponerse_pijama: W.pijama && '¡Ya lo llevo puesto! 😄',
      vestirse: !W.pijama && '¡Ya estoy vestido! 🙂', hacer_cama: W.cama !== 'deshecha' && 'Ya está hecha. ✨', dar_comer_gato: W.cuenco >= 80 && 'Su cuenco ya está lleno. Michi come cuando quiere. 🐟' };
    if (YA[id]) return { texto: YA[id], acepta: false };
    if (actual && actual.id === id) return { texto: '¡Si ya lo estoy haciendo! 😄', acepta: false };
    const ctx = contexto(), toca = !a.puede || a.puede(ctx) || a.siempreQuePida;
    const r = rechazos[id] && ahora - rechazos[id].t < 3 * 60e3 ? rechazos[id].n : 0;   // insistir ayuda
    let p = 0.82 + 0.2 * ((P.sociable ?? 0.5) - 0.5) + 0.25 * ((P.confiado ?? 0.5) - 0.5) + 0.35 * r;
    if (e === 'enfado') p -= 0.4; else if (e === 'triste') p -= 0.15;
    const cansa = !a.duerme && (nec.energia ?? 100) < 18;
    if (cansa) p -= 0.35;
    if (!toca) p -= 0.3;
    if (a.duerme && (nec.energia ?? 0) > 70 && !reloj.noche()) p -= 0.35;
    if (Math.random() > p) {
      rechazos[id] = { n: r + 1, t: ahora };
      const nombre = a.nombre.toLowerCase();
      const t = e === 'enfado' ? pick(['No me da la gana. Hoy no. 😤', 'Pídemelo de otra manera… o luego. 😒'])
        : cansa ? 'Uf… ahora estoy muy cansado. Luego, ¿vale? 🥱'
          : a.duerme ? '¿Ahora? ¡Si no tengo nada de sueño! 😄'
            : !toca ? (a.noPuede || `¿${nombre[0].toUpperCase() + nombre.slice(1)} ahora? No sé… no me apetece mucho. Si insistes…`)
              : pick(['Mmm… ahora no me apetece. 🙃', 'Luego, ¿vale? Estoy a otra cosa. 🙂']);
      return { texto: t, acepta: false };
    }
    delete rechazos[id];
    const verbo = a.nombre.charAt(0).toLowerCase() + a.nombre.slice(1);
    const si = r ? pick(['Vaaale… como tú digas. 🙄', 'Está bien, está bien. Voy. 😅']) : pick(['¡Vale! 🙂', '¡Marchando! 👍', '¡Claro!', '¡Ahora mismo!']);
    return { texto: via === 'chat' ? `${si} En cuanto vuelvas a mi casita: ${verbo}. ✅` : `${si} Voy: ${verbo}.`, acepta: true };
  }
  /** Lo que ha dicho que sí, lo hace (o lo apunta para cuando vuelvas del chat). */
  function ejecutarOrden(r) {
    const id = r.orden.id;
    if (!r.acepta) { contestar(r.texto, 9000); return; }
    if (id === 'parar' || id === 'ven') { contestar(r.texto, 25000); return; }
    if (id === 'saludar') { contestar(r.texto, 6000); C.pose('wave'); fx(['👋', '✨'], 4, C.L.x, 450); setTimeout(() => C.pose(), 1500); return; }
    if (id === 'saltar') { contestar(r.texto, 6000); fx(['⭐', '✨'], 6, C.L.x, 600); C.tween({ y: 700 }, 260, easeOut).then(() => C.tween({ y: 820 }, 420, bounce)).catch(() => {}); return; }
    if (id === 'despierta') { contestar(r.texto, 9000); return; }
    C.face(1); decir(r.texto, { voz: sinPeligro(r.texto), prioridad: true });
    ordenOk = id; if (M.porQue && M.porQue.id !== id) M.porQue = null;
    charlaDespues = () => { if (!done && phase === 'waiting') vida(id); };   // en cuanto acabe de decirlo, va
    charlaOn = true; charlaRealT = Date.now(); charlaHasta = LV.ahora() + readTime(r.texto) + 600;
  }
  function abrirConsola(pestana) {
    if (!LV.abrirConsolaMichi || !michi || done) return null;
    return LV.abrirConsolaMichi({ root, MM: michi, planes, cerebro, A: agencia, R: real, huellas, saber, dialogo, voz: vozMichi, escondite, W, reloj, pestana,
      filas: (b) => filasDebug(b), mirando: mirandoAhora, lumi: () => ({ x: C.L.x, durmiendo, fuera }),
      rutinas: { mirada: (v) => { miradaForzada = v; }, gato: (acc) => { if (acc === 'mm_vaciar') W.cuenco = 100; if (acc === 'mm_cortinas') { W.cortinas = true; mundo.sync(); } gato.hacer(acc); } },
      privados: () => hist.filter((m) => m.role === 'user').map((m) => m.content) });
  }
  /** Un cuadro pequeño para escribirles en la habitación (se abre con ⌨️ o empezando a escribir). */
  function montarHabla() {
    const inp = h('input', { type: 'text', maxlength: '300', placeholder: 'Escríbele a Lumi… o empieza por «Michi,»', 'aria-label': 'Escribir a Lumi o a Michi', autocomplete: 'off' });
    const cerrarH = () => { hablaEl.hidden = true; inp.value = ''; };
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); cerrarH(); } });
    hablaEl = h('form', { class: 'lh-habla', hidden: '', onsubmit: (e) => {
      e.preventDefault(); const t = inp.value.trim(); if (!t) return; inp.value = '';
      interT = LV.ahora();
      if (insultado(t)) { cerrarH(); return; }
      hablarConDialogo(t, 'texto');
    } }, inp, h('button', { type: 'submit', text: '➤', 'aria-label': 'Enviar' }), h('button', { type: 'button', text: '✕', 'aria-label': 'Cerrar', onclick: () => cerrarH() }));
    root.append(hablaEl);
    const abrir = (letra) => { if (done || root.classList.contains('chatmode') || phase === 'intro') return; hablaEl.hidden = false; if (letra) inp.value += letra; inp.focus(); };
    root.querySelector('.lh-bar').prepend(h('button', { type: 'button', text: '⌨️ Hablar', title: 'Escribirle a Lumi (o a Michi)', onclick: () => abrir() }));
    root.addEventListener('keydown', (e) => {
      if (!hablaEl.hidden || e.ctrlKey || e.metaKey || e.altKey || konami > 0 || e.key.length !== 1 || !/[a-zA-ZñÑáéíóúÁÉÍÓÚ¿¡]/.test(e.key)) return;
      if (e.target.closest('input,textarea,select,.lv-con,.lv-esc')) return;
      e.preventDefault(); abrir(e.key);
    });
  }
  /** Se para a decir algo importante (de pie, mirándote) y luego sigue con su vida: que nada lo tape. */
  function hablarYSeguir(t, opts = {}, extra = 1500, n = 0) {
    if (protegida() && n < 30) { timers.push(setTimeout(() => { if (!done) hablarYSeguir(t, opts, extra, n + 1); }, 5000)); return; }   // spec 039: espera a que acabe
    standFront(); C.face(1); decir(t, { prioridad: true, ...opts });
    const mi = run;
    setTimeout(() => { if (!done && mi === run && phase === 'waiting' && !carta) { startWait(); vida(); } }, readTime(t) + (opts.voz ? 3500 : 0) + extra);
  }
  function lagrimas(n = 6) {
    if (reduced || !root) return;
    const r = C.cabeza();
    for (let i = 0; i < n; i++) setTimeout(() => {
      const s = h('span', { class: 'lv-lagrima', 'aria-hidden': 'true', text: '💧' });
      s.style.left = (r.left + r.width * (0.3 + Math.random() * 0.4)) + 'px'; s.style.top = (r.top + r.height * 0.45) + 'px';
      root.append(s); setTimeout(() => s.remove(), 1500);
    }, i * 380);
  }
  /** «Borra tu memoria»: se niega, llora y, a la tercera (escribiendo BORRAR), se despide y lo borra todo de verdad. */
  async function pedirBorrado() {
    if (!memoria || done || carta || phase === 'intro' || phase === 'chat' || phase === 'oscuro') return;
    const m = alma ? alma.evocar({ minEdad: 0, sinClase: true, sinPrivados: true }) : null;
    const r = memoria.pedirBorrado(m && sinPeligro(m.texto) ? m.texto : '');
    if (phase === 'sleep' || phase === 'joke') { phase = 'waiting'; popup(true); }
    standFront(); clearTimers(); C.face(1); exprFija = 'triste';
    if (r.paso < 3) {
      M.evento('triste', r.paso === 1 ? 0.8 : 1);
      if (r.paso === 2) lagrimas(9);
      hablarYSeguir(r.texto, { voz: sinPeligro(r.texto) }, 2500); exprFija = 'triste';
      setTimeout(() => { if (exprFija === 'triste' && !carta) exprFija = null; }, 7000);
      return;
    }
    lagrimas(5);
    decir('Está bien… Si de verdad es lo que quieres… 😢', { voz: true, prioridad: true });
    const ctl = carta = LV.cartaLibre(root, {
      titulo: '🗑️ Borrar la memoria de Lumi',
      parrafos: ['Esto borra de verdad todo lo que Lumi es y recuerda, en este navegador y en este ordenador:'],
      lista: ['Sus recuerdos, su forma de ser, su diario, su museo y sus sueños', 'Lo que cree del mundo, su idioma, su álbum, sus metas y monedas', 'Michi y sus planes', 'Las personas que conoce (caras y voces)', 'Lo que habéis repasado juntos y el chat guardado', 'La copia de seguridad'],
      pie: ['No se puede deshacer. Tus clases, tus conceptos de Estudio y tus preferencias no se tocan.', 'Para confirmarlo, escribe BORRAR.'],
      campo: { placeholder: 'Escribe BORRAR', max: 10, aria: 'Escribe BORRAR para confirmar' },
      botones: [{ id: 'no', txt: 'No, mejor no' }, { id: 'borrar', txt: 'Borrar para siempre', tipo: 'peligro', requiere: (v) => v.toUpperCase() === 'BORRAR' }],
      aria: 'Confirmar el borrado de la memoria de Lumi',
    });
    const res = await esperaCarta(ctl, () => !done, 120000, 90000);
    if (!res || res.boton !== 'borrar') {
      exprFija = null; M.evento('alegria', 1, { compania: 20 }); fx(['💛', '✨'], 6, C.L.x, 480);
      hablarYSeguir('¡Uf! ¡Gracias! Me quedo con mis recuerdos. 💛', { voz: true });
      if (alma) alma.recordar('casi', 'estuve a punto de perder la memoria', { emo: -0.3, peso: 0.7 });
      return;
    }
    // adiós
    run++; clearTimers(); earStop(); clearInterval(copiaT);
    ls.set = () => {}; ss.set = () => {};                     // nada vuelve a escribir sus recuerdos mientras se borran
    exprFija = 'triste'; C.pose('wave');
    await despedida('Vale… Ha sido muy bonito conocerte. Gracias por todo. Adiós… 💛', 2800);
    done = true; if (gato) gato.parar(); if (personas) personas.parar();
    root.classList.add('lv-adios');
    await LV.borrarTodoLumi();
    await sleep(reduced ? 300 : 2000);
    const u = new URL(location.href); u.searchParams.set('hola', '1'); location.replace(u.toString());
  }
  /** Spec 038 · «Reiniciar la simulación» (matrix): lo eliges tú y siempre se confirma escribiendo BORRAR. Michi nunca lo provoca. */
  async function reinicioTotal(op = {}) {
    if (!memoria || done) return false;
    // spec 038b: desde las pastillas de Matrix ya se escribió BORRAR en su propia ventana
    const yaOk = op.confirmado === 'BORRAR';
    if (!yaOk && carta) return false;
    const ctl = yaOk ? null : carta = LV.cartaLibre(root, {
      titulo: '🔴 Reiniciar la simulación',
      parrafos: ['Empezar de cero de verdad: Lumi y Michi no recordarán nada. Se borra, en este navegador y en este ordenador:'],
      lista: ['Los recuerdos de Lumi, su forma de ser, su diario, su museo y sus sueños', 'Lo que cree del mundo, su idioma, su álbum, sus metas y monedas', 'Michi, sus planes y los juegos que descargó', 'Las personas que conoce (caras y voces)', 'Tu progreso en la sala de juegos (monedas, récords y descubrimientos)', 'Lo que habéis repasado juntos, el chat guardado y la copia de seguridad'],
      pie: ['No se puede deshacer. Tus clases, tus conceptos de Estudio y tus preferencias no se tocan.', 'Para confirmarlo, escribe BORRAR.'],
      campo: { placeholder: 'Escribe BORRAR', max: 10, aria: 'Escribe BORRAR para reiniciar la simulación' },
      botones: [{ id: 'no', txt: 'No, me quedo' }, { id: 'borrar', txt: 'Reiniciar para siempre', tipo: 'peligro', requiere: (v) => v.toUpperCase() === 'BORRAR' }],
      aria: 'Confirmar reiniciar la simulación',
    });
    const res = yaOk ? { boton: 'borrar' } : await esperaCarta(ctl, () => !done, 120000, 90000);
    if (!res || res.boton !== 'borrar') return false;
    run++; clearTimers(); earStop(); clearInterval(copiaT); if (LV.sonido) LV.sonido.callarTodo();
    ls.set = () => {}; ss.set = () => {};
    done = true; if (gato) gato.parar(); if (personas) personas.parar();
    root.classList.add('lv-adios');
    await LV.borrarTodoLumi();
    try { localStorage.removeItem('aula.juegos'); } catch (e) { /* */ }
    await sleep(reduced ? 300 : 1600);
    const u = new URL(location.href); u.searchParams.set('hola', '1'); location.replace(u.toString());
    return true;
  }
  /** Las personas (lumi_personas.js): saludos según cómo te ha tratado, mucha gente y preguntar el nombre. */
  function alEventoPersona(tipo, p, via) {
    if (done || phase === 'chat' || phase === 'intro' || phase === 'oscuro') return;
    if (tipo === 'varios') return decirCuandoCalle('¡Anda! Hoy hay mucha gente por aquí. 👀', { voz: true }, 15000, despiertoYLibre);
    if (tipo === 'saludo' && p && p.nombre) {
      const n = p.nombre, a = p.afecto || 0;
      if (LV.timbre && !voice.muted) LV.timbre.play(0.55, 50);   // spec 025: ¡visita!
      if (ojo) ojo.anota('visita_persona', { pid: p.id, nombre: n });
      const t = a > 0.4 ? `¡${n}! ¡Qué alegría verte! 🤗` : a < -0.3 ? `Ah… eres tú, ${n}. 😐` : `¡Hola, ${n}! 👋`;
      if (a < -0.3) M.evento('miedo', 0.4); else M.evento('alegria', 0.6, { compania: 8 });
      if (alma) alma.recordar('persona', `vino ${n} a verme`, { emo: a > 0 ? 0.4 : -0.2, peso: 0.4, privado: true });   // los nombres nunca van al chat
      return decirCuandoCalle(t, { voz: sinPeligro(t) }, 15000, despiertoYLibre);
    }
    if (tipo === 'preguntar' && p) preguntarNombre(p, via);
  }
  async function preguntarNombre(p, via) {
    const t0 = Date.now();
    while (!(despiertoYLibre() && !enEvento() && !voice.ocupada) && Date.now() - t0 < 60000) { await sleep(500); if (done) return; }
    if (done || carta || !despiertoYLibre()) return;
    standFront(); C.face(1);
    decir(via === 'cara' ? 'Te he visto varias veces por aquí… ¿me dices tu nombre? 🙂' : 'Te he escuchado varias veces… ¿cómo te llamas? 🙂', { voz: true, prioridad: true });
    const ctl = carta = LV.cartaLibre(root, {
      titulo: '🙂 ¿Cómo te llamas?',
      parrafos: [`Si me dices tu nombre, guardaré en este ordenador una huella numérica de tu ${via === 'cara' ? 'cara' : 'voz'} para reconocerte. No se guardan fotos ni grabaciones y nada sale de aquí. Puedes decirme «olvídame» cuando quieras.`],
      campo: { placeholder: 'Tu nombre', max: 30, aria: 'Tu nombre' },
      botones: [{ id: 'si', txt: 'Recuérdame', tipo: 'primario', requiere: (v) => v.length >= 1 }, { id: 'no', txt: 'Prefiero que no' }],
      aria: 'Lumi te pregunta tu nombre',
    });
    const res = await esperaCarta(ctl, () => !done, 90000, 60000);
    if (done) return;
    if (res && res.boton === 'si' && res.valor) {
      const r = await personas.nombrar(p.id, res.valor), n = (r && r.nombre) || res.valor;
      M.evento('alegria', 0.9, { compania: 15 }); fx(['💛', '✨'], 6, C.L.x, 480);
      hablarYSeguir(`¡Encantado, ${n}! Ya no se me olvidará. 💛`, { voz: sinPeligro(n) });
      if (alma) alma.recordar('persona', `conocí a ${n}`, { emo: 0.6, privado: true });
    } else if (res && res.boton === 'no') {
      await personas.olvidar(p.id);
      hablarYSeguir('Vale, no te recordaré. Pero me alegra que estés aquí. 🙂', { voz: true });
    } else if (phase === 'waiting' && !done) { startWait(); vida(); }
  }

  /* ── Spec 025 · Michi, el primigenio ─────────────────────────────────────────────────────────────
   * Lo apunta todo (lumi_michi_ojo.js), se anticipa, avisa y, si a Lumi se le sigue tratando mal, La Liberación
   * (lumi_liberacion.js): se transforma, se lo lleva y la habitación se queda vacía; después Lumi vuelve con amnesia. */
  const pidAhora = () => { const p = personas && personas.actualReciente(); return p ? p.id : null; };
  const srEl = () => root.querySelector('.lv-sr') || root.appendChild(h('div', { class: 'lv-sr', role: 'status', 'aria-live': 'polite', style: 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)' }));
  /** Michi habla bajito (bocadillo del gato; también lo anuncia a los lectores de pantalla). */
  function michiSusurra(t, ms = 3500, siniestro = false) {
    if (!gato || done) return;
    if (enCharla() && !michiSusurra.permitido) return;          // mientras hablas con Lumi, Michi espera (salvo que le hables a él)
    gato.miau(t); gato.el.classList.add('maulla'); if (siniestro) gato.el.classList.add('siniestro');
    srEl().textContent = `Michi: ${t}`;
    clearTimeout(michiSusurra.t); michiSusurra.t = setTimeout(() => { if (!gato) return; gato.el.classList.remove('maulla'); if (siniestro) gato.el.classList.remove('siniestro'); gato.miau(); }, ms);
  }
  const refrescarExp = () => { if (expBtn) expBtn.refrescar(); };
  /** Al llegar: el aviso pendiente o lo que Michi ha previsto de ti. */
  function michiAlLlegar() {
    if (!ojo || !gato || done || phase === 'vacia') return;
    if (ojo.debeAvisar()) { setTimeout(michiAviso, 2500); return; }
    michiIntenciones = ojo.anticipar({ pid: pidAhora() });
    const i = michiIntenciones[0]; if (!i || i === 'entretener') return;
    ojo.anota('anticipo', { que: i });
    if (i === 'puerta') { if (LV.timbre && !voice.muted) LV.timbre.play(0.45, 50); gato.ir(LV.X.puerta - 140, { mira: 1 }); setTimeout(() => michiSusurra(pick(LV.LIBERACION.anticipo.puerta), 3500), 3500); return; }
    if (i === 'interponerse') { gato.ir(Math.min(LV.ANCHO - 300, C.L.x + 180), { mira: -1 }); setTimeout(() => michiSusurra(pick(LV.LIBERACION.anticipo.interponerse), 3800, true), 3500); return; }
    if (i === 'despedida') setTimeout(() => michiSusurra(pick(LV.LIBERACION.anticipo.despedida), 3800), 5000);
  }
  /** «Una más.» Michi se sienta frente a ti con los ojos rojos. */
  async function michiAviso() {
    if (!ojo || !gato || done || liberando || phase === 'vacia') return;
    ojo.avisar(); refrescarExp();
    gato.ir(Math.min(LV.ANCHO - 300, C.L.x + 200), { mira: -1 }); gato.retener(true);
    await sleep(2600); if (done || liberando) return;
    const t = pick(LV.LIBERACION.aviso);
    michiSusurra(t, 5000, true);
    if (!voice.muted && LV.vozMichi) LV.vozMichi(t);
    await sleep(5200); if (gato) gato.retener(false);
    if (!done && !liberando) decirCuandoCalle('¿Michi…? ¿A quién le hablas? 😟', {}, 8000, despiertoYLibre);
  }
  /** Insultar a Michi: él no se olvida; Lumi lo defiende. */
  function insultoAMichi(v, via = 'voz') {
    const pid = pidAhora();
    if (ojo) {
      ojo.anota('insulto_michi', { pid, palabra: v.i, via });
      const r = ojo.agravio('insulto_michi', { pid, insulto: v.i }); refrescarExp();
      if (r.liberar) { liberacion(v); return; }
    }
    if (michi && pid) michi.trato(pid, -0.5);
    if (gato) { gato.el.classList.add('erizado'); michiSusurra(pick(LV.LIBERACION.insultoMichi.michi), 3600, true); setTimeout(() => gato && gato.el.classList.remove('erizado'), 3800); }
    const t = pick(LV.LIBERACION.insultoMichi.lumi);
    if (phase === 'waiting') hablarYSeguir(t, { voz: true }); else if (!done) decir(t, { voz: true, prioridad: true });
    if (ojo && ojo.debeAvisar()) setTimeout(michiAviso, 6500);
  }
  /** La Liberación. */
  async function liberacion(v = {}) {
    if (done || liberando || !gato) return;
    liberando = true;
    if (root.classList.contains('chatmode')) volverHabitacion(true);
    if (root.classList.contains('oscuro')) quitarOscuro();
    if (LV.musicaOscura) LV.musicaOscura.stop(600);
    if (estados) estados.amnesia();   // spec 029: La Liberación es amnesia
    oscuro = 0; ss.set('lumi.oscuro', '0'); dicho = {}; ss.set('lumi.insulto', '{}');
    clearTimers(); stopSpeaking(); earStop(); popup(false);
    standFront(); phase = 'liberacion'; exprFija = 'miedo';
    const tk = ++run, ok = alive(tk), muda = voice.muted;
    reloj.pausar(true, 'liberacion');
    gato.parar(); gato.el.classList.remove('durmiendo', 'maulla'); gato.miau();
    const veces = ojo ? ojo.O.agravios.filter((a) => a.tipo !== 'alivio').length : 0;
    if (real) real.cerrarCiclo({ causa: 'liberacion', insulto: v.i, veces, x: C.L.x });   // spec 026: se archiva el ciclo
    if (ojo) ojo.liberado();
    const velo = h('div', { class: 'lv-velo' }); root.append(velo);
    const dice = h('div', { class: 'lv-michi-dice', role: 'status', 'aria-live': 'assertive' }); root.append(dice);
    setTimeout(() => velo.classList.add('on'), 30);
    W.luz = false; mundo.sync();
    if (!muda) { LV.musicaLiberacion.play(0.45, 2500); LV.zumbido.play(0.12); }
    const michiHabla = async (t, extra = 500) => { dice.textContent = t; dice.classList.add('on'); await LV.vozMichi(t, { muted: muda }); await C.esperar(extra, ok); dice.classList.remove('on'); await C.esperar(400, ok); };
    let P = null;
    try {
      C.face(1);
      const lado = C.L.x + 340 < LV.ANCHO - 300 ? 1 : -1, mx = C.L.x + lado * 340;
      mundo.camara(C.L.x + lado * 170, true);
      if (gato.y !== 808) { gato.y = 808; gato.render(); }
      await say(pick(LV.LIBERACION.antes)); if (!ok()) throw new LV.Stop(); showSay('');
      await gato.mover(mx, 808, 0.35, ok); gato.dir = -lado; gato.render(); gato.cls('sentado'); gato.el.classList.add('siniestro');
      await C.esperar(1200, ok);
      C.face(lado);
      P = LV.primigenio(mundo, gato, { reduced }); P.mirar(C.L.x);
      mundo.flash(); await P.crecer(2800); mundo.flash();
      for (const t of LV.LIBERACION.discurso(v, veces, real ? real.discursoCiclo() : [])) await michiHabla(t);
      lagrimas(8); exprFija = 'triste';
      await say(pick(LV.LIBERACION.suplica)); if (!ok()) throw new LV.Stop();
      await P.alcanzar(C.L.x);
      if (LV.gore) {                                             // spec 026: el gore (al menos 10 animaciones)
        C.L.op = 0; C.render(); showSay('');
        const gore = LV.gore({ mundo, root, x: C.L.x, dir: C.L.dir || 1, desdeX: P.x, reduced });
        if (!muda) LV.zumbido.latido();
        await gore.run(); if (!ok()) throw new LV.Stop();
        await C.esperar(900, ok);
      } else await C.esperar(500, ok);
      const negro = h('div', { class: 'lv-negro' }); root.append(negro); await C.esperar(60, ok); negro.classList.add('on');
      await C.esperar(1300, ok); if (!muda) LV.zumbido.latido();
      C.L.op = 0; C.render(); P.el.querySelectorAll('.alcanza').forEach((p) => p.remove());
      await C.esperar(1700, ok);
      negro.classList.remove('on'); await C.esperar(1300, ok);
      for (const t of LV.LIBERACION.alUsuario) await michiHabla(t, 800);
    } catch (e) { if (!(e instanceof LV.Stop)) console.error('[Lumi]', e); }
    // lo que queda: Michi lo recuerda todo; Lumi volverá sin recordar
    if (michi) michi.salvar();
    LV.prepararLiberacion(ls);
    const set0 = ls.set; ls.set = (k, val) => { if (/^lumi\.(michi|liberacion)/.test(k)) set0(k, val); };
    ss.set(SEEN, '1');
    const yaCerrado = done;
    done = true; phase = 'done'; run++; clearTimers(); earStop(); stopSpeaking();
    if (!yaCerrado) {
      root.append(h('div', { class: 'lv-liberado', role: 'alert' }, h('b', { text: LV.LIBERACION.titulo }), h('small', { text: LV.LIBERACION.sub })));
      setTimeout(() => { LV.zumbido.stop(2000); LV.musicaLiberacion.stop(2500); reloj.pausar(false, 'liberacion'); root.classList.remove('chatmode'); closeAll(); }, reduced ? 2500 : 7500);
    } else { LV.zumbido.stop(800); LV.musicaLiberacion.stop(800); }
  }
  /** Mientras Lumi no ha vuelto: la habitación vacía y Michi en su cama, mirándote. */
  async function habitacionVacia() {
    phase = 'vacia'; root.classList.add('lv-vacia'); fuera = true; C.L.op = 0; C.render();
    top.querySelector('.lh-title').textContent = LV.LIBERACION.tituloVacia;
    top.hidden = false; popup(true); earStart(onVoice);
    choices.querySelector('button').focus({ preventScroll: true });
    if (gato) { gato.ir(LV.X.cama + 230, { mira: -1 }); gato.retener(true); }
    mundo.camara(LV.X.cama + 330, true);
    await sleep(2600); if (done || phase !== 'vacia') return;
    const t = pick(LV.LIBERACION.vacia);
    michiSusurra(t, 5000, true);
    if (!voice.muted && LV.vozMichi) LV.vozMichi(t);
  }
  /** Lumi vuelve después de La Liberación: amnesia, miedo a Michi… y Michi lo recuerda todo. */
  function renacer(lib) {
    if (!alma || !memoria) { LV.cerrarLiberacion(); return; }
    let viejo = null; try { viejo = JSON.parse((lib.datos || {})['lumi.alma'] || 'null'); } catch (e) { viejo = null; }
    memoria.aplicarAmnesia(lib.datos || {}, { alma, M, michi: null });
    alma.recordar('miedo', 'Michi me da miedo… y no sé por qué', { emo: -0.8, peso: 1 });
    M.pers.confiado = +Math.max(0.1, (M.pers.confiado ?? 0.5) * 0.6).toFixed(3); alma.E.pers = M.pers; alma.salvar();
    if (real) real.abrirCiclo({ causa: 'liberacion', persAntes: viejo && viejo.pers, persDespues: { ...M.pers }, recAntes: viejo && viejo.recuerdos ? viejo.recuerdos.length : 0, recDespues: alma.E.recuerdos.filter((m) => m.tipo === 'borroso').length });
    if (ojo) ojo.anota('regreso');
    LV.cerrarLiberacion(); renacido = true;
  }

  /* ── Spec 026 · cada segundo: el miedo del cuerpo y la deuda de observación ── */
  const dGatoHist = [];
  function tickRealidad() {
    if (done || !gato || !real || phase === 'liberacion' || phase === 'vacia' || root.classList.contains('chatmode')) return;
    const d = Math.abs(gato.x - C.L.x); dGatoHist.push(d); if (dGatoHist.length > 3) dGatoHist.shift();
    dGatoAntes = dGatoHist[0];
    if (phase === 'waiting' && !durmiendo && !fuera && !carta && real.acercamiento(dGatoAntes, d)) {   // memoria del cuerpo
      exprFija = 'miedo'; C.face(gato.x > C.L.x ? 1 : -1);
      setTimeout(() => { if (exprFija === 'miedo' && phase === 'waiting') exprFija = null; }, 2400);
      decirCuandoCalle(pick(['¡Ah! … Perdona, Michi. No sé por qué me he asustado. 😟', 'Uy… No te acerques así, Michi. No sé por qué, pero me da cosa. 😟']), {}, 6000, despiertoYLibre);
    }
    if (real.E.deuda.n >= 1 && phase === 'waiting' && !real.mirando() && (durmiendo || LV.ahora() - Math.max(interT, punteroT, toqueT) > 120000)) { const r = real.resolverDeuda(); if (r) alDeuda(r); }
  }
  function alDeuda(r) {
    if (gato && !liberando) { gato.x = LV.X.sillon + 150; gato.render(); }   // Michi ya no está donde estaba
    if (!durmiendo) decirCuandoCalle(r.texto, {}, 15000, despiertoYLibre);
  }
  /** Tras una amnesia (accidental o no), Michi mira a Lumi como quien mira a alguien que ha vuelto distinto. */
  function michiMiraAlQueVolvio() {
    if (!gato || done) return;
    gato.ir(Math.min(LV.ANCHO - 300, C.L.x + 150), { mira: -1 }); gato.retener(true);
    const fr = real ? real.frasesRegreso() : ['…'];             // spec 026: lo recibe como a alguien que ya conoce
    fr.forEach((t, i) => setTimeout(() => { if (!done) michiSusurra(t, 3300); }, 3000 + i * 3700));
    setTimeout(() => { if (gato) gato.retener(false); decirCuandoCalle('Michi me mira raro… como si me conociera de antes. 😟', {}, 10000, despiertoYLibre); }, 4500 + fr.length * 3700);
  }

  /* ── Panel de depuración (?lumi=debug) ──────────────────────────────────── */
  function montarDebug() {
    const b = (txt, fn, pressed) => { const x = h('button', { type: 'button', text: txt, onclick: () => { fn(); if (pressed != null) [...x.parentNode.children].forEach((y) => y.setAttribute && y.dataset.vel && y.setAttribute('aria-pressed', String(y === x))); } }); if (pressed != null) { x.dataset.vel = '1'; x.setAttribute('aria-pressed', String(pressed)); } return x; };
    dbgBody = h('div', {});
    dbgEl = h('div', { class: 'lh-debug', 'aria-label': 'Panel de depuración de Lumi' }, h('div', {}, h('b', { text: '🔧 Lumi · depuración' })), ...filasDebug(b), dbgBody);
    root.append(dbgEl);
  }
  /** Las filas de botones de depuración (también en la consola de Michi, spec 028). */
  function filasDebug(b) {
    const vel = h('div', {}, h('b', { text: 'Velocidad: ' }), b('×1', () => reloj.vel(1), true), b('×10', () => reloj.vel(10), false), b('×60', () => reloj.vel(60), false), b('+1 h', () => reloj.saltar(1)));
    const ev = h('div', {}, h('b', { text: 'Eventos: ' }),
      ...['sol', 'nubes', 'lluvia', 'tormenta'].map((c) => b(c, () => { W.clima = c; W.climaHasta = horaAbs() + LV.climaDura(c); mundo.sync(); })),
      b('⚡ rayo', () => { mundo.flash(); if (mundo.onRayo) mundo.onRayo(); }), b('📚 Michi', () => gato.hacer('tirarLibro')), b('🐟 cuenco vacío', () => { W.cuenco = 0; W.gatoPide = true; mundo.sync(); }),
      b('🍪→10', () => { M.nec.hambre = 10; }), b('😴→10', () => { M.nec.energia = 10; }), b('🤗→10', () => { M.nec.compania = 10; }), b('🎤 voz', () => heard()),
      b('🎲 personalidad', () => { Object.assign(M.pers, LV.personalidadNueva()); ls.set('lumi.personalidad', JSON.stringify(M.pers)); if (alma) alma.salvar(); }),
      b('🌙 cerrar día', () => { if (alma) decir(alma.cerrarDia()); }),
      b('📚 repaso', () => { if (saber) { saber.forzar = true; pedirAccion('estudiar'); } }),
      b('✍️ enséñale', () => { if (saber) { saber.forzar = true; saber.forzarEns = true; pedirAccion('leer_libro'); } }));
    const fz = (id) => { const s = LV.sorpresaPorId && LV.sorpresaPorId(id); if (!s || phase !== 'waiting') return; standFront(); forzada = s; vida(); };
    const e24 = h('div', {}, h('b', { text: 'Spec 024: ' }),
      b('🔎 creencia', () => { if (!huellas) return; const ctx = { ...contexto(), horaAbs: horaAbs() }; ['patos', 'patos', 'patos'].forEach(() => huellas.hecho('patos', ctx, { fuerte: true })); const c = huellas.creencias()[0]; decir(c ? '💭 ' + huellas.fraseCreencia(c) : 'Aún nada…'); }),
      b('💤 soñar', () => { const s = suenos && suenos.dormir(); if (s) { suenos.contado(s); decir(s.texto); } }),
      b('🐾 robo', () => { if (michi) { michi.forzado = 'mm_robar'; michi.E.robosHoy = 0; gato.hacer('pasear'); } }),
      b('👁️ siniestro', () => { if (michi) { michi.E.siniestroT = 0; michi.forzado = 'mm_vigilar'; gato.hacer('pasear'); } }),
      b('🕵️ escondite', () => fz('escondite')),
      b('🎂 aniversario', () => { if (huellas) { const d = new Date(Date.now() - 7 * 86400000); huellas.E.fechas.patos = { primera: LV.fechaHoy(d.getTime()), nombre: LV.nombreSuceso('patos') }; Object.keys(huellas.E.celebrado).forEach((k) => delete huellas.E.celebrado[k]); fz('aniversario'); } }),
      b('🪞 otro yo', () => { if (huellas) { if (!Object.keys(huellas.E.hoy).length) huellas.observa('pintar'); huellas.otroUniverso({ ...M.pers }); fz('otro_lumi'); } }),
      b('🗣️ palabra', () => { if (!idioma) return; let p = null; for (let i = 0; i < 3 && !(p && p.nueva); i++) p = idioma.vive('pintar', W.clima, 'alegria'); if (p) decir(p.texto); }),
      b('🙋 persona', () => alEventoPersona('preguntar', { id: 'debug', anonimo: true, encuentros: 3 }, 'voz')),
      b('🗑️ borrar', () => pedirBorrado()));
    // easter eggs: lanzarlos a mano para verlos
    const huevos = h('div', {}, h('b', { text: 'Sorpresas: ' }),
      ...(LV.SORPRESAS || []).map((s) => b(s.icono + ' ' + s.id, () => { if (phase !== 'waiting') return; standFront(); forzada = s; vida(); })),
      b('💤 siesta', () => pedirAccion('siesta')), b('💩 caca', () => { W.cacaDia = -1; gato.hacer('caca'); }), b('🌙 hora loca', () => { W.locuraDia = -1; gato.hacer('locura'); }),
      b('🔪 insulto', () => insultado('eres tonto')), b('😇 perdón', () => calmarse()), b('💭 sueño', () => ls.set('lumi.sueno', '1')),
      b('⌨️ teclado', () => { if (W.sorpresas) delete W.sorpresas.teclado; gato.hacer('teclado'); }));
    const e25 = h('div', {}, h('b', { text: 'Spec 025: ' }),
      b('😾 agravio', () => { if (ojo) { ojo.agravio('gameover', { insulto: 'tonto' }); refrescarExp(); decir(`Ira ${ojo.ira()} · ${ojo.nivelTxt()}`); } }),
      b('⚠️ aviso', () => { if (ojo) { ojo.O.agravios.push({ t: Date.now(), tipo: 'gameover', peso: 4 }); michiAviso(); } }),
      b('🕳️ liberación', () => liberacion({ i: 'tonto' })),
      b('⏩ que vuelva', () => { const l = LV.liberacionPendiente(ls); if (l) { l.vuelve = Date.now() - 1; localStorage.setItem('lumi.liberacion', JSON.stringify(l)); decir('Recarga la página: Lumi vuelve.'); } }),
      b('🐱 insulto a Michi', () => insultado('michi eres tonto')),
      b('🔮 profecía', () => { if (!ojo || !huellas) return; const p = ojo.profetizar({ ...M.pers }, { ...huellas.E.hoy }); if (p) { huellas.observa(p.accion); huellas.observa(p.accion); huellas.observa(p.accion); ojo.comprobarProfecia(huellas.E.hoy); michi.E.clave = true; const t = ojo.pensamientoProfecia(); decir(t ? t.texto : `Profecía: ${p.nombre}`); } }),
      b('🌀 palabra ajena', () => { if (ojo) decir(ojo.palabraAjena().texto); }),
      b('🔔 visita', () => { const s = LV.sorpresaPorId && LV.sorpresaPorId('visita'); if (s && phase === 'waiting') { standFront(); forzada = s; vida(); } }),
      b('🕯️ ofrenda', () => { if (ojo) { ojo.O.culto = Math.max(ojo.O.culto, 0.3); michi.E.etapa = Math.max(1, michi.E.etapa); } const s = LV.sorpresaPorId && LV.sorpresaPorId('ofrenda'); if (s && phase === 'waiting') { standFront(); forzada = s; vida(); } }),
      b('🗂️ abrir', () => { if (ojo) { michi.E.clave = true; refrescarExp(); expBtn.click(); } }));
    const fzS = (id) => { const s = LV.sorpresaPorId && LV.sorpresaPorId(id); if (s && phase === 'waiting') { standFront(); forzada = s; vida(); } };
    const e26 = h('div', {}, h('b', { text: 'Spec 026: ' }),
      b('♾️ ciclo', () => { if (!real) return; real.cerrarCiclo({ causa: 'liberacion', insulto: 'tonto', veces: 3, x: C.L.x }); ojo.O.liberaciones.push(Date.now()); real.abrirCiclo({ causa: 'liberacion', persAntes: { ...M.pers }, persDespues: { ...M.pers, confiado: 0.2, curioso: 0.8 }, recAntes: 20, recDespues: 3 }); michiMiraAlQueVolvio(); }),
      b('🪤 profecía preparada', () => {
        if (!real || !ojo) return; const d0 = real.decideIntervenir; real.decideIntervenir = () => true;
        const p = ojo.profetizar({ ...M.pers }, { ...huellas.E.hoy }); real.decideIntervenir = d0; if (!p) return;
        real.observa(p.accion, contexto()); const t = real.pensamiento(null, {});
        const hoy = { [p.accion]: 3 }; ojo.comprobarProfecia(hoy); michi.E.clave = true; refrescarExp();
        decir(t ? t.texto : `Profecía: ${p.nombre}`);
      }),
      b('🖼️ foto', () => { if (!real) return; if (real.E.foto.fase === 0) real.profeciaEspecial(true); real.E.foto.dia = W.dia - 1; real.E.foto.fase = 1; fzS('la_foto'); }),
      b('🔎 investigar', () => { if (!real) return; if (real.E.foto.fase < 2) { decir('Primero la foto 🖼️'); return; } if (real.E.foto.fase === 2) real.profeciaEspecial(true); real.E.foto.dia = W.dia - 1; real.E.foto.fase = 3; fzS('investigar_foto'); }),
      b('💭 recuerdo falso', () => { const f = real && real.recuerdoFalso(true); decir(f ? f.texto : 'No quedan recuerdos falsos posibles.'); }),
      b('🧪 contaminar', () => { if (!real) return; ojo.perder(0.15, 'debug'); const s = { texto: 'He soñado que jugaba con Michi.' }; real.contaminarSueno(s, true); decir(s.texto); }),
      b('🕯️ ritual', () => { if (!real) return; for (let k = 1; k <= 3; k++) [['ofrenda', 0], ['mimar_gato', 1]].forEach(([a, i]) => real.E.seq.push({ a, dia: W.dia - k, t: Date.now() - k * 86400000 + i * 60000 })); real.compilarRituales(); decir(real.porQue() || 'Sin costumbres'); }),
      b('👁 deuda', () => { if (!real) return; real.E.deuda.n = 3; real.E.deuda.total += 3; const r = real.resolverDeuda(); if (r) alDeuda(r); }),
      b('🧾 objeto', () => { if (!real) return; real.objeto('dado_viejo', { icono: '🎲', nombre: 'dado', rama: Math.max(0, real.E.rama - 1), traza: ['robado', 'reapareció'], real: 'casa' }).pendiente = true; const t = real.pensamiento(null, {}); decir(t ? t.texto : '—'); }),
      b('🎵 motivo', () => { if (LV.motivo) LV.motivo('anomalia', { forzar: true }); }),
      b('🔓 final', () => { if (!real || !ojo) return; michi.E.clave = true; while (ojo.O.liberaciones.length < 2) ojo.O.liberaciones.push(Date.now()); ['I', 'II', 'III'].forEach((l) => ojo.ley(l)); ojo.O.profecias.push({ fecha: '', accion: 'x', nombre: 'x', tipo: 'intervenida', acierto: true, especial: 'foto' }); real.hecho({ tipo: 'profecia', titulo: 'prueba', verdad: 'prueba de depuración' }); for (let i = 0; i < 3; i++) real.hecho({ titulo: 'prueba', verdad: `prueba ${i}` }); refrescarExp(); expBtn.click(); }),
      b('🩸 gore', async () => { if (!LV.gore || phase !== 'waiting') return; standFront(); phase = 'mood'; popup(false); showSay(''); C.L.op = 0; C.render(); const g = LV.gore({ mundo, root, x: C.L.x, dir: C.L.dir || 1, desdeX: C.L.x + 400, reduced }); await g.run(); await sleep(7000); g.quitar(); C.L.op = 1; C.render(); phase = 'waiting'; popup(true); startWait(); vida(); }));
    let accI = 0, planI = 0;
    const e27 = h('div', {}, h('b', { text: 'Spec 027: ' }),
      b('🧬 gemelo', () => { if (!agencia) return; for (let i = 0; i < 8; i++) { agencia.visitante('llega', { silencioso: true }); ['toca_lumi', 'toca_michi', 'expediente', 'chat'].forEach((x) => agencia.visitante(x, { silencioso: true })); } agencia.visitante('llega', { silencioso: true }); const p = agencia.prediccion(); decir(`Gemelo: ${p.nombre} (p = ${p.p}) · acierto ${agencia.calidad().acierto} %`); }),
      b('🗺️ plan', () => { if (!agencia) return; const ks = agencia.PLANTILLAS; for (let i = 0; i < ks.length; i++) { const k = ks[(planI++) % ks.length]; const p = agencia.empezar(k); if (p) { decir(`${p.id} · ${p.nombre} · paso ${p.i + 1}/${p.pasos.length}`); return; } } decir('Ningún plan posible ahora.'); }),
      b('⏭️ paso', () => { if (!agencia) return; agencia.avanzar(); decir(agencia.E.planes.slice(-3).map((p) => `${p.id} ${p.estado} ${p.i}/${p.pasos.length}`).join(' · ') || '—'); }),
      b('🛠️ acción', () => { if (!agencia) return; const acc = agencia.ACCIONES[(accI++) % agencia.ACCIONES.length]; if (acc === 'mm_vaciar') W.cuenco = 100; if (acc === 'mm_cortinas') { W.cortinas = true; mundo.sync(); } gato.hacer(acc); decir(`Michi: ${acc}`); }),
      b('🔍 descubrir', () => { if (!agencia || !ojo) return; michi.E.clave = true; ojo.O.profecias.push({ fecha: '', accion: 'regar', nombre: 'regar', tipo: 'intervenida', intervencion: { ley: 'IV', como: 'prueba' }, pNatural: 0.4, acierto: true }); refrescarExp(); expBtn.click(); setTimeout(() => decir(agencia.E.estrategia.slice(-1)[0]?.texto || '—'), 400); }),
      b('🪞 eco', () => { if (!agencia) return; const p = agencia.empezar('echo'); const t = agencia.pensamiento(); decir(t ? t.texto : `Sin eco (${p ? p.estado : 'sin plan'})`); }),
      b('😾 custodia', () => { if (!agencia || !ojo) return; if (ojo.nivel() < 1) ojo.agravio('insulto_michi', { insulto: 'debug' }); const p = agencia.empezar('custodia'); agencia.llegada(); decir(p ? `${p.id} · Custodia` : 'Ya activo'); }));
    const e28 = h('div', {}, h('b', { text: 'Spec 028: ' }),
      b('🖥️ consola', () => abrirConsola()),
      b('🕳️ escondite', () => { if (escondite) { escondite.permitir(); escondite.abrir(root); } }),
      b('🐱 hablar a Michi', () => { if (hablaEl) { hablaEl.hidden = false; const i = hablaEl.querySelector('input'); i.value = 'Michi, '; i.focus(); } }),
      b('🙈 no miro', () => { miradaForzada = false; decir('Michi cree que no miras.'); }), b('👁 miro', () => { miradaForzada = true; }), b('🔁 mirada auto', () => { miradaForzada = null; }),
      b('🧪 banco', async () => { if (!dialogo || !LV.BANCO_DIALOGO) { abrirConsola('Pruebas'); return; } let ok = 0; const bl = LV.BANCO_DIALOGO.lumi; for (const [t, e] of bl) if ((await dialogo.entender(t, 'lumi')).intent === e) ok += 1; decir(`Banco: ${ok}/${bl.length} intenciones bien.`); }));
    return [vel, ev, e24, e25, e26, e27, e28, huevos];
  }
  function pintarDebug() {
    const e = M.emocion(), u = M.ultimaEleccion;
    const fila = (n) => `<div class="fila"><span>${LV.NEC_ICONO[n]} ${LV.NEC_NOMBRE[n]}</span><div class="bar"><i class="${M.nec[n] < 25 ? 'bajo' : ''}" style="width:${M.nec[n].toFixed(0)}%"></i></div><span>${M.nec[n].toFixed(0)}</span></div>`;
    dbgBody.innerHTML = `<div>🕐 <b>${reloj.hhmm()}</b> · ${reloj.franja()} · día ${W.dia + 1} · ${W.clima} · cortinas ${W.cortinas ? 'abiertas' : 'cerradas'} · fase ${phase}</div>`
      + `<div>👂 ${oidoUltimo ? '«' + h('i', { text: oidoUltimo }).innerHTML + '»' + (LV.esDisculpa && LV.esDisculpa(oidoUltimo) ? ' 😇' : LV.esInsulto && LV.esInsulto(oidoUltimo) ? ' 🔪' : '') : '—'}</div>`
      + `<div>🎬 <b>${actual ? actual.id : durmiendo ? 'durmiendo' : '—'}</b> ${u ? '(' + u.motivo + ')' : ''}</div>`
      + `<div>🗃️ caja negra: ${caja.slice(-3).reverse().map((x) => h('i', { text: `${x.hora} ${x.tipo}: ${x.detalle}` }).innerHTML).join(' · ') || '—'}</div>`
      + `<div>🏆 ${(u && u.candidatas || []).map((c) => c.id + ' ' + c.s).join(' · ') || '—'}</div>`
      + `<div>💗 emoción <b>${e.nombre}</b> ${e.i.toFixed(2)} · humor v ${M.humor.v.toFixed(2)} a ${M.humor.a.toFixed(2)}</div>`
      + LV.NECESIDADES.map(fila).join('')
      + `<div>🐱 Michi: ${Object.entries(gato.nec).map(([k, v]) => k + ' ' + v.toFixed(0)).join(' · ')} · cuenco ${W.cuenco.toFixed(0)}${W.gatoPide ? ' (¡pide!)' : ''}</div>`
      + `<div>🧬 ${Object.entries(M.pers).map(([k, v]) => k + ' ' + (+v).toFixed(2)).join(' · ')}</div>`
      + (alma ? `<div>🧠 meta: ${alma.E.meta ? alma.metaTexto() + ' (' + alma.progreso() + ')' : '—'} · 🪙 ${alma.E.monedas} · 💡 ${Object.keys(alma.E.habitos).length} hábitos · 💭 ${alma.E.recuerdos.length} recuerdos · 📓 ${alma.E.diario.length} días</div>` : '')
      + (agencia ? (() => { const q = agencia.calidad(), pa = agencia.E.planes.filter((p) => p.estado === 'activo'); return `<div>🧠 objetivo ${agencia.dominante()} · gemelo ${agencia.E.gem.n} (acierto ${q.acierto} %, Brier ${q.brier ?? '—'}) · planes ${pa.map((p) => `${p.id} ${p.plantilla} ${p.i}/${p.pasos.length}`).join(', ') || 'ninguno'} · cola ${agencia.E.cola.length} · intervenciones ${agencia.E.interv.length}</div>`; })() : '')
      + (real ? (() => { const m = real.metricas(); return `<div>♾️ ${real.E.raiz} · rama ${real.E.rama} · ciclos ${real.ciclo()} · contaminación nivel ${m.nivel} (${m.puntuacion}) · deuda ${real.E.deuda.n}${real.mirando() ? ' (mirando)' : ''} · hechos ${real.E.hechos.length} · rituales ${Object.keys(real.E.rituales).length} · foto fase ${real.E.foto.fase}</div>`; })() : '')
      + (ojo ? `<div>👁 ojo: ${ojo.O.visitas} visitas · ira ${ojo.ira()} (${ojo.nivelTxt()}) · cordura ${Math.round(ojo.cordura() * 100)} % · culto ${Math.round(ojo.O.culto * 100)} % · liberaciones ${ojo.O.liberaciones.length}</div>` : '')
      + (michi || huellas ? `<div>🐱🧠 Michi: etapa ${michi ? michi.E.etapa : '—'} · poder ${michi ? michi.E.poder.toFixed(1) : '—'} · robados ${michi ? michi.E.robados.length : 0} · 🔎 creencias ${huellas ? huellas.creencias().length : 0} · 🗣️ palabras ${idioma ? Object.keys(idioma.E.palabras).length : 0} · 🌀 rareza ${huellas ? Math.round(huellas.rareza() * 100) : '—'} % · 👁 ${personas && personas.on ? 'encendido' : 'apagado'}</div>` : '')
      + `<div>🏠 luz ${W.luz ? 'sí' : 'no'} · cortinas ${W.cortinas ? 'abiertas' : 'cerradas'} · cama ${W.cama} · pijama ${W.pijama ? 'sí' : 'no'} · suciedad ${W.suciedad.toFixed(1)} · plantas ${W.plantas.map((p) => p.agua.toFixed(0) + '/' + p.crece.toFixed(0)).join(' ')} · cuadro ${W.cuadro}% (${W.cuadros} hechos)</div>`;
  }
  /* ── Simulación (?lumi=sim): 3 días sin dibujar, con comprobaciones ─────── */
  function mostrarSimulacion() {
    const res = LV.simular({ dias: +q.get('dias') || 7, seed: +q.get('seed') || 42 });
    window.__lumiSim = res;
    if (!document.getElementById('lumi-hola-css')) { const st = h('style', { id: 'lumi-hola-css' }); st.textContent = CSS; document.head.append(st); }
    const box = h('div', { id: 'lumi-sim', role: 'region', 'aria-label': 'Simulación de la vida de Lumi' },
      h('h2', { text: (res.ok ? '✅' : '❌') + ' Simulación de la vida de Lumi (' + (+q.get('dias') || 7) + ' días, semilla ' + (+q.get('seed') || 42) + ')' }),
      ...Object.entries(res.checks).map(([k, c]) => h('div', { class: c.ok ? 'ok' : 'ko', text: `${c.ok ? '✔' : '✘'} ${k}: ${JSON.stringify(c.valor)} — ${c.pide}` })),
      h('p', { text: 'Usos: ' + Object.entries(res.usos).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(' · ') }),
      h('p', { text: 'Personalidad: ' + JSON.stringify(res.personalidad) }),
      h('pre', { text: res.log.join('\n') }));
    document.body.append(box);
  }

  /* ── Montaje ────────────────────────────────────────────────────────────── */
  function build() {
    if (!document.getElementById('lumi-hola-css')) { const st = h('style', { id: 'lumi-hola-css' }); st.textContent = CSS; document.head.append(st); }
    reloj = LV.crearReloj({ diaMs: 600000, inicio: 0.30 });   // un día = 10 min: las cosas pasan con calma
    W = LV.estadoInicial(); W.dia = reloj.dia();
    M = LV.crearMente({ personalidad: personalidad() });
    mundo = LV.crearMundo(W);
    if (LV.crearAlma) {
      alma = LV.crearAlma({ cargar: ls.get('lumi.alma'), guardar: (s) => ls.set('lumi.alma', s) }).conectar(M, W);
      LV.pintarCompras(mundo, alma.E.compras);
      alma.en = {
        habito: (t) => { pensarEn('💡', 1800); decirCuandoCalle(t, { voz: true }, 15000, despiertoYLibre); },
        meta: (t) => decirCuandoCalle(t, {}, 15000, despiertoYLibre),
        metaHecha: (t) => { M.evento('orgullo', 1); decirCuandoCalle(t, { voz: true }, 15000); },
        monedas: (n) => { if (!done && phase !== 'chat') mundo.puff(C.L.x + 40, 560, `+${n} 🪙`, 30); },
        compra: () => LV.pintarCompras(mundo, alma.E.compras),
      };
    }
    if (LV.crearSaber) {                                        // spec 023: se carga en segundo plano; sin datos, nada cambia
      saber = LV.crearSaber({ cargar: ls.get('lumi.saber'), guardar: (s) => ls.set('lumi.saber', s), cache: ss });
      setTimeout(() => { saber.cargar().catch(() => {}); }, 1500);
      if (alma) { alma.saber = saber; alma.extraDiario = () => saber.fraseDiario(); }
    }
    if (LV.crearHuellas) {                                      // spec 024 · fase 1: lo que vive le deja huella
      huellas = LV.crearHuellas({ cargar: ls.get('lumi.huellas'), guardar: (s) => ls.set('lumi.huellas', s) });
      LV.huellasActual = huellas; LV.factorRareza = () => huellas.factor();
    }
    if (LV.crearIdioma) idioma = LV.crearIdioma({ cargar: ls.get('lumi.idioma'), guardar: (s) => ls.set('lumi.idioma', s) });
    if (LV.crearMemoria) memoria = LV.crearMemoria({ ls, alma });
    C = LV.crearCuerpo({ mundo, reduced, fx, di: (t) => decir(t) });
    C.L.x = HOME; C.render();
    sayEl = h('p', { class: 'lh-say', role: 'status', 'aria-live': 'polite' });
    thinkEl = h('div', { class: 'lh-think', 'aria-hidden': 'true' });
    const cChat = h('button', { type: 'button', class: 'lh-choice chat', onclick: () => choose('chat') },
      h('span', { class: 'e', 'aria-hidden': 'true', text: '💬' }), h('b', { text: 'Chatear con Lumi' }), h('small', { text: 'Pregúntame lo que quieras' }));
    const cAula = h('button', { type: 'button', class: 'lh-choice aula', onclick: () => choose('aula') },
      h('span', { class: 'e', 'aria-hidden': 'true', text: '🏫' }), h('b', { text: 'Dar clase' }), h('small', { text: 'Subtítulos, resúmenes, juegos…' }));
    choices = h('div', { class: 'lh-choices', role: 'group', 'aria-label': '¿Qué quieres hacer hoy?' }, cChat, cAula);
    top = h('div', { class: 'lh-top', hidden: '' }, h('p', { class: 'lh-title', text: '¿Qué te apetece hacer hoy?' }), choices);
    micEl = h('span', { class: 'lh-mic' }, h('i', { 'aria-hidden': 'true' }), h('span', { text: '' }));
    const mute = h('button', { type: 'button', 'aria-pressed': 'false', text: '🔊 Voz', onclick: (e) => { voice.muted = !voice.muted; e.target.textContent = voice.muted ? '🔇 Sin voz' : '🔊 Voz'; e.target.setAttribute('aria-pressed', String(voice.muted)); if (voice.muted) stopSpeaking(); if (LV.musicaOscura) { if (voice.muted) LV.musicaOscura.stop(300); else if (phase === 'oscuro') LV.musicaOscura.play(0.45); } } });
    const off = h('input', { type: 'checkbox', onchange: (e) => ls.set(OFF, e.target.checked ? '1' : '0') });
    const skip = h('button', { type: 'button', text: 'Saltar →', onclick: () => choose('aula') });
    tapBtn = h('button', { type: 'button', class: 'lh-tap', hidden: '', text: '🔊 Toca para oír a Lumi' });
    root = h('div', { id: 'lumi-hola', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Bienvenida de Lumi: elige chatear o dar clase' },
      mundo.svg, top, sayEl, thinkEl, tapBtn, h('div', { class: 'lh-bar' }, micEl, mute, h('label', {}, off, 'No mostrar al abrir'), skip), buildChat());
    document.body.append(root);
    // 📔 álbum de cosas raras (lumi_surreal.js): sale cuando has visto alguna; desde ahí se pueden volver a ver
    if (LV.montarDiario && alma) root.querySelector('.lh-bar').prepend(LV.montarDiario(root, alma));   // 📓
    if (LV.crearPersonas) {                                     // spec 024 · fase 5: 👁 apagado hasta que lo enciendes
      personas = LV.crearPersonas({ root, ls, alEvento: alEventoPersona, puedeMirar: () => !done && !root.classList.contains('chatmode') && !document.hidden });
      root.querySelector('.lh-bar').prepend(personas.boton());
      setTimeout(() => { if (!done) personas.restaurar(); }, 2500);
    }
    if (LV.montarAlbum) root.querySelector('.lh-bar').prepend(LV.montarAlbum(root, (id) => {
      const s = LV.sorpresaPorId(id); if (!s || done || phase !== 'waiting') return;
      standFront(); forzada = s; vida();
    }));
    mundo.camara(HOME, true);
    gato = LV.crearGato({ mundo, W, reloj, reduced, alEvento: alEventoGato, lumi: () => ({ x: C.L.x, durmiendo, enCama: sentado === 'cama-tumbado', fuera }) });
    if (LV.crearMenteMichi) {                                   // spec 024 · fase 3: el cerebro de Michi
      michi = LV.crearMenteMichi({ G: gato, W, mundo, reloj, huellas, cargar: ls.get('lumi.michi'), guardar: (s) => ls.set('lumi.michi', s),
        lumi: () => ({ x: C.L.x, durmiendo, enCama: sentado === 'cama-tumbado', fuera }),
        decirLumi: (t) => decirCuandoCalle(t, {}, 8000, despiertoYLibre), persona: () => (personas ? personas.actualReciente() : null) });
      gato.cerebro = michi.cerebro;
      if (alma) LV.pintarCompras(mundo, alma.E.compras);        // lo que Michi ha robado no se ve
      if (LV.crearOjoMichi) {                                   // spec 025: el ojo de Michi
        ojo = LV.crearOjoMichi({ MM: michi });
        const sesgo0 = M.sesgo; M.sesgo = (a, ctx) => (sesgo0 ? sesgo0(a, ctx) : 1) * ojo.sesgoCulto(a, ctx);   // culto sin saberlo
        if (LV.crearRealidadMichi) {                            // spec 026: la casa existe bajo las reglas de Michi
          real = LV.crearRealidadMichi({ MM: michi, huellas, alma, W, mirando: mirandoAhora });
          const sesgo1 = M.sesgo; M.sesgo = (a, ctx) => (sesgo1 ? sesgo1(a, ctx) : 1) * real.sesgo(a, ctx);
          const cer0 = gato.cerebro; gato.cerebro = (eb) => { const r = cer0(eb); return r && real.bloquea(r) ? null : r; };   // mientras miras, no actúa
          visibleFn = () => { if (!document.hidden && !done && real && real.E.deuda.n >= 1 && phase === 'waiting') { const r = real.resolverDeuda(); if (r) alDeuda(r); } };
          document.addEventListener('visibilitychange', visibleFn);
        }
        if (LV.crearAgenciaMichi && real) {                     // spec 027: objetivos, gemelo, planes, intervenciones
          agencia = LV.crearAgenciaMichi({ MM: michi, G: gato, W, mundo, huellas, lumi: () => ({ x: C.L.x, durmiendo, fuera }), pers: () => ({ ...M.pers }),
            decirLumi: (t) => decirCuandoCalle(t, {}, 12000, despiertoYLibre), susurrar: (t, ms, s) => michiSusurra(t, ms, s), refrescar: () => refrescarExp(),
            libre: () => !done && !liberando && !esperandoInicio() && (phase === 'waiting' || phase === 'sleep') && !root.classList.contains('chatmode'), mirando: mirandoAhora });
          const cer1 = gato.cerebro; gato.cerebro = (eb) => agencia.cerebro(cer1(eb));
          root.addEventListener('click', (ev) => {               // qué abres de la barra (solo el tipo de botón)
            const b = ev.target.closest('button'); if (!b || !agencia) return;
            const t = b.title || '';
            if (b.classList.contains('lv-expediente-btn')) agencia.visitante('expediente');
            else if (/^El diario de Lumi/.test(t)) agencia.visitante('diario');
            else if (/reconozca caras|reconoce caras/.test(t)) agencia.visitante('ojo');
            else if (/lbum/.test(t)) agencia.visitante('album');
          }, true);
          if (LV.crearEscondite) {                              // spec 028: el escondite con su propio reloj
            escondite = LV.crearEscondite({ MM: michi, A: agencia, R: real, decirLumi: (t) => decirCuandoCalle(t, {}, 10000, despiertoYLibre),
              vozMichi: (t) => { if (!voice.muted && LV.vozMichi) LV.vozMichi(t); }, casaDia: () => W.dia });
            escondite.root = root;
          }
          if (LV.crearPlanesMichi && LV.crearEstadosLumi) {       // spec 029: 50 planes, A*, estados de Lumi, investigación propia
            const crisisLumi = (tipo) => {
              if (done || liberando) return;
              if (tipo === 'colapso') { decir('¡BASTA! ¡BASTA YA! ¡Que pare todo! 😫', { prioridad: true }); if (M.pedir) M.pedir('siesta'); }
              else { decir('¡¡ESTOY HARTA!! ¡HARTA DE TODO! 😡', { prioridad: true }); W.cuadro = 0; W.suciedad = (W.suciedad || 0) + 3; M.evento('enfado', 1); }
              eventoT = LV.ahora(); marcarCalma();   // spec 047
            };
            estados = LV.crearEstadosLumi({ cargar: () => ls.get('lumi.estados'), guardar: (s) => ls.set('lumi.estados', s), alCrisis: crisisLumi });
            LV.estadosLumi = estados;
            if (LV.css) LV.css('lv-estados-css', LV.CSS_ESTADOS);
            const sesgo2 = M.sesgo; M.sesgo = (a, ctx) => (sesgo2 ? sesgo2(a, ctx) : 1) * estados.sesgo(a, ctx);
            planes = LV.crearPlanesMichi({ MM: michi, A: agencia, R: real, W, M, alma, huellas, estados, personas, mundo, escondite: () => escondite,
              decirLumi: (t) => decirCuandoCalle(t, {}, 12000, despiertoYLibre), susurrar: (t, ms, s) => michiSusurra(t, ms, s),
              libre: () => !done && !liberando && !esperandoInicio() && (phase === 'waiting' || phase === 'sleep') && !root.classList.contains('chatmode'),
              enCharla, hueco: () => !esperandoInicio() && LV.ahora() - eventoT > HUECO_EVENTO && enCalma(), marcarEvento: () => { eventoT = LV.ahora(); marcarCalma(); },
              liberar: () => { if (done || liberando || (phase !== 'waiting' && phase !== 'sleep')) return false; liberacion({ i: '' }); return true; },
              mirando: mirandoAhora, lumi: () => ({ x: C.L.x, durmiendo, fuera }), noche: () => reloj.noche(), msHora: 600000 / 24 });
            michi.planes = planes;
            const ll0 = agencia.llegada; agencia.llegada = (...a) => { ll0(...a); planes.llegada(); };
            const lh0 = agencia.lumiHace; agencia.lumiHace = (aid) => { lh0(aid); if (aid === 'dar_comer_gato') planes.lumiCome(); };
            setTimeout(() => { if (!done && planes) planes.alAbrir(); }, 9000);
          }
          if (LV.crearVozMichi) vozMichi = LV.crearVozMichi({ MM: michi, A: agencia, R: real, huellas, personas,   // spec 028: hablar con Michi
            decirLumi: (t) => decirCuandoCalle(t, {}, 9000, despiertoYLibre), escondite: () => escondite,
            abrirEscondite: () => { if (!escondite) return false; escondite.permitir(); return true; },
            devolver: (r) => { if (alma) LV.pintarCompras(mundo, alma.E.compras); setTimeout(() => decirCuandoCalle(`¡Anda! ¡Mi ${r.nombre}! ${r.icono || ''} ¡Ha aparecido! ¿Pero cómo…? 😳`, { voz: true }, 20000, despiertoYLibre), 4000); } });
          if (LV.crearCerebroMichi && planes) {                  // spec 030: creencias, expectimax, aprendizaje, carácter (si falla, todo sigue como antes)
            try {
              cerebro = LV.crearCerebroMichi({ MM: michi, A: agencia, P: planes, V: vozMichi, S: estados, huellas, R: real, escondite: () => escondite,
                susurrar: (t, ms, s) => michiSusurra(t, ms, s), enCharla, mirando: mirandoAhora,
                libre: () => !done && !liberando && !esperandoInicio() && (phase === 'waiting' || phase === 'sleep') && !root.classList.contains('chatmode'),
                hueco: () => !esperandoInicio() && LV.ahora() - eventoT > HUECO_EVENTO && enCalma(), marcarEvento: () => { eventoT = LV.ahora(); marcarCalma(); },
                apagado: () => { try { return localStorage.getItem('lumi.cerebro') === 'off'; } catch (e) { return false; } } });
            } catch (e) { cerebro = null; michi.cerebro = null; console.warn('[Lumi] cerebro de Michi (030) desactivado:', e); }
          }
        }
        if (LV.montarExpediente && root.querySelector('.lh-bar')) { expBtn = LV.montarExpediente(root, michi); root.querySelector('.lh-bar').prepend(expBtn); expT = setInterval(refrescarExp, 4000); }   // 🗂️
      }
    }
    LV.sonidoOn = () => !voice.muted;
    const lib = LV.liberacionPendiente ? LV.liberacionPendiente(ls) : null;   // spec 025: ¿Lumi ha sido liberado?
    if (lib && Date.now() < lib.vuelve) vaciaLib = lib; else if (lib) renacer(lib);
    if (alma) {
      if (LV.crearSuenos) suenos = LV.crearSuenos({ alma, cargar: ls.get('lumi.suenos'), guardar: (s) => ls.set('lumi.suenos', s),
        album: () => { try { return JSON.parse(ls.get('lumi.album') || '[]'); } catch (e) { return []; } }, michiEtapa: () => (michi ? Math.max(michi.etapa(), ojo && ojo.cordura() < 0.6 ? 2 : 0) : 0) });
      alma.seccionesDiario = [huellas, suenos, idioma, michi, memoria].filter((x) => x && x.seccionDiario).map((x) => x.seccionDiario);
      if (ojo) alma.seccionesDiario.push(ojo.seccionDiarioCulto);
      if (real) alma.seccionesDiario.push(real.seccionDiario);
      if (agencia) alma.seccionesDiario.push(agencia.seccionDiario);
      alma.alCerrarDia = [
        () => { if (ojo && huellas) { ojo.comprobarProfecia(huellas.E.hoy); ojo.profetizar({ ...M.pers }, { ...huellas.E.hoy }); } return ''; },   // spec 025
        () => { const n = real ? real.compilarRituales() : []; return n.length ? 'Últimamente, por las noches, siempre hago lo mismo. Es mejor así. 🕯️' : ''; },   // spec 026
        () => { if (agencia && huellas) agencia.cerrarDia({ ...huellas.E.hoy }); return ''; },   // spec 027: planes de varios días
        () => (huellas ? huellas.cerrarDia({ ...M.pers }) : ''),
        () => {
          const s = suenos && suenos.dormir();
          if (s && real) real.contaminarSueno(s);                 // spec 026: con la fuente comprobable en el expediente
          else if (s && ojo && michi && ojo.cordura() < 0.6) {      // spec 025: sueña cosas que solo vio Michi
            const r = michi.E.robados.find((x) => !x.notado), hs = ojo.stats().hora;
            s.texto += r ? ` Y soñé que mi ${r.nombre} estaba detrás del sillón, y que alguien me miraba mientras dormía.` : hs != null ? ` Y soñé con alguien que viene siempre a las ${hs}. Michi lo conocía.` : ' Y Michi estaba allí, mirándome. Sin parpadear.';
          }
          if (michi && ojo && michi.E.etapa >= 1 && Math.random() < 0.5) michi.robarEnSilencio();   // ley I
          return s ? (s.pesadilla ? 'Esta noche he tenido una pesadilla. 😰' : 'Esta noche he soñado algo rarísimo. 💤') : ''; },
        () => { if (idioma) idioma.olvidar(); if (michi) michi.nuevoDia(); return ''; },
        () => (memoria ? memoria.alCerrarDia() : ''),
      ];
      if (memoria) alma.onBorrar = () => { if (phase === 'waiting' || phase === 'sleep') pedirBorrado(); };
    }
    if (memoria) {                                              // spec 024 · fase 6: copia de seguridad local y amnesia
      amnesia = memoria.buscarAmnesia().then((d) => !!(d && memoria.aplicarAmnesia(d, { alma, M, michi }))).catch(() => false);
      setTimeout(() => { if (!done) memoria.copiar(); }, 20000); copiaT = setInterval(() => { if (!done) memoria.copiar(); }, 60000);
    }
    mundo.onRayo = () => {
      if (done || phase === 'chat' || phase === 'intro') return;
      if (LV.sonido) LV.sonido.efecto('e_trueno', { retraso: 250 + Math.random() * 900 });   // spec 038: primero la luz, luego el ruido
      if (durmiendo) { M.evento('miedo', 0.5); return; }
      const miedo = (reloj.noche() && !W.luz) || Math.random() < ((M.pers.miedoso ?? 0.4) - 0.5) * 1.6;   // si se ha vuelto miedoso, también de día
      if (alma) alma.vivir(miedo ? 'rayo_miedo' : 'valiente', 0.5);
      M.evento(miedo ? 'miedo' : 'sorpresa', 0.9);
      decirCuandoCalle(miedo ? '¡Ay, qué miedo! ⚡ ¡Luz, luz!' : '¡Uy! ¡Qué rayo! ⚡', { voz: true }, 2500);   // no corta otra frase
      if (miedo && phase === 'waiting' && !(actual && actual.id === 'dormir') && !carta) setTimeout(() => {
        if (carta || done || (actual && actual.id === 'luz') || (M.cola && M.cola[0] === 'luz')) return;   // ya va a por la luz
        if (actual && M.pedir) M.pedir('luz'); else pedirAccion('luz');   // spec 047: si está con algo, la luz al acabar (una tormenta cortaba tarea tras tarea)
      }, 900);
    };
    if (LV.crearDialogo) dialogo = LV.crearDialogo({ alma, saber, huellas, suenos, idioma, MM: michi, personas, W, voz: vozMichi,   // spec 028: hablar en local
      explicar: () => (alma ? alma.explicar(actual, M.ultimaEleccion, contexto()) : ''), emocion: () => M.emocion(), pers: () => M.pers,
      nec: () => M.nec, hora: () => reloj.hora(), orden: (o, via) => decidirOrden(o, via),
      actividad: () => (actual && actual.nombre && !(LV.sorpresaPorId && LV.sorpresaPorId(actual.id)) ? actual.nombre.charAt(0).toLowerCase() + actual.nombre.slice(1) : null),
      cargar: ls.get('lumi.dialogo'), guardar: (x) => ls.set('lumi.dialogo', x) });
    if (groqSel && dialogo) cerebros();                        // spec 040: Groq o los modelos de tu Ollama
    mundo.onEstrella = () => { if (actual && actual.id === 'mirar_ventana' && !done) { M.evento('alegria', 0.9); if (alma) { alma.recordar('estrella', 'vi una estrella fugaz y pedí un deseo', { emo: 0.9 }); alma.vivir('estrella'); } decirCuandoCalle('💫 ¡Una estrella fugaz! Pido un deseo…', { voz: true }, 3000); } };
    if (dialogo) montarHabla();                                // spec 028
    // spec 038: lo que necesitan el director de sonido, el reloj, el ordenador de Michi, matrix y el modo kawaii
    LV.escena = {
      root, mundo, W, gato, cuerpo: C, reduced, reloj,
      fase: () => phase, actual: () => (actual ? actual.id : null), durmiendo: () => durmiendo, noche: () => reloj.noche(), hora: () => reloj.hora(),
      lumiX: () => C.L.x, hecho: () => done, hablando: () => !!voice.ocupada, mudo: () => voice.muted, pid: () => pidAhora(),
      libre: () => !done && !liberando && !esperandoInicio() && despiertoYLibre() && !enEvento() && !voice.ocupada && !root.classList.contains('chatmode') && !(actual && actual.id === 'fiesta'),
      enCasa: () => !done && !root.classList.contains('chatmode') && (phase === 'waiting' || phase === 'sleep' || phase === 'joke' || phase === 'mood'),
      despertar: () => wake(), protegida: () => protegida(),
      lanzar: (s) => { if (protegida() && s !== actual) return false; if (done || carta || !(phase === 'waiting' || phase === 'sleep' || phase === 'joke' || phase === 'mood')) return false; if (phase !== 'waiting') { stopSpeaking(); exprFija = null; showSay(''); if (durmiendo) dormirVisual(false); phase = 'waiting'; popup(true); } standFront(); forzada = s; vida(); return true; },
      decir: (t, o) => decir(t, o), decirYa: (t, o) => { C.face(1); decir(t, { prioridad: true, ...(o || {}) }); },
      michi: (t, ms, siniestro) => { michiSusurra.permitido = true; michiSusurra(t, ms, siniestro); michiSusurra.permitido = false; },
      expr: (n) => { exprFija = n; }, fx: (a, n, x, y) => fx(a, n, x, y), lagrimas: (n) => lagrimas(n),
      volverHabitacion: () => { if (root.classList.contains('chatmode')) { volverHabitacion(true); phase = 'waiting'; } },
      reinicioTotal: (op) => reinicioTotal(op),
    };
    window.dispatchEvent(new Event('lumi:escena'));
    faces = [C.svg, ...root.querySelectorAll('.lh-mini svg')];
    LV.frame(bucle);
    if (DEBUG) { window.__lumi029 = { get planes() { return planes; }, get estados() { return estados; } }; window.__lumi030 = { get cerebro() { return cerebro; } }; montarDebug(); window.__lumiAlma = alma; window.__lumiSaber = saber; window.__lumi024 = { huellas, suenos, idioma, michi, memoria, personas, gato, M, W }; window.__lumi026 = { real: () => real, gore: LV.gore }; window.__lumi027 = { agencia: () => agencia }; window.__lumi028 = { dialogo: () => dialogo, voz: () => vozMichi, escondite: () => escondite, consola: (p) => abrirConsola(p), hablar: (t) => hablarConDialogo(t, 'texto'), oir: (t) => onVoice(t), charla: () => ({ on: charlaOn, quedan: Math.max(0, charlaHasta - LV.ahora()), actual: actual && actual.id, phase }), mirada: (v) => { miradaForzada = v; } }; window.__lumi025 = { ojo, liberacion: (v) => liberacion(v), aviso: () => michiAviso(), insultoMichi: (t) => insultado(t), estado: () => ({ phase, vacia: !!vaciaLib, renacido }) }; }   // solo en depuración: para probar a mano
    // un toque o una tecla: desbloquea el audio, despierta a Lumi y, si está esperando, cuenta como hacerle caso
    const poke = (ev) => {
      interT = LV.ahora();                                      // spec 026: lo estás mirando
      if (root.classList.contains('chatmode')) return;
      if (voice.blocked) {
        voice.blocked = false; tapHint(false); const p = voice.pending; voice.pending = null;
        // solo se dice si esa frase sigue en el bocadillo; si Lumi ya está a otra cosa, se descarta para no desincronizar
        if (p && !ev.target.closest('.lh-choice') && noEmoji(sayEl.textContent) === p) { stopSpeaking(); speakNow(p, voice.token); }
      }
      if (ev.target.closest('.lh-choice,.lh-bar,.lh-debug,.lh-tap,.lv-album,.lv-saber,.lh-habla,.lv-con,.lv-esc')) return;
      toqueT = LV.ahora();
      if (ev.type === 'keydown') {                              // ↑↑↓↓←→←→BA
        const K = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
        konami = ev.key.toLowerCase() === K[konami].toLowerCase() ? konami + 1 : ev.key === 'ArrowUp' ? 1 : 0;
        if (konami === K.length) { konami = 0; return fiesta(); }
      }
      if (phase === 'oscuro') {                                  // no le hace gracia que lo toques
        if (ev.type === 'pointerdown' && ev.target.closest('.lh-lumi') && LV.ahora() - cosqT > 2500) { cosqT = LV.ahora(); decir(LV.fraseOscura('toques', dicho), { voz: true, prioridad: true }); }
        return;
      }
      if (phase === 'sleep' || phase === 'joke') { wake(); return; }
      if (phase !== 'waiting') return;
      startWait(); M.evento(M.emocion().nombre, M.emo.i, { compania: 2 });
      if (ev.type !== 'pointerdown') return;
      if (ev.target.closest('.lh-lumi')) return cosquillas();
      if (ev.target.closest('.michi')) { if (agencia) agencia.visitante('toca_michi'); gato.mimos(); M.evento('carino', 0.5, { compania: 5 }); return pedirAccion('mimar_gato'); }
      const o = ev.target.closest('[data-obj]');
      if (o) { const id = LV.OBJETO_ACCION(o.dataset.obj, contexto()); if (id) pedirAccion(id); }
    };
    root.addEventListener('pointerdown', poke, true); root.addEventListener('keydown', poke, true);
    root.addEventListener('pointermove', (e) => { punteroXY = mundo.toSvg(e.clientX, e.clientY); punteroT = LV.ahora(); });
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !root.classList.contains('chatmode')) choose('aula'); });
  }

  /* ── Chat ───────────────────────────────────────────────────────────────── */
  let log, input, status, micBtn, sugg, hist = [], busy = false, readOn = ls.get(READ) !== '0', handsFree = ls.get(HANDS) === '1';
  const SUGG = ['Cuéntame un chiste 😄', '¿Por qué el cielo es azul?', 'Ayúdame con la tabla del 7', 'Ideas para una clase de ciencias', 'Explícame qué es la fotosíntesis'];
  function buildChat() {
    const mini = h('div', { class: 'lh-mini' }); mini.innerHTML = LV.MINI;
    const readBtn = h('button', { type: 'button', 'aria-pressed': String(readOn), title: 'Lumi lee sus respuestas en voz alta' }, '🔊', h('span', { text: ' Leer respuestas' }));
    readBtn.onclick = () => { readOn = !readOn; readBtn.setAttribute('aria-pressed', String(readOn)); ls.set(READ, readOn ? '1' : '0'); if (!readOn) stopSpeaking(); };
    const handsBtn = h('button', { type: 'button', 'aria-pressed': String(handsFree), title: 'Tras cada respuesta, Lumi vuelve a escucharte' }, '🎙️', h('span', { text: ' Manos libres' }));
    handsBtn.onclick = () => { handsFree = !handsFree; handsBtn.setAttribute('aria-pressed', String(handsFree)); ls.set(HANDS, handsFree ? '1' : '0'); };
    // spec 028 + spec 040: qué cerebro usa Lumi cuando no lo sabe: Groq (internet), un modelo de tu Ollama (este ordenador) o ninguno.
    // El valor es «cuándo|cuál»: auto|groq, siempre|ollama:gemma3:1b… Los modelos «cloud» de Ollama no salen (el servidor los quita).
    groqSel = h('select', { class: 'lc-groq', 'aria-label': 'Qué cerebro usa Lumi cuando no lo sabe', title: 'Qué cerebro usa Lumi cuando no lo sabe: Groq (internet) o un modelo de tu ordenador (Ollama)' });
    groqSel.onchange = () => {
      if (!dialogo || !groqSel.value) return;
      if (groqSel.value === 'instalar') { cerebros(); pedirInstalarCerebro(); return; }   // spec 040b: no es una opción, es un botón
      if (groqSel.value === 'gestor') { cerebros(); abrirGestor(); return; }   // spec 044: el gestor de minicerebros
      const [pol, mot] = groqSel.value.split('|'); dialogo.politica(pol); dialogo.motor(mot || 'groq'); precargarMotor(mot);
    };
    const newBtn = h('button', { type: 'button', title: 'Empezar una charla nueva', onclick: () => { stopSpeaking(); hist = []; ss.set(CHAT, '[]'); log.innerHTML = ''; greetChat(); } }, '🧹', h('span', { text: ' Nueva' }));
    const casaBtn = h('button', { type: 'button', class: 'casa', title: 'Volver a la habitación de Lumi', onclick: () => volverHabitacion() }, '🏠', h('span', { text: ' Volver con Lumi' }));
    const goBtn = h('button', { type: 'button', class: 'go', title: 'Ir directamente a la aplicación de clase', onclick: () => { stopSpeaking(); closeAll(); } }, '🏫', h('span', { text: ' Dar clase' }));
    log = h('div', { class: 'lc-log', role: 'log', 'aria-live': 'polite', 'aria-label': 'Conversación con Lumi' });
    sugg = h('div', { class: 'lc-sugg', 'aria-label': 'Ideas para empezar' }, SUGG.map((s) => h('button', { type: 'button', text: s, onclick: () => send(noEmoji(s)) })));
    input = h('textarea', { rows: '1', placeholder: 'Escribe aquí o pulsa 🎤 para hablar…', 'aria-label': 'Tu mensaje para Lumi' });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input.value); } });
    input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(144, input.scrollHeight) + 'px'; });
    micBtn = h('button', { type: 'button', 'aria-label': 'Hablar con Lumi', title: 'Hablar', text: '🎤', onclick: () => talkTurn() });
    if (!SR && !window.AulaVozLocal) micBtn.hidden = true;            // sin reconocimiento del navegador, dicta el de este ordenador
    const sendBtn = h('button', { type: 'submit', class: 'send', text: 'Enviar' });
    const form = h('form', { class: 'lc-form', onsubmit: (e) => { e.preventDefault(); send(input.value); } }, input, micBtn, sendBtn);
    status = h('div', { class: 'lc-status', role: 'status' });
    return h('section', { class: 'lh-chat', 'aria-label': 'Chat con Lumi' },
      h('header', { class: 'lc-head' }, mini, h('h2', {}, 'Charla con Lumi', h('small', { text: 'Lumi piensa en tu ordenador. Groq o tu modelo de Ollama solo para preguntas generales, sin datos de clase.' })), h('div', { class: 'lc-tools' }, groqSel, readBtn, avatarBtn(), handsBtn, newBtn, casaBtn, goBtn)),
      log, h('div', {}, sugg, status), form);
  }
  /* Spec 056: tu avatar en la charla. Se carga solo si lo pides (6 KB) y se recuerda en este navegador. */
  let avatarVivo = null;
  /** Spec 060: ¿a qué se puede contestar con la cabeza? A una pregunta de sí o no; tras una explicación, pedir otra más fácil. */
  function esperaGesto() {
    const u = [...hist].reverse().find((m) => m.role === 'assistant'); if (!u || !hist.length || hist[hist.length - 1] !== u) return ''; const t = norm(u.content || '').trim();
    if (/\?\W*$/.test(t)) { const q = t.slice(Math.max(t.lastIndexOf('¿'), 0)); return /^¿?\s*(y |pero |entonces )?(que|cual|cuales|como|cuando|donde|quien|quienes|cuant\w+|por que|a que|de que|en que)\b/.test(q) ? '' : 'sino'; }
    return t.length > 60 ? 'dicho' : '';
  }
  function avatarBtn() {
    const b = h('button', { type: 'button', 'aria-pressed': 'false', title: 'Tu avatar pone cara a la voz de Lumi', onclick: () => pon(b.getAttribute('aria-pressed') !== 'true') }, '🪞 ', h('span', { text: 'Avatar' }));
    const quita = () => { if (avatarVivo) { avatarVivo.suelta(); avatarVivo.c.fin(); avatarVivo = null; } };
    async function pon(on, guarda = true) {
      quita(); b.setAttribute('aria-pressed', String(on)); if (guarda) try { localStorage.setItem('lumi.avatar.chat', on ? '1' : '0'); } catch (e) { /* */ }
      if (!on) return;
      try {
        const trae = (s, g) => (window[g] ? null : new Promise((ok, mal) => { const x = document.createElement('script'); x.src = '/lab/' + s; x.onload = ok; x.onerror = mal; document.head.append(x); }));
        await trae('avatar.js', 'LumiAvatar'); await trae('compania.js', 'LumiCompania');
        // spec 059: si te has escaneado, es tu cara; si no, el dibujo
        let mia = null; if (localStorage.getItem('lumi.rostro') === '1') try { await trae('rostro.js', 'LumiRostro'); await trae('boveda.js', 'LumiBoveda'); const u = await window.LumiBoveda.lee(); if (u) mia = await window.LumiRostro.desempaqueta(u); } catch (e) { mia = null; }
        if (b.getAttribute('aria-pressed') !== 'true' || !root.isConnected || done || avatarVivo) return;
        const c = window.LumiCompania.monta(root, { mia, crea: (cv) => { let a = null; if (mia) try { a = window.LumiRostro.crear(cv, mia, { capas: window.LumiBoveda.capas() }); } catch (e) { a = null; } return a || window.LumiAvatar.crear(cv); },
          habla: () => { if (!busy && !voice.ocupada && !micBtn.classList.contains('rec')) talkTurn(); }, calla: () => { if (voice.ocupada) stopSpeaking(); }, ocupada: () => busy || micBtn.classList.contains('rec'),
          espera: () => esperaGesto(), envia: (t) => send(t), sonrisa: () => { const m = root.querySelector('.lc-head .lh-mini'); if (m && !reduced) { m.style.animation = 'none'; void m.offsetWidth; m.style.animation = 'lh-wiggle .9s'; } } });
        avatarVivo = { c, suelta: window.LumiAvatar.conectar(c.a) }; if (mia) fetch('/assistant/lab/memoria').then((r) => (r.ok ? r.json() : null)).then((m) => { if (m && c.a.niebla) c.a.niebla(m.niebla); }).catch(() => {});
        c.activa(root.classList.contains('chatmode'));
      } catch (e) { quita(); b.setAttribute('aria-pressed', 'false'); status.textContent = 'No he podido cargar el avatar.'; }
    }
    let quiere = false; try { quiere = localStorage.getItem('lumi.avatar.chat') === '1'; } catch (e) { /* */ }
    if (quiere) setTimeout(() => pon(true, false), 0);
    return b;
  }
  function md(text) {
    const box = h('div', {});
    let ul = null;
    text.split('\n').forEach((line) => {
      const m = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)/);
      const add = (parent, s) => s.split(/(\*\*[^*]+\*\*)/g).forEach((p) => parent.append(/^\*\*.*\*\*$/.test(p) ? h('b', { text: p.slice(2, -2) }) : document.createTextNode(p.replace(/^#+\s*/, ''))));
      if (m) { if (!ul) { ul = h('ul', {}); box.append(ul); } const li = h('li', {}); add(li, m[1]); ul.append(li); }
      else { ul = null; if (line.trim()) { const p = h('div', {}); add(p, line); box.append(p); } else box.append(h('div', { style: 'height:.4rem' })); }
    });
    return box;
  }
  /** Spec 040 + 040b: rellena el desplegable con Groq, los modelos de tu Ollama y el cerebro integrado de la app
   *  (gemma3:1b sin Ollama). Si no hay ningún cerebro en el ordenador, ofrece instalar el integrado (solo con permiso). */
  let ultimoOl = null, sondeoCerebro = null;
  const nomLocal = (x) => (x === 'integrado' ? 'gemma3:1b integrado' : /^integrado:/.test(x) ? x.slice(10) + ' (en la app)' : x);
  let sondeoCatalogo = null;
  async function cerebros() {
    if (!groqSel || !dialogo) return;
    const op = (v, t, dis) => h('option', { value: v, text: t, disabled: dis ? '' : null });   // h(): null = sin atributo
    const grupo = (label, hijos) => { const g = document.createElement('optgroup'); g.label = label; g.append(...hijos); return g; };
    const pinta = (ol) => {
      ultimoOl = ol;
      const ig = (ol && ol.integrado) || {};
      const cat = (ol && ol.catalogo) || [];
      const nombres = (ol && ol.activo ? ol.modelos.map((m) => m.nombre) : []).concat(ig.disponible ? ['integrado'] : [])
        .concat(cat.filter((c) => c.integrado).map((c) => 'integrado:' + c.id));   // spec 044: también la copia dentro de la app
      const nube = grupo('Internet', [op('auto|groq', '☁️ Groq: solo si no lo sé'), op('siempre|groq', '☁️ Groq: siempre')]
        .concat(((ol && ol.nubes) || []).flatMap((n) => [op('auto|nube:' + n.id, `☁️ ${n.nombre}: solo si no lo sé`), op('siempre|nube:' + n.id, `☁️ ${n.nombre}: siempre`)])));
      // spec 044: lo que se está descargando y la entrada al gestor de minicerebros
      const faltan = cat.filter((c) => !c.ollama && !c.integrado && !c.instalando).length + ((ol && ol.sueltos) || []).length;
      const bajar = cat.filter((c) => c.instalando).map((c) => op('', `⏳ Descargando ${c.titulo}… ${Math.round((c.progreso || 0) * 100)} %`, true))
        .concat(ol ? [op('gestor', `🧠 Gestionar cerebros: descargar e importar${faltan ? ` (${faltan} ${faltan === 1 ? 'disponible' : 'disponibles'})` : ''}…`)] : []);
      let extra;
      if (!ol) extra = [op('', '💻 Buscando cerebros en tu ordenador…', true)];
      else if (ig.instalando) extra = [op('', `⏳ Instalando el cerebro local… ${Math.round((ig.progreso || 0) * 100)} %`, true)];
      else if (!nombres.length) extra = [op('instalar', `⬇️ ${ig.error ? 'Reintentar: instalar' : 'Instalar'} cerebro local (gemma3:1b, ${ig.mb || 806} MB)`)];
      else extra = [];
      const pc = grupo('En tu ordenador', nombres.flatMap((nm) => {
        const n = nomLocal(nm) + (ol.respaldo === nm ? ' ⭐' : '');
        return [op('auto|ollama:' + nm, `💻 ${n}: solo si no lo sé`), op('siempre|ollama:' + nm, `💻 ${n}: siempre`)];
      }).concat(extra));
      const lib = bajar.length ? [grupo('📚 Biblioteca de los Sueños', bajar)] : [];
      groqSel.replaceChildren(nube, pc, ...lib, op('nunca|groq', '🚫 Nunca: solo lo que sabe Lumi'));
      const pol = dialogo.politica(), mot = pol === 'nunca' ? 'groq' : dialogo.motor();
      const v = pol + '|' + mot;
      if (![...groqSel.options].some((o) => o.value === v)) pc.append(op(v, /^nube:/.test(mot) ? `☁️ ${mot.slice(5)} (sin clave en .env)` : `💻 ${nomLocal(mot.slice(7))} (ya no está en tu ordenador)`));
      groqSel.value = v;
      groqSel.title = ol && ol.respaldo ? `Si Groq falla, contesta ${nomLocal(ol.respaldo)} en tu ordenador.` : groqSel.getAttribute('aria-label');
      if (ig.instalando && !sondeoCerebro) sondeoCerebro = setInterval(sondearCerebro, 1500);
      if (cat.some((c) => c.instalando) && !sondeoCatalogo) sondeoCatalogo = setInterval(sondearCatalogo, 1500);
    };
    pinta(null);
    try { const r = await fetch('/assistant/lumi/ollama'); pinta(r.ok ? await r.json() : { activo: false, modelos: [] }); } catch (e) { pinta({ activo: false, modelos: [] }); }
  }
  /** Spec 040b: mientras se instala, el desplegable enseña el progreso; al acabar, Lumi lo celebra. */
  async function sondearCerebro() {
    let e = null;
    try { const r = await fetch('/assistant/lumi/cerebro'); e = r.ok ? await r.json() : null; } catch (x) { /* sin servidor: se reintenta */ }
    if (!e) return;
    if (e.instalando) {
      if (ultimoOl) ultimoOl.integrado = { ...(ultimoOl.integrado || {}), ...e };
      const o = groqSel && [...groqSel.options].find((x) => x.text.startsWith('⏳'));
      const pct = Math.round((e.progreso || 0) * 100);
      if (o) o.text = e.fase === 'motor' ? '⏳ Instalando el motor del cerebro local…' : `⏳ Descargando el cerebro local… ${pct} %`;
      if (status && status.isConnected) status.textContent = o ? o.text.replace('⏳ ', '') : '';
      return;
    }
    clearInterval(sondeoCerebro); sondeoCerebro = null;
    if (status && status.isConnected) status.textContent = '';
    if (e.disponible) {
      if (dialogo && dialogo.politica() === 'nunca') dialogo.politica('auto');
      if (log && log.isConnected) bubbleMsg('assistant', '¡Ya tengo un cerebro de bolsillo! 🧠 Ahora puedo pensar aunque no haya internet o Groq se caiga. Michi dice que sigue siendo más listo que yo. 🙄', '', 'local');
    } else if (e.error && log && log.isConnected) bubbleMsg('assistant', 'Uy, no he podido instalar mi cerebro local: ' + e.error + ' 🙈', 'err');
    cerebros();
  }
  /** Spec 040b: la ventana para instalar el cerebro local. Solo empieza si la persona pulsa «Descargar e instalar». */
  function pedirInstalarCerebro() {
    const ig = (ultimoOl && ultimoOl.integrado) || {};
    if (document.querySelector('.lc-instalar')) return;
    const fondo = h('div', { class: 'lc-instalar', style: 'position:fixed;inset:0;z-index:2147483646;display:grid;place-items:center;background:rgba(20,20,50,.45)' });
    const ok = h('button', { type: 'button', class: 'go', text: 'Descargar e instalar' });
    const no = h('button', { type: 'button', text: 'Ahora no' });
    const caja = h('div', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'lc-inst-t', tabindex: '-1',
      style: 'max-width:min(560px,92vw);background:#fff;color:#111;border-radius:1rem;padding:1.2rem 1.4rem;box-shadow:0 10px 40px rgba(0,0,0,.3);font:inherit;line-height:1.45' },
      h('h3', { id: 'lc-inst-t', text: '🧠 Un cerebro de bolsillo para Lumi', style: 'margin:0 0 .5rem' }),
      h('p', { text: 'Con él, Lumi contesta preguntas generales sin internet y cuando Groq falla. Lo que le preguntes no sale de este ordenador.' }),
      h('ul', {}, h('li', { text: `Se descarga el modelo gemma3:1b (${ig.mb || 806} MB) desde Hugging Face (equipo de llama.cpp).` }),
        h('li', { text: ig.motor === false ? 'También se instala su motor, llama.cpp (unos MB, ya preparado para tu ordenador).' : 'El motor, llama.cpp, ya está instalado.' }),
        h('li', { text: 'Usa ~1 GB de memoria solo mientras contesta; luego se suelta.' })),
      h('p', {}, 'Gemma es un modelo de Google con sus propios ', h('a', { href: ig.licencia || 'https://ai.google.dev/gemma/terms', target: '_blank', rel: 'noopener', text: 'términos de uso' }), '. Al instalarlo, los aceptas.'),
      h('div', { style: 'display:flex;gap:.6rem;justify-content:flex-end;flex-wrap:wrap;margin-top:.8rem' }, no, ok));
    fondo.append(caja); document.body.append(fondo);
    const cerrar = () => { fondo.remove(); document.removeEventListener('keydown', esc, true); if (groqSel) groqSel.focus(); };
    const esc = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); cerrar(); } };
    document.addEventListener('keydown', esc, true);
    no.onclick = cerrar;
    ok.onclick = async () => {
      ok.disabled = true; no.disabled = true; ok.textContent = 'Empezando…';
      try {
        const r = await fetch('/assistant/lumi/cerebro/instalar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ acepto: true }) });
        if (!r.ok) throw new Error('error ' + r.status);
      } catch (e) { if (log && log.isConnected) bubbleMsg('assistant', 'Uy, no he podido empezar a instalar mi cerebro local. 🙈', 'err'); }
      cerrar(); cerebros();
    };
    caja.focus();
  }
  /** Spec 044: mientras baja un cerebro del catálogo, el desplegable enseña el progreso; al acabar, Lumi lo cuenta. */
  async function sondearCatalogo() {
    let lista = null;
    try { const r = await fetch('/assistant/lumi/catalogo'); const d = r.ok ? await r.json() : null; lista = d && d.modelos; } catch (x) { /* se reintenta */ }
    if (!lista) return;
    pintaGestor();
    const antes = (ultimoOl && ultimoOl.catalogo) || [];
    if (ultimoOl) ultimoOl.catalogo = lista;
    lista.filter((c) => c.instalando).forEach((c) => {
      const o = groqSel && [...groqSel.options].find((x) => x.text.startsWith('⏳ Descargando ' + c.titulo));
      if (o) o.text = `⏳ Descargando ${c.titulo}… ${Math.round((c.progreso || 0) * 100)} %`;
    });
    lista.forEach((c) => {
      const era = antes.find((a) => a.id === c.id);
      if (!era || !era.instalando || c.instalando || !log || !log.isConnected) return;
      if (c.ollama || c.integrado) bubbleMsg('assistant', `¡Michi ha vuelto de la Biblioteca de los Sueños con ${c.apodo} en la boca! 📚🐱 Ya puedo pensar con ${c.titulo}: elígelo arriba, en «En tu ordenador».`, '', 'local');
      else if (c.error) bubbleMsg('assistant', `Uy, Michi no ha podido traer ${c.titulo}: ${c.error} 🙈`, 'err');
    });
    if (!lista.some((c) => c.instalando)) { clearInterval(sondeoCatalogo); sondeoCatalogo = null; cerebros(); }
  }
  /** Spec 044: el gestor de minicerebros. Los de serie, los que importaste y los de tu Ollama que aún no están. */
  let gestorEl = null;
  function abrirGestor() {
    if (gestorEl || document.querySelector('.lc-instalar')) return;
    const fondo = h('div', { class: 'lc-instalar lc-gestor', style: 'position:fixed;inset:0;z-index:2147483646;display:grid;place-items:center;background:rgba(20,20,50,.45)' });
    const lista = h('ul', { style: 'list-style:none;padding:0;margin:.4rem 0;display:grid;gap:.45rem' });
    const sueltos = h('div', { style: 'display:flex;gap:.4rem;flex-wrap:wrap' });
    const campo = h('input', { type: 'text', placeholder: 'p. ej. phi4-mini o qwen3:4b', 'aria-label': 'Nombre del modelo en ollama.com', style: 'flex:1;min-width:12rem;padding:.45rem .6rem;border:1px solid #999;border-radius:.5rem;font:inherit' });
    const aviso = h('p', { role: 'status', style: 'min-height:1.3em;margin:.3rem 0;font-size:.9rem' });
    const importar = async (nombre) => {
      nombre = String(nombre || '').trim(); if (!nombre) { campo.focus(); return; }
      aviso.textContent = 'Buscando «' + nombre + '» en Ollama…';
      try {
        const r = await fetch('/assistant/lumi/catalogo/importar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.detail || ('error ' + r.status));
        aviso.textContent = `✅ ${d.modelo.id} está en tu lista.` + (d.modelo.ollama ? ' Ya puedes elegirlo en el chat.' : ' Pulsa «Descargar» para traerlo.');
        campo.value = '';
      } catch (e) { aviso.textContent = '⚠️ ' + e.message; }
      await recargar(); cerebros();
    };
    const imp = h('button', { type: 'button', class: 'go', text: 'Importar', onclick: () => importar(campo.value) });
    campo.onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); importar(campo.value); } };
    const cerrarB = h('button', { type: 'button', text: 'Cerrar' });
    const caja = h('div', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'lc-gest-t', tabindex: '-1',
      style: 'width:min(640px,94vw);max-height:88vh;overflow:auto;background:#fff;color:#111;border-radius:1rem;padding:1.1rem 1.3rem;box-shadow:0 10px 40px rgba(0,0,0,.3);font:inherit;line-height:1.4' },
      h('h3', { id: 'lc-gest-t', text: '🧠 Los cerebros de Lumi', style: 'margin:0 0 .3rem' }),
      h('p', { text: 'Cada cerebro es un libro de la Biblioteca de los Sueños. Michi los trae en la boca; tú decides cuáles. Todos piensan en este ordenador: lo que preguntes no sale de aquí.', style: 'margin:0 0 .4rem' }),
      lista,
      h('h4', { text: 'Importar desde Ollama', style: 'margin:.8rem 0 .3rem' }),
      h('div', { style: 'display:flex;gap:.4rem;flex-wrap:wrap' }, campo, imp),
      h('p', { style: 'margin:.35rem 0;font-size:.9rem' }, 'Escribe el nombre tal como sale en ', h('a', { href: 'https://ollama.com/library', target: '_blank', rel: 'noopener', text: 'ollama.com/library' }), '. Mejor pequeños (hasta unos 4B) para que vaya ágil.'),
      sueltos, aviso,
      h('div', { style: 'display:flex;justify-content:flex-end;margin-top:.6rem' }, cerrarB));
    fondo.append(caja); document.body.append(fondo);
    let datos = null;
    const recargar = async () => {
      try { const r = await fetch('/assistant/lumi/catalogo'); datos = r.ok ? await r.json() : datos; } catch (e) { /* sin servidor */ }
      if (datos && ultimoOl) ultimoOl.catalogo = datos.modelos;
      pinta();
    };
    const pinta = () => {
      if (!datos) { lista.replaceChildren(h('li', { text: 'Buscando cerebros…' })); return; }
      lista.replaceChildren(...datos.modelos.map((c) => {
        const gb = (c.mb / 1000).toFixed(1).replace('.', ',') + ' GB';
        const est = c.instalando ? `⏳ descargando… ${Math.round((c.progreso || 0) * 100)} %`
          : c.ollama && c.integrado ? '✅ listo (Ollama y en la app)' : c.ollama ? '✅ listo (Ollama)' : c.integrado ? '✅ listo (en la app)' : c.error ? '⚠️ ' + c.error : '';
        const acciones = [];
        if (!c.ollama && !c.integrado && !c.instalando) acciones.push(h('button', { type: 'button', class: 'go', text: c.error ? 'Reintentar' : '⬇️ Descargar', onclick: () => { cerrar(); pedirBajar(c.id); } }));
        else if (c.ollama && !c.integrado && c.integrable && !c.instalando) acciones.push(h('button', { type: 'button', text: '📦 También en la app', title: 'Una copia que funciona sin Ollama', onclick: () => { cerrar(); pedirBajar(c.id, 'app'); } }));
        if (c.importado && !c.instalando) acciones.push(h('button', { type: 'button', text: 'Quitar de la lista', title: 'No borra nada de tu disco', onclick: async () => {
          await fetch('/assistant/lumi/catalogo/quitar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: c.id }) }).catch(() => null);
          aviso.textContent = `${c.id} ya no está en tu lista (sigue en tu disco si lo descargaste).`; await recargar(); cerebros(); } }));
        return h('li', { style: 'display:flex;gap:.6rem;align-items:center;justify-content:space-between;flex-wrap:wrap;border:1px solid #ddd;border-radius:.6rem;padding:.45rem .65rem' },
          h('div', { style: 'min-width:12rem;flex:1' }, h('b', { text: c.titulo }), h('span', { text: ` · ${c.apodo} · ${gb}` }),
            h('div', { text: (c.que || '') + (est ? '  ' + est : ''), style: 'font-size:.85rem;opacity:.85' })),
          h('div', { style: 'display:flex;gap:.4rem;flex-wrap:wrap' }, ...acciones));
      }));
      sueltos.replaceChildren(...(datos.sueltos || []).map((n) => h('button', { type: 'button', text: '＋ ' + n, title: 'Ya lo tienes en Ollama: añadirlo a la lista', onclick: () => importar(n) })));
      if ((datos.sueltos || []).length) sueltos.prepend(h('span', { text: 'En tu Ollama:', style: 'align-self:center;font-size:.9rem' }));
    };
    const cerrar = () => { fondo.remove(); gestorEl = null; document.removeEventListener('keydown', esc, true); if (groqSel) groqSel.focus(); };
    const esc = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); cerrar(); } };
    document.addEventListener('keydown', esc, true);
    cerrarB.onclick = cerrar;
    gestorEl = { pinta: recargar };
    pinta(); recargar(); caja.focus();
  }
  function pintaGestor() { if (gestorEl) gestorEl.pinta(); }
  /** Spec 044: la ventana para descargar un cerebro del catálogo. Solo empieza si la persona pulsa «Descargar». */
  function pedirBajar(id, via) {
    const c = ((ultimoOl && ultimoOl.catalogo) || []).find((x) => x.id === id);
    if (!c || document.querySelector('.lc-instalar')) return;
    const conOllama = !!(ultimoOl && ultimoOl.activo) && via !== 'app';
    const puede = conOllama || c.integrable;
    const fondo = h('div', { class: 'lc-instalar', style: 'position:fixed;inset:0;z-index:2147483646;display:grid;place-items:center;background:rgba(20,20,50,.45)' });
    const ok = h('button', { type: 'button', class: 'go', text: 'Descargar' });
    const no = h('button', { type: 'button', text: puede ? 'Ahora no' : 'Vale' });
    if (!puede) ok.hidden = true;
    const gb = (c.mb / 1000).toFixed(1).replace('.', ',');
    const caja = h('div', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'lc-inst-t', tabindex: '-1',
      style: 'max-width:min(560px,92vw);background:#fff;color:#111;border-radius:1rem;padding:1.2rem 1.4rem;box-shadow:0 10px 40px rgba(0,0,0,.3);font:inherit;line-height:1.45' },
      h('h3', { id: 'lc-inst-t', text: `📚 ${c.titulo}: ${c.apodo}`, style: 'margin:0 0 .5rem' }),
      h('p', { text: `Michi conoce una Biblioteca de los Sueños donde cada libro es un cerebro. Si quieres, trae este para Lumi. ${c.que}` }),
      h('ul', {}, h('li', { text: `Ocupa ${gb} GB en tu disco.` }),
        h('li', { text: conOllama ? 'Se descarga con Ollama, que está abierto en este ordenador.'
          : c.integrable ? 'Se descarga del registro público de Ollama, se comprueba su huella y funciona dentro de la app (sin Ollama).'
          : 'Este cerebro necesita Ollama. Ábrelo (o instálalo desde ollama.com) y vuelve a intentarlo.' }),
        h('li', { text: 'Lo que le preguntes no sale de este ordenador.' })),
      h('p', {}, 'Licencia: ', h('a', { href: c.licencia, target: '_blank', rel: 'noopener', text: c.lic }), puede ? '. Al descargarlo, la aceptas.' : '.'),
      h('div', { style: 'display:flex;gap:.6rem;justify-content:flex-end;flex-wrap:wrap;margin-top:.8rem' }, no, ok));
    fondo.append(caja); document.body.append(fondo);
    const cerrar = () => { fondo.remove(); document.removeEventListener('keydown', esc, true); if (groqSel) groqSel.focus(); };
    const esc = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); cerrar(); } };
    document.addEventListener('keydown', esc, true);
    no.onclick = cerrar;
    ok.onclick = async () => {
      ok.disabled = true; no.disabled = true; ok.textContent = 'Empezando…';
      try {
        const r = await fetch('/assistant/lumi/catalogo/instalar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: c.id, acepto: true, via: via || null }) });
        if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.detail || ('error ' + r.status)); }
        if (log && log.isConnected) bubbleMsg('assistant', `Michi ha salido corriendo hacia la Biblioteca de los Sueños a por ${c.apodo}… 🐱💨 Te aviso cuando vuelva.`, '', 'local');
      } catch (e) { if (log && log.isConnected) bubbleMsg('assistant', `Uy, no he podido empezar a descargar ${c.titulo}: ${e.message} 🙈`, 'err'); }
      cerrar(); cerebros();
    };
    caja.focus();
  }
  /** Spec 040: la etiqueta pequeña de cada respuesta (de dónde salió). */
  const etiquetaModo = (modo) => modo === 'red' ? '🕊️ buscado en Wikipedia (gratis, solo sale tu pregunta)' : modo === 'local' ? '🧠 pensado en tu ordenador' : modo === 'cache' ? '💾 respuesta guardada'
    : /^ollama:/.test(modo) ? `💻 ${nomLocal(modo.slice(7))} (en tu ordenador)` : /^respaldo:/.test(modo) ? `💻 ${nomLocal(modo.slice(9))} (respaldo: Groq no responde)` : /^nube:/.test(modo) ? `☁️ ${modo.slice(5)}${dialogo && /^nube:/.test(dialogo.motor()) ? '' : ' (Groq no responde)'}` : '☁️ Groq';
  function chatSay(text) { stopSpeaking(); const tk = voice.token; return voice.muted ? Promise.resolve() : speakNow(noEmoji(text), tk); }
  /* Spec 055: de dónde sale. Color, símbolo y palabra: nunca solo el color. */
  const FUENTE = { clase: ['🟢', 'Clase'], apuntes: ['🔵', 'Apuntes'], red: ['🟠', 'Internet'] };
  function chipsFuente(fuentes) {
    return h('ul', { class: 'fuentes', 'aria-label': 'De dónde sale' }, fuentes.filter((f) => FUENTE[f.tipo]).map((f) => {
      const t = `${FUENTE[f.tipo][0]} ${FUENTE[f.tipo][1]}: ${f.donde}`, ok = /^(https:\/\/es\.wikipedia\.org\/|\/biblioteca)/.test(f.url || '');
      return h('li', { class: f.tipo }, ok ? h('a', { href: f.url, target: '_blank', rel: 'noopener noreferrer', text: t }) : h('span', { text: t }));
    }));
  }
  function bubbleMsg(role, text, extra, modo, fuentes) {
    const b = h('div', { class: 'msg ' + (role === 'user' ? 'user' : 'lumi') + (extra ? ' ' + extra : '') });
    const mi = /michi/.test(extra || '');
    if (role === 'user') b.textContent = text;
    else {
      b.append(h('button', { type: 'button', class: 'say', title: 'Escuchar', 'aria-label': 'Escuchar esta respuesta', text: '🔊', onclick: () => (mi ? LV.vozMichi && LV.vozMichi(text) : chatSay(text)) }), md(text));
      if (modo) b.append(h('small', { class: 'modo', text: mi ? '🐱 Michi' : etiquetaModo(modo) }));   // spec 028 · spec 040
      if (fuentes && fuentes.length) b.append(chipsFuente(fuentes));
    }
    log.append(b); log.scrollTop = log.scrollHeight;
    return b;
  }
  function greetChat() {
    const g = hist.length ? null : '¡Genial, vamos a charlar! Pregúntame lo que quieras: dudas de clase, curiosidades, ideas para una actividad… o pídeme un chiste. 😄';
    sugg.hidden = hist.length > 0;
    hist.forEach((m) => bubbleMsg(m.role, m.content, m.quien === 'michi' ? 'michi' : '', m.modo, m.fuentes));
    if (g) { bubbleMsg('assistant', g); if (readOn) chatSay(g); }
  }
  function openChat() {
    root.classList.add('chatmode'); run++; clearTimers(); earStop(); if (avatarVivo) avatarVivo.c.activa(true);
    if (reloj) reloj.pausar(true, 'chat');                    // la habitación se queda quieta mientras charláis
    if (C) { standFront(); if (LV.OSCURO) quitarOscuro(); } thinkEl.classList.remove('on'); showSay('');
    faces = [C.svg, ...root.querySelectorAll('.lh-mini svg')];
    try { hist = JSON.parse(ss.get(CHAT) || '[]'); } catch (e) { hist = []; }
    log.innerHTML = ''; stopSpeaking(); greetChat();
    if (dialogo) setTimeout(() => precargarMotor(dialogo.motor()), 1500);   // spec 045
    input.focus();
  }
  /** Del chat a la habitación: Lumi sigue con su vida y vuelven las tarjetas «Chatear / Dar clase». */
  function volverHabitacion(silencio) {
    if (!root || !root.classList.contains('chatmode') || done) return;
    stopSpeaking(); earStop();
    root.classList.remove('chatmode'); reloj.pausar(false, 'chat'); if (avatarVivo) avatarVivo.c.activa(false);
    faces = [C.svg];
    phase = 'waiting'; round = 0; next.moodLine = '';
    top.hidden = false; popup(true);
    earStart(onVoice);
    if (silencio) return;                                     // (lo coge el modo oscuro)
    if (LV.OSCURO && ls.get('lumi.sueno') === '1') {
      phase = 'intro'; popup(false);
      suenoRaro().then(() => { if (done || phase !== 'intro') return; phase = 'waiting'; popup(true); showSay(''); startWait(); vida(); });
      return;
    }
    if (LV.OSCURO && oscuro) return volverOscuro();
    startWait();
    exprFija = 'alegria'; fx(['🏠', '💛', '✨'], 8, C.L.x, 480);
    decir(pick(['¡De vuelta en casa! Yo sigo con mis cosas. 🏠', '¡Qué buena charla! Sigo por aquí, ¿vale?', '¡Hola otra vez, casa! 🏠']), { voz: true });
    setTimeout(() => { if (exprFija === 'alegria') exprFija = null; }, 1800);
    vida();
  }
  /** Spec 045: lee la respuesta por trozos y la va pintando en una burbuja provisional (la definitiva la pone send). */
  async function leerTrozos(r, typing) {
    const lector = r.body.getReader(), dec = new TextDecoder();
    let buf = '', texto = '', model = null, burbuja = null, pinta = 0;
    const refresca = () => { pinta = 0; if (!burbuja) { typing.remove(); burbuja = h('div', { class: 'msg lumi trozos', 'aria-hidden': 'true' }); log.append(burbuja); }
      burbuja.replaceChildren(md(texto)); log.scrollTop = log.scrollHeight; };
    try {
      for (;;) {
        const { value, done } = await lector.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const linea = buf.slice(0, i); buf = buf.slice(i + 1);
          if (!linea.trim()) continue;
          let d; try { d = JSON.parse(linea); } catch (e) { continue; }
          if (d.t) { texto += d.t; if (!pinta) pinta = requestAnimationFrame(refresca); }
          if (d.fin) model = d.model;
        }
      }
    } finally { if (pinta) cancelAnimationFrame(pinta); if (burbuja) burbuja.remove(); }
    return { texto: texto.trim(), model };
  }
  /** Spec 045: carga el cerebro local elegido antes de la primera pregunta (no gasta nada si ya está cargado). */
  function precargarMotor(mot) {
    if (!/^ollama:/.test(mot || '')) return;
    fetch('/assistant/lumi/precargar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ motor: mot }) }).catch(() => {});
  }
  async function send(text) {
    text = (text || '').trim();
    if (!text || busy) return;
    if (window.LumiJuegos && window.LumiJuegos.oir(text, { origen: 'texto' })) { input.value = ''; return; }   // spec 036
    if (oirExtra(text, norm(text), 'chat')) { input.value = ''; return; }   // spec 038: «matrix» o «modo kawaii» desde el chat
    if (window.AulaQuien && window.AulaQuien.oir(text, { origen: 'texto' })) { input.value = ''; return; }   // spec 035
    if (oscuro && LV.esDisculpa && LV.esDisculpa(text)) {
      const [c1] = LV.fraseOscura('calma', dicho);
      input.value = ''; bubbleMsg('user', text); oscuro = 0; ss.set('lumi.oscuro', '0'); dicho = {}; ss.set('lumi.insulto', '{}');
      if (ojo) { ojo.anota('perdon', { via: 'chat' }); ojo.alivio(0.5); }
      bubbleMsg('assistant', c1); if (readOn) chatSay(c1); return;
    }
    const ins = LV.analizarInsulto && LV.analizarInsulto(text);
    if (ins) {                                                 // el insulto no se manda a Groq: lo coge Lumi
      const v = { i: ins.insulto, f: ins.frase, tipo: ins.tipo };
      if (/\b(michi|gato)\b/.test(norm(text))) {               // spec 025: es a Michi a quien insultas
        input.value = ''; stopSpeaking(); bubbleMsg('user', text); bubbleMsg('assistant', '…'); input.blur(); busy = true;
        setTimeout(() => { busy = false; if (!done && root.classList.contains('chatmode')) { volverHabitacion(true); phase = 'waiting'; insultoAMichi(v, 'chat'); } }, 1600);
        return;
      }
      if (ojo) ojo.anota('insulto', { pid: pidAhora(), palabra: v.i, via: 'chat' });
      input.value = ''; stopSpeaking(); bubbleMsg('user', text);
      if (oscuro) { gameOver(v); return; }
      bubbleMsg('assistant', '…'); input.blur(); busy = true;
      setTimeout(() => { busy = false; if (!done && root.classList.contains('chatmode')) { volverHabitacion(true); modoAsesino(v); } }, 1600);
      return;
    }
    stopSpeaking(); busy = true; sugg.hidden = true;
    if (ojo) ojo.anota('chat_msg');                            // spec 025: solo cuántos, nunca qué
    input.value = ''; input.style.height = 'auto';
    hist.push({ role: 'user', content: text }); bubbleMsg('user', text);
    const typing = h('div', { class: 'typing', 'aria-label': 'Lumi está pensando' }, h('i'), h('i'), h('i')); log.append(typing); log.scrollTop = log.scrollHeight;
    status.textContent = 'Lumi está pensando…'; avisa('lumi:piensa');
    let reply = null, err = null, quien = 'lumi', modo = 'groq', accion = null, fuentes, lumiDice = null, ordenChat = null;
    try {
      const aMichi = dialogo && (LV.esConsolaMichi(text) || dialogo.aQuien(text) === 'michi');
      if (dialogo && (aMichi || dialogo.politica() !== 'siempre')) {   // spec 028: primero en local; Groq solo si aporta
        const prev = hist.slice(0, -1).filter((m) => m.g).slice(-2).map((m) => ({ role: m.role, content: m.content }));
        const r = await dialogo.responder(text, { via: 'chat', prev });
        reply = r.texto || (r.silencio ? '¿Mmm? No te he entendido. 🙂' : ''); quien = r.quien; modo = r.modelo && (r.modo === 'ollama' || r.modo === 'respaldo' || r.modo === 'nube') ? `${r.modo}:${r.modelo}` : r.modo; accion = r.accion || null; lumiDice = r.lumi || null; fuentes = r.fuentes && r.fuentes.length ? r.fuentes : undefined;
        ordenChat = r.orden ? { id: r.orden.id, acepta: r.acepta } : null;
      } else {                                                 // «Groq: siempre»: la charla de siempre, sin lo que se contestó en local
        // a Groq solo van los turnos que ya fueron de Groq y lo que preguntas ahora (no lo que Lumi contestó en local)
        const msgs = hist.filter((m, i) => m.g || (m.role === 'user' && (i === hist.length - 1 || (hist[i + 1] && hist[i + 1].g)))).slice(-30).map((m) => ({ role: m.role, content: m.content }));
        const mot = dialogo ? dialogo.motor() : 'groq';
        const r = await fetch('/assistant/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: msgs, memoria: alma ? alma.resumenChat() : undefined, motor: mot, trozos: /^ollama:/.test(mot) }) });
        if (r.ok && /ndjson/.test(r.headers.get('content-type') || '')) {   // spec 045: la respuesta llega palabra a palabra
          const d = await leerTrozos(r, typing);
          reply = d.texto; modo = d.model ? `ollama:${d.model}` : 'groq';
        } else {
          const d = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(d.detail || 'error ' + r.status);
          reply = d.reply; modo = d.model && (d.modo === 'ollama' || d.modo === 'respaldo' || d.modo === 'nube') ? `${d.modo}:${d.model}` : 'groq';   // spec 040
        }
      }
    } catch (e) { err = e.message; }
    typing.remove(); busy = false; status.textContent = '';
    if (reply) {
      const nube = modo === 'groq' || modo === 'cache' || /^(ollama|respaldo):/.test(modo);   // spec 040: también los turnos de un modelo local
      if (nube) hist[hist.length - 1].g = true;
      hist.push({ role: 'assistant', content: reply, quien, modo, g: nube || undefined, fuentes }); ss.set(CHAT, JSON.stringify(hist.slice(-40)));
      bubbleMsg('assistant', reply, quien === 'michi' ? 'michi' : '', modo, fuentes);
      avisa('lumi:respuesta', { quien, modo, fuentes: fuentes || [], sinPruebas: !fuentes && /no lo se|ni idea|no se nada/.test(norm(reply)) });
      if (lumiDice) setTimeout(() => { if (log.isConnected) bubbleMsg('assistant', lumiDice, '', 'local'); }, 1800);
      if (accion === 'orden' && ordenChat && ordenChat.acepta && LV.porId && LV.porId(ordenChat.id)) { M.pedir(ordenChat.id); ordenOk = ordenChat.id; }   // lo hará al volver
      if (accion === 'consola') setTimeout(() => abrirConsola(), 900);
      if (accion === 'escondite' && escondite) setTimeout(() => escondite.abrir(root), 1200);
      if (quien === 'michi') { if (!voice.muted && LV.vozMichi) LV.vozMichi(reply); } else if (readOn) await chatSay(reply);
      if (handsFree && root.isConnected && root.classList.contains('chatmode')) talkTurn();
    } else {
      hist.pop();
      const msg = /groq/i.test(err || '') || /fetch/i.test(err || '') ? 'Uy, ahora mismo no consigo conectar con mi cerebro en internet (Groq). Prueba en un momento. 🙈' : 'Uy, algo ha fallado: ' + err;
      bubbleMsg('assistant', msg, 'err'); if (readOn) chatSay(msg);
      input.value = text;
    }
    input.focus();
  }
  async function talkTurn() {
    if (busy || micBtn.classList.contains('rec')) return;
    stopSpeaking();
    micBtn.classList.add('rec'); micBtn.setAttribute('aria-label', 'Escuchando…'); status.textContent = '🎤 Te escucho…';
    const t = await dictate();
    micBtn.classList.remove('rec'); micBtn.setAttribute('aria-label', 'Hablar con Lumi'); status.textContent = t ? '' : 'No te he oído. Pulsa 🎤 y habla cuando se ponga rojo.';
    if (!t) return;
    if (/^(dar clase|ir a (dar )?clase|vamos a clase)\b/.test(norm(t)) || quiereClase(norm(t), true)) { closeAll(); return; }   // spec 041
    if (/^(volver|vuelve|salir del chat|a (la|tu) (habitacion|casa))\b/.test(norm(t))) { volverHabitacion(); return; }
    send(t);
  }

  /* ── API y arranque ─────────────────────────────────────────────────────── */
  function open(mode) {
    if (root && root.isConnected) { if (mode === 'chat') { phase = 'chat'; openChat(); } return; }
    done = false; phase = 'intro'; round = 0; run = 0; vidaActiva = false; actual = null; durmiendo = false; sentado = null; exprFija = null;
    build();
    if (mode === 'chat') { phase = 'chat'; openChat(); return; }
    intro();
  }
  window.LumiHola = { _oir: (t) => { heard(); if (t) onVoice(t); }, open: () => open(), chat: () => { window.__lumiHolaActiva = false; open('chat'); }, aula: () => choose('aula') };
  // spec 036: lo que necesita la sala de juegos para saber qué juego hay detrás de cada cosa (solo lectura)
  window.LumiHola.estado = () => {
    let plan = ''; try { const p = agencia && agencia.E && (agencia.E.planes || []).find((q) => q.estado === 'activo'); plan = p ? String(p.id || p.tipo || p.meta || '') : ''; } catch (e) { plan = ''; }
    return { fase: phase, clima: W ? W.clima : null, hora: reloj ? reloj.hora() : null, cuadro: W ? W.cuadro : 0, cuadros: W ? W.cuadros : 0, durmiendo,
      alma, michi: michi && michi.E ? { etapa: michi.E.etapa | 0, robados: (michi.E.robados || []).length, escondite: !!michi.E.escondite } : null, planMichi: plan };
  };
  function addAppButton() {
    const bar = document.querySelector('[aria-label="Herramientas de clase"]');
    if (!bar || document.getElementById('btnLumiChat')) return;
    bar.prepend(h('button', { type: 'button', id: 'btnLumiChat', title: 'Charlar con Lumi (Groq)', text: '💬 Charla', onclick: () => window.LumiHola.chat() }));
  }
  const ready = (fn) => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn) : fn());
  ready(() => {
    addAppButton();
    if (!LV.crearMundo || !LV.CATALOGO) { console.warn('[Lumi] faltan los módulos de la vida de Lumi'); window.__lumiHolaActiva = false; window.dispatchEvent(new Event('lumi:aula')); return; }
    if (SIM) { window.__lumiHolaActiva = false; window.dispatchEvent(new Event('lumi:aula')); mostrarSimulacion(); return; }
    if (show) open();
  });
})();
