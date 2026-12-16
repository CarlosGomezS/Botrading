// #619 · 🔐 auditoría externa (crítico 1): un token que solo puede LANZAR flujos (el del reloj de cron-job.org, un móvil sin contraseña)
//   no puede pedir tus claves ni cambiar los ajustes del dinero real. Todo va en una orden cifrada con tu contraseña y reciente.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
process.env.GITHUB_TOKEN = "tok-de-prueba"; process.env.GITHUB_REPOSITORY = "prueba/repo"; process.env.GITHUB_SHA = "a".repeat(40);
process.env.REAL_VIEW_PASS = "clave-de-prueba"; process.env.HL_AGENT_KEY = "1".repeat(64); process.env.HL_WALLET = "0x" + "b".repeat(40);
const { encrypt, abreOrden } = await import("../runner/real-cfg.mjs");
const { leePeticion } = await import("../runner/claves-traer.mjs");
const { HL, mundo, conecta, silencio } = await import("./hl-mundo.mjs");
const leer = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const sobre = async (o, pw = "clave-de-prueba") => JSON.stringify({ enc: 1, v: 1, ...(await encrypt(JSON.stringify(o), pw)) });
const ahora = () => new Date().toISOString();

test("abreOrden: solo cifrada, con tu contraseña, del tipo pedido y reciente", async () => {
  const P = ["clave-de-prueba"];
  assert.match((await abreOrden(JSON.stringify({ tipo: "ajustes", cambio: { estado: "on" }, t: ahora() }), P, ["ajustes"])).err, /no viene cifrada/);
  assert.match((await abreOrden(await sobre({ tipo: "ajustes", cambio: {}, t: ahora() }, "otra"), P, ["ajustes"])).err, /no se puede descifrar/);
  assert.match((await abreOrden(await sobre({ tipo: "claves", t: ahora() }), P, ["ajustes"])).err, /no válida/, "una orden de otro tipo no vale");
  assert.match((await abreOrden(await sobre({ tipo: "ajustes", t: new Date(Date.now() - 16 * 60e3).toISOString() }), P, ["ajustes"])).err, /caducada/);
  assert.match((await abreOrden(await sobre({ tipo: "ajustes", t: ahora() }), ["", ""], ["ajustes"])).err, /falta la contraseña/);
  const ok = await abreOrden(await sobre({ tipo: "ajustes", cambio: { uso: 50 }, t: ahora() }), P, ["ajustes"]); assert.ok(ok.ok); assert.deepEqual(ok.j.cambio, { uso: 50 });
});

test("ajustes de Hyperliquid: uno en claro (o con otra contraseña) se rechaza SIN leer ni escribir nada", async () => {
  for (const c of [JSON.stringify({ estado: "on", uso: 100 }), await sobre({ tipo: "ajustes", cambio: { estado: "on" }, t: ahora() }, "del-atacante")]) {
    const W = mundo({}); conecta(W); const antes = JSON.stringify(W.ctl); process.env.CAMBIO = c;
    await assert.rejects(() => silencio(() => HL.guardaAjustes()), /ajuste rechazado/); assert.equal(JSON.stringify(W.ctl), antes); delete process.env.CAMBIO; }
  const W = mundo({ ctlFallo: 500 }); conecta(W); process.env.CAMBIO = await sobre({ tipo: "ajustes", cambio: { uso: 50 }, t: ahora() });
  await assert.rejects(() => silencio(() => HL.guardaAjustes()), /ajustes no leídos/, "el bueno pasa el control y sigue su camino"); delete process.env.CAMBIO;
});

test("traer claves: sin orden cifrada con tu contraseña no se cifra nada para nadie", async () => {
  const llave = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }).publicKey.export({ type: "spki", format: "der" }).toString("base64"), id = "ab".repeat(12), P = ["clave-de-prueba"];
  assert.match((await leePeticion(JSON.stringify({ tipo: "claves", llave, id, t: ahora() }), P)).err, /no viene cifrada/);
  assert.match((await leePeticion(await sobre({ tipo: "claves", llave, id, t: ahora() }, "del-atacante"), P)).err, /no se puede descifrar/);
  assert.match((await leePeticion(await sobre({ tipo: "claves", llave, id: "x", t: ahora() }), P)).err, /id no válido/);
  const ok = await leePeticion(await sobre({ tipo: "claves", llave, id, t: ahora() }), P); assert.ok(ok.ok); assert.equal(ok.llave, llave); assert.equal(ok.id, id);
  const W = leer(".github/workflows/claves-traer.yml"); assert.doesNotMatch(W, /inputs\.llave|inputs\.id/); assert.match(W, /ORDEN: \$\{\{ inputs\.orden \}\}/);
  assert.match(leer("runner/claves-traer.mjs"), /const P = await leePeticion\(process\.env\.ORDEN/);
});

test("la app cifra con tu contraseña los ajustes de Hyperliquid y la petición de claves; los flujos tienen la contraseña para comprobarlo", () => {
  const H = leer("index.html");
  assert.match(H, /async function hlEnvia\(cambio\)\{[^\n]*if\(!pw\)throw new Error\("desbloquea primero con tu contraseña"\);\n const sobre=await encrypt\(JSON\.stringify\(\{tipo:"ajustes",cambio,t:/);
  assert.match(H, /inputs:\{cambio:JSON\.stringify\(sobre\)\}/); assert.doesNotMatch(H, /inputs:\{cambio:JSON\.stringify\(cambio\)\}/);
  assert.match(H, /const orden=await encrypt\(JSON\.stringify\(\{tipo:"claves",llave:spki,id,t:/); assert.match(H, /inputs:\{orden:JSON\.stringify\(orden\)\}/); assert.doesNotMatch(H, /inputs:\{llave:spki,id\}/);
  assert.match(leer(".github/workflows/hl-ctl.yml"), /CAMBIO: \$\{\{ inputs\.cambio \}\}[^\n]*\n\s+REAL_VIEW_PASS: \$\{\{ secrets\.REAL_VIEW_PASS \}\}/);
  // #621 · TODOS los flujos que leen Telegram (también el reloj, que es el que más lo hace) tienen la contraseña para cifrar el /parar
  for (const w of readdirSync(new URL("../.github/workflows/", import.meta.url)).filter((f) => /\.ya?ml$/.test(f))) { const y = leer(".github/workflows/" + w);
    for (const paso of y.split(/\n\s+- name:/).filter((p) => /node runner\/telegram\.mjs/.test(p))) assert.match(paso, /REAL_VIEW_PASS: \$\{\{ secrets\.REAL_VIEW_PASS \}\}/, w + ": el /parar no se podría cifrar"); }
});
