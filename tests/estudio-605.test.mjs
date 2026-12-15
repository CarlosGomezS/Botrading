// #605 · el estudio de 3 años tardó 97 min solo en bajar la historia y la 2.ª parte (diversidad, costes) no llegó a acabar en 160 min.
import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
test("estudio: tiempo suficiente para las dos partes (≥ 300 min) y por debajo del máximo de GitHub (360)", () => {
  const y = readFileSync(new URL("../.github/workflows/estudio.yml", import.meta.url), "utf8");
  const job = +y.match(/timeout-minutes:\s*(\d+)/)[1], paso = +y.match(/timeout (\d+) node/)[1] / 60;
  assert.ok(job >= 300 && job < 360, "job " + job); assert.ok(paso >= 300 && paso < job, "paso " + paso); });
