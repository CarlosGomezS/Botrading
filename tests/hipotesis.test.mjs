// v2.0 · #576 · hipótesis formales preregistradas (H1 inercia de 2 semanas, H2 cobrar la financiación) y costes con órdenes limitadas
import test from "node:test";
import assert from "node:assert/strict";
const HIP = await import("../runner/hipotesis.mjs");
const { mercado } = await import("./investigacion.test.mjs");

test("#576 · las hipótesis no miran el futuro: cambiar los precios de después no cambia ninguna operación ya decidida", () => {
  const corte = 24 * 80;
  for (const h of HIP.HIPOTESIS) { const A = mercado("financiacion_ruido", 5, 24 * 120), o1 = h.ops(A).filter((o) => o[0] < corte);
    const B = { ...A, M: Object.fromEntries(A.U.map((c) => { const d = A.M[c], C = Float64Array.from(d.C), F = Float64Array.from(d.F); for (let i = corte; i < C.length; i++) { C[i] *= 1.7; F[i] += 0.001; } return [c, { ...d, C, F }]; })) };
    const o2 = h.ops(B).filter((o) => o[0] < corte); assert.deepEqual(o1, o2, h.id); assert.ok(o1.length > 100, h.id + ": opera"); }
});

test("#576 · H1 compra las que más subieron y vende las que menos; H2 vende la financiación más alta; una vez al día, 3 + 3, 24 h", () => {
  const A = mercado("normal", 6, 24 * 60), [h1, h2] = HIP.HIPOTESIS, o = h1.ops(A), i = o[0][0], del = o.filter((x) => x[0] === i);
  assert.equal(new Date(A.T[i]).getUTCHours(), 0); assert.equal(del.length, 6); assert.ok(del.every((x) => x[3] === i + 24));
  const r = (c) => A.M[c].C[i] / A.M[c].C[i - 336] - 1, compra = del.filter((x) => x[2] === 1).map((x) => r(x[1])), vende = del.filter((x) => x[2] === -1).map((x) => r(x[1]));
  assert.ok(Math.min(...compra) > Math.max(...vende)); const B = mercado("financiacion_ruido", 6, 24 * 60), p = h2.ops(B), j = p[0][0], d2 = p.filter((x) => x[0] === j), f = (c) => { let s = 0; for (let k = j - 23; k <= j; k++) s += B.M[c].F[k]; return s; };
  assert.ok(Math.min(...d2.filter((x) => x[2] === -1).map((x) => f(x[1]))) > Math.max(...d2.filter((x) => x[2] === 1).map((x) => f(x[1]))), "vende la financiación alta");
  assert.ok(Math.abs(HIP.CM_MAKER - 0.263) < 0.001, "órdenes limitadas: un 26 % del coste a mercado");
  assert.notEqual(HIP.huellaFuente(h1), HIP.huellaFuente(h2));
});

test("#576 · el bot no usa una hipótesis aprobada que aún no sabe ejecutar (y el examen la trata como cualquier candidato)", async () => {
  const s = (await import("node:fs")).readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8");
  assert.match(s, /APR\.lista = APR\.lista\.filter\(\(x\) => !\(x\.g && x\.g\.hip\)\)/);
  const lab = (await import("node:fs")).readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8");
  assert.match(lab, /const candidatos = \[\.\.\.hipC, \.\.\.candidatos0\]/, "las preregistradas se congelan primero");
});
