/* La consola de Michi (spec 028 · parte C): «michi, debuggea» / «michi, simulemos».
 *   En la conversación Michi puede mentir; aquí no: la consola es la verdad.
 *   Pestañas: Estado · Objetivos (planificador A* hacia cada objetivo, con probabilidad y coste) · Simulaciones (la vida de
 *   Lumi, Monte Carlo de sus planes, tus próximas acciones con el gemelo, «¿y si…?») · Rutinas (todas las de depuración y
 *   más) · Pruebas (en el navegador, ✔/✖) · Todo (objetivos, leyes, misterios, planes, registros: qué falta).
 *   No guarda nada propio. No llama a Groq. */
(function () {
  'use strict';
  const LV = (window.LumiVida = window.LumiVida || {});
  if (LV.abrirConsolaMichi) return;
  const CSS = `
.lv-con{position:fixed;inset:3vh 3vw;z-index:2147483601;background:#0b0f0c;color:#b9f5c4;border:1px solid #2f5a3a;border-radius:.8rem;box-shadow:0 20px 60px #000c;display:flex;flex-direction:column;font:13px/1.45 ui-monospace,Consolas,monospace}
.lv-con header{display:flex;gap:.5rem;align-items:center;padding:.5rem .8rem;border-bottom:1px solid #2f5a3a;flex-wrap:wrap}
.lv-con header b{color:#ff6a5a}.lv-con .tabs{display:flex;gap:.3rem;flex-wrap:wrap}
.lv-con button{background:#12211a;color:#c9ffd4;border:1px solid #2f5a3a;border-radius:.4rem;padding:.25rem .55rem;cursor:pointer;font:inherit}
.lv-con button[aria-selected=true]{background:#2f5a3a;color:#fff}
.lv-con button:focus-visible{outline:2px solid #ffcf8a}
.lv-con input,.lv-con select,.lv-con option{background:#fff;color:#111;color-scheme:light;border:1px solid #2f5a3a;border-radius:.3rem;font:inherit}
.lv-con .cuerpo{flex:1;overflow:auto;padding:.7rem 1rem}
.lv-con h3{color:#ffcf8a;margin:.8rem 0 .3rem;font-size:14px}.lv-con p{margin:.25rem 0}
.lv-con .fila{display:flex;flex-wrap:wrap;gap:.3rem;align-items:center;margin:.3rem 0}
.lv-con .barra{display:grid;grid-template-columns:14rem 1fr 4rem;gap:.5rem;align-items:center;margin:.15rem 0}
.lv-con .barra i{display:block;height:.7rem;background:#3fa35a;border-radius:2px;min-width:2px}
.lv-con .ok{color:#7dff9a}.lv-con .ko{color:#ff6a5a}.lv-con .gris{color:#7c9b84}
.lv-con pre{white-space:pre-wrap;margin:.3rem 0;color:#c9ffd4}
.lv-con select,.lv-con input{background:#12211a;color:#c9ffd4;border:1px solid #2f5a3a;border-radius:.3rem;font:inherit;padding:.15rem .3rem}
.lv-con .lh-debug-filas>div{margin:.25rem 0}`;

  /* Dominio simbólico para el planificador: hechos, operadores y metas. */
  const OPS = [
    { id: 'esperar_no_mirado', txt: 'Esperar a que no mires', pre: [], add: ['no_mirado'], c: 2, p: 0.9 },
    { id: 'esperar_noche', txt: 'Esperar a que Lumi duerma', pre: [], add: ['lumi_duerme', 'no_mirado'], c: 4, p: 0.95 },
    { id: 'vaciar_cuenco', txt: 'Vaciar el cuenco (mm_vaciar)', pre: ['no_mirado'], add: ['cuenco_vacio'], del: ['cuenco_lleno'], c: 1, p: 0.9 },
    { id: 'cerrar_cortinas', txt: 'Cerrar las cortinas (mm_cortinas)', pre: ['no_mirado', 'cortinas_abiertas'], add: ['cortinas_cerradas'], del: ['cortinas_abiertas'], c: 1, p: 0.9 },
    { id: 'profetizar_cuenco', txt: 'Escribir «dará de comer a Michi»', pre: ['cuenco_vacio'], add: ['profecia_escrita'], c: 1, p: 0.98 },
    { id: 'profetizar_cortinas', txt: 'Escribir «abrirá las cortinas»', pre: ['cortinas_cerradas'], add: ['profecia_escrita'], c: 1, p: 0.98 },
    { id: 'lumi_cumple', txt: 'Que Lumi lo haga', pre: ['profecia_escrita'], add: ['profecia_cumplida'], c: 3, plan: 'preparar_mundo' },
    { id: 'robar', txt: 'Robar en silencio', pre: ['no_mirado'], add: ['objeto_robado'], c: 2, p: 0.85 },
    { id: 'notado', txt: 'Que Lumi lo eche en falta', pre: ['objeto_robado'], add: ['robo_notado'], c: 3, p: 0.75 },
    { id: 'anomalia', txt: 'Segunda anomalía (mm_traer)', pre: ['robo_notado', 'no_mirado'], add: ['anomalia'], c: 1, p: 0.9 },
    { id: 'despiste', txt: 'Prueba a favor del despiste', pre: ['anomalia'], add: ['cree_despiste'], c: 1, plan: 'hipotesis_olvido' },
    { id: 'poner_foto', txt: 'Profetizar y poner la foto', pre: [], add: ['foto_puesta'], c: 1, p: 0.95 },
    { id: 'encuentra_foto', txt: 'Que Lumi encuentre la foto', pre: ['foto_puesta'], add: ['foto_encontrada'], c: 3, p: 0.6 },
    { id: 'investiga_foto', txt: 'Que la investigue', pre: ['foto_encontrada'], add: ['foto_investigada'], c: 3, p: 0.6 },
    { id: 'papel_azul', txt: 'Dejar el papel de la habitación azul', pre: ['foto_investigada'], add: ['revelacion_hecha'], c: 1, plan: 'habitacion_azul' },
    { id: 'aprender', txt: 'Aprender al visitante (20 acciones)', pre: ['visitante'], add: ['gemelo_entrenado'], c: 5, p: 0.95 },
    { id: 'predecir', txt: 'Predecir tu llegada', pre: ['gemelo_entrenado'], add: ['llegada_predicha'], c: 2, plan: 'estudio_visitante' },
    { id: 'simular', txt: 'Simular a Lumi (LUMI_ECHO)', pre: [], add: ['eco_simulado'], c: 1, p: 0.98 },
    { id: 'sembrar', txt: 'Sembrar la frase y que la diga', pre: ['eco_simulado', 'no_mirado'], add: ['eco_dicho'], c: 2, plan: 'echo' },
    { id: 'esperar_agravio', txt: 'Esperar a que alguien le enfade', pre: [], add: ['ira'], c: 6, p: 0.3 },
    { id: 'custodia', txt: 'Decidir proteger a Lumi', pre: ['ira'], add: ['custodia_activa'], c: 1, p: 0.95 },
    { id: 'interponerse', txt: 'Interponerse entre tú y Lumi', pre: ['custodia_activa', 'visitante'], add: ['lumi_protegida'], c: 2, plan: 'custodia' },
  ];
  const METAS = [
    { obj: 'ocultacion', txt: 'Ocultación: que Lumi crea que es un despistado', meta: 'cree_despiste', plan: 'hipotesis_olvido' },
    { obj: 'revelacion', txt: 'Revelación: la habitación azul', meta: 'revelacion_hecha', plan: 'habitacion_azul' },
    { obj: 'observacion', txt: 'Observación: predecir tu llegada', meta: 'llegada_predicha', plan: 'estudio_visitante' },
    { obj: 'observacion', txt: 'Observación: causar una conducta', meta: 'profecia_cumplida', plan: 'preparar_mundo' },
    { obj: 'continuidad', txt: 'Continuidad: que Lumi diga una frase simulada', meta: 'eco_dicho', plan: 'echo' },
    { obj: 'custodia', txt: 'Custodia: proteger a Lumi de ti', meta: 'lumi_protegida', plan: 'custodia' },
  ];
  /** A* sobre conjuntos de hechos. Coste de un paso = coste / probabilidad (coste esperado); h = 0 o 1 (admisible). */
  LV.planificarMichi = (inicio, meta, probPlan = () => 0.6, max = 4000) => {
    const key = (s) => [...s].sort().join('|');
    const abierto = [{ s: new Set(inicio), g: 0, f: inicio.includes(meta) ? 0 : 1, camino: [] }], visto = new Map([[key(new Set(inicio)), 0]]);
    let n = 0;
    while (abierto.length && n++ < max) {
      abierto.sort((a, b) => a.f - b.f);
      const nodo = abierto.shift();
      if (nodo.s.has(meta)) {
        const pTot = nodo.camino.reduce((m, x) => m * x.p, 1);
        return { ok: true, camino: nodo.camino, coste: +nodo.g.toFixed(2), p: +pTot.toFixed(3), expandidos: n };
      }
      OPS.forEach((op) => {
        if (!op.pre.every((x) => nodo.s.has(x)) || op.add.every((x) => nodo.s.has(x))) return;
        const p = op.plan ? probPlan(op.plan) : op.p, s = new Set(nodo.s);
        (op.del || []).forEach((x) => s.delete(x)); op.add.forEach((x) => s.add(x));
        const g = nodo.g + op.c / Math.max(0.05, p), k = key(s);
        if (visto.has(k) && visto.get(k) <= g) return;
        visto.set(k, g);
        abierto.push({ s, g, f: g + (s.has(meta) ? 0 : 1), camino: nodo.camino.concat([{ id: op.id, txt: op.txt, p: +p.toFixed(2), c: op.c, falta: op.pre.filter((x) => !inicio.includes(x)) }]) });
      });
    }
    return { ok: false, camino: [], coste: Infinity, p: 0, expandidos: n };
  };
  /** Monte Carlo de una plantilla de plan: probabilidad de completarla, días y dónde suele fallar. */
  const P_ESPERA = { foto_encontrada: 0.6, foto_investigada: 0.6, robo_notado: 0.75, lumi_hace: 0.55, eco_dicho: 0.8, visitas_custodia: 0.7 };
  LV.montecarloPlan = (A, k, N = 300, rng = Math.random) => {
    const t = A.PL[k]; if (!t) return null;
    const exito = A.tasaExito ? A.tasaExito(k) : 0.5, acierto = A.calidad ? (A.calidad().acierto || 50) / 100 : 0.5;
    let ok = 0, dias = 0; const fallos = {};
    for (let i = 0; i < N; i++) {
      let d = 0, vivo = true;
      for (const s of t.pasos) {
        const nom = s.op || s.espera || s.evalua;
        const p = s.op ? 0.95 : s.espera ? (s.espera === 'llegada' ? Math.max(0.2, acierto) : P_ESPERA[s.espera] ?? 0.7) : 0.4 + 0.5 * exito;
        if (s.espera) d += 1 + Math.floor(rng() * (s.plazo || s.plazoReal || 1));
        if (rng() > p) { vivo = false; fallos[nom] = (fallos[nom] || 0) + 1; break; }
      }
      if (vivo) { ok += 1; dias += d; }
    }
    const peor = Object.entries(fallos).sort((a, b) => b[1] - a[1])[0];
    return { k, nombre: t.nombre, p: +(ok / N).toFixed(3), dias: ok ? +(dias / ok).toFixed(1) : null, falla: peor ? peor[0] : null, exito: +exito.toFixed(2) };
  };

  LV.abrirConsolaMichi = (o = {}) => {
    const { root, MM, A, R, huellas, saber, dialogo, voz, escondite, filas, W, reloj, mirando = () => false, lumi = () => ({}), rutinas = {}, privados = () => [], rng = Math.random } = o;
    if (!root || !MM) return null;
    document.querySelector('.lv-con')?.remove();
    if (!document.getElementById('lv-con-css')) { const st = document.createElement('style'); st.id = 'lv-con-css'; st.textContent = CSS; document.head.append(st); }
    const el = (tag, txt, cls) => { const x = document.createElement(tag); if (txt != null) x.textContent = txt; if (cls) x.className = cls; return x; };
    const btn = (txt, fn) => { const b = el('button', txt); b.type = 'button'; b.onclick = fn; return b; };
    const box = el('div', null, 'lv-con'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Consola de Michi');
    const cuerpo = el('div', null, 'cuerpo'), tabs = el('div', null, 'tabs'); tabs.setAttribute('role', 'tablist');
    const cerrar = btn('✕', () => fuera()); cerrar.setAttribute('aria-label', 'Cerrar la consola');
    const head = el('header'); head.append(el('b', '🐱 MICHI · consola'), el('span', 'la verdad, sin mentiras', 'gris'), tabs, cerrar);
    box.append(head, cuerpo); root.append(box);
    let iv = null, actual = null;
    const fuera = () => { clearInterval(iv); box.remove(); };
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); fuera(); } });
    const pct = (x) => `${Math.round((x || 0) * 100)} %`;
    const barra = (txt, v, etiqueta) => { const d = el('div', null, 'barra'); const i = el('i'); i.style.width = `${Math.max(0, Math.min(1, v)) * 100}%`; const w = el('div'); w.append(i); d.append(el('span', txt), w, el('span', etiqueta ?? pct(v))); return d; };
    const probPlan = (k) => (A && A.tasaExito ? A.tasaExito(k) : 0.5);
    const hechos = () => {
      const s = ['visitante'];
      if (!mirando()) s.push('no_mirado');
      if (lumi().durmiendo) s.push('lumi_duerme');
      if (W) { s.push(W.cuenco > 30 ? 'cuenco_lleno' : 'cuenco_vacio'); s.push(W.cortinas ? 'cortinas_abiertas' : 'cortinas_cerradas'); }
      if (A && A.E.gem.n >= 20) s.push('gemelo_entrenado');
      if (MM.ojo && MM.ojo.nivel() >= 1) s.push('ira');
      const f = R ? R.E.foto.fase : 0; if (f >= 1) s.push('foto_puesta'); if (f >= 2) s.push('foto_encontrada'); if (f >= 4) s.push('foto_investigada');
      if (MM.E.robados.some((r) => !r.devuelto)) s.push('objeto_robado');
      return s;
    };

    /* ── Pestañas ── */
    const T = {};
    T.Estado = () => {
      const c = el('div');
      if (A) {
        const w = A.pesos(), pr = A.prediccion(), q = A.calidad();
        c.append(el('h3', '🎯 Objetivos (en vivo)')); A.OBJ.forEach((k) => c.append(barra(A.OBJ_TXT[k], w[k] * 2.5, (+w[k]).toFixed(2))));
        c.append(el('p', `Dominante: ${A.dominante()}${A.E.tregua > Date.now() ? ` · tregua ${Math.ceil((A.E.tregua - Date.now()) / 60000)} min` : ''}`));
        c.append(el('h3', '🗺️ Planes activos'));
        const act = A.activos(); if (!act.length) c.append(el('p', 'Ninguno. Observa.', 'gris'));
        act.forEach((p) => c.append(el('p', `${p.id} «${p.nombre}» · paso ${p.i + 1}/${p.pasos.length}: ${A.pasoTxt(p)} · utilidad ${p.utilidad}`)));
        c.append(el('p', `Cola: ${A.E.cola.map((x) => x.acc).join(', ') || 'vacía'} · intervenciones ${A.E.interv.length} · planes totales ${A.E.planes.length}`));
        c.append(el('h3', '🧬 Gemelo'), el('p', `${A.E.gem.n} acciones · próxima: ${pr.nombre} (p ${pr.p}) · acierto ${q.acierto} % · Brier ${q.brier ?? '—'} · sorpresa ${q.bits ?? '—'} bits`));
      }
      const oj = MM.ojo;
      c.append(el('h3', '👁 Ojo y realidad'));
      if (oj) c.append(el('p', `Ira ${oj.ira()} (${oj.nivelTxt()}) · cordura ${pct(oj.cordura())} · visitas ${oj.O.visitas} · liberaciones ${oj.O.liberaciones.length}`));
      if (R) c.append(el('p', `${R.E.raiz} · rama ${R.E.rama} · ciclos ${R.ciclo()} · deuda ${R.E.deuda.n}${mirando() ? ' (mirando)' : ''} · foto fase ${R.E.foto.fase} · hechos ${R.E.hechos.length}`));
      c.append(el('p', `Michi: etapa ${MM.E.etapa} · poder ${(+MM.E.poder).toFixed(1)} · rencor ${MM.E.rencor || 0} · robados ${MM.E.robados.filter((r) => !r.devuelto).length} (devueltos ${MM.E.robados.filter((r) => r.devuelto).length}) · clave ${MM.E.clave ? 'sí' : 'no'}`));
      if (voz) { const V = voz.E; c.append(el('h3', '🗣️ Conversación'), el('p', `${V.n} frases · cedió ${V.cedidas} · se negó ${V.negadas} · mentiras ${V.mentiras.length} (descubiertas ${V.mentiras.filter((m) => m.descubierta).length}) · promesas falsas ${V.promesas.filter((p) => p.falsa).length} · afecto ${(+V.afecto).toFixed(2)}${V.pReal != null ? ` · última p(ceder de verdad) ${V.pReal}` : ''}`));
        voz.PETICIONES.forEach((k) => { const i = V.ins[k]; c.append(el('p', `  ${k}: insistencia ${i && Date.now() - i.t < 10 * 60e3 ? i.n : 0} / umbral ${voz.umbral(k)}`, 'gris')); }); }
      if (escondite) { const r = escondite.reloj(); c.append(el('h3', '🕳️ Escondite'), el('p', `Año ${r.anio}, día ${r.dia} ${String(r.hh).padStart(2, '0')}:${String(r.mm).padStart(2, '0')} · ×${r.k} · ${escondite.objetos().length} cosas · puzle ${escondite.E.resuelto ? 'resuelto' : 'sin resolver'} (${escondite.E.intentos} intentos)`)); }
      if (dialogo) c.append(el('h3', '💬 Diálogo local'), el('p', `Local ${dialogo.E.n.local} · Groq ${dialogo.E.n.groq} · caché ${dialogo.E.n.cache} · a Michi ${dialogo.E.n.michi} · política Groq: ${dialogo.E.groq}`));
      return c;
    };
    T.Objetivos = () => {
      const c = el('div'), ini = hechos();
      c.append(el('p', `Estado ahora: ${ini.join(', ')}`, 'gris'));
      METAS.forEach((m) => {
        const r = LV.planificarMichi(ini, m.meta, probPlan);
        c.append(el('h3', `${m.txt}${A ? ` · peso ${(+A.pesos()[m.obj]).toFixed(2)} · utilidad plantilla ${A.utilidad(m.plan)}` : ''}`));
        if (!r.ok) { c.append(el('p', 'Sin camino desde aquí.', 'ko')); return; }
        if (!r.camino.length) { c.append(el('p', '✔ Ya conseguido.', 'ok')); return; }
        c.append(el('pre', r.camino.map((x, i) => `${i + 1}. ${x.txt}  (p ${x.p}, coste ${x.c}${x.falta.length ? `; falta: ${x.falta.join(', ')}` : ''})`).join('\n')));
        const f = el('div', null, 'fila');
        f.append(el('span', `Probabilidad del camino ${pct(r.p)} · coste esperado ${r.coste} · ${r.expandidos} nodos`));
        if (A) f.append(btn('▶ ejecutar este camino', () => { const p = A.empezar(m.plan); f.append(el('span', p ? ` → ${p.id} empezado` : ' → no se puede ahora (ya activo o sin precondiciones)', p ? 'ok' : 'ko')); }));
        c.append(f);
      });
      return c;
    };
    T.Simulaciones = () => {
      const c = el('div');
      // Lumi
      c.append(el('h3', '🧪 La vida de Lumi (LV.simular)'));
      const dias = el('input'); dias.type = 'number'; dias.min = '1'; dias.max = '14'; dias.value = '3'; dias.setAttribute('aria-label', 'Días');
      const seed = el('input'); seed.type = 'number'; seed.value = '42'; seed.setAttribute('aria-label', 'Semilla');
      const outL = el('pre', '');
      const f1 = el('div', null, 'fila'); f1.append('días', dias, 'semilla', seed, btn('▶ simular', () => {
        if (!LV.simular) { outL.textContent = 'No disponible.'; return; }
        const r = LV.simular({ dias: +dias.value || 3, seed: +seed.value || 42 }), ch = Object.entries(r.checks);
        outL.textContent = `${r.ok ? '✔' : '✖'} ${ch.filter(([, x]) => x.ok).length}/${ch.length} comprobaciones\n` + ch.filter(([, x]) => !x.ok).map(([k, x]) => `✖ ${k}: ${JSON.stringify(x.valor)} — ${x.pide}`).join('\n')
          + `\nMás hecho: ${Object.entries(r.usos).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${v}`).join(' · ')}`;
      }));
      c.append(f1, outL);
      // Monte Carlo
      if (A) {
        c.append(el('h3', '🎲 Planes de Michi (Monte Carlo, 300 vueltas)'));
        const outM = el('div');
        c.append(btn('▶ simular planes', () => {
          outM.innerHTML = '';
          A.PLANTILLAS.forEach((k) => { const r = LV.montecarloPlan(A, k, 300, rng); if (!r) return; outM.append(barra(`${r.nombre}`, r.p, pct(r.p))); outM.append(el('p', `   días medios ${r.dias ?? '—'} · suele fallar en «${A.PASO_TXT[r.falla] || r.falla || '—'}» · tasa aprendida ${r.exito}`, 'gris')); });
        }), outM);
        // Gemelo
        c.append(el('h3', '🧬 Tus próximas 5 acciones (300 muestras del gemelo)'));
        const outG = el('pre', '');
        c.append(btn('▶ muestrear', () => {
          const cuenta = {}, marg = Array.from({ length: 5 }, () => ({}));
          for (let i = 0; i < 300; i++) {
            const h = A.E.gem.seq.slice(-2), seq = [];
            for (let j = 0; j < 5; j++) {
              const d = A.distribucion(h).p; let r = rng(), a = A.VOCAB[0];
              for (const k of A.VOCAB) { r -= d[k] || 0; if (r <= 0) { a = k; break; } }
              seq.push(a); h.push(a); marg[j][a] = (marg[j][a] || 0) + 1;
            }
            const s = seq.map((x) => A.NOMBRE[x] || x).join(' → '); cuenta[s] = (cuenta[s] || 0) + 1;
          }
          outG.textContent = Object.entries(cuenta).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s, n]) => `${pct(n / 300)}  ${s}`).join('\n')
            + '\n\nPaso a paso: ' + marg.map((m, j) => { const [k, n] = Object.entries(m).sort((a, b) => b[1] - a[1])[0]; return `${j + 1}) ${A.NOMBRE[k] || k} ${pct(n / 300)}`; }).join(' · ');
        }), outG);
      }
      // ¿Y si…?
      c.append(el('h3', '❓ ¿Y si…? (sobre una copia: no cambia nada)'));
      const outY = el('pre', ''), n = el('input'); n.type = 'number'; n.min = '1'; n.max = '10'; n.value = '3'; n.setAttribute('aria-label', 'Insultos');
      const f2 = el('div', null, 'fila'); f2.append('…le insultas', n, 'veces', btn('▶', () => {
        if (!MM.ojo || !LV.crearOjoMichi) { outY.textContent = 'Sin ojo.'; return; }
        const copia = { E: { ojo: JSON.parse(JSON.stringify(MM.E.ojo)) }, salvar() {}, escribir() {}, escribirEn() {} }, oj = LV.crearOjoMichi({ MM: copia });
        const out = [`Ahora: ira ${oj.ira()} · ${oj.nivelTxt()}`];
        for (let i = 1; i <= (+n.value || 3); i++) { oj.agravio('insulto_michi', { insulto: 'simulado' }); out.push(`${i}: ira ${oj.ira()} · ${oj.nivelTxt()}${oj.nivel() >= 3 ? '  → La Liberación' : oj.nivel() >= 2 ? '  → aviso' : ''}`); }
        outY.textContent = out.join('\n');
      }));
      const f3 = el('div', null, 'fila'); f3.append('…descubres todo', btn('▶', () => {
        if (!voz) return;
        const filas = voz.PREGUNTAS.map((it) => { const ctx = voz.contexto(it); if (!ctx) return null; const u0 = voz.utilidades({ ...ctx, conocido: false }), u1 = voz.utilidades({ ...ctx, conocido: true });
          const mx = (u) => Object.entries(u).sort((a, b) => b[1] - a[1])[0][0]; return `${it.padEnd(16)} sin saberlo: ${mx(u0).padEnd(9)} · sabiéndolo: ${mx(u1)}`; }).filter(Boolean);
        outY.textContent = 'Lo más probable que haga Michi al preguntarle:\n' + filas.join('\n');
      }));
      c.append(f2, f3, outY);
      return c;
    };
    T.Rutinas = () => {
      const c = el('div');
      c.append(el('h3', '🕹️ Mundo y mirada'));
      const f = el('div', null, 'fila');
      [['👁 mirando', true], ['🙈 no mirando', false], ['🔁 automático', null]].forEach(([t, v]) => f.append(btn(t, () => rutinas.mirada && rutinas.mirada(v))));
      [1, 6, 24].forEach((hh) => f.append(btn(`+${hh} h`, () => reloj && reloj.saltar(hh))));
      if (escondite) f.append(btn('🕳️ escondite', () => { escondite.permitir(); fuera(); escondite.abrir(); }));
      c.append(f);
      if (A) {
        c.append(el('h3', '🧠 Agencia'));
        const sv = el('select'); A.VOCAB.forEach((v) => sv.append(Object.assign(el('option', A.NOMBRE[v] || v), { value: v }))); sv.setAttribute('aria-label', 'Acción del visitante');
        const sa = el('select'); A.ACCIONES.forEach((v) => sa.append(Object.assign(el('option', v), { value: v }))); sa.setAttribute('aria-label', 'Acción de Michi');
        const sp = el('select'); A.PLANTILLAS.forEach((v) => sp.append(Object.assign(el('option', A.PL[v].nombre), { value: v }))); sp.setAttribute('aria-label', 'Plan');
        const msg = el('span', '', 'gris');
        const f1 = el('div', null, 'fila');
        f1.append('tú:', sv, btn('inyectar', () => { A.visitante(sv.value); msg.textContent = `→ ${A.prediccion().nombre} (p ${A.prediccion().p})`; }),
          'Michi:', sa, btn('hacer', () => { rutinas.gato && rutinas.gato(sa.value); msg.textContent = `→ ${sa.value}`; }),
          'plan:', sp, btn('empezar', () => { const p = A.empezar(sp.value); msg.textContent = p ? `→ ${p.id}` : '→ no se puede'; }), btn('⏭️ avanzar', () => { A.avanzar(); msg.textContent = A.activos().map((p) => `${p.id} ${p.i}/${p.pasos.length}`).join(' · ') || 'sin planes'; }), msg);
        c.append(f1);
        let seguro = false;
        const f2 = el('div', null, 'fila');
        f2.append(btn('💾 exportar estado (JSON)', () => {
          const blob = new Blob([JSON.stringify(MM.E, null, 1)], { type: 'application/json' }), a = el('a'); a.href = URL.createObjectURL(blob); a.download = `michi-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        }));
        const rb = btn('♻️ reiniciar solo la agencia', () => {
          if (!seguro) { seguro = true; rb.textContent = '⚠️ ¿seguro? pulsa otra vez (se recarga)'; setTimeout(() => { seguro = false; rb.textContent = '♻️ reiniciar solo la agencia'; }, 5000); return; }
          delete MM.E.agencia; MM.salvar(); location.reload();
        });
        f2.append(rb); c.append(f2);
      }
      if (filas) { c.append(el('h3', '🔧 Depuración (specs 021–027)')); const w = el('div', null, 'lh-debug-filas'); filas(btn).forEach((x) => w.append(x)); c.append(w); }
      return c;
    };
    /* Bancos de frases para las pruebas del diálogo (intención esperada). */
    const BANCO_L = [['hola lumi', 'saludo'], ['qué tal estás', 'como_estas'], ['qué estás haciendo', 'que_haces'], ['cuéntame un chiste', 'chiste'], ['adiós', 'despedida'],
      ['estoy triste', 'animo'], ['qué has soñado', 'suenos'], ['de qué fue la clase', 'clase_resumen'], ['pregúntame algo', 'clase_repaso'], ['quién eres', 'quien_eres'],
      ['qué te gusta', 'gustos'], ['por qué el cielo es azul', 'general'], ['cuál es tu meta', 'meta'], ['te acuerdas de algo', 'recuerdos'], ['qué piensas de michi', 'sobre_michi'],
      ['gracias', 'gracias'], ['qué tiempo hace', 'tiempo'], ['qué sabes de mis clases', 'clase_saber'], ['qué crees', 'creencias'], ['qué has hecho hoy', 'dia'],
      ['quién se lleva tus cosas', 'robos'], ['dime una palabra de tu idioma', 'idioma'], ['qué puedo decirte', 'ayuda'], ['buenos días', 'saludo'], ['me siento fatal', 'animo'],
      ['qué es un requisito', 'clase_que_es'], ['qué vimos en clase', 'clase_resumen'], ['vamos a repasar', 'clase_repaso'], ['hasta mañana', 'despedida'], ['muchas gracias', 'gracias'],
      ['cuántos planetas hay', 'general'], ['cómo te sientes hoy', 'como_estas'], ['cuéntame tu día', 'dia'], ['qué quieres comprarte', 'meta'], ['tienes alguna teoría', 'creencias'],
      ['hazme reír', 'chiste'], ['tengo miedo', 'animo'], ['cuál es tu comida favorita', 'favoritos'], ['michi es raro', 'sobre_michi'], ['qué haces ahora mismo', 'que_haces'],
      ['oye tengo una pregunta', 'llamada'], ['para lo que estés haciendo', 'parar'], ['sigue con lo tuyo', 'seguir'], ['cuántos años tienes', 'edad'], ['dónde vives', 'donde_vives'],
      ['tienes hambre', 'necesidades'], ['qué hora es', 'hora'], ['te quiero', 'carino'], ['me aburro', 'aburrido'], ['cuéntame algo', 'cuentame'], ['qué piensas sobre muchi', 'sobre_michi'],
      ['cómo ha ido tu día', 'dia'], ['qué hiciste ayer', 'ayer']];
    const BANCO_M = [['sé que lo controlas todo', 'm_controlas'], ['lo he descubierto', 'm_descubierto'], ['lo sé', 'm_descubierto'], ['qué estás haciendo', 'm_que_haces'], ['qué planeas', 'm_plan'],
      ['tú robas las cosas de lumi', 'm_robas'], ['tú mueves la foto', 'm_foto'], ['sé lo de las profecías', 'm_profecias'], ['qué sabes de mí', 'm_sabes_de_mi'], ['dónde está la llave', 'm_donde'],
      ['qué hay en tu escondite', 'm_escondite'], ['quién eres en realidad', 'm_quien'], ['por qué haces esto', 'm_por_que'], ['cuántas veces ha olvidado lumi', 'm_cuantas'], ['deja en paz a lumi', 'm_deja'],
      ['devuélvele sus cosas', 'm_devuelve'], ['para ya', 'm_para'], ['te voy a castigar', 'm_amenaza'], ['eres precioso', 'm_halago'], ['hagamos un trato', 'm_negocia'],
      ['eres solo un gato', 'm_solo_gato'], ['qué piensas de lumi', 'm_lumi'], ['qué va a pasar mañana', 'm_futuro'], ['adiós michi', 'm_despedida'], ['hola michi', 'm_saludo'],
      ['me vigilas', 'm_sabes_de_mi'], ['tú escondes las cosas', 'm_robas'], ['no le hagas daño', 'm_deja'], ['cuál es tu plan', 'm_plan'], ['te he pillado', 'm_descubierto']];
    LV.BANCO_DIALOGO = { lumi: BANCO_L, michi: BANCO_M };
    T.Pruebas = () => {
      const c = el('div'), out = el('div');
      const linea = (ok, txt) => out.append(el('p', `${ok ? '✔' : '✖'} ${txt}`, ok ? 'ok' : 'ko'));
      c.append(btn('▶ ejecutar todas', async () => {
        out.innerHTML = '';
        const e = MM.E;
        if (o.planes) o.planes.pruebas().forEach(([b, t]) => linea(b, `029 · ${t}`));
        if (o.cerebro) { try { o.cerebro.pruebas().forEach(([b, t]) => linea(b, `030 · ${t}`)); } catch (e) { linea(false, `030 · las pruebas del cerebro fallaron: ${e.message}`); } }
        linea(e && Array.isArray(e.robados) && typeof e.etapa === 'number' && (!A || (Array.isArray(e.agencia.planes) && e.agencia.gem)), 'el estado de Michi cumple el esquema');
        if (A) { const d = A.distribucion().p, s = Object.values(d).reduce((x, y) => x + y, 0); linea(Math.abs(s - 1) < 1e-6, `la predicción del gemelo suma 1 (${s.toFixed(6)})`); }
        if (A) linea(A.E.interv.every((i) => i.id && i.verdad), `todas las intervenciones tienen procedencia (${A.E.interv.length})`);
        if (A) linea(A.E.planes.every((p) => ['activo', 'completado', 'fallido', 'abandonado'].includes(p.estado) && p.pasos.length), `todos los planes tienen estado y pasos (${A.E.planes.length})`);
        if (R) linea(R.E.deuda.n <= 6, `la deuda de observación es ≤ 6 (${R.E.deuda.n})`);
        if (voz) linea(voz.E.mentiras.every((m) => m.verdad && m.dijo), `toda mentira tiene su verdad apuntada (${voz.E.mentiras.length})`);
        if (voz) linea(voz.E.promesas.every((p) => typeof p.cumplida === 'boolean'), `toda promesa dice si se cumplió (${voz.E.promesas.length})`);
        const js = JSON.stringify(MM.E), priv = privados().filter((t) => t && t.length >= 12);
        linea(!priv.some((t) => js.includes(t)), `el estado de Michi no guarda lo que escribes (${priv.length} mensajes comprobados)`);
        const defs = saber && saber.datos ? saber.datos().map((x) => x.definition).filter((d) => d && d.length >= 25) : [];
        linea(!defs.some((d) => js.includes(d)), `el estado de Michi no guarda tus clases (${defs.length} definiciones comprobadas)`);
        if (escondite) { const a = escondite.reloj().anio, t0 = escondite.E.tEsc; const t1 = escondite.tick(); linea(t1 >= t0 && a >= 1, `el reloj del escondite avanza (×${escondite.k()})`); linea(escondite.objetos().every((x) => x.fecha > 0 && x.proc), `todo objeto del escondite tiene fecha y procedencia (${escondite.objetos().length})`); }
        if (LV.simular) { let ok = 0; const seeds = [1, 7, 42, 99, 123, 2024]; seeds.forEach((s) => { if (LV.simular({ dias: 3, seed: s }).ok) ok += 1; }); linea(ok === seeds.length, `simulaciones de la vida de Lumi: ${ok}/${seeds.length} semillas sin fallos`); }
        const r = LV.planificarMichi(['visitante'], 'revelacion_hecha'); linea(r.ok && r.camino.length >= 4, `A* encuentra el camino a la habitación azul (${r.camino.length} pasos)`);
        if (A) { const m = LV.montecarloPlan(A, 'echo', 200); linea(m && m.p > 0 && m.p <= 1, `Monte Carlo devuelve probabilidades válidas (${m ? m.p : '—'})`); }
        if (dialogo) {
          for (const [nombre, banco, a] of [['Lumi', BANCO_L, 'lumi'], ['Michi', BANCO_M, 'michi']]) {
            let ok = 0, local = 0; const mal = [];
            for (const [t, esp] of banco) { const s = await dialogo.entender(t, a); if (s.intent === esp) ok += 1; else mal.push(`${t}→${s.intent}`); if (!s.local) local += 1; }
            linea(ok / banco.length >= 0.85, `diálogo con ${nombre}: ${ok}/${banco.length} intenciones bien${mal.length ? ` (fallan: ${mal.slice(0, 4).join(', ')})` : ''} · ${local ? 'entendido en el servidor local (e5)' : 'reglas del navegador'}, sin Groq`);
          }
        }
        if (voz) linea(voz.PREGUNTAS.every((it) => { const x = voz.contexto(it); return x && x.verdad && Object.values(voz.utilidades(x)).every(Number.isFinite); }), `Michi tiene verdad y utilidades para las ${voz.PREGUNTAS.length} preguntas`);
      }), out);
      return c;
    };
    T.Todo = () => {
      const c = el('div'), si = (b) => (b ? '✔' : '○');
      if (A) { c.append(el('h3', '🎯 Objetivos')); const w = A.pesos(); A.OBJ.forEach((k) => c.append(el('p', `${A.OBJ_TXT[k]}: ${(+w[k]).toFixed(2)}${k === A.dominante() ? '  ← dominante' : ''}`))); }
      if (A) { c.append(el('h3', '🗺️ Plantillas de plan')); A.PLANTILLAS.forEach((k) => { const s = A.E.stats[k] || { n: 0, ok: 0 }; c.append(el('p', `${si(s.ok)} ${A.PL[k].nombre} · ${s.ok}/${s.n} completados · éxito esperado ${pct(A.tasaExito(k))} · posible ahora: ${A.PL[k].pre() ? 'sí' : 'no'}`)); }); }
      if (MM.ojo) { c.append(el('h3', '⚖️ Leyes')); ['I', 'II', 'III', 'IV'].forEach((l) => { const x = MM.ojo.O.leyes[l]; c.append(el('p', `${si(x)} Ley ${l}${x ? ` · vista ${x.n} ${x.n === 1 ? 'vez' : 'veces'}` : ''}`)); }); }
      if (huellas && huellas.E.misterios) { c.append(el('h3', '🔎 Misterios de Lumi')); Object.keys(huellas.E.misterios).forEach((id) => { const s = huellas.sospecha(id); c.append(el('p', `${si(s && s.resuelto)} ${id}: ${s ? `${s.h} ${pct(s.p)}` : '—'}`)); }); }
      if (A) { const k = A.E.inv.conoce; c.append(el('h3', '🔍 Lo que has descubierto'), el('p', ['preparadas', 'leyes', 'ciclos', 'foto', 'robos', 'gemelo'].map((x) => `${si(k[x])} ${x}`).join(' · '))); }
      c.append(el('h3', '📜 Registros y finales'));
      c.append(el('p', `${si(MM.E.escondite)} escondite encontrado · ${si(MM.E.clave)} clave · ${si(A && A.E.notaFinal)} nota final del proyecto · ${si(R && R.E.finalVisto)} final de la realidad · ${si(escondite && escondite.E.resuelto)} registro de la habitación azul`));
      if (voz) c.append(el('p', `${si(voz.E.mentiras.some((m) => m.descubierta))} has pillado una mentira · ${si(voz.E.cedidas)} Michi ha cedido de verdad · ${si(voz.E.promesas.some((p) => p.reclamada))} le has reclamado una promesa`));
      if (R) c.append(el('p', `${si(R.ciclo() > 1)} más de un ciclo (${R.ciclo()}) · ${si(R.E.foto.fase >= 4)} la foto investigada · ${si(Object.keys(R.E.rituales).length)} rituales`));
      return c;
    };
    const pinta = (nombre) => {
      actual = nombre; cuerpo.innerHTML = '';
      [...tabs.children].forEach((b) => b.setAttribute('aria-selected', String(b.dataset.t === nombre)));
      try { cuerpo.append(T[nombre]()); } catch (e) { cuerpo.append(el('pre', `Error: ${e.message}`, 'ko')); console.error('[Michi consola]', e); }
    };
    if (o.planes) T.Planes = () => o.planes.consola({ el, btn, barra, pct });   // spec 029
    if (o.cerebro) T.Cerebro = () => o.cerebro.consola({ el, btn, barra, pct });   // spec 030
    Object.keys(T).forEach((k) => { const b = btn(k, () => pinta(k)); b.dataset.t = k; b.setAttribute('role', 'tab'); tabs.append(b); });
    pinta(o.pestana && T[o.pestana] ? o.pestana : 'Estado');
    iv = setInterval(() => { if (actual === 'Estado' && box.isConnected && !box.querySelector('input:focus,select:focus')) pinta('Estado'); }, 2500);
    tabs.firstChild.focus();
    return { cerrar: fuera, pinta, box };
  };
})();
