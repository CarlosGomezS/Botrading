// v1.0 · auditoría 5 (Gemini, proyecto completo) · cada prueba falla con el código anterior
// (la de «guardar antes de enviar» en Trading 212 está en engine.test.mjs: «G7-1 · guardado final fallido…»)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.GITHUB_REPOSITORY = "yo/repo"; process.env.GITHUB_TOKEN = "t";
const TG = await import("../runner/telegram.mjs");
const err = (msg, o = {}) => Object.assign(new Error(msg), o);

test("G7-4 · /parar de Bitvavo/OKX: si GitHub responde 409 (otro guardado a la vez), relee el archivo y lo guarda con el sha nuevo", async () => {
  const puts = []; let get = 0;
  const F = async (url, o = {}) => {
    if ((o.method || "GET") === "GET") { get++; return { ok: true, json: async () => ({ sha: "sha" + get, content: Buffer.from(JSON.stringify({ copia: "mix", parado: false })).toString("base64") }) }; }
    const b = JSON.parse(o.body); puts.push(b); return b.sha === "sha1" ? { ok: false, status: 409 } : { ok: true, status: 200 };
  };
  assert.equal(await TG.bvCtl({ accion: "parar" }, F), true);
  assert.equal(puts.length, 2, "reintenta tras el 409"); assert.equal(puts[1].sha, "sha2", "con el sha releído");
  assert.equal(JSON.parse(Buffer.from(puts[1].content, "base64").toString()).parado, true);
});

test("G7-3 · la app no se recarga sola mientras tienes desplegado algo que abriste para leer", () => {
  const s = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(s, /if\(!busy&&!sigueLeyendo\(\)&&Date\.now\(\)-idleAt>10000/);
  assert.match(s, /function sigueLeyendo\(\)\{leyendo=leyendo\.filter\(function\(d\)\{return d\.isConnected&&d\.open\}\)/);
});
