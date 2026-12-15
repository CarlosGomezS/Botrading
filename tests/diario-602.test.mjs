// #602 · el diario solo junta líneas repetidas de la misma ronda (≤ 10 min); dos rondas distintas conservan cada una sus líneas
import test from "node:test";
import assert from "node:assert/strict";
const { mezcla } = await import("../runner/diario.mjs");
test("una revisión a mano a las 8:54 no se come las líneas iguales de la ronda de las 8:02", () => {
  const t0 = Date.UTC(2026, 11, 15, 7, 2), t1 = Date.UTC(2026, 11, 15, 7, 54), x = "💧 🔎 3 cumplen la idea";
  const L = mezcla([[t0, x, 1]], [[t1, "💧 🖐️ Revisión a mano: la has pedido tú desde la app"], [t1 + 1000, x]], t1 + 2000);
  assert.deepEqual(L.filter((l) => l[1] === x).map((l) => l[0]), [t0, t1 + 1000]);
});
test("las repeticiones dentro de la misma ronda (minutos) se siguen juntando", () => {
  const t0 = Date.UTC(2026, 11, 15, 7, 2), x = "💧 algo"; const L = mezcla([[t0, x, 1]], [[t0 + 3 * 60e3, x]], t0 + 4 * 60e3);
  assert.equal(L.length, 1); assert.equal(L[0][2], 2); assert.equal(L[0][0], t0 + 3 * 60e3);
});
