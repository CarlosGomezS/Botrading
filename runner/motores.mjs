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
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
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
async function financiacion(c, desde, fin) { const f = new Map(); let t = desde;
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
export const neutral = (M, U, { cada = 24, ...o } = {}) => (Uq = U) => { let k = 0; return (i) => (k++ % cada === 0 ? pesosNeutral(M, Uq, i, o) : null); };

// ---------- 2) TENDENCIA LENTA ----------
// tipo "donchian": entra larga si la barra cierra por encima del máximo de las N anteriores (corta: por debajo del mínimo); sale si cierra al otro
//   lado del canal de S barras, o si en cualquier hora el cierre cruza el trailing stop (máximo/mínimo desde la entrada ∓ k×ATR).
// tipo "medias": larga si la media de F barras está por encima de la de S (corta si por debajo); sale con el cruce contrario o el trailing.
// Plazas: 1/8 de la cuenta cada una, como mucho 8; si hay más señales que plazas, primero la ruptura más fuerte (en ATR).
export const tendencia = (M, U, T, { X = 24, tipo = "donchian", N = 20, S = 10, F = 20, L = 100, k = 3, plazas = 8 } = {}) => {
  const BB = Object.fromEntries(U.map((c) => [c, barras(M[c], T, X)])), idx = Object.fromEntries(U.map((c) => [c, new Map(BB[c].map((b, j) => [b.i, j]))]));
  return (Uq = U) => { const pos = {}, antes = {}; let w = {};
    return (i) => { let cambia = false;
      for (const c of Object.keys(pos)) { const p = pos[c], px = M[c].C[i]; if (!(px > 0)) continue; p.ext = p.lado > 0 ? Math.max(p.ext, px) : Math.min(p.ext, px);
        if (k && p.atr > 0 && (p.lado > 0 ? px < p.ext - k * p.atr : px > p.ext + k * p.atr)) { delete pos[c]; cambia = true; } }
      const nuevas = [];
      for (const c of Uq) { const j = idx[c].get(i); if (j == null) continue; const B = BB[c], b = B[j], p = pos[c]; if (p) p.atr = b.atr;
        let sl = 0;   // señal de esta barra
        if (tipo === "donchian") { if (j < N) continue; let hi = -Infinity, lo = Infinity; for (let z = j - N; z < j; z++) { hi = Math.max(hi, B[z].h); lo = Math.min(lo, B[z].l); } if (b.c > hi) sl = 1; else if (b.c < lo) sl = -1;
          if (p && j >= S) { let h2 = -Infinity, l2 = Infinity; for (let z = j - S; z < j; z++) { h2 = Math.max(h2, B[z].h); l2 = Math.min(l2, B[z].l); } if ((p.lado > 0 && b.c < l2) || (p.lado < 0 && b.c > h2)) { delete pos[c]; cambia = true; } }
          if (sl && !pos[c]) nuevas.push([c, sl, (sl > 0 ? b.c - hi : lo - b.c) / (b.atr || 1), b]); }
        else { if (j < L) continue; let f = 0, s = 0; for (let z = j - F + 1; z <= j; z++) f += B[z].c; for (let z = j - L + 1; z <= j; z++) s += B[z].c; sl = f / F > s / L ? 1 : -1;
          const cruce = antes[c] !== undefined && antes[c] !== sl; antes[c] = sl;   // solo se entra en el CRUCE (tras un trailing no se vuelve a entrar hasta el siguiente)
          if (p && p.lado !== sl) { delete pos[c]; cambia = true; } if (!pos[c] && cruce) nuevas.push([c, sl, Math.abs(f / F / (s / L) - 1), b]); } }
      nuevas.sort((a, b) => b[2] - a[2] || (a[0] < b[0] ? -1 : 1));
      for (const [c, lado, , b] of nuevas) { if (Object.keys(pos).length >= plazas) break; pos[c] = { lado, ext: b.c, atr: b.atr }; cambia = true; }
      if (!cambia) return null; const nw = {}; for (const [c, p] of Object.entries(pos)) nw[c] = w[c] && Math.sign(w[c]) === p.lado ? w[c] : p.lado / plazas; w = nw; return nw; }; }; };
// una cripto que sigue en la misma posición mantiene su importe (no se reajusta: así no se paga por mover lo que ya está)

// ---------- simulación hora a hora con importes ----------
// cada hora: el importe de cada posición sigue al precio; se paga/cobra la financiación (largo paga si la tasa es positiva); cuando la estrategia
// da pesos nuevos, solo se mueve la diferencia (coste = lo movido × la mitad de la ida y vuelta × cm). «quita» = criptos que no se pueden usar.
export function simula(M, U, n, i0, i1, hacer, { cm = 1, quita = [], mantiene = false } = {}) {
  const Uq = U.filter((c) => !quita.includes(c)), paso = hacer(Uq); let E = 1, pico = 1, dd = 0, cost = 0, fund = 0, rot = 0; const N = {}, apor = {};
  for (let i = i0; i < i1; i++) {
    if (i > i0) for (const c of Object.keys(N)) { const d = M[c], a = d.C[i - 1], b = d.C[i]; if (a > 0 && b > 0) { const g = N[c] * (b / a - 1); E += g; apor[c] = (apor[c] || 0) + g; N[c] *= b / a; }
      const f = d.F ? d.F[i] : 0; if (f) { const x = N[c] * f; E -= x; fund -= x; apor[c] = (apor[c] || 0) - x; } }
    pico = Math.max(pico, E); dd = Math.max(dd, 1 - E / pico); if (E <= 0) { E = 0; break; }
    const w = paso(i); if (w) { const T2 = {}; for (const [c, x] of Object.entries(w)) if (!quita.includes(c)) T2[c] = mantiene && N[c] && Math.sign(N[c]) === Math.sign(x) ? N[c] : x * E;
      let mov = 0; for (const c of new Set([...Object.keys(N), ...Object.keys(T2)])) mov += Math.abs((T2[c] || 0) - (N[c] || 0));
      const k = mov * (COST / 2) * cm; E -= k; cost += k; rot += mov; for (const c of Object.keys(N)) delete N[c]; Object.assign(N, T2); } }
  return { ret: E - 1, dd, cost, fund, rot, apor }; }

const r1 = (x) => +(x * 100).toFixed(1), ANUAL = (r, h) => (h > 0 ? Math.pow(Math.max(1e-9, 1 + r), (365 * 24) / h) - 1 : 0);
export function informe(M, U, T, n, i0, VAR, cortes) {
  const out = []; for (const [nom, hacer, o = {}] of VAR) { const v = { nom };
    for (const cm of [1, 2]) { const s = simula(M, U, n, i0, n, hacer, { cm, ...o }), top = Object.entries(s.apor).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([c]) => c), sq = simula(M, U, n, i0, n, hacer, { cm, ...o, quita: top });
      v["c" + cm] = { ret: r1(s.ret), anual: r1(ANUAL(s.ret, n - i0)), dd: r1(s.dd), costes: r1(s.cost), financiacion: r1(s.fund), rotacionDia: +(s.rot / ((n - i0) / 24)).toFixed(2),
        sinTop2: { quitadas: top, ret: r1(sq.ret), dd: r1(sq.dd) }, tramos: cortes.map(([a, b]) => { const t = simula(M, U, n, a, b, hacer, { cm, ...o }); return { ret: r1(t.ret), dd: r1(t.dd) }; }) }; }
    out.push(v); }
  return out; }

async function main() { const t0 = Date.now();
  const lab = await raw("caza-lab", "caza-lab.json"), U0 = [...new Set(["BTC", "ETH", ...(lab.criptos || [])])], fin = Math.floor(Date.now() / H) * H, desde = fin - DIAS * 24 * H;
  log(`🧭 ${U0.length} criptos · ${DIAS} días`); const K = {}, FU = {}; let hv = 0, hf = 0; const cv = [...U0], cf = [...U0];
  await Promise.all([...Array.from({ length: 6 }, async () => { while (cv.length) { const c = cv.shift(); try { K[c] = await velas(c, desde); } catch (e) { K[c] = new Map(); } hv++; log(`  velas ${hv}/${U0.length}`); } }),
    (async () => { while (cf.length) { const c = cf.shift(); try { FU[c] = await financiacion(c, desde, fin); } catch (e) { FU[c] = new Map(); } hf++; log(`  financiación ${hf}/${U0.length} · ${Math.round((Date.now() - t0) / 60e3)} min`); } })()]);
  log(`⏱ datos en ${Math.round((Date.now() - t0) / 60e3)} min`);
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
  const VAR = [
    ["NEUTRAL · fuerza 14 d · cada 24 h · peso igual (fijado antes)", NEU(N0)],
    ["  vecino · fuerza 7 d", NEU({ ...N0, L: 7 * 24 })], ["  vecino · fuerza 30 d", NEU({ ...N0, L: 30 * 24 })], ["  vecino · cada 72 h", NEU({ ...N0, cada: 72 })],
    ["  vecino · 7 d · cada 72 h", NEU({ ...N0, L: 7 * 24, cada: 72 })], ["  vecino · 30 d · cada 72 h", NEU({ ...N0, L: 30 * 24, cada: 72 })],
    ["  peso por ATR inverso (14 d · 24 h)", NEU({ ...N0, atr: true })], ["  peso por ATR inverso (30 d · 72 h)", NEU({ ...N0, L: 30 * 24, cada: 72, atr: true })],
    ["TENDENCIA · Donchian 20/10 diario · trailing 3 ATR (fijado antes)", TEN(T0), { mantiene: true }],
    ["  vecino · Donchian 40/20 diario", TEN({ ...T0, N: 40, S: 20 }), { mantiene: true }], ["  vecino · Donchian 20/10 en 4 h", TEN({ ...T0, X: 4 }), { mantiene: true }],
    ["  vecino · Donchian 40/20 en 4 h", TEN({ ...T0, X: 4, N: 40, S: 20 }), { mantiene: true }], ["  vecino · trailing 2 ATR", TEN({ ...T0, k: 2 }), { mantiene: true }],
    ["  vecino · trailing 4 ATR", TEN({ ...T0, k: 4 }), { mantiene: true }], ["  vecino · sin trailing (solo canal)", TEN({ ...T0, k: 0 }), { mantiene: true }],
    ["  cruce de medias 20/100 diario · trailing 3 ATR", TEN({ X: 24, tipo: "medias", F: 20, L: 100, k: 3 }), { mantiene: true }],
    ["JUNTAS · mitad neutral + mitad tendencia (las fijadas antes)", juntas(NEU(N0), TEN(T0))],
  ];
  const out = { t: new Date().toISOString(), dias: DIAS, criptos: U.length, nota: "sin apalancamiento · costes 0,19 % ida y vuelta (×1) y 0,38 % (×2) · financiación real de Hyperliquid hora a hora · caída máxima hora a hora",
    financiacionCobertura: cober, sinFinanciacion: Object.entries(cober).filter(([, x]) => x < 90).map(([c, x]) => `${c} (${x} %)`),
    tramos: tramos.map(([a, b]) => ({ desde: new Date(T[a]).toISOString().slice(0, 10), hasta: new Date(T[b - 1]).toISOString().slice(0, 10), btc: r1(Bc[b - 1] / Bc[a] - 1) })), btcTodo: r1(Bc[n - 1] / Bc[i0] - 1),
    variantes: informe(M, U, T, n, i0, VAR, tramos) };
  for (const v of out.variantes) log(`${v.nom.padEnd(66)} ×1 ${v.c1.ret}% (caída ${v.c1.dd}%, fin ${v.c1.financiacion}%) · ×2 ${v.c2.ret}% (anual ${v.c2.anual}%, caída ${v.c2.dd}%) · sin 2 mejores ${v.c2.sinTop2.ret}% · tramos×2 ${v.c2.tramos.map((x) => x.ret).join(" | ")}`);
  log("tramos BTC: " + out.tramos.map((x) => `${x.desde} ${x.btc}%`).join(" | ") + ` · BTC todo ${out.btcTodo}% · sin financiación completa: ${out.sinFinanciacion.length}`);
  log(`⏱ total ${Math.round((Date.now() - t0) / 60e3)} min`);
  if (!TOKEN) { writeFileSync("motores.json", JSON.stringify(out, null, 1)); return; }
  const pub = path.join(process.cwd(), ".pubmotores"); rmSync(pub, { recursive: true, force: true }); mkdirSync(pub); writeFileSync(path.join(pub, "motores.json"), JSON.stringify(out, null, 1));
  const g = (x) => execSync(`git -C "${pub}" ${x}`, { stdio: "pipe" }); g("init -q -b motores"); g('config user.name "bot-trading"'); g('config user.email "bot-trading@users.noreply.github.com"'); g("add -A"); g('commit -q -m "prueba de motores"');
  g(`push -q -f https://x-access-token:${TOKEN}@github.com/${REPO}.git motores`); log("publicado en la rama motores"); }
if (process.argv[1] && process.argv[1].endsWith("motores.mjs")) main().catch((e) => { console.log("Error: " + String(e.message).slice(0, 160)); process.exit(1); });
