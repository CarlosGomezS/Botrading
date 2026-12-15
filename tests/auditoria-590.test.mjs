// #590 · arreglos de la 4.ª auditoría externa (de #589): H-01…H-04, M-03…M-07
import test from "node:test";
test.afterEach(() => { process.exitCode = 0; });
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, mundo, conecta, abiertas, silencio } = await import("./hl-mundo.mjs");
const { encrypt } = await import("../runner/real-cfg.mjs");
const A = await import("../runner/aporta.mjs");
const leer = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const orden = async (cs) => { process.env.ORDEN = JSON.stringify({ enc: 1, v: 1, ...(await encrypt(JSON.stringify({ tipo: "cerrar", cs, t: new Date().toISOString(), veto: true }), process.env.REAL_VIEW_PASS)) }); };
const cierra = async (cs) => { await orden(cs); try { return await silencio(() => HL.cierraManual()); } finally { delete process.env.ORDEN; } };
const cs = (W) => abiertas(W).map((x) => x.c);

test("H-01 · DNS rebinding de punta a punta: si al conectar la IP ya es privada (o el DNS falla), leeWeb NO usa el lector externo", async () => {
  const d0 = A.deps.dns, f0 = A.deps.fetch, w0 = A.deps.fetchWeb;
  for (const segunda of [async () => [{ address: "127.0.0.1", family: 4 }], async () => { throw Object.assign(new Error("x"), { code: "ENOTFOUND" }); }]) {
    let n = 0; const pedidos = []; A.deps.dns = async (h) => (++n === 1 ? [{ address: "93.184.216.34", family: 4 }] : segunda(h));
    A.deps.fetchWeb = A.fetchSeguro; A.deps.fetch = async (u) => { pedidos.push(String(u)); return new Response("Title: x\n\n" + "texto ".repeat(100)); };
    try { const r = await A.leeWeb("http://rebinding.example.com/private"); assert.ok(!r.texto); assert.equal(r.privada, true); assert.deepEqual(pedidos, [], "ni r.jina.ai"); }
    finally { A.deps.dns = d0; A.deps.fetch = f0; A.deps.fetchWeb = w0; } }
});

test("M-04 · también IPv6 site-local (fec0::/10), documentación, 6to4 y IPv4 dentro de IPv6", () => {
  for (const ip of ["fec0::1", "feff::1", "2001:db8::1", "2002:7f00:1::", "::7f00:1", "100::1"]) assert.equal(A.ipPrivada(ip), true, ip);
  for (const ip of ["2606:4700::1111", "2001:4860:4860::8888"]) assert.equal(A.ipPrivada(ip), false, ip);
  assert.equal(A.urlPublica("http://[fec0::1]/"), false);
});

test("M-05 · enlaces con códigos opacos (en la ruta o en un parámetro cualquiera) no van al lector externo; un titular normal sí", () => {
  for (const u of ["https://docs.example.com/reset/AbC123Def456", "https://docs.example.com/?ref=AbC123Def456", "https://a.com/d/550e8400-e29b-41d4-a716-446655440000", "https://a.com/x?session=1", "https://a.com/x#AbC123Def456Ghi"]) assert.equal(A.urlSensible(u), true, u);
  for (const u of ["https://es.finance.yahoo.com/noticias/x.html", "https://www.coindesk.com/markets/2026/12/14/bitcoin-sube-un-10-por-ciento", "https://x.com/a?id=7"]) assert.equal(A.urlSensible(u), false, u);
});

test("M-06 · el DNS al conectar tiene plazo (4 s) y la descarga un plazo total", async () => {
  const d0 = A.deps.dns; A.deps.dns = () => new Promise(() => {}); const t0 = Date.now();
  try { const e = await new Promise((ok) => A.lookupSeguro("lento.example.com", {}, (er) => ok(er))); assert.equal(e.code, "EPRIVADA"); assert.ok(Date.now() - t0 < 6000); } finally { A.deps.dns = d0; }
  assert.match(leer("runner/aporta.mjs"), /const plazo = setTimeout\(\(\) => rq\.destroy/);
});

test("H-02 · el cerrojo es de quien lo creó: un proceso no borra el cerrojo que ya es de otro", async () => {
  const W = mundo({}); conecta(W); const r = await HL.cerrojo(1000); assert.ok(r.ok);
  W.mxSha = "de-otro"; W.tagObj["de-otro"] = { date: new Date().toISOString() };   // otro proceso lo ha recuperado
  assert.equal(await silencio(() => HL.sueltaCerrojo()), "ajeno"); assert.ok(W.refs.has("refs/tags/hl-mx"), "el cerrojo del otro sigue");
});

test("H-02 · un cerrojo de hace 25 min NO se roba (una ejecución puede durar 30): la ronda no abre", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); W.refs.add("refs/tags/hl-mx"); W.tagObj = { tgX: { date: new Date(Date.now() - 25 * 60e3).toISOString() } }; W.mxSha = "tgX";
  await silencio(() => HL.ronda()); assert.deepEqual(cs(W), []); assert.ok(W.refs.has("refs/tags/hl-mx")); assert.ok(HL.MX_VIEJO > 30 * 60e3);
});

test("M-07 · si GitHub no deja soltar el cerrojo, se dice", async () => {
  const W = mundo({}); conecta(W); assert.ok((await HL.cerrojo(1000)).ok); W.borrarFalla = true;
  assert.equal(await silencio(() => HL.sueltaCerrojo()), "fallo");
});

test("H-03 · tras «Cerrar», esa cripto no se reabre en 24 h (aunque el método lo pida); las demás sí. El registro no dice cuál es", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }], stops: [{ c: "BTC", sz: 0.1, trig: 92, side: "A" }] }); conecta(W);
  await silencio(() => HL.ronda()); await cierra(["BTC"]); assert.ok(!W.pos.BTC);
  const v = [...W.refs].filter((x) => x.includes("hl-veto-")); assert.equal(v.length, 1); assert.doesNotMatch(v[0], /BTC/i);
  W.quiere = [{ c: "BTC", dir: 1 }, { c: "ETH", dir: 1 }]; W.guardado = null; W.estadoIni = null; const hechas = new Set(); for (const r of W.refs) if (r.includes("hl-lock-")) hechas.add(r); for (const r of hechas) W.refs.delete(r);
  await silencio(() => HL.ronda()); assert.ok(!W.pos.BTC, "BTC vetada"); assert.ok(W.pos.ETH, "ETH sí");
});

test("H-03 · si no se puede leer el veto, la ronda no abre; un veto de hace más de 24 h ya no cuenta", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); W.vetoFallo = true; await silencio(() => HL.ronda()); assert.deepEqual(cs(W), []);
  const W2 = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); conecta(W2); const viejo = new Date(Date.now() - 25 * 3600e3).toISOString().replace(/\D/g, "").slice(0, 14);
  W2.refs.add(`refs/tags/hl-veto-${HL.vetoId("BTC", process.env.REAL_VIEW_PASS)}-${viejo}`); await silencio(() => HL.ronda()); assert.deepEqual(cs(W2), ["BTC"]);
});

test("H-03 + H-04 · si la posición reaparece con un stop minúsculo y absurdo: se le pone uno de verdad y la lectura final la vuelve a cerrar", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }], stops: [{ c: "BTC", sz: 0.1, trig: 92, side: "A" }] }); conecta(W); await silencio(() => HL.ronda());
  const f0 = W.fetch; W.fetch = async (u, i) => { if (String(u).endsWith("/exchange") && JSON.parse(i.body).action.type === "cancel" && !W.pos.BTC) { W.pos.BTC = { szi: 0.1, entryPx: 100 }; W.stops.push({ coin: "BTC", oid: W.oid++, side: "A", sz: "0.01", origSz: "0.01", triggerPx: "1", isTrigger: true, orderType: "Stop Market", reduceOnly: true }); } return f0(u, i); }; HL.deps.fetch = W.fetch;
  const r = await cierra(["BTC"]);
  assert.equal(r.repuestos, 1, "el stop de 0,01 a precio 1 no cuenta"); assert.ok(!W.pos.BTC, "y al final está cerrada de verdad"); assert.equal(r.quedan, 0);
  const I = { szd: 3 }, p = { szi: "0.1", entryPx: "100" };
  assert.equal(HL.stopCubre({ isTrigger: true, orderType: "Stop Market", reduceOnly: true, side: "A", sz: "0.01", triggerPx: "92" }, p, I), false);
  assert.equal(HL.stopCubre({ isTrigger: true, orderType: "Stop Market", reduceOnly: true, side: "A", sz: "0.1", triggerPx: "1" }, p, I), false);
  assert.equal(HL.stopCubre({ isTrigger: true, orderType: "Stop Market", reduceOnly: true, side: "A", sz: "0.1", triggerPx: "92" }, p, I), true);
});

test("H-04 · un stop de emergencia que Hyperliquid no confirma NO cuenta como repuesto (y se avisa)", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }], stops: [{ c: "BTC", sz: 0.1, trig: 92, side: "A" }] }); conecta(W); await silencio(() => HL.ronda());
  const f0 = W.fetch; W.fetch = async (u, i) => { if (String(u).endsWith("/exchange") && JSON.parse(i.body).action.type === "cancel" && !W.pos.BTC) { W.pos.BTC = { szi: 0.1, entryPx: 100 }; W.falloStop = 1; } return f0(u, i); }; HL.deps.fetch = W.fetch;
  const r = await cierra(["BTC"]); assert.equal(r.repuestos, 0); assert.ok(W.avisos.some((a) => /SIN stop/.test(a)));
});

test("H-04 · si la lectura final falla, el resultado es «sin comprobar», nunca «cerrado»", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }], stops: [{ c: "BTC", sz: 0.1, trig: 92, side: "A" }] }); conecta(W); await silencio(() => HL.ronda());
  const f0 = W.fetch; let n = 0, cancelado = false; W.fetch = async (u, i) => { const b = i && i.body ? JSON.parse(i.body) : {}; if (String(u).endsWith("/exchange") && b.action && b.action.type === "cancel") cancelado = true;
    if (cancelado && String(u).endsWith("/info") && b.type === "clearinghouseState" && ++n > 1) return { ok: false, status: 500, json: async () => ({}), text: async () => "" }; return f0(u, i); }; HL.deps.fetch = W.fetch;
  const r = await cierra(["BTC"]); assert.equal(r.quedan, -1); assert.equal(r.cerradas, null);
});

test("M-03 · sin «tid», dos fills de la misma cripto y orden con distinto «dir» no se juntan", async () => {
  const W = mundo({}); conecta(W); const T = Date.now() - 5 * 864e5, f0 = W.fetch, base = { coin: "BTC", side: "B", oid: 7, hash: "0xh", time: T + 10, sz: "1", px: "1", startPosition: "0" };
  W.fetch = async (u, i) => (String(u).endsWith("/info") && JSON.parse(i.body).type === "userFillsByTime" ? { ok: true, status: 200, json: async () => [{ ...base, dir: "Open Long" }, { ...base, dir: "Close Long" }], text: async () => "" } : f0(u, i)); HL.deps.fetch = W.fetch;
  const r = await HL.fillsCompletos("0x" + "b".repeat(40), Array.from({ length: 2000 }, (_, k) => ({ tid: k, time: T + k })), { ["BTC@" + T]: { k: "esp:X" } });
  assert.equal(r.length, 2);
});
