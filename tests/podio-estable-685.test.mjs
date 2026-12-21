import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { ordenEstable } from "../runner/caza-lab.mjs";
import * as HL from "../runner/hl-real.mjs";
const m = (k, calmar) => ({ k, calmar });
test("#685 · orden estable: solo adelanta si su Calmar es ≥ 20 % mejor; los nuevos entran por Calmar con la misma regla", () => {
  const prev = new Map([["a", 0], ["b", 1], ["c", 2]]), k = (L) => L.map((x) => x.k).join("");
  assert.equal(k(ordenEstable([m("b", 3.1), m("a", 3.0), m("c", 1)], prev)), "abc", "b no adelanta a a por décimas");
  assert.equal(k(ordenEstable([m("b", 4), m("a", 3.0), m("c", 1)], prev)), "bac", "b es un 33 % mejor: adelanta");
  assert.equal(k(ordenEstable([m("a", 3), m("b", 2), m("c", 1), m("n", 5)], prev)), "nabc", "un nuevo claramente mejor sube al 1.º");
  assert.equal(k(ordenEstable([m("a", 3), m("b", 2), m("c", 1), m("n", 2.1)], prev)), "abcn".replace("cn", "nc"), "un nuevo un poco mejor que el 3.º no adelanta al 2.º");
});
test("#685 · margen para salir (1,2) y permanencia de 7 días en el laboratorio; el dinero real no suelta el suyo hasta 1,2", () => {
  const L = fs.readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8"), R = fs.readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8");
  assert.match(L, /const SALIDA_T = 1\.2, PERMANENCIA_DIAS = 7, ADELANTA = 1\.2/);
  assert.match(L, /if \(gana && r\.okA && r\.okB && \(\+r\.o\.t \|\| 0\) >= SALIDA_T\)/);
  assert.match(L, /if \(gana && Number\.isFinite\(dias\) && dias < PERMANENCIA_DIAS\)/);
  assert.match(L, /!\(x\.cuar && x\.cuar\.n > 0 && x\.cuar\.ret < 0\)/, "si su cartera de 1.000 € pierde, no hay margen");
  assert.match(L, /mem\.aprobadas = ordenEstable\(mem\.aprobadas, prevIdx, ADELANTA\);/);
  assert.equal(HL.T_SALIDA_REAL, 1.2);
  assert.match(R, /sigue\(listaFijo\) \|\| \(lista\.length \?/);
  const ap = { k: "a", n: "A", g: { a: 0, h: 24 }, o: { n: 90, t: 1.3, pf: 1.3, ret: 0.02, dd: 0.05 }, c2: { ret: 0.01 } };
  assert.equal(HL.cumpleProduccion(ap), false, "uno nuevo con 1,3 no entra");
  assert.equal(HL.cumpleProduccion(ap, { ...HL.CRITERIOS_REAL, t: HL.T_SALIDA_REAL }), true, "pero el que ya sigue, con 1,3, se queda");
});
