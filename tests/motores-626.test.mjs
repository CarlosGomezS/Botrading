// #626 · prueba de motores (solo informe): sin mirar el futuro, mismo dinero a cada lado, peso por ATR, Donchian con salida por canal o
//   trailing (nunca por reloj), financiación cobrada/pagada, costes ×2, sin mover lo que repite y «sin las 2 mejores» de verdad sin ellas.
import test from "node:test";
import assert from "node:assert/strict";
const MO = await import("../runner/motores.mjs");
const H = 3600e3, n = 24 * 200, T = Array.from({ length: n }, (_, i) => i * H);
const serie = (f, amp = 0.01) => { const C = new Float64Array(n), Hi = new Float64Array(n), Lo = new Float64Array(n), R = new Uint8Array(n).fill(1), F = new Float64Array(n); for (let i = 0; i < n; i++) { C[i] = f(i); Hi[i] = C[i] * (1 + amp); Lo[i] = C[i] * (1 - amp); } return { C, Hi, Lo, R, F }; };
const U = ["A", "B", "C", "D", "E", "F", "G", "H"];
const M = Object.fromEntries(U.map((c, k) => [c, serie((i) => 100 * Math.exp((k - 3.5) * 0.0004 * i + 0.01 * Math.sin(i / 7 + k)), 0.002 * (k + 1))]));
const copia = (M0) => Object.fromEntries(Object.entries(M0).map(([c, d]) => [c, Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.slice()]))]));

test("neutral: 3 largos fuertes y 3 cortos débiles, mitad del dinero por lado; con ATR, más peso a la menos volátil", () => {
  const w = MO.pesosNeutral(M, U, 24 * 60, { L: 14 * 24, N: 3 });
  assert.deepEqual(Object.keys(w).filter((c) => w[c] > 0).sort(), ["F", "G", "H"]); assert.deepEqual(Object.keys(w).filter((c) => w[c] < 0).sort(), ["A", "B", "C"]);
  const s = (x) => Object.values(x).reduce((a, v) => a + v, 0), g = (x) => Object.values(x).reduce((a, v) => a + Math.abs(v), 0); assert.ok(Math.abs(s(w)) < 1e-12 && Math.abs(g(w) - 1) < 1e-12);
  const atrDe = (c) => 0.01 * (U.indexOf(c) + 1), wa = MO.pesosNeutral(M, U, 24 * 60, { N: 3, atr: true, atrDe });
  assert.ok(wa.F > wa.H, "F es menos volátil que H: más peso"); assert.ok(Math.abs(s(wa)) < 1e-12 && Math.abs(g(wa) - 1) < 1e-12);
});

test("no mira el futuro: cambiar precios DESPUÉS de la hora i no cambia ninguna decisión hasta i", () => {
  const i = 24 * 120, M2 = copia(M); for (const c of U) for (let k = i + 1; k < n; k++) { M2[c].C[k] *= c === "A" ? 5 : 0.2; M2[c].Hi[k] = M2[c].C[k]; M2[c].Lo[k] = M2[c].C[k]; }
  for (const mk of [(X) => MO.neutral(X, U, { cada: 24 }), (X) => MO.tendencia(X, U, T, { X: 24, N: 20, S: 10, k: 3 }), (X) => MO.tendencia(X, U, T, { X: 4, tipo: "medias", F: 20, L: 100 })]) {
    const a = mk(M)(), b = mk(M2)(); for (let k = 0; k <= i; k++) assert.deepEqual(b(k), a(k), "hora " + k); }
});

test("Donchian: entra en la ruptura, aguanta mientras sube (sin reloj) y sale por trailing ATR cuando se da la vuelta", () => {
  const sube = (i) => (i < 24 * 40 ? 100 + Math.sin(i / 5) : i < 24 * 160 ? 100 * Math.exp(0.0006 * (i - 24 * 40)) : 100 * Math.exp(0.0006 * 24 * 120) * Math.exp(-0.002 * (i - 24 * 160)));
  const MM = { A: serie(sube, 0.003) }, f = MO.tendencia(MM, ["A"], T, { X: 24, N: 20, S: 10, k: 3 })(); const lado = []; let w = {};
  for (let i = 0; i < n; i++) { const x = f(i); if (x) w = x; lado.push(Math.sign(w.A || 0)); }
  const ent = lado.indexOf(1); assert.ok(ent > 24 * 40 && ent < 24 * 70, "entra larga tras la ruptura"); assert.ok(lado.slice(ent, 24 * 160).every((x) => x === 1), "aguanta todo el tirón");
  const sal = lado.findIndex((x, i) => i > 24 * 160 && x !== 1); assert.ok(sal > 24 * 160 && sal < 24 * 170, "sale poco después de darse la vuelta");
});

test("simulación: financiación (el largo paga si es positiva), costes ×2 y sin mover lo que repite", () => {
  const MM = { A: serie(() => 100), B: serie(() => 100) }; MM.A.F.fill(0.0001); MM.B.F.fill(0.0001);
  const fijo = () => (i) => (i === 0 ? { A: 0.5, B: -0.5 } : null), s = MO.simula(MM, ["A", "B"], n, 0, n, fijo);
  assert.ok(Math.abs(s.fund) < 1e-9, "lo que paga el largo lo cobra el corto"); assert.ok(Math.abs(s.ret + 0.0019 / 2) < 1e-6, "solo el coste de entrar");
  const lar = MO.simula(MM, ["A", "B"], n, 0, n, () => (i) => (i === 0 ? { A: 1 } : null)); assert.ok(lar.fund < -0.4, "el largo paga ~0,01 %/h");
  const cada = () => (i) => (i % 24 === 0 ? { A: 0.5, B: -0.5 } : null), a = MO.simula(MM, ["A", "B"], n, 0, n, cada), b = MO.simula(MM, ["A", "B"], n, 0, n, cada, { cm: 2 });
  assert.ok(a.rot < 1.2, "reequilibrar a lo mismo casi no mueve nada (no cierra y reabre)"); assert.ok(Math.abs(b.cost / a.cost - 2) < 0.01);
});

test("«sin las 2 mejores»: se quitan las que más aportaron y la estrategia ya no las elige", () => {
  const VAR = [["neutral", MO.neutral(M, U, { L: 14 * 24, cada: 24, N: 3 })]], r = MO.informe(M, U, T, n, 24 * 30, VAR, [[24 * 30, 24 * 100]])[0];
  assert.equal(r.c1.sinTop2.quitadas.length, 2); for (const c of r.c1.sinTop2.quitadas) assert.ok(U.includes(c));
  const sq = MO.simula(M, U, n, 24 * 30, n, VAR[0][1], { quita: r.c1.sinTop2.quitadas }); for (const c of r.c1.sinTop2.quitadas) assert.ok(!(c in sq.apor), "no se usa " + c);
  assert.ok(r.c2.ret < r.c1.ret); assert.equal(r.c1.tramos.length, 1);
});

test("2.ª vuelta: fase del neutral, tamaño prudente, ATR, recuento de operaciones y trailing hora a hora", () => {
  const f0 = MO.neutral(M, U, { cada: 72, fase: 0 })(), f1 = MO.neutral(M, U, { cada: 72, fase: 24 })(); const h0 = [], h1 = [];
  for (let i = 0; i < 24 * 10; i++) { if (f0(i)) h0.push(i); if (f1(i)) h1.push(i); } assert.deepEqual(h0.slice(0, 3), [0, 72, 144]); assert.deepEqual(h1.slice(0, 3), [24, 96, 168]);
  const sube = (i) => (i < 24 * 40 ? 100 + Math.sin(i / 5) : i < 24 * 160 ? 100 * Math.exp(0.0006 * (i - 24 * 40)) : 100 * Math.exp(0.0006 * 24 * 120) * Math.exp(-0.002 * (i - 24 * 160)));
  const MM = { A: serie(sube, 0.003) }; const pesoMax = (o) => { const st = {}, f = MO.tendencia(MM, ["A"], T, { X: 24, N: 20, S: 10, k: 3, ...o })(["A"], st); let m = 0; for (let i = 0; i < n; i++) { const w = f(i); if (w && w.A) m = Math.max(m, Math.abs(w.A)); } return [m, st]; };
  const [w1, st] = pesoMax({}), [w6] = pesoMax({ tam: 0.6 }), [wa] = pesoMax({ objATR: 0.0001 });
  assert.ok(Math.abs(w1 - 1 / 8) < 1e-12 && Math.abs(w6 - 0.6 / 8) < 1e-12, "60 % de la cuenta"); assert.ok(wa < w1, "por ATR: más pequeña si mueve mucho");
  assert.equal(st.ops, st.largos + st.cortos); assert.ok(st.ops >= 1 && st.largos >= 1); assert.ok(st.salen.trailing >= 1, "sale por trailing");
  assert.ok(st.salen.trailingFueraDeCierre >= 1, "el trailing salta en una hora que no es cierre de barra (se mira hora a hora)");
});

test("caché: lo guardado se lee igual y solo dentro de la ventana", async () => {
  const { mkdtempSync } = await import("node:fs"), os = await import("node:os"), f = mkdtempSync(os.tmpdir() + "/mot-") + "/d.json.gz";
  const K = { A: new Map([[0, [1, 2, 0.5]], [H, [1.1, 1.2, 1]], [2 * H, [1.2, 1.3, 1.1]]]) }, FU = { A: new Map([[H, 0.0001], [2 * H, -0.0002]]) };
  MO.guardaCache(f, K, FU, H, 3 * H); const c = MO.cargaCache(f, H);
  assert.deepEqual([...c.velas.A], [[H, [1.1, 1.2, 1]], [2 * H, [1.2, 1.3, 1.1]]]); assert.deepEqual([...c.fund.A], [[H, 0.0001], [2 * H, -0.0002]]); assert.equal(c.fdesde.A, H);
  assert.deepEqual(MO.cargaCache(f + ".no", 0).velas, {});
});

// #642 · mínimo de orden: una plaza que por ATR saldría más pequeña que «minW» no se abre (como Hyperliquid, que rechaza menos de ~11 $)
test("tamaño por ATR con mínimo de orden: la cripto muy volátil se queda fuera, la tranquila entra", () => {
  const sube = (i) => (i < 24 * 110 ? 100 - 0.0001 * i : 100 * Math.exp(0.001 * (i - 24 * 110)));
  const MM = { A: serie(sube, 0.002), B: serie(sube, 0.2) }, o = { X: 24, tipo: "medias", F: 5, L: 20, k: 3, objATR: 0.03 };
  const pesos = (op) => { const st = {}; let w = {}; const g = MO.tendencia(MM, ["A", "B"], T, op)(["A", "B"], st); for (let i = 0; i < n; i++) { const x = g(i); if (x) w = { ...w, ...x }; } return { w, st }; };
  const sin = pesos(o), con = pesos({ ...o, minW: 0.02 });
  assert.ok(Math.abs(sin.w.B || 0) > 0 && Math.abs(sin.w.B) < 0.02, "sin mínimo, B entra pero muy pequeña");
  assert.ok(!con.w.B && con.w.A > 0, "con mínimo, B no entra y A sí"); assert.ok(con.st.pequenas >= 1);
});

// #649 · rotación de 2 semanas a 1 mes: compra las que más han subido, revisa cada R días y no mira el futuro
test("rotación: se queda con las que más suben, cada R días al cierre", () => {
  const n2 = 24 * 200, T2 = Array.from({ length: n2 }, (_, i) => Date.UTC(2025, 0, 1) + i * 3600e3), s2 = (f) => ({ C: Float64Array.from({ length: n2 }, (_, i) => f(i)), F: new Float64Array(n2) });
  const M2 = { BTC: s2((i) => 100 * (1 + i / n2)), A: s2((i) => 100 * Math.exp(0.0004 * i)), B: s2(() => 100), C: s2((i) => 100 * Math.exp(-0.0003 * i)) };
  const st = {}, g = MO.rotacion(M2, ["BTC", "A", "B", "C"], T2, { R: 14, L: 30, K: 1 })(["BTC", "A", "B", "C"], st); let veces = 0, ult = null;
  for (let i = 0; i < n2; i++) { const w = g(i); if (w) { veces++; ult = w; } }
  assert.ok(veces >= 14 && veces <= 15, "una revisión cada 14 días (200 días): " + veces); assert.deepEqual(Object.keys(ult), ["A"]); assert.equal(ult.A, 1);
  const r = MO.simula(M2, ["BTC", "A", "B", "C"], n2, 31 * 24, n2, MO.rotacion(M2, ["BTC", "A", "B", "C"], T2, { R: 14, L: 30, K: 1 }), { mantiene: true }); assert.ok(r.ret > 0.5);
});
