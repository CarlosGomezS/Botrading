// #647 · «conf is not defined» (×28 en Errores), gráficas de 1.000 € pequeñas y finas, lecciones sin repetir y listón con intentos EFECTIVOS
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const h = readFileSync(new URL("../index.html", import.meta.url), "utf8");
test("el panel antiguo ya no llama a conf() fuera de su sitio", () => {
  const i = h.indexOf("ocOk0(x)&&"), l = h.slice(i, i + 120); assert.match(l, /confG\(x\)>0/); assert.doesNotMatch(l, /[^G_a-zA-Z]conf\(/);
  assert.match(h, /function confG\(x\)\{return typeof globalThis\.__confHx==="function"/); assert.match(h, /globalThis\.__confHx=x=>conf\(x\)/);
});
test("gráfica de la cartera ficticia: tamaño fijo, solo si ha operado y escala de al menos ±2 %", () => {
  assert.match(h, /if\(S\.length>1&&p\.n>0\)/); assert.match(h, /width:'\+W\+'px;height:'\+Hh\+'px;max-width:'\+W\+'px/); assert.match(h, /lo=Math\.min\(ref\*0\.98,\.\.\.S\),hi=Math\.max\(ref\*1\.02,\.\.\.S\)/);
});
test("lecciones: la misma con otra tilde o espacio no se guarda ni se enseña dos veces", async () => {
  const A = await import("../runner/aporta.mjs"); assert.equal(A.normSaber("Según el material: La financiación  paga."), A.normSaber("la financiacion paga")); assert.match(h, /vistoS\.has\(k\)/);
});
test("listón: cuenta cada señal una vez (no sus 50 salidas) nunca baja de 4 y está acotado (#653)", async () => {
  const L = await import("../runner/caza-lab.mjs"), E = await import("../runner/examen-duro.mjs"); assert.equal(L.SALIDAS_POR_SENAL, 35);   /* #648 · 7 duraciones × 5 stops */
  assert.ok(E.liston(4, 1429050 / 35) > 4.5 && E.liston(4, 1429050 / 35) < 4.7); assert.equal(E.liston(4, 1e12), 4.7);   /* #653 · tope base+0,7 */
  assert.equal(E.liston(4, 1000 / 35), 4);
  assert.match(readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8"), /\/ SALIDAS_POR_SENAL[,)]/); assert.match(readFileSync(new URL("../runner/investigador.mjs", import.meta.url), "utf8"), /\/ \(F\.HS\.length \* F\.SLS\.length\)[,)]/);
});
