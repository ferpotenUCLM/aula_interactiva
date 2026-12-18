# -*- coding: utf-8 -*-
"""
Plantilla HTML/CSS/JS autocontenida para Aula Inclusiva PRO.
"""

HTML = r"""
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Aula Inclusiva PRO</title>
<style>
  /* ===== Aula Inclusiva · diseño 2026: escritorio primero, vidrio suave, movimiento con propósito ===== */
  :root{
    --bg:#0a0f1d; --bg2:#141c30; --card:#111a2e; --card-hi:#16213a; --txt:#e8edf7;
    --muted:#97a3bb; --accent:#38bdf8; --ok:#34d399; --warn:#fbbf24;
    --err:#f87171; --border:#233050; --font-size:16px; --radius:18px;
    --on-accent:#06101f; --shadow:0 1px 0 rgba(255,255,255,.04) inset, 0 10px 30px -12px rgba(0,0,0,.55);
    --ring:color-mix(in srgb, var(--accent) 55%, transparent);
    --glass:.6; --ease:cubic-bezier(.2,.8,.2,1); --spring:cubic-bezier(.34,1.56,.64,1);
    --font:"Segoe UI Variable Text","Inter",system-ui,-apple-system,"Segoe UI",sans-serif;
    --font-display:"Segoe UI Variable Display","Inter",system-ui,sans-serif;
  }
  body[data-theme="light"]{
    --bg:#eef2f9; --bg2:#f4f6fb; --card:#ffffff; --card-hi:#f8faff; --txt:#0e1628;
    --muted:#55627a; --border:#dbe2ee; --on-accent:#06101f; --ok:#059669; --warn:#b45309; --err:#dc2626;
    --shadow:0 1px 2px rgba(15,23,42,.05), 0 12px 32px -16px rgba(15,23,42,.25);
  }
  body[data-theme="contrast"]{
    --bg:#000; --bg2:#000; --card:#000; --card-hi:#0a0a0a; --txt:#ffff00;
    --muted:#f0f0f0; --accent:#00ffff!important; --ok:#00ff00; --warn:#ffd700;
    --err:#ff6b6b; --border:#ffffff; --radius:6px; --on-accent:#000; --shadow:none; --glass:.92;
  }
  *{box-sizing:border-box}
  html{scroll-behavior:smooth;scrollbar-gutter:stable}
  body{margin:0;font-family:var(--font);background:var(--bg);color:var(--txt);font-size:var(--font-size);
       line-height:1.55;min-height:100vh;-webkit-font-smoothing:antialiased;
       transition:background-color .35s var(--ease),color .35s var(--ease)}
  body:not([data-theme="contrast"])::before{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;
       background:radial-gradient(900px 520px at 8% -10%, color-mix(in srgb,var(--accent) 16%,transparent), transparent 60%),
                  radial-gradient(800px 500px at 105% 10%, color-mix(in srgb,#a78bfa 12%,transparent), transparent 60%)}
  :focus-visible{outline:3px solid var(--accent);outline-offset:3px;border-radius:10px}
  ::selection{background:color-mix(in srgb,var(--accent) 35%,transparent)}
  .sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
  .skip-link{position:absolute;left:1rem;top:-4rem;z-index:100;background:var(--accent);color:var(--on-accent);
             padding:.6rem 1rem;border-radius:10px;font-weight:700;transition:top .15s}
  .skip-link:focus{top:1rem}

  /* ---- Botones normalizados ---- */
  button{font:inherit;font-size:.9rem;font-weight:650;cursor:pointer;border:1px solid transparent;border-radius:12px;
         padding:.55rem 1rem;min-height:2.5rem;display:inline-flex;align-items:center;justify-content:center;gap:.45rem;
         background:var(--accent);color:var(--on-accent);margin:0;line-height:1.2;white-space:nowrap;
         transition:transform .18s var(--spring),background-color .2s,box-shadow .2s,border-color .2s,color .2s,opacity .2s;
         box-shadow:0 6px 18px -10px var(--ring)}
  button:hover:not(:disabled){transform:translateY(-1px);filter:brightness(1.06)}
  button:active:not(:disabled){transform:translateY(1px) scale(.97)}
  button:disabled{opacity:.42;cursor:not-allowed;box-shadow:none}
  button.sec{background:var(--bg2);color:var(--txt);border-color:var(--border);box-shadow:none}
  button.sec:hover:not(:disabled){border-color:color-mix(in srgb,var(--accent) 60%,var(--border));filter:none}
  button.danger{background:var(--err);color:#fff;box-shadow:0 6px 18px -10px var(--err)}
  button.small{font-size:.8rem;padding:.35rem .75rem;min-height:2.1rem;border-radius:10px}
  button[aria-pressed="true"].sec,button.sec.on{background:color-mix(in srgb,var(--accent) 22%,var(--bg2));
         border-color:var(--accent);color:var(--txt)}
  a.btn{text-decoration:none}
  a.btn.sec{font-weight:650;border:1px solid var(--border);background:var(--bg2);color:var(--txt);border-radius:10px;gap:.35rem;line-height:1.2}
  a.btn.small{font-size:.8rem;padding:.35rem .75rem;min-height:2.1rem}
  a.btn.sec:hover{border-color:color-mix(in srgb,var(--accent) 60%,var(--border))}
  a.btn.sec:visited{color:var(--txt)}
  a.btn:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
  #panelSesion select{max-width:100%;min-width:0}
  #panelSesion .row > select{flex:1 1 12rem}
  input,select,textarea{font:inherit;font-size:.9rem;padding:.5rem .7rem;border-radius:10px;border:1px solid var(--border);
         background:var(--bg2);color:var(--txt);transition:border-color .2s,box-shadow .2s}
  input:focus,select:focus,textarea:focus{border-color:var(--accent);box-shadow:0 0 0 4px color-mix(in srgb,var(--accent) 18%,transparent);outline:none}
  input[type=checkbox]{accent-color:var(--accent);width:1.05rem;height:1.05rem;vertical-align:-.15rem;margin:0 .35rem 0 0}
  input[type=range]{padding:0;accent-color:var(--accent);border:none;background:none}

  /* ---- Barra superior (dos niveles, fija) ---- */
  .appbar{position:sticky;top:0;z-index:50;background:color-mix(in srgb,var(--card) 82%,transparent);
          backdrop-filter:saturate(1.4) blur(14px);-webkit-backdrop-filter:saturate(1.4) blur(14px);
          border-bottom:1px solid var(--border)}
  header{display:flex;flex-wrap:wrap;gap:.75rem 1.25rem;align-items:center;padding:.7rem 1.5rem}
  .brand{display:flex;align-items:center;gap:.75rem;margin-right:auto;min-width:0}
  .brand .logo{font-size:1.7rem;display:inline-grid;place-items:center;width:2.6rem;height:2.6rem;border-radius:14px;
         background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 35%,transparent),color-mix(in srgb,#a78bfa 30%,transparent))}
  h1{font-family:var(--font-display);font-size:1.15rem;margin:0;letter-spacing:-.01em}
  .tag{background:linear-gradient(90deg,var(--ok),var(--accent));color:#04120a;border-radius:6px;font-size:.62rem;
       padding:.12rem .42rem;vertical-align:middle;letter-spacing:.08em;font-weight:800}
  .sub{color:var(--muted);font-size:.78rem;margin:.1rem 0 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:38rem}
  .rec-pill{display:inline-flex;align-items:center;gap:.5rem;padding:.35rem .8rem;border-radius:999px;font-size:.82rem;font-weight:700;
            background:var(--bg2);border:1px solid var(--border);color:var(--muted);transition:all .3s var(--ease)}
  body[data-rec="on"] .rec-pill{color:#fff;background:color-mix(in srgb,var(--err) 85%,#000);border-color:var(--err)}
  body[data-rec="pause"] .rec-pill{color:var(--warn);border-color:var(--warn)}
  .hdr-actions,.display{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center}
  .seg{display:inline-flex;align-items:center;gap:.2rem;padding:.2rem;border:1px solid var(--border);border-radius:14px;background:var(--bg2)}
  .seg button{background:transparent;color:var(--txt);border:1px solid transparent;font-size:.8rem;padding:.35rem .7rem;
              min-height:2.1rem;border-radius:10px;box-shadow:none}
  .seg button:hover:not(:disabled){background:color-mix(in srgb,var(--accent) 12%,transparent);filter:none}
  .seg button[aria-pressed="true"]{background:var(--accent);color:var(--on-accent);box-shadow:0 4px 14px -8px var(--ring)}
  .seg button.danger{background:var(--err);color:#fff}
  .seg a{font-size:.8rem!important;border-radius:10px!important;min-height:2.1rem}
  .subbar{display:flex;flex-wrap:wrap;gap:.6rem 1rem;align-items:center;justify-content:space-between;padding:.45rem 1.5rem .65rem}
  .flavors{display:flex;flex-wrap:wrap;gap:.35rem;align-items:center}
  .flavors .lbl{font-size:.7rem;color:var(--muted);text-transform:uppercase;letter-spacing:.08em;margin-right:.25rem;font-weight:700}
  .flavor-btn{background:transparent;border:1px solid var(--border);color:var(--txt);box-shadow:none;font-size:.82rem;
              min-height:2.1rem;padding:.3rem .8rem;border-radius:999px}
  .flavor-btn:hover:not(:disabled){border-color:var(--accent);filter:none}
  .flavor-btn[aria-checked="true"]{border-color:var(--accent);color:var(--txt);font-weight:750;
        background:color-mix(in srgb, var(--accent) 20%, transparent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 14%,transparent)}

  /* ---- Rejilla de escritorio ---- */
  main{max-width:1680px;margin:0 auto;padding:1.25rem 1.5rem 6rem;display:grid;gap:1.25rem;
       grid-template-columns:minmax(300px,370px) minmax(0,1fr) minmax(320px,420px);
       grid-template-areas:"sesion vivo resumen" "personas vivo resumen";align-items:start}
  #panelSesion{grid-area:sesion} #panelPersonas{grid-area:personas}
  #panelVivo{grid-area:vivo;position:sticky;top:var(--appbar-h,128px)} #panelResumen{grid-area:resumen;position:sticky;top:var(--appbar-h,128px)}
  @media (max-width:1280px){main{grid-template-columns:minmax(0,1fr) minmax(0,1fr);
       grid-template-areas:"sesion personas" "vivo vivo" "resumen resumen"}
       #panelVivo,#panelResumen{position:static}}
  @media (max-width:860px){main{grid-template-columns:1fr;grid-template-areas:"sesion" "vivo" "personas" "resumen";padding:1rem}
       header,.subbar{padding-left:1rem;padding-right:1rem}}
  section.card{background:var(--card);border:1px solid var(--border);border-radius:var(--radius);padding:1.15rem 1.2rem;
        box-shadow:var(--shadow);animation:rise .5s var(--ease) both;transition:background-color .35s,border-color .35s}
  section.card:nth-of-type(2){animation-delay:.05s} section.card:nth-of-type(3){animation-delay:.1s} section.card:nth-of-type(4){animation-delay:.15s}
  section.card>h2{margin:0 0 .9rem;font-family:var(--font-display);font-size:.8rem;color:var(--muted);text-transform:uppercase;
        letter-spacing:.09em;display:flex;align-items:center;gap:.5rem}
  section.card>h2::before{content:"";width:.55rem;height:.55rem;border-radius:3px;background:var(--accent);box-shadow:0 0 12px var(--accent)}
  .row{display:flex;flex-wrap:wrap;gap:.45rem;align-items:center;margin-bottom:.65rem}
  .status{min-height:2.4rem;padding:.6rem .85rem;border-radius:12px;margin:.6rem 0;background:var(--bg2);color:var(--muted);
          font-size:.85rem;border:1px solid var(--border);border-left:4px solid var(--border);transition:border-color .3s,color .3s}
  .status.ok{color:var(--ok);border-left-color:var(--ok)} .status.warn{color:var(--warn);border-left-color:var(--warn)}
  .status.err{color:var(--err);border-left-color:var(--err)}
  .status.flash{animation:flash .6s var(--ease)}
  .hint{font-size:.8rem;color:var(--muted)}
  label.hint{display:inline-flex;align-items:center;padding:.3rem .55rem;border-radius:10px;cursor:pointer;transition:background .2s}
  label.hint:hover{background:var(--bg2)}
  details summary{cursor:pointer;padding:.25rem 0}

  /* Botón principal de sesión */
  #btnStart{font-size:1rem;min-height:3rem;padding:.7rem 1.3rem;border-radius:14px;position:relative}
  body[data-rec="on"] #btnStop{animation:recRing 1.6s infinite}
  #cycleInfo{font-variant-numeric:tabular-nums}

  /* Línea de tiempo */
  #entries{list-style:none;margin:0 0 .85rem;padding:0 .2rem 0 0;max-height:calc(100vh - var(--appbar-h,128px) - 11rem);min-height:16rem;
           overflow-y:auto;display:flex;flex-direction:column;gap:.55rem;scroll-behavior:smooth;
           mask-image:linear-gradient(to bottom,transparent 0,#000 12px,#000 calc(100% - 12px),transparent 100%)}
  @media (max-width:1280px){#entries{max-height:430px}}
  .entry{display:flex;gap:.7rem;background:var(--card-hi);border:1px solid var(--border);border-left:4px solid var(--accent);
         border-radius:14px;padding:.6rem .8rem;animation:entryIn .45s var(--spring) both;transition:transform .2s,border-color .2s}
  .entry:hover{transform:translateX(2px);border-color:color-mix(in srgb,var(--accent) 50%,var(--border))}
  .entry.visual{border-left-color:var(--warn)} .entry.fusion{border-left-color:var(--ok)}
  .avatar{flex:0 0 2.2rem;width:2.2rem;height:2.2rem;border-radius:12px;display:flex;align-items:center;justify-content:center;
          font-size:.72rem;font-weight:800;color:#04101c;margin-top:.1rem;box-shadow:0 4px 12px -6px rgba(0,0,0,.5)}
  .entry .meta{font-size:.72rem;color:var(--muted)} .entry .who{font-weight:700;color:var(--txt)}
  .entry .txt{font-size:.92rem}
  #entriesEmpty{padding:2.5rem 1rem;text-align:center;border:1px dashed var(--border);border-radius:14px}
  .speaker-chip{display:inline-flex;align-items:center;gap:.4rem;background:var(--bg2);border:1px solid var(--border);
                border-radius:999px;padding:.25rem .3rem .25rem .7rem;font-size:.82rem;animation:pop .35s var(--spring)}
  .speaker-chip button{min-height:1.7rem;padding:.1rem .45rem;border-radius:999px}
  .speaker-chip .dot{width:.8rem;height:.8rem;border-radius:50%;flex:none}
  .dot-inline{display:inline-block;width:.75rem;height:.75rem;border-radius:50%;vertical-align:-.05rem;margin-right:.25rem}
  #speakerList{display:flex;flex-wrap:wrap;gap:.45rem;margin:.4rem 0}
  .sess-dot{display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--muted)}
  .sess-dot.active{background:#fff;animation:pulse 1.2s infinite}
  #summary{white-space:pre-wrap;font-size:.95rem;line-height:1.65;min-height:8rem;max-height:calc(100vh - var(--appbar-h,128px) - 12rem);
           overflow:auto;padding:.2rem .2rem .2rem 0}
  #summary:empty::before{content:"El resumen aparecerá aquí al fusionar la sesión 🧠";color:var(--muted);font-size:.88rem}
  #summary.fresh{animation:fadeUp .6s var(--ease)}
  .kmap{display:grid;grid-template-columns:auto 1fr;gap:.35rem .9rem;font-size:.85rem;align-items:center}
  kbd{background:var(--bg2);border:1px solid var(--border);border-bottom-width:3px;border-radius:7px;padding:.05rem .45rem;font-family:inherit;font-size:.8rem}
  dialog{border:1px solid var(--border);border-radius:var(--radius);background:var(--card);color:var(--txt);padding:1.4rem;
         max-width:min(92vw,540px);box-shadow:0 30px 80px -20px rgba(0,0,0,.6)}
  dialog[open]{animation:dialogIn .3s var(--spring)}
  dialog::backdrop{background:rgba(5,8,18,.55);backdrop-filter:blur(4px)}
  video,canvas{display:none}


  /* ===== Disposiciones por modo: cada uno da protagonismo a una cosa ===== */
  .layout-hint{font-size:.74rem;color:var(--muted);display:inline-flex;align-items:center;gap:.35rem;margin-left:.4rem;
       padding:.2rem .6rem;border-radius:999px;border:1px dashed var(--border);animation:fadeIn .4s var(--ease)}
  .focus-badge{font-size:.62rem;letter-spacing:.06em;text-transform:uppercase;margin-left:auto;padding:.12rem .5rem;border-radius:999px;
       color:var(--accent);border:1px solid color-mix(in srgb,var(--accent) 45%,transparent);background:color-mix(in srgb,var(--accent) 10%,transparent);
       font-weight:800;animation:pop .45s var(--spring)}
  section.card.focus{border-color:color-mix(in srgb,var(--accent) 45%,var(--border));
       box-shadow:var(--shadow),0 0 0 1px color-mix(in srgb,var(--accent) 18%,transparent),0 18px 50px -30px var(--accent)}
  body[data-free="true"] .focus-badge{display:none}

  /* Académico — el resumen como apuntes: papel pautado, tipografía con serifa, formas sobrias */
  body[data-flavor="academico"]{--radius:12px}
  body[data-flavor="academico"] #summary{font-family:"Iowan Old Style","Charter","Cambria","Georgia",serif;font-size:1.02rem;line-height:1.85em;
       padding:0 .9rem 0 1.4rem;border-left:2px solid color-mix(in srgb,var(--err) 45%,transparent);background-attachment:local;
       background-image:repeating-linear-gradient(to bottom,transparent 0,transparent calc(1.85em - 1px),color-mix(in srgb,var(--border) 70%,transparent) calc(1.85em - 1px),color-mix(in srgb,var(--border) 70%,transparent) 1.85em)}
  body[data-flavor="academico"] section.card>h2::before{border-radius:1px;width:.35rem;height:1rem}
  body[data-flavor="academico"] .entry{border-radius:8px}

  /* Compañero — la línea de tiempo como conversación: burbujas, formas redondas y cálidas */
  body[data-flavor="companero"]{--radius:26px}
  body[data-flavor="companero"] button{border-radius:999px}
  body[data-flavor="companero"] section.card>h2::before{border-radius:50%}
  body[data-flavor="companero"] .entry{border-left:none;border-radius:22px 22px 22px 6px;max-width:92%;
       background:color-mix(in srgb,var(--accent) 9%,var(--card-hi))}
  body[data-flavor="companero"] .entry.fusion,body[data-flavor="companero"] .entry.visual{align-self:flex-end;border-radius:22px 22px 6px 22px;
       background:color-mix(in srgb,var(--ok) 12%,var(--card-hi))}
  body[data-flavor="companero"] .entry.visual{background:color-mix(in srgb,var(--warn) 12%,var(--card-hi))}
  body[data-flavor="companero"] .avatar{border-radius:50%}
  body[data-flavor="companero"] .entry:hover{transform:translateY(-2px)}

  /* Descriptivo — los mandos para captar y escuchar, grandes y a mano; las descripciones de pizarra resaltan */
  body[data-flavor="descriptivo"] #panelSesion button{font-size:1rem;min-height:3.1rem;padding:.7rem 1.2rem}
  body[data-flavor="descriptivo"] #btnFrame{background:var(--accent);color:var(--on-accent);border-color:transparent;font-size:1.1rem;min-height:3.4rem}
  body[data-flavor="descriptivo"] #btnSpeak{background:var(--accent);color:var(--on-accent);border-color:transparent}
  body[data-flavor="descriptivo"] section.card>h2::before{border-radius:50%;box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 30%,transparent)}
  body[data-flavor="descriptivo"] .entry.visual{background:color-mix(in srgb,var(--warn) 10%,var(--card-hi));border-left-width:6px}
  body[data-flavor="descriptivo"] .entry.visual .txt{font-size:1.02rem;line-height:1.7}
  body[data-flavor="descriptivo"] .entry .txt,body[data-flavor="descriptivo"] #summary{line-height:1.75}

  /* Visual — subtítulos: la línea de tiempo arriba a todo lo ancho, texto grande, la última frase destacada */
  body[data-flavor="visual"] .entry .txt{font-size:1.3rem;font-weight:550;line-height:1.5}
  body[data-flavor="visual"] .entry{padding:.8rem 1rem;opacity:.78;transition:opacity .3s,transform .2s,border-color .2s}
  body[data-flavor="visual"] .entry:last-child{opacity:1;border-color:var(--accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--accent) 30%,transparent)}
  body[data-flavor="visual"] .entry:hover{opacity:1}
  body[data-flavor="visual"] section.card>h2{font-size:.9rem}

  /* Resumen — minimalista: el resumen en una columna de lectura amplia; el resto, discreto */
  body[data-flavor="resumen"] section.card:not(#panelResumen){box-shadow:none;background:color-mix(in srgb,var(--card) 70%,transparent)}
  body[data-flavor="resumen"] section.card:not(#panelResumen) .hint{font-size:.74rem;opacity:.8}
  body[data-flavor="resumen"] #summary{font-size:1.15rem;line-height:1.8;max-width:68ch;margin:0 auto;padding:.4rem .6rem}
  body[data-flavor="resumen"] #panelResumen{padding:1.6rem 2rem}
  body[data-flavor="resumen"] section.card>h2::before{width:.9rem;height:2px;border-radius:2px;box-shadow:none}

  @media (min-width:1281px){
    body[data-flavor="academico"] main{grid-template-columns:minmax(290px,330px) minmax(0,1fr) minmax(0,1.3fr);
         grid-template-areas:"sesion vivo resumen" "personas vivo resumen"}
    body[data-flavor="companero"] main{grid-template-columns:minmax(270px,310px) minmax(0,1.8fr) minmax(290px,360px);
         grid-template-areas:"sesion vivo resumen" "personas vivo resumen"}
    body[data-flavor="descriptivo"] main{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr) minmax(330px,400px);
         grid-template-areas:"sesion sesion resumen" "vivo personas resumen"}
    body[data-flavor="descriptivo"] #panelVivo{position:static}
    body[data-flavor="descriptivo"] #panelSesion .row{gap:.6rem}
    body[data-flavor="visual"] main{grid-template-columns:repeat(3,minmax(0,1fr));
         grid-template-areas:"vivo vivo vivo" "sesion personas resumen"}
    body[data-flavor="visual"] #panelVivo,body[data-flavor="visual"] #panelResumen{position:static}
    body[data-flavor="visual"] #entries{max-height:46vh;min-height:14rem}
    body[data-flavor="resumen"] main{grid-template-columns:minmax(300px,350px) minmax(0,1fr);
         grid-template-areas:"sesion resumen" "vivo resumen" "personas resumen"}
    body[data-flavor="resumen"] #panelVivo{position:static}
    body[data-flavor="resumen"] #entries{max-height:260px;min-height:8rem}
    body[data-flavor="resumen"] #summary{max-height:calc(100vh - var(--appbar-h,128px) - 9rem)}
  }

  /* ---- Compartir la clase (spec 008) ---- */
  #dlgShare{width:min(96vw,920px);max-width:none;max-height:92vh;overflow:auto;padding:1.2rem 1.4rem;overscroll-behavior:contain}
  .sh-head{display:flex;align-items:center;justify-content:space-between;gap:1rem}
  .sh-head h2{margin:0;font-size:1.15rem;font-family:var(--font-display)}
  .sh-live{margin:.8rem 0;padding:.7rem .9rem;border-radius:14px;background:var(--bg2);border:1px solid var(--border);
       display:flex;flex-wrap:wrap;gap:.6rem;align-items:center;font-size:.9rem}
  .sh-live.on{border-color:var(--ok);background:color-mix(in srgb,var(--ok) 10%,var(--bg2))}
  .sh-live .pin{font-size:1.5rem;font-weight:800;letter-spacing:.18em;font-variant-numeric:tabular-nums}
  /* 5 pestañas siempre en una fila; si no caben (ventana estrecha o letra grande) el icono sube encima del texto */
  #dlgShare{container-type:inline-size}
  .sh-tabs{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:.3rem;padding:.25rem;
       border:1px solid var(--border);border-radius:14px;background:var(--bg2);margin-bottom:.9rem}
  .sh-tabs button{min-width:0;background:transparent;color:var(--txt);box-shadow:none;font-size:.86rem;min-height:2.4rem;
       padding:.4rem .5rem;display:flex;align-items:center;justify-content:center;gap:.4rem;line-height:1.15}
  .sh-tabs .tl{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  @container (max-width:54rem){
    .sh-tabs button{flex-direction:column;gap:.15rem;font-size:.78rem;padding:.45rem .25rem}
    .sh-tabs .ti{font-size:1.25rem;line-height:1}
    .sh-tabs .tl{white-space:normal;text-align:center;overflow:visible}
  }
  @container (max-width:24rem){ .sh-tabs{grid-template-columns:repeat(3,minmax(0,1fr))} }
  .sh-tabs button[aria-selected="true"]{background:var(--accent);color:var(--on-accent)}
  .sh-pane{animation:fadeUp .3s var(--ease)}
  .sh-arc-list{display:grid;gap:.3rem;max-height:11rem;overflow:auto;padding:.4rem .6rem;border:1px solid var(--border);border-radius:12px;background:var(--bg2);margin:.4rem 0}
  .sh-arc-list label,.sh-arc-opts label{display:flex;gap:.5rem;align-items:center;font-size:.88rem}
  .sh-arc-opts{display:grid;gap:.35rem;margin:.5rem 0}
  .sh-arc-row{display:flex;gap:.5rem;flex-wrap:wrap;align-items:center;margin:.5rem 0}
  .sh-arc-row input[type=text],.sh-arc-row input[type=url]{flex:1;min-width:14rem}
  .sh-ok{color:var(--ok);font-weight:700}
  .sh-body{display:flex;flex-wrap:wrap;gap:1.2rem;align-items:flex-start;justify-content:center;margin-top:.6rem}
  .sh-qr{display:grid;gap:.45rem;justify-items:center;text-align:center;max-width:17rem}
  .sh-qr img{width:15rem;height:15rem;border-radius:14px;background:#fff;padding:.35rem;box-shadow:var(--shadow);cursor:zoom-in;transition:transform .25s var(--spring)}
  .sh-qr img:hover{transform:scale(1.03)}
  .sh-qr b{font-size:.92rem} .sh-qr code{font-size:.78rem;word-break:break-all;color:var(--muted)}
  .sh-note{flex:1 1 100%;padding:.7rem .9rem;border-radius:12px;border:1px solid var(--warn);
       background:color-mix(in srgb,var(--warn) 10%,var(--bg2));font-size:.86rem}
  .sh-note code,.sh-steps code{background:var(--bg2);border:1px solid var(--border);border-radius:6px;padding:.05rem .35rem;font-size:.8rem}
  .sh-note pre{margin:.4rem 0;padding:.5rem .7rem;background:var(--bg);border-radius:8px;overflow:auto;font-size:.78rem;user-select:all}
  .sh-steps{margin:.2rem 0 .6rem;padding-left:1.3rem;font-size:.88rem} .sh-steps li{margin:.25rem 0}
  .sh-steps a{color:var(--accent)}
  .sh-wifi{display:flex;flex-wrap:wrap;gap:.6rem 1rem;align-items:end}
  .sh-wifi label:not(.hint){display:grid;gap:.25rem;font-size:.8rem;font-weight:650}
  .sh-big{position:fixed;inset:0;z-index:2147483300;background:#fff;display:grid;place-items:center;cursor:zoom-out;animation:fadeIn .25s}
  .sh-big img{width:min(86vh,92vw);height:min(86vh,92vw)}
  .sh-big p{position:absolute;bottom:2vh;margin:0;font:700 clamp(1rem,3vw,2rem) system-ui;color:#0b1020;text-align:center}

  /* ---- Burbuja de iconos (modo iconos grandes y descriptivo) ---- */
  #iconTip{position:fixed;z-index:2147483200;pointer-events:none;left:0;top:0;padding:.45rem .75rem;border-radius:12px;
           background:var(--txt);color:var(--bg);font-weight:700;font-size:.9rem;max-width:22rem;
           box-shadow:0 14px 34px -12px rgba(0,0,0,.6);opacity:0;transform:translate(-50%,-6px) scale(.92);
           transition:opacity .16s var(--ease),transform .22s var(--spring)}
  #iconTip.on{opacity:1;transform:translate(-50%,-14px) scale(1)}
  #iconTip::after{content:"";position:absolute;left:50%;bottom:-6px;width:12px;height:12px;background:inherit;transform:translateX(-50%) rotate(45deg);border-radius:2px}
  #iconTip small{display:block;font-weight:500;opacity:.8;font-size:.78rem;margin-top:.1rem}
  #iconTip .spk{margin-left:.35rem}
  body[data-largeicons="true"] button{font-size:1.12rem;min-height:3.1rem;padding:.7rem 1.25rem;border-radius:16px}
  body[data-largeicons="true"] button.small,body[data-largeicons="true"] .seg button{font-size:1rem;min-height:2.8rem;padding:.5rem .95rem}
  body[data-largeicons="true"] .avatar{width:3.2rem;height:3.2rem;flex-basis:3.2rem;font-size:1.1rem}
  body[data-largeicons="true"] .brand .logo{font-size:2.4rem;width:3.4rem;height:3.4rem}
  body[data-largeicons="true"] .flavor-btn{font-size:1.05rem;min-height:2.8rem;padding:.5rem 1rem}
  body[data-largeicons="true"] .mag{transform:scale(1.28) translateY(-3px)!important;z-index:5;position:relative;
       box-shadow:0 14px 30px -10px var(--ring),0 0 0 3px var(--accent)!important}
  body[data-largeicons="true"] .mag-near{transform:scale(1.1)!important;z-index:4;position:relative}
  body[data-largeicons="true"] button,body[data-largeicons="true"] a.btn{transition:transform .25s var(--spring),box-shadow .2s}

  /* ---- Modo transparente: la interfaz se vuelve vidrio sobre el aula en directo ---- */
  #seeLayer{position:fixed;inset:0;z-index:-2;display:none;background:#000}
  #seeLayer video{display:block;width:100%;height:100%;object-fit:cover;filter:saturate(1.05)}
  #seeLayer .nocam{position:absolute;inset:0;display:grid;place-content:center;text-align:center;color:#cbd5e1;gap:.4rem;padding:2rem;
       background:radial-gradient(circle at 30% 30%,#1e3a5f,#0b1020 70%)}
  #seeLayer [hidden]{display:none!important}
  body[data-transparent="true"] #seeLayer{display:block;animation:fadeIn .5s var(--ease)}
  body[data-transparent="true"]::before{display:none}
  body[data-transparent="true"]{background:transparent;--card:rgba(12,18,34,var(--glass));--card-hi:rgba(22,31,54,calc(var(--glass) * .9));
       --bg2:rgba(30,41,64,calc(var(--glass) * .85))}
  body[data-transparent="true"][data-theme="light"]{--card:rgba(255,255,255,var(--glass));--card-hi:rgba(248,250,255,calc(var(--glass) * .9));--bg2:rgba(241,245,251,calc(var(--glass) * .85))}
  body[data-transparent="true"][data-theme="contrast"]{--card:rgba(0,0,0,max(var(--glass),.85));--card-hi:rgba(0,0,0,max(var(--glass),.85));--bg2:rgba(0,0,0,max(var(--glass),.85))}
  body[data-transparent="true"] section.card,body[data-transparent="true"] .appbar{backdrop-filter:blur(6px) saturate(1.3);-webkit-backdrop-filter:blur(6px) saturate(1.3)}
  body[data-transparent="true"] .appbar{background:color-mix(in srgb,var(--card) 90%,transparent)}
  body[data-peek="true"] main,body[data-peek="true"] .appbar{opacity:0;transform:scale(.985);pointer-events:none}
  main,.appbar{transition:opacity .35s var(--ease),transform .35s var(--ease)}
  #glassTab{position:fixed;right:0;top:55%;z-index:60;display:none;transform:translateY(-50%);align-items:stretch;flex-direction:row-reverse}
  body[data-transparent="true"] #glassTab{display:flex;animation:slideRight .45s var(--spring)}
  #glassTab .handle{writing-mode:vertical-rl;border-radius:14px 0 0 14px;min-height:9rem;padding:.8rem .45rem;
       font-size:.8rem;background:var(--accent);color:var(--on-accent)}
  #glassTab .panel{display:none;flex-direction:column;gap:.55rem;padding:.9rem;width:15.5rem;background:color-mix(in srgb,var(--bg) 96%,transparent);border:1px solid var(--border);
       border-right:none;border-radius:16px 0 0 16px;backdrop-filter:blur(14px);box-shadow:var(--shadow)}
  #glassTab.open .panel{display:flex;animation:fadeIn .25s}
  #glassTab.open .handle{border-radius:0}
  #seeLayer .nocam span{max-width:30rem}
  #glassTab label{font-size:.82rem;font-weight:650;display:grid;gap:.3rem}
  #glassTab label.chk{display:flex;align-items:center;gap:.2rem;cursor:pointer}
  /* Paneles libres (modo transparente): se arrastran por el título y se redimensionan por la esquina */
  body[data-free="true"] main section.card{position:fixed!important;margin:0;resize:both;overflow:auto;min-width:240px;min-height:120px;
       max-width:96vw;max-height:92vh;z-index:20;animation:none;transition:box-shadow .2s,opacity .2s}
  body[data-free="true"] main section.card.front{z-index:25}
  body[data-free="true"] main section.card>h2{cursor:grab;user-select:none;touch-action:none;margin:-.4rem -.5rem .6rem;padding:.4rem .5rem;border-radius:10px}
  body[data-free="true"] main section.card>h2:hover{background:color-mix(in srgb,var(--accent) 12%,transparent)}
  body[data-free="true"] main section.card>h2::after{content:"⠿ arrastrar";margin-left:auto;font-size:.68rem;letter-spacing:.04em;opacity:.7;text-transform:none}
  body[data-free="true"] main section.card.dragging{opacity:.92;box-shadow:0 30px 60px -20px rgba(0,0,0,.7),0 0 0 2px var(--accent)}
  body[data-free="true"] main section.card.dragging>h2{cursor:grabbing}
  body[data-free="true"] #entries,body[data-free="true"] #summary{max-height:none;min-height:0}

  /* ---- Chat flotante ---- */
  #floatOverlay{display:none!important}
  #floatChat{display:none;position:fixed;right:1rem;top:calc(var(--appbar-h,128px) + .5rem);width:360px;max-height:75vh;background:var(--card);
    border:1px solid var(--border);border-radius:var(--radius);box-shadow:0 24px 60px -20px rgba(0,0,0,.6);z-index:10000;flex-direction:column;
    overflow:hidden;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}
  #floatChat.active{display:flex;animation:dialogIn .35s var(--spring)}
  #floatChat .fc-header{display:flex;justify-content:space-between;align-items:center;gap:.4rem;padding:.6rem .8rem;border-bottom:1px solid var(--border);cursor:move;user-select:none}
  #floatChat .fc-body{flex:1;overflow-y:auto;padding:.6rem .8rem;max-height:55vh}
  #floatChat .fc-footer{padding:.55rem;border-top:1px solid var(--border);display:flex;gap:.4rem}
  .fc-entry{padding:.4rem 0;font-size:.85rem;border-bottom:1px solid var(--border);animation:entryIn .35s var(--spring) both}
  .fc-entry:last-child{border:none}
  body.pip{background:var(--card)}
  body.pip #floatChat{display:flex!important;position:static;width:100%;max-height:none;height:100vh;border:none;border-radius:0;box-shadow:none}
  body.pip #floatChat .fc-body{max-height:none}

  /* ---- Animaciones ---- */
  @keyframes pulse{50%{opacity:.35}}
  @keyframes rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
  @keyframes entryIn{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}
  @keyframes fadeIn{from{opacity:0}to{opacity:1}}
  @keyframes fadeUp{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
  @keyframes pop{0%{transform:scale(.85);opacity:0}100%{transform:scale(1);opacity:1}}
  @keyframes dialogIn{from{opacity:0;transform:translateY(10px) scale(.96)}to{opacity:1;transform:none}}
  @keyframes slideRight{from{transform:translate(100%,-50%)}to{transform:translate(0,-50%)}}
  @keyframes flash{0%{background:color-mix(in srgb,var(--accent) 18%,var(--bg2))}100%{background:var(--bg2)}}
  @keyframes recRing{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--err) 60%,transparent)}100%{box-shadow:0 0 0 14px transparent}}
  html.vt-theme::view-transition-old(root),html.vt-theme::view-transition-new(root){animation:none;mix-blend-mode:normal}
  html.vt-theme::view-transition-new(root){animation:themeReveal .6s var(--ease)}
  /* Cambio de modo: cada panel se desliza y cambia de tamaño hasta su nuevo sitio */
  html.vt-layout #panelSesion{view-transition-name:p-sesion} html.vt-layout #panelPersonas{view-transition-name:p-personas}
  html.vt-layout #panelVivo{view-transition-name:p-vivo} html.vt-layout #panelResumen{view-transition-name:p-resumen}
  html.vt-layout .appbar{view-transition-name:p-bar}
  html.vt-layout::view-transition-group(*){animation-duration:.55s;animation-timing-function:cubic-bezier(.3,1.25,.4,1)}
  html.vt-layout::view-transition-old(*),html.vt-layout::view-transition-new(*){height:100%;object-fit:cover;object-position:top left}
  @keyframes themeReveal{from{clip-path:circle(0 at var(--vt-x,50%) var(--vt-y,0))}to{clip-path:circle(150vmax at var(--vt-x,50%) var(--vt-y,0))}}
  /* «Sin animaciones»: una sola vuelta casi instantánea. Sin iteration-count:1, las animaciones infinitas (nubes, Lumi,
     el anillo de grabación…) se repetían cada 0,001 s: todo «a toda velocidad» y parpadeo peligroso (spec 034).
     La habitación de Lumi (#lumi-hola) tiene su propio ajuste de movimiento reducido y no entra en esta regla. */
  body[data-theme="contrast"] *:not(#lumi-hola, #lumi-hola *){animation-duration:.001s!important;animation-iteration-count:1!important}
  body[data-theme="contrast"] *{box-shadow:none!important;text-shadow:none!important}
  body[data-theme="contrast"]::before{display:none}
  @media (prefers-reduced-motion: reduce){
    *,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
    ::view-transition-new(root){animation:none}
  }
  @media (forced-colors:active){button,.seg,section.card{border:1px solid CanvasText}}
  @media print{
    .appbar,#panelSesion,#panelPersonas,#panelVivo,.no-print,#glassTab,#seeLayer,#floatChat{display:none!important}
    main{display:block;padding:0} body{background:#fff;color:#000;font-size:12pt} body::before{display:none}
    section.card{border:none;box-shadow:none;animation:none}
  }
</style>
</head>
<body data-theme="dark">
<a class="skip-link" href="#contenido">Saltar al contenido principal</a>

<div class="appbar" id="appbar">
<header role="banner">
  <div class="brand">
    <span class="logo" aria-hidden="true">🌱</span>
    <div style="min-width:0">
      <h1>Aula Inclusiva <span class="tag">PRO</span></h1>
      <p class="sub" id="subStatus">Transcripción · Visión · Diarización · Fusión</p>
    </div>
  </div>
  <span class="rec-pill" id="recPill" aria-hidden="true"><span id="sessDot" class="sess-dot"></span><span id="recText">Listo</span></span>
  <div class="hdr-actions">
    <div class="seg" role="group" aria-label="Herramientas de clase">
      <button id="btnHelp" class="small" aria-haspopup="dialog" data-desc="Atajos de teclado y comandos de voz">❓ Atajos</button>
      <button id="btnShare" class="small" aria-haspopup="dialog" data-desc="Lleva los subtítulos a los móviles: wifi del centro, wifi del propio PC o internet">📲 Compartir</button>
      <button id="btnEndClass" class="danger small" data-desc="Guarda el registro de la clase y la convierte en conceptos para estudiar">🏁 Fin de clase</button>
    </div>
  </div>
</header>
<div class="subbar">
  <nav class="flavors" id="flavorBar" role="radiogroup" aria-label="Modo de presentación">
    <span class="lbl" aria-hidden="true">Modo</span>
  </nav>
  <span class="layout-hint" id="layoutHint" aria-hidden="true"></span>
  <div class="display">
    <div class="seg" role="group" aria-label="Tema de color">
      <button data-set-theme="dark" aria-pressed="true" class="small" data-desc="Fondo oscuro, cómodo con poca luz">🌙 Oscuro</button>
      <button data-set-theme="light" aria-pressed="false" class="small" data-desc="Fondo claro, para aulas iluminadas">☀️ Claro</button>
      <button data-set-theme="contrast" aria-pressed="false" class="small" data-desc="Amarillo sobre negro, máximo contraste y sin animaciones">◐ Contraste</button>
    </div>
    <div class="seg" role="group" aria-label="Tamaño del texto">
      <button id="fontMinus" class="small" aria-label="Reducir tamaño del texto" data-desc="Texto más pequeño (tecla −)">A−</button>
      <button id="fontPlus" class="small" aria-label="Aumentar tamaño del texto" data-desc="Texto más grande (tecla +)">A+</button>
    </div>
    <div class="seg" role="group" aria-label="Modos especiales">
      <button id="btnTransparent" class="small" aria-pressed="false" data-desc="La interfaz se vuelve cristal y deja ver la cámara del aula detrás">🔍 Transparente</button>
      <button id="btnFloat" class="small" aria-pressed="false" data-desc="Subtítulos en una ventana flotante que puedes sacar encima de otras apps">🪟 Flotante</button>
      <button id="btnLargeIcons" class="small" aria-pressed="false" data-desc="Botones grandes que se amplían y dicen su nombre en voz alta">🔎 Iconos grandes</button>
      <button id="btnDescribe" class="small" aria-pressed="false" data-desc="Explica cada botón al pasar el cursor">💬 Descriptivo</button>
    </div>
  </div>
</div>
</div>

<div id="seeLayer" aria-hidden="true"><video id="seeVideo" muted playsinline></video>
  <div class="nocam" id="seeNoCam" hidden><div style="font-size:2.4rem">📷</div><b>Sin cámara</b>
  <span>Permite la cámara para ver el aula, o abre la pestaña «👁 Transparencia» y elige «Ver otra pestaña o ventana».</span></div></div>
<aside id="glassTab" aria-label="Ajustes de transparencia">
  <button class="handle" id="glassHandle" aria-expanded="false" aria-controls="glassPanel" data-desc="Ajustes del modo transparente">👁 Transparencia</button>
  <div class="panel" id="glassPanel">
    <label>Opacidad de los paneles <input type="range" id="glassRange" min="0.15" max="0.95" step="0.05" value="0.6"></label>
    <label class="chk" data-desc="Arrastra cada panel por su título y cambia su tamaño desde la esquina inferior derecha"><input type="checkbox" id="glassFree"> ✋ Mover y ajustar paneles</label>
    <button class="sec small" id="glassReset" hidden data-desc="Devuelve los paneles a su sitio original">↺ Recolocar paneles</button>
    <button class="sec small" id="glassPeek" data-desc="Mantén pulsado para ocultar los paneles y ver el aula completa">👀 Mantén para ver el aula</button>
    <button class="sec small" id="glassScreen" data-desc="Pon detrás otra pestaña o ventana (por ejemplo, las diapositivas) y mírala a través de la interfaz">🖥️ Ver otra pestaña o ventana</button>
    <button class="sec small" id="glassCam" data-desc="Vuelve a la cámara o cambia entre cámaras disponibles">📷 Cámara</button>
    <button class="small" id="glassExit">✕ Salir del modo</button>
  </div>
</aside>
<div id="iconTip" role="tooltip" aria-hidden="true"></div>

<main id="contenido">
  <!-- ===================== SESION ===================== -->
  <section class="card" id="panelSesion" aria-labelledby="hSesion">
    <h2 id="hSesion">1 · Sesión</h2>
    <div class="row" role="group" aria-label="Controles de sesión">
      <button id="btnStart">▶️ Iniciar sesión</button>
      <button id="btnStop" class="danger" disabled>⏹️ Detener</button>
      <button id="btnPause" class="sec" disabled>⏸️ Pausar</button>
      <button id="btnResume" class="sec" disabled>⏵️ Reanudar</button>
      <span id="cycleInfo" class="hint"></span>
    </div>
    <div class="row" role="group" aria-label="Qué escucha y ve la sesión">
      <label class="hint" for="selSource">Escuchar:</label>
      <select id="selSource" data-desc="De dónde sale el audio de la sesión: el micrófono, una pestaña o pantalla (vídeo de YouTube, clase online) o las dos cosas a la vez">
        <option value="mic">🎤 Micrófono (clase presencial)</option>
        <option value="screen">🖥️ Pestaña o pantalla (YouTube, clase online)</option>
        <option value="both">🎤+🖥️ Las dos cosas (comentas un vídeo)</option>
      </select>
      <button id="btnScreen" class="sec small" hidden>🖥️ Elegir pestaña…</button>
      <span id="screenInfo" class="hint" aria-live="polite"></span>
    </div>
    <p id="screenHelp" class="hint" hidden>Al iniciar, el navegador te preguntará qué compartir. Para un vídeo, elige <b>la pestaña</b> y marca <b>«Compartir también el audio de la pestaña»</b>. En Windows, «Pantalla completa» comparte también el audio del sistema (una app de videollamada, por ejemplo). No se graba la imagen: solo se toman las capturas que pidas.</p>
    <div class="row" role="group" aria-label="Capturas manuales">
      <button id="btnManual" class="sec">🎙️ Grabar 10 s</button>
      <button id="btnFrame" class="sec">📷 Capturar pizarra</button>
    </div>
    <div class="row">
      <label class="hint"><input type="checkbox" id="chkAutoFrame"> <span id="autoFrameLbl">Auto-pizarra</span></label>
      <label class="hint" for="selFrameEvery" style="margin-left:-.4rem">
        <span class="sr-only">Frecuencia de las capturas automáticas</span>
        <select id="selFrameEvery" data-desc="Cada cuánto se capturan la pizarra o la pantalla. «Al cambiar la imagen» solo envía una captura cuando cambia la diapositiva (solo con pestaña o pantalla)">
          <option value="30">cada 30 s</option>
          <option value="60" selected>cada 60 s</option>
          <option value="120">cada 2 min</option>
          <option value="change">al cambiar la imagen</option>
        </select>
      </label>
      <label class="hint"><input type="checkbox" id="chkDiarize" checked> Identificar hablantes</label>
      <label class="hint"><input type="checkbox" id="chkAutoTTS"> 🔊 Leer resultados en voz alta</label>
    </div>
    <div id="status" class="status" role="status">Iniciando…</div>
    <details>
      <summary class="hint">Sin permisos de micrófono o cámara: sube archivos</summary>
      <label class="hint" for="fileAudio">Audio:</label>
      <input type="file" id="fileAudio" accept="audio/*">
      <label class="hint" for="fileImage">Imagen:</label>
      <input type="file" id="fileImage" accept="image/*">
    </details>
    <video id="video" autoplay playsinline></video>
    <canvas id="canvas"></canvas>
  </section>

  <!-- ===================== PERSONAS ===================== -->
  <section class="card" id="panelPersonas" aria-labelledby="hPersonas">
    <h2 id="hPersonas">2 · Personas (quién habla)</h2>
    <p class="hint">Inscribe cada voz una sola vez (4-6 s hablando). Después la app intentará decir quién habla en cada fragmento.</p>
    <div class="row">
      <input id="spkName" type="text" placeholder="Nombre (p. ej., Prof. García)" aria-label="Nombre de la persona">
      <button id="btnEnroll" class="sec">🎤 Inscribir voz (6 s)</button>
    </div>
    <div class="row">
      <label class="hint" for="thrRange">Sensibilidad de identificación:</label>
      <input type="range" id="thrRange" min="0.50" max="0.95" step="0.01" value="0.80" style="width:9rem">
      <span id="thrVal" class="hint">0.80</span>
    </div>
    <div id="speakerList" role="list" aria-label="Personas inscritas">
      <span class="hint">Aún no hay personas inscritas.</span>
    </div>
  </section>

  <!-- ===================== EN VIVO ===================== -->
  <section class="card" id="panelVivo" aria-labelledby="hVivo">
    <h2 id="hVivo">3 · Línea de tiempo</h2>
    <ol id="entries" aria-live="off">
      <li class="hint" id="entriesEmpty">Aún no hay fragmentos.</li>
    </ol>
    <div class="row no-print">
      <button id="btnFuse" class="sec">🧠 Fusionar sesión</button>
      <button id="btnSpeak" class="sec">🔊 Leer resumen</button>
      <button id="btnClear" class="danger">🗑️ Limpiar</button>
    </div>
  </section>

  <!-- ===================== RESUMEN ===================== -->
  <section class="card" id="panelResumen" aria-labelledby="hResumen">
    <h2 id="hResumen">4 · Resumen y exportación</h2>
    <div id="summary" tabindex="0" aria-label="Resumen de la sesión"></div>
    <div class="row no-print" style="margin-top:.6rem">
      <button id="btnMd" class="sec small">⬇️ Markdown</button>
      <button id="btnJson" class="sec small">⬇️ JSON</button>
      <button id="btnTxt" class="sec small">⬇️ Texto</button>
      <button id="btnCopy" class="sec small">📋 Copiar</button>
      <button id="btnPrint" class="sec small">🖨️ Imprimir</button>
    </div>
  </section>
</main>

<div id="livePolite" class="sr-only" aria-live="polite"></div>
<div id="liveAssertive" class="sr-only" role="alert"></div>

<!-- Chat flotante -->
<div id="floatOverlay"></div>
<div id="floatChat">
  <div class="fc-header">
    <strong>🌱 Subtítulos</strong>
    <span style="display:flex;gap:.3rem">
      <button class="small sec" id="btnPip" hidden data-desc="Saca los subtítulos a una ventana siempre visible, encima de las diapositivas u otras apps">⧉ Sacar</button>
      <button class="small sec" id="btnCloseFloat" aria-label="Cerrar subtítulos flotantes">✕</button>
    </span>
  </div>
  <div class="fc-body" id="floatEntries"></div>
  <div class="fc-footer">
    <button class="small sec" id="btnFloatFuse">🧠 Fusionar</button>
    <button class="small danger" id="btnFloatClear">🗑️ Limpiar</button>
  </div>
</div>

<dialog id="dlgShare" aria-labelledby="dlgShareTitle">
  <div class="sh-head">
    <h2 id="dlgShareTitle">📲 Compartir la clase</h2>
    <button class="sec small" id="shClose" aria-label="Cerrar">✕</button>
  </div>
  <div class="sh-live" id="shLive" role="status"></div>
  <div class="sh-tabs" role="tablist" aria-label="Cómo compartir">
    <button role="tab" id="tabLan" aria-controls="shLan" aria-selected="true" data-tab="lan"><span class="ti" aria-hidden="true">🏫</span><span class="tl">Wifi del centro</span></button>
    <button role="tab" id="tabHot" aria-controls="shHot" aria-selected="false" tabindex="-1" data-tab="hot"><span class="ti" aria-hidden="true">📶</span><span class="tl">Wifi del PC</span></button>
    <button role="tab" id="tabNet" aria-controls="shNet" aria-selected="false" tabindex="-1" data-tab="net"><span class="ti" aria-hidden="true">🌍</span><span class="tl">Internet</span></button>
    <button role="tab" id="tabBle" aria-controls="shBle" aria-selected="false" tabindex="-1" data-tab="ble"><span class="ti" aria-hidden="true">📡</span><span class="tl">Bluetooth</span></button>
    <button role="tab" id="tabArc" aria-controls="shArc" aria-selected="false" tabindex="-1" data-tab="arc"><span class="ti" aria-hidden="true">📚</span><span class="tl">Archivo</span></button>
  </div>
  <section class="sh-pane" id="shLan" role="tabpanel" aria-labelledby="tabLan">
    <p class="hint">Los móviles conectados a la misma wifi que este PC escanean el código y ven los subtítulos.</p>
    <div class="sh-body" id="shLanBody"></div>
  </section>
  <section class="sh-pane" id="shHot" role="tabpanel" aria-labelledby="tabHot" hidden>
    <ol class="sh-steps">
      <li>Activa la <b>Zona con cobertura inalámbrica móvil</b> de Windows
        (<a href="ms-settings:network-mobilehotspot">abrir ajustes</a>). Copia aquí su nombre y contraseña.</li>
      <li>Los alumnos escanean el <b>código 1</b> para unirse a esa wifi y el <b>código 2</b> para abrir los subtítulos.</li>
    </ol>
    <div class="sh-wifi">
      <label>Nombre de la red <input id="shSsid" maxlength="32" autocomplete="off" placeholder="p. ej. AULA-PC"></label>
      <label>Contraseña <input id="shPass" type="password" maxlength="63" autocomplete="off"></label>
      <label class="hint"><input type="checkbox" id="shRemember" checked> Recordar en este equipo</label>
    </div>
    <div class="sh-body" id="shHotBody"></div>
  </section>
  <section class="sh-pane" id="shNet" role="tabpanel" aria-labelledby="tabNet" hidden>
    <p class="hint">Un túnel gratuito de Cloudflare da a este PC una dirección <b>https</b> temporal: los alumnos pueden seguir la clase desde casa.
      Solo se ven los subtítulos y hace falta el PIN. Ciérralo al terminar.</p>
    <div class="sh-body" id="shNetBody"></div>
  </section>
  <section class="sh-pane" id="shBle" role="tabpanel" aria-labelledby="tabBle" hidden>
    <p class="hint">Sin wifi ni datos: el PC emite los subtítulos por <b>Bluetooth</b> (unos 10 m, varios móviles a la vez).
      Los alumnos usan Chrome en Android con la página del receptor, que queda guardada para abrirse sin conexión. En iPhone no funciona.</p>
    <div class="sh-body" id="shBleBody"></div>
  </section>
  <section class="sh-pane" id="shArc" role="tabpanel" aria-labelledby="tabArc" hidden>
    <p class="hint">Una web para repasar después: temas, resumen, conceptos y los juegos de estudio. Se publica gratis en
      <b>GitHub Pages</b> y funciona sin conexión. Ojo: un repositorio gratuito es <b>público</b>.</p>
    <div id="shArcBody"></div>
    <div id="shArcStatus" role="status" aria-live="polite"></div>
  </section>
</dialog>
<dialog id="dlgHelp" aria-labelledby="dlgHelpTitle">
  <h2 id="dlgHelpTitle" style="margin-top:0;font-size:1rem">Atajos de teclado y comandos de voz</h2>
  <h3 style="font-size:.85rem;margin:.6rem 0 .3rem">Teclado</h3>
  <div class="kmap">
    <kbd>I</kbd><span>Iniciar / detener sesión</span>
    <kbd>Espacio</kbd><span>Pausar / reanudar</span>
    <kbd>F</kbd><span>Capturar pizarra</span>
    <kbd>X</kbd><span>Fusionar sesión</span>
    <kbd>+</kbd> / <kbd>−</kbd><span>Tamaño del texto</span>
    <kbd>?</kbd><span>Mostrar / ocultar esta ayuda</span>
  </div>
  <h3 style="font-size:.85rem;margin:.8rem 0 .3rem">Voz (Chrome/Edge)</h3>
  <p class="hint" style="margin:0">«iniciar», «parar», «pausa», «reanudar», «foto», «fusionar», «limpiar», «leer», «silenciar», «más grande», «modo claro», «modo oscuro», «siguiente modo», «estado», «exportar», «ayuda».</p>
  <form method="dialog" class="row" style="margin-top:.9rem;justify-content:flex-end">
    <button class="small">Cerrar</button>
  </form>
</dialog>

<script>
"use strict";
const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const now = () => new Date().toLocaleTimeString("es-ES", {hour:"2-digit",minute:"2-digit",second:"2-digit"});
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function announce(msg, assertive=false){
  const el = $(assertive ? "liveAssertive" : "livePolite");
  el.textContent = ""; requestAnimationFrame(() => { el.textContent = msg; });
}
function setStatus(msg, type=""){
  const st = $("status");
  st.textContent = msg;
  st.className = "status " + type;
  void st.offsetWidth; st.classList.add("flash");      // destello suave en cada aviso nuevo
}
async function apiError(r){
  try {
    const d = await r.json();
    return d.detail || r.statusText || ("HTTP " + r.status);
  } catch(e) {
    return r.statusText || ("HTTP " + r.status);
  }
}

const state = {
  flavor: localStorage.getItem("aula.flavor") || "academico",
  flavors: [], speakers: [], diarAvailable: false,
  entries: [], summaryText: "",
  session: { active:false, paused:false, cycle:0, recorder:null, frameTimer:null },
  voice: { enabled:false, rec:null }, ttsEnabled:false,
  fontSize: parseInt(localStorage.getItem("aula.font") || "16", 10),
  modes: {
    transparent: false,
    float: false,
    largeIcons: false,
    describe: false,
  },
  sessionId: localStorage.getItem("aula.session.id") || ("sess_" + Date.now()),
};

/* ---------- Tema y tipografía ---------- */
function setTheme(t){
  document.body.dataset.theme = t;
  localStorage.setItem("aula.theme", t);
  document.querySelectorAll("[data-set-theme]").forEach(b =>
    b.setAttribute("aria-pressed", String(b.dataset.setTheme === t)));
}
document.querySelectorAll("[data-set-theme]").forEach(b =>
  b.addEventListener("click", (ev) => themeTransition(b.dataset.setTheme, ev)));
// Cambio de tema con un círculo que se expande desde el botón (View Transitions; si no hay soporte, cambio directo)
function themeTransition(t, ev){
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!document.startViewTransition || reduce || t === document.body.dataset.theme) return setTheme(t);
  const r = ev && ev.currentTarget ? ev.currentTarget.getBoundingClientRect() : null;
  const root = document.documentElement;
  root.style.setProperty("--vt-x", r ? (r.left + r.width / 2) + "px" : "50%");
  root.style.setProperty("--vt-y", r ? (r.top + r.height / 2) + "px" : "0px");
  root.classList.add("vt-theme");
  const vt = document.startViewTransition(() => setTheme(t)); vt.ready.catch(() => {});
  vt.finished.catch(() => {}).finally(() => root.classList.remove("vt-theme"));
}
function applyFont(){
  // Escalar tanto el tamaño base (rem) como la variable que usa body.
  document.documentElement.style.fontSize = state.fontSize + "px";
  document.documentElement.style.setProperty("--font-size", state.fontSize + "px");
  localStorage.setItem("aula.font", String(state.fontSize));
}
$("fontPlus").onclick = () => { state.fontSize = Math.min(32, state.fontSize + 2); applyFont(); };
$("fontMinus").onclick = () => { state.fontSize = Math.max(12, state.fontSize - 2); applyFont(); };
setTheme(localStorage.getItem("aula.theme") || "dark");
applyFont();

/* ---------- Flavors ---------- */
async function loadFlavors(){
  const r = await fetch("/flavors"); const d = await r.json();
  state.flavors = d.flavors; renderFlavors();
}
function renderFlavors(){
  const bar = $("flavorBar");
  bar.querySelectorAll(".flavor-btn").forEach(b => b.remove());
  state.flavors.forEach(f => {
    const b = document.createElement("button");
    b.className = "flavor-btn"; b.setAttribute("role","radio");
    b.setAttribute("aria-checked", String(f.id === state.flavor));
    b.tabIndex = f.id === state.flavor ? 0 : -1;   // roving tabindex
    b.textContent = `${f.icon} ${f.name}`;
    b.title = f.description;
    b.onclick = () => setFlavor(f.id);
    bar.appendChild(b);
  });
  applyFlavor();
}
function syncFlavors(){
  // Actualiza el estado sin recrear los botones (conserva el foco al navegar
  // con las flechas, patron WAI-ARIA de radiogroup).
  [...$("flavorBar").querySelectorAll(".flavor-btn")].forEach((b, i) => {
    const f = state.flavors[i];
    const on = !!f && f.id === state.flavor;
    b.setAttribute("aria-checked", String(on));
    b.tabIndex = on ? 0 : -1;
  });
  applyFlavor();
}
$("flavorBar").addEventListener("keydown", (e) => {
  const btns = [...$("flavorBar").querySelectorAll(".flavor-btn")];
  const i = btns.indexOf(document.activeElement);
  if (i < 0) return;
  let j = null;
  if (e.key === "ArrowRight" || e.key === "ArrowDown") j = (i + 1) % btns.length;
  else if (e.key === "ArrowLeft" || e.key === "ArrowUp") j = (i - 1 + btns.length) % btns.length;
  else if (e.key === "Home") j = 0;
  else if (e.key === "End") j = btns.length - 1;
  if (j === null) return;
  e.preventDefault();
  btns[j].focus();
  btns[j].click();   // en un radiogroup la seleccion sigue al foco
});
function setFlavor(id){
  if (!state.flavors.some(f => f.id === id)) return;
  if (id !== state.flavor) morphLayout(() => doSetFlavor(id)); else doSetFlavor(id);
}
function doSetFlavor(id){
  state.flavor = id; localStorage.setItem("aula.flavor", id);
  const f = state.flavors.find(x => x.id === id);
  state.ttsEnabled = f.default_tts; $("chkAutoTTS").checked = f.default_tts;
  // RF-06: cada modo define su tamaño de texto base.
  const size = parseInt(f.font_size, 10);
  if (size){ state.fontSize = size; applyFont(); }
  syncFlavors();
  setStatus(`Modo: ${f.icon} ${f.name}.`, "ok"); announce(`Modo ${f.name} activado`);
}
const LAYOUTS = {
  academico:   {focus: "panelResumen", hint: "📐 El resumen como apuntes, en grande"},
  companero:   {focus: "panelVivo",    hint: "📐 La clase como una conversación"},
  descriptivo: {focus: "panelSesion",  hint: "📐 Captar la pizarra y escuchar, a mano"},
  visual:      {focus: "panelVivo",    hint: "📐 Subtítulos grandes arriba"},
  resumen:     {focus: "panelResumen", hint: "📐 Solo lo esencial: lectura limpia"},
};
function applyFlavor(){
  const f = state.flavors.find(x => x.id === state.flavor); if (!f) return;
  document.documentElement.style.setProperty("--accent", f.accent);
  document.body.dataset.flavor = f.id;
  const L = LAYOUTS[f.id] || {};
  $("layoutHint").textContent = L.hint || ""; $("layoutHint").hidden = !L.hint;
  document.querySelectorAll("main > section.card").forEach(c => {
    const on = c.id === L.focus;
    c.classList.toggle("focus", on);
    let b = c.querySelector(":scope > h2 > .focus-badge");
    if (on && !b){ b = document.createElement("span"); b.className = "focus-badge"; b.textContent = "en foco"; b.setAttribute("aria-hidden", "true"); c.querySelector("h2").appendChild(b); }
    else if (!on && b) b.remove();
  });
}
// Cambia de modo animando la recolocación de los paneles (View Transitions; sin soporte o con movimiento reducido, directo)
function morphLayout(fn){
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!document.startViewTransition || reduce || document.body.dataset.free === "true" || document.body.dataset.theme === "contrast") return fn();
  const root = document.documentElement; root.classList.add("vt-layout");
  const t = document.startViewTransition(fn);
  t.ready.catch(() => {});   // saltada por otra transición: no es un error
  t.finished.catch(() => {}).finally(() => root.classList.remove("vt-layout"));
}

/* ---------- Modos especiales ---------- */
const pendingLogs = [];
function logSession(event, data){
  const p = fetch("/session/log", {method:"POST", headers:{"Content-Type":"application/json"},
    body: JSON.stringify({session_id: state.sessionId, event, data})})
    .catch(() => {});
  pendingLogs.push(p);
  p.finally(() => { const i = pendingLogs.indexOf(p); if (i >= 0) pendingLogs.splice(i, 1); });
  return p;
}

/* Modo transparente: la interfaz se vuelve cristal y detrás se ve el aula en directo (cámara).
   La pestaña lateral ajusta la opacidad, deja ver el aula entera mientras se mantiene pulsado y cambia de cámara. */
const see = { stream: null, devices: [], idx: 0 };
async function startSeeCam(){
  stopSeeCam();
  try {
    const dev = see.devices[see.idx];
    const video = dev ? {deviceId: {exact: dev.deviceId}} : {facingMode: "environment", width: {ideal: 1920}};
    see.stream = await navigator.mediaDevices.getUserMedia({video});
    const v = $("seeVideo"); v.srcObject = see.stream; v.style.objectFit = "cover"; await v.play();
    $("seeNoCam").hidden = true; v.hidden = false;
    if (!see.devices.length){
      see.devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "videoinput");
    }
  } catch(e){
    $("seeNoCam").hidden = false; $("seeVideo").hidden = true;
    setStatus("Modo transparente sin cámara: " + (e.message || "permiso denegado") + ".", "warn");
  }
}
function stopSeeCam(){
  if (see.stream){ see.stream.getTracks().forEach(t => t.stop()); see.stream = null; }
  $("seeVideo").srcObject = null;
}
function setGlass(v){
  v = Math.min(.95, Math.max(.15, Number(v) || .6));
  document.body.style.setProperty("--glass", String(v));
  $("glassRange").value = v; localStorage.setItem("aula.glass", String(v));
}
function toggleTransparent(){
  state.modes.transparent = !state.modes.transparent;
  document.body.dataset.transparent = String(state.modes.transparent);
  $("btnTransparent").setAttribute("aria-pressed", String(state.modes.transparent));
  if (state.modes.transparent){ setGlass(localStorage.getItem("aula.glass") || .6); startSeeCam();
    if (localStorage.getItem("aula.free") === "1") setFree(true, false); }
  else { stopSeeCam(); $("glassTab").classList.remove("open"); document.body.dataset.peek = "false";
    if (document.body.dataset.free === "true") setFree(false, false); }
  const msg = state.modes.transparent ? "Modo transparente activado" : "Modo transparente desactivado";
  setStatus(msg, "ok"); announce(msg); logSession("transparent", msg);
}
$("glassHandle").onclick = () => {
  const open = $("glassTab").classList.toggle("open");
  $("glassHandle").setAttribute("aria-expanded", String(open));
  if (open) $("glassRange").focus();
};
$("glassRange").oninput = (e) => setGlass(e.target.value);
const peek = (on) => { document.body.dataset.peek = String(on); };
$("glassPeek").addEventListener("pointerdown", () => peek(true));
["pointerup", "pointerleave", "pointercancel"].forEach(ev => $("glassPeek").addEventListener(ev, () => peek(false)));
$("glassPeek").addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter"){ e.preventDefault(); peek(true); } });
$("glassPeek").addEventListener("keyup", () => peek(false));
$("glassCam").onclick = () => { if (see.screen){ see.screen = false; } else if (see.devices.length > 1){ see.idx = (see.idx + 1) % see.devices.length; } startSeeCam(); };
// Fondo = otra pestaña o ventana compartida (getDisplayMedia): «una pestaña que se ve a través de la interfaz»
if (navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia){
  $("glassScreen").onclick = async () => {
    try {
      const st = await navigator.mediaDevices.getDisplayMedia({video: true, audio: false});
      stopSeeCam(); see.stream = st; see.screen = true;
      const v = $("seeVideo"); v.srcObject = st; v.style.objectFit = "contain"; await v.play();
      v.hidden = false; $("seeNoCam").hidden = true;
      st.getVideoTracks()[0].addEventListener("ended", () => { if (see.stream === st && state.modes.transparent){ see.screen = false; startSeeCam(); } });
      setStatus("Viendo otra pestaña o ventana a través de la interfaz.", "ok");
    } catch(e){ if (e.name !== "NotAllowedError") setStatus("No se pudo compartir: " + e.message, "warn"); }
  };
} else $("glassScreen").hidden = true;
$("glassExit").onclick = toggleTransparent;

/* Paneles libres: con el modo transparente se pueden colocar junto a la pizarra. Se arrastran por el título
   (o con el foco en el título: flechas mueven, Mayús+flechas cambian el tamaño) y la disposición se recuerda. */
const FREE_KEY = "aula.freeLayout";
const freeCards = () => [...document.querySelectorAll("main > section.card")];
function saveFree(){
  if (document.body.dataset.free !== "true") return;
  const o = {};
  freeCards().forEach(c => { o[c.id] = {x: c.offsetLeft, y: c.offsetTop, w: c.offsetWidth, h: c.offsetHeight}; });
  localStorage.setItem(FREE_KEY, JSON.stringify(o));
}
function setFree(on, remember = true){
  if (remember) localStorage.setItem("aula.free", on ? "1" : "0");
  $("glassFree").checked = on; $("glassReset").hidden = !on;
  if (on){
    let saved = {}; try { saved = JSON.parse(localStorage.getItem(FREE_KEY) || "{}"); } catch(e){}
    const rects = freeCards().map(c => c.getBoundingClientRect());   // medir antes de sacarlos de la rejilla
    document.body.dataset.free = "true";
    freeCards().forEach((c, i) => {
      let s = saved[c.id], r = rects[i];
      // Sin disposición guardada y fuera de la pantalla (ventanas estrechas): en cascada, siempre visibles
      if (!s && (r.top > innerHeight - 120 || r.left > innerWidth - 120)){
        const w = Math.min(420, innerWidth * .45);
        s = {x: innerWidth - w - 60 - i * 28, y: 150 + i * 44, w, h: Math.min(360, innerHeight * .5)};
      }
      const w = Math.min(innerWidth * .96, s ? s.w : r.width), h = Math.min(innerHeight * .9, s ? s.h : Math.min(r.height, innerHeight * .7));
      const x = Math.min(innerWidth - 80, Math.max(0, s ? s.x : r.left)), y = Math.min(innerHeight - 60, Math.max(0, s ? s.y : r.top));
      Object.assign(c.style, {left: x + "px", top: y + "px", width: w + "px", height: h + "px"});
      const h2 = c.querySelector("h2"); h2.tabIndex = 0;
      h2.setAttribute("aria-description", "Flechas para mover, Mayúsculas más flechas para cambiar el tamaño");
    });
    saveFree();
  } else {
    document.body.dataset.free = "false";
    freeCards().forEach(c => {
      ["left", "top", "width", "height"].forEach(p => c.style[p] = "");
      const h2 = c.querySelector("h2"); h2.removeAttribute("tabindex"); h2.removeAttribute("aria-description");
    });
  }
}
$("glassFree").onchange = (e) => {
  setFree(e.target.checked);
  const msg = e.target.checked ? "Paneles libres: arrástralos por el título" : "Paneles en su sitio";
  setStatus(msg, "ok"); announce(msg);
};
$("glassReset").onclick = () => { localStorage.removeItem(FREE_KEY); setFree(false); requestAnimationFrame(() => setFree(true)); };
(function freeDrag(){
  let d = null;
  const front = (c) => freeCards().forEach(x => x.classList.toggle("front", x === c));
  document.addEventListener("pointerdown", (e) => {
    if (document.body.dataset.free !== "true") return;
    const c = e.target.closest("main > section.card"); if (!c) return;
    front(c);
    const h2 = e.target.closest("main > section.card > h2"); if (!h2 || e.button !== 0) return;
    e.preventDefault();
    d = {c, dx: e.clientX - c.offsetLeft, dy: e.clientY - c.offsetTop};
    c.classList.add("dragging"); h2.setPointerCapture(e.pointerId);
  });
  document.addEventListener("pointermove", (e) => {
    if (!d) return;
    d.c.style.left = Math.min(innerWidth - 80, Math.max(-d.c.offsetWidth + 120, e.clientX - d.dx)) + "px";
    d.c.style.top = Math.min(innerHeight - 40, Math.max(0, e.clientY - d.dy)) + "px";
  });
  document.addEventListener("pointerup", () => {          // fin de arrastre o de redimensionar por la esquina
    if (d){ d.c.classList.remove("dragging"); d = null; }
    saveFree();
  });
  document.addEventListener("keydown", (e) => {
    if (document.body.dataset.free !== "true") return;
    const h2 = e.target.closest && e.target.closest("main > section.card > h2"); if (!h2) return;
    const dir = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[e.key]; if (!dir) return;
    e.preventDefault(); e.stopPropagation();
    const c = h2.parentElement, step = 20;
    if (e.shiftKey){ c.style.width = Math.max(240, c.offsetWidth + dir[0] * step) + "px"; c.style.height = Math.max(120, c.offsetHeight + dir[1] * step) + "px"; }
    else { c.style.left = (c.offsetLeft + dir[0] * step) + "px"; c.style.top = Math.max(0, c.offsetTop + dir[1] * step) + "px"; }
    saveFree();
  });
  let t = null;   // al redimensionar con la esquina, guardar al terminar
  if (window.ResizeObserver){
    const ro = new ResizeObserver(() => { clearTimeout(t); t = setTimeout(saveFree, 300); });
    freeCards().forEach(c => ro.observe(c));
  }
})();

function toggleFloat(){
  state.modes.float = !state.modes.float;
  $("floatChat").classList.toggle("active", state.modes.float);
  $("floatOverlay").classList.toggle("active", state.modes.float);
  $("btnFloat").setAttribute("aria-pressed", String(state.modes.float));
  const msg = state.modes.float ? "Chat flotante activado" : "Chat flotante desactivado";
  setStatus(msg, "ok"); announce(msg); logSession("float", msg);
  if (state.modes.float) syncFloatEntries();
}

function syncFloatEntries(){
  const box = $("floatEntries"); box.innerHTML = "";
  state.entries.slice(-20).forEach(e => {
    const div = document.createElement("div"); div.className = "fc-entry";
    const icon = e.kind === "audio" ? "🎤" : e.kind === "visual" ? "📷" : "🧠";
    div.textContent = `${icon} ${e.ts}: ${(e.text || "").substring(0,120)}`;
    box.appendChild(div);
  });
  box.scrollTop = box.scrollHeight;
}

function toggleLargeIcons(){
  state.modes.largeIcons = !state.modes.largeIcons;
  document.body.dataset.largeicons = String(state.modes.largeIcons);
  $("btnLargeIcons").setAttribute("aria-pressed", String(state.modes.largeIcons));
  const msg = state.modes.largeIcons ? "Iconos grandes activados" : "Iconos grandes desactivados";
  setStatus(msg, "ok"); announce(msg); logSession("largeicons", msg);
}

function toggleDescribe(){
  state.modes.describe = !state.modes.describe;
  document.body.dataset.describe = String(state.modes.describe);
  $("btnDescribe").setAttribute("aria-pressed", String(state.modes.describe));
  // Agregar data-desc a todos los botones
  document.querySelectorAll("button").forEach(btn => {
    if (!btn.hasAttribute("data-desc") && btn.textContent.trim()) {
      btn.setAttribute("data-desc", btn.textContent.trim());
    }
  });
  const msg = state.modes.describe ? "Asistente descriptivo activado" : "Asistente descriptivo desactivado";
  setStatus(msg, "ok"); announce(msg); logSession("describe", msg);
}

async function endClass(){
  if (!confirm("¿Finalizar la clase? Se guardará el log de la sesión.")) return;
  stopSession();
  try {
    // Registrar el cierre ANTES de pedir el volcado y esperar a que lleguen
    // todas las entradas pendientes (evita logs incompletos).
    await logSession("endclass", "Clase finalizada");
    await Promise.allSettled(pendingLogs.slice());
    const fd = new FormData(); fd.append("session_id", state.sessionId);
    const r = await fetch("/endclass", {method:"POST", body:fd});
    if (!r.ok) throw new Error(await apiError(r));
    const d = await r.json();
    setStatus(`Clase finalizada. Log guardado: ${d.entries} entradas.`, "ok");
    newSessionId();          // la próxima clase será una sesión nueva (los fragmentos siguen a la vista hasta iniciar)
    try { localStorage.setItem("aula.session.ended", "1"); } catch(e){}
    announce("Clase finalizada, log guardado");
    // Zona de estudio (spec 007): convertir la clase en conceptos para los juegos (local; Groq si está activado)
    fetch("/assistant/study/concepts/auto", {method:"POST"}).then(x => x.ok ? x.json() : null).then(c => {
      if (!c) return;
      const n = (c.local ? c.local.added : 0) + (c.groq && c.groq.added ? c.groq.added : 0);
      if (n) setStatus(`Clase finalizada. Log guardado: ${d.entries} entradas · 🌱 ${n} ${n === 1 ? "concepto nuevo" : "conceptos nuevos"} para tus juegos.`, "ok");
    }).catch(() => {});
  } catch(e){
    setStatus("Error al guardar log: " + e.message, "err");
  }
}

/* ---------- Eventos de modos especiales ---------- */
$("btnTransparent").onclick = toggleTransparent;
$("btnFloat").onclick = toggleFloat;
$("btnLargeIcons").onclick = toggleLargeIcons;
$("btnDescribe").onclick = toggleDescribe;
$("btnEndClass").onclick = endClass;
$("btnCloseFloat").onclick = toggleFloat;
$("btnFloatFuse").onclick = () => { fuse(); setTimeout(syncFloatEntries, 1000); };
$("btnFloatClear").onclick = () => { clearSession(); syncFloatEntries(); };

/* Subtítulos flotantes: se arrastran por la cabecera y, en Chrome/Edge, se pueden «sacar» a una ventana
   siempre visible (Document Picture-in-Picture) para leerlos encima de las diapositivas u otra app. */
(function floatExtras(){
  const fc = $("floatChat"), head = fc.querySelector(".fc-header");
  let drag = null;
  head.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button") || document.body.classList.contains("pip")) return;
    const r = fc.getBoundingClientRect(); drag = {dx: e.clientX - r.left, dy: e.clientY - r.top};
    head.setPointerCapture(e.pointerId);
  });
  head.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const x = Math.min(innerWidth - 80, Math.max(0, e.clientX - drag.dx)), y = Math.min(innerHeight - 60, Math.max(0, e.clientY - drag.dy));
    fc.style.left = x + "px"; fc.style.top = y + "px"; fc.style.right = "auto";
  });
  head.addEventListener("pointerup", () => { drag = null; });
  if (!("documentPictureInPicture" in window)) return;
  const pipBtn = $("btnPip"); pipBtn.hidden = false;
  pipBtn.onclick = async () => {
    if (window.__pipWin){ window.__pipWin.close(); return; }
    try {
      const w = await documentPictureInPicture.requestWindow({width: 380, height: 520});
      window.__pipWin = w;
      document.querySelectorAll("style").forEach(s => w.document.head.appendChild(s.cloneNode(true)));
      w.document.body.className = "pip"; w.document.body.dataset.theme = document.body.dataset.theme;
      w.document.documentElement.style.cssText = document.documentElement.style.cssText;
      const home = fc.parentNode, next = fc.nextSibling;
      w.document.body.appendChild(fc); pipBtn.textContent = "⧉ Volver";
      syncFloatEntries();
      w.addEventListener("pagehide", () => {
        home.insertBefore(fc, next); window.__pipWin = null; pipBtn.textContent = "⧉ Sacar";
      });
    } catch(e){ setStatus("No se pudo sacar la ventana: " + e.message, "warn"); }
  };
})();

/* Iconos grandes: el botón bajo el cursor (o con el foco) se amplía como en un dock, aparece su nombre
   y se dice en voz alta. Descriptivo: la misma burbuja explica para qué sirve. Mientras se graba la clase
   no se habla (la voz acabaría en la transcripción). */
(function iconAssist(){
  const tip = $("iconTip");
  let cur = null, timer = null, lastSaid = "", lastAt = 0;
  const SEL = "button, a.btn, [role=radio], summary";
  const clean = (t) => String(t || "").replace(/[\u{1F000}-\u{1FAFF}\u{2190}-\u{2BFF}\u{2300}-\u{23FF}\u{FE0F}\u{200D}⏵⏹⏸◐−✕⧉]/gu, "").replace(/\s+/g, " ").trim();
  const nameOf = (el) => clean(el.getAttribute("aria-label")) || clean(el.textContent) || clean(el.title) || "botón";
  const recording = () => state.session.active && !state.session.paused;
  function sayName(text){
    if (!window.speechSynthesis || recording() || window.__aulaAssistantSpeaking) return;
    if (text === lastSaid && Date.now() - lastAt < 2500) return;
    lastSaid = text; lastAt = Date.now();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = "es-ES"; u.rate = 1.15;
    const v = speechSynthesis.getVoices().find(v => /^es/i.test(v.lang)); if (v) u.voice = v;
    speechSynthesis.speak(u);
  }
  function place(el){
    const r = el.getBoundingClientRect();
    tip.style.left = Math.min(innerWidth - 120, Math.max(120, r.left + r.width / 2)) + "px";
    const above = r.top > 80;
    tip.style.top = (above ? r.top - tip.offsetHeight - 8 : r.bottom + tip.offsetHeight + 22) + "px";
  }
  function show(el){
    const big = state.modes.largeIcons, desc = state.modes.describe;
    if (!big && !desc) return;
    if (cur && cur !== el) hide();
    cur = el;
    const name = nameOf(el), d = el.dataset.desc && clean(el.dataset.desc) !== name ? el.dataset.desc : (el.title || "");
    tip.innerHTML = "";
    const b = document.createElement("span"); b.textContent = name; tip.appendChild(b);
    if (big && !recording() && window.speechSynthesis){ const s = document.createElement("span"); s.className = "spk"; s.textContent = "🔊"; tip.appendChild(s); }
    if (desc && d){ const s = document.createElement("small"); s.textContent = d; tip.appendChild(s); }
    tip.classList.add("on"); place(el);
    if (big){
      el.classList.add("mag");
      [el.previousElementSibling, el.nextElementSibling].forEach(n => n && n.matches && n.matches(SEL) && n.classList.add("mag-near"));
      clearTimeout(timer); timer = setTimeout(() => { if (cur === el) sayName(name); }, 280);
    }
  }
  function hide(){
    clearTimeout(timer); tip.classList.remove("on");
    document.querySelectorAll(".mag, .mag-near").forEach(n => n.classList.remove("mag", "mag-near"));
    cur = null;
  }
  document.addEventListener("pointerover", (e) => { const el = e.target.closest(SEL); if (el && el !== cur) show(el); else if (!el && cur) hide(); });
  document.addEventListener("focusin", (e) => { const el = e.target.closest(SEL); if (el && e.target.matches(":focus-visible")) show(el); });
  document.addEventListener("focusout", hide);
  document.addEventListener("scroll", () => { if (cur) place(cur); }, true);
  document.addEventListener("click", (e) => {                    // al pulsar, confirma en voz alta qué se ha pulsado
    const el = e.target.closest(SEL);
    if (el && state.modes.largeIcons) sayName(nameOf(el));      // no repite si acaba de decirlo al pasar por encima
  });
  window.__aulaIconAssist = { show, hide };
})();

/* Altura real de la barra superior (los paneles fijos se colocan justo debajo) */
(function appbarHeight(){
  const set = () => document.documentElement.style.setProperty("--appbar-h", ($("appbar").offsetHeight + 16) + "px");
  if (window.ResizeObserver) new ResizeObserver(set).observe($("appbar")); set();
})();
new MutationObserver(() => { const s = $("summary"); s.classList.remove("fresh"); void s.offsetWidth; s.classList.add("fresh"); })
  .observe($("summary"), {childList: true, characterData: true, subtree: true});

/* ---------- Personas ---------- */
async function loadSpeakers(){
  try {
    const d = await (await fetch("/speakers")).json();
    state.speakers = d.speakers; state.diarAvailable = d.diarization_available;
    $("thrRange").value = d.threshold; $("thrVal").textContent = Number(d.threshold).toFixed(2);
  } catch(e) { state.speakers = []; }
  renderSpeakers();
}
function initials(name){
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0]||"") + (p.length>1 ? p[p.length-1][0] : "")).toUpperCase();
}
function renderSpeakers(){
  const box = $("speakerList"); box.innerHTML = "";
  if (!state.speakers.length){
    box.innerHTML = '<span class="hint">Aún no hay personas inscritas.</span>'; return;
  }
  state.speakers.forEach(s => {
    const chip = document.createElement("span");
    chip.className = "speaker-chip"; chip.setAttribute("role","listitem");
    if (s.stale) chip.title = "Huella de una versión anterior: vuelve a inscribir la voz.";
    chip.innerHTML = `<span class="dot" style="background:${s.color}" aria-hidden="true"></span>
      <span>${s.icon || "🎤"} ${esc(s.name)}</span>${s.stale ? ' <span aria-label="huella obsoleta">⚠️</span>' : ''}`;
    const del = document.createElement("button");
    del.className = "small danger"; del.textContent = "✕";
    del.setAttribute("aria-label", "Eliminar a " + s.name);
    del.onclick = async () => {
      await fetch("/speakers/" + s.id, {method:"DELETE"});
      await loadSpeakers(); setStatus(`Voz de ${s.name} eliminada.`, "ok");
    };
    chip.appendChild(del); box.appendChild(chip);
  });
  if (state.speakers.some(s => s.stale)){
    const note = document.createElement("span");
    note.className = "hint";
    note.textContent = "Hay voces con huella antigua: bórralas (✕) y vuelve a inscribirlas para que la identificación funcione.";
    box.appendChild(note);
  }
}
$("btnEnroll").onclick = async () => {
  const name = $("spkName").value.trim();
  if (!name){ setStatus("Escribe el nombre de la persona primero.", "warn"); $("spkName").focus(); return; }
  $("btnEnroll").disabled = true;
  try {
    setStatus(`Inscribiendo a ${name}: grabando 6 s...`, "warn"); announce("Grabando muestra de voz");
    const blob = await recordFor(6000);
    const wav = await blobToWav(blob);
    const fd = new FormData();
    fd.append("name", name); fd.append("wav", wav, "voz.wav");
    const r = await fetch("/speakers/enroll", {method:"POST", body:fd});
    if (!r.ok) throw new Error(await apiError(r));
    $("spkName").value = "";
    await loadSpeakers();
    setStatus(`Voz de ${name} inscrita.`, "ok"); announce(`Voz de ${name} inscrita correctamente`);
  } catch(e){ setStatus("Error al inscribir: " + e.message, "err"); }
  finally { $("btnEnroll").disabled = false; }
};
let thrTimer = null;
$("thrRange").oninput = (e) => {
  $("thrVal").textContent = Number(e.target.value).toFixed(2);
  clearTimeout(thrTimer);
  thrTimer = setTimeout(() =>
    fetch("/settings", {method:"POST", headers:{"Content-Type":"application/json"},
      body: JSON.stringify({diar_threshold: parseFloat(e.target.value)})}), 400);
};

/* ---------- Audio ---------- */
function pickMime(){
  const cands = ["audio/webm;codecs=opus","audio/webm","audio/mp4",""];
  return cands.find(m => !m || (window.MediaRecorder && MediaRecorder.isTypeSupported(m))) || "";
}
/* ---------- Fuente: micrófono, pestaña/pantalla o las dos (spec 017) ---------- */
const scr = { stream: null, video: null, sig: null, prevSig: null, sent: 0, label: "" };
function sourceMode(){ return $("selSource").value; }
function screenAlive(){ return !!(scr.stream && scr.stream.getVideoTracks().some(t => t.readyState === "live")); }
function screenAudio(){ return screenAlive() ? scr.stream.getAudioTracks().filter(t => t.readyState === "live") : []; }
function paintSource(){
  const mode = sourceMode(), alive = screenAlive(), useScr = mode !== "mic";
  $("btnScreen").hidden = !useScr;
  $("screenHelp").hidden = !useScr || alive;
  $("btnScreen").textContent = alive ? "⏹ Dejar de compartir" : "🖥️ Elegir pestaña…";
  $("screenInfo").textContent = alive ? `🔴 Compartiendo ${scr.label}${screenAudio().length ? " con audio" : " · ⚠️ sin audio"}`
    : useScr ? "Se te pedirá al iniciar la sesión." : "";
  $("btnFrame").textContent = useScr ? "🖥️ Capturar pantalla" : "📷 Capturar pizarra";
  $("autoFrameLbl").textContent = useScr ? "Capturas de pantalla automáticas" : "Auto-pizarra";
  const ch = $("selFrameEvery").querySelector('option[value="change"]');
  ch.disabled = !useScr;
  if (!useScr && $("selFrameEvery").value === "change") $("selFrameEvery").value = "60";
}
async function pickScreen(){
  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) throw new Error("este navegador no permite compartir una pestaña o la pantalla");
  stopScreen(true);
  let st;
  try {
    st = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 5 },
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
      systemAudio: "include", selfBrowserSurface: "exclude", surfaceSwitching: "include", preferCurrentTab: false });
  } catch(e){
    if (e && e.name === "NotAllowedError") throw new Error("no se compartió ninguna pestaña ni pantalla");
    if (e && e.name === "InvalidStateError") throw new Error("el navegador exige un clic: pulsa «🖥️ Elegir pestaña…»");
    throw e;
  }
  scr.stream = st; scr.sig = scr.prevSig = null; scr.sent = 0;
  const vt = st.getVideoTracks()[0];
  // La etiqueta de la pista suele ser un identificador interno: se describe por el tipo de superficie compartida.
  const surf = vt && vt.getSettings ? vt.getSettings().displaySurface : "";
  scr.label = surf === "browser" ? "una pestaña" : surf === "window" ? "una ventana" : surf === "monitor" ? "la pantalla completa" : "la pantalla";
  const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.srcObject = st;
  try { await v.play(); } catch(e){}
  scr.video = v;
  if (vt) vt.addEventListener("ended", onScreenEnded);
  paintSource();
  if (!st.getAudioTracks().length){
    setStatus(sourceMode() === "both" ? "La pestaña se comparte sin audio: solo se transcribe el micrófono. Para el audio del vídeo, vuelve a elegir y marca «Compartir también el audio de la pestaña»."
      : "La pestaña se comparte sin audio: solo habrá capturas. Para transcribir, vuelve a elegir y marca «Compartir también el audio de la pestaña».", "warn");
  } else setStatus(`Compartiendo ${scr.label} con audio.`, "ok");
  announce("Pestaña compartida");
  return st;
}
function stopScreen(quiet){
  if (scr.stream){ scr.stream.getTracks().forEach(t => { t.onended = null; t.stop(); }); }
  scr.stream = null; scr.video = null; scr.sig = scr.prevSig = null;
  if (!quiet) paintSource();
}
function onScreenEnded(){
  if (!scr.stream) return;
  stopScreen();
  if (!state.session.active || sourceMode() === "mic") return;
  if (sourceMode() === "both"){ setStatus("Has dejado de compartir: la sesión sigue solo con el micrófono.", "warn"); announce("Has dejado de compartir la pantalla"); }
  else { state.session.endMsg = "Has dejado de compartir la pestaña: sesión detenida."; stopSession(); setStatus(state.session.endMsg, "warn"); }
}
// Devuelve el audio a grabar y cómo soltarlo. El de la pestaña no se cierra entre ciclos (se pediría permiso cada 10 s).
async function audioSource(){
  const mode = sourceMode(), tab = screenAudio();
  if (mode === "screen"){
    if (!tab.length) return null;                                        // pestaña sin audio: solo capturas
    return { stream: new MediaStream(tab), release: () => {} };
  }
  const mic = await navigator.mediaDevices.getUserMedia({audio:true});
  if (mode === "mic" || !tab.length) return { stream: mic, release: () => mic.getTracks().forEach(t => t.stop()) };
  const AC = window.AudioContext || window.webkitAudioContext, ctx = new AC(), dst = ctx.createMediaStreamDestination();
  ctx.createMediaStreamSource(mic).connect(dst);
  ctx.createMediaStreamSource(new MediaStream(tab)).connect(dst);
  return { stream: dst.stream, release: () => { mic.getTracks().forEach(t => t.stop()); ctx.close(); } };
}
async function recordFor(ms){
  const src = await audioSource();
  if (!src) return null;
  return new Promise((resolve, reject) => {
    try {
      const rec = new MediaRecorder(src.stream, pickMime() ? {mimeType:pickMime()} : undefined);
      state.session.recorder = rec;
      const chunks = [];
      rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      rec.onstop = () => { src.release();
        resolve(new Blob(chunks, {type: rec.mimeType || "audio/webm"})); };
      rec.onerror = (e) => { src.release(); reject(e.error || new Error(sourceMode() === "screen" ? "audio de la pestaña" : "micrófono")); };
      rec.start(); setTimeout(() => { if (rec.state === "recording") rec.stop(); }, ms);
    } catch(e){ src.release(); reject(e); }
  });
}
async function blobToWav(blob){
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  try {
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    const ch = buf.getChannelData(0), n = ch.length;
    const ab = new ArrayBuffer(44 + n*2), v = new DataView(ab);
    const wstr = (o,s) => { for (let i=0;i<s.length;i++) v.setUint8(o+i, s.charCodeAt(i)); };
    wstr(0,"RIFF"); v.setUint32(4, 36 + n*2, true); wstr(8,"WAVE"); wstr(12,"fmt ");
    v.setUint32(16,16,true); v.setUint16(20,1,true); v.setUint16(22,1,true);
    v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate*2, true);
    v.setUint16(32,2,true); v.setUint16(34,16,true); wstr(36,"data"); v.setUint32(40, n*2, true);
    const out = new Int16Array(ab, 44);
    for (let i=0;i<n;i++){ const s = Math.max(-1, Math.min(1, ch[i]));
      out[i] = s < 0 ? s*0x8000 : s*0x7FFF; }
    return new Blob([ab], {type:"audio/wav"});
  } finally { ctx.close(); }
}
async function sendAudio(blob){
  const fd = new FormData();
  fd.append("audio", blob, "audio.webm");
  let speaker = null;
  // spec 050: el WAV va siempre (sirve al detector de silencio y, si Groq y Whisper fallan, a Vosk);
  // «diarizar» dice si además se averigua quién habla.
  try { fd.append("pcm", await blobToWav(blob), "audio.wav"); } catch(e){}
  const diariza = $("chkDiarize").checked && state.diarAvailable;
  fd.append("diarizar", diariza ? "1" : "0");
  if (diariza) fd.append("sesion", String(state.sessionId || "actual").slice(0, 80));   // spec 049: voces de esta clase
  const r = await fetch("/transcribe", {method:"POST", body:fd});
  if (!r.ok) throw new Error(await apiError(r));
  const d = await r.json();
  if (!d.text || !d.text.trim()){
    setStatus(d.skipped ? "Sin voz en este ciclo: omitido." : "Sin texto en este ciclo.", "warn");
    return;
  }
  // spec 049: si en el trozo hablaron varias personas, una entrada por turno (cada una con su hablante)
  const turnos = Array.isArray(d.turnos) ? d.turnos.filter(t => t && t.text && String(t.text).trim()) : [];
  if (turnos.length > 1) turnos.forEach(t => addEntry({kind:"audio", text:String(t.text).trim(), speaker:t.speaker || null}));
  else addEntry({kind:"audio", text:d.text, speaker:d.speaker});
  if (d.engine === "local") setStatus("Sin conexión con Groq: transcrito en este ordenador (respaldo local).", "warn");
  if (d.engine === "vosk") setStatus("Groq y Whisper no estaban: transcrito con Vosk en este ordenador (menos fino).", "warn");
}

/* ---------- Persistencia local (RF-07) ---------- */
function persistSession(){
  try {
    localStorage.setItem("aula.session.id", state.sessionId);
    localStorage.setItem("aula.session.entries",
      JSON.stringify(state.entries.slice(-200)));
    localStorage.setItem("aula.session.summary", state.summaryText || "");
  } catch(e){ /* cuota llena o modo privado: no es crítico */ }
  try { window.dispatchEvent(new Event("aula:entrada")); } catch(e){}   // spec 042: los móviles lo reciben ya
}
function restoreSession(){
  try {
    localStorage.setItem("aula.session.id", state.sessionId);
    const raw = localStorage.getItem("aula.session.entries");
    const arr = raw ? JSON.parse(raw) : null;
    if (Array.isArray(arr) && arr.length){
      state.entries = arr.slice(-200);
      const empty = $("entriesEmpty"); if (empty) empty.remove();
      state.entries.forEach(renderEntry);
    }
    const sum = localStorage.getItem("aula.session.summary");
    if (sum){ state.summaryText = sum; $("summary").textContent = sum; }
  } catch(e){ /* datos corruptos: se ignora el historial */ }
}

/* ---------- Entradas / línea de tiempo ---------- */
/* Identificador de sesión: antes se creaba una vez y se reutilizaba para siempre, así que clases de días
   distintos acababan en la misma «sesión» (Analytics medía semanas). Ahora se renueva tras «Fin de clase»,
   «Limpiar» o al iniciar si han pasado más de 3 h desde la última actividad. */
const SESSION_GAP_MS = 3 * 3600 * 1000;
function newSessionId(){
  state.sessionId = "sess_" + Date.now();
  try { localStorage.setItem("aula.session.id", state.sessionId); localStorage.removeItem("aula.session.last"); } catch(e){}
}
function touchSession(){ try { localStorage.setItem("aula.session.last", String(Date.now())); } catch(e){} }
/* "clear" = empezar de cero (tras «Fin de clase» o tras horas sin actividad), "id" = solo identificador nuevo
   (navegador con datos de antes de este cambio, o sin fragmentos), "" = seguir con la sesión de ahora */
function staleSession(){
  const last = +(localStorage.getItem("aula.session.last") || 0);
  if (localStorage.getItem("aula.session.ended") === "1") return "clear";
  if (last && Date.now() - last > SESSION_GAP_MS) return "clear";
  if (!last || !state.entries.length) return "id";
  return "";
}
function addEntry(e){
  touchSession();
  state.entries.push({...e, ts: now()});
  const empty = $("entriesEmpty"); if (empty) empty.remove();
  renderEntry(state.entries[state.entries.length-1]);
  const who = e.kind === "audio"
    ? (e.speaker ? `${e.speaker.name} (${Math.round(e.speaker.confidence*100)}%)` : "sin identificar")
    : "pizarra";
  announce(`Nuevo fragmento de ${who}.`);
  logSession("entry", `${who}: ${String(e.text || "").substring(0,8000)}`);  // texto íntegro (spec 004 R1)
  persistSession();
  if (state.modes.float) syncFloatEntries();
}
function renderEntry(e){
  const li = document.createElement("li");
  li.className = "entry" + (e.kind === "visual" ? " visual" : e.kind === "fusion" ? " fusion" : "");
  let avatarHtml, meta;
  if (e.kind === "audio"){
    const s = e.speaker;
    if (s){
      avatarHtml = `<span class="avatar" style="background:${s.color}" aria-hidden="true">${esc(initials(s.name))}</span>`;
      meta = `<span class="who">${s.icon || "🎤"} ${esc(s.name)}</span> · confianza ${Math.round(s.confidence*100)}%`;
    } else {
      avatarHtml = `<span class="avatar" style="background:#64748b" aria-hidden="true">?</span>`;
      meta = `<span class="who">🎤 Hablante sin identificar</span>`;
    }
  } else if (e.kind === "visual"){
    avatarHtml = `<span class="avatar" style="background:#f59e0b" aria-hidden="true">${e.src === "screen" ? "🖥️" : "📷"}</span>`;
    meta = `<span class="who">${e.src === "screen" ? "Pantalla" : "Pizarra"}</span>`;
  } else {
    avatarHtml = `<span class="avatar" style="background:#22c55e" aria-hidden="true">🧠</span>`;
    meta = `<span class="who">Fusión</span>`;
  }
  li.innerHTML = `${avatarHtml}<div><div class="meta">${e.ts} · ${meta}</div>
                  <div class="txt">${esc(e.text || "(vacío)")}</div></div>`;
  $("entries").appendChild(li);
  $("entries").scrollTop = $("entries").scrollHeight;
}

/* ---------- Sesión ---------- */
function updateSessButtons(){
  $("btnStart").disabled = state.session.active;
  $("btnStop").disabled = !state.session.active;
  $("btnPause").disabled = !state.session.active || state.session.paused;
  $("btnResume").disabled = !state.session.active || !state.session.paused;
  $("sessDot").classList.toggle("active", state.session.active && !state.session.paused);
  const rec = !state.session.active ? "off" : state.session.paused ? "pause" : "on";
  document.body.dataset.rec = rec;
  $("recText").textContent = rec === "on" ? "Grabando" : rec === "pause" ? "En pausa" : "Listo";
}
function syncAutoFrame(){
  if (state.session.frameTimer){
    clearInterval(state.session.frameTimer);
    state.session.frameTimer = null;
  }
  if (state.session.active && $("chkAutoFrame").checked){
    const every = $("selFrameEvery").value;
    if (every === "change" && sourceMode() !== "mic"){
      // Mira la pantalla cada 4 s (en local, sin enviar nada) y solo manda una captura cuando la imagen
      // cambió y se ha quedado quieta (una diapositiva nueva), o cada 2 min si el vídeo no para de moverse.
      state.session.frameTimer = setInterval(() => {
        if (state.session.active && !state.session.paused && screenAlive()) watchScreen();
      }, 4000);
    } else {
      const ms = (parseInt(every, 10) || 60) * 1000;
      state.session.frameTimer = setInterval(() => {
        if (state.session.active && !state.session.paused) captureFrame(true, true);
      }, ms);
    }
  }
}
// spec 041: mientras arranca (decir, elegir pestaña…) otra llamada no puede abrir una segunda grabación encima
async function startSession(){
  if (state.session.active || startSession.arrancando) return;
  startSession.arrancando = true;
  try { await startSession0(); } finally { startSession.arrancando = false; }
}
async function startSession0(){
  if (state.session.active) return;
  const stale = staleSession();
  if (stale === "clear" && state.entries.length){
    state.entries = []; state.summaryText = "";
    $("entries").innerHTML = '<li class="hint" id="entriesEmpty">Aún no hay fragmentos.</li>'; $("summary").textContent = "";
  }
  if (stale){ newSessionId(); localStorage.removeItem("aula.session.ended"); touchSession(); persistSession(); }
  if (sourceMode() !== "mic" && !screenAlive()){
    try { await pickScreen(); }
    catch(e){
      if (sourceMode() === "screen"){ setStatus("No se inició la sesión: " + e.message + ".", "err"); return; }
      setStatus("Sin pestaña compartida (" + e.message + "): la sesión empieza solo con el micrófono.", "warn");
    }
  }
  state.session.active = true; state.session.paused = false; state.session.cycle = 0;
  updateSessButtons(); setStatus("Sesión iniciada.", "warn"); announce("Sesión iniciada");
  syncAutoFrame();
  runCycle();
}
async function runCycle(){
  while (state.session.active){
    if (state.session.paused){ await sleep(400); continue; }
    state.session.cycle++;
    $("cycleInfo").textContent = `Ciclo ${state.session.cycle}`;
    setStatus(`Grabando 10 s (ciclo ${state.session.cycle})...`, "warn");
    try {
      const tRec = Date.now();
      const blob = await recordFor(10000);
      if (!state.session.active) break;
      if (!blob){                         // pestaña compartida sin audio: la sesión sigue solo con capturas
        setStatus("Solo capturas: la pestaña se comparte sin audio.", "warn");
        await sleep(3000);
        continue;
      }
      // Lumi (asistente) habló durante la grabación: su voz no es la clase. Con solo la pestaña no se la oye.
      if (sourceMode() !== "screen" && (window.__aulaAssistantSpeaking || (window.__aulaAssistantLastSpeech || 0) > tRec)){
        setStatus("Ciclo omitido: el asistente Lumi estaba hablando.", "warn");
        continue;
      }
      if (state.session.paused){
        setStatus("Grabación descartada (sesión en pausa).", "warn");
        await sleep(400);
        continue;
      }
      setStatus(`Transcribiendo e identificando voz (ciclo ${state.session.cycle})...`, "warn");
      await sendAudio(blob);
      if (!state.session.active) break;
      setStatus(`Ciclo ${state.session.cycle} completado. Pausa de 2 s.`, "ok");
      await sleep(2000);
    } catch(e){
      setStatus("Error: " + e.message, "err"); await sleep(2000);
    }
  }
  updateSessButtons();
  const why = state.session.endMsg; state.session.endMsg = null;
  setStatus(why || "Sesión detenida.", why ? "warn" : "ok"); announce(why || "Sesión detenida");
}
function stopSession(){
  if (!state.session.active) return;
  state.session.active = false; state.session.paused = false;
  if (state.session.recorder && state.session.recorder.state === "recording"){
    try { state.session.recorder.stop(); } catch(e){}
  }
  if (state.session.frameTimer){ clearInterval(state.session.frameTimer); state.session.frameTimer = null; }
  stopScreen();                           // al detener se deja de compartir (no queda nada abierto sin querer)
  updateSessButtons();
}
function pauseSession(){
  state.session.paused = true;
  // Detener la grabación en curso: no queremos transcribir audio de la pausa.
  if (state.session.recorder && state.session.recorder.state === "recording"){
    try { state.session.recorder.stop(); } catch(e){}
  }
  updateSessButtons();
  setStatus("Sesión en pausa.", "warn"); announce("Sesión en pausa");
}
function resumeSession(){ state.session.paused = false; updateSessButtons();
  setStatus("Sesión reanudada.", "ok"); announce("Sesión reanudada"); }

/* ---------- Pizarra ---------- */
// Huella de la imagen: 64×36 en grises. Sirve para no enviar dos veces la misma diapositiva (todo en local).
function frameSig(src){
  const c = document.createElement("canvas"); c.width = 64; c.height = 36;
  const g = c.getContext("2d"); g.drawImage(src, 0, 0, 64, 36);
  const d = g.getImageData(0, 0, 64, 36).data, out = new Uint8Array(2304);
  for (let i = 0; i < 2304; i++) out[i] = (d[i*4] * 3 + d[i*4+1] * 6 + d[i*4+2]) / 10;
  return out;
}
// Proporción de la imagen que ha cambiado claramente (el ruido de compresión no cuenta). Medido: misma imagen 0 %,
// una línea más en la diapositiva ≈ 0,4 %, diapositiva nueva con la misma plantilla ≈ 5 %.
function sigDiff(a, b){ if (!a || !b) return 1; let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 12) n++; return n / a.length; }
async function captureScreen(silent, auto){
  const v = scr.video;
  for (let i = 0; i < 10 && !(v && v.videoWidth); i++) await sleep(200);
  if (!v || !v.videoWidth) throw new Error("la pestaña compartida no ha entregado imagen");
  const sig = frameSig(v);
  if (auto && sigDiff(sig, scr.sig) < 0.005){                // igual que la última enviada: no se gasta nada
    if (!silent) setStatus("La pantalla no ha cambiado desde la última captura.", "ok");
    return false;
  }
  const scale = Math.min(1, 1280 / v.videoWidth), c = $("canvas");
  c.width = Math.round(v.videoWidth * scale); c.height = Math.round(v.videoHeight * scale);
  c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
  scr.sig = sig; scr.sent = Date.now();
  const blob = await new Promise(res => c.toBlob(res, "image/jpeg", .85));
  await sendImage(blob, "pantalla");
  return true;
}
async function watchScreen(){
  if (state.session.capturing) return;
  const v = scr.video; if (!v || !v.videoWidth) return;
  const sig = frameSig(v), still = sigDiff(sig, scr.prevSig) < 0.005, changed = sigDiff(sig, scr.sig) >= 0.02;
  scr.prevSig = sig;
  const since = Date.now() - scr.sent;
  if ((changed && still && since > 20000) || (changed && since > 120000)){
    state.session.capturing = true;
    try { await captureScreen(true, true); } catch(e){ setStatus("Error al capturar la pantalla: " + e.message, "err"); }
    finally { state.session.capturing = false; }
  }
}
async function captureFrame(silent=false, auto=false){
  if (sourceMode() !== "mic" || screenAlive()){
    try {
      if (!screenAlive()){
        if (silent) return;               // las automáticas no abren el selector: lo hace el profesor con un clic
        await pickScreen();
      }
      await captureScreen(silent, auto);
    } catch(e){ setStatus("Error al capturar la pantalla: " + e.message, "err"); }
    return;
  }
  try {
    // Con el modo transparente la cámara ya está abierta: se reutiliza (sin espera ni segundo permiso).
    const shared = !!(see.stream && $("seeVideo").videoWidth);
    const stream = shared ? null : await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"}});
    const video = shared ? $("seeVideo") : $("video");
    if (!shared){ video.srcObject = stream; await video.play(); }
    if (!silent) setStatus(shared ? "Capturando…" : "Capturando en 2 s...", "warn");
    if (!shared) await sleep(2000);
    if (!video.videoWidth || !video.videoHeight) throw new Error("la cámara no ha entregado imagen");
    // Limitar el ancho para no enviar imágenes 4K (latencia y coste de tokens).
    const scale = Math.min(1, 1280 / video.videoWidth);
    const c = $("canvas");
    c.width = Math.round(video.videoWidth * scale);
    c.height = Math.round(video.videoHeight * scale);
    c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
    if (!shared){ stream.getTracks().forEach(t => t.stop()); video.srcObject = null; }
    const blob = await new Promise(res => c.toBlob(res, "image/jpeg", .85));
    await sendImage(blob);
  } catch(e){ setStatus("Error de cámara: " + e.message, "err"); }
}
async function sendImage(blob, source="pizarra"){
  setStatus(source === "pantalla" ? "Describiendo la captura de pantalla..." : "Describiendo imagen...", "warn");
  const fd = new FormData();
  fd.append("image", blob, source + ".jpg"); fd.append("flavor", state.flavor); fd.append("source", source);
  const r = await fetch("/describe", {method:"POST", body:fd});
  if (!r.ok) throw new Error(await apiError(r));
  const d = await r.json(); addEntry({kind:"visual", text:d.description, src: source === "pantalla" ? "screen" : undefined});
  setStatus(d.engine === "local" ? `Sin conexión: texto de la ${source} leído en este ordenador.` : "Descripción lista.", d.engine === "local" ? "warn" : "ok");
  if (state.ttsEnabled) speak(d.description);
}

/* ---------- Fusión / TTS ---------- */
async function fuse(){
  if (!state.entries.length){ setStatus("Nada que fusionar.", "warn"); return; }
  setStatus("Fusionando sesión...", "warn");
  try {
    const items = state.entries.filter(e => e.kind !== "fusion").map(e => ({
      kind: e.kind, text: e.text, ts: e.ts, src: e.src || null,
      speaker: e.kind === "audio" ? (e.speaker ? e.speaker.name : null) : null,
    }));
    const r = await fetch("/fuse", {method:"POST",
      headers:{"Content-Type":"application/json"},
      body: JSON.stringify({items, flavor: state.flavor})});
    if (!r.ok) throw new Error(await apiError(r));
    const d = await r.json();
    // spec 018: si la clase se resumió por partes, se muestran también las notas de CADA parte (no solo el final)
    const parts = (d.parts || []).map(p => `▸ Parte ${p.n} de ${d.parts.length}${p.span ? " (" + p.span + ")" : ""}\n${p.notes}`);
    const full = parts.length ? d.summary + "\n\n📑 Notas de cada parte\n\n" + parts.join("\n\n") : d.summary;
    state.summaryText = full;
    $("summary").textContent = full;
    addEntry({kind:"fusion", text:full});
    persistSession();
    // spec 018: cómo se encajó en el límite de Groq (solo se menciona si no fue directo)
    const how = { "compactado": "quitando repeticiones", "extractivo": "con las frases más representativas" }[d.method]
      || (String(d.method || "").startsWith("por partes") ? "resumiendo la clase " + d.method : "");
    if (d.engine === "local") setStatus("Groq no ha respondido: resumen hecho en este ordenador (respaldo).", "warn");
    else setStatus("Fusión completada" + (how ? " (clase larga: " + how + " para no pasar del límite de Groq)." : "."), "ok");
    announce("Resumen generado");
    if (state.ttsEnabled) speak(d.summary);
  } catch(e){ setStatus("Error al fusionar: " + e.message, "err"); }
}
async function speak(text) {
  if (!text.trim()) return;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  try {
    const r = await fetch("/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, voice: "es-ES-ElviraNeural", rate: "+0%" }),
      signal: ctrl.signal
    });
    if (!r.ok) throw new Error(await apiError(r));
    const blob = await r.blob();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.onended = () => URL.revokeObjectURL(url);
    await audio.play();
  } catch (e) {
    // Fallback a la voz del navegador
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "es-ES"; u.rate = 0.95;
    speechSynthesis.speak(u);
  } finally {
    clearTimeout(timer);
  }
}
function clearSession(){
  state.entries = []; state.summaryText = ""; newSessionId();
  $("entries").innerHTML = '<li class="hint" id="entriesEmpty">Aún no hay fragmentos.</li>';
  $("summary").textContent = "";
  persistSession();
  setStatus("Sesión limpiada.", "ok"); announce("Sesión limpiada");
}

/* ---------- Exportación ---------- */
function sessionStamp(){ return new Date().toLocaleString("es-ES"); }
function buildMarkdown(){
  let md = `# Resumen de sesión — Aula Inclusiva PRO\n\n_Fecha: ${sessionStamp()} · Modo: ${state.flavor}_\n\n`;
  md += `## Línea de tiempo\n\n`;
  for (const e of state.entries){
    if (e.kind === "fusion") continue;
    const who = e.kind === "audio" ? (e.speaker ? `**${e.speaker.name}** (${Math.round((e.speaker.confidence||0)*100)}%)` : "_sin identificar_") : "**Pizarra**";
    const icon = e.kind === "audio" ? "🎤" : "📷";
    md += `- **${e.ts}** ${icon} ${who}: ${e.text}\n`;
  }
  if (state.summaryText) md += `\n## Resumen fusionado\n\n${state.summaryText}\n`;
  return md;
}
function download(name, content, type){
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], {type}));
  a.download = name; a.click(); URL.revokeObjectURL(a.href);
  setStatus(`Exportado: ${name}`, "ok");
}
$("btnMd").onclick = () => download(`aula_${Date.now()}.md`, buildMarkdown(), "text/markdown");
$("btnTxt").onclick = () => {
  const txt = buildMarkdown().replace(/[#*`]/g, "").replace(/\*\*/g, "");
  download(`aula_${Date.now()}.txt`, txt, "text/plain");
};
$("btnJson").onclick = () => download(`aula_${Date.now()}.json`,
  JSON.stringify({fecha: sessionStamp(), modo: state.flavor,
    personas: state.speakers, entradas: state.entries, resumen: state.summaryText}, null, 2),
  "application/json");
$("btnCopy").onclick = async () => {
  try { await navigator.clipboard.writeText(buildMarkdown());
        setStatus("Resumen copiado al portapapeles.", "ok"); }
  catch(e){ setStatus("No se pudo copiar.", "err"); }
};
$("btnPrint").onclick = () => window.print();

/* ---------- Voz ---------- */
function initVoice(){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR){ setStatus("Reconocimiento de voz no disponible (usa Chrome/Edge).", "err"); return; }
  const rec = new SR();
  rec.lang = "es-ES"; rec.continuous = true; rec.interimResults = false;
  rec.onresult = (e) => {
    for (let i = e.resultIndex; i < e.results.length; i++)
      if (e.results[i].isFinal) command(e.results[i][0].transcript);
  };
  rec.onerror = (e) => { if (e.error === "not-allowed"){ stopVoice();
    setStatus("Permiso de micrófono denegado para comandos de voz.", "err"); }
    else if ((e.error === "network" || e.error === "service-not-allowed") && !state.voice.local) localVoice(); };
  rec.onend = () => { if (state.voice.enabled && !state.voice.local){ try { rec.start(); } catch(e){} } };
  state.voice.rec = rec;
  try { rec.start(); state.voice.enabled = true; voiceUI();
        setStatus("Comandos de voz activados.", "ok"); }
  catch(e){ setStatus("No se pudo iniciar la voz.", "err"); }
}
// Spec 014: el reconocimiento del navegador necesita internet. Si falla por red, las órdenes siguen con Vosk local.
async function localVoice(){
  const V = window.AulaVozLocal;
  if (!V || !state.voice.enabled) return;
  const ok = (await V.status()).cmd;
  if (!ok){ setStatus("Sin internet: las órdenes de voz necesitan conexión (no hay respaldo local instalado).", "warn"); return; }
  try { state.voice.rec.abort(); } catch(e){}
  try {
    state.voice.local = await V.continuous((t) => command(t));
    setStatus("Sin internet: órdenes de voz con el reconocimiento local.", "warn"); announce("Órdenes de voz sin internet activadas");
    // cuando vuelva la conexión, se vuelve al reconocimiento del navegador
    window.addEventListener("online", function back(){ window.removeEventListener("online", back);
      if (state.voice.local){ state.voice.local(); state.voice.local = null; }
      if (state.voice.enabled){ try { state.voice.rec.start(); } catch(e){} setStatus("Conexión recuperada: órdenes de voz normales.", "ok"); } });
  } catch(e){ setStatus("No se pudo usar el micrófono para las órdenes sin internet.", "err"); }
}
function stopVoice(){
  state.voice.enabled = false;
  if (state.voice.local){ try { state.voice.local(); } catch(e){} state.voice.local = null; }
  if (state.voice.rec){ try { state.voice.rec.stop(); } catch(e){} }
  voiceUI();
}
window.AulaVoz = {
  activo: () => !!state.voice.enabled,
  pausar: () => new Promise((res) => {
    if (!state.voice.enabled) return res(false);
    state.voice.enabled = false; state.voice.pausada = true;
    if (state.voice.local){ try { state.voice.local(); } catch(e){} state.voice.local = null; }
    const rec = state.voice.rec; if (!rec) return res(true);
    const prev = rec.onend; let ok = false;
    const fin = () => { if (ok) return; ok = true; rec.onend = prev; res(true); };
    rec.onend = fin; try { rec.stop(); } catch(e){ fin(); } setTimeout(fin, 800);
  }),
  reanudar: () => {
    if (!state.voice.pausada) return;
    state.voice.pausada = false; state.voice.enabled = true;
    try { state.voice.rec.start(); } catch(e){}
  },
  procesar: (t) => command(t),
};
function voiceUI(){
  const on = state.voice.enabled, b = $("btnVoice") || {};
  if (b.textContent !== undefined){
    b.textContent = on ? "🎤 Voz activa (clic para parar)" : "🎤 Comandos de voz";
    b.classList.toggle("on", on);
  }
}
function command(raw){
  // Lumi está hablando (o acaba de hacerlo): el micrófono puede haber captado su voz.
  if (window.__aulaAssistantSpeaking || window.__aulaAssistantListening || Date.now() - (window.__aulaAssistantLastSpeech || 0) < 2500) return;
  // Spec 031: el cerebro de órdenes (sinónimos, confirmación, «Lumi…» durante la clase). Si no está o falla, siguen los de siempre.
  try {
    const O = window.AulaOrdenes;
    if (O && typeof O.procesar === "function"){ O.procesar(raw, { origen: "voz", sesionActiva: state.session.active }); return; }
  } catch(e){ console.warn("[órdenes] uso los comandos de siempre", e); }
  const t = raw.toLowerCase().replace(/[.,!?¿¡]/g, "").trim();
  if (/\b(iniciar|empezar|comenzar)\b/.test(t)) startSession();
  else if (/\b(parar|detener|alto|terminar)\b/.test(t)) stopSession();
  else if (/\b(pausa|pausar)\b/.test(t)) pauseSession();
  else if (/\b(reanudar|continuar|seguir)\b/.test(t)) resumeSession();
  else if (/\b(foto|capturar|pizarra)\b/.test(t)) captureFrame();
  else if (/\b(fusionar|fusion)\b/.test(t)) fuse();
  else if (/\b(limpiar|borrar)\b/.test(t)) clearSession();
  else if (/\b(leer)\b/.test(t)){ if (state.summaryText) speak(state.summaryText); }
  else if (/\b(silenciar|mute)\b/.test(t)){ state.ttsEnabled = false;
    $("chkAutoTTS").checked = false; speechSynthesis.cancel(); }
  else if (/\b(con voz|activar voz)\b/.test(t)){ state.ttsEnabled = true;
    $("chkAutoTTS").checked = true; }
  else if (/m[aá]s grande/.test(t)){ state.fontSize = Math.min(32, state.fontSize + 2); applyFont(); }
  else if (/m[aá]s peque/.test(t)){ state.fontSize = Math.max(12, state.fontSize - 2); applyFont(); }
  else if (/modo (oscuro|negro)/.test(t)) setTheme("dark");
  else if (/modo (claro|blanco)/.test(t)) setTheme("light");
  else if (/\b(contraste|alto contraste)\b/.test(t)) setTheme("contrast");
  else if (/siguiente modo|otro modo/.test(t)){
    const i = state.flavors.findIndex(f => f.id === state.flavor);
    setFlavor(state.flavors[(i + 1) % state.flavors.length].id);
  }
  else if (/\bexportar\b/.test(t)) $("btnMd").click();
  else if (/\bestado\b/.test(t)){
    const msg = `Modo ${state.flavor}, ${state.entries.length} fragmentos, ${state.speakers.length} personas inscritas.`;
    setStatus(msg, "ok"); speak(msg);
  }
  else if (/\b(ayuda|comandos)\b/.test(t)) $("dlgHelp").showModal();
  // --- Nuevos comandos de voz ---
  else if (/\b(transparente|transparencia|ver a través)\b/.test(t)) toggleTransparent();
  else if (/\b(flotante|ventana flotante|chat flotante)\b/.test(t)) toggleFloat();
  else if (/\b(iconos grandes|iconos grandes|botones grandes)\b/.test(t)) toggleLargeIcons();
  else if (/\b(descriptivo|asistente descriptivo|describir elementos)\b/.test(t)) toggleDescribe();
  else if (/\b(fin de clase|terminar clase|cerrar clase|finalizar clase)\b/.test(t)) endClass();
  else if (/\b(compartir|compartir clase|c[oó]digo qr|qr)\b/.test(t)) $("btnShare").click();
}

/* ---------- Atajos de teclado ---------- */
document.addEventListener("keydown", (e) => {
  if (e.target.matches("input, textarea, select, button") || $("dlgHelp").open || $("dlgShare").open) return;
  const k = e.key.toLowerCase();
  if (k === "i"){ state.session.active ? stopSession() : startSession(); }
  else if (k === " " && state.session.active){ e.preventDefault();
    state.session.paused ? resumeSession() : pauseSession(); }
  else if (k === "f") captureFrame();
  else if (k === "x") fuse();
  else if (k === "+" || k === "="){ state.fontSize = Math.min(32, state.fontSize + 2); applyFont(); }
  else if (k === "-"){ state.fontSize = Math.max(12, state.fontSize - 2); applyFont(); }
  else if (k === "?") $("dlgHelp").showModal();
  else if (k === "c") $("btnShare").click();
  else if (k === "r") $("btnSpeak").click();
  else if (k === "v" && $("btnVoice")) $("btnVoice").click();
  else if (k === "t" && window.AulaOrdenes) window.AulaOrdenes.tutorial();
  else if (k === "m" && state.flavors.length){
    const i = state.flavors.findIndex(f => f.id === state.flavor);
    setFlavor(state.flavors[(i + 1) % state.flavors.length].id);
  }
});

/* ---------- Eventos ---------- */
$("btnStart").onclick = startSession;
$("btnStop").onclick = stopSession;
$("btnPause").onclick = pauseSession;
$("btnResume").onclick = resumeSession;
$("btnFrame").onclick = () => captureFrame();
$("btnManual").onclick = async () => {
  try { if (sourceMode() !== "mic" && !screenAlive()) await pickScreen();
        setStatus("Grabando 10 s...", "warn");
        const b = await recordFor(10000);
        if (!b){ setStatus("La pestaña compartida no tiene audio.", "warn"); return; }
        await sendAudio(b);
        setStatus("Transcripción lista.", "ok"); }
  catch(e){ setStatus("Error: " + e.message, "err"); }
};
$("btnFuse").onclick = fuse;
$("btnSpeak").onclick = () => { if (state.summaryText) speak(state.summaryText); };
$("btnClear").onclick = clearSession;
$("btnHelp").onclick = () => $("dlgHelp").showModal();

/* ---------- Compartir la clase (spec 008): wifi del centro, wifi del PC, internet ---------- */
(function shareClass(){
  const dlg = $("dlgShare"); let info = null, timer = null, tab = "lan";
  const qrUrl = (t) => "/assistant/share/qr.svg?text=" + encodeURIComponent(t);
  const wifiEsc = (v) => String(v).replace(/([\\;,:"])/g, "\\$1");
  const studentUrl = (base, pin) => `${base}/assistant/live?pin=${encodeURIComponent(pin)}`;
  function qrBox(text, title, caption){
    const d = document.createElement("div"); d.className = "sh-qr";
    const img = document.createElement("img"); img.src = qrUrl(text); img.alt = "Código QR: " + title;
    img.title = "Pulsa para verlo en grande (para proyectarlo)";
    img.onclick = () => bigQr(text, caption || title);
    const b = document.createElement("b"); b.textContent = title;
    const c = document.createElement("code"); c.textContent = caption || text;
    d.append(img, b, c); return d;
  }
  function bigQr(text, caption){
    const o = document.createElement("div"); o.className = "sh-big"; o.setAttribute("role", "dialog"); o.setAttribute("aria-label", "Código QR en grande");
    const img = document.createElement("img"); img.src = qrUrl(text); img.alt = "Código QR";
    const p = document.createElement("p"); p.textContent = caption;
    o.append(img, p); o.tabIndex = 0;
    const close = () => o.remove();
    o.onclick = close; o.onkeydown = (e) => { if (e.key === "Escape" || e.key === "Enter"){ e.preventDefault(); close(); } };
    dlg.appendChild(o); o.focus();
  }
  function note(html){ const n = document.createElement("div"); n.className = "sh-note"; n.innerHTML = html; return n; }
  const NAT_NOTE = () => note(`<b>⚠️ Los móviles aún no pueden llegar a este PC.</b> El servidor corre dentro de WSL en modo NAT.
    Arréglalo una sola vez: abre PowerShell <b>como administrador</b> en la carpeta del proyecto y ejecuta
    <pre>powershell -ExecutionPolicy Bypass -File scripts\\abrir_red_local.ps1</pre>
    Después cierra WSL con <code>wsl --shutdown</code> y vuelve a arrancar el servidor. (Para deshacerlo: el mismo script con <code>-Quitar</code>.)`);
  function liveOn(){ return info && info.live && info.live.enabled; }
  function needLive(box){
    if (liveOn()) return false;
    box.append(note(`Primero enciende la emisión con el botón <b>📡 Empezar a emitir</b> de arriba: así se crea el PIN de esta clase.`));
    return true;
  }
  function paintLive(){
    const el = $("shLive"); el.innerHTML = ""; el.classList.toggle("on", !!liveOn());
    const btn = document.createElement("button"); btn.className = liveOn() ? "sec small" : "small";
    btn.textContent = liveOn() ? "⏹ Dejar de emitir" : "📡 Empezar a emitir";
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        if (window.__aulaLive) await window.__aulaLive.set(!liveOn());
        else await fetch("/assistant/live/toggle", {method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({on: !liveOn()})});
      } finally { await refresh(); }
    };
    if (liveOn()){
      const t = document.createElement("span"); t.innerHTML = `Emitiendo · PIN <span class="pin"></span> · <span class="subs"></span>`;
      t.querySelector(".pin").textContent = info.live.pin;
      t.querySelector(".subs").textContent = `${info.live.subscribers || 0} conectados`;
      el.append(t, btn);
    } else {
      const t = document.createElement("span"); t.textContent = "La emisión está apagada: nadie ve nada hasta que la enciendas.";
      el.append(t, btn);
    }
  }
  function paintLan(){
    const box = $("shLanBody"); box.innerHTML = "";
    if (info.nat_blocked){ box.append(NAT_NOTE()); return; }
    if (needLive(box)) return;
    const lan = info.addresses.filter(a => a.kind === "lan");
    if (!lan.length){ box.append(note("Este PC no está conectado a ninguna wifi o red local. Prueba la pestaña <b>📶 Wifi del PC</b>.")); return; }
    lan.slice(0, 2).forEach((a, i) => box.append(qrBox(studentUrl(`http://${a.ip}:${info.port}`, info.live.pin),
      lan.length > 1 ? `Red ${i + 1} (${a.iface || a.ip})` : "Escanea para ver los subtítulos", `http://${a.ip}:${info.port}  ·  PIN ${info.live.pin}`)));
    box.append(note(`Si no abre: algunas wifis de centros aíslan los dispositivos entre sí. Usa <b>📶 Wifi del PC</b> o <b>🌍 Internet</b>.`));
  }
  function paintHot(){
    const box = $("shHotBody"); box.innerHTML = "";
    if (info.nat_blocked){ box.append(NAT_NOTE()); return; }
    const ssid = $("shSsid").value.trim(), pass = $("shPass").value;
    if (ssid){
      const w = `WIFI:T:${pass ? "WPA" : "nopass"};S:${wifiEsc(ssid)};${pass ? "P:" + wifiEsc(pass) + ";" : ""};`;
      box.append(qrBox(w, "1 · Unirse a la wifi", `Red «${ssid}»`));
    }
    if (!needLive(box)){
      const hot = info.addresses.find(a => a.kind === "hotspot");
      const ip = hot ? hot.ip : "192.168.137.1";
      const hp = info.hotspot_port || info.port;
      box.append(qrBox(studentUrl(`http://${ip}:${hp}`, info.live.pin), "2 · Abrir los subtítulos", `http://${ip}:${hp}  ·  PIN ${info.live.pin}`));
      if (!hot) box.append(note("Aún no detecto la zona con cobertura encendida. Actívala en los ajustes de Windows; este panel se actualiza solo."));
    }
    if (!ssid) box.prepend(note("Escribe el nombre de la red (y su contraseña) para generar el código que conecta los móviles a la wifi del PC."));
  }
  function paintNet(){
    const box = $("shNetBody"); box.innerHTML = ""; const t = info.tunnel;
    if (!t.installed){
      box.append(note(`Falta <b>cloudflared</b> (gratuito, de Cloudflare). Instálalo una vez en PowerShell:
        <pre>${t.install_hint}</pre> y vuelve a arrancar el servidor (WSL lee el PATH de Windows al iniciarse).`));
      return;
    }
    if (needLive(box)) return;
    const btn = document.createElement("button");
    if (t.state === "on" && t.url){
      box.append(qrBox(studentUrl(t.url, info.live.pin), "Escanea desde cualquier sitio", t.url + "/assistant/live"));
      const side = document.createElement("div"); side.className = "sh-qr";
      side.innerHTML = `<b>Para enviar por mensaje</b><code></code><span class="hint">PIN aparte: <b class="pin"></b></span>`;
      side.querySelector("code").textContent = t.url + "/assistant/live"; side.querySelector(".pin").textContent = info.live.pin;
      const copy = document.createElement("button"); copy.className = "sec small"; copy.textContent = "Copiar enlace";
      copy.onclick = async () => { try { await navigator.clipboard.writeText(t.url + "/assistant/live"); copy.textContent = "Copiado ✓"; } catch(e){ copy.textContent = "No se pudo copiar"; } };
      btn.className = "danger small"; btn.textContent = "Cerrar túnel"; btn.onclick = () => tunnel(false);
      side.append(copy, btn); box.append(side);
    } else if (t.state === "starting"){
      box.append(note("⏳ Abriendo el túnel… suele tardar entre 5 y 15 segundos."));
    } else {
      if (t.state === "error" && t.error) box.append(note("No se pudo abrir: " + esc(t.error)));
      btn.textContent = "🌍 Abrir túnel a internet"; btn.onclick = () => tunnel(true); box.append(btn);
    }
  }
  async function tunnel(on){
    try { await fetch("/assistant/share/tunnel", {method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({on})}); }
    finally { await refresh(); }
  }
  /* ── Bluetooth (spec 009) ── */
  let ble = null, arcInfo = null;
  const api = async (url, body) => { const r = await fetch(url, body === undefined ? {} : {method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify(body)});
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.detail || r.statusText); return j; };
  function receiverUrl(){
    if (arcInfo && arcInfo.pages_url && arcInfo.publish && arcInfo.publish.state === "done") return arcInfo.pages_url + "ble.html";
    if (info.tunnel && info.tunnel.state === "on" && info.tunnel.url) return info.tunnel.url + "/alumno-ble";
    return null;
  }
  function paintBle(){
    const box = $("shBleBody"); box.innerHTML = "";
    if (!ble){ box.append(note("Comprobando el Bluetooth…")); return; }
    if (!ble.installed){
      box.append(note(`Falta preparar el emisor una vez (Python de Windows, gratis). En PowerShell, en la carpeta del proyecto:
        <pre>${esc(ble.install_cmd)}</pre>`)); return;
    }
    if (needLive(box)) return;
    const btn = document.createElement("button");
    if (ble.state === "on"){
      const s = document.createElement("p"); s.className = "sh-ok";
      s.textContent = `🟢 Emitiendo por Bluetooth · ${ble.clients} ${ble.clients === 1 ? "móvil recibe" : "móviles reciben"} los subtítulos` + (ble.connected > ble.clients ? ` (${ble.connected - ble.clients} esperando el PIN)` : "");
      box.append(s);
      const url = receiverUrl();
      if (url) box.append(qrBox(url + "?pin=" + encodeURIComponent(info.live.pin), "Receptor Bluetooth", url + "  ·  PIN " + info.live.pin));
      else box.append(note(`Los móviles necesitan la página del receptor, que solo funciona por <b>https</b>.
        Publica el <b>📚 Archivo</b> (incluye <code>ble.html</code>) y que cada alumno lo abra una vez con internet: después se abre sin conexión.
        Para probar ya: la app <b>nRF Connect</b> también sirve (escribe el PIN <b>${esc(info.live.pin)}</b> en la característica 7a1d0002).`));
      btn.className = "danger small"; btn.textContent = "Dejar de emitir por Bluetooth"; btn.onclick = () => bleToggle(false); box.append(btn);
    } else if (ble.state === "starting"){
      box.append(note("⏳ Encendiendo la emisión por Bluetooth…"));
    } else {
      if (ble.state === "error" && ble.error){
        const n = note("⚠️ " + esc(ble.error)); box.append(n);
        if (ble.code === "radio_off"){ const a = document.createElement("a"); a.href = "ms-settings:bluetooth"; a.textContent = "Abrir los ajustes de Bluetooth"; n.append(" ", a); }
      }
      btn.textContent = "📡 Emitir los subtítulos por Bluetooth"; btn.onclick = () => bleToggle(true); box.append(btn);
    }
  }
  async function bleToggle(on){
    try { ble = await api("/assistant/ble/toggle", {on}); } catch(e){ ble = {...(ble || {}), state: "error", error: e.message}; }
    paint();
  }
  async function refreshBle(){
    try { ble = await api("/assistant/ble/state"); } catch(e){ ble = null; }
    if (!arcInfo) try { arcInfo = await api("/assistant/archive/info"); } catch(e){}
  }

  /* ── Archivo de clase en GitHub Pages (spec 009) ── */
  let arcDrawn = false;
  const arcMsg = (t) => { const m = $("arcMsg"); if (m) m.textContent = t; };
  function fmtBytes(n){ return n > 1e6 ? (n / 1e6).toFixed(1) + " MB" : Math.round(n / 1e3) + " kB"; }
  function paintArcStatus(){
    const st = $("shArcStatus"); st.innerHTML = ""; if (!arcInfo) return;
    const p = arcInfo.publish || {};
    if (arcInfo.built) st.append(note(`Último archivo generado: <b>${esc(arcInfo.built.at.replace("T", " "))}</b> ·
      <a href="/assistant/archive/site/index.html" target="_blank" rel="noopener">👁 Vista previa</a> ·
      <a href="/assistant/archive/site/ble.html?demo=1" target="_blank" rel="noopener">📡 receptor (demostración)</a>`));
    if (p.state === "running") st.append(note("⏳ Subiendo a GitHub… Si es la primera vez, se abrirá una ventana para iniciar sesión en GitHub."));
    else if (p.state === "error") st.append(note("⚠️ No se publicó: " + esc(p.error || "")));
    else if (p.state === "done" && p.url){
      st.append(qrBox(p.url, "Archivo publicado", p.url));
      st.append(note(`✅ Publicado. GitHub tarda 1-2 minutos en mostrar los cambios. La primera vez, en el repositorio:
        <b>Settings › Pages › Branch: gh-pages</b>.`));
    }
    const pub = $("arcPublish"); if (pub) pub.disabled = !arcInfo.built || p.state === "running";
  }
  function paintArc(){
    if (!arcInfo){ $("shArcBody").textContent = "Cargando…"; return; }
    if (arcDrawn){ paintArcStatus(); return; }
    arcDrawn = true;
    const box = $("shArcBody"); box.innerHTML = ""; const cfg = arcInfo.config || {};
    const row = (html) => { const d = document.createElement("div"); d.className = "sh-arc-row"; d.innerHTML = html; return d; };
    box.append(row(`<label for="arcTitle">Título</label><input type="text" id="arcTitle" maxlength="80">`));
    $("arcTitle").value = cfg.title || "Archivo de clase";
    const list = document.createElement("fieldset"); list.className = "sh-arc-list";
    list.innerHTML = `<legend class="hint">Clases que se incluyen (${arcInfo.classes.length})</legend>`;
    if (!arcInfo.classes.length) list.append("Aún no hay clases guardadas.");
    arcInfo.classes.forEach((c) => {
      const l = document.createElement("label"); const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = true; cb.value = c.id; cb.className = "arcSess";
      l.append(cb, ` ${c.label} · ${c.entries} intervenciones` + (c.boards ? ` · ${c.boards} pizarras` : "")); list.append(l);
    });
    box.append(list);
    const opts = document.createElement("div"); opts.className = "sh-arc-opts";
    opts.innerHTML = `<label><input type="checkbox" id="arcAnon"> Cambiar los nombres por «Persona 1, 2…» (recomendado: la web es pública)</label>
      <label><input type="checkbox" id="arcTrans"> Incluir la transcripción completa (todo lo que se dijo)</label>`;
    box.append(opts);
    $("arcAnon").checked = cfg.anonymize !== false; $("arcTrans").checked = !!cfg.transcript;
    const gen = document.createElement("button"); gen.textContent = "🛠 Generar el archivo"; gen.id = "arcBuild";
    gen.onclick = async () => {
      const sessions = [...box.querySelectorAll(".arcSess:checked")].map((x) => x.value);
      if (!sessions.length){ arcMsg("Elige al menos una clase."); return; }
      gen.disabled = true; gen.textContent = "⏳ Generando…";
      try {
        const r = await api("/assistant/archive/build", {sessions, anonymize: $("arcAnon").checked, transcript: $("arcTrans").checked, title: $("arcTitle").value});
        arcMsg(`Archivo generado: ${r.classes} clases, ${r.concepts} conceptos, ${r.games_pairs} tarjetas de juego (${fmtBytes(r.bytes)}).`);
        arcInfo = await api("/assistant/archive/info");
      } catch(e){ arcMsg("No se pudo generar: " + e.message); }
      finally { gen.disabled = false; gen.textContent = "🛠 Generar el archivo"; paintArcStatus(); }
    };
    box.append(gen);
    const msg = document.createElement("p"); msg.id = "arcMsg"; msg.className = "hint"; msg.setAttribute("aria-live", "polite"); box.append(msg);
    box.append(row(`<label for="arcRepo">Repositorio</label><input type="url" id="arcRepo" placeholder="https://github.com/tu-usuario/archivo-clase" autocomplete="off">
      <button type="button" id="arcPublish">🚀 Publicar en GitHub Pages</button>`));
    $("arcRepo").value = cfg.repo || "";
    box.append(note(`Una sola vez: crea un repositorio <b>vacío y público</b> en <a href="https://github.com/new" target="_blank" rel="noopener">github.com/new</a> (gratis)
      y pega aquí su dirección. Cada publicación sustituye a la anterior, sin historial.`));
    $("arcPublish").onclick = async () => {
      const repo = $("arcRepo").value.trim();
      if (!/^https:\/\/github\.com\/[\w-]+\/[\w.-]+\/?$/.test(repo.replace(/\.git$/, ""))){ arcMsg("Pega la dirección del repositorio: https://github.com/usuario/nombre"); $("arcRepo").focus(); return; }
      if (!confirm("El archivo generado se publicará en internet y cualquiera con el enlace podrá verlo. ¿Publicar ahora?")) return;
      try { arcInfo.publish = await api("/assistant/archive/publish", {repo}); } catch(e){ arcMsg("No se pudo publicar: " + e.message); }
      paintArcStatus();
    };
    paintArcStatus();
  }
  async function refreshArc(){ try { arcInfo = await api("/assistant/archive/info"); } catch(e){} }

  function paint(){ if (!info) return; paintLive(); ({lan: paintLan, hot: paintHot, net: paintNet, ble: paintBle, arc: paintArc})[tab](); }
  async function refresh(){
    try {
      info = await (await fetch("/assistant/share/info")).json();
      if (tab === "ble") await refreshBle();
      if (tab === "arc" && (!arcInfo || (arcInfo.publish && arcInfo.publish.state === "running"))) await refreshArc();
      paint();
    }
    catch(e){ $("shLive").textContent = "No se pudo contactar con el servidor."; }
  }
  function selectTab(name, focus){
    tab = name;
    dlg.querySelectorAll("[role=tab]").forEach(b => {
      const on = b.dataset.tab === name; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1;
      $(b.getAttribute("aria-controls")).hidden = !on; if (on && focus) b.focus();
    });
    paint();
    if (name === "ble") refreshBle().then(paint);
    if (name === "arc") refreshArc().then(paint);
  }
  dlg.querySelectorAll("[role=tab]").forEach(b => b.addEventListener("click", () => selectTab(b.dataset.tab)));
  dlg.querySelector(".sh-tabs").addEventListener("keydown", (e) => {
    const order = ["lan", "hot", "net", "ble", "arc"], i = order.indexOf(tab), n = order.length;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft"){ e.preventDefault(); selectTab(order[(i + (e.key === "ArrowRight" ? 1 : n - 1)) % n], true); }
  });
  try {
    $("shSsid").value = localStorage.getItem("aula.share.ssid") || "";
    $("shPass").value = localStorage.getItem("aula.share.pass") || "";
  } catch(e){}
  let wifiT = null;
  const saveWifi = () => {
    try {
      if ($("shRemember").checked){ localStorage.setItem("aula.share.ssid", $("shSsid").value.trim()); localStorage.setItem("aula.share.pass", $("shPass").value); }
      else { localStorage.removeItem("aula.share.ssid"); localStorage.removeItem("aula.share.pass"); }
    } catch(e){}
    clearTimeout(wifiT); wifiT = setTimeout(paint, 350);
  };
  ["shSsid", "shPass"].forEach(id => $(id).addEventListener("input", saveWifi)); $("shRemember").onchange = saveWifi;
  $("btnShare").onclick = () => { dlg.showModal(); refresh(); clearInterval(timer); timer = setInterval(refresh, 3000); };
  $("shClose").onclick = () => dlg.close();
  dlg.addEventListener("close", () => clearInterval(timer));
  window.__aulaShare = { open: () => $("btnShare").click(), tab: selectTab };
})();
$("chkAutoTTS").onchange = (e) => { state.ttsEnabled = e.target.checked; };
$("chkAutoFrame").onchange = syncAutoFrame;
/* Fuente de la sesión (spec 017): se recuerda entre visitas; el permiso de compartir no (lo exige el navegador) */
try {
  const s0 = localStorage.getItem("aula.source"), f0 = localStorage.getItem("aula.frameEvery");
  if (s0 && $("selSource").querySelector(`option[value="${s0}"]`)) $("selSource").value = s0;
  if (f0 && $("selFrameEvery").querySelector(`option[value="${f0}"]`)) $("selFrameEvery").value = f0;
} catch(e){}
paintSource();
$("selSource").onchange = () => {
  const mode = sourceMode();
  try { localStorage.setItem("aula.source", mode); } catch(e){}
  if (mode === "mic" && screenAlive()) stopScreen();
  paintSource(); syncAutoFrame();
  setStatus(mode === "mic" ? "La sesión escuchará el micrófono." : mode === "screen"
    ? "La sesión escuchará una pestaña o la pantalla (sin micrófono)." : "La sesión escuchará el micrófono y una pestaña a la vez.", "ok");
  if (state.session.active && mode !== "mic" && !screenAlive()) setStatus("Pulsa «🖥️ Elegir pestaña…» para compartir el vídeo o la clase online.", "warn");
};
$("selFrameEvery").onchange = () => { try { localStorage.setItem("aula.frameEvery", $("selFrameEvery").value); } catch(e){} syncAutoFrame(); };
$("btnScreen").onclick = async () => {
  if (screenAlive()){ stopScreen(); setStatus("Has dejado de compartir.", "ok"); if (state.session.active && sourceMode() === "screen") stopSession(); return; }
  try { await pickScreen(); syncAutoFrame(); } catch(e){ setStatus("No se pudo compartir: " + e.message + ".", "err"); }
};
$("fileAudio").onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try { await sendAudio(f); setStatus("Audio procesado.", "ok"); }
  catch(err){ setStatus("Error: " + err.message, "err"); }
};
$("fileImage").onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try { await sendImage(f); } catch(err){ setStatus("Error: " + err.message, "err"); }
};
/* Botón de comandos de voz dentro del panel de sesión */
const voiceBtn = document.createElement("button");
voiceBtn.className = "sec"; voiceBtn.id = "btnVoice";
voiceBtn.textContent = "🎤 Comandos de voz";
voiceBtn.onclick = () => { state.voice.enabled ? stopVoice() : initVoice(); };
$("panelSesion").querySelector(".row").appendChild(voiceBtn);

/* ---------- Init ---------- */
(async function init(){
  await loadFlavors(); await loadSpeakers();
  restoreSession();
  try {
    const d = await (await fetch("/health")).json();
    const bits = [];
    bits.push(d.groq_key ? "Groq ✓" : "falta GROQ_API_KEY");
    bits.push(d.gemini_key ? "Gemini ✓" : "fusión con fallback Groq");
    bits.push(d.diarization.available
      ? `diarización ✓ (${d.diarization.speakers_enrolled} voces)` : "diarización no disponible (numpy/scipy)");
    $("subStatus").textContent = bits.join(" · ");
    // spec 043: «🧭 Groq 62 % libre · audio en tu ordenador» — qué queda de Groq y qué se está usando ahora
    const sub0 = bits.join(" · ");
    const cupo = async () => {
      try { const c = await (await fetch("/assistant/cupo", {cache: "no-store"})).json();
        $("subStatus").textContent = sub0 + " · " + c.texto + (c.nubes && c.nubes.length ? " · respaldo: " + c.nubes.join(", ") : "");
        $("subStatus").title = "Groq, otras nubes gratis y tu ordenador se reparten el trabajo según el cupo que le queda a Groq.";
      } catch(e){ /* sin servidor: se queda como estaba */ }
    };
    cupo(); setInterval(cupo, 15000);
    setStatus(d.groq_key
      ? "Listo. Pulsa «Iniciar sesión», la tecla I o di «iniciar». La tecla ? muestra los atajos."
      : "Falta GROQ_API_KEY. Revisa el archivo .env.", d.groq_key ? "ok" : "err");
  } catch(e){ setStatus("No se pudo contactar con el servidor.", "err"); }
  if (window.speechSynthesis) speechSynthesis.getVoices();
})();
</script>
<link rel="stylesheet" href="/assistant/aula/static/profesor.css">
<script src="/assistant/aula/static/profesor.js" defer></script>
<script src="/voz-local.js" defer></script>
</body>
</html>
"""
