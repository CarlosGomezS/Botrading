// #618 · 🧪 experimentos del estudio: «proteger ganancias» y «fórmulas en dólares» (solo miden; el bot no cambia)
import test from "node:test";
import assert from "node:assert/strict";
const E = await import("../runner/estudio.mjs");

test("protege: al llegar a +act a favor, sale si devuelve la fracción dev de lo ganado; decide con el cierre de cada vela (sin mirar el futuro)", () => {
  const M = { X: { C: [100, 101, 103, 105, 102, 99, 98] } };
  assert.ok(Math.abs(E.protege([[0, "X", 1, -0.02, 6]], M, 0.04, 0.5)[0][3] - 0.02) < 1e-9, "sale a 102 en vez de 98");
  assert.equal(E.protege([[0, "X", 1, -0.02, 6]], M, 0.06, 0.5)[0][3], -0.02, "si nunca llega a +6 %, igual que antes");
  const C = { Y: { C: [100, 96, 94, 97, 100, 101] } };
  assert.ok(Math.abs(E.protege([[0, "Y", -1, 0.01, 5]], C, 0.05, 1)[0][3] - 0.01 - 0.01) < 1e-9, "en tablas (corto): sale a 100 y no a 101");
});

test("escalaDe: marca constantes en dólares y división por Bitcoin sin porcentaje", () => {
  assert.deepEqual(E.escalaDe(["menor", 0.28, ["s", "minimo"]]), { dolares: true, btcSuelto: false });
  assert.deepEqual(E.escalaDe(["/", ["s", "precio"], ["s", "btc"]]), { dolares: false, btcSuelto: true });
  assert.deepEqual(E.escalaDe(["/", ["cambio6h", ["s", "precio"]], ["cambio6h", ["s", "btc"]]]), { dolares: false, btcSuelto: false });
});
