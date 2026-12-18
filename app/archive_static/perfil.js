/* Perfil de accesibilidad que viaja con el alumno (spec 010). Se carga lo primero en el Archivo y en el receptor
   Bluetooth: si el enlace trae #perfil=CÓDIGO (copiado desde «♿ Mi perfil» en los subtítulos), lo guarda en este
   móvil y lo traduce a los ajustes de cada página. Nada sale del móvil. */
(() => {
  'use strict';
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const decode = (c) => { try { return JSON.parse(decodeURIComponent(escape(atob(c.replace(/-/g, '+').replace(/_/g, '/'))))); } catch (e) { return null; } };
  const m = location.hash.match(/perfil=([\w-]+)/);
  const fresh = m && decode(m[1]);
  if (fresh && typeof fresh === 'object') {
    set('aula.perfil', JSON.stringify(fresh));
    const th = { claro: 'light', oscuro: 'dark', contraste: 'contrast' }[fresh.theme];
    const size = Math.max(14, Math.min(48, +fresh.size || 20));
    if (th) { set('archivo.theme', JSON.stringify(th)); set('ble.theme', th); }
    set('archivo.zoom', JSON.stringify(Math.max(.85, Math.min(1.6, size / 20))));
    set('ble.size', String(Math.max(1, Math.min(3.4, 1.5 * size / 20)).toFixed(2)));
    set('ble.speak', fresh.speak ? '1' : '0');
    history.replaceState(null, '', location.pathname + location.search);
    window.__perfilNuevo = true;
  }
  let P = {};
  try { P = JSON.parse(get('aula.perfil') || '{}') || {}; } catch (e) { P = {}; }
  window.AulaPerfil = P;
  const r = document.documentElement;
  r.classList.toggle('pf-legible', P.font === 'legible');
  r.classList.toggle('pf-spacing', !!P.spacing);
  r.classList.toggle('pf-easy', !!P.easy);
  const css = document.createElement('style');
  css.textContent = '.pf-legible body{font-family:Verdana,"Atkinson Hyperlegible","Segoe UI",system-ui,sans-serif!important;letter-spacing:.03em;word-spacing:.12em}' +
    '.pf-spacing body{line-height:1.95!important}';
  document.head.append(css);
  if (window.__perfilNuevo) addEventListener('DOMContentLoaded', () => {
    const t = document.createElement('div'); t.setAttribute('role', 'status'); t.textContent = '♿ Tu perfil de accesibilidad se ha aplicado';
    t.style.cssText = 'position:fixed;left:50%;bottom:1.2rem;transform:translateX(-50%);background:#111;color:#fff;padding:.6rem 1rem;border-radius:.8rem;z-index:99';
    document.body.append(t); setTimeout(() => t.remove(), 3500);
  });
})();
