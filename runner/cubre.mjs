// ============================================================================================
// #623 · 🛡️ PRUEBA RÁPIDA «CÓMO CUBRIRSE DE UN REBOTE» (lo pidió el usuario el 16/12/2026; solo informe: nunca toca dinero ni el laboratorio)
// Con ~3 años de velas de 1 h (OKX, en paralelo para que acabe pronto), se simulan los métodos CORTOS que llevan tu dinero (los del podio
// especulativo del investigador) con 5 plazas y costes del laboratorio, y se compara cada protección:
//   · tope de cortos a la vez · cerrar los cortos si Bitcoin rebota X % en 24 h · stop más cercano · combinaciones.
// Los umbrales de cada método son los del laboratorio (últimos 540 días): los ~2 años anteriores son datos que NUNCA vio (la prueba de verdad).
// Publica cubre.json en la rama pública «cubre» (solo porcentajes y recuentos).
// ============================================================================================
import { execSync } from "node:child_process";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
const env = (k) => (process.env[k] || "").trim(), REPO = env("GITHUB_REPOSITORY") || "CarlosGomezS/Botrading", TOKEN = env("GITHUB_TOKEN"), H = 3600e3, log = (...a) => console.log(...a);
const DIAS = +env("CUBRE_DIAS") || 1100, COST = 0.0019, P = 5, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const raw = async (rama, f) => { const r = await fetch(`https://raw.githubusercontent.com/${REPO}/${rama}/${f}?t=${Date.now()}`, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error(f + " HTTP " + r.status); return r.json(); };
const inst = (c) => (c === "kPEPE" ? "PEPE" : c === "kBONK" ? "BONK" : c === "kSHIB" ? "SHIB" : c) + "-USDT-SWAP";
let ult = 0; const ritmo = async () => { const t = Date.now(), w = Math.max(0, ult + 110 - t); ult = t + w; if (w) await sleep(w); };   // ~9 peticiones por segundo entre todos
async function velas(c, desde) { const k = new Map(); let after = "";
  for (let p = 0; p < 400; p++) { await ritmo(); let j = null; for (let i = 0; i < 6; i++) { try { const r = await fetch(`https://www.okx.com/api/v5/market/history-candles?instId=${inst(c)}&bar=1H&limit=100${after ? "&after=" + after : ""}`, { signal: AbortSignal.timeout(20000) }); if (r.status === 429) { await sleep(2000); continue; } j = await r.json(); break; } catch (e) { await sleep(1500); } }
    const d = (j && Array.isArray(j.data) && j.data) || []; if (!d.length) break; for (const x of d) k.set(+x[0], [+x[4], +x[5] || 0, +x[2], +x[3], +x[1]]); after = d[d.length - 1][0]; if (+after <= desde) break; }
  return k; }
// #623 · «semaforo»: como el bot real, no abre cortos si BTC ha subido más de un 10 % en 30 días o más de un 8 % en 7 días.
//   «soloBajista»: más estricto, cortos solo si BTC ha BAJADO en 30 días.
export const sinCortosEn = (B, i, s) => { const c30 = i >= 720 && B[i - 720] > 0 ? B[i] / B[i - 720] - 1 : null, c7 = i >= 168 && B[i - 168] > 0 ? B[i] / B[i - 168] - 1 : null;
  if (s === "bajista") return !(c30 != null && c30 < 0); return c30 == null || c30 > 0.1 || (c7 != null && c7 > 0.08); };
// #623 · 2.ª revisión (Gemini): «cm» multiplica los costes (×2 = comisiones y deslizamiento al doble), «deslRebote» es el deslizamiento EXTRA
//   al cerrar a la fuerza en pleno rebote, y «enfria» son las horas sin abrir cortos después de que salte la regla (contra el efecto sierra).
//   Cada posición es SIEMPRE 1/5 del dinero (P = 5): el tope de cortos deja el resto libre, no agranda las demás. «saltos» = veces que salta la regla.
export function simula(M, B, ops, n, i0, { stop = 0.25, maxLado = 5, rebote = 0, semaforo = null, cm = 1, deslRebote = 0, enfria = 0 } = {}) {
  let eq = 1, pico = 1, dd = 0, k = 0, saltos = 0, hastaR = -1; const ab = [], serie = new Float64Array(n).fill(NaN), cer = [];
  for (let i = i0; i < n; i++) {
    for (let j = ab.length - 1; j >= 0; j--) { const a = ab[j], d = M[a.c], px = d.C[i]; if (!(px > 0)) continue;
      const peor = a.dir > 0 ? d.Lo[i] : d.Hi[i]; let r = null;
      if (a.dir * (peor / a.p0 - 1) <= -stop) r = -stop - 0.003;
      else if (rebote && a.dir < 0 && i >= 24 && B[i - 24] > 0 && B[i] / B[i - 24] - 1 >= rebote) { r = a.dir * (px / a.p0 - 1) - deslRebote; if (hastaR < i) saltos++; hastaR = i + enfria; }
      else if (i >= a.f) r = a.dir * (px / a.p0 - 1);
      if (r != null) { r -= COST * cm; eq = Math.max(0, eq + (r * a.e) / P); cer.push([a.i, r]); ab.splice(j, 1); } }
    while (k < ops.length && ops[k][0] <= i) { const o = ops[k++]; if (o[0] !== i || eq <= 0) continue; if (ab.length >= P || ab.some((a) => a.c === o[1]) || ab.filter((a) => a.dir === o[2]).length >= maxLado) continue; if (semaforo && o[2] < 0 && sinCortosEn(B, i, semaforo)) continue; if (rebote && o[2] < 0 && (i <= hastaR || (i >= 24 && B[i - 24] > 0 && B[i] / B[i - 24] - 1 >= rebote))) continue;
      const p0 = M[o[1]].C[i]; if (p0 > 0) ab.push({ c: o[1], dir: o[2], p0, f: o[3], e: eq, i }); }
    let v = eq; for (const a of ab) { const px = M[a.c].C[i]; if (px > 0) v += ((a.dir * (px / a.p0 - 1)) * a.e) / P; } serie[i] = v; pico = Math.max(pico, v); dd = Math.max(dd, 1 - v / pico); }
  return { serie, cer, dd, ret: eq - 1, saltos }; }
const regimen = (B, i) => { if (i < 720 || !(B[i - 720] > 0)) return "lateral"; const x = B[i] / B[i - 720] - 1; return x > 0.1 ? "alcista" : x < -0.1 ? "bajista" : "lateral"; };
async function main() { const t0 = Date.now(), FX = await import("./formula.mjs");
  const inv = await raw("investigador", "investigador.json"), lab = await raw("caza-lab", "caza-lab.json"), sel = (env("CUBRE_METODOS") || "9az6pk,1s4xcdb").split(",");
  const cands = sel.map((k) => (inv.casi || []).find((c) => c && c.k === k)).filter(Boolean); if (!cands.length) throw new Error("no encuentro los métodos del podio en el investigador");
  const U0 = [...new Set(["BTC", ...(lab.criptos || [])])], fin = Math.floor(Date.now() / H) * H, desde = fin - DIAS * 24 * H; log(`🛡️ ${cands.length} métodos · ${U0.length} criptos · ${DIAS} días`);
  const K = {}; let hechas = 0; await Promise.all(Array.from({ length: 6 }, async () => { while (U0.length) { const c = U0.shift(); try { K[c] = await velas(c, desde); } catch (e) { K[c] = new Map(); } hechas++; log(`  velas ${hechas} · ${c}: ${K[c].size} h`); } }));
  log(`⏱ datos en ${Math.round((Date.now() - t0) / 60e3)} min`);
  const T = []; for (let t = desde; t < fin; t += H) T.push(t); const n = T.length, U = Object.keys(K).filter((c) => K[c].size > n * 0.3 || c === "BTC"), M = {};
  for (const c of U) { const k = K[c], C = new Float64Array(n), Hi = new Float64Array(n), Lo = new Float64Array(n), O = new Float64Array(n), V = new Float64Array(n), F = new Float64Array(n); let last = NaN;
    T.forEach((t, i) => { const x = k.get(t); if (x && x[0] > 0) { last = x[0]; V[i] = x[1]; Hi[i] = x[2]; Lo[i] = x[3]; O[i] = x[4]; } else { Hi[i] = Lo[i] = O[i] = last; V[i] = NaN; } C[i] = last; }); M[c] = { C, Hi, Lo, O, V, F }; }
  const ctx = { U, M, n, T }, B = M.BTC.C, i0 = 260; let ops = [];
  for (const c of cands) { const r = FX.valida(c.r); if (!r) continue; const V = FX.calcula(r.f, ctx), th = U.map((u) => (Number.isFinite(c.th[u]) ? c.th[u] : NaN)); ops.push(...FX.operaciones(r, V, th, U, i0, n - 1)); }
  ops.sort((a, b) => a[0] - b[0]); const corte = n - 540 * 24;   // antes del corte: datos que el laboratorio nunca vio
  const SEM = { semaforo: "bot" }, D2 = { cm: 2, deslRebote: 0.003 };
  const VECINOS = [["COMO EL BOT HOY (semáforo)", SEM], ["  … con costes ×2", { ...SEM, ...D2 }], ["semáforo + máx. 3 cortos (1/5 cada uno)", { ...SEM, maxLado: 3 }], ["  … con costes ×2", { ...SEM, maxLado: 3, ...D2 }],
    ...[0.04, 0.05, 0.06, 0.07, 0.08].flatMap((x) => [[`semáforo + cerrar si BTC +${Math.round(x * 100)} %/24 h`, { ...SEM, rebote: x }], [`  … costes ×2 y +0,3 % al cerrar`, { ...SEM, rebote: x, ...D2 }], [`  … costes ×2 y 24 h sin cortos tras saltar`, { ...SEM, rebote: x, ...D2, enfria: 24 }]]),
    ...[0.04, 0.05, 0.06, 0.07].map((x) => [`semáforo + máx. 3 + cerrar si +${Math.round(x * 100)} % (costes ×2, 24 h)`, { ...SEM, maxLado: 3, rebote: x, ...D2, enfria: 24 }])];
  const VAR0 = [["SIN semáforo (referencia)", {}], ["COMO EL BOT HOY (semáforo)", SEM], ["semáforo + máx. 3 cortos", { ...SEM, maxLado: 3 }], ["semáforo + máx. 2 cortos", { ...SEM, maxLado: 2 }],
    ["semáforo + cerrar si BTC +5 %/24 h", { ...SEM, rebote: 0.05 }], ["semáforo + cerrar si BTC +3 %/24 h", { ...SEM, rebote: 0.03 }], ["semáforo + máx. 3 + cerrar si +5 %", { ...SEM, maxLado: 3, rebote: 0.05 }],
    ["cortos SOLO con BTC bajando 30 días", { semaforo: "bajista" }], ["solo bajando + máx. 3", { semaforo: "bajista", maxLado: 3 }], ["solo bajando + cerrar si +5 %", { semaforo: "bajista", rebote: 0.05 }], ["solo bajando + máx. 3 + cerrar si +5 %", { semaforo: "bajista", maxLado: 3, rebote: 0.05 }]];
  const VAR_VIEJAS = [["tal cual (stop 25 %)", {}], ["como mucho 3 de 5 en cortos", { maxLado: 3 }], ["como mucho 2 de 5 en cortos", { maxLado: 2 }], ["cerrar cortos si BTC +5 % en 24 h", { rebote: 0.05 }], ["cerrar cortos si BTC +3 % en 24 h", { rebote: 0.03 }], ["cerrar cortos si BTC +8 % en 24 h", { rebote: 0.08 }], ["stop 8 %", { stop: 0.08 }], ["stop 12 %", { stop: 0.12 }], ["tope 3 + cerrar si BTC +5 %", { maxLado: 3, rebote: 0.05 }]];
  const tramo = (o, a, b) => { const s = simula(M, B, ops.filter((x) => x[0] >= a && x[0] < b), n, a, o), v = s.serie; let p7 = 0; for (let i = a + 168; i < b; i++) if (v[i] > 0 && v[i - 168] > 0) p7 = Math.min(p7, v[i] / v[i - 168] - 1); return { ret: +((v[b - 1] - 1) * 100).toFixed(1), dd: +(s.dd * 100).toFixed(1), peorSemana: +(p7 * 100).toFixed(1), n: s.cer.length }; };
  const semis = []; for (let a = i0; a + 24 * 90 <= n; a += 24 * 182) semis.push([a, Math.min(n, a + 24 * 182)]);
  const out = { t: new Date().toISOString(), dias: DIAS, criptos: U.length, metodos: cands.map((c) => c.k), senales: ops.length, btc: semis.map(([a, b]) => ({ desde: new Date(T[a]).toISOString().slice(0, 7), btc: +((B[b - 1] / B[a] - 1) * 100).toFixed(0) })), variantes: [] };
  const VAR = env("CUBRE_SET") === "todas" ? VAR0 : VECINOS;
  for (const [nom, o] of VAR) { const s = simula(M, B, ops, n, i0, o), por = { alcista: [], lateral: [], bajista: [] }; for (const [i, r] of s.cer) por[regimen(B, i)].push(r);
    const med = (L) => (L.length ? +((L.reduce((x, y) => x + y, 0) / L.length) * 100).toFixed(2) : null);
    out.variantes.push({ nom, saltosNuncaVisto: simula(M, B, ops.filter((x) => x[0] < corte), n, i0, o).saltos, todo: tramo(o, i0, n), nunca_visto: tramo(o, i0, corte), visto: tramo(o, corte, n), semestres: semis.map(([a, b]) => tramo(o, a, b).ret), porOperacion: { alcista: med(por.alcista), lateral: med(por.lateral), bajista: med(por.bajista) } }); }
  log("\n📊 RESULTADOS (rentabilidad % · peor caída HORA A HORA % · peor semana %)  [nunca visto = los ~2 años que el laboratorio NO usó]");
  log("semestres BTC: " + out.btc.map((x) => `${x.desde} ${x.btc > 0 ? "+" : ""}${x.btc}%`).join(" | "));
  for (const v of out.variantes) log(`${v.nom.padEnd(34)} TODO ${String(v.todo.ret).padStart(7)} / ${v.todo.dd} / ${v.todo.peorSemana} · NUNCA VISTO ${String(v.nunca_visto.ret).padStart(7)} / ${v.nunca_visto.dd} / ${v.nunca_visto.peorSemana} · semestres ${v.semestres.join(" | ")} · saltos ${v.saltosNuncaVisto} · por op. alc ${v.porOperacion.alcista} lat ${v.porOperacion.lateral} baj ${v.porOperacion.bajista}`);
  log(`⏱ total ${Math.round((Date.now() - t0) / 60e3)} min`);
  if (!TOKEN) { writeFileSync("cubre.json", JSON.stringify(out, null, 1)); return; }
  const pub = path.join(process.cwd(), ".pubcubre"); rmSync(pub, { recursive: true, force: true }); mkdirSync(pub); writeFileSync(path.join(pub, "cubre.json"), JSON.stringify(out, null, 1));
  const g = (x) => execSync(`git -C "${pub}" ${x}`, { stdio: "pipe" }); g("init -q -b cubre"); g('config user.name "bot-trading"'); g('config user.email "bot-trading@users.noreply.github.com"'); g("add -A"); g('commit -q -m "prueba de coberturas"'); g(`push -q -f https://x-access-token:${TOKEN}@github.com/${REPO}.git cubre`); log("Publicado en la rama «cubre»"); }
if (process.argv[1] && process.argv[1].endsWith("cubre.mjs")) main().catch((e) => { console.log("Error: " + String(e.message).slice(0, 160)); process.exit(1); });
