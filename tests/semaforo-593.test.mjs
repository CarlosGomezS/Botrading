// #593 · 🚦 semáforo del mercado y 📈 búsqueda de métodos largos (lo eligió el usuario)
import test from "node:test";
test.afterEach(() => { process.exitCode = 0; });
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, mundo, conecta, abiertas, silencio } = await import("./hl-mundo.mjs");
const { decrypt } = await import("../runner/real-cfg.mjs");
const leer = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const cs = (W) => abiertas(W).map((x) => x.c).sort();

test("el semáforo: Bitcoin en 30 días (720 h) → alcista fuerte (> +10 %), bajista (< −10 %) o lateral; sin datos, nada", () => {
  const D = (a, b) => ({ M: { BTC: { C: Float64Array.from({ length: 800 }, (_, i) => (i <= 79 ? a : i === 799 ? b : (a + b) / 2)) } } });
  assert.equal(HL.semaforo(D(100, 111)).r, "alcista"); assert.equal(HL.semaforo(D(100, 89)).r, "bajista"); assert.equal(HL.semaforo(D(100, 105)).r, "lateral");
  assert.equal(HL.semaforo({ M: { BTC: { C: new Float64Array(100) } } }), null); assert.equal(HL.semaforo(null), null);
});

test("🚦 con Bitcoin en alcista fuerte el bot NO abre cortos (los largos sí) y lo apunta para la app", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: -1 }, { c: "ETH", dir: 1 }] }); conecta(W); W.sem = { c30: 0.15, r: "alcista" };
  await silencio(() => HL.ronda()); assert.deepEqual(cs(W), ["ETH"]);
  const S = JSON.parse(await decrypt(W.guardado, process.env.REAL_VIEW_PASS)); assert.equal(S.semaforo.r, "alcista");
  const W2 = mundo({ quiere: [{ c: "BTC", dir: -1 }] }); conecta(W2); W2.sem = { c30: -0.29, r: "bajista" }; await silencio(() => HL.ronda()); assert.deepEqual(cs(W2), ["BTC"], "en bajista, como siempre");
  assert.match(leer("runner/hl-real.mjs"), /if \(sinCortos\(estado\.semaforo\) && lado < 0\) \{ privado\(/, "tampoco recarga cortos (#603: también con rebote)");
  assert.match(leer("index.html"), /function semaforoHtml\(\)/);
});

test("📈 el investigador busca también LARGOS: la mitad de la evolución parte de los mejores largos y la IA propone al menos 4", async () => {
  const INV = await import("../runner/investigador.mjs"); assert.equal(INV.MITAD_LARGOS, 0.5);
  const s = leer("runner/investigador.mjs"); assert.match(s, /if \(\(?r\.dir > 0(?:\s*\|\|\s*\(r\.rot && r\.rot\.modo !== "corto"\))?\)? && z && Number\.isFinite\(\+z\.t\)\) \{ largos\.push\(it\)/); assert.match(s, /deL = (?:\!deNicho && )?largos\.length > 0 && rnd\(\) < MITAD_LARGOS/);
  assert.match(INV.promptIA(INV.nuevaMemoria(), [], "x"), /al menos [45] LARGAS/i);
});
