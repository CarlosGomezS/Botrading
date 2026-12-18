// #645 · descuadres de pantalla: el resumen del dinero real usa las mismas operaciones que «Resultados», Ajustes atenúa lo que no aplica con
//   🐢 Tendencia lenta, la ficha explica el stop real (#644) y la última prueba, singular «tu método» y gráfica plana si casi no se mueve.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const h = readFileSync(new URL("../index.html", import.meta.url), "utf8");
test("pantallas cuadran", () => {
  assert.match(h, /O=L0\.fills\?operaciones\(L0\.fills,L0\.fundT&&L0\.fundT\.L\):\[\]/); assert.match(h, /aún sin analizar/);
  assert.match(h, /Solo aplica si sigues un podio/); assert.match(h, /const tnd=!k\.motor\|\|k\.motor==="tendencia"/);
  assert.match(h, /orden stop real en Hyperliquid/); assert.doesNotMatch(h, /\+281 %<\/b> en 3 años/); assert.match(h, /<b>\+462 %<\/b>/);
  assert.match(h, /condiciones de tu método: el bot espera/); assert.match(h, /lo=Math\.min\(ref\*0\.98/);   /* #647 · escala de al menos ±2 % */
});
