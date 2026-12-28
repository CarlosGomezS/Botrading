// #597 · 🧠 el laboratorio aprende de lo REAL (resumen anónimo al investigador, costes reales) + podio según el mercado, sin el 5 % mejor y con diversidad
import test from "node:test";
test.afterEach(() => { process.exitCode = 0; });
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL } = await import("./hl-mundo.mjs");
const INV = await import("../runner/investigador.mjs"), CH = await import("../runner/caza-hl.mjs");
const leer = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("resumen ANÓNIMO de lo real para la IA: porcentajes y recuentos, nunca criptos ni cantidades; y el coste real por lado", () => {
  const op = (c, l, ret, reg, btcMov, coinMov, mae, mfe, h) => ({ c, l, ret, reg, btcMov, coinMov, mae, mfe, h, neto: ret * 123.45, n: "🧠 método secreto" });
  const S = { aprende: [op("SOL", -1, 0.03, "bajista", -0.02, -0.05, 0.04, 0.06, 40), op("ETH", -1, -0.02, "lateral", 0.03, 0.02, 0.03, 0.025, 30), op("BTC", -1, 0.01, "bajista", -0.01, -0.015, 0.01, 0.02, 20), op("XRP", 1, 0.02, "lateral", 0.02, 0.03, 0.005, 0.03, 10), op("DOGE", -1, -0.01, "alcista", 0.04, 0.03, 0.02, 0.01, 50), op("UNI", -1, 0.05, "bajista", -0.03, -0.06, 0.035, 0.07, 70)],
    slip: [...Array.from({ length: 6 }, () => ({ x: "señal", d: 0.1 })), { x: "abre", d: 0.9 }] };
  const R = INV.resumenAnonimo(S), t = R.txt.join(" ");
  assert.equal(R.n, 6); assert.match(t, /En total: 6 op\., aciertan 67 %/); assert.match(t, /cortos: 5 op\./); assert.match(t, /EN CONTRA/); assert.match(t, /más de un 3 % en contra/); assert.match(t, /Deslizamiento real medio .* 0\.100 %/);
  assert.doesNotMatch(t, /SOL|ETH|BTC|XRP|DOGE|UNI|\$|123|secreto/); assert.equal(R.costeLado, 0.00145);
  assert.match(INV.resumenAnonimo({ aprende: [op("SOL", -1, 0.01)] }).txt[0], /muy pocas operaciones reales/);
  const m = INV.nuevaMemoria(); m.realAnon = { n: 6, txt: R.txt }; assert.match(INV.promptIA(m, [], "x"), /LO QUE HA PASADO CON DINERO REAL/);
  assert.match(leer("runner/investigador.mjs"), /setCosteX\(RA\.costeLado \/ COST\)/); assert.match(leer("runner/privado-pub.mjs"), /"realAnon"/, "y en la rama pública va cifrado");
});

test("costes reales mayores → el laboratorio se endurece (×), nunca se abarata ni pasa de ×3", () => {
  const n = 100, C = new Float64Array(n).fill(100), M = { X: { C, Hi: C, Lo: C, O: C, V: C, F: new Float64Array(n) } }, z = () => CH.cartera([[10, "X", 1, 20, 0]], M, 0, n - 1, 1, 0).ret;
  const r1 = z(); assert.equal(CH.setCosteX(2), 2); const r2 = z(); assert.ok(Math.abs((r1 - r2) - 2 * 0.00095) < 1e-12, "el doble de costes");
  assert.equal(CH.setCosteX(0.5), 1, "nunca más barato"); assert.equal(CH.setCosteX(9), 3); CH.setCosteX(1); assert.equal(z(), r1);
});

test("por cada invento: resultado por tipo de mercado, sin su 5 % mejor y grupos de los que ganan y pierden los mismos días", () => {
  const B = Float64Array.from({ length: 2000 }, (_, i) => (i < 1000 ? 100 : 130)), tr = [[800, "X", -1, 0.02], [900, "X", -1, 0.01], [1500, "X", -1, -0.03], ...Array.from({ length: 17 }, (_, k) => [1000 + k, "X", -1, 0.001])];
  const e = INV.extrasCasi(tr, B); assert.equal(e.rg.lateral.n, 2); assert.equal(e.rg.alcista.n, 18); assert.ok(e.rg.alcista.media < 0); assert.equal(e.sin5, -0.3, "sin la mejor (+2 %), queda −0,3 %");
  const a = Array.from({ length: 60 }, (_, i) => Math.sin(i)), G = INV.gruposCasi([{ k: "b", dias: a }, { k: "a", dias: a.map((x) => x * 2) }, { k: "c", dias: a.map((_, i) => Math.cos(i * 5)) }]);
  assert.equal(G.a, "ga"); assert.equal(G.b, "ga"); assert.equal(G.c, "gc");
});

test("🚦 PASO 3: el podio deja fuera lo que pierde en el mercado de ahora (laboratorio o real), lo que vive del 5 % mejor y repeticiones del mismo grupo", () => {
  const m = (id, o, extra = {}) => ({ n: "🧠 idea " + id, g: { h: 24, sl: 0, id }, ik: "inv:" + id, inv: 1, a: { ret: 1 }, b: { ret: 0.6, n: 100, pf: 1.5, dd: 0.1 }, o: { ret: o, n: 90, pf: 1.4 }, ...extra });
  const L = [m("a", 0.3, { rg: { alcista: { n: 20, media: -0.01 } } }), m("b", 0.25, { sin5: -0.5 }), m("c", 0.2, { grupo: "g1" }), m("d", 0.19, { grupo: "g1" }), m("e", 0.1)];
  const ids = (x) => x.map((y) => y.g.id).sort();
  assert.deepEqual(ids(HL.eligeEspeculativos(L, 3, () => true, [], null, { r: "alcista" }, null)), ["c", "e"], "a (pierde en alcista), b (sin el 5 % pierde) y d (mismo grupo que c, que tiene más confianza) fuera");
  assert.deepEqual(ids(HL.eligeEspeculativos(L, 3, () => true, [], null, { r: "bajista" }, null)), ["a", "c", "e"], "en bajista, a sí vale");
  const RR = { ["esp:" + JSON.stringify(L[2].g)]: { bajista: { n: 12, media: -0.01 } } };
  assert.deepEqual(ids(HL.eligeEspeculativos(L, 3, () => true, [], null, { r: "bajista" }, RR)), ["a", "d", "e"], "c pierde con dinero REAL en bajista (12 op.): fuera, y entra d");
  assert.ok(HL.aptoMercado(m("z", 0.1, { rg: { alcista: { n: 5, media: -0.1 } } }), { r: "alcista" }, null), "con pocas operaciones no se decide");
  const H = leer("index.html"); assert.match(H, /function aptoMercado\(x\)/); assert.match(H, /&&sin5Ok\(x\)&&aptoMercado\(x\)/); assert.match(H, /\(x\.grupo&&y\.grupo&&x\.grupo===y\.grupo\)/); assert.match(H, /Lo que aprende de tu dinero real/);
  assert.match(leer("runner/hl-real.mjs"), /\(prev && prev\.semaforo\) \|\| null, \(prev && prev\.realReg\) \|\| null(, apartadosActivos\(AP\.ap\))?(, \(prev && prev\.sigueK\) \|\| null)?(, pos\.some\(\(p\) => !!\(prev && prev\.pm && prev\.pm\[p\.coin\]\)\))?(, \(prev && prev\.aprobCopia\) \|\| null)?\)/);
});
