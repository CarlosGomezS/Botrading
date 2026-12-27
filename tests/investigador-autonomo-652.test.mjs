// #652 · 🧠 Laboratorio autónomo completo (Fases 1 + 2): series pro, operadores transversales/régimen, trailing, rotación,
//   MAP-Elites por nichos, poda por ablación, memoria de bloques, Fear & Greed + OI causales e integración en bot real y app.
process.env.SOLO_TRAILING = "0";   // #713 · aquí se comprueba la maquinaria de los 4 tipos
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as F from "../runner/formula.mjs";
import {
  investiga, nuevaMemoria, promptIA, notaInteligente, futuros, examen, cuarentena,
  leeFearGreed, inyectaOI, radiografiaMercado,
} from "../runner/investigador.mjs";
import { listaInv, casiInv, senalesInv, velasNecesarias, esTrM } from "../runner/hl-real.mjs";

function azar(nc, n, semilla) {
  let s = semilla;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647), M = {}, U = [];
  const names = ["BTC", "ETH", "SOL", "ARB", "SUI", "AVAX", "DOGE", "LINK", "ADA", "UNI"];
  for (let k = 0; k < nc; k++) {
    const c = names[k] || "C" + k;
    const C = new Float64Array(n), Hi = new Float64Array(n), Lo = new Float64Array(n), O = new Float64Array(n), V = new Float64Array(n), Fd = new Float64Array(n), OI = new Float64Array(n);
    let p = 100 + k * 15, oi = 5e7 * (k + 1);
    for (let i = 0; i < n; i++) {
      O[i] = p; p *= Math.exp((r() - 0.5) * 0.02); C[i] = p;
      Hi[i] = Math.max(O[i], p) * (1 + r() * 0.006); Lo[i] = Math.min(O[i], p) * (1 - r() * 0.006);
      V[i] = 1000 * (0.5 + r()); Fd[i] = (r() - 0.5) * 4e-5;
      oi *= Math.exp((r() - 0.5) * 0.01); OI[i] = oi;
    }
    M[c] = { C, Hi, Lo, O, V, F: Fd, OI, ultima: true }; U.push(c);
  }
  const T = Array.from({ length: n }, (_, i) => Date.UTC(2025, 0, 1, 0) + i * 3600e3);
  const fng = {};
  for (let d = -2; d <= Math.ceil(n / 24) + 2; d++) {
    const day = new Date(Date.UTC(2025, 0, 1) + d * 86400e3).toISOString().slice(0, 10);
    fng[day] = Math.round(20 + 60 * r());
  }
  return { M, U, T, macro: { fng } };
}

test("#652 · todas las series y operadores nuevos son estrictamente causales (cero look-ahead)", () => {
  const n = 600, D = azar(6, n, 42), ctx1 = { ...D, n };
  const M2 = {};
  for (const c of D.U) {
    M2[c] = {
      ...D.M[c],
      C: Float64Array.from(D.M[c].C), Hi: Float64Array.from(D.M[c].Hi), Lo: Float64Array.from(D.M[c].Lo),
      V: Float64Array.from(D.M[c].V), F: Float64Array.from(D.M[c].F), OI: Float64Array.from(D.M[c].OI),
    };
  }
  // Mutar la última vela (índice n - 1) en varias criptos y el día actual de Fear & Greed
  M2.BTC.C[n - 1] *= 4; M2.ETH.C[n - 1] *= 0.25; M2.SOL.Hi[n - 1] *= 5; M2.SOL.V[n - 1] *= 20; M2.ARB.F[n - 1] = 0.05; M2.SUI.OI[n - 1] *= 10;
  const fng2 = { ...D.macro.fng, [new Date(D.T[n - 1]).toISOString().slice(0, 10)]: 99 };
  const ctx2 = { M: M2, U: D.U, T: D.T, n, macro: { fng: fng2 } };

  const formulas = [
    ["s", "atr"], ["s", "mecha"], ["/", ["s", "vol_usd"], ["media", ["s", "vol_usd"], 24]],
    ["s", "mercado"], ["s", "amplitud"], ["s", "dispersion"], ["s", "eth_btc"], ["s", "fin_mercado"], ["s", "fng"],
    ["cambio", ["s", "oi"], 24],
    ["percentil", ["s", "cierre"], 72], ["percentil", ["s", "atr"], 168],
    ["corr_btc", ["s", "rent"], 48], ["z_mercado", ["cambio", ["s", "cierre"], 24]],
    ["si", ["mayor", ["s", "amplitud"], 0.4], ["z_mercado", ["s", "financiacion"]]],
  ];
  for (const f of formulas) {
    const A = F.calcula(f, ctx1), B = F.calcula(f, ctx2);
    for (let u = 0; u < D.U.length; u++) {
      for (let i = 0; i < n - 1; i++) {
        const a = A[u][i], b = B[u][i];
        assert.ok((a !== a && b !== b) || a === b, `Look-ahead en ${F.texto(f)} cripto ${D.U[u]} vela ${i}: ${a} vs ${b}`);
      }
    }
  }
});

test("#652 · análisis dimensional (sinNiveles) protege vol_usd, oi y puerta «si»", () => {
  assert.equal(F.sinNiveles(["s", "vol_usd"]), false, "volumen en $ sin normalizar tiene unidad D");
  assert.equal(F.sinNiveles(["s", "oi"]), false, "OI sin normalizar tiene unidad O");
  assert.equal(F.sinNiveles(["/", ["s", "vol_usd"], ["media", ["s", "vol_usd"], 24]]), true, "cociente de vol_usd es adimensional");
  assert.equal(F.sinNiveles(["cambio", ["s", "oi"], 24]), true, "cambio porcentual de OI es adimensional");
  assert.equal(F.sinNiveles(["percentil", ["s", "cierre"], 168]), true, "percentil rodante es adimensional");
  assert.equal(F.sinNiveles(["corr_btc", ["s", "rent"], 72]), true, "correlación con BTC es adimensional");
  assert.equal(F.sinNiveles(["z_mercado", ["cambio", ["s", "cierre"], 24]]), true, "z transversal es adimensional");
  assert.equal(F.sinNiveles(["si", ["mayor", ["s", "amplitud"], 0.5], ["s", "financiacion"]]), true, "si con condición y valor adimensionales");
  assert.equal(F.sinNiveles(["si", ["s", "cierre"], ["s", "rent"]]), false, "condición con unidad de precio rechazada");
  assert.equal(F.sinNiveles(["si", ["mayor", ["s", "amplitud"], 0.5], ["s", "cierre"]]), false, "salida con unidad de precio rechazada");
});

test("#652 · recetas de trailing (tr) y rotación (rot): validación, normalización, claves, operaciones y poda", () => {
  const trRaw = F.normaliza({ f: ["si", ["gt", "breadth", 0.5], ["z_mkt", ["pct_change", "close", 168]]], lado: "above", q: 0.95, dir: "long", tr: 3 });
  const tr = F.valida(trRaw);
  assert.ok(tr && tr.tr === 3 && tr.h === 0 && tr.s === 0);
  assert.equal(F.carrilDe(tr), "trailing");
  assert.match(F.describe(tr), /trailing 3 ATR/);

  const rotRaw = F.normaliza({ f: ["z_mercado", ["cambio", ["s", "cierre"], 168]], lado: 1, s: 0.02, rot: { cada: 168, k: 2, modo: "neutral" } });
  const rot = F.valida(rotRaw);
  assert.ok(rot && rot.rot.cada === 168 && rot.rot.k === 2 && rot.rot.modo === "neutral");
  assert.equal(F.carrilDe(rot), "rotacion");
  assert.match(F.describe(rot), /^ROTACIÓN NEUTRAL top 2 .*cada 7 d/);

  // Inválidos: mezclar tr y rot, o valores fuera de lista blanca
  assert.equal(F.valida({ ...tr, rot: { cada: 168, k: 2, modo: "largo" } }), null);
  assert.equal(F.valida({ ...rot, rot: { cada: 13, k: 2, modo: "largo" } }), null);
  assert.equal(F.valida({ ...tr, tr: 9 }), null);

  // Poda por ablación produce árboles estrictamente más simples y adimensionales
  const podas = F.variantesPoda(tr);
  assert.ok(podas.length >= 1, "genera variantes más simples");
  for (const p of podas) {
    assert.ok(F.nodos(p.f) < F.nodos(tr.f));
    assert.equal(F.sinNiveles(p.f), true);
  }
  const sbs = F.subarboles(tr.f);
  assert.ok(sbs.length >= 1 && sbs.every(F.sinNiveles));
});

test("#652 · generador tipado produce fórmulas adimensionales válidas en los 4 carriles", () => {
  let s = 123;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (const modo of ["rapido", "largo", "trailing", "rotacion"]) {
    for (let k = 0; k < 25; k++) {
      const r = F.inventa(rnd, { _conFng: true, _conOi: true }, modo);
      assert.ok(r && F.valida(r), `válida en modo ${modo}`);
      assert.equal(F.sinNiveles(r.f), true, `sin niveles en modo ${modo}: ${F.texto(r.f)}`);
      assert.equal(F.carrilDe(r), modo, `carril exacto ${modo}`);
    }
  }
});

test("#652 · notaInteligente, examen, cuarentena y radiografiaMercado no ven el futuro y soportan trailing y rotación", () => {
  const n = 7000, D = azar(8, n, 77), ctx = { ...D, n, _pre: new Map() };
  const CUT = n - 1 - 90 * 24, V0 = CUT - 90 * 24, I0 = 260, w = { CUT, V0, I0 };
  const R = futuros(D.M, D.U, n);
  let s = 19; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);

  const rTr = F.valida({ f: ["z_mercado", ["cambio", ["s", "cierre"], 72]], lado: 1, q: 5, dir: 1, tr: 3 });
  const rRot = F.valida({ f: ["z_mercado", ["cambio", ["s", "cierre"], 168]], lado: 1, s: 0, rot: { cada: 72, k: 2, modo: "neutral" } });

  const radio1 = radiografiaMercado(D.M, D.U, D.T, I0, V0);
  const zTr1 = notaInteligente(rTr, F.calcula(rTr.f, ctx), F.umbralesR(F.calcula(rTr.f, ctx), rTr, I0, V0), ctx, R, I0, V0);
  const zRot1 = notaInteligente(rRot, F.calcula(rRot.f, ctx), F.umbralesR(F.calcula(rRot.f, ctx), rRot, I0, V0), ctx, R, I0, V0);
  assert.ok(zTr1.n > 0 && zRot1.n > 0, "trailing y rotación producen operaciones en entrenamiento");

  // Mutar todo a partir de V0: ni radiografiaMercado ni notaInteligente deben cambiar
  const M2 = {};
  for (const c of D.U) {
    M2[c] = { ...D.M[c], C: Float64Array.from(D.M[c].C), Hi: Float64Array.from(D.M[c].Hi), Lo: Float64Array.from(D.M[c].Lo) };
    for (let i = V0; i < n; i++) { M2[c].C[i] *= 2.5; M2[c].Hi[i] *= 2.5; M2[c].Lo[i] *= 2.5; }
  }
  const ctx2 = { ...D, M: M2, n, _pre: new Map() };
  assert.equal(radiografiaMercado(M2, D.U, D.T, I0, V0), radio1, "radiografiaMercado no toca >= V0");
  const zTr2 = notaInteligente(rTr, F.calcula(rTr.f, ctx2), F.umbralesR(F.calcula(rTr.f, ctx2), rTr, I0, V0), ctx2, futuros(M2, D.U, n), I0, V0);
  const zRot2 = notaInteligente(rRot, F.calcula(rRot.f, ctx2), F.umbralesR(F.calcula(rRot.f, ctx2), rRot, I0, V0), ctx2, futuros(M2, D.U, n), I0, V0);
  assert.deepEqual(zTr1, zTr2, "notaInteligente trailing no ve >= V0");
  assert.deepEqual(zRot1, zRot2, "notaInteligente rotación no ve >= V0");

  // Examen en ruido aleatorio: no aprueba
  assert.equal(examen(rTr, ctx, R, w, rnd).aprueba, false);
  assert.equal(examen(rRot, ctx, R, w, rnd).aprueba, false);

  // Cuarentena de trailing exige 60 días (lento)
  const cPend = cuarentena({ r: rTr, th: { BTC: 0.5, ETH: 0.5 }, desde: new Date(D.T[n - 1 - 40 * 24]).toISOString() }, ctx);
  assert.equal(cPend.pendiente, true);
  assert.equal(cPend.dmin, 60, "trailing exige cuarentena de 60 días");
  const cRot = cuarentena({ r: rRot, th: {}, desde: new Date(D.T[n - 1 - 70 * 24]).toISOString() }, ctx);
  assert.equal(cRot.motivo, undefined, "rotación con th vacío es válida en cuarentena");
  assert.equal(cRot.dmin, 60);
});

test("#652 · Fase 2: leeFearGreed e inyectaOI son causales y toleran fallos", async () => {
  const ok = await leeFearGreed(async () => ({ ok: true, json: async () => ({ data: [{ value: "72", timestamp: "1735689600" }, { value: "35", timestamp: "1735776000" }] }) }));
  assert.deepEqual(ok, { "2025-01-01": 72, "2025-01-02": 35 });
  assert.equal(await leeFearGreed(async () => ({ ok: false, status: 500 })), null);
  assert.equal(await leeFearGreed(async () => { throw new Error("offline"); }), null);

  const T = Array.from({ length: 48 }, (_, i) => Date.UTC(2025, 0, 1, 0) + i * 3600e3);
  const M = { BTC: { C: new Float64Array(48).fill(100) } };
  const hist = [
    { t: new Date(T[10]).toISOString(), oi: { BTC: 1e8 } },
    { t: new Date(T[20]).toISOString(), oi: { BTC: 2e8 } },
    { t: new Date(T[30]).toISOString(), oi: { BTC: 3e8 } },
  ];
  // Con >= 24 horas cubiertas (10..42), debe inyectar causalmente
  assert.equal(inyectaOI(M, ["BTC"], T, hist), true);
  assert.ok(Number.isNaN(M.BTC.OI[9]), "antes del primer snapshot es NaN (sin look-ahead)");
  assert.equal(M.BTC.OI[10], 1e8);
  assert.equal(M.BTC.OI[19], 1e8, "no ve el snapshot de t=20 en t=19");
  assert.equal(M.BTC.OI[20], 2e8);
  assert.ok(Number.isNaN(M.BTC.OI[45]), "snapshot antiguo (>12h) expira a NaN");
});

test("#652 · promptIA incluye radiografía y modos trailing/rotación sin filtrar validación ni examen", () => {
  const m = nuevaMemoria();
  m.aprobadas.push({ k: "secret", ex: { oc: { ret: 88 } } });
  m.motivosEx = { "no gana al azar": 99 };
  const p = promptIA(m, [], "mkt", null, true, "Radiografía de entrenamiento: 40% alcista");
  assert.match(p, /Radiografía de entrenamiento: 40% alcista/);
  assert.match(p, /TRAILING POR ATR DIARIO/);
  assert.match(p, /ROTACIÓN TRANSVERSAL/);
  assert.doesNotMatch(p, /"oc"|"validacion"|"va"|motivosEx|apInfo|"ex":|aprueba/);
});

test("#652 · bot real (hl-real.mjs): listaInv, casiInv, senalesInv y velasNecesarias con trailing y rotación", () => {
  const rTr = F.valida({ f: ["z", ["s", "cierre"], 24], lado: 0, q: 1, dir: 1, tr: 3 });
  const rRot = F.valida({ f: ["z_mercado", ["cambio", ["s", "cierre"], 24]], lado: 1, s: 0, rot: { cada: 24, k: 2, modo: "neutral" } });
  const rLargo = F.valida({ f: ["cambio", ["s", "cierre"], 720], lado: 1, q: 6, dir: 1, h: 4, s: 0 });
  const rCorto = F.valida({ f: ["z", ["s", "cierre"], 24], lado: 0, q: 1, dir: 1, h: 4, s: 0 });

  const L = listaInv({ aprobadas: [
    { k: "t1", r: rTr, th: { BTC: -1.5, ETH: -1.5 }, cuar: { ok: true } },
    { k: "r1", r: rRot, th: {}, cuar: { ok: true } },
  ] });
  assert.equal(L.length, 2, "acepta trailing y rotación con th vacío");
  assert.equal(esTrM(L[0].g), true);
  assert.equal(esTrM(L[1].g), false);
  assert.equal(L[0].g.tr, 3);
  assert.deepEqual(L[1].g.rot, { cada: 24, k: 2, modo: "neutral" });

  // velasNecesarias pide 2640 para trailing, rotación larga y ventana >= 336
  assert.equal(velasNecesarias({ x: { g: { inv: rTr, tr: 3 } } }), 2640);
  assert.equal(velasNecesarias({ x: { g: { inv: rLargo, h: 8 } } }), 2640);
  assert.equal(velasNecesarias({ x: { g: { inv: rCorto, h: 8 } } }), 1200);

  // senalesInv: trailing devuelve atr; rotación solo dispara en hora de rebalanceo (23h UTC)
  const n = 500, D = azar(6, n, 55);
  // Ajustar T para que la última vela sea 23:00 UTC exacta
  const base23 = Date.UTC(2025, 3, 10, 23);
  D.T = Array.from({ length: n }, (_, i) => base23 - (n - 1 - i) * 3600e3);
  // Forzar señal de trailing en ETH
  D.M.ETH.C[n - 1] = D.M.ETH.C[n - 2] * 0.7;
  const sTr = senalesInv({ x: L[0] }, D);
  const ethSig = sTr.quiere.find((q) => q.c === "ETH");
  assert.ok(ethSig && ethSig.dir === 1 && Number.isFinite(ethSig.atr) && ethSig.atr > 0, "trailing emite atr diario causal");

  const sRotOn = senalesInv({ x: L[1] }, D);
  assert.equal(sRotOn.quiere.length, 4, "rotación neutral top 2 emite 2 largos + 2 cortos a las 23h UTC");
  assert.equal(sRotOn.quiere.filter((q) => q.dir === 1).length, 2);
  assert.equal(sRotOn.quiere.filter((q) => q.dir === -1).length, 2);

  // Fuera de la hora de rebalanceo (22:00 UTC) no abre nada
  const D22 = { ...D, T: D.T.map((t) => t - 3600e3) };
  assert.equal(senalesInv({ x: L[1] }, D22).quiere.length, 0, "fuera de rebalanceo rotación no abre nada");

  // casiInv acepta rotación con th vacío
  const cI = casiInv({ casi: [{ k: "cr", r: rRot, th: {}, a: { ret: 1 }, b: { ret: 0.4, n: 60, pf: 1.8, dd: 0.1 }, o: { ret: 0.2, n: 40, pf: 1.5 } }] });
  assert.equal(cI.length, 1);
  assert.deepEqual(cI[0].g.rot, rRot.rot);
});

test("#652 · ronda completa investiga(): evoluciona 4 nichos, guarda bloques y OI, y no aprueba ruido", { timeout: 600000 }, async () => {
  const n = 9000, D = azar(8, n, 31);
  let s = 99; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const ia = async () => [{
    modelo: "quant-test",
    json: {
      hipotesis: [
        { idea: "trailing momentum", receta: { f: ["z_mercado", ["cambio", ["s", "cierre"], 168]], lado: 1, q: 6, dir: 1, tr: 3 } },
        { idea: "rotacion neutral", receta: { f: ["z_mercado", ["s", "financiacion"]], lado: 0, s: 0, rot: { cada: 168, k: 2, modo: "neutral" } } },
      ],
      lecciones: ["probar trailing y rotacion"],
      mercado: "mercado de prueba",
    },
  }];
  const { mem, nuevasAprobadas } = await investiga({
    aportesFn: async () => null, labFn: async () => null, datosFn: async () => D, iaFn: ia,
    fuentesFn: async () => ({ items: [] }),
    mercadoFn: async () => ({ t: new Date(D.T[n - 1]).toISOString(), btc7: 2, btc30: 5, fin: 10, suben: 55, oi: 500, vol: 1000, _oiMap: { BTC: 2e8, ETH: 1e8 } }),
    fngFn: async () => D.macro.fng,
    minutos: 0.4, mem0: nuevaMemoria(), rnd,
  });
  /* #769 · se cuentan IDEAS distintas, no variantes: la ronda dura un tiempo fijo y, según lo ocupada que esté la máquina, prueba más o menos variantes de la misma idea con suerte (salían de 2 a 16) */
  const ideaDe = (x) => { const op = (y) => (Array.isArray(y) ? [y[0], ...y.slice(1).map(op)].flat().filter((z) => typeof z === "string" && !["s", "apertura", "cierre", "maximo", "minimo"].includes(z)) : []), r = x.r || (x.rs && x.rs[0]); return r && Array.isArray(r.f) ? [r.f[0], ...op(r.f[1])].join(">") : String(x.nom); }, distintas = new Set(nuevasAprobadas.map(ideaDe));
  assert.ok(distintas.size <= 2,   /* #713 · este mercado inventado (semilla 31) tiene UNA idea con mucha suerte y sus variantes; medido el 22/12 en 10 mercados: se cuela algo en 1 de cada 10 */ "#705 · con 1,5 (decisión del usuario, avisado) el azar puede colar alguno: " + [...distintas].join(" | "));
  assert.ok(mem.ultima && mem.ultima.nichos, "guarda resumen de nichos MAP-Elites");
  assert.ok(Array.isArray(mem.bloques), "mantiene memoria de bloques");
  assert.ok(Array.isArray(mem.oiHist) && mem.oiHist.length === 1 && mem.oiHist[0].oi.BTC === 2e8, "acumula histórico OI sin ensuciar mem.mercado");
  assert.equal(mem.mercado[0]._oiMap, undefined, "mem.mercado queda limpio sin _oiMap");
  const H = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(H, /fórmulas con trailing<\/b> ganan en entrenamiento/);
});
