// v2.0 · #570 · 📐 FASE 1 (runner/investigacion.mjs): MÉTRICAS DE INVESTIGACIÓN CUANTITATIVA (solo informan; NO cambian qué se aprueba, ni pesos, ni el bot real)
// Todas se calculan con datos de ANTES del examen oculto (quien llama pasa i1 = corte) y respetan las dependencias:
//   · por DÍAS de cartera (las criptos que caen juntas el mismo día son un solo dato), bootstrap por BLOQUES de días,
//   · azar equivalente = el MISMO método desplazado en el tiempo (mismas criptos, direcciones, duraciones, frecuencia, plazas y costes),
//   · Deflated Sharpe con un número de pruebas EFECTIVO (las variantes parecidas no cuentan como pruebas independientes), PBO por CSCV.
// Ojo (limitación, se dice en el informe): estos datos ya los usó la búsqueda; no son una prueba independiente. Las únicas independientes
// siguen siendo el examen oculto y la cuarentena con datos nuevos.
import { cartera } from "./caza-hl.mjs";
export const VERSION_PROC = "fase2-v1";
const H = 3600e3;

// ---------- utilidades estadísticas ----------
export function azarFijo(seed) { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function phi(x) { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989423 * Math.exp(-x * x / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; }
// inversa de la normal (Acklam)
export function phiInv(p) { if (!(p > 0 && p < 1)) return p <= 0 ? -Infinity : Infinity; const a = [-39.6968302866538, 220.946098424521, -275.928510446969, 138.357751867269, -30.6647980661472, 2.50662827745924], b = [-54.4760987982241, 161.585836858041, -155.698979859887, 66.8013118877197, -13.2806815528857], c = [-0.00778489400243029, -0.322396458041136, -2.40075827716184, -2.54973253934373, 4.37466414146497, 2.93816398269878], d = [0.00778469570904146, 0.32246712907004, 2.445134137143, 3.75440866190742], pl = 0.02425;
  if (p < pl) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - pl) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  const q = p - 0.5, r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
const media = (x) => { let s = 0; for (const v of x) s += v; return x.length ? s / x.length : 0; };
const cuantil = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))] : NaN; };

// ---------- estadísticos de una serie DIARIA de cartera ----------
export function estadisticos(dias) { const x = Array.from(dias || []), n = x.length; if (n < 2) return null;
  const m = media(x); let v = 0, dn = 0, m3 = 0, m4 = 0; for (const y of x) { v += (y - m) ** 2; m3 += (y - m) ** 3; m4 += (y - m) ** 4; if (y < 0) dn += y * y; } v /= n - 1; const sd = Math.sqrt(v), sdDown = Math.sqrt(dn / n);
  let eq = 1, pico = 1, dd = 0; for (const y of x) { eq *= 1 + y; pico = Math.max(pico, eq); dd = Math.max(dd, 1 - eq / pico); }
  const anios = n / 365, retAnual = eq > 0 ? Math.pow(eq, 1 / Math.max(anios, 1e-9)) - 1 : -1;
  const bloque = (k) => { const L = Math.floor(n / k), r = []; for (let b = 0; b < k; b++) { let e = 1; for (let i = b * L; i < (b + 1) * L; i++) e *= 1 + x[i]; r.push(e - 1); } return r; };
  const meses = []; for (let i = 0; i + 30 <= n; i += 30) { let e = 1; for (let j = i; j < i + 30; j++) e *= 1 + x[j]; meses.push(e - 1); }
  const b6 = bloque(6), activos = x.filter((y) => y !== 0).length;
  return { dias: n, diasConOperaciones: activos, ret: +(eq - 1).toFixed(4), retAnual: +retAnual.toFixed(4), mediaDia: m, sdDia: sd, sharpeDia: sd > 0 ? m / sd : 0, sharpe: sd > 0 ? +((m / sd) * Math.sqrt(365)).toFixed(3) : 0,
    sortino: sdDown > 0 ? +((m / sdDown) * Math.sqrt(365)).toFixed(3) : 0, maxDD: +dd.toFixed(4), calmar: dd > 0 ? +(retAnual / dd).toFixed(3) : null,
    asimetria: sd > 0 ? +((m3 / n) / sd ** 3).toFixed(3) : 0, curtosis: sd > 0 ? +((m4 / n) / sd ** 4).toFixed(3) : 3,
    mesesPositivos: meses.length ? +(meses.filter((r) => r > 0).length / meses.length).toFixed(3) : null, bloques6: b6.map((r) => +r.toFixed(4)), bloquesPositivos: b6.filter((r) => r > 0).length }; }

// ---------- 🧱 bootstrap por BLOQUES de días (circular): conserva rachas y la dependencia entre criptos (ya sumadas en el día) ----------
export function bootstrapBloques(dias, { bloque = 7, B = 2000, seed = 1 } = {}) { const x = Array.from(dias || []), n = x.length; if (n < bloque * 2) return null; const r = azarFijo(seed), ms = [];
  for (let b = 0; b < B; b++) { let s = 0, k = 0; while (k < n) { const i0 = Math.floor(r() * n); for (let j = 0; j < bloque && k < n; j++, k++) s += x[(i0 + j) % n]; } ms.push(s / n); }
  return { bloque, B, media: media(x), ic95: [cuantil(ms, 0.025), cuantil(ms, 0.975)], pPositiva: +(ms.filter((m) => m > 0).length / B).toFixed(4) }; }

// ---------- 🎲 AZAR EQUIVALENTE: el mismo método desplazado en el tiempo ----------
// Cada desplazamiento mueve TODAS las operaciones la misma cantidad de horas (circular dentro del periodo): mismas criptos, direcciones,
// duraciones, stops, frecuencia, agrupamiento de entradas, plazas y costes; solo se rompe la relación con los precios. p = parte de los
// desplazamientos que ganan tanto o más que el real (cuanto más bajo, menos probable que sea suerte).
export function azarEquivalente(ops, M, i0, i1, { plazas = 5, sl = 0, cm = 1, B = 200, seed = 1, sep = 24 * 7 } = {}) { const span = i1 - i0, L = (ops || []).filter((o) => o[0] >= i0 && o[0] < i1); if (span <= 2 * sep || L.length < 5) return null;
  const real = cartera(L.map((o) => [...o]), M, i0, i1, plazas, sl, cm).ret, r = azarFijo(seed), rs = [];
  for (let b = 0; b < B; b++) { const s = sep + Math.floor(r() * (span - 2 * sep)), mv = L.map((o) => { const i = i0 + ((o[0] - i0 + s) % span); return [i, o[1], o[2], i + (Math.min(o[3], i1 - 1) - o[0]), ...(o.length > 4 ? [o[4]] : [])]; })   /* #636 · la duración, recortada al final del tramo: una salida por trailing que llega después (p. ej. dentro del examen oculto) no debe influir */.filter((o) => M[o[1]] && M[o[1]].C[o[0]] > 0);
    rs.push(cartera(mv, M, i0, i1, plazas, sl, cm).ret); }
  return { real: +real.toFixed(4), B, mediaAzar: +media(rs).toFixed(4), p95Azar: +cuantil(rs, 0.95).toFixed(4), p: +((rs.filter((x) => x >= real).length + 1) / (B + 1)).toFixed(4) }; }

// ---------- 🔁 WALK-FORWARD informativo con purga ----------
// variantes: [{ id, dias }] series diarias del método y de sus vecinos (otra duración, otro stop) en el mismo periodo. En cada pliegue se ELIGE la
// variante con mejor Sharpe en los días ANTERIORES (dejando una purga de las duraciones de las operaciones) y se mide en el pliegue siguiente.
export function walkForward(variantes, { pliegues = 6, purga = 7 } = {}) { const V = (variantes || []).filter((v) => v && v.dias && v.dias.length); if (!V.length) return null; const n = V[0].dias.length, L = Math.floor(n / (pliegues + 1)); if (L < 10) return null;
  const sr = (x, a, b) => { let s = 0, q = 0, k = 0; for (let i = Math.max(0, a); i < b; i++) { s += x[i]; q += x[i] * x[i]; k++; } const m = k ? s / k : 0, v = k > 1 ? (q - k * m * m) / (k - 1) : 0; return v > 0 ? m / Math.sqrt(v) : m > 0 ? 1e-6 : -1e-6; };
  const oos = [], P = [];
  for (let f = 1; f <= pliegues; f++) { const a = f * L, b = f === pliegues ? n : (f + 1) * L; let mejor = V[0], ms = -Infinity; for (const v of V) { const s = sr(v.dias, 0, a - purga); if (s > ms) { ms = s; mejor = v; } }
    let e = 1; for (let i = a; i < b; i++) { oos.push(mejor.dias[i]); e *= 1 + mejor.dias[i]; } P.push({ elegida: mejor.id, ret: +(e - 1).toFixed(4) }); }
  const st = estadisticos(oos); return { pliegues: P, positivos: P.filter((p) => p.ret > 0).length, mismaEleccion: +(P.filter((p) => p.elegida === V[0].id).length / P.length).toFixed(3), fuera: st && { ret: st.ret, sharpe: st.sharpe, maxDD: st.maxDD } }; }

// ---------- 📉 número EFECTIVO de pruebas: las variantes parecidas no cuentan como independientes ----------
// razón de participación de la matriz de correlaciones: m² / Σ ρij² (1 si todas iguales, m si independientes)
export function nEfectivoCorr(series) { const S = (series || []).filter((x) => x && x.length), m = S.length; if (m < 2) return m;
  const z = S.map((x) => { const mu = media(x); let v = 0; for (const y of x) v += (y - mu) ** 2; const sd = Math.sqrt(v) || 1; return Array.from(x, (y) => (y - mu) / sd); }); let s2 = 0;
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { let c = 0; const a = z[i], b = z[j], n = Math.min(a.length, b.length); for (let k = 0; k < n; k++) c += a[k] * b[k]; s2 += c * c; }
  return +((m * m) / s2).toFixed(2); }
// ---------- 🧮 DEFLATED SHARPE (Bailey y López de Prado): probabilidad de que el Sharpe sea mayor que el mejor que daría el azar con N pruebas ----------
export function deflatedSharpe({ sr, n, asim = 0, curt = 3, nPruebas, varSR }) { if (!(n > 2) || !(nPruebas >= 1) || !(varSR >= 0)) return null; const g = 0.5772156649, N = Math.max(1, nPruebas);
  const sr0 = N > 1 ? Math.sqrt(varSR) * ((1 - g) * phiInv(1 - 1 / N) + g * phiInv(1 - 1 / (N * Math.E))) : 0, den = Math.sqrt(Math.max(1e-12, 1 - asim * sr + ((curt - 1) / 4) * sr * sr));
  return { sr0: +sr0.toFixed(5), dsr: +phi(((sr - sr0) * Math.sqrt(n - 1)) / den).toFixed(4) }; }
// ---------- 🎯 PBO por CSCV: probabilidad de que el mejor en una mitad del tiempo quede por debajo de la mediana en la otra mitad ----------
export function pbo(series, S = 8) { const X = (series || []).filter((x) => x && x.length), m = X.length; if (m < 2) return null; const n = Math.min(...X.map((x) => x.length)), L = Math.floor(n / S); if (L < 5) return null;
  const blo = X.map((x) => Array.from({ length: S }, (_, b) => { let s = 0, q = 0; for (let i = b * L; i < (b + 1) * L; i++) { s += x[i]; q += x[i] * x[i]; } return { s, q, k: L }; }));
  const sr = (B, mask) => { let s = 0, q = 0, k = 0; for (let b = 0; b < S; b++) if (mask & (1 << b)) { s += B[b].s; q += B[b].q; k += B[b].k; } const mu = s / k, v = (q - k * mu * mu) / (k - 1); return v > 0 ? mu / Math.sqrt(v) : 0; };
  const combos = []; for (let mask = 0; mask < 1 << S; mask++) { let c = 0; for (let b = 0; b < S; b++) if (mask & (1 << b)) c++; if (c === S / 2) combos.push(mask); }
  let malo = 0; const lam = [];
  for (const mk of combos) { const is = blo.map((B) => sr(B, mk)), oo = blo.map((B) => sr(B, ((1 << S) - 1) ^ mk)); let best = 0; for (let i = 1; i < m; i++) if (is[i] > is[best]) best = i;
    const rank = oo.filter((v) => v < oo[best]).length + 0.5 * (oo.filter((v) => v === oo[best]).length - 1) + 1, w = rank / (m + 1), l = Math.log(w / (1 - w)); lam.push(l); if (l <= 0) malo++; }
  return { pbo: +(malo / combos.length).toFixed(4), combinaciones: combos.length, estrategias: m }; }

// ---------- 🌦️ REGÍMENES DE MERCADO (solo con lo que se sabía en cada hora) ----------
const lr = (C, i, L) => (C[i] > 0 && C[i - L] > 0 ? Math.log(C[i] / C[i - L]) : 0);
export function regimenes(M, U, n) { const B = M.BTC && M.BTC.C; if (!B) return null; const tend = new Int8Array(n), vol = new Int8Array(n), disp = new Int8Array(n), corr = new Int8Array(n), alts = U.filter((c) => c !== "BTC" && M[c]);
  const r1 = (C, i) => (C[i] > 0 && C[i - 1] > 0 ? Math.log(C[i] / C[i - 1]) : 0), sdv = (C, i, L) => { let s = 0, q = 0; for (let k = i - L + 1; k <= i; k++) { const x = r1(C, k); s += x; q += x * x; } const m = s / L; return Math.sqrt(Math.max(0, q / L - m * m)); };
  const V = new Float64Array(n), D = new Float64Array(n), Cc = new Float64Array(n); let ultCorr = 0;
  for (let i = 0; i < n; i++) { if (i < 200) { tend[i] = vol[i] = disp[i] = corr[i] = -1; continue; }
    const v168 = sdv(B, i, 168), z = v168 > 0 ? lr(B, i, 168) / (v168 * Math.sqrt(168)) : 0; tend[i] = z > 1.5 ? 4 : z > 0.5 ? 3 : z >= -0.5 ? 2 : z >= -1.5 ? 1 : 0;
    V[i] = sdv(B, i, 24); const rs = alts.map((c) => lr(M[c].C, i, 24)).filter((x) => x !== 0), mu = media(rs); D[i] = rs.length > 2 ? Math.sqrt(media(rs.map((x) => (x - mu) ** 2))) : 0;
    if (i % 24 === 0) { const cs = []; for (const c of alts) { let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0; for (let k = i - 167; k <= i; k++) { const x = r1(B, k), y = r1(M[c].C, k); sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; } const cv = sxy / 168 - (sx / 168) * (sy / 168), vx = sxx / 168 - (sx / 168) ** 2, vy = syy / 168 - (sy / 168) ** 2; if (vx > 0 && vy > 0) cs.push(cv / Math.sqrt(vx * vy)); } ultCorr = media(cs); }
    Cc[i] = ultCorr; }
  // alto / bajo frente a la MEDIANA de los 30 días ANTERIORES (muestreada cada 24 h): nunca se mira el futuro
  const altoBajo = (X, out) => { for (let i = 0; i < n; i++) { if (i < 200 + 720) { out[i] = -1; continue; } const ref = []; for (let k = i - 720; k < i; k += 24) ref.push(X[k]); out[i] = X[i] > cuantil(ref, 0.5) ? 1 : 0; } };
  altoBajo(V, vol); altoBajo(D, disp); altoBajo(Cc, corr); return { tend, vol, disp, corr }; }
export const NOMBRES_REG = { tend: ["bajista fuerte", "bajista débil", "lateral", "alcista débil", "alcista fuerte"], vol: ["volatilidad baja", "volatilidad alta"], disp: ["dispersión baja", "dispersión alta"], corr: ["correlación con BTC baja", "correlación con BTC alta"],
  dia: ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"], finde: ["entre semana", "fin de semana"] };
// resultado de las operaciones según el régimen en el que ENTRARON (y el día de la semana / fin de semana, en UTC)
export function porRegimen(trades, reg, T, minOps = 10) { if (!reg || !trades) return null; const out = {};
  const dims = { ...reg, dia: null, finde: null }, lab = (d, i) => (d === "dia" ? new Date(T[i]).getUTCDay() : d === "finde" ? ([0, 6].includes(new Date(T[i]).getUTCDay()) ? 1 : 0) : reg[d][i]);
  for (const d of Object.keys(dims)) { const g = {}; for (const [i, , , r] of trades) { const l = lab(d, i); if (l < 0 || l == null) continue; (g[l] = g[l] || []).push(r); }
    out[d] = Object.entries(g).map(([l, rs]) => { const gan = rs.filter((x) => x > 0).reduce((a, b) => a + b, 0), per = -rs.filter((x) => x < 0).reduce((a, b) => a + b, 0); return { regimen: NOMBRES_REG[d][+l], n: rs.length, media: +media(rs).toFixed(5), pf: per > 0 ? +(gan / per).toFixed(2) : null, suficiente: rs.length >= minOps }; }); }
  const ok = Object.values(out).flat().filter((x) => x.suficiente);
  out.resumen = { regimenesConDatos: ok.length, regimenesPositivos: ok.filter((x) => x.media > 0).length }; return out; }

// ---------- 🔬 ESTUDIOS EXPLORATORIOS (sin costes; NO son estrategias, solo pistas): financiación relativa, 336 h, día de la semana, fin de semana ----------
export function exploratorio(M, U, T, i0, i1, { seed = 1 } = {}) { const L = U.filter((c) => M[c] && M[c].C), out = {}, paso = 24;
  const ret = (c, a, b) => (M[c].C[a] > 0 && M[c].C[b] > 0 ? M[c].C[b] / M[c].C[a] - 1 : null);
  const espacio = (score) => { const d = []; for (let i = Math.max(i0, 340); i + paso < i1; i += paso) { const s = L.map((c) => ({ c, s: score(c, i) })).filter((x) => x.s != null && Number.isFinite(x.s)).sort((a, b) => a.s - b.s); if (s.length < 6 || s[0].s === s[s.length - 1].s) continue; const k = Math.floor(s.length / 3);   /* sin diferencias entre criptos ese día: no hay nada que ordenar */
      const top = media(s.slice(-k).map((x) => ret(x.c, i, i + paso)).filter((x) => x != null)), bot = media(s.slice(0, k).map((x) => ret(x.c, i, i + paso)).filter((x) => x != null)); d.push(top - bot); }
    const b = bootstrapBloques(d, { bloque: 7, B: 1000, seed }); return { dias: d.length, mediaDia: d.length ? +media(d).toFixed(5) : null, ic95: b ? b.ic95.map((x) => +x.toFixed(5)) : null, pPositiva: b ? b.pPositiva : null }; };
  out.financiacion_relativa = { que: "criptos con MÁS financiación media 24 h menos las de MENOS, rendimiento de las 24 h siguientes (si es negativo: la financiación alta anticipa caídas)", ...espacio((c, i) => { const F = M[c].F; if (!F) return null; let s = 0; for (let k = i - 23; k <= i; k++) s += F[k] || 0; return s / 24; }) };
  out.inercia_336h = { que: "criptos que MÁS subieron en 336 h menos las que MENOS, rendimiento de las 24 h siguientes", ...espacio((c, i) => ret(c, i - 336, i)) };
  const idx = (i) => { const r = L.map((c) => ret(c, i - 1, i)).filter((x) => x != null); return r.length ? media(r) : null; }, porDia = Array.from({ length: 7 }, () => []);
  for (let i = Math.max(i0, 1); i < i1; i++) { const x = idx(i); if (x != null) porDia[new Date(T[i]).getUTCDay()].push(x); }
  out.dia_semana = { que: "rendimiento medio por hora del índice de criptos según el día (UTC); sin costes", dias: porDia.map((xs, d) => ({ dia: NOMBRES_REG.dia[d], horas: xs.length, mediaHora: +media(xs).toFixed(6) })) };
  // v2.0 · #573 · 2E · estudios nuevos (solo datos de la búsqueda; sin costes; son PISTAS, no estrategias)
  const rH = (c, i) => ret(c, i - 1, i), btc = M.BTC && M.BTC.C ? "BTC" : null;
  const betaDe = (c, i) => { if (!btc || c === btc) return null; let sxy = 0, sxx = 0, n = 0; for (let j = i - 168; j < i; j++) { const x = rH(btc, j), y = rH(c, j); if (x == null || y == null) continue; sxy += x * y; sxx += x * x; n++; } return n > 100 && sxx > 0 ? sxy / sxx : null; };
  out.beta_btc = { que: "criptos con MÁS beta frente a BTC (últimos 7 días) menos las de MENOS, rendimiento de las 24 h siguientes (¿se paga el riesgo de mercado?)", ...espacio(betaDe) };
  const asim = (c, i) => { const xs = []; for (let j = i - 168; j < i; j++) { const x = rH(c, j); if (x != null) xs.push(x); } if (xs.length < 100) return null; const m = media(xs), sd = Math.sqrt(media(xs.map((x) => (x - m) ** 2))); return sd > 0 ? media(xs.map((x) => ((x - m) / sd) ** 3)) : null; };
  out.asimetria = { que: "criptos con MÁS asimetría positiva (subidas bruscas) en 7 días menos las de MENOS, rendimiento de las 24 h siguientes (¿se sobrepagan las «loterías»?)", ...espacio(asim) };
  { const corrDia = (i) => { const C = L.slice(0, 20), R = C.map((c) => { const xs = []; for (let j = i - 168; j < i; j++) xs.push(rH(c, j)); return xs; }); let sum = 0, k = 0;
      for (let a = 0; a < C.length; a++) for (let b = a + 1; b < C.length; b++) { const x = R[a], y = R[b]; let sx = 0, sy = 0, sxy = 0, sxx = 0, syy = 0, n = 0; for (let j = 0; j < x.length; j++) { if (x[j] == null || y[j] == null) continue; sx += x[j]; sy += y[j]; sxy += x[j] * y[j]; sxx += x[j] * x[j]; syy += y[j] * y[j]; n++; } if (n < 100) continue; const cv = sxy / n - (sx / n) * (sy / n), d = Math.sqrt((sxx / n - (sx / n) ** 2) * (syy / n - (sy / n) ** 2)); if (d > 0) { sum += cv / d; k++; } }
      return k ? sum / k : null; };
    const d = []; let prev = null; for (let i = Math.max(i0, 340); i + paso * 7 < i1; i += paso * 7) { const c = corrDia(i); if (c != null && prev != null) { const sig = L.map((x) => ret(x, i, i + paso * 7)).filter((x) => x != null); if (sig.length) d.push({ cambio: c - prev, sig: media(sig) }); } prev = c; }
    const sube = d.filter((x) => x.cambio > 0).map((x) => x.sig), baja = d.filter((x) => x.cambio <= 0).map((x) => x.sig);
    out.cambio_correlacion = { que: "rendimiento de la semana siguiente del índice de criptos cuando la correlación entre ellas SUBE frente a cuando BAJA (¿anuncia tensión?)", semanas: d.length, mediaSiSube: sube.length ? +media(sube).toFixed(5) : null, mediaSiBaja: baja.length ? +media(baja).toFixed(5) : null }; }
  const fs = [...porDia[0], ...porDia[6]], ls = porDia.slice(1, 6).flat(); out.fin_de_semana = { que: "fin de semana menos entre semana, por hora; sin costes", diferenciaHora: +(media(fs) - media(ls)).toFixed(6), horasFinde: fs.length, horasLaborables: ls.length };
  return out; }

// ---------- ✅ comprobaciones de ROBUSTEZ (no es una nota para aprobar: es para ti) ----------
// Lección de los mercados de control (#570): en mercados SIN ventaja, el mejor de 1.500 intentos pasa 5-6 de las comprobaciones «en la muestra»
//   (bootstrap, walk-forward entre vecinos, regímenes, azar equivalente…) porque se eligió justo por ir bien en esos datos. Por eso se separan:
//   A · en los datos de la búsqueda: NECESARIAS, pero NO bastan;  B · contra la suerte de haber probado tantas: Deflated Sharpe y PBO del grupo.
export function robustez(a, pboGrupo = null) { const A = [
  ["bootstrap por bloques: ≥ 95 % de probabilidad de ganar", a.boot && a.boot.pPositiva >= 0.95],
  ["walk-forward entre vecinos: gana fuera en ≥ 4 de 6 pliegues", a.wf && a.wf.positivos >= 4 && a.wf.fuera && a.wf.fuera.ret > 0],
  ["gana en ≥ 70 % de los regímenes con datos", a.reg && a.reg.resumen.regimenesConDatos >= 4 && a.reg.resumen.regimenesPositivos / a.reg.resumen.regimenesConDatos >= 0.7],
  ["caída máxima < 15 %", a.est && a.est.maxDD < 0.15],
  ["le gana al azar equivalente (p < 0,05)", a.azar && a.azar.p < 0.05],
  ["sigue ganando con costes dobles", a.c2 && a.c2.ret > 0]], B = [
  ["Deflated Sharpe ≥ 0,95 (no se explica por haber probado tantas)", a.dsr && a.dsr.dsr >= 0.95],
  ["PBO del grupo < 0,2 (elegir al mejor de este grupo no suele ser sobreajuste)", pboGrupo != null && pboGrupo < 0.2]];
  const pa = A.filter((c) => c[1]).length, pb = B.filter((c) => c[1]).length, dsr = (a.dsr && a.dsr.dsr) || 0;
  const veredicto = pb === 2 && pa >= 5 ? "posible ventaja real (falta confirmarla en el examen y la cuarentena)" : pa >= 5 && (dsr >= 0.5 || (pboGrupo != null && pboGrupo < 0.2)) ? "indicios, sin pruebas suficientes" : "probablemente suerte de haber probado muchas";
  return { pasa: pa + pb, de: A.length + B.length, enMuestra: pa + " de " + A.length, contraSuerte: pb + " de " + B.length, veredicto, nivel: veredicto.startsWith("posible") ? 2 : veredicto.startsWith("indicios") ? 1 : 0,
    checks: [...A.map(([t, ok]) => ({ t, ok: !!ok, grupo: "en la muestra (necesaria, no basta)" })), ...B.map(([t, ok]) => ({ t, ok: !!ok, grupo: "contra la suerte de seleccionar" }))] }; }

// v2.0 · #573 · 2D · ROBUSTEZ por SUBPERIODOS: ¿gana en los tres tercios de la búsqueda o solo en uno? (serie diaria)
export function subperiodos(dias, partes = 3) { const n = dias.length, L = Math.floor(n / partes); if (L < 20) return null; const out = [];
  for (let p = 0; p < partes; p++) { const xs = Array.from(dias.slice(p * L, p === partes - 1 ? n : (p + 1) * L)); let eq = 1; for (const x of xs) eq *= 1 + x; out.push(+(eq - 1).toFixed(4)); }
  return { tercios: out, positivos: out.filter((x) => x > 0).length }; }
// v2.0 · #573 · 2D · SENSIBILIDAD a los parámetros: cuánto cambia el resultado con las variantes vecinas (duración, stop)
export function sensibilidad(original, vecinos) { const v = vecinos.filter(Number.isFinite); if (!v.length || !Number.isFinite(original)) return null;
  const peor = Math.min(...v), caida = original > 0 ? (original - peor) / original : null; return { original: +original.toFixed(4), vecinos: v.map((x) => +x.toFixed(4)), peor: +peor.toFixed(4), todosGanan: v.every((x) => x > 0), caidaRelativa: caida == null ? null : +caida.toFixed(3) }; }
// v2.0 · #573 · 2F · CARTERA (solo informe): correlación entre los métodos y una cartera a partes iguales, para no concentrar el riesgo
export function carteraInforme(series) { const S = series.filter((x) => x && x.dias && x.dias.length > 20); if (S.length < 2) return null; const n = Math.min(...S.map((x) => x.dias.length));
  const X = S.map((x) => Array.from(x.dias).slice(-n)), corr = (a, b) => { const ma = media(a), mb = media(b); let c = 0, va = 0, vb = 0; for (let i = 0; i < a.length; i++) { c += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; } return va > 0 && vb > 0 ? c / Math.sqrt(va * vb) : 0; };
  const M = X.map((a) => X.map((b) => +corr(a, b).toFixed(2))), pares = []; for (let i = 0; i < X.length; i++) for (let j = i + 1; j < X.length; j++) pares.push(M[i][j]);
  const junta = Array.from({ length: n }, (_, i) => media(X.map((a) => a[i]))), e = estadisticos(junta), solos = X.map((a) => estadisticos(a));
  return { metodos: S.map((x) => x.id), correlacion: M, corrMedia: +media(pares).toFixed(2), corrMax: +Math.max(...pares).toFixed(2), juntos: { ret: e.ret, maxDD: e.maxDD, sharpe: e.sharpe }, solos: solos.map((z) => ({ ret: z.ret, maxDD: z.maxDD, sharpe: z.sharpe })),
    nota: "solo informe: una correlación alta significa que en realidad es casi la misma apuesta; juntar métodos poco correlacionados reduce la caída, pero no crea ventaja donde no la hay" }; }
// ---------- #743 · 🎲 ¿SUERTE? de los métodos del podio (solo informa: no aprueba, no suspende y no ordena) ----------
//   dsr = probabilidad de que su ventaja sea de verdad después de descontar cuántas ideas distintas se han probado (Deflated Sharpe). ac = % de operaciones
//   que ganan. clima = cómo le va según lo que hace Bitcoin esa semana. Todo con datos de ANTES del examen.
export function suerteDe({ dias, trades, T, reg, nPruebas, varSR }) { const e = estadisticos(dias), tr = Array.isArray(trades) ? trades : []; if (!e || !tr.length) return null; const d = deflatedSharpe({ sr: e.sharpeDia, n: e.dias, asim: e.asimetria, curt: e.curtosis, nPruebas, varSR }), R = porRegimen(tr, reg, T);
  return { dsr: d ? d.dsr : null, n: tr.length, ac: +(tr.filter((x) => x[3] > 0).length / tr.length).toFixed(3), pruebas: nPruebas, clima: R && Array.isArray(R.tend) ? R.tend.map((x) => ({ r: x.regimen, n: x.n, m: x.media })) : [] }; }
