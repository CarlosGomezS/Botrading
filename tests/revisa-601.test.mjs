// #601 · 🖐️ «Mirar señales ahora»: una ronda fuera de hora, una vez por hora, con su propio candado; la de la hora en punto sigue sola
import test from "node:test";
test.afterEach(() => { process.exitCode = 0; });
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, mundo, conecta, aperturas, silencio } = await import("./hl-mundo.mjs");
const RC = await import("../runner/real-cfg.mjs");
const leer = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const orden = async (o) => JSON.stringify({ enc: 1, v: 1, ...(await RC.encrypt(JSON.stringify({ t: new Date().toISOString(), ...o }), process.env.REAL_VIEW_PASS)) });
const revisa = async (o = { tipo: "revisa" }, crudo) => { process.env.ORDEN = crudo || (await orden(o)); process.env.FORZAR = "1"; try { return await silencio(() => HL.revisaAhora()); } finally { delete process.env.ORDEN; delete process.env.FORZAR; } };

test("con la ronda de la hora YA hecha, «Mirar señales ahora» entra si hay señal (antes, a mano, solo cerraba y protegía)", async () => {
  const W = mundo({ quiere: [] }); W.estadoIni = { pm: {}, misStops: [] }; conecta(W); await silencio(() => HL.ronda()); assert.equal(aperturas(W).length, 0);
  const pv = []; HL.deps.privado = (t) => pv.push(t);
  try { W.quiere = [{ c: "BTC", dir: 1 }]; const r = await revisa(); assert.equal(r.ok, true); } finally { delete HL.deps.privado; }
  assert.ok(W.pos.BTC, "entra"); assert.ok(W.stops.some((s) => s.coin === "BTC"), "con su stop");
  assert.ok([...W.refs].some((x) => /hl-lock-\d{10}m$/.test(x)), "candado propio de la revisión a mano");
  assert.ok(pv.some((t) => /^🖐️ Revisión a mano/.test(t)), "queda en el diario con su marca");
});

test("una sola revisión a mano por hora: la segunda no abre nada (pero no rompe nada)", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); W.estadoIni = { pm: {}, misStops: [] }; conecta(W); await revisa(); assert.ok(W.pos.BTC);
  W.quiere = [{ c: "ETH", dir: 1 }]; await revisa(); assert.ok(!W.pos.ETH, "la segunda no abre");
});

test("la revisión a mano no se salta a la de la hora en punto: con la de hora libre, la ronda normal sigue haciéndose", async () => {
  const W = mundo({ quiere: [{ c: "BTC", dir: 1 }] }); W.estadoIni = { pm: {}, misStops: [] }; conecta(W); await revisa();
  assert.ok(![...W.refs].some((x) => /hl-lock-\d{10}$/.test(x)), "no ocupa el candado de la hora en punto");
});

test("sin orden cifrada, o con una orden de cerrar o de quitar bloqueos, no hace nada; y una orden «revisa» no sirve para cerrar", async () => {
  const W = mundo({ pos: [{ c: "ETH", szi: 1 }], stops: [{ c: "ETH", sz: 1, trig: 9.2, side: "A" }], quiere: [{ c: "BTC", dir: 1 }] }); W.estadoIni = { pm: {}, misStops: [] }; conecta(W);
  assert.equal((await revisa(null, JSON.stringify({ tipo: "revisa", t: new Date().toISOString() }))).ok, false);
  assert.equal((await revisa({ tipo: "cerrar", cs: ["ETH"] })).ok, false); assert.equal((await revisa({ tipo: "levanta" })).ok, false);
  assert.ok(!W.pos.BTC && W.ordenes.length === 0, "nada");
  process.env.ORDEN = await orden({ tipo: "revisa" }); let err = ""; try { await silencio(() => HL.cierraManual()); } catch (e) { err = String(e.message); } finally { delete process.env.ORDEN; }
  assert.match(err, /no es de cerrar/); assert.ok(W.pos.ETH, "no cierra nada");
});

test("la app: botón «Mirar señales ahora» al lado de «Quitar bloqueos», orden cifrada «revisa»; Informes la enseña con su hora exacta; el workflow la acepta y guarda el diario", () => {
  const h = leer("index.html"), y = leer(".github/workflows/hl-orden.yml");
  assert.match(h, /data-hllevanta[^>]*>🔓 Quitar bloqueos y esperas<\/button><button data-nobusy data-hlrevisa/);
  assert.match(h, /hlOrdenSimple\("revisa","revisa"\)/); assert.match(h, /encrypt\(JSON\.stringify\(\{(\.\.\.\(extra\|\|\{\}\),)?tipo,t:/);
  assert.match(h, /MAN=V\.filter\(z=>\/\^🖐️ Revisión a mano\//);
  assert.match(y, /ronda\|cierra\|levanta\|revisa\|stop\) ;;/); assert.match(y, /node runner\/diario\.mjs terminal-cripto-tg/); assert.match(y, /DIARIO_LOG: \/tmp\/diario\.jsonl/);
  assert.doesNotMatch(y, /concurrency:/);
});
