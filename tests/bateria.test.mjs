// #600 · la batería rápida solo se salta las simulaciones pesadas del laboratorio, y nunca cuando cambia algo que ellas cargan
import test from "node:test";
import assert from "node:assert/strict";
const B = await import("./bateria.mjs");
test("elige la completa si cambia el laboratorio, los propios archivos pesados o no se sabe qué cambió; la rápida si solo cambia dinero real o la app", () => {
  for (const f of ["runner/caza-lab.mjs", "runner/caza-hl.mjs", "runner/examen.mjs", "tests/r6/hl-azar.mjs", "tests/fase1-lab.test.mjs", "package.json", "tests/bateria.mjs"]) assert.equal(B.elige([f]).nivel, "completa", f);
  assert.equal(B.elige(null).nivel, "completa"); assert.equal(B.elige(["x"], true).nivel, "completa");
  assert.equal(B.elige(["runner/hl-real.mjs", "index.html", "tests/hl-mundo.mjs", ".github/workflows/hl-orden.yml"]).nivel, "rápida");
});
test("la rápida solo deja fuera las 4 simulaciones pesadas (las de dinero real, app y privacidad van siempre)", () => {
  assert.equal(B.PESADAS.length, 4); for (const f of B.PESADAS) assert.match(f, /lab/);
});
