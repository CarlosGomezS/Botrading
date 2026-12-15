// #607 · 💸 el coste real usa el valor típico (mediana): unos pocos cierres a mano o stops a otra hora no son coste
import test from "node:test";
import assert from "node:assert/strict";
const E = await import("../runner/estudio.mjs");

test("costes reales: cierres raros (a mano, stops) no inflan el coste por lado", () => {
  const H = 3600e3, T = Array.from({ length: 20 }, (_, i) => 1.7e12 + i * H), C = Float64Array.from(T, () => 100), M = { X: { C } };
  const f = (i, side, dir, px) => ({ coin: "X", time: T[i] + 60e3, side, dir, px: String(px), sz: "1", fee: String(px * 0.00045) });
  const fills = [f(2, "A", "Open Short", 99.97), f(3, "A", "Open Short", 99.97), f(4, "A", "Open Short", 99.97),
    f(6, "B", "Close Short", 100.02), f(7, "B", "Close Short", 100.02), f(8, "B", "Close Short", 104)];   // el último: cerrado a mano tras un movimiento del 4 %
  const c = E.costesReales(fills, M, T);
  assert.ok(c.cierra.media > 1, "la media sí se dispara");
  assert.ok(c.porLadoReal < 0.095, "pero el coste típico por lado queda en ≈0,07 %: " + c.porLadoReal);
  assert.match(c.veredicto, /prudente|acierta/);
});
