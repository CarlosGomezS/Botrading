import { test } from "node:test";
import assert from "node:assert/strict";
import { senales, FILTROS, amplitud } from "../runner/caza-hl2.mjs";
// datos sintéticos de 1 h: una cripto que cae fuerte y sin parar (mercado bajista), BTC plano, financiación positiva
const n = 24 * 200, T0 = Date.UTC(2026, 0, 1), T = Array.from({ length: n }, (_, i) => T0 + i * 3600e3);
const serie = (f, fin = 0.00004) => { const C = Float64Array.from({ length: n }, (_, i) => f(i)); return { C, Hi: C.map((x) => x * 1.002), Lo: C.map((x) => x * 0.998), F: new Float64Array(n).fill(fin) }; };
const BAJA = serie((i) => 100 * Math.exp(-i / 2000) * (1 + 0.01 * Math.sin(i / 7))), BTC = serie((i) => 50000 * (1 + 0.003 * Math.sin(i / 50)), 0);
const NUEVAS = ["Tendencia adaptativa (velas de 6 h)", "Momento multi-plazo + ruptura de 20 días (diario)", "Corto cobrando financiación (media de 10 días, bajo su media de 50)", "Debilidad o fuerza contra BTC (14 días)"];
test("#670 · las 4 familias nuevas existen, van al final y dan CORTOS en una caída continua", () => {
  const S = senales({}), fams = S.filter((s) => !s.v658 && !s.v714).map((s) => s.fam);
  for (const f of NUEVAS) assert.ok(fams.includes(f), f);
  assert.ok(fams.lastIndexOf(NUEVAS[3]) === fams.length - 1, "al final antes de #671, sin mover índices");
  for (const s of S.filter((x) => NUEVAS.includes(x.fam))) { const o = s.fn(BAJA, T, BTC); let cortos = 0, largos = 0; for (const v of o) { if (v < 0) cortos++; if (v > 0) largos++; }
    assert.ok(cortos > 0, s.fam + " " + JSON.stringify(s.p) + " debería dar cortos"); assert.equal(largos, 0, s.fam + " no debería comprar en una caída"); }
});
test("#670 · sin mirar el futuro: cambiar el final no cambia las señales anteriores", () => {
  const S = senales({}).filter((x) => NUEVAS.includes(x.fam)), corte = n - 24 * 20;
  const B2 = { ...BAJA, C: Float64Array.from(BAJA.C, (x, i) => (i >= corte ? x * 3 : x)) }; B2.Hi = B2.C.map((x) => x * 1.002); B2.Lo = B2.C.map((x) => x * 0.998);
  for (const s of S) { const a = s.fn(BAJA, T, BTC), b = s.fn(B2, T, BTC); for (let i = 0; i < corte - 1; i++) assert.equal(a[i], b[i], s.fam + " mira el futuro en " + i); }
});
test("#670 · filtro de amplitud: < 35 % solo cortos, > 55 % solo largos, sin dato no abre", () => {
  const f = FILTROS["a favor de la amplitud del mercado (% sobre su media de 20 días)"];
  assert.equal(f(1, 0, { amp: [0.2] }), false); assert.equal(f(-1, 0, { amp: [0.2] }), true);
  assert.equal(f(1, 0, { amp: [0.8] }), true); assert.equal(f(-1, 0, { amp: [0.8] }), false);
  assert.equal(f(1, 0, { amp: [0.45] }), true); assert.equal(f(-1, 0, {}), false);
  const M = {}, U = []; for (let k = 0; k < 6; k++) { M["C" + k] = BAJA; U.push("C" + k); }
  const A = amplitud(M, T, U); assert.ok(A[n - 1] < 0.35, "todas cayendo → amplitud baja"); assert.ok(Number.isNaN(A[10]), "sin 20 días aún no hay dato");
});
