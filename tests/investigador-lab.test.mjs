import { test } from "node:test";
import assert from "node:assert/strict";
import * as I from "../runner/investigador.mjs";
test("la IA aprende del laboratorio clásico SIN ver el examen oculto", () => {
  const j = { totalVistas: 5, pesos: { "RSI rebote": 1.4, "MACD": 0.3 },
    casi: [{ n: "RSI rebote {} · x", is: { ret: 0.2, pf: 1.5, opsDia: 0.5 }, b: { ret: 9.99 }, o: { ret: 7.77 }, a: { ret: 6.66 }, g: { h: 8, sl: 0.02 } }] };
  const r = I.resumenLab(j), s = JSON.stringify(r);
  assert.ok(s.includes("RSI rebote"));
  assert.ok(!s.includes("999") && !s.includes("777") && !s.includes("666"), "nunca datos del examen");
  const mem = I.nuevaMemoria(); mem.lab = r;
  const p = I.promptIA(mem, [], "", 1);
  assert.ok(p.includes("LABORATORIO CLÁSICO") && p.includes("RSI rebote"));
});
