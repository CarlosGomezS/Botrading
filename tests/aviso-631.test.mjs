// #631 · al pulsar un ajuste de Hyperliquid se ve qué pasa: «Enviando…» → «GitHub está guardando…» → «✅ Guardado» solo cuando el ajuste
//   aparece guardado de verdad en GitHub (si no aparece, nunca dice «guardado»).
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
const req = createRequire(import.meta.url); let pw = null;
try { pw = req("playwright"); } catch (e) { try { pw = req(execSync("npm root -g", { encoding: "utf8" }).trim() + "/playwright"); } catch (e2) { pw = null; } }

test("#631 · aviso de ajustes: guardado solo cuando GitHub lo tiene", { skip: !pw && "sin navegador en este equipo", timeout: 120000 }, async () => {
  const html = readFileSync(new URL("../index.html", import.meta.url)), srv = http.createServer((q, r) => { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); r.end(html); });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); const url = `http://127.0.0.1:${srv.address().port}/index.html`, b = await pw.chromium.launch();
  try { const p = await b.newPage(); await p.route((u) => !String(u).startsWith(url.slice(0, 22)), (r) => r.abort()); await p.goto(url); await p.waitForTimeout(3000);
    const r = await p.evaluate(async () => { const txt = () => (document.getElementById("hx-aviso") || {}).textContent || "", out = {};
      let guardado = { motor: "tendencia" }; window.__CLOUD = { tok: () => "t", ri: () => ({ o: "o", r: "r" }) };
      window.fetch = async (u) => ({ ok: true, json: async () => guardado });
      const _st = window.setTimeout; window.setTimeout = (f, ms, ...a) => _st(f, Math.min(ms || 0, 50), ...a);
      hxAviso("⏳ Enviando «🏆 Podio» a GitHub…", "carga"); out.a = txt(); out.gira = !!document.querySelector("#hx-aviso .gira");
      const pr = hxSigueAjuste("motor", "podio", "🏆 Podio"); await new Promise((ok) => _st(ok, 300)); out.b = txt();
      guardado = { motor: "podio" }; await pr; out.c = txt(); return out; });
    assert.match(r.a, /Enviando «🏆 Podio»/); assert.equal(r.gira, true, "con su ruedita");
    assert.match(r.b, /GitHub (está|sigue) guardando/, "mientras no está guardado, no dice «guardado»"); assert.doesNotMatch(r.b, /✅/);
    assert.match(r.c, /✅ Guardado: «🏆 Podio»/);
  } finally { await b.close(); srv.close(); }
});
