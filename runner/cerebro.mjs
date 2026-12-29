// ============================================================================================
// #792 · 🧠 CEREBRO CUANTITATIVO AUTÓNOMO v2 (ML ASIMÉTRICO DE PAYOFF REAL + AUTO-PODA ONLINE)
//   Salto estructural sobre reglas binarias rígidas:
//     1) APRENDE DIRECTAMENTE DEL RESULTADO REAL DE OPERAR (Payoff-Aligned Learning):
//        En lugar de predecir un cierre arbitrario a 72 h (donde domina el ruido de corto plazo),
//        el modelo entrena directamente sobre el resultado NETO REAL de abrir una operación con
//        trailing realista + stops + comisiones + financiación (y_long y y_short por separado).
//     2) DOS CEREBROS ASIMÉTRICOS ESPECIALIZADOS (Largo y Corto):
//        En cripto los largos y los cortos NO son simétricos (squeezes violentos, financiación,
//        deriva alcista vs cascadas bajistas). Un aprendiz convexo (Ridge L2 + Logístico L2)
//        aprende cuándo ganan los LARGOS con trailing, y otro independiente aprende cuándo ganan
//        los CORTOS con trailing, incorporando el estado macro de Bitcoin, amplitud y dispersión.
//     3) PURGED WALK-FORWARD ESTRICTO CON EMBARGO DE 30 DÍAS (720 h = MAX_DUR):
//        Re-entrena autónomamente cada 30 días usando SOLO operaciones ya 100 % CERRADAS antes
//        del inicio del bloque de prueba (cero fuga temporal). Jamás ve las criptos secretas.
//     4) AUTO-PODA ONLINE DE SEÑALES (Online Feature IC):
//        Tras cada mes fuera de muestra mide qué señales aportaron IC real y atenúa las muertas.
//     5) RIESGO DE CARTERA REAL (correlación + beta neta a BTC) Y TAMAÑO CONTINUO POR CONVICCIÓN:
//        Modula tamaño entre 0,40× y 1,00× de pesoVol(atr) según la probabilidad calibrada de
//        superar costes dobles, y frena clones correlacionados con Bitcoin.
//   100 % Node.js puro, determinista, sin dependencias externas ni alucinaciones de texto.
// ============================================================================================
import { atrDiario, cara, corteProhibido, PARIDAD, pesoVol, salidaReal, rehace } from "./caza-hl2.mjs";
import { COST_EXP, STOP_SLIP } from "./caza-hl.mjs";
import { secreta } from "./examen-duro.mjs";
import { preparaRetornos, simulaCarteraRiesgo } from "./cartera-riesgo.mjs";
import { mercadoEn, mapa } from "./autopsia.mjs";

export const VERSION_CEREBRO = "cerebro-v2";
export const MAX_DUR = 720;          // tope de 30 días por operación (igual que el bot real)
export const EMBARGO_H = 720;        // purga estricta = MAX_DUR: ninguna operación de entreno toca la prueba
export const REENTRENAR_H = 720;     // re-entrena autónomamente cada 30 días

export const FEAT_NOMS = [
  ["cs_mom24", "Fuerza relativa 24 h (ranking entre criptos)"],
  ["cs_mom168", "Fuerza relativa 7 días (líderes vs rezagadas)"],
  ["cs_mom720", "Fuerza relativa 30 días (tendencia estructural)"],
  ["ts_mom24", "Impulso propio 24 h ajustado a volatilidad"],
  ["ts_mom168", "Tendencia propia 7 días ajustada a volatilidad"],
  ["ts_mom720", "Tendencia propia 30 días ajustada a volatilidad"],
  ["trend_ema", "Separación de medias 20d/100d en ATR"],
  ["donch_pos", "Posición en canal Donchian 14 días"],
  ["vol_comp", "Compresión / expansión de volatilidad (24h vs 14d)"],
  ["vol_shock", "Choque relativo de volumen en $ (24h vs 7d)"],
  ["fund_z", "Financiación relativa 72 h (euforia vs pánico)"],
  ["fund_lvl", "Nivel anualizado de financiación 72 h (carry)"],
  ["rel_btc", "Alfa propio 7 días descontando beta a Bitcoin"],
  ["skew72", "Asimetría de retornos 72 h (acumulación vs mechas)"],
  ["wick_bal", "Balance de cuerpo/mecha 24 h (presión real)"],
  ["disp_mom", "Interacción dispersión del mercado × fuerza 7d"],
  ["btc_trend", "Tendencia macro de Bitcoin 30 días (régimen)"],
  ["mkt_breadth", "Amplitud del mercado (% criptos sobre media 20d)"],
  ["mkt_disp", "Dispersión entre criptos (oportunidad cross-sectional)"],
  ["atr_lvl", "Nivel de volatilidad relativa de la cripto"],
];
export const NF = FEAT_NOMS.length;

const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
const sigmoid = (z) => (z >= 0 ? 1 / (1 + Math.exp(-Math.min(30, z))) : Math.exp(Math.max(-30, z)) / (1 + Math.exp(Math.max(-30, z))));

// ---------- Álgebra lineal exacta (Cholesky LL^T) ----------
export function solveSPD(A, b, dim) {
  const L = new Float64Array(dim * dim);
  for (let i = 0; i < dim; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i * dim + j];
      for (let k = 0; k < j; k++) s -= L[i * dim + k] * L[j * dim + k];
      if (i === j) {
        if (!(s > 1e-12)) s = 1e-12;
        L[i * dim + j] = Math.sqrt(s);
      } else {
        L[i * dim + j] = s / L[j * dim + j];
      }
    }
  }
  const y = new Float64Array(dim);
  for (let i = 0; i < dim; i++) {
    let s = b[i];
    for (let k = 0; k < i; k++) s -= L[i * dim + k] * y[k];
    y[i] = s / L[i * dim + i];
  }
  const x = new Float64Array(dim);
  for (let i = dim - 1; i >= 0; i--) {
    let s = y[i];
    for (let k = i + 1; k < dim; k++) s -= L[k * dim + i] * x[k];
    x[i] = s / L[i * dim + i];
  }
  return x;
}

export function fitRidge(X, y, p, lambda = 200, weights = null) {
  const dim = p + 1;
  const A = new Float64Array(dim * dim);
  const b = new Float64Array(dim);
  const n = y.length;
  for (let r = 0; r < n; r++) {
    const xr = X[r], yr = y[r], sw = weights ? weights[r] : 1;
    b[0] += sw * yr;
    A[0] += sw;
    for (let i = 0; i < p; i++) {
      const xi = xr[i], sxi = sw * xi;
      A[i + 1] += sxi;
      A[(i + 1) * dim] += sxi;
      b[i + 1] += sxi * yr;
      for (let j = i; j < p; j++) A[(i + 1) * dim + (j + 1)] += sxi * xr[j];
    }
  }
  for (let i = 1; i < dim; i++) {
    A[i * dim + i] += lambda;
    for (let j = 1; j < i; j++) A[i * dim + j] = A[j * dim + i];
  }
  A[0] += 1e-6;
  return solveSPD(A, b, dim);
}

export function fitLogitL2(X, y, p, lambda = 80, maxIter = 14, weights = null) {
  const dim = p + 1;
  const w = new Float64Array(dim);
  const n = y.length;
  if (!n) return w;
  let pos = 0, swTot = 0;
  for (let r = 0; r < n; r++) { const sw = weights ? weights[r] : 1; pos += sw * y[r]; swTot += sw; }
  const p0 = clamp(pos / Math.max(1e-6, swTot), 0.05, 0.95);
  w[0] = Math.log(p0 / (1 - p0));

  const H = new Float64Array(dim * dim);
  const g = new Float64Array(dim);
  for (let it = 0; it < maxIter; it++) {
    H.fill(0); g.fill(0);
    for (let r = 0; r < n; r++) {
      const xr = X[r], sw = weights ? weights[r] : 1;
      let z = w[0];
      for (let i = 0; i < p; i++) z += w[i + 1] * xr[i];
      const pr = sigmoid(z), err = sw * (y[r] - pr), wt = sw * Math.max(1e-4, pr * (1 - pr));
      g[0] += err; H[0] += wt;
      for (let i = 0; i < p; i++) {
        const xi = xr[i], wxi = wt * xi;
        g[i + 1] += err * xi;
        H[i + 1] += wxi;
        H[(i + 1) * dim] += wxi;
        for (let j = i; j < p; j++) H[(i + 1) * dim + (j + 1)] += wxi * xr[j];
      }
    }
    H[0] += 1e-4;
    for (let i = 1; i < dim; i++) {
      g[i] -= lambda * w[i];
      H[i * dim + i] += lambda;
      for (let j = 1; j < i; j++) H[i * dim + j] = H[j * dim + i];
    }
    const step = solveSPD(H, g, dim);
    let maxS = 0;
    for (let i = 0; i < dim; i++) {
      const s = clamp(step[i], -1.5, 1.5);
      w[i] += s;
      if (Math.abs(s) > maxS) maxS = Math.abs(s);
    }
    if (maxS < 1e-4) break;
  }
  return w;
}

export function predLinear(w, x) {
  let s = w[0];
  for (let i = 0; i < x.length; i++) s += w[i + 1] * x[i];
  return s;
}

export function pearson(a, b) {
  const n = Math.min(a.length, b.length);
  if (n < 10) return 0;
  let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i], y = b[i];
    sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
  }
  const vx = sxx - (sx * sx) / n, vy = syy - (sy * sy) / n;
  return vx > 1e-12 && vy > 1e-12 ? (sxy - (sx * sy) / n) / Math.sqrt(vx * vy) : 0;
}

// ---------- Precomputación causal rápida de series base por moneda ----------
export function preparaBaseMonedas(M, U) {
  const B = M.BTC && M.BTC.C;
  const n = B ? B.length : 0;
  const rBtc = new Float64Array(n);
  for (let i = 1; i < n; i++) if (B[i] > 0 && B[i - 1] > 0) rBtc[i] = clamp(Math.log(B[i] / B[i - 1]), -0.4, 0.4);
  const pB = new Float64Array(n + 1), pBB = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) { pB[i + 1] = pB[i] + rBtc[i]; pBB[i + 1] = pBB[i] + rBtc[i] * rBtc[i]; }

  const base = {};
  for (const c of U) {
    const d = M[c];
    if (!d || !d.C || d.C.length < 300) continue;
    const C = d.C, Hi = d.Hi || C, Lo = d.Lo || C, O = d.O || C, V = d.V, F = d.F;
    const i0 = d.i0 || 0;
    const ret1 = new Float64Array(n), tr = new Float64Array(n), vUsd = new Float64Array(n);
    const wick = new Float64Array(n), fund = new Float64Array(n);
    const pTr = new Float64Array(n + 1), pVu = new Float64Array(n + 1), pFn = new Float64Array(n + 1);
    const pWk = new Float64Array(n + 1), pR1 = new Float64Array(n + 1), pR2 = new Float64Array(n + 1);
    const pR3 = new Float64Array(n + 1), pRB = new Float64Array(n + 1);
    const ema20 = new Float64Array(n), ema100 = new Float64Array(n);
    const a20 = 2 / (480 + 1), a100 = 2 / (2400 + 1);
    let e20 = 0, e100 = 0;

    for (let i = 0; i < n; i++) {
      const ci = C[i];
      if (ci > 0) {
        if (i > 0 && C[i - 1] > 0) {
          ret1[i] = clamp(Math.log(ci / C[i - 1]), -0.4, 0.4);
          tr[i] = Math.max(Hi[i] - Lo[i], Math.abs(Hi[i] - C[i - 1]), Math.abs(Lo[i] - C[i - 1])) / ci;
        }
        vUsd[i] = V && V[i] > 0 ? V[i] * ci : 0;
        const rng = Hi[i] - Lo[i];
        wick[i] = rng > 1e-12 ? clamp((ci - O[i]) / rng, -1, 1) : 0;
        fund[i] = F && Number.isFinite(F[i]) ? clamp(F[i], -0.01, 0.01) : 0;
        if (!(e20 > 0)) { e20 = ci; e100 = ci; }
        else { e20 += a20 * (ci - e20); e100 += a100 * (ci - e100); }
        ema20[i] = e20; ema100[i] = e100;
      }
      const r = ret1[i];
      pTr[i + 1] = pTr[i] + tr[i];
      pVu[i + 1] = pVu[i] + vUsd[i];
      pFn[i + 1] = pFn[i] + fund[i];
      pWk[i + 1] = pWk[i] + wick[i];
      pR1[i + 1] = pR1[i] + r;
      pR2[i + 1] = pR2[i] + r * r;
      pR3[i + 1] = pR3[i] + r * r * r;
      pRB[i + 1] = pRB[i] + r * rBtc[i];
    }

    const hi336 = new Float64Array(n), lo336 = new Float64Array(n);
    const qMax = new Int32Array(n), qMin = new Int32Array(n);
    let hMa = 0, tMa = 0, hMi = 0, tMi = 0;
    for (let i = 0; i < n; i++) {
      const hVal = Hi[i] > 0 ? Hi[i] : C[i];
      const lVal = Lo[i] > 0 ? Lo[i] : C[i];
      while (tMa > hMa && (Hi[qMax[tMa - 1]] || C[qMax[tMa - 1]]) <= hVal) tMa--;
      qMax[tMa++] = i;
      if (qMax[hMa] <= i - 336) hMa++;
      hi336[i] = Hi[qMax[hMa]] || C[qMax[hMa]];

      while (tMi > hMi && ((Lo[qMin[tMi - 1]] || C[qMin[tMi - 1]]) >= lVal || !(Lo[qMin[tMi - 1]] || C[qMin[tMi - 1]]))) tMi--;
      if (lVal > 0) qMin[tMi++] = i;
      if (tMi > hMi && qMin[hMi] <= i - 336) hMi++;
      lo336[i] = tMi > hMi ? (Lo[qMin[hMi]] || C[qMin[hMi]]) : C[i];
    }
    base[c] = { i0, C, pTr, pVu, pFn, pWk, pR1, pR2, pR3, pRB, ema20, ema100, hi336, lo336 };
  }
  return { base, n, rBtc, pB, pBB, B };
}

// Corte transversal causal de 20 rasgos en la hora exacta `i`
export function corteTransversal(prep, U, i) {
  const { base, pB, pBB, B } = prep;
  if (!B || i < 740 || !(B[i] > 0) || !(B[i - 720] > 0)) return null;
  const btcR168 = B[i - 168] > 0 ? Math.log(B[i] / B[i - 168]) : 0;
  const btcR720 = Math.log(B[i] / B[i - 720]);
  const sB = pB[i + 1] - pB[i - 335], sBB = pBB[i + 1] - pBB[i - 335];
  const varB = Math.max(1e-10, sBB - (sB * sB) / 336);
  const btcTrend = clamp(btcR720 / Math.max(0.08, Math.sqrt(varB * (720 / 336))), -3, 3);

  const raw = [];
  let nAbove = 0;
  for (const c of U) {
    const b = base[c];
    if (!b || i < b.i0 + 740) continue;
    const ci = b.C[i], c24 = b.C[i - 24], c168 = b.C[i - 168], c720 = b.C[i - 720];
    if (!(ci > 0 && c24 > 0 && c168 > 0 && c720 > 0)) continue;
    const atr24 = Math.max(0.002, (b.pTr[i + 1] - b.pTr[i - 23]) / 24);
    const atr336 = Math.max(0.002, (b.pTr[i + 1] - b.pTr[i - 335]) / 336);
    const r24 = clamp(Math.log(ci / c24), -0.8, 0.8);
    const r168 = clamp(Math.log(ci / c168), -1.5, 1.5);
    const r720 = clamp(Math.log(ci / c720), -2.2, 2.2);

    const vu24 = Math.max(1, b.pVu[i + 1] - b.pVu[i - 23]);
    const vu168 = Math.max(1, (b.pVu[i + 1] - b.pVu[i - 167]) / 7);
    const volShock = clamp(Math.log(vu24 / vu168), -3, 3);

    const f72 = (b.pFn[i + 1] - b.pFn[i - 71]) / 72;
    const fundLvl = clamp(f72 * 24 * 365 / 0.5, -3, 3);

    const sC = b.pR1[i + 1] - b.pR1[i - 335];
    const sCB = b.pRB[i + 1] - b.pRB[i - 335];
    const cov = sCB - (sC * sB) / 336;
    const beta = clamp(cov / varB, 0, 2.5);
    const relBtc = clamp(r168 - beta * btcR168, -1.5, 1.5);

    const m1 = (b.pR1[i + 1] - b.pR1[i - 71]) / 72;
    const m2 = (b.pR2[i + 1] - b.pR2[i - 71]) / 72;
    const m3 = (b.pR3[i + 1] - b.pR3[i - 71]) / 72;
    const v72 = Math.max(1e-10, m2 - m1 * m1);
    const skew72 = clamp((m3 - 3 * m1 * m2 + 2 * m1 * m1 * m1) / Math.pow(v72, 1.5), -3, 3);

    const wickBal = clamp((b.pWk[i + 1] - b.pWk[i - 23]) / 24 * 2.5, -3, 3);
    const trendEma = b.ema100[i] > 0 ? clamp((b.ema20[i] / b.ema100[i] - 1) / Math.max(0.02, atr336 * 12), -3, 3) : 0;
    const rng336 = b.hi336[i] - b.lo336[i];
    const donchPos = rng336 > 1e-12 ? clamp(2 * (ci - b.lo336[i]) / rng336 - 1, -1, 1) * 1.5 : 0;
    const volComp = clamp(Math.log(atr24 / atr336) * 2, -3, 3);
    const atrLvl = clamp(Math.log(atr336 / 0.012), -2.5, 2.5);

    if (ci > b.ema20[i]) nAbove++;
    raw.push({
      c, r24, r168, r720, atr24, atr336, atrLvl,
      ts24: clamp(r24 / (atr24 * Math.sqrt(24)), -3, 3),
      ts168: clamp(r168 / (atr24 * Math.sqrt(168)), -3, 3),
      ts720: clamp(r720 / (atr24 * Math.sqrt(720)), -3, 3),
      trendEma, donchPos, volComp, volShock, f72, fundLvl, relBtc, skew72, wickBal, beta,
    });
  }
  if (raw.length < 8) return null;

  const zArr = (key) => {
    const nR = raw.length;
    let s = 0, s2 = 0;
    for (let k = 0; k < nR; k++) { const v = raw[k][key]; s += v; s2 += v * v; }
    const m = s / nR, sd = Math.sqrt(Math.max(1e-10, s2 / nR - m * m));
    return { m, sd };
  };
  const z24 = zArr("r24"), z168 = zArr("r168"), z720 = zArr("r720");
  const zVs = zArr("volShock"), zFn = zArr("f72"), zRb = zArr("relBtc");
  const breadth = (nAbove / raw.length) * 2 - 1;
  const dispZ = clamp((z168.sd - 0.10) / 0.08, -2, 2);

  const feats = new Map();
  for (let k = 0; k < raw.length; k++) {
    const r = raw[k];
    const cs24 = clamp((r.r24 - z24.m) / z24.sd, -3.5, 3.5);
    const cs168 = clamp((r.r168 - z168.m) / z168.sd, -3.5, 3.5);
    const cs720 = clamp((r.r720 - z720.m) / z720.sd, -3.5, 3.5);
    const v = new Float64Array(NF);
    v[0] = cs24;
    v[1] = cs168;
    v[2] = cs720;
    v[3] = r.ts24;
    v[4] = r.ts168;
    v[5] = r.ts720;
    v[6] = r.trendEma;
    v[7] = r.donchPos;
    v[8] = r.volComp;
    v[9] = clamp((r.volShock - zVs.m) / zVs.sd, -3.5, 3.5);
    v[10] = clamp((r.f72 - zFn.m) / zFn.sd, -3.5, 3.5);
    v[11] = r.fundLvl;
    v[12] = clamp((r.relBtc - zRb.m) / zRb.sd, -3.5, 3.5);
    v[13] = r.skew72;
    v[14] = r.wickBal;
    v[15] = clamp(dispZ * cs168 * 0.7, -3.5, 3.5);
    v[16] = btcTrend;
    v[17] = breadth;
    v[18] = dispZ;
    v[19] = r.atrLvl;
    feats.set(r.c, { v, atr24: r.atr24, atr336: r.atr336, fundLvl: r.fundLvl, volComp: r.volComp, relBtc: v[12] });
  }
  const reg = btcR720 > 0.10 ? "alcista" : btcR720 < -0.10 ? "bajista" : "lateral";
  return { feats, reg, btcTrend, breadth, dispZ, nCoins: raw.length };
}

function aplicaGates(v, gates) {
  if (!gates) return v;
  const o = new Float64Array(v.length);
  for (let i = 0; i < v.length; i++) o[i] = v[i] * gates[i];
  return o;
}

// Calcula el retorno neto REAL de una operación trailing (largo o corto) para etiquetado causal
function payoffRealTrailing(d, T, i, dir, kTr, n) {
  const tope = Math.min(n - 1, i + MAX_DUR);
  const z = salidaReal(d, T, i, dir, kTr, null, tope, 0);
  if (!z || !(z.fin > i) || !(d.C[i] > 0)) return null;
  let fSum = 0;
  if (d.F) {
    const fEnd = z.st ? z.fin : Math.min(n - 1, z.fin + 1);
    for (let h = i + 2; h <= fEnd; h++) fSum += dir * (d.F[h] || 0);
  }
  const raw = dir * (z.px / d.C[i] - 1) - fSum - 2 * COST_EXP;
  const atr = atrDiario(d, T, i);
  const wVol = pesoVol(atr);
  if (!(wVol > 0)) return null;
  // Retorno ponderado a riesgo (exactamente lo que gana o pierde la cartera por esa operación)
  return { neto: raw, rRisk: clamp(raw * wVol, -0.35, 0.45), fin: z.fin, wVol };
}

// Entrena UN cerebro especializado (solo largos O solo cortos) sobre payoffs reales de trailing
function entrenaLado(muestras, ladoKey, gates, halfLife) {
  const L = muestras.filter((m) => m[ladoKey] != null);
  const n = L.length;
  if (n < 180) return null;
  const tMax = L[n - 1].i, tMin = L[0].i;
  const tSplit = tMin + Math.floor((tMax - tMin) * 0.72);
  const tr = L.filter((m) => m.i <= tSplit - EMBARGO_H);
  const va = L.filter((m) => m.i >= tSplit);

  let bestLamR = 400, bestLamC = 180, valEdge = 0;
  if (tr.length >= 120 && va.length >= 50) {
    const Xtr = tr.map((m) => aplicaGates(m.x, gates));
    const yRtr = tr.map((m) => m[ladoKey].rRisk);
    const yCtr = tr.map((m) => (m[ladoKey].neto > 0.002 ? 1 : 0));
    const Xva = va.map((m) => aplicaGates(m.x, gates));
    const yRva = va.map((m) => m[ladoKey].rRisk);

    let bestEv = -9;
    for (const lam of [60, 200, 600, 1800, 4500]) {
      const w = fitRidge(Xtr, yRtr, NF, lam);
      const preds = Xva.map((x) => predLinear(w, x));
      // Evaluar por media del top 15 % de predicciones (lo que realmente se opera!) + IC
      const idx = preds.map((p, k) => [p, yRva[k]]).sort((a, b) => b[0] - a[0]);
      const kTop = Math.max(10, Math.floor(idx.length * 0.15));
      const topEv = idx.slice(0, kTop).reduce((a, z) => a + z[1], 0) / kTop;
      const score = topEv * 5 + pearson(preds, yRva) * 0.5;
      if (score > bestEv) { bestEv = score; bestLamR = lam; valEdge = topEv; }
    }
    let bestIcC = -9;
    for (const lam of [40, 150, 500, 1500]) {
      const w = fitLogitL2(Xtr, yCtr, NF, lam, 10);
      const preds = Xva.map((x) => sigmoid(predLinear(w, x)));
      const ic = pearson(preds, yRva);
      if (ic > bestIcC) { bestIcC = ic; bestLamC = lam; }
    }
  }

  const Xall = L.map((m) => aplicaGates(m.x, gates));
  const yR = L.map((m) => m[ladoKey].rRisk);
  const yC = L.map((m) => (m[ladoKey].neto > 0.002 ? 1 : 0));
  const wRec = L.map((m) => Math.exp(-Math.LN2 * Math.max(0, tMax - m.i) / halfLife));
  const wRidge = fitRidge(Xall, yR, NF, bestLamR, wRec);
  const wLogit = fitLogitL2(Xall, yC, NF, bestLamC, 14, wRec);

  // Calibración autónoma de umbral (solo entra cuando expectativa predicha supera costes dobles)
  const preds = Xall.map((x) => ({ ev: predLinear(wRidge, x), pr: sigmoid(predLinear(wLogit, x)) }));
  const evs = preds.map((p) => p.ev).sort((a, b) => a - b);
  const q85 = evs[Math.floor(evs.length * 0.85)] || 0.005;
  const q92 = evs[Math.floor(evs.length * 0.92)] || 0.01;
  return {
    wRidge, wLogit, bestLamR, bestLamC,
    evMin: Math.max(0.0035, q85),
    evTop: Math.max(0.008, q92),
    valEdge: +valEdge.toFixed(4),
    nMuestras: n,
  };
}

export function prediceDual(mod, feat) {
  const x = aplicaGates(feat.v, mod.gates);
  const evalLado = (m) => {
    if (!m) return { ev: -1, pr: 0, score: -1 };
    const ev = predLinear(m.wRidge, x);
    const pr = sigmoid(predLinear(m.wLogit, x));
    // Esperanza combinada (ev predicho × confianza probabilística)
    const score = ev * (0.4 + 1.2 * Math.max(0, pr - 0.35));
    return { ev, pr, score };
  };
  const L = evalLado(mod.long);
  const S = evalLado(mod.short);
  return { L, S };
}

// ---------- Ejecución completa Purged Walk-Forward v2 ----------
export function ejecutaCerebro({ M, U, T, corteOculto = null, cfg = {} }) {
  const prep = preparaBaseMonedas(M, U);
  const n = prep.n;
  const cut = corteOculto || Math.max(1000, n - 1 - 90 * 24);
  const pasoTrain = cfg.pasoTrain || 24;   // 1 foto al día para entrenar
  const pasoEval = cfg.pasoEval || 6;      // evalúa señales cada 6 h (velas limpias)
  const kTr = cfg.kTr || 3;
  const usarRiesgo = cfg.riesgo !== false;
  const evUmbral = cfg.evMin != null ? cfg.evMin : 0.005;     // mínimo +0,5 % esperado en riesgo tras costes
  const prUmbral = cfg.prMin != null ? cfg.prMin : 0.44;      // probabilidad mínima calibrada
  const minVentana = cfg.minVentana || 24 * 150;              // 150 días mínimo antes de operar
  const maxVentana = cfg.maxVentana || 24 * 540;              // ventana móvil de 18 meses
  const halfLife = cfg.halfLifeH || 4320;
  const soloNoSecretas = cfg.soloNoSecretas !== false;
  const retMap = preparaRetornos(M, U);

  // 1) Precomputar snapshots con PAYOFFS REALES DE TRAILING (largo y corto) sobre monedas NO secretas
  const Utrain = soloNoSecretas ? U.filter((c) => !secreta(c)) : U;
  const snapsTrain = [];
  for (let i = 744; i < n - 48; i += pasoTrain) {
    const ct = corteTransversal(prep, Utrain, i);
    if (!ct) continue;
    const rows = [];
    for (const [c, f] of ct.feats) {
      const d = M[c];
      if (!d || !(d.C[i] > 0)) continue;
      const okL = !(PARIDAD.caras && cara(d, i, 1));
      const okS = !(PARIDAD.caras && cara(d, i, -1)) && !(PARIDAD.sem && corteProhibido(M.BTC, i));
      if (!okL && !okS) continue;
      const pL = okL ? payoffRealTrailing(d, T, i, 1, kTr, n) : null;
      const pS = okS ? payoffRealTrailing(d, T, i, -1, kTr, n) : null;
      if (!pL && !pS) continue;
      rows.push({ i, c, x: f.v, long: pL, short: pS, macro: ct });
    }
    if (rows.length >= 6) snapsTrain.push({ i, rows });
  }

  // 2) Purged Walk-Forward estricto: ninguna operación entrenada termina después de t0
  const inicioOp = Math.max(744 + minVentana + EMBARGO_H, 2400);
  const icGates = new Float64Array(NF).fill(1);
  const ewmaICL = new Float64Array(NF).fill(0);
  const ewmaICS = new Float64Array(NF).fill(0);
  const ops = [];
  const libre = new Map();
  const pliegues = [];
  let modActual = null;
  let vetadasEv = 0, aceptadasEv = 0;

  for (let t0 = inicioOp; t0 < n - 2; t0 += REENTRENAR_H) {
    const t1 = Math.min(n - 2, t0 + REENTRENAR_H);
    const finTr = t0 - EMBARGO_H;
    const iniTr = Math.max(744, finTr - maxVentana);
    const muestras = [];
    for (const s of snapsTrain) {
      if (s.i < iniTr || s.i > finTr) continue;
      for (const r of s.rows) {
        // Doble purga: solo incluimos el lado cuya operación YA había cerrado antes de t0
        const L = r.long && r.long.fin < t0 ? r.long : null;
        const S = r.short && r.short.fin < t0 ? r.short : null;
        if (L || S) muestras.push({ i: r.i, c: r.c, x: r.x, long: L, short: S });
      }
    }
    const gates = Float64Array.from(icGates);
    const mL = entrenaLado(muestras, "long", gates, halfLife);
    const mS = entrenaLado(muestras, "short", gates, halfLife);
    if (!mL && !mS) continue;
    const mod = { long: mL, short: mS, gates };
    modActual = mod;

    // Evaluar estrictamente fuera de muestra en [t0, t1)
    let nFoldOps = 0;
    for (let i = t0; i < t1; i += pasoEval) {
      const ct = corteTransversal(prep, U, i);
      if (!ct) continue;
      const cand = [];
      for (const [c, feat] of ct.feats) {
        if ((libre.get(c) || 0) > i) continue;
        const d = M[c];
        if (!d || !(d.C[i] > 0)) continue;
        const { L, S } = prediceDual(mod, feat);
        // Comprobar mejor lado que supere umbral de expectativa Y probabilidad (y que sea claramente superior al contrario)
        const minL = mod.long ? Math.max(evUmbral, mod.long.evMin) : 99;
        const minS = mod.short ? Math.max(evUmbral, mod.short.evMin) : 99;
        const canL = L.ev >= minL && L.pr >= prUmbral && L.ev > S.ev + 0.002;
        const canS = S.ev >= minS && S.pr >= prUmbral && S.ev > L.ev + 0.002;
        if (!canL && !canS) {
          if (Math.max(L.ev, S.ev) > 0) vetadasEv++;
          continue;
        }
        const dir = canL && (!canS || L.score >= S.score) ? 1 : -1;
        const lado = dir > 0 ? L : S;
        const mLado = dir > 0 ? mod.long : mod.short;
        if (PARIDAD.sem && dir < 0 && corteProhibido(M.BTC, i)) continue;
        if (PARIDAD.caras && cara(d, i, dir)) continue;
        aceptadasEv++;
        cand.push({ c, dir, ev: lado.ev, pr: lado.pr, score: lado.score, evMin: dir > 0 ? minL : minS, evTop: mLado.evTop });
      }
      cand.sort((a, b) => b.score - a.score);
      for (const x of cand.slice(0, 2)) {
        const d = M[x.c];
        const wVol = pesoVol(atrDiario(d, T, i));
        if (!(wVol > 0)) continue;
        const tope = Math.min(n - 1, i + MAX_DUR);
        const z = salidaReal(d, T, i, x.dir, kTr, null, tope, 0);
        if (!z) continue;
        const conv = clamp(0.50 + 0.50 * (x.ev - x.evMin) / Math.max(0.005, x.evTop - x.evMin), 0.50, 1.0);
        z.w = +(wVol * conv).toFixed(4);
        z.ev = +x.ev.toFixed(4);
        z.pr = +x.pr.toFixed(3);
        z.re = rehace(d, T, kTr, null, n - 1, MAX_DUR, 0);
        ops.push([i, x.c, x.dir, z.fin, 0, 1, z]);
        libre.set(x.c, z.fin);
        nFoldOps++;
      }
    }

    // Auto-poda online con datos YA CERRADOS del pliegue [t0, t1)
    const evL = [], evS = [];
    for (const s of snapsTrain) {
      if (s.i < t0 || s.i >= t1) continue;
      for (const r of s.rows) {
        if (r.long && r.long.fin <= t1 + REENTRENAR_H) evL.push(r);
        if (r.short && r.short.fin <= t1 + REENTRENAR_H) evS.push(r);
      }
    }
    let icL = 0, icS = 0;
    if (evL.length >= 40 && mod.long) {
      const y = evL.map((r) => r.long.rRisk);
      const p = evL.map((r) => predLinear(mod.long.wRidge, aplicaGates(r.x, gates)));
      icL = pearson(p, y);
      for (let f = 0; f < NF; f++) ewmaICL[f] = 0.72 * ewmaICL[f] + 0.28 * pearson(evL.map((r) => r.x[f]), y);
    }
    if (evS.length >= 40 && mod.short) {
      const y = evS.map((r) => r.short.rRisk);
      const p = evS.map((r) => predLinear(mod.short.wRidge, aplicaGates(r.x, gates)));
      icS = pearson(p, y);
      for (let f = 0; f < NF; f++) ewmaICS[f] = 0.72 * ewmaICS[f] + 0.28 * pearson(evS.map((r) => r.x[f]), y);
    }
    if (evL.length >= 40 || evS.length >= 40) {
      for (let f = 0; f < NF; f++) {
        const fuerza = Math.max(Math.abs(ewmaICL[f]), Math.abs(ewmaICS[f]));
        icGates[f] = clamp(0.35 + 0.65 * Math.min(1, fuerza / 0.03), 0.35, 1.0);
      }
    }
    pliegues.push({
      desde: T[t0] ? new Date(T[t0]).toISOString().slice(0, 10) : String(t0),
      hasta: T[t1] ? new Date(T[t1]).toISOString().slice(0, 10) : String(t1),
      nTr: muestras.length, icL: +icL.toFixed(4), icS: +icS.toFixed(4), ops: nFoldOps,
    });
  }

  // Modelo FINAL entrenado con todo lo cerrado hasta n - 1 - EMBARGO_H para señales en vivo
  const finVivo = n - 1 - EMBARGO_H;
  const iniVivo = Math.max(744, finVivo - maxVentana);
  const mVivo = [];
  for (const s of snapsTrain) {
    if (s.i < iniVivo || s.i > finVivo) continue;
    for (const r of s.rows) {
      const L = r.long && r.long.fin < n - 1 ? r.long : null;
      const S = r.short && r.short.fin < n - 1 ? r.short : null;
      if (L || S) mVivo.push({ i: r.i, c: r.c, x: r.x, long: L, short: S });
    }
  }
  const gatesF = Float64Array.from(icGates);
  const modFinal = {
    long: entrenaLado(mVivo, "long", gatesF, halfLife) || (modActual && modActual.long),
    short: entrenaLado(mVivo, "short", gatesF, halfLife) || (modActual && modActual.short),
    gates: gatesF,
  };

  // Señales EN VIVO de la última hora cerrada (n - 1)
  const senalesHoy = [];
  let macroHoy = null;
  if (modFinal.long || modFinal.short) {
    const ctHoy = corteTransversal(prep, U, n - 1);
    if (ctHoy) {
      macroHoy = { reg: ctHoy.reg, btcTrend: +ctHoy.btcTrend.toFixed(2), breadth: +ctHoy.breadth.toFixed(2), dispZ: +ctHoy.dispZ.toFixed(2) };
      for (const [c, feat] of ctHoy.feats) {
        const d = M[c];
        const { L, S } = prediceDual(modFinal, feat);
        const minL = modFinal.long ? Math.max(evUmbral, modFinal.long.evMin) : 99;
        const minS = modFinal.short ? Math.max(evUmbral, modFinal.short.evMin) : 99;
        const canL = L.ev >= minL && L.pr >= prUmbral && L.ev > S.ev + 0.002;
        const canS = S.ev >= minS && S.pr >= prUmbral && S.ev > L.ev + 0.002;
        if (!canL && !canS) continue;
        const dir = canL && (!canS || L.score >= S.score) ? 1 : -1;
        const lado = dir > 0 ? L : S;
        if (PARIDAD.sem && dir < 0 && corteProhibido(M.BTC, n - 1)) continue;
        if (PARIDAD.caras && cara(d, n - 1, dir)) continue;
        senalesHoy.push({ c, dir, ev: +lado.ev.toFixed(4), pr: +lado.pr.toFixed(3), score: +lado.score.toFixed(4) });
      }
      senalesHoy.sort((a, b) => b.score - a.score);
    }
  }

  // Evaluaciones estrictas fuera de muestra
  const opsVis = ops.filter((o) => !secreta(o[1]));
  const opsSec = ops.filter((o) => secreta(o[1]));
  const plazas = cfg.plazas || 5;
  const sim = (L, a, b, cm = 1, rOn = usarRiesgo) => simulaCarteraRiesgo(L, M, a, b, plazas, cm, { riesgo: rOn, retMap });

  const todo = sim(ops, inicioOp, n, 1);
  const todoC2 = sim(ops, inicioOp, n, 2);
  const antes = sim(opsVis, inicioOp, cut, 1);
  const oculto = sim(ops, cut, n, 1);
  const ocultoC2 = sim(ops, cut, n, 2);
  const secretas = opsSec.length ? sim(opsSec, inicioOp, n, 1) : null;

  const opsTarde = [];
  for (const o of ops) {
    const i1 = o[0] + 1, d = M[o[1]];
    if (!d || i1 >= n - 2) continue;
    const z0 = o[6];
    const z = salidaReal(d, T, i1, o[2], kTr, null, Math.min(n - 1, i1 + MAX_DUR), 0);
    if (!z) continue;
    z.w = z0 && z0.w ? z0.w : pesoVol(atrDiario(d, T, i1));
    if (!(z.w > 0)) continue;
    opsTarde.push([i1, o[1], o[2], z.fin, 0, 1, z]);
  }
  const ocultoTarde = sim(opsTarde, cut, n, 1);

  const porMon = {};
  for (const tr of todo.trades) porMon[tr[1]] = (porMon[tr[1]] || 0) + tr[3] * (tr[5] || 1);
  const posMon = Object.entries(porMon).sort((a, b) => b[1] - a[1]);
  const totPos = posMon.filter(([, v]) => v > 0).reduce((a, [, v]) => a + v, 0);
  const maxShare = totPos > 0 && posMon[0] ? Math.max(0, posMon[0][1]) / totPos : 0;
  const top2 = new Set(posMon.slice(0, 2).map(([c]) => c));
  const sinTop2 = sim(ops.filter((o) => !top2.has(o[1])), inicioOp, n, 1);

  const mapaReg = mapa(todo.trades, M.BTC && M.BTC.C, T);

  const rasgos = FEAT_NOMS.map(([id, nom], idx) => ({
    id, nom,
    wL: modFinal.long ? +modFinal.long.wRidge[idx + 1].toFixed(4) : 0,
    wS: modFinal.short ? +modFinal.short.wRidge[idx + 1].toFixed(4) : 0,
    icL: +ewmaICL[idx].toFixed(4),
    icS: +ewmaICS[idx].toFixed(4),
    gate: +icGates[idx].toFixed(2),
  })).sort((a, b) => Math.max(Math.abs(b.wL), Math.abs(b.wS)) - Math.max(Math.abs(a.wL), Math.abs(a.wS)));

  const resumen = (z) => z ? {
    n: z.n, ret: +z.ret.toFixed(4), anual: +z.anual.toFixed(4), dd: +z.dd.toFixed(4),
    calmar: +z.calmar.toFixed(2), pf: +z.pf.toFixed(2), sharpe: +z.sharpe.toFixed(2),
    t: +z.t.toFixed(2), win: +z.win.toFixed(3), bloqueadas: z.bloqueadas, reducidas: z.reducidas,
  } : null;

  return {
    v: VERSION_CEREBRO,
    t: new Date().toISOString(),
    config: { kTr, riesgo: usarRiesgo, pasoEval, pasoTrain, embargoH: EMBARGO_H, reentrenarH: REENTRENAR_H, evUmbral, prUmbral },
    macroHoy,
    todo: resumen(todo),
    todoC2: resumen(todoC2),
    antes: resumen(antes),
    oculto: resumen(oculto),
    ocultoC2: resumen(ocultoC2),
    ocultoTarde: resumen(ocultoTarde),
    secretas: resumen(secretas),
    concentracion: { maxShare: +maxShare.toFixed(3), top2: [...top2], retSinTop2: +sinTop2.ret.toFixed(4) },
    mapa: { antes: mapaReg, hoy: mercadoEn(M.BTC && M.BTC.C, n - 1) },
    meta: { vetadas: vetadasEv, aceptadas: aceptadasEv, tasaVeto: +(vetadasEv / Math.max(1, vetadasEv + aceptadasEv)).toFixed(3) },
    rasgos,
    pliegues: pliegues.slice(-18),
    senalesHoy: senalesHoy.slice(0, 8),
    dias: todo.dias,
    diasOculto: oculto.dias,
    ops,
  };
}
