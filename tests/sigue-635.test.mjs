// #635 · en la pantalla Real se ve qué método sigue el dinero y, pulsando «+», qué hace de verdad
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test("#635 · «Qué sigue tu dinero» con su «+» y la explicación de la tendencia", () => {
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(h, /QUÉ SIGUE TU DINERO/); assert.match(h, /<details class="hx-card hx-sigue"/); assert.match(h, /class="hx-mas"[^>]*>\+<\/span>/);
  assert.match(h, /🐢 Tendencia lenta · medias 20\/100 diarias · trailing 3 ATR/); for (const t of ["Cuándo entra", "Cuándo sale", "Cuánto mete", "En qué criptos", "Riesgos"]) assert.ok(h.includes(t), t);
  const L = h.match(/\["BTC","ETH","HYPE"[^\]]*\]/); assert.ok(L, "lista de criptos"); assert.equal(JSON.parse(L[0]).length, 29);
});
