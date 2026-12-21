// #623 · 🛡️ como mucho 3 cortos a la vez (decisión del usuario tras la prueba de 3 años). Cada posición sigue siendo de su tamaño normal.
import test from "node:test";
import assert from "node:assert/strict";
test.afterEach(() => { process.exitCode = 0; });
process.env.HL_MAX_CORTOS = "3";   /* #700 · el tope real ahora es 5 (= todas las plazas); aquí se prueba el mecanismo con 3 */
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, mundo, conecta, silencio } = await import("./hl-mundo.mjs");
const px = { AVAX: 20, LINK: 15, DOGE: 1, ADA: 2, XRP: 3 };
const nuevas = (W) => W.ordenes.filter((o) => !o.stop && !o.reduce);
const cortosAbiertos = (W) => Object.entries(W.pos).filter(([, p]) => p.szi < 0).map(([c]) => c).sort();

test("con 5 señales cortas y 1 larga y nada abierto: abre 3 cortos y la larga (la larga no se queda fuera)", async () => {
  const W = mundo({ eq: 200, neto: 200, px, quiere: [{ c: "ETH", dir: -1 }, { c: "SOL", dir: -1 }, { c: "AVAX", dir: -1 }, { c: "LINK", dir: -1 }, { c: "DOGE", dir: -1 }, { c: "ADA", dir: 1 }] }); conecta(W);
  await silencio(() => HL.ronda());
  assert.equal(cortosAbiertos(W).length, 3, "como mucho 3 cortos"); assert.ok(nuevas(W).some((o) => o.c === "ADA" && o.compra), "la larga entra");
  for (const o of nuevas(W)) assert.ok(o.sz * W.px[o.c] <= 200 * 0.2 * 1.01, "cada una de su tamaño normal (1/5), no más grande: " + o.c);
});

test("con 3 cortos ya abiertos: ninguna señal corta más, la larga sí", async () => {
  const W = mundo({ eq: 200, neto: 200, px, pos: [{ c: "ETH", szi: -2 }, { c: "SOL", szi: -4 }, { c: "AVAX", szi: -1 }], quiere: [{ c: "LINK", dir: -1 }, { c: "DOGE", dir: -1 }, { c: "ADA", dir: 1 }] }); conecta(W);
  await silencio(() => HL.ronda());
  assert.ok(!nuevas(W).some((o) => o.c === "LINK" || o.c === "DOGE"), "no abre un 4.º corto"); assert.ok(nuevas(W).some((o) => o.c === "ADA"), "la larga entra");
  for (const c of ["ETH", "SOL", "AVAX"]) assert.ok(Math.abs(W.pos[c].szi) * W.px[c] <= 200 * 0.2 * 1.02, "la recarga no agranda un corto por encima de su parte (1/5): " + c);
});

test("tus cortos abiertos a mano también cuentan para el tope", async () => {
  const W = mundo({ eq: 200, neto: 200, px, pos: [{ c: "ETH", szi: -2 }, { c: "SOL", szi: -4 }, { c: "AVAX", szi: -1 }], quiere: [{ c: "LINK", dir: -1 }] });
  W.estadoIni = { pm: { ETH: { h: 168, sl: 0.08, k: "m1" }, SOL: { h: 168, sl: 0.08, k: "m1" } }, misStops: [] };   // AVAX es tuya: el bot no la tiene apuntada
  conecta(W); await silencio(() => HL.ronda());
  assert.ok(!nuevas(W).some((o) => o.c === "LINK"), "2 del bot + 1 tuyo = 3: no abre otro corto");
});

test("un corto que se cierra esta hora deja su hueco para otro corto", async () => {
  const W = mundo({ eq: 200, neto: 200, px, pos: [{ c: "ETH", szi: -2, edadH: 500 }, { c: "SOL", szi: -4 }, { c: "AVAX", szi: -1 }], quiere: [{ c: "LINK", dir: -1 }] }); conecta(W);
  await silencio(() => HL.ronda());
  assert.ok(!W.pos.ETH || W.pos.ETH.szi === 0, "ETH cumplió su tiempo y se cerró"); assert.ok(nuevas(W).some((o) => o.c === "LINK"), "entra otro corto en su hueco");
});

test("cuenta unificada: el saldo no se cuenta dos veces (futuros + Spot) y el freno salta cuando toca", async () => {
  const { aperturas } = await import("./hl-mundo.mjs");
  const W = mundo({ eq: 90, neto: 150, quiere: [{ c: "BTC", dir: 1 }] }); W.spot = 90; W.modo = "unifiedAccount"; conecta(W);   // de verdad hay 90 (−40 %), no 180
  await silencio(() => HL.ronda()); assert.equal(aperturas(W).length, 0, "freno: no abre"); assert.ok(W.avisos.some((t) => /ha caído más de un/.test(t)), "avisa del freno");
  const W2 = mundo({ eq: 140, neto: 150, quiere: [{ c: "BTC", dir: 1 }] }); W2.spot = 5; conecta(W2);   // cuenta normal: futuros + Spot = 145, sin freno
  await silencio(() => HL.ronda()); assert.equal(aperturas(W2).length, 1);
});

test("#700 · el tope de cortos por defecto es 5 (decisión del usuario)", async () => {
  const fs = await import("node:fs"), src = fs.readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8");
  assert.match(src, /export const MAX_CORTOS = \+process\.env\.HL_MAX_CORTOS > 0 \? \+process\.env\.HL_MAX_CORTOS : 5;/);
});
