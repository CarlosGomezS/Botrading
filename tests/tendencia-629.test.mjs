// #629 · 🐢 motor de tendencia lenta (decisión del usuario 17/12/2026): por defecto sigue SIEMPRE el cruce de medias 20/100 diario con trailing 3 ATR,
//   sin podio; tamaño 60 % / 8 plazas y más pequeño si la cripto mueve > 3 %/día; sin semáforo ni tope de 3 cortos; «motor: podio» vuelve al podio.
import test from "node:test";
import assert from "node:assert/strict";
test.afterEach(() => { process.exitCode = 0; });
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, mundo, conecta, silencio, aperturas } = await import("./hl-mundo.mjs");
const { readFileSync } = await import("node:fs");
const PX = { DOGE: 1, XRP: 2, ADA: 3, LINK: 4 }, U = ["BTC", "ETH", "SOL", "DOGE", "XRP", "ADA", "LINK"];
const tend = (W) => { delete W.ctl.motor; conecta(W); HL.deps.metodo = null; W.lab = { criptos: U }; };   // sin «motor» guardado: tendencia (lo de por defecto)

test("ajustes: «motor» solo acepta podio o tendencia", () => {
  assert.equal(HL.validaCtl({ motor: "podio" }).motor, "podio"); assert.equal(HL.validaCtl({ motor: "tendencia" }).motor, "tendencia"); assert.equal(HL.validaCtl({ motor: "otro" }).motor, undefined);
});

test("por defecto el motor es la tendencia: método fijo 20/100 · trailing 3, con las criptos del laboratorio", async () => {
  const W = mundo({ eq: 1000, neto: 1000, px: PX }); W.lab = { criptos: U }; conecta(W); HL.deps.fetch = W.fetch;
  const M = await HL.metodoTendencia(); assert.equal(M.tend, true); assert.deepEqual(M.U, HL.TEND.U, "#634 · las criptos con las que se probó, fijas"); assert.equal(HL.TEND.U.length, 29); assert.ok(HL.TEND.U.includes("BTC")); assert.equal(M.x.g.tr, 3); assert.equal(M.x.g.h, 0);
  assert.match(M.x.n, /^Tendencia lenta \(medias diarias\) \{"f":20,"s":100\} · sin filtro · sale por trailing de 3 ATR/);
  const src = readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8"); assert.match(src, /deps\.metodo \|\| \(CTL\.motor === "podio" \|\| CTL\.motor === "trailing" \? \(\.\.\.a\) => metodo\(\.\.\.a\.slice\(0, 7\), CTL\.motor, a\[7\], a\[8\], a\[9\]\) : metodoTendencia\)/);   /* #636 · tres opciones */
  W.lab = {}; assert.deepEqual((await HL.metodoTendencia()).U, HL.TEND.U, "no depende del laboratorio");
});

test("tamaño (#630 · «todo el dinero»): 1/8 de lo que usa por posición, sin achicar por ATR", async () => {
  const W = mundo({ eq: 1000, neto: 1000, px: PX, quiere: [{ c: "ETH", dir: 1, atr: 0.02 }, { c: "SOL", dir: 1, atr: 0.06 }] }); tend(W);
  await silencio(() => HL.ronda()); const A = aperturas(W), n = (c) => { const o = A.find((x) => x.c === c); return o ? o.sz * W.px[c] : 0; };
  assert.ok(Math.abs(n("ETH") - 125 * 0.98) < 2, "ETH: 1000 / 8 = 125 $ · " + n("ETH")); assert.ok(Math.abs(n("SOL") - 125 * 0.98) < 2, "SOL igual aunque mueva 6 %/día · " + n("SOL"));
});

test("sin semáforo ni tope de 3 cortos (como en la prueba de 3 años); sin ATR no abre", async () => {
  const W = mundo({ eq: 1000, neto: 1000, px: PX, quiere: ["ETH", "SOL", "DOGE", "XRP", "ADA"].map((c) => ({ c, dir: -1, atr: 0.03 })) }); W.sem = { r: "alcista", c30: 0.2 }; tend(W);
  await silencio(() => HL.ronda()); assert.equal(aperturas(W).length, 5, "abre los 5 cortos");
  const W2 = mundo({ eq: 1000, neto: 1000, px: PX, quiere: [{ c: "ETH", dir: 1 }] }); tend(W2); await silencio(() => HL.ronda()); assert.equal(aperturas(W2).length, 0);
});
