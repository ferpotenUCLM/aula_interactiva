/* Spec 059 · la caja fuerte de tu cara: IndexedDB de este navegador, cifrada (AES-GCM) con una llave que ni la propia página
 * puede leer ni copiar. No pasa por el servidor. Borrar es borrar: se van la cara y la llave. */
(() => {
  'use strict';
  const abre = () => new Promise((ok, mal) => { const r = indexedDB.open('lumi-rostro', 1); r.onupgradeneeded = () => r.result.createObjectStore('c'); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
  const haz = async (modo, f) => { const b = await abre(); try { return await new Promise((ok, mal) => { const t = b.transaction('c', modo), r = f(t.objectStore('c')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => mal(t.error); }); } finally { b.close(); } };
  let au = null;
  window.LumiBoveda = {
    /** Tu cara si te has escaneado; si no, el dibujo. */
    async reflejo(cv) { if (window.LumiBoveda.hay()) try { const u = await window.LumiBoveda.lee(); if (u) return window.LumiRostro.crear(cv, await window.LumiRostro.desempaqueta(u), { capas: window.LumiBoveda.capas() }); } catch (e) { console.warn(e); } return window.LumiAvatar.crear(cv); },
    calla(r) { if (au) { au.pause(); au = null; } if (r) r.callar(); },
    async dice(r, texto, mudo) { window.LumiBoveda.calla(r); if (mudo) { r.voz({ texto }); return; } try { const q = await fetch('/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: texto, voice: 'es-ES-ElviraNeural', rate: '+0%' }) }); if (!q.ok) throw 0; const url = URL.createObjectURL(await q.blob()), a = au = new Audio(url); a.onended = () => { if (au === a) au = null; r.callar(); URL.revokeObjectURL(url); }; await r.voz({ audio: a, url, texto }); if (au === a) await a.play(); } catch (e) { r.voz({ texto }); } },
    async guarda(u8, cual = 'cara') {
      let k = await haz('readonly', (s) => s.get('llave')); if (!k) { k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); await haz('readwrite', (s) => s.put(k, 'llave')); }
      const iv = crypto.getRandomValues(new Uint8Array(12)), d = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, u8); await haz('readwrite', (s) => s.put({ iv, d }, cual)); if (cual === 'cara') try { localStorage.setItem('lumi.rostro', '1'); } catch (e) { /* */ }
    },
    async lee(cual = 'cara') { const c = await haz('readonly', (s) => s.get(cual)), k = c && await haz('readonly', (s) => s.get('llave')); return k ? new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: c.iv }, k, c.d)) : null; },
    async quita(cual) { await haz('readwrite', (s) => s.delete(cual)); },
    async borra() { await haz('readwrite', (s) => s.clear()); try { ['lumi.rostro', 'lumi.rostro.capas'].forEach((k) => localStorage.removeItem(k)); } catch (e) { /* */ } },
    hay() { try { return localStorage.getItem('lumi.rostro') === '1'; } catch (e) { return false; } },
    capas(c) { try { if (c) localStorage.setItem('lumi.rostro.capas', JSON.stringify(c)); return JSON.parse(localStorage.getItem('lumi.rostro.capas') || '{}'); } catch (e) { return {}; } },
  };
})();
