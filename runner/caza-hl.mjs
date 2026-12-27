// v358 · 🧪 CAZA EN HYPERLIQUID (solo con datos, nunca toca dinero): busca un método de MUCHAS operaciones al día que gane con los costes reales
// de Hyperliquid. Novedad frente a las cazas anteriores: en Hyperliquid se puede ir CORTO (ganar cuando baja), así que cada familia prueba
// las dos direcciones, y se cobra/paga la FINANCIACIÓN de cada hora con la tasa real de cada cripto.
// Costes: 0,045 % de comisión a mercado + 0,05 % de deslizamiento en cada orden (entrar y salir) + financiación por hora.
// Validación: se elige con el 60 % más antiguo de los datos (entreno) y solo vale si también gana en el 40 % más reciente (prueba), con
// ≥ 3 operaciones al día, factor de beneficio ≥ 1,15, caída < 30 % y si sus vecinos (parámetros parecidos) también ganan.
import { ramaExiste } from "./rama-viva.mjs"; import { copiaPrecios, MIN_COPIA, UNIVERSO_GRANDE } from "./sano.mjs";   /* #752 */
const INFO = "https://api.hyperliquid.xyz/info";
export const COST_EXP = 0.00095;
const COST = 0.00045 + 0.0005, H = 3600e3;
// #597 · 💸 si tus operaciones REALES cuestan más de lo que supone el laboratorio, los costes se multiplican (como mucho ×3). NUNCA bajan de lo de siempre.
let COSTE_X = 1; export const setCosteX = (x) => { COSTE_X = Number.isFinite(+x) && +x > 1 ? Math.min(3, +x) : 1; return COSTE_X; }; export const costeX = () => COSTE_X;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// v1.0 · 🚦 RITMO: Hyperliquid deja 1.200 de «peso» por minuto y por IP (fundingHistory pesa 20 + 1 por cada 20 datos; candleSnapshot 20 + 1 por cada 60).
//   Con 100 criptos hay que ir a ritmo: se lleva la cuenta del último minuto y se espera antes de pasarse (se deja margen para el resto del bot).
export const PESO_MIN = 900;
export function pesoDe(b, ahora = Date.now()) { const n = (a, z, max) => Math.max(1, Math.min(max, Math.ceil(((+z || ahora) - (+a || 0)) / H)));
  if (b && b.type === "fundingHistory") return 20 + Math.ceil(n(b.startTime, b.endTime, 500) / 20);
  if (b && b.type === "candleSnapshot") return 20 + Math.ceil(n(b.req && b.req.startTime, b.req && b.req.endTime, 5000) / 60);
  return 20; }
const usado = [];
async function ritmo(w) { for (;;) { const t = Date.now(); while (usado.length && t - usado[0][0] > 60e3) usado.shift(); const s = usado.reduce((a, x) => a + x[1], 0); if (s + w <= PESO_MIN || !usado.length) { usado.push([t, w]); return; } const t1 = Date.now(); await deps.espera(Math.max(200, 60e3 - (t - usado[0][0]) + 50)); if (Date.now() - t1 < 100) { usado.length = 0; } } }   /* si la espera no espera (pruebas), no se queda dando vueltas */
async function post(body) { await ritmo(pesoDe(body)); for (let i = 0; i < 5; i++) { try { const r = await deps.fetch(INFO, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) }); if (r.status === 429) { if (i === 4) throw new Error("HTTP 429"); /* #748 · antes devolvía «nada» en silencio */ await deps.espera(5000 * (i + 1)); continue; } if (!r.ok) throw new Error("HTTP " + r.status); return await r.json(); } catch (e) { if (i === 4) throw e; await deps.espera(3000 * (i + 1)); } } }

export const escalaK = (c) => /^k[A-Z]/.test(String(c || "")) ? 1000 : 1;   // v1.0 · G6-I5 · en Hyperliquid «kPEPE» = 1000 PEPE
// v1.0 · 🌐 UNIVERSO COMPLETO (decisión del usuario, 23/11/2026): antes solo las 24 criptos con más volumen (16 tras los controles). Ahora TODAS las de
//   Hyperliquid que el bot puede operar: no deslistadas y con volumen suficiente para que nuestra orden no mueva el precio (≥ VOL_MIN al día),
//   hasta N_MAX. Siguen haciendo falta ≥ 80 % de los 540 días y sin huecos (una cripto nueva entra sola cuando tiene historia).
export const VOL_MIN = 0, N_MAX = 500;   /* #690 · decisión del usuario: TODAS las criptos de Hyperliquid no deslistadas (antes ≥ 2 M$/día y máx. 100). Siguen haciendo falta 240 días de historia sin huecos para examinarlas */
export function universo(meta, ctxs) {
  const T = ((meta && meta.universe) || []).map((u, i) => ({ c: u && u.name, v: +((ctxs || [])[i] || {}).dayNtlVlm || 0, d: !!(u && u.isDelisted) })).filter((x) => x.c && !x.d);
  const U = T.filter((x) => x.v >= VOL_MIN && x.c !== "BTC").sort((a, b) => b.v - a.v).map((x) => x.c).slice(0, (+process.env.ESTUDIO_N > 1 ? +process.env.ESTUDIO_N : N_MAX) - 1);
  if (T.some((x) => x.c === "BTC")) U.unshift("BTC");   // BTC es la referencia de muchas señales: siempre dentro y la primera
  const solo = String(process.env.ESTUDIO_SOLO || "").split(",").filter(Boolean); if (process.env.ESTUDIO === "1" && solo.length) return U.filter((c) => c === "BTC" || solo.includes(c));   /* #592 · el estudio puede pedir solo unas criptos */
  return U;
}
// v1.0 · 💾 CACHÉ DE DATOS (rama pública hl-datos: solo precios y financiación de mercado, nada tuyo). Descargar 540 días de 100 criptos cada 3 h
//   no cabe en el límite de Hyperliquid (1.200 de peso por minuto): se guarda lo descargado y en cada ronda solo se pide lo nuevo (y las últimas
//   REFRESCO_H horas otra vez, por si la última vela cambió). Las criptos que aún no están en la caché se descargan enteras, como mucho NUEVAS_MAX
//   por ronda (BTC siempre); el resto entra en las rondas siguientes. La fuente de cada cripto (OKX o Hyperliquid) no cambia nunca: no se mezclan.
// #634 · 📜 MÁS HISTORIA Y MÁS CRIPTOS (pedido del usuario, 17/12/2026: «haz los 3», aunque salgan métodos de una operación a la semana).
//   · LAB_DIAS (el laboratorio de verdad pide 1.100 días ≈ 3 años; sin nada, 540 como siempre; el walk-forward manda con WF_DIAS).
//   · LAB_PARCIALES=1: entra también una cripto con historia MÁS CORTA que la ventana si tiene ≥ 240 días seguidos hasta hoy; solo se examina desde su
//     principio (+ 260 h de arranque de indicadores, como todas). Así hay más criptos y más operaciones con las que distinguir una ventaja de la suerte.
//   · En la parte vieja (más de 540 días) se admiten huecos de hasta 72 h (la historia antigua de OKX los tiene, #595); en los últimos 540 días, 6 h como siempre.
export const diasLab = () => (+process.env.WF_DIAS > 0 ? +process.env.WF_DIAS : +process.env.LAB_DIAS > 0 ? +process.env.LAB_DIAS : 540), PARC_DIAS = 60, HUECO_VIEJO = 72;   /* #691 · decisión del usuario: basta con 60 días de historia (antes 240) para entrar */
export const NUEVAS_MIN = +process.env.LAB_NUEVAS_MIN > 0 ? +process.env.LAB_NUEVAS_MIN : 25;   /* #694 · #695 la descarga de golpe pone más */
export const CACHE_RAMA = "hl-datos", CACHE_ARCH = "hl-datos.json.gz", NUEVAS_MAX = process.env.LAB_NUEVAS != null && +process.env.LAB_NUEVAS >= 0 ? +process.env.LAB_NUEVAS : 20,   /* #693 · LAB_NUEVAS: el investigador pone 0 (no guarda la copia, así que lo que bajara se perdía; usa solo las criptos ya guardadas por el laboratorio) · #692 · vuelve a 20: con 40 la ronda tardaba casi todo su tiempo solo en bajar historiales (límite de Hyperliquid) */ REFRESCO_H = 48;
export function cacheValida(j) { if (!j || typeof j !== "object" || j.v !== 1 || !j.c || typeof j.c !== "object") return null;
  const c = {}; for (const [k, e] of Object.entries(j.c)) { if (!e || !["okx", "hl"].includes(e.s) || !Number.isFinite(+e.t0) || !Array.isArray(e.k) || !Array.isArray(e.f)) continue; c[k] = e; } return { v: 1, c }; }
export function desdeCache(e) { const k = new Map(), f = new Map();
  e.k.forEach((x, i) => { if (Array.isArray(x) && x.length >= 5 && +x[0] > 0) k.set(+e.t0 + i * H, x.slice(0, 5).map(Number)); });
  e.f.forEach((x, i) => { if (x != null && Number.isFinite(+x)) f.set(+e.t0 + i * H, +x); }); return { k, f }; }
const P8 = (x) => (Number.isFinite(x) ? +(+x).toPrecision(9) : 0);
export function aCache(s, k, f, ini, fin) { const t0 = ini, n = Math.max(0, Math.round((fin - ini) / H)), K = new Array(n).fill(0), Fz = new Array(n).fill(null);
  for (const [t, x] of k) { const i = Math.round((t - t0) / H); if (i >= 0 && i < n && x && x[0] > 0) K[i] = x.slice(0, 5).map(P8); }
  for (const [t, r] of f) { const i = Math.round((t - t0) / H); if (i >= 0 && i < n && Number.isFinite(r)) Fz[i] = r; }
  let a = 0; while (a < n && !K[a] && Fz[a] == null) a++; return { s, t0: t0 + a * H, p: ini, k: K.slice(a), f: Fz.slice(a) }; }   /* #634 · p = desde cuándo se pidió (para saber si cubre una ventana más larga) */
export const deps = { fetch: (...a) => globalThis.fetch(...a), espera: (ms) => sleep(ms), repo: () => process.env.GITHUB_REPOSITORY || "CarlosGomezS/Botrading" };
const abreCache = async (r) => { const { gunzipSync } = await import("node:zlib"), j = cacheValida(JSON.parse(gunzipSync(Buffer.from(await r.arrayBuffer())).toString("utf8"))); if (!j) throw new Error("caché con formato raro"); return j; };
// #752 · 🧯 un fallo de GitHub (503, corte, archivo a medias…) NO es «no hay copia»: se reintenta y, si sigue, se devuelve null y quien pregunta para o usa la copia de
//   seguridad. Antes devolvía una copia vacía: la ronda empezaba de cero con 10 criptos y lo guardaba encima de las 179 buenas.
export async function leeCache(log = () => {}) { let err = ""; for (let i = 0; i < 4; i++) { try { const r = await deps.fetch(`https://raw.githubusercontent.com/${deps.repo()}/${CACHE_RAMA}/${CACHE_ARCH}?t=${Date.now()}`, { signal: AbortSignal.timeout(90000) });
      if (r.status === 404) { if ((await ramaExiste(CACHE_RAMA, { f: deps.fetch, repo: deps.repo() })) === false) return { v: 1, c: {} }; throw new Error("404 falso"); } if (!r.ok) throw new Error("HTTP " + r.status); return await abreCache(r); }
    catch (e) { err = String(e.message).slice(0, 60); await deps.espera(4000 * (i + 1)); } }
  log(`  Copia de precios no disponible (${err}): no empiezo de cero`); return null; }
// con muchas criptos en Hyperliquid y muy pocas en la copia (o sin poder leerla), se recupera la copia de seguridad diaria más reciente que esté bien
export async function cacheSana(U0, log = () => {}) { const CA = await leeCache(log), bastan = (j) => U0.filter((c) => j.c[c]).length >= MIN_COPIA * U0.length; if (CA && (U0.length < UNIVERSO_GRANDE || bastan(CA))) return CA;   /* #757 · con un 60 % se daba por buena una copia a la que le faltaban 51 criptos */
  const S = await copiaPrecios({ f: deps.fetch, repo: deps.repo(), rama: CACHE_RAMA, arch: CACHE_ARCH, abre: abreCache, vale: bastan, log }); if (S) { for (const [c, e] of Object.entries((CA && CA.c) || {})) if (!S.c[c] || +e.t0 + e.k.length * H > +S.c[c].t0 + S.c[c].k.length * H && +e.t0 <= +S.c[c].t0 + 48 * H) S.c[c] = e; return S; }
  if (!CA) throw new Error("no puedo leer la copia de precios (fallo de GitHub): paro sin tocar nada"); return CA; }
const instOkx = (c) => (c === "kPEPE" ? "PEPE" : c === "kBONK" ? "BONK" : c === "kSHIB" ? "SHIB" : c) + "-USDT-SWAP";
async function velasOkx(c, desde, k) { let after = "", esp429 = 0; for (let p = 0, pMax = +process.env.ESTUDIO_PAG > 0 ? +process.env.ESTUDIO_PAG : paginasVelas(desde); p < pMax; p++) {   /* #603 · las páginas que hagan falta para TODO el periodo (antes, 200 fijas = 833 días: los 3 años salían con hueco) */ const r = await deps.fetch(`https://www.okx.com/api/v5/market/history-candles?instId=${instOkx(c)}&bar=1H&limit=100${after ? "&after=" + after : ""}`, { signal: AbortSignal.timeout(20000) }); if (r.status === 429) { if (++esp429 > 20) break; await deps.espera(3000); p--; continue; }   /* v1.0 · G5-1.5 · como mucho 20 esperas (antes, sin fin) */ const j = await r.json(), d = (j && j.data) || []; if (!d.length) break; const xk = escalaK(c); for (const y of d) k.set(+y[0], [+y[4] * xk, (+y[6] || 0) / xk, +y[2] * xk, +y[3] * xk, +y[1] * xk]);   /* v1.0 · G6-I5 · kPEPE/kBONK/kSHIB son 1000 monedas: precio ×1000 y volumen ÷1000 (antes, precios 1000 veces más bajos que en Hyperliquid) */   /* v1.0 · G5-1.5 · volumen en MONEDAS (volCcy), igual que el de Hyperliquid (antes, en dólares) */ after = Math.min(...d.map((y) => +y[0])); if (after < desde) break; await deps.espera(110); } }
async function velasHl(c, desde, fin, k) { for (let t = desde; t < fin; t += 4000 * H) { const r = await post({ type: "candleSnapshot", req: { coin: c, interval: "1h", startTime: t, endTime: Math.min(fin, t + 4000 * H) } }); for (const x of r || []) k.set(+x.t, [+x.c, +x.v || 0, +x.h, +x.l, +x.o]); await deps.espera(250); } }
// #603 · 📜 la historia de 3 años fallaba con «BTC tiene huecos»: OKX da 100 velas por página (200 páginas = 833 días) y Hyperliquid 500 datos de
//   financiación por petición (40 = 833 días). Con 1.100 días faltaban el principio de las velas y el final de la financiación. Ahora se piden las que hagan falta.
export const paginasVelas = (desde, ahora = Date.now()) => Math.max(200, Math.ceil((ahora - desde) / H / 100) + 10);
export const paginasFin = (desde, fin) => Math.max(40, Math.ceil((fin - desde) / H / 500) + 10);
export async function financiacion(c, desde, fin, f) { let t = desde; for (let g = 0, gMax = paginasFin(desde, fin); g < gMax && t < fin; g++) { const r = await post({ type: "fundingHistory", coin: c, startTime: t }); if (!r || !r.length) break; for (const x of r) f.set(Math.floor(+x.time / H) * H, +x.fundingRate); const last = +r[r.length - 1].time; if (last <= t) break; t = last + 1; await deps.espera(250); } }
export async function datos(log) {
  const [meta, ctxs] = await post({ type: "metaAndAssetCtxs" });
  const U0 = universo(meta, ctxs), elegibles = process.env.ESTUDIO === "1" ? ((meta && meta.universe) || []).filter((u, i) => u && !u.isDelisted && +((ctxs || [])[i] || {}).dayNtlVlm >= VOL_MIN).length : undefined,   /* #596 · el estudio dice cuántas hay en total */ fin = Math.floor(Date.now() / H) * H, ini = fin - diasLab() * 864e5,   /* #573 · 2B: el walk-forward pide menos historia (para empezar donde empieza la caché) */ D = {}, CA = process.env.ESTUDIO === "1" ? { v: 1, c: {} } : await cacheSana(U0, log)   /* #592 · el estudio (estudio.mjs) descarga todo desde cero y NO toca la caché del laboratorio */, nueva = { v: 1, t: new Date(fin).toISOString(), c: {} };
  const U = [], T_DESC0 = Date.now(); let nuevas = 0, esperan = 0;
  for (const c of U0) {
    let e = CA.c[c]; let k, f, s;
    // #634 · si la copia se pidió para una ventana más corta (p. ej. 540 días y ahora son 1.100), se baja entera otra vez (dentro del límite de nuevas
    //   por ronda); mientras espera su turno se usa lo que hay (entra como cripto de historia corta si LAB_PARCIALES)
    if (e && (e.p != null ? +e.p > ini + 48 * H : +e.t0 > ini + 48 * H) && (c === "BTC" || nuevas < (process.env.ESTUDIO === "1" ? Infinity : NUEVAS_MAX))) { e = null; }
    if (e) {   // ya en la caché: solo lo nuevo (y las últimas REFRESCO_H horas otra vez)
      ({ k, f } = desdeCache(e)); s = e.s; for (const t of [...k.keys()]) if (t < ini) k.delete(t); for (const t of [...f.keys()]) if (t < ini) f.delete(t);
      const ultK = k.size ? Math.max(...k.keys()) : ini, ultF = f.size ? Math.max(...f.keys()) : ini, dk = Math.max(ini, ultK - REFRESCO_H * H), df = Math.max(ini, ultF - REFRESCO_H * H);
      try { if (ultK >= fin - H && ultF >= fin - H) { /* #573 · 2B: la caché ya cubre hasta «fin» (walk-forward con el reloj atrás): nada que descargar */ } else { if (s === "okx") await velasOkx(c, dk, k); else await velasHl(c, dk, fin, k); await financiacion(c, df, fin, f); } } catch (er) { nueva.c[c] = e; log(`  ${c}: no se ha podido actualizar (${String(er.message).slice(0, 40)}), fuera esta ronda`); continue; }
    } else {
      if (c !== "BTC" && (nuevas >= (process.env.ESTUDIO === "1" ? Infinity : NUEVAS_MAX) || (process.env.ESTUDIO !== "1" && Date.now() - T_DESC0 > NUEVAS_MIN * 60e3))) { esperan++; continue; } nuevas++;   /* #694 · además, como mucho NUEVAS_MIN minutos bajando historiales: la ronda no se pasa de tiempo y guarda lo bajado */
      // v360 · Hyperliquid solo da las últimas 5.000 velas (~208 días): la historia larga de precios sale de OKX (mismo contrato perpetuo
      // contra USDT, precios casi idénticos) y la financiación, de Hyperliquid. Si OKX no la tiene, se usan las velas de Hyperliquid.
      k = new Map(); f = new Map(); s = "okx";
      try { await velasOkx(c, ini, k); } catch (er) {}
      if (k.size < 24 * 300) k.clear();   // v1.0 · G6-I5 · si OKX no da bastante, se usa SOLO Hyperliquid (no se mezclan las dos fuentes)
      try { if (k.size < 24 * 300) { s = "hl"; await velasHl(c, ini, fin, k); } await financiacion(c, ini, fin, f); } catch (er) { log(`  ${c}: no se ha podido descargar (${String(er.message).slice(0, 40)}), fuera esta ronda`); continue; }
    }
    for (const t of [...k.keys()]) if (t >= fin) k.delete(t);   // la vela de la hora en curso aún no ha cerrado
    for (const t of [...f.keys()]) if (t >= fin) f.delete(t);   /* #573 · 2B: tampoco financiación de después de «fin» */
    D[c] = { k, f }; U.push(c); nueva.c[c] = aCache(s, k, f, ini, fin); log(`  ${c}: ${k.size} velas de 1 h · ${f.size} horas de financiación`);
  }
  for (const [c, e] of Object.entries(CA.c)) if (!nueva.c[c] && Date.now() - (+e.t0 + e.k.length * H) < 30 * 864e5) nueva.c[c] = e;   // las que hoy no entran (poco volumen) se guardan 30 días por si vuelven
  if (esperan) log(`  ${esperan} criptos más esperan su turno para descargarse (como mucho ${NUEVAS_MAX} nuevas por ronda)`);
  if (!D.BTC) throw new Error("BTC no tiene datos: paro el examen");
  const T = []; for (let t = ini; t < fin; t += H) T.push(t);
  // v467 · BTC también pasa los controles: es la referencia de muchas señales, así que si NO tiene datos fiables se PARA el examen entero
  validaBTC(T, D);
  const PARC = process.env.LAB_PARCIALES === "1", I0 = {};
  for (const c of [...U]) { let s0 = 0; if (D[c].k.size < T.length * 0.8) { s0 = T.findIndex((t) => { const x = D[c].k.get(t); return x && x[0] > 0; });
      if (!PARC || c === "BTC" || s0 < 0 || T.length - s0 < PARC_DIAS * 24 || D[c].k.size < (T.length - s0) * 0.95) { U.splice(U.indexOf(c), 1); log(`  ${c}: sin historia suficiente, fuera`); continue; } }
    I0[c] = s0; }
  // #773 · 🐛 una cripto que salió a cotizar (o empezó a tener financiación) DESPUÉS del principio de la ventana no tiene «huecos»: empieza más tarde. Antes, si tenía ≥ 80 % de
  //   las velas, sus primeros meses vacíos contaban como un hueco y se tiraba ENTERA (29 criptos: WIF, JUP, XLM, HBAR, ICP…). Ahora se examina desde su primer día sano.
  if (PARC) for (const c of U) { if (c === "BTC") continue; const q = huecos(T, D[c], I0[c] || 0); if (!(q.velas > huecoMax() || q.fund > huecoMax() || q.sinFund)) continue; const s1 = principioSano(T, D[c], I0[c] || 0); if (s1 > (I0[c] || 0) && T.length - s1 >= PARC_DIAS * 24) I0[c] = s1; }
  { const np = Object.values(I0).filter((x) => x > 0).length; if (np) log(`  📜 ${np} criptos con historia más corta que la ventana: se examinan solo desde su principio`); }
  // v466 · 🕳️ HUECOS: dentro del periodo que se examina (desde la hora EVAL0) no puede faltar más de HUECO_MAX (24) h seguidas de velas ni de financiación,
  //   ni puede empezar sin financiación conocida. Si falta, la cripto queda FUERA (no se rellena con precios planos ni con financiación inventada).
  for (const c of [...U]) { const q = huecos(T, D[c], I0[c] || 0); if (q.velas > huecoMax() || q.fund > huecoMax() || q.sinFund) { U.splice(U.indexOf(c), 1); log(`  ${c}: datos con huecos (${q.sinFund ? "sin financiación al principio" : `${Math.max(q.velas, q.fund)} h seguidas sin datos`}), fuera`); } }
  const out = {}; for (const c of U) { const C = new Float64Array(T.length), F = new Float64Array(T.length), V = new Float64Array(T.length), Hi = new Float64Array(T.length), Lo = new Float64Array(T.length), O = new Float64Array(T.length); let last = NaN, lastF = 0; T.forEach((t, i) => { const x = D[c].k.get(t); if (x && x[0] > 0) { O[i] = x[4] > 0 ? x[4] : last; last = x[0]; V[i] = x[1]; Hi[i] = x[2]; Lo[i] = x[3]; } else { Hi[i] = Lo[i] = O[i] = last; } C[i] = last; const f = D[c].f.get(t); if (f != null && Number.isFinite(f)) lastF = f; F[i] = lastF; }); out[c] = { C, F, V, Hi, Lo, O, ...(I0[c] > 0 ? { i0: I0[c] } : {}) }; }   // v467 · O = apertura REAL de cada vela   // v465 · huecos cortos (≤ 24 h): la última financiación conocida; nunca un dato del futuro
  const resumen = { total: U0.length, dentro: U.length, esperan, sinHistoria: U0.filter((c) => !U.includes(c)).length - esperan };   /* #696 · para la app: cuántas tiene Hyperliquid y cuántas faltan por bajar */
  return { T, M: out, U, cache: nueva, resumen, ...(elegibles != null ? { elegibles } : {}) };
}

// Simulación de cartera: plazas iguales; cada operación [i0, coin, dir, i1] ocupa una plaza de i0 a i1 (horas). Se paga comisión+deslizamiento al
// entrar y al salir, y cada hora la financiación (dir=+1 comprado paga si la tasa es positiva; dir=-1 corto la cobra).
// v465 · al saltar un stop a mercado se vende PEOR que el precio del stop: 0,3 % de deslizamiento (antes 0,1 %)
export const STOP_SLIP = 0.003, STOP_TOPE = 0.10;   /* #578 · el tope de precio del stop real (hl-real.mjs: ordenStop, ±10 %) */
// v2.0 · #563 · 🛟 STOP DE EMERGENCIA TAMBIÉN EN EL LABORATORIO (2.ª auditoría, punto 8): el bot real pone a TODA posición sin stop uno al 25 %
//   (hl-real.mjs → STOP_EMERG). Antes el laboratorio dejaba correr esas pérdidas y podía contar como ganadora una operación que el bot real
//   habría cerrado perdiendo un 25 %. Ahora las dos cuentas son iguales.
export const STOP_EMERG_LAB = 0.25;
export const stopReal = (s) => (+s > 0 ? +s : STOP_EMERG_LAB);
export const EVAL0 = 220, HUECO_MAX = 6;
export const huecoMax = () => (process.env.ESTUDIO === "1" ? +process.env.ESTUDIO_HUECO || 72 : HUECO_MAX);   /* #595 · solo el ESTUDIO (3 años) admite huecos de hasta 72 h en la historia antigua; el laboratorio sigue con 6 h */   /* #578 · auditoría #577 (hallazgo 14): antes 24 h; un hueco largo relleno con precio plano podía esconder una caída y un stop */
export function validaBTC(T, D) { if (!D.BTC || D.BTC.k.size < T.length * 0.8) throw new Error("BTC no tiene historia suficiente: paro el examen");
  const q = huecos(T, D.BTC); if (q.velas > huecoMax() || q.fund > huecoMax() || q.sinFund) throw new Error("BTC tiene huecos en los datos: paro el examen"); }
// v466 · cuenta, dentro del periodo examinado, el mayor hueco seguido de velas y de financiación, y si la financiación empieza tarde
export function huecos(T, d, s0 = 0) { let hv = 0, hf = 0, mv = 0, mf = 0, vistoF = false, sinFund = false; const viejo = T.length - 540 * 24;   /* #634 · s0: principio de una cripto de historia corta; la parte vieja (> 540 días) admite huecos de hasta HUECO_VIEJO h */
  for (let i = s0; i < T.length; i++) { const t = T[i], x = d.k.get(t), f = d.f.get(t);
    if (f != null && Number.isFinite(f)) { vistoF = true; hf = 0; } else hf++;
    if (x && x[0] > 0) hv = 0; else hv++;
    if (i >= s0 + EVAL0) { if (!vistoF) sinFund = true; const k = i < viejo ? huecoMax() / Math.max(1, HUECO_VIEJO) : 1; mv = Math.max(mv, hv * k); mf = Math.max(mf, hf * k); } }
  return { velas: mv, fund: mf, sinFund }; }
// #773 · primera hora a partir de la cual ya no hay ningún hueco largo de velas ni de financiación (con la misma vara que «huecos»). Si el hueco llega hasta hoy, no hay ninguna
export function principioSano(T, d, s0 = 0) { let hv = 0, hf = 0, ult = s0 - 1; const viejo = T.length - 540 * 24; for (let i = s0; i < T.length; i++) { const x = d.k.get(T[i]), f = d.f.get(T[i]), k = i < viejo ? huecoMax() / Math.max(1, HUECO_VIEJO) : 1; hf = f != null && Number.isFinite(f) ? 0 : hf + 1; hv = x && x[0] > 0 ? 0 : hv + 1; if (hv * k > huecoMax() || hf * k > huecoMax()) ult = i; } return ult + 1; }
// v466 · 🧨 SALIDA POR STOP REALISTA: si la hora ya EMPIEZA pasada del stop (hueco), se sale al precio de apertura, no al del stop; y el deslizamiento
//   es al menos un 0,3 % y crece con lo que la vela atraviesa el stop (una cuarta parte del recorrido). Nunca mejor que el stop ni peor que el extremo de la vela.
//   Devuelve la rentabilidad de la operación (sin costes ni financiación) o null si el stop no salta en esa hora.
export function salidaStop(d, i, p0, dir, sl, cm = 1) {   /* #568 · cm: con costes dobles, también el deslizamiento del stop se dobla */ const stopPx = dir > 0 ? p0 * (1 - sl) : p0 * (1 + sl), ext = (dir > 0 ? d.Lo && d.Lo[i] : d.Hi && d.Hi[i]) ?? d.C[i];   /* v2.0 · #563 · sin mínimos/máximos, el cierre */
  if (!(ext > 0) || (dir > 0 ? ext > stopPx : ext < stopPx)) return null;
  const ab = d.O && d.O[i] > 0 ? d.O[i] : d.C[i - 1] > 0 ? d.C[i - 1] : stopPx,   // v467 · apertura REAL de la vela (si falta, el cierre anterior)
    base = dir > 0 ? Math.min(stopPx, ab) : Math.max(stopPx, ab), slip = Math.max(STOP_SLIP * cm, 0.25 * cm * Math.abs(ext - base) / base);
  let px = dir > 0 ? base * (1 - slip) : base * (1 + slip); px = dir > 0 ? Math.max(px, ext) : Math.min(px, ext);
  let r = Math.min(dir * (px / p0 - 1), -sl - STOP_SLIP * cm);   // nunca mejor que la regla anterior (stop − 0,3 %)
  // #578 · auditoría #577 (hallazgo 3): el stop real es «a mercado» con un tope del 10 % (STOP_TOPE). Si el precio SALTA más allá de ese tope, la orden
  //   no se llena y la posición sigue abierta hasta que el bot la cierra en su siguiente ronda (≈ al cierre de esta vela). Se toma el PEOR de los dos.
  if (dir > 0 ? ab < stopPx * (1 - STOP_TOPE) : ab > stopPx * (1 + STOP_TOPE)) { const c = d.C[i] > 0 ? d.C[i] : ab; r = Math.min(r, dir * (c / p0 - 1) - STOP_SLIP * cm); }
  return r; }
// v465 · 📉 CAÍDA MÁXIMA HORA A HORA: la cuenta se valora cada hora con las posiciones abiertas a precio de mercado (más financiación y comisión de
//   entrada), no solo al cerrar operaciones. Así una posición que cae un 30 % y se recupera SÍ cuenta como caída. Mismas reglas que cartera().
// #774 · 🎟️ QUIÉN ENTRA cuando a la misma hora hay más señales que huecos: la cripto con más dinero movido en los 7 días ANTERIORES a esa señal (sí del usuario, 27/12/2026).
//   Antes mandaba el orden de la lista, que va por el volumen de HOY: al probar 2024 daba preferencia a las que luego se hicieron grandes, y eso entonces no se sabía. El bot real usa esta misma regla.
const VOLAC = new WeakMap();
export function volSemana(d, i) { if (!d || !d.V || !d.C) return 0; let a = VOLAC.get(d.V); if (!a) { const n = d.V.length; a = new Float64Array(n + 1); for (let k = 0; k < n; k++) { const x = d.V[k] * d.C[k]; a[k + 1] = a[k] + (x > 0 && Number.isFinite(x) ? x : 0); } VOLAC.set(d.V, a); } const f = Math.min(i + 1, a.length - 1); return Math.max(0, a[f] - a[Math.max(0, f - 168)]); }
export const turno = (M) => (a, b) => a[0] - b[0] || (a[1] === b[1] ? 0 : volSemana(M[b[1]], b[0]) - volSemana(M[a[1]], a[0]));
export function caidaHoraria(ops, M, i0, i1, plazas, sl = 0, cm = 1, esc = 1) {   /* #643 · esc: parte del tamaño normal (0,5 = media posición) */
  const ev = ops.filter((o) => o[0] >= i0 && o[0] < i1).sort(turno(M)); let k = 0, eq = 1, pico = 1, dd = 0, ocup = 0; const ab = [];
  const fin = Math.min(i1, ...[...new Set(ev.map((o) => o[1]))].map((c) => M[c].C.length - 1)), finOps = ev.reduce((a, o) => Math.max(a, o[3]), i1);
  for (let h = i0; h <= Math.min(fin, finOps, i1 - 1); h++) {   // v1.0 · G6-I5 · nunca mira más allá de i1 (antes, una posición abierta antes del corte seguía mirando los días del examen oculto)
    for (let j = ab.length - 1; j >= 0; j--) { const a = ab[j], d = M[a.c];
      if (!a.cerr && h > a.i) { if (h >= a.i + 2) a.fund += a.dir * (d.F[h] || 0); let r = null;   /* #578 · financiación con su hora real (ver cartera) */
        if (a.x) { if (h >= a.f && a.f === a.f0) { r = a.dir * (a.x.px / a.p0 - 1) - (a.x.st ? STOP_SLIP * (cm - 1) : 0); if (!a.x.st && h + 1 <= i1 - 1) a.fund += a.dir * (d.F[h + 1] || 0); } else if (a.f !== a.f0) { r = salidaStop(d, h, a.p0, a.dir, STOP_EMERG_LAB, cm); if (r == null && h >= a.f) r = a.dir * (d.C[h] / a.p0 - 1); } } else if (a.sl > 0) r = salidaStop(d, h, a.p0, a.dir, a.sl, cm);
        if (r == null && h >= a.f) { r = a.dir * (d.C[h] / a.p0 - 1); if (h + 1 <= i1 - 1) a.fund += a.dir * (d.F[h + 1] || 0); }
        if (r != null) { r -= a.fund + 2 * COST * cm * COSTE_X; eq = Math.max(0, eq + (r * a.e * esc * a.w * a.tm) / plazas); a.cerr = 1; } }   /* #619 · la cuenta no baja de 0 */
      if (h >= a.f) { ocup = Math.max(0, ocup - a.w); ab.splice(j, 1); } }   // como en cartera(): una posición cerrada por stop ocupa su plaza hasta su hora de fin
    while (k < ev.length && ev[k][0] <= h) { const o = ev[k++]; if (o[0] !== h) continue; const d = M[o[1]], p0 = d.C[o[0]]; if (!(p0 > 0)) continue; const w = +o[5] > 0 ? +o[5] : 1; if (ocup + w <= plazas + 1e-9 && eq > 0 && !ab.some((a) => a.c === o[1])) { ab.push({ c: o[1], dir: o[2], i: o[0], f: Math.min(o[3], i1 - 1, d.C.length - 1), p0, e: eq, fund: 0, sl: stopReal(o[4] != null ? o[4] : sl), w, x: o[6], f0: o[3], tm: o[6] && o[6].w >= 0 ? o[6].w : 1 }); ocup += w; } }
    let v = eq; for (const a of ab) { if (a.cerr) continue; const d = M[a.c]; v += ((a.dir * (d.C[h] / a.p0 - 1) - a.fund - COST * cm * COSTE_X) * a.e * esc * a.w * a.tm) / plazas; }
    v = Math.max(0, v); pico = Math.max(pico, v); dd = Math.max(dd, 1 - v / pico); }
  return dd;
}
export const PF_MAX = 5;
// v2.0 · #563 · t de los resultados DIARIOS de la cartera (los días sin operaciones cuentan como 0)
export function tDias(vals, nb) { let sB = 0, qB = 0; for (const v of vals) { sB += v; qB += v * v; } const mu = sB / nb, sd = nb > 1 ? Math.sqrt(Math.max(0, (qB - nb * mu * mu) / (nb - 1))) : 0; return sd > 0 ? (mu / sd) * Math.sqrt(nb) : 0; }
export function cartera(ops, M, i0, i1, plazas, sl = 0, cm = 1, opt = null) {   /* #570 · opt.detalle: además, la serie diaria de la cartera y cada operación (solo para medir; no cambia nada) */   /* v453 · cm: multiplicador de costes (2 = comisiones y deslizamiento al doble) */
  const ev = ops.filter((o) => o[0] >= i0 && o[0] < i1).sort(turno(M)), ES = opt && +opt.esc > 0 ? +opt.esc : 1;   /* #643 · opt.esc: tamaño de cada posición (1 = normal) */
  let eq = 1, pico = 1, dd = 0, n = 0, gan = 0, per = 0, libres = plazas; const abiertas = [], rs = [], TR = opt && opt.detalle ? [] : null, EQIN = new Map(), FINR = new Map();
  const pesoDe = (o) => (+o[5] > 0 ? +o[5] : 1);
  const cierra = (o) => { const d = M[o[1]], p0 = d.C[o[0]]; let fin = Math.min(o[3], i1 - 1, d.C.length - 1), r = null, porS = false;   /* v1.0 · G5-1.3 · nunca más allá del final del tramo (antes, una abierta antes del corte veía hasta 7 días del examen oculto) */ if (!(p0 > 0)) return 0; const so = stopReal(o[4] != null ? o[4] : sl);   /* v1.0 · #496 · 👥 en un EQUIPO cada operación lleva el stop de su método (o[4]) */ if (o[6]) { if (fin === o[3]) { r = o[2] * (o[6].px / p0 - 1) - (o[6].st ? STOP_SLIP * (cm - 1) : 0); porS = !!o[6].st; } else for (let i = o[0] + 1; i <= fin; i++) { const z = salidaStop(d, i, p0, o[2], STOP_EMERG_LAB, cm); if (z != null) { r = z; fin = i; porS = true; break; } } }   /* #731 · la salida ya viene decidida como en el bot (px); si el tramo se corta antes, solo la emergencia */ else if (so > 0) for (let i = o[0] + 1; i <= fin; i++) { const z = salidaStop(d, i, p0, o[2], so, cm); if (z != null) { r = z; fin = i; porS = true; break; } } FINR.set(o, fin);   /* #619 · apuntado aparte (antes se escribía DENTRO de la operación, que otras pruebas reutilizan) */   /* #568 · el día REAL en que cierra (antes, el previsto) */ if (r == null) { const p1 = d.C[fin]; if (!(p1 > 0)) return 0; r = o[2] * (p1 / p0 - 1); } const ultF = Math.min(porS ? fin : fin + 1, i1 - 1, d.F.length - 1);
    // #578 · auditoría #577 (hallazgo 15): la financiación se paga al EMPEZAR cada hora (la fila F[j] es el pago de la hora T[j]). Se entra al cierre de la
    //   vela o[0] (justo después del pago de T[o[0]+1]), así que el primer pago es el de T[o[0]+2]; al cerrar por tiempo (cierre de la vela fin) se paga
    //   también el de T[fin+1], y si salta el stop durante la vela fin, hasta el de T[fin]. Antes se contaba F[o[0]]…F[fin−1]: cobraba un pago que ya
    //   había pasado (justo el que usa H2 para elegir) y se dejaba el último. Nunca más allá del final del tramo.
    for (let i = o[0] + 2; i <= ultF; i++) r -= o[2] * d.F[i]; return (r - 2 * COST * cm * COSTE_X) * ES * (o[6] && o[6].w >= 0 ? o[6].w : 1); };   /* #734 · w: parte del tamaño normal; la plaza se ocupa entera, como en el bot */
  // v2.0 · #563 · 📅 t POR DÍAS (2.ª auditoría, puntos 4 y 5): las operaciones que cierran el mismo día se suman en un solo resultado de cartera.
  //   Antes, 10 criptos que caían juntas contaban como 10 pruebas independientes y la t salía inflada (por eso aprobaban métodos con datos al azar).
  const bl = new Map(), anota = (o, r) => { const b = Math.floor((Math.min(FINR.has(o) ? FINR.get(o) : o[3], i1 - 1) - i0) / 24), e = eq0(o) / Math.max(1e-9, eq), w = pesoDe(o); bl.set(b, (bl.get(b) || 0) + ((r * w) / plazas) * e); if (TR) TR.push([o[0], o[1], o[2], r * w, FINR.has(o) ? FINR.get(o) : Math.min(o[3], i1 - 1)]); };   /* #568/#658 · día real de cierre y peso por el capital y tamaño de la posición */
  for (const o of ev) {
    for (let j = abiertas.length - 1; j >= 0; j--) if (abiertas[j][3] <= o[0]) { const w = pesoDe(abiertas[j]), r = cierra(abiertas[j]), rw = r * w; rs.push(rw); anota(abiertas[j], r); eq = Math.max(0, eq + (rw / plazas) * eq0(abiertas[j])); rw > 0 ? (gan += rw) : (per -= rw); n++; abiertas.splice(j, 1); libres += w; pico = Math.max(pico, eq); dd = Math.max(dd, 1 - eq / pico); }
    const wo = pesoDe(o);
    if (libres + 1e-9 >= wo && eq > 0 && !abiertas.some((a) => a[1] === o[1])) { EQIN.set(o, eq); abiertas.push(o); libres -= wo; }   /* #619 · sin dinero (cuenta a 0) no se abre nada */
  }
  for (const a of abiertas) { const w = pesoDe(a), r = cierra(a), rw = r * w; rs.push(rw); anota(a, r); eq = Math.max(0, eq + (rw / plazas) * eq0(a)); rw > 0 ? (gan += rw) : (per -= rw); n++; pico = Math.max(pico, eq); dd = Math.max(dd, 1 - eq / pico); }   // v465 · también al liquidar lo que queda
  function eq0(o) { return EQIN.has(o) ? EQIN.get(o) : 1; }
  const dias = (i1 - i0) / 24, mu = rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : 0, sd = rs.length > 1 ? Math.sqrt(rs.reduce((a, b) => a + (b - mu) ** 2, 0) / (rs.length - 1)) : 0;
  /* v453 · Sharpe anual aproximado por operaciones (rentabilidad media / variabilidad, escalado a las operaciones de un año) */
  const tOp = rs.length > 1 && sd > 0 ? (mu / sd) * Math.sqrt(rs.length) : 0, tD = tDias([...bl.values()], Math.max(1, Math.ceil((i1 - i0) / 24)));
  const RES = { ret: eq - 1, dd, n, tOp: +tOp.toFixed(3), tD: +tD.toFixed(3), t: rs.length > 1 && sd > 0 ? +Math.min(tOp, tD).toFixed(3) : 0,   /* #563 · la MÁS baja de las dos */   /* v1.0 · R6-5 · t de las operaciones: cuánto se aleja su media de 0 frente a lo que da el azar */ opsDia: n / dias, pf: per > 0 ? Math.min(PF_MAX, gan / per) : gan > 0 ? PF_MAX : 0,   /* v1.0 · G5-1.3 · con tope: 2 operaciones con una pérdida mínima no pueden sacar una nota disparatada */ sh: sd > 0 && dias > 0 ? +((mu / sd) * Math.sqrt((n * 365) / dias)).toFixed(2) : 0 };
  if (TR) { const nb = Math.max(1, Math.ceil((i1 - i0) / 24)), dd2 = new Float64Array(nb); for (const [b, v] of bl) if (b >= 0 && b < nb) dd2[b] += v; RES.dias = dd2; RES.trades = TR; }
  return RES;
}

const ret = (C, i, L) => C[i - L] > 0 ? C[i] / C[i - L] - 1 : null;
const media = (C, i, n) => { let s = 0; for (let k = i - n + 1; k <= i; k++) s += C[k]; return s / n; };
// FAMILIAS (todas generan operaciones a partir de datos CERRADOS en la hora i; entran al cierre de i)
function familias() {
  const F = [];
  // 1) momento en las dos direcciones: cada hora, la que más se ha movido en L horas; a favor si el régimen de BTC acompaña; mantiene Hh
  for (const L of [6, 12, 24]) for (const Hh of [3, 6, 12]) for (const min of [0.02, 0.04, 0.06]) for (const lado of ["ambos", "largo", "corto"]) for (const fil of [0, 1])
    F.push({ fam: "momento", p: { L, Hh, min, lado, fil }, gen: ({ T, M, U }) => { const o = [], B = M.BTC.C; for (let i = 220; i < T.length - 1; i++) { const up = B[i] > media(B, i, 50); let best = null; for (const c of U) { const r = ret(M[c].C, i, L); if (r == null) continue; if (!best || Math.abs(r) > Math.abs(best.r)) best = { c, r }; } if (!best || Math.abs(best.r) < min) continue; const dir = best.r > 0 ? 1 : -1; if (lado === "largo" && dir < 0 || lado === "corto" && dir > 0) continue; if (fil && (dir > 0) !== up) continue; const f8 = M[best.c].F.slice(i - 8, i).reduce((a, b) => a + b, 0) / 8; if (dir > 0 && f8 > 0.00005 || dir < 0 && f8 < -0.00005) continue; o.push([i, best.c, dir, i + Hh]); } return o; } });
  // 2) vuelta a la media: va CONTRA el movimiento más fuerte de L horas (las subidas/caídas exageradas se corrigen); mantiene Hh
  for (const L of [3, 6, 12, 24]) for (const Hh of [2, 4, 8]) for (const min of [0.03, 0.05, 0.08]) for (const fil of [0, 1])
    F.push({ fam: "vuelta", p: { L, Hh, min, fil }, gen: ({ T, M, U }) => { const o = [], B = M.BTC.C; for (let i = 220; i < T.length - 1; i++) { const up = B[i] > media(B, i, 200); let best = null; for (const c of U) { const r = ret(M[c].C, i, L); if (r == null) continue; if (!best || Math.abs(r) > Math.abs(best.r)) best = { c, r }; } if (!best || Math.abs(best.r) < min) continue; const dir = best.r > 0 ? -1 : 1; if (fil && (dir > 0) !== up) continue; o.push([i, best.c, dir, i + Hh]); } return o; } });
  // 3) ruptura de canal en cada cripto, en las dos direcciones (máximo/mínimo de N horas), sale a las Hh horas
  for (const N of [24, 48, 96]) for (const Hh of [6, 12, 24]) for (const fil of [0, 1])
    F.push({ fam: "ruptura", p: { N, Hh, fil }, gen: ({ T, M, U }) => { const o = [], B = M.BTC.C; for (const c of U) { const C = M[c].C; let ult = -1e9; for (let i = 220; i < T.length - 1; i++) { if (i - ult < Hh) continue; let hi = -1e18, lo = 1e18; for (let k = i - N; k < i; k++) { hi = Math.max(hi, C[k]); lo = Math.min(lo, C[k]); } let dir = C[i] > hi ? 1 : C[i] < lo ? -1 : 0; if (!dir) continue; if (fil && (dir > 0) !== (B[i] > media(B, i, 200))) continue; o.push([i, c, dir, i + Hh]); ult = i; } } return o; } });
  // 4) largo-corto neutral: cada R horas compra las k que más suben en L horas y vende en corto las k que más bajan (o al revés: «contra»)
  for (const L of [6, 24, 72]) for (const R of [4, 8, 24]) for (const k of [2, 3]) for (const sen of ["a favor", "contra"])
    F.push({ fam: "neutral", p: { L, R, k, sen }, plazas: 2 * k, gen: ({ T, M, U }) => { const o = []; for (let i = 220; i < T.length - 1; i += R) { const r = U.map((c) => ({ c, r: ret(M[c].C, i, L) })).filter((x) => x.r != null).sort((a, b) => b.r - a.r); if (r.length < 2 * k) continue; const s = sen === "a favor" ? 1 : -1; for (const x of r.slice(0, k)) o.push([i, x.c, s, i + R]); for (const x of r.slice(-k)) o.push([i, x.c, -s, i + R]); } return o; } });
  // 5) cobrar la financiación: cada 8 h, corto en las k con la tasa más alta (los alcistas pagan) y largo en las k con la más negativa
  for (const k of [1, 2, 3]) for (const R of [8, 24]) for (const umbral of [0.00002, 0.00005, 0.0001])
    F.push({ fam: "financiación", p: { k, R, umbral }, plazas: 2 * k, gen: ({ T, M, U }) => { const o = []; for (let i = 220; i < T.length - 1; i += R) { const f = U.map((c) => ({ c, f: M[c].F.slice(i - 8, i).reduce((a, b) => a + b, 0) / 8 })).sort((a, b) => b.f - a.f); for (const x of f.slice(0, k)) if (x.f > umbral) o.push([i, x.c, -1, i + R]); for (const x of f.slice(-k)) if (x.f < -umbral) o.push([i, x.c, 1, i + R]); } return o; } });
  return F;
}

export async function caza(log = console.log) {
  log("Descargando velas de 1 h y financiación de Hyperliquid (últimos 540 días)…");
  const D = await datos(log), n = D.T.length, corte = Math.floor(n * 0.6), F = familias(), R = [];
  log(`Datos: ${D.U.length} criptos · ${Math.round(n / 24)} días · entreno hasta el ${new Date(D.T[corte]).toISOString().slice(0, 10)} · ${F.length} variantes`);
  for (const f of F) { let ops; try { ops = f.gen(D); } catch (e) { continue; } const pl = f.plazas || 4; const a = cartera(ops, D.M, 220, corte, pl), b = cartera(ops, D.M, corte, n - 1, pl), t = cartera(ops, D.M, 220, n - 1, pl); a.dd = Math.max(a.dd, caidaHoraria(ops, D.M, 220, corte, pl)); b.dd = Math.max(b.dd, caidaHoraria(ops, D.M, corte, n - 1, pl));   /* v466 · misma caída (hora a hora) que el laboratorio avanzado */ R.push({ fam: f.fam, p: f.p, a, b, t, okA: a.opsDia >= 3 && a.ret > 0 && a.pf >= 1.15 && a.dd < 0.3, okB: b.ret > 0 && b.pf >= 1.1 && b.dd < 0.3 }); }
  // vecinos: misma familia, parámetros que difieren en uno solo → también deben ganar en la prueba
  const k = (x) => JSON.stringify(x.p), vec = (x) => R.filter((y) => y.fam === x.fam && y !== x && Object.keys(x.p).filter((q) => x.p[q] !== y.p[q]).length === 1);
  for (const x of R) { const v = vec(x); x.vecOk = v.length ? v.filter((y) => y.b.ret > 0).length / v.length : 0; }
  const ok = R.filter((x) => x.okA && x.okB && x.vecOk >= 0.6).sort((a, b) => b.b.ret - a.b.ret);
  const P = (x) => (x * 100).toFixed(1) + " %", fila = (x) => `${x.fam} ${k(x)} · entreno ${P(x.a.ret)} (${x.a.opsDia.toFixed(1)} op/día, PF ${x.a.pf.toFixed(2)}, caída ${P(x.a.dd)}) · prueba ${P(x.b.ret)} (PF ${x.b.pf.toFixed(2)}, caída ${P(x.b.dd)}) · vecinos ${Math.round(x.vecOk * 100)} %`;
  log(`\nAPROBADAS (entreno + prueba + vecinos): ${ok.length} de ${R.length}`); ok.slice(0, 12).forEach((x) => log("  ✅ " + fila(x)));
  for (const fam of [...new Set(R.map((x) => x.fam))]) { const m = R.filter((x) => x.fam === fam && x.a.opsDia >= 3).sort((a, b) => b.a.ret - a.a.ret)[0]; if (m) log(`  mejor de «${fam}» en entreno: ${fila(m)}`); }
  return { ok, R };
}
if (process.argv[1] && process.argv[1].endsWith("caza-hl.mjs")) caza().catch((e) => { console.log("Error: " + e.message); process.exit(1); });
