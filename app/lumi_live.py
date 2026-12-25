# -*- coding: utf-8 -*-
"""
Aula en vivo — subtítulos en directo para móviles de la red local (spec 004). Sin coste, sin websockets.

  * DESACTIVADO por defecto. Se activa y desactiva DESDE LA INTERFAZ (botón «📡 En vivo» o Lumi → Más… →
    Aula en vivo), que llama a POST /assistant/live/toggle (solo desde este equipo). AULA_LIVE=1 lo deja
    activado al arrancar.
  * PIN de 4 cifras (AULA_LIVE_PIN o aleatorio, nuevo en cada activación). Lumi lo obtiene de
    /assistant/live/info (solo desde este equipo). Al desactivar se borra lo emitido y los móviles lo ven.
  * Transporte: Server-Sent Events. Pantalla para el móvil: /assistant/live?pin=1234
  * Spec 042 (sin refrescar nunca): cada frase lleva su número (`id:` en SSE); al reconectar se reenvía lo que
    faltaba (Last-Event-ID o ?after=N, también en /backlog). «event: ping» cada 15 s para que el móvil sepa que la
    conexión sigue viva; si se queda muda, el móvil se reconecta solo, y si SSE falla, pregunta cada 2 s.
    `epoch` cambia en cada emisión (y al reiniciar): el móvil sabe que es otra clase y empieza de cero.

Aviso WSL2: la red de WSL2 es virtual; para que un móvil llegue hay que usar «networkingMode=mirrored»
en .wslconfig o un reenvío de puerto (netsh interface portproxy). Lumi muestra la IP que ve el servidor.
"""
from __future__ import annotations

import asyncio
import json
import os
import secrets
import socket
import time
from collections import deque
from typing import Optional

from fastapi import APIRouter, Header, HTTPException, Query, Request
from fastapi.responses import HTMLResponse, StreamingResponse
from pydantic import BaseModel, Field

router = APIRouter(prefix="/live", tags=["lumi-live"])

_auto_pin = f"{secrets.randbelow(10000):04d}"
_backlog: deque = deque(maxlen=300)   # spec 042: cabe una buena desconexión sin huecos
_epoch = secrets.token_hex(4)
_hooks: list = []                   # spec 011: quien quiera ver pasar cada subtítulo (p. ej. «lo que me perdí»)
_subs: set = set()
_seq = 0
_LOCAL = {"127.0.0.1", "::1", "localhost", "testclient"}
_state: dict = {"on": None}          # None = lo decide AULA_LIVE; True/False = lo decidió la interfaz


def _enabled() -> bool:
    if _state["on"] is not None:
        return bool(_state["on"])
    return os.getenv("AULA_LIVE", "0") == "1"


def _pin() -> str:
    return os.getenv("AULA_LIVE_PIN") or _auto_pin


def _local_only(request: Request) -> None:
    from app.lumi_share import via_tunnel                 # quien llega por el túnel entra por 127.0.0.1
    if (request.client.host if request.client else "") not in _LOCAL or via_tunnel(request):
        raise HTTPException(403, "Solo desde este equipo")


def _port() -> int:
    try:
        from app.config import PORT
        return int(PORT)
    except Exception:
        return 8000


def _lan_ips() -> list[str]:
    """IPs que este equipo tiene en la red (sin enviar nada: connect UDP solo elige la interfaz)."""
    ips: list[str] = []
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("192.0.2.1", 9))
        ips.append(s.getsockname()[0])
        s.close()
    except OSError:
        pass
    try:
        for ip in socket.gethostbyname_ex(socket.gethostname())[2]:
            if ip not in ips and not ip.startswith("127."):
                ips.append(ip)
    except OSError:
        pass
    return ips


def _need() -> None:
    if not _enabled():
        raise HTTPException(404, "El aula en vivo está desactivada (actívala con el botón «En vivo»)")


# Límite de intentos con PIN erróneo (spec 008 R6): con el túnel la emisión está en internet.
_FAIL_WINDOW, _FAIL_MAX, _FAIL_GLOBAL = 300.0, 8, 60
_fails: dict = {}


def _auth(pin: Optional[str], request: Optional[Request] = None) -> None:
    _need()
    key = "?"
    if request is not None:
        from app.lumi_share import client_key
        key = client_key(request)
    now = time.monotonic()
    for k in list(_fails):
        _fails[k] = [t for t in _fails[k] if now - t < _FAIL_WINDOW]
        if not _fails[k]:
            del _fails[k]
    per_key = 40 if key == "wifi-pc" else _FAIL_MAX         # por la wifi del PC todos comparten dirección
    if len(_fails.get(key, [])) >= per_key or sum(map(len, _fails.values())) >= _FAIL_GLOBAL:
        raise HTTPException(429, "Demasiados intentos con PIN incorrecto. Espera unos minutos.")
    if not pin or not secrets.compare_digest(pin, _pin()):
        _fails.setdefault(key, []).append(now)
        raise HTTPException(401, "PIN incorrecto")


class LiveEntry(BaseModel):
    who: str = Field("", max_length=60)
    text: str = Field(max_length=800)
    ts: str = Field("", max_length=40)


class PushIn(BaseModel):
    entries: list[LiveEntry] = Field(max_length=50)


def publish(ev: dict) -> None:
    global _seq
    _seq += 1
    ev = {**ev, "id": _seq}
    _backlog.append(ev)
    for h in list(_hooks):
        try:
            h(ev)
        except Exception:
            pass
    for q in list(_subs):
        try:
            q.put_nowait(ev)
        except asyncio.QueueFull:
            pass


def notify(ev: dict) -> None:
    """Aviso de control a los móviles (quiz, examen…): no entra en el historial ni es un subtítulo."""
    ev = {**ev, "id": 0}
    for q in list(_subs):
        try:
            q.put_nowait(ev)
        except asyncio.QueueFull:
            pass


def _info() -> dict:
    if not _enabled():
        return {"enabled": False, "pin": None}
    pin = _pin()
    return {"enabled": True, "pin": pin, "port": _port(), "subscribers": len(_subs),
            "local_url": f"http://localhost:{_port()}/assistant/live?pin={pin}",
            "urls": [f"http://{ip}:{_port()}/assistant/live?pin={pin}" for ip in _lan_ips()]}


@router.get("/info")
def info(request: Request) -> dict:
    _local_only(request)
    return _info()


class ToggleIn(BaseModel):
    on: bool


@router.post("/toggle")
def toggle(body: ToggleIn, request: Request) -> dict:
    """Activa o desactiva el aula en vivo desde la interfaz (solo desde este equipo)."""
    global _auto_pin, _epoch
    _local_only(request)
    was = _enabled()
    if body.on and not was:
        _auto_pin = f"{secrets.randbelow(10000):04d}"       # PIN nuevo en cada emisión
        _epoch = secrets.token_hex(4)                       # spec 042: otra clase
        _backlog.clear()
        _fails.clear()
    if not body.on and was:
        publish({"type": "end", "who": "", "text": "La emisión ha terminado.", "ts": ""})
        _backlog.clear()                                   # no queda nada visible tras apagar
    _state["on"] = body.on
    return _info()


@router.post("/push")
def push(body: PushIn, x_live_pin: Optional[str] = Header(None)) -> dict:
    _auth(x_live_pin)
    # spec 042: el PC reintenta si no le llegó la respuesta; lo que ya está no se repite
    ya = {(x.get("who", ""), x.get("text", ""), x.get("ts", "")) for x in list(_backlog)[-120:] if not x.get("type")}
    for e in body.entries:
        t = e.text.strip()
        if t and (e.who, t, e.ts) not in ya:
            publish({"who": e.who, "text": t, "ts": e.ts})
            ya.add((e.who, t, e.ts))
    return {"ok": True, "subscribers": len(_subs), "last": _seq}


@router.get("/backlog")
def backlog(request: Request, pin: Optional[str] = Query(None), after: int = Query(0, ge=0)) -> dict:
    _auth(pin, request)
    return {"events": [e for e in list(_backlog) if e.get("id", 0) > after], "last": _seq, "epoch": _epoch}


def _sse(ev: dict) -> str:
    i = ev.get("id", 0)
    return (f"id: {i}\n" if i else "") + f"data: {json.dumps(ev, ensure_ascii=False)}\n\n"


@router.get("/stream")
async def stream(request: Request, pin: Optional[str] = Query(None), after: int = Query(0, ge=0),
                 mid: Optional[str] = Query(None, max_length=16),
                 last_event_id: Optional[str] = Header(None)):
    _auth(pin, request)
    try:                                                   # spec 042: el navegador dice por dónde iba al reconectar
        desde = max(after, int(last_event_id or 0))
    except ValueError:
        desde = after

    async def gen():
        q: asyncio.Queue = asyncio.Queue(maxsize=200)
        from app import lumi_movil                         # spec 056: a este móvil se le puede presentar a otros
        lumi_movil.apuntar(mid if isinstance(mid, str) else None, q)
        _subs.add(q)                                       # primero me apunto, luego repaso: no se cuela nada
        visto = desde
        try:
            yield "retry: 3000\n\n"
            yield f"event: hola\ndata: {json.dumps({'epoch': _epoch, 'last': _seq})}\n\n"
            for ev in list(_backlog):
                if ev.get("id", 0) > visto and not ev.get("type"):
                    visto = ev["id"]
                    yield _sse(ev)
            while not await request.is_disconnected():
                if not _enabled():                                 # se apagó desde la interfaz
                    yield 'data: {"type": "end", "id": 0, "text": "La emisión ha terminado."}\n\n'
                    break
                try:
                    ev = await asyncio.wait_for(q.get(), 15)
                    if ev.get("id", 0) and ev["id"] <= visto:
                        continue                                   # ya enviado en el repaso
                    visto = max(visto, ev.get("id", 0))
                    yield _sse(ev)
                except asyncio.TimeoutError:
                    yield "event: ping\ndata: {}\n\n"
        finally:
            _subs.discard(q)
            lumi_movil.quitar(mid if isinstance(mid, str) else None, q)

    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


_PAGE = """<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Subtítulos en directo — Aula Inclusiva</title>
<link rel="manifest" href="/alumno.webmanifest"><meta name="theme-color" content="#3b4cca">
<link rel="icon" href="/aula-icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/alumno-aula.css">
<style>
:root{--bg:#fff;--fg:#101828;--mu:#475467;--ac:#3b4cca}
@media (prefers-color-scheme:dark){:root{--bg:#0f1420;--fg:#f2f4f7;--mu:#b6bdcc;--ac:#9db0ff}}
body.hc{--bg:#000;--fg:#fff;--mu:#fff;--ac:#ffd43b}
body{margin:0;background:var(--bg);color:var(--fg);font:1.25rem/1.6 system-ui,sans-serif}
header{position:sticky;top:0;background:var(--bg);border-bottom:2px solid var(--ac);padding:.6rem 1rem;display:flex;gap:.6rem;align-items:center;flex-wrap:wrap}
header h1{font-size:1rem;margin:0;flex:1 1 12rem}
button{font:inherit;font-size:1rem;min-height:2.75rem;min-width:2.75rem;border:2px solid var(--ac);background:transparent;color:var(--fg);border-radius:.6rem;cursor:pointer}
button:focus-visible{outline:4px solid #ffd43b;outline-offset:2px}
main{padding:1rem;max-width:44rem;margin:0 auto}
p{margin:.2rem 0 .9rem}p.prov{border-left:4px dashed var(--ac);padding-left:.6rem}p.prov small{color:var(--mu)}.who{color:var(--mu);font-size:.8em;display:block}
#st{font-size:.85rem;color:var(--mu)}
#pinf{display:none;max-width:22rem;margin:2.5rem auto;padding:1.2rem;border:2px solid var(--ac);border-radius:1rem;text-align:center}
#pinf.on{display:block}#pinf input{font:inherit;font-size:2rem;letter-spacing:.4em;text-align:center;width:9rem;padding:.3rem;
border:2px solid var(--ac);border-radius:.6rem;background:transparent;color:var(--fg)}#pinf p{margin:.6rem 0}
#pinf .err{color:#d92d20;min-height:1.6em;font-size:.9rem}
#ahora{position:fixed;left:0;right:0;bottom:0;z-index:18;background:var(--bg);border-top:3px solid var(--ac);padding:.5rem 1rem;
max-height:40vh;overflow:auto;box-shadow:0 -4px 14px rgba(0,0,0,.18);font-size:1.15em;line-height:1.45}
#ahora .aw{display:inline-block;font-size:.65em;font-weight:800;text-transform:uppercase;letter-spacing:.08em;color:var(--bg);background:var(--ac);border-radius:.4rem;padding:0 .4rem;margin-right:.5rem;vertical-align:middle}
#ahora #aq{color:var(--mu);font-size:.8em;margin-right:.35rem}#ahora #at{font-weight:700}
#nuevas{position:fixed;right:1rem;bottom:6rem;z-index:19;background:var(--ac);color:var(--bg);font-weight:800;padding:.3rem .9rem;border-radius:2rem}
</style></head><body>
<header><h1>Subtítulos en directo</h1><span id="st" role="status">Conectando…</span>
<button id="m" aria-label="Texto más pequeño">A−</button><button id="p" aria-label="Texto más grande">A+</button>
<button id="c" aria-pressed="false">Contraste</button></header>
<form id="pinf" autocomplete="off"><p>🔐 Escribe el PIN que muestra el profesor</p>
<input id="pinin" inputmode="numeric" pattern="[0-9]*" maxlength="6" aria-label="PIN de la clase" required>
<p><button type="submit">Entrar</button></p><p class="err" id="pinerr" role="alert"></p></form>
<main id="log" role="log" aria-live="polite" aria-label="Subtítulos"></main>
<button id="nuevas" type="button" hidden>⬇ Nuevas</button>
<div id="ahora" aria-hidden="true" hidden><span class="aw">Ahora</span><span id="aq"></span><span id="at"></span></div>
<script>
/* Spec 042: se actualiza sola, nunca hace falta refrescar. Cada frase trae su número: al volver (pantalla
   bloqueada, wifi que va y viene, túnel que corta) pide solo lo que le falta. Vigilante: si en 35 s no llega
   nada (ni el «ping» de cada 15 s), se reconecta. Si la conexión en directo falla dos veces seguidas, pasa a
   preguntar cada 2 s. Barra «Ahora» con la última frase y la pantalla encendida mientras miras. */
const qp=new URLSearchParams(location.search).get('pin');let pin=qp||localStorage.getItem('aula.alumno.pin')||'';
if(qp){localStorage.setItem('aula.alumno.pin',qp);history.replaceState(null,'',location.pathname)}   // el PIN no se queda en la barra
const pinf=document.getElementById('pinf');
function askPin(msg){pinf.classList.add('on');document.getElementById('pinerr').textContent=msg||'';const i=document.getElementById('pinin');i.value='';i.focus()}
pinf.onsubmit=ev=>{ev.preventDefault();pin=document.getElementById('pinin').value.trim();localStorage.setItem('aula.alumno.pin',pin);pinf.classList.remove('on');conectar()};
if('serviceWorker' in navigator)navigator.serviceWorker.register('/alumno-sw.js').catch(()=>{});
const log=document.getElementById('log'),st=document.getElementById('st'),ahora=document.getElementById('ahora'),nv=document.getElementById('nuevas');
let size=20;const set=s=>{size=Math.max(14,Math.min(48,s));document.body.style.fontSize=size+'px'};set((()=>{try{return +JSON.parse(localStorage.getItem('aula.perfil')||'{}').size||20}catch(e){return 20}})());
m.onclick=()=>set(size-3);p.onclick=()=>set(size+3);
c.onclick=()=>{const on=document.body.classList.toggle('hc');c.setAttribute('aria-pressed',on)};
let last=0,epoch='',es=null,modo='sse',errores=[],sondeo=0,okT=0,fraseT=0,estado='espera',nuevas=0,wake=null,reintento=0,conectando=false;
const enc=encodeURIComponent;
const abajo=()=>scrollY+innerHeight>=document.documentElement.scrollHeight-160;
function bajar(){scrollTo(0,document.documentElement.scrollHeight);nuevas=0;nv.hidden=true}
addEventListener('scroll',()=>{if(abajo()){nuevas=0;nv.hidden=true}},{passive:true});
nv.onclick=bajar;
function nuevaClase(ep){if(epoch&&ep&&ep!==epoch){log.replaceChildren();last=0;ahora.hidden=true}if(ep)epoch=ep}
function add(e,prov){if(!e||e.type||!(e.id>last))return;
 // spec 056: lo que cuenta un compañero se ve, pero «sin confirmar», y no mueve `last`: el servidor lo repetirá y mandará lo suyo
 const M=window.AulaMalla;if(prov){if(log.querySelector('[data-id="'+e.id+'"]'))return}else{last=e.id;if(M)M.nuevo(e,epoch);
  log.querySelectorAll('.prov').forEach(x=>{if(+x.dataset.id<=e.id)x.remove()})}
 const seguir=abajo();const p=document.createElement('p');p.dataset.id=e.id;if(prov)p.className='prov';
 if(e.who){const w=document.createElement('span');w.className='who';w.textContent=e.who;p.append(w)}
 p.append(document.createTextNode(e.text));if(prov){const s=document.createElement('small');s.textContent=' 🤝 de un compañero, sin confirmar';p.append(s)}log.append(p);
 fraseT=Date.now();document.getElementById('aq').textContent=e.who?e.who+':':'';document.getElementById('at').textContent=e.text;ahora.hidden=false;
 if(seguir)bajar();else{nuevas++;nv.textContent='⬇ '+nuevas+(nuevas===1?' nueva':' nuevas');nv.hidden=false}}
function vivo(){okT=Date.now();if(estado!=='vivo'){estado='vivo';pinta()}}
function hace(ms){const s=Math.round(ms/1000);return s<60?s+' s':Math.round(s/60)+' min'}
function pinta(){if(estado==='vivo')st.textContent='🟢 En directo'+(fraseT?' · última frase hace '+hace(Date.now()-fraseT):'')+(modo==='poll'?' (modo seguro)':'');
 else if(estado==='reconectando')st.textContent='🟠 Reconectando…';else if(estado==='fin')st.textContent='Emisión terminada. Esperando…';
 else if(estado==='espera')st.textContent='⏳ Esperando a que empiece la emisión…'}
async function alDia(){const r=await fetch('/assistant/live/backlog?pin='+enc(pin)+'&after='+last,{cache:'no-store'});
 if(!r.ok)throw new Error(r.status);const d=await r.json();
 if(d.epoch&&epoch&&d.epoch!==epoch){nuevaClase(d.epoch);return alDia()}
 if(d.epoch)epoch=d.epoch;if(typeof d.last==='number'&&d.last<last){last=0;log.replaceChildren()}
 d.events.forEach(add);vivo();return d}
function cerrar(){if(es){es.onerror=null;es.close();es=null}clearInterval(sondeo);sondeo=0;clearTimeout(reintento)}
function luego(ms){clearTimeout(reintento);reintento=setTimeout(conectar,ms)}
function fallo(e){const n=e&&e.message;
 if(n==='401'){cerrar();estado='pin';st.textContent='PIN incorrecto';askPin('PIN incorrecto o emisión nueva: pide el PIN al profesor');return}
 if(n==='429'){cerrar();estado='pin';st.textContent='Demasiados intentos';askPin('Demasiados intentos. Espera unos minutos.');return}
 if(n==='404'){cerrar();estado='espera';pinta();luego(5000);return}
 estado='reconectando';pinta()}
// spec 059: el holograma del profesor está apagado; solo se baja y se ve si el alumno lo activa en «Mi perfil»
const holoQ=()=>{try{return localStorage.getItem('aula.holo')==='1'}catch(e){return false}};
const trae=s=>new Promise((ok,mal)=>{const x=document.createElement('script');x.src=s;x.onload=ok;x.onerror=mal;document.head.append(x)});
async function holo(){if(!holoQ())return;try{const r=await fetch('/assistant/live/holo/estado?pin='+enc(pin),{cache:'no-store'});if(!r.ok||!(await r.json()).on)return;
 if(!window.LumiRostro)await trae('/lab/rostro.js');if(!window.LumiHolo)await trae('/lab/holo.js');if(holoQ())await LumiHolo.mira(pin)}catch(x){}}
async function conectar(){
 if(conectando)return;cerrar();
 if(!pin){askPin();st.textContent='Falta el PIN';return}
 conectando=true;
 try{await alDia()}catch(e){conectando=false;fallo(e);if(estado==='reconectando')luego(3000);return}
 conectando=false;despierto();
 window.AulaAlumno&&AulaAlumno.connected(pin);
 if(modo==='poll'){sondeo=setInterval(()=>{alDia().catch(fallo)},2000);return}
 es=new EventSource('/assistant/live/stream?pin='+enc(pin)+'&after='+last+(window.AulaMalla?'&mid='+AulaMalla.mid:''));
 es.onopen=vivo;
 es.addEventListener('ping',vivo);holo();
 es.addEventListener('hola',ev=>{vivo();window.AulaMalla&&AulaMalla.entrar(pin);try{const d=JSON.parse(ev.data);if(d.epoch&&epoch&&d.epoch!==epoch){nuevaClase(d.epoch);conectar()}}catch(x){}});
 es.onmessage=ev=>{vivo();errores=[];const e=JSON.parse(ev.data);
  if(e.type==='end'){cerrar();estado='fin';pinta();luego(5000);return}
  if(e.type==='malla'){window.AulaMalla&&AulaMalla.senal(e);return}
  if(e.type==='holo'){if(e.on)holo();else window.LumiHolo&&LumiHolo.calla();return}
  if(e.type){window.AulaAlumno&&AulaAlumno.event(e);return}add(e)};
 es.onerror=()=>{const t=Date.now();errores=errores.filter(x=>t-x<60000);errores.push(t);estado='reconectando';pinta();
  if(errores.length>=2){modo='poll';conectar();return}             // la red o el túnel no dejan: plan B
  if(es&&es.readyState===2)luego(2000)}}
// vigilante: si se queda muda, se reconecta sola
setInterval(()=>{pinta();
 if(ahora&&!ahora.hidden){const bar=document.querySelector('.aa-bar');const h=bar&&!bar.hidden&&getComputedStyle(bar).display!=='none'?Math.round(bar.getBoundingClientRect().height):0;ahora.style.bottom=h+'px';document.body.style.paddingBottom=(h+ahora.offsetHeight+16)+'px';nv.style.bottom=(h+ahora.offsetHeight+10)+'px'}
 if(pin&&(estado==='vivo'||estado==='reconectando')&&Date.now()-okT>35000&&!conectando)conectar()},1000);
function volver(){if(document.visibilityState!=='visible'||!pin||estado==='pin')return;despierto();
 if(estado==='fin'||estado==='espera'){conectar();return}
 alDia().catch(fallo);if(modo==='sse'&&(!es||es.readyState===2))conectar()}
document.addEventListener('visibilitychange',volver);addEventListener('pageshow',volver);addEventListener('online',()=>conectar());addEventListener('focus',volver);
async function despierto(){try{if('wakeLock' in navigator&&document.visibilityState==='visible'&&!wake){wake=await navigator.wakeLock.request('screen');wake.addEventListener('release',()=>{wake=null})}}catch(e){wake=null}}
window.AulaVivo={holo:{on:holoQ,pon:v=>{try{localStorage.setItem('aula.holo',v?'1':'0')}catch(e){}if(v)holo();else window.LumiHolo&&LumiHolo.calla()}},prov:e=>add(e,true),sordo:()=>estado==='reconectando'||(estado==='vivo'&&Date.now()-okT>20000),epoca:()=>epoch,pin:()=>pin};
addEventListener('DOMContentLoaded',conectar);
</script><script src="/alumno-malla.js"></script><script src="/alumno-aula.js"></script></body></html>"""


@router.get("", response_class=HTMLResponse)
def page() -> str:
    # La página siempre carga (sin datos): espera a que el profesor active la emisión.
    return _PAGE
