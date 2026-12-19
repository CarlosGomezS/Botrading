// ============================================================================================
// v2.0 · #652 · 🧪 LENGUAJE DE FÓRMULAS AUTÓNOMO del INVESTIGADOR
// El investigador no elige de una lista de familias: INVENTA fórmulas combinando piezas del mercado (precio, volumen $, volatilidad/ATR,
// posición en vela, financiación, mercado agregado, amplitud, dispersión, ETH/BTC, financiación media, miedo/codicia, interés abierto, Bitcoin,
// hora…) con operaciones temporales, transversales (rango, z_mercado), correlación con BTC, percentiles y puertas de régimen («si»).
// Soporta métodos clásicos (reloj, corto o largo plazo), TRAILING por ATR diario y ROTACIÓN transversal de cartera (top-K / bottom-K).
// Las fórmulas son DATOS (JSON), nunca código: aquí solo se validan (lista blanca, tamaño máximo, análisis dimensional) y se calculan.
// Todo mira SOLO al pasado (estrictamente causal, sin mirar el futuro).
// ============================================================================================
import { salidaTr, atrDiario, TRS, finDia } from "./caza-hl2.mjs";

export const SERIES = [
  "cierre", "apertura", "maximo", "minimo", "volumen", "financiacion", "btc", "hora", "rent",
  "atr", "mecha", "vol_usd", "mercado", "amplitud", "dispersion", "eth_btc", "fin_mercado", "fng", "oi",
];
export const VENT = [1, 2, 3, 4, 6, 8, 12, 24, 48, 72, 168, 336, 720, 1440, 2400];
export const OP1W = ["media", "desv", "max", "min", "retraso", "cambio", "z", "ema", "suma", "percentil", "corr_btc"];
export const OP1 = ["abs", "neg", "log", "signo", "rango", "z_mercado"];
export const OP2 = ["+", "-", "*", "/", "mayor", "menor", "y", "si"];
export const HS = [1, 2, 4, 6, 8, 12, 24, 48, 72, 120, 168, 336, 720];
export const SLS = [0, 0.01, 0.02, 0.04, 0.08];
export const QS = [0.02, 0.05, 0.1, 0.2, 0.8, 0.9, 0.95, 0.98];
export { TRS };
export const ROTS = [24, 72, 168, 336, 720], ROT_KS = [2, 3, 5], ROT_MODOS = ["largo", "corto", "neutral"];
export const MAX_DUR = 720;
export const MAX_NODOS = 30, MAX_PROF = 7;   // #515 · 30 (antes 25): caben ideas con 4 condiciones

// ---------- validar (lo que venga de la IA o de la memoria pasa SIEMPRE por aquí) ----------
export function validaNodo(x, prof = 0, cuenta = { n: 0 }) {
  if (++cuenta.n > MAX_NODOS || prof > MAX_PROF) return null;
  if (typeof x === "number") return Number.isFinite(x) && Math.abs(x) <= 1e6 ? +x.toPrecision(6) : null;
  if (!Array.isArray(x) || typeof x[0] !== "string") return null;
  const [op, a, b] = x;
  if (op === "s") return x.length === 2 && SERIES.includes(a) ? ["s", a] : null;
  if (OP1W.includes(op)) { if (x.length !== 3 || !VENT.includes(b)) return null; const A = validaNodo(a, prof + 1, cuenta); return A == null ? null : [op, A, b]; }
  if (OP1.includes(op)) { if (x.length !== 2) return null; const A = validaNodo(a, prof + 1, cuenta); return A == null ? null : [op, A]; }
  if (OP2.includes(op)) { if (x.length !== 3) return null; const A = validaNodo(a, prof + 1, cuenta), B = validaNodo(b, prof + 1, cuenta); return A == null || B == null ? null : [op, A, B]; }
  return null;
}
// v1.0 · #507 · las IA escriben los números a su manera («q»: 0.95, «h»: 24 horas, ventanas de 20 h, "close"…): se traduce a lo más parecido
// de la lista blanca ANTES de validar (nunca se acepta nada fuera de ella)
const SIN = {
  close: "cierre", precio: "cierre", price: "cierre", open: "apertura", high: "maximo", máximo: "maximo", low: "minimo", mínimo: "minimo",
  volume: "volumen", vol: "volumen", funding: "financiacion", financiación: "financiacion", bitcoin: "btc", BTC: "btc", hour: "hora",
  ret: "rent", return: "rent", returns: "rent",
  atr24: "atr", volatilidad: "atr", volatility: "atr", wick: "mecha", pos_vela: "mecha",
  volusd: "vol_usd", dollar_volume: "vol_usd", volumen_usd: "vol_usd",
  market: "mercado", mkt: "mercado", breadth: "amplitud", disp: "dispersion", dispersión: "dispersion",
  ethbtc: "eth_btc", funding_market: "fin_mercado", market_funding: "fin_mercado", fin_mkt: "fin_mercado",
  fear_greed: "fng", fear: "fng", miedo: "fng", open_interest: "oi", openinterest: "oi", interes_abierto: "oi",
};
const OPS = {
  mean: "media", sma: "media", std: "desv", lag: "retraso", change: "cambio", pct_change: "cambio", zscore: "z", sum: "suma",
  rank: "rango", sign: "signo", gt: "mayor", lt: "menor", and: "y", div: "/", sub: "-", add: "+", mul: "*",
  pct: "percentil", percentile: "percentil", corr: "corr_btc", correlation: "corr_btc",
  z_mkt: "z_mercado", cs_z: "z_mercado", zscore_market: "z_mercado", if: "si", gate: "si", when: "si",
};
const cerca = (arr, v) => arr.reduce((b, x, i) => (Math.abs(x - v) < Math.abs(arr[b] - v) ? i : b), 0);
function normNodo(x) {
  if (typeof x === "string") return ["s", SIN[x] || SIN[x.toLowerCase()] || x.toLowerCase()];
  if (!Array.isArray(x)) return x;
  const op = OPS[x[0]] || OPS[String(x[0]).toLowerCase()] || x[0];
  if (op === "s") return ["s", SIN[x[1]] || SIN[String(x[1]).toLowerCase()] || String(x[1]).toLowerCase()];
  if (OP1W.includes(op)) return [op, normNodo(x[1]), typeof x[2] === "number" ? VENT[cerca(VENT, x[2])] : x[2]];
  return [op, ...x.slice(1).map(normNodo)];
}
export function normaliza(r) {
  if (!r || typeof r !== "object") return r;
  const z = { ...r, f: normNodo(r.f) };
  if (typeof z.lado === "string") z.lado = /alto|encima|above|high|mayor|>|1/i.test(z.lado) ? 1 : 0;
  if (typeof z.dir === "string") z.dir = /corto|short|-1|sell|venta/i.test(z.dir) ? -1 : 1; else if (typeof z.dir === "number") z.dir = z.dir < 0 ? -1 : 1;
  if (typeof z.q === "number" && !(Number.isInteger(z.q) && z.q >= 0 && z.q < QS.length)) z.q = cerca(QS, z.q > 1 ? z.q / 100 : z.q);
  if (typeof z.h === "number" && !(Number.isInteger(z.h) && z.h >= 0 && z.h < HS.length)) z.h = cerca(HS, z.h);
  if (typeof z.s === "number" && !(Number.isInteger(z.s) && z.s >= 0 && z.s < SLS.length)) z.s = cerca(SLS, z.s > 1 ? z.s / 100 : z.s);
  for (const k of ["q", "h", "s"]) if (typeof z[k] === "string" && /^\d+$/.test(z[k])) z[k] = +z[k];
  if (z.tr != null && +z.tr > 0) { z.tr = TRS[cerca(TRS, +z.tr)]; z.h = 0; z.s = 0; delete z.rot; }
  if (z.rot && typeof z.rot === "object") {
    const cada = typeof z.rot.cada === "number" ? ROTS[cerca(ROTS, z.rot.cada)] : ROTS[cerca(ROTS, +(z.rot.cada || 168))];
    const k = typeof z.rot.k === "number" ? ROT_KS[cerca(ROT_KS, z.rot.k)] : ROT_KS[cerca(ROT_KS, +(z.rot.k || 3))];
    const m0 = String(z.rot.modo || "largo").toLowerCase();
    const modo = /neutr|long.?short|ls/.test(m0) ? "neutral" : /corto|short/.test(m0) ? "corto" : "largo";
    z.rot = { cada, k, modo }; z.q = 0; z.h = 0; z.dir = modo === "corto" ? -1 : 1; delete z.tr; delete z.u;
  }
  if (z.s == null) z.s = 0;
  if (z.lado == null) z.lado = 1;
  if (z.tr && z.q == null) z.q = z.lado ? 6 : 1;
  return z;
}
const tieneSerie = (x) => Array.isArray(x) && (x[0] === "s" ? x[1] !== "hora" : x.slice(1).some(tieneSerie));
export function valida(r) {
  if (!r || typeof r !== "object") return null;
  const f = validaNodo(r.f);
  if (f == null || !tieneSerie(f)) return null;
  const lado = r.lado ? 1 : 0;
  // #652 · rotación transversal de cartera (top-K / bottom-K cada N horas)
  if (r.rot != null) {
    if (r.tr != null && r.tr !== 0) return null;
    if (typeof r.rot !== "object") return null;
    const { cada, k, modo } = r.rot;
    if (!ROTS.includes(cada) || !ROT_KS.includes(k) || !ROT_MODOS.includes(modo)) return null;
    const s = Number.isInteger(r.s) && r.s >= 0 && r.s < SLS.length ? r.s : null;
    if (s == null) return null;
    const dir = modo === "corto" ? -1 : 1;
    return { f, lado, q: 0, dir, h: 0, s, rot: { cada, k, modo } };
  }
  const q = Number.isInteger(r.q) && r.q >= 0 && r.q < QS.length ? r.q : null;
  const dir = r.dir === -1 ? -1 : r.dir === 1 ? 1 : null;
  const u = typeof r.u === "number" && Number.isFinite(r.u) && Math.abs(r.u) <= 1e6 ? +r.u.toPrecision(6) : undefined;
  // #652 · trailing por ATR diario (k × ATR)
  if (r.tr != null && r.tr !== 0) {
    if (!TRS.includes(r.tr) || q == null || dir == null) return null;
    return u === undefined ? { f, lado, q, dir, h: 0, s: 0, tr: r.tr } : { f, lado, q, dir, h: 0, s: 0, u, tr: r.tr };
  }
  const h = Number.isInteger(r.h) && r.h >= 0 && r.h < HS.length ? r.h : null;
  const s = Number.isInteger(r.s) && r.s >= 0 && r.s < SLS.length ? r.s : null;
  if (q == null || dir == null || h == null || s == null) return null;
  // v1.0 · #515 · «u»: umbral FIJO (p. ej. una fórmula que da 1 o 0 entra si vale ≥ 0,5); si no, el cuantil q de entrenamiento
  return u === undefined ? { f, lado, q, dir, h, s } : { f, lado, q, dir, h, s, u };
}
// #619 · 📏 FÓRMULAS SIN NIVELES DE PRECIO (auditoría externa, crítico 9; lo aprobó el usuario el 16/12/2026 para las fórmulas NUEVAS):
//   una fórmula que compara el NIVEL del precio (en dólares, o la moneda frente al precio de Bitcoin) con un umbral sacado de hace meses no es
//   estable: cuando el mercado se mueve mucho, da la misma señal sin parar (todas cortas a la vez). Se exige que la fórmula final sea un número
//   «sin unidades»: un cambio en %, un z, un rango entre criptos, la financiación, la hora, o el cociente de dos cosas de la MISMA magnitud
//   (precio / media del precio). Prohibido: sumar o comparar magnitudes distintas (precio con Bitcoin, precio con un número fijo), precio × precio…
//   Solo se usa para lo que se va a probar a partir de ahora: los métodos que ya existen no se tocan (decisión del usuario).
//   #621 · las unidades se MULTIPLICAN y DIVIDEN de verdad (precio × volumen ÷ volumen = precio): así vale el VWAP y «precio / VWAP» no tiene unidades.
const UNI = {
  cierre: "P", apertura: "P", maximo: "P", minimo: "P", volumen: "V", btc: "B",
  financiacion: "", hora: "", rent: "",
  atr: "", mecha: "", vol_usd: "D", mercado: "", amplitud: "", dispersion: "", eth_btc: "", fin_mercado: "", fng: "", oi: "O",
};
const uTxt = (u) => Object.keys(u).filter((k) => u[k]).sort().map((k) => k + u[k]).join(""), uDe = (k) => (k ? { [k]: 1 } : {});
const comb = (A, B, sg) => { if (A.log || B.log) return null; const u = { ...A.u }; for (const [k, v] of Object.entries(B.u)) u[k] = (u[k] || 0) + sg * v; for (const k of Object.keys(u)) if (!u[k]) delete u[k]; return { u, k: A.k && B.k }; };
const igual = (A, B) => uTxt(A.u) === uTxt(B.u) && !!A.log === !!B.log, adim = (A) => !A.log && !uTxt(A.u);
function uni(x) {
  if (typeof x === "number") return { u: {}, k: true };
  if (!Array.isArray(x)) return null;
  const [op, a, b] = x;
  if (op === "s") return a in UNI ? { u: uDe(UNI[a]) } : null;
  if (OP1W.includes(op)) {
    const A = uni(a); if (A == null) return null;
    if (A.log && op === "suma") return null;
    return op === "cambio" || op === "z" || op === "percentil" || op === "corr_btc" || (A.log && op === "desv") ? { u: {} } : { u: { ...A.u }, log: A.log };
  }
  if (op === "rango" || op === "signo" || op === "z_mercado") return uni(a) == null ? null : { u: {} };
  if (op === "abs" || op === "neg") { const A = uni(a); return A == null || A.log ? null : A; }
  if (op === "log") { const A = uni(a); return A == null || A.log ? null : adim(A) ? { u: {} } : { u: { ...A.u }, log: true }; }
  const A = uni(a), B = uni(b); if (A == null || B == null) return null;
  if (op === "+" || op === "-") { if (igual(A, B)) { if (A.log) return op === "-" ? { u: {} } : null; return { ...A, k: A.k && B.k }; } return adim(A) && adim(B) ? { u: {} } : null; }
  if (op === "*") return comb(A, B, 1);
  if (op === "/") return comb(A, B, -1);
  if (op === "mayor" || op === "menor") return igual(A, B) || (adim(A) && adim(B)) ? { u: {} } : null;
  if (op === "y") return adim(A) && adim(B) ? { u: {} } : null;
  if (op === "si") return adim(A) ? B : null;
  return null;
}
export function unidad(x) { const z = uni(x); return z == null ? null : z.log ? "log " + uTxt(z.u) : uTxt(z.u) || "1"; }
export const sinNiveles = (f) => unidad(f) === "1";
export const nodos = (x) => (Array.isArray(x) ? (x[0] === "s" ? 1 : 1 + x.slice(1).reduce((a, y, i) => a + (OP1W.includes(x[0]) && i === 1 ? 0 : nodos(y)), 0)) : 1);
export const ventMax = (x) => (!Array.isArray(x) ? 0 : OP1W.includes(x[0]) ? Math.max(+x[2] || 0, ventMax(x[1])) : Math.max(0, ...x.slice(1).map(ventMax)));
export const carrilDe = (r) => (!r ? "rapido" : r.rot ? "rotacion" : r.tr > 0 ? "trailing" : (HS[r.h] || 0) >= 120 ? "largo" : "rapido");
const hsh = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
export const hshTxt = (s) => hsh(String(s));   // #581 · la misma huella corta para textos (ideas del chat sin fórmula)
export const clave = (r) => {
  if (r.rot) return hsh(JSON.stringify([r.f, r.lado, r.s, "rot", r.rot.cada, r.rot.k, r.rot.modo]));
  if (r.tr > 0) return hsh(JSON.stringify(r.u === undefined ? [r.f, r.lado, r.q, r.dir, "tr", r.tr] : [r.f, r.lado, r.q, r.dir, "tr", r.tr, r.u]));
  return hsh(JSON.stringify(r.u === undefined ? [r.f, r.lado, r.q, r.dir, r.h, r.s] : [r.f, r.lado, r.q, r.dir, r.h, r.s, r.u]));
};

// ---------- describir en castellano (para la app y para la IA) ----------
const NS = {
  cierre: "precio", apertura: "apertura", maximo: "máximo", minimo: "mínimo", volumen: "volumen", financiacion: "financiación", btc: "Bitcoin", hora: "hora", rent: "subida de 1 h",
  atr: "volatilidad 24 h", mecha: "posición en vela", vol_usd: "volumen $", mercado: "mercado 1 h", amplitud: "amplitud", dispersion: "dispersión", eth_btc: "ETH/BTC 24 h", fin_mercado: "financiación media", fng: "miedo/codicia", oi: "interés abierto",
};
export function texto(x) {
  if (typeof x === "number") return String(x);
  const [op, a, b] = x;
  if (op === "s") return NS[a] || a;
  if (OP1W.includes(op)) return `${op}${b}h(${texto(a)})`;
  if (OP1.includes(op)) return `${op}(${texto(a)})`;
  if (op === "si") return `si(${texto(a)} → ${texto(b)})`;
  return `(${texto(a)} ${op} ${texto(b)})`;
}
// v2.0 · #566 · ✅ CONDICIONES DE SÍ/NO: una fórmula «mayor», «menor» o «y» vale 1 o 0. Con un cuantil («por encima de su 95 %»), si la condición
//   se cumple pocas veces el umbral sale 0 y la receta entraría SIEMPRE (todas las horas, todas las criptos), no cuando se cumple. Se fija u = 0,5.
export const esSiNo = (f) => Array.isArray(f) && ["mayor", "menor", "y"].includes(f[0]);
export const ajustaSiNo = (r) => (r && !r.rot && esSiNo(r.f) && r.u === undefined ? valida({ ...r, u: 0.5 }) || r : r);
export const describe = (r) => {
  if (r.rot) {
    const cada = r.rot.cada >= 24 ? `${r.rot.cada / 24} d` : `${r.rot.cada} h`;
    return `ROTACIÓN ${r.rot.modo.toUpperCase()} top ${r.rot.k} por ${texto(r.f)} (${r.lado ? "mayores" : "menores"}) · cada ${cada} · stop ${SLS[r.s] ? SLS[r.s] * 100 + " %" : "no"}`;
  }
  const cond = r.u !== undefined ? `${r.lado ? "≥ " : "≤ "}${r.u}` : `está ${r.lado ? "por encima" : "por debajo"} de su ${Math.round(QS[r.q] * 100)} %`;
  if (r.tr > 0) return `${r.dir === 1 ? "LARGO" : "CORTO"} cuando ${texto(r.f)} ${cond} · trailing ${r.tr} ATR · stop no`;
  return `${r.dir === 1 ? "LARGO" : "CORTO"} cuando ${texto(r.f)} ${cond} · ${HS[r.h]} h · stop ${SLS[r.s] ? SLS[r.s] * 100 + " %" : "no"}`;
};

// ---------- calcular: devuelve una serie por cripto (mismo orden que U); solo usa el pasado ----------
const vacio = (n) => new Float64Array(n).fill(NaN);
function rodante(a, w, tipo) {
  const n = a.length, o = vacio(n); let s = 0, s2 = 0, c = 0; const dq = []; let ini = 0;
  if (tipo === "max" || tipo === "min") {
    const mejor = tipo === "max" ? (p, q) => p >= q : (p, q) => p <= q;
    for (let i = 0; i < n; i++) {
      const v = a[i];
      if (v === v) { while (dq.length > ini && mejor(v, a[dq[dq.length - 1]])) dq.pop(); dq.push(i); }
      while (dq.length > ini && dq[ini] <= i - w) ini++;
      if (dq.length > ini && i >= w - 1) o[i] = a[dq[ini]];
      if (ini > 4096) { dq.splice(0, ini); ini = 0; }
    }
    return o;
  }
  for (let i = 0; i < n; i++) {
    const v = a[i]; if (v === v) { s += v; s2 += v * v; c++; }
    if (i >= w) { const u = a[i - w]; if (u === u) { s -= u; s2 -= u * u; c--; } }
    if (i >= w - 1 && c >= Math.max(1, Math.ceil(w * 0.6))) {
      const m = s / c;
      o[i] = tipo === "media" ? m : tipo === "suma" ? s : tipo === "desv" ? Math.sqrt(Math.max(0, s2 / c - m * m)) : (() => { const sd = Math.sqrt(Math.max(0, s2 / c - m * m)); return sd > 0 ? (v - m) / sd : NaN; })();
    }
  }
  return o;
}
function percentilRodante(a, w) {
  const n = a.length, o = vacio(n), buf = new Float64Array(w), minC = Math.max(2, Math.ceil(w * 0.6));
  let len = 0;
  for (let i = 0; i < n; i++) {
    if (i >= w) {
      const old = a[i - w];
      if (old === old) {
        let lo = 0, hi = len;
        while (lo < hi) { const m = (lo + hi) >> 1; if (buf[m] < old) lo = m + 1; else hi = m; }
        if (lo < len && buf[lo] === old) { buf.copyWithin(lo, lo + 1, len); len--; }
      }
    }
    const v = a[i];
    if (v === v) {
      let lo = 0, hi = len;
      while (lo < hi) { const m = (lo + hi) >> 1; if (buf[m] < v) lo = m + 1; else hi = m; }
      buf.copyWithin(lo + 1, lo, len); buf[lo] = v; len++;
      if (i >= w - 1 && len >= minC) o[i] = lo / (len - 1);
    }
  }
  return o;
}
function corrRodante(a, b, w) {
  const n = a.length, o = vacio(n), minC = Math.max(4, Math.ceil(w * 0.6));
  let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, c = 0, x0 = NaN;
  const xOk = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const av = a[i], bv = b[i];
    if (av === av && bv === bv) {
      if (x0 !== x0) x0 = av;
      const x = av - x0, y = bv;
      sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; c++; xOk[i] = 1;
    }
    if (i >= w && xOk[i - w]) {
      const x = a[i - w] - x0, y = b[i - w];
      sx -= x; sy -= y; sxx -= x * x; syy -= y * y; sxy -= x * y; c--;
    }
    if (i >= w - 1 && c >= minC && xOk[i]) {
      const vx = sxx - (sx * sx) / c, vy = syy - (sy * sy) / c;
      if (vx > 1e-18 && vy > 1e-18) o[i] = Math.max(-1, Math.min(1, (sxy - (sx * sy) / c) / Math.sqrt(vx * vy)));
    }
  }
  return o;
}
function logRetDe(C, n) {
  const o = vacio(n);
  for (let i = 1; i < n; i++) if (C[i] > 0 && C[i - 1] > 0) o[i] = Math.log(C[i] / C[i - 1]);
  return o;
}
function serieMercado(tipo, ctx, cache) {
  const pre = (ctx && ctx._pre instanceof Map) ? ctx._pre : cache;
  const key = "__mkt:" + tipo;
  if (pre.has(key)) return pre.get(key);
  const { U, M, n, T } = ctx;
  let s;
  if (tipo === "btcRet") {
    const B = M.BTC || M[U[0]];
    s = B ? logRetDe(B.C, n) : vacio(n);
  } else if (tipo === "mercado" || tipo === "dispersion") {
    const mkt = vacio(n), disp = vacio(n), rets = U.map((c) => logRetDe(M[c].C, n));
    for (let i = 1; i < n; i++) {
      let sum = 0, sum2 = 0, cnt = 0;
      for (let u = 0; u < U.length; u++) { const v = rets[u][i]; if (v === v) { sum += v; sum2 += v * v; cnt++; } }
      if (cnt >= 3) { const mu = sum / cnt; mkt[i] = mu; disp[i] = Math.sqrt(Math.max(0, sum2 / cnt - mu * mu)); }
    }
    pre.set("__mkt:mercado", mkt); pre.set("__mkt:dispersion", disp);
    return tipo === "mercado" ? mkt : disp;
  } else if (tipo === "amplitud") {
    s = vacio(n);
    const al = 2 / 101;
    const emas = U.map((c) => {
      const C = M[c].C, e = vacio(n); let cur = NaN;
      for (let i = 0; i < n; i++) { const v = C[i]; if (v > 0) cur = cur === cur ? cur + al * (v - cur) : v; e[i] = cur; }
      return e;
    });
    for (let i = 100; i < n; i++) {
      let up = 0, cnt = 0;
      for (let u = 0; u < U.length; u++) { const c = M[U[u]].C[i], e = emas[u][i]; if (c > 0 && e > 0) { cnt++; if (c > e) up++; } }
      if (cnt >= 3) s[i] = up / cnt;
    }
  } else if (tipo === "eth_btc") {
    s = vacio(n);
    if (M.ETH && M.BTC) {
      const E = M.ETH.C, B = M.BTC.C;
      for (let i = 24; i < n; i++) {
        if (E[i] > 0 && B[i] > 0 && E[i - 24] > 0 && B[i - 24] > 0) s[i] = Math.log(E[i] / B[i]) - Math.log(E[i - 24] / B[i - 24]);
      }
    }
  } else if (tipo === "fin_mercado") {
    s = vacio(n);
    for (let i = 0; i < n; i++) {
      let sum = 0, cnt = 0;
      for (let u = 0; u < U.length; u++) { const F0 = M[U[u]].F; if (F0) { const v = F0[i]; if (v === v) { sum += v; cnt++; } } }
      if (cnt >= 3) s[i] = sum / cnt;
    }
  } else if (tipo === "fng") {
    s = vacio(n);
    const fng = ctx && ctx.macro && ctx.macro.fng;
    if (fng) {
      const get = typeof fng.get === "function" ? (k) => fng.get(k) : (k) => fng[k];
      let ultDia = "", ultVal = NaN;
      for (let i = 0; i < n; i++) {
        const diaAnt = new Date(T[i] - 86400e3).toISOString().slice(0, 10);
        if (diaAnt !== ultDia) { ultDia = diaAnt; const v = get(diaAnt); ultVal = Number.isFinite(+v) ? +v : NaN; }
        s[i] = ultVal;
      }
    }
  } else if (tipo === "hora") {
    s = new Float64Array(n);
    for (let i = 0; i < n; i++) s[i] = new Date(T[i]).getUTCHours();
  } else {
    s = vacio(n);
  }
  pre.set(key, s);
  return s;
}
export function calcula(x, ctx, cache = new Map()) {
  const k = JSON.stringify(x);
  if (cache.has(k)) return cache.get(k);
  const { U, M, n } = ctx;
  let out;
  if (typeof x === "number") {
    const a = new Float64Array(n).fill(x);
    out = U.map(() => a);
  } else {
    const [op, a, b] = x;
    if (op === "s") {
      if (["mercado", "amplitud", "dispersion", "eth_btc", "fin_mercado", "fng", "hora"].includes(a)) {
        const shared = serieMercado(a, ctx, cache);
        out = U.map(() => shared);
      } else {
        const pre = (ctx && ctx._pre instanceof Map) ? ctx._pre : null;
        const pk = pre ? "__s:" + a : null;
        if (pk && pre.has(pk)) { out = pre.get(pk); }
        else {
          out = U.map((c) => {
            const d = M[c];
            if (a === "cierre") return d.C;
            if (a === "apertura") return d.O || d.C;
            if (a === "maximo") return d.Hi || d.C;
            if (a === "minimo") return d.Lo || d.C;
            if (a === "volumen") return d.V || vacio(n);
            if (a === "financiacion") return d.F;
            if (a === "btc") return (M.BTC || d).C;
            if (a === "rent") return logRetDe(d.C, n);
            if (a === "atr") {
              const Hi = d.Hi || d.C, Lo = d.Lo || d.C, tr = vacio(n);
              if (d.C[0] > 0) tr[0] = (Hi[0] - Lo[0]) / d.C[0];
              for (let i = 1; i < n; i++) if (d.C[i] > 0 && d.C[i - 1] > 0) tr[i] = Math.max(Hi[i] - Lo[i], Math.abs(Hi[i] - d.C[i - 1]), Math.abs(Lo[i] - d.C[i - 1])) / d.C[i];
              return rodante(tr, 24, "media");
            }
            if (a === "mecha") {
              const Hi = d.Hi || d.C, Lo = d.Lo || d.C, o = vacio(n);
              for (let i = 0; i < n; i++) { const rng = Hi[i] - Lo[i]; o[i] = rng > 0 ? (d.C[i] - Lo[i]) / rng : d.C[i] > 0 ? 0.5 : NaN; }
              return o;
            }
            if (a === "vol_usd") {
              const V0 = d.V, o = vacio(n);
              if (V0) for (let i = 0; i < n; i++) if (V0[i] >= 0 && d.C[i] > 0) o[i] = V0[i] * d.C[i];
              return o;
            }
            if (a === "oi") return d.OI || vacio(n);
            return vacio(n);
          });
          if (pk) pre.set(pk, out);
        }
      }
    } else if (OP1W.includes(op)) {
      const A = calcula(a, ctx, cache);
      const btcRet = op === "corr_btc" ? serieMercado("btcRet", ctx, cache) : null;
      out = A.map((s) => {
        if (["media", "desv", "max", "min", "z", "suma"].includes(op)) return rodante(s, b, op);
        if (op === "percentil") return percentilRodante(s, b);
        if (op === "corr_btc") return corrRodante(s, btcRet, b);
        const o = vacio(n);
        if (op === "retraso") for (let i = b; i < n; i++) o[i] = s[i - b];
        else if (op === "cambio") for (let i = b; i < n; i++) { const p = s[i - b]; o[i] = p === p && s[i] === s[i] && p !== 0 ? (s[i] - p) / Math.abs(p) : NaN; }
        else if (op === "ema") { const al = 2 / (b + 1); let e = NaN; for (let i = 0; i < n; i++) { const v = s[i]; if (v === v) e = e === e ? e + al * (v - e) : v; o[i] = e; } }
        return o;
      });
    } else if (op === "rango") {
      const A = calcula(a, ctx, cache); out = U.map(() => vacio(n)); const tmp = [];
      for (let i = 0; i < n; i++) {
        tmp.length = 0; for (let u = 0; u < U.length; u++) { const v = A[u][i]; if (v === v) tmp.push(v); }
        if (tmp.length < 3) continue;
        tmp.sort((p, q) => p - q);
        for (let u = 0; u < U.length; u++) {
          const v = A[u][i]; if (v !== v) continue;
          let lo = 0, hi = tmp.length; while (lo < hi) { const m = (lo + hi) >> 1; if (tmp[m] < v) lo = m + 1; else hi = m; }
          out[u][i] = lo / (tmp.length - 1);
        }
      }
    } else if (op === "z_mercado") {
      const A = calcula(a, ctx, cache); out = U.map(() => vacio(n));
      for (let i = 0; i < n; i++) {
        let sum = 0, sum2 = 0, cnt = 0;
        for (let u = 0; u < U.length; u++) { const v = A[u][i]; if (v === v) { sum += v; sum2 += v * v; cnt++; } }
        if (cnt < 3) continue;
        const mu = sum / cnt, sd = Math.sqrt(Math.max(0, sum2 / cnt - mu * mu));
        if (!(sd > 0)) continue;
        for (let u = 0; u < U.length; u++) { const v = A[u][i]; if (v === v) out[u][i] = (v - mu) / sd; }
      }
    } else if (OP1.includes(op)) {
      const A = calcula(a, ctx, cache);
      out = A.map((s) => {
        const o = vacio(n);
        for (let i = 0; i < n; i++) {
          const v = s[i];
          o[i] = op === "abs" ? Math.abs(v) : op === "neg" ? -v : op === "log" ? Math.log(Math.abs(v) + 1e-12) : v === v ? Math.sign(v) : NaN;
        }
        return o;
      });
    } else {
      const A = calcula(a, ctx, cache), B = calcula(b, ctx, cache);
      out = A.map((s, u) => {
        const t = B[u], o = vacio(n);
        for (let i = 0; i < n; i++) {
          const p = s[i], q = t[i];
          if (p !== p || q !== q) continue;
          if (op === "si") { o[i] = p > 0 ? q : NaN; continue; }
          o[i] = op === "+" ? p + q : op === "-" ? p - q : op === "*" ? p * q : op === "/" ? (q !== 0 ? p / q : NaN) : op === "mayor" ? (p > q ? 1 : 0) : op === "menor" ? (p < q ? 1 : 0) : p > 0 && q > 0 ? 1 : 0;
          if (!Number.isFinite(o[i])) o[i] = NaN;
        }
        return o;
      });
    }
  }
  cache.set(k, out);
  return out;
}
// umbral de cada cripto: el cuantil QS[q] de la fórmula SOLO en entrenamiento [i0, i1)
export const umbralesR = (V, r, i0, i1) => (r.rot ? V.map(() => 0) : r.u !== undefined ? V.map(() => r.u) : umbrales(V, r.q, i0, i1));
export function umbrales(V, q, i0, i1) {
  return V.map((s) => { const v = []; for (let i = i0; i < i1; i += 2) { const x = s[i]; if (x === x) v.push(x); } if (v.length < 100) return NaN; v.sort((a, b) => a - b); return v[Math.floor(QS[q] * (v.length - 1))]; });
}
export function esRebalanceo(r, T, i) {
  if (!r || !r.rot) return false;
  const cada = r.rot.cada;
  if (cada >= 24 && T) return finDia(T, i) && (Math.floor(T[i] / 86400e3) % (cada / 24)) === 0;
  return (T ? Math.floor(T[i] / 3600e3) : i) % cada === 0;
}
export function eligeRotacion(r, V, U, i, valido = null) {
  const { k, modo } = r.rot, cand = [];
  for (let u = 0; u < U.length; u++) {
    if (valido && !valido(U[u], u)) continue;
    const v = V[u][i]; if (v === v) cand.push({ u, c: U[u], v });
  }
  const minN = Math.max(4, modo === "neutral" ? 2 * k : k);
  if (cand.length < minN) return [];
  cand.sort((a, b) => (r.lado ? b.v - a.v : a.v - b.v) || a.u - b.u);
  const picks = [];
  if (modo === "largo") for (let j = 0; j < k; j++) picks.push({ u: cand[j].u, c: cand[j].c, dir: 1 });
  else if (modo === "corto") for (let j = 0; j < k; j++) picks.push({ u: cand[j].u, c: cand[j].c, dir: -1 });
  else {
    const vistos = new Set();
    for (let j = 0; j < k; j++) {
      const a = cand[j], b = cand[cand.length - 1 - j];
      if (a && !vistos.has(a.u)) { vistos.add(a.u); picks.push({ u: a.u, c: a.c, dir: 1 }); }
      if (b && !vistos.has(b.u)) { vistos.add(b.u); picks.push({ u: b.u, c: b.c, dir: -1 }); }
    }
  }
  return picks;
}
// señales → operaciones del laboratorio [i, cripto, dir, iFin, stop] (sin solaparse en la misma cripto)
export function operaciones(r, V, th, U, i0, i1, ctx = null) {
  if (r.rot) {
    const out = [], cada = r.rot.cada, sl = SLS[r.s], lib = new Int32Array(U.length), T = ctx && ctx.T;
    for (let i = i0; i < i1; i++) {
      if (!esRebalanceo(r, T, i)) continue;
      for (const p of eligeRotacion(r, V, U, i)) {
        if (i < lib[p.u]) continue;
        out.push([i, p.c, p.dir, Math.min(i1, i + cada), sl]);
        lib[p.u] = i + cada;
      }
    }
    return out;
  }
  if (r.tr > 0) {
    const out = [], M = ctx && ctx.M, T = ctx && ctx.T;
    if (!M || !T) return out;
    for (let u = 0; u < U.length; u++) {
      const s = V[u], t = th[u], d = M[U[u]]; if (t !== t || !d) continue;
      let lib = 0;
      for (let i = i0; i < i1; i++) {
        if (i < lib) continue;
        const x = s[i]; if (x !== x) continue;
        if (r.lado ? x >= t : x <= t) {
          const fin = salidaTr(d, T, i, r.dir, r.tr, null, Math.min(i1, i + MAX_DUR));
          out.push([i, U[u], r.dir, fin, 0]);
          lib = fin;
        }
      }
    }
    return out.sort((a, b) => a[0] - b[0] || U.indexOf(a[1]) - U.indexOf(b[1]));
  }
  const out = [], h = HS[r.h], sl = SLS[r.s];
  for (let u = 0; u < U.length; u++) {
    const s = V[u], t = th[u]; if (t !== t) continue;
    let lib = 0;
    for (let i = i0; i < i1; i++) {
      if (i < lib) continue;
      const x = s[i]; if (x !== x) continue;
      if (r.lado ? x >= t : x <= t) { out.push([i, U[u], r.dir, i + h, sl]); lib = i + h; }
    }
  }
  return out.sort((a, b) => a[0] - b[0] || U.indexOf(a[1]) - U.indexOf(b[1]));
}
// señal EN VIVO (para el bot real): ¿la última vela cumple la receta? → [{c, dir, atr?}]
export function senalVivo(r, ctx, th) {
  const V = calcula(r.f, ctx), i = ctx.n - 1;
  if (r.rot) {
    if (!esRebalanceo(r, ctx.T, i)) return [];
    return eligeRotacion(r, V, ctx.U, i).map((p) => ({ c: p.c, dir: p.dir }));
  }
  const out = [];
  ctx.U.forEach((c, u) => {
    const x = V[u][i], t = th[c];
    if (x === x && t === t && (r.lado ? x >= t : x <= t)) {
      const a = r.tr > 0 ? atrDiario(ctx.M[c], ctx.T, i) : undefined;
      out.push(a != null ? { c, dir: r.dir, atr: a } : { c, dir: r.dir });
    }
  });
  return out;
}

// ---------- inventar (tipado sin unidades), mutar, cruzar y podar (con pesos aprendidos) ----------
const elige = (lista, pesos, rnd) => { const w = lista.map((x) => Math.max(0.05, (pesos && pesos[x]) || 1)), t = w.reduce((a, b) => a + b, 0); let z = rnd() * t; for (let i = 0; i < lista.length; i++) { z -= w[i]; if (z <= 0) return lista[i]; } return lista[lista.length - 1]; };
const SERIES_ADIM_BASE = ["financiacion", "rent", "atr", "mecha", "mercado", "amplitud", "dispersion", "eth_btc", "fin_mercado"];
const SERIES_DIM_BASE = ["cierre", "volumen", "vol_usd", "btc"];
const VENT_CORTAS = [1, 2, 3, 4, 6, 8, 12, 24, 48, 72, 168];
const VENT_LARGAS = [24, 48, 72, 168, 336, 720, 1440, 2400];

export function inventaNodo(rnd, P = {}, prof = 0) {
  const hoja = prof >= 4 || (prof > 0 && rnd() < 0.25 + prof * 0.15);
  if (hoja) return rnd() < 0.08 && prof > 0 ? +(rnd() * 2).toFixed(2) : ["s", elige(SERIES, P.serie, rnd)];
  const tipo = elige(["w", "u", "b"], P.tipo || { w: 1.4, u: 0.5, b: 1 }, rnd);
  if (tipo === "w") return [elige(OP1W, P.op, rnd), inventaNodo(rnd, P, prof + 1), elige(VENT, P.vent, rnd)];
  if (tipo === "u") return [elige(OP1, P.op, rnd), inventaNodo(rnd, P, prof + 1)];
  return [elige(OP2, P.op, rnd), inventaNodo(rnd, P, prof + 1), inventaNodo(rnd, P, prof + 1)];
}
// #652 · generador tipado: construye árboles adimensionales por construcción (sin desperdiciar intentos en precio + volumen)
export function inventaTipado(rnd, P = {}, largo = false) {
  const vs = largo ? VENT_LARGAS : VENT_CORTAS;
  const wPick = () => elige(vs, P.vent, rnd);
  const sAdim = [...SERIES_ADIM_BASE, ...(P._conFng ? ["fng"] : [])];
  const sDim = [...SERIES_DIM_BASE, ...(P._conOi ? ["oi"] : [])];
  const bloques = Array.isArray(P._bloques) && P._bloques.length ? P._bloques : null;
  const atomo = () => {
    if (bloques && rnd() < 0.22) return JSON.parse(JSON.stringify(bloques[Math.floor(rnd() * bloques.length)]));
    const t = rnd();
    if (t < 0.28) {
      const s = elige(sDim, P.serie, rnd), op = elige(["cambio", "z", "percentil", "corr_btc"], P.op, rnd);
      return [op, ["s", s], wPick()];
    }
    if (t < 0.48) {
      const s = elige(sAdim, P.serie, rnd), r2 = rnd();
      if (r2 < 0.4) return ["s", s];
      const op = elige(["media", "ema", "z", "percentil", "cambio", "desv"], P.op, rnd);
      return [op, ["s", s], wPick()];
    }
    if (t < 0.64) {
      // cociente de misma magnitud (precio/EMA, volumen/media, vol_usd/media)
      const s = elige(sDim, P.serie, rnd), op = rnd() < 0.5 ? "ema" : "media";
      return ["/", ["s", s], [op, ["s", s], wPick()]];
    }
    if (t < 0.78) {
      // alpha relativo contra BTC o distancia normalizada por ATR
      const w = wPick();
      return rnd() < 0.55 ? ["-", ["cambio", ["s", "cierre"], w], ["cambio", ["s", "btc"], w]] : ["/", ["cambio", ["s", "cierre"], w], ["+", ["s", "atr"], 0.005]];
    }
    // transformación transversal (rango o z_mercado) de una señal base
    const base = rnd() < 0.5 ? [elige(["cambio", "z", "percentil"], P.op, rnd), ["s", elige(sDim, P.serie, rnd)], wPick()] : ["s", elige(sAdim, P.serie, rnd)];
    return [elige(["rango", "z_mercado"], P.op, rnd), base];
  };
  let expr = atomo();
  if (rnd() < 0.55) {
    const b = atomo(), op = elige(["+", "-", "*"], P.op, rnd);
    expr = [op, expr, b];
  }
  if (rnd() < 0.3 && !(Array.isArray(expr) && (expr[0] === "rango" || expr[0] === "z_mercado"))) expr = rnd() < 0.7 ? [elige(["rango", "z_mercado"], P.op, rnd), expr] : ["ema", expr, elige([6, 12, 24, 48], P.vent, rnd)];
  if (rnd() < 0.35) {
    // puerta de régimen causal («si»)
    const gT = rnd();
    const cond = gT < 0.28 ? ["mayor", ["s", "amplitud"], +(0.3 + rnd() * 0.4).toFixed(2)]
      : gT < 0.52 ? [rnd() < 0.5 ? "mayor" : "menor", ["cambio", ["s", "btc"], elige([72, 168, 336, 720], P.vent, rnd)], 0]
      : gT < 0.76 ? [rnd() < 0.5 ? "mayor" : "menor", ["percentil", ["s", "atr"], elige([168, 336, 720], P.vent, rnd)], +(0.25 + rnd() * 0.5).toFixed(2)]
      : [rnd() < 0.5 ? "mayor" : "menor", ["z", ["s", "fin_mercado"], elige([48, 168, 336], P.vent, rnd)], +(rnd() * 1.5 - 0.75).toFixed(2)];
    expr = ["si", cond, expr];
  }
  return expr;
}
export function inventa(rnd, P = {}, modo = null) {
  const m = modo || (() => { const t = rnd(); return t < 0.45 ? "rapido" : t < 0.68 ? "largo" : t < 0.88 ? "trailing" : "rotacion"; })();
  const esLargo = m !== "rapido";
  for (let k = 0; k < 24; k++) {
    const f = rnd() < 0.85 ? inventaTipado(rnd, P, esLargo) : inventaNodo(rnd, P);
    let cand;
    if (m === "rotacion") {
      const modoR = ROT_MODOS[Math.floor(rnd() * ROT_MODOS.length)];
      const kR = modoR === "neutral" ? 2 : ROT_KS[Math.floor(rnd() * ROT_KS.length)];
      cand = { f, lado: rnd() < 0.5 ? 1 : 0, s: Math.floor(rnd() * SLS.length), rot: { cada: ROTS[Math.floor(rnd() * ROTS.length)], k: kR, modo: modoR } };
    } else if (m === "trailing") {
      cand = { f, lado: rnd() < 0.5 ? 1 : 0, q: Math.floor(rnd() * QS.length), dir: rnd() < 0.5 ? 1 : -1, tr: TRS[Math.floor(rnd() * TRS.length)] };
    } else if (m === "largo") {
      const h = 9 + Math.floor(rnd() * (HS.length - 9));
      cand = { f, lado: rnd() < 0.5 ? 1 : 0, q: Math.floor(rnd() * QS.length), dir: rnd() < 0.5 ? 1 : -1, h, s: Math.floor(rnd() * SLS.length) };
    } else {
      const h = Math.floor(rnd() * 9);
      cand = { f, lado: rnd() < 0.5 ? 1 : 0, q: Math.floor(rnd() * QS.length), dir: rnd() < 0.5 ? 1 : -1, h, s: Math.floor(rnd() * SLS.length) };
    }
    const r = valida(cand);
    if (r && sinNiveles(r.f)) return r;   /* #619 · 📏 solo sin niveles de precio */
  }
  return valida({ f: ["z", ["s", "cierre"], 24], lado: 0, q: 1, dir: 1, h: 4, s: 0 });
}
const rutas = (x, p = [], out = []) => { out.push(p); if (Array.isArray(x) && x[0] !== "s") x.slice(1).forEach((y, i) => { if (Array.isArray(y) || typeof y === "number") { if (!(OP1W.includes(x[0]) && i === 1)) rutas(y, [...p, i + 1], out); } }); return out; };
const lee = (x, p) => p.reduce((a, i) => a[i], x), pon = (x, p, v) => { if (!p.length) return v; const c = JSON.parse(JSON.stringify(x)); let a = c; for (let i = 0; i < p.length - 1; i++) a = a[p[i]]; a[p[p.length - 1]] = v; return c; };
export function muta(r, rnd, P = {}) {
  const largo = carrilDe(r) !== "rapido";
  for (let k = 0; k < 24; k++) {
    const z = JSON.parse(JSON.stringify(r)), t = rnd();
    if (t < 0.32) {
      const R = rutas(z.f), p = R[Math.floor(rnd() * R.length)];
      z.f = pon(z.f, p, rnd() < 0.7 ? inventaTipado(rnd, P, largo) : inventaNodo(rnd, P, Math.min(3, p.length)));
    } else if (t < 0.48) {
      const R = rutas(z.f).filter((p) => { const y = lee(z.f, p); return Array.isArray(y) && OP1W.includes(y[0]); });
      if (R.length) {
        const p = R[Math.floor(rnd() * R.length)], y = lee(z.f, p);
        z.f = pon(z.f, p, [y[0], y[1], VENT[Math.max(0, Math.min(VENT.length - 1, VENT.indexOf(y[2]) + (rnd() < 0.5 ? -1 : 1)))]]);
      }
    } else if (t < 0.58) {
      z.f = [elige(["+", "-", "*", "si"], P.op, rnd), z.f, inventaTipado(rnd, P, largo)];
    } else if (z.rot) {
      if (t < 0.72) z.rot.cada = ROTS[Math.max(0, Math.min(ROTS.length - 1, ROTS.indexOf(z.rot.cada) + (rnd() < 0.5 ? -1 : 1)))];
      else if (t < 0.84) z.rot.k = z.rot.modo === "neutral" ? 2 : ROT_KS[Math.floor(rnd() * ROT_KS.length)];
      else if (t < 0.92) { z.rot.modo = ROT_MODOS[Math.floor(rnd() * ROT_MODOS.length)]; if (z.rot.modo === "neutral") z.rot.k = 2; }
      else if (t < 0.96) z.s = Math.floor(rnd() * SLS.length);
      else z.lado = 1 - z.lado;
    } else if (z.tr > 0) {
      if (t < 0.72) z.q = Math.max(0, Math.min(QS.length - 1, z.q + (rnd() < 0.5 ? -1 : 1)));
      else if (t < 0.84) z.tr = TRS[Math.max(0, Math.min(TRS.length - 1, TRS.indexOf(z.tr) + (rnd() < 0.5 ? -1 : 1)))];
      else if (t < 0.92) z.lado = 1 - z.lado;
      else z.dir = -z.dir;
    } else {
      if (t < 0.68) z.q = Math.max(0, Math.min(QS.length - 1, z.q + (rnd() < 0.5 ? -1 : 1)));
      else if (t < 0.78) z.h = Math.max(0, Math.min(HS.length - 1, z.h + (rnd() < 0.5 ? -1 : 1)));
      else if (t < 0.85) z.s = Math.floor(rnd() * SLS.length);
      else if (t < 0.92) z.lado = 1 - z.lado;
      else if (t < 0.97) z.dir = -z.dir;
      else { z.tr = TRS[Math.floor(rnd() * TRS.length)]; z.h = 0; z.s = 0; }   /* puede mutar a trailing */
    }
    const v = valida(z);
    if (v && sinNiveles(v.f)) return v;   /* #619 · 📏 */
  }
  return inventa(rnd, P, carrilDe(r));
}
export function cruza(a, b, rnd) {
  for (let k = 0; k < 12; k++) {
    const Ra = rutas(a.f), Rb = rutas(b.f), pa = Ra[Math.floor(rnd() * Ra.length)], pb = Rb[Math.floor(rnd() * Rb.length)];
    const base = { ...a, f: pon(a.f, pa, JSON.parse(JSON.stringify(lee(b.f, pb)))) };
    if (!a.tr && !a.rot && !b.tr && !b.rot) { base.h = rnd() < 0.5 ? a.h : b.h; base.s = rnd() < 0.5 ? a.s : b.s; }
    const v = valida(base);
    if (v && sinNiveles(v.f)) return v;   /* #619 · 📏 */
  }
  return muta(a, rnd);
}
// #652 · poda automática por ablación: genera variantes más simples (menos piezas) de una fórmula
export function variantesPoda(r) {
  const out = [], vistos = new Set([clave(r)]), n0 = nodos(r.f);
  const prueba = (f) => {
    const v = ajustaSiNo(valida({ ...r, f, ...(r.rot ? {} : { u: esSiNo(f) ? 0.5 : undefined }) }));
    if (v && sinNiveles(v.f) && nodos(v.f) < n0) { const k = clave(v); if (!vistos.has(k)) { vistos.add(k); out.push(v); } }
  };
  for (const p of rutas(r.f)) {
    const y = lee(r.f, p);
    if (!Array.isArray(y) || y[0] === "s") continue;
    if (OP2.includes(y[0])) { prueba(pon(r.f, p, y[1])); prueba(pon(r.f, p, y[2])); }
    else if (OP1.includes(y[0])) prueba(pon(r.f, p, y[1]));
  }
  return out;
}
// #652 · extrae subárboles adimensionales útiles (memoria de bloques para reutilizar en futuras rondas)
export function subarboles(f) {
  const out = [], vistos = new Set();
  for (const p of rutas(f)) {
    const y = lee(f, p);
    if (!Array.isArray(y) || y[0] === "s") continue;
    const nn = nodos(y);
    if (nn >= 2 && nn <= 8 && sinNiveles(y)) {
      const s = JSON.stringify(y);
      if (!vistos.has(s)) { vistos.add(s); out.push(y); }
    }
  }
  return out;
}
// piezas usadas por una fórmula (para aprender qué funciona)
export function piezas(x, out = { serie: [], op: [], vent: [] }) {
  if (Array.isArray(x)) { if (x[0] === "s") out.serie.push(x[1]); else { out.op.push(x[0]); if (OP1W.includes(x[0])) out.vent.push(x[2]); x.slice(1).forEach((y) => piezas(y, out)); } }
  return out;
}
