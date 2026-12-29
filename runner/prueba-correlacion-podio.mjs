// ============================================================================================
// #792 · 🧪 PRUEBA RIGUROSA DEL CONTROL DE CORRELACIÓN SOBRE EL PODIO ACTUAL (42vmv0 + 25 MÁS)
//   Reconstruye exactamente los métodos reales del podio (podioTr) y los de esperaNota con las
//   mismas señales, filtros, paradas y paridad (#790) que runner/caza-lab.mjs, y compara:
//     1) Base actual (sin control de correlación)
//     2) Con control de correlación + beta neta a BTC (runner/cartera-riesgo.mjs)
//     3) Azar equivalente (B = 100 semillas): bloquea y reduce al azar EXACTAMENTE la misma
//        proporción de entradas con el mismo multiplicador medio, para separar valor real de
//        una simple bajada mecánica de exposición.
//   Separa estrictamente ANTES del examen [260, corteOculto) (sin criptos secretas) y los
//   90 días ocultos [corteOculto, n), a costes 1× y 2×.
// ============================================================================================
process.env.PARIDAD = "1";
import { execFileSync } from "node:child_process";
import zlib from "node:zlib";
import { desdeCache, COST_EXP, STOP_SLIP, STOP_EMERG_LAB, salidaStop, turno } from "./caza-hl.mjs";
import { senales, FILTROS, contextoFiltros, atrDiario, cara, corteProhibido, PARIDAD, pesoVol, salidaReal, rehace } from "./caza-hl2.mjs";
import { secreta } from "./examen-duro.mjs";
import { preparaRetornos, simulaCarteraRiesgo, escalaRiesgoCartera } from "./cartera-riesgo.mjs";
import * as RX from "./ia-receta.mjs";
import * as FXM from "./formula.mjs";

const H = 3600e3, MAX_DUR = 720;

// PRNG determinista (Mulberry32)
function prng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Simulación de control al AZAR emparejado: en cada intento de entrada que el motor normal
// aceptaría, bloquea al azar con probabilidad pBloq y reduce con probabilidad pRed usando multMed.
export function simulaAzarEmparejado(ops, M, i0, i1, plazas, cm, { esc = 1, pBloq = 0, pRed = 0, multMed = 1, seed = 1 }) {
  const rnd = prng(seed);
  const ev = (ops || []).filter((o) => o[0] >= i0 && o[0] < i1).sort(turno(M));
  const cost = COST_EXP * cm;
  let k = 0, eq = 1, pico = 1, dd = 0;
  const ab = [], dias = new Map();
  let nTr = 0, sumW = 0, sumL = 0;
  const fin = Math.min(i1 - 1, ...[...new Set(ev.map((o) => o[1]))].map((c) => (M[c] && M[c].C ? M[c].C.length - 1 : i1 - 1)));

  for (let h = i0; h <= fin; h++) {
    for (let j = ab.length - 1; j >= 0; j--) {
      const a = ab[j], d = M[a.c];
      if (h > a.i) {
        if (h >= a.i + 2) a.fund += a.dir * ((d.F && d.F[h]) || 0);
        let r = null;
        if (a.x) {
          if (h >= a.f && a.f === a.f0) {
            r = a.dir * (a.x.px / a.p0 - 1) - (a.x.st ? STOP_SLIP * (cm - 1) : 0);
            if (!a.x.st && h + 1 <= fin) a.fund += a.dir * ((d.F && d.F[h + 1]) || 0);
          } else if (a.f !== a.f0) {
            r = salidaStop(d, h, a.p0, a.dir, STOP_EMERG_LAB, cm);
            if (r == null && h >= a.f) r = a.dir * (d.C[h] / a.p0 - 1);
          }
        } else {
          r = salidaStop(d, h, a.p0, a.dir, a.sl || STOP_EMERG_LAB, cm);
          if (r == null && h >= a.f) r = a.dir * (d.C[h] / a.p0 - 1);
        }
        if (r != null) {
          const neto = r - a.fund - 2 * cost;
          const dr = (a.w * esc / plazas) * neto;
          eq *= 1 + dr;
          if (eq < 0.001) eq = 0.001;
          const dia = Math.floor(h / 24);
          dias.set(dia, (dias.get(dia) || 0) + dr);
          nTr++; if (neto > 0) sumW += neto; else sumL += -neto;
          ab.splice(j, 1);
        }
      }
    }
    while (k < ev.length && ev[k][0] <= h) {
      const o = ev[k++];
      if (o[0] < h || ab.length >= plazas || ab.some((a) => a.c === o[1])) continue;
      const d = M[o[1]];
      if (!d || !(d.C[h] > 0)) continue;
      if (pBloq > 0 && rnd() < pBloq) continue;
      const z = o[6] || null;
      let w = z && +z.w > 0 ? +z.w : 1;
      if (pRed > 0 && rnd() < pRed) w *= multMed;
      const f0 = o[3], f = Math.min(f0, fin);
      ab.push({ i: h, c: o[1], dir: o[2], p0: d.C[h], f, f0, sl: o[4] || 0, x: z, w, fund: 0 });
    }
    let mtm = 0;
    for (const a of ab) {
      const d = M[a.c], px = d && d.C[h];
      if (!(px > 0)) continue;
      mtm += (a.w * esc / plazas) * (a.dir * (px / a.p0 - 1) - a.fund - cost);
    }
    const eqNow = Math.max(0.001, eq * (1 + mtm));
    if (eqNow > pico) pico = eqNow;
    const c = (pico - eqNow) / pico;
    if (c > dd) dd = c;
  }
  for (const a of ab) {
    const d = M[a.c], px = d && d.C[fin];
    if (!(px > 0)) continue;
    const neto = a.dir * (px / a.p0 - 1) - a.fund - 2 * cost;
    eq *= 1 + (a.w * esc / plazas) * neto;
    nTr++; if (neto > 0) sumW += neto; else sumL += -neto;
  }
  const nDias = Math.max(1, (fin - i0) / 24);
  const anual = eq > 0 ? Math.pow(eq, 365 / nDias) - 1 : -1;
  const calmar = dd > 0.005 ? anual / dd : anual > 0 ? anual / 0.005 : 0;
  const dArr = [];
  for (let d = Math.floor(i0 / 24); d <= Math.floor(fin / 24); d++) dArr.push(dias.get(d) || 0);
  const mD = dArr.reduce((a, b) => a + b, 0) / Math.max(1, dArr.length);
  const sdD = Math.sqrt(dArr.reduce((a, b) => a + (b - mD) ** 2, 0) / Math.max(1, dArr.length - 1));
  const sharpe = sdD > 1e-9 ? (mD / sdD) * Math.sqrt(365) : 0;
  return { n: nTr, ret: eq - 1, anual, dd, calmar, sharpe, pf: sumL > 0 ? sumW / sumL : 99 };
}

// Mide también el multiplicador medio real aplicado por escalaRiesgoCartera para emparejar el azar con precisión
function mideStatsRiesgo(ops, M, i0, i1, plazas, retMap, cfg) {
  const ev = (ops || []).filter((o) => o[0] >= i0 && o[0] < i1).sort(turno(M));
  let k = 0, intentos = 0, bloq = 0, red = 0, sumMult = 0;
  const ab = [];
  const fin = Math.min(i1 - 1, ...[...new Set(ev.map((o) => o[1]))].map((c) => (M[c] && M[c].C ? M[c].C.length - 1 : i1 - 1)));
  for (let h = i0; h <= fin; h++) {
    for (let j = ab.length - 1; j >= 0; j--) if (h >= ab[j].f) ab.splice(j, 1);
    while (k < ev.length && ev[k][0] <= h) {
      const o = ev[k++];
      if (o[0] < h || ab.length >= plazas || ab.some((a) => a.c === o[1])) continue;
      const d = M[o[1]];
      if (!d || !(d.C[h] > 0)) continue;
      intentos++;
      const z = o[6] || null, w0 = z && +z.w > 0 ? +z.w : 1;
      const g = escalaRiesgoCartera({ c: o[1], dir: o[2], w: w0 }, ab, retMap, h, cfg);
      if (!g.aceptar) { bloq++; continue; }
      if (g.mult < 0.99) { red++; sumMult += g.mult; }
      ab.push({ c: o[1], dir: o[2], w: w0 * g.mult, beta: g.beta, f: Math.min(o[3], fin) });
    }
  }
  return {
    intentos, bloq, red,
    pBloq: intentos ? bloq / intentos : 0,
    pRed: (intentos - bloq) ? red / (intentos - bloq) : 0,
    multMed: red ? sumMult / red : 1,
  };
}

function mediana(L) {
  const s = L.slice().sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
}

export function correPruebaPodio({ B = 80, soloKeys = null } = {}) {
  const buf = execFileSync("git", ["show", "origin/hl-datos:hl-datos.json.gz"], { maxBuffer: 60e6 });
  const raw = JSON.parse(zlib.gunzipSync(buf).toString("utf8"));
  const labJ = JSON.parse(execFileSync("git", ["show", "origin/caza-lab:caza-lab.json"], { maxBuffer: 40e6 }).toString());
  const iaJ = JSON.parse(execFileSync("git", ["show", "origin/ia-lab:ia-lab.json"], { maxBuffer: 20e6 }).toString());

  const btc = desdeCache(raw.c.BTC);
  const btcTs = [...btc.k.keys()].sort((a, b) => a - b);
  const T = [];
  for (let t = btcTs[0]; t <= btcTs[btcTs.length - 1]; t += H) T.push(t);
  const n = T.length, cut = n - 1 - 90 * 24, corte = Math.floor(n * 0.6);

  const M = {}, U = [];
  for (const [c, e] of Object.entries(raw.c)) {
    const { k, f } = desdeCache(e);
    if (k.size < 24 * 60) continue;
    const C = new Float64Array(n), V = new Float64Array(n), Hi = new Float64Array(n), Lo = new Float64Array(n), O = new Float64Array(n), F = new Float64Array(n);
    let i0 = -1, lastC = 0;
    for (let i = 0; i < n; i++) {
      const t = T[i], x = k.get(t);
      if (x && x[0] > 0) {
        if (i0 < 0) i0 = i;
        C[i] = x[0]; V[i] = x[1] || 0; Hi[i] = x[2] || x[0]; Lo[i] = x[3] || x[0]; O[i] = x[4] || x[0];
        lastC = x[0];
      } else if (i0 >= 0 && lastC > 0) { C[i] = lastC; Hi[i] = lastC; Lo[i] = lastC; O[i] = lastC; }
      const fv = f.get(t);
      if (fv != null && Number.isFinite(fv)) F[i] = fv;
    }
    if (i0 < 0 || n - i0 < 24 * 60) continue;
    M[c] = { C, V, Hi, Lo, O, F, i0 };
    U.push(c);
  }

  const X = contextoFiltros(M, U, T);
  const S = senales({ T, M, U });
  const FNk = Object.keys(FILTROS);
  const IA = (((iaJ && iaJ.cripto && iaJ.cripto.recetas) || []).map((r) => RX.validaReceta(r, FNk)).filter(Boolean)).slice(0, 200);
  for (const r of IA) S.push({ fam: "🤖 IA", p: { ia: r.id, n: r.nombre }, fn: RX.senalReceta(r), ia: r });

  const metodos = [...(labJ.podioTr || []).map((x) => ({ ...x, grp: "podio" })), ...(labJ.esperaNota || []).map((x) => ({ ...x, grp: "espera" }))];
  const filtrados = soloKeys ? metodos.filter((x) => soloKeys.includes(x.k)) : metodos;
  for (const x of filtrados) {
    for (const y of [x.g, ...((x.g && Array.isArray(x.g.eq)) ? x.g.eq : [])]) {
      for (const fx of [y && y.fx, y && y.fxb]) {
        if (!fx || !fx.r) continue;
        const r = FXM.fijaUmbral(FXM.valida(fx.r) || null, M, U, T, corte, (c) => !secreta(c));
        if (!r) continue;
        const id = "fx_" + FXM.hshTxt(JSON.stringify([r.f, r.u, r.lado, r.dir]));
        if (!S.some((s) => s.fx && s.fx.id === id)) S.push({ fam: "🧠 Invento", p: { fx: id }, fx: { id, r }, fn: FXM.senalFormula(r, M, U, T) });
      }
    }
  }
  const iaIdx = new Map(S.map((x, j) => [x.ia ? x.ia.id : null, j]).filter(([k]) => k));
  const fxIdx = new Map(S.map((x, j) => [x.fx ? x.fx.id : null, j]).filter(([k]) => k));
  const fix1 = (g) => {
    if (!g) return null;
    const z = { ...g };
    if (z.ia) { const j = iaIdx.get(z.ia); if (j == null) return null; z.a = j; }
    else if (z.fx) { const j = fxIdx.get(z.fx.id); if (j == null) return null; z.a = j; }
    if (z.iab) { const j = iaIdx.get(z.iab); if (j == null) return null; z.b = j; }
    else if (z.fxb) { const j = fxIdx.get(z.fxb.id); if (j == null) return null; z.b = j; }
    return z;
  };
  const fixG = (g) => (!g ? null : Array.isArray(g.eq) ? (g.eq.map(fix1).every(Boolean) ? { ...g, eq: g.eq.map(fix1) } : null) : fix1(g));

  const sigCache = new Map();
  const sig = (j) => {
    if (!sigCache.has(j)) {
      const o = {};
      for (const c of U) { try { o[c] = S[j].fn(M[c], T, M.BTC); } catch (e) { o[c] = new Int8Array(n); } }
      sigCache.set(j, o);
    }
    return sigCache.get(j);
  };
  const ops1 = (g) => {
    const A = sig(g.a), B = g.b != null ? sig(g.b) : null, f = FILTROS[g.f] || (() => true), ops = [];
    for (const c of U) {
      const a = A[c], b = B && B[c], re = g.tr ? rehace(M[c], T, g.tr, a, n - 1, MAX_DUR, g.sl) : null;
      let lib = 0;
      for (let i = 260 + (M[c].i0 || 0); i < n - 1; i++) {
        if (i < lib || !a[i]) continue;
        if (b) { let ok = false; for (let k = 0; k < 6 && !ok; k++) if (b[i - k] === a[i]) ok = true; if (!ok) continue; }
        if (!f(a[i], i, X, c)) continue;
        if (a[i] < 0 && corteProhibido(M.BTC, i)) continue;
        if (cara(M[c], i, a[i])) continue;
        const z = salidaReal(M[c], T, i, a[i], g.tr || 3, a, Math.min(n - 1, i + MAX_DUR), g.sl || 0);
        if (!z) continue;
        z.w = pesoVol(atrDiario(M[c], T, i));
        if (!(z.w > 0)) continue;
        if (re) z.re = re;
        ops.push([i, c, a[i], z.fin, g.sl || 0, 1, z]);
        lib = z.fin;
      }
    }
    return ops;
  };
  const opsG = (g) => (Array.isArray(g.eq) ? g.eq.flatMap(ops1).sort((p, q) => p[0] - q[0]) : ops1(g));
  const retMap = preparaRetornos(M, U);

  const resultados = [];
  for (const x of filtrados) {
    const g = fixG(x.g);
    if (!g) continue;
    const opsAll = opsG(g);
    const opsVis = opsAll.filter((o) => !secreta(o[1]));
    const esc = +x.esc > 0 ? +x.esc : 1;

    const evalTramo = (L, a, b, seed0) => {
      const base = simulaCarteraRiesgo(L, M, a, b, 5, 1, { riesgo: false, esc, retMap });
      const corr = simulaCarteraRiesgo(L, M, a, b, 5, 1, { riesgo: true, esc, retMap });
      const base2 = simulaCarteraRiesgo(L, M, a, b, 5, 2, { riesgo: false, esc, retMap });
      const corr2 = simulaCarteraRiesgo(L, M, a, b, 5, 2, { riesgo: true, esc, retMap });
      const st = mideStatsRiesgo(L, M, a, b, 5, retMap, {});
      const azCal = [], azSh = [], azDD = [], azRet = [];
      let ganaAzCal = 0, ganaAzSh = 0;
      for (let s = 0; s < B; s++) {
        const z = simulaAzarEmparejado(L, M, a, b, 5, 1, { esc, pBloq: st.pBloq, pRed: st.pRed, multMed: st.multMed, seed: seed0 + s * 31 });
        azCal.push(z.calmar); azSh.push(z.sharpe); azDD.push(z.dd); azRet.push(z.ret);
        if (corr.calmar > z.calmar) ganaAzCal++;
        if (corr.sharpe > z.sharpe) ganaAzSh++;
      }
      return {
        base: { ret: base.ret, dd: base.dd, calmar: base.calmar, sharpe: base.sharpe, n: base.n, ret2: base2.ret },
        corr: { ret: corr.ret, dd: corr.dd, calmar: corr.calmar, sharpe: corr.sharpe, n: corr.n, bloq: corr.bloqueadas, red: corr.reducidas, ret2: corr2.ret },
        azar: { calMed: mediana(azCal), shMed: mediana(azSh), ddMed: mediana(azDD), retMed: mediana(azRet), pctGanaCal: ganaAzCal / B, pctGanaSh: ganaAzSh / B },
        st,
      };
    };

    const antes = evalTramo(opsVis, 260, cut, 1001 + resultados.length * 997);
    const oc = evalTramo(opsAll, cut, n, 7001 + resultados.length * 997);
    resultados.push({ k: x.k, grp: x.grp, n: x.n, esc, antes, oc });
  }
  return resultados;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const t0 = Date.now();
  const R = correPruebaPodio({ B: 100 });
  const seg = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`\n=== PRUEBA CORRELACIÓN + BETA EN ${R.length} MÉTODOS REALES (PODIO + ESPERA) vs AZAR EMPAREJADO (B=100) (${seg}s) ===\n`);
  const f = (v) => (v * 100).toFixed(1) + "%";
  for (const r of R) {
    const a = r.antes, o = r.oc;
    console.log(`[${r.grp.toUpperCase()} ${r.k}] ${r.n.slice(0, 62)}`);
    console.log(`  ANTES (sin secretas) · Base: ret ${f(a.base.ret)} DD ${f(a.base.dd)} Cal ${a.base.calmar.toFixed(2)} Sh ${a.base.sharpe.toFixed(2)} (2× ${f(a.base.ret2)})`);
    console.log(`                       · Corr: ret ${f(a.corr.ret)} DD ${f(a.corr.dd)} Cal ${a.corr.calmar.toFixed(2)} Sh ${a.corr.sharpe.toFixed(2)} (2× ${f(a.corr.ret2)}) [bloq=${a.corr.bloq} red=${a.corr.red}]`);
    console.log(`                       · Azar: ret ${f(a.azar.retMed)} DD ${f(a.azar.ddMed)} Cal ${a.azar.calMed.toFixed(2)} Sh ${a.azar.shMed.toFixed(2)} | Corr > Azar: Cal ${Math.round(a.azar.pctGanaCal * 100)}% · Sh ${Math.round(a.azar.pctGanaSh * 100)}%`);
    console.log(`  90D OCULTOS          · Base: ret ${f(o.base.ret)} DD ${f(o.base.dd)} Cal ${o.base.calmar.toFixed(2)} | Corr: ret ${f(o.corr.ret)} DD ${f(o.corr.dd)} Cal ${o.corr.calmar.toFixed(2)} | Azar Cal ${o.azar.calMed.toFixed(2)} (Corr>Azar ${Math.round(o.azar.pctGanaCal * 100)}%)`);
  }
  const sum = (tr, fn) => R.filter((r) => fn(r[tr])).length;
  const med = (arr) => mediana(arr);
  console.log("\n=== RESUMEN AGREGADO (" + R.length + " MÉTODOS) ===");
  for (const [tit, tr] of [["ANTES DEL EXAMEN (sin secretas)", "antes"], ["90 DÍAS OCULTOS", "oc"]]) {
    const dCalBase = R.map((r) => r[tr].corr.calmar - r[tr].base.calmar);
    const dCalAzar = R.map((r) => r[tr].corr.calmar - r[tr].azar.calMed);
    const dDDBase = R.map((r) => r[tr].corr.dd - r[tr].base.dd);
    const dDDAzar = R.map((r) => r[tr].corr.dd - r[tr].azar.ddMed);
    const dShAzar = R.map((r) => r[tr].corr.sharpe - r[tr].azar.shMed);
    console.log(`\n[${tit}]`);
    console.log(`  Mejora Calmar vs Base      : ${sum(tr, (x) => x.corr.calmar > x.base.calmar)}/${R.length} (mediana ΔCalmar: ${med(dCalBase).toFixed(2)})`);
    console.log(`  Baja DD vs Base            : ${sum(tr, (x) => x.corr.dd < x.base.dd)}/${R.length} (mediana ΔDD: ${(med(dDDBase) * 100).toFixed(1)} pp)`);
    console.log(`  SUPERA AL AZAR en Calmar   : ${sum(tr, (x) => x.corr.calmar > x.azar.calMed)}/${R.length} (mediana ΔCalmar vs azar: ${med(dCalAzar).toFixed(2)}, supera >75% semillas: ${sum(tr, (x) => x.azar.pctGanaCal >= 0.75)}/${R.length})`);
    console.log(`  SUPERA AL AZAR en Sharpe   : ${sum(tr, (x) => x.corr.sharpe > x.azar.shMed)}/${R.length} (mediana ΔSharpe vs azar: ${med(dShAzar).toFixed(2)})`);
    console.log(`  SUPERA AL AZAR en DD menor : ${sum(tr, (x) => x.corr.dd < x.azar.ddMed)}/${R.length} (mediana ΔDD vs azar: ${(med(dDDAzar) * 100).toFixed(1)} pp)`);
  }
}
