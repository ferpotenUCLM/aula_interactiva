/* Cerebro de órdenes de la pestaña «Dar clase» (spec 031).
 * Un solo diccionario de órdenes con sinónimos y tolerancia a errores del reconocimiento, que comparten:
 *   - los comandos de voz de la app (html_template.py → command()),
 *   - el botón «Responder por voz» de Lumi (assistant.js → ask()),
 *   - la ayuda (pestañas Teclado / Voz / Probar / Tutorial / Ejemplo).
 * Capa opcional: si este archivo falla o no carga, la app usa sus comandos de voz de siempre.
 * No envía nada a la red. API: window.AulaOrdenes.{interpretar, procesar, probar, catalogo, tutorial, ejemplo, pruebas}
 */
(function () {
  'use strict';
  if (window.AulaOrdenes) return;

  /* ── Utilidades ─────────────────────────────────────────────────────── */
  const $ = (id) => document.getElementById(id);
  const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const NUM = { uno: '1', una: '1', dos: '2', tres: '3', diez: '10', treinta: '30', sesenta: '60', medio: 'medio' };
  const prep = (t) => norm(t).split(' ').map((w) => NUM[w] || w).join(' ');
  const STOP = new Set(['el', 'la', 'los', 'las', 'de', 'del', 'al', 'un', 'una', 'unos', 'unas', 'a', 'en', 'y', 'o', 'que',
    'por', 'favor', 'me', 'mi', 'te', 'se', 'lo', 'le', 'con', 'para', 'ya', 'ahora', 'esto', 'eso', 'este', 'esta', 'porfa',
    'puedes', 'podrias', 'quiero', 'quisiera', 'necesito', 'haz', 'hazme', 'pon', 'ponme', 'dale', 'venga', 'vale', 'oye', 'bueno',
    'tu', 'su', 'mas', 'muy', 'algo', 'todo', 'toda', 'para', 'si', 'no', 'ahi', 'aqui', 'como']);
  const lev = (a, b) => {
    if (Math.abs(a.length - b.length) > 2) return 9;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  };
  // dos palabras «valen lo mismo»: iguales, misma raíz (5 letras) o un error de 1–2 letras del reconocimiento
  const parecida = (a, b) => {
    if (a === b) return true;
    if (/^\d+$/.test(a) || /^\d+$/.test(b)) return false;
    const n = Math.min(5, a.length, b.length);
    // misma raíz, pero solo si se parecen en largo («foto» no es «fotosíntesis»)
    if (n >= 4 && a.slice(0, n) === b.slice(0, n) && Math.abs(a.length - b.length) <= 3) return true;
    if (a.length >= 5 && b.length >= 5) return lev(a, b) <= (Math.min(a.length, b.length) >= 8 ? 2 : 1);
    return false;
  };
  const visible = (el) => !!el && !el.hidden && el.getClientRects().length > 0;
  const boton = (re) => [...document.querySelectorAll('header button, header a, #appbar button, #appbar a, button, a.btn')]
    .find((b) => re.test(norm(b.textContent)) && !b.closest('#aula-ordenes-ayuda, #aula-assistant, #dlgHelp'));
  const pulsa = (id, ya) => {
    const el = typeof id === 'string' ? $(id) : id;
    if (!el) return 'Esa opción no está en esta pantalla.';
    if (el.disabled) return ya || 'Ahora mismo esa opción no está disponible.';
    el.click(); return true;
  };
  const marca = (id, on) => {
    const el = $(id); if (!el) return 'Esa opción no está en esta pantalla.';
    if (el.checked === on) return `Ya estaba ${on ? 'activado' : 'desactivado'}.`;
    el.click(); return true;
  };
  const elige = (id, v) => {
    const el = $(id); if (!el) return 'Esa opción no está en esta pantalla.';
    if (!el.querySelector(`option[value="${v}"]`)) return 'Esa opción no existe aquí.';
    if (el.value === v) return 'Ya estaba elegido.';
    el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  };
  const pulsado = (id) => { const el = $(id); return el ? el.getAttribute('aria-pressed') === 'true' : false; };
  const alterna = (id, on) => { const el = $(id); if (!el) return 'Esa opción no está en esta pantalla.';
    if (pulsado(id) === on) return `Ya estaba ${on ? 'activado' : 'desactivado'}.`; el.click(); return true; };
  const sabor = (re) => { const b = [...document.querySelectorAll('#flavorBar .flavor-btn')].find((x) => re.test(norm(x.textContent)));
    if (!b) return 'No encuentro ese modo.'; if (b.getAttribute('aria-checked') === 'true') return 'Ya estabas en ese modo.'; b.click(); return true; };
  const tema = (t) => { const b = document.querySelector(`[data-set-theme="${t}"]`); if (!b) return 'No encuentro ese tema.';
    if (document.body.dataset.theme === t) return 'Ya estaba puesto.'; b.click(); return true; };
  const perfil = (k) => { const A = window.AulaAssistant; if (!A || !A.access) return 'Los perfiles los gestiona Lumi y ahora no está disponible.'; A.access(k); return true; };
  const abre = (id, nombre) => {   // las ventanas nuevas abiertas por voz suelen bloquearse: si pasa, resalto el botón
    const a = $(id); if (!a) return 'Ese enlace no está en esta pantalla.';
    const w = window.open(a.href, '_blank', 'noopener');
    if (w === null) { resalta(a); return `Tu navegador no deja abrir ventanas por voz. Pulsa el botón resaltado «${nombre}».`; }
    return true;
  };
  const ventana = (u) => (window.open(u, '_blank', 'noopener') === null ? `Tu navegador no deja abrir ventanas por voz. Escribe ${location.origin}${u} o búscalo en el Laboratorio.` : true);
  const resalta = (el) => { if (!el) return; el.classList.add('ao-resalta'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => el.classList.remove('ao-resalta'), 6000); };
  const perezosa = (f, n, va) => { if (window[n]) { va(window[n]); return true; } const s = document.createElement('script'); s.src = '/lab/' + f; s.onload = () => va(window[n]); s.onerror = () => aviso('', 'No he podido cargarlo. Prueba otra vez.', 'error'); document.head.append(s); return true; };
  const g = (n) => { try { return typeof window[n] === 'function' ? window[n] : null; } catch (e) { return null; } };
  const st = () => { try { return typeof state !== 'undefined' ? state : null; } catch (e) { return null; } };   // eslint-disable-line no-undef

  /* ── Catálogo: cada orden con sus maneras de decirla ───────────────── */
  // t: se puede activar y desactivar («activa…», «quita…»). p: peligrosa → siempre pide «sí».
  const C = [
    // Sesión
    { id: 'iniciar', g: 'Sesión', label: 'Iniciar la sesión', f: ['iniciar', 'inicia la sesion', 'iniciar sesion', 'empezar', 'empieza', 'comenzar', 'comienza', 'arrancar', 'arranca', 'empieza a grabar', 'graba la clase', 'ponte a escuchar', 'empieza a escuchar', 'vamos a empezar', 'dale al play', 'start', 'empezamos'], k: 'I',
      hacer: () => pulsa('btnStart', 'La sesión ya está en marcha.') },
    { id: 'detener', g: 'Sesión', label: 'Detener la sesión', f: ['detener', 'detente', 'detener la sesion', 'parar', 'para', 'para la sesion', 'para de grabar', 'deja de grabar', 'termina la sesion', 'terminar la sesion', 'acaba la sesion', 'stop', 'alto', 'corta la grabacion'], k: 'I',
      hacer: () => pulsa('btnStop', 'No hay ninguna sesión en marcha.') },
    { id: 'pausar', g: 'Sesión', label: 'Pausar', f: ['pausa', 'pausar', 'pausa la sesion', 'haz una pausa', 'espera un momento', 'un momento', 'congela', 'pon en pausa', 'para un momento'], k: 'Espacio',
      hacer: () => pulsa('btnPause', 'No hay nada que pausar ahora.') },
    { id: 'reanudar', g: 'Sesión', label: 'Reanudar', f: ['reanudar', 'reanuda', 'continuar', 'continua', 'seguir', 'sigue', 'sigue grabando', 'vuelve a grabar', 'quita la pausa', 'seguimos'], k: 'Espacio',
      hacer: () => pulsa('btnResume', 'No hay nada en pausa.') },
    { id: 'grabar10', g: 'Sesión', label: 'Grabar 10 segundos', f: ['grabar 10 segundos', 'graba 10 segundos', 'grabar 10', 'grabacion corta', 'graba un fragmento', 'graba un momento', 'graba solo un trozo'],
      hacer: () => pulsa('btnManual') },
    // Qué escucha
    { id: 'micro', g: 'Qué escucha', label: 'Escuchar por el micrófono', f: ['escuchar por microfono', 'escucha el microfono', 'usa el microfono', 'microfono', 'micro', 'clase presencial', 'audio del microfono', 'escucha la sala'],
      hacer: () => elige('selSource', 'mic') },
    { id: 'pantalla', g: 'Qué escucha', label: 'Escuchar una pestaña o la pantalla', f: ['escuchar la pestana', 'escucha la pantalla', 'audio de la pestana', 'pestana o pantalla', 'audio del ordenador', 'escucha el video', 'youtube', 'clase online', 'clase virtual', 'escucha el ordenador'],
      hacer: () => elige('selSource', 'screen') },
    { id: 'ambas', g: 'Qué escucha', label: 'Escuchar las dos cosas', f: ['las dos cosas', 'escucha las dos', 'escucha ambas', 'microfono y pantalla', 'microfono y pestana', 'pantalla y microfono', 'comentar un video', 'voy a comentar un video', 'ambos'],
      hacer: () => elige('selSource', 'both') },
    { id: 'pestana', g: 'Qué escucha', label: 'Elegir qué pestaña o ventana escuchar', f: ['elegir pestana', 'elige la pestana', 'cambia de pestana', 'selecciona la ventana', 'elegir ventana', 'otra pestana'],
      hacer: () => { const b = $('btnScreen'); if (!visible(b)) return 'Primero elige escuchar «pestaña o pantalla» o «las dos cosas».'; b.click(); return true; } },
    // Capturas
    { id: 'foto', g: 'Capturas', label: 'Capturar la pizarra', f: ['capturar pizarra', 'captura la pizarra', 'foto', 'haz una foto', 'saca una foto', 'fotografia', 'foto de la pizarra', 'mira la pizarra', 'captura', 'captura la pantalla', 'pantallazo'], k: 'F',
      hacer: () => pulsa('btnFrame') },
    { id: 'autofoto', g: 'Capturas', t: 1, label: 'Auto-pizarra (capturas automáticas)', f: ['auto pizarra', 'autopizarra', 'captura automatica', 'capturas automaticas', 'fotos automaticas', 'pizarra automatica'],
      hacer: (on) => marca('chkAutoFrame', on) },
    { id: 'cada30', g: 'Capturas', label: 'Capturas cada 30 segundos', f: ['cada 30 segundos', 'cada 30', 'cada medio minuto'], hacer: () => elige('selFrameEvery', '30') },
    { id: 'cada60', g: 'Capturas', label: 'Capturas cada minuto', f: ['cada minuto', 'cada 60 segundos', 'cada 60', 'cada 1 minuto'], hacer: () => elige('selFrameEvery', '60') },
    { id: 'cada120', g: 'Capturas', label: 'Capturas cada 2 minutos', f: ['cada 2 minutos', 'cada 120 segundos'], hacer: () => elige('selFrameEvery', '120') },
    { id: 'alcambiar', g: 'Capturas', label: 'Capturar solo al cambiar la imagen', f: ['al cambiar la imagen', 'cuando cambie la imagen', 'cuando cambie la diapositiva', 'al cambiar de diapositiva', 'solo si cambia'],
      hacer: () => elige('selFrameEvery', 'change') },
    // Personas y voz
    { id: 'hablantes', g: 'Personas', t: 1, label: 'Identificar hablantes', f: ['identificar hablantes', 'identifica a los hablantes', 'quien habla', 'reconocer voces', 'reconoce las voces', 'diarizacion'],
      hacer: (on) => marca('chkDiarize', on) },
    { id: 'inscribir', g: 'Personas', label: 'Inscribir una voz', f: ['inscribir voz', 'inscribe mi voz', 'registrar mi voz', 'registra la voz', 'aprende mi voz', 'anadir persona', 'nueva persona'],
      hacer: (on, raw) => {
        const m = norm(raw).match(/(?:voz de|me llamo|soy|persona) ([a-z]+(?: [a-z]+)?)$/);
        const inp = $('spkName'); if (!inp) return 'Esa opción no está en esta pantalla.';
        if (m && !/^(la|el|mi|una|un)$/.test(m[1])) inp.value = m[1].replace(/\b\w/g, (c) => c.toUpperCase());
        if (!inp.value.trim()) { inp.focus(); resalta(inp); return 'Escribe el nombre de la persona y vuelve a decir «inscribir voz» (o di «inscribe la voz de Ana»).'; }
        return pulsa('btnEnroll');
      } },
    { id: 'leerauto', g: 'Voz', t: 1, label: 'Leer los resultados en voz alta', f: ['leer resultados en voz alta', 'lee los resultados', 'lectura automatica', 'lee todo en voz alta', 'voz automatica', 'con voz', 'activar voz'],
      hacer: (on) => marca('chkAutoTTS', on) },
    { id: 'silencio', g: 'Voz', label: 'Silenciar (dejar de hablar)', f: ['silencio', 'silenciar', 'silencia', 'callate', 'calla', 'mute', 'no hables', 'deja de hablar', 'deja de leer', 'para de leer', 'sin voz'],
      hacer: () => { const c = $('chkAutoTTS'); if (c && c.checked) c.click(); try { speechSynthesis.cancel(); } catch (e) { /* */ } document.querySelectorAll('audio').forEach((a) => { try { a.pause(); } catch (e) { /* */ } }); return true; } },
    { id: 'vozoff', g: 'Voz', label: 'Apagar los comandos de voz', f: ['desactiva los comandos de voz', 'apaga los comandos de voz', 'deja de escuchar ordenes', 'no me escuches', 'apaga el microfono de ordenes'],
      hacer: () => { const b = $('btnVoice'); if (!b) return 'No encuentro el botón de comandos de voz.'; if (!b.classList.contains('on')) return 'Los comandos de voz ya estaban apagados.'; b.click(); return true; } },
    // Línea de tiempo y resumen
    { id: 'fusionar', g: 'Resumen', label: 'Fusionar la sesión (hacer el resumen)', f: ['fusionar', 'fusiona', 'fusion', 'fusionar sesion', 'junta todo', 'haz el resumen', 'hazme un resumen', 'resume la sesion', 'genera el resumen', 'resumen ahora', 'resume la clase'], k: 'X',
      hacer: () => pulsa('btnFuse') },
    { id: 'leer', g: 'Resumen', label: 'Leer el resumen en voz alta', f: ['leer resumen', 'lee el resumen', 'leeme el resumen', 'lee en voz alta el resumen', 'que dice el resumen', 'leer', 'lee', 'leelo'], k: 'R',
      hacer: () => pulsa('btnSpeak') },
    { id: 'limpiar', g: 'Resumen', p: 1, label: 'Limpiar la sesión (borra los fragmentos)', f: ['limpiar', 'limpia', 'limpiar sesion', 'borrar', 'borra todo', 'borra la sesion', 'vaciar', 'vacia la linea de tiempo', 'empezar de cero'],
      hacer: () => pulsa('btnClear') },
    { id: 'markdown', g: 'Exportar', label: 'Descargar en Markdown', f: ['exportar', 'exporta', 'descargar', 'descarga el resumen', 'markdown', 'exportar en markdown', 'guarda el resumen'], hacer: () => pulsa('btnMd') },
    { id: 'json', g: 'Exportar', label: 'Descargar en JSON', f: ['json', 'exportar json', 'descarga en json', 'formato json'], hacer: () => pulsa('btnJson') },
    { id: 'texto', g: 'Exportar', label: 'Descargar en texto', f: ['texto plano', 'txt', 'exportar texto', 'descarga en texto', 'en texto'], hacer: () => pulsa('btnTxt') },
    { id: 'copiar', g: 'Exportar', label: 'Copiar el resumen', f: ['copiar', 'copia', 'copia el resumen', 'al portapapeles', 'copialo'], hacer: () => pulsa('btnCopy') },
    { id: 'imprimir', g: 'Exportar', label: 'Imprimir', f: ['imprimir', 'imprime', 'imprimelo', 'pdf', 'en papel'], hacer: () => pulsa('btnPrint') },
    // Modos de presentación
    { id: 'academico', g: 'Modos', label: 'Modo Académico', f: ['modo academico', 'academico', 'formal', 'clase magistral', 'modo formal', 'tecnico'], hacer: () => sabor(/academ/) },
    { id: 'companero', g: 'Modos', label: 'Modo Compañero', f: ['modo companero', 'companero', 'amigo', 'modo amigo', 'cercano', 'conversacional', 'como un amigo'], hacer: () => sabor(/compan/) },
    { id: 'descriptivo', g: 'Modos', label: 'Modo Descriptivo', f: ['modo descriptivo', 'presentacion descriptiva', 'descriptivo', 'enfoque visual detallado'], hacer: () => sabor(/descrip/) },
    { id: 'visual', g: 'Modos', label: 'Modo Visual', f: ['modo visual', 'visual', 'texto grande y claro'], hacer: () => sabor(/visual/) },
    { id: 'breve', g: 'Modos', label: 'Modo Resumen (solo lo esencial)', f: ['modo resumen', 'solo lo esencial', 'modo breve', 'maxima brevedad', 'lo esencial'], hacer: () => sabor(/resumen/) },
    { id: 'siguientemodo', g: 'Modos', label: 'Siguiente modo', f: ['siguiente modo', 'otro modo', 'cambia de modo', 'cambiar modo', 'el siguiente'], k: 'M',
      hacer: () => { const bs = [...document.querySelectorAll('#flavorBar .flavor-btn')]; if (!bs.length) return 'No encuentro los modos.';
        const i = bs.findIndex((b) => b.getAttribute('aria-checked') === 'true'); bs[(i + 1) % bs.length].click(); return true; } },
    // Aspecto
    { id: 'oscuro', g: 'Aspecto', label: 'Tema oscuro', f: ['modo oscuro', 'tema oscuro', 'oscuro', 'modo noche', 'modo negro', 'fondo oscuro'], hacer: () => tema('dark') },
    { id: 'claro', g: 'Aspecto', label: 'Tema claro', f: ['modo claro', 'tema claro', 'modo dia', 'modo blanco', 'fondo claro', 'pon el tema claro'], hacer: () => tema('light') },
    { id: 'contraste', g: 'Aspecto', label: 'Alto contraste', f: ['contraste', 'alto contraste', 'mas contraste', 'tema de contraste'], hacer: () => tema('contrast') },
    { id: 'grande', g: 'Aspecto', label: 'Letra más grande', f: ['mas grande', 'letra mas grande', 'aumenta la letra', 'agranda', 'agrandar', 'sube el tamano', 'zoom', 'amplia', 'no veo bien la letra'], k: '+',
      hacer: () => pulsa('fontPlus') },
    { id: 'pequena', g: 'Aspecto', label: 'Letra más pequeña', f: ['mas pequena', 'letra mas pequena', 'reduce la letra', 'achica', 'baja el tamano', 'menos grande', 'reducir'], k: '−',
      hacer: () => pulsa('fontMinus') },
    { id: 'transparente', g: 'Aspecto', t: 1, label: 'Modo transparente', f: ['transparente', 'modo transparente', 'transparencia', 'ver a traves'], hacer: (on) => alterna('btnTransparent', on) },
    { id: 'flotante', g: 'Aspecto', t: 1, label: 'Subtítulos flotantes', f: ['flotante', 'ventana flotante', 'chat flotante', 'subtitulos flotantes'], hacer: (on) => alterna('btnFloat', on) },
    { id: 'iconos', g: 'Aspecto', t: 1, label: 'Iconos grandes', f: ['iconos grandes', 'botones grandes', 'iconos mas grandes'], hacer: (on) => alterna('btnLargeIcons', on) },
    { id: 'describe', g: 'Aspecto', t: 1, label: 'Asistente descriptivo (explica los botones)', f: ['asistente descriptivo', 'describe los botones', 'explica los botones', 'describir elementos', 'descriptivo'], hacer: (on) => alterna('btnDescribe', on) },
    // Perfiles de accesibilidad
    { id: 'pvision', g: 'Perfiles', label: 'Perfil baja visión', f: ['perfil baja vision', 'baja vision', 'vision reducida', 'veo poco', 'no veo bien', 'veo mal'], hacer: () => perfil('vision') },
    { id: 'pdislexia', g: 'Perfiles', label: 'Perfil dislexia', f: ['perfil dislexia', 'dislexia', 'tengo dislexia'], hacer: () => perfil('dislexia') },
    { id: 'psordera', g: 'Perfiles', label: 'Perfil sordera', f: ['perfil sordera', 'sordera', 'no oigo', 'soy sordo', 'soy sorda', 'oigo mal', 'no escucho bien'], hacer: () => perfil('sordera') },
    { id: 'pcognitiva', g: 'Perfiles', label: 'Perfil carga cognitiva (pantalla sencilla)', f: ['perfil carga cognitiva', 'carga cognitiva', 'me agobio', 'pantalla sencilla', 'simplifica la pantalla', 'menos cosas', 'tdah'], hacer: () => perfil('cognitiva') },
    { id: 'pninguno', g: 'Perfiles', label: 'Quitar el perfil', f: ['quitar perfil', 'quita el perfil', 'sin perfil', 'perfil normal', 'pantalla normal', 'vuelve a lo normal'], hacer: () => perfil('ninguno') },
    { id: 'facil', g: 'Perfiles', label: 'Modo fácil (paso a paso, todo muy grande)', f: ['modo facil', 'facil', 'modo muy facil', 'modo sencillo', 'guiame', 'llevame de la mano', 'modo guiado', 'ponlo facil', 'no se usar esto', 'no entiendo nada'],
      hacer: () => { const F = window.AulaFacil; if (!F) return 'El modo fácil no está disponible.'; F.abrir(); return true; } },
    // Ir a otras partes
    { id: 'analytics', g: 'Ir a', label: 'Abrir Analytics', f: ['analytics', 'analitica', 'abre analytics', 'estadisticas de mis clases', 'graficas', 'graficos'], hacer: () => abre('lnkAnalytics', 'Analytics') },
    { id: 'estudio', g: 'Ir a', label: 'Abrir la zona de Estudio', f: ['estudio', 'zona de estudio', 'abre estudio', 'juegos', 'jardin', 'pomodoro'], hacer: () => abre('lnkEstudio', 'Estudio') },
    { id: 'cronica', g: 'Ir a', label: 'Abrir la Crónica del curso', f: ['cronica', 'abre la cronica', 'historia del curso', 'cronica del curso'], hacer: () => abre('lnkCronica', 'Crónica') },
    { id: 'biblioteca', g: 'Ir a', label: 'Abrir la Biblioteca (tus apuntes)', f: ['biblioteca', 'abre la biblioteca', 'biblioteca de apuntes', 'mis apuntes guardados'], hacer: () => abre('lnkBiblioteca', 'Biblioteca') },
    { id: 'laboratorio', g: 'Ir a', label: 'Abrir el Laboratorio (avatar, galaxia, señales y rendimiento)', f: ['laboratorio', 'abre el laboratorio', 'galaxia de conceptos', 'mi avatar', 'panel de rendimiento'], hacer: () => abre('lnkLaboratorio', 'Laboratorio') },
    { id: 'animo', g: 'Ir a', label: 'Abrir la veleta de la clase (qué temas cuestan y cuáles gustan)', f: ['veleta', 'la veleta', 'animo de la clase', 'como va la clase', 'donde se han perdido', 'que temas cuestan', 'que ha gustado'], hacer: () => ventana('/animo') },
    { id: 'miavatar', g: 'Ir a', label: 'Escanear mi cara o ver mi reflejo', f: ['mi reflejo', 'escanear mi cara', 'escanea mi cara', 'escanear con el movil', 'foto o avatar'], hacer: () => ventana('/rostro') },
    // spec 059: el mando se descarga solo si se pide; la cámara la enciende la persona en su panel
    { id: 'sinmanos', g: 'Aspecto', label: 'Manejar la pantalla sin manos (nariz, dedo u ojos)', f: ['sin manos', 'control sin manos', 'manejar sin manos', 'control con la cara', 'raton con la nariz', 'puntero con la nariz'], hacer: () => {
      const va = () => window.LumiMando.abre(); if (window.LumiMando) { va(); return true; }
      const s = document.createElement('script'); s.src = '/lab/control.js'; s.onload = va; document.head.append(s); return true; } },
    // spec 063–065: se descargan solo si se piden; el panel se abre encima de la clase, sin cortar la grabación
    { id: 'panel', g: 'Ir a', label: 'Abrir el Panel de control (ojos, cámara, gráficos y todo lo demás)', f: ['panel de control', 'abre el panel de control', 'el panel de control', 'opciones', 'ajustes', 'configuracion', 'cuadro de mandos'], hacer: () => perezosa('panel.js', 'LumiPanel', (P) => P.abre()) },
    { id: 'ojos', g: 'Ir a', label: 'Calibrar los ojos y ver si la luz es buena', f: ['calibrar los ojos', 'calibra mis ojos', 'control con los ojos', 'manejar con los ojos', 'raton con los ojos'], hacer: () => perezosa('panel.js', 'LumiPanel', (P) => P.abre('ojos')) },
    { id: 'semblante', g: 'Aspecto', t: 1, label: 'Que Lumi me lea la cara (te pide permiso)', f: ['leeme la cara', 'lee mi cara', 'que lumi me lea la cara', 'mirame la cara', 'nota si me canso'], hacer: (on) => (!on && !window.LumiAcompana ? 'Ya estaba apagado.' : perezosa('acompana.js', 'LumiAcompana', (A) => (on ? A.enciende() : A.apaga()))) },
    { id: 'hiper', g: 'Ir a', label: 'Abrir los hipergráficos (la casita en 3D)', f: ['hipergraficos', 'modo hipergraficos', 'casita en 3d', 'casita en tres dimensiones', 'la casita 3d'], hacer: () => ventana('/mundo') },
    { id: 'aula', g: 'Ir a', label: 'Abrir el Aula', f: ['abre el aula', 'aula', 'panel del aula'], hacer: () => pulsa(boton(/^aula$|^\W*aula$/) || boton(/\baula\b/)) },
    { id: 'envivo', g: 'Ir a', label: 'Aula en vivo (subtítulos en los móviles)', f: ['en vivo', 'aula en vivo', 'subtitulos en directo', 'en directo', 'emitir'], hacer: () => pulsa('btnLive') },
    { id: 'compartir', g: 'Ir a', label: 'Compartir la clase', f: ['compartir', 'comparte', 'compartir clase', 'codigo qr', 'qr', 'compartir con los alumnos'], k: 'C', hacer: () => pulsa('btnShare') },
    { id: 'curso', g: 'Ir a', label: 'Cambiar de curso', f: ['cambiar de curso', 'cambia el curso', 'curso activo', 'otro curso'], hacer: () => pulsa(boton(/curso activo/)) },
    { id: 'lumi', g: 'Ir a', label: 'Abrir a Lumi', f: ['abre lumi', 'hablar con lumi', 'abrir lumi', 'llama a lumi', 'charlar con lumi', 'asistente'],
      hacer: () => { const A = window.AulaAssistant; if (!A) return 'Lumi no está disponible.'; A.open(); return true; } },
    { id: 'fin', g: 'Ir a', p: 1, label: 'Fin de clase (guarda y cierra la clase)', f: ['fin de clase', 'terminar la clase', 'termina la clase', 'cerrar la clase', 'finalizar clase', 'se acabo la clase', 'acabamos la clase'],
      hacer: () => pulsa('btnEndClass') },
    // Ayuda
    { id: 'estado', g: 'Ayuda', label: 'Decir el estado', f: ['estado', 'como va', 'como vamos', 'que esta pasando', 'en que estado estamos'],
      hacer: () => { const s = st(); if (!s) return 'No puedo leer el estado.'; const m = `Modo ${s.flavor}, ${s.session.active ? (s.session.paused ? 'sesión en pausa' : 'sesión grabando') : 'sin sesión en marcha'}, ${s.entries.length} fragmentos y ${s.speakers.length} personas inscritas.`;
        const sp = g('speak'); if (sp && !document.documentElement.matches('[data-aula-profile=sordera]')) sp(m); return { ok: true, msg: m }; } },
    { id: 'ayuda', g: 'Ayuda', label: 'Abrir la ayuda', f: ['ayuda', 'comandos', 'que puedo decir', 'atajos', 'que ordenes hay', 'lista de comandos', 'help'], k: '?',
      hacer: () => { const d = $('dlgHelp'); if (!d) return 'No encuentro la ayuda.'; if (!d.open) d.showModal(); return true; } },
    { id: 'tutorial', g: 'Ayuda', label: 'Tutorial narrado de la pantalla', f: ['tutorial', 'ensename la pantalla', 'explicame la pantalla', 'como funciona esto', 'guia', 'visita guiada', 'explicame la interfaz'], k: 'T',
      hacer: () => { tutorial(); return true; } },
    { id: 'ejemplo', g: 'Ayuda', label: 'Ver un ejemplo simulado', f: ['ejemplo', 'ensename un ejemplo', 'simulacion', 'demostracion', 'demo', 'clase de ejemplo'],
      hacer: () => { ejemplo(); return true; } },
  ];
  const POR_ID = Object.fromEntries(C.map((c) => [c.id, c]));
  C.forEach((c) => { c.fn = c.f.map((x) => prep(x)); c.ft = c.fn.map((x) => x.split(' ').filter((w) => !STOP.has(w))); });

  const OFF = /\b(desactiva\w*|apaga\w*|quita\w*|quitar|sin|no quiero|deja de|para de|cierra|oculta\w*|fuera|elimina)\b/;
  const SI = /^(si|vale|ok|okay|claro|confirmo|confirmar|hazlo|adelante|de acuerdo|correcto|eso|exacto|si por favor|venga)\b/;
  const NO = /^(no|cancela\w*|olvidalo|dejalo|nada|mejor no|ninguno|para)\b/;

  /* ── Interpretar: qué orden es (sin hacer nada) ────────────────────── */
  function puntua(c, t, toks) {
    let best = 0;
    c.fn.forEach((p, i) => {
      if ((' ' + t + ' ').includes(' ' + p + ' ')) {
        // una sola palabra dentro de una frase larga («…el apoyo visual…») no basta: como mucho, «¿querías decir…?»
        best = Math.max(best, p.includes(' ') || toks.length <= 2 ? 1 + p.length / 1000 : 0.7); return;
      }
      const pt = c.ft[i]; if (!pt.length) return;
      const m = pt.filter((w) => toks.some((x) => parecida(x, w))).length;
      const s = m === pt.length ? 0.9 - Math.max(0, toks.length - m - 2) * 0.06 : 0.75 * m / pt.length;
      best = Math.max(best, s);
    });
    return best;
  }
  function interpretar(texto) {
    const t = prep(texto).replace(/^(oye |hola )?lumi\b ?/, '');
    const toks = t.split(' ').filter((w) => w && !STOP.has(w));
    if (!t) return { cmd: null, score: 0, t, palabras: 0 };
    const res = C.map((c) => ({ c, s: puntua(c, t, toks) })).sort((a, b) => b.s - a.s);
    const [a, b] = res;
    const off = OFF.test(t);
    const out = { cmd: a.s >= 0.6 ? a.c : null, score: +a.s.toFixed(3), t, want: !off,
      alt: b && b.s >= 0.6 && (a.s >= 1 ? b.s >= 1 && a.s - b.s < 0.002 : a.s - b.s < 0.06) ? b.c : null, palabras: toks.length };
    return out;
  }

  /* ── Aviso visible de lo que se ha entendido ───────────────────────── */
  let toast = null; let toastT = 0; let callado = false;
  function aviso(oido, msg, tipo) {
    if (callado) return;
    if (!toast) {
      toast = document.createElement('div'); toast.id = 'aula-ordenes-aviso'; toast.setAttribute('role', 'status'); toast.setAttribute('aria-live', 'polite');
      document.documentElement.append(toast);   // fuera de <body>: el zoom de baja visión no lo descoloca
    }
    toast.className = 'ao-' + (tipo || 'ok');
    toast.innerHTML = '';
    if (oido) { const q = document.createElement('span'); q.className = 'ao-oido'; q.textContent = `🎤 «${String(oido).slice(0, 90)}»`; toast.append(q); }
    const m = document.createElement('b'); m.textContent = msg; toast.append(m);
    toast.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { toast.hidden = true; }, tipo === 'pregunta' ? 12000 : 5000);
    const ss = g('setStatus'); if (ss) try { ss(msg, tipo === 'error' ? 'err' : tipo === 'pregunta' ? 'warn' : 'ok'); } catch (e) { /* */ }
  }

  /* ── Procesar: entender, confirmar si hace falta y hacer ───────────── */
  let pend = null;
  function ejecutar(c, want, raw) {
    let r;
    try { r = c.hacer(want, raw); } catch (e) { r = 'No he podido hacerlo: ' + (e && e.message ? e.message : 'error'); }
    const ok = r === true || (r && r.ok);
    const msg = ok ? (r && r.msg) || `✔ ${c.t ? (want ? 'Activado: ' : 'Desactivado: ') : ''}${c.label}` : String(r);
    return { estado: ok ? 'hecho' : 'no', id: c.id, msg };
  }
  function procesar(texto, opt = {}) {
    const raw = String(texto || '').trim(); const t = prep(raw);
    if (!t) return { estado: 'nada', msg: '' };
    // 1) respuesta a una pregunta pendiente («¿querías decir…?»)
    if (pend && Date.now() < pend.hasta) {
      const p = pend;
      if (p.opciones) {          // dos posibilidades: «la primera», «la segunda» o el nombre de una
        const i = /\b(primer|1)\w*/.test(t) ? 0 : /\b(segund|2)\w*/.test(t) ? 1 : -1;
        const elegida = i >= 0 ? p.opciones[i] : p.opciones.find((c) => puntua(c, t, t.split(' ')) >= 0.6);
        if (elegida) { pend = null; const r = ejecutar(elegida, p.want, p.raw); aviso(raw, r.msg, r.estado === 'hecho' ? 'ok' : 'error'); return r; }
        if (NO.test(t)) { pend = null; aviso(raw, 'Vale, no hago nada.', 'info'); return { estado: 'cancelado', msg: 'Vale, no hago nada.' }; }
      } else if (SI.test(t)) { pend = null; const r = ejecutar(p.cmd, p.want, p.raw); aviso(raw, r.msg, r.estado === 'hecho' ? 'ok' : 'error'); return r; }
      else if (NO.test(t)) { pend = null; aviso(raw, 'Vale, no hago nada.', 'info'); return { estado: 'cancelado', msg: 'Vale, no hago nada.' }; }
      pend = null;
    }
    // spec 064: con el panel abierto basta decir lo que pone en un botón (grabando, con «Lumi» delante, como siempre)
    try { const LP = window.LumiPanel; if (LP && LP.abierto()) { if (opt.origen === 'voz' && opt.sesionActiva && !/^(oye |hola )?lumi\b/.test(t)) return { estado: 'ignorado', msg: '' }; const rp = LP.oir(raw); if (rp) return rp; } } catch (e) { /* */ }
    // spec 032: con el modo fácil abierto, primero entiende él («sí», «empezar», «terminar», «repite»…)
    try { const F = window.AulaFacil; if (F && (F.activo() || (F.eligiendo && F.eligiendo()))) { const rf = F.oir(raw, { origen: opt.origen }); if (rf) return rf; if (opt.origen === 'voz' && F.activo()) return { estado: 'ignorado', msg: '' }; } } catch (e) { /* */ }   // spec 048: en el modo fácil, el micrófono no pasa a las órdenes generales
    // spec 035: «soy Ana», «¿quién soy?», «olvídame»… (en clase, por voz, solo con «Lumi, …» delante)
    try { const JG = window.LumiJuegos; if (JG) { const rj = JG.oir(raw, { origen: opt.origen, sesionActiva: opt.sesionActiva }); if (rj) return rj; } } catch (e) { /* spec 036 */ }
    try { const Q = window.AulaQuien; if (Q) { const rq = Q.oir(raw, { origen: opt.origen, sesionActiva: opt.sesionActiva }); if (rq) return rq; } } catch (e) { /* */ }
    // 2) durante la clase, una frase larga sin «Lumi…» delante es la clase hablando, no una orden
    const llamada = /^(oye |hola )?lumi\b/.test(t);
    const r = interpretar(raw);
    if (opt.origen === 'voz' && opt.sesionActiva && !llamada && r.palabras > 4) return { estado: 'ignorado', msg: '' };
    if (!r.cmd) {
      if (opt.origen === 'voz' && (llamada || r.palabras <= 4) && r.score >= 0.35) aviso(raw, 'No te he entendido. Di «ayuda» para ver qué puedo hacer.', 'info');
      return { estado: 'nada', msg: 'No lo reconozco como una orden.', score: r.score };
    }
    const c = r.cmd;
    if (r.alt && r.alt.id !== c.id) {
      pend = { opciones: [c, r.alt], want: r.want, raw, hasta: Date.now() + 15000 };
      const msg = `¿Querías decir «${c.label}» o «${r.alt.label}»? Di «la primera» o «la segunda».`;
      aviso(raw, msg, 'pregunta'); return { estado: 'confirmar', msg, id: c.id };
    }
    if (c.p || r.score < 0.8) {
      pend = { cmd: c, want: r.want, raw, hasta: Date.now() + 15000 };
      const msg = c.p ? `«${c.label}». Esto no se puede deshacer. ¿Seguro? Di «sí» o «no».` : `¿Querías decir «${c.label}»? Di «sí» o «no».`;
      aviso(raw, msg, 'pregunta'); return { estado: 'confirmar', msg, id: c.id };
    }
    const out = ejecutar(c, r.want, raw);
    if (opt.aviso !== false) aviso(opt.origen === 'voz' || opt.origen === 'lumi' ? raw : '', out.msg, out.estado === 'hecho' ? 'ok' : 'error');
    return out;
  }
  function probar(texto) {
    const r = interpretar(texto);
    if (!r.cmd) return { texto: 'No lo reconozco como una orden. Lumi lo tomaría como una pregunta.', r };
    if (r.alt && r.alt.id !== r.cmd.id) return { texto: `Dudaría entre «${r.cmd.label}» y «${r.alt.label}», y te preguntaría cuál.`, r };
    const q = r.cmd.p ? ' Antes te pediría que dijeras «sí», porque no se puede deshacer.' : r.score < 0.8 ? ' No estoy segura: te preguntaría «¿querías decir…?».' : '';
    return { texto: `Haría: «${r.cmd.label}»${r.cmd.t ? (r.want ? ' (activar)' : ' (desactivar)') : ''}.${q}`, r };
  }

  /* ── Narrador común del tutorial y del ejemplo ──────────────────────── */
  const sinVoz = () => document.documentElement.matches('[data-aula-profile=sordera]') || localStorage.getItem('aula.assistant.mute') === '1' || !('speechSynthesis' in window);
  function decir(texto) {
    return new Promise((res) => {
      const ms = Math.max(2600, String(texto).length * 62);
      if (sinVoz()) { setTimeout(res, ms); return; }
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(texto.replace(/[«»]/g, '')); u.lang = 'es-ES';
        const v = speechSynthesis.getVoices().find((x) => /^es/i.test(x.lang)); if (v) u.voice = v;
        window.__aulaAssistantSpeaking = true;
        let hecho = false; const fin = () => { if (hecho) return; hecho = true; window.__aulaAssistantSpeaking = false; window.__aulaAssistantLastSpeech = Date.now(); res(); };
        u.onend = fin; u.onerror = fin; setTimeout(fin, ms + 9000);
        speechSynthesis.speak(u);
      } catch (e) { setTimeout(res, ms); }
    });
  }
  const callar = () => { try { speechSynthesis.cancel(); } catch (e) { /* */ } window.__aulaAssistantSpeaking = false; };

  /* ── Tutorial narrado por partes ───────────────────────────────────── */
  const PARTES = [
    { sel: '#appbar, header', t: 'La barra de arriba', d: 'Arriba tienes las herramientas de la clase: charlar con Lumi, la ayuda, compartir con los móviles, el curso, el aula en vivo y los paneles de Analytics, Estudio y Crónica. A la derecha, «Fin de clase» guarda todo.', di: 'abre analytics · compartir · fin de clase' },
    { sel: '#flavorBar', t: 'Los modos de presentación', d: 'Cinco formas de ver la misma clase: Académico es formal, Compañero es cercano, Descriptivo detalla lo visual, Visual pone el texto grande y Resumen deja solo lo esencial.', di: 'modo compañero · pon el modo amigo · siguiente modo' },
    { sel: '[data-set-theme]', up: 1, t: 'Tema, tamaño y modos especiales', d: 'Aquí eliges el tema oscuro, claro o de alto contraste, el tamaño de la letra, y modos especiales como transparente, subtítulos flotantes o iconos grandes.', di: 'modo claro · letra más grande · activa iconos grandes' },
    { sel: '#panelSesion', t: '1 · Sesión', d: 'Este es el panel principal. Iniciar empieza a escuchar la clase; puedes pausar, reanudar y detener. Debajo eliges qué escuchar y haces capturas de la pizarra.', di: 'empieza · pausa · sigue · para' },
    { sel: '#selSource', t: 'Qué escucha', d: 'Elige de dónde sale el sonido: el micrófono para una clase presencial, una pestaña o pantalla para un vídeo o clase online, o las dos cosas si comentas un vídeo.', di: 'escucha el micro · escucha la pantalla · las dos cosas' },
    { sel: '#btnFrame', t: 'Capturas de la pizarra', d: 'Capturar pizarra hace una foto y la describe. Auto-pizarra las hace sola cada cierto tiempo o solo cuando cambia la diapositiva.', di: 'haz una foto · activa la auto pizarra · cada minuto' },
    { sel: '#panelPersonas', t: '2 · Personas', d: 'Inscribe la voz de cada persona una sola vez, unos seis segundos hablando, y la app dirá quién habla en cada fragmento.', di: 'inscribe la voz de Ana · identifica a los hablantes' },
    { sel: '#panelVivo', t: '3 · Línea de tiempo', d: 'Aquí aparece todo lo que se dice y lo que se ve en la pizarra, en orden. Al terminar, Fusionar sesión lo junta en un resumen.', di: 'fusiona · haz el resumen · lee el resumen' },
    { sel: '#panelResumen', t: '4 · Resumen y exportación', d: 'El resumen final. Puedes descargarlo en Markdown, JSON o texto, copiarlo o imprimirlo.', di: 'exporta en markdown · cópialo · imprímelo' },
    { sel: '#btnVoice', t: 'Comandos de voz', d: 'Activa los comandos de voz y maneja todo hablando. Entiendo sinónimos; si dudo, te pregunto, y lo que borra siempre pide un sí. Durante la clase, empieza la orden con «Lumi» para que no la confunda con la clase.', di: 'Lumi, haz una foto · Lumi, pausa' },
    { sel: '#aula-assistant, #aula-assistant-fab', t: 'Lumi', d: 'Lumi te acompaña: repasa sesiones, responde preguntas, te enseña opciones y aplica perfiles de accesibilidad como baja visión, sordera o carga cognitiva. Con «Responder por voz» también acepta estas mismas órdenes.', di: 'perfil baja visión · repasa una sesión' },
  ];
  let tut = null;
  function burbuja() {
    let b = $('aula-tutorial');
    if (b) return b;
    b = document.createElement('div'); b.id = 'aula-tutorial'; b.setAttribute('role', 'dialog'); b.setAttribute('aria-label', 'Tutorial de la pantalla');
    b.innerHTML = '<p class="at-paso"></p><h3 class="at-t"></h3><p class="at-d"></p><p class="at-di"></p>' +
      '<div class="at-ctl"><button type="button" data-a="prev" aria-label="Anterior">⏮</button><button type="button" data-a="pausa">⏸ Pausar</button>' +
      '<button type="button" data-a="next" aria-label="Siguiente">⏭</button><button type="button" data-a="fin">✕ Salir</button></div>';
    document.documentElement.append(b);
    b.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]'); if (!a || !tut) return;
      const k = a.dataset.a;
      if (k === 'fin') return finTutorial();
      if (k === 'pausa') { tut.pausa = !tut.pausa; a.textContent = tut.pausa ? '▶ Seguir' : '⏸ Pausar'; if (tut.pausa) { tut.tok++; callar(); } else pasoTut(tut.i); return; }
      tut.pausa = false; b.querySelector('[data-a=pausa]').textContent = '⏸ Pausar';
      pasoTut(Math.max(0, Math.min(PARTES.length - 1, tut.i + (k === 'next' ? 1 : -1))));
    });
    b.addEventListener('keydown', (e) => { if (e.key === 'Escape') finTutorial(); e.stopPropagation(); });
    return b;
  }
  function objetivo(p) {
    const el = document.querySelector(p.sel);
    if (!el) return null;
    return p.up ? el.parentElement : el;
  }
  async function pasoTut(i) {
    if (!tut) return;
    tut.i = i; const tok = ++tut.tok; const p = PARTES[i]; const b = burbuja();
    document.querySelectorAll('.ao-foco').forEach((x) => x.classList.remove('ao-foco'));
    const el = objetivo(p);
    if (el) { el.classList.add('ao-foco'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    b.querySelector('.at-paso').textContent = `Parte ${i + 1} de ${PARTES.length}`;
    b.querySelector('.at-t').textContent = p.t; b.querySelector('.at-d').textContent = p.d;
    b.querySelector('.at-di').textContent = `🎤 Prueba a decir: ${p.di}`;
    await new Promise((r) => setTimeout(r, 450));
    if (!tut || tok !== tut.tok) return;
    colocar(b, el);
    if (tut.pausa) return;
    await decir(`${p.t}. ${p.d}`);
    if (!tut || tok !== tut.tok || tut.pausa) return;
    await new Promise((r) => setTimeout(r, 1200));
    if (!tut || tok !== tut.tok || tut.pausa) return;
    if (i + 1 < PARTES.length) pasoTut(i + 1); else { b.querySelector('.at-d').textContent = 'Fin del tutorial. Puedes repetir cualquier parte con ⏮ o salir. Di «ayuda» cuando quieras ver todas las órdenes.'; }
  }
  function colocar(b, el) {
    const W = innerWidth; const H = innerHeight; const bw = Math.min(380, W - 24);
    b.style.width = bw + 'px';
    if (!el) { b.style.left = (W - bw) / 2 + 'px'; b.style.top = '20vh'; return; }
    const r = el.getBoundingClientRect(); const bh = b.offsetHeight || 220;
    let x = r.right + 16; let y = Math.max(12, Math.min(H - bh - 12, r.top));
    if (x + bw > W - 12) { x = r.left - bw - 16; }
    if (x < 12) { x = Math.max(12, Math.min(W - bw - 12, r.left)); y = r.bottom + 12 + bh > H ? Math.max(12, r.top - bh - 12) : r.bottom + 12; }
    b.style.left = x + 'px'; b.style.top = y + 'px';
  }
  function tutorial(desde = 0) {
    const d = $('dlgHelp'); if (d && d.open) d.close();
    finEjemplo();
    tut = { i: desde, tok: 0, pausa: false };
    const b = burbuja(); b.hidden = false; b.querySelector('[data-a=pausa]').textContent = '⏸ Pausar';
    pasoTut(desde);
    setTimeout(() => { const n = b.querySelector('[data-a=next]'); if (n) n.focus(); }, 500);
  }
  function finTutorial() {
    if (!tut) return; tut = null; callar();
    document.querySelectorAll('.ao-foco').forEach((x) => x.classList.remove('ao-foco'));
    const b = $('aula-tutorial'); if (b) b.hidden = true;
  }

  /* ── Ejemplo simulado: una clase de mentira que no toca tus datos ─── */
  let demo = null;
  const GUION = [
    { voz: 'vamos a empezar', paso: 'start', d: 'El profesor dice «vamos a empezar». La app lo entiende como «Iniciar la sesión» y se pone a escuchar.' },
    { paso: 'frag', quien: '👩‍🏫 Prof. García', txt: 'Hoy vemos la fotosíntesis: cómo las plantas convierten la luz en energía.', d: 'Cada cosa que se dice aparece en la línea de tiempo, con quién lo ha dicho.' },
    { paso: 'frag', quien: '🙋 Lucía', txt: '¿Y la clorofila qué hace exactamente?', d: 'Si las voces están inscritas, la app reconoce quién habla.' },
    { voz: 'Lumi, saca una foto de la pizarra', paso: 'foto', d: 'Durante la clase, las órdenes empiezan por «Lumi». «Saca una foto de la pizarra» es «Capturar la pizarra».' },
    { paso: 'frag', quien: '🖼️ Pizarra', txt: 'Diagrama: luz + agua + CO₂ → glucosa + oxígeno, con la clorofila en el cloroplasto.', d: 'La foto se describe con palabras, para que también la sigan quienes no la ven.' },
    { voz: 'Lumi, para', paso: 'stop', d: '«Para» detiene la sesión.' },
    { voz: 'junta todo', paso: 'fuse', d: '«Junta todo» es lo mismo que «Fusionar sesión»: une lo dicho y lo visto en un resumen.' },
    { voz: 'léemelo', paso: 'leer', d: '«Léemelo» lee el resumen en voz alta.' },
    { voz: 'descárgalo en markdown', paso: 'export', d: 'Y «descárgalo en markdown» lo guarda como archivo. Así de sencillo.' },
    { voz: 'borra todo', paso: 'confirm', d: 'Lo que borra siempre pregunta antes: «¿Seguro? Di sí o no». Fin del ejemplo: nada de esto ha tocado tus sesiones.' },
  ];
  function ejemplo() {
    const d = $('dlgHelp'); if (d && d.open) d.close();
    finTutorial(); finEjemplo();
    const o = document.createElement('div'); o.id = 'aula-ejemplo'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Ejemplo simulado de una clase');
    o.innerHTML = '<div class="ae-caja"><div class="ae-cab"><b>▶️ Ejemplo simulado</b><span class="ae-nota">Una clase de mentira: no toca tus sesiones ni lo guardado.</span>' +
      '<button type="button" class="ae-x" aria-label="Cerrar el ejemplo">✕</button></div>' +
      '<p class="ae-narra" aria-live="polite"></p><p class="ae-voz" hidden></p>' +
      '<div class="ae-mini"><div class="ae-col"><h4>1 · Sesión</h4><div class="ae-btns"><span data-b="start">▶️ Iniciar</span><span data-b="stop">⏹️ Detener</span><span data-b="foto">📷 Pizarra</span></div><p class="ae-est">Listo</p></div>' +
      '<div class="ae-col ae-tl"><h4>3 · Línea de tiempo</h4><div class="ae-frags"><p class="ae-vacio">Aún no hay fragmentos.</p></div><div class="ae-btns"><span data-b="fuse">🧠 Fusionar</span><span data-b="leer">🔊 Leer</span></div></div>' +
      '<div class="ae-col"><h4>4 · Resumen</h4><div class="ae-res">El resumen aparecerá aquí.</div><div class="ae-btns"><span data-b="export">⬇️ Markdown</span></div></div></div>' +
      '<div class="ae-ctl"><button type="button" data-a="pausa">⏸ Pausar</button><button type="button" data-a="otra">↺ Otra vez</button><button type="button" data-a="fin">Cerrar</button></div></div>';
    document.documentElement.append(o);
    demo = { o, tok: 0, pausa: false, i: 0 };
    const cerrar = () => finEjemplo();
    o.querySelector('.ae-x').onclick = cerrar;
    o.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrar(); e.stopPropagation(); });
    o.querySelector('.ae-ctl').addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]'); if (!a || !demo) return;
      if (a.dataset.a === 'fin') return cerrar();
      if (a.dataset.a === 'otra') { finEjemplo(); ejemplo(); return; }
      demo.pausa = !demo.pausa; a.textContent = demo.pausa ? '▶ Seguir' : '⏸ Pausar';
      if (demo.pausa) { demo.tok++; callar(); } else correDemo(demo.i);
    });
    setTimeout(() => o.querySelector('[data-a=pausa]').focus(), 50);
    correDemo(0);
  }
  async function correDemo(i) {
    if (!demo) return;
    const tok = ++demo.tok; const o = demo.o; const q = (s) => o.querySelector(s);
    for (; i < GUION.length; i++) {
      demo.i = i; const p = GUION[i];
      if (p.voz) {
        const r = interpretar(p.voz);
        const v = q('.ae-voz'); v.hidden = false;
        v.textContent = `🎤 «${p.voz}» → ${r.cmd ? r.cmd.label : 'no lo entiendo'}`;
      } else q('.ae-voz').hidden = true;
      const pul = (b) => { const el = q(`[data-b="${b}"]`); if (el) { el.classList.add('ae-on'); setTimeout(() => el.classList.remove('ae-on'), 1400); } };
      if (p.paso === 'start') { pul('start'); q('.ae-est').textContent = '● Grabando'; q('.ae-est').classList.add('ae-rec'); }
      if (p.paso === 'stop') { pul('stop'); q('.ae-est').textContent = 'Detenida'; q('.ae-est').classList.remove('ae-rec'); }
      if (p.paso === 'foto') pul('foto');
      if (p.paso === 'frag') { const v = q('.ae-vacio'); if (v) v.remove(); const f = document.createElement('p'); f.className = 'ae-frag'; f.innerHTML = '<b></b> '; f.querySelector('b').textContent = p.quien; f.append(p.txt); q('.ae-frags').append(f); }
      if (p.paso === 'fuse') { pul('fuse'); q('.ae-res').textContent = 'Fotosíntesis: las plantas usan la luz, el agua y el CO₂ para fabricar glucosa y soltar oxígeno. La clorofila, en los cloroplastos, es la que capta la luz. Pregunta de Lucía: el papel de la clorofila.'; }
      if (p.paso === 'leer') pul('leer');
      if (p.paso === 'export') { pul('export'); q('.ae-res').append(Object.assign(document.createElement('p'), { className: 'ae-file', textContent: '📄 resumen_fotosintesis.md (simulado)' })); }
      if (p.paso === 'confirm') { const r = interpretar(p.voz); q('.ae-voz').textContent = `🎤 «${p.voz}» → ${r.cmd ? r.cmd.label : '…'} · ¿Seguro? Di «sí» o «no»`; }
      q('.ae-narra').textContent = p.d;
      await decir(p.d);
      if (!demo || tok !== demo.tok) return;
      await new Promise((r) => setTimeout(r, 900));
      if (!demo || tok !== demo.tok) return;
    }
    if (demo) demo.i = 0;
  }
  function finEjemplo() { if (!demo) return; const o = demo.o; demo = null; callar(); o.remove(); }

  /* ── Nueva ayuda (sustituye el contenido de «❓ Atajos») ─────────────── */
  const TECLAS = [['I', 'Iniciar / detener la sesión'], ['Espacio', 'Pausar / reanudar'], ['F', 'Capturar la pizarra'], ['X', 'Fusionar la sesión'],
    ['R', 'Leer el resumen'], ['M', 'Siguiente modo de presentación'], ['V', 'Activar / apagar los comandos de voz'], ['C', 'Compartir la clase'],
    ['T', 'Tutorial narrado'], ['+  /  −', 'Tamaño del texto'], ['?', 'Mostrar esta ayuda'], ['Esc', 'Cerrar ventanas, tutorial o ejemplo']];
  function montarAyuda() {
    const d = $('dlgHelp'); if (!d || d.dataset.ordenes) return;
    d.dataset.ordenes = '1'; d.classList.add('ao-ayuda');
    d.innerHTML = '';
    const h = (tag, attrs, html) => { const e = document.createElement(tag); Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v)); if (html !== undefined) e.innerHTML = html; return e; };
    d.append(h('h2', { id: 'dlgHelpTitle' }, 'Ayuda: teclado, voz y tutorial'));
    const tabs = h('div', { role: 'tablist', class: 'ao-tabs', 'aria-label': 'Partes de la ayuda' });
    const PEST = [['voz', '🎤 Voz'], ['probar', '🧪 Probar una frase'], ['tutorial', '🎓 Tutorial'], ['ejemplo', '▶️ Ejemplo'], ['teclado', '⌨️ Teclado']];
    const paneles = {};
    PEST.forEach(([id, txt], i) => {
      const b = h('button', { type: 'button', role: 'tab', id: 'aoTab_' + id, 'aria-controls': 'aoPan_' + id, 'aria-selected': String(i === 0), tabindex: i ? '-1' : '0', class: 'small sec' }, txt);
      tabs.append(b);
      paneles[id] = h('section', { role: 'tabpanel', id: 'aoPan_' + id, 'aria-labelledby': 'aoTab_' + id, class: 'ao-pan' });
      if (i) paneles[id].hidden = true;
    });
    const ver = (id) => { PEST.forEach(([k]) => { const on = k === id; $('aoTab_' + k).setAttribute('aria-selected', String(on)); $('aoTab_' + k).tabIndex = on ? 0 : -1; paneles[k].hidden = !on; }); };
    tabs.addEventListener('click', (e) => { const b = e.target.closest('[role=tab]'); if (b) ver(b.id.slice(6)); });
    tabs.addEventListener('keydown', (e) => {
      const ks = PEST.map(([k]) => k); const cur = ks.findIndex((k) => $('aoTab_' + k).getAttribute('aria-selected') === 'true');
      const j = e.key === 'ArrowRight' ? (cur + 1) % ks.length : e.key === 'ArrowLeft' ? (cur - 1 + ks.length) % ks.length : -1;
      if (j >= 0) { e.preventDefault(); ver(ks[j]); $('aoTab_' + ks[j]).focus(); }
    });
    d.append(tabs);
    // Voz
    const pv = paneles.voz;
    pv.append(h('p', { class: 'hint' }, 'Activa <b>🎤 Comandos de voz</b> (o la tecla V) y habla con naturalidad: entiendo sinónimos y errores pequeños. ' +
      'Si dudo, te pregunto «¿querías decir…?». Lo que borra o cierra la clase siempre pide un «sí». ' +
      '<b>Durante la clase</b>, empieza con «Lumi…» (por ejemplo «Lumi, haz una foto») o di frases cortas, para que no confunda la clase con una orden. ' +
      'Las mismas órdenes valen en el botón «Responder por voz» de Lumi.'));
    const busca = h('input', { type: 'search', placeholder: 'Buscar una orden (p. ej. «pizarra», «resumen», «letra»)', 'aria-label': 'Buscar una orden', class: 'ao-busca' });
    pv.append(busca);
    const lista = h('div', { class: 'ao-lista' });
    const grupos = [...new Set(C.map((c) => c.g))];
    grupos.forEach((gr) => {
      const box = h('div', { class: 'ao-grupo' }); box.append(h('h3', {}, gr));
      C.filter((c) => c.g === gr).forEach((c) => {
        const it = h('div', { class: 'ao-orden', 'data-q': norm(c.label + ' ' + c.f.join(' ')) });
        const ej = c.f.slice(0, 5).map((x) => `«${x}»`).join(', ');
        it.innerHTML = `<b></b>${c.p ? ' <span class="ao-peligro">pide «sí»</span>' : ''}${c.t ? ' <span class="ao-tog">activar / quitar</span>' : ''}${c.k ? ` <kbd>${c.k}</kbd>` : ''}<br><span class="hint"></span>`;
        it.querySelector('b').textContent = c.label; it.querySelector('.hint').textContent = ej + (c.f.length > 5 ? '…' : '');
        box.append(it);
      });
      lista.append(box);
    });
    busca.addEventListener('input', () => {
      const q = norm(busca.value);
      lista.querySelectorAll('.ao-orden').forEach((it) => { it.hidden = !!q && !q.split(' ').every((w) => it.dataset.q.includes(w)); });
      lista.querySelectorAll('.ao-grupo').forEach((gx) => { gx.hidden = ![...gx.querySelectorAll('.ao-orden')].some((x) => !x.hidden); });
    });
    pv.append(lista);
    // Probar
    const pp = paneles.probar;
    pp.append(h('p', { class: 'hint' }, 'Escribe lo que dirías en voz alta y te enseño qué haría, sin hacerlo. Si te convence, pulsa «Hacerlo».'));
    const fila = h('div', { class: 'row' });
    const inp = h('input', { type: 'text', placeholder: 'p. ej. «pon el modo amigo» o «saca una foto»', 'aria-label': 'Frase de prueba', class: 'ao-busca' });
    const bP = h('button', { type: 'button', class: 'small' }, 'Probar'); const bH = h('button', { type: 'button', class: 'small sec' }, 'Hacerlo');
    fila.append(inp, bP, bH); pp.append(fila);
    const sal = h('p', { class: 'ao-salida', 'aria-live': 'polite' }); pp.append(sal);
    const ejs = h('p', { class: 'hint' }, 'Ejemplos: ');
    ['empieza a grabar', 'quita la autopizarra', 'cada medio minuto', 'descriptivo', 'borra todo', 'no veo bien', 'qué tal el tiempo'].forEach((x) => {
      const b = h('button', { type: 'button', class: 'small sec ao-ej' }); b.textContent = x; b.onclick = () => { inp.value = x; prueba(); }; ejs.append(b, ' ');
    });
    pp.append(ejs);
    const prueba = () => { const r = probar(inp.value); sal.textContent = inp.value.trim() ? r.texto + (r.r && r.r.cmd ? ` (seguridad ${Math.round(Math.min(1, r.r.score) * 100)} %)` : '') : ''; };
    bP.onclick = prueba; inp.addEventListener('input', prueba);
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); prueba(); } });
    busca.addEventListener('keydown', (e) => e.stopPropagation());
    bH.onclick = () => { if (!inp.value.trim()) return; d.close(); const r = procesar(inp.value, { origen: 'texto' }); if (r.estado === 'nada') aviso(inp.value, r.msg, 'info'); };
    // Tutorial
    const pt = paneles.tutorial;
    pt.append(h('p', { class: 'hint' }, 'Lumi te explica la pantalla por partes, en voz alta, resaltando cada zona. Puedes pausar, saltar o salir cuando quieras (Esc).'));
    const bt = h('button', { type: 'button' }, '🎓 Empezar el tutorial desde el principio'); bt.onclick = () => tutorial(0); pt.append(bt);
    const ol = h('ol', { class: 'ao-partes' });
    PARTES.forEach((p, i) => { const li = h('li'); const b = h('button', { type: 'button', class: 'small sec' }); b.textContent = p.t; b.onclick = () => tutorial(i); li.append(b); ol.append(li); });
    pt.append(h('p', { class: 'hint' }, 'O elige una parte:'), ol);
    // Ejemplo
    const pe = paneles.ejemplo;
    pe.append(h('p', { class: 'hint' }, 'Una clase simulada de un minuto: verás cómo se inicia, cómo aparecen los fragmentos, la foto de la pizarra, el resumen y la exportación, y qué orden entiende la app con cada frase. No toca tus sesiones ni lo guardado.'));
    const be = h('button', { type: 'button' }, '▶️ Ver el ejemplo simulado'); be.onclick = () => ejemplo(); pe.append(be);
    // Teclado
    const pk = paneles.teclado; const km = h('div', { class: 'kmap' });
    TECLAS.forEach(([k, t]) => { km.append(h('kbd', {}, k)); const s = h('span'); s.textContent = t; km.append(s); });
    pk.append(km);
    PEST.forEach(([k]) => d.append(paneles[k]));
    const f = h('form', { method: 'dialog', class: 'row', style: 'margin-top:.9rem;justify-content:flex-end' }); f.append(h('button', { class: 'small' }, 'Cerrar')); d.append(f);
  }

  /* ── Estilos ─────────────────────────────────────────────────────────── */
  const CSS = `
#aula-ordenes-aviso,#aula-tutorial,#aula-ejemplo{font-family:"Segoe UI Variable Text","Inter",system-ui,-apple-system,"Segoe UI",sans-serif}
#aula-ordenes-aviso{position:fixed;top:.8rem;left:50%;transform:translateX(-50%);z-index:2147483200;max-width:min(40rem,calc(100vw - 2rem));
  background:#0b1224;color:#fff;border:2px solid #38bdf8;border-radius:14px;padding:.6rem 1rem;box-shadow:0 12px 30px rgba(0,0,0,.45);display:flex;flex-direction:column;gap:.15rem;font-size:1rem}
#aula-ordenes-aviso[hidden]{display:none}
#aula-ordenes-aviso .ao-oido{font-size:.85rem;opacity:.85}
#aula-ordenes-aviso.ao-error{border-color:#f87171}#aula-ordenes-aviso.ao-pregunta{border-color:#fbbf24}#aula-ordenes-aviso.ao-info{border-color:#97a3bb}
.ao-resalta{outline:4px solid #ffd43b!important;outline-offset:3px!important;box-shadow:0 0 0 10px rgba(255,212,59,.35)!important}
.ao-foco{outline:4px solid #ffd43b!important;outline-offset:6px!important;box-shadow:0 0 0 9999px rgba(3,7,18,.55)!important;position:relative;z-index:50;border-radius:14px}
#aula-tutorial{position:fixed;z-index:2147483100;background:#0f1730;color:#f2f4f7;border:2px solid #ffd43b;border-radius:16px;padding:1rem 1.1rem;box-shadow:0 16px 40px rgba(0,0,0,.5);font-size:1rem;line-height:1.5}
#aula-tutorial[hidden]{display:none}
#aula-tutorial .at-paso{margin:0;font-size:.8rem;color:#ffd43b;font-weight:700;letter-spacing:.04em;text-transform:uppercase}
#aula-tutorial .at-t{margin:.2rem 0 .4rem;font-size:1.15rem}#aula-tutorial .at-d{margin:0 0 .5rem}
#aula-tutorial .at-di{margin:0 0 .7rem;font-size:.9rem;color:#9fe0ff}
#aula-tutorial .at-ctl{display:flex;gap:.4rem;flex-wrap:wrap}
#aula-tutorial button,#aula-ejemplo button{font:inherit;font-size:.9rem;min-height:2.4rem;padding:.3rem .8rem;border-radius:10px;border:2px solid #9db0ff;background:transparent;color:#fff;cursor:pointer}
#aula-tutorial button:focus-visible,#aula-ejemplo button:focus-visible{outline:3px solid #ffd43b;outline-offset:2px}
#aula-ejemplo{position:fixed;inset:0;z-index:2147483100;background:rgba(3,7,18,.72);display:flex;align-items:center;justify-content:center;padding:1rem}
#aula-ejemplo .ae-caja{background:#0f1730;color:#f2f4f7;border:2px solid #38bdf8;border-radius:18px;width:min(60rem,100%);max-height:calc(100vh - 2rem);overflow:auto;padding:1rem 1.2rem;font-size:1rem}
#aula-ejemplo .ae-cab{display:flex;gap:.8rem;align-items:center;flex-wrap:wrap}#aula-ejemplo .ae-nota{font-size:.85rem;color:#b6bdcc}#aula-ejemplo .ae-x{margin-left:auto}
#aula-ejemplo .ae-narra{font-size:1.1rem;min-height:3.2em;margin:.7rem 0 .3rem;background:#1b2340;border-radius:12px;padding:.6rem .8rem}
#aula-ejemplo .ae-voz{margin:.2rem 0 .6rem;color:#ffd43b;font-weight:650}
#aula-ejemplo .ae-mini{display:grid;grid-template-columns:1fr 1.6fr 1.3fr;gap:.7rem}
@media (max-width:760px){#aula-ejemplo .ae-mini{grid-template-columns:1fr}}
#aula-ejemplo .ae-col{border:1px solid #33416b;border-radius:12px;padding:.6rem;background:#121a33}
#aula-ejemplo h4{margin:0 0 .4rem;font-size:.8rem;letter-spacing:.05em;text-transform:uppercase;color:#9fe0ff}
#aula-ejemplo .ae-btns{display:flex;flex-wrap:wrap;gap:.3rem;margin-top:.4rem}
#aula-ejemplo .ae-btns span{border:1px solid #475680;border-radius:9px;padding:.2rem .5rem;font-size:.85rem;transition:all .25s}
#aula-ejemplo .ae-btns span.ae-on{background:#38bdf8;color:#06101f;border-color:#38bdf8;transform:scale(1.08)}
#aula-ejemplo .ae-est.ae-rec{color:#f87171;font-weight:700}
#aula-ejemplo .ae-frag{margin:.3rem 0;padding:.35rem .5rem;border-left:3px solid #38bdf8;background:#16213a;border-radius:6px;font-size:.92rem;animation:ae-in .4s}
#aula-ejemplo .ae-file{color:#34d399;font-weight:650}
#aula-ejemplo .ae-ctl{display:flex;gap:.5rem;justify-content:flex-end;margin-top:.8rem}
@keyframes ae-in{from{opacity:0;transform:translateY(6px)}}
#dlgHelp.ao-ayuda{width:min(54rem,calc(100vw - 2rem));max-width:min(54rem,calc(100vw - 2rem));max-height:calc(100vh - 2rem)}
#dlgHelp .ao-tabs{display:flex;flex-wrap:wrap;gap:.35rem;margin:.4rem 0 .7rem}
#dlgHelp .ao-tabs [aria-selected=true]{background:var(--accent,#38bdf8);color:var(--on-accent,#06101f);border-color:transparent}
#dlgHelp .ao-busca{width:100%;margin:.3rem 0 .6rem;box-sizing:border-box}
#dlgHelp .row .ao-busca{flex:1 1 16rem;width:auto;margin:0}
#dlgHelp .ao-lista{display:grid;grid-template-columns:repeat(auto-fill,minmax(15rem,1fr));gap:.6rem;max-height:52vh;overflow:auto}
#dlgHelp .ao-grupo h3{font-size:.85rem;margin:.2rem 0 .3rem;color:var(--accent,#38bdf8)}
#dlgHelp .ao-orden{padding:.3rem 0;border-bottom:1px solid var(--border,#233050);font-size:.88rem}
#dlgHelp .ao-orden .hint{font-size:.8rem}
#dlgHelp .ao-peligro{font-size:.7rem;background:var(--err,#f87171);color:#fff;border-radius:6px;padding:0 .3rem}
#dlgHelp .ao-tog{font-size:.7rem;border:1px solid var(--border,#233050);border-radius:6px;padding:0 .3rem}
#dlgHelp .ao-salida{font-size:1.05rem;font-weight:650;min-height:1.6em}
#dlgHelp .ao-partes{display:flex;flex-wrap:wrap;gap:.35rem;padding:0;list-style:none}
#dlgHelp .ao-ej{margin:.15rem 0}`;
  const estilo = document.createElement('style'); estilo.id = 'aula-ordenes-css'; estilo.textContent = CSS; document.head.append(estilo);

  /* ── Autocomprobación (consola: AulaOrdenes.pruebas()) ──────────────── */
  const CASOS = [
    ['iniciar', 'iniciar'], ['vamos a empezar', 'iniciar'], ['empieza a grabar', 'iniciar'], ['arranca', 'iniciar'], ['lumi empieza', 'iniciar'],
    ['para', 'detener'], ['deja de grabar', 'detener'], ['detente', 'detener'], ['pausa', 'pausar'], ['espera un momento', 'pausar'],
    ['sigue', 'reanudar'], ['continua', 'reanudar'], ['quita la pausa', 'reanudar'], ['graba diez segundos', 'grabar10'],
    ['haz una foto', 'foto'], ['saca una foto de la pizarra', 'foto'], ['fotografía', 'foto'], ['pantallazo', 'foto'],
    ['activa la auto pizarra', 'autofoto'], ['quita las capturas automáticas', 'autofoto'], ['cada medio minuto', 'cada30'], ['cada dos minutos', 'cada120'],
    ['cuando cambie la diapositiva', 'alcambiar'], ['escucha el micro', 'micro'], ['usa el micrófono', 'micro'], ['escucha la pantalla', 'pantalla'],
    ['voy a comentar un vídeo', 'ambas'], ['las dos cosas', 'ambas'], ['identifica a los hablantes', 'hablantes'], ['inscribe la voz de Ana', 'inscribir'],
    ['cállate', 'silencio'], ['deja de hablar', 'silencio'], ['fusiona', 'fusionar'], ['junta todo', 'fusionar'], ['hazme un resumen', 'fusionar'],
    ['léeme el resumen', 'leer'], ['léelo', 'leer'], ['borra todo', 'limpiar'], ['exporta en markdown', 'markdown'], ['descárgalo en json', 'json'],
    ['cópialo', 'copiar'], ['imprímelo', 'imprimir'], ['modo académico', 'academico'], ['modo academiko', 'academico'], ['pon el modo amigo', 'companero'],
    ['modo compañero', 'companero'], ['quiero el modo visual', 'visual'], ['solo lo esencial', 'breve'], ['otro modo', 'siguientemodo'],
    ['modo oscuro', 'oscuro'], ['tema claro', 'claro'], ['alto contraste', 'contraste'], ['letra más grande', 'grande'], ['achica la letra', 'pequena'],
    ['activa el modo transparente', 'transparente'], ['ventana flotante', 'flotante'], ['botones grandes', 'iconos'], ['explica los botones', 'describe'],
    ['no veo bien', 'pvision'], ['perfil sordera', 'psordera'], ['no oigo', 'psordera'], ['me agobio', 'pcognitiva'], ['quita el perfil', 'pninguno'],
    ['abre analytics', 'analytics'], ['zona de estudio', 'estudio'], ['abre la crónica', 'cronica'], ['aula en vivo', 'envivo'], ['comparte la clase', 'compartir'],
    ['fin de clase', 'fin'], ['se acabó la clase', 'fin'], ['cómo vamos', 'estado'], ['qué puedo decir', 'ayuda'], ['tutorial', 'tutorial'], ['enséñame un ejemplo', 'ejemplo'],
    ['abre lumi', 'lumi'], ['cambia de curso', 'curso'], ['modo fácil', 'facil'], ['llévame de la mano', 'facil'], ['no sé usar esto', 'facil'],
  ];
  const NADA = ['qué tal el tiempo', 'la fotosíntesis ocurre en los cloroplastos', 'hoy hace calor', 'me gusta el chocolate', 'buenos días a todos', 'abrid el libro por la página veinte', 'cuántos años tienes'];
  function pruebas() {
    callado = true;
    try { return pruebas0(); } finally { callado = false; pend = null; }
  }
  function pruebas0() {
    const fallos = []; let ok = 0;
    CASOS.forEach(([f, id]) => { const r = interpretar(f); if (r.cmd && r.cmd.id === id) ok++; else fallos.push(`${f} → ${r.cmd ? r.cmd.id : '—'} (${r.score})`); });
    const fp = NADA.filter((f) => interpretar(f).cmd).map((f) => `${f} → ${interpretar(f).cmd.id}`);
    const off = [['quita las capturas automáticas', false], ['activa la auto pizarra', true], ['apaga el modo transparente', false]].every(([f, w]) => interpretar(f).want === w);
    const larga = procesar('vamos a empezar a hablar ahora del tema siguiente de la clase', { origen: 'voz', sesionActiva: true, aviso: false }).estado === 'ignorado';
    const peligro = (() => { const r = procesar('borra todo', { origen: 'texto' }); const c = procesar('no', { origen: 'texto' }); return r.estado === 'confirmar' && c.estado === 'cancelado'; })();
    const duda = (() => { const r = interpretar('descriptivo'); return !!(r.cmd && r.alt); })();
    return {
      ok: ok === CASOS.length && !fp.length && off && larga && peligro && duda,
      reconoce: `${ok}/${CASOS.length}`, fallos, falsosPositivos: fp, activarQuitar: off, claseLargaIgnorada: larga, pideSiAlBorrar: peligro, preguntaSiDuda: duda,
    };
  }

  const pendiente = () => !!(pend && Date.now() < pend.hasta);
  window.AulaOrdenes = { interpretar, procesar, probar, pendiente, catalogo: C, porId: POR_ID, tutorial, ejemplo, pruebas, norm };
  const iniciar = () => { try { montarAyuda(); } catch (e) { console.warn('[ordenes] ayuda', e); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (tut) finTutorial(); if (demo) finEjemplo(); } });
}());
