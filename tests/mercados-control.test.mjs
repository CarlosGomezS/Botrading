// v2.0 · #569 · los mercados de control (tests/r6/hl-mercados.mjs) son lo que dicen ser: comprobación estadística rápida (sin correr el laboratorio)
import test from "node:test";
import assert from "node:assert/strict";
import { series, SIN_VENTAJA, CON_VENTAJA, ZONA_GRIS, mundo, COINS, TIPOS, grupoDe } from "./r6/hl-mercados.mjs";

const est = (x) => { const n = x.length; let m = 0; for (const y of x) m += y; m /= n; let v = 0, k = 0, ac = 0; for (const y of x) { v += (y - m) ** 2; k += (y - m) ** 4; } v /= n; k = k / n / (v * v);
  for (let i = 1; i < n; i++) ac += (x[i] - m) * (x[i - 1] - m); ac /= n * v; let ma = 0; for (const y of x) ma += Math.abs(y); ma /= n; let ca = 0, va = 0; for (let i = 1; i < n; i++) ca += (Math.abs(x[i]) - ma) * (Math.abs(x[i - 1]) - ma); for (const y of x) va += (Math.abs(y) - ma) ** 2;
  return { m, v, curt: k, ac, acAbs: ca / va }; };
const N = 12000;

test("#569 · mercados SIN ventaja: la hora siguiente no se puede predecir (autocorrelación ≈ 0) y cada uno tiene su forma de azar", () => {
  const S = Object.fromEntries(SIN_VENTAJA.map((t) => [t, est(series(t, 1, N).R[5])]));
  for (const t of SIN_VENTAJA.filter((x) => x !== "desaparece")) assert.ok(Math.abs(S[t].ac) < 0.04, `${t}: autocorrelación ${S[t].ac}`);
  /* #571: la curtosis se mide como media de las 24 criptos (con UNA cripto, los ~24 saltos de la muestra hacen que dependa mucho de la semilla) — mismos umbrales */
  const curtMedia = (t) => { const R = series(t, 1, N).R; let K = 0; for (let j = 1; j < R.length; j++) K += est(R[j]).curt; return K / (R.length - 1); };
  assert.ok(curtMedia("normal") < 4, "normal: colas normales"); assert.ok(curtMedia("colas") > 6, "colas gordas"); assert.ok(curtMedia("saltos") > 6, "saltos: " + curtMedia("saltos"));
  assert.ok(S.garch.acAbs > 0.05, "GARCH: la volatilidad se agrupa"); assert.ok(S.regimenes_vol.acAbs > 0.15, "regímenes de volatilidad");
  const fu = series("financiacion_ruido", 1, N).FU[5], ef = est(Array.from(fu)); assert.ok(ef.v > 0 && Math.abs(ef.ac) < 0.04, "financiación ruidosa SIN memoria (no se puede cobrar de forma sistemática)");
});

test("#569 · mercados CON ventaja: tienen la ventaja que dicen", () => {
  const ac = (t) => est(series(t, 1, N).R[5]).ac;
  assert.ok(ac("inercia_fuerte") > 0.15); assert.ok(ac("inercia_debil") > 0.02 && ac("inercia_debil") < 0.09); assert.ok(ac("reversion") < -0.1);
  const { R, FU } = series("financiacion_predice", 1, N); let c = 0, a = 0, b = 0; for (let i = 0; i < N - 1; i++) { c += FU[5][i] * R[5][i + 1]; a += FU[5][i] ** 2; b += R[5][i + 1] ** 2; } assert.ok(c / Math.sqrt(a * b) < -0.03, "más financiación → el precio tiende a bajar");
  const T = series("tendencia_regimenes", 1, N).R[0]; let s24 = []; for (let i = 0; i + 48 < N; i += 24) { let x = 0, y = 0; for (let k = 0; k < 24; k++) { x += T[i + k]; y += T[i + 24 + k]; } s24.push([x, y]); }
  const m1 = s24.reduce((p, q) => p + q[0] * q[1], 0); assert.ok(m1 > 0, "la tendencia de un día sigue al siguiente");
});

test("#569 · los mercados son repetibles con la misma semilla y distintos con otra", async () => {
  const a = series("garch", 3, 500).R[2], b = series("garch", 3, 500).R[2], c = series("garch", 4, 500).R[2]; assert.deepEqual(Array.from(a), Array.from(b)); assert.notDeepEqual(Array.from(a), Array.from(c));
  const W = mundo("colas", 2), r = await W.fetch("https://api.hyperliquid.xyz/info", { body: JSON.stringify({ type: "candleSnapshot", req: { coin: COINS[1], startTime: 0, endTime: Date.now() } }) }), j = await r.json();
  assert.ok(j.length > 1000 && j.every((x) => x.h >= Math.max(x.o, x.c) && x.l <= Math.min(x.o, x.c)), "velas coherentes"); assert.equal(CON_VENTAJA.length + SIN_VENTAJA.length + ZONA_GRIS.length, TIPOS.length); for (const t of TIPOS) assert.ok(grupoDe(t), t);
});

test("#571 · 2G: «desaparece» tiene inercia al principio y NADA al final; «cambio_regimen» solo cuando hay mucha volatilidad; «debil_costes» entre medias", () => {
  const D = series("desaparece", 1, N).R[5], ini = est(D.slice(0, Math.floor(N * 0.5))), fin = est(D.slice(Math.floor(N * 0.65)));
  assert.ok(ini.ac > 0.15 && Math.abs(fin.ac) < 0.04, `${ini.ac} / ${fin.ac}`);
  const d = est(series("debil_costes", 1, N).R[5]).ac; assert.ok(d > 0.06 && d < 0.14, "φ ≈ 0,1: " + d);
  const C = series("cambio_regimen", 1, N).R[5], a = est(C).ac; assert.ok(a > 0.03 && a < 0.25, "inercia solo en parte del tiempo: " + a); assert.ok(est(C).acAbs > 0.1, "regímenes de volatilidad");
});

test("#571 · 2G: intervalos exactos (Clopper-Pearson) y simulaciones necesarias", async () => {
  const { clopper, nNecesario, resume } = await import("./r6/resumen-controles.mjs");
  const c0 = clopper(0, 59); assert.ok(c0.hi1 < 0.05 && clopper(0, 58).hi1 >= 0.05, "con 0 fallos hacen falta 59 (regla del 3)");
  const c = clopper(5, 100); assert.ok(Math.abs(c.lo - 0.0164) < 0.002 && Math.abs(c.hi - 0.1128) < 0.002, JSON.stringify(c));
  assert.equal(nNecesario(0, 10), 59); assert.equal(nNecesario(1, 10), null, "10 % observado: no se puede demostrar < 5 %");
  const S = resume(['RESULTADO {"tipo":"normal","seed":1,"aprobados22":0,"aprobadosHoy":0,"listos":0}', 'RESULTADO {"tipo":"normal","seed":2,"aprobados22":1,"aprobadosHoy":0,"listos":0}', 'RESULTADO {"tipo":"inercia_fuerte","seed":1,"aprobados22":3,"aprobadosHoy":5,"listos":2}']);
  assert.equal(S.falsosPositivos.k, 1); assert.equal(S.falsosPositivos.n, 2); assert.equal(S.potencia.k, 1);
});

test("#571 · independencia de las simulaciones: con el generador v2 cada (tipo, semilla, uso) tiene su propia corriente y la búsqueda del laboratorio también cambia", async () => {
  const M = await import("./r6/hl-mercados.mjs"), { clopper } = await import("./r6/resumen-controles.mjs");
  assert.equal(M.GEN, "v2", "por defecto, v2");
  // v1 (LCG de 32 bits, un solo ciclo): «colas» semilla 6 reutiliza el tramo de números de «financiacion_predice» semilla 7 → NO independientes
  const s0 = (t, s) => (((s * 7919 + M.TIPOS.indexOf(t) * 104729 + 13) * 2654435761) >>> 0) || 1; let s = s0("colas", 6), hit = -1; const obj = s0("financiacion_predice", 7);
  for (let i = 0; i < 1300000; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; if (s === obj) { hit = i; break; } } assert.equal(hit, 1267087, "solape conocido de v1");
  // v2: 230 corrientes (las de 2G) sin ningún arranque repetido en sus primeros 2.000 números, y búsquedas del laboratorio distintas
  const arranques = new Set(), labs = new Set(); let n = 0;   /* cada corriente se identifica por sus 4 primeros números (128 bits) */
  for (const t of M.TIPOS) for (let k = 1; k <= 20; k++) { for (const uso of ["series", "velas"]) { const r = M.corriente(t, k, uso); arranques.add([r(), r(), r(), r()].join()); n++; } labs.add(M.semillaLab(t, k)); }
  assert.equal(arranques.size, n, "todas las corrientes distintas"); assert.equal(labs.size, M.TIPOS.length * 20, "cada simulación busca con su propia semilla");
  // y las series de dos mercados distintos no están correlacionadas
  const a = M.series("normal", 3, 6000).R[0], b = M.series("normal", 4, 6000).R[0], c = M.series("colas", 3, 6000).R[0], cor = (x, y) => { let p = 0, q = 0, r = 0; for (let i = 0; i < x.length; i++) { p += x[i] * y[i]; q += x[i] ** 2; r += y[i] ** 2; } return p / Math.sqrt(q * r); };
  assert.ok(Math.abs(cor(a, b)) < 0.05 && Math.abs(cor(a, c)) < 0.05, `${cor(a, b)} ${cor(a, c)}`);
  // método único: cota de una cola (superior para falsos positivos, inferior para potencia)
  const k = clopper(2, 160); assert.ok(Math.abs(k.hi1 - 0.0388) < 0.0005, "2/160 → cota superior 3,9 %"); assert.ok(Math.abs(clopper(49, 50).lo1 - 0.9086) < 0.001);
});
