// #598 · «Cerrar» te deja elegir: «Cerrar y seguir» (sin veto, por defecto) o «Cerrar y no volver a entrar en 24 h»
import test from "node:test";
test.afterEach(() => { process.exitCode = 0; });
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { HL, mundo, conecta, silencio } = await import("./hl-mundo.mjs");
const { encrypt } = await import("../runner/real-cfg.mjs");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const cierra = async (cs, extra) => { process.env.ORDEN = JSON.stringify({ enc: 1, v: 1, ...(await encrypt(JSON.stringify({ tipo: "cerrar", cs, t: new Date().toISOString(), ...extra }), process.env.REAL_VIEW_PASS)) });
  try { return await silencio(() => HL.cierraManual()); } finally { delete process.env.ORDEN; } };
const limpiaCandados = (W) => { for (const r of [...W.refs]) if (r.includes("hl-lock-")) W.refs.delete(r); W.guardado = null; W.estadoIni = null; };

for (const [nombre, extra] of [["sin campo veto (órdenes antiguas)", {}], ["veto:false", { veto: false }]]) {
  test(`«Cerrar y seguir» (${nombre}): cierra, NO pone veto y la ronda puede volver a entrar si el método lo pide`, async () => {
    const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }], stops: [{ c: "BTC", sz: 0.1, trig: 92, side: "A" }] }); conecta(W);
    await silencio(() => HL.ronda()); await cierra(["BTC"], extra); assert.ok(!W.pos.BTC, "cerrada");
    assert.equal([...W.refs].filter((x) => x.includes("hl-veto-")).length, 0, "sin veto");
    W.quiere = [{ c: "BTC", dir: 1 }]; limpiaCandados(W); await silencio(() => HL.ronda()); assert.ok(W.pos.BTC, "vuelve a entrar");
  });
}

test("«Cerrar y no volver a entrar en 24 h» (veto:true): pone el veto y no reabre; solo un veto:true literal cuenta", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }], stops: [{ c: "BTC", sz: 0.1, trig: 92, side: "A" }] }); conecta(W);
  await silencio(() => HL.ronda()); await cierra(["BTC"], { veto: true }); assert.ok(!W.pos.BTC);
  assert.equal([...W.refs].filter((x) => x.includes("hl-veto-")).length, 1);
  W.quiere = [{ c: "BTC", dir: 1 }]; limpiaCandados(W); await silencio(() => HL.ronda()); assert.ok(!W.pos.BTC, "vetada");
  const o = await HL.leeOrden(JSON.stringify({ enc: 1, v: 1, ...(await encrypt(JSON.stringify({ tipo: "cerrar", cs: ["ETH"], t: new Date().toISOString(), veto: "true" }), process.env.REAL_VIEW_PASS)) }), [process.env.REAL_VIEW_PASS]);
  assert.equal(o.veto, false, "\"true\" en texto no vale");
});

test("la app pregunta qué hacer y manda veto dentro de la orden cifrada (botón de cada posición y «Cerrar todo»)", () => {
  assert.match(html, /async function hlCierra\(cs,\s*veto\)/);
  assert.match(html, /tipo:"cerrar",cs,veto:veto===true/);
  assert.match(html, /Cerrar y seguir/); assert.match(html, /Cerrar y no volver a entrar en 24 h/);
  assert.doesNotMatch(html, /hlCierra\(\[co\]\)/, "el botón ya no cierra sin preguntar");
});

const orden = async (o) => JSON.stringify({ enc: 1, v: 1, ...(await encrypt(JSON.stringify({ t: new Date().toISOString(), ...o }), process.env.REAL_VIEW_PASS)) });
test("🔓 «Quitar bloqueos de 24 h»: borra todos los vetos (y nada más) y la ronda vuelve a poder entrar; el registro no dice cuáles", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }], stops: [{ c: "BTC", sz: 0.1, trig: 92, side: "A" }] }); conecta(W);
  await silencio(() => HL.ronda()); await cierra(["BTC"], { veto: true }); const otras = [...W.refs].filter((x) => !x.includes("hl-veto-"));
  assert.equal([...W.refs].filter((x) => x.includes("hl-veto-")).length, 1);
  process.env.ORDEN = await orden({ tipo: "levanta" }); const logs = []; const l0 = console.log; console.log = (...a) => logs.push(a.join(" "));
  let r; try { r = await HL.levantaVetos(); } finally { console.log = l0; delete process.env.ORDEN; }
  assert.equal(r.ok, true); assert.equal(r.n, 1); assert.equal([...W.refs].filter((x) => x.includes("hl-veto-")).length, 0);
  assert.deepEqual([...W.refs].filter((x) => !x.includes("hl-veto-") && !/hl-sigue-todas-\d{14}$/.test(x)).sort(), otras.sort(), "no toca candados ni otras marcas");
  assert.equal([...W.refs].filter((x) => /hl-sigue-todas-/.test(x)).length, 1, "#600 · y libera las esperas");
  assert.doesNotMatch(logs.join("\n"), /BTC/);
  W.quiere = [{ c: "BTC", dir: 1 }]; limpiaCandados(W); await silencio(() => HL.ronda()); assert.ok(W.pos.BTC, "vuelve a entrar");
});

test("🔓 una orden de «levanta» no sirve para cerrar, y una de cerrar no sirve para quitar bloqueos; sin cifrar, nada", async () => {
  const W = mundo({ pos: [{ c: "BTC", szi: 0.1 }], stops: [{ c: "BTC", sz: 0.1, trig: 92, side: "A" }] }); conecta(W);
  await silencio(() => HL.ronda()); await cierra(["BTC"], { veto: true });
  process.env.ORDEN = await orden({ tipo: "cerrar", cs: ["BTC"] }); try { assert.equal((await silencio(() => HL.levantaVetos())).ok, false); } finally { delete process.env.ORDEN; }
  process.env.ORDEN = JSON.stringify({ tipo: "levanta", t: new Date().toISOString() }); try { assert.equal((await silencio(() => HL.levantaVetos())).ok, false); } finally { delete process.env.ORDEN; }
  assert.equal([...W.refs].filter((x) => x.includes("hl-veto-")).length, 1, "sigue el veto");
  const W2 = mundo({ pos: [{ c: "ETH", szi: 0.1 }], stops: [{ c: "ETH", sz: 0.1, trig: 92, side: "A" }] }); conecta(W2); await silencio(() => HL.ronda());
  process.env.ORDEN = await orden({ tipo: "levanta", cs: ["ETH"] }); let err = ""; try { await silencio(() => HL.cierraManual()); } catch (e) { err = String(e.message); } finally { delete process.env.ORDEN; }
  assert.ok(W2.pos.ETH, "no cierra nada"); assert.match(err, /no es de cerrar/);
});

test("🔓 la app tiene el botón y el workflow acepta «levanta»", () => {
  assert.match(html, /data-hllevanta/); assert.match(html, /tipo:"levanta"/); assert.match(html, /accion:"levanta"/);
  assert.match(readFileSync(new URL("../.github/workflows/hl-orden.yml", import.meta.url), "utf8"), /ronda\|cierra\|levanta\|revisa(\|stop)?\)/);
});
