// v1.0 · #509 · ☁️ TRAER TUS CLAVES DE GITHUB A TU MÓVIL (pedido del usuario: «que no tenga que ponerlas, ya están puestas»)
// GitHub no deja LEER los secretos guardados; un flujo sí puede usarlos. Este flujo los cifra con una LLAVE PÚBLICA de un solo uso que manda
// la app (su parte privada solo existe en la memoria de tu móvil y no se puede sacar) y publica el resultado cifrado. Nadie más puede abrirlo.
// Nunca se escribe ninguna clave en el registro: solo cuántas había. Nunca incluye la contraseña de la app.
import crypto from "node:crypto";
import { execSync } from "node:child_process";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
export const NOMBRES = ["HL_WALLET", "HL_AGENT_KEY", "TELEGRAM_TOKEN", "TELEGRAM_CHAT", "TELEGRAM_USER", "GROQ_KEY", "OPENROUTER_KEY", "NVIDIA_KEY", "ZAI_KEY", "GEMINI_KEY", "CF_ACCOUNT_ID", "CF_AI_TOKEN", "BITVAVO_KEY", "BITVAVO_SECRET", "OKX_KEY", "OKX_SECRET", "OKX_PASSPHRASE"];
export function cifraPara(pubB64, datos) {
  if (!/^[A-Za-z0-9+/=]{300,1200}$/.test(pubB64 || "")) throw new Error("llave pública no válida");
  const pub = crypto.createPublicKey({ key: Buffer.from(pubB64, "base64"), format: "der", type: "spki" });
  if (pub.asymmetricKeyType !== "rsa" || pub.asymmetricKeyDetails.modulusLength < 2048) throw new Error("llave pública no válida");
  const k = crypto.randomBytes(32), iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", k, iv), ct = Buffer.concat([c.update(JSON.stringify(datos), "utf8"), c.final(), c.getAuthTag()]);
  return { v: 1, k: crypto.publicEncrypt({ key: pub, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, k).toString("base64"), i: iv.toString("base64"), c: ct.toString("base64") };
}
// #619 · 🔐 (auditoría externa, crítico 1) la llave y el id solo valen si llegan DENTRO de una orden cifrada con tu contraseña y reciente.
//   Antes bastaba un token que pudiera lanzar flujos para pedir tus claves cifradas para una llave AJENA.
export async function leePeticion(txt, pws, ahora = Date.now()) { const { abreOrden } = await import("./real-cfg.mjs"), O = await abreOrden(txt, pws, ["claves"], ahora);
  if (!O.ok) return { err: O.err }; const llave = String(O.j.llave || "").trim(), id = String(O.j.id || "").trim();
  if (!/^[a-f0-9]{16,40}$/.test(id)) return { err: "id no válido" }; if (!/^[A-Za-z0-9+/=]{300,1200}$/.test(llave)) return { err: "llave pública no válida" };
  return { ok: true, llave, id }; }
if (process.argv[1] && process.argv[1].endsWith("claves-traer.mjs")) {
  const REPO = process.env.GITHUB_REPOSITORY, TOKEN = process.env.GITHUB_TOKEN;
  try { const P = await leePeticion(process.env.ORDEN, [process.env.REAL_VIEW_PASS, process.env.REAL_VIEW_PASS_OLD]); if (!P.ok) throw new Error("petición rechazada: " + P.err);
    const pubB64 = P.llave, id = P.id;
    const datos = {}; for (const n of NOMBRES) { const v = (process.env[n] || "").trim(); if (v) datos[n] = v; }
    const sobre = { ...cifraPara(pubB64, datos), id, t: new Date().toISOString() };
    const pub = path.join(process.cwd(), ".pubclaves"); rmSync(pub, { recursive: true, force: true }); mkdirSync(pub); writeFileSync(path.join(pub, id + ".json"), JSON.stringify(sobre));
    const g = (c) => execSync(`git -C "${pub}" ${c}`, { stdio: "pipe" }); g("init -q -b claves-tmp"); g('config user.name "bot-trading"'); g('config user.email "bot-trading@users.noreply.github.com"'); g("add -A"); g('commit -q -m "claves cifradas para un móvil"');
    g(`push -q -f https://x-access-token:${TOKEN}@github.com/${REPO}.git claves-tmp`);
    console.log(`☁️ ${Object.keys(datos).length} claves cifradas para tu móvil (solo él puede abrirlas).`);
  } catch (e) { console.log("Error: " + String(e.message).slice(0, 80)); process.exit(1); }
}
