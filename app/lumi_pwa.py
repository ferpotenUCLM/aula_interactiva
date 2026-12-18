# -*- coding: utf-8 -*-
"""
Lumi PWA (spec 004 R9) — instalar la app y abrirla sin conexión, sin servicios externos.

    GET /manifest.webmanifest   manifiesto de la aplicación
    GET /sw.js                  service worker (red primero, copia local si no hay red)
    GET /aula-icon.svg          icono

Solo se guardan en caché la página y los scripts (GET). Las llamadas a la API (POST: transcribir,
describir, preguntar…) nunca se guardan: sin red, la app muestra lo que ya tenía en el navegador.
"""
from __future__ import annotations

from fastapi import APIRouter
from fastapi.responses import JSONResponse, Response

router = APIRouter(include_in_schema=False)

_VERSION = "aula-pwa-v1"

_MANIFEST = {
    "name": "Aula Inclusiva PRO",
    "short_name": "Aula",
    "description": "Asistente de aula accesible con Lumi",
    "lang": "es",
    "start_url": "/",
    "scope": "/",
    "display": "standalone",
    "background_color": "#0f1420",
    "theme_color": "#3b4cca",
    "icons": [{"src": "/aula-icon.svg", "sizes": "any", "type": "image/svg+xml", "purpose": "any maskable"}],
}

_ICON = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<rect width="512" height="512" rx="96" fill="#3b4cca"/>
<circle cx="256" cy="230" r="120" fill="#ffcf9f"/>
<circle cx="214" cy="215" r="14" fill="#2b2d42"/><circle cx="298" cy="215" r="14" fill="#2b2d42"/>
<path d="M206 270q50 40 100 0" stroke="#2b2d42" stroke-width="14" fill="none" stroke-linecap="round"/>
<rect x="136" y="380" width="240" height="40" rx="20" fill="#fff"/></svg>"""

_SW = """// Service worker de Aula Inclusiva (generado por app/lumi_pwa.py)
const CACHE = '%s';
const SHELL = ['/', '/assistant/assistant.js', '/manifest.webmanifest', '/aula-icon.svg'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;          // la API (POST) nunca se cachea
  const shell = SHELL.includes(url.pathname);
  if (!shell) return;
  // Red primero: siempre la versión nueva; sin red, la última copia guardada.
  e.respondWith(fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req).then((r) => r || new Response(
    '<!doctype html><meta charset="utf-8"><title>Sin conexión</title><p>Aula Inclusiva no está disponible sin conexión todavía.</p>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))));
});
""" % _VERSION

# PWA del alumno (spec 008): solo la pantalla de subtítulos; nunca guarda nada del profesor.
_ALUMNO_MANIFEST = {**_MANIFEST, "name": "Aula Inclusiva · Subtítulos", "short_name": "Subtítulos",
                    "description": "Subtítulos de la clase en directo", "start_url": "/assistant/live",
                    "scope": "/assistant/live", "id": "/assistant/live"}
_ALUMNO_SW = """// Service worker de la vista del alumno (app/lumi_pwa.py)
const CACHE = 'aula-alumno-v1';
const SHELL = ['/assistant/live', '/alumno.webmanifest', '/aula-icon.svg'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(SHELL.map((u) => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !SHELL.includes(url.pathname)) return;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(url.pathname, copy)); }
    return res;
  }).catch(() => caches.match(url.pathname)));
});
"""

HEAD_SNIPPET = ('<link rel="manifest" href="/manifest.webmanifest">'
                '<meta name="theme-color" content="#3b4cca">'
                '<link rel="icon" href="/aula-icon.svg" type="image/svg+xml">')


@router.get("/manifest.webmanifest")
def manifest() -> JSONResponse:
    return JSONResponse(_MANIFEST, media_type="application/manifest+json")


@router.get("/alumno.webmanifest")
def alumno_manifest() -> JSONResponse:
    return JSONResponse(_ALUMNO_MANIFEST, media_type="application/manifest+json")


@router.get("/alumno-sw.js")
def alumno_sw() -> Response:
    return Response(_ALUMNO_SW, media_type="application/javascript", headers={"Cache-Control": "no-cache"})


@router.get("/sw.js")
def service_worker() -> Response:
    return Response(_SW, media_type="application/javascript",
                    headers={"Cache-Control": "no-cache", "Service-Worker-Allowed": "/"})


@router.get("/aula-icon.svg")
def icon() -> Response:
    return Response(_ICON, media_type="image/svg+xml", headers={"Cache-Control": "max-age=86400"})
