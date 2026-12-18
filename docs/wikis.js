/* Wikis a fondo: elegir hasta qué profundidad leer (se recuerda en este navegador). Sin JavaScript se ve todo. */
(function () {
  'use strict';
  const CLAVE = 'aula.wiki.nivel';
  const cuerpo = document.body;
  const poner = (n) => {
    cuerpo.classList.remove('hasta-1', 'hasta-2', 'hasta-3');
    if (n < 4) cuerpo.classList.add('hasta-' + n);
    const r = document.querySelector('fieldset.prof input[value="' + n + '"]');
    if (r) r.checked = true;
    const aviso = document.getElementById('aviso-nivel');
    if (aviso) aviso.textContent = n < 4 ? 'Se ocultan los bloques de nivel ' + (n + 1) + ' en adelante.' : 'Se ven todos los niveles.';
  };
  let n = 4;
  try { n = Math.min(4, Math.max(1, parseInt(localStorage.getItem(CLAVE), 10) || 4)); } catch (e) { /* modo privado */ }
  poner(n);
  document.querySelectorAll('fieldset.prof input').forEach((r) => r.addEventListener('change', () => {
    const v = parseInt(r.value, 10);
    try { localStorage.setItem(CLAVE, String(v)); } catch (e) { /* sin almacenamiento: no pasa nada */ }
    poner(v);
  }));
})();
