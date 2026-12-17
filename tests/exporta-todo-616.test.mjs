// #616 · 📦 Exportar TODO para revisar el cuadre: lo de Hyperliquid tal cual + lo que calcula la app, sin direcciones ni secretos
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const H = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const fn = (n) => { const m = new RegExp("\\n (async )?function " + n + "\\(").exec(H); const r = /\n (?:async )?function |\n \/\*|\n const /g; r.lastIndex = m.index + 5; const e = r.exec(H); return H.slice(m.index, e.index); };

test("sinSecretos: fuera direcciones, hashes, claves y contraseñas; las cifras se quedan", () => {
  const ctx = vm.createContext({}); vm.runInContext(fn("sinSecretos") + ";globalThis.f=sinSecretos;", ctx);
  const a = "0x" + "ab".repeat(20), h = "0x" + "cd".repeat(32);
  const o = ctx.f({ w: a, user: a, hash: h, apiKey: "k", pw: 1, password: "p", priv: { x: 1 }, nota: "de " + a + " tx " + h, fills: [{ coin: "BTC", px: "100.5", fee: "0.045", closedPnl: "1.2", hash: h }], destination: a });
  const t = JSON.stringify(o); assert.doesNotMatch(t, /0x[0-9a-f]{40}/i); assert.doesNotMatch(t, /apiKey|password|"priv"|"hash"/);
  assert.equal(o.fills[0].px, "100.5"); assert.equal(o.fills[0].closedPnl, "1.2"); assert.equal(o.destination, "[dirección oculta]");
});

test("el botón lee TODO de Hyperliquid (historial completo) y mete el cuadre de la app", () => {
  assert.match(H, /id="hx-exportodo"[^>]*>📦 Exportar TODO/);
  const f = fn("exportaTodo");
  for (const t of ["clearinghouseState", "spotClearinghouseState", "frontendOpenOrders", "userAbstraction", "userVaultEquities", "portfolio"]) assert.match(f, new RegExp('type:"' + t + '"'), t);
  assert.match(f, /hlTodo\(\{type:"userNonFundingLedgerUpdates",user:w\},500\),hlTodo\(\{type:"userFillsByTime",user:w,aggregateByTime:false\},2000\),hlTodo\(\{type:"userFunding",user:w\},500\)/);
  assert.match(f, /cuadre:z/); assert.match(f, /JSON\.stringify\(sinSecretos\(doc\),null,1\)\.replace\(\/0x\[0-9a-fA-F\]\{40\}/);
});

test("#640 · exportar TODO incluye laboratorio (podios, candidatos y carteras ficticias), investigador, examen nuevo, prueba de 3 años, diario y errores", async () => {
  const { readFileSync } = await import("node:fs"); const h = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  for (const k of ["laboratorio:sinPesado(X.lab)", "investigador:sinPesado(X.inv)", "aprobaciones_examen_nuevo:X.aprob", "prueba_3_anos_motores:mot", "errores_app:errs", "diario:(()=>{try{return lineasBot()"]) assert.ok(h.includes(k), k);
  assert.match(h, /if\(!\/\^\(probadas\|vistas\)\$\/\.test\(k\)\)/, "lo único que no va: el millón de combinaciones ya probadas");
});
