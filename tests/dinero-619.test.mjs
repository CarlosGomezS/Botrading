// #619 · auditoría externa: stops huérfanos al parar o con el freno, etiqueta estable de los inventos y financiación agregada por días.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test.afterEach(() => { process.exitCode = 0; });
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, H, mundo, conecta, silencio } = await import("./hl-mundo.mjs");
const { decrypt } = await import("../runner/real-cfg.mjs");
const FX = await import("../runner/formula.mjs");
const estadoDe = async (W) => JSON.parse(await decrypt(W.guardado, process.env.REAL_VIEW_PASS));

for (const [nombre, op] of [["parado desde la app", { ctl: { estado: "parado", uso: 100, plazas: 5, freno: 0.35, puesto: 1 } }], ["con el freno echado", { eq: 50, neto: 100 }]])
  test(`crítico 3 · ${nombre}: se quitan los stops DEL BOT que ya no protegen nada; los tuyos no se tocan`, async () => {
    const W = mundo({ ...op, stops: [{ c: "BTC", sz: 1, trig: 110, side: "B" }, { c: "ETH", sz: 2, trig: 12, side: "B" }] });
    W.estadoIni = { pm: {}, misStops: [W.stops[0].oid] }; conecta(W); await silencio(() => HL.ronda());
    assert.deepEqual(W.stops.map((s) => s.coin), ["ETH"], "el de BTC (del bot, sin posición) se quita; el de ETH (tuyo) se queda");
    assert.deepEqual((await estadoDe(W)).misStops, [], "ya no queda ninguno suyo apuntado");
  });

test("crítico 3 · si el exchange dice que lo ha quitado pero sigue ahí, se queda apuntado para la próxima ronda", async () => {
  const W = mundo({ ctl: { estado: "parado", uso: 100, plazas: 5, freno: 0.35, puesto: 1 }, stops: [{ c: "BTC", sz: 1, trig: 110, side: "B" }] });
  W.estadoIni = { pm: {}, misStops: [W.stops[0].oid] }; W.cancelFalla = 1; conecta(W); await silencio(() => HL.ronda());
  assert.equal(W.stops.length, 1); assert.deepEqual((await estadoDe(W)).misStops, [W.stops[0].oid]);
});

test("crítico 2 · el mismo invento del investigador tiene SIEMPRE la misma etiqueta, aunque cambien sus umbrales", () => {
  const r = FX.valida({ f: ["/", ["-", ["s", "cierre"], ["s", "apertura"]], ["s", "cierre"]], lado: 1, q: 3, dir: -1, h: 2, s: 0 });
  assert.ok(r, "fórmula de prueba válida");
  const g1 = { h: 48, sl: 0, inv: r, th: { BTC: 1, HYPE: 0.0236 } }, g2 = { h: 48, sl: 0, inv: r, th: { BTC: 1.1, HYPE: 0.0238, SOL: 3 } };
  const k1 = HL.kEstable("esp:" + JSON.stringify(g1)), k2 = HL.kEstable("esp:" + JSON.stringify(g2));
  assert.equal(k1, k2); assert.equal(k1, "inv:" + FX.clave(r)); assert.equal(HL.identEsp({ g: g1 }), k1);
  assert.equal(HL.identEsp({ ik: "inv:zz", g: g1 }), "inv:zz"); assert.equal(HL.kEstable("esp:{\"a\":1}"), "esp:{\"a\":1}", "el laboratorio clásico no cambia"); assert.equal(HL.kEstable("m1"), "m1");
  // las operaciones reales del mismo método se SUMAN aunque se apuntaran con umbrales distintos
  const t0 = Date.UTC(2026, 11, 14, 10), f = (c, dir, sz, px, t, pnl = 0) => ({ coin: c, dir, side: /Open Short|Close Long/.test(dir) ? "A" : "B", startPosition: /^Close/.test(dir) ? String(/Short/.test(dir) ? -sz : sz) : "0", sz: String(sz), px: String(px), time: t, closedPnl: String(pnl), fee: "0.01", oid: t, hash: "h" + t });
  const fills = [f("HYPE", "Open Short", 1, 10, t0), f("HYPE", "Close Short", 1, 9, t0 + 5 * H, 1), f("GMX", "Open Short", 1, 20, t0 + H), f("GMX", "Close Short", 1, 19, t0 + 6 * H, 1)];
  const reg = { ["HYPE@" + t0]: { k: "esp:" + JSON.stringify(g1), l: -1 }, ["GMX@" + (t0 + H)]: { k: "esp:" + JSON.stringify(g2), l: -1 } };
  const R = HL.realPorMetodo(fills, reg, null, []); assert.deepEqual(Object.keys(R), [k1]); assert.equal(R[k1].n, 2);
  assert.equal(HL.realDe({ g: g2 }, R).n, 2, "el podio ve lo real del método aunque hoy tenga otros umbrales");
});

test("alto 7 · la financiación agregada por días (nSamples) se reparte por horas abiertas, como en la app", async () => {
  const d0 = Date.UTC(2026, 10, 1), f = (c, dir, sz, px, t, pnl = 0) => ({ coin: c, dir, side: /Open Short|Close Long/.test(dir) ? "A" : "B", startPosition: /^Close/.test(dir) ? String(/Short/.test(dir) ? -sz : sz) : "0", sz: String(sz), px: String(px), time: t, closedPnl: String(pnl), fee: "0", oid: t, hash: "h" + t });
  const fills = [f("SOL", "Open Short", 1, 100, d0 + 2 * H), f("SOL", "Close Short", 1, 100, d0 + 8 * H), f("SOL", "Open Short", 1, 100, d0 + 12 * H), f("SOL", "Close Short", 1, 100, d0 + 15 * H)];
  const fund = [{ time: d0, delta: { coin: "SOL", usdc: "0.9", nSamples: 9 } }, { time: d0 + 13 * H, delta: { coin: "SOL", usdc: "0.5" } }];
  const ops = HL.opsReales(fills), FIN = HL.financiacion(ops, fund);
  assert.ok(Math.abs(FIN.get("SOL@" + (d0 + 2 * H)) - 0.6) < 1e-9, "6 de las 9 horas del día"); assert.ok(Math.abs(FIN.get("SOL@" + (d0 + 12 * H)) - 0.8) < 1e-9, "3 horas del día + la fila de su hora");
  const A = await HL.aprendeReal(fills, {}, fund, [{ c: "SOL", t0: d0 + 2 * H, t1: d0 + 8 * H, neto: 0, ret: 0, k: "x" }], 0);
  assert.equal(A.find((a) => a.t0 === d0 + 2 * H).fin, 0.6, "lo aprendido también");
});

test("app · cada operación con su método: mismo lado y los inventos del investigador por su nombre", () => {
  const H0 = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(H0, /if\(v\.l&&o\.lado&&\+v\.l!==o\.lado\)continue/); assert.match(H0, /\[\.\.\.\(X\.inv\.aprobadas\|\|\[\]\),\.\.\.\(X\.inv\.casi\|\|\[\]\)\]\.find\(z=>z&&"inv:"\+z\.k===k0\)/);
});

test("medio 8 · una cripto en margen AISLADO no se abre (avisa una vez al día); si no se puede leer el margen, tampoco; las demás sí", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }, { c: "ETH", dir: 1 }] }); W.aislado = ["BTC"]; conecta(W); await silencio(() => HL.ronda());
  const ab = W.ordenes.filter((o) => !o.reduce && !o.stop).map((o) => o.c); assert.ok(!ab.includes("BTC")); assert.ok(ab.includes("ETH"));
  assert.equal(W.avisos.filter((a) => /AISLADO/.test(a)).length, 1);
  const W2 = mundo({ quiere: [{ c: "ETH", dir: 1 }] }); W2.margenFallo = 1; conecta(W2); await silencio(() => HL.ronda()); assert.equal(W2.ordenes.filter((o) => !o.reduce && !o.stop).length, 0);
});

test("alto 15 · chat: si no se puede leer NADA del historial, se dice (null) en vez de pasar un catálogo vacío como si fuera el de verdad", async () => {
  const AP = await import("../runner/aporta.mjs"); assert.equal(await AP.cargaMemoria(async () => { throw new Error("sin red"); }), null);
  assert.match(readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8"), /\n  if \(!mx\.ok\) log\("Cierre manual: no he podido coger el cerrojo/);
});
