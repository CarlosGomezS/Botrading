// v2.0 · #570 · FASE 1 · las métricas de investigación miden lo que dicen (con mercados de control: sin ventaja y con ventaja)
import test from "node:test";
import assert from "node:assert/strict";
import * as Q from "../runner/investigacion.mjs";
import { series, COINS } from "./r6/hl-mercados.mjs";

const N = 24 * 400, T0 = Date.UTC(2025, 0, 6);   // 400 días (empieza en lunes)
export function mercado(tipo, seed = 1, nh = N) { const { R, FU } = series(tipo, seed, nh), M = {};
  COINS.forEach((c, j) => { const C = new Float64Array(nh); let p = 100; for (let i = 0; i < nh; i++) { p *= Math.exp(R[j][i]); C[i] = p; } M[c] = { C, O: Float64Array.from(C, (x, i) => (i ? C[i - 1] : x)), Hi: Float64Array.from(C, (x) => x * 1.001), Lo: Float64Array.from(C, (x) => x * 0.999), F: Float64Array.from(FU[j]) }; });
  return { M, U: COINS, T: Array.from({ length: nh }, (_, i) => T0 + i * 3600e3) }; }
// un método sencillo de inercia: si una cripto se movió > 2 % en 6 h, entra a favor 12 h
const inercia = (M, U, i0, i1) => { const o = []; for (const c of U) { const C = M[c].C; for (let i = Math.max(i0, 10); i < i1 - 13; i += 1) { const r = C[i] / C[i - 6] - 1; if (Math.abs(r) > 0.02) { o.push([i, c, r > 0 ? 1 : -1, i + 12]); i += 12; } } } return o.sort((a, b) => a[0] - b[0]); };

test("#570 · utilidades: normal e inversa, estadísticos de una serie diaria", () => {
  for (const p of [0.01, 0.2, 0.5, 0.9, 0.999]) assert.ok(Math.abs(Q.phi(Q.phiInv(p)) - p) < 1e-3);
  const e = Q.estadisticos([0.01, -0.005, 0.01, -0.005, 0.01, -0.005, 0.01, -0.005, 0.01, -0.005, 0.01, -0.005]); assert.ok(e.ret > 0 && e.maxDD > 0 && e.maxDD < 0.01 && e.sharpe > 0 && e.bloques6.length === 6);
});

test("#570 · bootstrap por bloques: distingue una media positiva de una nula", () => { const r = Q.azarFijo(3), g = () => { let s = 0; for (let k = 0; k < 12; k++) s += r(); return s - 6; };
  const pos = Array.from({ length: 500 }, () => 0.002 + 0.01 * g()), cero = Array.from({ length: 500 }, () => 0.01 * g());
  assert.ok(Q.bootstrapBloques(pos).pPositiva > 0.95); const z = Q.bootstrapBloques(cero).pPositiva; assert.ok(z > 0.02 && z < 0.98, "media nula: no concluyente " + z);
});

test("#570 · azar equivalente (el mismo método desplazado en el tiempo): con ventaja real p baja; sin ventaja, no", () => {
  const A = mercado("inercia_fuerte", 1), i1 = N - 1, a = Q.azarEquivalente(inercia(A.M, A.U, 200, i1), A.M, 200, i1, { B: 60 });
  assert.ok(a.p < 0.05 && a.real > a.p95Azar, JSON.stringify(a));   // con ventaja: mejor que el 95 % de sus copias desplazadas (aunque los costes se coman la ganancia)
  // sin ventaja, p tiene que repartirse al azar: en 4 mercados distintos, como mucho uno por debajo de 0,05 (por pura suerte pasa 1 de cada 20)
  const ps = ["normal", "colas", "garch", "saltos"].map((t, k) => { const B = mercado(t, 2 + k); return Q.azarEquivalente(inercia(B.M, B.U, 200, i1), B.M, 200, i1, { B: 60, seed: k + 1 }).p; });
  assert.ok(ps.filter((p) => p < 0.05).length <= 1, JSON.stringify(ps));
});

test("#570 · walk-forward con purga: elige con el PASADO y mide en el pliegue siguiente", () => { const r = Q.azarFijo(5);
  const buena = Array.from({ length: 700 }, () => 0.003 + 0.01 * (r() - 0.5)), mala = Array.from({ length: 700 }, () => -0.001 + 0.01 * (r() - 0.5));
  const w = Q.walkForward([{ id: "buena", dias: buena }, { id: "mala", dias: mala }]); assert.equal(w.pliegues.length, 6); assert.equal(w.mismaEleccion, 1); assert.ok(w.positivos >= 5 && w.fuera.ret > 0);
});

test("#570 · número efectivo de pruebas: 10 copias casi iguales cuentan como ~1; 10 independientes, como ~10", () => { const r = Q.azarFijo(7), base = Array.from({ length: 400 }, () => r() - 0.5);
  const copias = Array.from({ length: 10 }, () => base.map((x) => x + 0.01 * (r() - 0.5))), indep = Array.from({ length: 10 }, () => Array.from({ length: 400 }, () => r() - 0.5));
  assert.ok(Q.nEfectivoCorr(copias) < 1.2); assert.ok(Q.nEfectivoCorr(indep) > 8);
});

test("#570 · Deflated Sharpe: cuantas más pruebas independientes, más exigente", () => {
  const a = Q.deflatedSharpe({ sr: 0.1, n: 365, nPruebas: 1, varSR: 0.002 }), b = Q.deflatedSharpe({ sr: 0.1, n: 365, nPruebas: 1000, varSR: 0.002 });
  assert.ok(a.dsr > 0.95 && b.dsr < a.dsr && b.sr0 > 0, JSON.stringify([a, b]));
});

test("#570 · PBO: con puro ruido elegir al mejor es una moneda al aire (~0,5); con una buena de verdad entre ruido, bajo", () => { const r = Q.azarFijo(11), ruido = () => Array.from({ length: 480 }, () => r() - 0.5);
  const p1 = Q.pbo(Array.from({ length: 12 }, ruido)).pbo; assert.ok(p1 > 0.2 && p1 < 0.8, "ruido: " + p1);
  const p2 = Q.pbo([Array.from({ length: 480 }, () => 0.08 + r() - 0.5), ...Array.from({ length: 11 }, ruido)]).pbo; assert.ok(p2 < 0.15, "con ventaja: " + p2);
});

test("#570 · regímenes: solo usan el pasado (cambiar el futuro no cambia la etiqueta de hoy)", () => { const A = mercado("tendencia_regimenes", 2, 24 * 120), n = 24 * 120, R1 = Q.regimenes(A.M, A.U, n);
  const B = { ...A.M }; for (const c of A.U) { const C = Float64Array.from(A.M[c].C); for (let i = 24 * 90; i < n; i++) C[i] *= 1.5; B[c] = { ...A.M[c], C }; } const R2 = Q.regimenes(B, A.U, n);
  for (const d of ["tend", "vol", "disp", "corr"]) for (let i = 0; i < 24 * 90 - 1; i++) assert.equal(R1[d][i], R2[d][i], `${d} en ${i}`);
  assert.ok(new Set(R1.tend.filter((x) => x >= 0)).size >= 3, "detecta varias tendencias");
});

test("#570 · estudios exploratorios: la financiación relativa que de verdad anticipa caídas se ve; en un mercado sin ella, no", () => {
  const A = mercado("financiacion_predice", 1), B = mercado("normal", 1), ea = Q.exploratorio(A.M, A.U, A.T, 400, N - 30), eb = Q.exploratorio(B.M, B.U, B.T, 400, N - 30);
  assert.ok(ea.financiacion_relativa.mediaDia < 0 && ea.financiacion_relativa.pPositiva < 0.05, JSON.stringify(ea.financiacion_relativa)); assert.equal(eb.financiacion_relativa.dias, 0, "sin financiación: no hay nada que medir (no se inventa una señal)"); assert.equal(eb.financiacion_relativa.mediaDia, null);
  assert.equal(ea.dia_semana.dias.length, 7); assert.ok(Number.isFinite(ea.fin_de_semana.diferenciaHora));
});

test("#570 · veredicto de robustez: pasar las comprobaciones «en la muestra» NO basta (en mercados sin ventaja el mejor de 1.500 las pasa)", () => {
  const enMuestra = { boot: { pPositiva: 0.99 }, wf: { positivos: 5, fuera: { ret: 0.2 } }, reg: { resumen: { regimenesConDatos: 10, regimenesPositivos: 9 } }, est: { maxDD: 0.1 }, azar: { p: 0.01 }, c2: { ret: 0.1 } };
  assert.match(Q.robustez({ ...enMuestra, dsr: { dsr: 0 } }, 0.8).veredicto, /probablemente suerte/);
  assert.match(Q.robustez({ ...enMuestra, dsr: { dsr: 0.1 } }, 0.1).veredicto, /indicios/);
  assert.match(Q.robustez({ ...enMuestra, dsr: { dsr: 0.99 } }, 0.05).veredicto, /posible ventaja real/);
  assert.match(Q.robustez({ ...enMuestra, boot: { pPositiva: 0.5 }, azar: { p: 0.5 }, dsr: { dsr: 0.99 } }, 0.05).veredicto, /suerte/, "sin lo necesario, tampoco");
});

test("#573 · 2D/2E/2F · subperiodos, sensibilidad, cartera (solo informe) y estudios nuevos: beta, asimetría y cambio de correlación", () => {
  const sp = Q.subperiodos(Array.from({ length: 300 }, (_, i) => (i < 200 ? 0.002 : -0.003))); assert.equal(sp.tercios.length, 3); assert.equal(sp.positivos, 2, "gana en 2 de 3 tercios");
  assert.deepEqual(Q.sensibilidad(0.2, [0.15, -0.05]).todosGanan, false); assert.equal(Q.sensibilidad(0.2, [0.1, 0.15]).caidaRelativa, 0.5);
  const r = Q.azarFijo(4), a = Array.from({ length: 200 }, () => r() - 0.5), b = a.map((x) => x + 0.01 * (r() - 0.5)), c = Array.from({ length: 200 }, () => r() - 0.5);
  const K = Q.carteraInforme([{ id: "a", dias: a }, { id: "copia de a", dias: b }, { id: "c", dias: c }]); assert.ok(K.corrMax > 0.95, "detecta que dos son la misma apuesta"); assert.equal(K.correlacion.length, 3); assert.equal(Q.carteraInforme([{ id: "solo", dias: a }]), null);
  const A = mercado("normal", 3), e = Q.exploratorio(A.M, A.U, A.T, 400, N - 30); for (const k of ["beta_btc", "asimetria", "cambio_correlacion"]) assert.ok(e[k] && e[k].que, k);
  assert.ok(e.beta_btc.dias > 100 && e.cambio_correlacion.semanas > 20);
});
