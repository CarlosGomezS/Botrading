// #618 · 🔁 lo aprendido del dinero real se repasa cada ronda: una operación apuntada con el cierre a medias se corrige sola
import test from "node:test";
import assert from "node:assert/strict";
const HL = await import("../runner/hl-real.mjs");
const T = Date.UTC(2026, 11, 14, 16), H1 = 3600e3;
const f = (t, side, sz, st, cp, fee = "0.01") => ({ coin: "GMX", time: t, side, sz, px: "6.5", startPosition: st, closedPnl: cp, fee, dir: side === "A" ? "Open Short" : "Close Short" });

test("una operación apuntada con solo la última parte del cierre se rehace con todas las partes (y su lección)", async () => {
  const abre = f(T, "A", "18.61", "0.0", "0"), c = [f(T + 12 * H1, "B", "3.04", "-18.61", "0.36"), f(T + 12 * H1, "B", "2.01", "-15.57", "0.24"), f(T + 12 * H1, "B", "5.02", "-13.56", "0.59"), f(T + 12 * H1, "B", "8.54", "-8.54", "0.99")];
  const parcial = HL.opsReales([abre, { ...c[3], startPosition: "-18.61", sz: "18.61" }])[0];
  const viejo = [{ c: "GMX", l: -1, t0: T, t1: parcial.t1, h: 12, aprox: 1, fin: 0, k: "m1", n: "x", fee: 0.02, ret: 0.0075, neto: 0.97, mae: 0.02, mfe: 0.03, lec: "vieja" }];
  const A = await HL.aprendeReal([abre, ...c], {}, [], viejo, 1);
  assert.equal(A.length, 1); const a = A[0];
  assert.ok(Math.abs(a.neto - (0.36 + 0.24 + 0.59 + 0.99 - 0.05)) < 0.006, "todas las partes: " + a.neto); assert.equal(a.rev, 1);
  assert.equal(a.k, "m1"); assert.equal(a.mae, 0.02, "lo de las velas se queda"); assert.notEqual(a.lec, "vieja");
  const B = await HL.aprendeReal([abre, ...c], {}, [], A, 1); assert.deepEqual(B[0], a, "si ya está bien, no se toca");
});
