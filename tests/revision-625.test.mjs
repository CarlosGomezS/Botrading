// #625 · revisión de arriba a abajo: (1) si no se puede leer el modo de la cuenta, se usa el de la ronda anterior (no se cuenta el saldo dos veces);
//   (2) el aviso del freno dice cómo se rearma de verdad (el botón «🔓 Rearmar freno», no «volver a guardar los ajustes»).
import test from "node:test";
import assert from "node:assert/strict";
test.afterEach(() => { process.exitCode = 0; });
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, mundo, conecta, silencio, aperturas } = await import("./hl-mundo.mjs");

test("cuenta unificada y no se puede leer su modo: usa el de la ronda anterior y el freno salta igual", async () => {
  const W = mundo({ eq: 90, neto: 150, quiere: [{ c: "BTC", dir: 1 }] }); W.spot = 90; W.modo = "unifiedAccount"; W.modoFallo = 1; W.estadoIni = { modo: "unifiedAccount", pm: {}, misStops: [] }; conecta(W);
  await silencio(() => HL.ronda());
  assert.equal(aperturas(W).length, 0, "con 90 de verdad (−40 %) no abre"); assert.ok(W.avisos.some((t) => /ha caído más de un/.test(t)), "avisa del freno");
});

test("el aviso del freno manda al botón «Rearmar freno»", async () => {
  const W = mundo({ eq: 90, neto: 150, quiere: [{ c: "BTC", dir: 1 }] }); conecta(W);
  await silencio(() => HL.ronda());
  const t = W.avisos.find((x) => /ha caído más de un/.test(x)) || ""; assert.match(t, /Rearmar freno/); assert.doesNotMatch(t, /vuelve a guardar los ajustes/);
});

test("sin serie de Bitcoin el semáforo queda «sin datos» (no se abren cortos), no vacío", async () => {
  assert.equal(typeof HL.semaforoSeguro, "function");
  for (const D of [null, { M: {} }, { M: { BTC: { C: new Float64Array(100) } } }]) { const S = HL.semaforoSeguro(D); assert.equal(S.r, "sindatos"); assert.equal(HL.sinCortos(S), true); }
  const { readFileSync } = await import("node:fs"); const src = readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(src, /sem: semaforo\(/, "las señales en vivo usan siempre el semáforo seguro");
});
