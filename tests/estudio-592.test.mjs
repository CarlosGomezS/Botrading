// #592 · 🔬 estudio del laboratorio: solo informe (costes reales, parecido entre candidatos) y sin cambiar nada del laboratorio
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const E = await import("../runner/estudio.mjs"), HLm = await import("../runner/caza-hl.mjs");
const leer = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("costes reales: comisión y deslizamiento frente al cierre de la vela anterior, solo porcentajes", () => {
  const H = 3600e3, T = Array.from({ length: 10 }, (_, i) => 1.7e12 + i * H), C = Float64Array.from(T, () => 100), M = { BTC: { C } };
  const fills = [{ coin: "BTC", time: T[5] + 60e3, side: "B", dir: "Open Long", px: "100.2", sz: "1", fee: "0.05" }, { coin: "BTC", time: T[7] + 60e3, side: "A", dir: "Close Long", px: "99.9", sz: "1", fee: "0.05" }];
  const c = E.costesReales(fills, M, T);
  assert.equal(c.abre.media, 0.2); assert.equal(c.cierra.media, 0.1); assert.equal(c.comision, 0.05); assert.equal(c.porLadoReal, 0.2); assert.equal(c.porLadoLab, 0.095);
  assert.match(c.veredicto, /OPTIMISTA/); assert.doesNotMatch(JSON.stringify(c), /BTC|0x/);
});

test("parecido: correlación y grupos de ideas que ganan y pierden los mismos días", () => {
  const a = Array.from({ length: 60 }, (_, i) => Math.sin(i)), b = a.map((x) => x * 2 + 0.01), c = Array.from({ length: 60 }, (_, i) => Math.cos(i * 7));
  assert.equal(E.correlacion(a, b), 1); assert.ok(Math.abs(E.correlacion(a, c)) < 0.5);
  const C = [a, b, c].map((x) => [a, b, c].map((y) => E.correlacion(x, y))); assert.deepEqual(E.grupos(["a", "b", "c"], C, 0.7).map((g) => g.length), [2, 1]);
});

test("el laboratorio no cambia: los ajustes del estudio solo valen con ESTUDIO=1 (y el estudio no toca su caché ni el dinero)", () => {
  delete process.env.ESTUDIO; delete process.env.ESTUDIO_SOLO;
  const meta = { universe: ["BTC", "ETH", "SOL"].map((name) => ({ name })) }, ctxs = [{ dayNtlVlm: "9e9" }, { dayNtlVlm: "9e9" }, { dayNtlVlm: "9e9" }];
  process.env.ESTUDIO_SOLO = "ETH"; assert.deepEqual(HLm.universo(meta, ctxs), ["BTC", "ETH", "SOL"], "sin ESTUDIO=1 no filtra"); delete process.env.ESTUDIO_SOLO;
  const s = leer("runner/caza-hl.mjs"); assert.match(s, /process\.env\.ESTUDIO === "1" \? \{ v: 1, c: \{\} \} : await cacheSana\(U0, log\)/);
  const e = leer("runner/estudio.mjs"); assert.doesNotMatch(e, /guardaCache|exchange|HL_AGENT_KEY|aCache\(/); assert.match(leer(".github/workflows/estudio.yml"), /HL_WALLET/); assert.doesNotMatch(leer(".github/workflows/estudio.yml"), /HL_AGENT_KEY/);
});

test("#595 · solo el estudio admite huecos de hasta 72 h (historia antigua); el laboratorio sigue con 6 h; los costes ya no dependen de la historia larga", () => {
  delete process.env.ESTUDIO; process.env.ESTUDIO_HUECO = "72"; assert.equal(HLm.huecoMax(), 6, "sin ESTUDIO=1, 6 h aunque haya ESTUDIO_HUECO");
  process.env.ESTUDIO = "1"; assert.equal(HLm.huecoMax(), 72); delete process.env.ESTUDIO; delete process.env.ESTUDIO_HUECO;
  const e = leer("runner/estudio.mjs"); assert.ok(e.lastIndexOf("costesReales(fills") > e.indexOf('process.env.WF_DIAS = "540"'), "los costes se miden con los datos de 540 días");
});
