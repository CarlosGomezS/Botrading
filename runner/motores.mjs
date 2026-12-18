// ============================================================================================
// #626 · 🧭 PRUEBA DE «MOTORES ESTRUCTURALES» (lo pidió el usuario el 16/12/2026; solo informe: nunca toca dinero ni el laboratorio)
// ~3 años de velas de 1 h de OKX (las criptos del laboratorio) + la FINANCIACIÓN real de cada hora de Hyperliquid. Dos ideas con base
// económica conocida (no inventadas por el laboratorio), con los parámetros y sus pocos vecinos fijados ANTES de ver resultados:
//   1) MERCADO NEUTRAL: largo en las 3 criptos más fuertes y corto en las 3 más débiles (fuerza de 7, 14 o 30 días), reequilibrio cada 24 o
//      72 h. Solo se compra/vende la DIFERENCIA (una cripto que repite no se cierra y se reabre). Peso igual o por volatilidad (ATR) inversa.
//   2) TENDENCIA LENTA (velas de 4 h y diarias, largos y cortos): ruptura Donchian 20/10 y 40/20 o cruce de medias; salida por giro de
//      tendencia (canal contrario / cruce contrario) o trailing stop por ATR, NUNCA por reloj. Plazas fijas de 1/8 de la cuenta (máx. 8).
//   3) LAS DOS JUNTAS (mitad y mitad).
// Informe: costes ×1 y ×2 (0,19 % ida y vuelta del laboratorio), caída máxima hora a hora, 6 semestres y años 2024 / 2025 / 2026,
// el resultado QUITANDO las 2 criptos que más aportaron (sesgo de supervivencia) y la financiación pagada/cobrada. Sin apalancamiento.
// Publica motores.json en la rama pública «motores» (solo porcentajes, recuentos y nombres de criptos del laboratorio, ya públicos).
// ============================================================================================
import { execSync } from "node:child_process";
import { writeFileSync, mkdirSync, rmSync, readFileSync, existsSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import path from "node:path";
const env = (k) => (process.env[k] || "").trim(), REPO = env("GITHUB_REPOSITORY") || "CarlosGomezS/Botrading", TOKEN = env("GITHUB_TOKEN"), H = 3600e3, log = (...a) => console.log(...a);
const DIAS = +env("MOTORES_DIAS") || 1160, COST = 0.0019, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const raw = async (rama, f) => { const r = await fetch(`https://raw.githubusercontent.com/${REPO}/${rama}/${f}?t=${Date.now()}`, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(f + " HTTP " + r.status); return r.json(); };
const inst = (c) => (c === "kPEPE" ? "PEPE" : c === "kBONK" ? "BONK" : c === "kSHIB" ? "SHIB" : c) + "-USDT-SWAP";
let ult = 0; const ritmo = async () => { const t = Date.now(), w = Math.max(0, ult + 110 - t); ult = t + w; if (w) await sleep(w); };
async function velas(c, desde) { const k = new Map(); let after = "";
  for (let p = 0; p < 400; p++) { await ritmo(); let j = null; for (let i = 0; i < 6; i++) { try { const r = await fetch(`https://www.okx.com/api/v5/market/history-candles?instId=${inst(c)}&bar=1H&limit=100${after ? "&after=" + after : ""}`, { signal: AbortSignal.timeout(20000) }); if (r.ok) { j = await r.json(); break; } } catch (e) {} await sleep(800 * (i + 1)); }
    const d = (j && Array.isArray(j.data) && j.data) || []; if (!d.length) break; for (const x of d) k.set(+x[0], [+x[4], +x[2], +x[3]]); after = d[d.length - 1][0]; if (+after <= desde) break; }
  return k; }
// financiación de Hyperliquid (cada hora, tasa por hora). Páginas de hasta 500; ~1 petición cada 2,5 s para no pasar su límite.
async function financiacion(c, desde, fin, f = new Map()) { let t = desde;
  for (let p = 0; p < 200 && t < fin; p++) { let j = null; for (let i = 0; i < 6; i++) { try { const r = await fetch("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "fundingHistory", coin: c, startTime: t, endTime: fin }), signal: AbortSignal.timeout(20000) }); if (r.ok) { j = await r.json(); break; } } catch (e) {} await sleep(5000 * (i + 1)); }
    await sleep(2500); if (!Array.isArray(j) || !j.length) break; let ul = t; for (const x of j) { const h = Math.floor(+x.time / H) * H, v = +x.fundingRate; if (Number.isFinite(v)) f.set(h, v); ul = Math.max(ul, +x.time); } if (ul <= t) break; t = ul + 1; if (j.length < 500) break; }
  return f; }

// ---------- datos por cripto: C, Hi, Lo (hora a hora, huecos rellenos con el último cierre), R = vela de verdad, F = financiación por hora ----------
// barras de X horas que CIERRAN en la hora i (cuando (T[i]/H + 1) % X === 0): b = { i: hora de cierre, c, h, l }; atr = media de 14 rangos verdaderos.
export function barras(d, T, X) { const B = []; let h = -Infinity, l = Infinity, n = 0;
  for (let i = 0; i < T.length; i++) { if (d.C[i] > 0) { h = Math.max(h, d.Hi[i] > 0 ? d.Hi[i] : d.C[i]); l = Math.min(l, d.Lo[i] > 0 ? d.Lo[i] : d.C[i]); n++; }
    if ((Math.round(T[i] / H) + 1) % X === 0) { if (n && d.C[i] > 0) B.push({ i, c: d.C[i], h, l }); h = -Infinity; l = Infinity; n = 0; } }
  for (let k = 0; k < B.length; k++) { let s = 0, m = 0; for (let z = Math.max(1, k - 13); z <= k; z++) { const tr = Math.max(B[z].h - B[z].l, Math.abs(B[z].h - B[z - 1].c), Math.abs(B[z].l - B[z - 1].c)); s += tr; m++; } B[k].atr = m ? s / m : NaN; }
  return B; }

// ---------- 1) MERCADO NEUTRAL ----------
// pesos en la hora i usando solo datos hasta i. ATR diario de las barras ya cerradas. Mitad del dinero en cada lado.
const vivo = (d, i, L) => i - L >= 0 && d.C[i] > 0 && d.C[i - L] > 0 && d.R[i] === 1;
export function pesosNeutral(M, U, i, { L = 14 * 24, N = 3, atr = false, atrDe = null } = {}) {
  const r = U.filter((c) => vivo(M[c], i, L)).map((c) => [c, M[c].C[i] / M[c].C[i - L] - 1]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  if (r.length < 2 * N) return {}; const w = {};
  for (const [lado, L2] of [[1, r.slice(0, N)], [-1, r.slice(-N)]]) { const q = L2.map(([c]) => { const a = atr && atrDe ? atrDe(c, i) : NaN; return [c, atr && a > 0 ? 1 / a : atr ? NaN : 1]; }).filter(([, x]) => x > 0); const s = q.reduce((a, [, x]) => a + x, 0);
    if (!s) return {}; for (const [c, x] of q) w[c] = (lado * 0.5 * x) / s; }
  return w; }
// estrategia: función de la hora i → pesos nuevos o null (sin cambios)
// «fase»: horas de desfase del primer reequilibrio (0, 24 o 48 con cada 72 h: para ver si el resultado depende de qué días caen)
export const neutral = (M, U, { cada = 24, fase = 0, ...o } = {}) => (Uq = U) => { let k = 0; return (i) => { const z = k++ - fase; return z >= 0 && z % cada === 0 ? pesosNeutral(M, Uq, i, o) : null; }; };

// ---------- 2) TENDENCIA LENTA ----------
// tipo "donchian": entra larga si la barra cierra por encima del máximo de las N anteriores (corta: por debajo del mínimo); sale si cierra al otro
//   lado del canal de S barras, o si en cualquier hora el cierre cruza el trailing stop (máximo/mínimo desde la entrada ∓ k×ATR).
// tipo "medias": larga si la media de F barras está por encima de la de S (corta si por debajo); sale con el cruce contrario o el trailing.
// Plazas: 1/8 de la cuenta cada una, como mucho 8; si hay más señales que plazas, primero la ruptura más fuerte (en ATR).
// «tam»: parte de la cuenta que se usa en total (1 = 100 %, 0,5 = la mitad); «objATR»: si > 0, cada plaza se encoge si la cripto mueve
//   más que eso al día (peso × objATR / ATR%), nunca se agranda. #642 · «minW»: si la plaza sale más pequeña que eso (parte de la cuenta), no se
//   abre (como el mínimo de orden de Hyperliquid, 11 $: con ~665 $ son 0,0165; fijo, así que es prudente cuando la cuenta crece). «st» apunta cada operación (lado y por qué sale) para el informe.
export const tendencia = (M, U, T, { X = 24, tipo = "donchian", N = 20, S = 10, F = 20, L = 100, k = 3, plazas = 8, tam = 1, objATR = 0, minW = 0 } = {}) => {
  const BB = Object.fromEntries(U.map((c) => [c, barras(M[c], T, X)])), idx = Object.fromEntries(U.map((c) => [c, new Map(BB[c].map((b, j) => [b.i, j]))]));
  return (Uq = U, st = {}) => { const pos = {}, antes = {}; let w = {}; st.ops = 0; st.largos = 0; st.cortos = 0; st.salen = { trailing: 0, trailingFueraDeCierre: 0, giro: 0 }; st.horas = 0;
    const sale = (c, por, i) => { st.salen[por]++; if (por === "trailing" && idx[c].get(i) == null) st.salen.trailingFueraDeCierre++; st.horas += i - pos[c].i0; delete pos[c]; };
    return (i) => { let cambia = false;
      for (const c of Object.keys(pos)) { const p = pos[c], px = M[c].C[i]; if (!(px > 0)) continue; p.ext = p.lado > 0 ? Math.max(p.ext, px) : Math.min(p.ext, px);
        if (k && p.atr > 0 && (p.lado > 0 ? px < p.ext - k * p.atr : px > p.ext + k * p.atr)) { sale(c, "trailing", i); cambia = true; } }
      const nuevas = [];
      for (const c of Uq) { const j = idx[c].get(i); if (j == null) continue; const B = BB[c], b = B[j], p = pos[c]; if (p) p.atr = b.atr;
        let sl = 0;   // señal de esta barra
        if (tipo === "donchian") { if (j < N) continue; let hi = -Infinity, lo = Infinity; for (let z = j - N; z < j; z++) { hi = Math.max(hi, B[z].h); lo = Math.min(lo, B[z].l); } if (b.c > hi) sl = 1; else if (b.c < lo) sl = -1;
          if (p && j >= S) { let h2 = -Infinity, l2 = Infinity; for (let z = j - S; z < j; z++) { h2 = Math.max(h2, B[z].h); l2 = Math.min(l2, B[z].l); } if ((p.lado > 0 && b.c < l2) || (p.lado < 0 && b.c > h2)) { sale(c, "giro", i); cambia = true; } }
          if (sl && !pos[c]) nuevas.push([c, sl, (sl > 0 ? b.c - hi : lo - b.c) / (b.atr || 1), b]); }
        else { if (j < L) continue; let f = 0, s = 0; for (let z = j - F + 1; z <= j; z++) f += B[z].c; for (let z = j - L + 1; z <= j; z++) s += B[z].c; sl = f / F > s / L ? 1 : -1;
          const cruce = antes[c] !== undefined && antes[c] !== sl; antes[c] = sl;   // solo se entra en el CRUCE (tras un trailing no se vuelve a entrar hasta el siguiente)
          if (pos[c] && pos[c].lado !== sl) { sale(c, "giro", i); cambia = true; } if (!pos[c] && cruce) nuevas.push([c, sl, Math.abs(f / F / (s / L) - 1), b]); } }
      nuevas.sort((a, b) => b[2] - a[2] || (a[0] < b[0] ? -1 : 1));
      for (const [c, lado, , b] of nuevas) { if (Object.keys(pos).length >= plazas) break; const w0 = (lado * tam * (objATR > 0 && b.atr > 0 ? Math.min(1, objATR / (b.atr / b.c)) : 1)) / plazas; if (minW > 0 && Math.abs(w0) < minW) { st.pequenas = (st.pequenas || 0) + 1; continue; } pos[c] = { lado, ext: b.c, atr: b.atr, i0: i, w: w0 }; st.ops++; st[lado > 0 ? "largos" : "cortos"]++; cambia = true; }
      if (!cambia) return null; const nw = {}; for (const [c, p] of Object.entries(pos)) nw[c] = p.w; w = nw; return nw; }; }; };
// #649 · 🔁 ROTACIÓN (operaciones de 2 semanas a 1 mes, pedido del usuario): cada R días, al cierre del día, ordena las criptos por lo que
//   han subido en los últimos L días y se queda las K mejores (largo) hasta la siguiente revisión; con «cortos», además las K peores en corto.
//   «btc»: solo largos si Bitcoin está por encima de su media de 50 días (si no, en corto con «cortos» o fuera). Sin mirar el futuro: usa el cierre
//   de ese mismo día y la operación empieza esa hora.
export const rotacion = (M, U, T, { R = 14, L = 30, K = 5, cortos = false, btc = true, tam = 1 } = {}) => (Uq = U, st = {}) => { let dia = -1, ult = -1e9; st.ops = 0; st.rotacion = true;
  return (i) => { if ((Math.round(T[i] / H) + 1) % 24 !== 0) return null; dia++; if (dia - ult < R) return null; ult = dia;
    const ret = (c) => { const d = M[c], a = d.C[i - L * 24], b = d.C[i]; return a > 0 && b > 0 ? b / a - 1 : null; }, B = M.BTC; let up = true;
    if (btc && B) { let sm = 0, n = 0; for (let z = 0; z < 50; z++) { const v = B.C[i - z * 24]; if (v > 0) { sm += v; n++; } } up = n > 40 ? B.C[i] > sm / n : true; }
    const R2 = Uq.map((c) => [c, ret(c)]).filter((x) => x[1] != null).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)), w = {};
    const L1 = up ? R2.slice(0, K).filter((x) => x[1] > 0) : [], C1 = cortos && (!btc || !up) ? R2.slice(-K).filter((x) => x[1] < 0) : [], nn = (cortos && !btc ? 2 : 1) * K;
    for (const [c] of L1) w[c] = tam / nn; for (const [c] of C1) w[c] = -tam / nn; st.ops += L1.length + C1.length; return w; }; };
// una cripto que sigue en la misma posición mantiene su importe (no se reajusta: así no se paga por mover lo que ya está)

// ---------- simulación hora a hora con importes ----------
// cada hora: el importe de cada posición sigue al precio; se paga/cobra la financiación (largo paga si la tasa es positiva); cuando la estrategia
// da pesos nuevos, solo se mueve la diferencia (coste = lo movido × la mitad de la ida y vuelta × cm). «quita» = criptos que no se pueden usar.
export function simula(M, U, n, i0, i1, hacer, { cm = 1, quita = [], mantiene = false } = {}) {
  const Uq = U.filter((c) => !quita.includes(c)), st = {}, paso = hacer(Uq, st); let E = 1, pico = 1, dd = 0, cost = 0, fund = 0, rot = 0; const N = {}, apor = {}, lado = { largos: 0, cortos: 0 };
  for (let i = i0; i < i1; i++) {
    if (i > i0) for (const c of Object.keys(N)) { const d = M[c], a = d.C[i - 1], b = d.C[i]; if (a > 0 && b > 0) { const g = N[c] * (b / a - 1); E += g; apor[c] = (apor[c] || 0) + g; lado[N[c] > 0 ? "largos" : "cortos"] += g; N[c] *= b / a; }
      const f = d.F ? d.F[i] : 0; if (f) { const x = N[c] * f; E -= x; fund -= x; apor[c] = (apor[c] || 0) - x; } }
    pico = Math.max(pico, E); dd = Math.max(dd, 1 - E / pico); if (E <= 0) { E = 0; break; }
    const w = paso(i); if (w) { const T2 = {}; for (const [c, x] of Object.entries(w)) if (!quita.includes(c)) T2[c] = mantiene && N[c] && Math.sign(N[c]) === Math.sign(x) ? N[c] : x * E;
      let mov = 0; for (const c of new Set([...Object.keys(N), ...Object.keys(T2)])) mov += Math.abs((T2[c] || 0) - (N[c] || 0));
      const k = mov * (COST / 2) * cm; E -= k; cost += k; rot += mov; for (const c of Object.keys(N)) delete N[c]; Object.assign(N, T2); } }
  return { ret: E - 1, dd, cost, fund, rot, apor, st, lado }; }

const r1 = (x) => +(x * 100).toFixed(1), ANUAL = (r, h) => (h > 0 ? Math.pow(Math.max(1e-9, 1 + r), (365 * 24) / h) - 1 : 0);
export function informe(M, U, T, n, i0, VAR, cortes) {
  const out = []; for (const [nom, hacer, o = {}] of VAR) { const v = { nom };
    for (const cm of [1, 2]) { const s = simula(M, U, n, i0, n, hacer, { cm, ...o }), top = Object.entries(s.apor).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([c]) => c), sq = simula(M, U, n, i0, n, hacer, { cm, ...o, quita: top });
      v["c" + cm] = { ret: r1(s.ret), anual: r1(ANUAL(s.ret, n - i0)), dd: r1(s.dd), costes: r1(s.cost), financiacion: r1(s.fund), rotacionDia: +(s.rot / ((n - i0) / 24)).toFixed(2),
        sinTop2: { quitadas: top, ret: r1(sq.ret), dd: r1(sq.dd) }, ganadoLargos: r1(s.lado.largos), ganadoCortos: r1(s.lado.cortos),
        ...(s.st && s.st.ops != null && s.st.salen ? { operaciones: s.st.ops, pequenasNoAbiertas: s.st.pequenas || 0, largos: s.st.largos, cortos: s.st.cortos, salen: s.st.salen, diasMedios: s.st.ops ? +(s.st.horas / Math.max(1, s.st.salen.trailing + s.st.salen.giro) / 24).toFixed(1) : null } : {}), tramos: cortes.map(([a, b]) => { const t = simula(M, U, n, a, b, hacer, { cm, ...o }); return { ret: r1(t.ret), dd: r1(t.dd) }; }) }; }
    out.push(v); }
  return out; }

// ---------- caché (datos públicos de mercado; nunca nada de la cuenta) ----------
const CACHE = env("MOTORES_CACHE") || "motores-cache/datos.json.gz";
export function cargaCache(f, desde) { const vacio = { velas: {}, fund: {}, fdesde: {}, ftope: {} }; try { if (!existsSync(f)) return vacio; const j = JSON.parse(gunzipSync(readFileSync(f)).toString());
  if (!j || j.v !== 1) return vacio; const o = { velas: {}, fund: {}, fdesde: j.fdesde || {}, ftope: j.ftope || {} };
  for (const [c, L] of Object.entries(j.velas || {})) o.velas[c] = new Map(L.filter((x) => x[0] >= desde).map((x) => [x[0], [x[1], x[2], x[3]]]));
  for (const [c, L] of Object.entries(j.fund || {})) o.fund[c] = new Map(L.filter((x) => x[0] >= desde).map((x) => [x[0], x[1]]));
  return o; } catch (e) { return vacio; } }
export function guardaCache(f, K, FU, desde, fin) { const j = { v: 1, t: fin, velas: {}, fund: {}, fdesde: {}, ftope: {} };
  for (const [c, k] of Object.entries(K)) j.velas[c] = [...k].filter(([t]) => t >= desde).sort((a, b) => a[0] - b[0]).map(([t, x]) => [t, ...x]);
  for (const [c, k] of Object.entries(FU)) { j.fund[c] = [...k].filter(([t]) => t >= desde).sort((a, b) => a[0] - b[0]); j.fdesde[c] = desde; j.ftope[c] = fin; }
  mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, gzipSync(JSON.stringify(j))); }
async function main() { const t0 = Date.now();
  const lab = await raw("caza-lab", "caza-lab.json"), U0 = [...new Set(["BTC", "ETH", ...(lab.criptos || [])])], fin = Math.floor(Date.now() / H) * H, desde = fin - DIAS * 24 * H;
  log(`🧭 ${U0.length} criptos · ${DIAS} días`); const K = {}, FU = {}; let hv = 0, hf = 0; const cv = [...U0], cf = [...U0];
  // #626 · 💾 CACHÉ: velas y financiación de la vuelta anterior (actions/cache). Solo se baja lo que falta desde la última hora guardada.
  const CA = cargaCache(CACHE, desde), vd = {}, fd = {};
  for (const c of U0) { const v = CA.velas[c], f = CA.fund[c];
    if (v && v.size && Math.min(...v.keys()) <= desde + 48 * H) { K[c] = v; vd[c] = Math.max(...v.keys()) - 2 * H; } else { K[c] = new Map(); vd[c] = desde; }
    if (f && CA.fdesde[c] != null && CA.fdesde[c] <= desde) { FU[c] = f; fd[c] = f.size ? Math.max(...f.keys()) + 1 : CA.ftope[c] || desde; } else { FU[c] = new Map(); fd[c] = desde; } }
  log(`💾 caché: velas de ${Object.values(vd).filter((t) => t > desde).length}/${U0.length} criptos · financiación de ${Object.values(fd).filter((t) => t > desde).length}/${U0.length}`);
  await Promise.all([...Array.from({ length: 6 }, async () => { while (cv.length) { const c = cv.shift(); try { for (const [t, x] of await velas(c, vd[c])) K[c].set(t, x); } catch (e) {} hv++; log(`  velas ${hv}/${U0.length}`); } }),
    (async () => { while (cf.length) { const c = cf.shift(); try { await financiacion(c, fd[c], fin, FU[c]); } catch (e) {} hf++; log(`  financiación ${hf}/${U0.length} · ${Math.round((Date.now() - t0) / 60e3)} min`); } })()]);
  log(`⏱ datos en ${Math.round((Date.now() - t0) / 60e3)} min`);
  try { guardaCache(CACHE, K, FU, desde, fin); log("💾 caché guardada"); } catch (e) { log("💾 no he podido guardar la caché: " + String(e.message).slice(0, 80)); }
  const T = []; for (let t = desde; t < fin; t += H) T.push(t); const n = T.length, U = Object.keys(K).filter((c) => K[c].size > 24 * 60), M = {}, cober = {};
  for (const c of U) { const k = K[c], f = FU[c] || new Map(), C = new Float64Array(n), Hi = new Float64Array(n), Lo = new Float64Array(n), R = new Uint8Array(n), F = new Float64Array(n); let last = NaN, conP = 0, conF = 0;
    T.forEach((t, i) => { const x = k.get(t); if (x && x[0] > 0) { last = x[0]; Hi[i] = x[1]; Lo[i] = x[2]; R[i] = 1; conP++; } else Hi[i] = Lo[i] = last; C[i] = last; if (f.has(t)) { F[i] = f.get(t); if (C[i] > 0) conF++; } });
    M[c] = { C, Hi, Lo, R, F }; cober[c] = conP ? Math.round((conF / conP) * 100) : 0; }
  const i0 = 61 * 24, Bc = M.BTC.C, D24 = Object.fromEntries(U.map((c) => [c, barras(M[c], T, 24)]));
  const atrDe = (c, i) => { const B = D24[c]; let lo = 0, hi = B.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (B[m].i <= i) { r = m; lo = m + 1; } else hi = m - 1; } return r >= 14 ? B[r].atr / B[r].c : NaN; };
  const cortes = []; for (let a = i0; a + 24 * 150 <= n; a += 24 * 182) cortes.push([a, Math.min(n, a + 24 * 182)]);
  const anios = [2024, 2025, 2026].map((y) => { const a = T.findIndex((t) => t >= Date.UTC(y, 0, 1)), b = T.findIndex((t) => t >= Date.UTC(y + 1, 0, 1)); return [Math.max(i0, a), b < 0 ? n : b]; }).filter(([a, b]) => a >= 0 && b > a);
  const tramos = [...cortes, ...anios];
  const NEU = (o) => neutral(M, U, { atrDe, ...o }), TEN = (o) => tendencia(M, U, T, o);
  const juntas = (a, b) => (Uq) => { const A = a(Uq), B2 = b(Uq); let wa = {}, wb = {}; return (i) => { const x = A(i), y = B2(i); if (!x && !y) return null; if (x) wa = x; if (y) wb = y; const w = {}; for (const [c, v] of Object.entries(wa)) w[c] = (w[c] || 0) + v / 2; for (const [c, v] of Object.entries(wb)) w[c] = (w[c] || 0) + v / 2; return w; }; };
  const N0 = { L: 14 * 24, cada: 24, N: 3 }, T0 = { X: 24, tipo: "donchian", N: 20, S: 10, k: 3 };
  // #626 · 2.ª vuelta (16/12/2026): vecinos de lo que salió bien en la 1.ª, prueba de fase del neutral, tamaño prudente en las medias y
  //   Donchian lento. Las filas «(fijado antes)» de la 1.ª vuelta se repiten como referencia.
  const MA = { X: 24, tipo: "medias", F: 20, L: 100, k: 3 }, MT = { mantiene: true }, NX = { L: 30 * 24, cada: 72, N: 3 };
  // #642 · 3.ª vuelta (17/12/2026): solo TAMAÑO de las medias 20/100 (el motor real). Con mínimo de orden (minW) como en Hyperliquid.
  const MW = 11 / 665, MA2 = { ...MA, minW: MW };
  // #649 · 4.ª vuelta (18/12/2026): métodos LARGOS (cada posición de 2 semanas a 1 mes) con las criptos de Hyperliquid. Referencias: el motor real
  //   (medias 20/100 + trailing) y tener solo Bitcoin.
  const RO = (o) => rotacion(M, U, T, o), SOLO_BTC = () => () => { let ya = false; return () => (ya ? null : ((ya = true), { BTC: 1 })); };
  const VAR = [
    ["REFERENCIA · motor real: medias 20/100 + trailing 3 ATR (8 plazas)", TEN({ ...MA, minW: 11 / 665 }), MT],
    ["REFERENCIA · tener solo Bitcoin todo el tiempo", SOLO_BTC(), MT],
    ["Rotación 14 d · las 5 que más subieron en 30 d · solo largos si BTC sube", RO({ R: 14, L: 30, K: 5 }), MT],
    ["Rotación 30 d · las 5 que más subieron en 30 d · solo largos si BTC sube", RO({ R: 30, L: 30, K: 5 }), MT],
    ["Rotación 14 d · las 3 que más subieron en 30 d · solo largos si BTC sube", RO({ R: 14, L: 30, K: 3 }), MT],
    ["Rotación 14 d · las 5 que más subieron en 14 d · solo largos si BTC sube", RO({ R: 14, L: 14, K: 5 }), MT],
    ["Rotación 30 d · las 5 que más subieron en 60 d · solo largos si BTC sube", RO({ R: 30, L: 60, K: 5 }), MT],
    ["Rotación 14 d · 5 mejores en largo si BTC sube, 5 peores en corto si baja", RO({ R: 14, L: 30, K: 5, cortos: true }), MT],
    ["Rotación 30 d · 5 mejores en largo si BTC sube, 5 peores en corto si baja", RO({ R: 30, L: 30, K: 5, cortos: true }), MT],
    ["Rotación 14 d · 5 mejores en largo y 5 peores en corto SIEMPRE (neutral)", RO({ R: 14, L: 30, K: 5, cortos: true, btc: false }), MT],
    ["Rotación 14 d · las 5 que más subieron en 30 d · SIN filtro de BTC", RO({ R: 14, L: 30, K: 5, btc: false }), MT],
  ];
  const out = { t: new Date().toISOString(), dias: DIAS, criptos: U.length,
    auditoria: "Velas de OKX con hora de APERTURA: la barra diaria cierra con la vela de 23:00 UTC y la señal se toma con ese cierre; la posición empieza a contar desde ese precio (nunca antes). El trailing se mira CADA HORA con el cierre horario (ver salen.trailingFueraDeCierre). La salida por giro solo en el cierre de barra. Nunca por reloj.", nota: "sin apalancamiento · costes 0,19 % ida y vuelta (×1) y 0,38 % (×2) · financiación real de Hyperliquid hora a hora · caída máxima hora a hora",
    financiacionCobertura: cober, sinFinanciacion: Object.entries(cober).filter(([, x]) => x < 90).map(([c, x]) => `${c} (${x} %)`),
    tramos: tramos.map(([a, b]) => ({ desde: new Date(T[a]).toISOString().slice(0, 10), hasta: new Date(T[b - 1]).toISOString().slice(0, 10), btc: r1(Bc[b - 1] / Bc[a] - 1) })), btcTodo: r1(Bc[n - 1] / Bc[i0] - 1),
    variantes: informe(M, U, T, n, i0, VAR, tramos) };
  for (const v of out.variantes) log(`${v.nom.padEnd(66)} ${v.c1.operaciones != null ? `ops ${v.c1.operaciones} (L ${v.c1.largos}/C ${v.c1.cortos}) · ` : ""}×1 ${v.c1.ret}% (caída ${v.c1.dd}%, fin ${v.c1.financiacion}%) · ×2 ${v.c2.ret}% (anual ${v.c2.anual}%, caída ${v.c2.dd}%) · sin 2 mejores ${v.c2.sinTop2.ret}% · tramos×2 ${v.c2.tramos.map((x) => x.ret).join(" | ")}`);
  log("tramos BTC: " + out.tramos.map((x) => `${x.desde} ${x.btc}%`).join(" | ") + ` · BTC todo ${out.btcTodo}% · sin financiación completa: ${out.sinFinanciacion.length}`);
  log(`⏱ total ${Math.round((Date.now() - t0) / 60e3)} min`);
  if (!TOKEN) { writeFileSync("motores.json", JSON.stringify(out, null, 1)); return; }
  const pub = path.join(process.cwd(), ".pubmotores"); rmSync(pub, { recursive: true, force: true }); mkdirSync(pub); writeFileSync(path.join(pub, "motores.json"), JSON.stringify(out, null, 1));
  const g = (x) => execSync(`git -C "${pub}" ${x}`, { stdio: "pipe" }); g("init -q -b motores"); g('config user.name "bot-trading"'); g('config user.email "bot-trading@users.noreply.github.com"'); g("add -A"); g('commit -q -m "prueba de motores"');
  g(`push -q -f https://x-access-token:${TOKEN}@github.com/${REPO}.git motores`); log("publicado en la rama motores"); }
if (process.argv[1] && process.argv[1].endsWith("motores.mjs")) main().catch((e) => { console.log("Error: " + String(e.message).slice(0, 160)); process.exit(1); });
