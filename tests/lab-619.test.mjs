// #619 · laboratorio (auditoría externa): examen del investigador con el mismo listón que el clásico, fórmulas sin niveles de precio (decisión B
//   del usuario, solo para las nuevas), medias que no se rompen si falta la primera vela, cartera que no toca las operaciones, Groq sin perder el final.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const F = await import("../runner/formula.mjs"), CH = await import("../runner/caza-hl.mjs"), C2 = await import("../runner/caza-hl2.mjs");
const leer = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const S = (x) => ["s", x];

test("📏 sin niveles: valen cambios, z, rangos y cocientes de lo mismo; no valen precio frente a Bitcoin ni precio frente a un número", () => {
  for (const f of [["/", S("cierre"), ["ema", S("cierre"), 24]], ["cambio", S("cierre"), 6], ["z", S("volumen"), 24], ["rango", S("cierre")], ["mayor", ["cambio", S("btc"), 24], 0.02], ["-", ["log", S("cierre")], ["log", ["retraso", S("cierre"), 24]]], ["*", S("financiacion"), S("hora")]])
    assert.ok(F.sinNiveles(f), JSON.stringify(f));
  for (const f of [["/", S("cierre"), S("btc")], ["menor", 0.28, S("minimo")], ["-", S("cierre"), ["retraso", S("cierre"), 24]], S("cierre"), ["*", S("cierre"), S("cierre")], ["+", ["cambio", S("cierre"), 6], S("cierre")],
    ["/", ["+", ["/", ["cambio", S("cierre"), 6], ["suma", ["+", ["/", ["cambio", S("minimo"), 6], ["suma", S("maximo"), 12]], ["suma", S("cierre"), 24]], 12]], ["suma", S("cierre"), 24]], ["max", S("btc"), 6]]])
    assert.ok(!F.sinNiveles(f), JSON.stringify(f));
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 300; i++) { const r = F.inventa(rnd); assert.ok(F.sinNiveles(r.f)); assert.ok(F.sinNiveles(F.muta(r, rnd).f)); assert.ok(F.sinNiveles(F.cruza(r, F.inventa(rnd), rnd).f)); }
  const inv = leer("runner/investigador.mjs"); assert.match(inv, /if \(!F\.sinNiveles\(r\.f\)\) \{ conNiveles\+\+; return null; \}/); assert.match(inv, /REGLA OBLIGATORIA[^\n]*SIN UNIDADES/);
  assert.doesNotMatch(leer("runner/hl-real.mjs"), /sinNiveles/, "decisión del usuario: los métodos que ya existen no se tocan");
});

test("🎓 examen del investigador: mismo listón que el laboratorio clásico y la nota no mira el tramo siguiente", () => {
  const inv = leer("runner/investigador.mjs"), lab = leer("runner/caza-lab.mjs");
  const m = inv.match(/export const INV_IS_T = ([\d.]+), INV_OOS_T = ([\d.]+), INV_DD = ([\d.]+);/); assert.ok(m); assert.equal(+m[1], +lab.match(/IS_T = ([\d.]+);/)[1]); assert.equal(+m[2], +lab.match(/OOS_T = ([\d.]+),/)[1]); assert.equal(+m[3], 0.3);
  assert.match(inv, /caidaHoraria\(vis\.map\(\(x\) => x\.slice\(\)\), M, I0, CUT, (?:P|pl), 0, 1, esc\)/); assert.match(inv, /tarde = cartera\(retrasa\(ev\), M, CUT, n - 1, (?:P|pl), 0, 2, \{ esc \}\)/);   /* #643 · sin criptos secretas y con su tamaño */
  assert.match(inv, /\|\| i \+ h > i1\) continue;/); assert.match(inv, /PEN\.push\(\[i \+ h, \(z \/ P\) \* eq\]\)/); assert.doesNotMatch(inv, /eq \+= \(z \/ P\) \* eq;/);
  assert.match(inv, /const ddH = Math\.max\(Math\.abs\(\+z\.dd \|\| 0\), caidaHoraria\(/);
});

test("📈 una media (ema) no se rompe entera si falta la primera vela; con datos completos da lo mismo que antes", () => {
  const a = [...C2.ema([NaN, 1, 2, 3], 2)], b = [...C2.ema([1, 2, 3], 2)]; assert.ok(Number.isNaN(a[0])); assert.deepEqual(a.slice(1), b);
  assert.match(leer("runner/ia-receta.mjs"), /let e = NaN; for \(let i = 0; i < C\.length; i\+\+\) \{ if \(Number\.isFinite\(C\[i\]\)\) e = Number\.isFinite\(e\) \? e \+ k \* \(C\[i\] - e\) : C\[i\];/);
});

test("💼 la cartera simulada no escribe nada dentro de las operaciones (otras pruebas las reutilizan) y no baja de 0", () => {
  const n = 60, M = { A: { C: Array.from({ length: n }, (_, i) => 100 + i), F: new Array(n).fill(0), Hi: Array.from({ length: n }, (_, i) => 101 + i), Lo: Array.from({ length: n }, (_, i) => 99 + i) } };
  const ops = [[5, "A", 1, 10, 0], [20, "A", -1, 25, 0]], copia = JSON.stringify(ops), r1 = CH.cartera(ops, M, 0, n, 1);
  assert.equal(JSON.stringify(ops), copia); assert.ok(ops.every((o) => !("eqIn" in o) && !("finR" in o))); assert.deepEqual(CH.cartera(ops, M, 0, n, 1), r1, "repetir da lo mismo");
  assert.match(leer("runner/caza-hl.mjs"), /if \((?:libres > 0|libres \+ 1e-9 >= wo) && eq > 0 && /); assert.ok(r1.ret > -1);
});

test("✂️ Groq: si el texto no cabe se recorta por en medio y se conserva el final (formato JSON y reglas)", async () => {
  const { recortaMedio, GROQ_CHARS } = await import("../runner/investigador.mjs"), t = "INICIO" + "x".repeat(30000) + "Responde SOLO este JSON";
  const r = recortaMedio(t); assert.ok(r.length <= GROQ_CHARS); assert.ok(r.startsWith("INICIO")); assert.ok(r.endsWith("Responde SOLO este JSON")); assert.equal(recortaMedio("corto"), "corto");
});

test("🧹 la IA de recetas ya no pregunta por las Tortugas ni los ETF; subtítulos con corchetes en el nombre", async () => {
  const s = leer("runner/ia-lab.mjs"); assert.doesNotMatch(s, /await tortugas\(MS/); assert.doesNotMatch(s, /await etf\(MS/);
  const { sacaLista } = await import("../runner/aporta.mjs"); const h = 'x"captionTracks":[{"baseUrl":"u","name":{"simpleText":"Spanish [auto-generated]"},"languageCode":"es"}],"otro":[1]';
  assert.equal(JSON.parse(sacaLista(h, '"captionTracks":'))[0].name.simpleText, "Spanish [auto-generated]");
  assert.match(leer("runner/aporta.mjs"), /catch \(e\) \{ await conRepo\(\(dir\) => \{ rmSync\(path\.join\(dir, "entrada", id\)/);
});
