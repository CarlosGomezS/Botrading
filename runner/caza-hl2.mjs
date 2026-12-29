// v359 · 🧪 GRAN CAZA EN HYPERLIQUID (solo datos): las señales clásicas que usan los traders profesionales, combinadas de todas las formas
// razonables (señal × filtro × tiempo de salida × stop), en las dos direcciones, con comisión + deslizamiento + financiación reales.
// Señales: RSI (Connors), Bandas de Bollinger (rebote y ruptura), canales de Donchian (Turtles), cruces de medias y MACD, desviación del
// precio medio por volumen (VWAP), ruptura de volatilidad (Larry Williams), picos de volumen, efecto de la hora del día (sesiones),
// Supertrend, arbitraje estadístico contra BTC y financiación extrema.
// Validación igual de dura que la caza anterior: entreno (60 % antiguo) + prueba (40 % reciente) + vecinos + mitades de la prueba.
import { datos, cartera } from "./caza-hl.mjs"; import { secreta } from "./examen-duro.mjs";   /* #749 */
export const ema = (C, n) => { const o = new Float64Array(C.length), k = 2 / (n + 1); let e = NaN; for (let i = 0; i < C.length; i++) { if (Number.isFinite(C[i])) e = Number.isFinite(e) ? e + k * (C[i] - e) : C[i]; o[i] = e; } return o; };   /* #619 · si falta la primera vela, empieza en la primera que haya (antes toda la media salía NaN) */
const sma = (C, n) => { const o = new Float64Array(C.length); let s = 0; for (let i = 0; i < C.length; i++) { s += C[i] || 0; if (i >= n) s -= C[i - n] || 0; o[i] = i >= n - 1 ? s / n : NaN; } return o; };
const sd = (C, n, m) => { const o = new Float64Array(C.length); for (let i = n - 1; i < C.length; i++) { let s = 0; for (let k = i - n + 1; k <= i; k++) s += (C[k] - m[i]) ** 2; o[i] = Math.sqrt(s / n); } return o; };
const rsi = (C, n) => { const o = new Float64Array(C.length).fill(50); let g = 0, l = 0; for (let i = 1; i < C.length; i++) { const d = C[i] - C[i - 1] || 0, up = Math.max(d, 0), dn = Math.max(-d, 0); if (i <= n) { g += up / n; l += dn / n; } else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; } o[i] = l === 0 ? (g > 0 ? 100 : 50) /* #754 · sin moverse es 50, no «sobrecomprada» */ : 100 - 100 / (1 + g / l); } return o; };
export const atr = (d, n) => { const tr = new Float64Array(d.C.length); for (let i = 1; i < d.C.length; i++) tr[i] = Math.max(d.Hi[i] - d.Lo[i], Math.abs(d.Hi[i] - d.C[i - 1]), Math.abs(d.Lo[i] - d.C[i - 1])) / d.C[i]; return sma(tr, n); };

// cada señal devuelve, para una cripto, un Int8Array con +1 (comprar), −1 (corto) o 0 en cada hora
export function senales(D) {
  const S = [], add = (fam, p, fn) => S.push({ fam, p, fn });
  for (const n of [2, 7, 14]) for (const [lo, hi] of [[10, 90], [20, 80], [30, 70]]) add("RSI rebote", { n, lo, hi }, (d) => { const r = rsi(d.C, n); return Int8Array.from(r, (x) => (x < lo ? 1 : x > hi ? -1 : 0)); });
  for (const n of [20, 50]) for (const k of [2, 2.5, 3]) { add("Bollinger rebote", { n, k }, (d) => { const m = sma(d.C, n), s = sd(d.C, n, m); return Int8Array.from(d.C, (c, i) => (c < m[i] - k * s[i] ? 1 : c > m[i] + k * s[i] ? -1 : 0)); }); add("Bollinger ruptura", { n, k }, (d) => { const m = sma(d.C, n), s = sd(d.C, n, m); return Int8Array.from(d.C, (c, i) => (c > m[i] + k * s[i] ? 1 : c < m[i] - k * s[i] ? -1 : 0)); }); }
  for (const N of [12, 24, 48, 96]) add("Donchian ruptura", { N }, (d) => { const o = new Int8Array(d.C.length); for (let i = N; i < d.C.length; i++) { let hi = -1e18, lo = 1e18; for (let k = i - N; k < i; k++) { if (d.Hi[k] > hi) hi = d.Hi[k]; if (d.Lo[k] < lo) lo = d.Lo[k]; } o[i] = d.C[i] > hi ? 1 : d.C[i] < lo ? -1 : 0; } return o; });
  for (const [f, s2] of [[9, 21], [20, 50], [50, 200]]) add("Cruce de medias", { f, s: s2 }, (d) => { const a = ema(d.C, f), b = ema(d.C, s2); return Int8Array.from(d.C, (c, i) => (i && a[i] > b[i] && a[i - 1] <= b[i - 1] ? 1 : i && a[i] < b[i] && a[i - 1] >= b[i - 1] ? -1 : 0)); });
  for (const [f, s2, g] of [[12, 26, 9], [5, 35, 5]]) add("MACD", { f, s: s2, g }, (d) => { const a = ema(d.C, f), b = ema(d.C, s2), m = Float64Array.from(a, (x, i) => x - b[i]), sg = ema(m, g); return Int8Array.from(d.C, (c, i) => (i && m[i] > sg[i] && m[i - 1] <= sg[i - 1] ? 1 : i && m[i] < sg[i] && m[i - 1] >= sg[i - 1] ? -1 : 0)); });
  for (const n of [24, 72]) for (const k of [1.5, 2, 3]) add("VWAP rebote", { n, k }, (d) => { const o = new Int8Array(d.C.length); for (let i = n; i < d.C.length; i++) { let pv = 0, v = 0; for (let j = i - n + 1; j <= i; j++) { pv += d.C[j] * d.V[j]; v += d.V[j]; } if (!v) continue; const w = pv / v; let s = 0; for (let j = i - n + 1; j <= i; j++) s += (d.C[j] - w) ** 2; s = Math.sqrt(s / n); o[i] = d.C[i] < w - k * s ? 1 : d.C[i] > w + k * s ? -1 : 0; } return o; });
  for (const k of [1.5, 2, 3]) for (const sen of [1, -1]) add(sen > 0 ? "Ruptura de volatilidad" : "Volatilidad, contra", { k }, (d) => { const a = atr(d, 24); return Int8Array.from(d.C, (c, i) => { if (!i || !(a[i - 1] > 0)) return 0; const r = c / d.C[i - 1] - 1; return Math.abs(r) > k * a[i - 1] ? sen * Math.sign(r) : 0; }); });
  for (const m of [3, 5]) for (const sen of [1, -1]) add(sen > 0 ? "Pico de volumen" : "Pico de volumen, contra", { m }, (d) => { const av = sma(d.V, 48); return Int8Array.from(d.C, (c, i) => (i && av[i - 1] > 0 && d.V[i] > m * av[i - 1] ? sen * Math.sign(c - d.C[i - 1]) : 0)); });
  for (const h of [0, 7, 13, 14, 20]) for (const sen of [1, -1]) add(sen > 0 ? "Sesión (hora UTC), a favor" : "Sesión (hora UTC), contra", { h }, (d, T) => Int8Array.from(d.C, (c, i) => (i >= 4 && new Date(T[i]).getUTCHours() === h ? sen * Math.sign(c - d.C[i - 4]) : 0)));
  for (const [n, k] of [[10, 2], [10, 3]]) add("Supertrend", { n, k }, (d) => { const a = atr(d, n), o = new Int8Array(d.C.length); let dir = 1, up = 0, dn = 1e18; for (let i = n; i < d.C.length; i++) { const m = (d.Hi[i] + d.Lo[i]) / 2, b = k * a[i] * d.C[i]; const u = m + b, l = m - b; up = d.C[i - 1] > up ? Math.max(l, up) : l; dn = d.C[i - 1] < dn ? Math.min(u, dn) : u; const nd = d.C[i] > dn ? 1 : d.C[i] < up ? -1 : dir; if (nd !== dir) o[i] = nd; dir = nd; } return o; });
  for (const z of [2, 3]) add("Arbitraje contra BTC", { z }, (d, T, B) => { const o = new Int8Array(d.C.length), R = new Float64Array(d.C.length); for (let i = 24; i < d.C.length; i++) R[i] = Math.log(d.C[i] / d.C[i - 24]) - Math.log(B.C[i] / B.C[i - 24]); const m = sma(R, 240), s = sd(R, 240, m); for (let i = 264; i < d.C.length; i++) if (s[i] > 0) { const q = (R[i] - m[i]) / s[i]; o[i] = q > z ? -1 : q < -z ? 1 : 0; } return o; });
  for (const t of [0.00005, 0.0001, 0.0002]) add("Financiación extrema, contra", { t }, (d) => { const o = new Int8Array(d.C.length); for (let i = 8; i < d.C.length; i++) { let f = 0; for (let k = i - 8; k < i; k++) f += d.F[k]; f /= 8; o[i] = f > t ? -1 : f < -t ? 1 : 0; } return o; });
  // v1.0 · R8 · 📚 IDEAS DE ESTUDIOS (todas miran SOLO hacia atrás: la señal de la hora i usa datos hasta el cierre de i). Van al final para no mover las anteriores.
  // 1) «La primera parte del día predice el final» (momento intradía, p. ej. Bitcoin intraday time-series momentum, Univ. de Birmingham): a la hora hFin (UTC)
  //    se opera en la dirección de lo que se movió desde las 00 h hasta las k primeras horas.
  for (const k of [1, 2, 4]) for (const hFin of [20, 22]) add("Primeras horas predicen el final del día", { k, hFin }, (d, T) => { const o = new Int8Array(d.C.length);
    for (let i = hFin; i < d.C.length; i++) { if (new Date(T[i]).getUTCHours() !== hFin) continue; const a = i - hFin, b = a + k; if (a < 0 || new Date(T[a]).getUTCHours() !== 0 || !(d.C[a] > 0)) continue; const r = d.C[b] / d.C[a] - 1; o[i] = r > 0 ? 1 : r < 0 ? -1 : 0; } return o; });
  // 2) Giro tras liquidaciones en cadena (capitulación): vela enorme (> k × volatilidad) con volumen > m × lo normal que cierra lejos de su extremo → a la contra
  for (const k of [2, 3]) for (const m of [3, 5]) add("Giro tras liquidaciones", { k, m }, (d) => { const a = atr(d, 24), av = sma(d.V, 48), o = new Int8Array(d.C.length);
    for (let i = 1; i < d.C.length; i++) { if (!(a[i - 1] > 0) || !(av[i - 1] > 0) || !(d.V[i] > m * av[i - 1])) continue; const r = d.C[i] / d.C[i - 1] - 1, rango = d.Hi[i] - d.Lo[i]; if (!(Math.abs(r) > k * a[i - 1]) || !(rango > 0)) continue;
      const pos = (d.C[i] - d.Lo[i]) / rango; if (r < 0 && pos > 0.5) o[i] = 1; else if (r > 0 && pos < 0.5) o[i] = -1; } return o; });
  // 3) BTC manda (retardo entre BTC y las demás): BTC se mueve fuerte en la última hora y la cripto aún no le ha seguido → en la dirección de BTC
  for (const k of [1.5, 2.5]) add("BTC manda, la cripto sigue", { k }, (d, T, B) => { const o = new Int8Array(d.C.length); if (!B || d === B) return o; const a = atr(B, 24);
    for (let i = 1; i < d.C.length; i++) { if (!(a[i - 1] > 0) || !(B.C[i - 1] > 0) || !(d.C[i - 1] > 0)) continue; const rb = B.C[i] / B.C[i - 1] - 1, rc = d.C[i] / d.C[i - 1] - 1; if (Math.abs(rb) > k * a[i - 1] && Math.sign(rc) !== Math.sign(rb) || Math.abs(rb) > k * a[i - 1] && Math.abs(rc) < 0.3 * Math.abs(rb)) o[i] = Math.sign(rb); } return o; });
  // 4) Ruptura del rango de Asia: a la apertura de Europa o de EE. UU. (h UTC), si el precio sale del rango de 00 h a h → en esa dirección
  for (const h of [7, 8, 13]) add("Ruptura del rango de Asia", { h }, (d, T) => { const o = new Int8Array(d.C.length);
    for (let i = h; i < d.C.length; i++) { if (new Date(T[i]).getUTCHours() !== h) continue; const a = i - h; if (new Date(T[a]).getUTCHours() !== 0) continue; let hi = -1e18, lo = 1e18; for (let j = a; j < i; j++) { if (d.Hi[j] > hi) hi = d.Hi[j]; if (d.Lo[j] < lo) lo = d.Lo[j]; } o[i] = d.C[i] > hi ? 1 : d.C[i] < lo ? -1 : 0; } return o; });
  // 5) Tendencia en varios plazos a la vez (momento de serie temporal, Moskowitz-Ooi-Pedersen): solo si los tres plazos van en la misma dirección
  for (const H3 of [[24, 72, 168], [12, 48, 168]]) add("Tendencia en tres plazos", { H: H3.join("/") }, (d) => { const o = new Int8Array(d.C.length), L = Math.max(...H3);
    for (let i = L; i < d.C.length; i++) { const sg = H3.map((h) => (d.C[i - h] > 0 ? Math.sign(d.C[i] / d.C[i - h] - 1) : 0)); if (sg.every((x) => x === 1)) o[i] = 1; else if (sg.every((x) => x === -1)) o[i] = -1; } return o; });
  // 6) Rebote tras un día extremo (reversión de corto plazo en cripto): movimiento de 24 h de más de z desviaciones de su último mes → a la contra
  for (const z of [2, 3]) add("Rebote tras un día extremo", { z }, (d) => { const o = new Int8Array(d.C.length), R = new Float64Array(d.C.length); for (let i = 24; i < d.C.length; i++) R[i] = d.C[i - 24] > 0 ? Math.log(d.C[i] / d.C[i - 24]) : 0;
    const m = sma(R, 720), s = sd(R, 720, m); for (let i = 744; i < d.C.length; i++) if (s[i] > 0) { const q = (R[i] - m[i]) / s[i]; o[i] = q > z ? -1 : q < -z ? 1 : 0; } return o; });
  // #627 · 🐢 TENDENCIA LENTA EN VELAS DIARIAS (pedido del usuario tras la prueba de 3 años «motores»). Señal solo al CIERRE del día (vela de las
  //   23 h UTC ya cerrada). Estas familias llevan «lenta»: sus operaciones no cierran por reloj sino por TRAILING de k × ATR diario (mirado cada
  //   hora) o por GIRO (la señal contraria). Van al final para no mover los índices de las anteriores.
  for (const [f, s2] of [[10, 50], [20, 50], [20, 100]]) S.push({ fam: "Tendencia lenta (medias diarias)", p: { f, s: s2 }, lenta: true, diaria: true, fn: (d, T) => { const o = new Int8Array(d.C.length), Dd = diarias(d, T), a = smaD(Dd.c, f), b = smaD(Dd.c, s2);
    for (let k = s2; k < Dd.c.length; k++) { const up = a[k] > b[k], up0 = a[k - 1] > b[k - 1]; if (!Number.isFinite(b[k - 1])) continue; if (up && !up0) o[Dd.i[k]] = 1; else if (!up && up0) o[Dd.i[k]] = -1; } return o; } });
  for (const N of [20, 40, 55]) S.push({ fam: "Donchian lento (diario)", p: { N }, lenta: true, diaria: true, fn: (d, T) => { const o = new Int8Array(d.C.length), Dd = diarias(d, T);
    for (let k = N; k < Dd.c.length; k++) { let hi = -1e18, lo = 1e18; for (let z = k - N; z < k; z++) { if (Dd.h[z] > hi) hi = Dd.h[z]; if (Dd.l[z] < lo) lo = Dd.l[z]; } if (Dd.c[k] > hi) o[Dd.i[k]] = 1; else if (Dd.c[k] < lo) o[Dd.i[k]] = -1; } return o; } });
  // #650 · 📚 FAMILIAS DE OPERACIONES LARGAS (de 1 día a 1 mes; propuesta externa revisada, 18/12/2026). Todas en velas DIARIAS: la señal solo sale
  //   al cierre del día (vela de las 23 h UTC) y usa días ya cerrados; la financiación, la de las 72 h ANTERIORES. Van al final (no mueven índices).
  //   🐢 (lenta: salen por trailing o giro): Supertrend lento, Momento de serie temporal, Ruptura del rango semanal.
  //   Las demás salen por tiempo (de 1 día a 1 mes) y, como todas, el laboratorio puede probarlas también con trailing.
  const finD = (d, i, h = 72) => { let f = 0, n = 0; for (let k = Math.max(0, i - h + 1); k <= i; k++) if (d.F && Number.isFinite(d.F[k])) { f += d.F[k]; n++; } return n ? f / n : 0; };
  const rsiD = (C, n) => { const o = new Float64Array(C.length).fill(50); let g = 0, l = 0; for (let i = 1; i < C.length; i++) { const x = C[i] - C[i - 1], up = Math.max(0, x), dn = Math.max(0, -x);
    if (i <= n) { g += up / n; l += dn / n; } else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; } if (i >= n) o[i] = l === 0 ? (g > 0 ? 100 : 50) /* #754 · sin moverse es 50, no «sobrecomprada» */ : 100 - 100 / (1 + g / l); } return o; };
  const addD = (fam, p, fn) => S.push({ fam, p, diaria: true, fn });
  for (const [n, k] of [[10, 3], [14, 4]]) S.push({ fam: "Supertrend lento (diario)", p: { n, k }, lenta: true, diaria: true, fn: (d, T) => { const o = new Int8Array(d.C.length), Dd = diarias(d, T), L = Dd.c.length; let up = NaN, dn = NaN, dir = 0;
    for (let j = n; j < L; j++) { let a = 0; for (let z = j - n + 1; z <= j; z++) a += Math.max(Dd.h[z] - Dd.l[z], Math.abs(Dd.h[z] - Dd.c[z - 1]), Math.abs(Dd.l[z] - Dd.c[z - 1])); a /= n; const m = (Dd.h[j] + Dd.l[j]) / 2, u = m + k * a, b = m - k * a;
      up = Number.isFinite(up) && Dd.c[j - 1] <= up ? Math.min(u, up) : u; dn = Number.isFinite(dn) && Dd.c[j - 1] >= dn ? Math.max(b, dn) : b; const d0 = dir; if (Dd.c[j] > up) dir = 1; else if (Dd.c[j] < dn) dir = -1; if (dir && dir !== d0 && d0) o[Dd.i[j]] = dir; } return o; } });
  for (const L of [14, 30]) S.push({ fam: "Momento de serie temporal (diario)", p: { L }, lenta: true, diaria: true, fn: (d, T) => { const o = new Int8Array(d.C.length), Dd = diarias(d, T);
    for (let j = L + 1; j < Dd.c.length; j++) { let s2 = 0; for (let z = j - L + 1; z <= j; z++) { const r = Math.log(Dd.c[z] / Dd.c[z - 1]); s2 += r * r; } const v = Math.sqrt(s2), r = Math.log(Dd.c[j] / Dd.c[j - L]); if (r > v) o[Dd.i[j]] = 1; else if (r < -v) o[Dd.i[j]] = -1; } return o; } });
  S.push({ fam: "Ruptura del rango semanal", p: { N: 7 }, lenta: true, diaria: true, fn: (d, T) => { const o = new Int8Array(d.C.length), Dd = diarias(d, T);
    for (let j = 7; j < Dd.c.length; j++) { let hi = -1e18, lo = 1e18; for (let z = j - 7; z < j; z++) { if (Dd.h[z] > hi) hi = Dd.h[z]; if (Dd.l[z] < lo) lo = Dd.l[z]; } if (Dd.c[j] > hi) o[Dd.i[j]] = 1; else if (Dd.c[j] < lo) o[Dd.i[j]] = -1; } return o; } });
  // a favor de la tendencia grande, compra un pánico corto (estilo Connors) y al revés
  for (const [n, lo] of [[2, 10], [3, 15]]) addD("RSI corto a favor de tendencia (diario)", { n, lo }, (d, T) => { const o = new Int8Array(d.C.length), Dd = diarias(d, T), m = smaD(Dd.c, 100), r = rsiD(Dd.c, n);
    for (let j = 100; j < Dd.c.length; j++) { if (!Number.isFinite(m[j])) continue; if (Dd.c[j] > m[j] && r[j] < lo) o[Dd.i[j]] = 1; else if (Dd.c[j] < m[j] && r[j] > 100 - lo) o[Dd.i[j]] = -1; } return o; });
  for (const [n, z] of [[20, 2.5], [30, 2.5]]) addD("Sobreextensión diaria (z)", { n, z }, (d, T) => { const o = new Int8Array(d.C.length), Dd = diarias(d, T), m = smaD(Dd.c, n);
    for (let j = n; j < Dd.c.length; j++) { let s2 = 0; for (let k = j - n + 1; k <= j; k++) s2 += (Dd.c[k] - m[j]) ** 2; const sd2 = Math.sqrt(s2 / n); if (!(sd2 > 0)) continue; const q = (Dd.c[j] - m[j]) / sd2; if (q > z) o[Dd.i[j]] = -1; else if (q < -z) o[Dd.i[j]] = 1; } return o; });
  for (const [sube, dd] of [[0.4, 5], [0.6, 7]]) addD("Pinchazo parabólico, corto", { sube, d: dd }, (d, T) => { const o = new Int8Array(d.C.length), Dd = diarias(d, T);
    for (let j = dd + 1; j < Dd.c.length; j++) if (Dd.c[j - 1] / Dd.c[j - 1 - dd] - 1 > sube && Dd.c[j] < Dd.c[j - 1]) o[Dd.i[j]] = -1; return o; });
  // financiación (lo propio de los perpetuos): contra la euforia/pánico cuando el precio gira, cortos atrapados en una ruptura, tendencia cobrando
  for (const t of [0.00003, 0.00006]) addD("Financiación extrema 72 h, contra (diario)", { t }, (d, T) => { const o = new Int8Array(d.C.length), Dd = diarias(d, T);
    for (let j = 1; j < Dd.c.length; j++) { const f = finD(d, Dd.i[j]); if (f > t && Dd.c[j] < Dd.c[j - 1]) o[Dd.i[j]] = -1; else if (f < -t && Dd.c[j] > Dd.c[j - 1]) o[Dd.i[j]] = 1; } return o; });
  for (const N of [14, 20]) addD("Ruptura con financiación en contra (cortos atrapados)", { N }, (d, T) => { const o = new Int8Array(d.C.length), Dd = diarias(d, T);
    for (let j = N; j < Dd.c.length; j++) { let hi = -1e18, lo = 1e18; for (let z = j - N; z < j; z++) { if (Dd.h[z] > hi) hi = Dd.h[z]; if (Dd.l[z] < lo) lo = Dd.l[z]; } const f = finD(d, Dd.i[j]); if (Dd.c[j] > hi && f < 0) o[Dd.i[j]] = 1; else if (Dd.c[j] < lo && f > 0) o[Dd.i[j]] = -1; } return o; });
  for (const L of [14, 30]) addD("Tendencia cobrando financiación (carry)", { L }, (d, T) => { const o = new Int8Array(d.C.length), Dd = diarias(d, T);
    for (let j = L; j < Dd.c.length; j++) { const r = Dd.c[j] / Dd.c[j - L] - 1, f = finD(d, Dd.i[j]); if (r > 0 && f < 0) o[Dd.i[j]] = 1; else if (r < 0 && f > 0) o[Dd.i[j]] = -1; } return o; });
  // contra Bitcoin: la cripto se ha quedado muy atrás (o muy por delante) de BTC respecto a su media de n días → vuelve hacia ella
  for (const [n, z] of [[20, 2], [30, 2.5]]) addD("Ratio contra BTC estirado (diario)", { n, z }, (d, T, B) => { const o = new Int8Array(d.C.length); if (!B || d === B) return o; const Dd = diarias(d, T), Db = diarias(B, T), mb = new Map(Db.i.map((x, k) => [x, Db.c[k]])), R = Dd.i.map((x, k) => (mb.get(x) > 0 ? Dd.c[k] / mb.get(x) : NaN));
    for (let j = n; j < R.length; j++) { let s1 = 0, s2 = 0, c = 0; for (let k = j - n + 1; k <= j; k++) if (Number.isFinite(R[k])) { s1 += R[k]; s2 += R[k] * R[k]; c++; } if (c < n * 0.8 || !Number.isFinite(R[j])) continue; const m = s1 / c, v = Math.sqrt(Math.max(0, s2 / c - m * m)); if (!(v > 0)) continue; const q = (R[j] - m) / v; if (q < -z) o[Dd.i[j]] = 1; else if (q > z) o[Dd.i[j]] = -1; } return o; });
  // #670 · 📚 FAMILIAS PARA MERCADO BAJISTA (investigación externa del 20/12/2026, revisada). Al final: no mueven índices.
  //   Tendencia adaptativa 6 h (arXiv 2602.11708), Momento multi-plazo con ruptura de 20 días (TSMOM), Corto cobrando financiación con la
  //   cripto bajo su media de 50 días (carry asimétrico de Hyperliquid: la pata larga del carry pierde allí desde 2024) y Debilidad contra BTC.
  //   La de 6 h no va marcada «lenta» (las lentas solo señalan al cierre del día): sale por tiempo y el laboratorio la prueba también con trailing.
  //   Todo con datos YA cerrados: velas de 6 h que cierran a las 05, 11, 17 y 23 h UTC; días que cierran a las 23 h UTC.
  for (const [L, z] of [[20, 1], [20, 1.5]]) S.push({ fam: "Tendencia adaptativa (velas de 6 h)", p: { L, z }, fn: (d, T) => { const o = new Int8Array(d.C.length), C = d.C, P = 6;
    for (let i = P * (L + 1); i < C.length; i++) { if (!finH6(T, i)) continue; /* #706 · cierre de 6 h por la HORA UTC (05, 11, 17, 23), no por la posición: antes cambiaba con la hora de arranque y el bot real veía otras señales */ const a = C[i - P * L]; if (!(a > 0) || !(C[i] > 0)) continue; let s2 = 0, c = 0;
      for (let q = 0; q < L; q++) { const x1 = C[i - P * q], x0 = C[i - P * (q + 1)]; if (x1 > 0 && x0 > 0) { const r = Math.log(x1 / x0); s2 += r * r; c++; } } if (c < L * 0.8) continue;
      const Z = Math.log(C[i] / a) / Math.sqrt(s2 / c * L); if (Z > z) o[i] = 1; else if (Z < -z) o[i] = -1; } return o; } });
  S.push({ fam: "Momento multi-plazo + ruptura de 20 días (diario)", p: { N: 20 }, lenta: true, diaria: true, fn: (d, T) => { const o = new Int8Array(d.C.length), Dd = diarias(d, T), c = Dd.c;
    for (let j = 31; j < c.length; j++) { const r7 = c[j] / c[j - 7] - 1, r14 = c[j] / c[j - 14] - 1, r30 = c[j] / c[j - 30] - 1; let hi = -1e18, lo = 1e18, s2 = 0;
      for (let z = j - 20; z < j; z++) { if (Dd.h[z] > hi) hi = Dd.h[z]; if (Dd.l[z] < lo) lo = Dd.l[z]; } for (let z = j - 13; z <= j; z++) { const r = Math.log(c[z] / c[z - 1]); s2 += r * r; }
      const Z = s2 > 0 ? Math.log(c[j] / c[j - 14]) / Math.sqrt(s2) : 0; if (r7 > 0 && r14 > 0 && r30 > 0 && c[j] > hi && Z > 1) o[Dd.i[j]] = 1; else if (r7 < 0 && r14 < 0 && r30 < 0 && c[j] < lo && Z < -1) o[Dd.i[j]] = -1; } return o; } });
  for (const t of [0.0000125, 0.00003]) addD("Corto cobrando financiación (media de 10 días, bajo su media de 50)", { t }, (d, T) => { const o = new Int8Array(d.C.length), Dd = diarias(d, T), m = ema(Dd.c, 50), F = d.F ? ema(Float64Array.from(d.F, (x) => (Number.isFinite(x) ? x : 0)), 240) : null; if (!F) return o;
    for (let j = 50; j < Dd.c.length; j++) if (F[Dd.i[j]] > t && Dd.c[j] < m[j]) o[Dd.i[j]] = -1; return o; });
  for (const z of [1, 1.5]) S.push({ fam: "Debilidad o fuerza contra BTC (14 días)", p: { z }, lenta: true, diaria: true, fn: (d, T, B) => { const o = new Int8Array(d.C.length); if (!B || d === B) return o; const Dd = diarias(d, T), Db = diarias(B, T), mb = new Map(Db.i.map((x, k) => [x, Db.c[k]])), R = Dd.i.map((x, k) => (mb.get(x) > 0 ? Dd.c[k] / mb.get(x) : NaN)), e = ema(R, 20);
    for (let j = 15; j < R.length; j++) { let s2 = 0, c = 0; for (let k = j - 13; k <= j; k++) if (R[k] > 0 && R[k - 1] > 0) { const r = Math.log(R[k] / R[k - 1]); s2 += r * r; c++; } if (c < 11 || !(R[j] > 0) || !(R[j - 14] > 0)) continue;
      const Z = Math.log(R[j] / R[j - 14]) / Math.sqrt(s2 / c * 14), f = finD(d, Dd.i[j]); if (Z < -z && R[j] < e[j] && f > -0.00005) o[Dd.i[j]] = -1; else if (Z > z && R[j] > e[j] && f < 0.00005) o[Dd.i[j]] = 1; } return o; } });
  // #671 · 📉 FAMILIAS BAJISTAS, ASIMÉTRICAS DE HYPERLIQUID Y VELAS DE 6 H (siempre detrás de #670 para no mover ningún índice anterior).
  //   1) TSMOM multi-plazo + Donchian diario (🐢 lenta: cierra por trailing o giro, solo al cierre de las 23 h UTC)
  for (const N of [14, 20]) S.push({ fam: "TSMOM multi-plazo + Donchian (diario)", p: { N }, lenta: true, diaria: true, v658: true, fn: (d, T) => { const o = new Int8Array(d.C.length), Dd = diarias(d, T), L = Dd.c.length;
    for (let j = Math.max(30, N); j < L; j++) {
      const r7 = Dd.c[j] / Dd.c[j - 7] - 1, r14 = Dd.c[j] / Dd.c[j - 14] - 1, r30 = Dd.c[j] / Dd.c[j - 30] - 1;
      let s2 = 0; for (let z = j - 13; z <= j; z++) { const lr = Math.log(Dd.c[z] / Dd.c[z - 1]); s2 += lr * lr; }
      const vol = Math.sqrt(s2), lr14 = Math.log(Dd.c[j] / Dd.c[j - 14]);
      let hi = -1e18, lo = 1e18; for (let z = j - N; z < j; z++) { if (Dd.h[z] > hi) hi = Dd.h[z]; if (Dd.l[z] < lo) lo = Dd.l[z]; }
      if (r7 > 0 && r14 > 0 && r30 > 0 && Dd.c[j] > hi && lr14 > 0.8 * vol) o[Dd.i[j]] = 1;
      else if (r7 < 0 && r14 < 0 && r30 < 0 && Dd.c[j] < lo && lr14 < -0.8 * vol) o[Dd.i[j]] = -1;
    } return o; } });
  //   2) Short Carry asimétrico de Hyperliquid: cobra financiación positiva en tendencia bajista y NUNCA compra funding negativo cayendo (trampa HL)
  for (const t of [0.0000125, 0.000025]) S.push({ fam: "Short Carry Hyperliquid (asimétrico)", p: { t, emaD: 50 }, diaria: true, v658: true, fn: (d, T) => { const o = new Int8Array(d.C.length), Dd = diarias(d, T), em = ema(Dd.c, 50);
    for (let j = 50; j < Dd.c.length; j++) { if (!Number.isFinite(em[j])) continue; const f = finD(d, Dd.i[j], 72); if (f > t && Dd.c[j] < em[j]) o[Dd.i[j]] = -1; } return o; } });
  //   3) Flujo bajista Hyperliquid (Robot Wealth): funding muy negativo en caída señala ventas informadas que continúan a la baja → corto
  for (const t of [0.00003, 0.00006]) S.push({ fam: "Funding negativo en caída (flujo HL)", p: { t }, diaria: true, v658: true, fn: (d, T) => { const o = new Int8Array(d.C.length), Dd = diarias(d, T), em = ema(Dd.c, 50);
    for (let j = 50; j < Dd.c.length; j++) { if (!Number.isFinite(em[j])) continue; const f = finD(d, Dd.i[j], 72), r7 = Dd.c[j] / Dd.c[j - 7] - 1; if (f < -t && r7 < -0.05 && Dd.c[j] < em[j]) o[Dd.i[j]] = -1; } return o; } });
  //   4) AdaptiveTrend en velas de 6 h (H6, cierres 05/11/17/23 UTC): momento normalizado por volatilidad
  for (const [L6, z] of [[20, 1], [40, 1]]) S.push({ fam: "AdaptiveTrend H6 (MOM normalizado)", p: { L: L6, z }, h6: true, v658: true, fn: (d, T) => { const o = new Int8Array(d.C.length), H6 = velasH6(d, T);
    for (let j = L6 + 1; j < H6.c.length; j++) { let s2 = 0; for (let k = j - L6 + 1; k <= j; k++) { const lr = Math.log(H6.c[k] / H6.c[k - 1]); s2 += lr * lr; }
      const v = Math.sqrt(s2), r = Math.log(H6.c[j] / H6.c[j - L6]); if (v > 0) { if (r > z * v) o[H6.i[j]] = 1; else if (r < -z * v) o[H6.i[j]] = -1; } } return o; } });
  //   5) Agotamiento de short-squeeze en tendencia bajista: pico intravela violento con volumen y rechazo de mecha superior bajo EMA 100 d → corto
  for (const [k, m] of [[2, 2.5], [2.5, 3]]) S.push({ fam: "Agotamiento de short-squeeze (corto bajista)", p: { k, m }, v658: true, fn: (d, T, B) => { const o = new Int8Array(d.C.length), a = atr(d, 24), av = sma(d.V, 48), emC = ema(d.C, 2400), emB = B ? ema(B.C, 2400) : null;
    for (let i = 2400; i < d.C.length; i++) {
      if (!(a[i - 1] > 0) || !(av[i - 1] > 0) || !(d.C[i - 1] > 0) || !Number.isFinite(emC[i])) continue;
      if (!(d.C[i] < emC[i]) || (emB && B.C[i] >= emB[i])) continue;
      const spike = d.Hi[i] / d.C[i - 1] - 1, rng = d.Hi[i] - d.Lo[i];
      if (!(spike > k * a[i - 1]) || !(d.V[i] > m * av[i - 1]) || !(rng > 0)) continue;
      const pos = (d.C[i] - d.Lo[i]) / rng;
      const f8 = finD(d, i, 8), f24 = finD(d, i, 24);
      if (pos < 0.45 && f8 >= f24) o[i] = -1;
    } return o; } });
  return S;
}
// #627 · velas DIARIAS a partir de las de 1 h (T = hora de APERTURA de cada vela): el día cierra con la vela de las 23 h UTC. Solo días completos.
export const finDia = (T, i) => new Date(T[i]).getUTCHours() === 23;
const DIAS_CACHE = new WeakMap();
export function diarias(d, T) { if (DIAS_CACHE.has(d) && DIAS_CACHE.get(d).T === T) return DIAS_CACHE.get(d).D;
  const D = { i: [], c: [], h: [], l: [] }; let hi = -Infinity, lo = Infinity, n = 0;
  for (let i = 0; i < d.C.length; i++) { const c = d.C[i]; if (c > 0) { hi = Math.max(hi, d.Hi && d.Hi[i] > 0 ? d.Hi[i] : c); lo = Math.min(lo, d.Lo && d.Lo[i] > 0 ? d.Lo[i] : c); n++; }
    if (finDia(T, i)) { if (n >= 20 && c > 0) { D.i.push(i); D.c.push(c); D.h.push(hi); D.l.push(lo); } hi = -Infinity; lo = Infinity; n = 0; } }
  DIAS_CACHE.set(d, { T, D }); return D; }
// #671 · velas de 6 H (H6) estrictamente causales a partir de las de 1 h: cierran con las velas de las 05, 11, 17 y 23 h UTC. Solo bloques completos.
export const finH6 = (T, i) => new Date(T[i]).getUTCHours() % 6 === 5;
const H6_CACHE = new WeakMap();
export function velasH6(d, T) { if (H6_CACHE.has(d) && H6_CACHE.get(d).T === T) return H6_CACHE.get(d).H;
  const H = { i: [], c: [], h: [], l: [] }; let hi = -Infinity, lo = Infinity, n = 0;
  for (let i = 0; i < d.C.length; i++) { const c = d.C[i]; if (c > 0) { hi = Math.max(hi, d.Hi && d.Hi[i] > 0 ? d.Hi[i] : c); lo = Math.min(lo, d.Lo && d.Lo[i] > 0 ? d.Lo[i] : c); n++; }
    if (finH6(T, i)) { if (n >= 5 && c > 0) { H.i.push(i); H.c.push(c); H.h.push(hi); H.l.push(lo); } hi = -Infinity; lo = Infinity; n = 0; } }
  H6_CACHE.set(d, { T, H }); return H; }
export function atrH6(d, T, i, n = 14) { const H = velasH6(d, T); let k = -1, lo = 0, hi = H.i.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (H.i[m] <= i) { k = m; lo = m + 1; } else hi = m - 1; }
  if (k < n) return NaN; let s = 0; for (let z = k - n + 1; z <= k; z++) s += Math.max(H.h[z] - H.l[z], Math.abs(H.h[z] - H.c[z - 1]), Math.abs(H.l[z] - H.c[z - 1])); return s / n / H.c[k]; }
const smaD = (C, n) => { const o = new Float64Array(C.length).fill(NaN); let s = 0; for (let i = 0; i < C.length; i++) { s += C[i]; if (i >= n) s -= C[i - n]; if (i >= n - 1) o[i] = s / n; } return o; };
// ATR diario (media de los 14 últimos rangos verdaderos de días YA cerrados hasta la hora i), en fracción del precio
export function atrDiario(d, T, i, n = 14) { const D = diarias(d, T); let k = -1, lo = 0, hi = D.i.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (D.i[m] <= i) { k = m; lo = m + 1; } else hi = m - 1; }
  if (k < n) return NaN; let s = 0; for (let z = k - n + 1; z <= k; z++) s += Math.max(D.h[z] - D.l[z], Math.abs(D.h[z] - D.c[z - 1]), Math.abs(D.l[z] - D.c[z - 1])); return s / n / D.c[k]; }
// salida de una operación «lenta»: la primera hora en la que el cierre cruza el trailing (máximo/mínimo desde la entrada ∓ k × ATR diario de la
//   entrada) o en la que la señal da la contraria (giro). Solo usa datos hasta cada hora. Sin ATR fiable: 168 h, como un método normal lento.
export const TRS = [2, 3, 4];
export function salidaTr(d, T, i0, dir, k, sig, fin) { const atr0 = atrDiario(d, T, i0), p0 = d.C[i0]; if (!(atr0 > 0) || !(p0 > 0)) return Math.min(fin, i0 + 168);
  const dist = k * atr0 * p0; let ext = p0; for (let j = i0 + 1; j <= fin; j++) { const px = d.C[j]; if (!(px > 0)) continue; ext = dir > 0 ? Math.max(ext, px) : Math.min(ext, px);
    if (dir > 0 ? px < ext - dist : px > ext + dist) return j; if (sig && sig[j] === -dir) return j; } return fin; }
// ============================================================================================
// #731 · ⚖️ PARIDAD laboratorio ↔ bot real. Apagado por defecto (todo sigue EXACTAMENTE igual) hasta que el usuario apruebe el informe.
//   stop: el trailing está puesto como stop en Hyperliquid (hl-real.mjs: stopObjetivo) y salta si la vela lo TOCA; y si salta la emergencia del 25 %, la plaza queda libre
//   atr:  sin 14 días de historia no hay ATR y el bot no abre (el laboratorio abría y cerraba a las 168 h)
//   sem:  🚦 el semáforo del bot: ni un corto nuevo si Bitcoin sube > 10 % en 30 días o > 8 % en 7 días (hl-real.mjs: semaforo / sinCortos)
// ============================================================================================
export const PARIDAD = { stop: process.env.PARIDAD === "1", atr: process.env.PARIDAD === "1", sem: process.env.PARIDAD === "1", caras: process.env.PARIDAD === "1" }; const EMERG = 0.25, MEJORA = 0.015, SL = 0.003, TOPE = 0.10;
// #789 · 💧 lo que el bot real NO abre (#788), en un solo sitio para los dos: monedas que mueven menos de 1 M$ en 24 h o en las que pagarías más de un 0,15 % al día (media de las últimas 8 h)
export const VOL24_MIN = 1e6, FIN_DIA_MAX = 0.0015;
export function vol24(d, i) { let v = 0; for (let k = Math.max(0, i - 23); k <= i; k++) v += d.V[k] * d.C[k] || 0; return v; }
export function finEnContra(d, i, dir) { let f = 0; for (let k = Math.max(0, i - 7); k <= i; k++) f += +d.F[k] || 0; return dir * f / 8 * 24; }
export const cara = (d, i, dir) => !!(d && d.V && d.F) && (!(vol24(d, i) >= VOL24_MIN) || finEnContra(d, i, dir) > FIN_DIA_MAX);
export function corteProhibido(btc, i) { const C = btc && btc.C; if (!C || i < 722 || !(C[i] > 0) || !(C[i - 720] > 0) || !(C[i - 168] > 0)) return true; return C[i] / C[i - 720] - 1 > 0.10 || C[i] / C[i - 168] - 1 > 0.08; }
// ============================================================================================
// #734 · ⚖️ TAMAÑO SEGÚN LO QUE SE MUEVE LA CRIPTO: peso = objetivo ÷ ATR diario (media de 14 días CERRADOS ÷ último cierre), nunca más que 1 (jamás más dinero que con tamaño fijo).
//   La MISMA función en el laboratorio y en el bot. Sin ATR fiable → 0: no se abre (nunca el tamaño entero por defecto). Un solo número para los dos: OBJ_VOL.
//   Medido (#733): entre el 4 % y el 10 % mejora ganancia/caída en las 12 variantes; el 8 % casi no quita ganancia.
// ============================================================================================
export const OBJ_VOL = 0.08; export const pesoVol = (atr, obj = OBJ_VOL) => (+atr > 0 && Number.isFinite(+atr) ? Math.min(1, obj / +atr) : 0);
// salida como la del bot: { fin, px, st: 1 si salió por stop } · null = el bot no la abriría. En la misma vela, siempre lo peor: primero el stop
// #747 · sl: el stop fijo del método (como el bot: el suyo si lo tiene; si no, el de emergencia −25 %)
export const DOS = { g: 0, k: 1 };
export function salidaReal(d, T, i0, dir, k, sig, tope, sl0 = 0) { const p0 = d.C[i0], a = atrDiario(d, T, i0); if (!(p0 > 0)) return null; if (!(a > 0)) { if (PARIDAD.atr) return null; const f = Math.min(tope, i0 + 168); return { fin: f, px: d.C[f] > 0 ? d.C[f] : p0, st: 0 }; }
  const D1 = k * a * p0, D2 = DOS.g > 0 ? Math.min(D1, DOS.k * a * p0) : D1, G = DOS.g * a * p0, DD = () => (DOS.g > 0 && dir * (ext - p0) >= G ? D2 : D1), em = p0 * (1 - dir * (sl0 > 0 ? sl0 : EMERG)); let ext = p0, sp = em; const mueve = () => { const L = ext - dir * DD(); if (dir > 0 ? L > sp * (1 + MEJORA) : L < sp * (1 - MEJORA)) sp = L; }; mueve();
  for (let j = i0 + 1; j <= tope; j++) { const px = d.C[j], peor = (dir > 0 ? d.Lo && d.Lo[j] : d.Hi && d.Hi[j]) || px;
    if (peor > 0 && (dir > 0 ? peor <= sp : peor >= sp)) { const ab = d.O && d.O[j] > 0 ? d.O[j] : d.C[j - 1] > 0 ? d.C[j - 1] : sp, base = dir > 0 ? Math.min(sp, ab) : Math.max(sp, ab), sl = Math.max(SL, 0.25 * Math.abs(peor - base) / base); let x = base * (1 - dir * sl); x = dir > 0 ? Math.min(base * (1 - SL), Math.max(x, peor)) : Math.max(base * (1 + SL), Math.min(x, peor)); if (dir > 0 ? ab < sp * (1 - TOPE) : ab > sp * (1 + TOPE)) { const c = (px > 0 ? px : ab) * (1 - dir * SL); x = dir > 0 ? Math.min(x, c) : Math.max(x, c); } return { fin: j, px: x, st: 1 }; }
    if (!(px > 0)) continue; ext = dir > 0 ? Math.max(ext, px) : Math.min(ext, px); if (dir > 0 ? px < ext - DD() : px > ext + DD()) return { fin: j, px, st: 0 }; if (sig && sig[j] === -dir) return { fin: j, px, st: 0 }; mueve(); }
  return { fin: tope, px: d.C[tope] > 0 ? d.C[tope] : p0, st: 0 }; }
// #747 · ⏱️ LAS MISMAS SEÑALES ENTRANDO h HORAS TARDE, de verdad: se vuelve a calcular la salida desde la hora tardía (con su stop, su trailing y su tamaño).
//   Antes solo se corrían las horas y la operación cobraba el precio de salida de la original. z.re = datos para rehacerla (los pone quien crea la operación).
export const rehace = (d, T, k, sig, fin, max, sl = 0) => ({ d, T, k, sig, fin, max, sl });
export function retrasa(ops, h = 1) { const out = []; for (const o of ops) { const x = o.slice(), z = o[6]; x[0] = o[0] + h; if (!z) { x[3] = o[3] + h; out.push(x); continue; }
    const R = z.re; if (!R) { if (o[3] <= x[0]) continue; out.push(x); continue; }   /* sin datos para rehacerla: entra tarde y sale cuando salió */
    if (x[0] >= R.fin) continue; const y = salidaReal(R.d, R.T, x[0], o[2], R.k, R.sig, Math.min(R.fin, x[0] + R.max), R.sl); if (!y) continue; y.w = z.w >= 0 ? pesoVol(atrDiario(R.d, R.T, x[0])) : undefined; if (z.w >= 0 && !(y.w > 0)) continue; y.re = R; x[3] = y.fin; x[6] = y; out.push(x); }
  return out; }
export const FILTROS = {
  "sin filtro": () => true,
  "a favor de BTC (media 200 h)": (dir, i, X) => (dir > 0) === !!X.btcUp[i],
  "a favor de la propia cripto (media 100 h)": (dir, i, X, c) => (dir > 0) === !!X.up[c][i],
  "solo con poca volatilidad": (dir, i, X, c) => X.vol[c][i] <= medEn(X.volMed[c], i),
  "solo con mucha volatilidad": (dir, i, X, c) => X.vol[c][i] > medEn(X.volMed[c], i),
  "a favor de BTC (media de 100 días)": (dir, i, X) => !X.btcUp100 || (dir > 0) === !!X.btcUp100[i],
  "a favor de la amplitud del mercado (% sobre su media de 20 días)": (dir, i, X) => (X.amp && Number.isFinite(X.amp[i]) ? (X.amp[i] < 0.35 ? dir < 0 : X.amp[i] > 0.55 ? dir > 0 : true) : false),   /* #670 */
  "régimen amplitud (< 35 % cortos, > 55 % largos)": (dir, i, X) => (!X.amp || !Number.isFinite(X.amp[i]) ? true : X.amp[i] < 0.35 ? dir < 0 : X.amp[i] > 0.55 ? dir > 0 : true),
  "sin dispersión extrema (p80)": (dir, i, X) => !X.dispOk || !!X.dispOk[i],
  "solo cortos en mercado bajista (BTC < 100 d)": (dir, i, X) => dir < 0 && (!X.btcUp100 || !X.btcUp100[i]),
};
// #670 · amplitud: en cada hora, la fracción de criptos cuyo último cierre DIARIO ya cerrado está sobre su media de 20 días
// #749 · 🔒 las criptos secretas del examen no cuentan en los filtros globales (con menos de 3 visibles, todas). Igual en el laboratorio y en el bot
const visibles = (U) => { const V = U.filter((c) => !secreta(c)); return V.length >= 3 ? V : U; };
export function amplitud(M, T, U0) { const U = visibles(U0), n = T.length, si = new Float64Array(n), tot = new Float64Array(n);
  for (const c of U) { const d = M[c]; if (!d) continue; const D = diarias(d, T), m = smaD(D.c, 20); for (let k = 20; k < D.i.length; k++) { const a = D.i[k], b = k + 1 < D.i.length ? D.i[k + 1] : n, up = D.c[k] > m[k] ? 1 : 0; for (let i = a; i < b && i < n; i++) { tot[i]++; si[i] += up; } } }
  return Float64Array.from(tot, (t, i) => (t >= 5 ? si[i] / t : NaN)); }
// v1.0 · G5-1.5 · la volatilidad «normal» de cada momento = mediana de las 1.200 horas ANTERIORES (se recalcula cada 24 h). La misma cuenta en el
//   laboratorio y en el real (antes: el laboratorio usaba casi un año, futuro incluido para las horas tempranas, y el real 50 días).
export const VOL_VENT = 1200;
export function medianaMovil(v, vent = VOL_VENT, paso = 24) { const n = v.length, out = new Float64Array(n).fill(NaN); let ult = NaN;
  for (let i = 0; i < n; i++) { if (i % paso === 0 || Number.isNaN(ult)) { const s = []; for (let k = Math.max(0, i - vent); k < i; k++) if (Number.isFinite(v[k])) s.push(v[k]); if (s.length >= 48) { s.sort((a, b) => a - b); ult = s[Math.floor(s.length / 2)]; } } out[i] = ult; } return out; }
export const medEn = (m, i) => (m && typeof m === "object" ? m[i] : m);
// #670/#671 · contexto compartido de filtros (idéntico en laboratorio y en hl-real.mjs): BTC 200 h / 100 d, EMA 100 h, volatilidad, amplitud y dispersión p80
export function contextoFiltros(M, U, T = null) {
  const B = M.BTC, n = B.C.length, e200 = ema(B.C, 200), e100 = ema(B.C, 2400);
  const X = { btcUp: Uint8Array.from(B.C, (c, i) => (c > e200[i] ? 1 : 0)), btcUp100: Uint8Array.from(B.C, (c, i) => (c > e100[i] ? 1 : 0)), up: {}, vol: {}, volMed: {}, amp: T ? amplitud(M, T, U) : new Float64Array(n).fill(NaN), dispOk: new Uint8Array(n).fill(1) };
  for (const c of U) { const e = ema(M[c].C, 100); X.up[c] = Uint8Array.from(M[c].C, (x, i) => (x > e[i] ? 1 : 0)); X.vol[c] = atr(M[c], 24); X.volMed[c] = medianaMovil(X.vol[c]); }
  if (U.length >= 3) {
    const disp = new Float64Array(n).fill(NaN), UV = visibles(U);
    for (let i = 1; i < n; i++) {
      let up = 0, cu = 0, rs = 0, rs2 = 0, rc = 0;
      for (const c of UV) {
        const C = M[c].C;
        if (C[i] > 0) { if (!T && i >= 100) { cu++; if (X.up[c][i]) up++; } if (C[i - 1] > 0) { const r = Math.log(C[i] / C[i - 1]); rs += r; rs2 += r * r; rc++; } }
      }
      if (!T && cu >= 3) X.amp[i] = up / cu;
      if (rc >= 3) { const mu = rs / rc; disp[i] = Math.sqrt(Math.max(0, rs2 / rc - mu * mu)); }
    }
    let p80 = NaN;
    for (let i = 0; i < n; i++) {
      if (i % 24 === 0 || Number.isNaN(p80)) {
        const s = []; for (let k = Math.max(0, i - 720); k < i; k++) if (Number.isFinite(disp[k])) s.push(disp[k]);
        if (s.length >= 48) { s.sort((a, b) => a - b); p80 = s[Math.floor(s.length * 0.8)]; }
      }
      if (Number.isFinite(disp[i]) && Number.isFinite(p80) && disp[i] > p80) X.dispOk[i] = 0;
    }
  }
  return X;
}

export async function caza2(log = console.log) {
  log("Descargando velas de 1 h, volumen y financiación de Hyperliquid (últimos 540 días)…");
  const D = await datos(() => {}), { T, M, U } = D, n = T.length, corte = Math.floor(n * 0.6), mitad = Math.floor((corte + n) / 2);
  const X = contextoFiltros(M, U, T);
  const S = senales(D); log(`Datos: ${U.length} criptos · ${Math.round(n / 24)} días · ${S.length} señales × ${Object.keys(FILTROS).length} filtros × 4 salidas × 2 stops = ${S.length * Object.keys(FILTROS).length * 8} combinaciones`);
  const R = [];
  for (const s of S) {
    const SIG = {}; for (const c of U) { try { SIG[c] = s.fn(M[c], T, M.BTC); } catch (e) { SIG[c] = new Int8Array(n); } }
    for (const [fn, f] of Object.entries(FILTROS)) for (const Hh of [2, 4, 8, 16]) {
      const ops = []; for (const c of U) { const g = SIG[c]; let lib = 0; for (let i = 260; i < n - 1; i++) { if (i < lib || !g[i]) continue; if (!f(g[i], i, X, c)) continue; ops.push([i, c, g[i], i + Hh]); lib = i + Hh; } }
      for (const sl of [0, 0.03]) { const a = cartera(ops, M, 260, corte, 5, sl), b = cartera(ops, M, corte, n - 1, 5, sl), b1 = cartera(ops, M, corte, mitad, 5, sl), b2 = cartera(ops, M, mitad, n - 1, 5, sl);
        R.push({ fam: s.fam, p: { ...s.p, filtro: fn, salida: Hh + " h", stop: sl ? "−3 %" : "no" }, a, b, b1, b2, okA: a.opsDia >= 3 && a.ret > 0 && a.pf >= 1.15 && a.dd < 0.3, okB: b.ret > 0 && b.pf >= 1.1 && b.dd < 0.3 && b1.ret > 0 && b2.ret > 0 }); }
    }
  }
  const vec = (x) => R.filter((y) => y.fam === x.fam && y !== x && Object.keys(x.p).filter((q) => x.p[q] !== y.p[q]).length === 1);
  for (const x of R) if (x.okA && x.okB) { const v = vec(x); x.vecOk = v.length ? v.filter((y) => y.b.ret > 0).length / v.length : 0; }
  const ok = R.filter((x) => x.okA && x.okB && x.vecOk >= 0.6).sort((a, b) => b.b.ret - a.b.ret);
  const P = (x) => (x * 100).toFixed(1) + " %", fila = (x) => `${x.fam} ${JSON.stringify(x.p)} · entreno ${P(x.a.ret)} (${x.a.opsDia.toFixed(1)} op/día, PF ${x.a.pf.toFixed(2)}, caída ${P(x.a.dd)}) · prueba ${P(x.b.ret)} [${P(x.b1.ret)} | ${P(x.b2.ret)}] (${x.b.opsDia.toFixed(1)} op/día, PF ${x.b.pf.toFixed(2)}, caída ${P(x.b.dd)})${x.vecOk != null ? " · vecinos " + Math.round(x.vecOk * 100) + " %" : ""}`;
  log(`\nAPROBADAS (≥3 op/día, ganan en entreno y en las dos mitades de la prueba, y sus vecinos también): ${ok.length} de ${R.length}`); ok.slice(0, 15).forEach((x) => log("  ✅ " + fila(x)));
  const casi = R.filter((x) => x.okA && !(x.okB && x.vecOk >= 0.6) && x.b.ret > 0).sort((a, b) => b.b.ret - a.b.ret).slice(0, 8); log(`\nCasi (ganan en entreno y en la prueba, pero fallan una mitad o sus vecinos): ${casi.length}`); casi.forEach((x) => log("  🟡 " + fila(x)));
  for (const fam of [...new Set(R.map((x) => x.fam))]) { const m = R.filter((x) => x.fam === fam && x.a.opsDia >= 3).sort((a, b) => b.b.ret - a.b.ret)[0]; if (m) log(`  · mejor de «${fam}» en la prueba: ${fila(m)}`); }
  return { ok, R };
}
if (process.argv[1] && process.argv[1].endsWith("caza-hl2.mjs")) caza2().catch((e) => { console.log("Error: " + e.message); process.exit(1); });
