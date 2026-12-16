// v1.0 · auditoría 5 (Gemini, proyecto completo) · cada prueba falla con el código anterior
// (la de «guardar antes de enviar» en Trading 212 está en engine.test.mjs: «G7-1 · guardado final fallido…»)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.GITHUB_REPOSITORY = "yo/repo"; process.env.GITHUB_TOKEN = "t";
const TG = await import("../runner/telegram.mjs");
const err = (msg, o = {}) => Object.assign(new Error(msg), o);

test("G7-3 · la app no se recarga sola mientras tienes desplegado algo que abriste para leer", () => {
  const s = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(s, /if\(!busy&&!sigueLeyendo\(\)&&Date\.now\(\)-idleAt>10000/);
  assert.match(s, /function sigueLeyendo\(\)\{leyendo=leyendo\.filter\(function\(d\)\{return d\.isConnected&&d\.open\}\)/);
});
