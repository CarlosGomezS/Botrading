// #589 · arreglos de la 3.ª auditoría externa (de #588): H-01…H-04, M-01…M-03, M-06, M-07, B-01, B-02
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
const orden = async (cs) => { process.env.ORDEN = JSON.stringify({ enc: 1, v: 1, ...(await encrypt(JSON.stringify({ tipo: "cerrar", cs, t: new Date().toISOString() }), process.env.REAL_VIEW_PASS)) }); };
const conWeb = async (dns, fetch, fn) => { const d0 = A.deps.dns, f0 = A.deps.fetch; A.deps.dns = dns; A.deps.fetch = fetch; try { return await fn(); } finally { A.deps.dns = d0; A.deps.fetch = f0; } };

test("H-01 · si el DNS falla (o no da nada), NO se lee: ni directamente ni por el lector externo", async () => {
  for (const dns of [async () => { throw new Error("DNS unavailable"); }, async () => []]) { const pedidos = [];
    await conWeb(dns, async (u) => { pedidos.push(String(u)); return new Response("Title: x\n\n" + "texto ".repeat(100)); }, async () => {
      assert.equal(await A.destinoPrivado("http://127.0.0.1.nip.io/latest/meta-data/"), true);
      const r = await A.leeWeb("http://127.0.0.1.nip.io/latest/meta-data/"); assert.ok(!r.texto); assert.deepEqual(pedidos, []); }); }
});

test("H-01 · DNS rebinding: la conexión de verdad vuelve a comprobar la IP al conectar y corta si ahora es privada", async () => {
  let n = 0; const d0 = A.deps.dns; A.deps.dns = async () => (++n === 1 ? [{ address: "93.184.216.34", family: 4 }] : [{ address: "127.0.0.1", family: 4 }]);
  try { assert.equal(await A.destinoPrivado("http://cambia.ejemplo.com/"), false, "la primera vez parece pública");
    await assert.rejects(A.fetchSeguro("http://cambia.ejemplo.com/"), /no es una web pública/, "al conectar ya es privada: no se conecta");
    await new Promise((ok) => A.lookupSeguro("x.ejemplo.com", { all: true }, (e) => { assert.ok(e && e.code === "EPRIVADA"); ok(); }));
  } finally { A.deps.dns = d0; }
  assert.match(leer("runner/aporta.mjs"), /deps\.fetch === FETCH0 \? fetchSeguro/);
});

test("M-07 · un enlace con «token», clave o firma nunca se manda al lector externo", async () => {
  const pedidos = []; await conWeb(async () => [{ address: "93.184.216.34", family: 4 }], async (u) => { pedidos.push(String(u)); if (String(u).startsWith("https://r.jina.ai/")) return new Response("Title: x\n\n" + "texto ".repeat(100)); throw new Error("fetch failed"); }, async () => {
    await A.leeWeb("https://docs.ejemplo.com/informe?token=SECRETO123"); });
  assert.ok(!pedidos.some((u) => u.includes("r.jina.ai")), "no sale al lector"); assert.equal(A.urlSensible("https://x.com/a?X-Amz-Signature=1"), true); assert.equal(A.urlSensible("https://x.com/a?id=7"), false);
});

test("M-06 · una web enorme no se lee entera (máx. 5 MB)", async () => {
  await assert.rejects(A.textoMax({ headers: new Headers({ "content-length": String(6e6) }), text: async () => "x" }), /demasiado grande/);
  const grande = new Response("x".repeat(5e6 + 10)); await assert.rejects(A.textoMax(grande), /demasiado grande/);
  assert.equal(await A.textoMax(new Response("hola")), "hola");
});

test("B-01 · también las IPs de documentación/reserva cuentan como no públicas", () => {
  for (const ip of ["192.0.2.5", "198.51.100.1", "203.0.113.9", "192.0.0.8"]) assert.equal(A.ipPrivada(ip), true, ip);
  for (const ip of ["8.8.8.8", "192.0.1.1", "198.51.99.1"]) assert.equal(A.ipPrivada(ip), false, ip);
  assert.match(leer("runner/aporta.mjs"), /finally \{ clearTimeout\(tm\); \}/, "B-02 · el temporizador del DNS se apaga");
});

test("H-02 · carrera: si justo antes de quitar el stop aparece otra vez la posición, se le pone su stop de emergencia (nunca queda sin stop)", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }], stops: [{ c: "BTC", sz: 0.1, trig: 92, side: "A" }] }); conecta(W);
  await silencio(() => HL.ronda()); await orden(["BTC"]);
  const f0 = W.fetch; W.fetch = async (u, i) => { if (String(u).endsWith("/exchange") && JSON.parse(i.body).action.type === "cancel" && !W.pos.BTC) W.pos.BTC = { szi: 0.1, entryPx: 100 }; return f0(u, i); }; HL.deps.fetch = W.fetch;
  let r; try { r = await silencio(() => HL.cierraManual()); } finally { delete process.env.ORDEN; }
  const st = W.stops.filter((z) => z.coin === "BTC"); assert.equal(st.length, 1, "mientras estuvo abierta tuvo su stop"); assert.equal(st[0].reduceOnly, true); assert.equal(st[0].side, "A");
  assert.equal(r.repuestos, 1); assert.ok(!W.pos.BTC, "#590 · y la lectura final la vuelve a cerrar"); assert.equal(r.quedan, 0); assert.ok(!W.refs.has("refs/tags/hl-mx"), "el cerrojo se suelta al terminar");
});

test("H-02 + M-01 · mientras el «Cerrar» tiene el cerrojo, la ronda NO abre; si el cerrojo está colgado (> 45 min desde #590), se quita y sigue", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); conecta(W); W.refs.add("refs/tags/hl-mx"); W.tagObj = { tgX: { date: new Date().toISOString() } }; W.mxSha = "tgX";
  await silencio(() => HL.ronda()); assert.deepEqual(abiertas(W), [], "cerrojo ocupado → no abre"); assert.ok(W.refs.has("refs/tags/hl-mx"), "y no quita el cerrojo ajeno");
  const W2 = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); conecta(W2); W2.refs.add("refs/tags/hl-mx"); W2.tagObj = { tgX: { date: new Date(Date.now() - 50 * 60e3).toISOString() } }; W2.mxSha = "tgX";
  await silencio(() => HL.ronda()); assert.deepEqual(abiertas(W2).map((x) => x.c), ["BTC"], "colgado → se quita y la ronda trabaja"); assert.ok(!W2.refs.has("refs/tags/hl-mx"), "y al acabar lo suelta");
});

test("H-02 · el «Cerrar» espera al cerrojo; si no lo consigue, cierra pero NO quita stops", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }], stops: [{ c: "BTC", sz: 0.1, trig: 92, side: "A" }] }); conecta(W);
  await silencio(() => HL.ronda()); W.refs.add("refs/tags/hl-mx"); W.tagObj = { ...(W.tagObj || {}), tgX: { date: new Date().toISOString() } }; W.mxSha = "tgX"; await orden(["BTC"]);
  let r; try { r = await silencio(() => HL.cierraManual()); } finally { delete process.env.ORDEN; }
  assert.ok(!W.pos.BTC, "cierra igual (solo reducir es seguro)"); assert.equal(r.cancel, 0); assert.equal(W.stops.filter((z) => z.coin === "BTC").length, 1, "el stop se queda (lo limpiará la ronda)");
});

test("H-04 · si Hyperliquid no quita el stop (HTTP 500), no se cuenta como quitado", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }], stops: [{ c: "BTC", sz: 0.1, trig: 92, side: "A" }] }); conecta(W);
  await silencio(() => HL.ronda()); await orden(["BTC"]);
  const f0 = W.fetch; W.fetch = async (u, i) => (String(u).endsWith("/exchange") && JSON.parse(i.body).action.type === "cancel" ? { ok: false, status: 500, json: async () => ({}), text: async () => "" } : f0(u, i)); HL.deps.fetch = W.fetch;
  let r; try { r = await silencio(() => HL.cierraManual()); } finally { delete process.env.ORDEN; }
  assert.equal(r.cancel, 0); assert.equal(r.noQuit, 1); assert.equal(W.stops.filter((z) => z.coin === "BTC").length, 1);
});

test("H-03 · si se cierra el chat mientras el móvil pide permiso del micrófono, al darlo NO se graba", () => {
  const H = leer("index.html");
  assert.match(H, /const gen=REC\.gen=\(REC\.gen\|\|0\)\+1;REC\.pide=true;/);
  assert.match(H, /REC\.pide=false;if\(gen!==REC\.gen\|\|!AP\.abierto\|\|document\.hidden\)\{try\{st\.getTracks\(\)\.forEach\(t=>t\.stop\(\)\)/);
  assert.match(H, /function apMicApaga\(\)\{REC\.gen=\(REC\.gen\|\|0\)\+1;/);
  // y de verdad: se simula el permiso tardío
  const i = H.indexOf(" async function apGraba(){"), j = H.indexOf("\n", H.indexOf("REC.pide=false;if(gen!==REC.gen", i));
  let suelta; const paradas = []; let creado = 0;
  const env = { REC: {}, AP: { abierto: true }, document: { hidden: false }, navigator: { mediaDevices: { getUserMedia: () => new Promise((ok) => (suelta = ok)) } }, window: { MediaRecorder: 1 }, MediaRecorder: function () { creado++; }, apAviso: () => {} };
  const f = new Function(...Object.keys(env), H.slice(i, j) + "\n  REC.mr=new MediaRecorder();}\n return apGraba;")(...Object.values(env));
  const p = f(); env.REC.gen++; env.AP.abierto = false; suelta({ getTracks: () => [{ stop: () => paradas.push(1) }] });
  return p.then(() => { assert.equal(creado, 0, "no se crea la grabadora"); assert.equal(paradas.length, 1, "y se apaga el micrófono"); });
});

test("M-02 · la revisión de stops también mira el PRECIO de disparo", () => {
  const p = { szi: "0.1", entryPx: "100" }, q = { szi: "-0.1", entryPx: "100" };
  assert.equal(HL.stopProtege({ triggerPx: "92" }, p), true); assert.equal(HL.stopProtege({ triggerPx: "0" }, p), false); assert.equal(HL.stopProtege({ triggerPx: "105" }, p), false);
  assert.equal(HL.stopProtege({ triggerPx: "60" }, p), false); assert.equal(HL.stopProtege({ triggerPx: "108" }, q), true); assert.equal(HL.stopProtege({ triggerPx: "95" }, q), false);
  assert.match(leer("runner/hl-real.mjs"), /&& stopProtege\(o, p\);/);
});

test("M-03 · sin «tid», dos fills distintos de la misma transacción no se juntan", async () => {
  const W = mundo({}); conecta(W); const T = Date.now() - 5 * 864e5, f0 = W.fetch, base = { hash: "0xh", time: T + 10, sz: "1", px: "1", startPosition: "0" };
  W.fetch = async (u, i) => (String(u).endsWith("/info") && JSON.parse(i.body).type === "userFillsByTime" ? { ok: true, status: 200, json: async () => [{ ...base, coin: "BTC", side: "B" }, { ...base, coin: "ETH", side: "B" }], text: async () => "" } : f0(u, i)); HL.deps.fetch = W.fetch;
  const r = await HL.fillsCompletos("0x" + "b".repeat(40), Array.from({ length: 2000 }, (_, k) => ({ tid: k, time: T + k })), { ["BTC@" + T]: { k: "esp:X" } });
  assert.equal(r.length, 2);
});
