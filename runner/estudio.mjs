// ============================================================================================
// #592 · 🔬 ESTUDIO DEL LABORATORIO (solo informe: nunca toca dinero, ni el laboratorio, ni su caché)
// Lo pidió el usuario para decidir cómo mejorar el laboratorio. Mide, con los MISMOS métodos candidatos del investigador:
//   1) 📜 MÁS HISTORIA (~3 años): los umbrales de cada método se calculan como en el laboratorio (últimos 540 días, antes de la
//      validación) y se aplican también a los ~2 años ANTERIORES, que el laboratorio nunca ha visto (incluyen mercados alcistas).
//   2) 🧬 DIVERSIDAD: cuánto se parecen los resultados DIARIOS de los candidatos (correlación) y en cuántas «ideas» de verdad se agrupan.
//   3) 💸 COSTES REALES: con tus operaciones reales de Hyperliquid, comisión y deslizamiento medios frente a lo que supone el laboratorio.
//      Solo se publican PORCENTAJES y RECUENTOS (nunca importes, criptos de tus operaciones, direcciones ni fechas).
//   4) 🌐 MÁS CRIPTOS: cuántas criptos cumplen hoy las reglas del laboratorio si se descargan todas (sin el límite de 20 nuevas por ronda)
//      y cómo les va a los candidatos con todas ellas.
// Publica estudio.json en la rama pública «estudio».
// ============================================================================================
import { execSync } from "node:child_process";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
const env = (k) => (process.env[k] || "").trim(), REPO = env("GITHUB_REPOSITORY") || "CarlosGomezS/Botrading", TOKEN = env("GITHUB_TOKEN");
const H = 3600e3, log = (...a) => console.log(...a), COSTE_LAB = 0.00095;
export const deps = { fetch: (...a) => globalThis.fetch(...a) };

// correlación de Pearson de dos series (mismo largo); null si alguna no varía
export function correlacion(a, b) { const n = Math.min(a.length, b.length); if (n < 10) return null; let sa = 0, sb = 0; for (let i = 0; i < n; i++) { sa += a[i]; sb += b[i]; }
  const ma = sa / n, mb = sb / n; let c = 0, va = 0, vb = 0; for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; c += x * y; va += x * x; vb += y * y; }
  return va > 0 && vb > 0 ? +(c / Math.sqrt(va * vb)).toFixed(3) : null; }
// agrupa los métodos cuyos resultados diarios se parecen (correlación ≥ lim): cuántas ideas DISTINTAS hay de verdad
export function grupos(nombres, C, lim = 0.7) { const g = nombres.map((_, i) => i), raiz = (i) => (g[i] === i ? i : (g[i] = raiz(g[i])));
  for (let i = 0; i < nombres.length; i++) for (let j = i + 1; j < nombres.length; j++) if (C[i][j] != null && C[i][j] >= lim) g[raiz(i)] = raiz(j);
  const m = new Map(); nombres.forEach((n, i) => { const r = raiz(i); m.set(r, [...(m.get(r) || []), n]); }); return [...m.values()].sort((a, b) => b.length - a.length); }
// resumen de una lista de operaciones [entrada, cripto, dir, resultado, …]
export function resume(tr) { const s = tr.reduce((p, q) => p + q[3], 0); return { n: tr.length, media: tr.length ? +((s / tr.length) * 100).toFixed(2) : null, gana: tr.length ? Math.round((tr.filter((q) => q[3] > 0).length / tr.length) * 100) : null, suma: +(s * 100).toFixed(1) }; }
// 💸 costes reales: comisión (fee / importe) y deslizamiento frente al cierre de la vela anterior (el precio al que entra el laboratorio)
export function costesReales(fills, M, T) { const t0 = T[0], idx = (t) => Math.floor((t - t0) / H), ab = [], ci = [], com = [];
  for (const f of Array.isArray(fills) ? fills : []) { const px = +f.px, sz = +f.sz, d = M[f.coin]; if (!(px > 0 && sz > 0)) continue; if (+f.fee >= 0) com.push(+f.fee / (px * sz));
    const i = idx(Math.floor(+f.time / H) * H) - 1; if (!d || i < 0 || i >= T.length || !(d.C[i] > 0)) continue; const ref = d.C[i], sl = f.side === "B" ? px / ref - 1 : 1 - px / ref;
    if (Math.abs(sl) > 0.05) continue;   // si el precio se ha movido más de un 5 % no es deslizamiento (p. ej. un stop que saltó horas después)
    (/^Open/.test(String(f.dir)) ? ab : /^Close/.test(String(f.dir)) ? ci : []).push(sl); }
  const med = (a) => (a.length ? +((a.reduce((p, q) => p + q, 0) / a.length) * 100).toFixed(3) : null), mediana = (a) => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y); return +(b[Math.floor(b.length / 2)] * 100).toFixed(3); };
  const lado = (a) => ({ n: a.length, media: med(a), mediana: mediana(a) }), comision = med(com), abre = lado(ab), cierra = lado(ci);
  const real = comision != null && abre.mediana != null ? +(comision + (abre.mediana + (cierra.mediana ?? abre.mediana)) / 2).toFixed(3) : null;   // #607 · valor típico (mediana): un cierre a mano o un stop a otra hora no es coste
  return { fills: (fills || []).length, comision, abre, cierra, porLadoReal: real, porLadoLab: +(COSTE_LAB * 100).toFixed(3), veredicto: real == null ? "sin datos suficientes" : real > COSTE_LAB * 100 * 1.25 ? "el laboratorio es OPTIMISTA: lo real cuesta más" : real < COSTE_LAB * 100 * 0.8 ? "el laboratorio es prudente: lo real cuesta menos" : "el laboratorio acierta con los costes" }; }

// régimen de Bitcoin en cada hora: alcista (> +10 % en 30 días), bajista (< −10 %) o lateral
const regimen = (B, i) => { if (i < 720 || !(B[i - 720] > 0)) return "lateral"; const x = B[i] / B[i - 720] - 1; return x > 0.1 ? "alcista" : x < -0.1 ? "bajista" : "lateral"; };

async function candidatos() { const r = await deps.fetch(`https://raw.githubusercontent.com/${REPO}/investigador/investigador.json?t=${Date.now()}`, { signal: AbortSignal.timeout(60000) }); if (!r.ok) throw new Error("no he podido leer el investigador (HTTP " + r.status + ")");
  const v = await r.json(); return (v.casi || []).filter((c) => c && c.r).map((c) => ({ k: c.k, r: c.r, nom: c.titulo ? "🧠 " + c.titulo : String(c.nom || "").slice(0, 120), oculto: c.o && Number.isFinite(+c.o.ret) ? +(+c.o.ret * 100).toFixed(1) : null })); }   /* #596 · MEDIO-02 · TODOS los candidatos (antes solo los que ganaban en el examen oculto); su resultado oculto va aparte, sin decidir nada */
async function universoLab() { try { const r = await deps.fetch(`https://raw.githubusercontent.com/${REPO}/caza-lab/caza-lab.json?t=${Date.now()}`, { signal: AbortSignal.timeout(60000) }); const j = await r.json(); return Array.isArray(j.criptos) ? j.criptos : []; } catch (e) { return []; } }

// mide cada candidato en unos datos: umbrales como el laboratorio (últimos 540 días, antes de la validación) y operaciones en TODO el periodo
// #618 · 🧪 EXPERIMENTO «PROTEGER GANANCIAS» (solo medir; el bot no cambia): con cada operación de la historia, qué habría pasado si al llegar a
//   +act a favor se sale cuando devuelve la fracción «dev» de lo máximo ganado (dev = 1 → salir en tablas, «break-even»). Se decide con el CIERRE de cada
//   vela de 1 h (lo que el bot ve), así que nunca mira el futuro. Aproximado: no cuenta la financiación de las horas que ya no se estaría dentro ni la plaza
//   que quedaría libre antes. Resultado por operación, igual que «total».
// #618 · 🧪 EXPERIMENTO «FÓRMULAS EN DÓLARES»: marca si la fórmula compara con una cantidad fija en dólares (menor/mayor con un número) o divide por el
//   precio de Bitcoin sin pasarlo a porcentaje. Se mira después si esas fórmulas aguantan peor en el tiempo (semestres en negativo) que las demás.
export const escalaDe = (f) => { const t = JSON.stringify(f || ""); return { dolares: /\["(menor|mayor)",-?\d/.test(t), btcSuelto: /\["\/",.*\["s","btc"\]\]/.test(t) && !/\["cambio[^"]*",\["s","btc"\]/.test(t) }; };
export const PROTEGE = [[0.03, 0.5], [0.04, 0.5], [0.06, 0.5], [0.03, 1], [0.05, 1]];
export function protege(tr, M, act, dev) { return tr.map((q) => { const [i0, c, dir, r, fin] = q, C = M[c] && M[c].C, p0 = C && C[i0]; if (!(p0 > 0) || !(C[fin] > 0)) return q;
  let mx = 0; for (let i = i0 + 1; i < fin; i++) { if (!(C[i] > 0)) continue; const f = dir * (C[i] / p0 - 1); mx = Math.max(mx, f); if (mx >= act && f <= mx * (1 - dev)) return [i0, c, dir, r + (f - dir * (C[fin] / p0 - 1)), i]; }
  return q; }); }
export async function mide(D, cands, F, cartera) { const { M, U, T } = D, n = T.length, ctx = { M, U, n, T }, ini540 = Math.max(0, n - 540 * 24), I0 = ini540 + 260, CUT = n - 1 - 90 * 24, V0 = CUT - 90 * 24, B = M.BTC.C, out = [];
  for (const c of cands) { const r = F.valida(c.r); if (!r) continue; const V = F.calcula(r.f, ctx), th = F.umbralesR(V, r, I0, V0), o = F.operaciones(r, V, th, U, 260, n - 1, ctx), pl = Math.max(5, F.plazasDe(r));   /* #712 · con sus datos (trailing y rotación) y sus plazas */
    const z = cartera(o.map((q) => q.slice()), M, 260, n - 1, pl, 0, 1, { detalle: true }), tr = z.trades || [], seis = [];
    for (let a = 260; a < n - 1; a += 182 * 24) { const b = Math.min(n - 1, a + 182 * 24); seis.push({ desde: new Date(T[a]).toISOString().slice(0, 7), btc: B[a] > 0 ? +((B[b] / B[a] - 1) * 100).toFixed(0) : null, ...resume(tr.filter((q) => q[0] >= a && q[0] < b)) }); }
    out.push({ k: c.k, nom: c.nom, oculto: c.oculto ?? null, dir: r.dir > 0 ? "LARGO" : "CORTO", h: F.HS[r.h], total: resume(tr), anteriorConUmbralReciente: resume(tr.filter((q) => q[0] < ini540)),   /* #596 · MEDIO-04 · NO es «fuera de muestra cronológico»: la misma regla, con sus umbrales de hoy, aplicada a los años anteriores */ lab540: resume(tr.filter((q) => q[0] >= ini540)),
      alcista: resume(tr.filter((q) => regimen(B, q[0]) === "alcista")), lateral: resume(tr.filter((q) => regimen(B, q[0]) === "lateral")), bajista: resume(tr.filter((q) => regimen(B, q[0]) === "bajista")), semestres: seis,
      protege: PROTEGE.map(([act, dev]) => { const t2 = protege(tr, M, act, dev); return { act, dev, total: resume(t2), alcista: resume(t2.filter((q) => regimen(B, q[0]) === "alcista")), lateral: resume(t2.filter((q) => regimen(B, q[0]) === "lateral")), bajista: resume(t2.filter((q) => regimen(B, q[0]) === "bajista")), semestresNeg: seis.map((x) => x.desde).filter((d, k) => { const a = 260 + k * 182 * 24, b = Math.min(n - 1, a + 182 * 24), z2 = resume(t2.filter((q) => q[0] >= a && q[0] < b)); return z2.n && z2.media < 0; }).length }; }),   /* #618 · 🧪 */
      escala: escalaDe(r.f),   /* #618 · 🧪 ¿usa precios sueltos o constantes en dólares? */
      dias: z.dias ? Array.from(z.dias).slice(-Math.min(z.dias.length, 540)) : [] }); }
  return out; }

export async function estudio(parcial = async () => {}) { const F = await import("./formula.mjs"), HLm = await import("./caza-hl.mjs"), { cartera } = HLm, out = { t: new Date().toISOString(), v: 1 };
  const cands = await candidatos(), lab = await universoLab(); log(`🔬 ${cands.length} candidatos del investigador · el laboratorio usa ${lab.length} criptos`);
  // 1) 📜 ~3 años con las MISMAS criptos que el laboratorio
  process.env.ESTUDIO = "1"; process.env.ESTUDIO_HUECO = "72"; process.env.WF_DIAS = env("ESTUDIO_DIAS") || "1100";   /* #595 · la historia antigua de OKX tiene algún hueco: el estudio admite hasta 72 h (el laboratorio, 6) */ process.env.ESTUDIO_PAG = String(Math.ceil((+process.env.WF_DIAS * 24) / 100) + 5); process.env.ESTUDIO_SOLO = lab.join(",");
  try { const D = await HLm.datos(() => {}); const m = await mide(D, cands, F, cartera), B = D.M.BTC.C, n = D.T.length, h = { alcista: 0, lateral: 0, bajista: 0 }; for (let i = 260; i < n; i++) h[regimen(B, i)]++;
    out.historia = { dias: Math.round(n / 24), desde: new Date(D.T[0]).toISOString().slice(0, 10), criptos: D.U.length, faltan: lab.filter((c) => !D.U.includes(c)), horasRegimen: h, metodos: m.map(({ dias, ...x }) => x) };
    log(`📜 historia: ${out.historia.dias} días con ${D.U.length} criptos`);
 } catch (e) { out.historia = { error: String(e.message).slice(0, 120) }; log("📜 historia: " + out.historia.error); }
  try { await parcial({ ...out, parcial: 1 }); } catch (e) { log("No he podido publicar la primera parte: " + String(e.message).slice(0, 80)); }   // #593 · lo importante (historia y costes) se publica ya, por si la 2.ª parte no llega
  process.env.ESTUDIO_N = env("ESTUDIO_N2") || "45";   // #593 · la 2.ª parte, como mucho las 45 criptos con más volumen (antes 100: no cabía en el tiempo)
  // 4) 🌐 todas las criptos que cumplen hoy las reglas del laboratorio (540 días, sin el límite de 20 nuevas por ronda) + 2) 🧬 diversidad
  process.env.WF_DIAS = "540"; process.env.ESTUDIO_PAG = "135"; process.env.ESTUDIO_HUECO = "6"; delete process.env.ESTUDIO_SOLO;   /* #595 · la 2.ª parte, con las MISMAS reglas que el laboratorio */
  try { const D = await HLm.datos(() => {}); const m = await mide(D, cands, F, cartera);
    // 3) 💸 costes reales (#595 · con los datos de 540 días: cubren todas tus operaciones y no dependen de la historia larga)
    const yo = env("HL_WALLET").toLowerCase(); if (/^0x[0-9a-f]{40}$/.test(yo)) { try { const r = await deps.fetch("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "userFillsByTime", user: yo, startTime: D.T[0], aggregateByTime: true }), signal: AbortSignal.timeout(30000) });
        const fills = r.ok ? await r.json() : null; out.costes = Array.isArray(fills) ? costesReales(fills, D.M, D.T) : { veredicto: "no he podido leer tus operaciones (HTTP " + r.status + ")" }; } catch (e) { out.costes = { veredicto: "no he podido leer tus operaciones" }; } }
    else out.costes = { veredicto: "sin la cartera configurada" };
    log(`💸 costes: ${out.costes.veredicto}`);
    out.criptos = { analizadas: D.U.length, muestraMax: +process.env.ESTUDIO_N || null, elegiblesPorVolumen: D.elegibles ?? null,   /* #596 · MEDIO-03 · «analizadas», no «cumplen» (la muestra se limita a las de más volumen) */ lab: lab.length, nuevas: D.U.filter((c) => !lab.includes(c)).length, metodos: m.map((x) => ({ k: x.k, nom: x.nom, todas: x.lab540 })) };
    const L = m.filter((x) => x.dias.length > 30), C = L.map((a) => L.map((b) => correlacion(a.dias, b.dias)));
    out.parecido = { nombres: L.map((x) => x.nom), matriz: C, grupos: grupos(L.map((x) => x.nom), C, 0.7), lim: 0.7 };
    log(`🌐 criptos analizadas que cumplen las reglas: ${D.U.length} de ${D.elegibles ?? "?"} con volumen (el laboratorio usa ${lab.length}) · 🧬 ${out.parecido.grupos.length} ideas distintas entre ${L.length} candidatos`); } catch (e) { out.criptos = { error: String(e.message).slice(0, 120) }; log("🌐 " + out.criptos.error); }
  return out; }

async function guarda(o) { const A = "estudio.json", R = "estudio"; if (!TOKEN) { writeFileSync(A, JSON.stringify(o, null, 1)); log("Guardado en " + A); return; }
  const pub = path.join(process.cwd(), ".pubest"); rmSync(pub, { recursive: true, force: true }); mkdirSync(pub); writeFileSync(path.join(pub, A), JSON.stringify(o, null, 1));
  const g = (c) => execSync(`git -C "${pub}" ${c}`, { stdio: "pipe" }); g(`init -q -b ${R}`); g('config user.name "bot-trading"'); g('config user.email "bot-trading@users.noreply.github.com"'); g("add " + A); g(`commit -q -m "estudio ${o.t}"`);
  for (let i = 0; i < 4; i++) { try { g(`push -q -f https://x-access-token:${TOKEN}@github.com/${REPO}.git ${R}`); log("🔬 Estudio publicado en la rama «estudio»."); return; } catch (e) { await new Promise((r) => setTimeout(r, 4000)); } }
  throw new Error("no he podido publicar el estudio"); }
if (process.argv[1] && process.argv[1].endsWith("estudio.mjs")) estudio(guarda).then(guarda).catch((e) => { console.log("Error: " + String(e.message).split("\n")[0].slice(0, 160)); process.exit(1); });
