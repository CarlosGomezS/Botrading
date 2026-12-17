// #632 · más estricto (pedido del usuario): cuarentena de 30 días (antes 21) en el laboratorio y en el investigador, y en el podio de la app solo
//   los aprobados de verdad (los «casi» ya no salen como podio).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test("#632 · cuarentena de 30 días y podio solo con aprobados", async () => {
  assert.equal((await import("../runner/caza-lab.mjs")).CUAR_DIAS, 30); assert.equal((await import("../runner/investigador.mjs")).CUAR_DIAS, 30);
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(h, /if\(aprC\.length\)\{pod=aprC\.slice\(0,3\);tipo="apr"\}else\{pod=\[\];tipo="nada"\}/); assert.doesNotMatch(h, /21 días/);
});
