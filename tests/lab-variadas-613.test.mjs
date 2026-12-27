// #613 · 🌈 las «casi» del laboratorio, variadas (como mucho 3 por familia) y 🔎 por qué no aprueban
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const L = await import("../runner/caza-lab.mjs");
const src = readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8");

test("variadas: como mucho 3 de cada familia (misma señal que confirma + mismo filtro), en el mismo orden", () => {
  const x = (a, b, f, i) => ({ i, g: { a, b, f } }), lista = [x(1, 9, "f", 0), x(2, 9, "f", 1), x(3, 9, "f", 2), x(4, 9, "f", 3), x(5, 8, "f", 4), x(6, 9, "otro", 5), x(7, undefined, "f", 6)];
  assert.deepEqual(L.variadas(lista, 60).map((y) => y.i), [0, 1, 2, 4, 5, 6], "la 4.ª de la familia b9|f se queda fuera");
  assert.deepEqual(L.variadas(lista, 2).map((y) => y.i), [0, 1]);
  assert.match(src, /const U0 = mem\.casi\.sort\(\(a, b\) => notaCasi\(b\) - notaCasi\(a\)\)/, "el orden sigue siendo la nota de ANTES del examen (#646 · sin media nota a los lentos)"); assert.match(src, /mem\.casi = \[\.\.\.variadas\(/);
});

test("motivos: cada condición de aprobar tiene su motivo; el contador solo se registra (no decide nada)", () => {
  assert.deepEqual(L.motivosNoAprueba({ okA: true, okB: true, okC: true, okS: true, o: { ret: 0.1, retTarde: 0.05 }, c2: { ret: 0.02 } }, true), []);
  assert.deepEqual(L.motivosNoAprueba({ okA: false, okB: true, okS: false, o: { ret: -0.1, retTarde: -0.01 }, c2: { ret: -0.02 } }, false),
    ["no gana con fuerza en toda la historia", "pierde en el examen oculto", "no aguanta el doble de coste", "podría ser suerte", "no aguanta entrar una hora tarde", "frágil: sus vecinos no ganan"]);
  assert.equal((src.match(/MOTIVOS/g) || []).length, 21,   /* #769 · +2: «sin datos de las criptos retiradas» */   /* #745 · +2: «casi las mismas señales que uno del podio» */ /* #714 · +4: variante repetida y prueba del azar */ /* #675 · +2: «no llega a la nota del examen oculto» */ "se declara, se cuenta (también en el cupo del súper-examen, #643), se registra y se publica; nada más lo lee");
  assert.ok(!/if \(MOTIVOS|MOTIVOS\[[^\]]*\] [<>]|&& MOTIVOS/.test(src), "nada decide con MOTIVOS");
  assert.match(readFileSync(new URL("../index.html", import.meta.url), "utf8"), /Por qué no aprueban \(última ronda\)/);
});
