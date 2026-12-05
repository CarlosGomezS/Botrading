// v1.0 · #497 · TODOS los <script> de index.html tienen que compilar: un paréntesis de más (#496) dejó la app sin cargar nada
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
test("index.html · cada <script> en línea compila sin errores de sintaxis", () => {
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8"), re = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi; let m, n = 0;
  while ((m = re.exec(h))) { if (/type=["'](?!text\/javascript|module)/i.test(m[1])) continue; n++; const linea = h.slice(0, m.index).split("\n").length;
    assert.doesNotThrow(() => new vm.Script(m[2], { filename: "index.html:" + linea }), `el <script> de la línea ${linea} no compila`); }
  assert.ok(n >= 3, "se han revisado " + n + " scripts");
});
test("#498 · la app nueva desactiva la vuelta automática a la última pestaña antigua (salto a Ajustes al entrar)", () => {
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8"), i = h.indexOf('<script id="hl-app"'), app = h.slice(i);
  assert.ok(i > 0); assert.match(app, /window\.__userNav=true;localStorage\.removeItem\("pbtab"\)/);
  assert.ok(app.indexOf('removeItem("pbtab")') < app.indexOf("function arranca()"), "antes de arrancar");
});
