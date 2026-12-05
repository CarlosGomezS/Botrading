// v1.0 · #496 · 👥 EQUIPOS de métodos en el laboratorio de Hyperliquid (05/12/2026): varios «casi» de ideas distintas en la misma cartera,
//   cada operación con el stop de SU método; mismo examen que un método suelto. Y el bot real sigue a todos los miembros de un equipo aprobado.
import test from "node:test";
import assert from "node:assert/strict";
import { cartera, caidaHoraria } from "../runner/caza-hl.mjs";
import { equiposDe, EQ_N, iaEnUso } from "../runner/caza-lab.mjs";
import { equipoMiembros } from "../runner/hl-real.mjs";

// una cripto que baja un 10 % en la hora 2 y luego se recupera
const M = { AAA: { C: [100, 100, 100, 90, 95, 100, 100, 100], Hi: [100, 100, 100, 100, 95, 100, 100, 100], Lo: [100, 100, 100, 90, 90, 100, 100, 100], F: new Array(8).fill(0) } };

test("cartera: cada operación usa SU stop (o[4]) si lo trae; si no, el de la llamada", () => {
  const sinStop = cartera([[1, "AAA", 1, 6]], M, 0, 7, 5, 0), conStop = cartera([[1, "AAA", 1, 6, 0.03]], M, 0, 7, 5, 0);
  assert.ok(sinStop.ret > conStop.ret, `sin stop vuelve a 100 (${sinStop.ret}); con stop del 3 % sale perdiendo (${conStop.ret})`);
  assert.ok(conStop.ret < -0.005, "el stop del 3 % hace perder: " + conStop.ret);
  const llamada = cartera([[1, "AAA", 1, 6]], M, 0, 7, 5, 0.03); assert.ok(Math.abs(llamada.ret - conStop.ret) < 1e-12, "igual que pasar el stop en la llamada");
  const op0 = cartera([[1, "AAA", 1, 6, 0]], M, 0, 7, 5, 0.03); assert.ok(Math.abs(op0.ret - sinStop.ret) < 1e-12, "o[4]=0 → sin stop aunque la llamada tenga");
});
test("caída hora a hora: también con el stop de cada operación", () => {
  const a = caidaHoraria([[1, "AAA", 1, 6]], M, 0, 7, 1, 0), b = caidaHoraria([[1, "AAA", 1, 6, 0.03]], M, 0, 7, 1, 0);
  assert.ok(a > b, `sin stop cae más (${a}) que con stop (${b})`);
});
test("equiposDe: sin azar, sin repetir, de 2 a 6 miembros, como mucho EQ_N", () => {
  const P = Array.from({ length: 14 }, (_, i) => ({ a: i })), E = equiposDe(P);
  assert.equal(E.length, EQ_N); assert.deepEqual(E, equiposDe(P), "misma lista → mismos equipos");
  assert.ok(E.every((e) => e.length >= 2 && e.length <= 6)); assert.equal(new Set(E.map((e) => e.map((x) => x.a).join(","))).size, E.length);
  assert.deepEqual(E[0].map((x) => x.a), [0, 1]); assert.deepEqual(E[4].map((x) => x.a), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(equiposDe([{ a: 0 }]), [], "con uno solo no hay equipo");
});
test("iaEnUso: también ve recetas de la IA dentro de un equipo", () => {
  assert.equal(iaEnUso({ aprobadas: [{ g: { eq: [{ a: 1 }, { a: 2, ia: "x1" }] } }] }), true);
  assert.equal(iaEnUso({ aprobadas: [{ g: { eq: [{ a: 1 }, { a: 2 }] } }] }), false);
});
test("bot real: un equipo aprobado se convierte en sus miembros (cada uno con su duración y stop); mal formado → no opera", () => {
  const x = { k: "abc", n: "👥 Equipo de 2: A ‖ B", ns: ["A · …", "B · …"], cuar: { ok: true }, g: { eq: [{ a: 1, h: 48, sl: 0.05 }, { a: 2, h: 24, sl: 0 }], h: 24, sl: 0 } };
  const E = equipoMiembros(x); assert.equal(E.length, 2); assert.equal(E[1].g.h, 24); assert.equal(E[0].g.sl, 0.05); assert.equal(E[0].n, "A · …"); assert.notEqual(E[0].k, E[1].k);
  assert.equal(equipoMiembros({ ...x, ns: ["A"] }), false); assert.equal(equipoMiembros({ k: "z", g: { a: 1 } }), null);
});
