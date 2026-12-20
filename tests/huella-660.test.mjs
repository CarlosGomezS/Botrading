// #660 · 👆 en el APK con huella nativa que no conserva la llave no exportable, la bóveda usa una llave propia del APK; solo se abre tras la huella
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const h = readFileSync(new URL("../index.html", import.meta.url), "utf8");
test("bóveda del APK: solo con FreeApp.biometric, marcada a:1, se abre en remUnlock y se borra al olvidar/cerrar sesión", () => {
  const i = h.indexOf("async function remSave(pw){"), s = h.slice(i, h.indexOf("async function remLoad(){", i));
  assert.ok(s.indexOf("devKey(true)") < s.indexOf('localStorage.setItem("rlka"'), "primero la llave no exportable; la del APK solo si falla");
  assert.match(s, /if\(window\.FreeApp&&typeof window\.FreeApp\.biometric==="function"\)/); assert.match(s, /a:1\}\)\)/);
  assert.match(h, /if\(o\.a===1\)\{try\{const raw=localStorage\.getItem\("rlka"\)/);
  assert.match(h, /async function remForget\(keepSession\)\{try\{localStorage\.removeItem\("rlpw2"\);localStorage\.removeItem\("rlka"\)/);
  assert.match(h, /\["rlpw2","rlka","rldirecto","rlk","rlpw","ghpw2","rlact","rllock",HK,PK\]/);
  const r0 = h.slice(h.indexOf("async function remLoad0(){"), h.indexOf("async function remUnlock(){")); assert.ok(!/rlka/.test(r0) || /if\(o\.a===1\)\{if\(localStorage\.getItem\("rldirecto"\)!=="1"\)return;/.test(r0), "al abrir solo entra sola si el usuario activó «entrar directo» (#662)");
});
