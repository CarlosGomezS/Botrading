// v2.0 · #563 · 2.ª auditoría externa: arreglos del paquete 1
import test from "node:test";
import assert from "node:assert/strict";
import { cartera, caidaHoraria } from "../runner/caza-hl.mjs";
import { readFileSync } from "node:fs";

const mk = (C) => ({ C, O: C.map((c, i) => (i ? C[i - 1] : c)), Hi: C.slice(), Lo: C.slice(), F: C.map(() => 0) });

test("#563 · punto 8: el laboratorio aplica el stop de emergencia del 25 % a los métodos sin stop, igual que el bot real", async () => {
  const { STOP_EMERG } = await import("../runner/hl-real.mjs"), { STOP_EMERG_LAB } = await import("../runner/caza-hl.mjs");
  assert.equal(STOP_EMERG_LAB, STOP_EMERG, "mismo stop en laboratorio y real");
  // largo a 100, cae a 70 (‑30 %) y se recupera a 110: el bot real lo habría cerrado en el 25 %
  const M = { X: mk([100, 100, 100, 70, 90, 110, 110, 110]) }, ops = [[1, "X", 1, 5]];
  const z = cartera(ops, M, 0, 8, 1, 0);
  assert.ok(z.ret < -0.25, "pierde como en real (antes ganaba un 10 %): " + z.ret);
  assert.ok(caidaHoraria(ops, M, 0, 8, 1, 0) >= 0.25);
  // con su propio stop, se respeta el suyo
  assert.ok(cartera(ops, M, 0, 8, 1, 0.1).ret < -0.1 && cartera(ops, M, 0, 8, 1, 0.1).ret > -0.2);
});

test("#563 · punto 8: el investigador también simula el stop del 25 % en sus fórmulas sin stop", async () => {
  const s = (await import("node:fs")).readFileSync(new URL("../runner/investigador.mjs", import.meta.url), "utf8");
  assert.match(s, /sl = stopReal\(F\.SLS\[si\]\)/);
});

test("#563 · punto 5: CAZA_SEMILLA fija también los 16 tramos (antes dependían de la semana)", () => {
  const s = readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8");
  assert.match(s, /const TRAMOS = tramosAlAzar\(CORTE_OCULTO, \+env\("CAZA_SEMILLA"\) \? azarFijo\(/);
});

test("#563 · punto 11: los ajustes de Hyperliquid no se pierden si GitHub cancela un guardado en espera (cada envío lleva todos los pendientes)", async () => {
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const a = h.indexOf('const HLP="hxHlPend"'), b = h.indexOf("\n", h.indexOf("async function hlPendRevisa"));
  assert.ok(a > 0 && b > a, "existe el gestor de pendientes");
  const mem = {}, envios = [], MM = { hlCtl: null };
  const localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  const window = { __CLOUD: { tok: () => "t", ri: () => ({ o: "o", r: "r" }) } };
  const fetch = async (u, i) => { envios.push(JSON.parse(JSON.parse(i.body).inputs.cambio)); return { status: 204 }; };
  const F = new Function("localStorage", "window", "fetch", "MM", "globalThis", h.slice(a, b) + "\nreturn { hlPendVivo, hlPendLee, hlPendPon, hlCambio, hlEnvia, hlPendRevisa };");
  const X = F(localStorage, window, fetch, MM, { __errC() {} });
  // dos cambios seguidos: el segundo envío lleva también el primero
  const clic = async (k, v) => { const P = X.hlPendVivo(null); P[k] = { v, t: Date.now() }; await X.hlEnvia(X.hlCambio(P)); X.hlPendPon(P); };
  await clic("freno", 0.25); await clic("estado", "parado");
  assert.deepEqual(envios[1], { freno: 0.25, estado: "parado" }, "si GitHub cancela el primero, el segundo lo incluye");
  assert.ok(/"parado"/.test(JSON.stringify(envios[1])), "y el «Parar» sigue cerrando al momento");
  // cuando la app ve guardado el freno, deja de reenviarlo
  X.hlPendVivo({ freno: 0.25, estado: "on" }); assert.deepEqual(Object.keys(X.hlPendLee()), ["estado"]);
  // atascado más de 4 min: se reenvía una vez sola
  const P = X.hlPendLee(); P.estado.t -= 5 * 60e3; X.hlPendPon(P); MM.hlCtl = { estado: "on" };
  await X.hlPendRevisa(); await X.hlPendRevisa();
  assert.equal(envios.length, 3, "un solo reenvío"); assert.deepEqual(envios[2], { estado: "parado" });
  // a los 30 min se olvida
  const Q = X.hlPendLee(); Q.estado.t -= 40 * 60e3; X.hlPendPon(Q); assert.deepEqual(X.hlPendVivo(null), {});
});

test("#563 · opción B: 10 operaciones que ganan o pierden JUNTAS el mismo día cuentan como un solo día, no como 10 pruebas (t no inflada)", () => {
  // 10 criptos que se mueven igual; cada día se abren las 10 a la vez durante 12 h. Días buenos y malos alternos, algo más buenos.
  const N = 24 * 60, mov = Array.from({ length: 60 }, (_, d) => (d % 3 === 2 ? -0.02 : 0.018)), M = {}, U = Array.from({ length: 10 }, (_, k) => "C" + k);
  const C = new Float64Array(N); C[0] = 100; for (let i = 1; i < N; i++) { const d = Math.floor(i / 24), h = i % 24; C[i] = C[i - 1] * (h >= 1 && h <= 12 ? 1 + mov[d] / 12 : 1); }
  for (const c of U) M[c] = { C, Hi: C, Lo: C, O: C, F: new Float64Array(N) };
  const ops = []; for (let d = 0; d < 59; d++) for (const c of U) ops.push([d * 24, c, 1, d * 24 + 12]);
  const z = cartera(ops, M, 0, N, 10, 0.5);
  assert.ok(z.tOp > 2 * z.tD, `por operación ${z.tOp} · por días ${z.tD}`);
  assert.equal(z.t, Math.min(z.tOp, z.tD), "cuenta la más baja");
});

test("#563 · opción B: el vecino tiene que pasar lo mismo que el original (no basta con ganar algo)", () => {
  const s = readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8");
  assert.match(s, /const vecinoOk = \(r\) => !!\(r\.okA && r\.okB && r\.o\.ret > 0 && r\.o\.pf >= 1 && r\.c2\.ret > 0 && \(\+r\.o\.n \|\| 0\) >= OOS_N\)/);
  assert.match(s, /ok: vecinoOk\(r\), ret:/);
});
