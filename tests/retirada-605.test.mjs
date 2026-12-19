// #605 · 🚫 retirada automática: un método que con dinero real pierde de forma clara (≥ 30 operaciones en ≥ 5 días, media < 0 y t ≤ −1) se aparta
//   30 días; el bot pasa al siguiente aprobado. Nunca cierra nada. Vuelve a los 30 días o si lo devuelves; después solo cuentan sus operaciones nuevas.
import test from "node:test";
test.afterEach(() => { process.exitCode = 0; });
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, mundo, conecta, silencio, otraHora } = await import("./hl-mundo.mjs");
const RC = await import("../runner/real-cfg.mjs");
const D = 864e5, T0 = Date.UTC(2026, 11, 1);
const malo = { n: 30, dias: 6, ret: -0.004, t: -1.5 }, ops = (k, n, ret, desde) => Array.from({ length: n }, (_, i) => ({ k, n: "Método " + k + " · 72 h", ret: ret + (i % 2 ? 0.001 : -0.001), t0: desde + i * 0.25 * D }));

test("se aparta solo con pérdida CLARA y suficientes operaciones; sin datos reales no se juzga nada", () => {
  const r = HL.apartaMetodos({}, { m1: malo }, ops("m1", 3, -0.004, T0), T0);
  assert.equal(r.nuevos.length, 1); assert.equal(r.ap.m1.hasta, T0 + 30 * D); assert.equal(r.ap.m1.nom, "Método m1"); assert.ok(HL.apartadosActivos(r.ap, T0 + D).has("m1"));
  assert.equal(HL.apartaMetodos({}, { m1: { ...malo, n: 29 } }, [], T0).nuevos.length, 0, "29 operaciones: aún puede ser suerte");
  assert.equal(HL.apartaMetodos({}, { m1: { ...malo, dias: 4 } }, [], T0).nuevos.length, 0, "en menos de 5 días");
  assert.equal(HL.apartaMetodos({}, { m1: { ...malo, t: -0.8 } }, [], T0).nuevos.length, 0, "pierde, pero no de forma clara");
  assert.equal(HL.apartaMetodos({}, { m1: { ...malo, ret: 0.001, t: 1 } }, [], T0).nuevos.length, 0, "gana");
  const prev = r.ap, k = HL.apartaMetodos(prev, null, null, T0 + D); assert.deepEqual(k.ap, prev, "sin lo real: se conserva tal cual"); assert.equal(k.nuevos.length, 0);
  assert.match(HL.textoAparta(r.nuevos[0]), /aparto 30 días el método «Método m1».*−?-?0,40 % de media en 30 operaciones.*No cierro nada/s);
});

test("a los 30 días (o al devolverlo) vuelve, y desde entonces solo cuentan sus operaciones NUEVAS", () => {
  const ap = HL.apartaMetodos({}, { m1: malo }, [], T0).ap;
  const sigue = HL.apartaMetodos(ap, { m1: malo }, [], T0 + 29 * D); assert.ok(HL.apartadosActivos(sigue.ap, T0 + 29 * D).has("m1")); assert.equal(sigue.vueltos.length, 0);
  const v = HL.apartaMetodos(ap, { m1: malo }, ops("m1", 30, -0.004, T0 - 20 * D), T0 + 30 * D);
  assert.equal(v.vueltos.length, 1); assert.equal(v.vueltos[0].mano, false); assert.equal(v.nuevos.length, 0, "lo viejo ya no cuenta"); assert.equal(HL.apartadosActivos(v.ap, T0 + 30 * D).size, 0);
  const nuevas = ops("m1", 30, -0.004, T0 + 31 * D), otra = HL.apartaMetodos(v.ap, { m1: malo }, nuevas, T0 + 40 * D); assert.equal(otra.nuevos.length, 1, "30 operaciones nuevas que pierden: otra vez fuera");
  const mano = HL.apartaMetodos(ap, { m1: malo }, [], T0 + 3 * D, T0 + 2 * D); assert.equal(mano.vueltos.length, 1); assert.equal(mano.vueltos[0].mano, true); assert.equal(mano.ap.m1.vuelta, T0 + 2 * D);
  assert.equal(HL.apartaMetodos(ap, { m1: malo }, [], T0 + 3 * D, T0 - D).vueltos.length, 0, "una marca de ANTES de apartarlo no lo devuelve");
});

test("metodo(): salta el apartado y usa el siguiente aprobado del podio; si no queda ninguno, no abre", async () => {
  const ap = (k) => ({ k, n: "Aprobado " + k, g: { h: 72, sl: 0 }, cuar: { ok: true }, o: { n: 40, t: 3.2, pf: 1.5, ret: 0.12, dd: 0.12 }, c2: { ret: 0.05 }, is: { dd: 0.12 } }), L = { aprobadas: [ap("m1"), ap("m2")], criptos: ["BTC"] };
  const f0 = HL.deps.fetch; HL.deps.fetch = async (u) => { const j = (o, s = 200) => ({ ok: s === 200, status: s, json: async () => o }); u = String(u);
    if (u.includes("/aprobaciones/")) return j({}, 404); if (u.includes("/caza-lab/")) return j(L); return j({}, 404); };
  try { assert.equal((await silencio(() => HL.metodoParaPruebas(1, false, [], null, null, null, new Set()))).x.k, "m1");
    assert.equal((await silencio(() => HL.metodoParaPruebas(1, false, [], null, null, null, new Set(["m1"])))).x.k, "m2");
    assert.equal(await silencio(() => HL.metodoParaPruebas(1, false, [], null, null, null, new Set(["m1", "m2"]))), null); }
  finally { HL.deps.fetch = f0; }
});

test("en la ronda: lo aparta, avisa por Telegram, lo guarda para la app, no cierra nada; y «Devolver» solo pone su marca", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: -1 }] }); W.estadoIni.realM = { m1: malo }; W.estadoIni.aprende = ops("m1", 2, -0.004, Date.now() - 10 * D); conecta(W);
  let visto = null; const m0 = HL.deps.metodo; HL.deps.metodo = async (...a) => { visto = a[6]; return m0(...a); };
  try { const n0 = W.ordenes.length; await silencio(() => HL.ronda());
    assert.ok(visto instanceof Set && visto.has("m1"), "metodo() recibe los apartados"); assert.ok(W.avisos.some((t) => /^🚫 Hyperliquid: aparto 30 días el método «Método m1»/.test(t)), W.avisos.join("|"));
    assert.ok(!W.ordenes.slice(n0).some((o) => o.c === "BTC" && o.reduce && !o.stop), "no cierra lo abierto");
    const S = JSON.parse(await RC.decrypt(W.guardado, process.env.REAL_VIEW_PASS)); assert.ok(S.apartados.m1.hasta > Date.now());
    W.avisos = []; await otraHora(W); assert.ok(!W.avisos.some((t) => /^🚫/.test(t)), "no repite el aviso"); }
  finally { HL.deps.metodo = m0; }
  const R = await RC.encrypt(JSON.stringify({ tipo: "levanta", metodos: true, t: new Date().toISOString() }), process.env.REAL_VIEW_PASS), O = await HL.leeOrden(JSON.stringify({ enc: 1, v: 1, ...R }), [process.env.REAL_VIEW_PASS]);
  assert.equal(O.ok, true); assert.equal(O.metodos, true); assert.equal(O.cs.length, 0, "no puede cerrar nada");
  const h = readFileSync(new URL("../index.html", import.meta.url), "utf8"); assert.match(h, /data-hldevuelve/); assert.match(h, /hlOrdenSimple\("levanta","levanta",\{metodos:true\}\)/);
  const r = readFileSync(new URL("../runner/hl-real.mjs", import.meta.url), "utf8"); assert.match(r, /if \(O\.metodos\) \{ const ok = await ponMarca\("hl-sigue", \["metodos"\]\)/);
});
