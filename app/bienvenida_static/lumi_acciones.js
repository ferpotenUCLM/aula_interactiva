/* Vida de Lumi (spec 021) · catálogo de acciones. Cada acción declara, para la mente (y la simulación):
 *   id, nombre, icono, horas [[desde, hasta, peso]] (fuera: peso fuera de horario), efectos (al terminar),
 *   porHora (mientras dura), dur (horas del juego, número o función), puede(ctx), aplica(W, ctx, r) (estado final del
 *   mundo, idempotente), rasgo (personalidad), emo {emoción: multiplicador}, base (número o función), duerme, comida…
 * y, para la escena, guion(A, ctx): la animación (se puede interrumpir: A.ir/A.esperar lanzan LV.Stop) y limpiar(A)
 * para dejar los objetos bien si se interrumpe. A es la «API de actor» que monta bienvenida.js. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.CATALOGO) return;
  const X = () => LV.X;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const enRango = (h, a, b) => (a <= b ? h >= a && h < b : h >= a || h < b);
  const SUCIO_X = LV.SUCIO_X || [320, 1100, 1560, 2470, 3010];   // las manchas que dibuja lumi_mundo
  const LIBROS = ['#e5484d', '#3b4cca', '#2f9e44', '#f59f00', '#9c36b5', '#1098ad'];

  /* ── Rutinas reutilizables ─────────────────────────────────────────────── */
  async function cocina(A, { anuncio, olor = ['♨️'], ms = 5000, cocinar = false }) {
    if (anuncio) A.di(anuncio);
    await A.salir();
    if (cocinar) A.set({ cocinando: true });
    const t0 = LV.ahora();
    while (LV.ahora() - t0 < ms) { A.puff(X().puerta - 20 + Math.random() * 40, 440, pick(olor), 30); await A.esperar(900); }
    A.set({ cocinando: false });
    await A.volver();
  }
  /** Siestecita en el sillón con duración (horas del juego). Al despertar mira la hora: de día sigue con su vida;
   *  si ya es de noche, «empalma» y devuelve 'noche' para que se vaya a dormir a su cama. */
  async function siestaSillon(A, { horas = 1 + Math.random() * 0.6, frase } = {}) {
    if (frase) A.di(frase);
    await A.sentar('sillon'); A.dormir(true);
    const h0 = A.hora();
    await A.hasta(() => ((A.hora() - h0 + 24) % 24) >= horas, 1e9, 400);
    const deNoche = A.noche() || A.hora() >= 21 || A.hora() < 6;
    A.dormir(false);
    A.pose('sit', 'estirar'); await A.esperar(900); await A.levantar(); A.pose();
    if (deNoche) {
      A.evento('sorpresa', 0.6); A.fx(['🌙', '❗'], 4, A.x(), 470);
      A.di(pick(['¡Uy! ¿Ya es de noche? Pues nada… ¡empalmo! A la cama. 😴🌙', '¿Las nueve pasadas? ¡Vaya siesta! Pues empalmo con la noche… 🌙', 'Uy, se me ha ido el santo al cielo… ¡empalmo y a la cama! 😅🌙']), { voz: true });
      await A.esperar(2600);
      return 'noche';
    }
    A.di(pick(['¡Qué siestecita más buena! 😌', '¡Como nuevo! ¿Qué hago ahora?', 'Uaaah… cinco minutitos más… no, ¡arriba! ☀️']));
    await A.esperar(1400);
    return 'dia';
  }
  LV.siestaSillon = siestaSillon;
  async function aLaCama(A) {
    await A.ir(X().cama + 20); A.cara(1);
    await A.tumbarse();
  }

  LV.CATALOGO = [
    {
      id: 'luz', nombre: 'Encender o apagar la luz', icono: '💡', dur: 0.4, base: 0, siempreQuePida: true,
      puede: (c) => c.necesitaLuz,
      aplica: (W, c) => { W.luz = c.noche; },
      async guion(A, c) {
        if (A.pedido && !c.necesitaLuz) {
          A.di(c.noche ? '¡De noche mejor con luz! 💡' : 'Ahora no hace falta: ¡ya entra la luz del sol! ☀️');
          await A.esperar(1800); return;
        }
        await A.ir(X().interruptor + 55); A.cara(-1);
        const noche = A.noche();                                // la hora de ahora, no la de cuando lo decidió
        if (A.W.luz === noche) return;
        A.pose('reach'); await A.esperar(450);
        A.set({ luz: noche }); A.fx(noche ? ['💡', '✨'] : ['☀️'], 4, X().interruptor, 440);
        A.di(noche ? '¡Uy, ya es de noche! ¡Clic! 💡' : '¡Ya es de día! Apago la luz, que hay que ahorrar. ☀️');
        await A.esperar(1300); A.pose();
      },
    },
    {
      id: 'dormir', nombre: 'Dormir en la cama', icono: '😴', duerme: true, base: 0.25, siempreQuePida: true,
      horas: [[21.5, 24, 3], [0, 6.5, 6]], fuera: 0,
      // antes de dormir, la rutina (pijama y dientes), salvo que esté agotado o sea muy tarde
      puede: (c) => !c.W.desvelado && (c.nec.energia < 10 || c.hora < 6.2 || (c.hora >= 21 && (c.hora >= 23.3 || c.nec.energia < 22 || (c.W.pijama && c.W.dientes.n && c.W.comidas.cena)))),
      porHora: { energia: 11 },
      dur: (c) => (c.hora >= 12 ? 24 - c.hora + 7 : Math.max(0.5, 7 - c.hora)),
      aplica: (W) => { Object.assign(W, { pijama: true, cama: 'deshecha', luz: false, radio: false, ordenador: false, flexo: false, recienDespierto: true }); },
      async guion(A) {
        if (!A.W.pijama) await LV.porId('ponerse_pijama').guion(A);
        if (A.W.luz) { await A.ir(X().interruptor + 55); A.cara(-1); A.pose('reach'); await A.esperar(400); A.set({ luz: false }); A.pose(); }
        A.di('A dormir… 🌙'); await aLaCama(A);
        A.set({ cama: 'deshecha', radio: false, ordenador: false, flexo: false });
        A.dormir(true);
        let ruido = A.W.linterna === A.W.dia;
        // duerme hasta la mañana (o hasta que tenga la energía llena ya de día)
        await A.hasta(() => {
          const h = A.hora(), n = A.mente.nec;
          if (!ruido && h > 1.5 && h < 4 && Math.random() < 0.004) { ruido = true; return 'ruido'; }
          return (h >= 7 && h < 12) || (h >= 6.3 && h < 12 && n.energia > 92) || (!A.noche() && n.energia >= 99);
        }, 1e9, 400).then(async (r) => {
          if (r !== 'ruido') return;
          // a media noche oye un ruido: se levanta con la linterna, investiga y vuelve a la cama
          A.set({ linterna: A.W.dia }); A.dormir(false); A.evento('sorpresa', 0.9); A.di('¿Eh? ¿Qué ha sido eso? 😮');
          await A.levantarseCama(); A.prop('linterna'); A.pose('linterna');
          await A.ir(X().estanteria + 120); await A.esperar(900); A.cara(-1); await A.esperar(900);
          A.di(A.W.libroSuelo ? '¡Michi! Era un libro… 😅' : 'Solo era el viento… 😅'); A.evento('alegria', 0.5);
          await A.esperar(1600); A.prop(null); A.pose();
          await aLaCama(A); A.dormir(true);
          await A.hasta(() => { const h = A.hora(); return (h >= 7 && h < 12) || (h >= 6.3 && h < 12 && A.mente.nec.energia > 92); }, 1e9, 400);
        });
        A.dormir(false); A.set({ recienDespierto: true });
        await A.levantarseCama();
        A.pose('estirar'); A.di(pick(['¡Buenos días! ☀️', '¡Aaaaah, qué bien he dormido!', '¡Arriba, que hay muchas cosas que hacer!'])); await A.esperar(1500); A.pose();
      },
      limpiar: (A) => A.dormir(false),
    },
    {
      id: 'siesta', nombre: 'Siestecita en el sillón', icono: '💤', duerme: true, opcional: true,
      horas: [[13.5, 17.5, 2.5]], fuera: 0.05, puede: (c) => c.nec.energia < 62 && c.hora > 12 && c.hora < 19.5 && !c.noche,
      porHora: { energia: 9 }, dur: 1.2, rasgo: 'dormilon', emo: { cansado: 2.5 },
      aplica: () => {},
      async guion(A) {
        if (await siestaSillon(A, { frase: 'Uaaah… una siestecita… 😴' }) === 'noche') A.mente.pedir('dormir');
      },
      limpiar: (A) => A.dormir(false),
    },
    {
      id: 'vestirse', nombre: 'Vestirse', icono: '👕', horas: [[6, 10.5, 3]], fuera: 0.6, dur: 0.4, base: 0.15,
      puede: (c) => c.W.pijama && c.hora >= 6 && c.hora < 20, efectos: { orden: 4 },
      aplica: (W) => { W.pijama = false; },
      async guion(A) { await A.ir(X().perchero + 60); A.cara(-1); A.pose('reach'); await A.esperar(500); A.fx(['✨', '👕'], 5, X().perchero + 40, 600); A.set({ pijama: false }); A.pose(); A.di('¡Listo para el día! 👕'); await A.esperar(1200); },
    },
    {
      id: 'ponerse_pijama', nombre: 'Ponerse el pijama', icono: '🌙', horas: [[20, 23.5, 4]], fuera: 0.1, dur: 0.4, base: 0.25,
      puede: (c) => !c.W.pijama && (c.hora >= 19.5 || c.hora < 3),
      aplica: (W) => { W.pijama = true; },
      async guion(A) { await A.ir(X().perchero + 60); A.cara(-1); A.pose('reach'); await A.esperar(500); A.fx(['✨', '🌙'], 5, X().perchero + 40, 600); A.set({ pijama: true }); A.pose(); A.di('¡Pijama puesto! 🌙'); await A.esperar(1100); },
    },
    {
      id: 'abrir_cortinas', nombre: 'Abrir las cortinas', icono: '🪟', horas: [[6, 11, 4]], fuera: 0.5, dur: 0.4, base: 0.2,
      puede: (c) => !c.W.cortinas && c.luzDia > 0.35 && c.hora < 18, efectos: { curiosidad: 5, orden: 3 },
      aplica: (W) => { W.cortinas = true; },
      async guion(A) {
        await A.ir(X().ventana); A.cara(1); A.pose('reach'); await A.esperar(400); A.set({ cortinas: true }); A.pose();
        const solSale = A.W.solSale; A.W.solSale = false;             // ha salido el sol y viene a dejarlo entrar
        const t = solSale && A.W.clima === 'sol' ? '¡Que entre el sol! Así da gusto. ☀️'
          : (A.hora() < 12 ? { sol: '¡Buenos días, sol! ☀️', nubes: 'Hoy está nublado… ☁️', lluvia: '¡Anda, llueve! 🌧️', tormenta: '¡Uy, qué tormenta! ⛈️' }
            : { sol: '¡Qué solecito hace! ☀️', nubes: 'Sigue nublado… ☁️', lluvia: 'Sigue lloviendo… 🌧️', tormenta: '¡Menuda tormenta! ⛈️' })[A.W.clima];
        A.di(t); A.evento(A.W.clima === 'sol' ? 'alegria' : 'curioso', 0.6); await A.esperar(1600);
      },
    },
    {
      id: 'cerrar_cortinas', nombre: 'Cerrar las cortinas', icono: '🪟', horas: [[19.5, 23.5, 4]], fuera: 0.2, dur: 0.4, base: 0.2,
      puede: (c) => c.W.cortinas && (c.hora >= 19.5 || c.hora < 5), efectos: { orden: 3 },
      aplica: (W) => { W.cortinas = false; },
      async guion(A) { await A.ir(X().ventana); A.cara(1); A.pose('reach'); await A.esperar(400); A.set({ cortinas: false }); A.pose(); A.di('Buenas noches, cielo. 🌙'); await A.esperar(1200); },
    },
    {
      id: 'hacer_cama', nombre: 'Hacer la cama', icono: '🛏️', horas: [[6.5, 11.5, 3]], fuera: 0.4, dur: 0.6, base: 0.12, emocionAlAcabar: 'orgullo',
      puede: (c) => c.W.cama === 'deshecha' && c.hora >= 6.5 && c.hora < 20.5, efectos: { orden: 18 },
      aplica: (W) => { W.cama = 'hecha'; W.recienDespierto = false; },
      async guion(A) {
        await A.ir(X().cama + 130); A.cara(-1); await A.agacharse();
        A.pose('agachar', 'barrer'); await A.esperar(1400); A.set({ cama: 'hecha' }); A.fx(['✨'], 5, X().cama, 700);
        A.pose(); await A.levantar(); A.di('¡Cama hecha! ✨'); await A.esperar(1100);
      },
    },
    {
      id: 'dientes', nombre: 'Lavarse los dientes', icono: '🪥', horas: [[7, 10.5, 3], [20.5, 23.8, 4]], fuera: 0.2, dur: 0.5, base: 0.22,
      puede: (c) => (enRango(c.hora, 7, 11) && !c.W.dientes.m) || (enRango(c.hora, 20.5, 24) && !c.W.dientes.n && c.W.comidas.cena), efectos: { orden: 5 },
      aplica: (W, c) => { if (c.hora < 15) W.dientes.m = true; else W.dientes.n = true; },
      async guion(A) {
        await cocina(A, { anuncio: 'Voy a lavarme los dientes… 🪥', olor: ['🪥', '🫧', '✨'], ms: 3500 });
        A.di('¡Dientes relucientes! ✨😁'); await A.esperar(1200);
      },
    },
    {
      id: 'desayunar', nombre: 'Desayunar', icono: '🥣', comida: true, horas: [[7, 10.5, 4]], fuera: 0, dur: 0.8, base: 0.2,
      puede: (c) => !c.W.comidas.desayuno && c.hora >= 6.5 && c.hora < 11.5, efectos: { hambre: 40, energia: 6 },
      aplica: (W) => { W.comidas.desayuno = true; W.suciedad = Math.min(5, W.suciedad + 0.5); },
      async guion(A) { await cocina(A, { anuncio: '¡A desayunar! 🥣', olor: ['🥣', '🥛', '🍞'], ms: 5000 }); A.di('¡Qué desayuno tan rico! 😋'); A.evento('alegria', 0.6); await A.esperar(1200); },
    },
    {
      id: 'comer', nombre: 'Cocinar y comer', icono: '🍝', comida: true, horas: [[12.5, 15.5, 4]], fuera: 0, dur: 1, base: 0.2,
      puede: (c) => !c.W.comidas.comida && c.hora >= 12 && c.hora < 16.5, efectos: { hambre: 45 }, porHora: { diversion: 2 },
      aplica: (W) => { W.comidas.comida = true; W.suciedad = Math.min(5, W.suciedad + 1); W.quemado = false; },
      async guion(A) {
        const quema = Math.random() < 0.25;
        A.set({ quemado: quema });
        await cocina(A, { anuncio: 'Hoy cocino yo: ¡macarrones! 🍝', olor: quema ? ['💨', '🔥', '💨'] : ['♨️', '🍝', '🧀'], ms: 6000, cocinar: true });
        if (quema) { A.evento('enfado', 0.7); A.di('¡Grrr, se me ha quemado! 🔥'); await A.esperar(1500); A.evento('alegria', 0.6); A.di('Bueno… ¡macarrones crujientes! 😅'); await A.esperar(1500); }
        else { A.di('¡Me han salido buenísimos! 😋'); A.evento('orgullo', 0.6); await A.esperar(1300); }
        A.set({ quemado: false });
      },
      limpiar: (A) => A.set({ cocinando: false, quemado: false }),
    },
    {
      id: 'cenar', nombre: 'Cenar', icono: '🍲', comida: true, horas: [[19.5, 22.5, 4]], fuera: 0, dur: 0.9, base: 0.2,
      puede: (c) => !c.W.comidas.cena && c.hora >= 19 && c.hora < 23.5, efectos: { hambre: 40 },
      aplica: (W) => { W.comidas.cena = true; W.suciedad = Math.min(5, W.suciedad + 0.5); },
      async guion(A) { await cocina(A, { anuncio: 'Hora de cenar… ¡sopita! 🍲', olor: ['🍲', '♨️'], ms: 5000, cocinar: true }); A.di('Mmm, qué calentita. 😌'); await A.esperar(1200); },
      limpiar: (A) => A.set({ cocinando: false }),
    },
    {
      id: 'picar', nombre: 'Picar algo', icono: '🍎', opcional: true, horas: [[10, 20.5, 1]], fuera: 0, dur: 0.4, base: 0, rasgo: 'gloton', emo: { hambre: 2 },
      puede: (c) => c.nec.hambre < 45 && c.hora >= 10 && c.hora < 21, efectos: { hambre: 16, diversion: 3 },
      aplica: (W) => { W.suciedad = Math.min(5, W.suciedad + 0.3); },
      async guion(A) { const f = pick(['🍎', '🍌', '🍪', '🧀']); await cocina(A, { anuncio: 'Tengo un poquito de hambre… 🤔', olor: [f], ms: 2200 }); A.fx([f, '😋'], 4, A.x(), 480); A.di('Ñam. ' + f); await A.esperar(1100); },
    },
    {
      id: 'chocolate', nombre: 'Tomar un chocolate', icono: '☕', horas: [[15.5, 20, 1.5]], fuera: 0.2, dur: 0.8, base: 0.1, rasgo: 'gloton',
      efectos: { energia: 8, diversion: 6, hambre: 6 }, puede: (c) => c.hora >= 9 && c.hora < 21,
      aplica: (W) => { W.suciedad = Math.min(5, W.suciedad + 0.2); },
      async guion(A) {
        await A.ir(X().puerta); await A.salir(); await A.esperar(2000);
        A.prop('taza'); A.pose('hold'); await A.volver();
        await A.ir(X().ventana + 60); A.cara(-1); A.di('¡Un chocolate calentito! ☕');
        A.pose('drink'); await A.esperar(1300); A.pose('hold'); await A.esperar(600); A.pose('drink'); await A.esperar(1100);
        A.pose(); A.prop(null); A.evento('calma', 0.6);
      },
    },
    {
      id: 'dar_comer_gato', nombre: 'Dar de comer a Michi', icono: '🐟', dur: 0.5,
      base: (c) => (c.W.gatoPide ? 0.8 : 0.05), puede: (c) => c.W.cuenco < 35 || c.W.gatoPide, efectos: { compania: 10, orden: 2 }, siempreQuePida: true,
      aplica: (W) => { W.cuenco = 100; W.gatoPide = false; },
      async guion(A) {
        if (A.W.gatoPide) A.di('¡Ya voy, Michi, ya voy! 🐟'); else A.di('¡Michi, a comer! 🐟');
        await A.ir(X().cuenco + 70); A.cara(-1);
        A.prop('bolsa'); A.pose('feed'); await A.esperar(700);
        for (let i = 0; i < 6; i++) A.puff(X().cuenco - 10 + Math.random() * 20, 790, '•', 22);
        await A.esperar(600); A.set({ cuenco: 100, gatoPide: false }); A.gato.llamarAComer();
        A.pose(); A.prop(null); A.evento('carino', 0.6);
        await A.esperar(900); A.di('Ñam, ñam… ¡le encanta! 😻'); await A.esperar(1500);
      },
    },
    {
      id: 'agua_gato', nombre: 'Agua para Michi', icono: '💧', opcional: true, dur: 0.3, base: 0.1,
      puede: (c) => c.W.agua < 30, efectos: { compania: 3, orden: 3 },
      aplica: (W) => { W.agua = 100; },
      async guion(A) { await A.ir(X().agua + 60); A.cara(-1); A.pose('feed'); A.puff(X().agua, 790, '💧', 26); await A.esperar(900); A.set({ agua: 100 }); A.pose(); },
    },
    {
      id: 'mimar_gato', nombre: 'Mimar a Michi', icono: '💛', dur: 0.5, base: 0.05, emo: { triste: 2.2, carino: 1.6, aburrido: 1.4 },
      efectos: { compania: 16, diversion: 5 }, siempreQuePida: true,
      aplica: () => {},
      async guion(A) {
        A.gato.hacer('quieto'); await A.esperar(300);
        const p = A.gato.posicion(), lado = p.x < 1900 ? 1 : -1;
        await A.ir(p.x + 95 * lado); A.cara(-lado);
        await A.agacharse(); A.pose('agachar', 'feed'); A.gato.mimos();
        A.di(pick(['¿Quién es un gatito bonito? 💛', 'Prrrr… 💛', '¡Te quiero, Michi! 💛'])); A.evento('carino', 0.9);
        await A.esperar(2400); A.pose(); await A.levantar();
      },
    },
    {
      id: 'jugar_gato', nombre: 'Jugar con Michi', icono: '🧶', horas: [[15, 19.5, 2.5]], fuera: 0.5, dur: 0.9, base: 0.05,
      efectos: { diversion: 28, compania: 14, energia: -5 }, emo: { aburrido: 1.8, triste: 1.6 },
      aplica: () => {},
      async guion(A) {
        A.di('¡Michi! ¿Jugamos? 🧶');
        await A.ir(A.mundo.pelotaX + 80); A.cara(-1);
        for (let i = 0; i < 2; i++) {
          A.pose('reach'); await A.esperar(300); A.pose('lanzar');
          A.mundo.pelota(Math.max(X().plantaA + 70, Math.min(X().plantaB - 70, A.x() - 160 - Math.random() * 180)));   // siempre dentro de la alfombra A.gato.hacer('jugar');
          A.di(pick(['¡Corre, Michi!', '¡Atrápala!', '¡Bien hecho! 😹'])); A.evento('alegria', 0.8);
          await A.esperar(2600); A.pose();
          await A.ir(A.mundo.pelotaX + 90); A.cara(-1);
        }
      },
    },
    {
      id: 'leer_periodico', nombre: 'Leer el periódico', icono: '📰', horas: [[7.5, 12.5, 2.5]], fuera: 0.1, dur: 1, base: 0.12, rasgo: 'curioso',
      efectos: { curiosidad: 22 }, puede: (c) => c.hora >= 7 && c.hora < 14 && c.W.leido !== c.W.dia,
      aplica: (W) => { W.leido = W.dia; },
      async guion(A) {
        await A.ir(X().mesita - 20); A.cara(1); A.pose('reach'); await A.esperar(400); A.oculta('.periodico', true); A.pose();
        await A.sentar('sillon'); A.pose('sit', 'read');
        const S = A.saber && Math.random() < 0.4 ? A.saber.elegir('periodico') : null;     // spec 023: algo de tus clases
        const n = S ? `«Últimas noticias: ${S.term}». ¡Eso sale en tus apuntes! 📰` : pick(['«Los alumnos aprenden un montón». ¡Normal! 📰', '«Descubren un planeta con forma de rosquilla». ¡Hala! 🍩', '«Un gato aprende a tocar el piano». Michi, toma nota. 🎹', '«Mañana, sol y sonrisas». ¡Bien! ☀️']);
        A.di('A ver qué dice hoy el periódico… ' + n);
        await A.esperar(5500); A.pose('sit'); await A.levantar(); A.oculta('.periodico', false);
      },
      limpiar: (A) => A.oculta('.periodico', false),
    },
    {
      id: 'leer_libro', nombre: 'Leer un libro', icono: '📖', horas: [[10, 13, 1.5], [15, 21, 1.8]], fuera: 0.3, dur: 1.2, base: 0.1, rasgo: 'curioso',
      efectos: { curiosidad: 30, diversion: 6 }, emo: { curioso: 1.8 },
      aplica: () => {},
      async guion(A) {
        await A.ir(X().estanteria + 70); A.cara(-1); A.pose('reach'); await A.esperar(500);
        const col = pick(LIBROS); A.libro(col); A.set({ libroFuera: true }); A.pose();
        const S = A.saber ? A.saber.elegir('leer') : null;              // spec 023: un libro sobre tus clases (sin datos: lo de siempre)
        if (S) A.conConcepto(S.term);
        A.di(!S ? pick(['¿Cuál leo hoy? ¡Este de dinosaurios! 🦕', '¡Un libro de planetas! 🪐', 'Cuentos de piratas… ¡arrr! 🏴‍☠️'])
          : S.cur ? `Me preguntaba qué tiene que ver «${S.cur.a}» con «${S.cur.b}»… ¡a investigar! 🔎`
            : pick([`¡Este va de ${S.topic || 'tus apuntes'}! «${S.term}» 📘`, `Hoy leo sobre «${S.term}». 📗`]));
        await A.sentar('sillon'); A.pose('sit', 'leer');
        if (!S) { await A.esperar(6500); A.evento('curioso', 0.5); A.di('¡Qué interesante! 🤓'); await A.esperar(1500); }
        else {
          await A.esperar(3000);
          if (S.ensenar && await A.ayudaPosible()) {                         // no lo entiende: te pide que se lo expliques
            A.di(`Mmm… «${S.term}»… esto no lo acabo de entender. 🤔`); await A.esperar(1800);
            await A.pideExplicacion(S);
          } else {
            A.di(S.cur ? `¡Ya sé! Salen juntos en tus clases. «${S.cur.otro.term}»: ${LV.cortaDef(S.cur.otro.definition, 14)}. 🤓`
              : `«${S.term}»: ${S.corta}. ¡Qué interesante! 🤓`);
            A.evento('curioso', 0.5); await A.esperar(5000);
          }
          A.recordar('leido', `leí sobre «${S.term}»`, { emo: 0.2, peso: 0.3, clase: true });
        }
        A.pose('sit'); await A.levantar();
        await A.ir(X().estanteria + 70); A.cara(-1); A.pose('reach'); await A.esperar(400); A.set({ libroFuera: false }); A.pose();
      },
      limpiar: (A) => A.set({ libroFuera: false }),
    },
    {
      id: 'leer_cama', nombre: 'Leer en la cama', icono: '📚', horas: [[21, 23.9, 3]], fuera: 0, dur: 0.8, base: 0.22, rasgo: 'curioso',
      puede: (c) => c.W.pijama && (c.hora >= 21 || c.hora < 1), efectos: { curiosidad: 15, energia: 2 },
      aplica: () => {},
      async guion(A) {
        A.libro(pick(LIBROS)); await A.sentar('cama'); A.pose('sit', 'leer');
        A.di('Un capítulo más y a dormir… 📚'); await A.esperar(5500); A.poseAdd('bostezo'); await A.esperar(1300); A.poseAdd('bostezo', false);
        A.pose('sit'); await A.levantar();
      },
    },
    {
      id: 'estudiar', nombre: 'Estudiar en el ordenador', icono: '💻', horas: [[9.5, 13, 3], [16, 18.5, 1.5]], fuera: 0.2, dur: 1.4, base: 0.12, rasgo: 'curioso',
      efectos: { curiosidad: 32 }, porHora: { diversion: -3, energia: -3 },
      aplica: (W) => { W.ordenador = false; W.flexo = false; },
      async guion(A) {
        await A.sentar('escritorio'); A.set({ ordenador: 'estudio', flexo: A.luzDia() < 0.6 });
        A.pose('sit', 'teclear');
        const S = A.saber ? A.saber.elegir('estudiar') : null;          // spec 023: lo que a ti te toca repasar
        if (S) A.conConcepto(S.term);
        A.di(!S ? pick(['Hmm… ¿cómo funcionan los volcanes? 🌋', 'Repasando las tablas… 7×8 = 56 ✏️', 'Hoy toca la fotosíntesis 🌱'])
          : S.base ? `Repaso «${S.term}»: creo que es la base de «${S.base}». 🧱` : pick([`Hoy repaso «${S.term}». 💻`, `A ver… «${S.term}». ¿Cómo era? 🤔`]));
        await A.esperar(5000);
        if (LV.sorpresaLibre && LV.sorpresaLibre('teclado', A) && Math.random() < 0.35) {   // easter egg: Michi en el teclado
          A.marcarSorpresa('teclado'); A.gato.hacer('teclado');
          await A.hasta(() => A.gato.estado === 'teclado' && A.gato.posicion().y < 700, 9000, 200);
          A.pose('sit'); A.expr('sorpresa'); await A.esperar(700);
          for (let i = 0; i < 3; i++) { A.puff(X().monitor + 20 + i * 15, 585, pick(['ñññññ', 'gggggg', 'zzzzzzz', 'jjjjj']), 20); await A.esperar(450); }
          A.di(pick(['¡Michi! ¡Me has escrito «ññññññññ» en los deberes! 🙀', '¡Noo! ¡Que has borrado tres páginas! 🙀', '¿«gggggggg»? Michi, eso no es una respuesta. 😹']), { voz: true });
          await A.esperar(2400); A.expr(null); A.di('Bueno… dicen que los gatos son muy listos. 😅'); A.pose('sit', 'teclear'); await A.esperar(3000);
        }
        const ayuda = S && (await A.ayudaPosible()) ? await A.pideAyuda(S) : null;   // a veces te pide ayuda (si no contestas, sigue)
        if (!ayuda) { A.evento('orgullo', 0.6); A.di(S ? `¡Ajá! ¡Ya entiendo «${S.term}»! 💡` : '¡Ajá! ¡Ya lo entiendo! 💡'); }
        await A.esperar(2500);
        A.set({ ordenador: false, flexo: false }); A.pose('sit'); await A.levantar();
      },
      limpiar: (A) => A.set({ ordenador: false, flexo: false }),
    },
    {
      id: 'videojuego', nombre: 'Jugar a un videojuego', icono: '🎮', horas: [[15, 21, 2.5]], fuera: 0.2, dur: 1.2, base: 0.1,
      efectos: { diversion: 32, curiosidad: 4 }, porHora: { energia: -4 }, emo: { aburrido: 1.8 },
      aplica: (W) => { W.ordenador = false; },
      async guion(A) {
        await A.sentar('escritorio'); A.set({ ordenador: 'juego' }); A.prop('mando'); A.pose('sit', 'jugar');
        A.di('¡Una partidita! 🎮'); await A.esperar(3500);
        const gana = Math.random() < 0.65;
        A.evento(gana ? 'alegria' : 'enfado', 0.7); A.di(gana ? '¡Toma! ¡Nivel superado! 🏆' : '¡Nooo, me han pillado! 😤'); await A.esperar(2500);
        A.set({ ordenador: false }); A.prop(null); A.pose('sit'); await A.levantar();
      },
      limpiar: (A) => A.set({ ordenador: false }),
    },
    {
      id: 'regar', nombre: 'Regar las plantas', icono: '🪴', horas: [[8, 19, 1.5]], fuera: 0.3, dur: 0.7,
      base: (c) => 0.05 + Math.max(0, 50 - Math.min(...c.W.plantas.map((p) => p.agua))) / 50 * 0.7,
      puede: (c) => Math.min(...c.W.plantas.map((p) => p.agua)) < 50 && c.luzDia > 0.2, efectos: { orden: 6 }, siempreQuePida: true,
      aplica: (W) => { W.plantas.forEach((p) => { p.agua = 100; }); },
      async guion(A) {
        await A.ir(X().ventana + 70); A.cara(1); A.pose('reach'); await A.esperar(400); A.oculta('.regadera', true); A.prop('regadera'); A.pose('carga');
        await A.ir(X().plantaA + 75); A.cara(-1); A.pose('regar'); await A.esperar(1500); A.W.plantas[0].agua = 100; A.sync(); A.pose();
        await A.ir(X().plantaB - 75); A.cara(1); A.pose('regar'); await A.esperar(1500); A.W.plantas[1].agua = 100; A.sync(); A.pose();
        const flor = A.W.plantas.some((p) => p.crece >= 80);
        A.di(flor ? '¡Mira qué flor tan bonita! 🌸' : '¡A crecer, plantitas! 🌱'); if (flor) A.evento('orgullo', 0.7);
        await A.ir(X().ventana + 70); A.cara(1); A.pose('reach'); await A.esperar(300); A.prop(null); A.oculta('.regadera', false); A.pose();
      },
      limpiar: (A) => A.oculta('.regadera', false),
    },
    {
      id: 'pintar', nombre: 'Pintar un cuadro', icono: '🎨', horas: [[15, 19.5, 2.5], [10, 13, 1]], fuera: 0.2, dur: 1.3, base: 0.08, rasgo: 'artista',
      efectos: { diversion: 30 }, porHora: { energia: -2, orden: -4 }, emo: { alegria: 1.3, aburrido: 1.5 },
      aplica: (W) => { W.cuadro = Math.min(100, W.cuadro + 30); if (W.cuadro >= 100) { W.cuadros += 1; W.cuadro = 0; } },
      async guion(A) {
        await A.ir(X().caballete - 85); A.cara(1); A.prop('pincel'); A.pose('pintar');
        A.di(pick(['Hoy pinto un paisaje… 🎨', 'Un poco de azul por aquí… 🖌️', '¡Inspiración! ✨']));
        for (let i = 0; i < 4; i++) { await A.esperar(1600); A.set({ cuadro: Math.min(100, A.W.cuadro + 8) }); A.fx(['🎨', '✨'], 1, X().caballete, 600); }
        A.pose(); A.prop(null);
        if (A.W.cuadro >= 100) {
          A.evento('orgullo', 1); A.di('¡Terminado! ¡Mi obra maestra! 🖼️', { voz: true }); await A.esperar(2500);
          A.set({ cuadro: 0, cuadros: A.W.cuadros + 1 });
        } else { A.di('Mañana lo sigo. 🙂'); await A.esperar(1000); }
      },
    },
    {
      id: 'musica', nombre: 'Música y bailar', icono: '🎵', horas: [[16, 21, 2.5], [10, 12, 1]], fuera: 0.3, dur: 1.1, base: 0.08,
      efectos: { diversion: 30, compania: 3 }, porHora: { energia: -5 }, emo: { alegria: 1.5, aburrido: 1.8, triste: 1.3 },
      aplica: (W) => { W.radio = false; },
      async guion(A) {
        await A.ir(X().mesita - 30); A.cara(1); A.pose('reach'); await A.esperar(400); A.set({ radio: true }); A.pose();
        A.di('¡Música, maestro! 🎶'); A.evento('alegria', 0.8);
        await A.ir(X().ventana - 40); A.cara(-1); A.pose('bailar');   // la alfombra es la pista de baile
        await A.esperar(4500); A.cara(1); await A.esperar(4500); A.cara(-1); await A.esperar(3000);
        A.pose();
        // spec 038b: la radio sigue con su canción (mínimo 1 minuto) y se apaga sola al acabar; sin sonido, Lumi la apaga como antes
        const S = window.LumiVida && window.LumiVida.sonido;
        if (!(S && S.activo())) { await A.ir(X().mesita - 30); A.cara(1); A.pose('reach'); await A.esperar(400); A.set({ radio: false }); A.pose(); }
      },
      limpiar: (A) => A.set({ radio: false }),
    },
    {
      id: 'mirar_ventana', nombre: 'Mirar por la ventana', icono: '🪟', horas: [[7, 20, 1.3], [20, 23, 0.8]], fuera: 0.3, dur: 0.6, base: 0.12,
      efectos: { curiosidad: 14, compania: 2 }, emo: { aburrido: 1.6, triste: 1.5, curioso: 1.5 },
      puede: (c) => c.W.cortinas || c.noche,
      aplica: () => {},
      async guion(A) {
        await A.ir(X().ventana); A.cara(1); A.mirarA(X().ventana, 220); A.mirando(true);
        const h = A.hora(), cl = A.W.clima;
        const t = A.noche() ? (cl === 'sol' || cl === 'nubes' ? '¡Cuántas estrellas! ✨' : 'Qué oscuro está todo… 🌧️')
          : cl === 'lluvia' ? '¡Cómo llueve! 🌧️ Las gotas hacen carreras.' : cl === 'tormenta' ? '¡Qué tormenta! ⛈️' : h < 11 ? 'Seguro que pasan pajaritos… 🐦' : cl === 'nubes' ? 'Esa nube parece un dinosaurio. ☁️🦕' : '¡Qué día tan bonito! ☀️';
        A.di(t); A.evento('curioso', 0.5);
        const cu = A.saber && !A.noche() && Math.random() < 0.3 ? A.saber.curiosidad() : null;   // spec 023: curiosidad
        if (cu) {
          await A.esperar(2500);
          A.di(cu.tipo === 'suelto' ? `💭 ¿Y «${cu.a}»? Nunca lo has relacionado con nada… Me lo apunto.` : `💭 ¿Qué tendrá que ver «${cu.a}» con «${cu.b}»? Lo buscaré en un libro.`);
          await A.esperar(2500);
        } else await A.esperar(5000);
        A.mirando(false);
      },
      limpiar: (A) => A.mirando(false),
    },
    {
      id: 'barrer', nombre: 'Barrer', icono: '🧹', dur: 0.8, base: 0.1, siempreQuePida: true, opcional: true,
      puede: (c) => c.W.suciedad >= 2.5 || c.W.libroSuelo, efectos: { orden: 28 },
      aplica: (W) => { W.suciedad = 0; W.libroSuelo = false; },
      async guion(A) {
        if (A.W.libroSuelo) { await A.ir(X().estanteria + 95); A.cara(-1); await A.agacharse(); A.set({ libroSuelo: false }); A.di('¡Michi, otra vez tirando libros! 😾'); await A.esperar(1200); await A.levantar(); }
        if (A.W.suciedad < 0.5) return;
        A.di('¡Hora de barrer! 🧹'); await A.ir(X().escoba - 40); A.cara(1); A.oculta('.escoba', true); A.prop('escoba'); A.pose('carga');
        const xs = SUCIO_X.slice(0, Math.round(A.W.suciedad)).sort((a, b) => b - a);
        for (const x of xs) { await A.ir(x + 30); A.pose('barrer'); await A.esperar(1100); A.set({ suciedad: Math.max(0, A.W.suciedad - 1) }); A.puff(x, 820, '💨', 26); A.pose(); }
        A.set({ suciedad: 0 }); await A.ir(X().escoba - 40); A.cara(1); A.prop(null); A.oculta('.escoba', false); A.pose();
        A.di('¡Todo limpito! ✨'); A.evento('orgullo', 0.6); await A.esperar(1100);
      },
      limpiar: (A) => A.oculta('.escoba', false),
    },
    {
      id: 'recoger', nombre: 'Recoger', icono: '🗑️', opcional: true, horas: [[9, 20, 1.3]], fuera: 0.3, dur: 0.5, base: 0.12,
      puede: (c) => c.W.suciedad >= 1 && c.W.suciedad < 2.5, efectos: { orden: 12 },
      aplica: (W) => { W.suciedad = Math.max(0, W.suciedad - 1.2); },
      async guion(A) {
        const x = SUCIO_X[Math.max(0, Math.round(A.W.suciedad) - 1)];
        await A.ir(x + 40); A.cara(-1); await A.agacharse(); A.set({ suciedad: Math.max(0, A.W.suciedad - 1) }); await A.levantar();
        await A.ir(X().papelera - 60); A.cara(1); A.pose('feed'); A.puff(X().papelera, 760, '🗑️', 24); await A.esperar(600); A.pose();
      },
    },
    {
      // easter egg: Michi se ha hecho caca en mitad del salón (lo provoca el gato: opcional, en la simulación no sale)
      id: 'recoger_caca', nombre: 'Recoger la caca de Michi', icono: '💩', dur: 0.5, opcional: true, siempreQuePida: true, sinPensar: true,
      base: (c) => (c.W.caca ? 25 : 0), repetible: true, puede: (c) => !!c.W.caca, efectos: { orden: 10 },   // urgente: antes que nada
      aplica: (W) => { W.caca = null; },
      async guion(A) {
        if (!A.W.caca) { A.di('¿Caca? ¡Aquí no hay ninguna caca! 😅'); await A.esperar(1600); return; }
        const x = A.W.caca;
        A.di(pick(['Vale, vale… voy a por una bolsita. 😩', 'Esto no venía en el folleto de adoptar un gato… 🙄', '¿Por qué siempre me toca a mí? 😫']));
        await A.ir(X().papelera - 60); A.cara(1); A.pose('reach'); await A.esperar(500); A.prop('bolsita'); A.pose('carga');
        const lado = A.x() > x ? 1 : -1;
        if (Math.random() < 0.3) {                               // a veces la pisa por el camino
          await A.ir(x); A.expr('enfado'); A.di('¡¡NOOO!! ¡La he pisado! 🤢', { voz: true, prioridad: true });
          for (let i = 0; i < 4; i++) await A.brinco(26, 140);
          A.puff(x, 790, '🤢', 30); await A.esperar(700);
        }
        await A.ir(x + 80 * lado); A.cara(-lado); A.expr('enfado'); A.puff(A.x(), 560, '🤢', 30);
        A.di(pick(['Respira por la boca, Lumi… respira por la boca… 😵', 'Puaaaj… 🤢', 'Con cariño, Michi, pero esto huele fatal. 🤢']));
        await A.agacharse(); await A.esperar(800); A.set({ caca: null }); A.puff(x, 800, '✨', 24); await A.levantar(); A.pose('carga');
        await A.ir(X().papelera - 60); A.cara(1); A.pose('feed'); A.puff(X().papelera, 760, '🗑️', 26); await A.esperar(600); A.prop(null); A.pose();
        A.di('¡Y ahora a lavarse bien las manos! 🧼'); await A.salir();
        for (let i = 0; i < 4; i++) { A.puff(X().puerta - 20 + Math.random() * 40, 440, '🫧', 28); await A.esperar(600); }
        await A.volver(); A.expr(null);
        A.di(pick(['Michi, tú y yo tenemos que hablar del arenero. 😾', '¡Listo! Casa limpia otra vez. ✨', 'Mañana te compro un arenero de lujo, pero úsalo, ¿eh? 😹']));
        A.evento('orgullo', 0.5); await A.esperar(1800);
      },
      limpiar: (A) => { A.prop(null); A.expr(null); },
    },
    {
      id: 'quieto', nombre: 'A su aire', icono: '🙂', dur: 0.35, base: 0.02, repetible: true, opcional: true,
      aplica: () => {},
      async guion(A) {
        if (Math.random() < 0.5) await A.ir(400 + Math.random() * (X().mesita - 400));
        await A.micro(); await A.esperar(600 + Math.random() * 1200);
      },
    },
  ];
  LV.porId = (id) => LV.CATALOGO.find((a) => a.id === id);
  /** Qué acción lanza tocar cada objeto de la casa. */
  LV.OBJETO_ACCION = (obj, c) => ({
    luz: 'luz', cama: c.noche ? 'dormir' : 'hacer_cama', pijama: c.W.pijama ? 'vestirse' : 'ponerse_pijama', libros: 'leer_libro',
    escritorio: c.hora >= 15 ? 'videojuego' : 'estudiar', ventana: !c.W.cortinas && !c.noche ? 'abrir_cortinas' : 'mirar_ventana', planta: 'regar', gato: 'dar_comer_gato', sillon: 'leer_libro',
    periodico: 'leer_periodico', radio: 'musica', pintar: 'pintar', escoba: 'barrer', cocina: 'picar', caca: 'recoger_caca',
  }[obj]);
})();
