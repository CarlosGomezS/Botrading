// #610 · 🔎 por qué suspende cada fórmula y 🌈 a validación ideas DISTINTAS (no 60 copias)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const I = await import("../runner/investigador.mjs");
const src = readFileSync(new URL("../runner/investigador.mjs", import.meta.url), "utf8");

test("distintas: si dos ideas operan casi lo mismo en entrenamiento, pasa solo la mejor", () => {
  const ops = { a: ["1|X", "2|X", "3|Y", "4|Y"], b: ["1|X", "2|X", "3|Y", "9|Z"], c: ["5|X", "6|X", "7|Y"], d: [], e: ["8|Q"] };
  const L = ["a", "b", "c", "d", "e"].map((k) => ({ k }));
  assert.deepEqual(I.distintas(L, (it) => ops[it.k]).map((x) => x.k), ["a", "c", "e"], "b es copia de a; d no opera");
  assert.deepEqual(I.distintas(L, (it) => ops[it.k], 2).map((x) => x.k), ["a", "c"], "respeta el máximo");
  assert.match(src, /const aValidar = distintas\(pobl, \(it\) => \{[^\n]*F\.operaciones\(it\.r, V, th, U, I0, V0\)/, "solo con operaciones de ENTRENAMIENTO (I0 → V0)");
});

test("examen: cada condición de «aprueba» tiene su motivo de suspenso, y no se rebaja ninguna", () => {
  const ap = src.match(/const aprueba = ([^;]+);/)[1].split(" && ").map((x) => x.trim());
  assert.deepEqual(ap, ["is.ret > 0", "is.pf >= 1.2", "is.t >= LI.is", "oc.n >= 30", "oc.t >= LI.oos", "oc.ret > 0", "oc.pf >= 1", "c2.ret > 0", "pct >= 0.95", "vecinos >= 0.75", "vecIs", "tramos >= 3", "ddIs < INV_DD", "tarde.ret > 0", "D.ok", "secretasOk(secz)"]);   /* #619 · + caída y entrar tarde */   /* #643 · 🎓 súper-examen: listón que sube (nunca por debajo de INV_IS_T / INV_OOS_T), vecinos con costes ×2, filtros 1-3 y criptos secretas */
  assert.match(src, /LI = \(w && w\.lis\) \|\| \{ is: INV_IS_T, oos: INV_OOS_T \}/); assert.match(src, /liston\(INV_IS_T,/);
  assert.match(src, /export const INV_IS_T = 2\.5, INV_OOS_T = 1\.5, INV_DD = 0\.3;/, "#619/#653 · el mismo listón que el laboratorio (nunca más bajo)");
  const fa = src.match(/const fallos = \[([\s\S]*?)\]\.filter/)[1];
  for (const c of ap) assert.ok(fa.includes("[!(" + c + "),"), "falta el motivo de " + c);
  assert.match(src, /tramos, fallos, esc/); assert.match(src, /· falla: " \+ x\.ex\.fallos\.join\(", "\)/);
  assert.doesNotMatch(src.slice(src.indexOf("export function promptIA"), src.indexOf("export function promptIA") + 6000), /motivosEx/, "la IA no ve los motivos del examen");
});
