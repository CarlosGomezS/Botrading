// ============================================================================================
// #792 · 🔁 APRENDIZAJE EN VIVO DESDE LA LIGA + ASIGNADOR BAYESIANO MULTI-ESTRATEGIA
//   1) pesosDesdeLiga(): cierra el bucle que faltaba entre la liga en vivo (fuera de muestra)
//      y la búsqueda del laboratorio. Con Empirical Bayes (contracción hacia 1 con pocos casos),
//      reduce el presupuesto de familias que decaen en vivo y refuerza las que sí cumplen.
//   2) asignadorBayesiano(): combina motores distintos (Cerebro ML + Podio + estilos diversos)
//      mediante paridad de volatilidad penalizada por correlación + actualización online
//      exponencial + afinidad suave al régimen actual (alcista / lateral / bajista).
// ============================================================================================

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// 1) Ajuste de pesos de familia desde la liga en vivo (Empirical Bayes: no sobrerreacciona con pocos días)
export function pesosDesdeLiga(pesosBase, ligaRes, ligaL = [], opts = {}) {
  const K_PRIOR = opts.kPrior || 14;   // casos independientes necesarios para media confianza
  const MIN_M = opts.minMult || 0.35;
  const MAX_M = opts.maxMult || 1.85;
  const fams = (ligaRes && ligaRes.autopsia && Array.isArray(ligaRes.autopsia.fam)) ? ligaRes.autopsia.fam : [];
  const ajustes = {};
  const notas = [];

  // También calculamos el decaimiento medio vivo-vs-prometido (pr) de toda la liga
  const conPr = (Array.isArray(ligaL) ? ligaL : []).filter((x) => x && x.op >= 5 && Number.isFinite(+x.ret) && Number.isFinite(+x.pr));
  const brechaGlobal = conPr.length >= 10
    ? conPr.reduce((a, x) => a + (+x.ret - +x.pr), 0) / conPr.length
    : 0;

  for (const z of fams) {
    if (!z || !z.f || !(z.casos >= 5)) continue;
    const conf = z.casos / (z.casos + K_PRIOR);
    // z.media es rentabilidad media por operación en la liga viva (~ -0.02 a +0.02)
    // z.devuelve alta (> 0.65) indica que muchas operaciones ganadoras devuelven el beneficio
    const rawScore = clamp((+z.media || 0) / 0.012, -1.6, 1.4);
    const mult = clamp(Math.exp(0.55 * conf * rawScore), MIN_M, MAX_M);
    ajustes[z.f] = +mult.toFixed(3);
    if (Math.abs(mult - 1) >= 0.08) {
      notas.push({
        fam: z.f, casos: z.casos, ops: z.ops,
        media: +(+z.media || 0).toFixed(4), mult: +mult.toFixed(2),
        estado: mult < 0.85 ? "frenada" : mult > 1.15 ? "reforzada" : "neutra",
      });
    }
  }

  const pesos = { ...(pesosBase || {}) };
  for (const [fam, mult] of Object.entries(ajustes)) {
    const base = Number.isFinite(+pesos[fam]) ? +pesos[fam] : 1;
    pesos[fam] = +clamp(base * mult, 0.2, 5).toFixed(3);
  }
  return {
    pesos,
    ajustes,
    brechaGlobal: +brechaGlobal.toFixed(4),
    notas: notas.sort((a, b) => a.mult - b.mult),
  };
}

// Correlación diaria entre dos series alineadas por el final
export function corrDiaria(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return 0;
  const n = Math.min(a.length, b.length);
  if (n < 15) return 0;
  const A = a.slice(a.length - n), B = b.slice(b.length - n);
  let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < n; i++) {
    const x = +A[i] || 0, y = +B[i] || 0;
    sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
  }
  const vx = sxx - (sx * sx) / n, vy = syy - (sy * sy) / n;
  if (!(vx > 1e-12 && vy > 1e-12)) return 0;
  return clamp((sxy - (sx * sy) / n) / Math.sqrt(vx * vy), -1, 1);
}

// 2) Asignador Bayesiano multi-estrategia sensible al régimen y a la correlación (HRP-lite + Hedge online)
//   sleeves: [{ id, nombre, dias: number[], mapa?: {alcista,lateral,bajista}, papel?: {ret,n,dd,dias} }]
export function asignadorBayesiano(sleeves, regHoy = "lateral", opts = {}) {
  const L = (sleeves || []).filter((s) => s && s.id && Array.isArray(s.dias) && s.dias.length >= 15);
  if (!L.length) return { pesos: [], resumen: null };
  if (L.length === 1) {
    return {
      pesos: [{ id: L[0].id, nombre: L[0].nombre, w: 1, vol: 0, corrMed: 0, afinReg: 1, notaVivo: 1 }],
      resumen: { n: 1, regHoy, div: 1 },
    };
  }

  const eta = opts.eta || 0.35;
  const minW = opts.minW != null ? opts.minW : Math.min(0.12, 0.5 / L.length);
  const maxW = opts.maxW != null ? opts.maxW : Math.max(0.55, 1.4 / L.length);

  // Volatilidad anualizada de cada motor
  const vols = L.map((s) => {
    const d = s.dias, m = d.reduce((a, x) => a + (+x || 0), 0) / d.length;
    const v = d.reduce((a, x) => a + ((+x || 0) - m) ** 2, 0) / Math.max(1, d.length - 1);
    return Math.max(0.05, Math.sqrt(v * 365));
  });

  // Correlación media positiva frente al resto de motores (penaliza clones)
  const corrM = L.map((_, i) => {
    let s = 0, c = 0;
    for (let j = 0; j < L.length; j++) if (i !== j) { s += Math.max(0, corrDiaria(L[i].dias, L[j].dias)); c++; }
    return c ? s / c : 0;
  });

  // Puntuación bruta por motor: (1 / vol) * (1 / (1 + corrMed)) * ajusteRégimen * ajusteVivo
  const raw = L.map((s, i) => {
    const baseInvVol = (1 / vols[i]) / (1 + 1.2 * corrM[i]);
    // Afinidad al régimen actual (contraída por n.º de casos)
    let afinReg = 1;
    const mr = s.mapa && s.mapa[regHoy];
    if (mr && mr.casos >= 6 && Number.isFinite(+mr.media)) {
      const conf = mr.casos / (mr.casos + 18);
      afinReg = clamp(Math.exp(conf * clamp(+mr.media / 0.015, -1, 1) * 0.45), 0.70, 1.40);
    }
    // Actualización online desde resultado real/ficticio en vivo (papel)
    let notaVivo = 1;
    if (s.papel && s.papel.n >= 5 && Number.isFinite(+s.papel.ret)) {
      const confV = s.papel.n / (s.papel.n + 20);
      const srV = clamp(+s.papel.ret / Math.max(0.03, +s.papel.dd || 0.06), -2, 2);
      notaVivo = clamp(Math.exp(eta * confV * srV), 0.55, 1.65);
    }
    return { baseInvVol, afinReg, notaVivo, score: baseInvVol * afinReg * notaVivo };
  });

  // Normalizar con topes [minW, maxW] iterativamente
  let ws = raw.map((r) => r.score);
  for (let it = 0; it < 12; it++) {
    const sum = ws.reduce((a, x) => a + x, 0) || 1;
    ws = ws.map((x) => clamp(x / sum, minW, maxW));
  }
  const sumF = ws.reduce((a, x) => a + x, 0) || 1;
  ws = ws.map((x) => x / sumF);

  // Ratio de diversificación (volatilidad ponderada / volatilidad combinada)
  const nCom = Math.min(...L.map((s) => s.dias.length));
  const comb = new Array(nCom).fill(0);
  for (let t = 0; t < nCom; t++) {
    for (let i = 0; i < L.length; i++) {
      const d = L[i].dias;
      comb[t] += ws[i] * (+d[d.length - nCom + t] || 0);
    }
  }
  const mC = comb.reduce((a, x) => a + x, 0) / nCom;
  const vC = comb.reduce((a, x) => a + (x - mC) ** 2, 0) / Math.max(1, nCom - 1);
  const volComb = Math.sqrt(vC * 365);
  const volPond = ws.reduce((a, w, i) => a + w * vols[i], 0);
  const div = volComb > 1e-6 ? volPond / volComb : 1;

  // Curva combinada (1.000 € de partida en los días comunes)
  let eq = 1, pico = 1, dd = 0;
  for (const r of comb) {
    eq *= 1 + r;
    if (eq > pico) pico = eq;
    const c = (pico - eq) / pico;
    if (c > dd) dd = c;
  }
  const anual = eq > 0 ? Math.pow(eq, 365 / Math.max(1, nCom)) - 1 : -1;
  const sharpe = volComb > 1e-6 ? (mC * 365) / volComb : 0;

  return {
    pesos: L.map((s, i) => ({
      id: s.id, nombre: s.nombre,
      w: +ws[i].toFixed(4),
      vol: +vols[i].toFixed(3),
      corrMed: +corrM[i].toFixed(2),
      afinReg: +raw[i].afinReg.toFixed(2),
      notaVivo: +raw[i].notaVivo.toFixed(2),
    })),
    resumen: {
      n: L.length, regHoy, dias: nCom,
      div: +div.toFixed(2),
      ret: +(eq - 1).toFixed(4),
      anual: +anual.toFixed(4),
      dd: +dd.toFixed(4),
      calmar: +(dd > 0.005 ? anual / dd : 0).toFixed(2),
      sharpe: +sharpe.toFixed(2),
    },
    diasComb: comb,
  };
}
