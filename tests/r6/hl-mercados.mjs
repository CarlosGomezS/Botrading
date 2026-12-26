// v2.0 · #569 · 🧪 MERCADOS DE CONTROL para el laboratorio REAL de Hyperliquid (runner/caza-lab.mjs → lab()), sin red.
// Dos grupos:
//   · SIN VENTAJA (el laboratorio debería aprobar 0): precios martingala (nadie puede predecir la hora siguiente) con distintas formas
//     de azar: normal, colas gordas, volatilidad agrupada (GARCH), regímenes de volatilidad, saltos, correlación cambiante y financiación
//     ruidosa sin memoria (no se puede cobrar de forma sistemática).
//   · CON VENTAJA (debería aprobar algo): inercia fuerte y débil, reversión, financiación que anticipa el precio y regímenes de tendencia persistentes.
// Cada tipo usa la semilla para que se pueda repetir exactamente. Mismo formato de respuestas que tests/r6/hl-azar.mjs.
const H = 3600e3;
const rng = (s) => { s = (s * 2654435761) >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
// v2.0 · #571 · 2A-bis · GENERADOR «v2» (por defecto): el «v1» de arriba es un LCG de 32 bits con UN solo ciclo; con cientos de mercados de
//   ~1-3 millones de números cada uno, algunos mercados reutilizaban tramos de la secuencia de otros (8 solapes en las 230 simulaciones de 2G).
//   v2 = xoshiro128** (ciclo 2^128) sembrado con un hash de (tipo, semilla, uso): cada mercado y cada uso (series, velas, búsqueda del
//   laboratorio) tiene su propia corriente. MERCADOS_GEN=v1 reproduce exactamente los resultados guardados en referencias/571.
export const GEN = (typeof process !== "undefined" && process.env && process.env.MERCADOS_GEN) || "v2";
export function hash32(t) { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; }
export function corriente(tipo, seed, uso) { let x = hash32(`${tipo}|${seed}|${uso}`);
  const sm = () => { x = (x + 0x9e3779b9) >>> 0; let z = x; z = Math.imul(z ^ (z >>> 16), 0x85ebca6b); z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35); return (z ^ (z >>> 16)) >>> 0; };
  let a = sm(), b = sm(), c = sm(), d = sm(); if (!(a | b | c | d)) a = 1;
  return () => { const r = Math.imul(((Math.imul(b, 5) << 7) | (Math.imul(b, 5) >>> 25)), 9) >>> 0, t = (b << 9) >>> 0;
    c ^= a; d ^= b; b ^= c; a ^= d; c ^= t; d = ((d << 11) | (d >>> 21)) >>> 0; a >>>= 0; b >>>= 0; c >>>= 0; return r / 4294967296; }; }
// semilla de la búsqueda del laboratorio para un mercado de control (v1: 100 + semilla, la misma para todos los tipos)
export const semillaLab = (tipo, seed) => (GEN === "v1" ? 100 + seed : 1000 + (hash32(`${tipo}|${seed}|lab`) % 900000));
const gauss = (r) => { const u = Math.max(1e-12, r()), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
// t de Student con df grados de libertad, escalada a varianza 1
const student = (r, df) => { let c = 0; for (let k = 0; k < df; k++) c += gauss(r) ** 2; return (gauss(r) / Math.sqrt(c / df)) * Math.sqrt((df - 2) / df); };
export const COINS = ["BTC", "ETH", "SOL", "XRP", "DOGE", "SUI", "AVAX", "LINK", "ADA", "LTC", "BNB", "TRX", "DOT", "NEAR", "APT", "ARB", "OP", "INJ", "TIA", "SEI", "WIF", "ENA", "AAVE", "UNI"];
// v2.0 · #571 · 2G: + «desaparece» (inercia fuerte solo en el primer 60 % del periodo: cuando llega el examen ya NO hay ventaja → aprobar sería un falso positivo),
//   «cambio_regimen» (inercia solo en los periodos de volatilidad alta, observables) y la ZONA GRIS (ventajas débiles cerca de los costes: «inercia_debil», «debil_costes»).
export const SIN_VENTAJA = ["normal", "colas", "garch", "regimenes_vol", "saltos", "correlacion", "financiacion_ruido", "desaparece"];
export const CON_VENTAJA = ["inercia_fuerte", "reversion", "financiacion_predice", "tendencia_regimenes", "cambio_regimen"];
export const ZONA_GRIS = ["inercia_debil", "debil_costes"];
export const TIPOS = ["normal", "colas", "garch", "regimenes_vol", "saltos", "correlacion", "financiacion_ruido", "inercia_fuerte", "inercia_debil", "reversion", "financiacion_predice", "tendencia_regimenes", "desaparece", "debil_costes", "cambio_regimen"];   /* el orden fija las semillas: los nuevos, al final */
export const grupoDe = (t) => (SIN_VENTAJA.includes(t) ? "sin ventaja" : CON_VENTAJA.includes(t) ? "con ventaja" : ZONA_GRIS.includes(t) ? "zona gris" : null);

// devuelve, por cripto, la serie de rendimientos horarios (logarítmicos) y la de financiación
export function series(tipo, seed, nh) { const r = GEN === "v1" ? rng(seed * 7919 + TIPOS.indexOf(tipo) * 104729 + 13) : corriente(tipo, seed, "series"), N = COINS.length, R = COINS.map(() => new Float64Array(nh)), FU = COINS.map(() => new Float64Array(nh));
  const vol = COINS.map((_, j) => (j === 0 ? 0 : 0.004 + 0.006 * r())), beta0 = COINS.map((_, j) => (j === 0 ? 1 : 0.5 + r())), FV = 0.006;
  let estado = 0, sig2f = FV * FV, sig2i = vol.map((v) => v * v), corr = 1, deriva = 0; const prev = new Float64Array(N), fu = new Float64Array(N);
  for (let i = 0; i < nh; i++) {
    // --- factor común (BTC) ---
    let ef = gauss(r), escala = 1;
    if (tipo === "colas") ef = student(r, 3);
    if (tipo === "garch") { const s = Math.sqrt(sig2f); ef = ef * s / FV; }
    if (tipo === "regimenes_vol") { if (r() < (estado ? 0.01 : 0.004)) estado = 1 - estado; escala = estado ? 2.5 : 0.6; }
    if (tipo === "cambio_regimen") { if (r() < (estado ? 0.01 : 0.004)) estado = 1 - estado; escala = estado ? 2 : 0.8; }
    if (tipo === "correlacion" && r() < 0.003) corr = corr > 0.5 ? 0.1 : 1;
    if (tipo === "tendencia_regimenes" && r() < 0.003) deriva = (r() < 0.5 ? -1 : 1) * 0.0012;
    const f = FV * escala * ef, vf = tipo === "garch" ? sig2f : (FV * escala) ** 2;   // vf: varianza de este paso (para que el precio sea martingala)
    if (tipo === "garch") sig2f = 0.05 * FV * FV + 0.1 * f * f + 0.85 * sig2f;
    for (let j = 0; j < N; j++) {
      let e = j === 0 ? 0 : vol[j] * escala * (tipo === "colas" ? student(r, 3) : gauss(r)), ve = j === 0 ? 0 : (vol[j] * escala) ** 2;
      if (tipo === "garch" && j) { ve = sig2i[j]; e = gauss(r) * Math.sqrt(sig2i[j]); sig2i[j] = 0.05 * vol[j] ** 2 + 0.1 * e * e + 0.85 * sig2i[j]; }
      if (tipo === "saltos") { ve += 0.002 * 0.05 ** 2; if (r() < 0.002) e += 0.05 * gauss(r); }
      const b = tipo === "correlacion" ? beta0[j] * corr : beta0[j];
      let x = (j === 0 ? f : b * f + e) - 0.5 * ((j === 0 ? 1 : b * b) * vf + ve);   // − ½·varianza: E[precio siguiente] = precio actual
      // --- financiación (por hora, en tanto por uno) ---
      if (tipo === "financiacion_ruido") fu[j] = 0.0001 * gauss(r);   // sin memoria: no se puede cobrar de forma sistemática
      else if (tipo === "financiacion_predice") fu[j] = 0.97 * fu[j] + 0.00003 * gauss(r);   // persistente
      else fu[j] = 0;
      // --- la VENTAJA (solo en los tipos con ventaja) ---
      if (tipo === "inercia_fuerte") x += 0.2 * prev[j];
      if (tipo === "inercia_debil") x += 0.05 * prev[j];
      if (tipo === "reversion") x += -0.15 * prev[j];
      if (tipo === "desaparece" && i < nh * 0.6) x += 0.2 * prev[j];
      if (tipo === "debil_costes") x += 0.1 * prev[j];
      if (tipo === "cambio_regimen" && estado) x += 0.25 * prev[j];
      if (tipo === "financiacion_predice") x += -8 * fu[j];   // mucha financiación positiva (largos apretados) → el precio tiende a bajar
      if (tipo === "tendencia_regimenes") x += deriva * (j === 0 ? 1 : beta0[j]);
      prev[j] = x; R[j][i] = x; FU[j][i] = fu[j]; } }
  return { R, FU }; }

export function mundo(tipo = "normal", seed = 1) { if (!TIPOS.includes(tipo)) throw new Error("tipo de mercado desconocido: " + tipo);
  const fin = Math.floor(Date.now() / H) * H, ini = fin - 540 * 864e5 - 30 * 864e5, nh = Math.round((fin - ini) / H), r = GEN === "v1" ? rng(seed + 99) : corriente(tipo, seed, "velas"), K = {}, KF = {};
  const { R, FU } = series(tipo, seed, nh);
  COINS.forEach((c, j) => { let p = 10 + 100 * r(); const a = [];
    for (let i = 0; i < nh; i++) { const t = ini + i * H, o = p; p = p * Math.exp(R[j][i]); const hi = Math.max(o, p) * (1 + Math.abs(0.002 * gauss(r))), lo = Math.min(o, p) * (1 - Math.abs(0.002 * gauss(r))); a.push({ t, o, h: hi, l: lo, c: p, v: 1000 + 1000 * r() }); }
    K[c] = a; KF[c] = FU[j]; });
  const st = { lab: null, vistas: null };
  const j = (x, s = 200) => ({ ok: s < 400, status: s, json: async () => x, text: async () => JSON.stringify(x), arrayBuffer: async () => x });
  const fetch = async (url, init = {}) => { const u = String(url), body = init.body ? JSON.parse(init.body) : null; if (/hl-datos/.test(u)) return j({}, 404);   /* #752 · no hay copia de precios: primera vez de verdad */
    if (u.includes("/caza-lab/caza-lab.json")) return st.lab ? j(JSON.parse(JSON.stringify(st.lab))) : j({}, 404);
    if (u.includes("/caza-lab/caza-vistas.bin")) return st.vistas ? j(st.vistas.buffer.slice(st.vistas.byteOffset, st.vistas.byteOffset + st.vistas.length)) : j({}, 404);
    if (u.includes("/ia-lab/ia-lab.json")) return j({});
    if (u.includes("okx.com")) return j({ data: [] });
    if (u.includes("api.hyperliquid.xyz/info")) {
      if (body.type === "metaAndAssetCtxs") return j([{ universe: COINS.map((c) => ({ name: c })) }, COINS.map((c, i) => ({ dayNtlVlm: String(1e9 - i * 1e6) }))]);
      if (body.type === "candleSnapshot") { const { coin, startTime, endTime } = body.req; return j(K[coin].filter((x) => x.t >= startTime && x.t < endTime).map((x) => ({ t: x.t, o: x.o, h: x.h, l: x.l, c: x.c, v: x.v }))); }
      if (body.type === "fundingHistory") { const out = [], c = body.coin; for (let t = Math.ceil(body.startTime / H) * H; t < fin; t += H) { const i = Math.round((t - ini) / H); out.push({ time: t, fundingRate: String(KF[c] && i >= 0 && i < nh ? KF[c][i] : 0) }); } return j(out); }
    }
    throw new Error("sin red en la prueba: " + u.slice(0, 60)); };
  return { st, fetch, K, KF };
}
