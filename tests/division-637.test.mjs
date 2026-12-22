// #637 · la app separa los podios (clásico, investigador y trailing, con puestos 4.º–6.º), los candidatos con trailing llevan 🐢, los inventos
//   del investigador también tienen cartera ficticia, el chat sabe qué es el trailing y los informes resumen qué sigue el dinero
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test("#637 · podios separados, tortuga, ficticio en todos, chat e informes", () => {
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8"), inv = readFileSync(new URL("../runner/investigador.mjs", import.meta.url), "utf8");
  for (const t of ["🏆 Podio clásico", "🐢 Podio con trailing", "🏆 Puestos 4.º a 6.º", "🐢 Candidatos con trailing", "🏆 Candidatos clásicos"]) assert.ok(h.includes(t), t); assert.ok(!h.includes("🧠 Podio del investigador"), "#638 · dos podios: el investigador va en el clásico"); assert.match(h, /const aprC=\[\.\.\.apr,\.\.\.\(\(X\.inv&&X\.inv\.aprobadas\)\|\|\[\]\)/);
  assert.match(h, /aprT\.slice\(3,6\)\.forEach/); assert.match(h, /\(esTr\(x\)\?"🐢 ":""\)\+esc\(nomM\(x\.n\)\)/); assert.match(h, /sig=\[\.\.\.casi,\.\.\.casiI\]/);
  assert.match(h, /papel:c\.papel\}\)\)/, "los inventos pasan su cartera ficticia a la app");
  assert.match(h, /TRAILING: no es un método sino una forma de SALIR/); assert.match(h, /🧭 Tu dinero sigue: /);
  assert.match(inv, /mem\.papel = Pn;/); assert.match(inv, /cartera\(o\.map\(\(x\) => x\.slice\(\)\), M, i0, n - 1, (?:P|F\.plazasDe\(c\.r\)), 0, 1, \{ detalle: true \}\)/);
});
