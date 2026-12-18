/* Vida de Lumi (spec 021 §16) · easter eggs: sorpresas graciosas que salen de vez en cuando, sin avisar.
 *   Al azar (entre acción y acción): estornudo gigante, hipo (Michi se lo quita de un susto), tropezón con la pelota,
 *   baile a escondidas (si le miras, le pillas) y charla con la planta.
 *   Las provoca Michi (lumi_gato.js): la caca de después de comer (Lumi la recoge con una bolsita: acción
 *   'recoger_caca'), la hora loca de madrugada y sentarse en el teclado mientras Lumi estudia.
 *   Secreta: la fiesta 🪩 (código Konami ↑↑↓↓←→←→BA o tocar a Lumi 5 veces seguidas).
 * Cada sorpresa: { id, nombre, icono, cada (horas del juego entre dos iguales), peso, puede(ctx), guion(A, ctx), limpiar(A) }. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.SORPRESAS) return;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const X = () => LV.X;
  const ahora = (W, hora) => W.dia * 24 + hora;

  LV.SORPRESAS = [
    {
      id: 'estornudo', nombre: 'Estornudo gigante', icono: '🤧', cada: 14, peso: (c) => 1 + (c.W.suciedad >= 2 ? 1.5 : 0),
      puede: (c) => !c.noche,
      async guion(A, c) {
        const d = A.cuerpo.L.dir;
        A.expr('sorpresa'); A.di('A… a…'); await A.esperar(800);
        A.di('Aaa… aaaa…'); await A.cuerpo.tween({ rot: 8 * d }, 500, undefined, A.ok); await A.esperar(500);
        A.di('¡¡AAACHÍÍÍS!! 🤧', { voz: true, prioridad: true });
        await A.cuerpo.tween({ rot: -14 * d }, 110, undefined, A.ok);
        A.puff(A.x() + 110 * d, 560, '💨', 60); A.fx(['💨', '✨'], 6, A.x() + 120 * d, 560);
        const g = A.gato.posicion();
        if (Math.abs(g.x - A.x()) < 900) A.gato.asustar(A.x());     // Michi pega un bote y se va corriendo
        await A.cuerpo.tween({ rot: 0 }, 300, undefined, A.ok); A.expr(null); await A.esperar(700);
        A.di(c.W.suciedad >= 2 ? 'Uy… cuánto polvo hay por aquí. Habrá que barrer. 🧹'
          : pick(['¡Salud! … Gracias, Lumi. De nada, Lumi. 😅', '¡Perdón, Michi! No era un monstruo, era yo. 😅', 'Creo que he despertado a los vecinos… 🙊']));
        A.evento('alegria', 0.5); await A.esperar(2200);
      },
      limpiar: (A) => { A.expr(null); A.cuerpo.L.rot = 0; A.cuerpo.render(); },
    },
    {
      id: 'hipo', nombre: 'Hipo', icono: '😮', cada: 20, peso: 1, puede: (c) => !c.noche,
      async guion(A) {
        const hip = async (n) => { for (let i = 0; i < n; i++) { await A.esperar(800 + Math.random() * 700); await A.brinco(24, 110); A.puff(A.x(), 500, '¡hip!', 24); } };
        await hip(2); A.di('Ay… tengo hipo… ¡hip! 😩'); await hip(2);
        A.di('Truco: aguantar la respiración…'); await A.esperar(900);
        A.expr('hambre'); A.puff(A.x(), 470, '😤', 26); await A.esperar(2600); A.expr(null);
        A.di('¡Pfffff! … ¡hip! 😫'); await hip(1);
        // Michi al rescate: se acerca por detrás y… ¡¡MIAU!!
        let susto = false;
        A.gato.darSusto(A.cuerpo.L.dir).then(() => { susto = true; });
        await A.hasta(() => susto, 12000, 120);
        if (susto) {
          A.expr('sorpresa'); A.fx(['❗', '❗', '💥'], 5, A.x(), 430); await A.brinco(80, 200);
          A.di('¡¡AAAAH!! … ¡Anda! ¡Se me ha quitado el hipo! ¡Gracias, Michi! 😹', { voz: true, prioridad: true });
          A.evento('alegria', 0.8, { compania: 8 });
        } else A.di('Bueno… ya se irá solo. ¡Hip! 😅');
        await A.esperar(2600); A.expr(null);
      },
      limpiar: (A) => A.expr(null),
    },
    {
      id: 'tropiezo', nombre: 'Tropezón con la pelota', icono: '🧶', cada: 16, peso: 1, puede: (c) => !c.noche || c.W.luz,
      async guion(A) {
        const px = A.mundo.pelotaX, desde = A.x() < px ? px - 280 : px + 280;
        await A.ir(desde); A.di(pick(['La, la, la… 🎶', 'Tralará, tralarí… 🎵', '♪ Hoy es un gran día… ♪']));
        await A.ir(px + (A.x() < px ? -40 : 40));
        const d = A.cuerpo.L.dir;
        A.expr('sorpresa'); A.di('¡¡UAAAAH!!', { voz: true, prioridad: true });
        A.mundo.pelota(Math.max(X().plantaA + 70, Math.min(X().plantaB - 70, px + 200 * d)));
        if (LV.sonido) LV.sonido.efecto('e_tropiezo');                // spec 038
        await A.cuerpo.tween({ rot: 82 * d, y: 868, x: A.x() + 60 * d }, 380, undefined, A.ok);
        A.fx(['💫', '⭐', '💫'], 7, A.x() + 170 * d, 760);
        A.gato.hacer('frotar');                                     // Michi viene a ver qué ha pasado
        await A.esperar(1700); A.di('Estoy bien… ¡estoy bien! 😵‍💫'); await A.esperar(1500);
        await A.cuerpo.tween({ rot: 0, y: 820 }, 450, undefined, A.ok); A.expr(null);
        A.di(pick(['Michi… ¿no podías dejar tus juguetes en su sitio? 😾', 'Nadie ha visto eso. NADIE. 😳', '¡Diez puntos en gimnasia artística! 🤸']));
        A.evento('alegria', 0.4); await A.esperar(2200);
      },
      limpiar: (A) => { A.expr(null); Object.assign(A.cuerpo.L, { rot: 0, y: 820 }); A.cuerpo.render(); },
    },
    {
      id: 'baile_escondidas', nombre: 'Baile a escondidas', icono: '🕺', cada: 18, peso: 1.3,
      puede: (c) => (c.sinMirar || 0) > 20 && !(c.noche && !c.W.luz),
      async guion(A) {
        await A.ir(X().ventana - 40); A.cara(1);
        await A.mirarAlrededor(); A.di('¿Nadie mira? … Vale. 😏'); await A.esperar(1300);
        const t0 = LV.ahora(); let pillado = false;
        A.pose('bailar'); A.di(pick(['♪ Muévete, Lumi, muévete… ♪ 🕺', '♪ Soy el rey de la pista… ♪ 🕺', '♪ Paso a la izquierda, paso a la derecha… ♪']));
        for (let i = 0; i < 12 && !pillado; i++) {
          A.puff(A.x() + (Math.random() - 0.5) * 160, 520, pick(['♪', '♫', '🎵']), 30);
          if (i === 5) A.cara(-A.cuerpo.L.dir);
          await A.esperar(500);
          pillado = A.miradoDesde(t0);
        }
        A.pose();
        if (pillado) {
          A.expr('sorpresa'); A.fx(['❗', '😳'], 4, A.x(), 430); await A.esperar(600); A.expr('carino');
          A.di(pick(['¡¿Me estabas mirando?! 😳 … ¡Eran estiramientos! ¡Estiramientos!', '¡Eh! ¡Eso era un baile secreto! 😳 No se lo cuentes a nadie, ¿vale?']), { voz: true, prioridad: true });
          A.evento('carino', 0.7, { compania: 10 });
        } else A.di('Nadie me ha visto. Perfecto. 😎');
        await A.esperar(2800); A.expr(null);
      },
      limpiar: (A) => { A.pose(); A.expr(null); },
    },
    {
      id: 'charla_planta', nombre: 'Charla con la planta', icono: '🌱', cada: 22, peso: 0.8, puede: (c) => !c.noche,
      async guion(A) {
        const i = Math.random() < 0.5 ? 0 : 1, x = i ? X().plantaB : X().plantaA, lado = i ? -1 : 1;
        await A.ir(x + 90 * lado); A.cara(-lado); await A.agacharse();
        A.di('Hola, plantita. ¿Qué tal tu día? 🌱'); await A.esperar(2200);
        A.di('… ¿Ah, sí? … ¡No me digas! 😮'); await A.esperar(2200);
        A.di(pick(['Dicen que si les hablas, crecen más. Yo por si acaso… 🤷', 'Eres muy buena escuchando, ¿sabes? 💚']));
        A.puff(x, 650, '🌸', 30); A.W.plantas[i].crece = Math.min(100, A.W.plantas[i].crece + 5); A.sync();
        await A.esperar(2200); await A.levantar();
      },
    },
    {
      id: 'fiesta', nombre: 'Fiesta secreta', icono: '🪩', cada: 0, peso: 0, secreta: true,
      async guion(A) {
        A.di('¡¡HAS ENCONTRADO LA FIESTA SECRETA!! 🪩🕺', { voz: true, prioridad: true });
        A.disco(true); A.gato.hacer('fiesta');
        await A.ir(X().ventana); A.cara(1); A.pose('bailar'); A.expr('alegria');
        for (let i = 0; i < 18; i++) {
          A.puff(X().ventana - 260 + Math.random() * 520, 420 + Math.random() * 200, pick(['♪', '♫', '🎵', '✨', '🪩']), 32);
          if (i % 6 === 5) A.cara(-A.cuerpo.L.dir);
          await A.esperar(500);
        }
        A.pose(); A.disco(false); A.expr(null);
        A.di('¡Uf! ¡Qué fiestón! Esto queda entre tú, Michi y yo. 🤫'); A.evento('alegria', 1, { diversion: 30, compania: 15 });
        await A.esperar(2600);
      },
      limpiar: (A) => { A.disco(false); A.pose(); A.expr(null); },
    },
  ];
  LV.sorpresaPorId = (id) => LV.SORPRESAS.find((s) => s.id === id);

  /** ¿Ha pasado bastante desde la última vez que salió esta sorpresa? (para las que provocan otros módulos). */
  LV.sorpresaLibre = (id, A, cada = 16) => {
    const W = A.W, t = ahora(W, A.hora()), u = (W.sorpresas || {})[id];
    return u == null || t - u >= cada;
  };
  LV.marcarSorpresa = (W, id, hora) => {
    W.sorpresas = W.sorpresas || {}; W.sorpresas[id] = ahora(W, hora); W.ultSorpresa = ahora(W, hora);
    if ((LV.sorpresaPorId(id) || {}).nivel === 4) W.nivel4Dia = W.dia;   // nivel 4: como mucho uno al día
    if (LV.albumApuntar) LV.albumApuntar(id);
  };

  /** Entre acción y acción: ¿toca una sorpresa? Como mucho una cada 3,5 h del juego (35 s) y con suerte. */
  LV.sorpresaToca = (c, azar = Math.random) => {
    const W = c.W, t = ahora(W, c.hora);
    if (W.ultSorpresa != null && t - W.ultSorpresa < 3.5) return null;
    if (azar() > 0.2 * (LV.factorRareza ? LV.factorRareza(c) : 1)) return null;   // spec 024: hay días más raros que otros (caos)
    const nivel = c.nivelSurreal ?? 1;                     // los surrealistas se desbloquean con el tiempo (lumi_surreal.js)
    const cands = LV.SORPRESAS.filter((s) => !s.secreta && (s.nivel || 1) <= nivel && !(s.nivel === 4 && W.nivel4Dia === W.dia)
      && (W.sorpresas?.[s.id] == null || t - W.sorpresas[s.id] >= s.cada) && (!s.puede || s.puede(c)));
    if (!cands.length) return null;
    const pesos = cands.map((s) => (typeof s.peso === 'function' ? s.peso(c) : s.peso ?? 1));
    let x = azar() * pesos.reduce((a, b) => a + b, 0);
    for (let i = 0; i < cands.length; i++) { if ((x -= pesos[i]) <= 0) return cands[i]; }
    return cands[cands.length - 1];
  };
})();
