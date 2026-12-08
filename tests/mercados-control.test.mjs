// v2.0 · #569 · los mercados de control (tests/r6/hl-mercados.mjs) son lo que dicen ser: comprobación estadística rápida (sin correr el laboratorio)
import test from "node:test";
import assert from "node:assert/strict";
import { series, SIN_VENTAJA, CON_VENTAJA, mundo, COINS } from "./r6/hl-mercados.mjs";

const est = (x) => { const n = x.length; let m = 0; for (const y of x) m += y; m /= n; let v = 0, k = 0, ac = 0; for (const y of x) { v += (y - m) ** 2; k += (y - m) ** 4; } v /= n; k = k / n / (v * v);
  for (let i = 1; i < n; i++) ac += (x[i] - m) * (x[i - 1] - m); ac /= n * v; let ma = 0; for (const y of x) ma += Math.abs(y); ma /= n; let ca = 0, va = 0; for (let i = 1; i < n; i++) ca += (Math.abs(x[i]) - ma) * (Math.abs(x[i - 1]) - ma); for (const y of x) va += (Math.abs(y) - ma) ** 2;
  return { m, v, curt: k, ac, acAbs: ca / va }; };
const N = 12000;

test("#569 · mercados SIN ventaja: la hora siguiente no se puede predecir (autocorrelación ≈ 0) y cada uno tiene su forma de azar", () => {
  const S = Object.fromEntries(SIN_VENTAJA.map((t) => [t, est(series(t, 1, N).R[5])]));
  for (const t of SIN_VENTAJA) assert.ok(Math.abs(S[t].ac) < 0.04, `${t}: autocorrelación ${S[t].ac}`);
  assert.ok(S.normal.curt < 4, "normal: colas normales"); assert.ok(S.colas.curt > 6, "colas gordas: " + S.colas.curt); assert.ok(S.saltos.curt > 6, "saltos: " + S.saltos.curt);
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
  assert.ok(j.length > 1000 && j.every((x) => x.h >= Math.max(x.o, x.c) && x.l <= Math.min(x.o, x.c)), "velas coherentes"); assert.equal(CON_VENTAJA.length + SIN_VENTAJA.length, 12);
});
