// #600 · la ESPERA tras cerrar antes de hora: «Cerrar y seguir» y «Quitar bloqueos» la quitan; tras un stop se mantiene
import test from "node:test";
test.afterEach(() => { process.exitCode = 0; });
import assert from "node:assert/strict";
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, mundo, conecta, aperturas, silencio, otraHora } = await import("./hl-mundo.mjs");
const RC = await import("../runner/real-cfg.mjs");
const estadoDe = async (W) => JSON.parse(await RC.decrypt(W.guardado, process.env.REAL_VIEW_PASS));
const orden = async (o) => JSON.stringify({ enc: 1, v: 1, ...(await RC.encrypt(JSON.stringify({ t: new Date().toISOString(), ...o }), process.env.REAL_VIEW_PASS)) });
const con = async (o, f) => { process.env.ORDEN = await orden(o); try { return await silencio(f); } finally { delete process.env.ORDEN; } };
const abreBTC = async () => { const W = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); W.estadoIni = { pm: {}, misStops: [] }; conecta(W); await silencio(() => HL.ronda()); assert.ok(W.pos.BTC, "abierta por el bot"); return W; };
const nBTC = (W) => aperturas(W).filter((o) => o.c === "BTC").length;

test("«Cerrar y seguir»: la plaza y la cripto quedan libres al momento → la ronda siguiente vuelve a entrar con señal", async () => {
  const W = await abreBTC(); await con({ tipo: "cerrar", cs: ["BTC"] }, () => HL.cierraManual()); assert.ok(!W.pos.BTC);
  await otraHora(W); const S = await estadoDe(W); assert.ok(!(S.enfria && S.enfria.BTC), "sin espera"); assert.ok(W.pos.BTC, "vuelve a entrar"); assert.equal(nBTC(W), 2);
});

test("«Cerrar y no volver a entrar en 24 h»: sigue la espera y el veto (no reabre)", async () => {
  const W = await abreBTC(); await con({ tipo: "cerrar", cs: ["BTC"], veto: true }, () => HL.cierraManual());
  await otraHora(W); assert.ok(!W.pos.BTC); assert.equal(nBTC(W), 1);
});

test("tras un STOP (cierre que no pediste) la espera se mantiene, aunque antes cerraras esa cripto con «seguir»", async () => {
  const W = await abreBTC(); await con({ tipo: "cerrar", cs: ["BTC"] }, () => HL.cierraManual());
  await new Promise((r) => setTimeout(r, 1100)); await otraHora(W); assert.ok(W.pos.BTC, "reabierta");   // la marca «seguir» es anterior a esta apertura
  for (const st of W.stops.filter((x) => x.coin === "BTC")) W.stops = W.stops.filter((x) => x !== st); delete W.pos.BTC;   // salta su stop
  await otraHora(W); const S = await estadoDe(W); assert.ok(S.enfria && S.enfria.BTC, "en espera"); assert.ok(!W.pos.BTC); assert.equal(nBTC(W), 2);
});

test("«Quitar bloqueos» quita también las esperas (incluidas las de un stop)", async () => {
  const W = await abreBTC(); delete W.pos.BTC; W.stops = []; await otraHora(W); assert.ok(!W.pos.BTC, "en espera tras el stop");
  await new Promise((r) => setTimeout(r, 1100)); const r = await con({ tipo: "levanta" }, () => HL.levantaVetos()); assert.equal(r.ok, true, JSON.stringify(r));
  W.quiere = [{ c: "BTC", dir: 1 }]; await otraHora(W); assert.ok(W.pos.BTC, "vuelve a entrar"); assert.ok(!((await estadoDe(W)).enfria || {}).BTC);
});

test("si no se pueden leer las marcas, la espera se MANTIENE (lo prudente) y el registro no dice qué cripto", async () => {
  const W = await abreBTC(); await con({ tipo: "cerrar", cs: ["BTC"] }, () => HL.cierraManual());
  const d0 = HL.deps.leeSigue; HL.deps.leeSigue = async () => null; try { await otraHora(W); } finally { HL.deps.leeSigue = d0; }
  assert.ok(!W.pos.BTC); assert.ok(((await estadoDe(W)).enfria || {}).BTC);
  assert.ok([...W.refs].filter((x) => x.includes("hl-sigue-")).every((x) => !/BTC/i.test(x)), "la marca no lleva el nombre");
});
