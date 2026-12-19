// ============================================================================================
// v1.0 · #505 · 🧪 LENGUAJE DE FÓRMULAS del INVESTIGADOR (05/12/2026)
// El investigador no elige de una lista de familias: INVENTA fórmulas combinando piezas (precio, volumen, financiación, Bitcoin,
// hora…) con operaciones (medias, máximos, z, rangos entre criptos, sumas, cocientes, comparaciones…). Las fórmulas son DATOS (JSON),
// nunca código: aquí solo se validan (lista blanca, tamaño máximo) y se calculan. Todo mira SOLO al pasado (sin mirar el futuro).
// Una «receta» = fórmula + umbral (cuantil calculado solo con datos de entrenamiento) + dirección + duración + stop.
// ============================================================================================
export const SERIES = ["cierre", "apertura", "maximo", "minimo", "volumen", "financiacion", "btc", "hora", "rent"];
export const VENT = [1, 2, 3, 4, 6, 8, 12, 24, 48, 72, 168];
export const OP1W = ["media", "desv", "max", "min", "retraso", "cambio", "z", "ema", "suma"];
export const OP1 = ["abs", "neg", "log", "signo", "rango"];
export const OP2 = ["+", "-", "*", "/", "mayor", "menor", "y"];
export const HS = [1, 2, 4, 6, 8, 12, 24, 48, 72], SLS = [0, 0.01, 0.02, 0.04, 0.08], QS = [0.02, 0.05, 0.1, 0.2, 0.8, 0.9, 0.95, 0.98];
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
const SIN = { close: "cierre", precio: "cierre", price: "cierre", open: "apertura", high: "maximo", máximo: "maximo", low: "minimo", mínimo: "minimo", volume: "volumen", vol: "volumen", funding: "financiacion", financiación: "financiacion", bitcoin: "btc", BTC: "btc", hour: "hora", ret: "rent", return: "rent", returns: "rent" };
const OPS = { mean: "media", sma: "media", std: "desv", lag: "retraso", change: "cambio", pct_change: "cambio", zscore: "z", sum: "suma", rank: "rango", sign: "signo", gt: "mayor", lt: "menor", and: "y", div: "/", sub: "-", add: "+", mul: "*" };
const cerca = (arr, v) => arr.reduce((b, x, i) => (Math.abs(x - v) < Math.abs(arr[b] - v) ? i : b), 0);
function normNodo(x) {
  if (typeof x === "string") return ["s", SIN[x] || SIN[x.toLowerCase()] || x.toLowerCase()];
  if (!Array.isArray(x)) return x; const op = OPS[x[0]] || OPS[String(x[0]).toLowerCase()] || x[0];
  if (op === "s") return ["s", SIN[x[1]] || SIN[String(x[1]).toLowerCase()] || String(x[1]).toLowerCase()];
  if (OP1W.includes(op)) return [op, normNodo(x[1]), typeof x[2] === "number" ? VENT[cerca(VENT, x[2])] : x[2]];
  return [op, ...x.slice(1).map(normNodo)];
}
export function normaliza(r) {
  if (!r || typeof r !== "object") return r; const z = { ...r, f: normNodo(r.f) };
  if (typeof z.lado === "string") z.lado = /alto|encima|above|high|>|1/i.test(z.lado) ? 1 : 0;
  if (typeof z.dir === "string") z.dir = /corto|short|-1|sell|venta/i.test(z.dir) ? -1 : 1; else if (typeof z.dir === "number") z.dir = z.dir < 0 ? -1 : 1;
  if (typeof z.q === "number" && !(Number.isInteger(z.q) && z.q < QS.length)) z.q = cerca(QS, z.q > 1 ? z.q / 100 : z.q);
  if (typeof z.h === "number" && !(Number.isInteger(z.h) && z.h < HS.length)) z.h = cerca(HS, z.h);
  if (typeof z.s === "number" && !(Number.isInteger(z.s) && z.s < SLS.length)) z.s = cerca(SLS, z.s > 1 ? z.s / 100 : z.s);
  for (const k of ["q", "h", "s"]) if (typeof z[k] === "string" && /^\d+$/.test(z[k])) z[k] = +z[k];
  if (z.s == null) z.s = 0; if (z.lado == null) z.lado = 1;
  return z;
}
const tieneSerie = (x) => Array.isArray(x) && (x[0] === "s" ? x[1] !== "hora" : x.slice(1).some(tieneSerie));
export function valida(r) {
  if (!r || typeof r !== "object") return null; const f = validaNodo(r.f); if (f == null || !tieneSerie(f)) return null;
  const lado = r.lado ? 1 : 0, q = Number.isInteger(r.q) && r.q >= 0 && r.q < QS.length ? r.q : null, dir = r.dir === -1 ? -1 : r.dir === 1 ? 1 : null;
  const h = Number.isInteger(r.h) && r.h >= 0 && r.h < HS.length ? r.h : null, s = Number.isInteger(r.s) && r.s >= 0 && r.s < SLS.length ? r.s : null;
  if (q == null || dir == null || h == null || s == null) return null;
  // v1.0 · #515 · «u»: umbral FIJO (p. ej. una fórmula que da 1 o 0 entra si vale ≥ 0,5); si no, el cuantil q de entrenamiento
  const u = typeof r.u === "number" && Number.isFinite(r.u) && Math.abs(r.u) <= 1e6 ? +r.u.toPrecision(6) : undefined;
  return u === undefined ? { f, lado, q, dir, h, s } : { f, lado, q, dir, h, s, u };
}
// #619 · 📏 FÓRMULAS SIN NIVELES DE PRECIO (auditoría externa, crítico 9; lo aprobó el usuario el 16/12/2026 para las fórmulas NUEVAS):
//   una fórmula que compara el NIVEL del precio (en dólares, o la moneda frente al precio de Bitcoin) con un umbral sacado de hace meses no es
//   estable: cuando el mercado se mueve mucho, da la misma señal sin parar (todas cortas a la vez). Se exige que la fórmula final sea un número
//   «sin unidades»: un cambio en %, un z, un rango entre criptos, la financiación, la hora, o el cociente de dos cosas de la MISMA magnitud
//   (precio / media del precio). Prohibido: sumar o comparar magnitudes distintas (precio con Bitcoin, precio con un número fijo), precio × precio…
//   Solo se usa para lo que se va a probar a partir de ahora: los métodos que ya existen no se tocan (decisión del usuario).
//   #621 · las unidades se MULTIPLICAN y DIVIDEN de verdad (precio × volumen ÷ volumen = precio): así vale el VWAP y «precio / VWAP» no tiene unidades.
const UNI = { cierre: "P", apertura: "P", maximo: "P", minimo: "P", volumen: "V", btc: "B", financiacion: "", hora: "", rent: "" };
const uTxt = (u) => Object.keys(u).filter((k) => u[k]).sort().map((k) => k + u[k]).join(""), uDe = (k) => (k ? { [k]: 1 } : {});
const comb = (A, B, sg) => { if (A.log || B.log) return null; const u = { ...A.u }; for (const [k, v] of Object.entries(B.u)) u[k] = (u[k] || 0) + sg * v; for (const k of Object.keys(u)) if (!u[k]) delete u[k]; return { u, k: A.k && B.k }; };
const igual = (A, B) => uTxt(A.u) === uTxt(B.u) && !!A.log === !!B.log, adim = (A) => !A.log && !uTxt(A.u);
function uni(x) {
  if (typeof x === "number") return { u: {}, k: true }; if (!Array.isArray(x)) return null; const [op, a, b] = x;
  if (op === "s") return a in UNI ? { u: uDe(UNI[a]) } : null;
  if (OP1W.includes(op)) { const A = uni(a); if (A == null) return null; if (A.log && op === "suma") return null; return op === "cambio" || op === "z" || (A.log && op === "desv") ? { u: {} } : { u: { ...A.u }, log: A.log }; }
  if (op === "rango" || op === "signo") return uni(a) == null ? null : { u: {} };
  if (op === "abs" || op === "neg") { const A = uni(a); return A == null || A.log ? null : A; }
  if (op === "log") { const A = uni(a); return A == null || A.log ? null : adim(A) ? { u: {} } : { u: { ...A.u }, log: true }; }
  const A = uni(a), B = uni(b); if (A == null || B == null) return null;
  if (op === "+" || op === "-") { if (igual(A, B)) { if (A.log) return op === "-" ? { u: {} } : null; return { ...A, k: A.k && B.k }; } return adim(A) && adim(B) ? { u: {} } : null; }
  if (op === "*") return comb(A, B, 1);
  if (op === "/") return comb(A, B, -1);
  if (op === "mayor" || op === "menor") return igual(A, B) || (adim(A) && adim(B)) ? { u: {} } : null;
  if (op === "y") return adim(A) && adim(B) ? { u: {} } : null;
  return null; }
export function unidad(x) { const z = uni(x); return z == null ? null : z.log ? "log " + uTxt(z.u) : uTxt(z.u) || "1"; }
export const sinNiveles = (f) => unidad(f) === "1";
export const nodos = (x) => (Array.isArray(x) ? (x[0] === "s" ? 1 : 1 + x.slice(1).reduce((a, y, i) => a + (OP1W.includes(x[0]) && i === 1 ? 0 : nodos(y)), 0)) : 1);
const hsh = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
export const hshTxt = (s) => hsh(String(s));   // #581 · la misma huella corta para textos (ideas del chat sin fórmula)
export const clave = (r) => hsh(JSON.stringify(r.u === undefined ? [r.f, r.lado, r.q, r.dir, r.h, r.s] : [r.f, r.lado, r.q, r.dir, r.h, r.s, r.u]));

// ---------- describir en castellano (para la app y para la IA) ----------
const NS = { cierre: "precio", apertura: "apertura", maximo: "máximo", minimo: "mínimo", volumen: "volumen", financiacion: "financiación", btc: "Bitcoin", hora: "hora", rent: "subida de 1 h" };
export function texto(x) {
  if (typeof x === "number") return String(x);
  const [op, a, b] = x;
  if (op === "s") return NS[a] || a;
  if (OP1W.includes(op)) return `${op}${b}h(${texto(a)})`;
  if (OP1.includes(op)) return `${op}(${texto(a)})`;
  return `(${texto(a)} ${op} ${texto(b)})`;
}
// v2.0 · #566 · ✅ CONDICIONES DE SÍ/NO: una fórmula «mayor», «menor» o «y» vale 1 o 0. Con un cuantil («por encima de su 95 %»), si la condición
//   se cumple pocas veces el umbral sale 0 y la receta entraría SIEMPRE (todas las horas, todas las criptos), no cuando se cumple. Se fija u = 0,5.
export const esSiNo = (f) => Array.isArray(f) && ["mayor", "menor", "y"].includes(f[0]);
export const ajustaSiNo = (r) => (r && esSiNo(r.f) && r.u === undefined ? valida({ ...r, u: 0.5 }) || r : r);
export const describe = (r) => `${r.dir === 1 ? "LARGO" : "CORTO"} cuando ${texto(r.f)} ${r.u !== undefined ? (r.lado ? "≥ " : "≤ ") + r.u : `está ${r.lado ? "por encima" : "por debajo"} de su ${Math.round(QS[r.q] * 100)} %`} · ${HS[r.h]} h · stop ${SLS[r.s] ? SLS[r.s] * 100 + " %" : "no"}`;

// ---------- calcular: devuelve una serie por cripto (mismo orden que U); solo usa el pasado ----------
const vacio = (n) => new Float64Array(n).fill(NaN);
function rodante(a, w, tipo) {
  const n = a.length, o = vacio(n); let s = 0, s2 = 0, c = 0; const dq = []; let ini = 0;
  if (tipo === "max" || tipo === "min") { const mejor = tipo === "max" ? (p, q) => p >= q : (p, q) => p <= q;
    for (let i = 0; i < n; i++) { const v = a[i]; if (v === v) { while (dq.length > ini && mejor(v, a[dq[dq.length - 1]])) dq.pop(); dq.push(i); } while (dq.length > ini && dq[ini] <= i - w) ini++; if (dq.length > ini && i >= w - 1) o[i] = a[dq[ini]]; if (ini > 4096) { dq.splice(0, ini); ini = 0; } } return o; }
  for (let i = 0; i < n; i++) { const v = a[i]; if (v === v) { s += v; s2 += v * v; c++; } if (i >= w) { const u = a[i - w]; if (u === u) { s -= u; s2 -= u * u; c--; } }
    if (i >= w - 1 && c >= Math.max(1, Math.ceil(w * 0.6))) { const m = s / c; o[i] = tipo === "media" ? m : tipo === "suma" ? s : tipo === "desv" ? Math.sqrt(Math.max(0, s2 / c - m * m)) : (() => { const sd = Math.sqrt(Math.max(0, s2 / c - m * m)); return sd > 0 ? (v - m) / sd : NaN; })(); } }
  return o;
}
export function calcula(x, ctx, cache = new Map()) {
  const k = JSON.stringify(x); if (cache.has(k)) return cache.get(k);
  const { U, M, n, T } = ctx; let out;
  if (typeof x === "number") { const a = new Float64Array(n).fill(x); out = U.map(() => a); }
  else { const [op, a, b] = x;
    if (op === "s") out = U.map((c) => { const d = M[c];
      if (a === "cierre") return d.C; if (a === "apertura") return d.O || d.C; if (a === "maximo") return d.Hi || d.C; if (a === "minimo") return d.Lo || d.C; if (a === "volumen") return d.V || vacio(n); if (a === "financiacion") return d.F;
      if (a === "btc") return (M.BTC || d).C;
      if (a === "hora") { const o = new Float64Array(n); for (let i = 0; i < n; i++) o[i] = new Date(T[i]).getUTCHours(); return o; }
      const o = vacio(n); for (let i = 1; i < n; i++) if (d.C[i] > 0 && d.C[i - 1] > 0) o[i] = Math.log(d.C[i] / d.C[i - 1]); return o; });
    else if (OP1W.includes(op)) { const A = calcula(a, ctx, cache); out = A.map((s) => {
        if (["media", "desv", "max", "min", "z", "suma"].includes(op)) return rodante(s, b, op);
        const o = vacio(n);
        if (op === "retraso") for (let i = b; i < n; i++) o[i] = s[i - b];
        else if (op === "cambio") for (let i = b; i < n; i++) { const p = s[i - b]; o[i] = p === p && s[i] === s[i] && p !== 0 ? (s[i] - p) / Math.abs(p) : NaN; }
        else if (op === "ema") { const al = 2 / (b + 1); let e = NaN; for (let i = 0; i < n; i++) { const v = s[i]; if (v === v) e = e === e ? e + al * (v - e) : v; o[i] = e; } }
        return o; }); }
    else if (op === "rango") { const A = calcula(a, ctx, cache); out = U.map(() => vacio(n)); const tmp = [];
      for (let i = 0; i < n; i++) { tmp.length = 0; for (let u = 0; u < U.length; u++) { const v = A[u][i]; if (v === v) tmp.push(v); } if (tmp.length < 3) continue; tmp.sort((p, q) => p - q);
        for (let u = 0; u < U.length; u++) { const v = A[u][i]; if (v !== v) continue; let lo = 0, hi = tmp.length; while (lo < hi) { const m = (lo + hi) >> 1; if (tmp[m] < v) lo = m + 1; else hi = m; } out[u][i] = lo / (tmp.length - 1); } } }
    else if (OP1.includes(op)) { const A = calcula(a, ctx, cache); out = A.map((s) => { const o = vacio(n); for (let i = 0; i < n; i++) { const v = s[i]; o[i] = op === "abs" ? Math.abs(v) : op === "neg" ? -v : op === "log" ? Math.log(Math.abs(v) + 1e-12) : v === v ? Math.sign(v) : NaN; } return o; }); }
    else { const A = calcula(a, ctx, cache), B = calcula(b, ctx, cache); out = A.map((s, u) => { const t = B[u], o = vacio(n);
        for (let i = 0; i < n; i++) { const p = s[i], q = t[i]; if (p !== p || q !== q) continue;
          o[i] = op === "+" ? p + q : op === "-" ? p - q : op === "*" ? p * q : op === "/" ? (q !== 0 ? p / q : NaN) : op === "mayor" ? (p > q ? 1 : 0) : op === "menor" ? (p < q ? 1 : 0) : p > 0 && q > 0 ? 1 : 0;
          if (!Number.isFinite(o[i])) o[i] = NaN; } return o; }); } }
  cache.set(k, out); return out;
}
// umbral de cada cripto: el cuantil QS[q] de la fórmula SOLO en entrenamiento [i0, i1)
export const umbralesR = (V, r, i0, i1) => (r.u !== undefined ? V.map(() => r.u) : umbrales(V, r.q, i0, i1));
export function umbrales(V, q, i0, i1) {
  return V.map((s) => { const v = []; for (let i = i0; i < i1; i += 2) { const x = s[i]; if (x === x) v.push(x); } if (v.length < 100) return NaN; v.sort((a, b) => a - b); return v[Math.floor(QS[q] * (v.length - 1))]; });
}
// señales → operaciones del laboratorio [i, cripto, dir, iFin, stop] (sin solaparse en la misma cripto)
export function operaciones(r, V, th, U, i0, i1) {
  const out = [], h = HS[r.h], sl = SLS[r.s];
  for (let u = 0; u < U.length; u++) { const s = V[u], t = th[u]; if (t !== t) continue; let lib = 0;
    for (let i = i0; i < i1; i++) { if (i < lib) continue; const x = s[i]; if (x !== x) continue; if (r.lado ? x >= t : x <= t) { out.push([i, U[u], r.dir, i + h, sl]); lib = i + h; } } }
  return out.sort((a, b) => a[0] - b[0] || U.indexOf(a[1]) - U.indexOf(b[1]));
}
// señal EN VIVO (para el bot real): ¿la última vela cumple la receta? → [{cripto, dir}]
export function senalVivo(r, ctx, th) {
  const V = calcula(r.f, ctx), i = ctx.n - 1, out = [];
  ctx.U.forEach((c, u) => { const x = V[u][i], t = th[c]; if (x === x && t === t && (r.lado ? x >= t : x <= t)) out.push({ c, dir: r.dir }); });
  return out;
}

// ---------- inventar, mutar y cruzar (con pesos aprendidos) ----------
const elige = (lista, pesos, rnd) => { const w = lista.map((x) => Math.max(0.05, (pesos && pesos[x]) || 1)), t = w.reduce((a, b) => a + b, 0); let z = rnd() * t; for (let i = 0; i < lista.length; i++) { z -= w[i]; if (z <= 0) return lista[i]; } return lista[lista.length - 1]; };
export function inventaNodo(rnd, P = {}, prof = 0) {
  const hoja = prof >= 4 || (prof > 0 && rnd() < 0.25 + prof * 0.15);
  if (hoja) return rnd() < 0.08 && prof > 0 ? +(rnd() * 2).toFixed(2) : ["s", elige(SERIES, P.serie, rnd)];
  const tipo = elige(["w", "u", "b"], P.tipo || { w: 1.4, u: 0.5, b: 1 }, rnd);
  if (tipo === "w") return [elige(OP1W, P.op, rnd), inventaNodo(rnd, P, prof + 1), elige(VENT, P.vent, rnd)];
  if (tipo === "u") return [elige(OP1, P.op, rnd), inventaNodo(rnd, P, prof + 1)];
  return [elige(OP2, P.op, rnd), inventaNodo(rnd, P, prof + 1), inventaNodo(rnd, P, prof + 1)];
}
export function inventa(rnd, P = {}) {
  for (let k = 0; k < 20; k++) { const r = valida({ f: inventaNodo(rnd, P), lado: rnd() < 0.5 ? 1 : 0, q: Math.floor(rnd() * QS.length), dir: rnd() < 0.5 ? 1 : -1, h: Math.floor(rnd() * HS.length), s: Math.floor(rnd() * SLS.length) }); if (r && sinNiveles(r.f)) return r; }   /* #619 · 📏 solo sin niveles de precio */
  return valida({ f: ["z", ["s", "cierre"], 24], lado: 0, q: 1, dir: 1, h: 4, s: 0 });
}
const rutas = (x, p = [], out = []) => { out.push(p); if (Array.isArray(x) && x[0] !== "s") x.slice(1).forEach((y, i) => { if (Array.isArray(y) || typeof y === "number") { if (!(OP1W.includes(x[0]) && i === 1)) rutas(y, [...p, i + 1], out); } }); return out; };
const lee = (x, p) => p.reduce((a, i) => a[i], x), pon = (x, p, v) => { if (!p.length) return v; const c = JSON.parse(JSON.stringify(x)); let a = c; for (let i = 0; i < p.length - 1; i++) a = a[p[i]]; a[p[p.length - 1]] = v; return c; };
export function muta(r, rnd, P = {}) {
  for (let k = 0; k < 20; k++) { const z = JSON.parse(JSON.stringify(r)), t = rnd();
    if (t < 0.35) { const R = rutas(z.f), p = R[Math.floor(rnd() * R.length)]; z.f = pon(z.f, p, inventaNodo(rnd, P, Math.min(3, p.length))); }
    else if (t < 0.5) { const R = rutas(z.f).filter((p) => { const y = lee(z.f, p); return Array.isArray(y) && OP1W.includes(y[0]); }); if (R.length) { const p = R[Math.floor(rnd() * R.length)], y = lee(z.f, p); z.f = pon(z.f, p, [y[0], y[1], VENT[Math.max(0, Math.min(VENT.length - 1, VENT.indexOf(y[2]) + (rnd() < 0.5 ? -1 : 1)))]]); } }
    else if (t < 0.6) z.f = [elige(OP2, P.op, rnd), z.f, inventaNodo(rnd, P, 2)];
    else if (t < 0.7) z.q = Math.max(0, Math.min(QS.length - 1, z.q + (rnd() < 0.5 ? -1 : 1)));
    else if (t < 0.8) z.h = Math.max(0, Math.min(HS.length - 1, z.h + (rnd() < 0.5 ? -1 : 1)));
    else if (t < 0.87) z.s = Math.floor(rnd() * SLS.length);
    else if (t < 0.94) z.lado = 1 - z.lado; else z.dir = -z.dir;
    const v = valida(z); if (v && sinNiveles(v.f)) return v; }   /* #619 · 📏 */
  return inventa(rnd, P);
}
export function cruza(a, b, rnd) {
  for (let k = 0; k < 10; k++) { const Ra = rutas(a.f), Rb = rutas(b.f), pa = Ra[Math.floor(rnd() * Ra.length)], pb = Rb[Math.floor(rnd() * Rb.length)];
    const v = valida({ ...a, f: pon(a.f, pa, JSON.parse(JSON.stringify(lee(b.f, pb)))), h: rnd() < 0.5 ? a.h : b.h, s: rnd() < 0.5 ? a.s : b.s }); if (v && sinNiveles(v.f)) return v; }   /* #619 · 📏 */
  return muta(a, rnd);
}
// piezas usadas por una fórmula (para aprender qué funciona)
export function piezas(x, out = { serie: [], op: [], vent: [] }) {
  if (Array.isArray(x)) { if (x[0] === "s") out.serie.push(x[1]); else { out.op.push(x[0]); if (OP1W.includes(x[0])) out.vent.push(x[2]); x.slice(1).forEach((y) => piezas(y, out)); } }
  return out;
}
