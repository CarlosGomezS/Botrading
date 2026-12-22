// #650 · 📚 familias de operaciones largas: todas al final (no mueven índices), en velas diarias y sin mirar el futuro
import test from "node:test";
import assert from "node:assert/strict";
const H2 = await import("../runner/caza-hl2.mjs");
const n = 24 * 400, T = Array.from({ length: n }, (_, i) => Date.UTC(2025, 0, 1) + i * 3600e3), mk = (f) => { const C = Float64Array.from({ length: n }, (_, i) => f(i)); return { C, Hi: C.map((x) => x * 1.01), Lo: C.map((x) => x * 0.99), V: new Float64Array(n).fill(1), F: Float64Array.from({ length: n }, (_, i) => Math.sin(i / 500) * 1e-4) }; };
const NUEVAS = ["Supertrend lento (diario)", "Momento de serie temporal (diario)", "Ruptura del rango semanal", "RSI corto a favor de tendencia (diario)", "Sobreextensión diaria (z)", "Pinchazo parabólico, corto", "Financiación extrema 72 h, contra (diario)", "Ruptura con financiación en contra (cortos atrapados)", "Tendencia cobrando financiación (carry)", "Ratio contra BTC estirado (diario)"];
const F670 = ["Tendencia adaptativa (velas de 6 h)", "Momento multi-plazo + ruptura de 20 días (diario)", "Corto cobrando financiación (media de 10 días, bajo su media de 50)", "Debilidad o fuerza contra BTC (14 días)"];   /* #670 · van detrás */
test("van al final, las de trailing marcadas, y solo dan señal al cierre del día", () => {
  const S = H2.senales({}), i0 = S.findIndex((x) => x.fam === NUEVAS[0]), bloque = S.slice(i0).filter((x) => !F670.includes(x.fam) && !x.v658 && !x.v714);
  assert.ok(i0 > 0); assert.deepEqual([...new Set(bloque.map((x) => x.fam))], NUEVAS);
  assert.ok(S.slice(0, i0).every((x) => !NUEVAS.includes(x.fam))); assert.ok(S.filter((x) => NUEVAS.slice(0, 3).includes(x.fam)).every((x) => x.lenta));
  const B = mk((i) => 100 * (1 + 0.3 * Math.sin(i / 2000))), d = mk((i) => 50 * (1 + 0.5 * Math.sin(i / 1500)) * (1 + 0.05 * Math.sin(i / 90)));
  for (const x of bloque) { const o = x.fn(d, T, B); for (let i = 0; i < n; i++) if (o[i]) assert.equal(new Date(T[i]).getUTCHours(), 23, x.fam); }
});
test("no miran el futuro: cambiar lo que pasa después no cambia la señal de antes", () => {
  const S = H2.senales({}), i0 = S.findIndex((x) => x.fam === NUEVAS[0]), bloque = S.slice(i0).filter((x) => !F670.includes(x.fam) && !x.v658 && !x.v714), f = (i) => 50 * (1 + 0.5 * Math.sin(i / 1500)) * (1 + 0.05 * Math.sin(i / 90)), corte = 24 * 250;
  const B = mk((i) => 100 * (1 + 0.3 * Math.sin(i / 2000))), a = mk(f), b = mk((i) => (i < corte ? f(i) : f(i) * 0.3));
  for (const x of bloque) { const oa = x.fn(a, T, B), ob = x.fn(b, T, B); for (let i = 0; i < corte - 1; i++) assert.equal(oa[i], ob[i], x.fam + " " + i); }
});
test("filtro nuevo: a favor de BTC (media de 100 días)", () => { const F = H2.FILTROS["a favor de BTC (media de 100 días)"]; assert.equal(F(1, 0, { btcUp100: [1] }), true); assert.equal(F(1, 0, { btcUp100: [0] }), false); assert.equal(F(-1, 0, { btcUp100: [0] }), true); });
