// v2.0 · #578 · auditoría #577: financiación con su hora real (hallazgo 15), stop que no se llena tras un salto > 10 % (hallazgo 3), huecos (hallazgo 14)
import test from "node:test";
import assert from "node:assert/strict";
const HL = await import("../runner/caza-hl.mjs");
const N = 60, plano = (F = {}) => { const C = new Float64Array(N).fill(100), Fz = new Float64Array(N); for (const [i, v] of Object.entries(F)) Fz[+i] = v; return { C, O: Float64Array.from(C), Hi: Float64Array.from(C), Lo: Float64Array.from(C), F: Fz }; };
const r1 = (M, op, i1 = N) => HL.cartera([op], M, 0, i1, 1).ret;

test("#578 · financiación: entrar al cierre de la vela i paga desde la hora i+2; cerrar por tiempo al cierre de fin paga también la de fin+1", () => {
  const base = r1({ X: plano() }, [10, "X", 1, 20]);
  assert.equal(r1({ X: plano({ 10: 0.01 }) }, [10, "X", 1, 20]), base, "el pago de la hora de la señal ya había pasado");
  assert.equal(r1({ X: plano({ 11: 0.01 }) }, [10, "X", 1, 20]), base, "ni el del instante de entrar (se entra justo después)");
  assert.ok(r1({ X: plano({ 12: 0.01 }) }, [10, "X", 1, 20]) < base, "el siguiente, sí (un largo paga si la tasa es positiva)");
  assert.ok(r1({ X: plano({ 21: 0.01 }) }, [10, "X", 1, 20]) < base, "y el de la hora en que se cierra");
  assert.equal(r1({ X: plano({ 22: 0.01 }) }, [10, "X", 1, 20]), base, "pero no el siguiente");
  assert.ok(r1({ X: plano({ 12: 0.01 }) }, [10, "X", -1, 20]) > base, "un corto cobra");
  assert.equal(r1({ X: plano({ 21: 0.01 }) }, [10, "X", 1, 20], 21), base, "nunca más allá del final del tramo");
});

test("#578 · stop: si el precio salta más allá del tope del 10 % del stop real, no se supone la salida al precio del salto (peor de los dos)", () => {
  const d = plano(); for (let i = 15; i < N; i++) { d.C[i] = 70; d.O[i] = 70; d.Hi[i] = 72; d.Lo[i] = 69; } d.C[15] = 66;   // abre la vela con −30 % y cierra en −34 %
  const z = HL.salidaStop(d, 15, 100, 1, 0.08); assert.ok(z <= 66 / 100 - 1 - HL.STOP_SLIP + 1e-9, "sale al cierre de la vela (el bot cierra en su ronda): " + z);
  const d2 = plano(); for (let i = 15; i < N; i++) { d2.C[i] = 95; d2.O[i] = 95; d2.Hi[i] = 96; d2.Lo[i] = 90; }   // cruza el stop sin salto: como siempre
  const z2 = HL.salidaStop(d2, 15, 100, 1, 0.08); assert.ok(z2 <= -0.08 - HL.STOP_SLIP && z2 > -0.12, "" + z2);
  assert.equal(HL.STOP_TOPE, 0.10); assert.ok(HL.HUECO_MAX <= 6, "huecos de más de 6 h: fuera");
});
