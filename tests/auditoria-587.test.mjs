// #587 · arreglos de la auditoría externa de #586 (C-01…C-04, H-01…H-05, M-01…M-07)
import test from "node:test";
test.afterEach(() => { process.exitCode = 0; });
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, mundo, conecta, abiertas, silencio, otraHora } = await import("./hl-mundo.mjs");
const { encrypt, decrypt, itOk } = await import("../runner/real-cfg.mjs");
const estadoDe = async (W) => JSON.parse(await decrypt(W.guardado, process.env.REAL_VIEW_PASS));
const leer = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("C-01 · la orden SÍ entra pero Hyperliquid responde 504 + «err»: NO es un rechazo (se queda como dudosa, la posición es del bot y lleva stop)", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }, { c: "ETH", dir: 1 }] }); conecta(W); W.err504Abre = true; await silencio(() => HL.ronda());
  const S = await estadoDe(W); assert.ok(W.pos.BTC && W.pos.BTC.szi > 0, "la orden entró");
  assert.ok(!(S.ajenasPos && S.ajenasPos.BTC), "no la toma por ajena"); assert.ok(S.pm.BTC || (S.intentos || []).some((i) => i.c === "BTC" && i.dudosa), "ni borra la intención");
  assert.ok(!W.pos.ETH, "tras un resultado desconocido no abre nada más esa hora");
  W.quiere = []; await otraHora(W); assert.equal(W.stops.filter((z) => z.coin === "BTC").length, 1, "acaba con su stop");
});

test("C-02 · un 504 que dice «stop puesto» sin haberlo puesto NO cuenta: se comprueba en el libro y, si no está, se cierra la posición", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); W.stop504Fantasma = 2; await silencio(() => HL.ronda());
  const conStop = W.stops.some((z) => z.coin === "BTC"); assert.ok(conStop || !W.pos.BTC, "o tiene un stop de verdad o está cerrada; nunca abierta sin stop");
});

test("C-03 · la ronda lanzada por «Cerrar todo» no ve aún el guardado: NO usa los ajustes viejos («activo») como buenos → no abre nada", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); const f0 = W.fetch; const viejo = { ...W.ctl, t: new Date(Date.now() - 3600e3).toISOString() };
  W.fetch = async (u, i) => (String(u).includes("/hl-ctl/") || String(u).includes("/contents/ctl.json") ? { ok: true, status: 200, json: async () => viejo, text: async () => JSON.stringify(viejo) } : f0(u, i)); HL.deps.fetch = W.fetch;
  const r = await HL.leeCtl(new Date().toISOString()); assert.equal(r.ok, false);
  process.env.ORDEN = JSON.stringify({ enc: 1, v: 1, ...(await encrypt(JSON.stringify({ tipo: "ronda", ctl_t: new Date().toISOString(), t: new Date().toISOString() }), process.env.REAL_VIEW_PASS)) }); try { await silencio(() => HL.ronda()); } finally { delete process.env.ORDEN; }   /* #621 · firmada */ assert.deepEqual(abiertas(W), [], "ajustes sin confirmar → no abre");
});

test("C-04 + M-07 · cierre manual: si después no se puede comprobar cómo ha quedado, el stop NO se quita y no se cuenta como cerrada", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }], stops: [{ c: "BTC", sz: 0.1, trig: 92, side: "A" }], falloCierre: ["BTC"] }); conecta(W);
  await silencio(() => HL.ronda()); W.rompeTrasCierre = false; const t = new Date().toISOString();
  process.env.ORDEN = JSON.stringify({ enc: 1, v: 1, ...(await encrypt(JSON.stringify({ tipo: "cerrar", cs: ["BTC"], t }), process.env.REAL_VIEW_PASS)) });
  const f0 = W.fetch; let n = 0; W.fetch = async (u, i) => { if (String(u).endsWith("/info") && JSON.parse(i.body).type === "clearinghouseState" && ++n > 1) return { ok: false, status: 500, json: async () => ({}), text: async () => "" }; return f0(u, i); }; HL.deps.fetch = W.fetch;
  let r; try { r = await silencio(() => HL.cierraManual()); } finally { delete process.env.ORDEN; }
  assert.equal(r.quedan, -1); assert.equal(r.cerradas, null); assert.ok(W.pos.BTC, "sigue abierta"); assert.equal(W.stops.filter((z) => z.coin === "BTC").length, 1, "y conserva su stop");
});

test("H-01 · si no se puede leer el dinero en vaults y eso haría saltar el freno: no se echa el freno ni se cierra nada esa hora", async () => {
  const W = mundo({ eq: 60, neto: 100, pos: [{ c: "BTC", szi: 0.1 }], ctl: { estado: "on", uso: 100, plazas: 5, freno: 0.35, puesto: 1 } }); conecta(W); W.vaultFallo = true;
  await silencio(() => HL.ronda().catch(() => {})); assert.ok(W.pos.BTC, "no cierra por un saldo mal leído");
  W.vaultFallo = false; W.vaults = [{ vaultAddress: "0x1", equity: "40" }]; await otraHora(W).catch(() => {}); assert.ok(W.pos.BTC, "con el vault leído (60 + 40) tampoco hay freno");
});

test("H-04 + H-05 + M-01 · lo real por método: también con el nombre que usa la app (ik), con la financiación y solo si cuadra el lado", () => {
  const T0 = Date.UTC(2026, 10, 1, 10), D = 864e5, f = (c, d, pnl, lado) => [{ coin: c, time: T0 + d * D, side: lado > 0 ? "B" : "A", sz: "10", px: "1", startPosition: "0", closedPnl: "0", fee: "0" }, { coin: c, time: T0 + d * D + 3 * 3600e3, side: lado > 0 ? "A" : "B", sz: "10", px: "1", startPosition: String(lado * 10), closedPnl: String(pnl), fee: "0" }];
  const fills = [...f("BTC", 0, 1, -1), ...f("ETH", 1, 1, 1)], reg = { ["BTC@" + T0]: { k: "esp:X", l: -1 }, ["ETH@" + (T0 + D)]: { k: "esp:X", l: -1 } };
  const fu = [{ time: T0 + 3600e3, delta: { coin: "BTC", usdc: "-0.4" } }, { time: T0 + 10 * D, delta: { coin: "BTC", usdc: "-9" } }];
  const R = HL.realPorMetodo(fills, reg, { "esp:X": "inv:abc" }, fu);
  assert.equal(R["esp:X"].n, 1, "ETH fue LARGO y el método abrió CORTO: no es suya"); assert.equal(R["esp:X"].neto, 0.6, "1 − 0,4 de financiación (la de otro día no cuenta)"); assert.equal(R["esp:X"].fin, -0.4);
  assert.equal(R["inv:abc"], R["esp:X"], "también con el nombre de la app");
  assert.match(leer("index.html"), /return\(x\.ik&&R\[x\.ik\]\)\|\|/);
});

test("M-02 · un stop con otro precio de disparo no cuenta como el que se quería poner", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }], stops: [{ c: "BTC", sz: 0.1, trig: 50, side: "A" }] }); conecta(W);
  assert.equal(await HL.stopYaPuesto("0x" + "b".repeat(40), "BTC", 1, 0.1, 75), false); assert.equal(await HL.stopYaPuesto("0x" + "b".repeat(40), "BTC", 1, 0.1, 50), true);
});

test("H-02 · el vigilante ya no mira Bitvavo ni cancela NUNCA una ronda en marcha", () => {
  const y = leer(".github/workflows/vigilante.yml"); assert.doesNotMatch(y, /bitvavo\.json/); assert.doesNotMatch(y, /\/cancel/); assert.match(y, /meme\.yml\/runs\?per_page=1/);
});

test("M-03 · enlaces de RSS: solo http(s); un «javascript:» se queda en nada y la app no lo pinta como enlace", async () => {
  const F = await import("../runner/fuentes-ideas.mjs"); assert.equal(F.enlaceOk("javascript:alert(1)"), ""); assert.equal(F.enlaceOk("https://x.com/a"), "https://x.com/a"); assert.equal(F.enlaceOk("https://u:p@x.com"), "");
  assert.match(leer("index.html"), /\$\{\/\^https\?:\\\/\\\/\/i\.test\(String\(x\.link\|\|""\)\)\?/);
});

test("M-04 · el chat solo abre webs públicas (nada de localhost, IPs privadas ni redirecciones hacia ellas)", async () => {
  const A = await import("../runner/aporta.mjs");
  for (const u of ["http://localhost/x", "http://127.0.0.1/", "http://10.0.0.5/", "http://169.254.169.254/latest", "http://192.168.1.1", "http://[::1]/", "http://intranet/", "http://2130706433/", "file:///etc/passwd", "https://u:p@x.com"]) assert.equal(A.urlPublica(u), false, u);
  assert.equal(A.urlPublica("https://www.binance.com/es/blog"), true);
  const v = A.deps.fetch; let pedidas = []; A.deps.fetch = async (u) => { pedidas.push(String(u)); return { ok: false, status: 302, headers: { get: (h) => (h === "location" ? "http://169.254.169.254/" : null) }, text: async () => "" }; };
  try { const r = await A.leeWeb("https://web-publica.com/a"); assert.ok(!pedidas.some((u) => u.includes("169.254")), "no sigue la redirección a una IP interna"); assert.ok(r.error); } finally { A.deps.fetch = v; }
});

test("M-05 · /parar en Telegram depende de Hyperliquid, no de la rama vieja de Bitvavo", async () => {
  const TG = await import("../runner/telegram.mjs"); assert.equal(TG.todoGuardado("parar", false, false, true), true); assert.equal(TG.todoGuardado("parar", true, true, false), false);
});

test("M-06 · el cifrado solo acepta los números de vueltas conocidos (250.000 / 600.000)", () => {
  assert.equal(itOk(undefined), 250000); assert.equal(itOk(600000), 600000); assert.throws(() => itOk(1e12)); assert.throws(() => itOk(1));
  assert.match(leer("index.html"), /function itOk_\(it\)\{/);
});

test("H-03 · cierre manual EN MITAD de una ronda: la ronda no vuelve a abrir esa cripto (ni esa hora ni la siguiente)", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1, edadH: 2 }], quiere: [] }); conecta(W); await silencio(() => HL.ronda());
  W.quiere = [{ c: "BTC", dir: 1 }, { c: "ETH", dir: 1 }]; const f0 = W.fetch; let visto = false;
  W.fetch = async (u, i) => { const r = await f0(u, i); if (!visto && String(u).endsWith("/info") && JSON.parse(i.body).type === "clearinghouseState") { visto = true; delete W.pos.BTC; W.stops = W.stops.filter((z) => z.coin !== "BTC"); } return r; }; HL.deps.fetch = W.fetch;
  await otraHora(W); assert.ok(!W.pos.BTC, "esa hora no la reabre"); W.fetch = f0; HL.deps.fetch = f0; await otraHora(W); assert.ok(!W.pos.BTC, "ni la siguiente (queda en espera hasta su hora)");
});
