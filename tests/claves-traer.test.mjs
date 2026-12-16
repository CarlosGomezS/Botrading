// v1.0 · #509 · ☁️ traer las claves de GitHub al móvil: cifradas para una llave de un solo uso, nunca en claro, nunca la contraseña de la app
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { cifraPara, NOMBRES } from "../runner/claves-traer.mjs";
test("cifra para la llave del móvil y solo esa llave lo abre", () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }), otra = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const s = cifraPara(publicKey.export({ type: "spki", format: "der" }).toString("base64"), { HL_AGENT_KEY: "0xSECRETO" });
  assert.doesNotMatch(JSON.stringify(s), /SECRETO/);
  const k = crypto.privateDecrypt({ key: privateKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, Buffer.from(s.k, "base64")), c = Buffer.from(s.c, "base64");
  const d = crypto.createDecipheriv("aes-256-gcm", k, Buffer.from(s.i, "base64")); d.setAuthTag(c.subarray(c.length - 16)); assert.equal(JSON.parse(Buffer.concat([d.update(c.subarray(0, c.length - 16)), d.final()]).toString()).HL_AGENT_KEY, "0xSECRETO");
  assert.throws(() => crypto.privateDecrypt({ key: otra.privateKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, Buffer.from(s.k, "base64")));
  assert.throws(() => cifraPara("hola", {}), /no válida/); assert.throws(() => cifraPara(crypto.generateKeyPairSync("rsa", { modulusLength: 1024 }).publicKey.export({ type: "spki", format: "der" }).toString("base64"), {}), /no válida/);
});
test("nunca la contraseña de la app ni claves en el registro", () => {
  assert.ok(!NOMBRES.includes("REAL_VIEW_PASS") && !NOMBRES.includes("REAL_VIEW_PASS_OLD"));
  const W = readFileSync(new URL("../.github/workflows/claves-traer.yml", import.meta.url), "utf8"), Rm = readFileSync(new URL("../runner/claves-traer.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(W.replace(/^.*REAL_VIEW_PASS(_OLD)?: \$\{\{ secrets\.REAL_VIEW_PASS(_OLD)? \}\}.*$/gm, ""), /REAL_VIEW_PASS/, "#619 · la contraseña solo para comprobar la orden"); assert.doesNotMatch(W, /echo|GITHUB_STEP_SUMMARY/); assert.match(W, /workflow_dispatch/); assert.doesNotMatch(W, /schedule|push:/);
  assert.doesNotMatch(Rm, /console\.log\([^)]*datos\[|console\.log\([^)]*JSON\.stringify\(datos/);
});
test("la app: llave de un solo uso con la parte privada NO extraíble, y solo guarda nombres de la lista", () => {
  const H = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(H, /generateKey\(\{name:"RSA-OAEP",modulusLength:2048,publicExponent:new Uint8Array\(\[1,0,1\]\),hash:"SHA-256"\},false,/);
  assert.match(H, /if\(KCOP\.includes\(k\)&&typeof v==="string"&&v\.trim\(\)\)/); assert.match(H, /id="hx-trae"/); assert.match(H, /"GROQ_KEY","OPENROUTER_KEY","NVIDIA_KEY","ZAI_KEY","GEMINI_KEY","CF_ACCOUNT_ID","CF_AI_TOKEN"\],BOV=/);
});
