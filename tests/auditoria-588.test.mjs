// #588 · arreglos de la 2.ª auditoría externa (de #587): N-01 … N-16
import test from "node:test";
test.afterEach(() => { process.exitCode = 0; });
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, mundo, conecta, silencio } = await import("./hl-mundo.mjs");
const { encrypt } = await import("../runner/real-cfg.mjs");
const leer = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const YO = "0x" + "b".repeat(40);
const sinPosiciones = (W) => { const f0 = W.fetch; W.fetch = async (u, i) => { if (String(u).endsWith("/info") && JSON.parse(i.body).type === "clearinghouseState") return { ok: true, status: 200, json: async () => ({ marginSummary: { accountValue: String(W.eq) } }), text: async () => "{}" }; return f0(u, i); }; HL.deps.fetch = W.fetch; };
const orden = async (cs) => { process.env.ORDEN = JSON.stringify({ enc: 1, v: 1, ...(await encrypt(JSON.stringify({ tipo: "cerrar", cs, t: new Date().toISOString() }), process.env.REAL_VIEW_PASS)) }); };

test("N-01 · un 200 SIN la lista de posiciones no es «no hay posiciones»: la ronda no quita el stop de la que sí hay", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }], stops: [{ c: "BTC", sz: 0.1, trig: 92, side: "A" }] }); conecta(W); sinPosiciones(W);
  await silencio(() => HL.ronda().catch(() => {}));
  assert.ok(W.pos.BTC, "la posición sigue"); assert.equal(W.stops.filter((z) => z.coin === "BTC").length, 1, "y su stop también");
  assert.throws(() => HL.posDe({ marginSummary: {} })); assert.throws(() => HL.ordDe({})); assert.deepEqual(HL.ordDe([]), []);
});

test("N-01 · cierre manual: si tras cerrar llega un 200 sin posiciones, no se da por cerrada ni se quita el stop", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }], stops: [{ c: "BTC", sz: 0.1, trig: 92, side: "A" }], falloCierre: ["BTC"] }); conecta(W);
  await silencio(() => HL.ronda()); await orden(["BTC"]);
  const f0 = W.fetch; let n = 0; W.fetch = async (u, i) => { if (String(u).endsWith("/info") && JSON.parse(i.body).type === "clearinghouseState" && ++n > 1) return { ok: true, status: 200, json: async () => ({}), text: async () => "{}" }; return f0(u, i); }; HL.deps.fetch = W.fetch;
  let r; try { r = await silencio(() => HL.cierraManual()); } finally { delete process.env.ORDEN; }
  assert.notEqual(r && r.cerradas, 1); assert.ok(W.pos.BTC); assert.equal(W.stops.filter((z) => z.coin === "BTC").length, 1);
});

test("N-02 · el capital ya no viaja por el formulario público ni se imprime ajustes.json en el registro", () => {
  const y = leer(".github/workflows/ajustes.yml");
  assert.doesNotMatch(y, /CAP:\s*\$\{\{\s*inputs\.capital/); assert.doesNotMatch(y, /cat ajustes\.json/); assert.match(y, /delete out\.capital/);
});

test("N-03 · un nombre que apunta a una IP privada (p. ej. *.nip.io) no se lee, ni directamente ni por el lector público", async () => {
  const A = await import("../runner/aporta.mjs"), d0 = A.deps.dns, f0 = A.deps.fetch; const pedidos = [];
  A.deps.dns = async () => [{ address: "127.0.0.1", family: 4 }]; A.deps.fetch = async (u) => { pedidos.push(String(u)); return { ok: true, status: 200, headers: new Map(), text: async () => "x" }; };
  try { assert.equal(A.urlPublica("http://127.0.0.1.nip.io/"), true); assert.equal(await A.destinoPrivado("http://127.0.0.1.nip.io/"), true);
    const r = await A.leeWeb("http://127.0.0.1.nip.io/latest"); assert.ok(!r.texto); assert.deepEqual(pedidos, [], "ni fetch directo ni r.jina.ai");
    for (const h of ["0x7f000001", "2130706433", "[::ffff:127.0.0.1]", "[fd00::1]"]) assert.equal(A.urlPublica("http://" + h + "/"), false, h);
    for (const ip of ["10.1.2.3", "169.254.169.254", "198.18.0.1", "100.64.0.1", "::1", "fe80::1", "::ffff:10.0.0.1"]) assert.equal(A.ipPrivada(ip), true, ip);
    assert.equal(A.ipPrivada("8.8.8.8"), false);
  } finally { A.deps.dns = d0; A.deps.fetch = f0; }
});

test("N-04 + N-10 · al cerrar el chat o esconder la app se apaga el micrófono; los audios viejos sueltan su memoria", () => {
  const H = leer("index.html"); assert.match(H, /function apMicApaga\(/); assert.match(H, /function chatCierra\(\)\{try\{apMicApaga\(\)/);
  assert.match(H, /addEventListener\("pagehide",\(\)=>\{try\{apMicApaga/); assert.match(H, /visibilitychange[^\n]*apMicApaga/); assert.match(H, /revokeObjectURL/); assert.match(H, /apBlobSuelta\(/);
});

test("N-05 · un fill que da la vuelta (de largo a corto) cuenta como DOS operaciones, con la comisión repartida", () => {
  const T = Date.UTC(2026, 10, 1), f = [
    { coin: "BTC", time: T, side: "B", sz: "1", px: "100", startPosition: "0", closedPnl: "0", fee: "0.1" },
    { coin: "BTC", time: T + 3600e3, side: "A", sz: "3", px: "110", startPosition: "1", closedPnl: "10", fee: "0.3" },
    { coin: "BTC", time: T + 7200e3, side: "B", sz: "2", px: "105", startPosition: "-2", closedPnl: "10", fee: "0.2" }];
  const O = HL.opsReales(f); assert.equal(O.length, 2);
  assert.equal(O[0].lado, 1); assert.ok(Math.abs(O[0].neto - (10 - 0.1 - 0.1)) < 1e-9, "1/3 de la comisión del giro");
  assert.equal(O[1].lado, -1); assert.ok(Math.abs(O[1].neto - (10 - 0.2 - 0.2)) < 1e-9, "2/3 del giro + la del cierre"); assert.equal(O[1].t0, T + 3600e3);
});

test("N-06 · con el historial de fills lleno (2000) se pide por fechas; si no se puede completar → null (se conserva el real anterior)", async () => {
  const W = mundo({}); conecta(W); const f0 = W.fetch, T = Date.now() - 30 * 864e5, mk = (n, t0) => Array.from({ length: n }, (_, k) => ({ coin: "BTC", tid: t0 + k, time: t0 + k, side: "B", sz: "1", px: "1", startPosition: "0" }));
  let pide = 0; W.fetch = async (u, i) => { if (String(u).endsWith("/info") && JSON.parse(i.body).type === "userFillsByTime") { pide++; return { ok: true, status: 200, json: async () => (pide === 1 ? mk(2000, T) : mk(10, T + 5000)), text: async () => "" }; } return f0(u, i); }; HL.deps.fetch = W.fetch;
  const reg = { ["BTC@" + T]: { k: "esp:X" } };
  assert.deepEqual(await HL.fillsCompletos(YO, mk(5, T), reg), mk(5, T), "si no está lleno, vale tal cual");
  const r = await HL.fillsCompletos(YO, mk(2000, T + 1e6), reg); assert.equal(pide, 2); assert.equal(r.length, 2010);
  W.fetch = async (u, i) => (String(u).endsWith("/info") && JSON.parse(i.body).type === "userFillsByTime" ? { ok: false, status: 500, json: async () => ({}), text: async () => "" } : f0(u, i)); HL.deps.fetch = W.fetch;
  assert.equal(await HL.fillsCompletos(YO, mk(2000, T + 1e6), reg), null);
  assert.match(leer("runner/hl-real.mjs"), /fT && fu \? realPorMetodo\(fT,/);
});

test("N-07 · financiación: 20 páginas llenas = historial cortado → null (no un neto a medias)", async () => {
  const W = mundo({}); conecta(W); const f0 = W.fetch; let t = 1;
  W.fetch = async (u, i) => (String(u).endsWith("/info") && JSON.parse(i.body).type === "userFunding" ? { ok: true, status: 200, json: async () => Array.from({ length: 500 }, () => ({ time: t++, delta: { coin: "BTC", usdc: "0" } })), text: async () => "" } : f0(u, i)); HL.deps.fetch = W.fetch;
  assert.equal(await HL.leeFunding(YO, [{ time: 5e6 }]), null);
});

test("N-08 · cierre manual: si mientras tanto se ha vuelto a abrir esa cripto, su stop NO se cancela (se relee justo antes)", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }], stops: [{ c: "BTC", sz: 0.1, trig: 92, side: "A" }] }); conecta(W);
  await silencio(() => HL.ronda()); await orden(["BTC"]);
  const f0 = W.fetch; W.fetch = async (u, i) => { if (String(u).endsWith("/info") && JSON.parse(i.body).type === "frontendOpenOrders" && !W.pos.BTC) W.pos.BTC = { szi: 0.1, entryPx: 100 }; return f0(u, i); }; HL.deps.fetch = W.fetch;
  try { await silencio(() => HL.cierraManual()); } finally { delete process.env.ORDEN; }
  assert.equal(W.stops.filter((z) => z.coin === "BTC").length, 1, "mientras estuvo reabierta conservó su stop"); assert.ok(!W.pos.BTC, "#590 · y la lectura final la vuelve a cerrar");
});

test("N-09 · «stop ya puesto» solo vale si es un Stop Market declarado (ni Stop Limit ni sin tipo)", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }], stops: [{ c: "BTC", sz: 0.1, trig: 50, side: "A", tipo: "Stop Limit" }] }); conecta(W);
  assert.equal(await HL.stopYaPuesto(YO, "BTC", 1, 0.1, 50), false);
  delete W.stops[0].orderType; assert.equal(await HL.stopYaPuesto(YO, "BTC", 1, 0.1, 50), false);
  W.stops[0].orderType = "Stop Market"; assert.equal(await HL.stopYaPuesto(YO, "BTC", 1, 0.1, 50), true);
});

test("N-12 · lo «aprendido» del chat llega a las IAs como notas SIN VERIFICAR, y la app lo dice", () => {
  assert.match(leer("runner/ia-lab.mjs"), /notas_sin_verificar/); assert.match(leer("runner/investigador.mjs"), /notas_sin_verificar/);
  assert.doesNotMatch(leer("runner/investigador.mjs"), /mem\.aportes = \{ conocimiento:/); assert.match(leer("index.html"), /<b>Sin verificar<\/b>/);
});

test("N-13 · la revisión de stops cuenta con la misma vara estricta que la ronda", () => {
  const s = leer("runner/hl-real.mjs"); assert.match(s, /const stopBueno = /); assert.match(s, /const con = ab\.filter\(\(p\) => oo\.some\(stopBueno\(p\)\)\)/);
});

test("N-14 · el podio de la app y el del bot eligen LO MISMO con los mismos datos (prueba diferencial)", () => {
  const H = leer("index.html"), i = H.indexOf(" function eligeFijo(L,n,ant){"), e = " function conf(x){", j = H.indexOf("\n", H.indexOf(e));
  const fin = "return out.sort((p,q)=>conf(q)-conf(p))}", k = H.indexOf(fin, i) + fin.length;
  const bloque = H.slice(i, k) + "\n" + H.slice(k, j).split("\n").filter((l) => /^ function (ocOk|mitades|conf0|realDe|realCuenta|conf)\(/.test(l)).join("\n");
  const app = (R) => new Function("X", bloque + "; return { eligeFijo, ocOk, conf };")({ R: { realM: R } });
  let semilla = 7; const rnd = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 60; k++) {
    const L = Array.from({ length: 12 }, (_, z) => ({ n: "idea" + Math.floor(rnd() * 6) + " + x" + z, g: { h: 24 * (1 + (z % 4)), sl: 0.05 * (z % 3), id: z }, a: { ret: 0.5 }, b: { ret: 0.1 + rnd() * 0.6, n: 60, pf: 1.5, dd: 0.2 }, o: { ret: rnd() * 0.4 - 0.05, n: 15 + Math.floor(rnd() * 80), pf: 0.9 + rnd() } }));
    const R = {}; for (const x of L) if (rnd() < 0.3) R["esp:" + JSON.stringify(x.g)] = { n: 25, dias: 8, neto: rnd() - 0.4, t: rnd() };
    const ant = rnd() < 0.5 ? [] : L.slice(0, 3).map((x) => "esp:" + JSON.stringify(x.g)), A = app(R);
    const bot = HL.eligeEspeculativos(L, 3, () => true, ant, R).map((x) => "esp:" + JSON.stringify(x.g));
    const ap = A.eligeFijo(L.filter((x) => A.ocOk(x)).sort((p, q) => A.conf(q) - A.conf(p)), 3, ant).map((x) => "esp:" + JSON.stringify(x.g));
    assert.deepEqual(ap, bot, "caso " + k);
  }
});

test("N-16 · un stop un poco MÁS grande que la posición ya no vale: se rehace del tamaño justo", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }], stops: [{ c: "BTC", sz: 0.1009, trig: 92, side: "A" }] }); conecta(W);
  await silencio(() => HL.ronda());
  const s = W.stops.filter((z) => z.coin === "BTC"); assert.equal(s.length, 1); assert.equal(+s[0].sz, 0.1);
});
