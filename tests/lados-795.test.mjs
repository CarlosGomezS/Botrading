// #795 · reserva de métodos de cada lado para las parejas, y encargo a las IA cuando falta un lado
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test.afterEach(() => { process.exitCode = 0; });
const LAB = await import("../runner/caza-lab.mjs"), { pideLado } = await import("../runner/autopsia.mjs"), { FRASE_PROHIBIDA_IA } = await import("../runner/investigador.mjs"), lee = (f) => readFileSync(new URL("../runner/" + f, import.meta.url), "utf8");
const x = (n, l, q) => ({ g: { a: 1, h: 0 }, n, l, q });
test("🗄️ guarda los 12 mejores de cada lado, uno por idea; los de un lado no echan a los del otro", () => {
  const baja = Array.from({ length: 50 }, (_, i) => x("B" + i, -1, 10 + i)), R = LAB.reservaLados([x("S1 · a", 1, 1)], [...baja, x("S1 · b", 1, 3), x("S2", 1, 2), x("mixto", 0, 99), null]);
  assert.deepEqual(R.filter((y) => y.l > 0).map((y) => y.n), ["S1 · b", "S2"]); assert.equal(R.filter((y) => y.l < 0).length, 12); assert.equal(R.find((y) => y.l < 0).n, "B49"); assert.ok(!R.some((y) => y.l === 0));
  assert.deepEqual(LAB.reservaLados(R, []), R, "estable de una ronda a otra");
});
test("⚖️ solo pide un lado cuando falta de verdad, y el encargo no nombra nada del examen", () => {
  assert.equal(pideLado(null), ""); assert.equal(pideLado({ sube: 1, baja: 2 }), ""); assert.equal(pideLado({ sube: 8, baja: 10 }), "");
  const a = pideLado({ sube: 4, baja: 17 }), b = pideLado({ sube: 17, baja: 4 }); assert.match(a, /faltan de las que ganan cuando SUBE.*SOLO de compra/); assert.match(b, /faltan de las que ganan cuando BAJA.*SOLO de venta/); for (const t of [a, b]) assert.doesNotMatch(t, FRASE_PROHIBIDA_IA);
});
test("🔌 llega a las tres preguntas del consejo y al investigador; la reserva se mide solo con lo de antes del examen", () => {
  const I = lee("ia-lab.mjs"), C = lee("caza-lab.mjs"); assert.equal((I.match(/pideLado\(cl && cl\.ladosN\)/g) || []).length, 3); assert.match(lee("investigador.mjs"), /pideLado\(j\.ladosN\)/);
  assert.match(C, /if \(listo\(r\)\) \{ const l = ladoDe\(r\.ops, CORTE_OCULTO\)/); assert.match(C, /cartera\(o, M, 260, CORTE_OCULTO, 5, g\.sl\)\.ret > 0/); assert.match(C, /mem\.ladosN = \{ sube/);
});
