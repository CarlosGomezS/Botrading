// #664 · 👆 huella: viewer-shim ya no borra IndexedDB «rl-dev» (la llave de la bóveda), entraCon repara bóvedas rotas al entrar con PIN, bioOk entiende JSON/mayúsculas y la huella automática espera al splash
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const h = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("#664 · viewer-shim NUNCA borra la base IndexedDB rl-dev (llave de la huella y secretos)", () => {
  const vs = h.slice(h.indexOf('<script id="viewer-shim">'), h.indexOf("</script>", h.indexOf('<script id="viewer-shim">')));
  assert.match(vs, /ds\[q\]\.name!=="rl-dev"/);
});

test("#664 · devKey y gkey cierran su conexión IndexedDB en finally y remUnlock marca rlidbko solo en bóvedas v>=2", () => {
  assert.match(h, /async function devKey\(create,ms,id="k"\)\{const db=await devDb\(ms\);try\{[^]*?finally\{try\{db\.close\(\)\}catch\(e\)\{globalThis\.__errC&&__errC\(e\)\}\}\}/);
  assert.match(h, /async function gkey\(create\)\{var db=await gdb\(\);try\{[^]*?finally\{try\{db\.close\(\)\}catch\(e\)\{globalThis\.__errC&&__errC\(e\)\}\}\}/);
  assert.match(h, /localStorage\.setItem\("rlpw2",JSON\.stringify\(\{i:b64e\(iv\),c:b64e\(c\),v:2\}\)\)/);
  assert.match(h, /if\(o\.v>=2\)try\{localStorage\.setItem\("rlidbko","1"\)\}catch\(e\)\{globalThis\.__errC&&__errC\(e\)\}/);
});

test("#664 · bioOk acepta formatos habituales de APK (bool, número, texto, JSON) y rechaza cancelaciones/errores", () => {
  const m = h.match(/const bioOk=(r=>\{[^\n]+\});/);
  assert.ok(m, "debe existir bioOk");
  const bioOk = new Function("return " + m[1])();
  for (const ok of [true, 1, "true", "TRUE", "ok", "OK", "1", "success", "authenticated", "verified", '{"ok":true}', '{"success":true}', '{"status":"ok"}', { ok: true }, { success: true }, { authenticated: true }, { verified: true }, { result: true }, { status: "success" }]) {
    assert.equal(bioOk(ok), true, "debe aceptar: " + JSON.stringify(ok));
  }
  for (const ko of [false, 0, "", "false", "0", "cancel", "error: x", '{"ok":false}', '{"success":false}', "{roto", null, undefined, {}, { ok: false }, { success: false }, { status: "cancel" }]) {
    assert.equal(bioOk(ko), false, "debe rechazar: " + JSON.stringify(ko));
  }
});

test("#664 · entraHuella da margen completo a remUnlock, espera a entraCon y la huella automática espera al splash", () => {
  assert.match(h, /await tope\(window\.remUnlock\(\),25000,""\)/);
  assert.match(h, /if\(pw\)\{await entraCon\(pw,true\);return\}/);
  assert.match(h, /const sp=document\.getElementById\("splash"\);if\(sp&&!sp\.classList\.contains\("fuera"\)\)/);
});
