/* Spec 036 · la tienda de la casa: decoraciones para la habitación de Lumi (las de temporada, solo en su época).
 * Se paga con las monedas de la hucha de Lumi (las que ganas jugando). Nada de dinero real ni de premios al azar. */
(function () {
  'use strict';
  const LJ = window.LumiJuegos; if (!LJ) return;
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const cuando = (it) => { const [m, d] = it.t[0].split('-').map(Number); return `${d} de ${MESES[m - 1]}`; };

  LJ.tienda = (cuerpo, { h, fmt, Son, toast, anuncia, J, rehacer }) => {
    const st = LJ.st.get(), monedas = LJ.hucha.ver();
    const ahora = LJ.DECOR.filter((it) => it.t && LJ.enTemporada(it));
    const casa = LJ.DECOR.filter((it) => !it.t);
    const otras = LJ.DECOR.filter((it) => it.t && !LJ.enTemporada(it));
    const carta = (it) => {
      const tiene = !!st.decor[it.id], puesto = tiene && !st.quitados[it.id], fuera = it.t && !LJ.enTemporada(it), llega = monedas >= it.p;
      const b = h('button', { type: 'button', class: 'lj-carta', disabled: fuera && !tiene ? true : null, 'aria-label': `${it.n}. ${tiene ? (puesto ? 'Puesto en la casa' : 'Guardado') : fuera ? 'Fuera de temporada' : it.p + ' monedas'}`,
        onclick: () => {
          if (tiene) { if (st.quitados[it.id]) delete st.quitados[it.id]; else st.quitados[it.id] = 1; LJ.st.save(); Son.sfx('boton'); anuncia(st.quitados[it.id] ? 'Guardado' : 'Puesto en la casa'); rehacer(); return; }
          if (!llega) { Son.sfx('mal'); toast(`Te faltan ${it.p - monedas} 🪙. ¡Juega un poco más!`); return; }
          if (!LJ.hucha.gastar(it.p)) { toast('No hay monedas suficientes.'); return; }
          st.decor[it.id] = Date.now(); delete st.quitados[it.id]; LJ.st.save();
          Son.sfx('record'); J.confeti(J.W / 2, J.H * 0.35, 70); toast(`🎉 ¡${it.i} ${it.n}! Ya está en la casa de Lumi.`); anuncia(`Has comprado ${it.n}`);
          try { LJ.pintarCasa(); } catch (e) { /* */ }
          window.dispatchEvent(new CustomEvent('lumi:decor', { detail: { id: it.id, nombre: it.n } }));
          setTimeout(rehacer, 900);
        } },
      h('span', { class: 'lj-i', 'aria-hidden': 'true', text: it.i }), h('span', { text: it.n }),
      h('small', { text: tiene ? (puesto ? '✅ En la casa (toca para guardar)' : '📦 Guardado (toca para poner)') : fuera ? `🔒 Vuelve el ${cuando(it)}` : `${llega ? '🪙' : '🔒 🪙'} ${it.p}` }));
      return b;
    };
    cuerpo.append(h('p', { class: 'lj-nota', text: `Lumi tiene ${fmt(monedas)} 🪙. Lo que compres aparece en su casa. Lumi también ahorra para sus propios caprichos 😉` }));
    if (ahora.length) cuerpo.append(h('h3', { text: '✨ Solo en esta temporada' }), h('div', { class: 'lj-rejilla' }, ahora.map(carta)));
    cuerpo.append(h('h3', { text: '🏠 Para la casa' }), h('div', { class: 'lj-rejilla' }, casa.map(carta)));
    if (otras.length) cuerpo.append(h('h3', { text: '🗓️ Otras temporadas' }), h('div', { class: 'lj-rejilla' }, otras.map(carta)));
  };
})();
