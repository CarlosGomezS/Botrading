// v1.0 · #518 · 🎨 tema claro / oscuro / automático (como el sistema)
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const H = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const A = H.match(/<script id="hl-app">([\s\S]*?)<\/script>/)[1];
test("🎨 Ajustes tiene Automático, Claro y Oscuro; Automático sigue al sistema y cambia solo", () => {
  for (const v of ["auto", "claro", "oscuro"]) assert.match(A, new RegExp(`tb\\("${v}"`));
  assert.match(A, /st\.media=v==="claro"\?"all":v==="oscuro"\?"not all":"\(prefers-color-scheme: light\)"/);
  assert.match(A, /matchMedia\("\(prefers-color-scheme: light\)"\)\.addEventListener\("change",aplicaTema\)/);
  assert.match(A, /return v==="claro"\|\|v==="oscuro"\?v:"auto"/, "por defecto: automático");
});
test("🎨 los colores escritos en las pantallas usan variables (si no, en claro saldría texto blanco sobre blanco)", () => {
  const sinGraf = A.split("\n").filter((l) => !/createChart|applyOptions|crosshair:|chartsTema|CLARO|\[\/#|rgba\(15,23,42/.test(l)).join("\n");
  assert.doesNotMatch(sinGraf, /color:#fff\b/); assert.doesNotMatch(sinGraf, /rgba\(255,255,255,/);
  assert.match(H, /:root\{--hxt:#fff;--hxw:255,255,255\}/);
});
test("#519 · el estado del bot nunca vuelve atrás aunque GitHub sirva una copia vieja (antes alternaba «cierra a su hora»)", () => {
  assert.match(A, /if\(j&&!j\.nada&&X\.Rj&&tN\(X\.Rj\)>tN\(j\)\)j=X\.Rj/);
});
