// #793 · la ficha no tapa un stop que falta; las órdenes que abren caducan; cada ronda examina pocos métodos, los más fiables antes del examen
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test.afterEach(() => { process.exitCode = 0; });
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, mundo, conecta, aperturas, silencio } = await import("./hl-mundo.mjs"); const { crea } = await import("./etf-lab-carga.mjs"); const EX = await import("../runner/examen-duro.mjs");
const H = readFileSync(new URL("../index.html", import.meta.url), "utf8"), LAB = readFileSync(new URL("../runner/caza-lab.mjs", import.meta.url), "utf8");

test("🛑 leídas las órdenes y sin stop: la ficha avisa aunque el método tenga el suyo; sin leer, sigue enseñando el del método", () => {
  const { hxStopTxt, hlStop } = crea(["hlStop", "hxStopTxt"]).__X, usd = (x) => "$" + x.toFixed(2), p = { c: "X", lado: 1, sz: 10, v: 20 }, q = { sl: 0.25 };
  assert.match(hxStopTxt(p, q, 2, null, { stops: {} }, 100, usd), /no veo su stop/);
  assert.match(hxStopTxt(p, q, 2, null, { stops: null }, 100, usd), /según el método/); assert.match(hxStopTxt(p, q, 2, 1.8, { stops: { X: 1.8 } }, 100, usd), /stop a 10,0 %/);
  assert.equal(hlStop({ ...p, entrada: 2, sl: 0.25 }, [], 100, true).sin, 1); assert.equal(hlStop({ ...p, entrada: 2, sl: 0.25 }, [], 100).real, false);
});
test("🛡️ el cuadro de Riesgo usa la misma cuenta, y una lectura fallida no se toma por «sin stop»", () => {
  assert.match(H, /\+eq,!!\(L&&L\.stops\)\);if\(z&&!z\.sin\)peor/); assert.match(H, /if\(!Array\.isArray\(oo\)\)L\.stops=null/);
});
test("📝 el título del asistente tiene color propio y «No puedo abrir tus datos» dice qué hacer", () => {
  assert.match(H, /#onb h2\{[^}]*color:#f1f5f9!important/); assert.match(H, /X\.err==="clave"\?"La contraseña guardada en este móvil no abre tus datos/);
});
test("⌛ la apertura caduca a los 30 s y va firmada con esa misma hora; cierres, stops y cancelaciones no caducan nunca", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); W.estadoIni = { pm: {}, misStops: [], sinTpsl: new Date().toISOString() }; /* el stop va suelto */ const env = [], fir = []; const f0 = W.fetch; W.fetch = async (u, i) => { if (String(u).endsWith("/exchange")) env.push(JSON.parse(i.body)); return f0(u, i); }; conecta(W);
  const s0 = HL.deps.firma; HL.deps.firma = async (a, n, k, v) => { fir.push(v); return s0(a, n, k, v); }; const t0 = Date.now(); await silencio(() => HL.ronda());
  const abre = (b) => b.action.type === "order" && !b.action.orders[0].r, A = env.filter(abre); assert.equal(aperturas(W).length, 1); assert.ok(A.length >= 1);
  for (const b of A) { assert.ok(b.expiresAfter >= t0 + 29e3 && b.expiresAfter <= Date.now() + 31e3); assert.ok(fir.includes(b.expiresAfter)); }
  const o = env.filter((b) => !abre(b)); assert.ok(o.length >= 1, "al menos el stop"); for (const b of o) assert.ok(!("expiresAfter" in b));
});
test("⌛ una orden caducada es un NO claro: no queda en duda, no se reintenta y no bloquea", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); W.estadoIni = { pm: {}, misStops: [] }; let n = 0; const f0 = W.fetch; W.fetch = async (u, i) => { if (String(u).endsWith("/exchange") && "expiresAfter" in JSON.parse(i.body)) { n++; return new Response(JSON.stringify({ status: "err", response: "Action expired" }), { status: 200 }); } return f0(u, i); }; conecta(W); await silencio(() => HL.ronda());
  const S = JSON.parse(await (await import("../runner/real-cfg.mjs")).decrypt(W.guardado, process.env.REAL_VIEW_PASS)); assert.equal(n, 1); assert.equal((S.intentos || []).length, 0); assert.ok(!W.pos.BTC);
});
test("✍️ la firma con caducidad es idéntica a la del SDK oficial de Hyperliquid, y sin ella no cambia", async (t) => {
  const pk = "0x" + "12".repeat(32), a = { type: "order", orders: [{ a: 3, b: true, p: "1.05", s: "20", r: false, t: { limit: { tif: "Ioc" } }, c: "0x" + "ab".repeat(16) }], grouping: "na" };
  let s; try { s = await HL.firma(a, 1798569263974, pk); } catch (e) { if (/Cannot find package/.test(String(e.message))) return t.skip("sin librerías de firma"); throw e; }
  assert.equal(s.r, "0x0b9b32a3ae2040ede09d0b411da31e3ae311275a8b3cb7c45a6db1365f08e94c"); const v = await HL.firma(a, 1798569263974, pk, 1798569293974);
  assert.deepEqual([v.r, v.s, v.v], ["0x5750bbd2b531ffbf0ad789e2eec5703607eb239da05d7cf5fdbfd45a786ecfbc", "0x2c8d50ef48b67329e282fb634739f771cde3aeb9994c24c06ef3d080ea48ccaf", 27]);
});
test("🎯 van al examen como mucho 25 nuevos, los más fiables ANTES del examen; los ya examinados no gastan plaza y nada mira el examen", () => {
  const L = Array.from({ length: 40 }, (_, i) => ({ k: "m" + i, r: { is: { t: i / 10 }, get o() { throw new Error("mira el examen"); }, duro: { calmar: 40 - i } } }));
  const { van, esperan } = EX.eligeExamen(L); assert.equal(EX.EX_RONDA, 25); assert.deepEqual(van.map((x) => x.k), Array.from({ length: 25 }, (_, i) => "m" + (39 - i))); assert.equal(esperan.length, 15);
  const b = EX.eligeExamen([...L, L[0]], (k) => k === "m0"); assert.equal(b.van.length, 26); assert.equal(b.van.filter((x) => x.k === "m0").length, 1); assert.ok(!b.esperan.some((x) => x.k === "m0"));
});
const EQL = await import("../runner/caza-lab.mjs");
test("👥 #794 · 10 de las 25 plazas para equipos; las que sobren pasan a los sueltos y al revés, nunca más de 25", () => {
  const s = (n, t0, eq) => Array.from({ length: n }, (_, i) => ({ k: (eq ? "e" : "s") + i, g: eq ? { eq: [1, 2] } : { a: 1 }, r: { is: { t: t0 - i / 100 } } })), cta = (z) => [z.van.filter((x) => x.g.eq).length, z.van.length];
  assert.deepEqual(cta(EX.eligeExamen([...s(40, 9), ...s(30, 2, 1)])), [10, 25]); assert.deepEqual(cta(EX.eligeExamen([...s(40, 2), ...s(30, 9, 1)])), [10, 25], "tampoco se comen el sitio de los sueltos");
  assert.deepEqual(cta(EX.eligeExamen([...s(40, 9), ...s(3, 2, 1)])), [3, 25]); assert.deepEqual(cta(EX.eligeExamen([...s(5, 9), ...s(30, 2, 1)])), [20, 25]);
});
test("👥 #794 · el lado de cada método sale solo de lo de antes del examen, y las parejas juntan uno de subir con uno de bajar, mejores primero", () => {
  const ops = (n, l, i0 = 0) => Array.from({ length: n }, (_, i) => [i0 + i, "BTC", i < l ? 1 : -1, i0 + i + 1]);
  assert.equal(EQL.ladoDe(ops(30, 30), 100), 1); assert.equal(EQL.ladoDe(ops(30, 2), 100), -1); assert.equal(EQL.ladoDe(ops(30, 15), 100), 0); assert.equal(EQL.ladoDe(ops(5, 5), 100), 0, "pocas operaciones: no se sabe");
  assert.equal(EQL.ladoDe([...ops(30, 30), ...ops(300, 0, 200)], 200), 1, "lo del examen no cuenta");
  const P = EQL.parejasOpuestas(["L1", "x", "C1", "L2", "C2"], [1, 0, -1, 1, -1]); assert.deepEqual(P, [["L1", "C1"], ["L1", "C2"], ["L2", "C1"], ["L2", "C2"]]); assert.deepEqual(EQL.parejasOpuestas(["a", "b"], [1, 1]), []);
});
test("👥 #794 · un equipo que espera su examen no queda marcado como visto, y se prueban hasta 40 NUEVOS por ronda", () => {
  assert.match(LAB, /if \(ESPERA\.has\(k\)\) delete mem\.probadas\[k\]; else marca\(VB, k\)/); assert.match(LAB, /pe >= EQ_N\) break/); assert.match(LAB, /ladoDe\(opsDe\(g\), CORTE_OCULTO\)/);
});
test("🔒 #794 · quién se presenta al examen se decide solo con datos de ANTES (6 meses que acaban donde empieza); aprobar exige lo mismo que siempre", () => {
  assert.match(LAB, /C\(ops, Math\.max\(260, cut - 180 \* 24\), cut\) : null; r\.okBis/); assert.match(LAB, /listo = \(r\) => !!\(r && r\.duro && r\.duro\.ok && r\.okBis &&/); assert.match(LAB, /if \(!\(r\.okA && r\.okB && r\.okC\)\)/);
});
test("🎯 el que espera no gasta su examen: ni se apunta en el cupo ni queda como examinado, y vuelve a la cola", () => {
  assert.match(LAB, /if \(!TURNO\.has\(k\) \|\| !cupo\(mem, k, semanaDe\(\)\)\) \{ esperan\+\+/); assert.match(LAB, /ESPERA\.has\(kx\)\) \{ x\.examen = ESPERA_TXT; delete x\.exT; \}/); assert.match(LAB, /if \(listo\(r\) && \(!x\.exT \|\| soloParecido\(x\)\)\)/);
});
