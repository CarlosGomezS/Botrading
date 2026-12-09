// v2.0 · #579 · la app en un navegador DE VERDAD: las claves del móvil (secGet/secSet) existen al cargar, se guardan CIFRADAS (nunca en claro)
// y siguen ahí al abrir la app otra vez. Antes, secGet estaba dentro de un bloque cerrado: «secGet is not defined» en cada carga y no se guardaba nada.
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
const req = createRequire(import.meta.url); let pw = null;
try { pw = req("playwright"); } catch (e) { try { pw = req(execSync("npm root -g", { encoding: "utf8" }).trim() + "/playwright"); } catch (e2) { pw = null; } }

test("#579 · claves del móvil: existen al cargar, se guardan cifradas y sobreviven a cerrar la app", { skip: !pw && "sin navegador en este equipo", timeout: 90000 }, async () => {
  const html = readFileSync(new URL("../index.html", import.meta.url)), srv = http.createServer((q, r) => { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); r.end(html); });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); const url = `http://127.0.0.1:${srv.address().port}/index.html`, b = await pw.chromium.launch();
  try { const ctx = await b.newContext(), errs = [], abre = async () => { const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (/is not defined/.test(m.text())) errs.push(m.text()); });
      await p.route((u) => !String(u).startsWith(url.slice(0, 22)), (r) => r.abort()); await p.goto(url); await p.waitForTimeout(3500); return p; };
    const p = await abre(), a = await p.evaluate(async () => { const r = { tipos: [typeof secGet, typeof secSet, typeof secGuarda].join("/") }; secSet("gemkey", "clave-de-prueba"); await new Promise((ok) => setTimeout(ok, 1500)); r.cifrado = !!localStorage.getItem("secv1"); r.enClaro = localStorage.getItem("gemkey"); return r; });
    assert.equal(a.tipos, "function/function/function"); assert.equal(a.cifrado, true); assert.equal(a.enClaro, null, "nunca en claro");
    await p.close(); const p2 = await abre(); assert.equal(await p2.evaluate(() => secGet("gemkey")), "clave-de-prueba", "al abrir otra vez la app");
    assert.deepEqual(errs.filter((e) => /sec(Get|Set|Del|Guarda)/.test(e)), [], "sin «secGet is not defined»");
  } finally { await b.close(); srv.close(); }
});
