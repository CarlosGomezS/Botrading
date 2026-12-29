// ============================================================================================
// v2.0 · #652 · 🧪 LENGUAJE DE FÓRMULAS AUTÓNOMO del INVESTIGADOR
// El investigador no elige de una lista de familias: INVENTA fórmulas combinando piezas del mercado (precio, volumen $, volatilidad/ATR,
// posición en vela, financiación, mercado agregado, amplitud, dispersión, ETH/BTC, financiación media, miedo/codicia, interés abierto, Bitcoin,
// hora…) con operaciones temporales, transversales (rango, z_mercado), correlación con BTC, percentiles y puertas de régimen («si»).
// Soporta métodos clásicos (reloj, corto o largo plazo), TRAILING por ATR diario y ROTACIÓN transversal de cartera (top-K / bottom-K).
// Las fórmulas son DATOS (JSON), nunca código: aquí solo se validan (lista blanca, tamaño máximo, análisis dimensional) y se calculan.
// Todo mira SOLO al pasado (estrictamente causal, sin mirar el futuro).
// ============================================================================================
import { salidaTr, salidaReal, corteProhibido, cara, PARIDAD, pesoVol, rehace, atrDiario, finDia } from "./caza-hl2.mjs";
import { salidaStop, stopReal } from "./caza-hl.mjs";
import { secreta } from "./examen-duro.mjs";

export const SERIES = [
  "cierre", "apertura", "maximo", "minimo", "volumen", "financiacion", "btc", "hora", "rent",
  "atr", "mecha", "vol_usd", "mercado", "amplitud", "dispersion", "eth_btc", "fin_mercado", "fng", "oi",
];
export const VENT = [1, 2, 3, 4, 6, 8, 12, 24, 48, 72, 168, 336, 720, 1440, 2400];
export const OP1W = ["media", "desv", "max", "min", "retraso", "cambio", "z", "ema", "suma", "percentil", "corr_btc", "asimetria", "sharpe", "estructura", "dist_resist", "dist_soporte", "toques", "pendiente", "canal", "compresion"];
// #704 · 👁️ LECTURA DE GRÁFICA: piezas nuevas (no familias) con las que el investigador INVENTA solo: estructura de máximos/mínimos (giros confirmados),
//   distancia a la última resistencia/soporte, cuántas veces el precio ha tocado ese nivel, pendiente y posición en el canal de regresión, y compresión
//   (rango reciente frente al de la ventana: triángulos/banderas medidos con números). Todas adimensionales y estrictamente causales.
export const OP_GRAFICA = ["estructura", "dist_resist", "dist_soporte", "toques", "pendiente", "canal", "compresion"];
export const OP1 = ["abs", "neg", "log", "signo", "rango", "z_mercado"];
export const OP2 = ["+", "-", "*", "/", "mayor", "menor", "y", "si"];
export const HS = [1, 2, 4, 6, 8, 12, 24, 48, 72, 120, 168, 336, 720];
export const SLS = [0, 0.01, 0.02, 0.04, 0.08];
export const QS = [0.02, 0.05, 0.1, 0.2, 0.8, 0.9, 0.95, 0.98];
export const TRS = [2, 2.5, 3, 4];
export const ROTS = [24, 72, 168, 336, 720], ROT_KS = [2, 3, 5], ROT_MODOS = ["largo", "corto", "neutral", "vs_btc"], ROT_BUFS = [0, 1, 2];
export const MAX_DUR = 720;
export const MAX_NODOS = 30, MAX_PROF = 7;   // #515 · 30 (antes 25): caben ideas con 4 condiciones
// #658 · plazas de cartera según la receta (clásicas/trailing = 5; rotación neutral/vs_btc escala a 2·k para evitar concentración)
export const plazasDe = (r) => {
  if (!r || !r.rot) return 5;
  const k = +r.rot.k || 2;
  if (r.rot.modo === "neutral" || r.rot.modo === "vs_btc") return Math.max(5, 2 * k);
  return Math.max(5, k);
};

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
  skew: "asimetria", skewness: "asimetria", asimetría: "asimetria", ir: "sharpe", sharpe_rod: "sharpe",
  z_mkt: "z_mercado", cs_z: "z_mercado", zscore_market: "z_mercado", if: "si", gate: "si", when: "si",
  ">": "mayor", "<": "menor", ">=": "mayor", "<=": "menor", "&&": "y", "&": "y", mayor_que: "mayor", menor_que: "menor", greater: "mayor", less: "menor",   /* #745 · las IA escriben los signos: antes se perdía la idea entera por eso */
};
const cerca = (arr, v) => arr.reduce((b, x, i) => (Math.abs(x - v) < Math.abs(arr[b] - v) ? i : b), 0);
function normNodo(x) {
  if (typeof x === "string") return ["s", SIN[x] || SIN[x.toLowerCase()] || x.toLowerCase()];
  if (!Array.isArray(x)) return x;
  const op = OPS[x[0]] || OPS[String(x[0]).toLowerCase()] || x[0];
  if (op === "s") return ["s", SIN[x[1]] || SIN[String(x[1]).toLowerCase()] || String(x[1]).toLowerCase()];
  if (OP1W.includes(op)) return [op, normNodo(x[1]), typeof x[2] === "number" ? VENT[cerca(VENT, x[2])] : x[2]];
  const L = x.slice(1).map(normNodo); if (["y", "+", "*"].includes(op) && L.length > 2 && L.length <= 5) return L.reduceRight((b, a) => [op, a, b]);   /* #745 · «y» con 3 o más condiciones: se encadenan de dos en dos */
  if (["or", "||", "|", "o"].includes(String(op).toLowerCase()) && L.length >= 2 && L.length <= 4) return ["mayor", L.reduceRight((b, a) => ["+", a, b]), 0];   /* «uno u otro»: con condiciones de sí/no (1 o 0), su suma es mayor que 0 */
  return [op, ...L];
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
  if (z.tr != null && +z.tr > 0) { z.tr = TRS[cerca(TRS, +z.tr)]; z.h = 0; if (z.s == null) z.s = 0; delete z.rot; }
  if (z.rot && typeof z.rot === "object") {
    const cada = typeof z.rot.cada === "number" ? ROTS[cerca(ROTS, z.rot.cada)] : ROTS[cerca(ROTS, +(z.rot.cada || 168))];
    const k = typeof z.rot.k === "number" ? ROT_KS[cerca(ROT_KS, z.rot.k)] : ROT_KS[cerca(ROT_KS, +(z.rot.k || 3))];
    const m0 = String(z.rot.modo || "largo").toLowerCase();
    const modo = /vs.?btc|btc.?hedge|spread/.test(m0) ? "vs_btc" : /neutr|long.?short|ls/.test(m0) ? "neutral" : /corto|short/.test(m0) ? "corto" : "largo";
    const buf = z.rot.buf != null && +z.rot.buf > 0 ? ROT_BUFS[cerca(ROT_BUFS, +z.rot.buf)] : 0;
    const vol = z.rot.vol ? 1 : 0;
    z.rot = { cada, k, modo, ...(buf > 0 ? { buf } : {}), ...(vol ? { vol: 1 } : {}) }; z.q = 0; z.h = 0; z.dir = modo === "corto" || modo === "vs_btc" ? -1 : 1; delete z.tr; delete z.u; delete z.giro;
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
  // #652/#658 · rotación transversal de cartera (top-K / bottom-K / vs_btc cada N horas, con buffer de histéresis e inversa de volatilidad opcionales)
  if (r.rot != null) {
    if (r.tr != null && r.tr !== 0) return null;
    if (typeof r.rot !== "object") return null;
    const { cada, k, modo } = r.rot;
    if (!ROTS.includes(cada) || !ROT_KS.includes(k) || !ROT_MODOS.includes(modo)) return null;
    const buf = r.rot.buf == null ? 0 : +r.rot.buf;
    if (!ROT_BUFS.includes(buf)) return null;
    const vol = r.rot.vol ? 1 : 0;
    const s = Number.isInteger(r.s) && r.s >= 0 && r.s < SLS.length ? r.s : null;
    if (s == null) return null;
    const dir = modo === "corto" || modo === "vs_btc" ? -1 : 1;
    const rot = { cada, k, modo, ...(buf > 0 ? { buf } : {}), ...(vol ? { vol: 1 } : {}) };
    return { f, lado, q: 0, dir, h: 0, s, rot };
  }
  const q = Number.isInteger(r.q) && r.q >= 0 && r.q < QS.length ? r.q : null;
  const dir = r.dir === -1 ? -1 : r.dir === 1 ? 1 : null;
  const u = typeof r.u === "number" && Number.isFinite(r.u) && Math.abs(r.u) <= 1e6 ? +r.u.toPrecision(6) : undefined;
  // #652/#658 · trailing por ATR diario (k × ATR) con stop duro inicial y giro opcionales
  if (r.tr != null && r.tr !== 0) {
    if (!TRS.includes(r.tr) || q == null || dir == null) return null;
    const s = r.s == null ? 0 : Number.isInteger(r.s) && r.s >= 0 && r.s < SLS.length ? r.s : null;
    if (s == null) return null;
    const giro = r.giro ? 1 : 0;
    return { f, lado, q, dir, h: 0, s, ...(u !== undefined ? { u } : {}), tr: r.tr, ...(giro ? { giro: 1 } : {}) };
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
    return op === "cambio" || op === "z" || op === "percentil" || op === "corr_btc" || op === "asimetria" || op === "sharpe" || OP_GRAFICA.includes(op) || (A.log && op === "desv") ? { u: {} } : { u: { ...A.u }, log: A.log };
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
  if (r.rot) {
    const ext = [];
    if (r.rot.buf > 0) ext.push("buf", r.rot.buf);
    if (r.rot.vol) ext.push("vol", 1);
    return hsh(JSON.stringify([r.f, r.lado, r.s, "rot", r.rot.cada, r.rot.k, r.rot.modo, ...ext]));
  }
  if (r.tr > 0) {
    const base = r.u === undefined ? [r.f, r.lado, r.q, r.dir, "tr", r.tr] : [r.f, r.lado, r.q, r.dir, "tr", r.tr, r.u];
    if (r.s > 0) base.push("sl", r.s);
    if (r.giro) base.push("giro", 1);
    return hsh(JSON.stringify(base));
  }
  return hsh(JSON.stringify(r.u === undefined ? [r.f, r.lado, r.q, r.dir, r.h, r.s] : [r.f, r.lado, r.q, r.dir, r.h, r.s, r.u]));
};

// ---------- describir en castellano (para la app y para la IA) ----------
const NS = {
  cierre: "precio", apertura: "apertura", maximo: "máximo", minimo: "mínimo", volumen: "volumen", financiacion: "financiación", btc: "Bitcoin", hora: "hora", rent: "subida de 1 h",
  atr: "volatilidad 24 h", mecha: "posición en vela", vol_usd: "volumen $", mercado: "mercado 1 h", amplitud: "amplitud", dispersion: "dispersión", eth_btc: "ETH/BTC 24 h", fin_mercado: "financiación media", fng: "miedo/codicia", oi: "interés abierto",
};
// #751 · 🗣️ la misma fórmula dicha para alguien que no sabe de esto. Si es muy larga, solo de qué trata
const HUM = { cierre: "el precio", apertura: "el precio de apertura", maximo: "el máximo", minimo: "el mínimo", volumen: "el volumen", financiacion: "la financiación (lo que pagan por mantener la apuesta)", btc: "el precio de Bitcoin", hora: "la hora del día", rent: "lo que se ha movido en la última hora",
  atr: "la volatilidad", mecha: "dónde cierra la vela", vol_usd: "el dinero que se mueve", mercado: "lo que se mueve el mercado", amplitud: "cuántas criptos van al alza", dispersion: "lo distinto que se mueven unas criptos de otras", eth_btc: "Ethereum frente a Bitcoin", fin_mercado: "la financiación media del mercado", fng: "el miedo o la codicia", oi: "el dinero apostado" };
const TIEMPO = (h) => (h === 1 ? "la última hora" : h < 48 ? `las últimas ${h} horas` : `los últimos ${Math.round(h / 24)} días`), de = (t) => ("de " + t).replace(/^de el /, "del ");
const OPH = { media: (a, t) => `la media ${de(a)} en ${t}`, ema: (a, t) => `la media ${de(a)} en ${t}`, desv: (a, t) => `lo que varía ${a} en ${t}`, max: (a, t) => `lo más alto que ha llegado ${a} en ${t}`, min: (a, t) => `lo más bajo que ha llegado ${a} en ${t}`, retraso: (a, t) => `cómo estaba ${a} antes de ${t}`, cambio: (a, t) => `cuánto ha cambiado ${a} en ${t}`, z: (a, t) => `lo raro que está ${a} comparado con ${t}`, suma: (a, t) => `el total ${de(a)} en ${t}`, percentil: (a, t) => `lo alto que está ${a} comparado con ${t}`, corr_btc: (a, t) => `lo pegado a Bitcoin que va ${a} en ${t}`, asimetria: (a, t) => `si ${a} da saltos hacia un lado en ${t}`, sharpe: (a, t) => `lo limpio que sube ${a} en ${t}`, estructura: (a, t) => `si ${a} hace escalones hacia arriba en ${t}`, dist_resist: (a, t) => `lo cerca que está ${a} de su techo de ${t}`, dist_soporte: (a, t) => `lo cerca que está ${a} de su suelo de ${t}`, toques: (a, t) => `cuántas veces ${a} ha tocado la misma zona en ${t}`, pendiente: (a, t) => `la inclinación ${de(a)} en ${t}`, canal: (a, t) => `en qué parte de su canal está ${a} en ${t}`, compresion: (a, t) => `lo poco que se ha movido ${a} últimamente comparado con ${t}` };
export function enCristiano(x) { const trata = () => { const S = new Set(); const ve = (y) => { if (!Array.isArray(y)) return; if (y[0] === "s") S.add(HUM[y[1]] || y[1]); else y.slice(1).forEach(ve); }; ve(x); const L = [...S].slice(0, 3); return L.length > 1 ? "una combinación de varias cosas: " + L.slice(0, -1).join(", ") + " y " + L.at(-1) : L[0] ? "cómo se comporta " + L[0] : "varias cosas"; };
  const go = (y) => { if (typeof y === "number") return String(y).replace(".", ","); const [op, a, b] = y; if (op === "s") return HUM[a] || a; if (OPH[op]) return OPH[op](go(a), TIEMPO(b)); if (op === "abs") return go(a); if (op === "rango" || op === "z_mercado") return go(a) + ", comparado con las demás criptos"; return null; };
  if (!Array.isArray(x)) return "varias cosas"; const n = (y) => (Array.isArray(y) && y[0] !== "s" ? 1 + y.slice(1).reduce((s, z) => s + n(z), 0) : 0); if (n(x) > 2) return trata(); let mal = false; const t = (() => { const ve = (y) => { if (!Array.isArray(y) || y[0] === "s") return; if (!OPH[y[0]] && !["abs", "rango", "z_mercado"].includes(y[0])) mal = true; y.slice(1).forEach(ve); }; ve(x); return mal ? null : go(x); })(); return t || trata(); }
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
    const extra = `${r.rot.buf > 0 ? ` · buffer +${r.rot.buf}` : ""}${r.rot.vol ? " · peso 1/ATR" : ""}`;
    const cab = r.rot.modo === "vs_btc" ? `ROTACIÓN VS_BTC corto ${r.rot.k} vs BTC` : `ROTACIÓN ${r.rot.modo.toUpperCase()} top ${r.rot.k}`;
    return `${cab} por ${texto(r.f)} (${r.lado ? "mayores" : "menores"}) · cada ${cada}${extra} · stop ${SLS[r.s] ? SLS[r.s] * 100 + " %" : "no"}`;
  }
  const cond = r.u !== undefined ? `${r.lado ? "≥ " : "≤ "}${r.u}` : `está ${r.lado ? "por encima" : "por debajo"} de su ${Math.round(QS[r.q] * 100)} %`;
  if (r.tr > 0) return `${r.dir === 1 ? "LARGO" : "CORTO"} cuando ${texto(r.f)} ${cond} · trailing ${r.tr} ATR${r.giro ? " o giro" : ""} · stop ${SLS[r.s] ? SLS[r.s] * 100 + " %" : "no"}`;
  return `${r.dir === 1 ? "LARGO" : "CORTO"} cuando ${texto(r.f)} ${cond} · ${HS[r.h]} h · stop ${SLS[r.s] ? SLS[r.s] * 100 + " %" : "no"}`;
};

// ---------- calcular: devuelve una serie por cripto (mismo orden que U); solo usa el pasado ----------
const vacio = (n) => new Float64Array(n).fill(NaN);
// #712 · 🙈 (auditoría externa, punto 2) las medias y rangos «de todo el mercado» se calculan SOLO con las criptos que no son secretas. Antes las secretas
//   entraban en esas medias también durante la búsqueda, y así la búsqueda veía algo de ellas. Vale igual en el laboratorio y en el bot real.
export const visiblesDe = (U) => { const L = []; U.forEach((c, u) => { if (!secreta(c)) L.push(u); }); return L.length >= 3 ? L : U.map((c, u) => u); };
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
  // #712 · recentrado y recálculo cada w velas: con volúmenes enormes, restar y sumar durante años acumulaba error de redondeo (la desviación salía mal tras un pico)
  let x0 = 0; const rec = (i) => { let m = 0, k = 0; for (let j = Math.max(0, i - w + 1); j <= i; j++) { const v = a[j]; if (Number.isFinite(v)) { m += v; k++; } } x0 = k ? m / k : 0; s = 0; s2 = 0; c = 0; for (let j = Math.max(0, i - w + 1); j <= i; j++) { const v = a[j]; if (Number.isFinite(v)) { const d = v - x0; s += d; s2 += d * d; c++; } } };
  for (let i = 0; i < n; i++) {
    const v = a[i]; if (i % w === 0) rec(i); else { if (Number.isFinite(v)) { const d = v - x0; s += d; s2 += d * d; c++; }
      if (i >= w) { const u = a[i - w]; if (Number.isFinite(u)) { const d = u - x0; s -= d; s2 -= d * d; c--; } }
      if (c > 0) { const mc = s / c; if (Math.abs(mc) > 1e-9 * Math.abs(x0) && mc * mc > 100 * Math.max(0, s2 / c - mc * mc)) rec(i); } }   /* el centro se ha quedado lejos de los datos (acaba de salir un pico): se recalcula */
    if (i >= w - 1 && c >= Math.max(1, Math.ceil(w * 0.6))) {
      const mc = s / c, m = x0 + mc;
      if (tipo === "media") o[i] = m;
      else if (tipo === "suma") o[i] = m * c;
      else if (tipo === "desv") o[i] = Math.sqrt(Math.max(0, s2 / c - mc * mc));
      else if (tipo === "sharpe") { const sd = Math.sqrt(Math.max(0, s2 / c - mc * mc)); o[i] = sd > 1e-12 ? Math.max(-10, Math.min(10, (m / sd) * Math.sqrt(w))) : NaN; }
      else { const sd = Math.sqrt(Math.max(0, s2 / c - mc * mc)); o[i] = sd > 1e-12 * Math.max(1e-300, Math.abs(m)) ? (v - m) / sd : NaN; }
    }
  }
  return o;
}
// #658 · asimetría (skewness) móvil estrictamente causal con recentrado periódico (O(1) amortizado, sin deriva numérica)
// #704 · 👁️ lectura de gráfica. Giro (pivote) = máximo/mínimo de ±k velas; solo se «conoce» k velas DESPUÉS (causal). k = max(2, w/8).
//   Todo en una pasada (máximos/mínimos rodantes con colas monótonas y sumas rodantes para la regresión): sirve con cientos de criptos y 3 años.
function rodMaxMin(a, w, esMax, centro = 0) {   // máx/mín de a[i-w+1+centro .. i+centro] (centro > 0 solo para hallar giros; el giro se usa k velas después)
  const n = a.length, o = vacio(n), dq = new Int32Array(n); let h = 0, t = 0;
  for (let i = 0; i < n + centro; i++) { if (i < n) { const v = a[i]; if (v === v) { while (t > h && (esMax ? a[dq[t - 1]] <= v : a[dq[t - 1]] >= v)) t--; dq[t++] = i; } }
    const fin = i - centro; if (fin < 0 || fin >= n) continue; while (t > h && dq[h] < i - w + 1) h++; if (t > h && i - w + 1 >= 0) o[fin] = a[dq[h]]; }
  return o; }
export function grafica(a, w, op) {
  const n = a.length, o = vacio(n), k = Math.max(2, Math.round(w / 8));
  if (op === "pendiente" || op === "canal") {   // regresión de log(precio) en la ventana: pendiente total (log) y residuo de la última vela en desviaciones
    const W = w, sx = (W * (W - 1)) / 2, sxx = ((W - 1) * W * (2 * W - 1)) / 6, den = W * sxx - sx * sx; let Sy = 0, Sxy = 0, Syy = 0, malos = 0;
    const L = (i) => (a[i] > 0 ? Math.log(a[i]) : NaN), V = (i) => { const v = L(i); return v === v ? v : 0; };
    for (let i = 0; i < n; i++) {
      const vin = V(i), bad = !(L(i) === L(i));
      if (i < W) { Sy += vin; Sxy += i * vin; Syy += vin * vin; malos += bad ? 1 : 0; }
      else { const vo = V(i - W); Sxy = Sxy - (Sy - vo) + (W - 1) * vin; Sy = Sy - vo + vin; Syy = Syy - vo * vo + vin * vin; malos += (bad ? 1 : 0) - (L(i - W) === L(i - W) ? 0 : 1); }
      if (i < W - 1 || malos > 0 || !(den > 0)) continue;
      const b1 = (W * Sxy - sx * Sy) / den, b0 = (Sy - b1 * sx) / W;
      if (op === "pendiente") { o[i] = b1 * (W - 1); continue; }
      const sse = Math.max(0, Syy - b0 * Sy - b1 * Sxy), sd = Math.sqrt(sse / Math.max(1, W - 2)), res = L(i) - (b0 + b1 * (W - 1));
      o[i] = sd > 1e-9 ? Math.max(-6, Math.min(6, res / sd)) : 0; }
    return o; }
  if (op === "compresion") {   // rango (máx−mín) de la última cuarta parte ÷ rango de toda la ventana: < 0,3 = muy comprimido (triángulo/bandera)
    const q = Math.max(2, Math.round(w / 4)), M = rodMaxMin(a, w, true), m = rodMaxMin(a, w, false), M2 = rodMaxMin(a, q, true), m2 = rodMaxMin(a, q, false);
    for (let i = 0; i < n; i++) if (M[i] > m[i]) o[i] = (M2[i] - m2[i]) / (M[i] - m[i]); return o; }
  // giros: a[p] es el máximo (o mínimo) de a[p-k .. p+k]; se conoce en p + k
  const cM = rodMaxMin(a, 2 * k + 1, true, k), cm = rodMaxMin(a, 2 * k + 1, false, k), altos = [], bajos = [];
  for (let p = k; p < n - k; p++) { const v = a[p]; if (!(v === v)) continue; if (v === cM[p] && !(a[p - 1] === v)) altos.push(p); if (v === cm[p] && !(a[p - 1] === v)) bajos.push(p); }
  let ia = 0, ib = 0; const vA = [], vB = [];   // giros ya confirmados en la hora i (p + k <= i), dentro de la ventana
  for (let i = 0; i < n; i++) {
    while (ia < altos.length && altos[ia] + k <= i) vA.push(altos[ia++]); while (ib < bajos.length && bajos[ib] + k <= i) vB.push(bajos[ib++]);
    while (vA.length && vA[0] < i - w) vA.shift(); while (vB.length && vB[0] < i - w) vB.shift();
    const x = a[i]; if (!(x > 0)) continue;
    if (op === "estructura") { // +1 = máximos y mínimos cada vez más altos (alcista), −1 = cada vez más bajos (bajista)
      let s2 = 0, t = 0; for (let j = Math.max(1, vA.length - 3); j < vA.length; j++) { s2 += a[vA[j]] > a[vA[j - 1]] ? 1 : -1; t++; }
      for (let j = Math.max(1, vB.length - 3); j < vB.length; j++) { s2 += a[vB[j]] > a[vB[j - 1]] ? 1 : -1; t++; }
      o[i] = t ? s2 / t : 0; continue; }
    if (op === "dist_resist") { if (vA.length) o[i] = (x - a[vA[vA.length - 1]]) / x; continue; }   // > 0 = por encima de la última resistencia (la ha roto)
    if (op === "dist_soporte") { if (vB.length) o[i] = (x - a[vB[vB.length - 1]]) / x; continue; }  // < 0 = por debajo del último soporte (lo ha roto)
    if (op === "toques") { // cuántos giros de la ventana están a menos de un 1 % del precio actual (zona probada muchas veces = soporte/resistencia fuerte)
      let c = 0; for (const p of vA) if (Math.abs(a[p] - x) / x < 0.01) c++; for (const p of vB) if (Math.abs(a[p] - x) / x < 0.01) c++; o[i] = c; continue; }
  }
  return o;
}
function asimetriaRodante(a, w) {
  const n = a.length, o = vacio(n), minC = Math.max(6, Math.ceil(w * 0.6));
  if (w < 6) return o;
  let s1 = 0, s2 = 0, s3 = 0, c = 0, x0 = NaN;
  const recalc = (i) => {
    const ini = Math.max(0, i - w + 1);
    let m0 = 0, cnt = 0;
    for (let k = ini; k <= i; k++) { const v = a[k]; if (Number.isFinite(v)) { m0 += v; cnt++; } }
    c = cnt; s1 = 0; s2 = 0; s3 = 0;
    if (!cnt) { x0 = NaN; return; }
    x0 = m0 / cnt;
    for (let k = ini; k <= i; k++) { const v = a[k]; if (Number.isFinite(v)) { const d = v - x0, d2 = d * d; s1 += d; s2 += d2; s3 += d2 * d; } }
  };
  for (let i = 0; i < n; i++) {
    if (x0 !== x0) {
      if (Number.isFinite(a[i])) recalc(i);
    } else if (i >= w && i % w === 0) {
      recalc(i);
    } else {
      const v = a[i];
      if (Number.isFinite(v)) { const d = v - x0, d2 = d * d; s1 += d; s2 += d2; s3 += d2 * d; c++; }
      if (i >= w) {
        const u = a[i - w];
        if (Number.isFinite(u)) { const d = u - x0, d2 = d * d; s1 -= d; s2 -= d2; s3 -= d2 * d; c--; }
      }
    }
    if (i >= w - 1 && c >= minC) {
      const m = s1 / c, ex2 = s2 / c, m2 = ex2 - m * m;
      if (m2 > 1e-18) {
        const m3 = s3 / c - 3 * m * ex2 + 2 * m * m * m;
        const sk = m3 / (m2 * Math.sqrt(m2));
        if (Number.isFinite(sk)) o[i] = Math.max(-10, Math.min(10, sk));
      }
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
    if (Number.isFinite(v)) {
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
    if (i % w === 0 && i >= w) { sx = 0; sy = 0; sxx = 0; syy = 0; sxy = 0; c = 0; let m = 0, k = 0; for (let j = i - w; j < i; j++) if (xOk[j]) { m += a[j]; k++; } if (k) x0 = m / k; for (let j = i - w; j < i; j++) if (xOk[j]) { const x = a[j] - x0, y = b[j]; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; c++; } }   /* #712 · recálculo cada w velas */
    const av = a[i], bv = b[i];
    if (Number.isFinite(av) && Number.isFinite(bv)) {   /* #754 · un infinito envenenaba la ventana entera */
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
    const mkt = vacio(n), disp = vacio(n), vis = visiblesDe(U), rets = vis.map((u) => logRetDe(M[U[u]].C, n));
    for (let i = 1; i < n; i++) {
      let sum = 0, sum2 = 0, cnt = 0;
      for (let u = 0; u < vis.length; u++) { const v = rets[u][i]; if (v === v) { sum += v; sum2 += v * v; cnt++; } }
      if (cnt >= 3) { const mu = sum / cnt; mkt[i] = mu; disp[i] = Math.sqrt(Math.max(0, sum2 / cnt - mu * mu)); }
    }
    pre.set("__mkt:mercado", mkt); pre.set("__mkt:dispersion", disp);
    return tipo === "mercado" ? mkt : disp;
  } else if (tipo === "amplitud") {
    s = vacio(n);
    const al = 2 / 101;
    const vis = visiblesDe(U), emas = vis.map((u) => {
      const C = M[U[u]].C, e = vacio(n); let cur = NaN;
      for (let i = 0; i < n; i++) { const v = C[i]; if (v > 0) cur = cur === cur ? cur + al * (v - cur) : v; e[i] = cur; }
      return e;
    });
    for (let i = 100; i < n; i++) {
      let up = 0, cnt = 0;
      for (let u = 0; u < vis.length; u++) { const c = M[U[vis[u]]].C[i], e = emas[u][i]; if (c > 0 && e > 0) { cnt++; if (c > e) up++; } }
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
    s = vacio(n); const vis = visiblesDe(U);
    for (let i = 0; i < n; i++) {
      let sum = 0, cnt = 0;
      for (const u of vis) { const F0 = M[U[u]].F; if (F0 && M[U[u]].C[i] > 0 /* #749 · solo las que ya existían */) { const v = F0[i]; if (v === v) { sum += v; cnt++; } } }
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
        if (["media", "desv", "max", "min", "z", "suma", "sharpe"].includes(op)) return rodante(s, b, op);
        if (op === "asimetria") return asimetriaRodante(s, b);
        if (OP_GRAFICA.includes(op)) return grafica(s, b, op);   /* #704 */
        if (op === "percentil") return percentilRodante(s, b);
        if (op === "corr_btc") return corrRodante(s, btcRet, b);
        const o = vacio(n);
        if (op === "retraso") for (let i = b; i < n; i++) o[i] = s[i - b];
        else if (op === "cambio") for (let i = b; i < n; i++) { const p = s[i - b], z = p !== 0 ? (s[i] - p) / Math.abs(p) : NaN; o[i] = Number.isFinite(z) ? z : NaN; }   /* #712 · nunca infinito */
        else if (op === "ema") { const al = 2 / (b + 1); let e = NaN; for (let i = 0; i < n; i++) { const v = s[i]; if (v === v) e = e === e ? e + al * (v - e) : v; o[i] = e; } }
        return o;
      });
    } else if (op === "rango") {
      const A = calcula(a, ctx, cache); out = U.map(() => vacio(n)); const tmp = [], vis = visiblesDe(U);
      for (let i = 0; i < n; i++) {
        tmp.length = 0; for (const u of vis) { const v = A[u][i]; if (v === v) tmp.push(v); }
        if (tmp.length < 3) continue;
        tmp.sort((p, q) => p - q);
        for (let u = 0; u < U.length; u++) {
          const v = A[u][i]; if (v !== v) continue;
          let lo = 0, hi = tmp.length; while (lo < hi) { const m = (lo + hi) >> 1; if (tmp[m] < v) lo = m + 1; else hi = m; }
          out[u][i] = Math.min(1, lo / (tmp.length - 1));
        }
      }
    } else if (op === "z_mercado") {
      const A = calcula(a, ctx, cache), vis = visiblesDe(U); out = U.map(() => vacio(n));
      for (let i = 0; i < n; i++) {
        let sum = 0, sum2 = 0, cnt = 0;
        for (const u of vis) { const v = A[u][i]; if (v === v) { sum += v; sum2 += v * v; cnt++; } }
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
// #658 · ATR 24 h estrictamente causal en la barra i (para peso inverso a volatilidad)
function atr24En(d, i) {
  if (!d || !d.C || !(d.C[i] > 0)) return NaN;
  const Hi = d.Hi || d.C, Lo = d.Lo || d.C;
  let s = 0, cnt = 0;
  for (let k = Math.max(1, i - 23); k <= i; k++) {
    if (!(d.C[k] > 0) || !(d.C[k - 1] > 0)) continue;
    s += Math.max(Hi[k] - Lo[k], Math.abs(Hi[k] - d.C[k - 1]), Math.abs(Lo[k] - d.C[k - 1])) / d.C[k];
    cnt++;
  }
  return cnt >= 12 ? s / cnt : NaN;
}
function aplicaInvVol(picks, ctx, i) {
  if (!ctx || !ctx.M || !picks.length) return picks;
  for (const dir of [1, -1]) {
    const lado = picks.filter((p) => p.dir === dir);
    if (lado.length < 2) continue;
    const tot = lado.reduce((a, p) => a + (+p.peso || 1), 0);
    const raws = lado.map((p) => { const a = atr24En(ctx.M[p.c], i); return 1 / Math.max(0.005, Number.isFinite(a) && a > 0 ? a : 0.02); });
    const ord = raws.slice().sort((a, b) => a - b), med = ord[Math.floor(ord.length / 2)] || 1;
    const clip = raws.map((w) => Math.max(0.45 * med, Math.min(1.65 * med, w)));
    const s = clip.reduce((a, b) => a + b, 0) || 1;
    lado.forEach((p, j) => { p.peso = +((clip[j] / s) * tot).toFixed(4); });
  }
  return picks;
}
export function eligeRotacion(r, V, U, i, valido = null, ctx = null) {
  const { k, modo, vol } = r.rot, cand = [];
  let btcU = -1;
  for (let u = 0; u < U.length; u++) {
    if (U[u] === "BTC" && (!valido || valido(U[u], u))) btcU = u;
    if (modo === "vs_btc" && U[u] === "BTC") continue;
    if (valido && !valido(U[u], u)) continue;
    const v = V[u][i]; if (v === v) cand.push({ u, c: U[u], v });
  }
  const minN = modo === "vs_btc" ? Math.max(3, k) : Math.max(4, modo === "neutral" ? 2 * k : k);
  if (cand.length < minN || (modo === "vs_btc" && btcU < 0)) return [];
  cand.sort((a, b) => (r.lado ? b.v - a.v : a.v - b.v) || a.u - b.u);
  const picks = [];
  if (modo === "largo") for (let j = 0; j < k; j++) picks.push({ u: cand[j].u, c: cand[j].c, dir: 1 });
  else if (modo === "corto") for (let j = 0; j < k; j++) picks.push({ u: cand[j].u, c: cand[j].c, dir: -1 });
  else if (modo === "vs_btc") {
    for (let j = 0; j < k; j++) picks.push({ u: cand[j].u, c: cand[j].c, dir: -1, peso: 1 });
    picks.push({ u: btcU, c: "BTC", dir: 1, peso: k });
  } else {
    const vistos = new Set();
    for (let j = 0; j < k; j++) {
      const a = cand[j], b = cand[cand.length - 1 - j];
      if (a && !vistos.has(a.u)) { vistos.add(a.u); picks.push({ u: a.u, c: a.c, dir: 1 }); }
      if (b && !vistos.has(b.u)) { vistos.add(b.u); picks.push({ u: b.u, c: b.c, dir: -1 }); }
    }
  }
  return vol ? aplicaInvVol(picks, ctx, i) : picks;
}
// #658 · umbral causal de giro (salida contraria en trailing) derivado solo del umbral ya entrenado
export function umbralGiro(r, t) {
  if (!Number.isFinite(t)) return NaN;
  if (r.u !== undefined) { if (esSiNo(r.f)) { const g = r.lado ? 0 : 1; if (r.lado ? g < r.u : g > r.u) return g; } t = r.u; }   /* #749 · el atajo sí/no, solo para fórmulas de sí/no: en un percentil 0,9 daba −0,9 y el giro no llegaba nunca */
  // #712 · (auditoría externa, punto 9) según de qué tipo sea la fórmula, el «lado contrario» está en otro sitio. Antes, con fórmulas siempre positivas
  //   (precio ÷ media, volatilidad…) la salida por giro no llegaba nunca o saltaba a la hora de entrar. Regla de oro: el giro SIEMPRE cae al otro lado de la entrada.
  const c = centroDe(r.f), L = !!r.lado, a = Math.abs(t);
  if (c === "uno" && t >= 0 && t <= 1) { const g = 1 - t; const z = L ? (g < t ? g : t * 0.5) : g > t ? g : (1 + t) / 2; return z !== t ? z : L ? t - 1e-9 : t + 1e-9; }
  if (c === "cociente" && t > 0.5 && t < 1.5) { const d = Math.max(Math.abs(t - 1), 0.01); return L ? (t > 1 ? 1 - d : t - d) : t < 1 ? 1 + d : t + d; }
  if ((c === "positiva" || c === "cociente") && t > 0) return L ? t * 0.5 : t * 1.5;
  if (t === 0) return L ? -1e-9 : 1e-9;
  return L ? (t > 0 ? -a * 0.5 : t * 1.5) : t < 0 ? a * 0.5 : t * 1.5;
}
// dónde está el «centro» de una fórmula: «uno» = va de 0 a 1 · «cociente» = alrededor de 1 · «positiva» = nunca baja de 0 · «cero» = sube y baja alrededor de 0
export function centroDe(f) { if (!Array.isArray(f)) return "cero"; const [op, a, b] = f;
  if (op === "s") return ["mecha", "amplitud"].includes(a) ? "uno" : ["atr", "dispersion", "fng", "hora", "oi", "volumen", "vol_usd", "cierre", "apertura", "maximo", "minimo", "btc"].includes(a) ? "positiva" : "cero";
  if (["percentil", "rango", "compresion", "mayor", "menor", "y"].includes(op)) return "uno";
  if (["desv", "abs", "toques"].includes(op)) return "positiva";
  if (["media", "max", "min", "retraso", "ema"].includes(op)) return centroDe(a);
  if (op === "suma") return centroDe(a) === "cero" ? "cero" : "positiva";
  if (op === "si") return centroDe(b);
  if (op === "/") return centroDe(a) !== "cero" && centroDe(b) !== "cero" ? "cociente" : "cero";
  if (op === "*" || op === "+") return centroDe(a) !== "cero" && centroDe(b) !== "cero" ? "positiva" : "cero";
  return "cero"; }
// señales → operaciones del laboratorio [i, cripto, dir, iFin, stop, peso?] (sin solaparse en la misma cripto)
export function operaciones(r, V, th, U, i0, i1, ctx = null) {
  if (r.rot) {
    const out = [], { cada, k, modo, vol } = r.rot, buf = +r.rot.buf || 0, sl = SLS[r.s], T = ctx && ctx.T, M = ctx && ctx.M;
    if (!(buf > 0)) {
      const lib = new Int32Array(U.length);
      for (let i = i0; i < i1; i++) {
        if (!esRebalanceo(r, T, i)) continue;
        for (const p of eligeRotacion(r, V, U, i, null, ctx)) {
          if (i < lib[p.u]) continue;
          out.push(p.peso != null ? [i, p.c, p.dir, Math.min(i1, i + cada), sl, p.peso] : [i, p.c, p.dir, Math.min(i1, i + cada), sl]);
          lib[p.u] = i + cada;
        }
      }
      return out;
    }
    // #658 · rotación con buffer de histéresis: mantiene abierta la posición si sigue en top K + buf (hasta maxHold), evitando comisiones en vacío
    const act = new Map(), maxHold = Math.min(MAX_DUR, Math.max(336, cada * 4)), so = stopReal(sl);
    for (let i = i0; i < i1; i++) {
      if (!esRebalanceo(r, T, i)) continue;
      // 1) limpiar posiciones expiradas por maxHold o por stop saltado antes de i
      for (const [c, a] of [...act.entries()]) {
        if (i - a.op[0] >= maxHold) { act.delete(c); continue; }
        if (M && M[c] && so > 0) {
          const d = M[c], p0 = d.C[a.op[0]];
          let stopped = false;
          if (p0 > 0) for (let h = a.lastChk + 1; h <= Math.min(i, i1 - 1); h++) { if (salidaStop(d, h, p0, a.dir, so) != null) { stopped = true; break; } }
          a.lastChk = Math.min(i, i1 - 1);
          if (stopped) act.delete(c);
        }
      }
      const cand = [];
      let btcU = -1;
      for (let u = 0; u < U.length; u++) {
        if (U[u] === "BTC") btcU = u;
        if (modo === "vs_btc" && U[u] === "BTC") continue;
        const v = V[u][i]; if (v === v) cand.push({ u, c: U[u], v });
      }
      const minN = modo === "vs_btc" ? Math.max(3, k) : Math.max(4, modo === "neutral" ? 2 * k : k);
      if (cand.length < minN || (modo === "vs_btc" && btcU < 0)) { act.clear(); continue; }
      cand.sort((a, b) => (r.lado ? b.v - a.v : a.v - b.v) || a.u - b.u);
      const keepL = new Set(), keepS = new Set();
      if (modo === "largo" || modo === "neutral") for (let j = 0; j < Math.min(cand.length, k + buf); j++) keepL.add(cand[j].c);
      if (modo === "corto" || modo === "vs_btc") for (let j = 0; j < Math.min(cand.length, k + buf); j++) keepS.add(cand[j].c);
      else if (modo === "neutral") for (let j = 0; j < Math.min(cand.length, k + buf); j++) { const c = cand[cand.length - 1 - j].c; if (!keepL.has(c)) keepS.add(c); }
      const fin = Math.min(i1, i + cada);
      let nL = 0, nS = 0, wL = 0, wS = 0;
      for (const [c, a] of [...act.entries()]) {
        if (modo === "vs_btc" && c === "BTC") continue;
        const wa = +a.op[5] > 0 ? +a.op[5] : 1;
        if (a.dir === 1 && keepL.has(c) && nL < k) { a.op[3] = fin; nL++; wL += wa; }
        else if (a.dir === -1 && keepS.has(c) && nS < k) { a.op[3] = fin; nS++; wS += wa; }
        else act.delete(c);
      }
      const nuevos = [];
      if (modo === "largo" || modo === "neutral") {
        for (let j = 0; j < cand.length && nL < k; j++) {
          const x = cand[j]; if (act.has(x.c)) continue;
          nuevos.push({ u: x.u, c: x.c, dir: 1 }); nL++;
        }
      }
      if (modo === "corto" || modo === "vs_btc") {
        for (let j = 0; j < cand.length && nS < k; j++) {
          const x = cand[j]; if (act.has(x.c)) continue;
          nuevos.push({ u: x.u, c: x.c, dir: -1, ...(modo === "vs_btc" ? { peso: 1 } : {}) }); nS++;
        }
      } else if (modo === "neutral") {
        for (let j = cand.length - 1; j >= 0 && nS < k; j--) {
          const x = cand[j]; if (act.has(x.c) || nuevos.some((y) => y.c === x.c)) continue;
          nuevos.push({ u: x.u, c: x.c, dir: -1 }); nS++;
        }
      }
      if (vol) {
        for (const [dir, wUsado] of [[1, wL], [-1, wS]]) {
          const ns = nuevos.filter((p) => p.dir === dir);
          if (!ns.length) continue;
          const rem = Math.max(0.25 * ns.length, k - wUsado);
          for (const p of ns) p.peso = +(rem / ns.length).toFixed(4);
        }
      }
      if (modo === "vs_btc") {
        const btcAct = act.get("BTC");
        if (nS > 0) {
          if (btcAct) btcAct.op[3] = fin;
          else nuevos.push({ u: btcU, c: "BTC", dir: 1, peso: k });
        } else if (btcAct) act.delete("BTC");
      }
      if (vol && nuevos.length > 1) aplicaInvVol(nuevos, ctx, i);
      for (const p of nuevos) {
        const op = p.peso != null ? [i, p.c, p.dir, fin, sl, p.peso] : [i, p.c, p.dir, fin, sl];
        out.push(op);
        act.set(p.c, { op, dir: p.dir, u: p.u, lastChk: i });
      }
    }
    return out;
  }
  if (r.tr > 0) {
    const out = [], M = ctx && ctx.M, T = ctx && ctx.T, sl = SLS[r.s] || 0;
    if (!M || !T) return out;
    for (let u = 0; u < U.length; u++) {
      const s = V[u], t = th[u], d = M[U[u]]; if (t !== t || !d) continue;
      let sigGiro = null;
      if (r.giro) {
        const tOp = umbralGiro(r, t);
        sigGiro = new Int8Array(i1);
        for (let k = i0; k < i1; k++) { const x = s[k]; if (x === x && (r.lado ? x <= tOp : x >= tOp)) sigGiro[k] = -r.dir; }
      }
      let lib = 0; const re = PARIDAD.stop ? rehace(d, T, r.tr, sigGiro, i1, MAX_DUR, sl) : null;
      for (let i = i0; i < i1; i++) {
        if (i < lib) continue;
        const x = s[i]; if (x !== x) continue;
        if (r.lado ? x >= t : x <= t) {
          if (PARIDAD.sem && r.dir < 0 && corteProhibido(M.BTC, i)) continue; if (PARIDAD.caras && cara(d, i, r.dir)) continue;   /* #731 · #789 · ⚖️ como el bot real */
          if (PARIDAD.stop) { const z = salidaReal(d, T, i, r.dir, r.tr, sigGiro, Math.min(i1, i + MAX_DUR), sl); if (!z) continue; z.re = re; z.w = pesoVol(atrDiario(d, T, i)); if (!(z.w > 0)) continue; out.push([i, U[u], r.dir, z.fin, 0, 1, z]); lib = z.fin; continue; }
          const fin = salidaTr(d, T, i, r.dir, r.tr, sigGiro, Math.min(i1, i + MAX_DUR));
          out.push([i, U[u], r.dir, fin, sl]);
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
// señal EN VIVO (para el bot real): ¿la última vela cumple la receta? → [{c, dir, atr?, peso?}]
export function senalVivo(r, ctx, th) {
  const V = calcula(r.f, ctx), i = ctx.n - 1;
  if (r.rot) {
    if (!esRebalanceo(r, ctx.T, i)) return [];
    return eligeRotacion(r, V, ctx.U, i, null, ctx).map((p) => (p.peso != null ? { c: p.c, dir: p.dir, peso: p.peso } : { c: p.c, dir: p.dir }));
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

// #704 · 🧠→📚 una fórmula inventada por el investigador como FAMILIA del laboratorio clásico (y en el bot real, con la misma receta guardada en el método).
//   El umbral se fija con un número (u) calculado SOLO con la parte de entrenamiento, así el bot real decide igual que el laboratorio.
export function fijaUmbral(r, M, U, T, i1, ve = null) {   /* #747 · ve: qué criptos puede mirar para fijar el número (las secretas, no) */
  if (!r || r.rot) return null; if (r.u !== undefined) return r;
  const ctx = { M, U, n: T.length, T, _pre: new Map() }; let V; try { V = calcula(r.f, ctx); } catch (e) { return null; }
  if (ve) V = V.filter((x, j) => ve(U[j]));
  const th = umbrales(V, r.q, 0, Math.max(200, Math.min(T.length, i1))).filter((x) => Number.isFinite(x)).sort((a, b) => a - b); if (!th.length) return null;
  const u = +th[Math.floor(th.length / 2)].toPrecision(6); return valida({ ...r, u }) || null; }
export function senalFormula(r, M, U, T) {
  let S = null; const idx = new Map(U.map((c, j) => [M[c], j]));
  return (d) => { const j = idx.get(d); if (j == null || !r || r.u === undefined) return new Int8Array(T.length);
    if (!S) { const ctx = { M, U, n: T.length, T, _pre: new Map() }; const V = calcula(r.f, ctx); S = V.map((v) => Int8Array.from(v, (x) => (x === x && (r.lado ? x >= r.u : x <= r.u) ? (r.dir > 0 ? 1 : -1) : 0))); }
    return S[j]; }; }
export const nombreInvento = (r) => `${r.dir > 0 ? "sube" : "baja"} si ${texto(r.f)} ${r.lado ? "≥" : "≤"} ${r.u}`.slice(0, 90);
export function inventaNodo(rnd, P = {}, prof = 0) {
  const hoja = prof >= 4 || (prof > 0 && rnd() < 0.25 + prof * 0.15);
  if (hoja) return rnd() < 0.08 && prof > 0 ? +(rnd() * 2).toFixed(2) : ["s", elige(SERIES, P.serie, rnd)];
  const tipo = elige(["w", "u", "b"], P.tipo || { w: 1.4, u: 0.5, b: 1 }, rnd);
  if (tipo === "w") return [elige(OP1W, P.op, rnd), inventaNodo(rnd, P, prof + 1), elige(VENT, P.vent, rnd)];
  if (tipo === "u") return [elige(OP1, P.op, rnd), inventaNodo(rnd, P, prof + 1)];
  return [elige(OP2, P.op, rnd), inventaNodo(rnd, P, prof + 1), inventaNodo(rnd, P, prof + 1)];
}
// #652/#658 · generador tipado: construye árboles adimensionales por construcción (incluye asimetría, sharpe y puertas bajistas/dispersión)
export function inventaTipado(rnd, P = {}, largo = false) {
  const vs = largo ? VENT_LARGAS : VENT_CORTAS;
  const wPick = () => elige(vs, P.vent, rnd);
  const sAdim = [...SERIES_ADIM_BASE, ...(P._conFng ? ["fng"] : [])];
  const sDim = [...SERIES_DIM_BASE, ...(P._conOi ? ["oi"] : [])];
  const bloques = Array.isArray(P._bloques) && P._bloques.length ? P._bloques : null;
  const atomo = () => {
    if (bloques && rnd() < 0.22) return JSON.parse(JSON.stringify(bloques[Math.floor(rnd() * bloques.length)]));
    const t = rnd();
    if (rnd() < (P._grafica != null ? P._grafica : 0.35)) {   /* #704 · 👁️ lectura de gráfica: el investigador elige pieza, serie y plazo (de 1 día a 100 días) */
      const op = elige(OP_GRAFICA, P.op, rnd), w = elige([24, 48, 72, 168, 336, 720, 1440, 2400], P.vent, rnd), sr = op === "dist_resist" ? "maximo" : op === "dist_soporte" ? "minimo" : rnd() < 0.8 ? "cierre" : elige(["maximo", "minimo", "btc"], P.serie, rnd);
      return [op, ["s", sr], w]; }
    if (t < 0.24) {
      const s = elige(sDim, P.serie, rnd), op = elige(["cambio", "z", "percentil", "corr_btc"], P.op, rnd);
      return [op, ["s", s], wPick()];
    }
    if (t < 0.42) {
      const s = elige(sAdim, P.serie, rnd), r2 = rnd();
      if (r2 < 0.38) return ["s", s];
      const op = elige(["media", "ema", "z", "percentil", "cambio", "desv"], P.op, rnd);
      return [op, ["s", s], wPick()];
    }
    if (t < 0.56) {
      // #658 · asimetría (skewness / lotería) y Sharpe móvil de retornos
      const op = rnd() < 0.5 ? "sharpe" : "asimetria";
      const w = elige(op === "asimetria" ? [168, 336, 720, 1440, 2400] : vs, P.vent, rnd);
      return [op, ["s", "rent"], w];
    }
    if (t < 0.69) {
      // cociente de misma magnitud (precio/EMA, volumen/media, vol_usd/media)
      const s = elige(sDim, P.serie, rnd), op = rnd() < 0.5 ? "ema" : "media";
      return ["/", ["s", s], [op, ["s", s], wPick()]];
    }
    if (t < 0.83) {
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
  if (rnd() < 0.38) {
    // #658 · puerta de régimen causal («si»): amplitud alcista Y bajista, BTC vs EMA100d, dispersión extrema, volatilidad y financiación
    const gT = rnd();
    const cond = gT < 0.22 ? [rnd() < 0.5 ? "mayor" : "menor", ["s", "amplitud"], +(0.3 + rnd() * 0.35).toFixed(2)]
      : gT < 0.42 ? [rnd() < 0.5 ? "mayor" : "menor", ["/", ["s", "btc"], ["ema", ["s", "btc"], 2400]], 1]
      : gT < 0.60 ? ["menor", ["percentil", ["s", "dispersion"], 720], +(0.7 + rnd() * 0.2).toFixed(2)]
      : gT < 0.78 ? [rnd() < 0.5 ? "mayor" : "menor", ["percentil", ["s", "atr"], elige([168, 336, 720], P.vent, rnd)], +(0.25 + rnd() * 0.5).toFixed(2)]
      : [rnd() < 0.5 ? "mayor" : "menor", ["z", ["s", "fin_mercado"], elige([48, 168, 336], P.vent, rnd)], +(rnd() * 1.5 - 0.75).toFixed(2)];
    expr = ["si", cond, expr];
  }
  return expr;
}
// #713 · 🐢 la misma idea (fórmula, lado y dirección) pero saliendo por trailing. Una rotación pasa a ser una entrada normal por esa fórmula.
export function aTrailing(r, rnd = Math.random) { if (!r) return null; if (r.tr > 0) return r;
  return valida({ f: r.f, lado: r.lado ? 1 : 0, q: r.q != null && !r.rot ? r.q : r.lado ? 6 : 1, dir: r.rot ? (r.rot.modo === "corto" || r.rot.modo === "vs_btc" ? -1 : 1) : r.dir, s: 0, tr: TRS[Math.floor(rnd() * TRS.length)], ...(r.u !== undefined && !r.rot ? { u: r.u } : {}) }); }
export function inventa(rnd, P = {}, modo = null) {
  const m = modo || (() => { const t = rnd(); return t < 0.40 ? "rapido" : t < 0.62 ? "largo" : t < 0.82 ? "trailing" : "rotacion"; })();
  const esLargo = m !== "rapido";
  for (let k = 0; k < 24; k++) {
    const f = rnd() < 0.85 ? inventaTipado(rnd, P, esLargo) : inventaNodo(rnd, P);
    let cand;
    if (m === "rotacion") {
      const modoR = ROT_MODOS[Math.floor(rnd() * ROT_MODOS.length)];
      const kR = ROT_KS[Math.floor(rnd() * ROT_KS.length)];
      const buf = ROT_BUFS[Math.floor(rnd() * ROT_BUFS.length)];
      const vol = rnd() < 0.35 ? 1 : 0;
      cand = { f, lado: rnd() < 0.5 ? 1 : 0, s: Math.floor(rnd() * SLS.length), rot: { cada: ROTS[Math.floor(rnd() * ROTS.length)], k: kR, modo: modoR, ...(buf > 0 ? { buf } : {}), ...(vol ? { vol: 1 } : {}) } };
    } else if (m === "trailing") {
      const sTr = rnd() < 0.5 ? 0 : 3 + Math.floor(rnd() * 2);   // 0 (solo trailing) o stop inicial 4%/8%
      const giro = rnd() < 0.35 ? 1 : 0;
      cand = { f, lado: rnd() < 0.5 ? 1 : 0, q: Math.floor(rnd() * QS.length), dir: rnd() < 0.5 ? 1 : -1, s: sTr, tr: TRS[Math.floor(rnd() * TRS.length)], ...(giro ? { giro: 1 } : {}) };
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
      if (t < 0.68) z.rot.cada = ROTS[Math.max(0, Math.min(ROTS.length - 1, ROTS.indexOf(z.rot.cada) + (rnd() < 0.5 ? -1 : 1)))];
      else if (t < 0.76) z.rot.k = ROT_KS[Math.floor(rnd() * ROT_KS.length)];
      else if (t < 0.83) z.rot.modo = ROT_MODOS[Math.floor(rnd() * ROT_MODOS.length)];
      else if (t < 0.90) { const nb = ROT_BUFS[Math.floor(rnd() * ROT_BUFS.length)]; if (nb > 0) z.rot.buf = nb; else delete z.rot.buf; }
      else if (t < 0.94) { if (z.rot.vol) delete z.rot.vol; else z.rot.vol = 1; }
      else if (t < 0.97) z.s = Math.floor(rnd() * SLS.length);
      else z.lado = 1 - z.lado;
    } else if (z.tr > 0) {
      if (t < 0.68) z.q = Math.max(0, Math.min(QS.length - 1, z.q + (rnd() < 0.5 ? -1 : 1)));
      else if (t < 0.78) z.tr = TRS[Math.max(0, Math.min(TRS.length - 1, TRS.indexOf(z.tr) + (rnd() < 0.5 ? -1 : 1)))];
      else if (t < 0.85) z.s = Math.floor(rnd() * SLS.length);
      else if (t < 0.90) { if (z.giro) delete z.giro; else z.giro = 1; }
      else if (t < 0.95) z.lado = 1 - z.lado;
      else z.dir = -z.dir;
    } else {
      if (t < 0.68) z.q = Math.max(0, Math.min(QS.length - 1, z.q + (rnd() < 0.5 ? -1 : 1)));
      else if (t < 0.78) z.h = Math.max(0, Math.min(HS.length - 1, z.h + (rnd() < 0.5 ? -1 : 1)));
      else if (t < 0.85) z.s = Math.floor(rnd() * SLS.length);
      else if (t < 0.92) z.lado = 1 - z.lado;
      else if (t < 0.97) z.dir = -z.dir;
      else { z.tr = TRS[Math.floor(rnd() * TRS.length)]; z.h = 0; }   /* puede mutar a trailing conservando stop inicial */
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
