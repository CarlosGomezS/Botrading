// #658 · 🧪 Mejoras cuantitativas del laboratorio: asimetría/Sharpe, rotación vs_btc + histéresis + 1/ATR,
//   trailing con stop inicial y giro, velas 6 h, 5 familias nuevas, 3 filtros de régimen, semillas bajistas/neutrales,
//   hipótesis H3/H4, 3 años en investigador.yml y paridad live en hl-real.mjs sin rebajar producción.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as F from "../runner/formula.mjs";
import { cartera, caidaHoraria } from "../runner/caza-hl.mjs";
import * as H2 from "../runner/caza-hl2.mjs";
import { SEMILLAS_USUARIO, promptIA, nuevaMemoria } from "../runner/investigador.mjs";
import { HIPOTESIS } from "../runner/hipotesis.mjs";
import { CRITERIOS as CRITERIOS_PROD } from "../runner/examen.mjs";
import { listaInv, senalesInv, velasNecesarias, cumpleProduccion } from "../runner/hl-real.mjs";

function mercadoSintetico(nc, n, semilla = 17) {
  let s = semilla;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const names = ["BTC", "ETH", "SOL", "ARB", "SUI", "AVAX", "DOGE", "LINK", "ADA", "UNI"];
  const M = {}, U = [];
  for (let k = 0; k < nc; k++) {
    const c = names[k] || "C" + k;
    const C = new Float64Array(n), Hi = new Float64Array(n), Lo = new Float64Array(n), O = new Float64Array(n), V = new Float64Array(n), Fd = new Float64Array(n);
    const vol = 0.008 + k * 0.004;
    let p = 100 + k * 10;
    for (let i = 0; i < n; i++) {
      O[i] = p;
      const shock = (r() - 0.5) * 2 * vol + (i % 199 === k * 7 ? (k % 2 ? 0.12 : -0.1) : 0);
      p *= Math.exp(shock);
      C[i] = p;
      Hi[i] = Math.max(O[i], p) * (1 + r() * vol * 0.5);
      Lo[i] = Math.min(O[i], p) * (1 - r() * vol * 0.5);
      V[i] = 1000 * (0.5 + r() * (i % 73 === 0 ? 6 : 1));
      Fd[i] = ((k % 2 === 0 ? 1 : -1) * 3e-5) + (r() - 0.5) * 8e-5;
    }
    M[c] = { C, Hi, Lo, O, V, F: Fd, ultima: true };
    U.push(c);
  }
  const base23 = Date.UTC(2025, 0, 1, 23);
  const T = Array.from({ length: n }, (_, i) => base23 - (n - 1 - i) * 3600e3);
  return { M, U, T };
}

function clonaM(M, U) {
  const out = {};
  for (const c of U) {
    out[c] = {
      ...M[c],
      C: Float64Array.from(M[c].C), Hi: Float64Array.from(M[c].Hi), Lo: Float64Array.from(M[c].Lo),
      O: M[c].O ? Float64Array.from(M[c].O) : undefined, V: Float64Array.from(M[c].V), F: Float64Array.from(M[c].F),
    };
  }
  return out;
}

test("#658 · investigador.yml activa 3 años (LAB_DIAS=1100) y monedas parciales sin claves de exchange", () => {
  const yml = readFileSync(new URL("../.github/workflows/investigador.yml", import.meta.url), "utf8");
  assert.match(yml, /LAB_DIAS:\s*"1100"/);
  assert.match(yml, /LAB_PARCIALES:\s*"1"/);
  assert.doesNotMatch(yml, /HL_AGENT_KEY|HL_WALLET|BITVAVO|OKX/);
});

test("#658 · operadores asimetria y sharpe: causales, adimensionales y con signo correcto", () => {
  assert.ok(F.OP1W.includes("asimetria") && F.OP1W.includes("sharpe"));
  assert.equal(F.sinNiveles(["asimetria", ["s", "rent"], 48]), true);
  assert.equal(F.sinNiveles(["sharpe", ["s", "rent"], 72]), true);
  assert.equal(F.valida(F.normaliza({ f: ["skew", "rent", 48], lado: 1, q: 6, dir: -1, h: 4, s: 0 })).f[0], "asimetria");
  assert.equal(F.valida(F.normaliza({ f: ["ir", "rent", 72], lado: 1, q: 6, dir: 1, h: 4, s: 0 })).f[0], "sharpe");

  const n = 400, D = mercadoSintetico(5, n, 23), M2 = clonaM(D.M, D.U);
  for (const c of D.U) { M2[c].C[n - 1] *= 3; M2[c].Hi[n - 1] *= 3; M2[c].Lo[n - 1] *= 0.4; }
  for (const f of [["asimetria", ["s", "rent"], 48], ["sharpe", ["s", "rent"], 72]]) {
    const A = F.calcula(f, { ...D, n }), B = F.calcula(f, { ...D, M: M2, n });
    for (let u = 0; u < D.U.length; u++) {
      for (let i = 0; i < n - 1; i++) {
        assert.ok((A[u][i] !== A[u][i] && B[u][i] !== B[u][i]) || A[u][i] === B[u][i], `look-ahead en ${f[0]} barra ${i}`);
      }
    }
  }

  // Comprobación matemática exacta de signo: drift positivo → sharpe > 0; pico alcista aislado → asimetria > 0
  const m = 120, Cpos = new Float64Array(m), Csk = new Float64Array(m);
  let p1 = 100, p2 = 100;
  for (let i = 0; i < m; i++) {
    p1 *= Math.exp(0.005 + (i % 2 ? 0.001 : -0.001)); Cpos[i] = p1;
    p2 *= Math.exp(i === m - 5 ? 0.25 : -0.001 + (i % 2 ? 0.0005 : -0.0005)); Csk[i] = p2;
  }
  const mk = (C) => ({ C, Hi: C, Lo: C, O: C, V: new Float64Array(m).fill(1), F: new Float64Array(m) });
  const ctxS = { U: ["BTC", "A"], M: { BTC: mk(Cpos), A: mk(Csk) }, T: Array.from({ length: m }, (_, i) => i * 3600e3), n: m };
  const sh = F.calcula(["sharpe", ["s", "rent"], 48], ctxS);
  const sk = F.calcula(["asimetria", ["s", "rent"], 48], ctxS);
  assert.ok(sh[0][m - 1] > 2, "drift positivo produce sharpe positivo: " + sh[0][m - 1]);
  assert.ok(sk[1][m - 1] > 2, "pico positivo aislado produce asimetría positiva: " + sk[1][m - 1]);
});

test("#658 · cartera con peso o[5]: retrocompatible cuando se omite y conserva exposición en vs_btc / invVol", () => {
  const n = 500, D = mercadoSintetico(6, n, 31);
  const opsSin = [[50, "BTC", 1, 100, 0], [50, "ETH", -1, 100, 0], [150, "SOL", 1, 220, 0.04]];
  const opsUno = opsSin.map((o) => [...o, 1]);
  assert.deepEqual(cartera(opsSin, D.M, 10, n - 1, 5), cartera(opsUno, D.M, 10, n - 1, 5));
  assert.equal(caidaHoraria(opsSin, D.M, 10, n - 1, 5), caidaHoraria(opsUno, D.M, 10, n - 1, 5));

  // Rotación vs_btc con k=3 → plazasDe = 6, 3 cortos alt (peso 1) + 1 largo BTC (peso 3) = suma 6
  const rVs = F.valida({ f: ["cambio", ["s", "cierre"], 168], lado: 0, s: 0, rot: { cada: 168, k: 3, modo: "vs_btc" } });
  assert.ok(rVs && F.plazasDe(rVs) === 6);
  const V = F.calcula(rVs.f, { ...D, n });
  const picks = F.eligeRotacion(rVs, V, D.U, n - 1, null, { ...D, n });
  assert.equal(picks.length, 4);
  const btcLeg = picks.find((p) => p.c === "BTC");
  const alts = picks.filter((p) => p.c !== "BTC");
  assert.ok(btcLeg && btcLeg.dir === 1 && btcLeg.peso === 3);
  assert.equal(alts.length, 3);
  assert.ok(alts.every((p) => p.dir === -1 && p.peso === 1));

  // invVol asigna mayor peso a la cripto con menor ATR y conserva la suma de pesos
  const rVol = F.valida({ f: ["cambio", ["s", "cierre"], 72], lado: 1, s: 0, rot: { cada: 72, k: 3, modo: "largo", vol: 1 } });
  const pVol = F.eligeRotacion(rVol, F.calcula(rVol.f, { ...D, n }), D.U, n - 1, null, { ...D, n });
  const sumW = pVol.reduce((a, p) => a + p.peso, 0);
  assert.ok(Math.abs(sumW - 3) < 0.01, "suma de pesos invVol = k: " + sumW);
  assert.ok(pVol.some((p) => Math.abs(p.peso - 1) > 0.05), "invVol diferencia pesos según volatilidad");

  // Buffer de histéresis buf=2 reduce el número de rotaciones frente a buf=0
  const rBuf0 = F.valida({ f: ["cambio", ["s", "cierre"], 168], lado: 1, s: 0, rot: { cada: 24, k: 2, modo: "largo" } });
  const rBuf2 = F.valida({ f: ["cambio", ["s", "cierre"], 168], lado: 1, s: 0, rot: { cada: 24, k: 2, modo: "largo", buf: 2 } });
  const ctx = { ...D, n };
  const op0 = F.operaciones(rBuf0, F.calcula(rBuf0.f, ctx), D.U.map(() => 0), D.U, 200, n - 1, ctx);
  const op2 = F.operaciones(rBuf2, F.calcula(rBuf2.f, ctx), D.U.map(() => 0), D.U, 200, n - 1, ctx);
  assert.ok(op2.length > 0 && op2.length < op0.length, `buf=2 (${op2.length}) reduce rotación frente a buf=0 (${op0.length})`);
});

test("#658 · trailing soporta tr=2.5, stop inicial duro (s) y salida por giro causal", () => {
  assert.ok(F.TRS.includes(2.5));
  const rBase = F.valida({ f: ["z", ["s", "cierre"], 24], lado: 1, q: 6, dir: 1, tr: 2.5 });
  assert.ok(rBase && rBase.tr === 2.5 && rBase.s === 0 && rBase.giro === undefined);
  const rFull = F.valida({ f: ["z", ["s", "cierre"], 24], lado: 1, q: 6, dir: 1, tr: 2.5, s: 3, giro: 1 });
  assert.ok(rFull && rFull.tr === 2.5 && rFull.s === 3 && rFull.giro === 1);
  assert.match(F.describe(rFull), /trailing 2\.5 ATR o giro · stop 4 %/);

  const n = 900, D = mercadoSintetico(5, n, 41), ctx = { ...D, n };
  const V = F.calcula(rFull.f, ctx), th = F.umbralesR(V, rFull, 100, 600);
  const opsNoGiro = F.operaciones({ ...rBase, s: 3 }, V, th, D.U, 200, n - 1, ctx);
  const opsGiro = F.operaciones(rFull, V, th, D.U, 200, n - 1, ctx);
  assert.ok(opsGiro.length > 0 && opsGiro.every((o) => o[4] === 0.04), "propaga el stop inicial duro (4 %)");
  const avgDur = (L) => L.reduce((a, o) => a + (o[3] - o[0]), 0) / Math.max(1, L.length);
  assert.ok(avgDur(opsGiro) <= avgDur(opsNoGiro), "giro no alarga operaciones frente a trailing sin giro");
});

test("#658 · velasH6, 5 familias nuevas y 3 filtros nuevos: orden al final, horario y cero look-ahead", () => {
  const n = 24 * 160, D = mercadoSintetico(6, n, 53);
  const S = H2.senales(D).filter((s) => !s.v714);   /* #714 · las de trailing van detrás */
  const NUEVAS = [
    "TSMOM multi-plazo + Donchian (diario)",
    "Short Carry Hyperliquid (asimétrico)",
    "Funding negativo en caída (flujo HL)",
    "AdaptiveTrend H6 (MOM normalizado)",
    "Agotamiento de short-squeeze (corto bajista)",
  ];
  const i0 = S.findIndex((s) => s.v658);
  assert.ok(i0 > 0);
  assert.ok(S.slice(i0).every((s) => s.v658), "todas las #658 van al final sin intercalarse");
  assert.deepEqual([...new Set(S.slice(i0).map((s) => s.fam))], NUEVAS);

  // Horarios: TSMOM (lenta/diaria) solo a las 23 h UTC; H6 solo a las 5, 11, 17, 23 h UTC
  const corte = 24 * 120;
  const M2 = clonaM(D.M, D.U);
  for (const c of D.U) for (let i = corte; i < n; i++) { M2[c].C[i] *= 0.4; M2[c].Hi[i] *= 0.45; M2[c].Lo[i] *= 0.35; M2[c].V[i] *= 12; M2[c].F[i] = -M2[c].F[i] * 4; }

  for (const s of S.slice(i0)) {
    const oa = s.fn(D.M.ETH, D.T, D.M.BTC);
    const ob = s.fn(M2.ETH, D.T, M2.BTC);
    for (let i = 0; i < corte; i++) assert.equal(oa[i], ob[i], `look-ahead en ${s.fam} barra ${i}`);
    for (let i = 0; i < n; i++) {
      if (!oa[i]) continue;
      const h = new Date(D.T[i]).getUTCHours();
      if (s.lenta || s.diaria) assert.equal(h, 23, `${s.fam} solo cierra a las 23h UTC`);
      if (s.h6) assert.ok(h % 6 === 5, `${s.fam} solo cierra en velas de 6h (5/11/17/23 UTC), salió ${h}`);
    }
  }

  // velasH6 y atrH6 estrictamente causales
  const h6a = H2.velasH6(D.M.ETH, D.T), h6b = H2.velasH6(M2.ETH, D.T);
  const nAntes = h6a.i.filter((idx) => idx < corte).length;
  assert.ok(nAntes > 100);
  for (let j = 0; j < nAntes; j++) {
    assert.equal(h6a.c[j], h6b.c[j]);
    assert.equal(h6a.h[j], h6b.h[j]);
    assert.equal(h6a.l[j], h6b.l[j]);
  }
  assert.equal(H2.atrH6(D.M.ETH, D.T, corte - 1), H2.atrH6(M2.ETH, D.T, corte - 1));

  // contextoFiltros y los 3 filtros nuevos: causales y lógica correcta
  const Xa = H2.contextoFiltros(D.M, D.U), Xb = H2.contextoFiltros(M2, D.U);
  for (let i = 0; i < corte; i++) {
    assert.ok((Xa.amp[i] !== Xa.amp[i] && Xb.amp[i] !== Xb.amp[i]) || Xa.amp[i] === Xb.amp[i], `amp look-ahead en ${i}`);
    assert.equal(Xa.dispOk[i], Xb.dispOk[i], `dispOk look-ahead en ${i}`);
    assert.equal(Xa.btcUp100[i], Xb.btcUp100[i], `btcUp100 look-ahead en ${i}`);
  }
  const fAmp = H2.FILTROS["régimen amplitud (< 35 % cortos, > 55 % largos)"];
  assert.equal(fAmp(1, 0, { amp: [0.2] }), false);
  assert.equal(fAmp(-1, 0, { amp: [0.2] }), true);
  assert.equal(fAmp(1, 0, { amp: [0.7] }), true);
  assert.equal(fAmp(-1, 0, { amp: [0.7] }), false);
  const fDisp = H2.FILTROS["sin dispersión extrema (p80)"];
  assert.equal(fDisp(1, 0, { dispOk: [1] }), true);
  assert.equal(fDisp(-1, 0, { dispOk: [0] }), false);
  const fBear = H2.FILTROS["solo cortos en mercado bajista (BTC < 100 d)"];
  assert.equal(fBear(1, 0, { btcUp100: [0] }), false);
  assert.equal(fBear(-1, 0, { btcUp100: [1] }), false);
  assert.equal(fBear(-1, 0, { btcUp100: [0] }), true);
});

test("#658 · semillas de investigación, hipótesis H3/H4 y promptIA", () => {
  assert.ok(SEMILLAS_USUARIO.length >= 7, "conserva semilla 0 + 6 nuevas de investigación");
  const n = 2600, D = mercadoSintetico(6, n, 61), ctx = { ...D, n };
  for (const s of SEMILLAS_USUARIO) {
    const r = F.valida(s.r);
    assert.ok(r, "semilla válida: " + s.titulo);
    assert.equal(F.sinNiveles(r.f), true, "semilla sin niveles: " + s.titulo);
    const V = F.calcula(r.f, ctx);
    assert.equal(V.length, D.U.length);
  }

  const ids = HIPOTESIS.map((h) => h.id);
  assert.ok(ids.includes("H3-tsmom-vol-escalado") && ids.includes("H4-carry-asimetrico-hl"));
  for (const id of ["H3-tsmom-vol-escalado", "H4-carry-asimetrico-hl"]) {
    const h = HIPOTESIS.find((x) => x.id === id);
    const ops = h.ops(D);
    assert.ok(Array.isArray(ops) && ops.length > 50, id + " genera operaciones");
  }

  const p = promptIA(nuevaMemoria(), [], "mercado", null, true);
  assert.match(p, /asimetria/);
  assert.match(p, /sharpe/);
  assert.match(p, /vs_btc/);
  assert.match(p, /"buf"/);
  assert.match(p, /"vol"/);
  assert.match(p, /"giro"/);
  assert.doesNotMatch(p, /"oc"|"validacion"|"va"|motivosEx|apInfo|"ex":|aprueba/);
});

test("#658 · paridad live en hl-real.mjs y protección de producción intacta (t ≥ 3)", () => {
  // Protección de producción intacta
  assert.equal(CRITERIOS_PROD.t, 3);
  assert.equal(cumpleProduccion({ o: { n: 40, t: 1.4, ret: 0.2, pf: 1.5, dd: 0.15 }, c2: { ret: 0.1 } }), false);   /* #680 · el dinero real pide 1,5 (decisión del usuario) */
  assert.equal(cumpleProduccion({ o: { n: 40, t: 3.1, ret: 0.2, pf: 1.5, dd: 0.15 }, c2: { ret: 0.1 } }), true);

  // velasNecesarias pide 2640 para familias y filtros #658
  const S0 = H2.senales({});
  const iH6 = S0.findIndex((s) => s.h6);
  assert.equal(velasNecesarias({ x: { g: { a: iH6, f: "sin filtro", h: 24 } } }), 2640);
  assert.equal(velasNecesarias({ x: { g: { a: 0, f: "solo cortos en mercado bajista (BTC < 100 d)", h: 8 } } }), 2640);
  assert.equal(velasNecesarias({ x: { g: { a: 0, f: "sin dispersión extrema (p80)", h: 8 } } }), 2640);

  // listaInv + senalesInv para vs_btc (pesos) y trailing con stop + giro
  const rVs = F.valida({ f: ["cambio", ["s", "cierre"], 24], lado: 0, s: 0, rot: { cada: 24, k: 2, modo: "vs_btc" } });
  const rTrG = F.valida({ f: ["z", ["s", "cierre"], 24], lado: 1, q: 6, dir: 1, tr: 2.5, s: 3, giro: 1 });
  const L = listaInv({ aprobadas: [
    { k: "vs1", r: rVs, th: {}, cuar: { ok: true } },
    { k: "tg1", r: rTrG, th: { BTC: 1.5, ETH: 1.5 }, cuar: { ok: true } },
  ] });
  assert.equal(L.length, 2);
  assert.equal(L[1].g.sl, 0.04);
  assert.equal(L[1].g.giro, 1);

  const n = 400, D = mercadoSintetico(6, n, 71);
  const svVs = senalesInv({ x: L[0] }, D);
  const btcQ = svVs.quiere.find((q) => q.c === "BTC");
  assert.ok(btcQ && btcQ.dir === 1 && btcQ.peso === 2, "vs_btc emite peso=k en BTC largo");
  assert.equal(svVs.quiere.filter((q) => q.dir === -1 && q.peso === 1).length, 2, "vs_btc emite k cortos con peso=1");

  // Forzar caída fuerte en ETH para disparar giro en rTrG (lado=1, dir=1 → giro dir=-1)
  D.M.ETH.C[n - 1] = D.M.ETH.C[n - 2] * 0.6;
  const svTg = senalesInv({ x: L[1] }, D);
  assert.ok(svTg.giros.some((gz) => gz.c === "ETH" && gz.dir === -1 && gz.k === "inv:tg1"), "trailing con giro emite señal de cierre contrario");
});
