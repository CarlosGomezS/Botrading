// #643 · 🎓 súper-examen (examen-duro.mjs): criptos secretas fijas, 3 trozos antes del examen, tortura por separado, tamaño que sale del
//   entrenamiento, cupo de 3 por semana, listón que sube y cuarentena según el ritmo. Y que nada mire después del corte.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const ED = await import("../runner/examen-duro.mjs");
const { cartera, caidaHoraria } = await import("../runner/caza-hl.mjs");
const LAB = await import("../runner/caza-lab.mjs");
const n = 24 * 400;
const serie = (f) => { const C = new Float64Array(n), Hi = new Float64Array(n), Lo = new Float64Array(n), F = new Float64Array(n); for (let i = 0; i < n; i++) { C[i] = f(i); Hi[i] = C[i] * 1.001; Lo[i] = C[i] * 0.999; } return { C, Hi, Lo, F }; };
const f = { cartera, caidaHoraria };

test("criptos secretas: nunca BTC ni ETH, fijas (no dependen de la fecha) y más o menos 1 de cada 4", () => {
  assert.equal(ED.secreta("BTC"), false); assert.equal(ED.secreta("ETH"), false);
  const L = Array.from({ length: 400 }, (_, i) => "C" + i), s = L.filter(ED.secreta).length;
  assert.ok(s > 70 && s < 130, "≈ 25 %: " + s); assert.deepEqual(L.filter(ED.secreta), L.filter(ED.secreta));
  const { vis, sec } = ED.separa(L.map((c, i) => [i, c, 1, i + 5])); assert.equal(vis.length + sec.length, 400); assert.ok(sec.every((o) => ED.secreta(o[1])) && vis.every((o) => !ED.secreta(o[1])));
});

test("filtro 1: 3 trozos iguales que acaban justo en el corte (antes de los 90 días ocultos)", () => {
  const T = ED.tramos3(260, 9000); assert.equal(T.length, 3); assert.equal(T[0][0], 260); assert.equal(T[2][1], 9000); assert.equal(T[0][1], T[1][0]); assert.equal(T[1][1], T[2][0]);
});

test("listón: nunca por debajo del de siempre, sube con los intentos y respeta el tope", () => {
  assert.equal(ED.liston(2.5, 10), 2.5); assert.equal(ED.liston(1.5, 1, 2.0), 1.5); assert.equal(ED.liston(2.5, 1e6), 3.2); assert.equal(ED.liston(1.5, 200, 2.0), 2.0);
  assert.ok(LAB.significativo({ t: 4.5 }, { n: 40, t: 3.5 })); assert.ok(!LAB.significativo({ t: 4.5 }, { n: 40, t: 3.5 }, { is: 5, oos: 3 }));
});

test("tamaño: con esc 0,5 cada operación cuenta la mitad (y la caída hora a hora también)", () => {
  const M = { A: serie((i) => (i < 100 ? 100 : 80)) }, ops = [[50, "A", 1, 200]];
  const a = cartera(ops, M, 0, n - 1, 1), b = cartera(ops, M, 0, n - 1, 1, 0, 1, { esc: 0.5 });
  assert.ok(Math.abs(b.ret - a.ret / 2) < 1e-9, `${a.ret} / ${b.ret}`);
  const d1 = caidaHoraria(ops, M, 0, n - 1, 1), d2 = caidaHoraria(ops, M, 0, n - 1, 1, 0, 1, 0.5); assert.ok(d2 < d1 * 0.6 && d2 > d1 * 0.4);
});

// mercado: A sube poco a poco con dientes de sierra (un método que compra cada día gana a menudo); B es muy volátil
const sube = (i) => 100 * Math.exp(0.0003 * i) * (1 + 0.01 * Math.sin(i / 9));
const opsDiarias = (c, L = 20) => { const o = []; for (let i = 300; i < n - 50; i += 24) o.push([i, c, 1, i + L]); return o; };

test("filtro 2-3: un método regular aprueba; el mismo con TODO el beneficio en una operación lenta no", () => {
  const M = { A: serie(sube), B: serie(sube), C: serie(sube), D: serie(sube) };
  const ops = ["A", "B", "C", "D"].flatMap((c) => opsDiarias(c)).sort((p, q) => p[0] - q[0]), cut = n - 1 - 90 * 24;
  const x = ED.duro(ops, M, 260, cut, { f }); assert.equal(x.f1.ok, true); assert.equal(x.f3.esc, 1); assert.equal(x.f2.ok, true, JSON.stringify(x.f2)); assert.equal(x.ok, true); assert.ok(x.calmar > 0);
  // un lento que gana solo por un pelotazo: en plano todo el tiempo salvo un salto del 60 % en una de sus operaciones
  const salto = (i) => (i < 4000 ? 100 : 160), M2 = { A: serie(salto), B: serie(() => 100), C: serie(() => 100) }, ops2 = [[3990, "A", 1, 4100], [1000, "B", 1, 1100], [2000, "C", 1, 2100], [5000, "B", 1, 5100], [6000, "C", 1, 6100]];
  const y = ED.duro(ops2, M2, 260, cut, { f, lento: true }); assert.equal(y.f2.ok, false); assert.ok(y.f2.conc > ED.CONC_MAX || !(y.f2.sinMejores > 0)); assert.equal(y.ok, false);
  assert.ok(ED.motivosDuro(y).length > 0);
});

test("filtro 3: si cae mucho, se prueba con menos tamaño (75 %, 50 %); si ni con la mitad, suspende", () => {
  assert.deepEqual(ED.tamano((e) => 0.2 * e), { esc: 1, dd: 0.2 }); assert.equal(ED.tamano((e) => 0.38 * e).esc, 0.75); assert.equal(ED.tamano((e) => 0.46 * e).esc, 0.5);
  const x = ED.tamano((e) => 0.8 * e); assert.equal(x.esc, null); assert.equal(x.dd, 0.4);
});

test("nada del súper-examen mira después del corte (cambiar los 90 días ocultos no cambia nada)", () => {
  const M = { A: serie(sube), B: serie(sube), C: serie(sube) }, ops = ["A", "B", "C"].flatMap((c) => opsDiarias(c)), cut = n - 1 - 90 * 24;
  const a = ED.duro(ops, M, 260, cut, { f }); for (const c of ["A", "B", "C"]) for (let i = cut; i < n; i++) { M[c].C[i] *= 0.3; M[c].Hi[i] = M[c].C[i]; M[c].Lo[i] = M[c].C[i]; }
  assert.deepEqual(ED.duro(ops, M, 260, cut, { f }), a);
});

test("cupo: 3 métodos distintos por semana; uno que ya tiene plaza la conserva; la semana siguiente vuelve a haber 3", () => {
  const mem = {}; assert.ok(ED.cupo(mem, "a", 10) && ED.cupo(mem, "b", 10) && ED.cupo(mem, "c", 10)); assert.equal(ED.cupo(mem, "d", 10), false); assert.equal(ED.cupo(mem, "a", 10), true);
  assert.equal(mem.examinados, 3); assert.ok(ED.cupo(mem, "d", 11)); assert.equal(mem.examinados, 4);
});

test("criptos secretas y vecinos: reglas", () => {
  assert.equal(ED.secretasOk({ n: 20, ret: 0.1, pf: 1.3 }), true); assert.equal(ED.secretasOk({ n: 20, ret: -0.01, pf: 0.9 }), false); assert.equal(ED.secretasOk({ n: 3, ret: 0, pf: 0 }), true); assert.equal(ED.secretasOk({ n: 3, ret: -0.02, pf: 0 }), false);
  assert.equal(ED.vecinosDuro([0.1, 0.2]), true); assert.equal(ED.vecinosDuro([0.1, -0.2]), false); assert.equal(ED.vecinosDuro([]), false);
});

test("filtro 5: cuarentena según el ritmo (rápidos 30 días y 25 operaciones; lentos 60 y 12)", () => {
  assert.deepEqual(ED.cuarDe(false), { dias: 30, n: 25 }); assert.deepEqual(ED.cuarDe(true), { dias: 60, n: 12 });
  const z = { n: 30, ret: 0.05, pf: 1.5, dd: 0.05 }; assert.equal(LAB.cuarPasa(40, z, 25, 0.2), true); assert.equal(LAB.cuarPasa(40, z, 12, 0.2, 60), false); assert.equal(LAB.cuarPasa(61, z, 12, 0.2, 60), true);
  assert.equal(LAB.provFalla({ cuar: { ok: false, dias: 70, n: 20, min: 12, dmin: 60 } }), true); assert.equal(LAB.provFalla({ cuar: { ok: false, dias: 45, n: 5, min: 12, dmin: 60 } }), false);
});

test("dinero real: con «podio» o «trailing» usa el tamaño con el que aprobó (entre 50 y 100 %); sin dato, el de siempre", async () => {
  const HR = await import("../runner/hl-real.mjs");
  assert.equal(HR.escReal({ esc: 0.75 }), 0.75); assert.equal(HR.escReal({ ex: { esc: 0.5 } }), 0.5); assert.equal(HR.escReal({}), 1); assert.equal(HR.escReal({ esc: 0.1 }), 0.5); assert.equal(HR.escReal(null), 1);
  const src = readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8"); assert.match(src, /Math\.min\(\(uso \/ plazas\) \* escReal\(M0\.x\), eq\)/);
});

test("el laboratorio y el investigador usan el súper-examen (y el podio va por Calmar)", () => {
  const lab = readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8"), inv = readFileSync(new URL("../runner/investigador.mjs", import.meta.url), "utf8"), app = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(lab, /separa\(ops0\)/); assert.match(lab, /cupo\(mem, k, semanaDe\(\)\)/); assert.match(lab, /b\.calmar/); assert.match(lab, /cuarDe\(lento\(x\.g\)\)/);
  assert.match(inv, /duro\(vis\.map/); assert.match(inv, /cupo\(mem, it\.k, SEM\)/); assert.match(inv, /cuarDe\(hMax >= 48\)/);
  assert.match(app, /duroHtml=x=>/); assert.match(app, /SÚPER-EXAMEN/);
});

test("#665 · los de trailing pueden perder hasta un 15 % en un trozo; los demás, 10 %", () => {
  assert.equal(ED.F1_PIERDE, 0.1); assert.equal(ED.F1_PIERDE_TR, 0.15);
  const src = readFileSync(new URL("../runner/examen-duro.mjs", import.meta.url), "utf8"); assert.match(src, /Math\.min\(\.\.\.f1\) > -\(esTrail \? F1_PIERDE_TR : F1_PIERDE\)/);
  assert.match(readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8"), /tr: esTr\(g\), f: \{ cartera, caidaHoraria \}/);
});
