import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as F from "../runner/formula.mjs";
const n = 3000, T = Array.from({ length: n }, (_, i) => Date.UTC(2026, 0, 1) + i * 3600e3);
const serie = (f) => { const C = Float64Array.from({ length: n }, (_, i) => f(i)); return { C, O: C, Hi: C.map((x) => x * 1.003), Lo: C.map((x) => x * 0.997), V: new Float64Array(n).fill(1000), F: new Float64Array(n).fill(0.00001) }; };
test("#704 · 👁️ piezas de lectura de gráfica: en la lista blanca, sin unidades y calculables", () => {
  for (const op of ["estructura", "dist_resist", "dist_soporte", "toques", "pendiente", "canal", "compresion"]) {
    assert.ok(F.OP1W.includes(op), op); const f = [op, ["s", "cierre"], 168]; assert.deepEqual(F.validaNodo(f), f); assert.equal(F.unidad(f), "1", op + " adimensional"); }
  const baja = serie((i) => 100 * Math.exp(-i / 900) * (1 + 0.1 * Math.sin(i / 8))), sube = serie((i) => 100 * Math.exp(i / 900) * (1 + 0.1 * Math.sin(i / 8)));
  const M = { BTC: sube, A: baja, B: sube }, U = ["BTC", "A", "B"], ctx = { M, U, n, T, _pre: new Map() };
  const E = F.calcula(["estructura", ["s", "cierre"], 72], ctx), P = F.calcula(["pendiente", ["s", "cierre"], 336], ctx);
  assert.ok(E[1][n - 1] < 0 && E[2][n - 1] > 0, "estructura bajista en la que cae, alcista en la que sube");
  assert.ok(P[1][n - 1] < 0 && P[2][n - 1] > 0, "pendiente con signo correcto");
});
test("#704 · el generador del investigador usa las piezas nuevas (inventa solo, sin familias dadas)", () => {
  let k = 0, s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 400; i++) { const r = F.inventa(rnd, {}); if (r && JSON.stringify(r.f).match(/"(estructura|dist_resist|dist_soporte|toques|pendiente|canal|compresion)"/)) k++; }
  assert.ok(k > 40, "aparecen en muchas fórmulas inventadas: " + k);
});
test("#704 · 🧠→📚 un invento como familia: umbral fijado con entrenamiento y señal +1/−1 por cripto", () => {
  const baja = serie((i) => 100 * Math.exp(-i / 900) * (1 + 0.05 * Math.sin(i / 30))), M = { BTC: baja, A: baja }, U = ["BTC", "A"];
  const r = F.fijaUmbral(F.valida({ f: ["pendiente", ["s", "cierre"], 168], lado: 0, q: 6, dir: -1, h: 4, s: 0 }), M, U, T, 1800);
  assert.ok(r && Number.isFinite(r.u), "umbral fijo"); const fn = F.senalFormula(r, M, U, T), o = fn(M.A);
  assert.ok(o.some((x) => x === -1), "da cortos"); assert.ok(!o.some((x) => x === 1), "nunca largos si dir −1");
  assert.equal(fn({}).length, n, "cripto desconocida: sin señal");
});
test("#704 · el laboratorio mete los inventos como familias por su id y el bot real las calcula con la receta guardada", () => {
  const L = fs.readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8"), R = fs.readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8");
  assert.match(L, /S\.push\(\{ fam: "🧠 Invento", p: \{ fx: id \}, fx: \{ id, r, n: FX\.nombreInvento\(r\) \}, fn: FX\.senalFormula\(r, M, U, T\) \}\)/);
  assert.match(L, /else if \(z\.fx\) \{ const j = fxIdx\.get\(z\.fx\.id\); if \(j == null\) return null; z\.a = j; \}/);
  assert.match(L, /if \(S\[g\.a\] && S\[g\.a\]\.fx\) g\.fx = S\[g\.a\]\.fx; else delete g\.fx;/);
  assert.match(R, /pieza\(S0, M0\.IA, M0\.x\.RX, g\.a, g\.ia, g\.fx, D\)/);
  assert.match(R, /if \(fx && fx\.r\) \{ if \(!D\) return null; const r = FX\.valida\(fx\.r\);/);
});
test("#705 · el examen del investigador pide 1,5 como todos (decisión del usuario; con 1,5 en datos al azar aprueba alguno: lo filtra la cuarentena)", () => {
  const I = fs.readFileSync(new URL("../runner/investigador.mjs", import.meta.url), "utf8");
  assert.match(I, /export const INV_OOS_FIJO = 1\.5;/);
  assert.match(I, /if \(SIN_FIABILIDAD\) \{ w\.lis\.is = 0; w\.lis\.oos = INV_OOS_FIJO; \}/);
});
