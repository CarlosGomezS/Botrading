// #614 · 🧮 cada cifra de Real cuadra al céntimo: historial COMPLETO (por tramos), todo lo tuyo (futuros + Spot + vaults),
//   cada operación con sus dos comisiones y su financiación, y un cuadre visible (ingresado + resultados = lo que hay)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const H = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const fn = (n) => { const m = new RegExp("\\n (async )?function " + n + "\\(").exec(H); assert.ok(m, "no encuentro " + n); const r = /\n (?:async )?function |\n \/\*|\n const /g; r.lastIndex = m.index + 5; const e = r.exec(H); return H.slice(m.index, e.index); };
const top = (n) => { const m = new RegExp("\\nfunction " + n + "\\(").exec(H); const e = H.indexOf("\n", m.index + 1); return H.slice(m.index, e); };
const ctx = vm.createContext({ console, globalThis: {} });
vm.runInContext([top("hlUsdc"), top("hlNeto"), ...["hlTodo", "hlSpotValor", "hlCuadre", "hlOtros", "operaciones"].map(fn)].join("\n") + "\n;globalThis.__X={hlTodo,hlSpotValor,hlCuadre,hlOtros,operaciones,hlNeto};", ctx);
const X = vm.runInContext("globalThis.__X", ctx);
const T = Date.UTC(2026, 11, 1), H1 = 3600e3;

test("hlTodo: pide por tramos hasta el final (antes, con más de 500 pagos de financiación, se quedaba con los más antiguos)", async () => {
  const todos = Array.from({ length: 1234 }, (_, i) => ({ time: T + i * H1, coin: "X", delta: { coin: "X", usdc: "-0.01", i } })), pedidas = [];
  const F = async (b) => { pedidas.push(b.startTime); return todos.filter((z) => z.time >= b.startTime).slice(0, 500); };
  const r = await X.hlTodo({ type: "userFunding", user: "u" }, 500, F);
  assert.equal(r.L.length, 1234, "todos, sin repetir el del borde"); assert.equal(r.completo, true); assert.ok(pedidas.length >= 3);
  assert.ok(Math.abs(r.L.reduce((a, z) => a + +z.delta.usdc, 0) + 12.34) < 1e-9);
});

test("cuadre: ingresado + cerradas − comisiones (abrir y cerrar) + financiación + abiertas = lo que hay, al céntimo", () => {
  const fills = [
    { coin: "BTC", time: T, side: "B", sz: "1", px: "100", startPosition: "0", closedPnl: "0", fee: "0.045", tid: 1 },
    { coin: "BTC", time: T + 5 * H1, side: "A", sz: "1", px: "110", startPosition: "1", closedPnl: "10", fee: "0.0495", tid: 2 },
    { coin: "ETH", time: T + 6 * H1, side: "A", sz: "2", px: "50", startPosition: "0", closedPnl: "0", fee: "0.045", tid: 3 }];
  const fund = [{ time: T + 2 * H1, delta: { coin: "BTC", usdc: "-0.3" } }, { time: T + 7 * H1, delta: { coin: "ETH", usdc: "0.2" } }];
  const led = [{ time: T - H1, delta: { type: "deposit", usdc: "1000" } }];
  const O = X.operaciones(fills, fund); assert.equal(O.length, 1);
  assert.ok(Math.abs(O[0].neto - (10 - 0.045 - 0.0495 - 0.3)) < 1e-9, "la operación lleva sus DOS comisiones y su financiación");
  const eq = 1000 + 10 - 0.045 - 0.0495 - 0.3 - 0.045 + 0.2 - 4;
  const L = { eq, total: eq, neto: X.hlNeto(led, "u"), otrosLed: X.hlOtros(led), pos: [{ c: "ETH", pnl: -4 }], fillsT: { L: fills, completo: true }, fundT: { L: fund, completo: true }, ledT: { L: led, completo: true }, spotOk: true };
  const z = X.hlCuadre(L); assert.ok(Math.abs(z.dif) < 0.005, "cuadra: " + z.dif); assert.equal(z.completo, true);
  const z2 = X.hlCuadre({ ...L, total: eq - 1 }); assert.ok(Math.abs(z2.dif + 1) < 1e-9, "si falta 1 $, se ve");
});

test("un fill que da la vuelta cuenta como DOS operaciones (igual que el bot), con la comisión repartida", () => {
  const f = [{ coin: "BTC", time: T, side: "B", sz: "1", px: "100", startPosition: "0", closedPnl: "0", fee: "0.1" },
    { coin: "BTC", time: T + H1, side: "A", sz: "3", px: "110", startPosition: "1", closedPnl: "10", fee: "0.3" },
    { coin: "BTC", time: T + 2 * H1, side: "B", sz: "2", px: "105", startPosition: "-2", closedPnl: "10", fee: "0.2" }];
  const O = X.operaciones(f, []).sort((a, b) => a.t0 - b.t0); assert.equal(O.length, 2);
  assert.ok(Math.abs(O[0].neto - 9.8) < 1e-9); assert.ok(Math.abs(O[1].neto - 9.6) < 1e-9);
});

test("todo lo tuyo: futuros + USDC y monedas en Spot (a su precio) + vaults; en cuenta unificada, solo Spot", () => {
  const ctxS = [{ tokens: [{ index: 0, name: "USDC" }, { index: 1, name: "HYPE" }], universe: [{ index: 0, tokens: [1, 0] }] }, [{ midPx: "20" }]];
  const v = X.hlSpotValor({ balances: [{ coin: "USDC", total: "12.5" }, { coin: "HYPE", total: "2" }] }, ctxS);
  assert.equal(v.usdc, 12.5); assert.equal(v.otros, 40); assert.equal(v.sinPx, 0);
  assert.match(H, /L\.total=\/\^\(unifiedAccount\|portfolioMargin\)\$\/\.test\(L\.modo\|\|""\)\?sv:L\.eq\+sv/);
  assert.match(H, /const eq=L&&L\.total!=null\?L\.total:/, "la cabecera enseña el total");
  assert.match(H, /hlTodo\(\{type:"userFillsByTime",user:w,aggregateByTime:false\},2000\)/); assert.doesNotMatch(H, /hlI\(\{type:"userFunding",user:w,startTime:0\}\)/);
});

test("el bot: lo ingresado (base del freno) con TODO el historial; si no lo puede leer entero, no abre nada", async () => {
  const HL = await import("../runner/hl-real.mjs");
  const todos = Array.from({ length: 1100 }, (_, i) => ({ time: T + i * 60e3, hash: "h" + i, delta: { type: "deposit", usdc: "1" } }));
  const F = async (b) => todos.filter((z) => z.time >= b.startTime).slice(0, 500);
  const L = await HL.leeLedger("u", F); assert.equal(L.length, 1100);
  assert.equal(await HL.leeLedger("u", async () => null), null, "si falla → null");
  assert.equal(await HL.leeLedger("u", async () => Array.from({ length: 500 }, () => ({ time: T, hash: "x", delta: {} }))), null, "si no avanza → null (nunca medio historial)");
  assert.match(readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8"), /const led = await leeLedger\(yo\)\.then\(\(r\) => \{ if \(!r\) \{ ledOk = false; return \[\]; \}/);
});

test("#615 · todo con la misma cuenta: riesgo = suma de lo de cada posición (desde la entrada), % de la gráfica y exportar con el total, y el cuadre también en el archivo", () => {
  assert.match(H, /const q=\(R\.pos\|\|\[\]\)\.find\(z=>z\.c===p\.c\)\|\|\{\},st=stops\[p\.c\],z=hlStop\(/); assert.doesNotMatch(H, /Math\.abs\(\+p\.v\|\|0\)\*0\.25/, "nada de suponer un 25 %");
  assert.match(H, /eqA=\(X\.live&&\(X\.live\.total!=null\?X\.live\.total:X\.live\.eq\)\)/);
  assert.match(H, /const eq=L\.total!=null\?L\.total:L\.eq!=null\?L\.eq:R\.eq,neto=L\.neto/); assert.match(H, /out\.push\("## Cuadre"/);
});

test("#617 · la financiación antigua viene en UNA fila por día: se reparte entre las operaciones de ese día según las horas abiertas", () => {
  const D = Date.UTC(2026, 10, 11), f = (c, t, side, sz, st, cp) => ({ coin: c, time: t, side, sz, px: "10", startPosition: st, closedPnl: cp, fee: "0" });
  const fills = [f("X", D + 2 * H1, "A", "1", "0", "0"), f("X", D + 8 * H1, "B", "1", "-1", "1"), f("X", D + 10 * H1, "A", "1", "0", "0"), f("X", D + 12 * H1, "B", "1", "-1", "1")];
  const fund = [{ time: D, delta: { coin: "X", usdc: "-0.8", nSamples: 8 } }, { time: D + 26 * H1, delta: { coin: "X", usdc: "-5" } }];
  const O = X.operaciones(fills, fund).sort((a, b) => a.t0 - b.t0);
  assert.ok(Math.abs(O[0].fu + 0.6) < 1e-9, "6 de las 8 horas"); assert.ok(Math.abs(O[1].fu + 0.2) < 1e-9, "2 de las 8 horas");
  assert.ok(Math.abs(O[0].fu + O[1].fu + 0.8) < 1e-9, "no se pierde ni se inventa nada; la de otro día no es de ninguna");
  assert.match(H, /ok=Math\.abs\(z\.dif\)<0\.01;/); assert.match(H, /sg\(z\.dif,4\)/);
  assert.match(H, /eq=Number\.isFinite\(window\.__hxTotal\)\?window\.__hxTotal:/, "Ajustes usa el mismo total en vivo que Real");
  assert.match(H, /reg=\["⏳","Leyendo el mercado…"/, "sin datos no se dice cómo va el mercado");
});
