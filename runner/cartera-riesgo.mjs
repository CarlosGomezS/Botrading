// ============================================================================================
// #792 · 🛡️ RIESGO DE CARTERA (CORRELACIÓN + BETA A BTC) Y SALIDA ADAPTATIVA EN 2 TRAMOS
//   1) Control de correlación y beta neta a Bitcoin: evita abrir 5 clones que en realidad son
//      una sola apuesta direccional a BTC; premia coberturas y monedas descorrelacionadas.
//   2) Salida adaptativa en 2 tramos (misma física exacta que salidaReal): deja respirar al
//      principio (k1 × ATR) y, una vez asegurada una ventaja (MFE ≥ gatillo × ATR), aprieta
//      el trailing a k2 × ATR y protege el punto de entrada + costes para frenar la devolución
//      de ganancias sin cortar las tendencias grandes.
//   Todo 100 % causal (solo usa velas cerradas ≤ i) y sin dependencias externas.
// ============================================================================================
import { atrDiario, PARIDAD, pesoVol } from "./caza-hl2.mjs";
import { COST_EXP, STOP_SLIP, STOP_EMERG_LAB, salidaStop, turno } from "./caza-hl.mjs";

const EMERG = 0.25, MEJORA = 0.015, SL = 0.003, TOPE = 0.10;

// Retornos logarítmicos horarios por moneda (precalculados una vez por universo)
export function preparaRetornos(M, U) {
  const out = {};
  for (const c of U || Object.keys(M || {})) {
    const C = M[c] && M[c].C;
    if (!C || !C.length) continue;
    const r = new Float64Array(C.length);
    for (let i = 1; i < C.length; i++) {
      if (C[i] > 0 && C[i - 1] > 0) {
        const v = Math.log(C[i] / C[i - 1]);
        r[i] = Number.isFinite(v) ? Math.max(-0.5, Math.min(0.5, v)) : 0;
      }
    }
    out[c] = r;
  }
  return out;
}

// Correlación causal de Pearson entre dos monedas en las últimas `vent` horas cerradas hasta `i`
export function corrVentana(rA, rB, i, vent = 336) {
  if (!rA || !rB || i < 48) return 0;
  const a0 = Math.max(1, i - vent + 1), a1 = Math.min(i, rA.length - 1, rB.length - 1);
  let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let k = a0; k <= a1; k++) {
    const x = rA[k], y = rB[k];
    if (x === 0 && y === 0) continue;
    n++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
  }
  if (n < 48) return 0;
  const vx = sxx - (sx * sx) / n, vy = syy - (sy * sy) / n;
  if (!(vx > 1e-12 && vy > 1e-12)) return 0;
  const r = (sxy - (sx * sy) / n) / Math.sqrt(vx * vy);
  return Number.isFinite(r) ? Math.max(-1, Math.min(1, r)) : 0;
}

// Beta causal respecto a Bitcoin en las últimas `vent` horas cerradas hasta `i`
export function betaBTC(rC, rBtc, i, vent = 336) {
  if (!rC || !rBtc || i < 48) return 1;
  if (rC === rBtc) return 1;
  const a0 = Math.max(1, i - vent + 1), a1 = Math.min(i, rC.length - 1, rBtc.length - 1);
  let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let k = a0; k <= a1; k++) {
    const x = rBtc[k], y = rC[k];
    if (x === 0 && y === 0) continue;
    n++; sx += x; sy += y; sxx += x * x; sxy += x * y;
  }
  if (n < 48) return 1;
  const vx = sxx - (sx * sx) / n;
  if (!(vx > 1e-12)) return 1;
  const b = (sxy - (sx * sy) / n) / vx;
  return Number.isFinite(b) ? Math.max(0, Math.min(3, b)) : 1;
}

// Control de riesgo a nivel de CARTERA: mide solapamiento direccional por correlación y beta neta a BTC.
//   - Si el candidato va en el MISMO sentido que posiciones muy correlacionadas, reduce tamaño suavemente
//     (1 / sqrt(1 + alfa * solapamiento)) o bloquea si supera maxOv / maxBetaNet.
//   - Si va en sentido CONTRARIO (cobertura natural) o es descorrelacionado, pasa a tamaño completo.
export function escalaRiesgoCartera(cand, abiertas, retMap, i, cfg = {}) {
  const vent = cfg.vent || 336;
  const alfa = cfg.alfa != null ? cfg.alfa : 0.45;
  const maxOv = cfg.maxOv != null ? cfg.maxOv : 2.3;
  const maxBetaNet = cfg.maxBetaNet != null ? cfg.maxBetaNet : 3.2;
  const rC = retMap[cand.c], rBtc = retMap.BTC;
  const w0 = +cand.w > 0 ? +cand.w : 1;
  let ov = 0, netBeta = 0;
  for (const a of abiertas || []) {
    const corr = corrVentana(rC, retMap[a.c], i, vent);
    const same = cand.dir * a.dir * corr;
    if (same > 0.25) ov += same * (+a.w > 0 ? +a.w : 1);
    const bA = a.beta != null ? a.beta : betaBTC(retMap[a.c], rBtc, i, vent);
    netBeta += a.dir * (+a.w > 0 ? +a.w : 1) * bA;
  }
  const bC = betaBTC(rC, rBtc, i, vent);
  if (ov >= maxOv) return { aceptar: false, mult: 0, ov: +ov.toFixed(3), beta: +bC.toFixed(2), netBeta: +netBeta.toFixed(2), motivo: "correlación" };
  let mult = 1 / Math.sqrt(1 + alfa * ov);
  const netTras = netBeta + cand.dir * w0 * mult * bC;
  if (Math.abs(netTras) > maxBetaNet && Math.abs(netTras) > Math.abs(netBeta)) {
    const margen = Math.max(0, maxBetaNet - Math.abs(netBeta));
    const mBeta = bC * w0 > 0 ? margen / (bC * w0) : 0;
    if (mBeta < 0.25) return { aceptar: false, mult: 0, ov: +ov.toFixed(3), beta: +bC.toFixed(2), netBeta: +netBeta.toFixed(2), motivo: "beta BTC" };
    mult = Math.min(mult, mBeta);
  }
  return { aceptar: true, mult: +Math.max(0.25, Math.min(1, mult)).toFixed(4), ov: +ov.toFixed(3), beta: +bC.toFixed(2), netBeta: +netBeta.toFixed(2) };
}

// Salida adaptativa en 2 TRAMOS (misma física horaria e intravela que salidaReal en caza-hl2.mjs):
//   - Tramo 1: trailing de k1 × ATR diario (deja respirar el ruido normal).
//   - Tramo 2: cuando la operación alcanza MFE ≥ gatillo × ATR diario, el trailing se aprieta a
//     k2 × ATR diario y el stop sube al menos a punto de entrada + suelo (cubre comisiones), sin
//     retroceder jamás.
export function salidaDosTramos(d, T, i0, dir, { k1 = 3, k2 = 1.6, gatillo = 2.0, suelo = 0.0035, sig = null, tope, sl0 = 0 } = {}) {
  const p0 = d && d.C && d.C[i0], a = atrDiario(d, T, i0);
  if (!(p0 > 0)) return null;
  if (!(a > 0)) {
    if (PARIDAD.atr) return null;
    const f = Math.min(tope, i0 + 168);
    return { fin: f, px: d.C[f] > 0 ? d.C[f] : p0, st: 0 };
  }
  const D1 = k1 * a * p0, D2 = k2 * a * p0, G = gatillo * a * p0;
  const em = p0 * (1 - dir * (sl0 > 0 ? sl0 : EMERG));
  const be = p0 * (1 + dir * suelo);
  let ext = p0, sp = em, tramo2 = false;
  const mueve = () => {
    const D = tramo2 ? D2 : D1;
    let L = ext - dir * D;
    if (tramo2) L = dir > 0 ? Math.max(L, be) : Math.min(L, be);
    if (dir > 0 ? L > sp * (1 + MEJORA) : L < sp * (1 - MEJORA)) sp = L;
  };
  mueve();
  for (let j = i0 + 1; j <= tope; j++) {
    const px = d.C[j], peor = (dir > 0 ? d.Lo && d.Lo[j] : d.Hi && d.Hi[j]) || px;
    if (peor > 0 && (dir > 0 ? peor <= sp : peor >= sp)) {
      const ab = d.O && d.O[j] > 0 ? d.O[j] : d.C[j - 1] > 0 ? d.C[j - 1] : sp;
      const base = dir > 0 ? Math.min(sp, ab) : Math.max(sp, ab);
      const slip = Math.max(SL, 0.25 * Math.abs(peor - base) / base);
      let x = base * (1 - dir * slip);
      x = dir > 0 ? Math.min(base * (1 - SL), Math.max(x, peor)) : Math.max(base * (1 + SL), Math.min(x, peor));
      if (dir > 0 ? ab < sp * (1 - TOPE) : ab > sp * (1 + TOPE)) {
        const c = (px > 0 ? px : ab) * (1 - dir * SL);
        x = dir > 0 ? Math.min(x, c) : Math.max(x, c);
      }
      return { fin: j, px: x, st: 1, t2: tramo2 ? 1 : 0 };
    }
    if (!(px > 0)) continue;
    ext = dir > 0 ? Math.max(ext, px) : Math.min(ext, px);
    if (!tramo2 && (dir > 0 ? ext - p0 >= G : p0 - ext >= G)) tramo2 = true;
    const D = tramo2 ? D2 : D1;
    if (dir > 0 ? px < ext - D : px > ext + D) return { fin: j, px, st: 0, t2: tramo2 ? 1 : 0 };
    if (sig && sig[j] === -dir) return { fin: j, px, st: 0, t2: tramo2 ? 1 : 0 };
    mueve();
  }
  return { fin: tope, px: d.C[tope] > 0 ? d.C[tope] : p0, st: 0, t2: tramo2 ? 1 : 0 };
}

// Simulación de cartera con control de correlación y beta neta a BTC (mismas reglas de costes,
// financiación por hora, stops realistas y caída hora a hora que runner/caza-hl.mjs).
export function simulaCarteraRiesgo(ops, M, i0, i1, plazas = 5, cm = 1, cfg = {}) {
  const esc = +cfg.esc > 0 ? +cfg.esc : 1;
  const usarRiesgo = cfg.riesgo !== false;
  const retMap = cfg.retMap || preparaRetornos(M, Object.keys(M || {}));
  const ev = (ops || []).filter((o) => o[0] >= i0 && o[0] < i1).sort(turno(M));
  const cost = COST_EXP * cm;
  let k = 0, eq = 1, pico = 1, dd = 0, bloqueadas = 0, reducidas = 0;
  const ab = [], trades = [], dias = new Map();
  let sumW = 0, sumL = 0, nW = 0;
  const fin = Math.min(i1 - 1, ...[...new Set(ev.map((o) => o[1]))].map((c) => (M[c] && M[c].C ? M[c].C.length - 1 : i1 - 1)));

  for (let h = i0; h <= fin; h++) {
    // 1) Cerrar operaciones que terminan o saltan stop en hora h
    for (let j = ab.length - 1; j >= 0; j--) {
      const a = ab[j], d = M[a.c];
      if (h > a.i) {
        if (h >= a.i + 2) a.fund += a.dir * ((d.F && d.F[h]) || 0);
        let r = null;
        if (a.x) {
          if (h >= a.f && a.f === a.f0) {
            r = a.dir * (a.x.px / a.p0 - 1) - (a.x.st ? STOP_SLIP * (cm - 1) : 0);
            if (!a.x.st && h + 1 <= fin) a.fund += a.dir * ((d.F && d.F[h + 1]) || 0);
          } else if (a.f !== a.f0) {
            r = salidaStop(d, h, a.p0, a.dir, STOP_EMERG_LAB, cm);
            if (r == null && h >= a.f) r = a.dir * (d.C[h] / a.p0 - 1);
          }
        } else {
          r = salidaStop(d, h, a.p0, a.dir, a.sl || STOP_EMERG_LAB, cm);
          if (r == null && h >= a.f) r = a.dir * (d.C[h] / a.p0 - 1);
        }
        if (r != null) {
          const neto = r - a.fund - 2 * cost;
          const dr = (a.w * esc / plazas) * neto;
          eq *= 1 + dr;
          if (eq < 0.001) eq = 0.001;
          const dia = Math.floor(h / 24);
          dias.set(dia, (dias.get(dia) || 0) + dr);
          if (neto > 0) { sumW += neto; nW++; } else sumL += -neto;
          trades.push([a.i, a.c, a.dir, neto, h, a.w]);
          ab.splice(j, 1);
        }
      }
    }

    // 2) Abrir nuevas señales en hora h
    while (k < ev.length && ev[k][0] <= h) {
      const o = ev[k++];
      if (o[0] < h) continue;
      if (ab.length >= plazas) continue;
      if (ab.some((a) => a.c === o[1])) continue;
      const d = M[o[1]];
      if (!d || !(d.C[h] > 0)) continue;
      const z = o[6] || null;
      let w = z && +z.w > 0 ? +z.w : 1;
      let beta = 1;
      if (usarRiesgo) {
        const g = escalaRiesgoCartera({ c: o[1], dir: o[2], w }, ab, retMap, h, cfg);
        if (!g.aceptar) { bloqueadas++; continue; }
        if (g.mult < 0.99) reducidas++;
        w *= g.mult;
        beta = g.beta;
      }
      const f0 = o[3], f = Math.min(f0, fin);
      ab.push({ i: h, c: o[1], dir: o[2], p0: d.C[h], f, f0, sl: o[4] || 0, x: z, w, beta, fund: 0 });
    }

    // 3) Valoración hora a hora (mark-to-market) para caída máxima real
    let mtm = 0;
    for (const a of ab) {
      const d = M[a.c], px = d && d.C[h];
      if (!(px > 0)) continue;
      const rNow = a.dir * (px / a.p0 - 1) - a.fund - cost;
      mtm += (a.w * esc / plazas) * rNow;
    }
    const eqNow = Math.max(0.001, eq * (1 + mtm));
    if (eqNow > pico) pico = eqNow;
    const caida = (pico - eqNow) / pico;
    if (caida > dd) dd = caida;
  }

  // Valorar al cierre las posiciones que quedaban abiertas en fin
  for (const a of ab) {
    const d = M[a.c], px = d && d.C[fin];
    if (!(px > 0)) continue;
    const neto = a.dir * (px / a.p0 - 1) - a.fund - 2 * cost;
    const dr = (a.w * esc / plazas) * neto;
    eq *= 1 + dr;
    const dia = Math.floor(fin / 24);
    dias.set(dia, (dias.get(dia) || 0) + dr);
    if (neto > 0) { sumW += neto; nW++; } else sumL += -neto;
    trades.push([a.i, a.c, a.dir, neto, fin, a.w]);
  }

  const n = trades.length;
  const ret = eq - 1;
  const nDias = Math.max(1, (fin - i0) / 24);
  const anual = eq > 0 ? Math.pow(eq, 365 / nDias) - 1 : -1;
  const calmar = dd > 0.005 ? anual / dd : anual > 0 ? anual / 0.005 : 0;
  const pf = sumL > 0 ? sumW / sumL : sumW > 0 ? 99 : 0;
  const dArr = [];
  for (let d = Math.floor(i0 / 24); d <= Math.floor(fin / 24); d++) dArr.push(dias.get(d) || 0);
  const medD = dArr.reduce((a, b) => a + b, 0) / Math.max(1, dArr.length);
  const varD = dArr.reduce((a, b) => a + (b - medD) ** 2, 0) / Math.max(1, dArr.length - 1);
  const sdD = Math.sqrt(varD);
  const sharpe = sdD > 1e-9 ? (medD / sdD) * Math.sqrt(365) : 0;
  const tD = sdD > 1e-9 ? (medD / sdD) * Math.sqrt(dArr.length) : 0;

  return {
    n, win: n ? nW / n : 0, ret, anual, dd, calmar, pf, sharpe, t: tD,
    opsDia: n / nDias, bloqueadas, reducidas, trades, dias: dArr,
  };
}
