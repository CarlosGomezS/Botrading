// #585 · 💵 lo REAL cuenta en el podio especulativo (con suficientes operaciones): si pierde en real sale; si gana, sube
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, mundo, conecta, silencio } = await import("./hl-mundo.mjs");
const { decrypt } = await import("../runner/real-cfg.mjs");
const D = 864e5, T0 = Date.UTC(2026, 10, 1, 10);
// una operación real: abre y cierra (con su ganancia), en la moneda c, el día d
const op = (c, d, pnl, lado = -1) => [{ coin: c, time: T0 + d * D, side: lado > 0 ? "B" : "A", sz: "10", px: "1", startPosition: "0", closedPnl: "0", fee: "0.01", dir: lado > 0 ? "Open Long" : "Open Short" },
  { coin: c, time: T0 + d * D + 3 * 3600e3, side: lado > 0 ? "A" : "B", sz: "10", px: "1", startPosition: String(lado * 10), closedPnl: String(pnl), fee: "0.01", dir: lado > 0 ? "Close Long" : "Close Short" }];
const serie = (k, c0, pnls) => { const fills = [], reg = {}; pnls.forEach((p, i) => { const c = c0 + (i % 4); fills.push(...op(c, i, p)); reg[c + "@" + (T0 + i * D)] = { k }; }); return { fills, reg }; };
const g1 = { a: 1 }, g2 = { a: 2 }, k1 = "esp:" + JSON.stringify(g1), k2 = "esp:" + JSON.stringify(g2);

test("las operaciones reales se reparten por método (moneda@hora → método) con su ganancia neta, días distintos y t", () => {
  const A = serie(k1, "A", Array.from({ length: 24 }, (_, i) => (i % 3 ? 0.4 : -0.2))), B = serie(k2, "B", [0.5, -0.1]);
  const R = HL.realPorMetodo([...A.fills, ...B.fills], { ...A.reg, ...B.reg });
  assert.equal(R[k1].n, 24); assert.equal(R[k1].dias, 24); assert.ok(R[k1].neto > 0 && R[k1].t > 2); assert.equal(R[k2].n, 2);
  assert.equal(HL.realCuenta(R[k1]), true); assert.equal(HL.realCuenta(R[k2]), false, "2 operaciones no cuentan");
});

test("podio: el que PIERDE en real (con 20+ operaciones en 5+ días) sale; el que gana sube; con pocas operaciones no cambia nada", () => {
  const tb = new Date().toISOString(), m = (n, g, b6, oc) => ({ v: 470, tb, n, g, a: { ret: 1 }, b: { ret: b6, n: 60, pf: 2, dd: 0.1 }, o: { ret: oc, n: 40, pf: 1.5 } });
  const L = [m("Bueno en examen", g1, 0.5, 0.2), m("Algo peor", g2, 0.35, 0.14), m("Tercero", { a: 3 }, 0.3, 0.12), m("Cuarto", { a: 4 }, 0.25, 0.1)];
  assert.deepEqual(HL.eligeEspeculativos(L, 3).map((x) => x.g.a), [1, 2, 3]);
  const pierde = serie(k1, "A", Array.from({ length: 22 }, (_, i) => (i % 3 ? -0.3 : 0.2))), R1 = HL.realPorMetodo(pierde.fills, pierde.reg);
  assert.deepEqual(HL.eligeEspeculativos(L, 3, () => true, [], R1).map((x) => x.g.a), [2, 3, 4], "pierde con tu dinero: fuera");
  const gana = serie(k2, "B", Array.from({ length: 22 }, (_, i) => (i % 4 ? 0.5 : -0.1))), R2 = HL.realPorMetodo(gana.fills, gana.reg);
  assert.ok(HL.confianzaR(L[1], R2) > HL.confianza(L[1]) * 1.3); assert.deepEqual(HL.eligeEspeculativos(L, 3, () => true, [], R2).map((x) => x.g.a), [2, 1, 3], "gana con tu dinero: sube");
  const poco = serie(k1, "A", [-1, -1, -1]), R3 = HL.realPorMetodo(poco.fills, poco.reg); assert.deepEqual(HL.eligeEspeculativos(L, 3, () => true, [], R3).map((x) => x.g.a), [1, 2, 3], "3 operaciones malas no lo echan");
});

test("la ronda guarda los resultados reales por método (cifrados) y el método siguiente los usa", async () => {
  const W = mundo({ quiere: [] }); conecta(W); const A = serie("m1", "A", [0.3, 0.2]); W.fills.push(...A.fills);
  await silencio(() => HL.ronda()); const S = JSON.parse(await decrypt(W.guardado, process.env.REAL_VIEW_PASS)); assert.ok(S.realM && typeof S.realM === "object");
  const src = readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8"); assert.match(src, /\(prev && prev\.espK\) \|\| \[\], \(prev && prev\.realM\) \|\| null, /);   /* #597 · después van el semáforo y lo real por mercado */
  const H = readFileSync(new URL("../index.html", import.meta.url), "utf8"); assert.match(H, /function conf\(x\)\{const c=conf0\(x\),r=realDe\(x\);if\(!realCuenta\(r\)\)return c;if\(!\(r\.neto>0\)\)return-Infinity/);
});
