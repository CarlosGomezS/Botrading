// #641 · el panel especulativo antiguo llamaba a ocOk, que vive en otro bloque de la app → «ocOk is not defined» (salió en la exportación)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test("#641 · el panel antiguo usa su propia copia (ocOk0) definida en su mismo bloque", () => {
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8"), i = h.indexOf("function ocOk0("), j = h.indexOf("ocOk0(x)&&confG(x)>0");   /* #647 · confG: conf también vivía en otro bloque */
  assert.ok(i > 0 && j > 0); const fin = h.indexOf("</script>", i); assert.ok(j < fin && h.lastIndexOf("<script", j) === h.lastIndexOf("<script", i), "en el mismo <script>");
  assert.doesNotMatch(h.slice(h.lastIndexOf("<script", j), fin), /[^0]ocOk\(x\)\)\.sort/);
});
