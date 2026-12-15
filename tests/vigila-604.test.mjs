// #604 · 👀 vigilar lo abierto: apunta lo máximo en contra/a favor y avisa UNA vez si va peor de lo normal; NUNCA cierra ni cambia nada
import test from "node:test";
test.afterEach(() => { process.exitCode = 0; });
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, mundo, conecta, silencio, otraHora } = await import("./hl-mundo.mjs");
const RC = await import("../runner/real-cfg.mjs");
const P = (szi, entryPx) => [{ coin: "BTC", szi: String(szi), entryPx: String(entryPx) }];

test("con 5 operaciones reales cerradas del método: avisa si va peor que la peor de ellas (mín. 4 %), una sola vez; apunta mae/mfe", () => {
  const A = [0.01, 0.02, 0.03, 0.015, 0.025].map((mae) => ({ k: "m1", mae })), pm = { BTC: { k: "m1", sl: 0 } };
  assert.deepEqual(HL.vigila(pm, P(-1, 100), { BTC: 97 }, A), []); assert.equal(pm.BTC.mfe, 0.03); assert.equal(pm.BTC.mae, 0);
  assert.deepEqual(HL.vigila(pm, P(-1, 100), { BTC: 103.5 }, A), [], "−3,5 % < 4 %");
  const av = HL.vigila(pm, P(-1, 100), { BTC: 105 }, A); assert.equal(av.length, 1); assert.equal(av[0].n, 5); assert.equal(pm.BTC.mae, 0.05); assert.equal(pm.BTC.mfe, 0.03, "lo máximo a favor se conserva");
  assert.deepEqual(HL.vigila(pm, P(-1, 100), { BTC: 108 }, A), [], "no repite el aviso");
  assert.match(HL.textoVigila(av[0]), /peor que tus 5 operaciones reales.*No hago nada/s);
});

test("sin referencia (menos de 5 cerradas): avisa al pasar el 60 % del camino hasta su stop; el límite nunca pasa de ahí", () => {
  const pm = { BTC: { k: "m1", sl: 0 } }; assert.deepEqual(HL.vigila(pm, P(1, 100), { BTC: 86 }, []), [], "−14 % < 15 %");
  assert.equal(HL.vigila(pm, P(1, 100), { BTC: 84 }, []).length, 1);
  const pm2 = { BTC: { k: "m1", sl: 0.1 } }, A = Array.from({ length: 6 }, () => ({ k: "m1", mae: 0.5 }));
  assert.equal(HL.vigila(pm2, P(1, 100), { BTC: 93.9 }, A).length, 1, "con stop del 10 %: aviso a −6 % aunque el historial haya ido peor");
  assert.deepEqual(HL.vigila({}, P(1, 100), { BTC: 50 }, []), [], "posiciones que no son del bot: nada");
});

test("en la ronda: avisa por Telegram, lo apunta para la app, y NO cierra ni toca nada", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: -1 }] }); W.estadoIni = { pm: {}, misStops: [] }; conecta(W); await silencio(() => HL.ronda()); assert.ok(W.pos.BTC);
  const n0 = W.ordenes.length; W.px.BTC = W.px.BTC * 1.18; W.quiere = []; W.avisos = []; await otraHora(W);
  assert.ok(W.avisos.some((t) => /^👀 Hyperliquid: BTC CORTO/.test(t)), W.avisos.join("|")); assert.ok(W.pos.BTC, "sigue abierta");
  assert.ok(!W.ordenes.slice(n0).some((o) => o.c === "BTC" && o.reduce && !o.stop), "ningún cierre");
  const S = JSON.parse(await RC.decrypt(W.guardado, process.env.REAL_VIEW_PASS)); const q = S.pos.find((x) => x.c === "BTC"); assert.ok(q.mae >= 0.15 && q.mfe >= 0);
  W.avisos = []; await otraHora(W); assert.ok(!W.avisos.some((t) => /^👀/.test(t)), "una sola vez");
  assert.match(readFileSync(new URL("../index.html", import.meta.url), "utf8"), /👀 máx\. en contra <b>−/);
});
