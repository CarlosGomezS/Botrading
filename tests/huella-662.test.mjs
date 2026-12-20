// #662 · «entrar directo en este móvil» (solo APK, opción del usuario): al abrir entra solo con la bóveda del APK; «Bloquear ahora» u «Olvidar» lo quitan
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const h = readFileSync(new URL("../index.html", import.meta.url), "utf8");
test("entrada directa: solo con rldirecto=1, se borra al olvidar, el bloqueo manual sigue mandando", () => {
  const r0 = h.slice(h.indexOf("async function remLoad0(){"), h.indexOf("async function remUnlock(){"));
  assert.match(r0, /if\(o\.a===1\)\{if\(localStorage\.getItem\("rldirecto"\)!=="1"\)return;/); assert.ok(r0.indexOf('localStorage.getItem("rllock")==="1")return') < r0.indexOf("o.a===1"), "si está bloqueada, no entra sola");
  assert.match(h, /\["rlpw2","rlka","rldirecto","rlk"/); assert.match(h, /localStorage\.removeItem\("rldirecto"\)/); assert.match(h, /id="hx-dir-b"/); assert.match(h, /if\(b\.id==="hx-dir-b"\)/);
});
test("#663 · al entrar con PIN (o como sea) sin clave guardada para la huella, se guarda antes de recargar", () => {
  assert.match(h, /async function entraCon\(pw\)\{[^]*?if\(!localStorage\.getItem\("rlpw2"\)&&localStorage\.getItem\(HK\)\)await tope\(remSave\(pw\),8000,false\)/);
});
