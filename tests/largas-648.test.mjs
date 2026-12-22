// #648 · ⏳ operaciones largas: el laboratorio inventa métodos de 1 día a 1 mes (2 semanas, 1 mes), el trailing dura como mucho 30 días y,
//   para los de 2 semanas / 1 mes / trailing, la prueba contra la suerte junta los 90 días ocultos y las criptos secretas (mismo listón).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const L = await import("../runner/caza-lab.mjs"), src = readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8");
test("duraciones nuevas: de 24 h a 720 h, nada de horas sueltas", () => {
  assert.deepEqual(L.SAL_LAB, [24, 48, 72, 120, 168, 336, 720]); assert.equal(L.MAX_DUR, 720); assert.match(src, /SAL = SAL_LAB, STP/);
  assert.match(src, /salidaTr\(M\[c\], T, i, a\[i\], g\.tr, a, Math\.min\(n - 1, i \+ MAX_DUR\)\)/);
});
test("examen de los largos: junta las dos partes ocultas, mismo listón (30 operaciones y t ≥ 1,5)", () => {
  assert.match(src, /if \(muyLento\(g\) \|\| esTr\(g\)\) \{ const zA = C\(ops0, cut, n - 1, 1, true\), zB = C\(sec, 260, cut, 1, true\)/); assert.match(src, /r\.okS = significativo\(ais, oosS, (?:LIS|\{ \.\.\.LIS, is: SIN_LISTON_IS \? 0 : LIS\.is \})\)/);
  assert.equal(L.OOS_N, 30); assert.equal(L.OOS_T, 1.5); assert.ok(L.significativo({ t: 5 }, { n: 29, t: 9 }) === false);
});
